"""Build assets/model/seal.glb — sculpted chibi-detailed Harbor Seal for Pofuduk.

Pure Python glTF 2.0 binary generator producing smooth-shaded, position-welded-normal
toon meshes with pearl-silver coat, dorsal spots, cream belly, plump whisker pads,
sculpted whiskers, button nose, glossy eyes, webbed pectoral flippers, bifurcated
tail flukes, and Seal props (BeachBall, Fish, Sign, Laptop).

Usage:
  python scripts/build_seal_glb.py
"""

import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import build_gorilla_glb as glb_util
import build_eagle_glb as eagle_util

OUT_PATH = os.path.join(ROOT_DIR, "assets", "model", "seal.glb")

v_add = glb_util.v_add
lerp = glb_util.lerp
smoothstep = glb_util.smoothstep
rot_xyz = glb_util.rot_xyz
MeshPart = glb_util.MeshPart
make_uv_sphere = glb_util.make_uv_sphere
make_sweep = glb_util.make_sweep
make_torus_arc = glb_util.make_torus_arc
make_box = glb_util.make_box
make_cylinder = glb_util.make_cylinder
make_plane = glb_util.make_plane


def make_arc(R, tube, a0, a1, center):
    return make_torus_arc(R, tube, a1 - a0, 20, 10, lambda p: v_add(center, glb_util.rot_z(p, a0)))

MATERIALS = {
    "Seal_Silver": ("#BDC8D4", 0.65, 0.0, False),
    "Seal_Spot": ("#6D7B8B", 0.68, 0.0, False),
    "Seal_Cream": ("#F5F6F8", 0.72, 0.0, False),
    "Nose": ("#1D1E24", 0.28, 0.0, False),
    "Whisker": ("#2C2E36", 0.55, 0.0, False),
    "Claw": ("#25262C", 0.32, 0.0, False),
    "Eye": ("#111216", 0.12, 0.0, False),
    "Eye_Highlight": ("#FFFFFF", 0.25, 1.0, False),
    "Blush": ("#F6A3B8", 0.70, 0.0, False),
    "Mouth": ("#5A2732", 0.50, 0.0, False),
    "Tongue": ("#E36A7E", 0.48, 0.0, False),
    "Wood": ("#C8985F", 0.70, 0.0, False),
    "Sign_Face": ("#FFF5E1", 0.85, 0.0, False),
    "Cap": ("#9DB7F5", 0.85, 0.0, False),
    "Cap_Pompom": ("#FFFFFF", 0.90, 0.0, False),
    "Laptop": ("#C9CED6", 0.35, 0.0, False),
    "Laptop_Screen": ("#9FD3FF", 0.20, 0.6, False),
    "Fish": ("#9BC4DC", 0.35, 0.0, False),
    "Fish_Dark": ("#4B708A", 0.45, 0.0, False),
    "Ball_Red": ("#E84A4A", 0.38, 0.0, False),
    "Ball_Blue": ("#2E7BE6", 0.38, 0.0, False),
    "Ball_Yellow": ("#F7C93B", 0.38, 0.0, False),
    "Ball_White": ("#FAF9F6", 0.40, 0.0, False),
}


