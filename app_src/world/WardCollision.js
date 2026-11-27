import { Box3, Line3, Matrix4 } from "three";

export const EYE_HEIGHT = 1.55;
const BODY_RADIUS = 0.22;
const STEP_HEIGHT = 0.16;

// Query the actual static meshes. Transform the broad-phase box into mesh space,
// then measure triangle-to-capsule distance in metres, including scaled scans.
export class WardCollision {
  constructor(world) {
    this.solids = [];
    world.updateMatrixWorld(true);
    world.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      geometry.computeBoundingBox();
      this.solids.push({
        mesh,
        bounds: geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld),
        inverse: new Matrix4().copy(mesh.matrixWorld).invert(),
      });
    });
    this.body = new Line3();
    this.box = new Box3();
    this.local = new Box3();
  }

  clear(x, z) {
    const width = z < -6.84 ? 1.78 : 5;
    if (
      Math.abs(x) > width - BODY_RADIUS ||
      z < -18 + BODY_RADIUS ||
      z > 8 - BODY_RADIUS
    )
      return false;
    this.body.start.set(x, STEP_HEIGHT + BODY_RADIUS, z);
    this.body.end.set(x, EYE_HEIGHT, z);
    this.box.min.copy(this.body.start).addScalar(-BODY_RADIUS);
    this.box.max.copy(this.body.end).addScalar(BODY_RADIUS);
    for (const { mesh, bounds, inverse } of this.solids) {
      if (!this.box.intersectsBox(bounds)) continue;
      this.local.copy(this.box).applyMatrix4(inverse);
      const blocked = mesh.geometry.boundsTree.shapecast({
        intersectsBounds: (box) => box.intersectsBox(this.local),
        intersectsTriangle: (tri) => {
          tri.a.applyMatrix4(mesh.matrixWorld);
          tri.b.applyMatrix4(mesh.matrixWorld);
          tri.c.applyMatrix4(mesh.matrixWorld);
          tri.needsUpdate = true;
          return tri.closestPointToSegment(this.body) < BODY_RADIUS;
        },
      });
      if (blocked) return false;
    }
    return true;
  }

  move(point, dx, dz) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
    for (let i = 0; i < steps; i++) {
      if (dx && this.clear(point.x + dx / steps, point.z))
        point.x += dx / steps;
      if (dz && this.clear(point.x, point.z + dz / steps))
        point.z += dz / steps;
    }
  }
}
