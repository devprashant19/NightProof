'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface StoryLiveMetrics {
  totalAlerts: number;
  unreachableSilenced: number;
  draftPrsReady: number;
  receiptCount: number;
  savingsPct: number;
  totalEvents: number;
  sonarConditionsOk: number;
  mlRecordsCount: number;
  unattendedSpanLabel: string;
}

export const DEFAULT_STORY_METRICS: StoryLiveMetrics = {
  totalAlerts: 60,
  unreachableSilenced: 25,
  draftPrsReady: 6,
  receiptCount: 12,
  savingsPct: 30.63,
  totalEvents: 993,
  sonarConditionsOk: 6,
  mlRecordsCount: 387557,
  unattendedSpanLabel: '23.8h',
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
