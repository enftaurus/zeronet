"""
Root entry point — delegates to app/main.py.
Run with: uvicorn main:app --reload --port 8000
"""

from app.main import app  # noqa: F401 — re-exported for uvicorn
