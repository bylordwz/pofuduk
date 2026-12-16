"""Pofuduk - Gorilla 3D builder wrapper.

Generates `assets/model/gorilla.glb` using the pure-Python sculpted glTF2 builder
(`scripts/build_gorilla_glb.py`), so it works both standalone and from Blender Python.
"""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from build_gorilla_glb import build_gorilla_scene, export_glb, OUT_PATH  # noqa: E402


if __name__ == "__main__":
    nodes = build_gorilla_scene()
    tris, size = export_glb(nodes, OUT_PATH)
    print(f"Exported {OUT_PATH}: {tris} triangles, {size} bytes")
