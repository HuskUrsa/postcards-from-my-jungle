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
    const codex = await (await fetch("/data/codex.json")).json();
    const engine = new LabyrinthEngine(
      document.querySelector("#ward"),
      codex,
      { getAudioBands: () => ({ peak: 0 }) },
      {},
    );
    engine.r.setAnimationLoop(null);
    await engine.ready;
    const collision = engine.rig.collision;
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
        if (engine.firstOrbOnRay() === index)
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
      return engine.firstOrbOnRay() === i && reachablePose(engine.rig.eye);
    });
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
      crossed,
      solidSamples,
      views,
      missing,
      presets,
      invalidFocus: witnessView.flatMap((v, i) => (v ? [] : [i])),
    };
  });
  console.log(JSON.stringify(results));
  assert.deepEqual(results.crossed, []);
  assert.ok(results.solidSamples.every((row) => row.at(-1) === false));
  assert.ok(results.views.every((row) => row.at(-1) === true));
  assert.deepEqual(results.missing, []);
  assert.deepEqual(results.invalidFocus, []);
  assert.ok(results.presets.every((p) => p.reachable));
} finally {
  await browser.close();
}
