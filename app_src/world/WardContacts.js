import * as T from "three";
import { FLOOR_ROUTES, ZONE_3D } from "../data/ciphers.js";

export function well(n) {
  return new T.Vector3(ZONE_3D[n][0] * 0.39, 0.04, ZONE_3D[n][2] * 0.39);
}

function numeral(n) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#28251f";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#bca581";
  ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, 114, 114);
  ctx.fillStyle = "#d8bb87";
  ctx.font = "bold 83px Georgia";
  ctx.textAlign = "center";
  ctx.fillText(n, 64, 87);
  for (let i = 0; i <= n; i++) ctx.fillRect(24 + i * 8, 104, 3, 7);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const label = new T.Mesh(
    new T.PlaneGeometry(0.28, 0.28),
    new T.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0x8b724f,
      emissiveIntensity: 0.38,
      roughness: 0.68,
      metalness: 0.15,
      side: T.DoubleSide,
    }),
  );
  label.rotation.x = -Math.PI / 2;
  return label;
}

function hangingRegister(scene) {
  const centre = new T.Vector3(0.82, 1.22, 7.81);
  const rack = new T.Group();
  rack.position.copy(centre);
  rack.rotation.y = Math.PI;
  const cover = document.createElement("canvas");
  cover.width = 384;
  cover.height = 512;
  const g = cover.getContext("2d");
  g.fillStyle = "#332720";
  g.fillRect(0, 0, 384, 512);
  for (let i = 0; i < 1900; i++) {
    const x = (i * 271.43) % 384,
      y = (i * 97.37) % 512;
    g.fillStyle = i % 3 === 0 ? "#73614d" : "#211910";
    g.fillRect(x, y, 1 + (i % 9), 1);
  }
  g.strokeStyle = "#b6a076";
  g.lineWidth = 3;
  g.strokeRect(27, 27, 330, 458);
  g.fillStyle = "#d7c5a2";
  g.textAlign = "center";
  g.font = "bold 39px Georgia";
  g.fillText("REGISTER", 192, 220);
  g.font = "24px monospace";
  g.fillText("I  /  L", 192, 275);
  const ink = new T.CanvasTexture(cover);
  ink.colorSpace = T.SRGBColorSpace;
  const book = new T.Mesh(
    new T.BoxGeometry(0.46, 0.64, 0.06),
    new T.MeshStandardMaterial({ color: 0x3c322b, roughness: 0.84 }),
  );
  const label = new T.Mesh(
    new T.PlaneGeometry(0.45, 0.63),
    new T.MeshStandardMaterial({
      map: ink,
      emissiveMap: ink,
      emissive: 0x786652,
      roughness: 0.79,
    }),
  );
  label.position.z = 0.032;
  const ledge = new T.Mesh(
    new T.BoxGeometry(0.53, 0.045, 0.09),
    new T.MeshStandardMaterial({
      color: 0x675238,
      metalness: 0.55,
      roughness: 0.52,
    }),
  );
  ledge.position.set(0, -0.313, 0.011);
  rack.add(book, label, ledge);
  scene.add(rack);
  return { id: "register", center: centre, radius: 0.34, reach: 3.6 };
}

function track(curve, ink, dashed) {
  const points = curve.getPoints(72);
  const object = new T.Line(
    new T.BufferGeometry().setFromPoints(points),
    dashed
      ? new T.LineDashedMaterial({ color: ink, dashSize: 0.12, gapSize: 0.08 })
      : new T.LineBasicMaterial({ color: ink }),
  );
  if (dashed) object.computeLineDistances();
  const tip = curve.getPointAt(0.8);
  const tangent = curve.getTangentAt(0.8).normalize();
  const side = new T.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(0.052);
  const tail = tip.clone().addScaledVector(tangent, -0.12);
  const arrow = new T.Line(
    new T.BufferGeometry().setFromPoints([
      tail.clone().add(side),
      tip,
      tail.clone().sub(side),
    ]),
    new T.LineBasicMaterial({ color: ink }),
  );
  const pulse = new T.Mesh(
    new T.OctahedronGeometry(dashed ? 0.055 : 0.072),
    new T.MeshBasicMaterial({ color: ink }),
  );
  object.add(pulse, arrow);
  object.visible = false;
  return { object, pulse, curve };
}

// A closed floor mark stays legible when the numbered contact is also the destination.
function returnLoop(origin, direction) {
  const radius = 0.36;
  const nodes = Array.from({ length: 12 }, (_, i) => {
    const angle = i * ((2 * Math.PI) / 12);
    return origin
      .clone()
      .add(
        new T.Vector3(
          direction * radius * (1 - Math.cos(angle)),
          0,
          radius * Math.sin(angle),
        ),
      );
  });
  return new T.CatmullRomCurve3(nodes, true);
}

