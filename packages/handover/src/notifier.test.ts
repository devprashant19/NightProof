import { describe, expect, it } from 'vitest';
import { sendMorningHandoverDigest, type NightWatchHandover } from './index.js';

describe('sendMorningHandoverDigest', () => {
  it('skips network gracefully when Slack and Discord webhooks are unset', async () => {
    const prevSlack = process.env.SLACK_WEBHOOK_URL;
    const prevDiscord = process.env.DISCORD_WEBHOOK_URL;
    delete process.env.SLACK_WEBHOOK_URL;
    delete process.env.DISCORD_WEBHOOK_URL;

    try {
      const handover: NightWatchHandover = {
        generatedAt: new Date().toISOString(),
        shift: null,
        funnel: {
          totalAlerts: 10,
          unreachableSilenced: 8,
          reachableOrEscalated: 2,
          draftPrsReady: 2,
          quarantinedCount: 0,
        },
        greenPrs: [],
        hallOfShame: [],
        vortexBlockedCount: 0,
        receiptCount: 4,
      };
      const res = await sendMorningHandoverDigest(handover);
      expect(res.channel).toBe('none');
      expect(res.sent).toBe(false);
    } finally {
      if (prevSlack) process.env.SLACK_WEBHOOK_URL = prevSlack;
      if (prevDiscord) process.env.DISCORD_WEBHOOK_URL = prevDiscord;
    }
  });
});
