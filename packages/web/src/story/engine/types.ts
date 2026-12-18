import type { ComponentType } from 'react';

export interface GLState {
  lensVis: number;
  lensX: number;
  lensY: number;
  lensZ: number;
  ringDraw: number;
  dissolve: number;
  lensMelt: number;
  beamIn: number;
  beamOut: number;
  emberRate: number;
  embersSpread: number;
  particles: number;
  scatter: number;
  spin: number;
  galaxySpread: number;
  dust: number;
  tunnel: number;
  tunnelSpeed: number;
  warp: number;
  horizon: number;
  vortex: number;
  camZ: number;
  camY: number;
  camX: number;
  lookY: number;
  bloom: number;
}

export const GL_DEFAULTS: GLState = {
  lensVis: 1,
  lensX: 0,
  lensY: -1.24,
  lensZ: 0,
  ringDraw: 1,
  dissolve: 0,
  lensMelt: 0,
  beamIn: 0.7,
  beamOut: 1.05,
  emberRate: 0.45,
  embersSpread: 0,
  particles: 0.88,
  scatter: 0,
  spin: 1,
  galaxySpread: 0,
  dust: 0.35,
  tunnel: 0,
  tunnelSpeed: 0.5,
  warp: 0,
  horizon: 0,
  vortex: 0,
  camZ: 7.55,
  camY: 0,
  camX: 0,
  lookY: 0,
  bloom: 0.4,
};

export interface BuildCtx {
  tl: gsap.core.Timeline;
  at: number;
  len: number;
  q: (sel: string) => Element[];
  gl: GLState;
}

export interface StoryScene {
  id: string;
  title: string;
  length: number;
  rests?: number[];
  Layer: ComponentType;
  build: (ctx: BuildCtx) => void;
}
