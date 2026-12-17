export interface WorkerTaskOutcome<T> {
  index: number;
  ok: boolean;
  value?: T;
  error?: string;
  durationMs: number;
}

/**
 * Bounded async concurrency pool for horizontally scalable target scanning and
 * batch CVE verification with deterministic output indexing and failure isolation.
 */
export async function runWithConcurrencyPool<TInput, TOutput>(
  items: ReadonlyArray<TInput>,
  concurrency: number,
  worker: (item: TInput, index: number) => Promise<TOutput>,
): Promise<WorkerTaskOutcome<TOutput>[]> {
  const limit = Math.max(1, Math.floor(concurrency));
  const outcomes: WorkerTaskOutcome<TOutput>[] = new Array(items.length);
  let cursor = 0;

  async function runSlot(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (item === undefined) continue;
      const startedAt = Date.now();
      try {
        const value = await worker(item, idx);
        outcomes[idx] = {
          index: idx,
          ok: true,
          value,
          durationMs: Date.now() - startedAt,
        };
      } catch (err) {
        outcomes[idx] = {
          index: idx,
          ok: false,
          error: (err as Error).message,
          durationMs: Date.now() - startedAt,
        };
      }
    }
  }

  const slotCount = Math.min(limit, Math.max(1, items.length));
  await Promise.all(Array.from({ length: slotCount }, () => runSlot()));
  return outcomes;
}
