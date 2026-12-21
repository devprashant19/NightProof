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
      quarantinedCount?: number;
    };
    greenPrs?: Array<{ repo?: string; packageName?: string; cveId?: string }>;
    hallOfShame?: Array<{ repo?: string; packageName?: string; cveId?: string }>;
    receiptCount?: number;
  };
}

interface PartialJudgeVerifyPayload {
  sonarGate?: { status?: string; details?: string };
  receiptCount?: number;
  mlMetrics?: { totalPriorityRecords?: number } | null;
  telemetry?: { totalShiftEvents?: number; logSpanHours?: number };
}

export function StoryHome() {
  const [metrics, setMetrics] = useState<StoryLiveMetrics>(DEFAULT_STORY_METRICS);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      fetchApi<PartialStatePayload>('/api/state'),
      fetchApi<PartialJudgeVerifyPayload>('/api/judge/verify'),
    ])
      .then(([stateRes, verifyRes]) => {
        if (!active) return;
        const st = stateRes.status === 'fulfilled' ? stateRes.value : null;
        const jv = verifyRes.status === 'fulfilled' ? verifyRes.value : null;
        const sonarMatch = jv?.sonarGate?.details?.match(/conditions=(\d+)/);
        const parsedSonarConditions = sonarMatch
          ? Number(sonarMatch[1])
          : DEFAULT_STORY_METRICS.sonarConditionsOk;
        const spanHours = jv?.telemetry?.logSpanHours;
        const spanLabel =
          typeof spanHours === 'number' && spanHours > 0
            ? `${spanHours.toFixed(1)}h`
            : DEFAULT_STORY_METRICS.unattendedSpanLabel;

        const firstPr = st?.handover?.greenPrs?.[0];
        const firstQuar = st?.handover?.hallOfShame?.[0];
        const sampleGreenPrLabel = firstPr?.repo && firstPr?.packageName
          ? `${firstPr.repo.split('/').pop()} · ${firstPr.packageName} (${firstPr.cveId ?? 'CVE'})`
          : DEFAULT_STORY_METRICS.sampleGreenPrLabel;
        const sampleQuarantineLabel = firstQuar?.packageName
          ? `${firstQuar.packageName} · quarantined (${firstQuar.cveId ?? 'TS2769'})`
          : DEFAULT_STORY_METRICS.sampleQuarantineLabel;

        setMetrics({
          totalAlerts: st?.handover?.funnel?.totalAlerts ?? DEFAULT_STORY_METRICS.totalAlerts,
          unreachableSilenced:
            st?.handover?.funnel?.unreachableSilenced ?? DEFAULT_STORY_METRICS.unreachableSilenced,
          draftPrsReady: st?.handover?.funnel?.draftPrsReady ?? DEFAULT_STORY_METRICS.draftPrsReady,
          quarantinedCount:
            st?.handover?.funnel?.quarantinedCount ?? DEFAULT_STORY_METRICS.quarantinedCount,
          receiptCount:
            jv?.receiptCount ?? st?.handover?.receiptCount ?? DEFAULT_STORY_METRICS.receiptCount,
          savingsPct: st?.handover?.shift?.token_savings_pct ?? DEFAULT_STORY_METRICS.savingsPct,
          totalEvents: jv?.telemetry?.totalShiftEvents ?? DEFAULT_STORY_METRICS.totalEvents,
          sonarConditionsOk: parsedSonarConditions,
          mlRecordsCount:
            jv?.mlMetrics?.totalPriorityRecords ?? DEFAULT_STORY_METRICS.mlRecordsCount,
          unattendedSpanLabel: spanLabel,
          sampleGreenPrLabel,
          sampleQuarantineLabel,
        });
      })
      .catch(() => {
        // Retain default snapshot metrics cleanly if browser aborts fetch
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
