'use client';

import { animate, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { easeInOutQuint } from '@/lib/motion';

const DIGITS = '0123456789 ';
const isDigitish = (c: string) => c === ' ' || (c >= '0' && c <= '9');
const idx = (c: string) => (c === ' ' ? 10 : Number(c));

export interface OdometerProps {
  value: number;
  from?: number;
  format?: (n: number) => string;
  duration?: number;
  delay?: number;
  trigger?: unknown;
  whenInView?: boolean;
  className?: string;
  ariaLabel?: string;
}

const defaultFormat = (n: number) => Math.round(n).toLocaleString('en-US');

export function Odometer({
  value,
  from,
  format = defaultFormat,
  duration = 1.1,
  delay = 0,
  trigger,
  whenInView = true,
  className,
  ariaLabel,
}: OdometerProps) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const [p, setP] = useState(1);

  const { a, b } = useMemo(() => {
    const to = format(value);
    const fr = format(from ?? value);
    const len = Math.max(to.length, fr.length);
    return { a: fr.padStart(len, ' '), b: to.padStart(len, ' ') };
  }, [value, from, format]);

  useEffect(() => {
    if (reduce) {
      setP(1);
      return;
    }
    if (whenInView && !inView) return;
    setP(0);
    const ctl = animate(0, 1, {
      duration: duration + a.length * 0.06,
      delay,
      ease: 'linear',
      onUpdate: setP,
    });
    return () => ctl.stop();
  }, [reduce, inView, whenInView, trigger, duration, delay, a.length]);

  const total = duration + a.length * 0.06;

  return (
    <span
      ref={ref}
      className={`odo ${className ?? ''}`}
      role="img"
      aria-label={ariaLabel ?? b.trim()}
    >
      {b.split('').map((ch, i) => {
        const fromCh = a[i] ?? ' ';
        const local = Math.min(1, Math.max(0, (p * total - i * 0.06) / duration));
        const r = easeInOutQuint(local);
        if (isDigitish(ch) && isDigitish(fromCh)) {
          const y = idx(fromCh) + (idx(ch) - idx(fromCh)) * r;
          return (
            <span key={i} className="odo-slot" aria-hidden>
              <span className="odo-col" style={{ transform: `translateY(${-y}em)` }}>
                {DIGITS.split('').map((d) => (
                  <span key={d}>{d === ' ' ? '\u00A0' : d}</span>
                ))}
              </span>
            </span>
          );
        }
        return (
          <span key={i} className="odo-static" aria-hidden>
            <span style={{ opacity: 1 - r }}>{fromCh === ' ' ? '\u00A0' : fromCh}</span>
            <span style={{ opacity: r }}>{ch === ' ' ? '\u00A0' : ch}</span>
          </span>
        );
      })}
    </span>
  );
}
