import * as THREE from 'three';

/**
 * Chapter 1 interior pass: architectural dressing and optional evidence.
 * Static geometry is added to Environment.statics and merged by Environment.bake().
 * Evidence objects are kept in the live scene so the interaction raycaster can find them.
 */
export class InteriorDetails {
  constructor({ game, env, lighting, houses }) {
    this.game = game;
    this.env = env;
    this.scene = env.scene;
    this.lighting = lighting;
    this.houses = houses;

    this.materials = {
      darkWood: new THREE.MeshStandardMaterial({ color: 0x514235, roughness: 0.96 }),
      wornWood: new THREE.MeshStandardMaterial({ color: 0x75604a, roughness: 0.94 }),
      soot: new THREE.MeshStandardMaterial({ color: 0x171714, roughness: 1 }),
      linen: new THREE.MeshStandardMaterial({ color: 0x8c8578, roughness: 1 }),
      fadedCloth: new THREE.MeshStandardMaterial({ color: 0x3c3434, roughness: 1 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0x6d716c, roughness: 0.42 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x292b2c, roughness: 0.68, metalness: 0.62 }),
      paper: new THREE.MeshStandardMaterial({ color: 0xb6a17b, roughness: 1 }),
      ink: new THREE.MeshStandardMaterial({ color: 0x43372b, roughness: 1 }),
      candle: new THREE.MeshStandardMaterial({ color: 0xbca77b, roughness: 0.9 }),
      flame: new THREE.MeshBasicMaterial({ color: 0xffa34f }),
      glass: new THREE.MeshStandardMaterial({ color: 0x222c30, roughness: 0.22, metalness: 0.18 }),
    };

    this.finishRoomShells();
    this.dressRooms();
    this.addEvidence();
  }

