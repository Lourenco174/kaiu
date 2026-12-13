import { metric } from '@vercel/functions';
import { checkRateLimit } from './_lib/ratelimit.js';
import { getReceipt, jsonResponse } from './_lib/store.js';

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now();
  try {
    const rl = await checkRateLimit({
      request,
      bucket: 'verify_receipt',
      maxRequests: 25,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return jsonResponse(
        {
          ok: false,
          message: 'Muitas verificações seguidas. Aguarda alguns minutos e tenta outra vez.',
        },
        429
      );
    }

    const url = new URL(request.url);
    const code = (url.searchParams.get('code') || '').trim().toUpperCase();
    if (!/^KAIU-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
      return jsonResponse(
        {
          ok: true,
          valid: false,
          message: 'Formato de código inválido. Usa o formato KAIU-XXXX-XXXX.',
        },
        200
      );
    }

    const receipt = await getReceipt(code);
    if (!receipt) {
      metric('kaiu.verify_receipt', 1, { outcome: 'not_found' });
      return jsonResponse({
        ok: true,
        valid: false,
        message: 'Código não encontrado. Cuidado com comprovativos falsos.',
      });
    }

    metric('kaiu.verify_receipt', 1, { outcome: 'verified' });
    return jsonResponse({
      ok: true,
      valid: true,
      receipt,
    });
  } catch (error) {
    console.error('GET /api/verify error:', error);
    metric('kaiu.verify_receipt', 1, { outcome: 'error' });
    return jsonResponse(
      { ok: false, message: 'Não foi possível verificar o comprovativo agora.' },
      500
    );
  } finally {
    metric('kaiu.verify_receipt.duration_ms', performance.now() - startedAt);
  }
}
