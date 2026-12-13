const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
]);

export function normalizeInputUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  if (!/\s/.test(trimmed) && trimmed.includes('.')) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function validatePublicHttpUrl(rawUrl: string): {
  valid: boolean;
  url?: URL;
  error?: string;
} {
  const normalized = normalizeInputUrl(rawUrl);
  if (!normalized) {
    return { valid: false, error: 'URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { valid: false, error: 'Invalid URL format. Example: https://en.wikipedia.org/wiki/AI' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// URLs are allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return { valid: false, error: 'Private or local hostnames are blocked.' };
  }

  const cleanHost = host.replace(/^\[|\]$/g, '');
  if (
    cleanHost === '::1' ||
    cleanHost === '::' ||
    cleanHost.startsWith('fc') ||
    cleanHost.startsWith('fd') ||
    cleanHost.startsWith('fe80:') ||
    cleanHost.startsWith('::ffff:127.') ||
    cleanHost.startsWith('::ffff:10.') ||
    cleanHost.startsWith('::ffff:192.168.')
  ) {
    return { valid: false, error: 'Private IPv6 addresses are blocked.' };
  }

  if (PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(cleanHost))) {
    return { valid: false, error: 'Private IPv4 addresses are blocked.' };
  }

  return { valid: true, url: parsed };
}
