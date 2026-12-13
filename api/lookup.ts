import { metric } from '@vercel/functions';
import { checkRateLimit } from './_lib/ratelimit.js';
import {
  extractLocalDigits,
  formatAngolanPhone,
  getAccount,
  jsonResponse,
  verifySessionToken,
} from './_lib/store.js';

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now();
  try {
    // P0 #4: Recipient name resolution ONLY inside authenticated + rate-limited lookup
    const callerDigits = verifySessionToken(request);
    if (!callerDigits) {
      return jsonResponse({ ok: false, message: 'Entra na tua conta primeiro.' }, 401);
    }

    const rl = await checkRateLimit({
      request,
      bucket: 'auth_lookup',
      keyOverride: `usr_${callerDigits}`,
      maxRequests: 30,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      metric('kaiu.security.rate_limit', 1, { bucket: 'auth_lookup' });
      return jsonResponse(
        { ok: false, message: 'Muitas consultas seguidas. Aguarda alguns minutos.' },
        429
      );
    }

    const url = new URL(request.url);
    const digits = extractLocalDigits(url.searchParams.get('phone') || '');
    if (digits.length !== 9 || !digits.startsWith('9')) {
      return jsonResponse(
        { ok: false, message: 'Escreve os 9 números do telemóvel (começa por 9).' },
        400
      );
    }

    if (digits === callerDigits) {
      return jsonResponse(
        { ok: false, message: 'Não podes enviar dinheiro para o teu próprio número.' },
        400
      );
    }

    const recipient = await getAccount(digits);
    metric('kaiu.lookup', 1, {
      outcome: recipient && recipient.registered ? 'found' : 'unregistered',
    });

    if (recipient && recipient.registered) {
      return jsonResponse({
        ok: true,
        registered: true,
        name: recipient.name,
        phone: recipient.phone,
        digits: recipient.digits,
      });
    }

    return jsonResponse({
      ok: true,
      registered: false,
      name: formatAngolanPhone(digits),
      phone: formatAngolanPhone(digits),
      digits,
    });
  } catch (error) {
    console.error('GET /api/lookup error:', error);
    metric('kaiu.lookup', 1, { outcome: 'error' });
    return jsonResponse(
      { ok: false, message: 'Não foi possível verificar o número agora.' },
      500
    );
  } finally {
    metric('kaiu.lookup.duration_ms', performance.now() - startedAt);
  }
}