def build_seal_scene():
    nodes = {}

    def add_node(name, parent=None, t=(0.0, 0.0, 0.0), hidden=False):
        nodes[name] = {
            "name": name,
            "parent": parent,
            "translation": list(t),
            "children": [],
            "parts": [],
            "hidden": hidden,
        }
        if parent is not None:
            nodes[parent].setdefault("children", []).append(name)
        return name

    def node_world(name):
        cx = cy = cz = 0.0
        cur = name
        while cur is not None:
            tx, ty, tz = nodes[cur]["translation"]
            cx += tx
            cy += ty
            cz += tz
            cur = nodes[cur]["parent"]
        return (cx, cy, cz)

    def add_mesh(node_name, mesh_name, mat, pos, tris, uvs=None, flat=False):
        ox, oy, oz = node_world(node_name)
        local_pos = [(p[0] - ox, p[1] - oy, p[2] - oz) for p in pos]
        mp = MeshPart(mesh_name, mat, (ox, oy, oz))
        mp.positions = local_pos
        mp.tris = tris
        mp.uvs = uvs
        mp.flat = flat
        nodes[node_name]["parts"].append(mp)

    # ---------------- Hierarchy
    add_node("Seal", None, (0.0, 0.0, 0.0))
    add_node("Body", "Seal", (0.0, 0.220, 0.0))
    add_node("Head", "Body", (0.0, 0.295, 0.025))  # world (0, 0.515, 0.025)

    # ---------------- Chubby Teardrop Seal Torso + Cream Belly + Dappled Back Spots
    BODY_C = (0.0, 0.315, 0.010)

    def body_xf(u):
        x, y, z = u
        # wide squishy seal base curving smoothly up into thick neck rolls
        t_up = smoothstep(-0.75, 0.85, y)
        roll = 0.010 * math.sin(y * math.pi * 2.5) * (1.0 - abs(y))
        rx = lerp(0.258, 0.168, t_up) + roll
        rz = lerp(0.275, 0.174, t_up) + roll
        ry = 0.255
        # curve lower back nicely backward for sleek marine silhouette
        sweep_z = -0.045 * smoothstep(0.0, -0.85, y)
        return (BODY_C[0] + x * rx, BODY_C[1] + y * ry, BODY_C[2] + z * rz + sweep_z)

    add_mesh("Body", "Body_Mesh", "Seal_Silver", *make_uv_sphere(38, 28, body_xf))

    # Creamy pale belly front apron
    def belly_xf(u):
        x, y, z = u
        t_up = smoothstep(-0.75, 0.85, y)
        rx = lerp(0.195, 0.125, t_up)
        return (x * rx, 0.305 + y * 0.215, 0.135 + z * 0.135)

    add_mesh("Body", "Body_Belly", "Seal_Cream", *make_uv_sphere(26, 20, belly_xf))

    # Harbor seal dappled spots on back & flanks
    spot_specs = (
        ("Spot_Back1", (0.115, 0.395, -0.135), (0.055, 0.062, 0.042), (0.1, -0.4, 0.1)),
        ("Spot_Back2", (-0.132, 0.335, -0.155), (0.062, 0.068, 0.045), (-0.1, 0.5, -0.2)),
        ("Spot_FlankL", (0.205, 0.255, -0.035), (0.044, 0.055, 0.052), (0.0, 0.2, 0.2)),
        ("Spot_FlankR", (-0.198, 0.290, 0.020), (0.040, 0.048, 0.045), (0.0, -0.3, -0.1)),
        ("Spot_Hip", (0.045, 0.210, -0.210), (0.058, 0.050, 0.042), (0.2, 0.1, 0.0)),
    )
    for name, c, r, rot in spot_specs:
        add_mesh(
            "Body",
            name,
            "Seal_Spot",
            *make_uv_sphere(16, 12, lambda u, c=c, r=r, rot=rot: v_add(c, rot_xyz((u[0] * r[0], u[1] * r[1], u[2] * r[2]), *rot))),
        )

    # ---------------- Head: round baby harp seal dome + double whisker pads + button nose + whiskers!
    HEAD_C = (0.0, 0.665, 0.028)

    def head_xf(u):
        x, y, z = u
        # slightly broader lower cheeks, super round top crown
        cheek = lerp(1.06, 0.90, smoothstep(-0.3, 0.85, y))
        return (HEAD_C[0] + x * 0.212 * cheek, HEAD_C[1] + y * 0.175, HEAD_C[2] + z * 0.205)

    add_mesh("Head", "Head_Mesh", "Seal_Silver", *make_uv_sphere(38, 28, head_xf))

    # Pale lower face mask
    add_mesh("Head", "Face_Cream", "Seal_Cream", *make_uv_sphere(26, 18, lambda u: (u[0] * 0.145, 0.618 + u[1] * 0.095, 0.135 + u[2] * 0.085)))

    # Iconic plump double Whisker Pads (left & right cushion cheeks)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_mesh("Head", f"WhiskerPad_{side}", "Seal_Cream", *make_uv_sphere(20, 14, lambda u, s=s: (s * 0.052 + u[0] * 0.068, 0.608 + u[1] * 0.050, 0.205 + u[2] * 0.062)))
        # Tiny dark ear dimples (for contract + natural earless seal look)
        add_node(f"Ear_{side}", "Head", (s * 0.195, 0.680 - 0.515, -0.025))
        add_mesh(f"Ear_{side}", f"Ear_{side}_Dimple", "Seal_Spot", *make_uv_sphere(12, 8, lambda u, s=s: (s * 0.202 + u[0] * 0.016, 0.680 + u[1] * 0.020, -0.025 + u[2] * 0.018)))

        # Sculpted Whiskers: 3 sleek arched dark bristles on each pad!
        for wk, (dy, dz, spread) in enumerate(((0.012, 0.010, 0.20), (0.0, 0.0, 0.0), (-0.012, -0.008, -0.22))):
            w_pts = [
                (s * 0.082, 0.608 + dy, 0.232 + dz),
                (s * 0.145, 0.606 + dy + spread * 0.018, 0.224 + dz),
                (s * 0.205, 0.594 + dy + spread * 0.042, 0.202 + dz),
            ]
            add_mesh("Head", f"Whisker_{side}_{wk}", "Whisker", *make_sweep(w_pts, [(0.004, 0.004), (0.003, 0.003), (0.0018, 0.0018)], sides=6))

    # Velvety black heart-shaped Seal Nose
    def nose_xf(u):
        x, y, z = u
        top_w = lerp(0.75, 1.15, smoothstep(-0.6, 0.6, y))
        return (x * 0.042 * top_w, 0.642 + y * 0.028, 0.254 + z * 0.028)

    add_mesh("Head", "Nose", "Nose", *make_uv_sphere(20, 14, nose_xf))
    add_mesh("Head", "Nose_Shine", "Eye_Highlight", *make_uv_sphere(10, 8, lambda u: (0.014 + u[0] * 0.010, 0.652 + u[1] * 0.007, 0.274 + u[2] * 0.005)))

    # Cute white brow dots (Brow_L / Brow_R) + Blush cheeks
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Brow_{side}", "Head", (s * 0.088, 0.728 - 0.515, 0.172))
        add_mesh(f"Brow_{side}", f"Brow_{side}_Dot", "Seal_Cream", *make_uv_sphere(14, 10, lambda u, s=s: (s * 0.088 + u[0] * 0.032, 0.728 + u[1] * 0.016, 0.194 + u[2] * 0.018)))
        add_node(f"Blush_{side}", "Head", (s * 0.145, 0.625 - 0.515, 0.145))
        add_mesh(f"Blush_{side}", f"Blush_{side}_Mesh", "Blush", *make_uv_sphere(14, 10, lambda u, s=s: (s * 0.145 + u[0] * 0.030, 0.625 + u[1] * 0.019, 0.172 + u[2] * 0.016)))

    # Giant Glossy Puppy-Seal Eyes
    add_node("Eyes_Open", "Head", (0.0, 0.678 - 0.515, 0.168))
    add_node("Eyes_Closed", "Head", (0.0, 0.678 - 0.515, 0.168), hidden=True)
    add_node("Eyes_Happy", "Head", (0.0, 0.678 - 0.515, 0.168), hidden=True)
    add_node("Eyes_Dizzy", "Head", (0.0, 0.678 - 0.515, 0.168), hidden=True)

    for s, side in ((1.0, "L"), (-1.0, "R")):
        ex, ey, ez = s * 0.095, 0.678, 0.195
        add_mesh("Eyes_Open", f"Eye_{side}", "Eye", *make_uv_sphere(22, 16, lambda u, s=s, ex=ex, ey=ey, ez=ez: (ex + u[0] * 0.038, ey + u[1] * 0.042, ez + u[2] * 0.025)))
        add_mesh("Eyes_Open", f"Eye_Hi_{side}", "Eye_Highlight", *make_uv_sphere(12, 8, lambda u, s=s, ex=ex, ey=ey, ez=ez: (ex + 0.011 + u[0] * 0.014, ey + 0.015 + u[1] * 0.014, ez + 0.021 + u[2] * 0.008)))
        add_mesh("Eyes_Open", f"Eye_Hi2_{side}", "Eye_Highlight", *make_uv_sphere(8, 6, lambda u, s=s, ex=ex, ey=ey, ez=ez: (ex - 0.011 + u[0] * 0.006, ey - 0.012 + u[1] * 0.006, ez + 0.022 + u[2] * 0.004)))
        add_mesh("Eyes_Closed", f"EyeC_{side}", "Eye", *make_arc(0.036, 0.007, -math.pi * 0.85, -math.pi * 0.15, (ex, ey + 0.008, ez + 0.015)))
        add_mesh("Eyes_Happy", f"EyeH_{side}", "Eye", *make_arc(0.036, 0.007, math.pi * 0.15, math.pi * 0.85, (ex, ey - 0.006, ez + 0.015)))
        for ang, tag in ((0.78, "a"), (-0.78, "b")):
            pts = [
                (ex + math.cos(ang) * 0.028, ey + math.sin(ang) * 0.028, ez + 0.018),
                (ex - math.cos(ang) * 0.028, ey - math.sin(ang) * 0.028, ez + 0.018),
            ]
            add_mesh("Eyes_Dizzy", f"EyeD_{side}_{tag}", "Eye", *make_sweep(pts, [(0.0065, 0.0065), (0.0065, 0.0065)], sides=8))

    # ":3" cute seal smile & Open Mouth
    add_node("Mouth_Smile", "Head", (0.0, 0.568 - 0.515, 0.215))
    add_mesh("Mouth_Smile", "Mouth_W_L", "Mouth", *make_arc(0.026, 0.0055, -math.pi * 0.90, -math.pi * 0.05, (0.024, 0.580, 0.256)))
    add_mesh("Mouth_Smile", "Mouth_W_R", "Mouth", *make_arc(0.026, 0.0055, -math.pi * 0.95, -math.pi * 0.10, (-0.024, 0.580, 0.256)))

    add_node("Mouth_Open", "Head", (0.0, 0.560 - 0.515, 0.212), hidden=True)
    add_mesh("Mouth_Open", "Mouth_Cavity", "Mouth", *make_uv_sphere(18, 12, lambda u: (u[0] * 0.044, 0.568 + u[1] * 0.036, 0.250 + u[2] * 0.024)))
    add_mesh("Mouth_Open", "Mouth_Tongue", "Tongue", *make_uv_sphere(14, 10, lambda u: (u[0] * 0.030, 0.550 + u[1] * 0.018, 0.260 + u[2] * 0.020)))

    # NightCap under Head
    add_node("NightCap", "Head", (0.0, 0.805 - 0.515, 0.0), hidden=True)
    cap_pts = [(0.0, 0.785, 0.01), (0.03, 0.915, -0.02), (0.135, 0.975, -0.07), (0.205, 0.895, -0.10)]
    cap_rad = [(0.155, 0.160), (0.098, 0.102), (0.040, 0.040), (0.018, 0.018)]
    add_mesh("NightCap", "NightCap_Cone", "Cap", *make_sweep(cap_pts, cap_rad, sides=16))
    add_mesh("NightCap", "NightCap_Pompom", "Cap_Pompom", *make_uv_sphere(14, 10, lambda u: (0.210 + u[0] * 0.038, 0.885 + u[1] * 0.038, -0.105 + u[2] * 0.038)))

    # ---------------- Front Pectoral Flippers (Arm_L / Arm_R) with ridges + tiny claws!
    for s, side in ((1.0, "L"), (-1.0, "R")):
        sh = (s * 0.175, 0.425, 0.055)
        add_node(f"Arm_{side}", "Body", (sh[0], sh[1] - 0.220, sh[2]))

        # Broad tapered paddle flipper extending down-outward along -Y
        f_pts = []
        f_rad = []
        for i in range(11):
            t = i / 10.0
            fx = sh[0] + s * (0.068 * math.sin(math.pi * (0.08 + 0.72 * t)) + 0.025 * t)
            fy = sh[1] - 0.240 * (t ** 1.05)
            fz = sh[2] + 0.045 * (t ** 1.2)
            cap = smoothstep(0.0, 0.18, t)
            taper = lerp(1.0, 0.35, smoothstep(0.55, 1.0, t))
            rx = lerp(0.026, 0.044, cap) * taper
            rz = lerp(0.048, 0.095, smoothstep(0.15, 0.65, t)) * taper
            f_pts.append((fx, fy, fz))
            f_rad.append((rx, rz))
        add_mesh(f"Arm_{side}", f"Flipper_{side}_Paddle", "Seal_Silver", *make_sweep(f_pts, f_rad, sides=18))

        # Subtle webbed flipper fingers + sculpted paddle ridges + tiny claws
        for dk in range(4):
            dt = dk / 3.0
            cx = sh[0] + s * lerp(0.052, 0.072, dt)
            cy = sh[1] - lerp(0.205, 0.232, math.sin(math.pi * (0.2 + 0.6 * dt)))
            cz = sh[2] + lerp(0.012, 0.082, dt)
            r_pts = [(sh[0] + s * 0.030, sh[1] - 0.08, sh[2] + 0.01), (cx, cy + 0.02, cz * 0.92)]
            add_mesh(f"Arm_{side}", f"Flipper_{side}_Ridge_{dk}", "Seal_Spot", *make_sweep(r_pts, [(0.008, 0.008), (0.005, 0.005)], sides=8))
            add_mesh(f"Arm_{side}", f"Flipper_{side}_Claw_{dk}", "Claw", *make_uv_sphere(10, 8, lambda u, cx=cx, cy=cy, cz=cz: (cx + u[0] * 0.008, cy + u[1] * 0.012, cz + u[2] * 0.008)))

        if side == "R":
            add_node("Hand_R_Socket", "Arm_R", (-0.04, -0.215, 0.05))

    # ---------------- Lower Chubby Flipper Pads (Leg_L / Leg_R) resting solidly at y=0
    for s, side in ((1.0, "L"), (-1.0, "R")):
        hip = (s * 0.115, 0.110, 0.045)
        add_node(f"Leg_{side}", "Body", (hip[0], hip[1] - 0.220, hip[2]))
        add_mesh(
            f"Leg_{side}",
            f"Leg_{side}_Pad",
            "Seal_Silver",
            *make_uv_sphere(18, 12, lambda u, s=s: (s * 0.132 + u[0] * 0.072, 0.068 + u[1] * 0.055, 0.095 + u[2] * 0.095)),
        )

    # ---------------- Twin Scalloped Tail Flukes (Tail) sweeping gracefully out back
    add_node("Tail", "Body", (0.0, 0.125 - 0.220, -0.215))
    # Tail stem
    add_mesh("Tail", "Tail_Stem", "Seal_Silver", *make_sweep([(0.0, 0.130, -0.200), (0.0, 0.092, -0.285), (0.0, 0.075, -0.355)], [(0.088, 0.072), (0.062, 0.052), (0.040, 0.036)], sides=16))
    # Webbed twin tail flukes L & R
    for s, side in ((1.0, "L"), (-1.0, "R")):
        fluke_pts = [
            (0.0, 0.078, -0.345),
            (s * 0.085, 0.088, -0.415),
            (s * 0.165, 0.098, -0.465),
        ]
        add_mesh("Tail", f"Tail_Fluke_{side}", "Seal_Silver", *make_sweep(fluke_pts, [(0.038, 0.025), (0.062, 0.018), (0.022, 0.010)], sides=14))

    # ---------------- Props
    add_node("Props", None, (0.0, 0.0, 0.0))
    add_node("Sign", "Props", (0.0, 0.0, 0.0), hidden=True)
    add_mesh("Sign", "Sign_Stick", "Wood", *make_cylinder(0.014, 0.016, 0.16, 12, center=(0.0, 0.0, -0.005)))
    add_mesh("Sign", "Sign_Board", "Wood", *make_box(0.50, 0.31, 0.024, center=(0.0, 0.23, 0.0)), flat=True)
    add_node("Sign_Face", "Sign", (0.0, 0.23, 0.013))
    add_mesh("Sign_Face", "Sign_Face_Mesh", "Sign_Face", *make_plane(0.47, 0.28, center=(0.0, 0.23, 0.0135)), flat=True)

    add_node("Laptop", "Props", (0.0, 0.15, 0.30), hidden=True)
    add_mesh("Laptop", "Laptop_Base", "Laptop", *make_box(0.32, 0.02, 0.21, center=(0.0, 0.16, 0.30)), flat=True)
    add_mesh("Laptop", "Laptop_Lid", "Laptop", *make_box(0.32, 0.21, 0.014, center=(0.0, 0.265, 0.425), rot=(0.28, 0.0, 0.0)), flat=True)
    add_mesh("Laptop", "Laptop_Screen", "Laptop_Screen", *make_plane(0.29, 0.18, center=(0.0, 0.263, 0.416)), flat=True)

    # Fresh silver Fish for Seal eat
    add_node("Fish", "Props", (0.0, 0.0, 0.0), hidden=True)
    add_mesh("Fish", "Fish_Body", "Fish", *make_uv_sphere(16, 12, lambda u: (u[0] * 0.032, 0.12 + u[1] * 0.115, u[2] * 0.044)))
    add_mesh("Fish", "Fish_TailFin", "Fish_Dark", *eagle_util.make_feather_blade(0.08, 0.042, 0.010, center=(0.0, -0.01, 0.0), rot=(0.0, 0.0, 0.0)))

    # Striped Circus BeachBall prop (balanced on nose!)
    add_node("BeachBall", "Props", (0.0, 0.0, 0.0), hidden=True)
    R_BALL = 0.115
    ball_mats = ("Ball_Red", "Ball_White", "Ball_Blue", "Ball_White", "Ball_Yellow", "Ball_White")
    for k, bm in enumerate(ball_mats):
        a0 = (k / 6.0) * math.tau
        a1 = ((k + 1) / 6.0) * math.tau

        def slice_xf(u, a0=a0, a1=a1):
            # map sphere sector cleanly into orange-peel wedge around Y axis
            lon = lerp(a0, a1, (math.atan2(u[2], u[0]) + math.pi) / math.tau)
            lat = math.asin(max(-1.0, min(1.0, u[1])))
            cl = math.cos(lat)
            r = R_BALL * (0.996 if bm == "Ball_White" else 1.0)
            return (math.cos(lon) * cl * r, math.sin(lat) * r, math.sin(lon) * cl * r)

        add_mesh("BeachBall", f"Ball_Wedge_{k}", bm, *make_uv_sphere(12, 16, slice_xf))
    # Top/bottom cap medallions
    add_mesh("BeachBall", "Ball_CapTop", "Ball_White", *make_uv_sphere(12, 8, lambda u: (u[0] * 0.036, R_BALL * 0.94 + u[1] * 0.012, u[2] * 0.036)))
    add_mesh("BeachBall", "Ball_CapBot", "Ball_White", *make_uv_sphere(12, 8, lambda u: (u[0] * 0.036, -R_BALL * 0.94 + u[1] * 0.012, u[2] * 0.036)))

    # Ground seal at y = 0
    min_y = min(
        p[1] + mp.origin[1]
        for n in nodes.values()
        if not n["name"].startswith(("Props", "Sign", "Laptop", "Fish", "BeachBall"))
        for mp in n["parts"]
        for p in mp.positions
    )
    if abs(min_y) > 1e-6:
        nodes["Body"]["translation"][1] -= min_y

    return nodes


def export_seal():
    orig_glb, orig_eagle = glb_util.MATERIALS, eagle_util.MATERIALS
    glb_util.MATERIALS = eagle_util.MATERIALS = MATERIALS
    try:
        nodes = build_seal_scene()
        return eagle_util.export_glb_with_root(nodes, OUT_PATH, "Seal")
    finally:
        glb_util.MATERIALS, eagle_util.MATERIALS = orig_glb, orig_eagle


if __name__ == "__main__":
    export_seal()
