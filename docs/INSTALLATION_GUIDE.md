# Installation & Running Guide

Verified prerequisites: **Python 3.11–3.14** (tested on **3.14.10**), **Node.js 22.12+** (tested on **26.15.1**), **npm** (tested on **12.2.3**).

---

## 1. Clone / Open the Project

From your terminal, move into the repository root (`CODEDNA/`):

```bash
cd CODEDNA
```

---

## 2. Linux / macOS Setup

```bash
python3 -m venv .venv-phase4
source .venv-phase4/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]' matplotlib
npm --prefix frontend ci
```

*(If `frontend/package-lock.json` is missing in a custom fork, use `npm --prefix frontend install`.)*

---

## 3. Windows Setup (PowerShell)

```powershell
py -3 -m venv .venv-phase4
.\.venv-phase4\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev]" matplotlib
npm --prefix frontend ci
```

If PowerShell blocks script activation, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` or invoke `.\.venv-phase4\Scripts\python.exe` directly without activating.

---

## 4. Restore the Raw Dataset (Required Only for ML Retraining / `ml/tests`)

The raw CSV is excluded from Git by `.gitignore`. It is **not** required to run the web app, because the trained offline artifacts are already under `ml/artifacts/`.

To reproduce ML training or run `ml/tests`:

**Linux / macOS:**
```bash
mkdir -p data/raw
curl -fL "https://zenodo.org/records/7512516/files/Python_LongMethodSmell_Dataset.csv?download=1" -o data/raw/Python_LongMethodSmell_Dataset.csv
.venv-phase4/bin/python -m unittest discover -s ml/tests -v
.venv-phase4/bin/python -m ml.train
```

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Force -Path data\raw | Out-Null
Invoke-WebRequest -Uri "https://zenodo.org/records/7512516/files/Python_LongMethodSmell_Dataset.csv?download=1" -OutFile "data\raw\Python_LongMethodSmell_Dataset.csv"
.\.venv-phase4\Scripts\python -m unittest discover -s ml/tests -v
.\.venv-phase4\Scripts\python -m ml.train
```

Expected SHA-256: `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`.

---

## 5. Run the Application (Two Terminals)

### Terminal 1 — FastAPI Backend (`127.0.0.1:8000`)

**Linux / macOS:**
```bash
.venv-phase4/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Windows (PowerShell):**
```powershell
.\.venv-phase4\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Terminal 2 — React / Vite Frontend (`127.0.0.1:5173`)

```bash
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

Open **`http://127.0.0.1:5173`** in your browser. Interactive API docs live at **`http://127.0.0.1:8000/docs`**.

---

## 6. Run Checks & Build

**Linux / macOS:**
```bash
.venv-phase4/bin/python -m pytest backend/tests ml/tests -q
.venv-phase4/bin/python -m ruff check backend ml/eda.py ml/train.py ml/advanced_eval.py ml/export_holdout_examples.py ml/tests
npm --prefix frontend run build
```

**Windows (PowerShell):**
```powershell
.\.venv-phase4\Scripts\python -m pytest backend/tests ml/tests -q
.\.venv-phase4\Scripts\python -m ruff check backend ml/eda.py ml/train.py ml/advanced_eval.py ml/export_holdout_examples.py ml/tests
npm --prefix frontend run build
```

### Optional Artifact Regeneration Commands (Requires Raw CSV)

Saved artifacts under `ml/artifacts/` allow running the app and inference immediately **without** retraining. To reproduce training/EDA/Part C evaluations:

```bash
.venv-phase4/bin/python -m ml.eda
.venv-phase4/bin/python -m ml.train
.venv-phase4/bin/python -m ml.advanced_eval
```

---

## 7. Troubleshooting

- **`API Offline` badge in header:** Confirm Uvicorn is running on `127.0.0.1:8000`. Vite proxies `/api` to `http://127.0.0.1:8000`.
- **`Ruff is missing or returned a tool error`:** Run Uvicorn using the same `.venv-phase4` interpreter where `ruff` and `radon` are installed, because the analyzer calls `sys.executable -I -m ruff`.
- **`npm` `allowScripts` warning on `esbuild@0.28.2`:** Safe to ignore on Linux/Windows when prebuilt binaries work; do not disable npm script protections unnecessarily.
- **`StarletteDeprecationWarning` on `httpx2`:** Non-blocking warning inside `TestClient` tests.
- **Port already in use:** Pass a different port to Vite (`--port 5174`) or set `VITE_API_BASE_URL` if moving the backend port.
