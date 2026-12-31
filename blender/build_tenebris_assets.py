# TENEBRIS Blender asset pipeline
# Run from repository root:
#   blender --background --python blender/build_tenebris_assets.py
#
# Produces optimized, local GLB assets for the browser game. All hero assets
# are original models; PBR surface treatment follows the open CC0 material
# workflow used by Poly Haven. The script also rebuilds the radio GLB.

import bpy
import math
import os
import runpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "assets", "models")
TEX = os.path.join(ROOT, "public", "assets", "materials")
os.makedirs(OUT, exist_ok=True)

def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

def make_mat(name, color, rough=0.8, metal=0.0, texture=None):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if texture:
        base_path = os.path.join(TEX, texture + "-albedo.webp")
        normal_path = os.path.join(TEX, texture + "-normal.png")
        rough_path = os.path.join(TEX, texture + "-roughness.webp")
        if os.path.exists(base_path):
            image = bpy.data.images.load(base_path, check_existing=True)
            node = nodes.new("ShaderNodeTexImage")
            node.image = image
            node.label = "PBR Base Color"
            links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
        if os.path.exists(rough_path):
            image = bpy.data.images.load(rough_path, check_existing=True)
            node = nodes.new("ShaderNodeTexImage")
            node.image = image
            node.image.colorspace_settings.name = "Non-Color"
            node.label = "PBR Roughness"
            links.new(node.outputs["Color"], bsdf.inputs["Roughness"])
        if os.path.exists(normal_path):
            image = bpy.data.images.load(normal_path, check_existing=True)
            image.colorspace_settings.name = "Non-Color"
            tex_node = nodes.new("ShaderNodeTexImage")
            tex_node.image = image
            tex_node.label = "PBR Normal"
            normal = nodes.new("ShaderNodeNormalMap")
            links.new(tex_node.outputs["Color"], normal.inputs["Color"])
            links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

WOOD = None
STONE = None
PLASTER = None
ROOF = None
BARK = None
IRON = None
GLASS = None
FABRIC = None
LEAF = None
SKIN = None
DARK = None
BRASS = None

def materials():
    global WOOD, STONE, PLASTER, ROOF, BARK, IRON, GLASS, FABRIC, LEAF, SKIN, DARK, BRASS
    WOOD = make_mat("Aged walnut and structural timber", (0.24, 0.12, 0.065), 0.78, texture="wood")
    STONE = make_mat("Weathered village limestone", (0.39, 0.37, 0.32), 0.94, texture="stone")
    PLASTER = make_mat("Damp lime plaster", (0.39, 0.38, 0.32), 0.96, texture="plaster")
    ROOF = make_mat("Rain-darkened clay roof", (0.28, 0.13, 0.085), 0.9, texture="roof")
    BARK = make_mat("Old tree bark", (0.25, 0.16, 0.095), 0.96, texture="bark")
    IRON = make_mat("Forged aged iron", (0.075, 0.08, 0.08), 0.62, 0.72)
    GLASS = make_mat("Smoked window glass", (0.055, 0.09, 0.11), 0.2, 0.2)
    FABRIC = make_mat("Dusty natural linen", (0.36, 0.32, 0.27), 0.98)
    LEAF = make_mat("Wet dark foliage", (0.09, 0.13, 0.07), 0.94)
    SKIN = make_mat("Pale weathered creature surface", (0.28, 0.29, 0.27), 0.88, texture="bark")
    DARK = make_mat("Deep shadow material", (0.012, 0.015, 0.016), 0.95)
    BRASS = make_mat("Tarnished brass", (0.34, 0.23, 0.09), 0.36, 0.78)

