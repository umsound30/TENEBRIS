import RAPIER from '@dimforge/rapier3d-compat';

const FIXED_STEP = 1 / 60;
const WORLD_HEIGHT = 5;

type LevelRectangle = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  off?: boolean;
};

type DynamicBodyBase = {
  position: { x: number; y: number; z: number };
  halfExtents: { x: number; y: number; z: number };
  rotationY?: number;
  object: any;
};

type DynamicBodyDefinition = DynamicBodyBase & (
  | { colliderType: 'cylinder'; radius: number }
  | { colliderType?: 'box' | 'cuboid'; radius?: number }
);

type PhysicsCharacter = {
  body: any;
  collider: any;
  controller: any;
};

export class PhysicsWorld {
  world: any = null;
  accumulator = 0;
  ready = false;
  staticColliders = new Map<LevelRectangle, any>();
  dynamicBodies: Array<DynamicBodyDefinition & { body: any; collider: any }> = [];
  characterController: PhysicsCharacter | null = null;

  constructor() {}

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_STEP;
    this.ready = true;
    return this;
  }

  /** Convert the existing level's rectangular blockers into Rapier fixed colliders. */
  addLevelColliders(rectangles: LevelRectangle[]) {
    if (!this.ready) throw new Error('PhysicsWorld is not initialized');
    for (const rect of rectangles) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(
          (rect.minX + rect.maxX) / 2,
          WORLD_HEIGHT / 2,
          (rect.minZ + rect.maxZ) / 2,
        )
      );
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(
          Math.max(0.02, (rect.maxX - rect.minX) / 2),
          WORLD_HEIGHT / 2,
          Math.max(0.02, (rect.maxZ - rect.minZ) / 2),
        ).setFriction(0.85),
        body,
      );
      this.staticColliders.set(rect, collider);
      collider.setEnabled(!rect.off);
    }
    // A broad ground plane keeps the character controller grounded.
    const floor = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.08, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.08, 100).setFriction(1), floor);
  }

  /** Create gravity-driven rigid bodies for movable world props. */
  addDynamicBodies(definitions: DynamicBodyDefinition[] = []) {
    if (!this.ready) throw new Error('PhysicsWorld is not initialized');
    for (const definition of definitions) {
      const { x, y, z } = definition.position;
      const rotationY = definition.rotationY ?? 0;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x, y, z)
          .setRotation({ x: 0, y: Math.sin(rotationY / 2), z: 0, w: Math.cos(rotationY / 2) })
          .setLinearDamping(0.35)
          .setAngularDamping(0.8)
          .setCcdEnabled(true)
      );
      const colliderDesc = definition.colliderType === 'cylinder'
        ? RAPIER.ColliderDesc.cylinder(definition.halfExtents.y, definition.radius)
        : RAPIER.ColliderDesc.cuboid(
            definition.halfExtents.x,
            definition.halfExtents.y,
            definition.halfExtents.z,
          );
      const collider = this.world.createCollider(
        colliderDesc.setFriction(0.9).setRestitution(0.02),
        body,
      );
      this.dynamicBodies.push({ ...definition, body, collider });
    }
  }

  syncDynamicVisuals() {
    for (const item of this.dynamicBodies) {
      const p = item.body.translation();
      const q = item.body.rotation();
      item.object.position.set(p.x, p.y - item.halfExtents.y, p.z);
      item.object.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  createPlayer(x = 0, z = 0) {
    if (!this.ready) throw new Error('PhysicsWorld is not initialized');
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.9, z)
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.55, 0.35).setFriction(0),
      body,
    );
    const controller = this.world.createCharacterController(0.01);
    controller.setSlideEnabled(true);
    controller.setApplyImpulsesToDynamicBodies(true);
    // Rapier's JavaScript API uses enableAutostep (not setAutostep).
    // Keep dynamic props out of autostep so the player can push them.
    controller.enableAutostep(0.35, 0.2, false);
    controller.enableSnapToGround(0.2);
    controller.setMaxSlopeClimbAngle(Math.PI / 3);
    controller.setMinSlopeSlideAngle(Math.PI / 4);
    this.characterController = { body, collider, controller };
    return this.characterController;
  }

  movePlayer(dx: number, dy: number, dz: number) {
    if (!this.characterController) return null;

    const { body, collider, controller } = this.characterController;

    // Door and gate colliders can be enabled/disabled by the existing gameplay.
    for (const [rect, rapierCollider] of this.staticColliders) {
      const enabled = !rect.off;
      if (rapierCollider.isEnabled() !== enabled) {
        rapierCollider.setEnabled(enabled);
      }
    }

    // Resolve all three axes together so a horizontal move cannot overwrite
    // the vertical movement from a jump or fall during the same frame.
    controller.computeColliderMovement(collider, { x: dx, y: dy, z: dz });
    const movement = controller.computedMovement();
    const current = body.translation();
    const next = {
      x: current.x + movement.x,
      y: current.y + movement.y,
      z: current.z + movement.z,
    };

    body.setNextKinematicTranslation(next);
    return {
      x: next.x,
      y: next.y,
      z: next.z,
      movementY: movement.y,
      grounded: controller.computedGrounded(),
    };
  }

  step(deltaSeconds: number) {
    if (!this.ready) return;
    this.accumulator = Math.min(this.accumulator + deltaSeconds, FIXED_STEP * 5);
    while (this.accumulator >= FIXED_STEP) {
      this.world.step();
      this.accumulator -= FIXED_STEP;
    }
    this.syncDynamicVisuals();
  }

  dispose() {
    if (!this.world) return;
    this.world.free();
    this.world = null;
    this.ready = false;
    this.accumulator = 0;
    this.staticColliders.clear();
    this.dynamicBodies.length = 0;
    this.characterController = null;
  }
}
