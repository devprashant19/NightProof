'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface StoryLiveMetrics {
  totalAlerts: number;
  unreachableSilenced: number;
  draftPrsReady: number;
  receiptCount: number;
  savingsPct: number;
}

export const DEFAULT_STORY_METRICS: StoryLiveMetrics = {
  totalAlerts: 80,
  unreachableSilenced: 59,
  draftPrsReady: 4,
  receiptCount: 8,
  savingsPct: 31.2,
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
