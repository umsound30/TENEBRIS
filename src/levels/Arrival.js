import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Environment } from '../world/Environment.js';
import { Lighting } from '../world/Lighting.js';
import { Weather } from '../world/Weather.js';
import { Puddles } from '../world/Puddles.js';
import { Vegetation } from '../world/Vegetation.js';
import { Clouds } from '../world/Clouds.js';
import { Trees } from '../world/Trees.js';
import { Props } from '../world/Props.js';
import { InteriorDetails } from '../world/InteriorDetails.js';
import { createVintageRadio } from '../world/Radio.js';
import { Nav } from '../enemy/Nav.js';
import { Watcher } from '../enemy/Watcher.js';
import { spatialSound } from '../world/Acoustics.js';

// Chapter 1: the approach road, six village houses, the gate and chapel approach.
export class Arrival {
  spawn = { x: 0, z: 30, yaw: 0 };

  constructor(game) {
    this.game = game;
    const { scene, camera } = game.view;
    const m = game.assets.materials;

    this.env = new Environment(scene, m, game.assets.models);
    this.lighting = new Lighting(scene);
    this.weather = new Weather(scene, camera);
    this.colliders = this.env.colliders;
    const env = this.env;

    env.ground();
    this.puddles = new Puddles(scene, camera);

    // Houses. The first stands open; the rest are shut.
    const houseSpecs = [
      { x: -8.5, z: 9, face: 1, open: true },
      { x: 8.5, z: -4, face: -1 },
      { x: -9, z: -8, face: 1 },
      { x: 9.5, z: 14, face: -1 },
      { x: -9, z: -31, face: 1 },
      { x: 10, z: -34, face: -1 },
    ];
    const houses = houseSpecs.map(({ x, z, face, open }) => env.house(x, z, face, { open: !!open }));
    this.doors = env.doors;
    this.weather.setShelters(houses.map((h) => h.shelter));

    // Furniture and story objects.
    env.table(-9.8, 9);
    env.table(10, -4);

    const metal = new THREE.MeshStandardMaterial({ color: 0x77756d, metalness: 0.8, roughness: 0.4 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xbfae86, roughness: 1, emissive: 0x2a2416 });
    const brass = new THREE.MeshStandardMaterial({ color: 0x9c7430, metalness: 0.8, roughness: 0.55, emissive: 0x1c1304 });

    // A fully modeled wooden tabletop radio replaces the placeholder box and LED.
    const authoredRadio = game.assets.models.radio?.scene;
    this.recorder = authoredRadio
      ? authoredRadio.clone(true)
      : createVintageRadio();
    this.recorder.position.set(-9.8, 0.87, 9);
    // Blender-authored GLB faces the opposite local forward axis to the fallback.
    this.recorder.rotation.y = authoredRadio ? Math.PI - 0.12 : -0.12;
    scene.add(this.recorder);

    this.key = new THREE.Group();
    this.key.position.set(10, 0.89, -4);
    env.box(0.3, 0.05, 0.05, brass, 0, 0, 0, { parent: this.key });
    env.box(0.06, 0.04, 0.12, brass, 0.14, 0, 0.05, { parent: this.key });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 20), brass);
    bow.rotation.x = Math.PI / 2;
    bow.position.x = -0.2;
    this.key.add(bow);
    scene.add(this.key);

    // Signpost and a note at the roadside.
    env.box(0.15, 1.8, 0.15, m.wood, 2.9, 0.9, 22, { solid: true });
    this.sign = env.box(1.4, 0.45, 0.08, m.wood, 2.9, 1.65, 22.1, { parent: scene });
    this.note = env.box(0.3, 0.4, 0.02, paper, 2.9, 1.15, 22.1, { parent: scene });

    // Village wall and gate.
    env.box(28, 4, 1, m.stone, -16.2, 2, -18, { solid: true });
    env.box(28, 4, 1, m.stone, 16.2, 2, -18, { solid: true });
    env.box(1.2, 5.2, 1.4, m.stone, -2.8, 2.6, -18, { solid: true });
    env.box(1.2, 5.2, 1.4, m.stone, 2.8, 2.6, -18, { solid: true });
    env.box(6.8, 0.8, 1.4, m.stone, 0, 5.6, -18);

    // Individually beveled stone courses break the two long gate walls into blocks.
    const gateStoneGeometry = new RoundedBoxGeometry(0.72, 0.34, 0.15, 2, 0.035);
    const gateStoneBlocks = [];
    for (const wallX of [-16.2, 16.2]) {
      for (const face of [-1, 1]) {
        for (let row = 0; row < 10; row++) {
          const y = 0.23 + row * 0.38;
          const stagger = row % 2 ? 0.36 : 0;
          for (let column = 0; column < 37; column++) {
            const x = wallX - 13.55 + column * 0.75 + stagger;
            if (x < wallX - 13.8 || x > wallX + 13.8) continue;
            const variation = Math.sin(x * 2.71 + row * 8.3 + face);
            const block = new THREE.Object3D();
            block.position.set(
              x,
              y + variation * 0.014,
              -18 + face * 0.575,
            );
            block.rotation.set(0, face < 0 ? Math.PI : 0, variation * 0.012);
            block.scale.set(
              0.94 + (Math.sin(x * 1.7) + 1) * 0.035,
              0.93 + (Math.cos(row * 2.4 + x) + 1) * 0.035,
              0.94,
            );
            gateStoneBlocks.push(block);
          }
        }
      }
    }

    const gateMasonry = new THREE.InstancedMesh(
      gateStoneGeometry,
      m.stone,
      gateStoneBlocks.length,
    );
    gateStoneBlocks.forEach((block, index) => {
      block.updateMatrix();
      gateMasonry.setMatrixAt(index, block.matrix);
      const shade = 0.82 + (Math.sin(index * 5.13) + 1) * 0.07;
      gateMasonry.setColorAt(index, new THREE.Color(shade, shade * 0.99, shade * 0.96));
    });
    gateMasonry.instanceMatrix.needsUpdate = true;
    if (gateMasonry.instanceColor) gateMasonry.instanceColor.needsUpdate = true;
    gateMasonry.castShadow = true;
    gateMasonry.receiveShadow = true;
    gateMasonry.name = 'TENEBRIS_Gate_Masonry';
    scene.add(gateMasonry);

    const iron = new THREE.MeshStandardMaterial({
      color: 0x202326,
      metalness: 0.82,
      roughness: 0.38,
    });
    const wornIron = new THREE.MeshStandardMaterial({
      color: 0x41403a,
      metalness: 0.68,
      roughness: 0.62,
    });
    const gateBolt = new THREE.SphereGeometry(0.045, 10, 8);
    const spearTip = new THREE.ConeGeometry(0.072, 0.22, 7);
    const collar = new THREE.TorusGeometry(0.064, 0.014, 6, 14);
    const scroll = new THREE.TorusGeometry(0.32, 0.032, 7, 24);

    this.leaves = [-1, 1].map((s) => {
      const hinge = new THREE.Group();
      hinge.position.set(s * 2.2, 0, -18);

      for (let i = 0; i < 8; i++) {
        const x = -s * (0.14 + i * 0.28);
        env.box(0.07, 3.6, 0.07, iron, x, 1.8, 0, { parent: hinge });

        const point = new THREE.Mesh(spearTip, iron);
        point.position.set(x, 3.72, 0);
        point.castShadow = true;
        hinge.add(point);

        for (const y of [0.42, 3.17]) {
          const ring = new THREE.Mesh(collar, wornIron);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(x, y, 0);
          ring.castShadow = true;
          hinge.add(ring);
        }
      }

      for (const y of [0.4, 1.8, 3.2]) {
        env.box(2.2, 0.11, 0.12, iron, -s * 1.1, y, 0, { parent: hinge });
      }

      // A diagonal brace, double hinge straps and aged rivets give the leaf a
      // forged, load-bearing construction rather than a flat grid of bars.
      const brace = env.box(2.45, 0.075, 0.11, wornIron, -s * 1.08, 1.8, 0.075, { parent: hinge });
      brace.rotation.z = Math.atan2(2.55, -s * 2.2);

      for (const y of [0.58, 1.78, 2.98]) {
        env.box(0.17, 0.5, 0.14, wornIron, 0, y, 0.09, { parent: hinge });
        for (const side of [-1, 1]) {
          const rivet = new THREE.Mesh(gateBolt, iron);
          rivet.position.set(side * 0.055, y, 0.18);
          rivet.castShadow = true;
          hinge.add(rivet);
        }
      }

      const ornament = new THREE.Mesh(scroll, wornIron);
      ornament.position.set(-s * 1.12, 1.8, 0.09);
      ornament.castShadow = true;
      hinge.add(ornament);

      scene.add(hinge);
      return hinge;
    });

    // Cut-stone caps and bases finish the gate piers.
    for (const x of [-2.8, 2.8]) {
      env.box(1.52, 0.24, 1.72, m.stone, x, 5.32, -18);
      env.box(1.52, 0.22, 1.72, m.stone, x, 0.12, -18);
    }

    const lockBrass = new THREE.MeshStandardMaterial({
      color: 0x8e6c35,
      metalness: 0.72,
      roughness: 0.42,
    });
    this.lock = env.box(
      0.28, 0.32, 0.16,
      lockBrass, 0, 1.45, -17.9,
      { parent: scene },
    );

    const shackle = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.022, 8, 20),
      iron,
    );
    shackle.position.set(0, 0.2, 0.015);
    this.lock.add(shackle);

    const keyholePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.16, 0.025),
      wornIron,
    );
    keyholePlate.position.set(0, -0.035, 0.095);
    this.lock.add(keyholePlate);

    const keyhole = new THREE.Mesh(
      new THREE.CircleGeometry(0.025, 12),
      new THREE.MeshBasicMaterial({ color: 0x101214 }),
    );
    keyhole.position.set(0, -0.035, 0.11);
    this.lock.add(keyhole);

    this.gateCollider = env.collide(0, -18, 4.4, 0.4);

    // Boundaries, so the player cannot wander into the void.
    env.collide(-30.5, 0, 1, 130);
    env.collide(30.5, 0, 1, 130);
    env.collide(0, 40, 62, 1);
    // The playable village continues beyond the first gate to the chapel approach.
    env.collide(0, -78, 62, 1);

    env.chapel(0, -62);
    const props = new Props(env);
    this.furnish(props);
    this.hideSpots = props.hideSpots;
    this.interiors = new InteriorDetails({ game, env, lighting: this.lighting, houses: houseSpecs });

    for (let i = 0; i < 90; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (14 + Math.random() * 22);
      env.tree(x, 44 - Math.random() * 100, 0.8 + Math.random() * 0.8);
    }
    for (const [x, z] of [[-4.5, 27], [5, 17], [-4.2, -1], [4.6, -13]]) env.tree(x, z, 0.9);

    this.lighting.lantern(-3, 3.4, -16.9, 12);
    this.lighting.lantern(3, 3.4, -16.9, 12);
    env.box(0.14, 0.04, 0.14, metal, -9.8, 0.88, 9.3);
    this.lighting.lantern(-9.8, 0.99, 9.3, 2.5);
    this.lighting.lantern(2.9, 2.1, 22.2, 4);

    env.bake();
    const isClear = (x, z, margin) =>
      Math.abs(x) > 2.3 + margin &&
      !houses.some(({ shelter: h }) => x > h.minX - margin && x < h.maxX + margin && z > h.minZ - margin && z < h.maxZ + margin) &&
      !this.colliders.some((c) => x > c.minX - margin && x < c.maxX + margin && z > c.minZ - margin && z < c.maxZ + margin);
    this.vegetation = new Vegetation(scene, isClear);
    const bark = new THREE.MeshStandardMaterial({
      map: m.bark.map,
      normalMap: m.bark.normalMap,
      roughnessMap: m.bark.roughnessMap,
      roughness: 0.98,
      color: 0xb8a89a,
    });
    bark.normalScale.set(0.7, 0.7);
    new Trees(scene, env.trees, bark, this.vegetation.uniforms, game.assets.models.tree);
    this.clouds = new Clouds(scene, camera);
    this.watcher = new Watcher(game, new Nav(this.colliders, this.doors));

    this.bindInteractions();
    this.reset();
  }

  bindInteractions() {
    const g = this.game;
    const bind = (object, prompt, action) => {
      object.userData.interact = { prompt, action };
    };

    bind(this.note, () => 'Read the note', () => g.story.readNote());
    bind(this.sign, () => 'Read the sign', () => g.dialogue.say('', 'VEYR. Someone has scratched out the distance.'));
    bind(this.recorder, () => 'Play the recording', () => g.story.playRecording());
    bind(this.key, () => 'Take the brass key', () => g.story.takeKey());
    for (const spot of this.hideSpots) {
      bind(spot, () => g.player.hiding ? 'Leave hiding place' : 'Hide in wardrobe', () => {
        if (g.player.hiding) g.player.exitHide();
        else g.player.enterHide(spot.userData.hidePosition);
      });
    }
    for (const door of this.doors) {
      bind(door.hinge, () => (door.open ? 'Close the door' : 'Open the door'), () => this.useDoor(door));
    }
    const gatePrompt = () => {
      if (this.gateOpen) return '';
      return g.inventory.has('gateKey') ? 'Unlock the gate' : 'Examine the gate';
    };
    for (const part of [...this.leaves, this.lock]) bind(part, gatePrompt, () => g.story.useGate());
  }

  openGate(silent = false) {
    this.gateOpen = true;
    this.gateCollider.off = true;
    this.lock.visible = false;
    if (!silent) {
      const { player } = this.game;
      const source = spatialSound(0, -18, player.x, player.z, player.yaw);
      this.game.audio.creak(0.8 + source.gain * 0.2, source.pan);
    }
  }

  useDoor(door) {
    const g = this.game;
    const { player } = g;
    const beast = this.watcher;
    if (door.open && (door.blockedBy(player.x, player.z) || (beast.active && door.blockedBy(beast.x, beast.z)))) return;
    door.set(!door.open);
    // Crouching eases the door, so it moves slowly and quietly.
    door.speed = player.crouched ? 1.4 : 3;
    const source = spatialSound(door.hinge.position.x, door.hinge.position.z, player.x, player.z, player.yaw, 18);
    g.audio.creak((player.crouched ? 0.25 : 1) * Math.max(0.12, source.gain), source.pan);
    g.noise(door.hinge.position.x, door.hinge.position.z, player.crouched ? 3.5 : 13, {
      kind: 'door', confidence: player.crouched ? 0.28 : 0.76,
    });
  }

  restoreDoors(states) {
    states?.forEach((open, i) => this.doors[i]?.set(open, true));
  }

  reset() {
    this.gateOpen = false;
    this.gateCollider.off = false;
    this.lock.visible = true;
    this.key.visible = true;
    this.doors.forEach((d) => d.set(d.initial, true));
    this.leaves.forEach((l) => (l.rotation.y = 0));
    this.watcher.reset();
    this.vegetation.grass.clear();
  }

  update(dt, time) {
    this.lighting.update(time);
    this.weather.update(dt);
    // Feed the live weather gust into tree and bush vertex animation.
    this.vegetation.uniforms.uWind.value = 0.72 + (this.weather.wind / 3.4) * 0.65;
    this.puddles.update(time);
    const { state, player, view, audio } = this.game;
    const indoorMix = this.weather.getIndoorMix(player.x, player.z);
    audio.updateEnvironment(dt, {
      indoors: indoorMix, rain: 1, wind: 0.72,
      playerX: player.x, playerZ: player.z, yaw: player.yaw,
      playing: state === 'playing',
    });
    const { grass } = this.vegetation;
    if (state === 'playing') {
      if (player.height < 0.1) grass.press(player.x, player.z, player.crouched ? 1 : 0.75);
      if (this.watcher.active) grass.press(this.watcher.x, this.watcher.z, 0.95);
    }
    const playing = state === 'playing';
    this.vegetation.push(0, player.x, player.z, playing);
    this.vegetation.push(1, this.watcher.x ?? 0, this.watcher.z ?? 0, playing && this.watcher.active);
    this.vegetation.update(dt, time, view.camera.position);
    this.clouds.update(time);
    this.doors.forEach((d) => d.update(dt));
    const ease = Math.min(1, dt * 1.6);
    this.leaves.forEach((leaf, i) => {
      const target = this.gateOpen ? (i ? -1.6 : 1.6) : 0;
      leaf.rotation.y += (target - leaf.rotation.y) * ease * 0.6;
    });
  }

  furnish(p) {
    // House with the recording
    p.bed(-10.2, 11.7); p.hearth(-11.1, 7.4); p.chair(-8.9, 9.9, 2.4); p.chair(-8, 7.2, 1, true);
    p.shelf(-8, 5.8); p.wardrobe(-7, 12.05); p.rugAt(-8.2, 9); p.barrel(-10.9, 6.1);
    // House with the key
    p.bed(10.2, -1.3); p.hearth(10.3, -7.1); p.chair(9, -3.2, -1.2); p.chair(7.6, -5.4, 0.4, true);
    p.shelf(8, -0.8); p.chest(7, -6.9); p.wardrobe(7.2, -1); p.rugAt(8.2, -4);
    // The other houses: places to slip into and shut the door
    for (const [x, z, s] of [[-9, -8, -1], [9.5, 14, 1], [-9, -31, -1], [10, -34, 1]]) {
      p.bed(x + s * 1.2, z + 2.6); p.wardrobe(x + s * 1.9, z - 2.8); p.chest(x - s * 0.4, z - 2.9);
      p.shelf(x - s * 0.3, z + 3.25, 1.4); p.chair(x, z + 0.6, [0.35, 2.1, 4.4, 5.2][Math.abs(Math.round(x + z)) % 4], Math.abs(Math.round(x - z)) % 2 === 0);
      p.crate(x + s * 2.3, z + 0.3, 0.6); p.rugAt(x, z);
    }
    // Outdoors
    p.well(-6.5, -13.5); p.cart(5, 6); p.cart(-13, 19);
    p.woodpile(-13.3, 9); p.woodpile(13.6, -4);
    p.barrel(-4.8, 12.9); p.barrel(-4.6, 4.9); p.barrel(4.8, -8.4); p.barrel(4.9, 18.2); p.barrel(-4.9, -4);
    p.crate(-4.8, 5.8); p.crate(4.8, -0.2); p.crate(4.9, -1.1, 0.55); p.crate(4.8, -0.2, 0.5, 0.7); p.crate(-5, -11.6, 0.8);
    p.bale(4.4, 10.5, 0.4); p.bale(5.4, 11.3, 1.5); p.bale(-5.2, 17.5, 0.2);
    p.fence(3.6, 24, 3.6, 33); p.fence(-3.6, 19, -3.6, 33); p.fence(-13, 0, -5.5, 0); p.fence(6, 4, 13, 4);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p.grave(-15 - i * 1.5, -5 - j * 2);
    p.scarecrow(13, 24); p.scarecrow(-13, 29);
    p.lampPost(-3.2, 14); p.lampPost(3.2, 2); p.lampPost(-3.2, -10);
    for (let i = 0; i < 50; i++) {
      const s = i % 2 ? 1 : -1;
      p.rock(s * (13 + Math.random() * 15), 36 - Math.random() * 74, 0.2 + Math.random() * 0.4);
    }
  }
}
