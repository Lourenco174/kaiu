import { metric } from '@vercel/functions';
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
    const callerDigits = verifySessionToken(request);
    if (!callerDigits) {
      return jsonResponse({ ok: false, message: 'Entra na tua conta primeiro.' }, 401);
    }

    const url = new URL(request.url);
    const digits = extractLocalDigits(url.searchParams.get('phone') || '');
    if (digits.length !== 9) {
      return jsonResponse(
        { ok: false, message: 'Escreve os 9 números do telemóvel.' },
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
      name: `Novo utilizador (${formatAngolanPhone(digits)})`,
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
