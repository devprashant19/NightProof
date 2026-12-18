'use client';

import { useEffect, useState, type RefObject } from 'react';

const BAR_COUNT = 28;

export function AudioVisualizer({
  audioRef,
  active,
}: {
  audioRef: RefObject<HTMLAudioElement | null>;
  active: boolean;
}) {
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: BAR_COUNT }, (_, i) => 16 + Math.round(Math.sin(i * 0.55) * 10 + 12)),
  );

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      return;
    }

    let raf = 0;
    let analyser: AnalyserNode | null = null;
    let data: Uint8Array<ArrayBuffer> | null = null;

    try {
      const el = audioRef.current;
      const Ctx = window.AudioContext;
      if (el && Ctx && !el.dataset.npAudioWired) {
        el.dataset.npAudioWired = '1';
        const ctx = new Ctx();
        const src = ctx.createMediaElementSource(el);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        analyser.connect(ctx.destination);
        data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
    } catch {
      analyser = null;
    }

    let phase = 0;
    const tick = () => {
      phase += 0.14;
      if (analyser && data) {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, n) => sum + n, 0) / Math.max(1, data.length);
        if (avg > 1) {
          setBars(
            Array.from({ length: BAR_COUNT }, (_, i) => {
              const sample = data![i % data!.length] ?? 0;
              return Math.max(12, Math.min(100, Math.round((sample / 255) * 100)));
            }),
          );
          raf = window.requestAnimationFrame(tick);
          return;
        }
      }
      setBars(
        Array.from({ length: BAR_COUNT }, (_, i) =>
          Math.round(28 + 52 * Math.abs(Math.sin(phase + i * 0.34) * Math.cos(phase * 0.45 + i * 0.12))),
        ),
      );
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [active, audioRef]);

  return (
    <div
      className="flex items-end gap-1 h-9 px-2.5 rounded-full border border-[rgba(125,211,252,0.18)] bg-[rgba(4,7,15,0.55)]"
      role="img"
      aria-label="Audio briefing harmonic visualizer"
    >
      {bars.map((pct, i) => (
        <span
          key={i}
          className="w-1 rounded-full transition-all duration-100"
          style={{
            height: `${pct}%`,
            background:
              pct > 62
                ? 'linear-gradient(180deg, #34f5a5, #38bdf8)'
                : 'linear-gradient(180deg, #7dd3fc, #1d6fa5)',
            opacity: active ? 0.95 : 0.45,
          }}
        />
      ))}
    </div>
  );
}