  box(w, h, d, mat, x, y, z, parent = this.env.statics) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  cylinder(radiusTop, radiusBottom, height, mat, x, y, z, parent = this.env.statics) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 10),
      mat,
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  finishRoomShells() {
    const m = this.env.m;
    this.houses.forEach((house, index) => {
      const { x, z, face, w = 6, d = 7 } = house;

      // The Blender house shell already contains authored floorboards and roof
      // framing. Keep this procedural dressing only for the fallback shell.
      const blenderShell = Boolean(this.env.models?.house?.scene);
      if (!blenderShell) {
        const boardMat = index % 2 ? this.materials.darkWood : this.materials.wornWood;
        const boardCount = 11;
        for (let i = 0; i < boardCount; i++) {
          const pz = z - d / 2 + 0.34 + i * ((d - 0.68) / (boardCount - 1));
          this.box(w - 0.42, 0.018, 0.045, boardMat, x, 0.092, pz);
        }
        for (const offset of [-1.65, 0, 1.65]) {
          this.box(0.14, 0.16, d - 0.32, m.wood, x + offset, 2.82, z);
        }
        for (const offset of [-2.15, 0, 2.15]) {
          this.box(w - 0.5, 0.12, 0.14, m.bark, x, 2.76, z + offset);
        }
        for (const side of [-1, 1]) {
          const brace = this.box(0.11, 0.72, 0.11, m.wood,
            x + side * (w / 2 - 0.48), 2.43, z - d / 2 + 0.55);
          brace.rotation.z = side * 0.58;
        }
      }

      // The Blender house asset has real board geometry and nail detail already.
      if (!blenderShell) {
        const plankPalette = [0x66513d, 0x756047, 0x594735, 0x80694f, 0x62503f];
        for (let plank = 0; plank < 11; plank++) {
          const pz = z - d / 2 + 0.34 + plank * ((d - 0.68) / 10);
          const material = new THREE.MeshStandardMaterial({
            color: plankPalette[(plank + index) % plankPalette.length],
            roughness: 0.97,
            metalness: 0,
          });
          this.box(w - 0.46, 0.012, 0.53, material, x, 0.086, pz);
          for (const side of [-1, 1]) {
            const nail = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), this.materials.iron);
            nail.scale.set(1, 0.28, 1);
            nail.position.set(x + side * (w / 2 - 0.38), 0.096, pz);
            nail.castShadow = false;
            this.env.statics.add(nail);
          }
        }
      }

      this.addDampPatches({ x, z, face, w, d, index });

      // Simple baseboards along the three continuous inside walls.
      const insideX = x - face * (w / 2 - 0.22);
      this.box(0.055, 0.16, d - 0.38, this.materials.darkWood, insideX, 0.15, z);
      for (const side of [-1, 1]) {
        this.box(w - 0.48, 0.15, 0.055, this.materials.darkWood, x, 0.15, z + side * (d / 2 - 0.22));
      }

      // A small amount of soot around the hearth side adds age without filling the room.
      const soot = this.box(0.012, 1.2, 0.9, this.materials.soot,
        x - face * (w / 2 - 0.23), 2.15, z - sideOffset(index), this.env.statics);
      soot.material = this.materials.soot;
    });
  }

  /** Irregular, recessed-looking damp stains break up otherwise clean plaster walls. */
  addDampPatches({ x, z, face, w, d, index }) {
    const stainMaterial = new THREE.MeshStandardMaterial({
      color: 0x4b5148,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const makeShape = (seed, width, height) => {
      const shape = new THREE.Shape();
      const points = 9;
      for (let i = 0; i < points; i++) {
        const a = (i / points) * Math.PI * 2;
        const wobble = 0.78 + ((Math.sin(seed * 7.1 + i * 4.7) + 1) * 0.11);
        const px = Math.cos(a) * width * 0.5 * wobble;
        const py = Math.sin(a) * height * 0.5 * wobble;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();
      return new THREE.ShapeGeometry(shape, 2);
    };

    // The rear interior wall is on the opposite side from the doorway.
    const insideX = x - face * (w / 2 - 0.22);
    for (let i = 0; i < 3; i++) {
      const width = 0.58 + ((index + i) % 3) * 0.24;
      const height = 0.46 + ((index * 2 + i) % 3) * 0.2;
      const stain = new THREE.Mesh(makeShape(index * 13 + i, width, height), stainMaterial);
      stain.rotation.y = face * Math.PI / 2;
      stain.position.set(
        insideX + face * 0.019,
        1.05 + i * 0.57,
        z - 1.7 + i * 1.42,
      );
      stain.castShadow = false;
      stain.receiveShadow = true;
      this.env.statics.add(stain);
    }

    // Smaller tide marks collect near the lower corners of the two side walls.
    for (const side of [-1, 1]) {
      const stain = new THREE.Mesh(makeShape(index * 5 + side + 17, 0.72, 0.34), stainMaterial);
      stain.position.set(
        x + (side * 0.8),
        0.62 + (index % 2) * 0.18,
        z + side * (d / 2 - 0.235),
      );
      stain.castShadow = false;
      stain.receiveShadow = true;
      this.env.statics.add(stain);
    }
  }

  dressRooms() {
    const m = this.env.m;

    // Open house: a lived-in bedside, folded linen, abandoned cups and a damp sill.
    this.box(0.42, 0.07, 0.34, this.materials.linen, -10.65, 0.73, 11.7);
    this.box(0.22, 0.08, 0.18, this.materials.fadedCloth, -9.72, 0.72, 11.45);
    this.cylinder(0.09, 0.12, 0.18, this.materials.ceramic, -9.1, 0.93, 9.42);
    this.cylinder(0.07, 0.07, 0.018, this.materials.darkWood, -9.1, 1.025, 9.42);
    this.box(0.48, 0.025, 0.32, this.materials.wornWood, -8.15, 1.24, 5.82);
    this.box(0.18, 0.19, 0.16, this.materials.glass, -8.36, 1.36, 5.82);
    this.cylinder(0.07, 0.09, 0.2, this.materials.ceramic, -7.93, 1.36, 5.82);
    this.addCandle(-11.1, 1.44, 7.4);
    this.addHangingTools(-11.28, 1.78, 8.2);

    // Key house: a work surface with a cup, a stopped pocket watch and stored jars.
    this.cylinder(0.095, 0.12, 0.18, this.materials.ceramic, 10.78, 0.94, -4.25);
    this.box(0.12, 0.025, 0.12, this.materials.iron, 10.25, 0.94, -3.66);
    this.cylinder(0.055, 0.055, 0.02, this.materials.iron, 10.25, 0.96, -3.66);
    this.box(0.38, 0.025, 0.26, this.materials.wornWood, 8.92, 1.26, -0.8);
    this.cylinder(0.08, 0.1, 0.2, this.materials.glass, 8.75, 1.37, -0.8);
    this.cylinder(0.07, 0.085, 0.16, this.materials.ceramic, 9.05, 1.35, -0.8);
    this.addCandle(10.3, 1.44, -7.1);

    // Two village homes: distinct evidence of hurried departure, not random clutter.
    this.addBowl(-10.7, 0.17, -8.8);
    this.box(0.3, 0.04, 0.24, this.materials.wornWood, -9.1, 1.25, -4.88);
    this.box(0.11, 0.18, 0.11, this.materials.glass, -9.22, 1.36, -4.88);
    this.addCandle(-9.3, 1.89, -4.75);

    this.addBowl(8.1, 0.17, 14.8);
    this.box(0.46, 0.025, 0.28, this.materials.wornWood, 9.25, 1.25, 17.25);
    this.cylinder(0.08, 0.1, 0.2, this.materials.ceramic, 9.08, 1.36, 17.25);
    this.addCandle(9.2, 1.89, 17.25);

    // Houses nearer the chapel show that people left in different states of haste.
    this.addBowl(-10.65, 0.17, -31.7);
    this.box(0.42, 0.025, 0.3, this.materials.wornWood, -8.35, 1.25, -28.1);
    this.box(0.2, 0.2, 0.18, this.materials.fadedCloth, -8.35, 1.36, -28.1);
    this.addCandle(-10.9, 2.34, -33.8);

    this.addBowl(11.1, 0.17, -34.8);
    this.box(0.38, 0.025, 0.27, this.materials.wornWood, 9.0, 1.25, -30.75);
    this.cylinder(0.06, 0.08, 0.2, this.materials.glass, 8.9, 1.36, -30.75);
    this.addCandle(11.9, 2.34, -36.8);

    // A few restrained architectural details: shutter bars, hooks and a fallen tile.
    for (const [x, z, face] of [[-8.5, 9, 1], [8.5, -4, -1], [-9, -8, 1], [9.5, 14, -1], [-9, -31, 1], [10, -34, -1]]) {
      const wallX = x - face * 2.76;
      this.box(0.045, 0.72, 0.045, this.materials.iron, wallX, 1.58, z - 1.05);
      this.box(0.045, 0.72, 0.045, this.materials.iron, wallX, 1.58, z - 0.72);
      this.box(0.34, 0.035, 0.1, m.wood, wallX + face * 0.12, 2.47, z + 1.4);
    }
  }

  addCandle(x, y, z) {
    const candle = new THREE.Group();
    this.cylinder(0.045, 0.05, 0.22, this.materials.candle, 0, 0.11, 0, candle);
    const wick = this.box(0.012, 0.045, 0.012, this.materials.iron, 0, 0.245, 0, candle);
    wick.castShadow = false;
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), this.materials.flame);
    flame.position.set(0, 0.29, 0);
    candle.add(flame);
    candle.position.set(x, y - 0.11, z);
    this.env.statics.add(candle);

    const light = new THREE.PointLight(0xffa960, 0.55, 3.4, 2.2);
    light.position.set(x, y + 0.22, z);
    this.scene.add(light);
    this.lighting.lanterns.push({ light, base: 0.55, seed: x * 0.37 + z * 0.19 });
  }

  addBowl(x, y, z) {
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      this.materials.ceramic,
    );
    bowl.rotation.x = Math.PI;
    bowl.position.set(x, y, z);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    this.env.statics.add(bowl);
  }

  addHangingTools(x, y, z) {
    for (let i = 0; i < 3; i++) {
      const hook = this.box(0.035, 0.22, 0.035, this.materials.iron, x + i * 0.18, y, z);
      hook.rotation.z = -0.32;
      this.box(0.09, 0.12, 0.035, this.materials.wornWood, x + i * 0.18, y - 0.12, z);
    }
  }

  addEvidence() {
    this.addPaperEvidence({
      id: 'water-damaged-photo',
      prompt: 'Examine the photograph',
      title: 'Water-damaged photograph',
      text: 'A family stands in front of the Veyr chapel. Water has erased most of the faces. On the back, in a careful hand: “Veyr, twelve years ago.” The paper is old, but the photograph was placed here recently.',
      line: 'Someone left this where I would find it. The date is the same year Elias vanished.',
      position: [-10.2, 0.72, 11.7],
      rotation: -0.18,
      kind: 'photo',
    });

    this.addPaperEvidence({
      id: 'resonance-ledger',
      prompt: 'Read the field ledger',
      title: 'Elias’s resonance ledger',
      text: 'A page of measurements compares the chapel bell with vibrations recorded beneath the village. The second set of readings begins after the bell should have stopped ringing. A note in the margin says: “The echo is not returning. It is answering.”',
      line: 'He was measuring something below the village, not simply the bell.',
      position: [8.4, 1.235, -0.8],
      rotation: 0.12,
      kind: 'ledger',
    });

    this.addPaperEvidence({
      id: 'parish-register',
      prompt: 'Inspect the parish register',
      title: 'The parish register',
      text: 'Several entries share the same date, but the names are missing. The margin records that the chapel bell was heard after the bell rope had been removed. The final line is in a different hand: “Do not answer it.”',
      line: 'This was recorded before Elias arrived. Whatever happened here did not begin with him.',
      position: [-8.6, 0.73, -10.9],
      rotation: 0.2,
      kind: 'ledger',
    });

    this.addPaperEvidence({
      id: 'survey-map',
      prompt: 'Study the survey map',
      title: 'A survey of Veyr',
      text: 'The old survey marks the well, chapel and six houses. A narrow passage is pencilled beneath the village square, but no entrance is shown. The line ends directly below the chapel tower.',
      line: 'There is something beneath the village. Elias knew where to look.',
      position: [9.25, 1.235, -30.75],
      rotation: -0.1,
      kind: 'map',
    });
  }

  addPaperEvidence({ id, prompt, title, text, line, position, rotation = 0, kind = 'ledger' }) {
    const group = new THREE.Group();
    group.position.set(...position);
    group.rotation.y = rotation;
    group.userData.evidenceId = id;

    const page = this.box(0.42, 0.018, 0.3, this.materials.paper, 0, 0, 0, group);
    page.castShadow = false;
    const pageInset = this.box(0.34, 0.004, 0.23, this.materials.linen, 0, 0.012, 0, group);
    pageInset.castShadow = false;

    if (kind === 'photo') {
      const frame = this.box(0.34, 0.018, 0.24, this.materials.darkWood, 0, 0.025, 0, group);
      frame.position.y = 0.025;
      const image = this.box(0.27, 0.008, 0.17, this.materials.fadedCloth, 0, 0.038, 0, group);
      image.material = this.materials.fadedCloth;
      for (const z of [-0.045, 0.015, 0.06]) this.box(0.16, 0.003, 0.003, this.materials.linen, 0, 0.044, z, group);
    } else {
      const lineCount = kind === 'map' ? 4 : 5;
      for (let i = 0; i < lineCount; i++) {
        const lineMesh = this.box(kind === 'map' ? 0.18 + (i % 2) * 0.07 : 0.25, 0.003, 0.006,
          this.materials.ink, -0.035 + (i % 2) * 0.015, 0.018, -0.075 + i * 0.034, group);
        lineMesh.castShadow = false;
      }
      if (kind === 'map') {
        const route = this.box(0.16, 0.004, 0.008, this.materials.ink, 0.045, 0.02, 0.02, group);
        route.rotation.y = 0.68;
      }
    }

    group.userData.interact = {
      prompt: () => this.game.journal.has(id) ? `Review ${title.toLowerCase()}` : prompt,
      action: () => {
        const alreadyRead = this.game.journal.has(id);
        if (!alreadyRead) {
          this.game.journal.add(id, title, text);
          this.game.audio.click();
          this.game.dialogue.say('Investigator', line);
          this.game.persist();
        } else {
          this.game.dialogue.say('Investigator', 'I have already read this. Nothing else stands out.');
        }
      },
    };
    this.scene.add(group);
  }
}

function sideOffset(index) {
  return index % 2 === 0 ? 1.2 : -1.2;
}
