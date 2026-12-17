"""Build assets/model/gorilla.glb — sculpted chibi silverback gorilla for Pofuduk.

Pure Python (no Blender required) glTF 2.0 binary generator producing smooth-shaded,
position-welded-normal toon meshes matching Pofuduk's model contract + Gorilla extensions
(Brow_L, Brow_R, Banana prop).

Usage:
  python scripts/build_gorilla_glb.py
"""

import json
import math
import os
import struct

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT_DIR, "assets", "model", "gorilla.glb")


# --------------------------------------------------------------------------- math helpers
def v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_len(a):
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def v_norm(a):
    l = v_len(a)
    if l < 1e-12:
        return (0.0, 1.0, 0.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h, alpha=1.0):
    h = h.lstrip("#")
    return [srgb_to_linear(int(h[i : i + 2], 16) / 255.0) for i in (0, 2, 4)] + [alpha]


def rot_x(p, a):
    ca, sa = math.cos(a), math.sin(a)
    return (p[0], p[1] * ca - p[2] * sa, p[1] * sa + p[2] * ca)


def rot_y(p, a):
    ca, sa = math.cos(a), math.sin(a)
    return (p[0] * ca + p[2] * sa, p[1], -p[0] * sa + p[2] * ca)


def rot_z(p, a):
    ca, sa = math.cos(a), math.sin(a)
    return (p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, p[2])


def rot_xyz(p, rx, ry, rz):
    if rx:
        p = rot_x(p, rx)
    if ry:
        p = rot_y(p, ry)
    if rz:
        p = rot_z(p, rz)
    return p


# --------------------------------------------------------------------------- mesh builder
class MeshPart:
    def __init__(self, name, material, origin=(0.0, 0.0, 0.0)):
        self.name = name
        self.material = material
        self.origin = origin
        self.positions = []
        self.tris = []
        self.uvs = None
        self.flat = False


def compute_smooth_normals(positions, tris, flat=False):
    if flat:
        # split vertices for crisp flat shading (e.g. sign board / laptop)
        new_pos, new_nrm, new_tris = [], [], []
        for a, b, c in tris:
            pa, pb, pc = positions[a], positions[b], positions[c]
            n = v_norm(v_cross(v_sub(pb, pa), v_sub(pc, pa)))
            base = len(new_pos)
            new_pos.extend([pa, pb, pc])
            new_nrm.extend([n, n, n])
            new_tris.append((base, base + 1, base + 2))
        return new_pos, new_nrm, new_tris

    accum = [[0.0, 0.0, 0.0] for _ in positions]
    for a, b, c in tris:
        pa, pb, pc = positions[a], positions[b], positions[c]
        fn = v_cross(v_sub(pb, pa), v_sub(pc, pa))  # area-weighted
        for idx in (a, b, c):
            accum[idx][0] += fn[0]
            accum[idx][1] += fn[1]
            accum[idx][2] += fn[2]

    # weld normals across identical positions so UV/pole seams have continuous normals
    buckets = {}
    for i, p in enumerate(positions):
        key = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        if key not in buckets:
            buckets[key] = [0.0, 0.0, 0.0]
        buckets[key][0] += accum[i][0]
        buckets[key][1] += accum[i][1]
        buckets[key][2] += accum[i][2]

    normals = []
    for p in positions:
        key = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        normals.append(v_norm(tuple(buckets[key])))
    return positions, normals, tris


def make_uv_sphere(U, Vn, xf):
    """Build closed UV sphere in Y-up space, outward CCW winding."""
    pos = [xf((0.0, 1.0, 0.0))]
    for i in range(1, Vn):
        phi = math.pi * i / Vn
        sp, cp = math.sin(phi), math.cos(phi)
        for j in range(U):
            th = 2.0 * math.pi * j / U
            # u=(sp*sin(th), cp, sp*cos(th)) -> +Z forward when th=0
            pos.append(xf((sp * math.sin(th), cp, sp * math.cos(th))))
    bot = len(pos)
    pos.append(xf((0.0, -1.0, 0.0)))

    def idx(i, j):
        return 1 + (i - 1) * U + (j % U)

    tris = []
    for j in range(U):
        tris.append((0, idx(1, j), idx(1, j + 1)))
    for i in range(1, Vn - 1):
        for j in range(U):
            a, b, c, d = idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)
            tris.append((a, b, c))
            tris.append((a, c, d))
    for j in range(U):
        tris.append((idx(Vn - 1, j), bot, idx(Vn - 1, j + 1)))
    return pos, tris


def make_sweep(points, radii_xy, sides=20, up_hint=(0.0, 0.0, 1.0), caps=True, cap_len=0.55):
    """Sweep an elliptical cross-section along 3D curve `points`.
    radii_xy: list of (rx, ry) where rx aligns with N and ry aligns with B = T x N.
    """
    n = len(points)
    T = []
    for i in range(n):
        a = points[max(0, i - 1)]
        b = points[min(n - 1, i + 1)]
        T.append(v_norm(v_sub(b, a)))

    Ns = []
    for i in range(n):
        h = up_hint if not Ns else Ns[-1]
        if abs(v_dot(h, T[i])) > 0.94:
            h = (1.0, 0.0, 0.0) if abs(T[i][0]) < 0.8 else (0.0, 1.0, 0.0)
        nn = v_sub(h, v_mul(T[i], v_dot(h, T[i])))
        Ns.append(v_norm(nn))

    pos = []
    for i in range(n):
        B = v_cross(T[i], Ns[i])
        rx, ry = radii_xy[i] if isinstance(radii_xy[i], tuple) else (radii_xy[i], radii_xy[i])
        for k in range(sides):
            a = 2.0 * math.pi * k / sides
            offset = v_add(v_mul(Ns[i], math.cos(a) * rx), v_mul(B, math.sin(a) * ry))
            pos.append(v_add(points[i], offset))

    def ring(i, k):
        return i * sides + (k % sides)

    tris = []
    for i in range(n - 1):
        for k in range(sides):
            a, b, c, d = ring(i, k), ring(i, k + 1), ring(i + 1, k + 1), ring(i + 1, k)
            tris.append((a, b, c))
            tris.append((a, c, d))

    if caps:
        r0 = radii_xy[0][0] if isinstance(radii_xy[0], tuple) else radii_xy[0]
        r1 = radii_xy[-1][0] if isinstance(radii_xy[-1], tuple) else radii_xy[-1]
        s0 = len(pos)
        pos.append(v_sub(points[0], v_mul(T[0], r0 * cap_len)))
        for k in range(sides):
            tris.append((s0, ring(0, k + 1), ring(0, k)))
        e0 = len(pos)
        pos.append(v_add(points[-1], v_mul(T[-1], r1 * cap_len)))
        for k in range(sides):
            tris.append((e0, ring(n - 1, k), ring(n - 1, k + 1)))

    return pos, tris


