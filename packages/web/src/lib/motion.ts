import type { Transition, Variants } from 'framer-motion';

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
export const EASE_TRAVEL = [0.83, 0, 0.17, 1] as const;
export const EASE_STAMP = [0.34, 1.56, 0.64, 1] as const;

export const DUR = {
  snap: 0.12,
  move: 0.24,
  scene: 0.72,
  hover: 0.12,
  micro: 0.12,
  small: 0.24,
  view: 0.24,
  exit: 0.16,
  count: 1.1,
  draw: 1.0,
} as const;

export const SPRING: Transition = { type: 'spring', stiffness: 520, damping: 44, mass: 0.9 };
export const VIEW: Transition = { duration: DUR.move, ease: EASE_OUT_EXPO };
export const SCENE: Transition = { duration: DUR.scene, ease: EASE_TRAVEL };
export const SNAP: Transition = { duration: DUR.snap, ease: EASE_OUT_EXPO };
export const TWEEN: Transition = { duration: DUR.move, ease: EASE_OUT_EXPO };
export const EXIT: Transition = { duration: DUR.exit, ease: EASE_OUT_EXPO };

export const STAGGER = 0.03;
export const staggerDelay = (i: number, base = 0) => base + Math.min(i, 8) * STAGGER;

export const listParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: STAGGER } },
};

export const listItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: VIEW },
};

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const segment = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
export const easeInOutQuint = (x: number) =>
  x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2;
export const easeBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
