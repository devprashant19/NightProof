'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { StoryChrome } from './StoryChrome';
import { DEFAULT_STORY_METRICS, StoryMetricsProvider, type StoryLiveMetrics } from './StoryDataContext';
import { StoryEngine } from './engine/StoryEngine';
import { SCENES } from './scenes';

interface PartialStatePayload {
  handover?: {
    shift?: {
      token_savings_pct?: number;
    } | null;
    funnel?: {
      totalAlerts?: number;
      unreachableSilenced?: number;
      draftPrsReady?: number;
    };
    receiptCount?: number;
  };
}

export function StoryHome() {
  const [metrics, setMetrics] = useState<StoryLiveMetrics>(DEFAULT_STORY_METRICS);

  useEffect(() => {
    let active = true;
    fetchApi<PartialStatePayload>('/api/state')
      .then((res) => {
        if (!active || !res.handover?.funnel) return;
        setMetrics({
          totalAlerts: res.handover.funnel.totalAlerts ?? DEFAULT_STORY_METRICS.totalAlerts,
          unreachableSilenced:
            res.handover.funnel.unreachableSilenced ?? DEFAULT_STORY_METRICS.unreachableSilenced,
          draftPrsReady: res.handover.funnel.draftPrsReady ?? DEFAULT_STORY_METRICS.draftPrsReady,
          receiptCount: res.handover.receiptCount ?? DEFAULT_STORY_METRICS.receiptCount,
          savingsPct: res.handover.shift?.token_savings_pct ?? DEFAULT_STORY_METRICS.savingsPct,
        });
      })
      .catch(() => {
        // Retain static snapshot metrics cleanly on transient network error
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <StoryMetricsProvider value={metrics}>
      <StoryEngine scenes={SCENES}>
        {(api) => <StoryChrome api={api} scenes={SCENES} />}
      </StoryEngine>
    </StoryMetricsProvider>
  );
}
