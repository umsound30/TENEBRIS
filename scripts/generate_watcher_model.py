#!/usr/bin/env python3
"""Generate TENEBRIS's self-authored rigged Watcher GLB and skin PBR maps.

Requirements: Python 3.10+, numpy, Pillow, trimesh.
The generated GLB contains its geometry, materials, textures, node rig and
six animation clips. No external asset download is required.
"""
from __future__ import annotations
import json, math, struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import trimesh

ROOT = Path(__file__).resolve().parents[1]
MAT_DIR = ROOT / 'public' / 'assets' / 'materials'
MODEL_DIR = ROOT / 'public' / 'assets' / 'models'
MODEL_DIR.mkdir(parents=True, exist_ok=True)
MAT_DIR.mkdir(parents=True, exist_ok=True)
RNG = np.random.default_rng(240631)

# ---------- original, tileable creature-skin PBR maps ----------
def make_skin_maps(size: int = 1024) -> None:
    broad = np.asarray(Image.fromarray(RNG.integers(0, 256, (32, 32), dtype=np.uint8)).resize((size, size), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(5)), dtype=np.float32) / 255 - .5
    medium = np.asarray(Image.fromarray(RNG.integers(0, 256, (128, 128), dtype=np.uint8)).resize((size, size), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(1.1)), dtype=np.float32) / 255 - .5
    fine = RNG.normal(0, 1, (size, size)).astype(np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    veins = np.sin((xx * .040) + np.sin(yy * .012) * 2.8 + medium * 7.0)
    pores = (RNG.random((size, size)) > .997).astype(np.float32)
    height = .50 + broad * .18 + medium * .10 + fine * .012 + veins * .018 - pores * .09
    height = np.clip(height, 0, 1)
    shade = 77 + broad * 25 + medium * 24 + fine * 3.2 + veins * 3.5 - pores * 28
    # Cold grey-brown skin with a subtle desaturated olive undertone.
    rgb = np.stack([shade * 1.02, shade * .99, shade * .94], axis=-1)
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    Image.fromarray(rgb, 'RGB').save(MAT_DIR / 'watcher-albedo.jpg', quality=91, optimize=True)

    dy, dx = np.gradient(height)
    strength = 7.5
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal = np.stack([(nx / norm + 1) * 127.5, (ny / norm + 1) * 127.5, (nz / norm + 1) * 127.5], axis=-1)
    Image.fromarray(np.clip(normal, 0, 255).astype(np.uint8), 'RGB').save(MAT_DIR / 'watcher-normal.png', optimize=True)

    rough = 222 + broad * 16 + medium * 12 + fine * 2
    Image.fromarray(np.clip(rough, 0, 255).astype(np.uint8), 'L').save(MAT_DIR / 'watcher-roughness.jpg', quality=90, optimize=True)

# ---------- geometry helpers ----------
def unit_sphere(subdivisions=2):
    return trimesh.creation.icosphere(subdivisions=subdivisions, radius=1.0)

SPHERE = unit_sphere(2)
CONE = trimesh.creation.cone(radius=1.0, height=1.0, sections=10)


def part(shape, material, pos, scale, rot=(0, 0, 0)):
    geom = (SPHERE if shape == 'sphere' else CONE).copy()
    unit = np.asarray(geom.vertices, dtype=np.float32)
    if shape == 'sphere':
        uv = np.column_stack([
            np.arctan2(unit[:, 2], unit[:, 0]) / (2 * math.pi) + .5,
            np.arcsin(np.clip(unit[:, 1], -1, 1)) / math.pi + .5,
        ]).astype(np.float32)
    else:
        angle = np.arctan2(unit[:, 1], unit[:, 0])
        uv = np.column_stack([angle / (2 * math.pi) + .5, unit[:, 2] + .5]).astype(np.float32)
    geom.visual = trimesh.visual.texture.TextureVisuals(uv=uv)
    transform = trimesh.transformations.euler_matrix(*rot, axes='sxyz')
    transform[:3, :3] = transform[:3, :3] @ np.diag(scale)
    transform[:3, 3] = pos
    geom.apply_transform(transform)
    return material, geom


def group_geometry(parts):
    result = {}
    for material, geom in parts:
        result.setdefault(material, []).append(geom)
    merged = {}
    for material, geoms in result.items():
        merged[material] = trimesh.util.concatenate(geoms)
        merged[material].vertex_normals
    return merged

# ---------- glTF binary builder ----------
bin_data = bytearray()
buffer_views, accessors, meshes, nodes = [], [], [], []
node_names = {}

def append_blob(blob: bytes, target=None):
    while len(bin_data) % 4:
        bin_data.append(0)
    offset = len(bin_data)
    bin_data.extend(blob)
    view = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(blob)}
    if target is not None:
        view['target'] = target
    buffer_views.append(view)
    return len(buffer_views) - 1


