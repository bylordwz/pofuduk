"""Build assets/model/eagle.glb — sculpted chibi-heroic Beşiktaş Black Eagle for Pofuduk.

Pure Python glTF 2.0 binary generator producing smooth-shaded, position-welded-normal
toon meshes with layered wings, articulated lower beak, fierce brow ridges, white ruff,
yellow talons with black claws, fan tail, and Eagle props (Tiner_Can, Fish, Sign, Laptop).

Usage:
  python scripts/build_eagle_glb.py
"""

import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import build_gorilla_glb as glb_util  # reuse pure-math geometry & glTF2 packer

OUT_PATH = os.path.join(ROOT_DIR, "assets", "model", "eagle.glb")

v_add = glb_util.v_add
v_sub = glb_util.v_sub
v_mul = glb_util.v_mul
lerp = glb_util.lerp
smoothstep = glb_util.smoothstep
rot_x = glb_util.rot_x
rot_y = glb_util.rot_y
rot_z = glb_util.rot_z
rot_xyz = glb_util.rot_xyz
MeshPart = glb_util.MeshPart
make_uv_sphere = glb_util.make_uv_sphere
make_sweep = glb_util.make_sweep
make_torus_arc = glb_util.make_torus_arc
make_box = glb_util.make_box
make_cylinder = glb_util.make_cylinder
make_plane = glb_util.make_plane

MATERIALS = {
    "Feather_Black": ("#1B1C22", 0.78, 0.0, False),
    "Feather_Charcoal": ("#2E313B", 0.76, 0.0, False),
    "Feather_White": ("#F7F6F2", 0.78, 0.0, False),
    "Beak": ("#F2A81D", 0.40, 0.0, False),
    "Cere": ("#FFD43B", 0.42, 0.0, False),
    "Eye": ("#121216", 0.14, 0.0, False),
    "Eye_Iris": ("#FFB81C", 0.22, 0.22, False),
    "Eye_Highlight": ("#FFFFFF", 0.25, 1.0, False),
    "Blush": ("#F6A3B8", 0.70, 0.0, False),
    "Mouth": ("#4B1D26", 0.50, 0.0, False),
    "Tongue": ("#DF6374", 0.48, 0.0, False),
    "Talon": ("#F0B028", 0.48, 0.0, False),
    "Claw": ("#17171C", 0.30, 0.0, False),
    "Wood": ("#C8985F", 0.70, 0.0, False),
    "Sign_Face": ("#FFF5E1", 0.85, 0.0, False),
    "Cap": ("#9DB7F5", 0.85, 0.0, False),
    "Cap_Pompom": ("#FFFFFF", 0.90, 0.0, False),
    "Laptop": ("#C9CED6", 0.35, 0.0, False),
    "Laptop_Screen": ("#9FD3FF", 0.20, 0.6, False),
    "Tiner_Can": ("#D4DCE6", 0.35, 0.0, False),
    "Tiner_Label": ("#1A428A", 0.55, 0.0, False),
    "Tiner_Cap": ("#D9383A", 0.45, 0.0, False),
    "Tiner_Cloth": ("#FAF9F4", 0.85, 0.0, False),
    "Fish": ("#9BC4DC", 0.35, 0.0, False),
    "Fish_Dark": ("#4B708A", 0.45, 0.0, False),
    "Fish_Belly": ("#EEF7FC", 0.45, 0.0, False),
}


def make_feather_blade(length, width, thick, curve_z=0.0, curve_y=0.0, center=(0, 0, 0), rot=(0, 0, 0)):
    """Sculpted smooth feather blade extending along -Y (tip) from 0 to -length."""
    def xf(u):
        x, y, z = u
        # map y in [-1, 1] -> t in [0, 1] from base to tip
        t = (1.0 - y) * 0.5
        # rounded taper at tip and base
        w = width * math.sin(math.pi * (0.12 + 0.82 * t)) ** 0.75
        th = thick * (1.0 - 0.55 * t)
        px = x * w
        py = -t * length
        pz = z * th + curve_z * (t ** 1.6)
        py += curve_y * (t ** 1.5)
        p = rot_xyz((px, py, pz), *rot)
        return v_add(center, p)

    return make_uv_sphere(14, 12, xf)


