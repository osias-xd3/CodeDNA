"""Public entry point for single-module static analysis."""
from .engine import InputError, analyze

__all__ = ["InputError", "analyze"]
