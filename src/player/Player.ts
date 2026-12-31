const EYE = 1.68;
const CROUCH_EYE = 1.0;

type SpawnData = {
  x: number;
  z: number;
  yaw?: number;
  pitch?: number;
  crouched?: boolean;
};

type PlayerSaveData = {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  crouched: boolean;
};

type GameContext = any;

export class Player {
  game: GameContext;
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  stride = 0;
  crouched = false;
  height = 0;
  vy = 0;
  eye = EYE;
  noiseLevel = 0;
  physicsCharacter: any = null;

  constructor(game: GameContext) {
    this.game = game;
  }

  attachPhysics(): void {
    this.physicsCharacter = this.game.physics.createPlayer(this.x, this.z);
  }

  spawn({ x, z, yaw = 0, pitch = 0, crouched = false }: SpawnData): void {
    Object.assign(this, {
      x,
      z,
      yaw,
      pitch,
      crouched,
      stride: 0,
      noiseLevel: 0,
      height: 0,
      vy: 0,
      eye: crouched ? CROUCH_EYE : EYE,
    });

    if (this.physicsCharacter) {
      this.physicsCharacter.body.setTranslation(
        { x: this.x, y: 0.9 + this.height, z: this.z },
        true,
      );
    }
    this.apply(0);
  }

  serialize(): PlayerSaveData {
    return {
      x: this.x,
      z: this.z,
      yaw: this.yaw,
      pitch: this.pitch,
      crouched: this.crouched,
    };
  }

  look(dx: number, dy: number): void {
    const sensitivity: number = this.game.settings.values.sensitivity;
    const scale = 0.0022 * sensitivity;
    this.yaw -= dx * scale;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * scale));
  }

  jump(): void {
    if (this.height > 0) return;
    if (this.crouched) {
      this.crouched = false;
      return;
    }

    this.vy = 4.3;
    this.height = 0.001;
    const surface = this.game.level.weather.getIndoorMix(this.x, this.z) > 0.6
      ? 'wood'
      : 'earth';
    this.game.audio.step(true, 0.7, 0, surface);
    this.game.noise(this.x, this.z, 7);
  }

  fall(dt: number): void {
    if (this.height <= 0) return;

    this.vy -= 13 * dt;
    this.height += this.vy * dt;
    if (this.height > 0) return;

    this.height = 0;
    this.vy = 0;
    this.game.audio.land();
    this.game.noise(this.x, this.z, this.cover() ? 18 : 14);
  }

  /** Vegetation underfoot, which makes any movement louder. */
  cover(): 'bush' | 'grass' | null {
    const { vegetation } = this.game.level;
    if (vegetation.inBush(this.x, this.z)) return 'bush';
    return vegetation.grass.isTall(this.x, this.z) ? 'grass' : null;
  }

  update(dt: number): void {
    this.fall(dt);
    const controls = this.game.controls;
    let forward =
      (controls.held('KeyW', 'ArrowUp') ? 1 : 0) -
      (controls.held('KeyS', 'ArrowDown') ? 1 : 0);
    let right =
      (controls.held('KeyD', 'ArrowRight') ? 1 : 0) -
      (controls.held('KeyA', 'ArrowLeft') ? 1 : 0);
    const length = Math.hypot(forward, right);
    let bob = 0;

    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 0.9);
    this.eye += (
      (this.crouched ? CROUCH_EYE : EYE) - this.eye
    ) * Math.min(1, dt * 8);

    if (length > 0) {
      const running = !this.crouched &&
        controls.held('ShiftLeft', 'ShiftRight');
      const speed = (this.crouched ? 1.4 : running ? 5.2 : 2.8) * dt;
      forward /= length;
      right /= length;

      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      // Rapier's character controller resolves wall sliding for the combined move.
      this.tryMove(
        (-sin * forward + cos * right) * speed,
        (-cos * forward - sin * right) * speed,
      );

      const previousStep = Math.floor(this.stride / Math.PI);
      this.stride += speed * (running ? 1.9 : 2.3);
      if (Math.floor(this.stride / Math.PI) !== previousStep && !this.height) {
        this.footstep(running);
      }
      bob = this.height
        ? 0
        : Math.abs(Math.sin(this.stride)) * (running ? 0.07 : 0.04);
    }

    this.apply(bob);
  }

  footstep(running: boolean): void {
    const { audio } = this.game;
    const cover = this.cover();
    let radius = this.crouched ? 1.5 : running ? 22 : 9;
    const indoors = this.game.level.weather.getIndoorMix(this.x, this.z) > 0.6;
    const surface = indoors ? 'wood' : cover ? 'grass' : 'earth';

    audio.step(running, this.crouched ? 0.25 : 1, 0, surface);
    if (cover && !indoors) {
      radius *= this.crouched
        ? (cover === 'bush' ? 2.5 : 1.8)
        : 1.4;
      audio.rustle(this.crouched ? 0.4 : 1);
    }
    this.game.noise(this.x, this.z, radius);
  }

  tryMove(dx: number, dz: number): void {
    const moved = this.game.physics.movePlayer(dx, dz);
    if (moved) {
      this.x = moved.x;
      this.z = moved.z;
      return;
    }

    // Compatibility fallback for startup or unsupported physics states.
    const nextX = this.x + dx;
    const nextZ = this.z + dz;
    const radius = 0.35;
    const blocked = this.game.level.colliders.some((blocker: any) => {
      if (blocker.off) return false;
      const nearestX = Math.max(blocker.minX, Math.min(nextX, blocker.maxX));
      const nearestZ = Math.max(blocker.minZ, Math.min(nextZ, blocker.maxZ));
      return (nextX - nearestX) ** 2 + (nextZ - nearestZ) ** 2 < radius ** 2;
    });

    if (!blocked) {
      this.x = nextX;
      this.z = nextZ;
    }
  }

  apply(bob: number): void {
    const camera = this.game.view.camera;
    camera.position.set(
      this.x,
      this.eye + this.height + bob,
      this.z,
    );
    camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
