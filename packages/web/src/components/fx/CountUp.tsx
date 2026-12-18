'use client';

import { animate, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { EASE_OUT_EXPO } from '@/lib/motion';

export function CountUp({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 0.9,
  className,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -8% 0px' });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduce || !inView) {
      setDisplay(value);
      return;
    }
    const ctl = animate(0, value, {
      duration,
      ease: EASE_OUT_EXPO,
      onUpdate: setDisplay,
    });
    return () => ctl.stop();
  }, [value, reduce, inView, duration]);

  const text = `${prefix}${display.toFixed(decimals)}${suffix}`;
  return (
    <span ref={ref} className={`num ${className ?? ''}`}>
      {text}
    </span>
  );
}
