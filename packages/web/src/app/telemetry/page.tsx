'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import {
  TelemetryDashboardView,
  type TelemetrySpansPayload,
} from '@/components/TelemetryDashboardView';

export default function OtelScaleTelemetryPage() {
  const [data, setData] = useState<TelemetrySpansPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<TelemetrySpansPayload>('/api/telemetry/spans')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return <TelemetryDashboardView data={data} error={error} />;
}
