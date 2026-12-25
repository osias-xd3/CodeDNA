import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../motion/anime.js';

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * Compute a frame along one of two intertwined 3D liquid-silver ribbons.
 * Focal mass arcs through upper-right negative space, leaving the lower-left
 * display typography unobstructed and legible.
 */
function ribbonFrame(s, ribbonIdx, phase, tiltX, tiltY) {
  const isSecond = ribbonIdx === 1;
  const offset = isSecond ? Math.PI : 0;
  const u = (s - 0.5) * 2.0;

  const waveAngle = s * Math.PI * 2.65 + phase + offset;
  const secondaryDrift = Math.sin(s * Math.PI * 1.45 - phase) * 0.2;

  let x = u * 1.56 + Math.sin(waveAngle * 0.45 + phase) * 0.09 + 0.08;
  // Graceful rising arc from lower-center-left through upper-right
  let y =
    -0.14 -
    u * 0.34 +
    Math.sin(waveAngle) * (0.28 + 0.08 * Math.sin(s * Math.PI)) +
    secondaryDrift * (isSecond ? -0.58 : 0.58);
  let z = Math.cos(waveAngle) * (0.42 + 0.09 * Math.cos(s * Math.PI * 1.35 + phase));

  // Smooth organic helical twist
  const twist = waveAngle * 0.78 + s * Math.PI * 1.9 + (isSecond ? 1.05 : 0.15);
  const bx = Math.sin(twist * 0.48) * 0.24;
  const by = Math.cos(twist) * 0.9;
  const bz = Math.sin(twist) * 0.9;

  // Pointer-driven subtle 3D parallax rotation
  const cosY = Math.cos(tiltX);
  const sinY = Math.sin(tiltX);
  const cosX = Math.cos(tiltY);
  const sinX = Math.sin(tiltY);

  const rx = x * cosY + z * sinY;
  const rz1 = -x * sinY + z * cosY;
  const ry = y * cosX - rz1 * sinX;
  const rz = y * sinX + rz1 * cosX;

  const rbx = bx * cosY + bz * sinY;
  const rbz1 = -bx * sinY + bz * cosY;
  const rby = by * cosX - rbz1 * sinX;
  const rbz = by * sinX + rbz1 * cosX;

  // Tapered organic ribbon silhouette
  const env = Math.pow(Math.sin(Math.pow(s, 0.94) * Math.PI), 0.78);
  const breathe = 0.84 + 0.16 * Math.sin(s * Math.PI * 2.8 - phase + offset);
  const width = (0.028 + 0.138 * env) * breathe;

  const bn = normalize3(rbx, rby, rbz);
  return {
    cx: rx,
    cy: ry,
    cz: rz,
    bx: bn[0] * width,
    by: bn[1] * width,
    bz: bn[2] * width,
  };
}

function project(x, y, z, width, height, scale) {
  const camDist = 3.1;
  const perspective = camDist / (camDist - z * 0.62);
  return {
    sx: width * 0.54 + x * scale * perspective,
    sy: height * 0.41 + y * scale * perspective,
    depth: z,
  };
}

const KEY_LIGHT = normalize3(-0.42, -0.78, 0.72);
const RIM_LIGHT = normalize3(0.82, 0.25, 0.52);
const VIEW_DIR = [0, 0, 1];
const HALF_KEY = normalize3(KEY_LIGHT[0] + VIEW_DIR[0], KEY_LIGHT[1] + VIEW_DIR[1], KEY_LIGHT[2] + VIEW_DIR[2]);
const HALF_RIM = normalize3(RIM_LIGHT[0] + VIEW_DIR[0], RIM_LIGHT[1] + VIEW_DIR[1], RIM_LIGHT[2] + VIEW_DIR[2]);

