"""Vercel entry point — exposes the FastAPI ASGI app (PRD §5, §6)."""

import pathlib
import sys

# Vercel executes this file with `backend/` as the working directory, but the
# parent must also be importable so `app.*` resolves under `python api/index.py`.
_BACKEND_ROOT = pathlib.Path(__file__).resolve().parent.parent
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from app.main import app  # noqa: E402

__all__ = ["app"]
