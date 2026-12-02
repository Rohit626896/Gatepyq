const patterns = [
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{20,}\b/g],
  ['Hardcoded Supabase publishable key', /\bsb_publishable_[A-Za-z0-9_-]{20,}\b/g],
  ['GitHub access token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
  ['AWS access key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['OpenAI API key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}\b/g],
  ['Google API key', /\bAIza[A-Za-z0-9_-]{30,}\b/g],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/g],
  ['Stripe secret key', /\bsk_live_[A-Za-z0-9]{20,}\b/g],
  ['Private key', /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g],
  ['JWT credential', /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\b/g],
  ['Database URL with a password', /(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^:\s/"']+:([^@\s/"']+)@/g],
  ['Assigned server credential', /\b(?:NEXT_PUBLIC_)?(?:SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|AWS_SECRET_ACCESS_KEY|GITHUB_TOKEN|GH_TOKEN|OPENAI_API_KEY|DATABASE_URL|DB_PASSWORD|PGPASSWORD)[ \t]*[:=][ \t]*["']?([^\s"',;]{16,})/g],
];

const placeholder = /^(?:fixture(?:[_-].*)?|test(?:[_-].*)?|example(?:[_-].*)?|your[_-].*|placeholder|password|changeme|\[.*\]|<.*>|process\.env\..*|env\..*|config\..*)$/i;

/** @param {string} filename */
export function isPrivateRepositoryPath(filename) {
  const name = filename.replaceAll('\\', '/');
  const parts = name.split('/');
  const basename = parts.at(-1) || '';
  if (basename !== '.env.example' && (basename.startsWith('.env') || /\.env(?:\.|$)/i.test(basename))) return true;
  if (parts.some(part => ['.aws', '.ssh', '.openai', '.codex', '.agents', '.agent', '.gemini', '.tools', '.local-only', 'secrets', 'credentials'].includes(part))) return true;
  if (/^(?:content\/(?:publication|sources|originals)|backups|exports|supabase\/(?:\.temp|\.branches)|node_modules|\.next|out|dist|coverage)(?:\/|$)/.test(name)) return true;
  return /(?:\.(?:pem|key|p12|pfx|dump|backup|sqlite3?|db|zip|tar|tar\.gz|tgz|7z|bak|orig)$|(?:^|\/)(?:id_rsa|id_ed25519)|service-account.*\.json$)/i.test(name);
}

/** Returns rule names and line numbers only; matched credentials are never returned.
 * @param {string} text
 */
export function credentialFindings(text) {
  /** @type {{rule: string; line: number}[]} */
  const findings = [];
  for (const [rule, expression] of patterns) {
    const regex = new RegExp(expression.source, expression.flags);
    for (const match of text.matchAll(regex)) {
      if (match[1] && placeholder.test(match[1])) continue;
      findings.push({rule: String(rule), line: text.slice(0, match.index).split('\n').length});
    }
  }
  return findings;
}
