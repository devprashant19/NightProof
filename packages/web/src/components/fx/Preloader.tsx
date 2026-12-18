'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { NightProofMark } from '@/components/NightProofMark';

const PRELOADER_KEY = 'nightproof:booted:v2';

export function Preloader() {
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (reduce || typeof window === 'undefined') return;
    try {
      if (window.sessionStorage.getItem(PRELOADER_KEY) === '1') return;
    } catch {
      // Proceed cleanly when storage is unavailable
    }

    setVisible(true);
    let current = 8;
    const stepTimer = window.setInterval(() => {
      current = Math.min(100, current + Math.round(14 + Math.random() * 18));
      setPct(current);
      if (current >= 100) {
        window.clearInterval(stepTimer);
      }
    }, 95);

    const doneTimer = window.setTimeout(() => {
      setPct(100);
      setVisible(false);
      try {
        window.sessionStorage.setItem(PRELOADER_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }, 980);

    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(doneTimer);
    };
  }, [reduce]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          role="status"
          aria-label="Initializing NightProof autonomous remediation kernel"
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#04070f] px-6 select-none"
          initial={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: '-6%' }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="relative flex flex-col items-center gap-6 max-w-sm w-full text-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Number.POSITIVE_INFINITY, duration: 3.4, ease: 'linear' }}
              className="p-4 rounded-full border border-[rgba(56,189,248,0.28)] bg-[rgba(12,20,38,0.8)] shadow-[0_0_50px_rgba(56,189,248,0.22)]"
            >
              <NightProofMark size={52} />
            </motion.div>

            <div className="space-y-1.5">
              <p className="font-mono text-xs tracking-[0.22em] uppercase text-[#38bdf8]">
                NIGHTPROOF KERNEL v1.0
              </p>
              <p className="font-display text-lg font-light tracking-wide text-[#eef6ff]">
                Mounting Sonar Tirion + Omega Proof Ledger
              </p>
            </div>

            <div className="w-full space-y-2">
              <div className="h-1.5 w-full rounded-full bg-[#0c1426] border border-[rgba(125,211,252,0.18)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${pct}%`,
                    background: 'linear-gradient(90deg, #2563eb, #38bdf8, #34f5a5)',
                    boxShadow: '0 0 12px rgba(52, 245, 165, 0.6)',
                  }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-[#6f88a8]">
                <span>VEX 1.6 · SQLITE WAL · ONNX</span>
                <span className="text-[#34f5a5]">{pct}%</span>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
