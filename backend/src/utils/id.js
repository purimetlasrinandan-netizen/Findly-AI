import crypto from 'node:crypto';

export function makeId(prefix) {
  const short = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${short}`;
}

export function safeJsonParse(str, fallback = null) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}
