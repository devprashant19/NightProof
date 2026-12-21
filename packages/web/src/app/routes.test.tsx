// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.hoisted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
  }
});

let mockPathname = '/approvals';
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

vi.mock('lenis', () => ({
  default: class MockLenis {
    on() {}
    raf() {}
    destroy() {}
  },
}));

vi.mock('../story/gl/StageGL.js', () => ({
  StageGL: class MockStageGL {
    setPointer() {}
    render() {}
    dispose() {}
  },
}));

import RootLayout from './layout.js';
import ApprovalsPage from './approvals/page.js';
import GovernancePage from './governance/page.js';
import MemoryPage from './memory/page.js';
import ProofsPage from './proofs/page.js';
import ReachabilityPage from './reachability/page.js';
import ResiliencePage from './resilience/page.js';
import { CommandCenterView } from '../components/CommandCenterView.js';
import { ComplianceExportBar } from '../components/ComplianceExportBar.js';
import { Shell } from '../components/Shell.js';
import { AudioVisualizer } from '../components/fx/AudioVisualizer.js';
import { Preloader } from '../components/fx/Preloader.js';
import { StoryChrome } from '../story/StoryChrome.js';
import { StoryHome } from '../story/StoryHome.js';
import { StoryEngine } from '../story/engine/StoryEngine.js';
import { SCENES } from '../story/scenes/index.js';

function loadSnap(name: string): unknown {
  const fullPath = join(process.cwd(), 'packages', 'web', 'public', 'snapshot', name);
  return JSON.parse(readFileSync(fullPath, 'utf8'));
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function flushEffects() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 15));
  });
}

