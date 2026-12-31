# TENEBRIS interior asset authoring
# Run from the repository root:
#   blender --background --python blender/build_interior_assets.py
# Exports a PBR tabletop radio to public/assets/models/radio.glb.
# The game has a procedural Three.js fallback if this asset is not present.

import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "assets", "models", "radio.glb")
os.makedirs(os.path.dirname(OUT), exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def material(name, color, metallic=0.0, roughness=0.6):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m

walnut = material("Dark aged walnut veneer", (0.16, 0.065, 0.035), 0.0, 0.32)
trim = material("Warm worn wood trim", (0.29, 0.13, 0.065), 0.0, 0.42)
black = material("Black Bakelite", (0.018, 0.021, 0.022), 0.05, 0.45)
brass = material("Oxidised brass", (0.38, 0.25, 0.095), 0.78, 0.36)
cloth = material("Speaker grille fabric", (0.25, 0.19, 0.12), 0.0, 0.96)
glass = material("Tuning dial glass", (0.34, 0.35, 0.25), 0.08, 0.18)
dial = material("Warm dial backing", (0.68, 0.49, 0.20), 0.05, 0.52)

# Procedural grain and fabric relief keep the exported model self-contained.
def add_wood_grain(mat):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (2.0, 2.0, 22.0)
    wave = nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 3.8
    wave.inputs["Distortion"].default_value = 5.0
    wave.inputs["Detail"].default_value = 3.0
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.055, 0.018, 0.008, 1)
    ramp.color_ramp.elements[1].position = 0.82
    ramp.color_ramp.elements[1].color = (0.29, 0.12, 0.045, 1)
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 34.0
    noise.inputs["Detail"].default_value = 3.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.012
    links.new(tex.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
    links.new(wave.outputs["Color"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

def add_fabric_relief(mat):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 190.0
    tex.inputs["Detail"].default_value = 2.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.006
    links.new(tex.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

add_wood_grain(walnut)
add_wood_grain(trim)
add_fabric_relief(cloth)

def bevel(obj, width=0.012, segments=3):
    mod = obj.modifiers.new("Soft manufactured edges", "BEVEL")
    mod.width = width
    mod.segments = segments
    obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return obj

def cube(name, loc, scale, mat, radius=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if radius:
        bevel(obj, radius, 4)
    return obj

def cylinder(name, loc, radius, depth, mat, rotation=(math.pi/2, 0, 0), vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    bevel(obj, 0.003, 2)
    return obj

def torus(name, loc, major, minor, mat):
    bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=10, location=loc, major_radius=major, minor_radius=minor, rotation=(math.pi/2, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj

# Cabinet: origin is at the underside; the front is +Y in Blender.
cube("Walnut cabinet", (0, 0, 0.24), (0.72, 0.39, 0.47), walnut, 0.045)
cube("Front veneer fascia", (0, 0.203, 0.24), (0.68, 0.025, 0.43), trim, 0.022)
cube("Inset dark face", (0, 0.221, 0.24), (0.635, 0.012, 0.385), black, 0.018)
for x in (-0.315, 0.315):
    cube("Brass vertical inlay", (x, 0.237, 0.24), (0.018, 0.008, 0.40), brass, 0.003)

# Speaker with fabric and a dense woven brass grille.
cylinder("Speaker cloth", (-0.155, 0.239, 0.305), 0.132, 0.012, cloth)
torus("Speaker bezel", (-0.155, 0.251, 0.305), 0.139, 0.008, brass)
for i in range(-6, 7):
    off = i * 0.018
    span = math.sqrt(max(0.001, 0.119**2 - off**2)) * 2
    cube("Speaker grille horizontal", (-0.155, 0.258, 0.305 + off), (span, 0.003, 0.003), brass, 0.001)
    cube("Speaker grille vertical", (-0.155 + off, 0.258, 0.305), (0.003, 0.003, span), brass, 0.001)

# Tuning glass and frequency markings.
cube("Tuning bezel", (0.175, 0.245, 0.365), (0.245, 0.018, 0.104), brass, 0.01)
cube("Tuning dark recess", (0.175, 0.257, 0.365), (0.222, 0.008, 0.082), black, 0.006)
cube("Warm frequency scale", (0.175, 0.263, 0.365), (0.207, 0.003, 0.058), dial, 0.002)
cube("Dial glass", (0.175, 0.266, 0.365), (0.211, 0.002, 0.062), glass, 0.002)
for i in range(13):
    x = 0.078 + i * 0.0162
    cube("Printed frequency tick", (x, 0.269, 0.371), (0.0025, 0.002, 0.02 if i % 3 == 0 else 0.011), black)
cube("Dial needle", (0.157, 0.271, 0.364), (0.003, 0.002, 0.04), brass)

# Twin control assemblies.
for x in (-0.255, 0.285):
    cylinder("Knob brass collar", (x, 0.253, 0.145), 0.047, 0.018, brass)
    cylinder("Bakelite control knob", (x, 0.274, 0.145), 0.034, 0.026, black)
    cylinder("Knob centre cap", (x, 0.291, 0.145), 0.012, 0.006, brass)
    for i in range(12):
        a = i * math.tau / 12
        cube("Knurl grip", (x + math.cos(a)*0.039, 0.286, 0.145 + math.sin(a)*0.039), (0.004, 0.004, 0.009), brass)

# Maker plate, screws, feet and aerial.
cube("Maker badge", (0.01, 0.244, 0.105), (0.12, 0.008, 0.025), brass, 0.003)
for x in (-0.294, 0.294):
    for z in (0.095, 0.435):
        cylinder("Cabinet screw", (x, 0.244, z), 0.007, 0.004, brass)
for x in (-0.27, 0.27):
    for y in (-0.13, 0.13):
        cube("Rubber foot", (x, y, 0.018), (0.09, 0.07, 0.035), black, 0.01)
cylinder("Aerial socket", (0.27, -0.08, 0.49), 0.014, 0.035, brass, rotation=(0, 0, 0))
aerial = cylinder("Telescopic aerial", (0.31, -0.08, 0.67), 0.004, 0.34, brass, rotation=(0, -0.18, 0), vertices=12)

# Rear panel ventilation slots and a fabric power lead.
for i in range(7):
    cube("Rear ventilation slot", (-0.21 + i*0.07, -0.198, 0.25), (0.035, 0.004, 0.09), black)
bpy.ops.curve.primitive_bezier_curve_add()
cord = bpy.context.object
cord.name = "Cloth insulated power cord"
cord.data.dimensions = "3D"
cord.data.bevel_depth = 0.006
cord.data.bevel_resolution = 3
spline = cord.data.splines[0]
spline.bezier_points[0].co = (-0.24, -0.15, 0.1)
spline.bezier_points[1].co = (-0.36, -0.2, 0.08)
spline.bezier_points[0].handle_right_type = "AUTO"
spline.bezier_points[1].handle_left_type = "AUTO"
cord.data.materials.append(black)
# glTF does not preserve Blender curve objects; convert the cord to a mesh first.
bpy.ops.object.select_all(action="DESELECT")
cord.select_set(True)
bpy.context.view_layer.objects.active = cord
bpy.ops.object.convert(target="MESH")

# Export only the authored radio. The origin sits at the cabinet base.
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True)
print("TENEBRIS radio exported:", OUT)
