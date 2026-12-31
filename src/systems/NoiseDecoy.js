import * as THREE from 'three';

// A harmless sound lure: the pebble only creates a distant impact and never damages anything.
export class NoiseDecoy {
  constructor(game) {
    this.game = game;
    this.cooldown = 0;
    this.active = [];
    this.geometry = new THREE.SphereGeometry(0.075, 10, 8);
    this.material = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 1 });
  }

  throw() {
    const { player, state } = this.game;
    if (state !== 'playing' || player.hiding || this.cooldown > 0) return false;
    const direction = new THREE.Vector3(
      -Math.sin(player.yaw) * Math.cos(player.pitch),
      Math.sin(player.pitch),
      -Math.cos(player.yaw) * Math.cos(player.pitch),
    ).normalize();
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.castShadow = true;
    mesh.position.set(player.x, player.eye + player.height - 0.12, player.z);
    this.game.view.scene.add(mesh);
    this.active.push({
      mesh,
      velocity: direction.multiplyScalar(8.2).add(new THREE.Vector3(0, 2.1, 0)),
      age: 0,
    });
    this.cooldown = 9;
    this.game.hud.toast('Pebble thrown. Listen for the impact.');
    this.game.audio.click();
    return true;
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (let i = this.active.length - 1; i >= 0; i--) {
      const pebble = this.active[i];
      pebble.age += dt;
      pebble.velocity.y -= 12 * dt;
      pebble.mesh.position.addScaledVector(pebble.velocity, dt);
      const hitWall = pebble.mesh.position.y < 1.8 && this.game.level.colliders.some((wall) =>
        !wall.off && pebble.mesh.position.x >= wall.minX && pebble.mesh.position.x <= wall.maxX
        && pebble.mesh.position.z >= wall.minZ && pebble.mesh.position.z <= wall.maxZ,
      );
      if (pebble.mesh.position.y <= 0.09 || hitWall || pebble.age > 2.8) {
        const { x, z } = pebble.mesh.position;
        this.game.view.scene.remove(pebble.mesh);
        this.active.splice(i, 1);
        this.game.noise(x, z, 17, { kind: 'decoy', confidence: 0.88 });
        this.game.audio.thud(0.32, 0);
      }
    }
  }

  reset() {
    for (const pebble of this.active) this.game.view.scene.remove(pebble.mesh);
    this.active.length = 0;
    this.cooldown = 0;
  }
}
