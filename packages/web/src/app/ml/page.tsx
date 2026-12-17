'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { MlDashboardView, type MlPayload } from '@/components/MlDashboardView';

export default function MlCalibrationPage() {
  const [data, setData] = useState<MlPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<MlPayload>('/api/ml')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return <MlDashboardView data={data} error={error} />;
}
