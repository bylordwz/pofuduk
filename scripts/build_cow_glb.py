"""Build assets/model/cow.glb — sculpted chibi-detailed dairy Cow for Pofuduk.

Pure Python glTF 2.0 binary generator producing smooth-shaded, position-welded-normal
toon meshes with Holstein patches, curved ivory horns, floppy cow ears, pink muzzle,
udders, cloven hooves, bushy cow tail, and Cow props (Grass, Milk, Sign, Laptop).

Usage:
  python scripts/build_cow_glb.py
"""

import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import build_gorilla_glb as glb_util
import build_eagle_glb as eagle_util

OUT_PATH = os.path.join(ROOT_DIR, "assets", "model", "cow.glb")

v_add = glb_util.v_add
lerp = glb_util.lerp
smoothstep = glb_util.smoothstep
rot_y = glb_util.rot_y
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
    "Coat_White": ("#FBF7EF", 0.80, 0.0, False),
    "Coat_Black": ("#212229", 0.78, 0.0, False),
    "Coat_Cream": ("#EFE6D5", 0.80, 0.0, False),
    "Pink_Skin": ("#F6B0BD", 0.72, 0.0, False),
    "Nostril": ("#8D4B59", 0.55, 0.0, False),
    "Horn": ("#EBD5A7", 0.42, 0.0, False),
    "Hoof": ("#2A282D", 0.40, 0.0, False),
    "Eye": ("#151419", 0.14, 0.0, False),
    "Eye_Highlight": ("#FFFFFF", 0.25, 1.0, False),
    "Blush": ("#F49CB3", 0.70, 0.0, False),
    "Mouth": ("#59232E", 0.50, 0.0, False),
    "Tongue": ("#E46B7D", 0.48, 0.0, False),
    "Wood": ("#C8985F", 0.70, 0.0, False),
    "Sign_Face": ("#FFF5E1", 0.85, 0.0, False),
    "Cap": ("#9DB7F5", 0.85, 0.0, False),
    "Cap_Pompom": ("#FFFFFF", 0.90, 0.0, False),
    "Laptop": ("#C9CED6", 0.35, 0.0, False),
    "Laptop_Screen": ("#9FD3FF", 0.20, 0.6, False),
    "Grass_Green": ("#54B948", 0.72, 0.0, False),
    "Grass_Dark": ("#388E3C", 0.75, 0.0, False),
    "Milk_Glass": ("#E5F3FA", 0.22, 0.08, False),
    "Milk_White": ("#FFFFFF", 0.35, 0.1, False),
    "Milk_Cap": ("#E24C4B", 0.45, 0.0, False),
}


def make_patch_blob(center, radii, rot=(0.0, 0.0, 0.0)):
    def xf(u):
        x, y, z = u
        # gentle organic kidney/Holstein contour wobble
        ang = math.atan2(y, x)
        wob = 1.0 + 0.16 * math.cos(2.0 * ang + 0.6) + 0.10 * math.sin(3.0 * ang - 0.4)
        p = rot_xyz((x * radii[0] * wob, y * radii[1] * wob, z * radii[2]), *rot)
        return v_add(center, p)
    return make_uv_sphere(20, 14, xf)


