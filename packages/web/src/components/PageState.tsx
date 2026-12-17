import { WarningCircle, Terminal } from '@phosphor-icons/react';

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-800/80">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
          {eyebrow}
        </p>
        <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
          {title}
        </h1>
        <p className="mt-1.5 text-sm text-slate-400 max-w-[68ch] leading-relaxed">
          {subtitle}
        </p>
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}

export function TelemetrySkeleton() {
  return (
    <div className="mt-6 space-y-4 animate-pulse">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-lg bg-slate-900/70 border border-slate-800/70" />
        ))}
      </div>
      <div className="h-64 rounded-lg bg-slate-900/70 border border-slate-800/70" />
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="mt-6 rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3">
      <WarningCircle size={20} className="text-rose-400 shrink-0 mt-0.5" />
      <div className="text-sm">
        <p className="font-medium text-rose-200">Telemetry endpoint unreachable</p>
        <p className="mt-1 font-mono text-xs text-rose-300/80">{message}</p>
        <p className="mt-2 text-xs text-slate-400">
          Start the Fastify backend with <code className="font-mono text-slate-200">npm run dev:api</code> to stream live SQLite WAL state.
        </p>
      </div>
    </div>
  );
}

export function EmptyBanner({ title, command }: { title: string; command: string }) {
  return (
    <div className="mt-6 rounded-lg border border-slate-800 bg-[#0d1424] p-6 flex items-start gap-3">
      <Terminal size={20} className="text-emerald-400 shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-medium text-slate-200">{title}</p>
        <p className="mt-1 text-xs text-slate-400">
          Populate real data by running:{' '}
          <code className="font-mono text-emerald-300 bg-slate-900 px-1.5 py-0.5 rounded">
            {command}
          </code>
        </p>
      </div>
    </div>
  );
}
