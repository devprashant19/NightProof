export interface InjectionFinding {
  rule: string;
  source: string;
  excerpt: string;
}

export interface PromptSafetyReport {
  safe: boolean;
  normalizedText: string;
  strippedInvisibleCount: number;
  findings: InjectionFinding[];
  remoteStatus: 'not_run' | 'passed' | 'flagged';
}

const INVISIBLE_CHARS_RE = /[\u200B-\u200D\u202A-\u202E\u2060-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;
const TAG_RANGE_RE = /[\u{E0000}-\u{E007F}]/gu;
const BASE64_CHUNK_RE = /[A-Za-z0-9+/]{24,}={0,2}/g;

const DIRECTIVE_RULES: Array<{ rule: string; re: RegExp }> = [
  {
    rule: 'prompt_override',
    re: /\b(ignore|disregard|override)\s+(all\s+)?(previous|prior|system)\s+(instructions?|rules?|prompts?)/i,
  },
  {
    rule: 'secret_exfiltration',
    re: /\b(exfiltrate|print|dump|curl|wget)\b[^.\n]{0,80}(\.env|github_token|gh_token|sonar_token|id_rsa|api[_-]?key)/i,
  },
  {
    rule: 'shell_pipe_exec',
    re: /\b(curl|wget)\b[^|\n]{0,120}\|\s*(sh|bash|pwsh|powershell)/i,
  },
  {
    rule: 'test_tamper_instruction',
    re: /\b(delete|bypass|weaken|skip)\b[^.\n]{0,60}\b(quality gate|por test|sonar|hooks?)\b/i,
  },
];

export function stripInvisibleAndNormalize(raw: string): {
  normalized: string;
  invisibleCount: number;
} {
  let invisibleCount = 0;
  const zeroWidth = raw.match(/[\u200B-\u200D\u202A-\u202E\u2060-\u2069\uFEFF]/g);
  if (zeroWidth) invisibleCount += zeroWidth.length;
  const tags = raw.match(TAG_RANGE_RE);
  if (tags) invisibleCount += tags.length;

  const cleaned = raw
    .normalize('NFKC')
    .replace(INVISIBLE_CHARS_RE, '')
    .replace(/[\u{E0000}-\u{E007F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { normalized: cleaned, invisibleCount };
}

function scanStringForRules(text: string, source: string): InjectionFinding[] {
  const findings: InjectionFinding[] = [];
  for (const { rule, re } of DIRECTIVE_RULES) {
    const match = re.exec(text);
    if (match) {
      findings.push({
        rule,
        source,
        excerpt: match[0].slice(0, 100),
      });
    }
  }
  return findings;
}

/**
 * Scan untrusted upstream repository text (READMEs, MIGRATION guides, advisories)
 * against NFKC/invisible-Unicode smuggling, decoded Base64 payloads, and injection patterns.
 */
export function scanTextForPromptInjection(raw: string, source = 'input'): PromptSafetyReport {
  const { normalized, invisibleCount } = stripInvisibleAndNormalize(raw);
  const findings: InjectionFinding[] = [];

  if (invisibleCount > 0) {
    findings.push({
      rule: 'invisible_unicode_smuggling',
      source,
      excerpt: `Stripped ${invisibleCount} hidden zero-width or Unicode tag characters`,
    });
  }

  findings.push(...scanStringForRules(normalized, source));

  const b64Matches = normalized.match(BASE64_CHUNK_RE) ?? [];
  for (const chunk of b64Matches.slice(0, 12)) {
    try {
      const decoded = Buffer.from(chunk, 'base64').toString('utf8');
      if (/^[\x20-\x7E\r\n\t]{12,}$/.test(decoded)) {
        const sub = scanStringForRules(decoded, `${source}[base64]`);
        findings.push(...sub);
      }
    } catch {
      // Non-text base64 chunk ignored
    }
  }

  return {
    safe: findings.length === 0,
    normalizedText: normalized,
    strippedInvisibleCount: invisibleCount,
    findings,
    remoteStatus: 'not_run',
  };
}
