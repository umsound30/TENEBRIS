import * as THREE from 'three';

export class Interaction {
  constructor(game) {
    this.game = game;
    this.ray = new THREE.Raycaster();
    this.ray.far = 2.8;
    this.center = new THREE.Vector2();
    this.target = null;
  }

  update() {
    const { view, hud } = this.game;
    view.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.center, view.camera);

    // Nearest visible hit wins, so objects cannot be used through walls.
    const hit = this.ray
      .intersectObjects(view.scene.children, true)
      .find((h) => h.object.visible && h.object.parent?.visible);
    let node = hit?.object;
    while (node && !node.userData.interact) node = node.parent;

    this.target = node?.userData.interact ?? null;
    hud.prompt(this.target?.prompt() ?? '');
  }

  use() {
    if (this.target?.prompt()) this.target.action();
  }
}
