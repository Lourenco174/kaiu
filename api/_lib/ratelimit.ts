import crypto from 'node:crypto';
import { get, put } from '@vercel/blob';

interface RateLimitDoc {
  timestamps: number[];
}

const RL_PREFIX = 'kaiu/v2/rl';

export function getClientIpHash(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for') || '';
  const ip =
    fwd.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'unknown';
  return crypto
    .createHash('sha256')
    .update(`kaiu-rl:${ip}`)
    .digest('hex')
    .slice(0, 24);
}

export async function checkRateLimit(params: {
  request: Request;
  bucket: string;
  keyOverride?: string;
  maxRequests: number;
  windowMs: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const { request, bucket, keyOverride, maxRequests, windowMs } = params;
  const key = keyOverride || getClientIpHash(request);
  const pathname = `${RL_PREFIX}/${bucket}/${key}.json`;
  const now = Date.now();
  const cutoff = now - windowMs;

  let timestamps: number[] = [];
  try {
    const res = await get(pathname, { access: 'private', useCache: false });
    if (res && res.statusCode === 200 && res.stream) {
      const parsed = JSON.parse(await new Response(res.stream).text()) as RateLimitDoc;
      if (Array.isArray(parsed.timestamps)) {
        timestamps = parsed.timestamps.filter((t) => typeof t === 'number' && t > cutoff);
      }
    }
  } catch {
    timestamps = [];
  }

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  timestamps.push(now);
  try {
    await put(pathname, JSON.stringify({ timestamps }), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  } catch (err) {
    console.error('Rate limit write warning:', err);
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - timestamps.length),
    retryAfterSeconds: 0,
  };
}