function renderRibbons(ctx, width, height, phase, tiltX, tiltY) {
  ctx.clearRect(0, 0, width, height);

  // Soft studio illumination pool behind upper-right ribbon crest
  const glow = ctx.createRadialGradient(
    width * 0.6,
    height * 0.36,
    width * 0.02,
    width * 0.6,
    height * 0.38,
    Math.max(width, height) * 0.54
  );
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.085)');
  glow.addColorStop(0.36, 'rgba(195, 195, 195, 0.028)');
  glow.addColorStop(1, 'rgba(5, 5, 5, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const scale = Math.min(width * 0.5, height * 0.9);
  const segments = 172;
  const overlap = 0.0022; // Eliminates anti-aliased sub-pixel seams between quads
  const quads = [];

  for (let r = 0; r < 2; r += 1) {
    for (let i = 0; i < segments; i += 1) {
      const s0 = Math.max(0, i / segments - (i > 0 ? overlap : 0));
      const s1 = Math.min(1, (i + 1) / segments + (i < segments - 1 ? overlap : 0));
      const sMid = (i + 0.5) / segments;

      const prev = ribbonFrame(s0, r, phase, tiltX, tiltY);
      const curr = ribbonFrame(s1, r, phase, tiltX, tiltY);

      const p0a = [prev.cx - prev.bx, prev.cy - prev.by, prev.cz - prev.bz];
      const p0b = [prev.cx + prev.bx, prev.cy + prev.by, prev.cz + prev.bz];
      const p1a = [curr.cx - curr.bx, curr.cy - curr.by, curr.cz - curr.bz];
      const p1b = [curr.cx + curr.bx, curr.cy + curr.by, curr.cz + curr.bz];

      const tangent = [curr.cx - prev.cx, curr.cy - prev.cy, curr.cz - prev.cz];
      const widthVec = [curr.bx, curr.by, curr.bz];
      let normal = normalize3(...cross3(tangent, widthVec));
      if (normal[2] < 0) normal = [-normal[0], -normal[1], -normal[2]];

      const diffKey = Math.max(0, dot3(normal, KEY_LIGHT));
      const diffRim = Math.max(0, dot3(normal, RIM_LIGHT));
      const specKey = Math.pow(Math.max(0, dot3(normal, HALF_KEY)), 28);
      const specRim = Math.pow(Math.max(0, dot3(normal, HALF_RIM)), 16);
      const fresnel = Math.pow(1 - Math.abs(normal[2]), 2.1);

      const avgZ = (p0a[2] + p0b[2] + p1a[2] + p1b[2]) * 0.25;
      const depthFade = Math.max(0.16, Math.min(1, 0.55 + avgZ * 0.78));
      const edgeFade = Math.min(1, Math.sin(sMid * Math.PI) * 2.6);

      const lum = Math.min(
        1,
        (0.06 + diffKey * 0.48 + diffRim * 0.24 + specKey * 0.92 + specRim * 0.36 + fresnel * 0.32) *
          depthFade
      );
      const alpha = Math.max(0, Math.min(0.96, (0.24 + lum * 0.72) * edgeFade));

      quads.push({
        depth: avgZ,
        ribbon: r,
        lum,
        fresnel,
        alpha,
        edgeFade,
        a: project(p0a[0], p0a[1], p0a[2], width, height, scale),
        b: project(p0b[0], p0b[1], p0b[2], width, height, scale),
        c: project(p1b[0], p1b[1], p1b[2], width, height, scale),
        d: project(p1a[0], p1a[1], p1a[2], width, height, scale),
      });
    }
  }

  quads.sort((q1, q2) => q1.depth - q2.depth);

  // Subtle volumetric sheen pass behind crisp satin ribbons
  ctx.save();
  ctx.filter = 'blur(12px)';
  for (let i = 0; i < quads.length; i += 4) {
    const q = quads[i];
    if (q.lum < 0.42 || q.alpha < 0.2) continue;
    ctx.beginPath();
    ctx.moveTo(q.a.sx, q.a.sy);
    ctx.lineTo(q.b.sx, q.b.sy);
    ctx.lineTo(q.c.sx, q.c.sy);
    ctx.lineTo(q.d.sx, q.d.sy);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 255, 255, ${((q.lum - 0.34) * 0.22 * q.edgeFade).toFixed(3)})`;
    ctx.fill();
  }
  ctx.restore();

  // Sharp depth-sorted satin silver quads
  for (let i = 0; i < quads.length; i += 1) {
    const q = quads[i];
    if (q.alpha < 0.01) continue;

    const grad = ctx.createLinearGradient(q.a.sx, q.a.sy, q.b.sx, q.b.sy);
    const tint = q.ribbon === 0 ? 1 : 0.85;
    const tone = (v) => Math.round(Math.min(255, Math.max(0, v * tint)));

    const rim = (q.lum * 0.94 + 0.22) * 255;
    const hi = q.lum * 255;
    const mid = (q.lum * 0.72 + 0.04) * 255;
    const fold = Math.max(12, q.lum * 72);

    grad.addColorStop(0, `rgba(${tone(rim)}, ${tone(rim)}, ${tone(rim)}, ${(q.alpha * 0.96).toFixed(3)})`);
    grad.addColorStop(0.16, `rgba(${tone(hi)}, ${tone(hi)}, ${tone(hi)}, ${q.alpha.toFixed(3)})`);
    grad.addColorStop(0.52, `rgba(${tone(mid)}, ${tone(mid)}, ${tone(mid)}, ${(q.alpha * 0.92).toFixed(3)})`);
    grad.addColorStop(0.84, `rgba(${tone(fold)}, ${tone(fold)}, ${tone(fold)}, ${(q.alpha * 0.86).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${tone(rim * 0.9)}, ${tone(rim * 0.9)}, ${tone(rim * 0.9)}, ${(q.alpha * 0.76).toFixed(3)})`);

    ctx.beginPath();
    ctx.moveTo(q.a.sx, q.a.sy);
    ctx.lineTo(q.b.sx, q.b.sy);
    ctx.lineTo(q.c.sx, q.c.sy);
    ctx.lineTo(q.d.sx, q.d.sy);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Dual silhouette rim highlights (leading crest + subtle trailing edge)
    if (q.lum > 0.32) {
      ctx.beginPath();
      ctx.moveTo(q.a.sx, q.a.sy);
      ctx.lineTo(q.d.sx, q.d.sy);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(Math.min(0.7, (q.lum - 0.28) * 0.85) * q.edgeFade).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(q.b.sx, q.b.sy);
      ctx.lineTo(q.c.sx, q.c.sy);
      ctx.strokeStyle = `rgba(235, 235, 235, ${(Math.min(0.38, q.fresnel * 0.45) * q.edgeFade).toFixed(3)})`;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  }
}

export default function HeroRibbons() {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    let ctx = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) {
      setFallback(true);
      return undefined;
    }

    const reduced = prefersReducedMotion();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    let isVisible = true;
    let isTabActive = !document.hidden;

    // Asymmetric editorial resting pose
    let targetTiltX = 0.03;
    let targetTiltY = -0.025;
    let tiltX = 0.03;
    let tiltY = -0.025;

    // Seamless accumulated phase so pausing/resuming never jumps frames
    const loopMs = 28000;
    let accumulatedMs = 2600;
    let lastNow = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduced) {
        renderRibbons(ctx, width, height, 0.58, 0.03, -0.025);
      }
    };

    const draw = (now) => {
      if (!isVisible || !isTabActive) {
        rafId = null;
        return;
      }
      const delta = Math.min(64, Math.max(0, now - lastNow));
      lastNow = now;
      accumulatedMs = (accumulatedMs + delta) % loopMs;
      const phase = (accumulatedMs / loopMs) * Math.PI * 2;
      tiltX += (targetTiltX - tiltX) * 0.04;
      tiltY += (targetTiltY - tiltY) * 0.04;
      renderRibbons(ctx, width, height, phase, tiltX, tiltY);
      rafId = requestAnimationFrame(draw);
    };

    const ensureLoop = () => {
      if (reduced || rafId !== null || !isVisible || !isTabActive) return;
      lastNow = performance.now();
      rafId = requestAnimationFrame(draw);
    };

    const onPointerMove = (event) => {
      if (reduced) return;
      const rect = container.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      targetTiltX = 0.03 + nx * 0.14;
      targetTiltY = -0.025 - ny * 0.1;
    };

    const onVisibility = () => {
      isTabActive = !document.hidden;
      if (isTabActive) {
        ensureLoop();
      } else if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const intersection =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
              if (isVisible) ensureLoop();
              else if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
              }
            },
            { threshold: 0.02 }
          )
        : null;

    resize();
    if (intersection) intersection.observe(container);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    ensureLoop();

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (intersection) intersection.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {fallback ? (
        <div
          className="h-full w-full"
          style={{
            background:
              'radial-gradient(58% 44% at 62% 38%, rgba(255,255,255,0.14) 0%, rgba(120,120,120,0.05) 45%, #050505 100%)',
          }}
        />
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
      <div className="film-grain pointer-events-none absolute inset-0 opacity-[0.055] mix-blend-screen" />
      {/* Directional vignette protects lower-left headline contrast */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(70% 60% at 18% 85%, rgba(5,5,5,0.78) 0%, transparent 62%), linear-gradient(180deg, rgba(5,5,5,0.5) 0%, transparent 22%, transparent 68%, #050505 100%)',
        }}
      />
    </div>
  );
}