def add_accessor(array, component_type, type_name, target=None, with_bounds=False):
    array = np.ascontiguousarray(array)
    view = append_blob(array.tobytes(), target)
    acc = {'bufferView': view, 'componentType': component_type, 'count': int(array.shape[0]), 'type': type_name}
    if with_bounds:
        acc['min'] = np.min(array, axis=0).astype(float).tolist()
        acc['max'] = np.max(array, axis=0).astype(float).tolist()
    accessors.append(acc)
    return len(accessors) - 1


def add_mesh(name, by_material):
    primitives = []
    for material, geom in by_material.items():
        vertices = np.asarray(geom.vertices, dtype=np.float32)
        normals = np.asarray(geom.vertex_normals, dtype=np.float32)
        faces = np.asarray(geom.faces, dtype=np.uint32).reshape(-1)
        pos_acc = add_accessor(vertices, 5126, 'VEC3', 34962, True)
        normal_acc = add_accessor(normals, 5126, 'VEC3', 34962)
        uv = getattr(geom.visual, 'uv', None)
        if uv is None or len(uv) != len(vertices):
            uv = np.column_stack([vertices[:, 0] * 2 + .5, vertices[:, 1] * 2 + .5]).astype(np.float32)
        uv_acc = add_accessor(np.asarray(uv, dtype=np.float32), 5126, 'VEC2', 34962)
        index_acc = add_accessor(faces, 5125, 'SCALAR', 34963)
        primitives.append({'attributes': {'POSITION': pos_acc, 'NORMAL': normal_acc, 'TEXCOORD_0': uv_acc}, 'indices': index_acc, 'material': material})
    meshes.append({'name': name, 'primitives': primitives})
    return len(meshes) - 1


def add_node(name, parent=None, translation=(0, 0, 0), rotation=(0, 0, 0, 1), scale=(1, 1, 1), mesh=None):
    node = {'name': name, 'translation': list(map(float, translation)), 'rotation': list(map(float, rotation)), 'scale': list(map(float, scale))}
    if mesh is not None:
        node['mesh'] = mesh
    nodes.append(node)
    idx = len(nodes) - 1
    node_names[name] = idx
    if parent is not None:
        nodes[parent].setdefault('children', []).append(idx)
    return idx


def make_node_mesh(name, parent, parts, translation=(0, 0, 0)):
    geometry = group_geometry(parts)
    mesh_idx = add_mesh(name + '_Mesh', geometry)
    return add_node(name, parent, translation=translation, mesh=mesh_idx)

def make_custom_mesh(name, parent, geometry, material):
    mesh_idx = add_mesh(name + '_Mesh', {material: geometry})
    return add_node(name, parent, mesh=mesh_idx)

# Matrices / materials. Skin maps are embedded into GLB below.
make_skin_maps()

# Create image payloads and buffer views.
albedo_path = MAT_DIR / 'watcher-albedo.jpg'
normal_path = MAT_DIR / 'watcher-normal.png'
rough_path = MAT_DIR / 'watcher-roughness.jpg'
images_meta = []
for path, mime in [(albedo_path, 'image/jpeg'), (normal_path, 'image/png'), (rough_path, 'image/jpeg')]:
    view = append_blob(path.read_bytes())
    images_meta.append({'bufferView': view, 'mimeType': mime, 'name': path.stem})

