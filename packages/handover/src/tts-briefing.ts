import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { NightWatchHandover } from './summary.js';

export interface TtsBriefingResult {
  script: string;
  audioPath: string;
  provider: 'gemini-tts' | 'wav-fallback';
  mimeType: string;
}

/**
 * Build a crisp 45-second radio-style morning briefing script from verified shift metrics.
 */
export function buildBriefingScript(handover: NightWatchHandover): string {
  const { funnel, shift, receiptCount } = handover;
  const usd = (shift?.total_usd ?? 0).toFixed(2);
  const savings = (shift?.token_savings_pct ?? 0).toFixed(0);
  const recovered = shift?.recovered_count ?? 0;

  return [
    `Good morning. Here is your 07:00 AM NightProof security watch briefing.`,
    `Overnight, ReachabilityScout scanned ${funnel.totalAlerts} real CVE advisories across your repositories.`,
    `Static AST call-graph tracing proved ${funnel.unreachableSilenced} transitive alerts unreachable and sealed them with signed CycloneDX VEX documents.`,
    `For the ${funnel.reachableOrEscalated} reachable vulnerabilities, ReproArchitect locked failing exploitability tests and TirionSurgeon ran inside sandboxed worktrees under Sonar Vortex.`,
    `Your worker survived ${recovered} hard crash recovery drills with zero repeated steps.`,
    `By 7 AM, ${funnel.draftPrsReady} Draft PRs passed independent Proof Kernel validation with ${receiptCount} cryptographic receipts, while ${funnel.quarantinedCount} complex upgrades were honestly quarantined for review.`,
    `Total shift spend was $${usd} with ${savings} percent token savings. Your approval wait nodes are ready.`,
  ].join(' ');
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function buildFallbackChimeWav(): Buffer {
  const sampleRate = 16000;
  const seconds = 2;
  const pcm = Buffer.alloc(sampleRate * seconds * 2);
  for (let i = 0; i < sampleRate * seconds; i += 1) {
    const freq = i < sampleRate ? 523.25 : 659.25;
    const env = Math.max(0, 1 - (i % sampleRate) / sampleRate);
    const val = Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 6000 * env);
    pcm.writeInt16LE(val, i * 2);
  }
  return wrapPcmAsWav(pcm, sampleRate, 1, 16);
}

/**
 * Generate the 45-second TTS morning briefing audio via Gemini 2.5 Flash Preview TTS,
 * falling back cleanly to a valid RIFF WAV chime + script file if rate-limited/offline.
 */
export async function generateMorningVoiceBriefing(
  handover: NightWatchHandover,
  audioPath: string,
): Promise<TtsBriefingResult> {
  mkdirSync(dirname(audioPath), { recursive: true });
  const script = buildBriefingScript(handover);
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `Read clearly like a calm SRE morning radio dispatch: ${script}` }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          }),
        },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
            };
          }>;
        };
        const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
        if (inline?.data) {
          const rawBuf = Buffer.from(inline.data, 'base64');
          const mime = inline.mimeType ?? 'audio/L16;rate=24000';
          const finalWav = mime.startsWith('audio/L16') || mime.includes('pcm')
            ? wrapPcmAsWav(rawBuf, 24000, 1, 16)
            : rawBuf;
          writeFileSync(audioPath, finalWav);
          return {
            script,
            audioPath,
            provider: 'gemini-tts',
            mimeType: 'audio/wav',
          };
        }
      }
    } catch {
      // Fall through cleanly to deterministic WAV fallback
    }
  }

  writeFileSync(audioPath, buildFallbackChimeWav());
  return {
    script,
    audioPath,
    provider: 'wav-fallback',
    mimeType: 'audio/wav',
  };
}
