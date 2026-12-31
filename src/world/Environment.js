import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Door } from './Door.js';
import { applyWetSurface } from '../materials/WetSurface.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const H = 3; // wall height
const T = 0.3; // wall thickness

// Reusable builders. Every solid piece can register a 2D collider.
export class Environment {
  constructor(scene, materials, models = {}) {
    this.scene = scene;
    this.m = materials;
    this.models = models;
    this.colliders = [];
    this.doors = [];
    this.trees = [];
    this.statics = new THREE.Group();
    this.dynamic = new THREE.Group();
    this.dynamicBodies = [];
    // Instanced architectural dressing is kept outside the static bake group.
    this.architectureDetails = new THREE.Group();
    this.architectureDetails.name = 'TENEBRIS_Architectural_Details';
    scene.add(this.statics);
    scene.add(this.dynamic);
    scene.add(this.architectureDetails);
  }

  /** Merge scenery that never moves into one mesh per material, to keep draw calls low. */
  bake() {
    this.statics.updateMatrixWorld(true);
    const groups = new Map();
    this.statics.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      if (!groups.has(o.material)) groups.set(o.material, []);
      groups.get(o.material).push(geo);
    });
    this.scene.remove(this.statics);
    for (const [material, list] of groups) {
      const merged = mergeGeometries(list, false);
      for (const geometry of list) geometry.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
    // The merged scene now owns the combined geometries; release the source meshes.
    this.statics.traverse((object) => {
      if (object.isMesh) object.geometry.dispose();
    });
    this.statics.clear();
  }

  box(w, h, d, mat, x, y, z, { solid = false, parent = this.statics } = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    if (solid) this.collide(x, z, w, d);
    return mesh;
  }

  collide(x, z, w, d) {
    const c = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, off: false };
    this.colliders.push(c);
    return c;
  }

  ground() {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), this.m.ground);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    this.scene.add(g);

    // A distinct, compacted track gives the road a readable surface break.
    const trackMap = this.m.ground.map.clone();
    const trackNormal = this.m.ground.normalMap.clone();
    const trackRoughness = this.m.ground.roughnessMap.clone();
    for (const map of [trackMap, trackNormal, trackRoughness]) {
      map.repeat.set(2.2, 22);
      map.needsUpdate = true;
    }
    const trackMaterial = new THREE.MeshStandardMaterial({
      map: trackMap,
      normalMap: trackNormal,
      roughnessMap: trackRoughness,
      roughness: 0.98,
      color: 0xaaa398,
    });
    trackMaterial.normalScale.set(0.42, 0.42);
    applyWetSurface(trackMaterial, 0.72);
    const track = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 118), trackMaterial);
    track.rotation.x = -Math.PI / 2;
    track.position.set(0, 0.009, -20);
    track.receiveShadow = true;
    this.scene.add(track);

    // Two shallow, dark wheel ruts break up the otherwise flat path.
    const rutMaterial = new THREE.MeshStandardMaterial({ color: 0x494438, roughness: 1 });
    for (const x of [-1.05, 1.05]) {
      const rut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 116), rutMaterial);
      rut.position.set(x, 0.014, -20);
      rut.receiveShadow = true;
      this.scene.add(rut);
    }

    const stone = new THREE.DodecahedronGeometry(0.3, 0);
    const stones = new THREE.InstancedMesh(stone, this.m.stone, 420);
    const o = new THREE.Object3D();
    for (let i = 0; i < stones.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      o.position.set(side * (2.2 + Math.random() * 2.1), 0, 48 - Math.random() * 100);
      o.rotation.set(Math.random() * 0.08, Math.random() * 6, Math.random() * 0.08);
      o.scale.set(0.45 + Math.random() * 0.8, 0.12 + Math.random() * 0.1, 0.45 + Math.random() * 0.8);
      o.updateMatrix();
      stones.setMatrixAt(i, o.matrix);
    }
    stones.receiveShadow = true;
    stones.castShadow = false;
    this.scene.add(stones);

    // Subtle, irregular mud islands break up the uniform ground plane.
    const mudGeometry = new THREE.CircleGeometry(1, 20);
    const mudPositions = mudGeometry.attributes.position;
    for (let i = 1; i < mudPositions.count; i++) {
      const angle = Math.atan2(mudPositions.getY(i), mudPositions.getX(i));
      const wobble = 1 + Math.sin(angle * 3 + i * 0.17) * 0.075
        + Math.cos(angle * 5 - i * 0.11) * 0.035;
      mudPositions.setXY(i, mudPositions.getX(i) * wobble, mudPositions.getY(i) * wobble);
    }
    mudGeometry.computeVertexNormals();
    mudGeometry.rotateX(-Math.PI / 2);
    const mudMaterial = new THREE.MeshStandardMaterial({
      color: 0x40372b,
      roughness: 0.98,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const mud = new THREE.InstancedMesh(mudGeometry, mudMaterial, 115);
    for (let i = 0; i < mud.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      o.position.set(side * (2.7 + Math.random() * 5.8), 0.006, 42 - Math.random() * 88);
      o.rotation.set(0, Math.random() * Math.PI * 2, 0);
      o.scale.set(0.35 + Math.random() * 1.05, 0.22 + Math.random() * 0.72, 1);
      o.updateMatrix();
      mud.setMatrixAt(i, o.matrix);
      const shade = 0.72 + Math.random() * 0.38;
      mud.setColorAt(i, new THREE.Color(shade, shade * 0.91, shade * 0.78));
    }
    mud.instanceMatrix.needsUpdate = true;
    mud.receiveShadow = true;
    mud.raycast = () => {};
    this.scene.add(mud);

    // Fallen leaves use one shared, tapered leaf mesh and per-instance autumn tints.
    const leafShape = new THREE.Shape()
      .moveTo(-0.16, 0)
      .quadraticCurveTo(-0.04, 0.075, 0.16, 0)
      .quadraticCurveTo(-0.04, -0.075, -0.16, 0);
    const leafGeometry = new THREE.ShapeGeometry(leafShape, 6);
    leafGeometry.rotateX(-Math.PI / 2);
    const leafMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, 760);
    const leafPalette = [0x55402b, 0x75603a, 0x493d32, 0x806044, 0x3d4930];
    for (let i = 0; i < leaves.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = side * (3.2 + Math.random() * 23);
      const z = 42 - Math.random() * 88;
      o.position.set(x, 0.018 + Math.random() * 0.006, z);
      o.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.12);
      o.scale.set(0.55 + Math.random() * 1.2, 0.55 + Math.random() * 1.2, 1);
      o.updateMatrix();
      leaves.setMatrixAt(i, o.matrix);
      leaves.setColorAt(i, new THREE.Color(leafPalette[i % leafPalette.length]));
    }
    leaves.instanceMatrix.needsUpdate = true;
    leaves.receiveShadow = true;
    leaves.raycast = () => {};
    this.scene.add(leaves);

    // Small broken twigs sit low against the soil instead of floating above it.
    const twigGeometry = new THREE.CylinderGeometry(0.009, 0.015, 0.34, 5);
    twigGeometry.rotateX(Math.PI / 2);
    const twigMaterial = new THREE.MeshStandardMaterial({ color: 0x40352a, roughness: 1 });
    const twigs = new THREE.InstancedMesh(twigGeometry, twigMaterial, 240);
    for (let i = 0; i < twigs.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      o.position.set(side * (3.4 + Math.random() * 22), 0.026, 42 - Math.random() * 88);
      o.rotation.set((Math.random() - 0.5) * 0.12, Math.random() * Math.PI * 2, 0);
      o.scale.set(0.55 + Math.random() * 1.5, 0.7 + Math.random() * 1.3, 0.7 + Math.random() * 1.3);
      o.updateMatrix();
      twigs.setMatrixAt(i, o.matrix);
    }
    twigs.instanceMatrix.needsUpdate = true;
    twigs.receiveShadow = true;
    twigs.raycast = () => {};
    this.scene.add(twigs);
  }

  /**
   * A house whose doorway faces the road. `face` is +1 for a door on the +x side,
   * -1 for the -x side. Returns the hinged door and its collider.
   */
  house(cx, cz, face, { w = 6, d = 7, open = false } = {}) {
    const staticStart = this.statics.children.length;
    const detailStart = this.architectureDetails.children.length;
    const { stone, wood, roof, plaster } = this.m;
    const door = 1.3;
    const front = cx + (face * w) / 2;
    const side = (d - door) / 2;
    const wallY = H / 2;

    // Outer stone shell and the three internal plaster faces.
    this.box(T, H, d + T, stone, cx - (face * w) / 2, wallY, cz, { solid: true });
    this.box(w, H, T, stone, cx, wallY, cz - d / 2, { solid: true });
    this.box(w, H, T, stone, cx, wallY, cz + d / 2, { solid: true });
    this.box(T, H, side, stone, front, wallY, cz - (door + side) / 2, { solid: true });
    this.box(T, H, side, stone, front, wallY, cz + (door + side) / 2, { solid: true });
    this.box(T, H - 2.3, door, wood, front, 2.3 + (H - 2.3) / 2, cz);
    this.box(w - T, 0.08, d - T, wood, cx, 0.04, cz);

    const insideX = cx - face * (w / 2 - T / 2 - 0.012);
    this.box(0.025, H - 0.3, d - 0.42, plaster, insideX, wallY, cz);
    for (const zSide of [-1, 1]) {
      this.box(w - 0.4, H - 0.3, 0.025, plaster, cx, wallY, cz + zSide * (d / 2 - T / 2 - 0.012));
    }

    // Heavy timber corner posts, sill courses and interior roof supports.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.box(0.16, H + 0.08, 0.16, wood, cx + sx * (w / 2 - 0.16), wallY, cz + sz * (d / 2 - 0.16));
      }
    }
    this.box(w + 0.18, 0.22, T + 0.12, stone, cx, 0.13, cz - d / 2);
    this.box(w + 0.18, 0.22, T + 0.12, stone, cx, 0.13, cz + d / 2);
    this.box(T + 0.12, 0.22, d, stone, cx - face * w / 2, 0.13, cz);
    this.box(0.14, 0.14, d - T, wood, cx, H - 0.18, cz);

    // Triangular gable infill with a pitched, tiled roof rather than a flat lid.
    const shape = new THREE.Shape()
      .moveTo(-w / 2 - 0.45, 0)
      .lineTo(w / 2 + 0.45, 0)
      .lineTo(0, 2.15)
      .closePath();
    const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: d + 0.8, bevelEnabled: false }), stone);
    gable.position.set(cx, H, cz - d / 2 - 0.4);
    gable.castShadow = gable.receiveShadow = true;
    this.statics.add(gable);

    const roofRise = 2.15;
    const slopeAngle = Math.atan2(roofRise, w / 2 + 0.4);
    const slopeLength = Math.hypot(w / 2 + 0.4, roofRise);
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLength + 0.16, 0.18, d + 1.05), roof);
      panel.position.set(cx + sx * (w / 4 + 0.2), H + roofRise / 2, cz);
      panel.rotation.z = sx < 0 ? slopeAngle : -slopeAngle;
      panel.castShadow = panel.receiveShadow = true;
      this.statics.add(panel);

      // Exposed rafters create a visible underside when the player enters.
      for (let z = -d / 2 + 0.35; z <= d / 2 - 0.2; z += 1.45) {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(slopeLength - 0.12, 0.12, 0.13), wood);
        rafter.position.set(cx + sx * (w / 4 + 0.2), H + roofRise / 2 - 0.13, cz + z);
        rafter.rotation.z = sx < 0 ? slopeAngle : -slopeAngle;
        rafter.castShadow = true;
        this.statics.add(rafter);
      }
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, d + 1.1, 8), wood);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.set(cx, H + roofRise, cz);
    ridge.castShadow = true;
    this.statics.add(ridge);

    // Individually shingled roof and irregular stone courses add silhouette detail.
    this.addRoofTiles(cx, cz, w, d, roofRise, slopeAngle, slopeLength);
    this.addHouseStonework(cx, cz, face, w, d, door);

    // Framed windows with sills and shutters make the openings read as built objects.
    const pane = new THREE.MeshStandardMaterial({ color: 0x10171b, roughness: 0.2, metalness: 0.12 });
    for (const dz of [-side / 2 - 0.65, side / 2 + 0.65]) {
      const wz = cz + dz;
      this.box(0.05, 0.92, 0.84, pane, front + face * 0.17, 1.62, wz);
      for (const zOffset of [-0.47, 0.47]) this.box(0.1, 1.04, 0.1, wood, front + face * 0.2, 1.62, wz + zOffset);
      for (const y of [1.1, 2.14]) this.box(0.1, 0.1, 1.02, wood, front + face * 0.2, y, wz);
      this.box(0.11, 0.08, 1.08, wood, front + face * 0.24, 1.04, wz);
      this.box(0.08, 0.84, 0.07, wood, front + face * 0.24, 1.62, wz);
      // A central cross rail and small iron shutter hinges make the window assembly read as carpentry.
      this.box(0.09, 0.055, 0.88, wood, front + face * 0.25, 1.62, wz);
      for (const shutterSide of [-1, 1]) {
        for (const hingeY of [1.28, 1.96]) {
          this.box(0.045, 0.11, 0.035, this.m.iron, front + face * 0.205, hingeY, wz + shutterSide * 0.62);
        }
      }
      for (const s of [-1, 1]) {
        const shutter = this.box(0.1, 0.82, 0.18, wood, front + face * 0.14, 1.62, wz + s * 0.61);
        shutter.rotation.y = face * s * 0.08;
      }
    }

    // Heavy timber fascia protects the roof edge and frames the tiled silhouette.
    for (const sx of [-1, 1]) {
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.22, d + 1.18),
        wood,
      );
      fascia.position.set(cx + sx * (w / 2 + 0.38), H + 0.02, cz);
      fascia.rotation.z = sx < 0 ? slopeAngle : -slopeAngle;
      fascia.castShadow = fascia.receiveShadow = true;
      this.statics.add(fascia);
    }

    // Short overlapping ridge caps replace the exposed timber ridge with aged clay.
    const ridgeCapGeometry = new THREE.CylinderGeometry(0.19, 0.19, 0.86, 12, 1, false);
    for (let rz = -d / 2 - 0.35; rz < d / 2 + 0.35; rz += 0.72) {
      const cap = new THREE.Mesh(ridgeCapGeometry, roof);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(cx, H + roofRise + 0.035, cz + rz);
      cap.castShadow = cap.receiveShadow = true;
      this.statics.add(cap);
    }

    // Door jambs and a weathered lintel remain separate from the moving leaf.
    for (const zSide of [-1, 1]) {
      this.box(0.12, 2.32, 0.13, wood, front + face * 0.1, 1.16, cz + zSide * (door / 2 + 0.04));
    }
    this.box(0.14, 0.14, door + 0.24, wood, front + face * 0.1, 2.34, cz);

    // Swap the complete procedural house shell for the Blender GLB while
    // keeping the exact collider layout and the separately animated door leaf.
    if (this.models.house?.scene) {
      for (const object of this.statics.children.slice(staticStart)) this.statics.remove(object);
      for (const object of this.architectureDetails.children.slice(detailStart)) this.architectureDetails.remove(object);
      const model = this.models.house.scene.clone(true);
      model.name = 'TENEBRIS_Blender_House';
      model.position.set(cx, 0, cz);
      model.rotation.y = face < 0 ? Math.PI : 0;
      model.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          object.raycast = () => {};
        }
      });
      this.architectureDetails.add(model);
    }

    const hinge = new THREE.Group();
    hinge.position.set(front, 0, cz - door / 2);
    this.scene.add(hinge);
    this.box(0.1, 2.26, door - 0.04, wood, 0, 1.15, door / 2, { parent: hinge });

    // Six inset-looking vertical boards, cross braces and hand-set rivets detail the door leaf.
    const doorFace = -face * 0.062;
    for (let plank = 0; plank < 6; plank++) {
      const z = 0.12 + plank * 0.205;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 2.04, 0.18),
        plank % 2 ? this.m.bark : wood,
      );
      board.position.set(doorFace, 1.15, z);
      board.castShadow = board.receiveShadow = true;
      hinge.add(board);
    }
    for (const y of [0.36, 1.93]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.095, door - 0.16), this.m.iron);
      strap.position.set(doorFace * 1.12, y, door / 2);
      strap.castShadow = true;
      hinge.add(strap);
      for (const z of [0.17, door - 0.17]) {
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), this.m.iron);
        rivet.position.set(doorFace * 1.55, y, z);
        hinge.add(rivet);
      }
    }

    const collider = this.collide(front, cz, T, door);
    collider.door = true;
    this.box(0.06, 0.06, 0.16, this.m.bark, 0.08 * face, 1.1, door - 0.2, { parent: hinge });
    const entry = new Door({ hinge, collider, swing: -face * 1.7, open });
    this.doors.push(entry);
    return { door: entry, shelter: { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, door: entry, doorway: { x: front, z: cz }, front, face, cx, cz, eaveY: 3.05, windowOffset: side / 2 + 0.65 } };
  }


  /** Build layered, staggered roof tiles as instanced meshes, not single flat slabs. */
  addRoofTiles(cx, cz, w, d, roofRise, slopeAngle, slopeLength) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.22, -0.31);
    shape.lineTo(-0.22, 0.17);
    shape.quadraticCurveTo(-0.22, 0.27, 0, 0.29);
    shape.quadraticCurveTo(0.22, 0.27, 0.22, 0.17);
    shape.lineTo(0.22, -0.31);
    shape.quadraticCurveTo(0, -0.36, -0.22, -0.31);

    const tileGeometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.012,
      curveSegments: 4,
    });
    // Extrusion becomes the outward-facing thickness of a roof tile.
    tileGeometry.rotateX(-Math.PI / 2);
    tileGeometry.computeVertexNormals();

    for (const side of [-1, 1]) {
      const roofGroup = new THREE.Group();
      roofGroup.position.set(
        cx + side * (w / 4 + 0.2),
        H + roofRise / 2,
        cz,
      );
      roofGroup.rotation.z = side < 0 ? slopeAngle : -slopeAngle;

      const rows = Math.ceil(slopeLength / 0.49);
      const columns = Math.ceil((d + 1.05) / 0.62);
      const count = rows * columns;
      const tiles = new THREE.InstancedMesh(tileGeometry, this.m.roof, count);
      const dummy = new THREE.Object3D();
      let index = 0;

      for (let row = 0; row < rows; row++) {
        const alongSlope = -slopeLength / 2 + (row + 0.5) * (slopeLength / rows);
        for (let column = 0; column < columns; column++) {
          const stagger = row % 2 ? 0.23 : 0;
          const alongRidge = -(d + 1.05) / 2
            + (column + 0.5) * ((d + 1.05) / columns)
            + stagger
            - (row % 2 ? 0.115 : 0);
          const variation = Math.sin((row + 1) * 12.73 + (column + 1) * 4.91);
          dummy.position.set(
            alongSlope,
            0.10 + (variation + 1) * 0.006,
            alongRidge,
          );
          dummy.rotation.set(0, variation * 0.018, variation * 0.012);
          dummy.scale.set(
            0.94 + (variation + 1) * 0.018,
            1,
            0.94 + (Math.cos(variation * 3) + 1) * 0.018,
          );
          dummy.updateMatrix();
          tiles.setMatrixAt(index, dummy.matrix);

          const tint = 0.82 + (Math.sin(index * 19.17) + 1) * 0.075;
          tiles.setColorAt(index, new THREE.Color(tint, tint * 0.99, tint * 0.96));
          index++;
        }
      }

      tiles.instanceMatrix.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
      tiles.castShadow = true;
      tiles.receiveShadow = true;
      tiles.frustumCulled = true;
      roofGroup.add(tiles);
      this.architectureDetails.add(roofGroup);
    }

  }

  /** Add individually shaded, slightly irregular masonry blocks to house exteriors. */
  addHouseStonework(cx, cz, face, w, d, doorWidth) {
    const blockGeometry = new RoundedBoxGeometry(0.59, 0.28, 0.13, 2, 0.035);
    const instances = [];
    const spacing = 0.63;
    const addCourse = (axis, fixed, start, end, outward, rotationY, windowSafe = false) => {
      const rowCount = 9;
      const rows = windowSafe ? [0, 1, 7, 8] : Array.from({ length: rowCount }, (_, i) => i);
      for (const row of rows) {
        const y = 0.19 + row * 0.31;
        const offset = row % 2 ? spacing * 0.5 : 0;
        for (let value = start + 0.34 + offset; value < end - 0.2; value += spacing) {
          const jitter = Math.sin(value * 8.13 + row * 5.71 + fixed * 2.7);
          const object = new THREE.Object3D();
          if (axis === 'x') {
            object.position.set(
              fixed + outward * (0.205 + Math.abs(jitter) * 0.012),
              y + jitter * 0.018,
              value,
            );
          } else {
            object.position.set(
              value,
              y + jitter * 0.018,
              fixed + outward * (0.205 + Math.abs(jitter) * 0.012),
            );
          }
          object.rotation.set(0, rotationY, jitter * 0.018);
          object.scale.set(
            0.94 + (Math.sin(value * 3.1 + row) + 1) * 0.035,
            0.92 + (Math.cos(value * 2.3 - row) + 1) * 0.035,
            0.9 + (Math.sin(row * 7 + value) + 1) * 0.06,
          );
          instances.push(object);
        }
      }
    };

    const backX = cx - face * (w / 2);
    const frontX = cx + face * (w / 2);
    const halfDepth = d / 2;
    const zMin = cz - halfDepth;
    const zMax = cz + halfDepth;

    // Rear wall and both side elevations.
    addCourse('x', backX, zMin, zMax, -face, Math.PI / 2);
    addCourse('z', zMin, cx - w / 2, cx + w / 2, -1, 0);
    addCourse('z', zMax, cx - w / 2, cx + w / 2, 1, 0);

    // Door elevation: avoid the opening and leave the window band unobstructed.
    addCourse('x', frontX, zMin, cz - doorWidth / 2 - 0.08, face, Math.PI / 2, true);
    addCourse('x', frontX, cz + doorWidth / 2 + 0.08, zMax, face, Math.PI / 2, true);

    if (instances.length) {
      const blocks = new THREE.InstancedMesh(
        blockGeometry,
        this.m.stone,
        instances.length,
      );
      instances.forEach((object, index) => {
        object.updateMatrix();
        blocks.setMatrixAt(index, object.matrix);
        const shade = 0.8 + (Math.sin(index * 7.17) + 1) * 0.085;
        blocks.setColorAt(index, new THREE.Color(shade, shade * 0.99, shade * 0.96));
      });
      blocks.instanceMatrix.needsUpdate = true;
      if (blocks.instanceColor) blocks.instanceColor.needsUpdate = true;
      blocks.castShadow = true;
      blocks.receiveShadow = true;
      this.architectureDetails.add(blocks);
    }

  }

  table(x, z) {
    if (this.models.table?.scene) {
      const model = this.models.table.scene.clone(true);
      model.name = 'TENEBRIS_Blender_Table';
      model.position.set(x, 0, z);
      model.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          object.raycast = () => {};
        }
      });
      this.architectureDetails.add(model);
      this.collide(x, z, 1.46, 0.86);
      return;
    }
    const { wood, bark, iron } = this.m;
    // Thick, slightly softened tabletop with individual board seams and a
    // darker perimeter edge instead of one plain floating rectangular slab.
    const top = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.09, 0.86, 3, 0.025), wood);
    top.position.set(x, 0.82, z);
    top.castShadow = top.receiveShadow = true;
    this.statics.add(top);
    for (let i = -1; i <= 1; i++) {
      const seam = this.box(1.34, 0.004, 0.006, bark, x, 0.868, z + i * 0.255);
      seam.castShadow = false;
    }
    for (const side of [-1, 1]) {
      this.box(1.42, 0.035, 0.035, bark, x, 0.765, z + side * 0.395);
      this.box(0.035, 0.035, 0.76, bark, x + side * 0.69, 0.765, z);
    }

    // Four subtly tapered legs with collars, apron rails and a lower stretcher.
    const legPositions = [[-0.61, -0.31], [0.61, -0.31], [-0.61, 0.31], [0.61, 0.31]];
    for (const [dx, dz] of legPositions) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.066, 0.75, 10), wood);
      leg.position.set(x + dx, 0.39, z + dz);
      leg.castShadow = leg.receiveShadow = true;
      this.statics.add(leg);
      this.box(0.105, 0.075, 0.105, bark, x + dx, 0.735, z + dz);
      this.box(0.11, 0.045, 0.11, bark, x + dx, 0.055, z + dz);
    }
    for (const side of [-1, 1]) {
      this.box(1.12, 0.12, 0.055, bark, x, 0.68, z + side * 0.31);
      this.box(0.055, 0.12, 0.56, bark, x + side * 0.61, 0.68, z);
      this.box(1.05, 0.045, 0.045, wood, x, 0.28, z + side * 0.25);
    }
    // Hand-forged corner plates and small nail heads catch candlelight.
    for (const [dx, dz] of legPositions) {
      const plate = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), iron);
      plate.position.set(x + dx * 0.88, 0.72, z + dz * 1.08);
      this.statics.add(plate);
    }
    this.collide(x, z, 1.46, 0.86);
  }

  /** Records where a tree stands; Trees.js draws them all together. */
  tree(x, z, scale = 1) {
    this.trees.push({ x, z, scale });
    this.collide(x, z, 0.5 * scale, 0.5 * scale);
  }

  /** Distant landmark: the chapel and its bell tower. */
  chapel(x, z) {
    const authoredChapel = this.models?.chapel?.scene;
    if (authoredChapel) {
      const model = authoredChapel.clone(true);
      model.name = 'TENEBRIS_Blender_Chapel';
      model.position.set(x, 0, z);
      model.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          object.raycast = () => {};
        }
      });
      this.statics.add(model);
      // Keep the same walkable doorway and collision boundaries as the original shell.
      this.collide(x - 4.72, z, 0.55, 14);
      this.collide(x + 4.72, z, 0.55, 14);
      this.collide(x, z - 6.72, 9.0, 0.55);
      this.collide(x - 3.3, z + 6.72, 3.4, 0.55);
      this.collide(x + 3.3, z + 6.72, 3.4, 0.55);
      this.collide(x - 1.95, z + 8, 0.6, 4.5);
      this.collide(x + 1.95, z + 8, 0.6, 4.5);
      this.collide(x - 1.9, z + 10.15, 0.7, 0.45);
      this.collide(x + 1.9, z + 10.15, 0.7, 0.45);
      return;
    }
    const { stone, roof, wood } = this.m;
    // Build the chapel as a shell, not solid blocks: the aligned entrance can
    // become genuinely walkable when the next chapter opens it.
    this.box(0.55, 7, 14, stone, x - 4.72, 3.5, z, { solid: true });
    this.box(0.55, 7, 14, stone, x + 4.72, 3.5, z, { solid: true });
    this.box(9.0, 7, 0.55, stone, x, 3.5, z - 6.72, { solid: true });
    this.box(3.4, 7, 0.55, stone, x - 3.3, 3.5, z + 6.72, { solid: true });
    this.box(3.4, 7, 0.55, stone, x + 3.3, 3.5, z + 6.72, { solid: true });
    // Upper front lintel closes the wall above the doorway; it is not a floor-level collider.
    this.box(3.2, 2.6, 0.55, stone, x, 5.7, z + 6.72);
    this.box(9.0, 0.16, 13.5, stone, x, 0.08, z);

    // Bell tower side walls and split front piers leave a real doorway aperture.
    this.box(0.6, 14, 4.5, stone, x - 1.95, 7, z + 8, { solid: true });
    this.box(0.6, 14, 4.5, stone, x + 1.95, 7, z + 8, { solid: true });
    this.box(0.7, 14, 0.45, stone, x - 1.9, 7, z + 10.15, { solid: true });
    this.box(0.7, 14, 0.45, stone, x + 1.9, 7, z + 10.15, { solid: true });
    this.box(3.1, 9.6, 0.45, stone, x, 9.2, z + 10.15);

    // Deep buttresses, visible masonry joints and a proper pitched roof.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.box(0.9, 5.4, 1.1, stone, x + sx * 4.65, 2.7, z + sz * 5.9);
      }
      for (const pz of [-4.2, 0, 4.2]) {
        this.box(0.55, 4.5, 0.8, stone, x + sx * 5.05, 2.25, z + pz);
      }
    }

    const rise = 3.0;
    const angle = Math.atan2(rise, 5.25);
    const span = Math.hypot(5.25, rise);
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(span + 0.2, 0.24, 15), roof);
      panel.position.set(x + sx * 2.62, 7 + rise / 2, z);
      panel.rotation.z = sx < 0 ? angle : -angle;
      panel.castShadow = panel.receiveShadow = true;
      this.statics.add(panel);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 15.2, 10), wood);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.set(x, 10.02, z);
    ridge.castShadow = true;
    this.statics.add(ridge);

    // Recessed entrance, worn stone steps and heavy double doors.
    const portal = new THREE.MeshStandardMaterial({ color: 0x111417, roughness: 0.92 });
    this.box(3.1, 4.4, 0.22, portal, x, 2.2, z + 10.34);
    this.box(1.35, 3.65, 0.18, wood, x - 0.68, 1.84, z + 10.43);
    this.box(1.35, 3.65, 0.18, wood, x + 0.68, 1.84, z + 10.43);
    for (const sx of [-1, 1]) {
      this.box(0.35, 4.8, 0.5, stone, x + sx * 1.82, 2.4, z + 10.32);
      this.box(0.18, 0.18, 0.24, wood, x + sx * 0.42, 2.0, z + 10.55);
    }
    for (let i = 0; i < 3; i++) {
      this.box(4.4 - i * 0.35, 0.22, 1.15 - i * 0.22, stone,
        x, 0.12 + i * 0.2, z + 10.9 + i * 0.52);
    }

    // Tall, narrow stained-glass windows set into the side walls.
    const glass = new THREE.MeshStandardMaterial({
      color: 0x263d45,
      emissive: 0x101a20,
      roughness: 0.28,
      metalness: 0.1,
    });
    for (const sx of [-1, 1]) {
      for (const pz of [-4.3, 0, 4.3]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.6), glass);
        win.position.set(x + sx * 5.08, 3.8, z + pz);
        win.rotation.y = sx * Math.PI / 2;
        this.scene.add(win);
        this.box(0.12, 2.85, 0.12, stone, x + sx * 5.13, 3.8, z + pz - 0.52);
        this.box(0.12, 2.85, 0.12, stone, x + sx * 5.13, 3.8, z + pz + 0.52);
      }
    }

    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.6, 7, 4), roof);
    spire.position.set(x, 17.5, z + 8);
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    this.statics.add(spire);

    const window_ = new THREE.Mesh(
      new THREE.CircleGeometry(0.8, 24),
      new THREE.MeshBasicMaterial({ color: 0x8a2a14 }),
    );
    window_.position.set(x, 11, z + 10.27);
    this.scene.add(window_);

    // A dark opening and a small suspended bell shape establish the landmark.
    const opening = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.7),
      new THREE.MeshBasicMaterial({ color: 0x080b0e }),
    );
    opening.position.set(x, 14.0, z + 10.29);
    this.scene.add(opening);
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.52, 0.72, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x4b4332, metalness: 0.7, roughness: 0.48 }),
    );
    bell.position.set(x, 13.8, z + 10.5);
    bell.castShadow = true;
    this.scene.add(bell);
  }
}
