"""Request validation schemas for CodeDNA HTTP endpoints."""
from pydantic import BaseModel, Field, StrictFloat, StrictInt


class AnalyzeRequest(BaseModel):
    code: str = Field(..., description="UTF-8 Python module source text.")
    filename: str | None = Field(
        default=None,
        max_length=255,
        description="Optional display filename; never opened on disk.",
    )


class CompareRequest(BaseModel):
    before: str = Field(..., description="Baseline Python module source text.")
    after: str = Field(..., description="Updated Python module source text.")
    before_filename: str | None = Field(default=None, max_length=255)
    after_filename: str | None = Field(default=None, max_length=255)


class OfflinePredictRequest(BaseModel):
    features: dict[str, StrictFloat | StrictInt] = Field(
        ...,
        description="Exact 19 offline tabular features from ml/offline_schema.json.",
    )
