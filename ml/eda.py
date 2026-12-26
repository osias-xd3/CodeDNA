"""Training-only Exploratory Data Analysis (EDA) for the Long Method dataset.

All statistics and visualizations are computed strictly on the 653-row training
partition (`folds` from `ml.experiment_data.partitions`) so exploratory decisions
never peek at the reused 163-row holdout split.

Run from project root:
    .venv-phase4/bin/python -m ml.eda
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from ml.experiment_data import FEATURES, ML, load_data, partitions

EDA_OUT = ML / "artifacts" / "eda"

# Clean restrained academic palette matching CodeDNA reports
BG = "#FFFFFF"
FG = "#16181D"
MUTED = "#5C6370"
C_CLEAN = "#2E6F9E"
C_LONG = "#C45B3B"
GRID = "#E5E7EB"


def _style() -> None:
    plt.rcParams.update(
        {
            "figure.facecolor": BG,
            "axes.facecolor": BG,
            "axes.edgecolor": "#CBD5E1",
            "axes.labelcolor": FG,
            "text.color": FG,
            "xtick.color": MUTED,
            "ytick.color": MUTED,
            "axes.grid": True,
            "grid.color": GRID,
            "grid.linewidth": 0.6,
            "font.size": 10,
            "axes.titlesize": 11.5,
            "axes.titleweight": "semibold",
        }
    )


def load_training_frame() -> tuple[pd.DataFrame, pd.Series]:
    rows, _ = load_data()
    folds, _holdout = partitions(rows)
    train_ids = sorted(i for fold in folds for i in fold)
    X = pd.DataFrame([rows[i][0] for i in train_ids], index=train_ids, columns=FEATURES)
    y = pd.Series([rows[i][1] for i in train_ids], index=train_ids, name="label")
    return X, y


def generate_eda(out_dir: Path = EDA_OUT) -> dict:
    _style()
    out_dir.mkdir(parents=True, exist_ok=True)
    X, y = load_training_frame()
    df = X.copy()
    df["label"] = y

    # Save descriptive stats CSV (training partition only)
    summary = X.describe(percentiles=[0.25, 0.5, 0.75, 0.9]).T
    summary["missing"] = X.isna().sum()
    summary["skew"] = X.skew()
    summary.to_csv(out_dir / "training_summary.csv")

    counts = y.value_counts().sort_index()
    n_clean = int(counts.get(0, 0))
    n_long = int(counts.get(1, 0))
    total = len(y)

    # 1. Class distribution
    fig, ax = plt.subplots(figsize=(6.4, 4.0), layout="constrained")
    bars = ax.bar(
        ["Non-smelly (0)", "Long Method (1)"],
        [n_clean, n_long],
        color=[C_CLEAN, C_LONG],
        width=0.55,
    )
    ax.set_ylabel("Training sample count")
    ax.set_title(f"Training Partition Class Distribution (n = {total})")
    ax.set_axisbelow(True)
    ax.xaxis.grid(False)
    for bar, val in zip(bars, [n_clean, n_long], strict=True):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            val + 8,
            f"{val} ({val / total * 100:.1f}%)",
            ha="center",
            va="bottom",
            fontsize=9.5,
            fontweight="semibold",
        )
    ax.set_ylim(0, max(n_clean, n_long) * 1.16)
    fig.savefig(out_dir / "01_class_distribution.png", dpi=140)
    plt.close(fig)

    # 2. LOC distribution (linear & log10 twin panels)
    fig, axes = plt.subplots(1, 2, figsize=(10.4, 4.0), layout="constrained")
    axes[0].hist(df["loc"], bins=36, color=C_CLEAN, alpha=0.85, edgecolor="white", linewidth=0.5)
    axes[0].axvline(df["loc"].median(), color=FG, linestyle="--", linewidth=1.2, label=f"Median ({df['loc'].median():.0f})")
    axes[0].axvline(50, color=C_LONG, linestyle=":", linewidth=1.4, label="LOC = 50 baseline")
    axes[0].set(xlabel="Physical LOC", ylabel="Count", title="LOC Distribution (Linear Scale)")
    axes[0].legend(frameon=False, fontsize=9)

    log_loc = np.log10(df["loc"].clip(lower=1))
    axes[1].hist(log_loc, bins=28, color="#4A5568", alpha=0.85, edgecolor="white", linewidth=0.5)
    axes[1].axvline(np.log10(df["loc"].median()), color=FG, linestyle="--", linewidth=1.2, label="Median")
    axes[1].axvline(np.log10(50), color=C_LONG, linestyle=":", linewidth=1.4, label="log10(50) ≈ 1.70")
    axes[1].set(xlabel="log10(Physical LOC)", ylabel="Count", title="LOC Distribution (Log10 Scale)")
    axes[1].legend(frameon=False, fontsize=9)
    fig.savefig(out_dir / "02_loc_distribution.png", dpi=140)
    plt.close(fig)

    # 3. Spearman correlation heatmap across all 19 features
    corr = X.corr(method="spearman")
    fig, ax = plt.subplots(figsize=(9.5, 8.2), layout="constrained")
    im = ax.imshow(corr.values, cmap="RdBu_r", vmin=-1, vmax=1, aspect="auto")
    ticks = np.arange(len(FEATURES))
    ax.set_xticks(ticks, labels=FEATURES, rotation=45, ha="right", fontsize=8.5)
    ax.set_yticks(ticks, labels=FEATURES, fontsize=8.5)
    ax.grid(False)
    for i in range(len(FEATURES)):
        for j in range(len(FEATURES)):
            val = corr.values[i, j]
            ax.text(
                j,
                i,
                f"{val:.1f}",
                ha="center",
                va="center",
                fontsize=6.5,
                color="white" if abs(val) > 0.6 else FG,
            )
    cbar = fig.colorbar(im, ax=ax, shrink=0.85)
    cbar.set_label("Spearman ρ")
    ax.set_title("Feature Spearman Correlation Heatmap (Training Partition, n = 653)")
    fig.savefig(out_dir / "03_correlation_heatmap.png", dpi=140)
    plt.close(fig)

    # 4. LOC grouped by target class (boxplot + jitter)
    fig, ax = plt.subplots(figsize=(6.8, 4.4), layout="constrained")
    rng = np.random.default_rng(42)
    loc_0 = df.loc[df["label"] == 0, "loc"].values
    loc_1 = df.loc[df["label"] == 1, "loc"].values
    bp = ax.boxplot(
        [loc_0, loc_1],
        tick_labels=["Non-smelly (0)", "Long Method (1)"],
        showfliers=False,
        patch_artist=True,
        widths=0.45,
        medianprops={"color": FG, "linewidth": 1.6},
    )
    for patch, color in zip(bp["boxes"], [C_CLEAN, C_LONG], strict=True):
        patch.set_facecolor(color)
        patch.set_alpha(0.35)
    ax.scatter(1 + rng.uniform(-0.14, 0.14, len(loc_0)), loc_0, s=10, alpha=0.25, color=C_CLEAN)
    ax.scatter(2 + rng.uniform(-0.14, 0.14, len(loc_1)), loc_1, s=12, alpha=0.38, color=C_LONG)
    ax.axhline(50, color=FG, linestyle="--", linewidth=1.2, label="LOC = 50 threshold")
    ax.set_yscale("log")
    ax.set(ylabel="Physical LOC (log scale)", title="Physical LOC by Target Class (Training Partition)")
    ax.xaxis.grid(False)
    ax.legend(frameon=False, fontsize=9)
    fig.savefig(out_dir / "04_loc_by_class.png", dpi=140)
    plt.close(fig)

    # 5. Halstead Volume vs Difficulty by class
    fig, ax = plt.subplots(figsize=(7.2, 4.6), layout="constrained")
    for label_val, name, color in [(0, "Non-smelly (0)", C_CLEAN), (1, "Long Method (1)", C_LONG)]:
        sub = df[df["label"] == label_val]
        ax.scatter(
            sub["volume"].clip(lower=1),
            sub["difficulty"],
            s=18,
            alpha=0.58,
            color=color,
            label=f"{name} (n={len(sub)})",
            edgecolors="none",
        )
    ax.set_xscale("log")
    ax.set(
        xlabel="Halstead Volume (log scale)",
        ylabel="Halstead Difficulty",
        title="Halstead Volume vs. Difficulty by Class (Training Partition)",
    )
    ax.legend(frameon=False, fontsize=9)
    fig.savefig(out_dir / "05_volume_vs_difficulty.png", dpi=140)
    plt.close(fig)

    # 6. Feature-target Spearman rank correlation
    target_corr = X.corrwith(y, method="spearman").sort_values()
    fig, ax = plt.subplots(figsize=(7.6, 5.4), layout="constrained")
    colors = [C_LONG if v >= 0 else C_CLEAN for v in target_corr.values]
    ax.barh(target_corr.index, target_corr.values, color=colors, height=0.68)
    ax.axvline(0, color=FG, linewidth=0.9)
    for idx, val in enumerate(target_corr.values):
        ax.text(
            val + (0.015 if val >= 0 else -0.015),
            idx,
            f"{val:.3f}",
            va="center",
            ha="left" if val >= 0 else "right",
            fontsize=8,
        )
    ax.set_xlim(-0.25, 0.92)
    ax.yaxis.grid(False)
    ax.set(
        xlabel="Spearman ρ with target ('Experince Based ')",
        title="Feature–Target Spearman Correlation (Training Partition)",
    )
    fig.savefig(out_dir / "06_feature_target_correlation.png", dpi=140)
    plt.close(fig)

    # 7. LLOC vs Halstead Bugs by class (bonus structural vs. complexity view)
    fig, ax = plt.subplots(figsize=(7.2, 4.6), layout="constrained")
    for label_val, name, color in [(0, "Non-smelly (0)", C_CLEAN), (1, "Long Method (1)", C_LONG)]:
        sub = df[df["label"] == label_val]
        ax.scatter(
            sub["lloc"].clip(lower=1),
            sub["bugs"].clip(lower=1e-4),
            s=18,
            alpha=0.58,
            color=color,
            label=f"{name} (n={len(sub)})",
            edgecolors="none",
        )
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set(
        xlabel="Logical Lines of Code — lloc (log scale)",
        ylabel="Halstead Estimated Bugs (log scale)",
        title="Logical LOC vs. Halstead Bugs by Class (Training Partition)",
    )
    ax.legend(frameon=False, fontsize=9)
    fig.savefig(out_dir / "07_lloc_vs_bugs_by_class.png", dpi=140)
    plt.close(fig)

    facts = {
        "training_rows": total,
        "class_counts": {"0": n_clean, "1": n_long},
        "loc_clean_median": float(np.median(loc_0)),
        "loc_long_median": float(np.median(loc_1)),
        "loc_clean_p75": float(np.percentile(loc_0, 75)),
        "loc_long_p25": float(np.percentile(loc_1, 25)),
        "loc_gt_50_clean_count": int((loc_0 >= 50).sum()),
        "loc_lt_50_long_count": int((loc_1 < 50).sum()),
        "top_target_correlations": {
            k: round(float(v), 4) for k, v in target_corr.sort_values(ascending=False).head(6).items()
        },
        "lowest_target_correlations": {
            k: round(float(v), 4) for k, v in target_corr.head(3).items()
        },
        "charts": sorted(p.name for p in out_dir.glob("*.png")),
    }
    (out_dir / "eda_facts.json").write_text(json.dumps(facts, indent=2) + "\n", encoding="utf-8")
    return facts


if __name__ == "__main__":
    result = generate_eda()
    print(json.dumps(result, indent=2))
