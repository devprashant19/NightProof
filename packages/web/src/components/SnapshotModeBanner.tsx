'use client';

import { useEffect, useState } from 'react';
import { subscribeTelemetrySource, type TelemetrySource } from '@/lib/api';

export function SnapshotModeBanner() {
  const [source, setSource] = useState<TelemetrySource>('connecting');

  useEffect(() => {
    return subscribeTelemetrySource(setSource);
  }, []);

  if (source === 'connecting') return null;

  const isLive = source === 'live';

  return (
    <div
      className={`mb-5 px-3.5 py-2 rounded-md border text-xs font-mono flex flex-wrap items-center justify-between gap-2 ${
        isLive
          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
          : 'border-slate-700 bg-[#0c1322] text-slate-300'
      }`}
    >
      <span>
        {isLive
          ? 'TELEMETRY: LIVE FASTIFY API + SQLITE WAL + SSE'
          : 'TELEMETRY: READ-ONLY VERIFIED SHIFT SNAPSHOT (CONNECT FASTIFY API FOR LIVE MUTATIONS)'}
      </span>
      <span className="text-slate-500">NO MOCK TELEMETRY</span>
    </div>
  );
}