def make_torus_arc(R, tube, arc_rad=math.pi, seg_u=24, seg_v=10, xf=lambda p: p):
    """Open torus arc in XY plane around origin, capped at ends."""
    pos, tris = [], []
    for i in range(seg_u + 1):
        u = arc_rad * i / seg_u
        cu, su = math.cos(u), math.sin(u)
        center = (R * cu, R * su, 0.0)
        rad_dir = (cu, su, 0.0)
        for j in range(seg_v):
            v = 2.0 * math.pi * j / seg_v
            cv, sv = math.cos(v), math.sin(v)
            p = (
                center[0] + tube * cv * rad_dir[0],
                center[1] + tube * cv * rad_dir[1],
                tube * sv,
            )
            pos.append(xf(p))

    def idx(i, j):
        return i * seg_v + (j % seg_v)

    for i in range(seg_u):
        for j in range(seg_v):
            a, b, c, d = idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)
            tris.append((a, b, c))
            tris.append((a, c, d))

    # end caps (outward facing along -du at i=0 and +du at i=seg_u)
    c0 = len(pos)
    pos.append(xf((R, 0.0, 0.0)))
    for j in range(seg_v):
        tris.append((c0, idx(0, j), idx(0, j + 1)))
    c1 = len(pos)
    pos.append(xf((R * math.cos(arc_rad), R * math.sin(arc_rad), 0.0)))
    for j in range(seg_v):
        tris.append((c1, idx(seg_u, j + 1), idx(seg_u, j)))
    return pos, tris


def make_box(sx, sy, sz, center=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0)):
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    raw = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
        (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
    ]
    pos = [v_add(rot_xyz(p, *rot), center) for p in raw]
    quads = [
        (4, 5, 6, 7),  # +Z
        (1, 0, 3, 2),  # -Z
        (5, 1, 2, 6),  # +X
        (0, 4, 7, 3),  # -X
        (7, 6, 2, 3),  # +Y
        (0, 1, 5, 4),  # -Y
    ]
    tris = []
    for a, b, c, d in quads:
        tris.append((a, b, c))
        tris.append((a, c, d))
    return pos, tris


def make_cylinder(r_top, r_bot, h, segs=18, center=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0)):
    hy = h * 0.5
    pos = []
    for y, r in ((hy, r_top), (-hy, r_bot)):
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            p = (r * math.sin(a), y, r * math.cos(a))
            pos.append(v_add(rot_xyz(p, *rot), center))
    top_c = len(pos)
    pos.append(v_add(rot_xyz((0.0, hy, 0.0), *rot), center))
    bot_c = len(pos)
    pos.append(v_add(rot_xyz((0.0, -hy, 0.0), *rot), center))
    tris = []
    for i in range(segs):
        j = (i + 1) % segs
        t0, t1 = i, j
        b0, b1 = segs + i, segs + j
        tris.append((t0, b0, b1))
        tris.append((t0, b1, t1))
        tris.append((top_c, t0, t1))
        tris.append((bot_c, b1, b0))
    return pos, tris


def make_plane(w, h, center=(0.0, 0.0, 0.0)):
    hx, hy = w * 0.5, h * 0.5
    cx, cy, cz = center
    pos = [
        (cx - hx, cy - hy, cz),
        (cx + hx, cy - hy, cz),
        (cx + hx, cy + hy, cz),
        (cx - hx, cy + hy, cz),
    ]
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    tris = [(0, 1, 2), (0, 2, 3)]
    return pos, tris, uvs


def mirror_mesh(pos, tris):
    mpos = [(-p[0], p[1], p[2]) for p in pos]
    mtris = [(a, c, b) for a, b, c in tris]
    return mpos, mtris


# --------------------------------------------------------------------------- Gorilla Sculpt
MATERIALS = {
    "Fur_Dark": ("#22242A", 0.80, 0.0, False),
    "Fur_Silver": ("#8D94A3", 0.78, 0.0, False),
    "Skin": ("#8B6756", 0.68, 0.0, False),
    "Skin_Dark": ("#5B3F33", 0.64, 0.0, False),
    "Eye": ("#141418", 0.14, 0.0, False),
    "Eye_Highlight": ("#FFFFFF", 0.25, 1.0, False),
    "Blush": ("#E98198", 0.70, 0.0, False),
    "Pad": ("#715043", 0.62, 0.0, False),
    "Nose": ("#4A332A", 0.44, 0.0, False),
    "Mouth": ("#3D1720", 0.50, 0.0, False),
    "Tongue": ("#D96B7E", 0.48, 0.0, False),
    "Teeth": ("#FFF7E8", 0.32, 0.0, False),
    "Wood": ("#C8985F", 0.70, 0.0, False),
    "Sign_Face": ("#FFF5E1", 0.85, 0.0, False),
    "Banana": ("#F7D348", 0.48, 0.0, False),
    "Banana_Dark": ("#5B4328", 0.65, 0.0, False),
    "Banana_Flesh": ("#FFF4B8", 0.55, 0.0, False),
    "Cap": ("#9DB7F5", 0.85, 0.0, False),
    "Cap_Pompom": ("#FFFFFF", 0.90, 0.0, False),
    "Laptop": ("#C9CED6", 0.35, 0.0, False),
    "Laptop_Screen": ("#9FD3FF", 0.20, 0.6, False),
}


