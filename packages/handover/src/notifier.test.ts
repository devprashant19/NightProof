import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { sendMorningHandoverDigest, type NightWatchHandover } from './index.js';

function makeHandover(): NightWatchHandover {
  return {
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
}

describe('sendMorningHandoverDigest', () => {
  it('skips network gracefully when Slack and Discord webhooks are unset', async () => {
    const prevSlack = process.env.SLACK_WEBHOOK_URL;
    const prevDiscord = process.env.DISCORD_WEBHOOK_URL;
    delete process.env.SLACK_WEBHOOK_URL;
    delete process.env.DISCORD_WEBHOOK_URL;

    try {
      const res = await sendMorningHandoverDigest(makeHandover());
      expect(res.channel).toBe('none');
      expect(res.sent).toBe(false);
    } finally {
      if (prevSlack) process.env.SLACK_WEBHOOK_URL = prevSlack;
      if (prevDiscord) process.env.DISCORD_WEBHOOK_URL = prevDiscord;
    }
  });

  it('delivers digests to configured Slack or Discord webhooks and reports HTTP status', async () => {
    const prevSlack = process.env.SLACK_WEBHOOK_URL;
    const prevDiscord = process.env.DISCORD_WEBHOOK_URL;
    let nextStatus = 200;
    const payloads: string[] = [];

    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => {
        body += String(c);
      });
      req.on('end', () => {
        payloads.push(body);
        res.statusCode = nextStatus;
        res.end('ok');
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    const url = `http://127.0.0.1:${addr.port}/hook`;

    try {
      process.env.SLACK_WEBHOOK_URL = url;
      delete process.env.DISCORD_WEBHOOK_URL;
      const slackOk = await sendMorningHandoverDigest(makeHandover());
      expect(slackOk.channel).toBe('slack');
      expect(slackOk.sent).toBe(true);
      expect(slackOk.statusCode).toBe(200);

      delete process.env.SLACK_WEBHOOK_URL;
      process.env.DISCORD_WEBHOOK_URL = url;
      nextStatus = 500;
      const discordErr = await sendMorningHandoverDigest(makeHandover());
      expect(discordErr.channel).toBe('discord');
      expect(discordErr.sent).toBe(false);
      expect(discordErr.statusCode).toBe(500);
      expect(payloads).toHaveLength(2);
    } finally {
      if (prevSlack) process.env.SLACK_WEBHOOK_URL = prevSlack;
      else delete process.env.SLACK_WEBHOOK_URL;
      if (prevDiscord) process.env.DISCORD_WEBHOOK_URL = prevDiscord;
      else delete process.env.DISCORD_WEBHOOK_URL;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
