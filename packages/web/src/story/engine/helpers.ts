import gsap from 'gsap';

export type Targets = gsap.TweenTarget;

export function revealIn(
  tl: gsap.core.Timeline,
  el: Targets,
  at: number,
  opts: { dur?: number; y?: number; blur?: number; stagger?: number; ease?: string } = {},
) {
  const { dur = 0.42, y = 26, blur = 14, stagger = 0.05, ease = 'expo.out' } = opts;
  tl.fromTo(
    el,
    { autoAlpha: 0, y, filter: `blur(${blur}px)` },
    { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: dur, ease, stagger, clearProps: 'filter' },
    at,
  );
}

export function fadeOut(
  tl: gsap.core.Timeline,
  el: Targets,
  at: number,
  opts: { dur?: number; y?: number; blur?: number; ease?: string } = {},
) {
  const { dur = 0.28, y = -16, blur = 10, ease = 'power2.in' } = opts;
  tl.to(el, { autoAlpha: 0, y, filter: `blur(${blur}px)`, duration: dur, ease }, at);
}

export function cornerFlyIn(
  tl: gsap.core.Timeline,
  cards: Targets,
  at: number,
  opts: { dur?: number; stagger?: number } = {},
) {
  const { dur = 0.34, stagger = 0.075 } = opts;
  tl.fromTo(
    cards,
    {
      autoAlpha: 0,
      x: 160,
      y: 90,
      scale: 0.9,
      rotationY: -20,
      rotationX: 8,
      transformPerspective: 1400,
    },
    {
      autoAlpha: 1,
      x: 0,
      y: 0,
      scale: 1,
      rotationY: 0,
      rotationX: 0,
      duration: dur,
      stagger,
      ease: 'expo.out',
    },
    at,
  );
}

export function blockSlideUp(tl: gsap.core.Timeline, block: Targets, at: number, dur = 0.45) {
  tl.to(block, { yPercent: -108, duration: dur, ease: 'power2.inOut' }, at);
}

export function glTo(
  tl: gsap.core.Timeline,
  gl: object,
  vars: Record<string, number>,
  at: number,
  dur: number,
  ease = 'none',
) {
  tl.to(gl, { ...vars, duration: dur, ease }, at);
}

export { gsap };
