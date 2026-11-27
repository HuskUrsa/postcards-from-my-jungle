// Run against the project Vite server so the audit shares the production geometry and controller.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.WARD_DEV_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
  ],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  await page.route("**/ward-route-audit", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<div id="ward" style="width:320px;height:200px"></div>',
    }),
  );
  await page.goto(base + "/ward-route-audit");
  const results = await page.evaluate(async () => {
    const { LabyrinthEngine } = await import("/world/LabyrinthEngine.js");
    const { FLOOR_ROUTES } = await import("/data/ciphers.js");
    const codex = await (await fetch("/data/codex.json")).json();
    const visits = [];
    const tones = [];
    let receiverCount = 0,
      registerCount = 0;
    const engine = new LabyrinthEngine(
      document.querySelector("#ward"),
      codex,
      {
        getAudioBands: () => ({ peak: 0 }),
        playGlide: () => tones.push("current"),
        playKeyTick: (value) => tones.push("gate-" + value),
        playHover: (zone) => tones.push("zone-" + zone),
      },
      {
        onVisitZone: (z) => visits.push(z),
        onReceiver: () => receiverCount++,
        onRegister: () => registerCount++,
        onSelectDemon: () => {},
      },
    );
    engine.r.setAnimationLoop(null);
    await engine.ready;
    const collision = engine.rig.collision;
    // Test clearance in metres after transforming every scaled scan triangle.
    const sphereConflicts = engine.orbs.flatMap((orb, index) => {
      const radius = orb.scale.x * 0.98,
        centre = orb.position;
      const bounds = collision.box.clone();
      bounds.min.copy(centre).addScalar(-radius);
      bounds.max.copy(centre).addScalar(radius);
      const obstruction = collision.solids.find(
        ({ mesh, bounds: solidBounds, inverse }) => {
          if (!bounds.intersectsBox(solidBounds)) return false;
          const local = bounds.clone().applyMatrix4(inverse);
          return mesh.geometry.boundsTree.shapecast({
            intersectsBounds: (box) => box.intersectsBox(local),
            intersectsTriangle: (triangle) => {
              triangle.a.applyMatrix4(mesh.matrixWorld);
              triangle.b.applyMatrix4(mesh.matrixWorld);
              triangle.c.applyMatrix4(mesh.matrixWorld);
              triangle.needsUpdate = true;
              return triangle.distanceToPoint(centre) < radius;
            },
          });
        },
      );
      return obstruction ? [index] : [];
    });
    const { path, radius } = engine.crossingLead;
    const cableClearance = Math.min(
      ...path
        .getPoints(240)
        .map(
          (p) =>
            engine.specimens.geometry.boundsTree.closestPointToPoint(p)
              .distance - radius,
        ),
    );
    const start = engine.rig.eye.clone(),
      step = 0.24;
    const reachable = [],
      seen = new Set();
    const queue = [[0, 0]];
    if (!collision.clear(start.x, start.z))
      throw new Error("Entrance intersects solid geometry");
    seen.add("0,0");
    for (let head = 0; head < queue.length; head++) {
      const [i, j] = queue[head],
        pos = start.clone();
      pos.x += step * i;
      pos.z += step * j;
      reachable.push(pos);
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const ni = i + di,
          nj = j + dj,
          k = ni + "," + nj;
        if (seen.has(k)) continue;
        const walking = pos.clone();
        collision.move(walking, di * step, dj * step);
        if (
          Math.hypot(
            walking.x - (pos.x + di * step),
            walking.z - (pos.z + dj * step),
          ) > 1e-6
        )
          continue;
        seen.add(k);
        queue.push([ni, nj]);
      }
    }
    function findWitness(target, index) {
      const requested = Math.max(1.25, engine.orbs[index].scale.x * 3.5);
      const candidates = reachable.filter(
        (p) =>
          Math.abs(p.y - target.y) < 2.5 &&
          p.distanceTo(target) < 3.4 &&
          p.distanceTo(target) > 0.75,
      );
      candidates.sort((a, b) => score(a) - score(b));
      function score(p) {
        const direction = p.clone().sub(target).normalize();
        return (
          Math.abs(p.distanceTo(target) - requested) + 0.72 * (1 - direction.z)
        );
      }
      for (const point of candidates) {
        engine.ray.set(point, target.clone().sub(point).normalize());
        if (engine.seesSpecimen(point, index))
          return [point.x, point.z].map((x) => +x.toFixed(3));
      }
      return null;
    }
    const witnesses = engine.orbs.map((orb, i) => findWitness(orb.position, i));
    const missing = witnesses.flatMap((w, i) => (w ? [] : [i]));
    const presets = ["overview", "breach", "corridor"].map((name) => {
      engine.setView(name);
      return { name, reachable: reachablePose(engine.rig.eye) };
    });
    const witnessView = engine.orbs.map((orb, i) => {
      engine.focusDemon(i);
      engine.ray.set(
        engine.rig.eye,
        engine.camera.getWorldDirection(orb.position.clone()),
      );
      return (
        engine.firstOrbOnRay() === i &&
        engine.seesSpecimen(engine.rig.eye, i) &&
        reachablePose(engine.rig.eye)
      );
    });
    const contacts = [];
    const visitsAfterReading = [...engine.contacts.visited];
    let routeChecks = 0;
    function checkRoutes() {
      for (const plan of FLOOR_ROUTES) {
        const unlocked = plan.from.every((zone) => visits.includes(zone));
        tones.length = 0;
        const traced = engine.traceRoute(plan.id);
        if (traced !== unlocked)
          throw new Error(
            "Contact lock at " + plan.id + " after " + visits.join(","),
          );
        const expectedTone =
          plan.kind === "gate" ? "gate-" + plan.value : "current";
        const expectedAudio = unlocked ? [expectedTone, "zone-" + plan.to] : [];
        if (tones.join() !== expectedAudio.join())
          throw new Error("Route audio " + plan.id);
        if (traced) {
          const path = engine.contacts.routes[plan.id];
          if (!path.object.visible) throw new Error("Unlit trace " + plan.id);
          const extras = Object.values(engine.contacts.routes).filter(
            (r) => r.object.visible && !["sink", "gate"].includes(r.plan.id),
          );
          if (extras.some((r) => r !== path))
            throw new Error("Unselected conduit still visible");
          if (plan.from.includes(plan.to)) {
            const start = path.curve.getPointAt(0);
            if (
              start.distanceTo(path.curve.getPointAt(1)) > 0.001 ||
              start.distanceTo(path.curve.getPointAt(0.5)) < 0.4
            )
              throw new Error("Missing floor loop " + plan.id);
          }
          engine.contacts.tick(10, true);
          const still = path.pulse.position.clone();
          engine.contacts.tick(13, true);
          if (!path.pulse.position.equals(still))
            throw new Error("Reduced-motion pulse moved");
        }
        routeChecks++;
      }
      if (engine.traceRoute("gate-0")) throw new Error("Zero Gate was wired");
    }
    checkRoutes();
    const marks = [5, 4, 1, 0, 2, 3, 6, 7, 8, 9, "receiver", "register"];
    for (const id of marks) {
      const target = engine.contacts.targets.find((t) => t.id === id);
      const candidates = reachable
        .filter((p) => p.distanceTo(target.center) < target.reach)
        .sort(
          (a, b) =>
            Math.abs(a.distanceTo(target.center) - 2.25) -
            Math.abs(b.distanceTo(target.center) - 2.25),
        );
      const witness = candidates.find((p) => {
        engine.ray.set(p, target.center.clone().sub(p).normalize());
        return engine.aimedTarget().contact === id;
      });
      if (!witness) {
        contacts.push({ id, reachable: false });
        continue;
      }
      engine.rig.place(witness.x, witness.z, target.center);
      engine.pick();
      if (typeof id === "number") checkRoutes();
      contacts.push({
        id,
        reachable: true,
        sink: engine.contacts.routes.sink.object.visible,
        gate: engine.contacts.routes.gate.object.visible,
        position: [witness.x, witness.z].map((v) => +v.toFixed(2)),
      });
    }
    const solidSamples = [];
    for (const [prop, x, z] of [
      ["bed", 3.41, -1.64],
      ["gate", 4.17, 2.64],
      ["cage", -2.06, -1.46],
      ["effigy", -2.2, -0.93],
      ["rear masonry", 0.1, -18],
      ["right masonry", 5, 0],
      ["suspension", -0.38, -2.84],
    ]) {
      solidSamples.push([prop, x, z, collision.clear(x, z)]);
    }
    const views = [];
    function reachablePose(p) {
      return reachable.some((n) => {
        if (n.distanceTo(p) > 0.35) return false;
        const walk = n.clone();
        collision.move(walk, p.x - n.x, p.z - n.z);
        return walk.distanceTo(p) < 0.001;
      });
    }
    for (const angle of [0, 45, 90]) {
      const orb = engine.orbs[14];
      engine.rig.focus(orb.position, orb.scale.x, (angle * Math.PI) / 180);
      const p = engine.rig.eye;
      views.push([angle, +p.x.toFixed(3), +p.z.toFixed(3), reachablePose(p)]);
    }
    // Walk a large single step into each obstacle from a connected foothold.
    const crossed = solidSamples
      .filter(([, x, z]) => {
        const dest = start.clone();
        dest.x = x;
        dest.z = z;
        const from = reachable
          .reduce((best, node) =>
            node.distanceTo(dest) < best.distanceTo(dest) ? node : best,
          )
          .clone();
        collision.move(from, x - from.x, z - from.z);
        return (
          from.distanceTo(dest) < 0.001 || !collision.clear(from.x, from.z)
        );
      })
      .map(([name]) => name);
    engine.dispose();
    return {
      reachable: reachable.length,
      sphereConflicts,
      cableClearance,
      routeChecks,
      contacts,
      visits,
      visitsAfterReading,
      registerCount,
      receiverCount,
      crossed,
      solidSamples,
      views,
      missing,
      presets,
      alternatives: Object.fromEntries(
        witnessView.flatMap((v, i) => (v ? [] : [[i, witnesses[i]]])),
      ),
      invalidFocus: witnessView.flatMap((v, i) => (v ? [] : [i])),
    };
  });
  console.log(JSON.stringify(results));
  assert.deepEqual(results.sphereConflicts, []);
  assert.ok(results.cableClearance > 0);
  assert.deepEqual(results.visitsAfterReading, []);
  assert.equal(results.routeChecks, 14 * 11);
  assert.ok(results.contacts.every((t) => t.reachable));
  assert.deepEqual(results.visits, [5, 4, 1, 0, 2, 3, 6, 7, 8, 9]);
  assert.ok(!results.contacts[0].sink && !results.contacts[0].gate);
  assert.ok(results.contacts[1].sink && results.contacts[1].gate);
  assert.equal(results.receiverCount, 1);
  assert.equal(results.registerCount, 1);
  assert.deepEqual(results.crossed, []);
  assert.ok(results.solidSamples.every((row) => row.at(-1) === false));
  assert.ok(results.views.every((row) => row.at(-1) === true));
  assert.deepEqual(results.missing, []);
  assert.deepEqual(results.invalidFocus, []);
  assert.ok(results.presets.every((p) => p.reachable));
} finally {
  await browser.close();
}
