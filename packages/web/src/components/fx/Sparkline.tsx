'use client';

import { useId } from 'react';

export function Sparkline({
  points,
  width = 180,
  height = 42,
  color = '#34f5a5',
  label = 'Telemetry sparkline',
}: {
  points: number[];
  width?: number;
  height?: number;
  color?: string;
  label?: string;
}) {
  const uid = useId();
  const safe = points.length >= 2 ? points : [points[0] ?? 0, points[0] ?? 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const pad = 4;

  const coords = safe.map((v, i) => {
    const x = pad + (i / (safe.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return { x, y };
  });

  const lineD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${coords[coords.length - 1]!.x.toFixed(1)} ${height} L${coords[0]!.x.toFixed(1)} ${height} Z`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={`spk-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#spk-${uid})`} />
      <path d={lineD} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={coords[coords.length - 1]!.x} cy={coords[coords.length - 1]!.y} r="3" fill={color} />
    </svg>
  );
}
