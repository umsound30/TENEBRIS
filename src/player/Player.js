const EYE = 1.68;
const CROUCH_EYE = 1.0;

export class Player {
  constructor(game) {
    this.game = game;
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.stride = 0;
    this.crouched = false;
    this.height = 0;
    this.vy = 0;
    this.eye = EYE;
    this.noiseLevel = 0;
    this.physicsCharacter = null;
  }

  attachPhysics() {
    this.physicsCharacter = this.game.physics.createPlayer(this.x, this.z);
  }

  spawn({ x, z, yaw = 0, pitch = 0, crouched = false }) {
    Object.assign(this, { x, z, yaw, pitch, crouched, stride: 0, noiseLevel: 0, height: 0, vy: 0, eye: crouched ? CROUCH_EYE : EYE });
    if (this.physicsCharacter) {
      this.physicsCharacter.body.setTranslation({ x: this.x, y: 0.9 + this.height, z: this.z }, true);
    }
    this.apply(0);
  }

  serialize() {
    return { x: this.x, z: this.z, yaw: this.yaw, pitch: this.pitch, crouched: this.crouched };
  }

  look(dx, dy) {
    const s = 0.0022 * this.game.settings.values.sensitivity;
    this.yaw -= dx * s;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * s));
  }

  jump() {
    if (this.height > 0) return;
    if (this.crouched) {
      this.crouched = false; // Space stands you up first.
      return;
    }
    this.vy = 4.3;
    this.height = 0.001;
    const surface = this.game.level.weather.getIndoorMix(this.x, this.z) > 0.6 ? 'wood' : 'earth';
    this.game.audio.step(true, 0.7, 0, surface);
    this.game.noise(this.x, this.z, 7);
  }

  fall(dt) {
    if (this.height <= 0) return;
    this.vy -= 13 * dt;
    this.height += this.vy * dt;
    if (this.height > 0) return;
    this.height = this.vy = 0;
    this.game.audio.land();
    this.game.noise(this.x, this.z, this.cover() ? 18 : 14);
  }

  /** Vegetation underfoot, which makes any movement louder. */
  cover() {
    const { vegetation } = this.game.level;
    if (vegetation.inBush(this.x, this.z)) return 'bush';
    return vegetation.grass.isTall(this.x, this.z) ? 'grass' : null;
  }

  update(dt) {
    this.fall(dt);
    const c = this.game.controls;
    let f = (c.held('KeyW', 'ArrowUp') ? 1 : 0) - (c.held('KeyS', 'ArrowDown') ? 1 : 0);
    let r = (c.held('KeyD', 'ArrowRight') ? 1 : 0) - (c.held('KeyA', 'ArrowLeft') ? 1 : 0);
    const len = Math.hypot(f, r);
    let bob = 0;
    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 0.9);
    this.eye += ((this.crouched ? CROUCH_EYE : EYE) - this.eye) * Math.min(1, dt * 8);

    if (len > 0) {
      const run = !this.crouched && c.held('ShiftLeft', 'ShiftRight');
      const speed = (this.crouched ? 1.4 : run ? 5.2 : 2.8) * dt;
      f /= len;
      r /= len;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      // Move one axis at a time so the player slides along walls.
      this.tryMove((-sin * f + cos * r) * speed, 0);
      this.tryMove(0, (-cos * f - sin * r) * speed);

      const before = Math.floor(this.stride / Math.PI);
      this.stride += speed * (run ? 1.9 : 2.3);
      if (Math.floor(this.stride / Math.PI) !== before && !this.height) this.footstep(run);
      bob = this.height ? 0 : Math.abs(Math.sin(this.stride)) * (run ? 0.07 : 0.04);
    }
    this.apply(bob);
  }

  footstep(run) {
    const { audio } = this.game;
    const cover = this.cover();
    let radius = this.crouched ? 1.5 : run ? 22 : 9;
    const indoors = this.game.level.weather.getIndoorMix(this.x, this.z) > 0.6;
    const surface = indoors ? 'wood' : cover ? 'grass' : 'earth';
    audio.step(run, this.crouched ? 0.25 : 1, 0, surface);
    if (cover && !indoors) {
      radius *= this.crouched ? (cover === 'bush' ? 2.5 : 1.8) : 1.4;
      audio.rustle(this.crouched ? 0.4 : 1);
    }
    this.game.noise(this.x, this.z, radius);
  }

  tryMove(dx, dz) {
    const moved = this.game.physics.movePlayer(dx, dz);
    if (moved) {
      this.x = moved.x;
      this.z = moved.z;
      return;
    }
    // Compatibility fallback for startup or unsupported physics states.
    const x = this.x + dx;
    const z = this.z + dz;
    const radius = 0.35;
    const blocked = this.game.level.colliders.some((b) => {
      if (b.off) return false;
      const nx = Math.max(b.minX, Math.min(x, b.maxX));
      const nz = Math.max(b.minZ, Math.min(z, b.maxZ));
      return (x - nx) ** 2 + (z - nz) ** 2 < radius ** 2;
    });
    if (!blocked) {
      this.x = x;
      this.z = z;
    }
  }

  apply(bob) {
    const cam = this.game.view.camera;
    cam.position.set(this.x, this.eye + this.height + bob, this.z);
    cam.rotation.set(this.pitch, this.yaw, 0);
  }
}
