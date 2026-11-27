import { Euler, Vector2, Vector3, MathUtils } from "three";
import { EYE_HEIGHT } from "./WardCollision.js";

const vistas = {
  overview: [
    [0.92, 4.46],
    [-1.55, 1.53, 0.92],
  ],
  breach: [
    [-3.26, 0.48],
    [-0.52, 1.72, -2.51],
  ],
  corridor: [
    [-0.95, -7.5],
    [0.18, 0.85, -11.13],
  ],
};

export class WardCamera {
  constructor(camera, canvas, pick, callbacks = {}) {
    this.callbacks = callbacks;
    this.camera = camera;
    this.canvas = canvas;
    this.pick = pick;
    this.keys = new Set();
    this.turn = new Euler(0, 0, 0, "YXZ");
    this.eye = new Vector3();
    this.stick = new Vector2();
    this.touches = new Map();
    this.abort = new AbortController();
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.view("overview");
    const bind = (target, name, fn) =>
      target.addEventListener(name, fn, { signal: this.abort.signal });
    canvas.style.touchAction = "none";
    bind(canvas, "pointerdown", (e) => {
      if (this.paused || e.button !== 0) return;
      if (e.pointerType === "touch" || e.pointerType === "pen") {
        canvas.setPointerCapture(e.pointerId);
        const left =
          e.clientX <
          canvas.getBoundingClientRect().left + canvas.clientWidth * 0.5;
        this.touches.set(e.pointerId, {
          left,
          x: e.clientX,
          y: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          moved: false,
        });
      } else if (this.playing) {
        pick();
      } else {
        this.enter();
      }
    });
    bind(document, "mousemove", (e) => {
      if (
        !this.playing ||
        this.paused ||
        (!this.captured && e.target !== canvas)
      )
        return;
      this.look(e.movementX, e.movementY, 0.0023);
      if (!this.captured) {
        const rect = canvas.getBoundingClientRect();
        const x = (2 * (e.clientX - rect.left)) / rect.width - 1;
        this.edgeTurn = Math.sign(x) * Math.max(0, (Math.abs(x) - 0.78) / 0.22);
      }
    });
    bind(canvas, "pointerleave", () => {
      this.edgeTurn = 0;
    });
    bind(canvas, "pointermove", (e) => {
      const touch = this.touches.get(e.pointerId);
      if (!touch || this.paused) return;
      const dx = e.clientX - touch.x,
        dy = e.clientY - touch.y;
      if (Math.hypot(dx, dy) > 6) touch.moved = true;
      if (touch.left) this.stick.set(dx / 46, dy / 46).clampLength(0, 1);
      else this.look(e.clientX - touch.lastX, e.clientY - touch.lastY, 0.0045);
      touch.lastX = e.clientX;
      touch.lastY = e.clientY;
    });
    const endTouch = (e) => {
      const touch = this.touches.get(e.pointerId);
      if (!touch) return;
      if (touch.left) this.stick.set(0, 0);
      this.touches.delete(e.pointerId);
      if (e.type === "pointerup" && !touch.moved && !this.paused) pick(e);
    };
    bind(canvas, "pointerup", endTouch);
    bind(canvas, "pointercancel", endTouch);
    bind(document, "pointerlockchange", () => {
      const captured = document.pointerLockElement === canvas;
      if (this.captured && !captured) this.release();
      this.captured = captured;
      if (captured && (!this.playing || this.paused))
        document.exitPointerLock();
    });
    bind(window, "keydown", (e) => {
      if (
        this.paused ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest?.("input,textarea,select,[contenteditable=true]")
      )
        return;
      const key = e.key.toLowerCase();
      if (key === "escape") this.release();
      if (key === "e" && !e.repeat) pick();
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
        ].includes(key)
      ) {
        e.preventDefault();
        this.keys.add(key);
      }
    });
    bind(window, "keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    bind(window, "blur", () => this.release());
    bind(document, "visibilitychange", () => {
      if (document.hidden) this.release();
    });
  }

  get paused() {
    return this.locked || this.reading;
  }
  get locked() {
    return this._locked;
  }
  set locked(value) {
    this._locked = value;
    if (value) this.release();
  }
  get reading() {
    return this._reading;
  }
  set reading(value) {
    this._reading = value;
    if (value) this.release();
  }

  enter() {
    this._locked = this._reading = false;
    this.playing = true;
    this.canvas.focus({ preventScroll: true });
    if (
      matchMedia("(pointer: fine)").matches &&
      document.pointerLockElement !== this.canvas
    ) {
      try {
        this.canvas.requestPointerLock?.()?.catch(() => {});
      } catch {
        /* Embedded viewers may deny capture. */
      }
    }
  }

  release() {
    this.playing = false;
    this.edgeTurn = 0;
    this.keys.clear();
    this.stick.set(0, 0);
    this.touches.clear();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  look(dx, dy, sensitivity) {
    if (!this.hasLooked && (dx || dy)) {
      this.hasLooked = true;
      this.callbacks.onLook?.();
    }
    this.turn.y -= dx * sensitivity;
    this.turn.x = MathUtils.clamp(this.turn.x - dy * sensitivity, -1.45, 1.45);
  }

  place(x, z, target) {
    this.eye.set(x, EYE_HEIGHT, z);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(target);
    this.turn.setFromQuaternion(this.camera.quaternion, "YXZ");
    this.camera.updateMatrixWorld();
    this.keys.clear();
    this.stick.set(0, 0);
  }

  view(name) {
    const [[x, z], target] = vistas[name];
    this.place(x, z, new Vector3(...target));
    this.mode = name;
  }

  focus(pos, radius, angle = 0) {
    const target = this.inspectionPoint?.(pos, radius, angle);
    if (!target) return;
    this.place(target.x, target.z, pos);
    this.mode = "focus";
  }

  tick(dt) {
    const press = (key) => Number(this.keys.has(key));
    if (!this.paused) {
      if (
        !this.hasLooked &&
        (press("arrowleft") ||
          press("arrowright") ||
          press("arrowup") ||
          press("arrowdown"))
      ) {
        this.hasLooked = true;
        this.callbacks.onLook?.();
      }
      const edge = this.playing && !this.captured ? this.edgeTurn || 0 : 0;
      this.turn.y +=
        (press("arrowleft") - press("arrowright") - edge) * dt * 1.55;
      this.turn.x = MathUtils.clamp(
        this.turn.x + (press("arrowup") - press("arrowdown")) * dt * 1.3,
        -1.45,
        1.45,
      );
    }
    const x = this.stick.x + press("d") - press("a");
    const z = this.stick.y + press("s") - press("w");
    if (!this.paused && this.collision && (x || z)) {
      const speed = (2.3 * dt) / Math.max(1, Math.hypot(x, z));
      const sin = Math.sin(this.turn.y),
        cos = Math.cos(this.turn.y);
      this.collision.move(
        this.eye,
        (cos * x + sin * z) * speed,
        (-sin * x + cos * z) * speed,
      );
      this.mode = "manual";
      if (!this.hasWalked) {
        this.hasWalked = true;
        this.callbacks.onWalk?.();
      }
    }
    this.camera.position.copy(this.eye);
    this.camera.quaternion.setFromEuler(this.turn);
    this.camera.updateMatrixWorld();
  }

  dispose() {
    this.release();
    this.abort.abort();
  }
}
