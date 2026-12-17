import { existsSync, readFileSync } from 'node:fs';
import {
  InMemoryAgentMailboxStore,
  applyAgentMailboxClaimTakeover,
  createAgentMailboxDelivery,
  createAgentMailboxSession,
  type AgentMailboxDelivery,
  type AgentMailboxSession,
} from '@future-agi/omega-core';
import { atomicWriteJsonSync } from '@nightproof/core';

export interface MailboxDispatchOrder {
  jobId: string;
  repo: string;
  cveId: string;
  packageName: string;
  workerId: string;
}

/**
 * Durable Agent Mailbox with time-bounded claim leases, heartbeats,
 * and crashed-worker lease takeover backed by @future-agi/omega-core.
 */
export class NightProofMailbox {
  private readonly store = new InMemoryAgentMailboxStore();
  private session: AgentMailboxSession | null = null;

  constructor(private readonly snapshotPath: string) {}

  async init(shiftId: string): Promise<AgentMailboxSession> {
    if (existsSync(this.snapshotPath)) {
      const snap = JSON.parse(readFileSync(this.snapshotPath, 'utf8')) as {
        session: AgentMailboxSession;
        deliveries: AgentMailboxDelivery[];
      };
      this.session = snap.session;
      await this.store.saveSession(snap.session);
      for (const d of snap.deliveries) {
        await this.store.appendDelivery(d);
      }
      return snap.session;
    }

    const session = createAgentMailboxSession({
      id: `mbox-${shiftId}`,
      objective: `NightProof shift ${shiftId} CVE repair coordination`,
      participants: [
        { endpoint: { kind: 'agent', id: 'shift-commander' }, role: 'main', required: true },
        { endpoint: { kind: 'agent', id: 'tirion-surgeon' }, role: 'worker', required: true },
        { endpoint: { kind: 'agent', id: 'gatekeeper-verifier' }, role: 'reviewer', required: true },
      ],
      policy: {
        requireAcknowledgement: true,
        defaultClaimLeaseMs: 120_000,
        maxDeliveryAttempts: 3,
      },
    });
    this.session = session;
    await this.store.saveSession(session);
    await this.persist();
    return session;
  }

  private async persist(): Promise<void> {
    if (!this.session) return;
    const deliveries = await this.store.listDeliveries({ sessionId: this.session.id });
    atomicWriteJsonSync(this.snapshotPath, {
      session: this.session,
      deliveries,
    });
  }

  async enqueueRepairOrder(order: MailboxDispatchOrder): Promise<AgentMailboxDelivery> {
    if (!this.session) {
      throw new Error('Mailbox session not initialized');
    }
    const existing = await this.store.listDeliveries({ sessionId: this.session.id });
    const activeForJob = existing.find(
      (d) =>
        (d.message.metadata as Record<string, unknown> | undefined)?.jobId === order.jobId &&
        (d.status === 'claimed' || d.status === 'queued'),
    );
    if (activeForJob) {
      return activeForJob;
    }

    const seq = existing.length + 1;
    const delivery = createAgentMailboxDelivery({
      id: `del-${order.jobId}-${seq}`,
      sessionId: this.session.id,
      sequence: seq,
      requiresAck: true,
      claimedBy: { kind: 'agent', id: order.workerId },
      claimedAt: new Date().toISOString(),
      claimExpiresAt: new Date(Date.now() + 120_000).toISOString(),
      status: 'claimed',
      message: {
        intent: 'request',
        from: { kind: 'agent', id: 'shift-commander' },
        to: { kind: 'agent', id: order.workerId },
        content: `Repair ${order.cveId} (${order.packageName}) in ${order.repo}`,
        metadata: {
          jobId: order.jobId,
          repo: order.repo,
          cveId: order.cveId,
        },
      },
    });
    const saved = await this.store.appendDelivery(delivery);
    await this.persist();
    return saved;
  }

  async acknowledgeRepair(deliveryId: string, workerId: string, summary: string): Promise<void> {
    const existing = await this.store.getDelivery(deliveryId);
    if (!existing) return;
    const claimantId = existing.claimedBy?.id;
    const needsTakeover = Boolean(claimantId && claimantId !== workerId);
    await this.store.acknowledgeDelivery(
      deliveryId,
      {
        status: 'handled',
        by: { kind: 'agent', id: workerId },
        summary,
      },
      needsTakeover ? { takeover: { reason: 'recovered-lease-handoff' } } : undefined,
    );
    await this.persist();
  }

  /**
   * Extend an active claimed mailbox lease during long-running Tirion surgeries.
   */
  async renewLease(
    deliveryId: string,
    workerId: string,
    extensionMs = 120_000,
  ): Promise<AgentMailboxDelivery | null> {
    if (!this.session) return null;
    const all = await this.store.listDeliveries({ sessionId: this.session.id });
    const existing = all.find((d) => d.id === deliveryId);
    if (!existing || existing.status !== 'claimed' || existing.claimedBy?.id !== workerId) {
      return null;
    }
    const renewed: AgentMailboxDelivery = {
      ...existing,
      claimExpiresAt: new Date(Date.now() + extensionMs).toISOString(),
    };
    const nextList = all.map((d) => (d.id === deliveryId ? renewed : d));
    atomicWriteJsonSync(this.snapshotPath, {
      session: this.session,
      deliveries: nextList,
    });
    return renewed;
  }

  /**
   * Sweep expired or crashed worker leases after SIGKILL and reclaim them for retry.
   */
  async reclaimCrashedLeases(newOwnerId: string): Promise<number> {
    if (!this.session) return 0;
    const deliveries = await this.store.listDeliveries({ sessionId: this.session.id });
    let reclaimed = 0;
    const nowIso = new Date().toISOString();

    for (const d of deliveries) {
      if (d.status !== 'claimed') continue;
      const expired = !d.claimExpiresAt || Date.parse(d.claimExpiresAt) <= Date.now();
      if (expired || d.claimedBy?.id !== newOwnerId) {
        const takenOver = applyAgentMailboxClaimTakeover(
          d,
          {
            status: 'handled',
            by: { kind: 'agent', id: newOwnerId },
            at: nowIso,
            summary: 'Reclaimed expired/crashed worker lease after SIGKILL',
          },
          { reason: 'crashed-worker-lease-recovery', at: nowIso },
        );
        // Persist updated delivery snapshot for crash recovery
        const all = await this.store.listDeliveries({ sessionId: this.session.id });
        const nextList = all.map((x) => (x.id === d.id ? takenOver : x));
        atomicWriteJsonSync(this.snapshotPath, {
          session: this.session,
          deliveries: nextList,
        });
        reclaimed += 1;
      }
    }

    return reclaimed;
  }
}