function installBrowserStubs(reducedMotion = false) {
  Object.defineProperty(globalThis, 'IntersectionObserver', {
    configurable: true,
    value: class MockIntersectionObserver {
      private readonly cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) {
        this.cb = cb;
      }
      observe(target: Element) {
        this.cb([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      unobserve() {}
      disconnect() {}
    },
  });
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: reducedMotion && query.includes('reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  Object.defineProperty(window, 'scrollTo', { value: vi.fn(), configurable: true });
  Object.defineProperty(Element.prototype, 'scrollIntoView', { value: vi.fn(), configurable: true });
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:nightproof-test', configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  Object.defineProperty(HTMLAnchorElement.prototype, 'click', { value: vi.fn(), configurable: true });
}

beforeEach(() => {
  mockPathname = '/approvals';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  installBrowserStubs(false);
});

afterEach(async () => {
  if (root) {
    await act(async () => {
      root!.unmount();
    });
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Next.js App Pages, FX & Interactive Controls (DOM)', () => {
  it('renders RootLayout and Preloader across boot ticks to completion', async () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <div id="inner-child">NightProof Body</div>
      </RootLayout>,
    );
    expect(html).toContain('NightProof Body');

    vi.useFakeTimers();
    window.sessionStorage.removeItem('nightproof:booted:v2');
    await act(async () => {
      root!.render(<Preloader />);
    });
    expect(container!.textContent).toContain('NIGHTPROOF KERNEL v1.0');

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    expect(window.sessionStorage.getItem('nightproof:booted:v2')).toBe('1');
  });

  it('exercises Shell desktop nav, mobile drawer toggle, and AudioVisualizer', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const audioRef = createRef<HTMLAudioElement>();
    mockPathname = '/proofs';

    await act(async () => {
      root!.render(
        <Shell>
          <AudioVisualizer audioRef={audioRef} active={false} />
        </Shell>,
      );
    });
    await flushEffects();

    const navToggle = container!.querySelector('button[aria-label="Toggle navigation"]') as HTMLButtonElement;
    expect(navToggle).toBeTruthy();
    await act(async () => {
      navToggle.click();
    });
    expect(container!.textContent).toContain('Approvals');

    // Active AudioVisualizer path with AudioContext + rAF ticks
    const mockCtx = {
      createMediaElementSource: () => ({ connect: vi.fn() }),
      createAnalyser: () => ({
        fftSize: 64,
        frequencyBinCount: 8,
        connect: vi.fn(),
        getByteFrequencyData: (arr: Uint8Array) => arr.fill(180),
      }),
      destination: {},
    };
    Object.defineProperty(window, 'AudioContext', {
      value: class {
        createMediaElementSource = mockCtx.createMediaElementSource;
        createAnalyser = mockCtx.createAnalyser;
        destination = mockCtx.destination;
      },
      configurable: true,
    });
    const audioEl = document.createElement('audio');
    const activeAudioRef = { current: audioEl };

    await act(async () => {
      root!.render(<AudioVisualizer audioRef={activeAudioRef} active={true} />);
    });
    await flushEffects();
    expect(container!.querySelector('[aria-label="Audio briefing harmonic visualizer"]')).toBeTruthy();
  });

  it('exercises ComplianceExportBar downloads, error banner, and preview close', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ version: '2.1.0', runs: [] }), { status: 200 }),
      )
      .mockRejectedValueOnce(new Error('Export gateway offline'))
      .mockRejectedValueOnce(new Error('Export gateway offline'));

    await act(async () => {
      root!.render(<ComplianceExportBar />);
    });

    const buttons = Array.from(container!.querySelectorAll('button'));
    await act(async () => {
      buttons[0]?.click();
    });
    await flushEffects();
    expect(container!.textContent).toContain('nightproof-report.sarif.json');

    const closeBtn = container!.querySelector('button[aria-label="Close export preview"]') as HTMLButtonElement;
    await act(async () => {
      closeBtn?.click();
    });

    await act(async () => {
      buttons[1]?.click();
    });
    await flushEffects();
    expect(container!.textContent).toContain('Export gateway offline');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('exercises ApprovalsPage loaded gates, Preview toggle, Approve/Reject, and error path', async () => {
    const waitingGate = {
      workflow_run_id: 'wfr-101',
      job_id: 'job-101',
      repo: 'devprashant19/express-typescript-starter',
      cve_id: 'CVE-2026-4401',
      pr_url: 'https://github.com/devprashant19/express-typescript-starter/pull/1',
      status: 'waiting',
      approver: null,
      reason: 'Ready for morning approval',
      decided_at: null,
      created_at: new Date().toISOString(),
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/decide')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ gates: [waitingGate] }), { status: 200 });
    });

    await act(async () => {
      root!.render(<ApprovalsPage />);
    });
    await flushEffects();
    expect(container!.textContent).toContain('CVE-2026-4401');

    const input = container!.querySelector('#judge-token') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(input, 'secret-judge-token');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const previewBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Preview PR Impact'),
    )!;
    await act(async () => {
      previewBtn.click();
    });
    expect(container!.textContent).toContain('Hide Impact');

    const approveBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Approve'),
    )!;
    await act(async () => {
      approveBtn.click();
    });
    await flushEffects();
    expect(container!.textContent).toContain('Updated wfr-101 -> approved');

    // Error load state
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Approvals offline'));
    await act(async () => {
      root!.render(<ApprovalsPage />);
    });
    await flushEffects();
  });

  it('exercises ResiliencePage, ProofsPage tamper sim, MemoryPage, and GovernancePage', async () => {
    const stateSnap = loadSnap('state.json');
    const ledgerSnap = loadSnap('ledger.json');
    const memorySnap = loadSnap('memory.json');
    const govSnap = loadSnap('governance.json');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/state')) {
        return new Response(JSON.stringify(stateSnap), { status: 200 });
      }
      if (url.includes('/api/chaos/pull-the-plug')) {
        return new Response(JSON.stringify({ passed: true, stdout: 'SIGKILL PASS', stderr: '' }), {
          status: 200,
        });
      }
      if (url.includes('/api/ledger')) {
        return new Response(JSON.stringify(ledgerSnap), { status: 200 });
      }
      if (url.includes('/api/memory')) {
        return new Response(JSON.stringify(memorySnap), { status: 200 });
      }
      if (url.includes('/api/governance')) {
        return new Response(JSON.stringify(govSnap), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    // ResiliencePage
    await act(async () => {
      root!.render(<ResiliencePage />);
    });
    await flushEffects();
    expect(container!.textContent).toContain('WAL RECOVERY DETERMINISM');
    const traceBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Inspect Last SIGKILL Trace'),
    )!;
    await act(async () => {
      traceBtn.click();
    });
    expect(container!.textContent).toContain('stage_1_runs === 1');

    const chaosTokenInput = container!.querySelector('input[aria-label="Judge Demo Token"]') as HTMLInputElement;
    const setChaosVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setChaosVal.call(chaosTokenInput, 'judge-secret');
      chaosTokenInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const chaosForm = container!.querySelector('form')!;
    await act(async () => {
      chaosForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flushEffects();
    expect(container!.textContent).toContain('SIGKILL PASS');

    // ProofsPage + Tamper Simulation + Reset
    await act(async () => {
      root!.render(<ProofsPage />);
    });
    await flushEffects();
    const tamperBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Simulate 1-Byte Tamper'),
    )!;
    await act(async () => {
      tamperBtn?.click();
    });
    await flushEffects();
    expect(container!.textContent).toContain('TAMPER DETECTED');
    const resetBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reset Ledger View'),
    )!;
    await act(async () => {
      resetBtn?.click();
    });

    // MemoryPage + GovernancePage
    await act(async () => {
      root!.render(<MemoryPage />);
    });
    await flushEffects();
    expect(container!.textContent).toContain('Admitted Procedural Playbooks');

    await act(async () => {
      root!.render(<GovernancePage />);
    });
    await flushEffects();
    expect(container!.textContent).toContain('Default-Deny Agent Capability Matrix');
  });

  it('mounts StoryHome and StoryEngine across animated and reduced-motion paths', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/state')) {
        return new Response(JSON.stringify(loadSnap('state.json')), { status: 200 });
      }
      if (url.includes('/api/judge/verify')) {
        return new Response(
          JSON.stringify({
            sonarGate: { status: 'OK', details: 'conditions=6' },
            receiptCount: 12,
            mlMetrics: { totalPriorityRecords: 387654 },
            telemetry: { totalShiftEvents: 712, logSpanHours: 6.8 },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    await act(async () => {
      root!.render(<StoryHome />);
    });
    await flushEffects();
    expect(container!.querySelector('.story')).toBeTruthy();

    await act(async () => {
      window.dispatchEvent(new Event('pointermove'));
    });

    // Exercise jumpTo under reducedMotion = true
    installBrowserStubs(true);
    let capturedJump: ((idx: number) => void) | null = null;
    await act(async () => {
      root!.render(
        <StoryEngine scenes={SCENES.slice(0, 2)}>
          {(api) => {
            capturedJump = api.jumpTo;
            return <button type="button" onClick={() => api.jumpTo(1)}>Jump</button>;
          }}
        </StoryEngine>,
      );
    });
    await flushEffects();
    expect(capturedJump).toBeTruthy();
    await act(async () => {
      capturedJump?.(1);
    });

    // StoryChrome chapter drawer toggle + jump callback
    const jumpSpy = vi.fn();
    await act(async () => {
      root!.render(
        <StoryChrome
          api={{ progress: 0.4, activeScene: 1, reducedMotion: false, jumpTo: jumpSpy }}
          scenes={SCENES}
        />,
      );
    });
    const chaptersBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Chapters'),
    )!;
    await act(async () => {
      chaptersBtn.click();
    });
    const firstChapter = container!.querySelector('[role="dialog"] button') as HTMLButtonElement;
    await act(async () => {
      firstChapter.click();
    });
    expect(jumpSpy).toHaveBeenCalledWith(0);

    // CommandCenterView live SSE telemetry + ReachabilityPage dual fetch
    const listeners = new Map<string, (ev: MessageEvent) => void>();
    const esInstance = {
      addEventListener: (name: string, fn: (ev: MessageEvent) => void) => {
        listeners.set(name, fn);
      },
      onerror: null as (() => void) | null,
      close: vi.fn(),
    };
    Object.defineProperty(globalThis, 'EventSource', {
      configurable: true,
      value: vi.fn(() => esInstance),
    });

    const stateData = loadSnap('state.json') as { handover: unknown; events: unknown };
    const reachData = loadSnap('reachability.json');
    const metricsData = loadSnap('metrics.json');
    const benchData = loadSnap('benchmark.json');
    const judgeVerifyData = loadSnap('judge-verify.json');
    const govData = loadSnap('governance.json');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/state')) {
        return new Response(JSON.stringify(stateData), { status: 200 });
      }
      if (url.includes('/api/judge/verify')) {
        return new Response(JSON.stringify(judgeVerifyData), { status: 200 });
      }
      if (url.includes('/api/benchmark')) {
        return new Response(JSON.stringify(benchData), { status: 200 });
      }
      if (url.includes('/api/governance')) {
        return new Response(JSON.stringify(govData), { status: 200 });
      }
      if (url.includes('/api/reachability')) {
        return new Response(JSON.stringify(reachData), { status: 200 });
      }
      if (url.includes('/api/metrics/summary')) {
        return new Response(JSON.stringify(metricsData), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    await act(async () => {
      root!.render(<CommandCenterView />);
    });
    await flushEffects();
    await act(async () => {
      listeners.get('telemetry')?.({
        data: JSON.stringify({ handover: stateData.handover, events: stateData.events }),
      } as MessageEvent);
      esInstance.onerror?.();
    });

    await act(async () => {
      root!.render(<ReachabilityPage />);
    });
    await flushEffects();
    expect(container!.textContent).toContain('CycloneDX VEX');

    // Trigger ReachabilityView filter buttons & VEX drawer inspect + download
    const filterReachBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'REACHABLE',
    );
    await act(async () => {
      filterReachBtn?.click();
    });
    const filterUnreachBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'UNREACHABLE',
    );
    await act(async () => {
      filterUnreachBtn?.click();
    });
    const downloadVexBtn = container!.querySelector('button[aria-label^="Download "]') as HTMLButtonElement | null;
    await act(async () => {
      downloadVexBtn?.click();
    });
  });
});