def cube(name, loc, dims, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft worn manufactured edges", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return obj

def sphere(name, loc, scale, mat, segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

def cylinder(name, loc, radius, depth, mat, vertices=24, axis="Z", radius_top=None):
    if radius_top is None:
        radius_top = radius
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius_top, depth=depth, location=loc)
    obj = bpy.context.object
    obj.name = name
    if axis == "Y":
        obj.rotation_euler[0] = math.pi / 2
    obj.data.materials.append(mat)
    bevel = obj.modifiers.new("Edge softening", "BEVEL")
    bevel.width = min(0.012, radius * 0.18)
    bevel.segments = 2
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

def between(name, start, end, radius, mat, radius_end=None, vertices=16):
    a, b = Vector(start), Vector(end)
    delta = b - a
    obj = cylinder(name, (a + b) / 2, radius, delta.length, mat, vertices, radius_top=radius_end or radius * 0.72)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    return obj

def torus(name, loc, major, minor, mat, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=36, minor_segments=10, major_radius=major, minor_radius=minor, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj

def export_asset(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    if objects:
        bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, name + ".glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_nla_strips=False,
        export_all_actions=True,
    )
    print("Exported", name, "objects:", len(objects))

def export_current(name):
    export_asset(name, list(bpy.context.scene.objects))

def build_house():
    clear_scene()
    materials()
    made = []
    def add(obj):
        made.append(obj)
        return obj

    # Main shell: six-by-seven metre footprint, three metre walls, open doorway.
    add(cube("Rear stone wall", (-3.0, 0, 1.5), (0.3, 7.0, 3.0), STONE, 0.035))
    add(cube("North stone wall", (0, -3.5, 1.5), (6.0, 0.3, 3.0), STONE, 0.035))
    add(cube("South stone wall", (0, 3.5, 1.5), (6.0, 0.3, 3.0), STONE, 0.035))
    add(cube("Front wall left of doorway", (3.0, -2.075, 1.5), (0.3, 2.85, 3.0), STONE, 0.025))
    add(cube("Front wall right of doorway", (3.0, 2.075, 1.5), (0.3, 2.85, 3.0), STONE, 0.025))
    add(cube("Front lintel", (3.0, 0, 2.92), (0.34, 1.35, 0.16), WOOD, 0.025))
    add(cube("Interior plaster rear", (-2.82, 0, 1.5), (0.035, 6.7, 2.8), PLASTER, 0.012))
    add(cube("Interior plaster north", (0, -3.32, 1.5), (5.65, 0.035, 2.8), PLASTER, 0.012))
    add(cube("Interior plaster south", (0, 3.32, 1.5), (5.65, 0.035, 2.8), PLASTER, 0.012))
    add(cube("Interior timber floor", (0, 0, 0.035), (5.7, 6.7, 0.07), WOOD, 0.018))
    for row in range(13):
        y = -3.1 + row * 0.515
        add(cube("Individual worn floorboard", (0, y, 0.079), (5.55, 0.49, 0.018), WOOD, 0.006))
        for x in (-2.55, 2.55):
            add(cylinder("Floorboard nail", (x, y, 0.092), 0.012, 0.006, IRON, 10))

    # Corner posts, wall plates, lintels and visible interior roof framing.
    for x in (-2.78, 2.78):
        for y in (-3.25, 3.25):
            add(cube("Heavy oak corner post", (x, y, 1.5), (0.19, 0.19, 3.15), WOOD, 0.025))
    for y in (-3.25, 0, 3.25):
        add(cube("Interior roof tie beam", (0, y, 2.83), (5.55, 0.16, 0.18), WOOD, 0.025))
    for x in (-2.25, 2.25):
        for y in (-2.6, 2.6):
            add(between("Diagonal roof brace", (x, y, 2.4), (x * 0.62, y, 3.7), 0.075, WOOD))

    # Gable end triangles at each end of the ridge.
    for x in (-3.0, 3.0):
        verts = [
            (x - 0.16, -3.5, 3.0), (x - 0.16, 3.5, 3.0), (x - 0.16, 0, 5.15),
            (x + 0.16, -3.5, 3.0), (x + 0.16, 3.5, 3.0), (x + 0.16, 0, 5.15),
        ]
        faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
        mesh = bpy.data.meshes.new("Gable stone mesh")
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(STONE)
        obj = bpy.data.objects.new("Stone gable", mesh)
        bpy.context.collection.objects.link(obj)
        add(obj)

    # Pitched roof planes and individually staggered clay tiles.
    angle = math.atan2(2.15, 3.4)
    for side in (-1, 1):
        panel = add(cube("Roof underlay", (side * 1.72, 0, 4.075), (3.95, 7.9, 0.16), ROOF, 0.025))
        panel.rotation_euler[1] = side * angle
        for row in range(9):
            distance = 0.24 + row * 0.39
            x = side * distance
            z = 5.13 - distance * (2.15 / 3.4) + 0.12
            for col in range(17):
                y = -3.75 + col * 0.47 + (0.22 if row % 2 else 0)
                if y > 3.82:
                    continue
                tile = add(cube("Hand-laid clay roof tile", (x, y, z), (0.43, 0.53, 0.075), ROOF, 0.045))
                tile.rotation_euler[1] = side * angle
                tile.rotation_euler[0] = (math.sin(row * 4.1 + col * 2.7) * 0.012)
        for y in (-3.85, 3.85):
            add(between("Exposed roof rafter", (side * 3.45, y, 2.93), (0, y, 5.08), 0.075, WOOD))
    add(cylinder("Ridge timber", (0, 0, 5.12), 0.13, 7.9, WOOD, 12, "Y"))
    for y in [i * 0.7 - 3.5 for i in range(11)]:
        cap = add(cylinder("Overlapping ridge cap", (0, y, 5.18), 0.19, 0.82, ROOF, 16, "Y"))
        cap.rotation_euler[1] = math.pi / 2

    # Stone courses, varied blocks and mortar-like dark joints.
    for wall_x, outward in [(-3.18, -1), (3.18, 1)]:
        for row in range(8):
            z = 0.22 + row * 0.34
            for col in range(12):
                y = -3.25 + col * 0.58 + (0.29 if row % 2 else 0)
                if wall_x > 0 and abs(y) < 0.76 and z < 2.65:
                    continue
                block = add(cube("Irregular limestone facing block",
                    (wall_x, y, z + math.sin(col * 3 + row) * 0.018),
                    (0.12, 0.54, 0.28), STONE, 0.035))
                block.rotation_euler[0] = math.sin(col * 7 + row) * 0.012

    # Front windows: dark inset panes, muntins, sills and hinged shutters.
    for y in (-2.22, 2.22):
        add(cube("Smoked window glass", (3.19, y, 1.65), (0.035, 0.88, 0.9), GLASS, 0.015))
        for dy in (-0.49, 0.49):
            add(cube("Window oak jamb", (3.24, y + dy, 1.65), (0.1, 0.09, 1.05), WOOD, 0.018))
        for z in (1.12, 2.18):
            add(cube("Window oak rail", (3.24, y, z), (0.1, 1.05, 0.09), WOOD, 0.018))
        add(cube("Window cross muntin", (3.27, y, 1.65), (0.08, 0.045, 0.9), WOOD, 0.012))
        add(cube("Deep stone window sill", (3.31, y, 1.04), (0.22, 1.16, 0.12), STONE, 0.025))
        for side in (-1, 1):
            shutter = add(cube("Aged timber shutter", (3.05, y + side * 0.62, 1.65), (0.11, 0.22, 0.92), WOOD, 0.02))
            shutter.rotation_euler[2] = side * 0.07
            for z in (1.35, 1.95):
                add(cube("Forged shutter hinge", (3.12, y + side * 0.62, z), (0.035, 0.3, 0.055), IRON, 0.008))

    # Door jambs, stone threshold and timber lintel leave the original door free to animate.
    for y in (-0.72, 0.72):
        add(cube("Door frame post", (3.22, y, 1.15), (0.16, 0.14, 2.3), WOOD, 0.025))
    add(cube("Door frame lintel", (3.22, 0, 2.34), (0.16, 1.55, 0.16), WOOD, 0.025))
    add(cube("Stone door threshold", (3.05, 0, 0.12), (0.42, 1.45, 0.22), STONE, 0.025))
    export_asset("house", made)

def build_tree():
    clear_scene()
    materials()
    made = []
    # Broad buttress roots and a tapering, irregular trunk.
    add = made.append
    add(cylinder("Main trunk", (0, 0, 2.0), 0.34, 4.0, BARK, 18, radius_top=0.19))
    for i in range(7):
        a = i * math.tau / 7
        start = (math.cos(a) * 0.08, math.sin(a) * 0.08, 0.32)
        end = (math.cos(a) * 0.95, math.sin(a) * 0.95, 0.03)
        add(between("Buttress root", start, end, 0.15, BARK, 0.055))
    tips = []
    for i in range(9):
        a = i * math.tau / 9 + 0.2
        start = (math.cos(a) * 0.13, math.sin(a) * 0.13, 2.25 + (i % 3) * 0.28)
        end = (math.cos(a) * (1.0 + (i % 3) * 0.16), math.sin(a) * (1.0 + (i % 3) * 0.16), 3.2 + (i % 4) * 0.22)
        add(between("Forked branch", start, end, 0.11, BARK, 0.035))
        tips.append(end)
    for i in range(7):
        a = i * math.tau / 7
        center = (math.cos(a) * (0.9 + (i % 3) * 0.18), math.sin(a) * (0.9 + (i % 3) * 0.18), 3.65 + (i % 3) * 0.34)
        add(sphere("Layered leaf canopy", center, (1.05, 0.9, 0.82), LEAF, 20, 14))
    add(sphere("Upper canopy", (0, 0, 4.55), (0.92, 0.85, 0.8), LEAF, 20, 14))
    export_asset("tree", made)

def export_simple(name, build):
    clear_scene()
    materials()
    build()
    export_current(name)

def build_table():
    cube("Tabletop", (0, 0, 0.82), (1.48, 0.88, 0.11), WOOD, 0.035)
    for y in (-0.29, 0, 0.29):
        cube("Separate tabletop plank", (0, y, 0.88), (1.4, 0.28, 0.018), WOOD, 0.008)
    for x in (-0.61, 0.61):
        for y in (-0.32, 0.32):
            between("Tapered table leg", (x, y, 0.08), (x * 0.94, y * 0.94, 0.78), 0.065, WOOD, 0.043)
    for y in (-0.32, 0.32):
        cube("Table apron", (0, y, 0.68), (1.15, 0.08, 0.18), BARK, 0.012)
    for x in (-0.61, 0.61):
        cube("Table side apron", (x, 0, 0.68), (0.08, 0.56, 0.18), BARK, 0.012)

def build_chair():
    cube("Seat frame", (0, 0, 0.48), (0.53, 0.5, 0.09), WOOD, 0.025)
    cube("Worn seat cushion", (0, 0, 0.54), (0.48, 0.45, 0.055), FABRIC, 0.045)
    for x in (-0.21, 0.21):
        for y in (-0.19, 0.19):
            between("Splayed chair leg", (x * 1.12, y * 1.12, 0.04), (x, y, 0.46), 0.035, WOOD, 0.024)
    for x in (-0.22, 0.22):
        between("Back upright", (x, -0.2, 0.49), (x, -0.2, 1.0), 0.035, WOOD)
    cube("Upper back rail", (0, -0.2, 0.96), (0.52, 0.075, 0.1), BARK, 0.02)
    cube("Lower back rail", (0, -0.2, 0.67), (0.48, 0.07, 0.08), BARK, 0.015)
    for x in (-0.14, 0, 0.14):
        between("Turned back spindle", (x, -0.2, 0.69), (x, -0.2, 0.93), 0.018, WOOD, 0.012)
    for y in (-0.16, 0.16):
        cube("Chair stretcher", (0, y, 0.2), (0.37, 0.04, 0.04), BARK, 0.008)

def build_bed():
    cube("Bed base", (0, 0, 0.32), (2.05, 1.05, 0.35), WOOD, 0.035)
    cube("Mattress", (0.02, 0, 0.56), (1.92, 0.96, 0.2), FABRIC, 0.07)
    cube("Folded quilt", (0.32, 0, 0.68), (1.25, 0.94, 0.06), FABRIC, 0.045)
    cube("Headboard", (-0.98, 0, 0.77), (0.12, 1.12, 0.92), WOOD, 0.035)
    cube("Headboard inset", (-0.91, 0, 0.8), (0.035, 0.78, 0.58), BARK, 0.018)
    for y in (-0.42, 0.42):
        sphere("Headboard finial", (-0.97, y, 1.28), (0.08, 0.08, 0.08), BRASS)
    cube("Pillow", (-0.63, 0, 0.7), (0.43, 0.64, 0.12), FABRIC, 0.07)
    for x in (-0.82, 0.82):
        for y in (-0.42, 0.42):
            between("Bed foot", (x, y, 0.03), (x, y, 0.34), 0.06, WOOD, 0.045)

def build_wardrobe():
    cube("Wardrobe carcass", (0, 0, 1.05), (1.18, 0.62, 2.1), WOOD, 0.035)
    cube("Wardrobe crown", (0, 0, 2.15), (1.28, 0.7, 0.13), BARK, 0.025)
    cube("Wardrobe plinth", (0, 0, 0.08), (1.22, 0.67, 0.16), BARK, 0.02)
    for x in (-0.29, 0.29):
        cube("Raised panel door", (x, -0.325, 1.1), (0.54, 0.055, 1.82), WOOD, 0.025)
        cube("Door inset panel", (x, -0.36, 1.14), (0.4, 0.018, 1.48), BARK, 0.018)
        for z in (0.38, 1.88):
            cube("Panel cross rail", (x, -0.378, z), (0.45, 0.025, 0.06), WOOD, 0.012)
        for z in (0.8, 1.35):
            cube("Forged hinge", (x + (0.23 if x < 0 else -0.23), -0.39, z), (0.045, 0.025, 0.16), IRON, 0.008)
        cylinder("Bakelite door knob", (x + (0.12 if x < 0 else -0.12), -0.405, 1.08), 0.035, 0.045, BRASS, axis="Y")
    cube("Wardrobe top moulding", (0, -0.02, 2.23), (1.32, 0.74, 0.055), WOOD, 0.018)

def build_chest():
    cube("Chest body", (0, 0, 0.24), (0.96, 0.6, 0.46), WOOD, 0.035)
    cube("Chest lid", (0, 0, 0.51), (1.02, 0.66, 0.12), BARK, 0.04)
    cube("Chest inset lid", (0, 0, 0.58), (0.86, 0.5, 0.025), WOOD, 0.012)
    for x in (-0.43, 0.43):
        cube("Corner iron strap", (x, -0.31, 0.3), (0.07, 0.035, 0.42), IRON, 0.008)
        for z in (0.12, 0.48):
            sphere("Forged rivet", (x, -0.335, z), (0.018, 0.01, 0.018), BRASS, 10, 8)
    cube("Lock plate", (0, -0.34, 0.31), (0.13, 0.025, 0.17), IRON, 0.012)
    sphere("Lock boss", (0, -0.365, 0.32), (0.035, 0.018, 0.035), BRASS)

def build_shelf():
    cube("Shelf backboard", (0, 0.12, 1.0), (1.9, 0.08, 1.35), WOOD, 0.02)
    for z in (0.48, 1.1, 1.68):
        cube("Thick shelf", (0, -0.02, z), (2.0, 0.38, 0.08), BARK, 0.018)
    for x in (-0.84, 0.84):
        cube("Shelf side stile", (x, 0.0, 1.08), (0.09, 0.25, 1.45), WOOD, 0.015)
    for z in (0.48, 1.1, 1.68):
        for x in (-0.7, 0.7):
            between("Forged shelf bracket", (x, 0.12, z - 0.3), (x, -0.1, z - 0.03), 0.022, IRON)
    # Bottles and pottery are attached to the shelf as separate, reusable props.
    for x, z, radius in [(-0.58, 0.7, 0.07), (-0.28, 0.72, 0.09), (0.28, 1.32, 0.08), (0.58, 1.9, 0.07)]:
        cylinder("Old glass bottle", (x, -0.04, z), radius, 0.25, GLASS, vertices=18)
        cylinder("Bottle neck", (x, -0.04, z + 0.15), radius * 0.42, 0.1, GLASS, vertices=14)
        cylinder("Bottle cork", (x, -0.04, z + 0.21), radius * 0.3, 0.035, BARK, vertices=10)

def build_crate():
    cube("Heavy crate body", (0, 0, 0.4), (0.8, 0.8, 0.8), WOOD, 0.025)
    for z in (0.08, 0.72):
        for y in (-0.42, 0.42):
            cube("Crate front cross batten", (0, y, z), (0.86, 0.075, 0.09), BARK, 0.012)
        for x in (-0.42, 0.42):
            cube("Crate side cross batten", (x, 0, z), (0.075, 0.86, 0.09), BARK, 0.012)
    for x in (-0.31, 0.31):
        for z in (0.14, 0.66):
            sphere("Crate iron nail", (x, -0.465, z), (0.018, 0.012, 0.018), IRON, 10, 8)

def build_barrel():
    cylinder("Coopered barrel body", (0, 0, 0.48), 0.29, 0.94, WOOD, 32, radius_top=0.25)
    for i in range(16):
        a = i * math.tau / 16
        x, y = math.cos(a) * 0.28, math.sin(a) * 0.28
        between("Individual barrel stave", (x, y, 0.08), (x * 0.9, y * 0.9, 0.88), 0.022, BARK, 0.018, 8)
    for z, radius in ((0.18, 0.29), (0.78, 0.26)):
        torus("Forged iron barrel hoop", (0, 0, z), radius, 0.024, IRON)

def build_cart():
    cube("Cart bed", (0, 0, 0.78), (1.35, 2.1, 0.16), WOOD, 0.025)
    for side in (-1, 1):
        cube("Cart side wall", (side * 0.64, 0, 1.03), (0.1, 2.05, 0.48), WOOD, 0.02)
        for y in (-0.85, -0.25, 0.35, 0.85):
            cube("Cart side plank seam", (side * 0.7, y, 1.03), (0.018, 0.025, 0.42), BARK, 0.005)
        torus("Cart wheel", (side * 0.78, 0.12, 0.48), 0.43, 0.065, BARK, (0, math.pi / 2, 0))
        cylinder("Wheel hub", (side * 0.8, 0.12, 0.48), 0.1, 0.18, IRON, 16, "X")
        for spoke in range(10):
            a = spoke * math.tau / 10
            between("Wheel spoke", (side * 0.78, 0.12, 0.48),
                    (side * 0.78, 0.12 + math.sin(a) * 0.39, 0.48 + math.cos(a) * 0.39),
                    0.025, WOOD, 0.018, 8)
        between("Cart handle shaft", (side * 0.42, -0.9, 0.75), (side * 0.42, -1.85, 0.62), 0.045, WOOD, 0.035)
    cube("Cart front rail", (0, -1.0, 1.0), (1.25, 0.09, 0.4), BARK, 0.015)

def build_well():
    for i in range(16):
        a = i * math.tau / 16
        block = cube("Well stone block",
                     (math.cos(a) * 0.82, math.sin(a) * 0.82, 0.48),
                     (0.46, 0.32, 0.86), STONE, 0.045)
        block.rotation_euler[2] = -a
    for x in (-0.94, 0.94):
        cube("Well timber upright", (x, 0, 1.85), (0.16, 0.18, 2.7), WOOD, 0.025)
    between("Well cross beam", (-1.0, 0, 2.95), (1.0, 0, 2.95), 0.09, WOOD)
    cylinder("Well winding drum", (0, 0, 2.65), 0.1, 1.75, WOOD, 16, "X")
    # Pitched shelter roof.
    for side in (-1, 1):
        panel = cube("Well roof panel", (side * 0.72, 0, 3.25), (1.55, 2.35, 0.12), ROOF, 0.025)
        panel.rotation_euler[1] = side * 0.48
        for row in range(3):
            for col in range(5):
                x = side * (0.25 + row * 0.36)
                y = -0.9 + col * 0.45
                tile = cube("Well clay roof tile", (x, y, 3.34 - abs(x) * 0.42),
                            (0.38, 0.43, 0.06), ROOF, 0.025)
                tile.rotation_euler[1] = side * 0.48

def build_scarecrow():
    between("Scarecrow main post", (0, 0, 0.05), (0, 0, 2.25), 0.055, WOOD, 0.04)
    between("Scarecrow crossbar", (-0.8, 0, 1.65), (0.8, 0, 1.65), 0.045, WOOD)
    sphere("Burlap torso", (0, 0, 1.25), (0.32, 0.22, 0.52), FABRIC)
    sphere("Burlap head", (0, -0.015, 2.0), (0.22, 0.2, 0.24), FABRIC)
    cube("Scarecrow stitched face patch", (0, -0.21, 2.0), (0.16, 0.018, 0.12), BARK, 0.012)
    for side in (-1, 1):
        sphere("Button eye", (side * 0.06, -0.225, 2.04), (0.018, 0.012, 0.018), IRON, 10, 8)
        between("Hanging cloth sleeve", (side * 0.35, 0, 1.58), (side * 0.58, 0, 1.1), 0.11, FABRIC, 0.075)
        for i in range(3):
            between("Straw hand bundle", (side * 0.6, 0, 1.15),
                    (side * (0.72 + i * 0.035), -0.015, 0.9 + i * 0.08), 0.018, BARK, 0.008, 8)
    # A floppy, weather-beaten hat.
    cylinder("Scarecrow hat brim", (0, 0, 2.2), 0.32, 0.055, BARK, 24)
    cylinder("Scarecrow hat crown", (0, 0, 2.36), 0.19, 0.28, BARK, 20, radius_top=0.14)

def build_rock():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(0, 0, 0.45))
    rock = bpy.context.object
    rock.name = "Weathered irregular field stone"
    rock.scale = (0.72, 0.55, 0.42)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    rock.data.materials.append(STONE)
    bevel = rock.modifiers.new("Soft eroded stone edges", "BEVEL")
    bevel.width = 0.025
    bevel.segments = 2
    rock.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")


def build_fence_panel():
    clear_scene()
    materials()
    made = []
    # A weather-worn two-rail panel with split, uneven oak posts and hand-forged nails.
    for x in (-0.46, 0.46):
        post = cube("Rough hewn fence upright", (x, 0, 0.48), (0.105, 0.14, 1.02), BARK, 0.018)
        post.rotation_euler[1] = (0.025 if x < 0 else -0.018)
        made.append(post)
        cap = cube("Cut end grain cap", (x, 0, 1.0), (0.13, 0.17, 0.09), WOOD, 0.018)
        made.append(cap)
    for z in (0.34, 0.72):
        made.append(cube("Split rough fence rail", (0, 0, z), (0.92, 0.095, 0.13), WOOD, 0.018))
    for x in (-0.46, 0.46):
        for z in (0.34, 0.72):
            made.append(sphere("Forged square nail head", (x, -0.078, z), (0.025, 0.012, 0.025), IRON, 12, 8))
    export_asset("fence_panel", made)

def build_gravestone():
    clear_scene()
    materials()
    made = []
    made.append(cube("Buried stone footing", (0, 0, 0.09), (0.66, 0.34, 0.18), STONE, 0.045))
    body = cube("Eroded limestone headstone", (0, 0, 0.48), (0.56, 0.16, 0.78), STONE, 0.075)
    made.append(body)
    made.append(sphere("Rounded worn crown", (0, 0, 0.86), (0.28, 0.085, 0.22), STONE, 24, 16))
    # Recessed central plaque and restrained carved cross.
    made.append(cube("Inset inscription panel", (0, -0.086, 0.49), (0.37, 0.018, 0.48), PLASTER, 0.025))
    made.append(cube("Carved cross upright", (0, -0.101, 0.56), (0.035, 0.012, 0.23), BARK, 0.008))
    made.append(cube("Carved cross arm", (0, -0.102, 0.59), (0.15, 0.012, 0.035), BARK, 0.008))
    export_asset("gravestone", made)

def build_woodpile():
    clear_scene()
    materials()
    made = []
    # Individually cut logs with visible bark, pale end grain and offset stacking.
    for row in range(4):
        count = 6 - row
        for i in range(count):
            x = (i - (count - 1) / 2) * 0.27
            z = 0.13 + row * 0.23
            log = cylinder("Stacked split log", (x, 0, z), 0.13, 1.1, BARK, 16, axis="Y")
            made.append(log)
            for end in (-0.555, 0.555):
                disk = cylinder("Exposed pale cut end", (x, end, z), 0.108, 0.012, WOOD, 16, axis="Y")
                made.append(disk)
    export_asset("woodpile", made)

def build_hay_bale():
    clear_scene()
    materials()
    made = []
    straw = make_mat("Dry straw fibres", (0.48, 0.36, 0.12), 0.98)
    bale = cube("Compressed irregular hay bale", (0, 0, 0.33), (1.2, 0.7, 0.65), straw, 0.12)
    made.append(bale)
    # Dozens of short strands follow the bale surface and catch grazing light.
    for i in range(48):
        x = -0.52 + (i % 12) * 0.095
        z = 0.08 + (i // 12) * 0.17
        strand = between("Loose straw fibre", (x, -0.36, z), (x + 0.035 * math.sin(i), -0.365, z + 0.12), 0.006, straw, 0.003, 6)
        made.append(strand)
    for x in (-0.34, 0, 0.34):
        made.append(between("Twisted binding twine", (x, -0.37, 0.05), (x, -0.37, 0.62), 0.012, BARK, 0.01, 8))
    export_asset("hay_bale", made)

def build_lamp_post():
    clear_scene()
    materials()
    made = []
    made.append(cylinder("Cast iron lamp column", (0, 0, 1.35), 0.065, 2.7, IRON, 20, radius_top=0.035))
    made.append(cylinder("Flared cast iron foot", (0, 0, 0.13), 0.17, 0.26, IRON, 20, radius_top=0.09))
    made.append(between("Curved lamp arm", (0, 0, 2.58), (0.48, 0, 2.9), 0.035, IRON, 0.025, 12))
    made.append(cylinder("Lantern lower housing", (0.48, 0, 2.68), 0.16, 0.12, IRON, 16))
    made.append(cylinder("Lantern upper cap", (0.48, 0, 2.99), 0.16, 0.1, IRON, 16))
    made.append(sphere("Warm frosted lantern glass", (0.48, 0, 2.83), (0.105, 0.105, 0.14), GLASS, 20, 14))
    made.append(torus("Lantern lower rim", (0.48, 0, 2.73), 0.13, 0.018, IRON))
    made.append(torus("Lantern upper rim", (0.48, 0, 2.93), 0.13, 0.018, IRON))
    export_asset("lamp_post", made)


def build_chapel():
    clear_scene()
    materials()
    made = []
    # Original late-medieval village chapel: thick limestone shell, buttresses,
    # deep pointed entrance, tiled roof, stained glass and a tall bell tower.
    # Blender Y=-Z in the exported game axis, so the entrance faces game +Z.
    made.append(cube("North nave wall", (-4.72, 0, 3.5), (0.55, 14, 7), STONE, 0.045))
    made.append(cube("South nave wall", (4.72, 0, 3.5), (0.55, 14, 7), STONE, 0.045))
    made.append(cube("Rear nave wall", (0, 6.72, 3.5), (9.0, 0.55, 7), STONE, 0.045))
    made.append(cube("Front nave left pier", (-3.3, -6.72, 3.5), (3.4, 0.55, 7), STONE, 0.04))
    made.append(cube("Front nave right pier", (3.3, -6.72, 3.5), (3.4, 0.55, 7), STONE, 0.04))
    made.append(cube("Front doorway lintel", (0, -6.72, 5.7), (3.2, 0.55, 2.6), STONE, 0.04))
    made.append(cube("Nave floor", (0, 0, 0.08), (9, 13.5, 0.16), STONE, 0.025))
    # Deep corner buttresses and stone courses.
    for sx in (-1, 1):
        for sy in (-1, 1):
            made.append(cube("Corner buttress", (sx * 4.7, sy * 5.9, 2.7), (0.9, 1.1, 5.4), STONE, 0.06))
        for py in (-4.2, 0, 4.2):
            made.append(cube("Wall pier buttress", (sx * 5.05, py, 2.25), (0.55, 0.8, 4.5), STONE, 0.04))
    # Pitched tiled roof, ridge and exposed end rafters.
    for side in (-1, 1):
        roof = cube("Pitched clay roof", (side * 2.62, 0, 8.5), (6.05, 15, 0.28), ROOF, 0.025)
        roof.rotation_euler[1] = side * math.atan2(3.0, 5.25)
        made.append(roof)
        for py in range(-6, 7, 3):
            rafter = cube("Exposed roof rafter", (side * 2.62, py, 7.15), (5.9, 0.14, 0.16), WOOD, 0.02)
            rafter.rotation_euler[1] = side * math.atan2(3.0, 5.25)
            made.append(rafter)
    made.append(cylinder("Nave ridge beam", (0, 0, 10.02), 0.2, 15.2, WOOD, 12, axis="Y"))
    # Tower shell stands at the entrance end; its doorway remains open.
    made.append(cube("Tower west wall", (-1.95, -8, 7), (0.6, 4.5, 14), STONE, 0.04))
    made.append(cube("Tower east wall", (1.95, -8, 7), (0.6, 4.5, 14), STONE, 0.04))
    made.append(cube("Tower rear wall", (0, -5.75, 7), (3.9, 0.45, 14), STONE, 0.04))
    made.append(cube("Tower front left pier", (-1.9, -10.15, 7), (0.7, 0.45, 14), STONE, 0.04))
    made.append(cube("Tower front right pier", (1.9, -10.15, 7), (0.7, 0.45, 14), STONE, 0.04))
    made.append(cube("Tower upper lintel", (0, -10.15, 9.2), (3.1, 0.45, 9.6), STONE, 0.04))
    # Narrow stained-glass panels and carved stone mullions.
    for sx in (-1, 1):
        for py in (-4.3, 0, 4.3):
            pane = cube("Deep blue stained glass", (sx * 5.08, py, 3.8), (0.035, 0.9, 2.6), GLASS, 0.012)
            made.append(pane)
            for edge in (-1, 1):
                made.append(cube("Stone window jamb", (sx * 5.12, py + edge * 0.52, 3.8), (0.14, 0.12, 2.85), STONE, 0.02))
    # Bell chamber opening, bronze bell and steep slate spire.
    made.append(cube("Dark bell chamber recess", (0, -10.39, 14), (1.15, 0.035, 1.7), DARK, 0.01))
    made.append(cylinder("Suspended chapel bell", (0, -8.0, 13.8), 0.52, 0.72, BRASS, 20, radius_top=0.32))
    spire = bpy.data.objects.new("Tall four-sided slate spire", bpy.data.meshes.new("Spire mesh"))
    bpy.context.collection.objects.link(spire)
    verts = [(-3.6, -11.6, 14), (3.6, -11.6, 14), (3.6, -4.4, 14), (-3.6, -4.4, 14), (0, -8, 21)]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 3, 2, 1)]
    spire.data.from_pydata(verts, [], faces)
    spire.data.materials.append(ROOF)
    made.append(spire)
    for x in (-1.8, 1.8):
        for y in (-10.0, -6.0):
            made.append(cube("Tower corner stone", (x, y, 7), (0.7, 0.75, 14), STONE, 0.035))
    export_asset("chapel", made)

