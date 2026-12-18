import { Terminal, WarningCircle } from '@phosphor-icons/react';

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
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[rgba(125,211,252,0.16)]">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#38bdf8]">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-light uppercase tracking-tight text-[#eef6ff]">
          {title}
        </h1>
        <p className="mt-2 text-sm text-[#a9c0dc] max-w-[68ch] leading-relaxed">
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
          <div key={i} className="h-24 glass" />
        ))}
      </div>
      <div className="h-64 glass" />
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="mt-6 glass border-rose-500/40 bg-rose-500/10 p-4 flex items-start gap-3">
      <WarningCircle size={20} className="text-[#fb5678] shrink-0 mt-0.5" />
      <div className="text-sm">
        <p className="font-medium text-rose-200">Telemetry endpoint unreachable</p>
        <p className="mt-1 font-mono text-xs text-rose-300/80">{message}</p>
        <p className="mt-2 text-xs text-[#a9c0dc]">
          Start the Fastify backend with <code className="font-mono text-[#eef6ff]">npm run dev:api</code> to stream live SQLite WAL state.
        </p>
      </div>
    </div>
  );
}

export function EmptyBanner({ title, command }: { title: string; command: string }) {
  return (
    <div className="mt-6 glass p-6 flex items-start gap-3">
      <Terminal size={20} className="text-[#38bdf8] shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-medium text-[#eef6ff]">{title}</p>
        <p className="mt-1 text-xs text-[#a9c0dc]">
          Populate real data by running:{' '}
          <code className="font-mono text-[#a5f3fc] bg-[#04070f] px-2 py-0.5 rounded border border-[rgba(56,189,248,0.25)]">
            {command}
          </code>
        </p>
      </div>
    </div>
  );
}
