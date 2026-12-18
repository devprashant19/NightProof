'use client';

/**
 * Orbital Aperture + Emerald Proof Laser brand mark matching the NightProof logo.
 * Rotates continuously with scroll progress inside the story chrome (`spin` deg).
 */
export function NightProofMark({
  size = 26,
  spin = 0,
  className,
}: {
  size?: number;
  spin?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      style={
        spin
          ? { transform: `rotate(${spin}deg)`, transition: 'transform 60ms linear' }
          : undefined
      }
      aria-hidden
    >
      <defs>
        <linearGradient id="np-mark-ring" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="42%" stopColor="#1d6fa5" />
          <stop offset="78%" stopColor="#1e40af" />
          <stop offset="100%" stopColor="#00e5ff" />
        </linearGradient>
        <linearGradient id="np-mark-laser" x1="6" y1="22" x2="58" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="48%" stopColor="#a7f3d0" />
          <stop offset="100%" stopColor="#34f5a5" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="20" fill="rgba(56, 189, 248, 0.14)" />
      <circle cx="32" cy="32" r="18.5" stroke="url(#np-mark-ring)" strokeWidth="5" />
      <path d="M18 19 A18.5 18.5 0 0 1 39 14" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
      <path d="M46 44 A18.5 18.5 0 0 1 25 50" stroke="#00e5ff" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
      <path d="M5 20.5 L23 28.5" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" opacity="0.9" />
      <path d="M41 35.5 L59 43.5" stroke="#34f5a5" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 28 L42 36" stroke="url(#np-mark-laser)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="42.5" cy="36.2" r="2.1" fill="#34f5a5" />
    </svg>
  );
}
