import * as T from "three";
const V = (x, y, z) => new T.Vector3(x, y, z);
const half = (dt, h) => 1 - Math.exp((-Math.LN2 * dt) / h);
const limit = T.MathUtils.clamp;
const vistas = {
  overview: [
    [0.92, 1.52, 4.46],
    [-0.84, 1.34, -2.4],
  ],
  breach: [
    [-3.26, 1.61, 0.48],
    [-0.52, 1.72, -2.51],
  ],
  corridor: [
    [-0.95, 1.42, -7.5],
    [0.18, 0.85, -11.13],
  ],
};
function pose(eye, pivot) {
  const d = eye.clone().sub(pivot);
  return {
    pivot: pivot.clone(),
    yaw: Math.atan2(d.x, d.z),
    pitch: Math.asin(d.y / d.length()),
    logDistance: Math.log(d.length()),
  };
}
function copy(p) {
  return { ...p, pivot: p.pivot.clone() };
}
function offset(p) {
  return V(
    Math.sin(p.yaw) * Math.cos(p.pitch),
    Math.sin(p.pitch),
    Math.cos(p.yaw) * Math.cos(p.pitch),
  ).multiplyScalar(Math.exp(p.logDistance));
}
export class WardCamera {
  constructor(camera, canvas, onPick) {
    this.camera = camera;
    this.canvas = canvas;
    this.abort = new AbortController();
    this.keys = new Set();
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.view("overview");
    this.onPick = onPick;
    const bind = (obj, k, fn) =>
      obj.addEventListener(k, fn, { signal: this.abort.signal });
    bind(canvas, "pointerdown", (e) => {
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dist: 0 };
      canvas.setPointerCapture(e.pointerId);
    });
    bind(canvas, "pointermove", (e) => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      const dx = e.clientX - this.drag.x,
        dy = e.clientY - this.drag.y;
      this.drag.dist += Math.abs(dx) + Math.abs(dy);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      if (this.drag.dist < 3 || this.locked) return;
      this.manual();
      const eye = this.state.pivot.clone().add(offset(this.state));
      this.state.yaw -= dx * 0.004;
      this.state.pitch = limit(this.state.pitch - dy * 0.004, -1.24, 1.24);
      this.state.pivot.copy(eye.sub(offset(this.state)));
      this.goal = copy(this.state);
    });
    bind(canvas, "pointerup", (e) => {
      if (this.drag && this.drag.dist < 5) onPick(e);
      this.drag = null;
    });
    bind(canvas, "pointercancel", () => (this.drag = null));
    bind(window, "keydown", (e) => {
      if (
        this.locked ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest?.("input,textarea,select")
      )
        return;
      const k = e.key.toLowerCase();
      if ("wasdqe".includes(k) && k.length === 1) {
        this.manual();
        this.keys.add(k);
      }
    });
    bind(window, "keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    bind(window, "blur", () => {
      this.keys.clear();
      this.drag = null;
    });
  }
  view(name) {
    this.mode = name;
    const narrow = this.canvas.parentElement.clientWidth < 720;
    const [eye, target] =
      narrow && name === "overview"
        ? [
            [0.04, 1.5, 4.15],
            [-1.45, 1.36, -0.05],
          ]
        : vistas[name];
    this.goal = pose(V(...eye), V(...target));
    this.state = copy(this.goal);
    this.keys.clear();
  }
  focus(pos, r, angle = 0, snap = false) {
    this.mode = "focus";
    const mobile = this.canvas.clientWidth < 720;
    const lateral = mobile ? 0 : r * 0.83,
      dist = r * (mobile ? 4.55 : 3.5);
    const eye = pos
      .clone()
      .add(V(Math.sin(angle) * dist, 0.12 * r, Math.cos(angle) * dist));
    const pivot = pos
      .clone()
      .add(
        V(
          Math.cos(angle) * lateral,
          mobile ? -r * 0.66 : 0,
          -Math.sin(angle) * lateral,
        ),
      );
    this.goal = pose(eye, pivot);
    if (snap || this.reduced) this.state = copy(this.goal);
  }
  manual() {
    if (this.mode !== "manual") {
      this.mode = "manual";
      this.goal = copy(this.state);
    }
  }
  constrain(eye, previous) {
    const allowed = (p) => {
      const corridor = p.z < -6.78,
        w = corridor ? 1.53 : 4.57;
      if (Math.abs(p.x) > w || p.z > 7.7 || p.z < -17.7) return false;
      const roof =
        (corridor ? 1.9 : 2.35) +
        (corridor ? 1 : 2.25) *
          Math.sqrt(Math.max(0, 1 - (p.x / (corridor ? 1.78 : 5)) ** 2));
      return p.y >= 0.34 && p.y <= roof - 0.2;
    };
    const p = previous.clone(),
      delta = eye.clone().sub(p);
    const n = Math.max(1, Math.ceil(delta.length() / 0.12));
    delta.divideScalar(n);
    for (let i = 0; i < n; i++)
      for (const axis of ["x", "z", "y"]) {
        if (!delta[axis]) continue;
        const prior = p.clone();
        p[axis] += delta[axis];
        const knee = V(0, -0.66, 0);
        if (
          !allowed(p) ||
          this.blocked?.(prior, p) ||
          this.blocked?.(prior.clone().add(knee), p.clone().add(knee))
        )
          p[axis] = prior[axis];
      }
    return p;
  }
  tick(dt, t) {
    const s = this.state,
      g = this.goal,
      old = s.pivot.clone().add(offset(s));
    const h = this.locked ? 0 : half(dt, 0.115);
    s.pivot.lerp(g.pivot, h);
    s.yaw += Math.atan2(Math.sin(g.yaw - s.yaw), Math.cos(g.yaw - s.yaw)) * h;
    s.pitch += h * (g.pitch - s.pitch);
    s.logDistance += h * (g.logDistance - s.logDistance);
    if (this.mode === "manual") {
      const key = (k) => Number(!this.locked && this.keys.has(k)),
        x = key("d") - key("a"),
        z = key("s") - key("w");
      const d = V(
        x * Math.cos(s.yaw) + z * Math.sin(s.yaw),
        key("e") - key("q"),
        -x * Math.sin(s.yaw) + z * Math.cos(s.yaw),
      );
      if (d.lengthSq()) s.pivot.addScaledVector(d.normalize(), dt * 2.45);
      const eye = s.pivot.clone().add(offset(s));
      s.pivot.add(this.constrain(eye, old).sub(eye));
      this.goal = copy(s);
    }
    const eye = s.pivot.clone().add(offset(s));
    const breath =
      this.reduced || this.reading || this.locked
        ? 0
        : 0.003 * Math.sin(t * Math.PI * 0.4);
    this.camera.position.copy(eye);
    this.camera.position.y += breath;
    this.camera.lookAt(s.pivot);
    this.camera.updateMatrixWorld();
  }
  dispose() {
    this.abort.abort();
  }
}
