import * as THREE from 'three';

// Furniture and village clutter. Static pieces are merged later by Environment.bake().
export class Props {
  constructor(env) {
    this.env = env;
    const std = (color, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    this.cloth = std(0x4a3f3a, 1);
    this.linen = std(0x8a8272, 1);
    this.iron = std(0x2b2c2e, 0.6, 0.7);
    this.hay = std(0x7d6a32, 1);
    this.glass = std(0x2e4a3c, 0.2, 0.3);
    this.rug = std(0x4a1d18, 1);
    this.stave = std(0x3d3024, 0.98);
    this.seed = 0x51a7e;
    this.hideSpots = [];
  }

  authoredModel(name, parent, x, y, z, rotationY = 0, scale = 1) {
    const asset = this.env.models?.[name];
    if (!asset?.scene) return null;
    const model = asset.scene.clone(true);
    model.name = `TENEBRIS_Blender_${name}`;
    model.position.set(x, y, z);
    model.rotation.y = rotationY;
    model.scale.setScalar(scale);
    model.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
        object.raycast = () => {};
      }
    });
    parent.add(model);
    return model;
  }

  random() {
    // A seeded generator keeps furniture and clutter in the same place every run.
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  box(w, h, d, mat, x, y, z, ry = 0, options = {}) {
    const mesh = this.env.box(w, h, d, mat, x, y, z, options);
    mesh.rotation.y = ry;
    return mesh;
  }

  shape(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = mesh.receiveShadow = true;
    this.env.statics.add(mesh);
    return mesh;
  }

  cyl(top, bottom, h, mat, x, y, z, rx = 0, rz = 0) {
    return this.shape(new THREE.CylinderGeometry(top, bottom, h, 12), mat, x, y, z, rx, 0, rz);
  }

  dynamicObject(x, y, z, halfExtents, rotationY = 0, colliderType = 'box', radius = 0) {
    const object = new THREE.Group();
    object.position.set(x, y, z);
    object.rotation.y = rotationY;
    this.env.dynamic.add(object);
    this.env.dynamicBodies.push({
      object,
      halfExtents,
      position: { x, y: y + halfExtents.y, z },
      rotationY,
      colliderType,
      radius,
    });
    return object;
  }

  crate(x, z, s = 0.7, y = 0) {
    const ry = this.random() * 0.5;
    const object = new THREE.Group();
    object.position.set(x, y, z);
    object.rotation.y = ry;
    this.env.dynamic.add(object);
    if (this.authoredModel('crate', object, 0, 0, 0, 0, s / 0.8)) {
      this.env.dynamicBodies.push({ object, halfExtents: { x: s / 2, y: s / 2, z: s / 2 }, position: { x, y: y + s / 2, z }, rotationY: ry });
      return;
    }
    this.box(s, s, s, this.env.m.wood, 0, s / 2, 0, 0, { parent: object });
    for (const h of [0.08, s - 0.08]) {
      this.box(s + 0.04, 0.07, s + 0.04, this.env.m.bark, 0, h, 0, 0, { parent: object });
    }
    this.env.dynamicBodies.push({ object, halfExtents: { x: s / 2, y: s / 2, z: s / 2 }, position: { x, y: y + s / 2, z }, rotationY: ry });
  }

  barrel(x, z) {
    const object = this.dynamicObject(x, 0, z, { x: 0.32, y: 0.48, z: 0.32 }, 0, 'cylinder', 0.31);
    if (this.authoredModel('barrel', object, 0, 0, 0)) return;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.95, 32, 3),
      this.env.m.wood,
    );
    barrel.position.y = 0.48;
    barrel.castShadow = barrel.receiveShadow = true;
    object.add(barrel);

    // Narrow dark seams make the body read as individual coopered staves.
    const staveGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.82, 5);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const seam = new THREE.Mesh(staveGeo, this.stave);
      seam.position.set(Math.cos(angle) * 0.299, 0.48, Math.sin(angle) * 0.299);
      seam.castShadow = true;
      object.add(seam);
    }

    // Raised iron hoops catch lantern highlights rather than appearing as flat discs.
    const hoopGeo = new THREE.TorusGeometry(0.305, 0.025, 7, 28);
    for (const y of [0.18, 0.78]) {
      const hoop = new THREE.Mesh(hoopGeo, this.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = y;
      hoop.castShadow = true;
      object.add(hoop);
    }
  }

  bed(x, z) {
    if (this.authoredModel('bed', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 2.1, 1.05);
      return;
    }
    const wood = this.env.m.wood;
    const bark = this.env.m.bark;
    this.box(2, 0.3, 1, wood, x, 0.3, z);
    this.box(1.9, 0.16, 0.92, this.linen, x, 0.52, z);

    // A subdivided cloth surface has shallow folds and a soft dropped edge.
    const blanketGeometry = new THREE.PlaneGeometry(1.24, 0.9, 20, 14);
    const position = blanketGeometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i);
      const py = position.getY(i);
      const edge = Math.max(0, (Math.abs(px) - 0.43) / 0.19);
      const folds = Math.sin(px * 18 + py * 5.2) * 0.012
        + Math.sin(py * 23 - px * 4.1) * 0.007
        + Math.cos(px * 9 + py * 12) * 0.004;
      position.setZ(i, 0.012 + folds - edge * 0.027);
    }
    blanketGeometry.rotateX(-Math.PI / 2);
    blanketGeometry.computeVertexNormals();
    const blanket = new THREE.Mesh(blanketGeometry, this.cloth);
    blanket.position.set(x + 0.31, 0.655, z);
    blanket.castShadow = true;
    blanket.receiveShadow = true;
    this.env.statics.add(blanket);

    // Soft, rounded pillow rather than a hard rectangular block.
    const pillow = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      this.linen,
    );
    pillow.position.set(x - 0.69, 0.68, z);
    pillow.scale.set(0.24, 0.085, 0.31);
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    this.env.statics.add(pillow);

    // Individual rails and pegs expose the bed's timber construction.
    for (const side of [-1, 1]) {
      this.box(1.82, 0.12, 0.075, bark, x, 0.39, z + side * 0.45);
      for (const end of [-0.78, 0.78]) {
        const peg = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), this.iron);
        peg.position.set(x + end, 0.4, z + side * 0.49);
        this.env.statics.add(peg);
      }
    }
    this.box(0.1, 0.95, 1.05, wood, x - 1.02, 0.48, z);
    this.box(0.12, 0.9, 0.12, bark, x - 1.02, 0.5, z - 0.43);
    this.box(0.12, 0.9, 0.12, bark, x - 1.02, 0.5, z + 0.43);
    // Raised inset headboard panel, top moulding and turned bed feet.
    this.box(0.055, 0.66, 0.72, this.cloth, x - 1.085, 0.54, z);
    this.box(0.08, 0.075, 1.02, bark, x - 1.02, 0.96, z);
    this.box(0.08, 0.06, 1.02, bark, x - 1.02, 0.12, z);
    for (const dz of [-0.39, 0.39]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), wood);
      finial.position.set(x - 1.02, 1.01, z + dz);
      this.env.statics.add(finial);
    }
    for (const dx of [-0.86, 0.86]) {
      for (const dz of [-0.39, 0.39]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.22, 10), bark);
        foot.position.set(x + dx, 0.11, z + dz);
        this.env.statics.add(foot);
      }
    }
    // Quilt seams and small fabric ties add a tactile cloth finish.
    for (let i = 0; i < 5; i++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.0025, 0.003), this.linen);
      seam.position.set(x + 0.31, 0.67, z - 0.32 + i * 0.16);
      this.env.statics.add(seam);
    }
    this.env.collide(x, z, 2.1, 1.05);
  }

  chair(x, z, ry = 0, fallen = false) {
    const g = fallen
      ? new THREE.Group()
      : this.dynamicObject(x, 0, z, { x: 0.29, y: 0.42, z: 0.29 }, ry);
    if (this.authoredModel('chair', g, 0, 0, 0)) {
      if (fallen) {
        g.position.set(x, 0.22, z);
        g.rotation.set(Math.PI / 2, ry, 0, 'YXZ');
        this.env.statics.add(g);
      }
      return;
    }
    const wood = this.env.m.wood;
    const bark = this.env.m.bark;
    const part = (w, h, d, px, py, pz, material = wood, radius = 0) => {
      const geometry = radius
        ? new THREE.BoxGeometry(w, h, d)
        : new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    // Gently crowned seat with a separate front apron and side rails.
    part(0.5, 0.065, 0.49, 0, 0.47, 0);
    part(0.46, 0.035, 0.44, 0, 0.515, 0, this.cloth);
    part(0.48, 0.09, 0.055, 0, 0.39, 0.205, bark);
    for (const side of [-1, 1]) {
      part(0.055, 0.09, 0.43, side * 0.22, 0.39, 0, bark);
    }
    // Four slightly splayed turned legs, each with a foot collar.
    for (const [dx, dz] of [[-0.205, -0.19], [0.205, -0.19], [-0.205, 0.19], [0.205, 0.19]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 0.47, 10), wood);
      leg.position.set(dx * 1.08, 0.215, dz * 1.08);
      leg.rotation.z = -dx * 0.18;
      leg.rotation.x = dz * 0.12;
      leg.castShadow = leg.receiveShadow = true;
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.045, 10), bark);
      foot.position.set(dx * 1.1, 0.025, dz * 1.1);
      g.add(foot);
    }
    // Framed backrest, inset upholstered panel and three turned spindles.
    part(0.5, 0.085, 0.065, 0, 0.92, -0.205, bark);
    part(0.5, 0.075, 0.065, 0, 0.64, -0.205, bark);
    part(0.07, 0.42, 0.07, -0.215, 0.78, -0.205, wood);
    part(0.07, 0.42, 0.07, 0.215, 0.78, -0.205, wood);
    part(0.31, 0.22, 0.018, 0, 0.79, -0.198, this.cloth);
    for (const px of [-0.105, 0, 0.105]) {
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.2, 9), bark);
      spindle.position.set(px, 0.79, -0.205);
      g.add(spindle);
    }
    // Side stretchers and rear cross brace make the chair feel assembled.
    for (const dz of [-0.15, 0.15]) {
      part(0.36, 0.035, 0.035, 0, 0.19, dz, bark);
    }
    part(0.035, 0.035, 0.32, -0.205, 0.19, 0, bark);
    part(0.035, 0.035, 0.32, 0.205, 0.19, 0, bark);
    if (fallen) {
      g.position.set(x, 0.22, z);
      g.rotation.set(Math.PI / 2, ry, 0, 'YXZ');
      this.env.statics.add(g);
    }
  }

  shelf(x, z, length = 1.8) {
    if (this.authoredModel('shelf', this.env.statics, x, 0, z, 0, length / 1.9)) return;
    const { wood, bark } = this.env.m;
    // Two thick shelves, a backboard, carved edge lips and forged wall brackets.
    for (const y of [1.2, 1.75]) {
      this.box(length, 0.065, 0.32, wood, x, y, z);
      this.box(length - 0.08, 0.025, 0.035, bark, x, y - 0.025, z + 0.145);
      this.box(0.055, 0.48, 0.08, bark, x - length / 2 + 0.08, y + 0.24, z - 0.105);
      this.box(0.055, 0.48, 0.08, bark, x + length / 2 - 0.08, y + 0.24, z - 0.105);
      for (const side of [-1, 1]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.045), this.iron);
        bracket.position.set(x + side * (length / 2 - 0.12), y - 0.16, z + 0.11);
        bracket.rotation.z = side * -0.35;
        this.env.statics.add(bracket);
      }
      for (let i = -length / 2 + 0.18; i < length / 2 - 0.12; i += 0.28 + this.random() * 0.12) {
        const h = 0.13 + this.random() * 0.2;
        const px = x + i;
        const bottle = this.random() > 0.5;
        const bodyMat = bottle ? this.glass : this.linen;
        this.cyl(bottle ? 0.045 : 0.055, bottle ? 0.055 : 0.065, h, bodyMat, px, y + 0.035 + h / 2, z);
        if (bottle) {
          this.cyl(0.022, 0.03, 0.055, this.glass, px, y + h + 0.065, z);
          this.cyl(0.025, 0.025, 0.018, this.iron, px, y + h + 0.102, z);
        } else {
          this.cyl(0.058, 0.058, 0.018, bark, px, y + h + 0.045, z);
        }
      }
    }
  }

  wardrobe(x, z) {
    if (this.authoredModel('wardrobe', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 1.1, 0.55);
      const hideSpot = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 1.75, 0.12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false }),
      );
      hideSpot.name = 'Wardrobe_Hide_Interaction';
      hideSpot.position.set(x, 1.0, z + 0.37);
      hideSpot.userData.hidePosition = { x, z: z + 0.92, yaw: 0 };
      hideSpot.raycast = THREE.Mesh.prototype.raycast;
      this.env.scene.add(hideSpot);
      this.hideSpots.push(hideSpot);
      return hideSpot;
    }
    const { wood, bark } = this.env.m;
    this.box(1.1, 2.1, 0.55, wood, x, 1.05, z);
    this.box(1.2, 0.12, 0.62, bark, x, 2.16, z);
    this.box(0.03, 1.9, 0.57, bark, x, 1.05, z);

    // Recessed raised-panel doors, moulded rails and separate cast-metal pulls.
    for (const side of [-1, 1]) {
      const dx = x + side * 0.27;
      this.box(0.43, 1.55, 0.025, this.cloth, dx, 1.12, z + 0.292);
      for (const edge of [-1, 1]) {
        this.box(0.045, 1.62, 0.045, bark, dx + edge * 0.205, 1.12, z + 0.326);
      }
      for (const y of [0.31, 0.79, 1.46, 1.93]) {
        this.box(0.43, 0.045, 0.045, bark, dx, y, z + 0.326);
      }
      this.box(0.34, 0.72, 0.012, this.linen, dx, 1.36, z + 0.317);
      this.box(0.34, 0.38, 0.012, this.cloth, dx, 0.57, z + 0.317);
      const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 0.018), this.iron);
      backplate.position.set(x + side * 0.1, 1.1, z + 0.355);
      this.env.statics.add(backplate);
      const pull = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), this.iron);
      pull.position.set(x + side * 0.1, 1.1, z + 0.385);
      this.env.statics.add(pull);
      for (const y of [0.5, 1.65]) {
        this.box(0.035, 0.12, 0.045, this.iron, x + side * 0.48, y, z + 0.31);
      }
    }
    this.env.collide(x, z, 1.1, 0.55);

    // A low-profile interaction volume in front of the wardrobe.
    const hideSpot = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 1.75, 0.12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false }),
    );
    hideSpot.name = 'Wardrobe_Hide_Interaction';
    hideSpot.position.set(x, 1.0, z + 0.37);
    hideSpot.userData.hidePosition = { x, z: z + 0.92, yaw: 0 };
    hideSpot.raycast = THREE.Mesh.prototype.raycast;
    this.env.scene.add(hideSpot);
    this.hideSpots.push(hideSpot);
    return hideSpot;
  }

  chest(x, z) {
    if (this.authoredModel('chest', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 0.96, 0.6);
      return;
    }
    const { wood, bark } = this.env.m;
    // Raised planked lid, recessed body panels and dark corner joinery.
    this.box(0.92, 0.43, 0.54, wood, x, 0.235, z);
    this.box(0.96, 0.075, 0.58, bark, x, 0.49, z);
    this.box(0.88, 0.035, 0.5, wood, x, 0.535, z);
    for (const side of [-1, 1]) {
      this.box(0.045, 0.36, 0.56, bark, x + side * 0.445, 0.25, z);
      this.box(0.92, 0.34, 0.035, bark, x, 0.25, z + side * 0.255);
      for (const px of [-0.31, 0.31]) {
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.iron);
        nail.position.set(x + px, 0.39, z + 0.279);
        this.env.statics.add(nail);
      }
    }
    // Forged hinge straps, hasp and key plate.
    for (const px of [-0.27, 0.27]) {
      this.box(0.075, 0.18, 0.035, this.iron, x + px, 0.52, z - 0.292);
      this.box(0.035, 0.14, 0.025, this.iron, x + px, 0.42, z + 0.292);
    }
    this.box(0.11, 0.16, 0.035, this.iron, x, 0.39, z + 0.3);
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), this.iron);
    lock.position.set(x, 0.4, z + 0.326);
    this.env.statics.add(lock);
    this.env.collide(x, z, 0.96, 0.6);
  }

  hearth(x, z) {
    const { stone, bark } = this.env.m;
    for (const dx of [-0.6, 0.6]) this.box(0.3, 1.1, 0.45, stone, x + dx, 0.55, z);
    this.box(1.6, 0.25, 0.55, stone, x, 1.2, z);
    this.box(0.8, 1.6, 0.4, stone, x, 2.1, z);
    for (let i = 0; i < 4; i++) this.cyl(0.05, 0.06, 0.7, bark, x + (i - 1.5) * 0.15, 0.1, z, 0.3 * i, Math.PI / 2);
    this.env.collide(x, z, 1.5, 0.5);
  }

  rugAt(x, z) {
    this.box(2.2, 0.02, 1.4, this.rug, x, 0.07, z);
  }

  well(x, z) {
    if (this.authoredModel('well', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 2.1, 2.1);
      return;
    }
    const { stone, wood, roof } = this.env.m;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.box(0.5, 0.85, 0.28, stone, x + Math.cos(a) * 0.9, 0.42, z + Math.sin(a) * 0.9, -a + Math.PI / 2);
    }
    for (const s of [-1, 1]) this.box(0.14, 2.4, 0.14, wood, x + s * 0.95, 1.2, z);
    this.cyl(0.08, 0.08, 1.9, wood, x, 1.85, z, 0, Math.PI / 2);
    this.shape(new THREE.ConeGeometry(1.5, 0.8, 4), roof, x, 2.8, z, 0, Math.PI / 4);
    this.cyl(0.18, 0.14, 0.3, wood, x + 0.2, 1.2, z);
    this.box(0.02, 0.6, 0.02, this.iron, x + 0.2, 1.65, z);
    this.env.collide(x, z, 2.1, 2.1);
  }

  cart(x, z) {
    if (this.authoredModel('cart', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 1.8, 2.3);
      return;
    }
    const { wood, bark } = this.env.m;
    this.box(1.3, 0.12, 2.2, wood, x, 0.75, z);
    for (const s of [-1, 1]) {
      this.box(0.08, 0.4, 2.2, wood, x + s * 0.65, 1, z);
      this.shape(new THREE.TorusGeometry(0.5, 0.07, 6, 20), bark, x + s * 0.8, 0.55, z + 0.3, 0, Math.PI / 2);
      this.box(0.06, 0.9, 0.06, bark, x + s * 0.8, 0.55, z + 0.3);
      this.box(0.06, 0.06, 0.9, bark, x + s * 0.8, 0.55, z + 0.3);
      this.box(0.09, 0.09, 1.6, wood, x + s * 0.4, 0.55, z - 1.7);
    }
    this.env.collide(x, z, 1.8, 2.3);
  }

  fence(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const segments = Math.max(1, Math.round(len / 0.9));
    const segmentLength = len / segments;
    const ry = Math.atan2(-dz, dx);
    if (this.env.models?.fence_panel?.scene) {
      for (let i = 0; i < segments; i++) {
        const t = (i + 0.5) / segments;
        this.authoredModel('fence_panel', this.env.statics,
          x1 + dx * t, 0, z1 + dz * t, ry);
      }
    } else {
      const n = Math.round(len / 0.9);
      const legacyRy = Math.atan2(dx, dz);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const post = this.box(0.1, 0.9 + this.random() * 0.2, 0.1, this.env.m.bark,
          x1 + dx * t, 0.45, z1 + dz * t, legacyRy);
        post.rotation.z = (this.random() - 0.5) * 0.15;
      }
      for (const y of [0.4, 0.75]) this.box(0.05, 0.08, len, this.env.m.wood,
        (x1 + x2) / 2, y, (z1 + z2) / 2, legacyRy);
    }
    this.env.collide((x1 + x2) / 2, (z1 + z2) / 2,
      Math.abs(dx) || 0.15, Math.abs(dz) || 0.15);
  }

  grave(x, z) {
    const lean = (this.random() - 0.5) * 0.25;
    if (this.authoredModel('gravestone', this.env.statics, x, 0, z, 0, 0.9 + this.random() * 0.2)) {
      this.env.collide(x, z, 0.62, 0.28);
      return;
    }
    this.box(0.55, 0.8, 0.14, this.env.m.stone, x, 0.4, z).rotation.z = lean;
    this.cyl(0.275, 0.275, 0.14, this.env.m.stone, x - Math.sin(lean) * 0.4, 0.8, z, Math.PI / 2);
    this.env.collide(x, z, 0.55, 0.2);
  }

  woodpile(x, z) {
    if (this.authoredModel('woodpile', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 1.7, 1.1);
      return;
    }
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 6 - row; i++) {
        this.cyl(0.13, 0.13, 1.1, this.env.m.bark, x + (i - (5 - row) / 2) * 0.27, 0.13 + row * 0.23, z, Math.PI / 2);
      }
    }
    this.env.collide(x, z, 1.7, 1.1);
  }

  bale(x, z, ry = 0) {
    if (this.authoredModel('hay_bale', this.env.statics, x, 0, z, ry)) {
      this.env.collide(x, z, 1.1, 0.9);
      return;
    }
    this.box(1.2, 0.65, 0.7, this.hay, x, 0.33, z, ry);
    this.env.collide(x, z, 1.1, 0.9);
  }

  rock(x, z, s = 0.5) {
    const rotation = this.random() * 6;
    if (this.authoredModel('rock', this.env.statics, x, 0, z, rotation, s / 0.72)) {
      if (s > 0.45) this.env.collide(x, z, s * 1.4, s * 1.4);
      return;
    }
    const rock = this.shape(new THREE.DodecahedronGeometry(s, 0), this.env.m.stone, x, s * 0.35, z, this.random(), rotation);
    rock.scale.y = 0.65;
    if (s > 0.45) this.env.collide(x, z, s * 1.4, s * 1.4);
  }

  lampPost(x, z) {
    if (this.authoredModel('lamp_post', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 0.3, 0.3);
      return;
    }
    this.cyl(0.06, 0.09, 3, this.iron, x, 1.5, z);
    this.box(0.6, 0.06, 0.06, this.iron, x + 0.25, 2.95, z);
    this.box(0.24, 0.3, 0.24, this.iron, x + 0.5, 2.72, z);
    this.env.collide(x, z, 0.2, 0.2);
  }

  scarecrow(x, z) {
    if (this.authoredModel('scarecrow', this.env.statics, x, 0, z)) {
      this.env.collide(x, z, 0.3, 0.3);
      return;
    }
    this.box(0.1, 1.9, 0.1, this.env.m.wood, x, 0.95, z);
    this.box(1.4, 0.08, 0.08, this.env.m.wood, x, 1.45, z);
    this.box(0.5, 0.75, 0.28, this.cloth, x, 1.2, z);
    this.shape(new THREE.SphereGeometry(0.2, 10, 8), this.hay, x, 1.85, z);
    this.cyl(0.05, 0.35, 0.25, this.cloth, x, 2.05, z);
    this.env.collide(x, z, 0.3, 0.3);
  }
}
