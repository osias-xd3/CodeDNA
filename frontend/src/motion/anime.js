import { animate, createScope, createTimeline, stagger } from 'animejs';

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Create a scoped Anime.js v5 hero entrance timeline inside `rootEl`.
 * Sequence: artwork -> masked headline lines -> supporting copy -> staggered CTAs -> scroll meta.
 * (Navbar handles its own brief mount reveal to avoid cross-component scope leaks.)
 */
export function runHeroEntrance(rootEl) {
  if (!rootEl) return () => {};
  if (prefersReducedMotion()) {
    rootEl.querySelectorAll('[data-hero]').forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    return () => {};
  }

  const scope = createScope({ root: rootEl }).add(() => {
    const tl = createTimeline({
      defaults: { ease: 'outExpo', duration: 920 },
    });

    tl.add('[data-hero="art"]', { opacity: [0, 1], duration: 1300, ease: 'outCubic' }, 0)
      .add(
        '[data-hero="line"]',
        {
          translateY: ['105%', '0%'],
          opacity: [0, 1],
          duration: 860,
          delay: stagger(105),
        },
        140
      )
      .add(
        '[data-hero="copy"]',
        {
          opacity: [0, 1],
          translateY: [12, 0],
          duration: 700,
        },
        460
      )
      .add(
        '[data-hero="cta"]',
        {
          opacity: [0, 1],
          translateY: [10, 0],
          duration: 580,
          delay: stagger(75),
        },
        590
      )
      .add(
        '[data-hero="meta"]',
        {
          opacity: [0, 1],
          duration: 560,
        },
        740
      );
  });

  return () => scope.revert();
}

/**
 * Brief opacity + vertical entrance for route transitions and chrome.
 */
export function animateEntrance(element, { distance = 8, duration = 260, delay = 0 } = {}) {
  if (!element) return null;
  if (prefersReducedMotion()) {
    element.style.opacity = '1';
    element.style.transform = 'none';
    return null;
  }
  return animate(element, {
    opacity: [0, 1],
    translateY: [distance, 0],
    duration,
    delay,
    ease: 'outQuart',
  });
}

/**
 * Subtle stagger for workbench result blocks.
 */
export function animateChildren(container, selector = '[data-reveal-item]', options = {}) {
  if (!container) return () => {};
  const targets = container.querySelectorAll(selector);
  if (!targets.length) return () => {};
  if (prefersReducedMotion()) {
    targets.forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    return () => {};
  }
  const scope = createScope({ root: container }).add(() => {
    animate(selector, {
      opacity: [0, 1],
      translateY: [options.distance ?? 7, 0],
      duration: options.duration ?? 340,
      delay: stagger(options.staggerMs ?? 40),
      ease: 'outQuart',
    });
  });
  return () => scope.revert();
}

/**
 * One-shot scroll reveal via IntersectionObserver + Anime.js v5 scope.
 */
export function observeSectionReveal(element, { distance = 16, duration = 640 } = {}) {
  if (!element) return () => {};
  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
    element.style.opacity = '1';
    element.style.transform = 'none';
    return () => {};
  }

  element.style.opacity = '0';
  element.style.transform = `translateY(${distance}px)`;

  let scope = null;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          scope = createScope({ root: element }).add(() => {
            animate(element, {
              opacity: [0, 1],
              translateY: [distance, 0],
              duration,
              ease: 'outExpo',
            });
          });
          observer.disconnect();
          break;
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
  );

  observer.observe(element);
  return () => {
    observer.disconnect();
    if (scope) scope.revert();
  };
}

/**
 * Smooth numeric tween for signed Compare deltas.
 */
export function tweenNumber(target, from, to, onUpdate, duration = 420) {
  if (prefersReducedMotion() || typeof to !== 'number' || !Number.isFinite(to)) {
    onUpdate(to);
    return null;
  }
  const state = { val: from };
  return animate(state, {
    val: to,
    duration,
    ease: 'outQuart',
    onUpdate: () => onUpdate(state.val),
    onComplete: () => onUpdate(to),
  });
}
