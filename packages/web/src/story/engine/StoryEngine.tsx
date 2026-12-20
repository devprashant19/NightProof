'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useEffect, useRef, useState } from 'react';
import { StageGL } from '../gl/StageGL';
import { GL_DEFAULTS, type GLState, type StoryScene } from './types';

gsap.registerPlugin(ScrollTrigger);

export interface EngineState {
  progress: number;
  activeScene: number;
  reducedMotion: boolean;
  jumpTo: (sceneIndex: number) => void;
}

export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduce(mq.matches);
    const onChange = () => setReduce(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduce;
}

export function StoryEngine({
  scenes,
  children,
}: {
  scenes: StoryScene[];
  children: (api: EngineState) => React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  const [progress, setProgress] = useState(0);
  const [activeScene, setActiveScene] = useState(0);
  const totalUnits = scenes.reduce((acc, s) => acc + s.length, 0);

  const jumpTo = (sceneIndex: number) => {
    const root = rootRef.current;
    if (!root) return;
    if (reduce) {
      const target = root.querySelectorAll('.s-scene')[sceneIndex];
      target?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const targetScene = scenes[sceneIndex];
    const restOffset = targetScene ? targetScene.length * (targetScene.rests?.[0] ?? 0.25) : 0;
    const offsetUnits = scenes.slice(0, sceneIndex).reduce((acc, s) => acc + s.length, 0) + restOffset;
    const frac = Math.min(0.99, offsetUnits / Math.max(1, totalUnits));
    const maxScroll = root.scrollHeight - window.innerHeight;
    window.scrollTo({ top: frac * maxScroll, behavior: 'smooth' });
  };

  useEffect(() => {
    if (reduce) return;
    const root = rootRef.current;
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    if (!root || !stageEl || !canvasEl) return;

    const lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.82 });
    lenis.on('scroll', ScrollTrigger.update);

    let stageGL: StageGL | null = null;
    try {
      stageGL = new StageGL(canvasEl);
    } catch {
      stageGL = null;
    }

    const glState: GLState = { ...GL_DEFAULTS };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !stageGL) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      stageGL.setPointer(nx, ny);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: stageEl,
          start: 'top top',
          end: () => `+=${Math.round(totalUnits * window.innerHeight * 0.92)}`,
          pin: true,
          scrub: 0.6,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            setProgress(self.progress);
            const curUnit = self.progress * totalUnits;
            let acc = 0;
            for (let i = 0; i < scenes.length; i++) {
              acc += scenes[i]!.length;
              if (curUnit <= acc || i === scenes.length - 1) {
                setActiveScene(i);
                break;
              }
            }
          },
        },
      });

      let cursor = 0;
      const layerEls = root.querySelectorAll<HTMLElement>('.s-scene');
      const heroReveals = root.querySelectorAll('.scene-hero .hero-reveal');
      if (heroReveals.length > 0) {
        gsap.from(heroReveals, {
          y: 16,
          duration: 0.48,
          delay: 0.05,
          stagger: 0.06,
          ease: 'expo.out',
          clearProps: 'transform',
        });
      }
      scenes.forEach((sc, idx) => {
        const layerEl = layerEls[idx];
        const q = (sel: string) => (layerEl ? Array.from(layerEl.querySelectorAll(sel)) : []);
        if (layerEl) {
          gsap.set(layerEl, { autoAlpha: idx === 0 ? 1 : 0 });
          if (idx > 0) {
            tl.to(layerEl, { autoAlpha: 1, duration: 0.02 }, cursor);
          }
          if (idx < scenes.length - 1) {
            tl.to(layerEl, { autoAlpha: 0, duration: 0.02 }, cursor + sc.length - 0.02);
          }
        }
        sc.build({ tl, at: cursor, len: sc.length, q, gl: glState });
        cursor += sc.length;
      });
    }, root);

    let last = performance.now();
    const tick = (time: number) => {
      lenis.raf(time * 1000);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      stageGL?.render(glState, dt);
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener('pointermove', onPointerMove);
      ctx.revert();
      lenis.destroy();
      stageGL?.dispose();
    };
  }, [reduce, scenes, totalUnits]);

  return (
    <div ref={rootRef} className={`story ${reduce ? 'story-static' : ''}`}>
      <div ref={stageRef} className="s-stage">
        {!reduce ? (
          <div className="s-canvas" aria-hidden="true">
            <canvas ref={canvasRef} className="block w-full h-full" />
          </div>
        ) : null}
        <div className="story-grain" aria-hidden />
        {children({ progress, activeScene, reducedMotion: reduce, jumpTo })}
        {scenes.map((sc, idx) => (
          <section
            key={sc.id}
            className={`s-scene scene-${sc.id}`}
            aria-label={sc.title}
            style={!reduce && idx > 0 ? { opacity: 0, visibility: 'hidden' } : undefined}
          >
            <sc.Layer />
          </section>
        ))}
      </div>
    </div>
  );
}