sampler = {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}
textures = [{'sampler': 0, 'source': 0}, {'sampler': 0, 'source': 1}, {'sampler': 0, 'source': 2}]
materials = [
    {'name': 'Watcher Skin - Mottled PBR', 'pbrMetallicRoughness': {'baseColorFactor': [0.84, 0.82, 0.77, 1], 'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .93, 'metallicRoughnessTexture': {'index': 2}}, 'normalTexture': {'index': 1, 'scale': .82}, 'doubleSided': False},
    {'name': 'Deep Recess - Matte Charcoal', 'pbrMetallicRoughness': {'baseColorFactor': [.025, .023, .022, 1], 'metallicFactor': 0, 'roughnessFactor': .99}},
    {'name': 'Old Bone - Desaturated Ivory', 'pbrMetallicRoughness': {'baseColorFactor': [.42, .39, .32, 1], 'metallicFactor': 0, 'roughnessFactor': .82}},
    {'name': 'Wet Membrane - Dark Umber', 'pbrMetallicRoughness': {'baseColorFactor': [.075, .045, .038, 1], 'metallicFactor': 0, 'roughnessFactor': .68}},
    {'name': 'Tattered Woven Shroud', 'pbrMetallicRoughness': {'baseColorFactor': [.075, .071, .064, 1], 'metallicFactor': 0, 'roughnessFactor': .99}, 'doubleSided': True},
]

# Scene root and pelvis/spine hierarchy.
root = add_node('Watcher_Rig_Root', translation=(0, .035, 0))
pelvis = add_node('Pelvis_Pivot', root, (0, 1.04, 0))
make_node_mesh('Pelvis_Core', pelvis, [
    part('sphere', 0, (0, 0, 0), (.18, .24, .125)),
    part('sphere', 0, (0, .10, .015), (.16, .15, .13)),
])
# A single two-sided, folded skirt shell breaks the bare mannequin silhouette.
# Its lower edge varies around the circumference to create torn fabric points.
cloth_segments, cloth_rows = 64, 9
cloth_vertices = []
cloth_faces = []
for row in range(cloth_rows):
    v = row / (cloth_rows - 1)
    for seg in range(cloth_segments):
        angle = 2 * math.pi * seg / cloth_segments
        hem = -.52 + .075 * math.sin(angle * 7 + .4) + .035 * math.sin(angle * 13)
        radius = .19 + .075 * v + .018 * math.sin(angle * 5 + v * 8) + .008 * math.sin(angle * 11 - v * 5)
        y = .07 + (hem - .07) * v + .012 * math.sin(angle * 6 + v * 9) * v
        cloth_vertices.append([radius * math.cos(angle), y, radius * math.sin(angle)])
for row in range(cloth_rows - 1):
    for seg in range(cloth_segments):
        nxt = (seg + 1) % cloth_segments
        a = row * cloth_segments + seg
        b = row * cloth_segments + nxt
        c = (row + 1) * cloth_segments + nxt
        d = (row + 1) * cloth_segments + seg
        cloth_faces.extend([[a, b, d], [b, c, d]])
cloth = trimesh.Trimesh(vertices=np.asarray(cloth_vertices), faces=np.asarray(cloth_faces), process=False)
cloth.fix_normals()
cloth_uv = np.asarray([[seg / cloth_segments, row / (cloth_rows - 1)] for row in range(cloth_rows) for seg in range(cloth_segments)], dtype=np.float32)
cloth.visual = trimesh.visual.texture.TextureVisuals(uv=cloth_uv)
make_custom_mesh('Ragged_Waist_Shroud', pelvis, cloth, 4)
spine = add_node('Spine_Pivot', pelvis, (0, .16, .015))
make_node_mesh('Ribcage_and_Vertebrae', spine, [
    part('sphere', 0, (0, .18, .015), (.205, .30, .135)),
    part('sphere', 0, (0, .38, .025), (.24, .18, .15)),
    *[part('sphere', 0, (side * (.13 + i * .004), .16 + i * .055, .07), (.07, .035, .065), (0, 0, side * .22)) for i in range(6) for side in (-1, 1)],
    *[part('sphere', 1, (0, .04 + i * .09, -.13), (.035, .07, .035)) for i in range(7)],
    *[part('cone', 1, (side * .02, -.01 + i * .10, -.15), (.045, .16 + (i % 2) * .035, .045), (side * .22, 0, side * .15)) for i, side in enumerate([1, -1, 1, -1, 1, -1, 1])],
])
# Collar, shoulders and long articulated arms.
shoulders = {}
for side, label in [(-1, 'L'), (1, 'R')]:
    sh = add_node(f'Shoulder_{label}_Pivot', spine, (side * .235, .36, .02))
    shoulders[label] = sh
    make_node_mesh(f'UpperArm_{label}', sh, [
        part('sphere', 0, (0, -.27, 0), (.092, .34, .09)),
        part('sphere', 0, (side * .035, -.04, 0), (.13, .13, .12)),
        part('sphere', 1, (side * .018, -.16, -.077), (.035, .16, .03)),
    ])
    elbow = add_node(f'Elbow_{label}_Pivot', sh, (0, -.54, 0))
    make_node_mesh(f'Forearm_{label}', elbow, [
        part('sphere', 0, (0, -.265, .015), (.069, .32, .074)),
        part('sphere', 3, (0, -.08, .075), (.072, .11, .035)),
        part('sphere', 1, (side * .02, -.30, -.045), (.022, .20, .023)),
    ])
    wrist = add_node(f'Wrist_{label}_Pivot', elbow, (0, -.55, .02))
    hand_parts = [part('sphere', 0, (0, -.045, .035), (.072, .10, .055))]
    for finger in range(4):
        fx = (finger - 1.5) * .034
        hand_parts += [part('sphere', 0, (fx, -.13, .055), (.018, .105, .018)), part('cone', 1, (fx, -.245, .075), (.014, .075, .014), (math.pi, 0, 0))]
    hand_parts += [part('sphere', 0, (side * -.065, -.09, .025), (.025, .075, .025))]
    make_node_mesh(f'Hand_{label}', wrist, hand_parts)

# Neck and head rig.
neck = add_node('Neck_Pivot', spine, (0, .54, .03))
make_node_mesh('Neck_Stack', neck, [
    *[part('sphere', 0, (0, i * .075, 0), (.095 - i * .008, .105, .09 - i * .006)) for i in range(4)],
    *[part('sphere', 1, (side * .07, .12, -.035), (.022, .11, .025)) for side in (-1, 1)],
])
head = add_node('Head_Pivot', neck, (0, .27, .02))
make_node_mesh('Skull_and_Facial_Plates', head, [
    part('sphere', 0, (0, 0, .01), (.175, .205, .17)),
    part('sphere', 0, (0, -.075, .125), (.115, .10, .085)),
    *[part('sphere', 1, (side * .071, .025, .158), (.053, .061, .027)) for side in (-1, 1)],
    *[part('sphere', 3, (side * .071, .022, .184), (.032, .035, .014)) for side in (-1, 1)],
    *[part('cone', 0, (side * .205, .075, -.005), (.065, .17, .055), (0, 0, -side * .92)) for side in (-1, 1)],
    *[part('sphere', 1, (side * .205, .07, .04), (.036, .06, .018)) for side in (-1, 1)],
    part('sphere', 1, (0, -.015, .19), (.048, .055, .022)),
])
jaw = add_node('Jaw_Pivot', head, (0, -.105, .125))
make_node_mesh('Lower_Jaw_and_Teeth', jaw, [
    part('sphere', 0, (0, -.055, .015), (.105, .052, .08)),
    *[part('cone', 2, (x, -.012, .083), (.012, .038, .012), (math.pi, 0, 0)) for x in (-.055, -.018, .018, .055)],
])

# Pelvis-connected legs with independent hip, knee and ankle pivots.
legs = {}
for side, label in [(-1, 'L'), (1, 'R')]:
    hip = add_node(f'Hip_{label}_Pivot', pelvis, (side * .12, -.11, .025))
    legs[label] = hip
    make_node_mesh(f'Thigh_{label}', hip, [
        part('sphere', 0, (0, -.29, 0), (.091, .34, .09)),
        part('sphere', 0, (side * .018, -.08, .015), (.105, .13, .10)),
    ])
    knee = add_node(f'Knee_{label}_Pivot', hip, (0, -.56, .01))
    make_node_mesh(f'Shin_{label}', knee, [
        part('sphere', 0, (0, 0, 0), (.086, .09, .082)),
        part('sphere', 0, (0, -.18, .005), (.069, .20, .072)),
        part('sphere', 1, (0, -.10, -.055), (.028, .12, .022)),
    ])
    ankle = add_node(f'Ankle_{label}_Pivot', knee, (0, -.37, .035))
    foot_parts = [part('sphere', 0, (0, .01, .105), (.085, .045, .17))]
    for toe in range(3):
        tx = (toe - 1) * .046
        foot_parts += [part('sphere', 0, (tx, .008, .21), (.028, .027, .085)), part('cone', 1, (tx, .006, .29), (.019, .055, .019), (math.pi / 2, 0, 0))]
    make_node_mesh(f'Foot_{label}', ankle, foot_parts)

# Additional static plates and tendon forms attached to spine for silhouette richness.
make_node_mesh('Dorsal_Plates', spine, [
    *[part('cone', 1, (side * .13, .04 + i * .105, -.13), (.035, .14 + (i % 2) * .04, .035), (side * .12, 0, side * .4)) for i, side in enumerate([-1, 1, -1, 1, -1, 1])],
    *[part('sphere', 3, (side * .19, .37, -.015), (.07, .18, .055), (0, 0, side * .22)) for side in (-1, 1)],
])

# ---------- animation clips (skeletal node transforms) ----------
def quat_from_euler(x, y, z):
    q = trimesh.transformations.quaternion_from_euler(x, y, z, axes='sxyz') # w, x, y, z
    return [float(q[1]), float(q[2]), float(q[3]), float(q[0])]

clips = []
def add_clip(name, times, tracks):
    samplers, channels = [], []
    time_acc = add_accessor(np.asarray(times, dtype=np.float32), 5126, 'SCALAR', with_bounds=True)
    for node_name, keys in tracks.items():
        values = np.asarray([quat_from_euler(*e) for e in keys], dtype=np.float32)
        out_acc = add_accessor(values, 5126, 'VEC4')
        sampler_idx = len(samplers)
        samplers.append({'input': time_acc, 'output': out_acc, 'interpolation': 'LINEAR'})
        channels.append({'sampler': sampler_idx, 'target': {'node': node_names[node_name], 'path': 'rotation'}})
    clips.append({'name': name, 'samplers': samplers, 'channels': channels})

add_clip('Idle', [0, .7, 1.4, 2.1, 2.8], {
    'Spine_Pivot': [(0,0,0), (.025,0,.012), (0,0,0), (-.018,0,-.01), (0,0,0)],
    'Neck_Pivot': [(0,0,0), (.012,.025,.008), (0,-.025,0), (-.01,.012,-.008), (0,0,0)],
    'Head_Pivot': [(0,0,0), (.01,.025,0), (0,-.025,.008), (-.008,0,-.008), (0,0,0)],
    'Jaw_Pivot': [(0,0,0), (.035,0,0), (0,0,0), (.018,0,0), (0,0,0)],
})
add_clip('Listen', [0, .35, .75, 1.1, 1.5], {
    'Spine_Pivot': [(-.08,0,0), (-.10,0,.015), (-.055,0,-.018), (-.09,0,0), (-.08,0,0)],
    'Neck_Pivot': [(0,0,0), (.08,-.12,.10), (.04,.20,-.12), (.08,-.18,.12), (0,0,0)],
    'Head_Pivot': [(0,0,0), (.04,-.30,.12), (.02,.42,-.16), (.06,-.26,.12), (0,0,0)],
    'Shoulder_L_Pivot': [(0,0,0), (-.05,0,-.06), (0,0,0), (-.03,0,-.04), (0,0,0)],
    'Shoulder_R_Pivot': [(0,0,0), (-.03,0,.05), (0,0,0), (-.05,0,.03), (0,0,0)],
})
add_clip('Stalk', [0, .25, .5, .75, 1.0], {
    'Pelvis_Pivot': [(.05,0,0), (.04,0,0), (.05,0,0), (.04,0,0), (.05,0,0)],
    'Spine_Pivot': [(-.14,0,0), (-.13,0,.015), (-.15,0,0), (-.13,0,-.015), (-.14,0,0)],
    'Hip_L_Pivot': [(.34,0,0), (0,0,0), (-.34,0,0), (0,0,0), (.34,0,0)],
    'Hip_R_Pivot': [(-.34,0,0), (0,0,0), (.34,0,0), (0,0,0), (-.34,0,0)],
    'Knee_L_Pivot': [(-.28,0,0), (-.10,0,0), (0,0,0), (-.1,0,0), (-.28,0,0)],
    'Knee_R_Pivot': [(0,0,0), (-.1,0,0), (-.28,0,0), (-.1,0,0), (0,0,0)],
    'Shoulder_L_Pivot': [(-.22,0,-.04), (.03,0,-.04), (.22,0,-.04), (.03,0,-.04), (-.22,0,-.04)],
    'Shoulder_R_Pivot': [(.22,0,.04), (.03,0,.04), (-.22,0,.04), (.03,0,.04), (.22,0,.04)],
    'Elbow_L_Pivot': [(-.16,0,0), (-.22,0,0), (-.16,0,0), (-.22,0,0), (-.16,0,0)],
    'Elbow_R_Pivot': [(-.22,0,0), (-.16,0,0), (-.22,0,0), (-.16,0,0), (-.22,0,0)],
})
add_clip('Sprint', [0, .16, .32, .48, .64], {
    'Pelvis_Pivot': [(.12,0,0), (.08,0,0), (.12,0,0), (.08,0,0), (.12,0,0)],
    'Spine_Pivot': [(-.25,0,0), (-.22,0,.025), (-.25,0,0), (-.22,0,-.025), (-.25,0,0)],
    'Hip_L_Pivot': [(.68,0,0), (0,0,0), (-.68,0,0), (0,0,0), (.68,0,0)],
    'Hip_R_Pivot': [(-.68,0,0), (0,0,0), (.68,0,0), (0,0,0), (-.68,0,0)],
    'Knee_L_Pivot': [(-.65,0,0), (-.12,0,0), (0,0,0), (-.12,0,0), (-.65,0,0)],
    'Knee_R_Pivot': [(0,0,0), (-.12,0,0), (-.65,0,0), (-.12,0,0), (0,0,0)],
    'Shoulder_L_Pivot': [(-.52,0,-.10), (.12,0,-.08), (.52,0,-.10), (.12,0,-.08), (-.52,0,-.10)],
    'Shoulder_R_Pivot': [(.52,0,.10), (.12,0,.08), (-.52,0,.10), (.12,0,.08), (.52,0,.10)],
    'Elbow_L_Pivot': [(-.38,0,0), (-.55,0,0), (-.38,0,0), (-.55,0,0), (-.38,0,0)],
    'Elbow_R_Pivot': [(-.55,0,0), (-.38,0,0), (-.55,0,0), (-.38,0,0), (-.55,0,0)],
})
add_clip('Search', [0, .45, .9, 1.35, 1.8, 2.25], {
    'Spine_Pivot': [(-.08,0,0), (-.10,0,.025), (-.08,0,0), (-.1,0,-.025), (-.08,0,0), (-.08,0,0)],
    'Neck_Pivot': [(0,0,0), (.02,-.16,.06), (.03,.14,-.06), (.02,-.12,.06), (0,.1,0), (0,0,0)],
    'Head_Pivot': [(0,0,0), (.04,-.48,.10), (.02,.50,-.12), (.05,-.40,.12), (0,.22,-.05), (0,0,0)],
    'Jaw_Pivot': [(0,0,0), (.045,0,0), (0,0,0), (.035,0,0), (0,0,0), (0,0,0)],
})
add_clip('Attack', [0, .18, .36, .56, .82], {
    'Pelvis_Pivot': [(.04,0,0), (.12,0,0), (.18,0,0), (-.08,0,0), (0,0,0)],
    'Spine_Pivot': [(-.12,0,0), (-.32,0,0), (-.48,0,0), (.10,0,0), (0,0,0)],
    'Shoulder_L_Pivot': [(-.2,0,-.08), (-.78,0,-.25), (-.95,0,-.35), (-.2,0,-.08), (0,0,0)],
    'Shoulder_R_Pivot': [(-.2,0,.08), (-.78,0,.25), (-.95,0,.35), (-.2,0,.08), (0,0,0)],
    'Head_Pivot': [(0,0,0), (.18,0,0), (.30,0,0), (-.08,0,0), (0,0,0)],
    'Jaw_Pivot': [(0,0,0), (.2,0,0), (.34,0,0), (.08,0,0), (0,0,0)],
})

# Build glTF document and GLB container.
gltf = {
    'asset': {'version': '2.0', 'generator': 'TENEBRIS procedural character pipeline 1.0'},
    'scene': 0,
    'scenes': [{'name': 'TENEBRIS Watcher', 'nodes': [root]}],
    'nodes': nodes,
    'meshes': meshes,
    'materials': materials,
    'samplers': [sampler],
    'textures': textures,
    'images': images_meta,
    'bufferViews': buffer_views,
    'accessors': accessors,
    'animations': clips,
    'buffers': [{'byteLength': 0}],
}
while len(bin_data) % 4:
    bin_data.append(0)
gltf['buffers'][0]['byteLength'] = len(bin_data)
json_bytes = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
while len(json_bytes) % 4:
    json_bytes += b' '
while len(bin_data) % 4:
    bin_data.append(0)
# GLB v2 header + JSON chunk + BIN chunk.
total = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
out = bytearray(struct.pack('<4sII', b'glTF', 2, total))
out.extend(struct.pack('<I4s', len(json_bytes), b'JSON'))
out.extend(json_bytes)
out.extend(struct.pack('<I4s', len(bin_data), b'BIN\x00'))
out.extend(bin_data)
path = MODEL_DIR / 'watcher.glb'
path.write_bytes(out)
print(f'Generated {path} ({len(out):,} bytes) with {len(nodes)} nodes, {len(meshes)} meshes and {len(clips)} clips.')