def build_cow_scene():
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
    add_node("Cow", None, (0.0, 0.0, 0.0))
    add_node("Body", "Cow", (0.0, 0.240, 0.0))
    add_node("Head", "Body", (0.0, 0.285, 0.025))  # world (0, 0.525, 0.025)

    # ---------------- Torso (chubby dairy pear silhouette + Holstein patches + pink udder)
    BODY_C = (0.0, 0.345, -0.005)

    def body_xf(u):
        x, y, z = u
        pear = lerp(1.08, 0.78, smoothstep(-0.65, 0.80, y))
        rx = 0.232 * pear
        rz = 0.228 * pear
        belly_fwd = 0.022 * smoothstep(0.0, 0.7, z) * (1.0 - abs(y) * 0.6)
        return (BODY_C[0] + x * rx, BODY_C[1] + y * 0.235, BODY_C[2] + z * rz + belly_fwd)

    add_mesh("Body", "Body_Mesh", "Coat_White", *make_uv_sphere(38, 28, body_xf))

    # Holstein patches sculpted softly onto body surface
    add_mesh("Body", "Spot_BackL", "Coat_Black", *make_patch_blob((0.158, 0.415, -0.055), (0.088, 0.105, 0.082), (0.15, 0.4, -0.2)))
    add_mesh("Body", "Spot_HipR", "Coat_Black", *make_patch_blob((-0.175, 0.255, 0.045), (0.092, 0.095, 0.088), (-0.1, -0.5, 0.2)))
    add_mesh("Body", "Spot_Spine", "Coat_Black", *make_patch_blob((-0.04, 0.380, -0.178), (0.115, 0.095, 0.055), (0.1, 0.0, 0.3)))
    add_mesh("Body", "Spot_SideL", "Coat_Black", *make_patch_blob((0.185, 0.240, 0.095), (0.068, 0.075, 0.070), (0.0, 0.6, 0.0)))

    # Cozy soft cream belly sheen
    add_mesh("Body", "Body_Chest", "Coat_Cream", *make_uv_sphere(22, 16, lambda u: (u[0] * 0.138, 0.310 + u[1] * 0.125, 0.158 + u[2] * 0.065)))

    # Plump pink cow udder + 4 cute teats on lower belly
    add_mesh("Body", "Udder_Base", "Pink_Skin", *make_uv_sphere(22, 16, lambda u: (u[0] * 0.112, 0.168 + u[1] * 0.065, 0.152 + u[2] * 0.078)))
    for tx, tz, idx in ((-0.048, 0.205, 0), (0.048, 0.205, 1), (-0.042, 0.145, 2), (0.042, 0.145, 3)):
        t_pts = [(tx, 0.142, tz), (tx * 1.08, 0.116, tz + 0.014)]
        add_mesh("Body", f"Udder_Teat_{idx}", "Pink_Skin", *make_sweep(t_pts, [(0.016, 0.016), (0.010, 0.010)], sides=10))

    # ---------------- Head: wide gentle face + horns + Holstein eye patch + floppy ears + big pink muzzle
    HEAD_C = (0.0, 0.680, 0.030)

    def head_xf(u):
        x, y, z = u
        # slightly broader cheeks below, gentle tapered poll on top
        t_up = smoothstep(-0.4, 0.85, y)
        rx = 0.228 * lerp(1.06, 0.86, t_up)
        ry = 0.195
        rz = 0.208 * lerp(1.04, 0.90, t_up)
        return (HEAD_C[0] + x * rx, HEAD_C[1] + y * ry, HEAD_C[2] + z * rz)

    add_mesh("Head", "Head_Mesh", "Coat_White", *make_uv_sphere(38, 28, head_xf))

    # Iconic asymmetric Holstein patch over Left Eye & Right Crown
    add_mesh("Head", "Head_Patch_L", "Coat_Black", *make_patch_blob((0.105, 0.720, 0.145), (0.095, 0.088, 0.068), (-0.15, 0.42, 0.2)))
    add_mesh("Head", "Head_Patch_R", "Coat_Black", *make_patch_blob((-0.125, 0.775, -0.025), (0.082, 0.072, 0.082), (0.2, -0.3, -0.2)))

    # Cute fluffy top hair tuft between horns
    for k, ang in enumerate((-0.28, 0.0, 0.30)):
        bx = 0.035 * math.sin(ang)
        pts = [(bx, 0.855, 0.055), (bx * 1.4, 0.900, 0.075), (bx * 1.7, 0.892, 0.115)]
        add_mesh("Head", f"Hair_Tuft_{k}", "Coat_Black", *make_sweep(pts, [(0.028, 0.024), (0.022, 0.020), (0.008, 0.008)], sides=10))

    # Curved creamy-ivory cow horns
    for s, side in ((1.0, "L"), (-1.0, "R")):
        horn_pts = []
        horn_rad = []
        for i in range(9):
            t = i / 8.0
            hx = s * (0.122 + 0.085 * math.sin(math.pi * 0.65 * t) - 0.025 * (t ** 2))
            hy = 0.822 + 0.085 * t + 0.022 * (t ** 2)
            hz = 0.015 + 0.052 * (t ** 1.3)
            r = lerp(0.036, 0.008, t ** 0.85)
            horn_pts.append((hx, hy, hz))
            horn_rad.append((r, r * 0.95))
        add_mesh("Head", f"Horn_{side}", "Horn", *make_sweep(horn_pts, horn_rad, sides=14))
        add_mesh("Head", f"Horn_Ring_{side}", "Coat_Cream", *make_uv_sphere(12, 8, lambda u, s=s: (s * 0.128 + u[0] * 0.040, 0.822 + u[1] * 0.016, 0.016 + u[2] * 0.040)))

    # Floppy Cow Ears (Ear_L / Ear_R)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Ear_{side}", "Head", (s * 0.212, 0.725 - 0.525, -0.005))
        ec = (s * 0.268, 0.708, -0.010)
        ear_mat = "Coat_Black" if side == "L" else "Coat_White"

        def ear_xf(u, s=s, ec=ec):
            p = rot_xyz((u[0] * 0.082, u[1] * 0.044, u[2] * 0.026), 0.12, -s * 0.18, -s * 0.28)
            return v_add(ec, p)

        def ear_in_xf(u, s=s, ec=ec):
            p = rot_xyz((u[0] * 0.054, u[1] * 0.026, u[2] * 0.016), 0.12, -s * 0.18, -s * 0.28)
            return v_add((ec[0], ec[1] - 0.004, ec[2] + 0.016), p)

        add_mesh(f"Ear_{side}", f"Ear_{side}_Outer", ear_mat, *make_uv_sphere(18, 12, ear_xf))
        add_mesh(f"Ear_{side}", f"Ear_{side}_Inner", "Pink_Skin", *make_uv_sphere(14, 10, ear_in_xf))

    # Cute thick dark eyebrows (Brow_L / Brow_R)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Brow_{side}", "Head", (s * 0.092, 0.752 - 0.525, 0.175))
        bc = (s * 0.092, 0.752, 0.195)
        add_mesh(
            f"Brow_{side}",
            f"Brow_{side}_Mesh",
            "Coat_Black",
            *make_uv_sphere(14, 10, lambda u, s=s, bc=bc: v_add(bc, rot_xyz((u[0] * 0.044, u[1] * 0.015, u[2] * 0.020), 0.0, s * 0.30, -s * 0.14))),
        )

    # Big warm cow eyes + closed/happy/dizzy states
    add_node("Eyes_Open", "Head", (0.0, 0.702 - 0.525, 0.172))
    add_node("Eyes_Closed", "Head", (0.0, 0.702 - 0.525, 0.172), hidden=True)
    add_node("Eyes_Happy", "Head", (0.0, 0.702 - 0.525, 0.172), hidden=True)
    add_node("Eyes_Dizzy", "Head", (0.0, 0.702 - 0.525, 0.172), hidden=True)

    for s, side in ((1.0, "L"), (-1.0, "R")):
        ex, ey, ez = s * 0.096, 0.702, 0.198
        add_mesh("Eyes_Open", f"Eye_{side}", "Eye", *make_uv_sphere(20, 14, lambda u, s=s, ex=ex, ey=ey, ez=ez: (ex + u[0] * 0.031, ey + u[1] * 0.035, ez + u[2] * 0.022)))
        add_mesh("Eyes_Open", f"Eye_Hi_{side}", "Eye_Highlight", *make_uv_sphere(10, 8, lambda u, s=s, ex=ex, ey=ey, ez=ez: (ex + 0.010 + u[0] * 0.010, ey + 0.013 + u[1] * 0.010, ez + 0.019 + u[2] * 0.006)))
        # Closed / Happy / Dizzy
        add_mesh("Eyes_Closed", f"EyeC_{side}", "Eye", *make_arc(0.032, 0.0065, -math.pi * 0.85, -math.pi * 0.15, (ex, ey + 0.006, ez + 0.012)))
        add_mesh("Eyes_Happy", f"EyeH_{side}", "Eye", *make_arc(0.032, 0.0065, math.pi * 0.15, math.pi * 0.85, (ex, ey - 0.006, ez + 0.012)))
        for ang, tag in ((0.78, "a"), (-0.78, "b")):
            pts = [
                (ex + math.cos(ang) * 0.026, ey + math.sin(ang) * 0.026, ez + 0.014),
                (ex - math.cos(ang) * 0.026, ey - math.sin(ang) * 0.026, ez + 0.014),
            ]
            add_mesh("Eyes_Dizzy", f"EyeD_{side}_{tag}", "Eye", *make_sweep(pts, [(0.006, 0.006), (0.006, 0.006)], sides=8))

    # Big soft pink Cow Muzzle + nostrils + cheerful mouth
    def muzzle_xf(u):
        x, y, z = u
        broad = lerp(1.06, 0.90, smoothstep(-0.7, 0.7, y))
        return (x * 0.168 * broad, 0.602 + y * 0.095, 0.212 + z * 0.105)

    add_mesh("Head", "Muzzle", "Pink_Skin", *make_uv_sphere(32, 22, muzzle_xf))

    for s, side in ((1.0, "L"), (-1.0, "R")):
        nc = (s * 0.068, 0.625, 0.305)
        add_mesh(
            "Head",
            f"Nostril_{side}",
            "Nostril",
            *make_uv_sphere(16, 12, lambda u, s=s, nc=nc: v_add(nc, rot_xyz((u[0] * 0.024, u[1] * 0.016, u[2] * 0.014), 0.15, s * 0.32, s * 0.38))),
        )
        # Rosy blush
        add_node(f"Blush_{side}", "Head", (s * 0.160, 0.642 - 0.525, 0.150))
        add_mesh(f"Blush_{side}", f"Blush_{side}_Mesh", "Blush", *make_uv_sphere(14, 10, lambda u, s=s: (s * 0.160 + u[0] * 0.032, 0.642 + u[1] * 0.020, 0.175 + u[2] * 0.016)))

    # Mouth Smile / Open
    add_node("Mouth_Smile", "Head", (0.0, 0.558 - 0.525, 0.252))
    add_mesh("Mouth_Smile", "Mouth_Smile_Arc", "Mouth", *make_arc(0.056, 0.007, -math.pi * 0.80, -math.pi * 0.20, (0.0, 0.578, 0.298)))

    add_node("Mouth_Open", "Head", (0.0, 0.552 - 0.525, 0.248), hidden=True)
    add_mesh("Mouth_Open", "Mouth_Cavity", "Mouth", *make_uv_sphere(18, 12, lambda u: (u[0] * 0.048, 0.555 + u[1] * 0.038, 0.286 + u[2] * 0.024)))
    add_mesh("Mouth_Open", "Mouth_Tongue", "Tongue", *make_uv_sphere(16, 10, lambda u: (u[0] * 0.034, 0.536 + u[1] * 0.018, 0.296 + u[2] * 0.020)))

    # NightCap under Head
    add_node("NightCap", "Head", (0.0, 0.840 - 0.525, 0.005), hidden=True)
    cap_pts = [(0.0, 0.815, 0.01), (0.04, 0.945, -0.02), (0.145, 1.005, -0.075), (0.215, 0.925, -0.105)]
    cap_rad = [(0.165, 0.175), (0.105, 0.110), (0.042, 0.042), (0.018, 0.018)]
    add_mesh("NightCap", "NightCap_Cone", "Cap", *make_sweep(cap_pts, cap_rad, sides=16))
    add_mesh("NightCap", "NightCap_Pompom", "Cap_Pompom", *make_uv_sphere(14, 10, lambda u: (0.220 + u[0] * 0.040, 0.915 + u[1] * 0.040, -0.110 + u[2] * 0.040)))

    # ---------------- Front Arms (Arm_L / Arm_R) with smooth rounded shoulders + dark cloven hooves!
    for s, side in ((1.0, "L"), (-1.0, "R")):
        sh = (s * 0.190, 0.440, 0.025)
        add_node(f"Arm_{side}", "Body", (sh[0], sh[1] - 0.240, sh[2]))
        a_pts = []
        a_rad = []
        for i in range(9):
            t = i / 8.0
            ax = sh[0] + s * (0.042 * math.sin(math.pi * 0.72 * t) + 0.010 * t)
            ay = sh[1] - 0.215 * t
            az = sh[2] + 0.055 * (t ** 1.1)
            cap = smoothstep(0.0, 0.25, t)
            r = lerp(0.028, 0.062, cap) * lerp(1.0, 0.76, smoothstep(0.25, 1.0, t))
            a_pts.append((ax, ay, az))
            a_rad.append((r, r))
        add_mesh(f"Arm_{side}", f"Arm_{side}_Limb", "Coat_White", *make_sweep(a_pts, a_rad, sides=16))
        if side == "L":
            add_mesh(f"Arm_{side}", "Arm_L_Spot", "Coat_Black", *make_patch_blob((sh[0] + s * 0.036, sh[1] - 0.095, sh[2] + 0.032), (0.040, 0.048, 0.038), (0.0, 0.3, 0.0)))
        # Black cloven hoof cuff + sculpted dual front hoof toes
        add_mesh(f"Arm_{side}", f"Hoof_Arm_{side}", "Hoof", *make_cylinder(0.046, 0.049, 0.052, 16, center=(a_pts[-1][0], a_pts[-1][1] - 0.024, a_pts[-1][2])))
        for ts in (-1.0, 1.0):
            add_mesh(f"Arm_{side}", f"Hoof_Toe_{side}_{int(ts)}", "Hoof", *make_uv_sphere(10, 8, lambda u, ts=ts, ax=a_pts[-1][0], ay=a_pts[-1][1] - 0.036, az=a_pts[-1][2] + 0.026: (ax + ts * 0.018 + u[0] * 0.017, ay + u[1] * 0.016, az + u[2] * 0.022)))
        if side == "R":
            add_node("Hand_R_Socket", "Arm_R", (-0.02, -0.23, 0.075))

    # ---------------- Hind Legs (Leg_L / Leg_R) resting solidly on ground hooves
    for s, side in ((1.0, "L"), (-1.0, "R")):
        hip = (s * 0.145, 0.200, 0.020)
        add_node(f"Leg_{side}", "Body", (hip[0], hip[1] - 0.240, hip[2]))
        l_pts = [
            hip,
            (hip[0] + s * 0.012, 0.115, 0.055),
            (hip[0] + s * 0.010, 0.042, 0.080),
        ]
        add_mesh(f"Leg_{side}", f"Leg_{side}_Limb", "Coat_White", *make_sweep(l_pts, [(0.082, 0.082), (0.062, 0.064), (0.054, 0.056)], sides=16))
        add_mesh(f"Leg_{side}", f"Hoof_Leg_{side}", "Hoof", *make_cylinder(0.058, 0.054, 0.052, 16, center=(l_pts[-1][0], 0.026, l_pts[-1][2])))

    # ---------------- Cow Tail (slender rope tail + fluffy dark brush tip)
    add_node("Tail", "Body", (0.0, 0.215 - 0.240, -0.220))
    t_pts = [(0.0, 0.220, -0.215), (0.0, 0.155, -0.275), (0.025, 0.085, -0.315)]
    add_mesh("Tail", "Tail_Rope", "Coat_White", *make_sweep(t_pts, [(0.022, 0.022), (0.015, 0.015), (0.012, 0.012)], sides=12))
    add_mesh(
        "Tail",
        "Tail_Brush",
        "Coat_Black",
        *eagle_util.make_feather_blade(0.115, 0.042, 0.036, curve_z=-0.015, center=(0.025, 0.090, -0.315), rot=(-0.25, 0.0, 0.22)),
    )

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

    # Fresh Meadow Grass Bundle prop (Cow graze & eat!)
    add_node("Grass", "Props", (0.0, 0.0, 0.0), hidden=True)
    for k, (gx, gz, tilt, h) in enumerate(((-0.04, 0.01, -0.32, 0.21), (0.0, 0.02, 0.05, 0.24), (0.045, 0.0, 0.30, 0.20), (-0.02, -0.025, -0.18, 0.19), (0.025, -0.02, 0.22, 0.18))):
        b_pts = [(gx, 0.0, gz), (gx + math.sin(tilt) * 0.035, h * 0.55, gz + 0.01), (gx + math.sin(tilt) * 0.075, h, gz + 0.02)]
        mat = "Grass_Green" if k % 2 == 0 else "Grass_Dark"
        add_mesh("Grass", f"Grass_Blade_{k}", mat, *make_sweep(b_pts, [(0.022, 0.012), (0.018, 0.008), (0.004, 0.004)], sides=8))

    # Classic Glass Milk Bottle prop (Cow milk action!)
    add_node("Milk", "Props", (0.0, 0.0, 0.0), hidden=True)
    m_pts = [(0.0, 0.0, 0.0), (0.0, 0.12, 0.0), (0.0, 0.17, 0.0), (0.0, 0.22, 0.0)]
    add_mesh("Milk", "Milk_Bottle", "Milk_Glass", *make_sweep(m_pts, [(0.048, 0.048), (0.046, 0.046), (0.024, 0.024), (0.025, 0.025)], sides=16))
    add_mesh("Milk", "Milk_Fill", "Milk_White", *make_cylinder(0.041, 0.042, 0.115, 14, center=(0.0, 0.064, 0.0)))
    add_mesh("Milk", "Milk_CapTop", "Milk_Cap", *make_cylinder(0.027, 0.027, 0.024, 14, center=(0.0, 0.232, 0.0)))

    # Ground cow at y = 0
    min_y = min(
        p[1] + mp.origin[1]
        for n in nodes.values()
        if not n["name"].startswith(("Props", "Sign", "Laptop", "Grass", "Milk"))
        for mp in n["parts"]
        for p in mp.positions
    )
    if abs(min_y) > 1e-6:
        nodes["Body"]["translation"][1] -= min_y

    return nodes


def export_cow():
    orig_glb, orig_eagle = glb_util.MATERIALS, eagle_util.MATERIALS
    glb_util.MATERIALS = eagle_util.MATERIALS = MATERIALS
    try:
        nodes = build_cow_scene()
        return eagle_util.export_glb_with_root(nodes, OUT_PATH, "Cow")
    finally:
        glb_util.MATERIALS, eagle_util.MATERIALS = orig_glb, orig_eagle


if __name__ == "__main__":
    export_cow()
