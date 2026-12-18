'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { SurgeryView, type SurgeryPayload } from '@/components/SurgeryView';

export default function SurgeryPage() {
  const [data, setData] = useState<SurgeryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<SurgeryPayload>('/api/surgery')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return <SurgeryView data={data} error={error} />;
}
