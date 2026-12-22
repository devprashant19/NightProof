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
  const { funnel, shift } = handover;
  return [
    'Good morning. Here is your NightProof review queue.',
    `Across ${funnel.totalAlerts} recorded alerts, ${funnel.unreachableSilenced} were classified as unreachable and ${funnel.reachableOrEscalated} were reachable or escalated.`,
    `There are ${funnel.draftPrsReady} draft review jobs and ${funnel.quarantinedCount} quarantines.`,
    shift ? `Shift ${shift.shift_id} recorded ${shift.recovered_count} recoveries and ${shift.total_usd.toFixed(6)} in spend.` : 'Shift cost is unavailable.',
    funnel.quarantinedCount ? 'Inspect blocked jobs before retrying.' : '',
    funnel.draftPrsReady ? 'Review the receipts and check each change before approving.' : '',
  ].filter(Boolean).join(' ');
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
