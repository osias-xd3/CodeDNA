"""Minimal application entry point; analysis routes are intentionally not implemented."""
from fastapi import FastAPI

app = FastAPI(title="CodeDNA", version="0.1.0")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "stage": "scaffold"}
