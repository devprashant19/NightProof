'use client';

import { animate, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState } from 'react';
import { EASE_OUT_EXPO } from '@/lib/motion';

export function ScoreRing({
  value,
  size = 112,
  stroke = 9,
  label,
  tone = 'emerald',
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  tone?: 'cyan' | 'emerald' | 'rose';
}) {
  const uid = useId();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -8% 0px' });
  const clamped = Math.max(0, Math.min(100, value));
  const [prog, setProg] = useState(clamped);

  useEffect(() => {
    if (reduce || !inView) {
      setProg(clamped);
      return;
    }
    const ctl = animate(0, clamped, {
      duration: 1.0,
      ease: EASE_OUT_EXPO,
      onUpdate: setProg,
    });
    return () => ctl.stop();
  }, [clamped, reduce, inView]);

  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - prog / 100);

  const stops: Record<'cyan' | 'emerald' | 'rose', [string, string]> = {
    cyan: ['#38bdf8', '#2563eb'],
    emerald: ['#34f5a5', '#38bdf8'],
    rose: ['#fb5678', '#f43f5e'],
  };
  const [c1, c2] = stops[tone];

  return (
    <div
      ref={ref}
      className="score-ring"
      style={{ width: size, height: size, position: 'relative', display: 'inline-grid', placeItems: 'center' }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <linearGradient id={`sr-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(148, 210, 255, 0.14)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#sr-${uid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          textAlign: 'center',
        }}
      >
        <div>
          <div className="num" style={{ fontSize: Math.round(size * 0.23), fontWeight: 500, color: 'var(--text)' }}>
            {Math.round(prog)}%
          </div>
          {label ? (
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-3)' }}>
              {label}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
