'use client';

import { motion, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EASE_OUT_EXPO, EASE_TRAVEL } from '@/lib/motion';

export function SceneSweep() {
  // CSS respects reduced motion without changing the tree during hydration.
  return (
    <motion.div
      className="scene-sweep motion-reduce:hidden"
      aria-hidden
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ duration: 0.25, delay: 0.55 }}
    >
      <motion.div
        className="scene-sweep-line"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.6, ease: EASE_TRAVEL }}
      />
    </motion.div>
  );
}

const seenKey = (id: string) => `nightproof:power:${id}`;

function alreadyOn(id: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(seenKey(id)) === '1';
  } catch {
    return false;
  }
}

function markOn(id: string) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(seenKey(id), '1');
  } catch {
    // Ignore storage unavailability
  }
}

export function PowerOn({
  id,
  children,
  className,
}: {
  id: string;
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -8% 0px' });
  const [skip, setSkip] = useState(true);

  useEffect(() => {
    setSkip(Boolean(reduce) || alreadyOn(id));
  }, [id, reduce]);

  const play = !skip && inView;

  return (
    <div ref={ref} className={`power ${className ?? ''}`}>
      <motion.div
        className="power-body"
        initial={skip ? false : { opacity: 0, y: 14 }}
        animate={skip || play ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        onAnimationComplete={() => play && markOn(id)}
      >
        {children}
      </motion.div>
    </div>
  );
}