def build_gorilla_scene():
    # Node tree specification: name -> {parent, translation, hidden, parts:[MeshPart]}
    nodes = {}

    def add_node(name, parent=None, t=(0.0, 0.0, 0.0), hidden=False):
        nodes[name] = {
            "name": name,
            "parent": parent,
            "translation": t,
            "hidden": hidden,
            "parts": [],
        }
        if parent is not None:
            nodes[parent].setdefault("children", []).append(name)
        return name

    def add_mesh(node_name, mesh_name, mat, pos, tris, uvs=None, flat=False):
        # positions are authored in WORLD space; convert to node's world origin
        ox, oy, oz = node_world(node_name)
        local_pos = [(p[0] - ox, p[1] - oy, p[2] - oz) for p in pos]
        mp = MeshPart(mesh_name, mat, (ox, oy, oz))
        mp.positions = local_pos
        mp.tris = tris
        mp.uvs = uvs
        mp.flat = flat
        nodes[node_name]["parts"].append(mp)

    def node_world(name):
        cx, cy, cz = 0.0, 0.0, 0.0
        cur = name
        while cur is not None:
            tx, ty, tz = nodes[cur]["translation"]
            cx += tx
            cy += ty
            cz += tz
            cur = nodes[cur]["parent"]
        return (cx, cy, cz)

    # ---------------- Hierarchy (matches MODEL_CONTRACT + Gorilla Brow & Banana)
    add_node("Gorilla", None, (0.0, 0.0, 0.0))
    add_node("Body", "Gorilla", (0.0, 0.145, 0.0))
    add_node("Head", "Body", (0.0, 0.305, 0.02))  # world y=0.45

    # ---------------- Body: broad muscular silverback wedge torso + silver mantle + sculpted pecs
    BODY_C = (0.0, 0.260, 0.0)

    def body_xf(u):
        x, y, z = u
        # iconic gorilla broad upper chest/traps tapering to sturdy hips
        t_up = smoothstep(-0.35, 0.80, y)
        rx = lerp(0.245, 0.312, t_up)
        rz = lerp(0.228, 0.232, t_up)
        ry = 0.258
        if z > 0.0 and y > -0.1:
            z += 0.08 * smoothstep(-0.1, 0.55, y) * (z ** 0.8)
        if y < -0.55:
            y = -0.55 + (y + 0.55) * 0.55
        return (BODY_C[0] + x * rx, BODY_C[1] + y * ry, BODY_C[2] + z * rz)

    add_mesh("Body", "Body_Mesh", "Fur_Dark", *make_uv_sphere(34, 24, body_xf))

    # Silverback mantle across back & upper shoulders (visible from 3/4 and back!)
    def saddle_xf(u):
        x, y, z = u
        edge = smoothstep(-0.82, -0.20, y) * smoothstep(0.42, -0.10, z)
        rx = 0.316 * lerp(0.88, 1.0, edge)
        ry = 0.225
        rz = 0.208 * lerp(0.85, 1.0, edge)
        px = x * rx
        py = 0.285 + y * ry
        pz = -0.048 + min(z, 0.16) * rz
        return (px, py, pz)

    add_mesh("Body", "Body_Silverback", "Fur_Silver", *make_uv_sphere(28, 20, saddle_xf))

    # Sculpted bare gorilla chest + belly plate + twin pectoral pads!
    def chest_xf(u):
        x, y, z = u
        if z < -0.05:
            z = -0.05
        # twin pectoral swell + subtle center sternum crease
        pec_lobe = 0.024 * math.exp(-((abs(x) - 0.48) ** 2) * 5.2) * smoothstep(0.05, 0.65, y)
        px = x * lerp(0.182, 0.228, smoothstep(-0.3, 0.65, y))
        py = 0.242 + y * 0.195
        pz = 0.145 + z * 0.108 + pec_lobe
        return (px, py, pz)

    add_mesh("Body", "Body_Chest", "Skin", *make_uv_sphere(28, 20, chest_xf))

    # Explicit twin pectoral muscle reliefs + sculpted upper ab blocks so gorilla chest reads powerfully!
    for s, side in ((1.0, "L"), (-1.0, "R")):
        def pec_xf(u, s=s):
            x, y, z = u
            p = rot_y((x * 0.102, y * 0.075, z * 0.044), s * 0.20)
            return (s * 0.098 + p[0], 0.350 + p[1], 0.220 + p[2])

        add_mesh("Body", f"Chest_Pec_{side}", "Skin", *make_uv_sphere(16, 12, pec_xf))
        for ay, az, ai in ((0.245, 0.226, 1), (0.175, 0.220, 2)):
            add_mesh("Body", f"Chest_Ab_{side}_{ai}", "Skin", *make_uv_sphere(12, 10, lambda u, s=s, ay=ay, az=az: (s * 0.052 + u[0] * 0.046, ay + u[1] * 0.032, az + u[2] * 0.024)))
        add_mesh("Body", f"Body_Trap_{side}", "Fur_Dark", *make_uv_sphere(14, 10, lambda u, s=s: (s * 0.165 + u[0] * 0.088, 0.455 + u[1] * 0.058, -0.025 + u[2] * 0.082)))

    # ---------------- Head: authentic gorilla sagittal crest + wide cheekbones + deep face mask + protruding jaw
    HEAD_C = (0.0, 0.680, 0.010)

    def head_xf(u):
        x, y, z = u
        # broad gorilla cheekbones + rounded sagittal crest on top-back
        cheek_flare = 0.045 * math.exp(-((y + 0.18) ** 2) * 5.5)
        crest = 0.056 * math.exp(-(x * x) * 4.2) * smoothstep(0.28, 0.96, y)
        crest_back = -0.025 * smoothstep(0.28, 0.96, y) * math.exp(-(x * x) * 3.5)
        rx = 0.282 + cheek_flare
        ry = 0.246
        rz = 0.248
        px = HEAD_C[0] + x * rx
        py = HEAD_C[1] + y * ry + crest
        pz = HEAD_C[2] + z * rz + crest_back
        if y < -0.65:
            pz += 0.020
        return (px, py, pz)

    add_mesh("Head", "Head_Mesh", "Fur_Dark", *make_uv_sphere(36, 26, head_xf))

    # Bare face mask (deep-set eye hollows + wide cheeks)
    def facemask_xf(u):
        x, y, z = u
        arch = 0.024 * math.exp(-((abs(x) - 0.44) ** 2) * 5.0) * smoothstep(-0.1, 0.6, y)
        px = x * 0.208
        py = 0.662 + y * 0.148 + arch
        pz = 0.180 + max(z, -0.15) * 0.092
        return (px, py, pz)

    add_mesh("Head", "Face_Mask", "Skin", *make_uv_sphere(30, 22, facemask_xf))

    # Strong forward-jutting gorilla muzzle + chin (prognathic snout!)
    def muzzle_xf(u):
        x, y, z = u
        rx = 0.158 * lerp(0.95, 0.88, smoothstep(0.1, 0.9, y))
        ry = 0.105
        rz = 0.122
        px = x * rx
        py = 0.585 + y * ry
        pz = 0.245 + z * rz
        return (px, py, pz)

    add_mesh("Head", "Muzzle", "Skin", *make_uv_sphere(28, 20, muzzle_xf))

    # Sculpted lower jaw / chin shelf under mouth
    def chin_xf(u):
        return (u[0] * 0.115, 0.512 + u[1] * 0.044, 0.265 + u[2] * 0.088)

    add_mesh("Head", "Chin", "Skin", *make_uv_sphere(20, 14, chin_xf))

    # Heavy Gorilla Supraorbital Brow Ridge (Brow_L / Brow_R meeting in middle!)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Brow_{side}", "Head", (s * 0.082, 0.285, 0.252))
        brow_c = (s * 0.082, 0.732, 0.278)

        def brow_xf(u, s=s, bc=brow_c):
            x, y, z = u
            # thick sweeping gorilla brow shelf, sloping subtly outward
            slope = -0.012 * (s * x) - 0.008 * (x * x)
            fwd = 0.010 * (1.0 - x * x)
            return (bc[0] + x * 0.088, bc[1] + y * 0.032 + slope, bc[2] + z * 0.044 + fwd)

        add_mesh(f"Brow_{side}", f"Brow_{side}_Mesh", "Fur_Dark", *make_uv_sphere(22, 16, brow_xf))

    # Ears (human-like rounded side ears on Head)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Ear_{side}", "Head", (s * 0.262, 0.235, -0.01))
        ec = (s * 0.282, 0.685, 0.01)

        def ear_xf(u, s=s, ec=ec):
            x, y, z = u
            return (ec[0] + x * 0.048, ec[1] + y * 0.068, ec[2] + z * 0.032)

        add_mesh(f"Ear_{side}", f"Ear_{side}_Mesh", "Skin", *make_uv_sphere(22, 16, ear_xf))

        def ear_in_xf(u, s=s, ec=ec):
            x, y, z = u
            return (ec[0] + s * 0.008 + x * 0.028, ec[1] + y * 0.042, ec[2] + 0.012 + z * 0.018)

        add_mesh(f"Ear_{side}", f"Ear_{side}_Inner", "Skin_Dark", *make_uv_sphere(16, 12, ear_in_xf))

    # Blush cheeks (snug on bare face mask cheeks under the eyes)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Blush_{side}", "Head", (s * 0.120, 0.136, 0.232))
        bc = (s * 0.120, 0.586, 0.252)

        def blush_xf(u, s=s, bc=bc):
            x, y, z = u
            p = rot_y((x * 0.029, y * 0.019, z * 0.010), s * 0.36)
            return v_add(bc, p)

        add_mesh(f"Blush_{side}", f"Blush_{side}_Mesh", "Blush", *make_uv_sphere(16, 10, blush_xf))

    # Eyes (Open / Closed / Happy / Dizzy) — glossy cute eyes matching Pofuduk!
    add_node("Eyes_Open", "Head", (0.0, 0.678 - 0.45, 0.258 - 0.02))
    add_node("Eyes_Closed", "Head", (0.0, 0.678 - 0.45, 0.258 - 0.02), hidden=True)
    add_node("Eyes_Happy", "Head", (0.0, 0.678 - 0.45, 0.258 - 0.02), hidden=True)
    add_node("Eyes_Dizzy", "Head", (0.0, 0.678 - 0.45, 0.258 - 0.02), hidden=True)

    for s, side in ((1.0, "L"), (-1.0, "R")):
        ex, ey, ez = s * 0.095, 0.678, 0.264
        # Main dark glossy eye
        def eye_xf(u, s=s, ex=ex, ey=ey, ez=ez):
            p = rot_y((u[0] * 0.037, u[1] * 0.042, u[2] * 0.022), s * 0.32)
            return (ex + p[0], ey + p[1], ez + p[2])

        add_mesh("Eyes_Open", f"Eye_{side}", "Eye", *make_uv_sphere(20, 14, eye_xf))

        # Big & small specular highlights
        def hi1_xf(u, s=s, ex=ex, ey=ey, ez=ez):
            return (ex + 0.011 - s * 0.004 + u[0] * 0.013, ey + 0.016 + u[1] * 0.013, ez + 0.020 + u[2] * 0.007)

        def hi2_xf(u, s=s, ex=ex, ey=ey, ez=ez):
            return (ex - 0.011 + u[0] * 0.0065, ey - 0.013 + u[1] * 0.0065, ez + 0.021 + u[2] * 0.005)

        add_mesh("Eyes_Open", f"Eye_Hi_{side}", "Eye_Highlight", *make_uv_sphere(10, 8, hi1_xf))
        add_mesh("Eyes_Open", f"Eye_Hi2_{side}", "Eye_Highlight", *make_uv_sphere(8, 6, hi2_xf))

        # Eyes_Closed: gentle downward arc
        def closed_xf(p, s=s, ex=ex, ey=ey, ez=ez):
            q = rot_z(p, math.pi)
            q = rot_y((q[0], q[1] * 0.78, q[2]), s * 0.32)
            return (ex + q[0], ey - 0.004 + q[1], ez + 0.012 + q[2])

        add_mesh("Eyes_Closed", f"Eyes_Closed_{side}", "Eye", *make_torus_arc(0.031, 0.0075, math.pi, 16, 8, closed_xf))

        # Eyes_Happy: "^ ^"
        def happy_xf(p, s=s, ex=ex, ey=ey, ez=ez):
            q = rot_y((p[0], p[1] * 1.05, p[2]), s * 0.32)
            return (ex + q[0], ey - 0.012 + q[1], ez + 0.012 + q[2])

        add_mesh("Eyes_Happy", f"Eyes_Happy_{side}", "Eye", *make_torus_arc(0.031, 0.0085, math.pi, 16, 8, happy_xf))

        # Eyes_Dizzy: "@ @"
        for k in range(3):
            def dizzy_xf(p, s=s, k=k, ex=ex, ey=ey, ez=ez):
                q = rot_z(p, k * 2.1)
                q = rot_y(q, s * 0.32)
                return (ex + q[0], ey + q[1], ez + 0.012 + q[2])

            add_mesh("Eyes_Dizzy", f"Eyes_Dizzy_{side}_{k}", "Eye", *make_torus_arc(0.012 + k * 0.009, 0.0048, math.pi * 1.45, 14, 7, dizzy_xf))

    # Gorilla Nose: iconic broad flat nose with flared nostril wings + deep nostrils
    add_node("Nose", "Head", (0.0, 0.628 - 0.45, 0.352 - 0.02))

    def nose_xf(u):
        x, y, z = u
        # broad flattened bridge + flared nostril wings (alae)
        wing = 0.012 * math.exp(-((abs(x) - 0.58) ** 2) * 7.0)
        return (x * 0.064, 0.626 + y * 0.028 + wing, 0.346 + z * 0.026)

    add_mesh("Nose", "Nose_Bridge", "Nose", *make_uv_sphere(24, 16, nose_xf))
    for s, side in ((1.0, "L"), (-1.0, "R")):
        # flared outer nostril rim
        def wing_xf(u, s=s):
            return (s * 0.042 + u[0] * 0.026, 0.618 + u[1] * 0.022, 0.354 + u[2] * 0.020)

        add_mesh("Nose", f"Nose_Wing_{side}", "Nose", *make_uv_sphere(14, 10, wing_xf))

        def nost_xf(u, s=s):
            p = rot_y((u[0] * 0.014, u[1] * 0.012, u[2] * 0.010), s * 0.28)
            return (s * 0.027 + p[0], 0.616 + p[1], 0.366 + p[2])

        add_mesh("Nose", f"Nostril_{side}", "Eye", *make_uv_sphere(12, 8, nost_xf))

    # Mouth: broad confident Gorilla grin (single expressive curve, NOT cat 'w'!) + open roaring mouth with fangs & tongue
    add_node("Mouth_Smile", "Head", (0.0, 0.558 - 0.45, 0.360 - 0.02))

    def gorilla_smile_xf(p):
        # torus arc lies in XY from u=0..pi; flip downward into a wide U-smile curving back along muzzle
        q = rot_z(p, math.pi)
        # wrap slightly around the rounded muzzle (+Z drops at edges)
        z_wrap = -0.026 * ((q[0] / 0.072) ** 2)
        return (q[0], 0.562 + q[1] * 0.45, 0.365 + q[2] + z_wrap)

    add_mesh("Mouth_Smile", "Smile_Gorilla", "Mouth", *make_torus_arc(0.072, 0.0055, math.pi, 24, 8, gorilla_smile_xf))

    add_node("Mouth_Open", "Head", (0.0, 0.554 - 0.45, 0.358 - 0.02), hidden=True)

    def mopen_xf(u):
        return (u[0] * 0.068, 0.552 + u[1] * 0.042, 0.352 + u[2] * 0.022)

    add_mesh("Mouth_Open", "MouthOpen_Mesh", "Mouth", *make_uv_sphere(22, 14, mopen_xf))

    def teeth_top_xf(u):
        return (u[0] * 0.048, 0.578 + u[1] * 0.010, 0.364 + u[2] * 0.010)

    def teeth_bot_xf(u):
        return (u[0] * 0.042, 0.526 + u[1] * 0.008, 0.360 + u[2] * 0.010)

    def tongue_xf(u):
        return (u[0] * 0.036, 0.535 + u[1] * 0.012, 0.366 + u[2] * 0.012)

    add_mesh("Mouth_Open", "MouthOpen_TeethTop", "Teeth", *make_uv_sphere(16, 10, teeth_top_xf))
    add_mesh("Mouth_Open", "MouthOpen_TeethBot", "Teeth", *make_uv_sphere(14, 8, teeth_bot_xf))
    add_mesh("Mouth_Open", "MouthOpen_Tongue", "Tongue", *make_uv_sphere(14, 10, tongue_xf))
    # Cute rounded gorilla canines
    for s, side in ((1.0, "L"), (-1.0, "R")):
        def fang_xf(u, s=s):
            return (s * 0.036 + u[0] * 0.010, 0.568 + u[1] * 0.016, 0.368 + u[2] * 0.009)

        add_mesh("Mouth_Open", f"Fang_{side}", "Teeth", *make_uv_sphere(10, 8, fang_xf))

    # NightCap (fits Gorilla's slightly taller crown!)
    add_node("NightCap", "Head", (0.02, 0.875 - 0.45, -0.01), hidden=True)
    cap_c = (0.02, 0.875, -0.01)

    def cap_cone_xf(u):
        # cone from base y=0 to tip drooping right
        x, y, z = u
        t = (y + 1.0) * 0.5  # 0..1
        r = (1.0 - t * 0.92) * 0.22
        droop_x = -0.16 * (t ** 1.7)
        droop_y = 0.27 * t - 0.09 * (t ** 2.1)
        p = rot_z((x * r + droop_x, droop_y, z * r * 0.92), -0.25)
        return v_add(cap_c, p)

    add_mesh("NightCap", "Cap_Cone", "Cap", *make_uv_sphere(28, 18, cap_cone_xf))

    def cap_rim_xf(u):
        x, y, z = u
        p = rot_z((x * 0.228, y * 0.042, z * 0.205), -0.25)
        return v_add(cap_c, p)

    add_mesh("NightCap", "Cap_Rim", "Cap_Pompom", *make_uv_sphere(28, 14, cap_rim_xf))

    def cap_pom_xf(u):
        tip = rot_z((-0.16, 0.18, 0.0), -0.25)
        return v_add(v_add(cap_c, tip), (u[0] * 0.052, u[1] * 0.052, u[2] * 0.052))

    add_mesh("NightCap", "Cap_Pompom", "Cap_Pompom", *make_uv_sphere(16, 12, cap_pom_xf))

    # ---------------- Arms: big, powerful, long silverback arms + knuckle fists
    for s, side in ((1.0, "L"), (-1.0, "R")):
        sh = (s * 0.245, 0.382, 0.030)
        add_node(f"Arm_{side}", "Body", (sh[0], sh[1] - 0.145, sh[2]))

        arm_pts = []
        arm_rad = []
        for i in range(15):
            t = i / 14.0
            ax = s * (0.175 + 0.165 * math.sin(math.pi * (0.10 + 0.62 * t)))
            ay = 0.352 - 0.262 * (t ** 1.15)
            az = 0.022 + 0.172 * smoothstep(0.0, 1.0, t)
            r = 0.074 + 0.028 * math.sin(math.pi * (0.15 + 0.75 * t)) - 0.012 * smoothstep(0.68, 1.0, t)
            arm_pts.append((ax, ay, az))
            arm_rad.append((r, r * 0.96))
        add_mesh(f"Arm_{side}", f"Arm_{side}_Mesh", "Fur_Dark", *make_sweep(arm_pts, arm_rad, sides=18))

        # Chunky gorilla knuckle fist
        hc = (s * 0.268, 0.078, 0.198)

        def hand_xf(u, s=s, hc=hc):
            p = rot_xyz((u[0] * 0.068, u[1] * 0.062, u[2] * 0.074), 0.35, -s * 0.25, 0.0)
            return v_add(hc, p)

        add_mesh(f"Arm_{side}", f"Hand_{side}_Mesh", "Skin", *make_uv_sphere(16, 12, hand_xf))

        def thumb_xf(u, s=s, hc=hc):
            return (hc[0] - s * 0.048 + u[0] * 0.026, hc[1] + 0.016 + u[1] * 0.034, hc[2] + 0.026 + u[2] * 0.026)

        add_mesh(f"Arm_{side}", f"Thumb_{side}", "Skin", *make_uv_sphere(10, 8, thumb_xf))

        for fk in (-1.5, -0.5, 0.5, 1.5):
            def knuck_xf(u, s=s, fk=fk, hc=hc):
                return (
                    hc[0] + fk * 0.019 + u[0] * 0.015,
                    hc[1] - 0.036 + u[1] * 0.021,
                    hc[2] + 0.038 - abs(fk) * 0.005 + u[2] * 0.022,
                )

            add_mesh(f"Arm_{side}", f"Knuckle_{side}_{fk:.1f}", "Skin_Dark", *make_uv_sphere(10, 8, knuck_xf))

        if side == "R":
            # Hand_R_Socket at right hand grip center
            add_node("Hand_R_Socket", "Arm_R", (hc[0] - sh[0], hc[1] - sh[1], hc[2] - sh[2] + 0.02))

    # ---------------- Legs: sturdy sitting chibi legs (pointing +Z) + bare feet & toes
    for s, side in ((1.0, "L"), (-1.0, "R")):
        hip = (s * 0.122, 0.135, 0.045)
        add_node(f"Leg_{side}", "Body", (hip[0], hip[1] - 0.145, hip[2]))
        leg_pts = [
            (s * 0.122, 0.135, 0.045),
            (s * 0.132, 0.105, 0.130),
            (s * 0.140, 0.088, 0.215),
        ]
        leg_rad = [(0.085, 0.080), (0.082, 0.078), (0.072, 0.068)]
        add_mesh(f"Leg_{side}", f"Leg_{side}_Mesh", "Fur_Dark", *make_sweep(leg_pts, leg_rad, sides=16, up_hint=(0.0, 1.0, 0.0)))

        # Bare gorilla foot + sole pad + opposable big toe + 3 toes
        fc = (s * 0.145, 0.082, 0.258)

        def foot_xf(u, s=s, fc=fc):
            p = rot_y((u[0] * 0.062, u[1] * 0.064, u[2] * 0.044), s * 0.14)
            return v_add(fc, p)

        add_mesh(f"Leg_{side}", f"Foot_{side}", "Skin", *make_uv_sphere(16, 12, foot_xf))

        # Sole pad
        def pad_xf(u, s=s, fc=fc):
            p = rot_y((u[0] * 0.042, u[1] * 0.044, u[2] * 0.014), s * 0.14)
            return v_add((fc[0], fc[1] - 0.004, fc[2] + 0.036), p)

        add_mesh(f"Leg_{side}", f"Pad_{side}", "Pad", *make_uv_sphere(14, 10, pad_xf))

        # Big toe (inward) + 3 outer toes
        def big_toe_xf(u, s=s, fc=fc):
            return (fc[0] - s * 0.046 + u[0] * 0.022, fc[1] + 0.022 + u[1] * 0.022, fc[2] + 0.016 + u[2] * 0.022)

        add_mesh(f"Leg_{side}", f"BigToe_{side}", "Skin", *make_uv_sphere(10, 8, big_toe_xf))
        for tk in (-1, 0, 1):
            def toe_xf(u, s=s, tk=tk, fc=fc):
                return (
                    fc[0] + s * 0.012 + tk * 0.024 + u[0] * 0.014,
                    fc[1] + 0.048 - abs(tk) * 0.006 + u[1] * 0.015,
                    fc[2] + 0.022 + u[2] * 0.016,
                )

            add_mesh(f"Leg_{side}", f"Toe_{side}_{tk}", "Skin", *make_uv_sphere(10, 8, toe_xf))

    # ---------------- Props (hidden by default)
    add_node("Props", None, (0.0, 0.0, 0.0))

    # Sign (matches panda's calibrateSign expectations!)
    add_node("Sign", "Props", (0.0, 0.0, 0.0), hidden=True)
    add_mesh("Sign", "Sign_Stick", "Wood", *make_cylinder(0.013, 0.015, 0.16, 12, center=(0.0, 0.0, -0.005)))
    add_mesh("Sign", "Sign_Board", "Wood", *make_box(0.50, 0.31, 0.024, center=(0.0, 0.23, 0.0)), flat=True)
    add_node("Sign_Face", "Sign", (0.0, 0.23, 0.013))
    add_mesh("Sign_Face", "Sign_Face_Mesh", "Sign_Face", *make_plane(0.47, 0.28, center=(0.0, 0.23, 0.0135)), flat=True)

    # Laptop
    add_node("Laptop", "Props", (0.0, 0.15, 0.32), hidden=True)
    add_mesh("Laptop", "Laptop_Base", "Laptop", *make_box(0.32, 0.02, 0.21, center=(0.0, 0.16, 0.32)), flat=True)
    add_mesh("Laptop", "Laptop_Lid", "Laptop", *make_box(0.32, 0.21, 0.014, center=(0.0, 0.265, 0.445), rot=(0.28, 0.0, 0.0)), flat=True)
    add_mesh("Laptop", "Laptop_Screen", "Laptop_Screen", *make_plane(0.29, 0.18, center=(0.0, 0.263, 0.436)), flat=True)

    # Banana prop (Gorilla's favorite snack! Pivot at grip, extends +Y with natural curve)
    add_node("Banana", "Props", (0.0, 0.0, 0.0), hidden=True)
    ban_pts = []
    ban_rad = []
    steps = 14
    for i in range(steps):
        t = i / (steps - 1)
        y = -0.04 + t * 0.40
        z = -0.075 * math.sin(math.pi * t)
        # tapered tips, plump curved body
        r = 0.036 * (0.38 + 0.62 * math.sin(math.pi * (0.12 + 0.76 * t)))
        ban_pts.append((0.0, y, z))
        ban_rad.append((r, r * 0.94))
    add_mesh("Banana", "Banana_Body", "Banana", *make_sweep(ban_pts, ban_rad, sides=16, up_hint=(1.0, 0.0, 0.0)))
    # Top peeled creamy banana tip + dark stem
    add_mesh("Banana", "Banana_Tip_Top", "Banana_Flesh", *make_uv_sphere(14, 10, lambda u: (u[0] * 0.022, 0.355 + u[1] * 0.026, u[2] * 0.022)))
    add_mesh("Banana", "Banana_Stem", "Banana_Dark", *make_cylinder(0.012, 0.008, 0.042, 10, center=(0.0, -0.055, 0.006), rot=(0.25, 0.0, 0.0)))
    # Cute peeled-back yellow peel flaps near top
    for angle in (0.0, 2.1, -2.1):
        def peel_xf(u, a=angle):
            x, y, z = u
            p = rot_x((x * 0.016, y * 0.048, 0.024 + z * 0.008), 0.75)
            p = rot_y(p, a)
            return (p[0], 0.315 + p[1], p[2])

        add_mesh("Banana", f"Banana_Peel_{angle:.1f}", "Banana", *make_uv_sphere(12, 10, peel_xf))

    # Ground Gorilla so lowest vertex is y = 0.0
    min_y = min(
        p[1] + mp.origin[1]
        for n in nodes.values()
        if not n["name"].startswith(("Props", "Sign", "Laptop", "Banana"))
        for mp in n["parts"]
        for p in mp.positions
    )
    if abs(min_y) > 1e-6:
        # shift Gorilla root up by -min_y? Wait: better shift Body translation y so Gorilla stays at (0,0,0)
        nodes["Body"]["translation"] = (
            nodes["Body"]["translation"][0],
            nodes["Body"]["translation"][1] - min_y,
            nodes["Body"]["translation"][2],
        )
        # Keep mesh parts aligned? No! Mesh vertices were stored relative to node_world,
        # so shifting Body shifts all children cleanly while Gorilla stays at origin!
        # Wait: let's re-verify: every child mesh under Body uses (p - ox, p - oy, p - oz).
        # If Body moves up by -min_y, child meshes automatically move up by -min_y!
        # So lowest world vertex becomes 0.0!

    return nodes


