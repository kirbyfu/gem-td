"""Render a preview PNG beside each GLB given after `--`."""

import sys
from pathlib import Path

sys.dont_write_bytecode = True  # Blender ignores PYTHONDONTWRITEBYTECODE
sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

paths = [Path(p) for p in common.script_args()]
if not paths:
    raise SystemExit("usage: preview.py -- <file.glb>...")
for path in paths:
    common.render_preview(path, path.with_suffix(".png"))