def build_eagle_scene():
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
    add_node("Eagle", None, (0.0, 0.0, 0.0))
    add_node("Body", "Eagle", (0.0, 0.310, 0.0))
    add_node("Head", "Body", (0.0, 0.255, 0.030))  # world (0, 0.565, 0.030)

    # ---------------- Body: proud upright raptor torso + white neck feather ruff
    BODY_C = (0.0, 0.375, 0.0)

    def body_xf(u):
        x, y, z = u
        # broad proud chest up top, sleek tapered pelvis/tail base below
        t_up = smoothstep(-0.75, 0.70, y)
        rx = lerp(0.135, 0.205, t_up)
        rz = lerp(0.145, 0.210, t_up)
        ry = 0.245
        # proud forward keel chest
        keel = 0.025 * smoothstep(0.0, 0.7, z) * smoothstep(-0.2, 0.65, y)
        # slight backward raptor posture tilt
        pz = z * rz + keel - 0.035 * y
        return (BODY_C[0] + x * rx, BODY_C[1] + y * ry, BODY_C[2] + pz)

    add_mesh("Body", "Body_Mesh", "Feather_Black", *make_uv_sphere(36, 26, body_xf))

    # Crisp white Beşiktaş breast chevron / chest crest highlight
    def breast_xf(u):
        x, y, z = u
        if z < 0.0:
            z *= 0.2
        return (x * 0.135 * (1.0 - 0.25 * (1.0 - y)), 0.430 + y * 0.115, 0.135 + z * 0.072)

    add_mesh("Body", "Body_ChestAccent", "Feather_Charcoal", *make_uv_sphere(24, 18, breast_xf))
    for k, (fx, fy, fz, sc) in enumerate(((0.0, 0.46, 0.18, 1.0), (-0.065, 0.44, 0.17, 0.85), (0.065, 0.44, 0.17, 0.85))):
        add_mesh("Body", f"Chest_Feather_{k}", "Feather_Charcoal", *make_feather_blade(0.11 * sc, 0.044 * sc, 0.016, curve_z=-0.01, center=(fx, fy, fz), rot=(0.24, fx * 1.4, -fx * 0.8)))

    # White neck feather ruff (jagged overlapping white collar points meeting black chest!)
    def ruff_xf(u):
        x, y, z = u
        ang = math.atan2(x, z)
        jag = 0.032 * math.cos(ang * 9.0) * smoothstep(-0.1, -0.95, y)
        rx = lerp(0.178, 0.134, smoothstep(-0.8, 0.8, y))
        rz = lerp(0.184, 0.140, smoothstep(-0.8, 0.8, y))
        return (x * rx, 0.542 + y * 0.104 + jag, 0.022 + z * rz)

    add_mesh("Body", "Neck_Ruff", "Feather_White", *make_uv_sphere(32, 20, ruff_xf))

    # ---------------- Head: fierce-noble white eagle head + swept crown + golden hooked beak
    HEAD_C = (0.0, 0.720, 0.030)

    def head_xf(u):
        x, y, z = u
        # aerodynamic raptor head: sleek brow, rounded cheeks, swept-back nape crest
        nape = -0.048 * smoothstep(0.05, 0.85, y) * smoothstep(0.1, -0.85, z)
        crown_flat = -0.015 * smoothstep(0.55, 1.0, y)
        rx = 0.185 * lerp(1.04, 0.90, smoothstep(-0.2, 0.85, y))
        ry = 0.175
        rz = 0.195
        return (HEAD_C[0] + x * rx, HEAD_C[1] + y * ry + crown_flat, HEAD_C[2] + z * rz + nape)

    add_mesh("Head", "Head_Mesh", "Feather_White", *make_uv_sphere(36, 26, head_xf))

    # Swept-back crest feather tufts on back of crown (adds dramatic eagle silhouette!)
    for idx_t, (ty, tz, sc) in enumerate(((0.835, -0.145, 1.0), (0.790, -0.165, 0.88), (0.745, -0.175, 0.76))):
        add_mesh(
            "Head",
            f"Head_Tuft_{idx_t}",
            "Feather_White",
            *make_feather_blade(0.11 * sc, 0.042 * sc, 0.016, curve_z=-0.01, center=(0.0, ty, tz), rot=(1.32, 0.0, 0.0)),
        )

    # Fierce angled eagle brow ridges (Brow_L / Brow_R — V-angled raptor stare)
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Brow_{side}", "Head", (s * 0.086, 0.758 - 0.565, 0.176 - 0.030))
        bc = (s * 0.086, 0.758, 0.174)

        def brow_xf(u, s=s, bc=bc):
            x, y, z = u
            p = rot_xyz((x * 0.068, y * 0.021, z * 0.048), 0.15, s * 0.34, s * 0.25)
            return v_add(bc, p)

        add_mesh(f"Brow_{side}", f"Brow_{side}_Mesh", "Feather_White", *make_uv_sphere(18, 12, brow_xf))

    # Piercing Eagle Eyes (Golden iris ring + glossy black pupil + crisp highlights)
    add_node("Eyes_Open", "Head", (0.0, 0.728 - 0.565, 0.175 - 0.030))
    add_node("Eyes_Closed", "Head", (0.0, 0.728 - 0.565, 0.175 - 0.030), hidden=True)
    add_node("Eyes_Happy", "Head", (0.0, 0.728 - 0.565, 0.175 - 0.030), hidden=True)
    add_node("Eyes_Dizzy", "Head", (0.0, 0.728 - 0.565, 0.175 - 0.030), hidden=True)

    for s, side in ((1.0, "L"), (-1.0, "R")):
        ex, ey, ez = s * 0.095, 0.726, 0.174
        # Golden iris rim
        def iris_xf(u, s=s, ex=ex, ey=ey, ez=ez):
            p = rot_y((u[0] * 0.043, u[1] * 0.041, u[2] * 0.024), s * 0.52)
            return (ex + p[0], ey + p[1], ez + p[2])

        add_mesh("Eyes_Open", f"Eye_Iris_{side}", "Eye_Iris", *make_uv_sphere(20, 14, iris_xf))

        # Dark glossy pupil
        def pupil_xf(u, s=s, ex=ex, ey=ey, ez=ez):
            p = rot_y((u[0] * 0.023, u[1] * 0.024, u[2] * 0.020), s * 0.52)
            return (ex + s * 0.005 + p[0], ey + p[1], ez + 0.008 + p[2])

        add_mesh("Eyes_Open", f"Eye_{side}", "Eye", *make_uv_sphere(18, 12, pupil_xf))

        # Crisp specular highlight
        def hi_xf(u, s=s, ex=ex, ey=ey, ez=ez):
            return (ex + s * 0.008 + 0.008 + u[0] * 0.010, ey + 0.012 + u[1] * 0.010, ez + 0.021 + u[2] * 0.006)

        add_mesh("Eyes_Open", f"Eye_Hi_{side}", "Eye_Highlight", *make_uv_sphere(10, 8, hi_xf))

        # Eyes_Closed / Happy / Dizzy
        def closed_xf(p, s=s, ex=ex, ey=ey, ez=ez):
            q = rot_z(p, math.pi)
            q = rot_y((q[0], q[1] * 0.78, q[2]), s * 0.52)
            return (ex + s * 0.004 + q[0], ey - 0.003 + q[1], ez + 0.016 + q[2])

        add_mesh("Eyes_Closed", f"Eyes_Closed_{side}", "Eye", *make_torus_arc(0.026, 0.0065, math.pi, 16, 8, closed_xf))

        def happy_xf(p, s=s, ex=ex, ey=ey, ez=ez):
            q = rot_y((p[0], p[1] * 1.05, p[2]), s * 0.52)
            return (ex + s * 0.004 + q[0], ey - 0.009 + q[1], ez + 0.016 + q[2])

        add_mesh("Eyes_Happy", f"Eyes_Happy_{side}", "Eye", *make_torus_arc(0.026, 0.0075, math.pi, 16, 8, happy_xf))

        for k in range(3):
            def dizzy_xf(p, s=s, k=k, ex=ex, ey=ey, ez=ez):
                q = rot_z(p, k * 2.1)
                q = rot_y(q, s * 0.52)
                return (ex + s * 0.004 + q[0], ey + q[1], ez + 0.016 + q[2])

            add_mesh("Eyes_Dizzy", f"Eyes_Dizzy_{side}_{k}", "Eye", *make_torus_arc(0.010 + k * 0.0075, 0.0042, math.pi * 1.45, 14, 7, dizzy_xf))

    # Blush
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_node(f"Blush_{side}", "Head", (s * 0.132, 0.672 - 0.565, 0.155 - 0.030))
        bc = (s * 0.132, 0.672, 0.155)
        add_mesh(f"Blush_{side}", f"Blush_{side}_Mesh", "Blush", *make_uv_sphere(14, 10, lambda u, s=s, bc=bc: v_add(bc, rot_y((u[0] * 0.028, u[1] * 0.018, u[2] * 0.009), s * 0.68))))

    # Hooked Eagle Beak (Beak_Upper fixed to Head + Beak_Lower articulated for screech/eat/tiner/talk!)
    beak_pts = [
        (0.0, 0.706, 0.195),
        (0.0, 0.705, 0.262),
        (0.0, 0.692, 0.316),
        (0.0, 0.664, 0.352),
        (0.0, 0.624, 0.350),
    ]
    beak_rad = [
        (0.052, 0.044),
        (0.044, 0.038),
        (0.032, 0.030),
        (0.018, 0.018),
        (0.005, 0.005),
    ]
    add_mesh("Head", "Beak_Upper", "Beak", *make_sweep(beak_pts, beak_rad, sides=18, up_hint=(0.0, 1.0, 0.0)))
    # Yellow Cere at beak base + nostril slits
    add_mesh("Head", "Beak_Cere", "Cere", *make_uv_sphere(18, 12, lambda u: (u[0] * 0.054, 0.714 + u[1] * 0.026, 0.205 + u[2] * 0.032)))
    for s, side in ((1.0, "L"), (-1.0, "R")):
        add_mesh("Head", f"Beak_Nostril_{side}", "Eye", *make_uv_sphere(10, 8, lambda u, s=s: (s * 0.026 + u[0] * 0.007, 0.714 + u[1] * 0.006, 0.228 + u[2] * 0.010)))

    # Articulated Lower Beak (rotates down +X to open mouth!)
    jaw_pivot = (0.0, 0.672, 0.200)
    add_node("Beak_Lower", "Head", (jaw_pivot[0], jaw_pivot[1] - 0.565, jaw_pivot[2] - 0.030))
    lbeak_pts = [
        (0.0, 0.672, 0.200),
        (0.0, 0.668, 0.255),
        (0.0, 0.664, 0.305),
        (0.0, 0.660, 0.332),
    ]
    lbeak_rad = [(0.042, 0.024), (0.034, 0.020), (0.020, 0.014), (0.006, 0.006)]
    add_mesh("Beak_Lower", "Beak_Lower_Mesh", "Beak", *make_sweep(lbeak_pts, lbeak_rad, sides=16, up_hint=(0.0, 1.0, 0.0)))
    add_mesh("Beak_Lower", "Beak_Tongue", "Tongue", *make_uv_sphere(14, 10, lambda u: (u[0] * 0.024, 0.678 + u[1] * 0.010, 0.255 + u[2] * 0.040)))

    # Nose/Mouth compatibility anchor empties
    add_node("Nose", "Head", (0.0, 0.665 - 0.565, 0.345 - 0.030))
    add_node("Mouth_Smile", "Head", (0.0, 0.672 - 0.565, 0.295 - 0.030))
    add_node("Mouth_Open", "Head", (0.0, 0.672 - 0.565, 0.295 - 0.030), hidden=True)

    # NightCap (fits eagle head)
    add_node("NightCap", "Head", (0.01, 0.855 - 0.565, -0.01), hidden=True)
    cap_c = (0.01, 0.855, 0.01)
    add_mesh("NightCap", "Cap_Cone", "Cap", *make_uv_sphere(24, 16, lambda u: v_add(cap_c, rot_z((u[0] * (1.0 - (u[1] + 1) * 0.45) * 0.16 - 0.12 * ((u[1] + 1) * 0.5) ** 1.7, 0.24 * ((u[1] + 1) * 0.5) - 0.07 * ((u[1] + 1) * 0.5) ** 2.1, u[2] * (1.0 - (u[1] + 1) * 0.45) * 0.16), -0.25))))
    add_mesh("NightCap", "Cap_Rim", "Cap_Pompom", *make_uv_sphere(24, 12, lambda u: v_add(cap_c, rot_z((u[0] * 0.168, u[1] * 0.032, u[2] * 0.162), -0.25))))
    tip = rot_z((-0.12, 0.17, 0.0), -0.25)
    add_mesh("NightCap", "Cap_Pompom", "Cap_Pompom", *make_uv_sphere(14, 10, lambda u: v_add(v_add(cap_c, tip), (u[0] * 0.044, u[1] * 0.044, u[2] * 0.044))))

    # ---------------- Wings (Arm_L / Arm_R): smooth raptor shoulders + layered black/charcoal feathers!
    # At rest, wings hug smoothly down & backward beside body; +Z (L) / -Z (R) spreads them wide for flight!
    for s, side in ((1.0, "L"), (-1.0, "R")):
        sh = (s * 0.152, 0.500, -0.008)
        add_node(f"Arm_{side}", "Body", (sh[0], sh[1] - 0.310, sh[2]))

        # Smooth rounded shoulder & covert arch tucked into torso (no sharp square shoulder corner!)
        w_pts = []
        w_rad = []
        for i in range(13):
            t = i / 12.0
            wx = sh[0] + s * (0.068 * math.sin(math.pi * (0.05 + 0.78 * t)) + 0.010 * t)
            wy = sh[1] - 0.285 * (t ** 1.08)
            wz = sh[2] - 0.105 * (t ** 1.25)
            cap = smoothstep(0.0, 0.22, t)
            taper = lerp(1.0, 0.26, smoothstep(0.32, 1.0, t))
            rx = lerp(0.024, 0.050, cap) * taper
            rz = lerp(0.046, 0.098, cap) * taper
            w_pts.append((wx, wy, wz))
            w_rad.append((rx, rz))
        add_mesh(f"Arm_{side}", f"Wing_{side}_Covert", "Feather_Black", *make_sweep(w_pts, w_rad, sides=18))

        # 7 overlapping solid primary & secondary flight feathers fanning backward-downward!
        for fk in range(7):
            ft = fk / 6.0
            mat = "Feather_Charcoal" if fk % 2 else "Feather_Black"
            fx = sh[0] + s * (0.056 - 0.018 * ft)
            fy = sh[1] - 0.068 - 0.042 * ft
            fz = sh[2] - 0.005 - 0.022 * ft
            flen = lerp(0.245, 0.325, math.sin(math.pi * (0.18 + 0.68 * ft)))
            add_mesh(
                f"Arm_{side}",
                f"Wing_{side}_Feather_{fk}",
                mat,
                *make_feather_blade(
                    flen, 0.038, 0.022,
                    curve_z=-0.016,
                    center=(fx, fy, fz),
                    rot=(-0.30 - 0.11 * ft, s * 0.10, s * (0.05 + 0.04 * ft)),
                ),
            )

        if side == "R":
            add_node("Hand_R_Socket", "Arm_R", (-0.04, -0.265, 0.04))

    # ---------------- Legs & Talons: feathered black thighs + scaly yellow tarsus + 4 claws on ground!
    for s, side in ((1.0, "L"), (-1.0, "R")):
        hip = (s * 0.084, 0.195, 0.015)
        add_node(f"Leg_{side}", "Body", (hip[0], hip[1] - 0.310, hip[2]))

        # Fluffy black feathered thigh
        add_mesh(f"Leg_{side}", f"Thigh_{side}", "Feather_Black", *make_uv_sphere(18, 14, lambda u, s=s, hip=hip: (hip[0] + u[0] * 0.068, hip[1] - 0.045 + u[1] * 0.085, hip[2] + u[2] * 0.068)))

        # Yellow scaly lower leg (tarsus) down to ankle at y = 0.024
        t_pts = [(hip[0], 0.125, 0.012), (hip[0], 0.075, 0.022), (hip[0], 0.024, 0.028)]
        t_rad = [(0.024, 0.024), (0.020, 0.020), (0.022, 0.022)]
        add_mesh(f"Leg_{side}", f"Tarsus_{side}", "Talon", *make_sweep(t_pts, t_rad, sides=14))

        # 3 forward toes + 1 rear hallux + curved black claws resting on y = 0.0
        for tk, ang_y, length in ((-1, -0.34, 0.075), (0, 0.0, 0.088), (1, 0.34, 0.075)):
            dir_x = math.sin(ang_y + s * 0.05)
            dir_z = math.cos(ang_y + s * 0.05)
            toe_pts = [
                (hip[0], 0.022, 0.032),
                (hip[0] + dir_x * length * 0.55, 0.016, 0.032 + dir_z * length * 0.55),
                (hip[0] + dir_x * length, 0.012, 0.032 + dir_z * length),
            ]
            add_mesh(f"Leg_{side}", f"Toe_{side}_{tk}", "Talon", *make_sweep(toe_pts, [0.014, 0.013, 0.011], sides=10, up_hint=(0.0, 1.0, 0.0)))
            # Curved sharp black claw
            c_pts = [
                toe_pts[-1],
                (toe_pts[-1][0] + dir_x * 0.018, 0.010, toe_pts[-1][2] + dir_z * 0.018),
                (toe_pts[-1][0] + dir_x * 0.026, 0.002, toe_pts[-1][2] + dir_z * 0.026),
            ]
            add_mesh(f"Leg_{side}", f"Claw_{side}_{tk}", "Claw", *make_sweep(c_pts, [0.009, 0.006, 0.002], sides=8, up_hint=(0.0, 1.0, 0.0)))

        # Rear hallux toe + claw
        h_pts = [(hip[0], 0.022, 0.022), (hip[0], 0.014, -0.022), (hip[0], 0.004, -0.042)]
        add_mesh(f"Leg_{side}", f"Hallux_{side}", "Talon", *make_sweep(h_pts[:2], [0.013, 0.011], sides=10, up_hint=(0.0, 1.0, 0.0)))
        add_mesh(f"Leg_{side}", f"Hallux_Claw_{side}", "Claw", *make_sweep(h_pts[1:], [0.009, 0.002], sides=8, up_hint=(0.0, 1.0, 0.0)))

    # ---------------- Tail: white & black-banded fan tail feathers!
    tail_pivot = (0.0, 0.190, -0.115)
    add_node("Tail", "Body", (tail_pivot[0], tail_pivot[1] - 0.310, tail_pivot[2]))
    for k in range(-2, 3):
        mat = "Feather_White" if abs(k) <= 1 else "Feather_Black"
        add_mesh(
            "Tail",
            f"Tail_Feather_{k}",
            mat,
            *make_feather_blade(
                0.24 - abs(k) * 0.015, 0.042, 0.012,
                curve_z=-0.012,
                center=(k * 0.026, tail_pivot[1], tail_pivot[2]),
                rot=(-0.82, k * 0.18, k * 0.12),
            ),
        )

    # ---------------- Props (hidden by default)
    add_node("Props", None, (0.0, 0.0, 0.0))

    # Sign
    add_node("Sign", "Props", (0.0, 0.0, 0.0), hidden=True)
    add_mesh("Sign", "Sign_Stick", "Wood", *make_cylinder(0.013, 0.015, 0.16, 12, center=(0.0, 0.0, -0.005)))
    add_mesh("Sign", "Sign_Board", "Wood", *make_box(0.50, 0.31, 0.024, center=(0.0, 0.23, 0.0)), flat=True)
    add_node("Sign_Face", "Sign", (0.0, 0.23, 0.013))
    add_mesh("Sign_Face", "Sign_Face_Mesh", "Sign_Face", *make_plane(0.47, 0.28, center=(0.0, 0.23, 0.0135)), flat=True)

    # Laptop
    add_node("Laptop", "Props", (0.0, 0.15, 0.30), hidden=True)
    add_mesh("Laptop", "Laptop_Base", "Laptop", *make_box(0.32, 0.02, 0.21, center=(0.0, 0.16, 0.30)), flat=True)
    add_mesh("Laptop", "Laptop_Lid", "Laptop", *make_box(0.32, 0.21, 0.014, center=(0.0, 0.265, 0.425), rot=(0.28, 0.0, 0.0)), flat=True)
    add_mesh("Laptop", "Laptop_Screen", "Laptop_Screen", *make_plane(0.29, 0.18, center=(0.0, 0.263, 0.416)), flat=True)

    # Fish prop (for eat!)
    add_node("Fish", "Props", (0.0, 0.0, 0.0), hidden=True)
    fish_pts = [(0.0, -0.02, 0.0), (0.0, 0.08, 0.01), (0.0, 0.18, 0.0), (0.0, 0.26, -0.01)]
    fish_rad = [(0.010, 0.018), (0.026, 0.044), (0.024, 0.040), (0.010, 0.016)]
    add_mesh("Fish", "Fish_Body", "Fish", *make_sweep(fish_pts, fish_rad, sides=16))
    add_mesh("Fish", "Fish_TailFin", "Fish_Dark", *make_feather_blade(0.08, 0.042, 0.008, center=(0.0, -0.01, 0.0), rot=(0.0, 0.0, 0.0)))
    add_mesh("Fish", "Fish_Belly", "Fish_Belly", *make_uv_sphere(12, 10, lambda u: (u[0] * 0.018, 0.13 + u[1] * 0.08, 0.026 + u[2] * 0.018)))

    # Tiner Can prop (humorous Beşiktaş Eagle prop: classic metal tin can + label + red cap + white rag!)
    add_node("Tiner_Can", "Props", (0.0, 0.0, 0.0), hidden=True)
    add_mesh("Tiner_Can", "Tiner_Body", "Tiner_Can", *make_box(0.092, 0.125, 0.064, center=(0.0, 0.065, 0.0)), flat=True)
    add_mesh("Tiner_Can", "Tiner_Label", "Tiner_Label", *make_box(0.096, 0.072, 0.068, center=(0.0, 0.066, 0.0)), flat=True)
    add_mesh("Tiner_Can", "Tiner_Nozzle", "Tiner_Cap", *make_cylinder(0.015, 0.018, 0.025, 14, center=(0.018, 0.138, 0.0)))
    add_mesh("Tiner_Can", "Tiner_Cloth", "Tiner_Cloth", *make_uv_sphere(16, 12, lambda u: (0.012 + u[0] * 0.036, 0.155 + u[1] * 0.026, 0.008 + u[2] * 0.030)))

    # Ground eagle so lowest claw vertex touches y = 0.0
    min_y = min(
        p[1] + mp.origin[1]
        for n in nodes.values()
        if not n["name"].startswith(("Props", "Sign", "Laptop", "Fish", "Tiner_Can"))
        for mp in n["parts"]
        for p in mp.positions
    )
    if abs(min_y) > 1e-6:
        nodes["Body"]["translation"] = (
            nodes["Body"]["translation"][0],
            nodes["Body"]["translation"][1] - min_y,
            nodes["Body"]["translation"][2],
        )

    return nodes


