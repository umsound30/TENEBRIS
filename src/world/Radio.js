import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Detailed 1930s/40s tabletop receiver. The procedural version is the offline
 * fallback; blender/build_interior_assets.py can export the matching GLB.
 * Front faces +Z so it reads correctly from the room entrance.
 */
export function createVintageRadio() {
  const root = new THREE.Group();
  root.name = 'TENEBRIS_Vintage_Radio';
  const mat = (color, roughness = 0.7, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const walnut = mat(0x4a281b, 0.34);
  const walnutLight = mat(0x75452b, 0.42);
  const dark = mat(0x17191a, 0.56);
  const brass = mat(0x9b7740, 0.32, 0.76);
  const agedBrass = mat(0x66502e, 0.58, 0.68);
  const cloth = mat(0x88745a, 0.98);
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x9b9a73, roughness: 0.22, metalness: 0.08,
    transparent: true, opacity: 0.82, clearcoat: 0.55,
  });
  const glow = new THREE.MeshBasicMaterial({ color: 0xd2a75d });

  const add = (geometry, material, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const rounded = (w, h, d, r, material, x, y, z, parent = root) =>
    add(new RoundedBoxGeometry(w, h, d, 3, r), material, x, y, z, parent);
  const cylinder = (radius, depth, material, x, y, z, axis = 'z', parent = root) => {
    const mesh = add(new THREE.CylinderGeometry(radius, radius, depth, 24), material, x, y, z, parent);
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    return mesh;
  };

  // Solid cabinet, stepped veneer frame and inset front fascia.
  rounded(0.72, 0.47, 0.39, 0.055, walnut, 0, 0.265, 0);
  rounded(0.68, 0.43, 0.025, 0.035, walnutLight, 0, 0.265, 0.205);
  rounded(0.635, 0.385, 0.018, 0.025, dark, 0, 0.265, 0.224);
  for (const x of [-0.315, 0.315]) {
    rounded(0.026, 0.405, 0.035, 0.012, brass, x, 0.265, 0.239);
  }
  rounded(0.61, 0.022, 0.025, 0.01, walnutLight, 0, 0.46, 0.229);
  rounded(0.61, 0.022, 0.025, 0.01, walnutLight, 0, 0.07, 0.229);

  // Speaker basket, cloth backing, brass rim and fine woven grille.
  cylinder(0.142, 0.018, agedBrass, -0.155, 0.315, 0.251);
  cylinder(0.126, 0.012, cloth, -0.155, 0.315, 0.265);
  const rim = add(new THREE.TorusGeometry(0.139, 0.009, 8, 48), brass, -0.155, 0.315, 0.276);
  rim.castShadow = true;
  for (let i = -5; i <= 5; i++) {
    const offset = i * 0.019;
    const span = Math.sqrt(Math.max(0.001, 0.119 * 0.119 - offset * offset)) * 2;
    const horizontal = rounded(span, 0.0038, 0.003, 0.001, agedBrass, -0.155, 0.315 + offset, 0.278);
    horizontal.castShadow = false;
    const vertical = rounded(0.0038, span, 0.003, 0.001, agedBrass, -0.155 + offset, 0.315, 0.278);
    vertical.castShadow = false;
  }
  cylinder(0.025, 0.006, brass, -0.155, 0.315, 0.283);

  // Glass-covered horizontal tuning scale with printed band divisions.
  rounded(0.245, 0.102, 0.012, 0.012, agedBrass, 0.175, 0.365, 0.25);
  rounded(0.224, 0.078, 0.009, 0.008, dark, 0.175, 0.365, 0.259);
  rounded(0.208, 0.057, 0.006, 0.004, glow, 0.175, 0.365, 0.264);
  rounded(0.204, 0.052, 0.004, 0.003, glass, 0.175, 0.365, 0.269);
  for (let i = 0; i <= 12; i++) {
    const x = 0.078 + i * 0.0162;
    const tick = rounded(0.0025, i % 3 === 0 ? 0.022 : 0.012, 0.002, 0.001, dark, x, 0.371, 0.273);
    tick.castShadow = false;
  }
  const pointer = rounded(0.003, 0.037, 0.002, 0.001, brass, 0.157, 0.364, 0.275);
  pointer.castShadow = false;
  for (let i = 0; i < 3; i++) {
    const band = rounded(0.18, 0.0025, 0.0015, 0.0008, agedBrass, 0.175, 0.345 + i * 0.009, 0.274);
    band.castShadow = false;
  }

  // Two real control shafts, knurled rings and inset knob faces.
  for (const x of [-0.255, 0.285]) {
    cylinder(0.047, 0.018, agedBrass, x, 0.145, 0.252);
    cylinder(0.037, 0.026, brass, x, 0.145, 0.27);
    cylinder(0.029, 0.014, dark, x, 0.145, 0.29);
    const index = rounded(0.004, 0.018, 0.002, 0.001, brass, x, 0.145, 0.3);
    index.castShadow = false;
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      const notch = rounded(0.004, 0.009, 0.002, 0.001, agedBrass,
        x + Math.cos(angle) * 0.04, 0.145 + Math.sin(angle) * 0.04, 0.284);
      notch.castShadow = false;
    }
  }

  // Small maker's plate, switch, screws and lower ventilation slots.
  rounded(0.12, 0.026, 0.008, 0.004, agedBrass, 0.015, 0.115, 0.252);
  for (let i = 0; i < 5; i++) {
    const slot = rounded(0.012, 0.003, 0.002, 0.001, dark, -0.02 + i * 0.018, 0.113, 0.259);
    slot.castShadow = false;
  }
  for (const x of [-0.294, 0.294]) {
    for (const y of [0.095, 0.435]) {
      cylinder(0.008, 0.004, brass, x, y, 0.25);
    }
  }
  const indicator = add(new THREE.SphereGeometry(0.009, 12, 8), new THREE.MeshBasicMaterial({ color: 0xb34a25 }), 0.02, 0.155, 0.266);
  indicator.scale.set(1, 1, 0.45);

  // Four rubber feet and a top carry handle.
  for (const x of [-0.27, 0.27]) {
    for (const z of [-0.13, 0.13]) {
      rounded(0.09, 0.035, 0.07, 0.012, dark, x, 0.035, z);
    }
  }
  const handle = add(new THREE.TorusGeometry(0.13, 0.012, 8, 24, Math.PI), walnutLight, 0, 0.51, -0.02);
  handle.rotation.z = Math.PI;
  handle.scale.set(1.2, 0.72, 1);

  // A short telescopic aerial and trailing cloth-covered power lead.
  const aerialBase = cylinder(0.012, 0.04, brass, 0.27, 0.51, -0.08, 'y');
  aerialBase.rotation.set(0, 0, -0.18);
  const aerial = add(new THREE.CylinderGeometry(0.003, 0.006, 0.34, 8), agedBrass, 0.305, 0.665, -0.08);
  aerial.rotation.z = -0.18;
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.25, 0.12, -0.15),
    new THREE.Vector3(-0.34, 0.09, -0.18),
    new THREE.Vector3(-0.4, 0.07, -0.26),
    new THREE.Vector3(-0.42, 0.045, -0.34),
  ]);
  add(new THREE.TubeGeometry(cordCurve, 18, 0.006, 6, false), dark, 0, 0, 0);

  root.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return root;
}