# --------------------------------------------------------------------------- glTF2 GLB packer
def export_glb(nodes, out_path):
    mat_names = list(MATERIALS.keys())
    mat_idx = {name: i for i, name in enumerate(mat_names)}
    gltf_mats = []
    for name in mat_names:
        hx, rough, emit, double = MATERIALS[name]
        col = hex_rgba(hx)
        m = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": col,
                "metallicFactor": 0.0,
                "roughnessFactor": rough,
            },
            "doubleSided": double,
        }
        if emit > 0:
            m["emissiveFactor"] = col[:3]
        gltf_mats.append(m)

    buf = bytearray()
    buffer_views = []
    accessors = []
    meshes = []

    def push_bytes(raw, target=None):
        while len(buf) % 4 != 0:
            buf.append(0)
        offset = len(buf)
        buf.extend(raw)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
        if target is not None:
            bv["target"] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        return idx

    def push_vec3(vecs):
        raw = b"".join(struct.pack("<fff", *v) for v in vecs)
        bv = push_bytes(raw, 34962)
        mn = [min(v[i] for v in vecs) for i in range(3)]
        mx = [max(v[i] for v in vecs) for i in range(3)]
        idx = len(accessors)
        accessors.append({
            "bufferView": bv,
            "componentType": 5126,
            "count": len(vecs),
            "type": "VEC3",
            "min": mn,
            "max": mx,
        })
        return idx

    def push_vec2(vecs):
        raw = b"".join(struct.pack("<ff", *v) for v in vecs)
        bv = push_bytes(raw, 34962)
        idx = len(accessors)
        accessors.append({
            "bufferView": bv,
            "componentType": 5126,
            "count": len(vecs),
            "type": "VEC2",
        })
        return idx

    def push_indices(tris):
        flat = [i for tri in tris for i in tri]
        max_idx = max(flat) if flat else 0
        if max_idx < 65536:
            raw = b"".join(struct.pack("<H", i) for i in flat)
            ctype = 5123
        else:
            raw = b"".join(struct.pack("<I", i) for i in flat)
            ctype = 5125
        bv = push_bytes(raw, 34963)
        idx = len(accessors)
        accessors.append({
            "bufferView": bv,
            "componentType": ctype,
            "count": len(flat),
            "type": "SCALAR",
        })
        return idx

    # Build glTF nodes: one node per logical group; if a node has multiple mesh parts,
    # put primitives into a single glTF mesh or child mesh nodes.
    # Putting each MeshPart as a child node (like Blender export) keeps every part addressable!
    gltf_nodes = []
    node_idx_map = {}

    # First reserve indices for all structural nodes
    ordered_names = list(nodes.keys())
    for name in ordered_names:
        node_idx_map[name] = len(gltf_nodes)
        gltf_nodes.append({"name": name})

    total_tris = 0
    for name in ordered_names:
        spec = nodes[name]
        gnode = gltf_nodes[node_idx_map[name]]
        t = spec["translation"]
        if any(abs(v) > 1e-7 for v in t):
            gnode["translation"] = [round(v, 6) for v in t]
        if spec["hidden"]:
            gnode["extras"] = {"hidden": True}

        children = [node_idx_map[c] for c in spec.get("children", [])]

        parts = spec["parts"]
        if len(parts) == 1 and not children and name == "Sign_Face":
            # Sign_Face directly carries its mesh (or as mesh node)
            mp = parts[0]
            pos, nrm, tris = compute_smooth_normals(mp.positions, mp.tris, flat=mp.flat)
            total_tris += len(tris)
            attrs = {"POSITION": push_vec3(pos), "NORMAL": push_vec3(nrm)}
            if mp.uvs is not None:
                attrs["TEXCOORD_0"] = push_vec2(mp.uvs)
            m_idx = len(meshes)
            meshes.append({
                "name": mp.name,
                "primitives": [{"attributes": attrs, "indices": push_indices(tris), "material": mat_idx[mp.material]}],
            })
            gnode["mesh"] = m_idx
        else:
            for mp in parts:
                pos, nrm, tris = compute_smooth_normals(mp.positions, mp.tris, flat=mp.flat)
                total_tris += len(tris)
                attrs = {"POSITION": push_vec3(pos), "NORMAL": push_vec3(nrm)}
                if mp.uvs is not None:
                    attrs["TEXCOORD_0"] = push_vec2(mp.uvs)
                m_idx = len(meshes)
                meshes.append({
                    "name": mp.name,
                    "primitives": [{"attributes": attrs, "indices": push_indices(tris), "material": mat_idx[mp.material]}],
                })
                c_idx = len(gltf_nodes)
                gltf_nodes.append({"name": mp.name, "mesh": m_idx})
                children.append(c_idx)

        if children:
            gnode["children"] = children

    while len(buf) % 4 != 0:
        buf.append(0)

    gltf = {
        "asset": {"version": "2.0", "generator": "Pofuduk Gorilla Builder"},
        "scene": 0,
        "scenes": [{"name": "Scene", "nodes": [node_idx_map["Gorilla"], node_idx_map["Props"]]}],
        "nodes": gltf_nodes,
        "meshes": meshes,
        "materials": gltf_mats,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(buf)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(buf)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(buf), 0x004E4942))
        f.write(buf)

    return total_tris, os.path.getsize(out_path)


if __name__ == "__main__":
    nodes = build_gorilla_scene()
    tris, size = export_glb(nodes, OUT_PATH)
    print(f"Exported {OUT_PATH}: {tris} triangles, {size} bytes")