def export_eagle():
    # Temporarily point glb_util.MATERIALS at eagle materials and run export_glb
    orig = glb_util.MATERIALS
    glb_util.MATERIALS = MATERIALS
    try:
        nodes = build_eagle_scene()
        # Rename scene root from Gorilla -> Eagle in export_glb by handling root node lookup
        return export_glb_with_root(nodes, OUT_PATH, "Eagle")
    finally:
        glb_util.MATERIALS = orig


def export_glb_with_root(nodes, out_path, root_name):
    import json
    import struct
    mat_names = list(MATERIALS.keys())
    mat_idx = {name: i for i, name in enumerate(mat_names)}
    gltf_mats = []
    for name in mat_names:
        hx, rough, emit, double = MATERIALS[name]
        col = glb_util.hex_rgba(hx)
        m = {
            "name": name,
            "pbrMetallicRoughness": {"baseColorFactor": col, "metallicFactor": 0.0, "roughnessFactor": rough},
            "doubleSided": double,
        }
        if emit > 0:
            m["emissiveFactor"] = col[:3]
        gltf_mats.append(m)

    buf = bytearray()
    buffer_views, accessors, meshes = [], [], []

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
        idx = len(accessors)
        accessors.append({
            "bufferView": bv, "componentType": 5126, "count": len(vecs), "type": "VEC3",
            "min": [min(v[i] for v in vecs) for i in range(3)],
            "max": [max(v[i] for v in vecs) for i in range(3)],
        })
        return idx

    def push_vec2(vecs):
        raw = b"".join(struct.pack("<ff", *v) for v in vecs)
        bv = push_bytes(raw, 34962)
        idx = len(accessors)
        accessors.append({"bufferView": bv, "componentType": 5126, "count": len(vecs), "type": "VEC2"})
        return idx

    def push_indices(tris):
        flat = [i for tri in tris for i in tri]
        max_idx = max(flat) if flat else 0
        ctype = 5123 if max_idx < 65536 else 5125
        fmt = "<H" if ctype == 5123 else "<I"
        raw = b"".join(struct.pack(fmt, i) for i in flat)
        bv = push_bytes(raw, 34963)
        idx = len(accessors)
        accessors.append({"bufferView": bv, "componentType": ctype, "count": len(flat), "type": "SCALAR"})
        return idx

    gltf_nodes = []
    node_idx_map = {}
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
            mp = parts[0]
            pos, nrm, tris = glb_util.compute_smooth_normals(mp.positions, mp.tris, flat=mp.flat)
            total_tris += len(tris)
            attrs = {"POSITION": push_vec3(pos), "NORMAL": push_vec3(nrm)}
            if mp.uvs is not None:
                attrs["TEXCOORD_0"] = push_vec2(mp.uvs)
            m_idx = len(meshes)
            meshes.append({"name": mp.name, "primitives": [{"attributes": attrs, "indices": push_indices(tris), "material": mat_idx[mp.material]}]})
            gnode["mesh"] = m_idx
        else:
            for mp in parts:
                pos, nrm, tris = glb_util.compute_smooth_normals(mp.positions, mp.tris, flat=mp.flat)
                total_tris += len(tris)
                attrs = {"POSITION": push_vec3(pos), "NORMAL": push_vec3(nrm)}
                if mp.uvs is not None:
                    attrs["TEXCOORD_0"] = push_vec2(mp.uvs)
                m_idx = len(meshes)
                meshes.append({"name": mp.name, "primitives": [{"attributes": attrs, "indices": push_indices(tris), "material": mat_idx[mp.material]}]})
                c_idx = len(gltf_nodes)
                gltf_nodes.append({"name": mp.name, "mesh": m_idx})
                children.append(c_idx)
        if children:
            gnode["children"] = children

    while len(buf) % 4 != 0:
        buf.append(0)

    gltf = {
        "asset": {"version": "2.0", "generator": "Pofuduk Eagle Builder"},
        "scene": 0,
        "scenes": [{"name": "Scene", "nodes": [node_idx_map[root_name], node_idx_map["Props"]]}],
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
    tris, size = export_eagle()
    print(f"Exported {OUT_PATH}: {tris} triangles, {size} bytes")
