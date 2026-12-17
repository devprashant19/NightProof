import { describe, expect, it } from 'vitest';
import { renderNightWatchComicSvg } from './comic-svg.js';
import type { NightWatchHandover } from './summary.js';

describe('renderNightWatchComicSvg', () => {
  it('renders 4-panel SVG with XML escaping and zero emojis', () => {
    const sample: NightWatchHandover = {
      generatedAt: '2026-12-17T07:00:00Z&verified=true',
      shift: {
        shift_id: 'shift-1',
        started_at: '2026-12-17T00:00:00Z',
        ended_at: '2026-12-17T07:00:00Z',
        status: 'completed',
        crash_count: 1,
        recovered_count: 1,
        total_usd: 0.012,
        max_run_usd: 5,
        token_savings_pct: 42.5,
      },
      funnel: {
        totalAlerts: 80,
        unreachableSilenced: 59,
        reachableOrEscalated: 21,
        draftPrsReady: 4,
        quarantinedCount: 2,
      },
      greenPrs: [],
      hallOfShame: [],
      vortexBlockedCount: 3,
      receiptCount: 8,
    };

    const svg = renderNightWatchComicSvg(sample);
    expect(svg).toContain('1. ALERT FLOOD SILENCED');
    expect(svg).toContain('4. NIGHT WATCH HANDOVER');
    expect(svg).toContain('80 CVEs -&gt; 59 VEX');
    expect(svg).toContain('&amp;verified=true');
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(svg)).toBe(false);
  });
});
