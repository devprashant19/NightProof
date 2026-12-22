'use client';

import { useEffect, useState } from 'react';
import { fetchApi, type TelemetrySource } from '@/lib/api';
import { HandoverView, type HandoverPayload } from '@/components/HandoverView';

export default function HandoverPage() {
  const [source, setSource] = useState<TelemetrySource>('connecting');
  const [data, setData] = useState<HandoverPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<HandoverPayload>('/api/handover', undefined, setSource)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return <HandoverView source={source} data={data} error={error} />;
}
