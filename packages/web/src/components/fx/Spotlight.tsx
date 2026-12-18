'use client';

import { useRef, type HTMLAttributes, type PointerEvent } from 'react';

export function Spotlight({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--mx', `${e.clientX - r.left}px`);
    ref.current.style.setProperty('--my', `${e.clientY - r.top}px`);
    ref.current.style.setProperty('--spot', '1');
  };
  const onLeave = () => ref.current?.style.setProperty('--spot', '0');
  return (
    <div
      ref={ref}
      className={`spotlight ${className ?? ''}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      {...rest}
    >
      {children}
    </div>
  );
}
