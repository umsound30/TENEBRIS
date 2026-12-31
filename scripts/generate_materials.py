"""Generate deterministic, tileable PBR textures for TENEBRIS.

Run with: python scripts/generate_materials.py
Requires: numpy and Pillow. Generated textures are committed in public/assets/materials,
so these packages are not needed when running the game.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image

SIZE = 1024
OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "materials"
OUT.mkdir(parents=True, exist_ok=True)


def periodic_noise(size: int, seed: int, octaves=5):
    """A deterministic, seamless multi-scale field built from periodic waves."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u, v = x / size, y / size
    result = np.zeros((size, size), np.float32)
    total = 0.0
    bands = [(1, 5, 1.0), (5, 18, .52), (18, 64, .25), (64, 180, .12), (180, 420, .06)]
    for lo, hi, amp in bands[:octaves]:
        band = np.zeros_like(result)
        for _ in range(8):
            magnitude = float(rng.uniform(lo, hi))
            angle = float(rng.uniform(0, math.tau))
            fx = int(round(magnitude * math.cos(angle)))
            fy = int(round(magnitude * math.sin(angle)))
            phase = float(rng.random() * math.tau)
            band += np.sin(math.tau * (fx * u + fy * v) + phase).astype(np.float32)
        band /= 8.0
        result += band * amp
        total += amp
    result /= max(total, 1e-6)
    result -= result.mean()
    result /= max(result.std(), 1e-6)
    return np.clip(result, -2.5, 2.5)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save_webp(name, arr, quality=94):
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    Image.fromarray(arr).save(OUT / f"{name}.webp", "WEBP", quality=quality, method=6)


def save_normal(name, height, strength=5.0):
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nx, ny, nz = -dx, -dy, np.ones_like(height) * 1.6
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal = np.stack(((nx / length + 1) * 127.5, (ny / length + 1) * 127.5, (nz / length + 1) * 127.5), axis=-1)
    Image.fromarray(np.clip(normal, 0, 255).astype(np.uint8), "RGB").save(OUT / f"{name}-normal.png", optimize=True)


def generate_stone():
    s = SIZE
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    n1, n2, n3 = periodic_noise(s, 11, 5), periodic_noise(s, 12, 4), periodic_noise(s, 13, 3)
    bw, bh = s / 8, s / 16
    row = np.floor(y / bh)
    offset = (row % 2) * (bw * .5)
    xm = np.mod(x + offset, bw)
    ym = np.mod(y, bh)
    dv = np.minimum(xm, bw - xm)
    dh = np.minimum(ym, bh - ym)
    mortar = 1 - smoothstep(5, 12, np.minimum(dv, dh))
    bevel = np.exp(-np.minimum(dv, dh) / 15.0)
    face_noise = n1 * 12 + n2 * 6 + n3 * 3
    height = .48 + .12 * (1 - mortar) + .025 * face_noise + .018 * bevel * (1 - mortar)
    # Small pits and fractured edges; all noise is periodic, so the texture tiles cleanly.
    pits = np.maximum(0, n3 - 1.15) ** 2
    height -= pits * .012
    base = np.array([116, 112, 102], np.float32)
    shade = face_noise * 2.6 - mortar * 34 + bevel * (1 - mortar) * 4 - pits * 10
    moss = np.clip((n2 + n1 * .2 - .8) * .12, 0, .18) * (1 - mortar)
    color = base[None, None, :] + shade[..., None]
    color[..., 1] += moss * 90
    color[..., 0] -= moss * 30
    color[..., 2] -= moss * 20
    rough = 202 + n1 * 14 + n2 * 7 + mortar * 35
    rough = np.clip(rough, 140, 250)
    save_webp("stone-albedo", color)
    save_webp("stone-roughness", np.repeat(rough[..., None], 3, axis=2), 90)
    save_normal("stone", height, 7.0)


def generate_wood():
    s = SIZE
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    n1, n2, n3 = periodic_noise(s, 21, 5), periodic_noise(s, 22, 4), periodic_noise(s, 23, 3)
    plank_w = s / 8
    xm = np.mod(x, plank_w)
    seam = 1 - smoothstep(2, 9, np.minimum(xm, plank_w - xm))
    grain = np.sin((x * .045) + n2 * 2.5 + np.sin(y * .006 + n3) * 2.0)
    fine = np.sin(x * .22 + n1 * 4 + np.sin(y * .018) * 1.2)
    knots = np.zeros((s, s), np.float32)
    for kx, ky in [(350, 530), (900, 1450), (1640, 760), (1370, 1900), (620, 1770), (1900, 240)]:
        dx = np.minimum(np.abs(x - kx), s - np.abs(x - kx))
        dy = np.minimum(np.abs(y - ky), s - np.abs(y - ky))
        rr = np.sqrt(dx * dx + dy * dy)
        knots += np.sin(rr * .16) * np.exp(-(rr / 42) ** 2)
    variation = n1 * 10 + n2 * 7 + grain * 7 + fine * 3 + knots * 14 - seam * 35
    base = np.array([76, 54, 38], np.float32)
    variation *= .62
    color = base[None, None, :] + variation[..., None]
    color[..., 0] += n3 * 4
    color[..., 1] += n3 * 2
    height = .48 + n1 * .018 + n2 * .012 + grain * .009 + knots * .02 - seam * .055
    rough = np.clip(218 + n1 * 10 + fine * 6 - knots * 12, 165, 250)
    save_webp("wood-albedo", color)
    save_webp("wood-roughness", np.repeat(rough[..., None], 3, axis=2), 90)
    save_normal("wood", height, 8.0)