function floorTrack(route) {
  const socket = (zone) => well(zone).add(new T.Vector3(0, 0.026, 0));
  const target = socket(route.to);
  const start = socket(route.from[0]);
  const selfReturn = route.from.includes(route.to);
  if (route.kind === "gate") {
    const bend = start
      .clone()
      .lerp(target, 0.45)
      .add(new T.Vector3(-0.2, 0, 0.15));
    const curve = selfReturn
      ? returnLoop(target, 1)
      : new T.CatmullRomCurve3([start, bend, target]);
    return { ...track(curve, 0xacf3dc, true), plan: route };
  }
  const twin = socket(route.from[1]);
  const junction = start.clone().lerp(twin, 0.5);
  const curve = selfReturn
    ? returnLoop(target, -1)
    : new T.CatmullRomCurve3([start, junction, target]);
  const currents = track(curve, 0xf6ac72, false);
  const inletStart = route.from[1] === route.to ? start : twin;
  const inlet = track(
    new T.LineCurve3(inletStart, selfReturn ? target : junction),
    0xf6ac72,
    false,
  );
  inlet.object.visible = true;
  currents.object.add(inlet.object);
  return { ...currents, inlet, plan: route };
}

export class WardContacts {
  constructor(scene) {
    this.visited = new Set();
    this.wells = Array.from({ length: 10 }, (_, zone) => {
      const socket = well(zone);
      const label = numeral(zone);
      label.position.copy(socket);
      label.position.z += 0.325;
      label.position.y += 0.018;
      // The bed covers Seven's socket. Its brass contact runs out at the foot.
      if (zone === 7) {
        label.position.x -= 1.48;
        const conduit = new T.Line(
          new T.BufferGeometry().setFromPoints([socket, label.position]),
          new T.LineBasicMaterial({ color: 0x927250 }),
        );
        scene.add(conduit);
      }
      scene.add(label);
      return {
        id: zone,
        center: label.position.clone(),
        radius: 0.27,
        reach: 3.5,
        label,
      };
    });
    this.receiver = {
      id: "receiver",
      center: new T.Vector3(0.74, 0.49, -10.91),
      radius: 0.37,
      reach: 3.8,
    };
    this.register = hangingRegister(scene);
    this.targets = [...this.wells, this.receiver, this.register];
    this.routes = Object.fromEntries(
      FLOOR_ROUTES.map((plan) => {
        const path = floorTrack(plan);
        scene.add(path.object);
        return [plan.id, path];
      }),
    );
    this.sphere = new T.Sphere();
    this.contact = new T.Vector3();
  }
  targetOnRay(raycaster, world, maxDistance) {
    let nearest = null;
    const ray = raycaster.ray;
    for (const target of this.targets) {
      if (target.center.distanceTo(ray.origin) > target.reach) continue;
      this.sphere.set(target.center, target.radius);
      if (!ray.intersectSphere(this.sphere, this.contact)) continue;
      const distance = this.contact.distanceTo(ray.origin);
      if (distance >= maxDistance) continue;
      raycaster.far = distance;
      const clear = raycaster.intersectObject(world, true).length === 0;
      raycaster.far = Infinity;
      if (clear) {
        nearest = target.id;
        maxDistance = distance;
      }
    }
    return nearest;
  }
  visit(zone) {
    this.visited.add(zone);
    this.wells[zone].label.material.emissiveIntensity = 1.4;
    this.routes.gate.object.visible = this.visited.has(4);
    this.routes.sink.object.visible =
      this.visited.has(4) && this.visited.has(5);
  }
  trace(name, clock) {
    const route = this.routes[name];
    if (!route || !route.plan.from.every((zone) => this.visited.has(zone)))
      return false;
    if (this.selected && this.selected !== "sink" && this.selected !== "gate")
      this.routes[this.selected].object.visible = false;
    route.object.visible = true;
    this.selected = name;
    this.started = clock;
    return true;
  }
  tick(clock, reduced) {
    for (const [name, route] of Object.entries(this.routes)) {
      if (!route.object.visible) continue;
      const selected =
        this.selected === name && (reduced || clock - this.started < 5);
      const t = reduced
        ? 0.72
        : ((clock - (selected ? this.started : 0)) /
            (route.plan.kind === "gate" ? 2.7 : 3.4)) %
          1;
      route.pulse.scale.setScalar(selected ? 1.65 : 1);
      route.pulse.position.copy(route.curve.getPointAt(t));
      if (route.inlet) {
        route.inlet.pulse.visible = reduced || t < 0.5;
        route.inlet.pulse.scale.copy(route.pulse.scale);
        route.inlet.pulse.position.copy(
          route.inlet.curve.getPointAt(reduced ? 0.62 : Math.min(1, 2 * t)),
        );
      }
    }
  }
}
