import type { NightWatchHandover } from './summary.js';

export interface WebhookNotifyResult {
  channel: 'slack' | 'discord' | 'none';
  sent: boolean;
  statusCode: number | null;
  detail: string;
}

/**
 * Dispatch formatted 07:00 AM Night Watch Handover to Slack or Discord when configured.
 */
export async function sendMorningHandoverDigest(
  handover: NightWatchHandover,
): Promise<WebhookNotifyResult> {
  const slackUrl = process.env.SLACK_WEBHOOK_URL;
  const discordUrl = process.env.DISCORD_WEBHOOK_URL;

  const text = [
    `*NightProof 07:00 AM Handover*`,
    `Alerts: ${handover.funnel.totalAlerts} | VEX Silenced: ${handover.funnel.unreachableSilenced} | Reachable: ${handover.funnel.reachableOrEscalated}`,
    `Ready Draft PRs: ${handover.funnel.draftPrsReady} | Honest Hall of Shame: ${handover.funnel.quarantinedCount}`,
    `Proof Receipts: ${handover.receiptCount} | Spend: $${(handover.shift?.total_usd ?? 0).toFixed(3)}`,
  ].join('\n');

  if (slackUrl) {
    const res = await fetch(slackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return {
      channel: 'slack',
      sent: res.ok,
      statusCode: res.status,
      detail: res.ok ? 'Slack digest delivered' : `Slack HTTP ${res.status}`,
    };
  }

  if (discordUrl) {
    const res = await fetch(discordUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: text }),
    });
    return {
      channel: 'discord',
      sent: res.ok,
      statusCode: res.status,
      detail: res.ok ? 'Discord digest delivered' : `Discord HTTP ${res.status}`,
    };
  }

  return {
    channel: 'none',
    sent: false,
    statusCode: null,
    detail: 'No SLACK_WEBHOOK_URL or DISCORD_WEBHOOK_URL configured; saved locally only.',
  };
}