def generate_roof():
    s = SIZE
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    n1, n2 = periodic_noise(s, 31, 5), periodic_noise(s, 32, 4)
    tw, th = s / 8, s / 16
    row = np.floor(y / th)
    xm = np.mod(x + (row % 2) * tw * .5, tw)
    ym = np.mod(y, th)
    edge_x = np.minimum(xm, tw - xm)
    edge_y = np.minimum(ym, th - ym)
    tile_edge = np.minimum(edge_x, edge_y)
    edge_dark = 1 - smoothstep(3, 13, tile_edge)
    dome = 1 - ((xm - tw * .5) / (tw * .55)) ** 2
    dome = np.clip(dome, 0, 1) * (1 - smoothstep(th * .72, th, ym))
    height = .45 + dome * .09 - edge_dark * .06 + n1 * .012 + n2 * .008
    shade = dome * 13 - edge_dark * 35 + n1 * 9 + n2 * 5
    base = np.array([80, 49, 42], np.float32)
    color = base[None, None, :] + shade[..., None]
    color[..., 0] += np.maximum(0, n2) * 4
    rough = np.clip(198 + n1 * 14 + edge_dark * 30, 150, 250)
    save_webp("roof-albedo", color)
    save_webp("roof-roughness", np.repeat(rough[..., None], 3, axis=2), 90)
    save_normal("roof", height, 7.5)


def generate_ground():
    s = SIZE
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    n1, n2, n3, n4 = periodic_noise(s, 41, 5), periodic_noise(s, 42, 4), periodic_noise(s, 43, 3), periodic_noise(s, 44, 2)
    wet = smoothstep(.25, 1.2, n1 * .8 + n2 * .5 + n3 * .25)
    pebble = np.maximum(0, n4 - .7) ** 2
    mottling = n1 * 10 + n2 * 8 + n3 * 4 - wet * 17 + pebble * 5
    base = np.array([66, 60, 49], np.float32)
    mottling *= .72
    color = base[None, None, :] + mottling[..., None]
    color[..., 1] += n2 * 1.8
    color[..., 2] -= wet * 3
    height = .42 + n1 * .025 + n2 * .015 + pebble * .012 - wet * .035
    rough = np.clip(220 + n1 * 8 + n2 * 7 - wet * 44 - pebble * 20, 130, 250)
    save_webp("ground-albedo", color)
    save_webp("ground-roughness", np.repeat(rough[..., None], 3, axis=2), 90)
    save_normal("ground", height, 9.0)


def generate_bark():
    s = SIZE
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    n1, n2, n3 = periodic_noise(s, 51, 5), periodic_noise(s, 52, 4), periodic_noise(s, 53, 3)
    fissure = np.abs(np.sin(x * .045 + n2 * 2.4 + np.sin(y * .004) * 1.3))
    ridges = (1 - fissure) ** 12
    color_noise = n1 * 9 + n2 * 6 + n3 * 3 + ridges * 9
    base = np.array([47, 39, 31], np.float32)
    color = base[None, None, :] + color_noise[..., None]
    color[..., 0] += n3 * 2
    height = .44 + n1 * .018 + n2 * .012 + ridges * .035
    rough = np.clip(232 + n1 * 8 + ridges * 12, 185, 255)
    save_webp("bark-albedo", color)
    save_webp("bark-roughness", np.repeat(rough[..., None], 3, axis=2), 90)
    save_normal("bark", height, 8.5)


def generate_plaster():
    s = SIZE
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    n1, n2, n3, n4 = periodic_noise(s, 61, 5), periodic_noise(s, 62, 4), periodic_noise(s, 63, 3), periodic_noise(s, 64, 2)
    stain = smoothstep(.2, 1.2, n1 * .7 + n2 * .6 + n3 * .25)
    crack = np.abs(n3 + .32 * np.sin(x * .018 + n2 * 2) + .22 * np.sin(y * .021 + n1))
    crackline = 1 - smoothstep(.015, .055, crack)
    variation = n1 * 8 + n2 * 5 + n4 * 3 - stain * 13 - crackline * 24
    base = np.array([121, 117, 105], np.float32)
    variation *= .55
    color = base[None, None, :] + variation[..., None]
    color[..., 1] += stain * 2
    height = .47 + n1 * .014 + n2 * .012 + n4 * .006 - crackline * .02
    rough = np.clip(230 + n1 * 7 + n2 * 5, 190, 255)
    save_webp("plaster-albedo", color)
    save_webp("plaster-roughness", np.repeat(rough[..., None], 3, axis=2), 90)
    save_normal("plaster", height, 7.0)


if __name__ == "__main__":
    for fn in (generate_stone, generate_wood, generate_roof, generate_ground, generate_bark, generate_plaster):
        print(f"Generating {fn.__name__}...")
        fn()
    print(f"Generated 18 tileable PBR maps in {OUT}")
