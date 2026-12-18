'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { HandoverView, type HandoverPayload } from '@/components/HandoverView';

export default function HandoverPage() {
  const [data, setData] = useState<HandoverPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<HandoverPayload>('/api/handover')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return <HandoverView data={data} error={error} />;
}
