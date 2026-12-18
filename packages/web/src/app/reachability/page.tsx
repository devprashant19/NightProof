'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import {
  ReachabilityView,
  type ReachabilityMetrics,
  type ReachabilityPayload,
} from '@/components/ReachabilityView';

export default function ReachabilityPage() {
  const [data, setData] = useState<ReachabilityPayload | null>(null);
  const [metrics, setMetrics] = useState<ReachabilityMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchApi<ReachabilityPayload>('/api/reachability'),
      fetchApi<ReachabilityMetrics>('/api/metrics/summary').catch(() => null),
    ])
      .then(([reach, summary]) => {
        setData(reach);
        if (summary) setMetrics(summary);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  return <ReachabilityView data={data} metrics={metrics} error={error} />;
}
