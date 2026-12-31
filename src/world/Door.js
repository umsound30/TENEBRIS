// A hinged door that can be opened and closed from either side.
export class Door {
  constructor({ hinge, collider, swing, open = false }) {
    Object.assign(this, { hinge, collider, swing, initial: open });
    this.set(open, true);
  }

  set(open, instant = false) {
    this.open = open;
    this.collider.off = open;
    this.speed = 2.4;
    if (instant) this.hinge.rotation.y = open ? this.swing : 0;
  }

  /** True if something of this radius is standing in the doorway. */
  blockedBy(x, z, radius = 0.4) {
    const c = this.collider;
    return x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius;
  }

  update(dt) {
    const target = this.open ? this.swing : 0;
    this.hinge.rotation.y += (target - this.hinge.rotation.y) * Math.min(1, dt * this.speed);
  }
}
