'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface StoryLiveMetrics {
  totalAlerts: number;
  unreachableSilenced: number;
  draftPrsReady: number;
  quarantinedCount: number;
  receiptCount: number;
  savingsPct: number;
  totalEvents: number;
  sonarConditionsOk: number;
  mlRecordsCount: number;
  unattendedSpanLabel: string;
  sampleGreenPrLabel: string;
  sampleQuarantineLabel: string;
}

export const DEFAULT_STORY_METRICS: StoryLiveMetrics = {
  totalAlerts: 60,
  unreachableSilenced: 41,
  draftPrsReady: 3,
  quarantinedCount: 1,
  receiptCount: 12,
  savingsPct: 23.56,
  totalEvents: 1026,
  sonarConditionsOk: 6,
  mlRecordsCount: 387557,
  unattendedSpanLabel: '31.5h',
  sampleGreenPrLabel: 'lyricstify · axios -> 1.15.2',
  sampleQuarantineLabel: 'fastify@5 · blocked tsc TS2769',
};

const StoryMetricsCtx = createContext<StoryLiveMetrics>(DEFAULT_STORY_METRICS);

export function StoryMetricsProvider({
  value,
  children,
}: {
  value: StoryLiveMetrics;
  children: ReactNode;
}) {
  return <StoryMetricsCtx.Provider value={value}>{children}</StoryMetricsCtx.Provider>;
}

export function useStoryMetrics(): StoryLiveMetrics {
  return useContext(StoryMetricsCtx);
}
