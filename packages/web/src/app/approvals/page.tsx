'use client';

import { useEffect, useState } from 'react';
import { Check, X } from '@phosphor-icons/react';
import { fetchApi } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { WaitNodeFlow } from '@/components/WaitNodeFlow';
import { Spotlight } from '@/components/fx';

interface GateRow {
  workflow_run_id: string;
  job_id: string;
  repo: string;
  cve_id: string;
  pr_url: string | null;
  status: 'waiting' | 'approved' | 'rejected';
  approver: string | null;
  reason: string | null;
  decided_at: string | null;
  created_at: string;
}

export default function ApprovalsPage() {
  const [gates, setGates] = useState<GateRow[] | null>(null);
  const [token, setToken] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = () => {
    fetchApi<{ gates: GateRow[] }>('/api/approvals')
      .then((res) => setGates(res.gates))
      .catch((err: Error) => setError(err.message));
  };

  useEffect(() => {
    reload();
  }, []);

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    setFeedback(null);
    try {
      await fetchApi(`/api/approvals/${encodeURIComponent(id)}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          decision,
          approver: 'judge-operator',
          reason:
            decision === 'approved'
              ? 'Approved after verifying opr-* proof receipts'
              : 'Held for manual architecture review',
        }),
      });
      setFeedback(`Updated ${id} -> ${decision}`);
      reload();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Omega Recipe 35 Wait Nodes"
        title="Morning Approval Wait Nodes"
        subtitle="Verified Draft PR workflows park here in waiting status until an engineer or Judge approves or rejects promotion."
      />

      <div className="mt-8">
        <WaitNodeFlow />
      </div>

      <Spotlight className="mt-6 glass p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <label htmlFor="judge-token" className="font-mono text-xs text-[#7dd3fc] shrink-0">
          Judge Mode Bearer Token:
        </label>
        <input
          id="judge-token"
          name="judgeToken"
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="JUDGE_DEMO_TOKEN (required to mutate wait nodes)"
          className="flex-1 px-4 py-2 rounded-full border border-[rgba(125,211,252,0.22)] bg-[#04070f] font-mono text-xs text-[#eef6ff] focus:outline-none focus:border-[#38bdf8]"
        />
      </Spotlight>

      {feedback ? (
        <p className="mt-4 font-mono text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded px-3 py-2">
          {feedback}
        </p>
      ) : null}

      {error ? <ErrorBanner message={error} /> : null}
      {!gates && !error ? <TelemetrySkeleton /> : null}

      {gates ? (
        gates.length === 0 ? (
          <EmptyBanner title="No approval wait nodes parked yet" command="npm run shift:run" />
        ) : (
          <div className="mt-6 space-y-3">
            {gates.map((g) => (
              <div
                key={g.workflow_run_id}
                className="border border-slate-800 rounded-lg bg-[#0c1322] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-emerald-300">{g.workflow_run_id}</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-200 uppercase">
                      {g.status}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-100">
                    {g.repo} · <span className="font-mono">{g.cve_id}</span>
                  </p>
                  {g.reason ? (
                    <p className="text-xs text-slate-400">
                      Decision ({g.approver}): {g.reason}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!token || g.status !== 'waiting'}
                    onClick={() => decide(g.workflow_run_id, 'approved')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-slate-950 font-mono text-xs font-semibold hover:bg-emerald-400 disabled:opacity-40"
                  >
                    <Check size={14} weight="bold" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={!token || g.status !== 'waiting'}
                    onClick={() => decide(g.workflow_run_id, 'rejected')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-rose-500/40 text-rose-300 font-mono text-xs hover:bg-rose-500/10 disabled:opacity-40"
                  >
                    <X size={14} weight="bold" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
