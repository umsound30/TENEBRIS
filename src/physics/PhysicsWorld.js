import RAPIER from '@dimforge/rapier3d-compat';

const FIXED_STEP = 1 / 60;

/**
 * Central Rapier simulation for TENEBRIS.
 * Rendering stays in Three.js; Rapier owns collision and rigid-body state.
 * Existing gameplay movement remains unchanged until each system is migrated.
 */
export class PhysicsWorld {
  constructor() {
    this.world = null;
    this.accumulator = 0;
    this.ready = false;
  }

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_STEP;
    this.ready = true;
    return this;
  }

  /** Add a static cuboid collider using half-extents in world units. */
  addFixedBox({ x, y, z, halfX, halfY, halfZ, friction = 0.8 }) {
    if (!this.ready) throw new Error('PhysicsWorld is not initialized');
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z)
    );
    const collider = RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ)
      .setFriction(friction);
    this.world.createCollider(collider, body);
    return body;
  }

  /** Add a dynamic cuboid for movable props and physics interactions. */
  addDynamicBox({ x, y, z, halfX, halfY, halfZ, density = 1, friction = 0.7 }) {
    if (!this.ready) throw new Error('PhysicsWorld is not initialized');
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
    );
    const collider = RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ)
      .setDensity(density)
      .setFriction(friction);
    this.world.createCollider(collider, body);
    return body;
  }

  step(deltaSeconds) {
    if (!this.ready) return;
    this.accumulator = Math.min(this.accumulator + deltaSeconds, FIXED_STEP * 5);
    while (this.accumulator >= FIXED_STEP) {
      this.world.step();
      this.accumulator -= FIXED_STEP;
    }
  }

  dispose() {
    if (!this.world) return;
    this.world.free();
    this.world = null;
    this.ready = false;
    this.accumulator = 0;
  }
}