def build_watcher():
    clear_scene()
    materials()
    arm_data = bpy.data.armatures.new("Watcher_Skeleton")
    arm = bpy.data.objects.new("Watcher_Rig", arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    bones = {}
    def bone(name, head, tail, parent=None):
        b = arm_data.edit_bones.new(name)
        b.head = head
        b.tail = tail
        if parent:
            b.parent = arm_data.edit_bones[parent]
            b.use_connect = False
        bones[name] = b

    bone("root", (0, 0, 0), (0, 0, 1.0))
    bone("pelvis", (0, 0, 0.95), (0, 0, 1.35), "root")
    bone("spine", (0, 0, 1.25), (0, 0, 1.92), "pelvis")
    bone("neck", (0, 0, 1.86), (0, 0, 2.18), "spine")
    bone("head", (0, 0, 2.12), (0, 0, 2.48), "neck")
    bone("jaw", (0, -0.05, 2.16), (0, -0.2, 2.02), "head")
    for side, suffix in [(-1, ".L"), (1, ".R")]:
        bone("upper_arm" + suffix, (side * 0.22, 0, 1.84), (side * 0.34, 0, 1.12), "spine")
        bone("forearm" + suffix, (side * 0.34, 0, 1.12), (side * 0.46, -0.02, 0.42), "upper_arm" + suffix)
        bone("thigh" + suffix, (side * 0.12, 0, 1.22), (side * 0.14, 0, 0.66), "pelvis")
        bone("shin" + suffix, (side * 0.14, 0, 0.66), (side * 0.16, -0.04, 0.12), "thigh" + suffix)
        bone("foot" + suffix, (side * 0.16, -0.04, 0.12), (side * 0.16, -0.34, 0.08), "shin" + suffix)
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.show_in_front = True
    arm.data.display_type = "OCTAHEDRAL"

    made = [arm]
    def attach(obj, bone_name):
        world = obj.matrix_world.copy()
        obj.parent = arm
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        obj.matrix_world = world
        made.append(obj)
        return obj

    def body_sphere(name, loc, scale, material, bone_name, segments=28, rings=20):
        return attach(sphere(name, loc, scale, material, segments, rings), bone_name)

    def body_between(name, start, end, radius, material, bone_name, radius_end=None):
        return attach(between(name, start, end, radius, material, radius_end), bone_name)

    # Distinct silhouette: narrow pelvis, forward-canted rib cage, elongated neck.
    body_sphere("Narrow pelvis", (0, 0.02, 1.16), (0.19, 0.15, 0.25), SKIN, "pelvis")
    body_sphere("Long rib cage", (0, -0.015, 1.63), (0.25, 0.18, 0.46), SKIN, "spine")
    body_sphere("Upper shoulder mantle", (0, 0.0, 1.88), (0.34, 0.18, 0.16), SKIN, "spine")
    for i in range(7):
        z = 1.38 + i * 0.085
        radius = 0.205 - i * 0.009
        rib = torus("Raised rib ridge", (0, -0.16, z), radius, 0.018, BARK, (math.pi / 2, 0, 0))
        rib.scale.y = 0.72
        attach(rib, "spine")
    for i in range(7):
        z = 1.34 + i * 0.09
        spike = body_between("Dorsal vertebra ridge", (0, 0.14, z), (0, 0.29, z + 0.04), 0.045, DARK, "spine", 0.012)

    body_between("Long neck", (0, 0, 1.85), (0, 0, 2.23), 0.105, SKIN, "neck", 0.075)
    body_sphere("Elongated skull", (0, -0.015, 2.31), (0.18, 0.17, 0.27), SKIN, "head")
    body_sphere("Facial mask", (0, -0.17, 2.28), (0.13, 0.055, 0.19), PLASTER, "head")
    for side in (-1, 1):
        body_sphere("Deep eye socket", (side * 0.068, -0.22, 2.36), (0.045, 0.025, 0.052), DARK, "head", 16, 12)
        eye_mat = make_mat("Muted amber eye glint " + str(side), (0.34, 0.17, 0.045), 0.3, 0.1)
        bsdf = eye_mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Emission Color"].default_value = (0.28, 0.1, 0.02, 1)
        bsdf.inputs["Emission Strength"].default_value = 0.35
        body_sphere("Distant eye glint", (side * 0.068, -0.246, 2.36), (0.012, 0.008, 0.014), eye_mat, "head", 12, 8)
    body_sphere("Hinged lower mask jaw", (0, -0.17, 2.13), (0.115, 0.08, 0.09), DARK, "jaw")
    body_between("Jaw ridge", (-0.1, -0.19, 2.12), (0.1, -0.19, 2.12), 0.018, BARK, "jaw")

    # Long articulated limbs and asymmetrical joint plates.
    for side, suffix in [(-1, ".L"), (1, ".R")]:
        shoulder = body_sphere("Uneven shoulder plate", (side * 0.25, 0, 1.83), (0.16, 0.17, 0.22), SKIN, "upper_arm" + suffix)
        shoulder.rotation_euler[1] = side * 0.22
        body_between("Upper arm", (side * 0.24, 0, 1.82), (side * 0.34, 0, 1.12), 0.082, SKIN, "upper_arm" + suffix, 0.052)
        body_sphere("Elbow joint", (side * 0.34, 0, 1.12), (0.065, 0.07, 0.07), BARK, "forearm" + suffix)
        body_between("Long forearm", (side * 0.34, 0, 1.1), (side * 0.46, -0.02, 0.42), 0.055, SKIN, "forearm" + suffix, 0.028)
        body_sphere("Palm", (side * 0.46, -0.03, 0.37), (0.075, 0.055, 0.095), SKIN, "forearm" + suffix)
        for finger in range(4):
            fx = side * (0.43 + finger * 0.022)
            body_between("Long finger", (fx, -0.04, 0.35), (fx + side * 0.018, -0.12, 0.16), 0.014, SKIN, "forearm" + suffix, 0.008)
        body_between("Thigh", (side * 0.12, 0, 1.22), (side * 0.14, 0, 0.66), 0.095, SKIN, "thigh" + suffix, 0.062)
        body_sphere("Knee plate", (side * 0.14, -0.02, 0.65), (0.07, 0.09, 0.085), BARK, "shin" + suffix)
        body_between("Shin", (side * 0.14, 0, 0.64), (side * 0.16, -0.04, 0.12), 0.062, SKIN, "shin" + suffix, 0.035)
        body_sphere("Foot", (side * 0.16, -0.2, 0.09), (0.09, 0.23, 0.07), SKIN, "foot" + suffix)

    # Animation actions use the names consumed by Watcher.js.
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"

    def action(name, frames, pose_fn, cyclic=True):
        act = bpy.data.actions.new(name)
        arm.animation_data_create()
        arm.animation_data.action = act
        for frame in frames:
            bpy.context.scene.frame_set(frame)
            for pb in arm.pose.bones:
                pb.rotation_euler = (0, 0, 0)
            pose_fn(frame)
            for pb in arm.pose.bones:
                pb.keyframe_insert(data_path="rotation_euler", frame=frame, group=pb.name)
        if cyclic:
            for fc in act.fcurves:
                fc.modifiers.new("CYCLES")
        return act

    def idle(frame):
        phase = (frame - 1) / 24 * math.tau
        arm.pose.bones["spine"].rotation_euler.x = math.sin(phase) * 0.025
        arm.pose.bones["head"].rotation_euler.y = math.sin(phase * 0.5) * 0.06
        arm.pose.bones["head"].rotation_euler.x = math.sin(phase * 0.7) * 0.025

    def stalk(frame):
        phase = (frame - 1) / 24 * math.tau
        swing = math.sin(phase) * 0.28
        arm.pose.bones["thigh.L"].rotation_euler.x = swing
        arm.pose.bones["thigh.R"].rotation_euler.x = -swing
        arm.pose.bones["shin.L"].rotation_euler.x = max(0, -swing) * 0.65
        arm.pose.bones["shin.R"].rotation_euler.x = max(0, swing) * 0.65
        arm.pose.bones["upper_arm.L"].rotation_euler.x = -0.18 - swing * 0.65
        arm.pose.bones["upper_arm.R"].rotation_euler.x = -0.18 + swing * 0.65
        arm.pose.bones["forearm.L"].rotation_euler.x = -0.15
        arm.pose.bones["forearm.R"].rotation_euler.x = -0.15
        arm.pose.bones["spine"].rotation_euler.x = 0.12

    def sprint(frame):
        phase = (frame - 1) / 24 * math.tau
        swing = math.sin(phase) * 0.62
        arm.pose.bones["thigh.L"].rotation_euler.x = swing
        arm.pose.bones["thigh.R"].rotation_euler.x = -swing
        arm.pose.bones["shin.L"].rotation_euler.x = max(0, -swing) * 0.9
        arm.pose.bones["shin.R"].rotation_euler.x = max(0, swing) * 0.9
        arm.pose.bones["upper_arm.L"].rotation_euler.x = -0.65 - swing
        arm.pose.bones["upper_arm.R"].rotation_euler.x = -0.65 + swing
        arm.pose.bones["spine"].rotation_euler.x = 0.28

    def listen(frame):
        phase = (frame - 1) / 24 * math.tau
        arm.pose.bones["head"].rotation_euler.y = 0.38 + math.sin(phase) * 0.16
        arm.pose.bones["head"].rotation_euler.z = 0.12
        arm.pose.bones["neck"].rotation_euler.z = -0.08

    def search(frame):
        phase = (frame - 1) / 24 * math.tau
        arm.pose.bones["head"].rotation_euler.y = math.sin(phase) * 0.55
        arm.pose.bones["neck"].rotation_euler.y = math.sin(phase * 0.5) * 0.16
        arm.pose.bones["spine"].rotation_euler.z = math.sin(phase) * 0.06

    def attack(frame):
        t = (frame - 1) / 12
        arm.pose.bones["spine"].rotation_euler.x = 0.18 + math.sin(t * math.pi) * 0.72
        arm.pose.bones["head"].rotation_euler.x = -math.sin(t * math.pi) * 0.25
        arm.pose.bones["upper_arm.L"].rotation_euler.x = -0.8 - math.sin(t * math.pi) * 0.8
        arm.pose.bones["upper_arm.R"].rotation_euler.x = -0.8 - math.sin(t * math.pi) * 0.8
        arm.pose.bones["thigh.L"].rotation_euler.x = math.sin(t * math.pi) * 0.35
        arm.pose.bones["thigh.R"].rotation_euler.x = -math.sin(t * math.pi) * 0.35

    action("Idle", [1, 7, 13, 19, 25], idle, True)
    action("Stalk", [1, 7, 13, 19, 25], stalk, True)
    action("Sprint", [1, 7, 13, 19, 25], sprint, True)
    action("Listen", [1, 7, 13, 19, 25], listen, True)
    action("Search", [1, 7, 13, 19, 25], search, True)
    action("Attack", [1, 4, 8, 12], attack, False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.scene.frame_set(1)
    export_asset("watcher", made)

def main():
    build_house()
    build_tree()
    export_simple("table", build_table)
    export_simple("chair", build_chair)
    export_simple("bed", build_bed)
    export_simple("wardrobe", build_wardrobe)
    export_simple("chest", build_chest)
    export_simple("shelf", build_shelf)
    export_simple("crate", build_crate)
    export_simple("barrel", build_barrel)
    export_simple("cart", build_cart)
    export_simple("well", build_well)
    export_simple("scarecrow", build_scarecrow)
    export_simple("rock", build_rock)
    build_fence_panel()
    build_gravestone()
    build_woodpile()
    build_hay_bale()
    build_lamp_post()
    build_chapel()
    build_watcher()
    # The radio has its own dedicated Blender script and is rebuilt last.
    runpy.run_path(os.path.join(ROOT, "blender", "build_interior_assets.py"))
    print("TENEBRIS Blender asset pack generated in", OUT)

if __name__ == "__main__":
    main()
