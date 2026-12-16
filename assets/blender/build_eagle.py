"""Pofuduk - Beşiktaş Eagle 3D builder wrapper."""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from build_eagle_glb import export_eagle, OUT_PATH  # noqa: E402


if __name__ == "__main__":
    tris, size = export_eagle()
    print(f"Exported {OUT_PATH}: {tris} triangles, {size} bytes")
