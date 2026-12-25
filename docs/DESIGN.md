# Product Design — CodeDNA Monochromatic Cinematic Redesign

> **Visual reference note:** No video file was attached to the session; the visual language below follows the explicit palette, typography, lighting, ribbon geometry, and motion specification provided in the redesign brief.

## 1. Visual Identity & Design Tokens (`frontend/src/index.css`)

Near-black monochromatic engineering aesthetic with editorial serif emphasis on the landing page and restrained precision inside the workbench views.

- **Palette:**
  - `--color-bg: #050505` (primary obsidian background)
  - `--color-surface: #111111` (chrome, panels, rails)
  - `--color-elevated: #181818` (active rows, hover, verdict strip)
  - `--color-border: #292929` (hairline 1px rules; `--color-border-strong: #3E3E3E`)
  - `--color-text: #F5F5F5` (primary text & matte white primary CTAs)
  - `--color-text-muted: #909090` (secondary text — `6.37:1` contrast on `#050505`, `5.86:1` on `#111111`)
  - `--color-text-dim: #7D7D7D` (tertiary labels/line numbers — `4.91:1` on `#050505`, `4.52:1` on `#111111`, WCAG AA+)
- **Semantic outcomes only (never decorative):**
  - `--color-outcome-ok: #5EC28A` (resolved findings, matching ground truth, improved deltas)
  - `--color-outcome-warn: #D9B45B` (medium severity, stale/partial notices, offline-only boundary)
  - `--color-outcome-err: #E06C65` (high severity, syntax errors, regressions, misclassifications)
- **Typography:**
  - Primary UI: **Inter** (system sans fallback, `cv02`/`cv03`/`cv04`/`cv11`)
  - Editorial display accent: **Instrument Serif** italic (Google Fonts with `Georgia, "Times New Roman", serif` fallback) — used selectively in hero and section display headings
  - Code & numerics: **JetBrains Mono** (`tabular-nums`) strictly for Python source, line numbers, rule IDs, digests, and aligned numeric tables
- **Texture:** Subtle monochromatic SVG `feTurbulence` film grain overlay at ~3% opacity on the hero/landing canvas only (never over code editors or data tables).

## 2. Routing & Information Architecture

Client-side History API routing inside `App.jsx` (zero extra router dependency; supports deep links, refresh, and browser back/forward):

- `/` — **HomePage:** Cinematic near-full-viewport hero featuring procedural intertwined 3D silver-white Canvas ribbons (`HeroRibbons.jsx`), masked line reveal headline (*“See what your code is *hiding*.”*), supporting copy, `Open Analyzer` / `Explore Model Lab` CTAs, and three concise below-the-fold sections previewing verified real product outputs (static inspection, before/after refactoring diff, offline ML evaluation & Prediction Lab — zero fabricated testimonials or stats).
- `/analyzer` — **AnalyzerPage:** Editor-dominant monochrome inspection workbench. Preserves all `POST /api/analyze` features, `.py` upload, sample loading, jump-to-line findings, grouped recommendations, functions table, syntax/partial states, and honest live-ML-unavailable link to Model Lab.
- `/compare` — **ComparePage:** Side-by-side monochrome code review workspace (`POST /api/compare`) with animated metric deltas, single merged editor headers, semantic color only for real improvements/regressions, rule diff table, qualified-name function matching, and behavioral-equivalence disclaimer.
- `/model-lab` — **ModelLabPage:** Technical research interface (`GET /api/evaluation`, `GET /api/evaluation/examples`, `POST /api/evaluation/predict`). Editorial heading, selected Decision Tree summary, monochromatic horizontal `F1`/`MCC` chart with `loc_50` reference line, silver-intensity confusion matrix heatmap, monochrome stacked class proportion bar, provenance ledger (including 894 vs. 1,000 raw-row finding), and interactive **ML Prediction Lab** (*“Metric-based ML classification demonstration.”*, preserving `live_validated: false` and `live_predictions_available: false`).

## 3. Component Architecture

```text
frontend/src/
  motion/anime.js                     # Anime.js v4 utilities (prefers-reduced-motion, scopes, timelines, delta tweens)
  components/
    Navbar.jsx                        # Restrained wordmark, Home/Analyzer/Compare/Model Lab, Open Analyzer CTA, health dot
    PageShell.jsx                     # Consistent page wrapper with hairline chrome and compact footer status bar
    AnimatedButton.jsx                # Matte white primary & outlined secondary buttons with fill sweep, arrow shift, press-scale
    SectionReveal.jsx                 # IntersectionObserver + Anime.js v4 subtle reveal wrapper
    PageTransition.jsx                # Brief opacity + vertical route entrance wrapper
    MetricDisplay.jsx                 # Flat hairline-divided technical metric row (with optional animated numeric deltas)
    CodeEditor.jsx                    # Line-numbered monochrome editor with horizontal-scroll-safe highlights & upload slot
    TechnicalTable.jsx                # Reusable monochrome tabular-nums table wrapper
    StatusIndicator.jsx               # Minimal semantic status dot + label
    HeroRibbons.jsx                   # Procedural 3D-shaded twin intertwined silver-white ribbons on Canvas 2D + SVG fallback
    ScoreBar.jsx                      # Linear 100pt monochrome deduction bar for static-v1 health score
    NoticeBanner.jsx                  # Restrained left-rule status bar
    SeverityBadge.jsx                 # Compact dot + textual severity indicator
    MetricsChart.jsx                  # Monochrome Recharts horizontal F1/MCC bar chart with loc_50 reference line
    ConfusionMatrixHeatmap.jsx        # Monochrome silver-white intensity 2×2 heatmap with row percentages
    PredictionLab.jsx                 # Interactive offline 19-feature Decision Tree demonstration
  pages/
    HomePage.jsx                      # Cinematic landing page (/)
    AnalyzerPage.jsx                  # Static inspection workbench (/analyzer)
    ComparePage.jsx                   # Side-by-side review workspace (/compare)
    ModelLabPage.jsx                  # ML research interface (/model-lab)
```

## 4. Motion System (`animejs` v4)

- Uses installed Anime.js v4 API (`animate`, `createTimeline`, `createScope`) verified after installation.
- **Hero entrance:** timeline sequence — navbar fade → hero ribbons fade → masked headline line reveals → supporting copy → staggered CTAs.
- **Button micro-interactions:** smooth fill sweep via CSS/transform, arrow translation on hover, subtle press-scale (`0.98`), crisp `:focus-visible` outline.
- **Route transitions:** brief (`260ms`) opacity + `8px` vertical entrance on route switch; zero blocking overlays.
- **Scroll reveals:** subtle one-shot section reveals (`opacity` + `14px` Y) via `IntersectionObserver`, keeping functional workbench pages calm and immediately readable.
- **Metric deltas (Compare):** subtle numeric tween on newly computed signed deltas.
- **Performance & accessibility:** honors `prefers-reduced-motion: reduce` (renders static final state immediately), cleans up every `createScope`, listener, observer, and `requestAnimationFrame` loop on unmount, and pauses `HeroRibbons` automatically when offscreen (`IntersectionObserver`) or when the browser tab is hidden (`visibilitychange`).

## 5. Responsive Verification Targets

- `1440px` desktop, `1024px` laptop, `768px` tablet, `390px` mobile — zero horizontal page overflow, fluid `clamp()` display typography, single-column stacking below `lg`, and mobile navigation drawer/row.
