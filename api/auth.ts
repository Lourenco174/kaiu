import { metric } from '@vercel/functions';
import { checkRateLimit } from './_lib/ratelimit.js';
import {
  assertAndVerifyPin,
  extractLocalDigits,
  formatAngolanPhone,
  generateVirtualCard,
  getAccount,
  getDirectory,
  getInitials,
  getUserGroups,
  hashPin,
  issueSessionToken,
  jsonResponse,
  sanitizeAccountForClient,
  saveAccount,
  upsertDirectoryUser,
  verifySessionToken,
} from './_lib/store.js';

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let actionName = 'unknown';

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    actionName = action || 'unknown';

    // P0 #4: Public phone check NEVER enumerates existence, first name, or pending balance!
    if (action === 'check_phone') {
      const rl = await checkRateLimit({
        request,
        bucket: 'auth_check_phone',
        maxRequests: 10,
        windowMs: 10 * 60 * 1000,
      });
      if (!rl.allowed) {
        metric('kaiu.security.rate_limit', 1, { bucket: 'auth_check_phone' });
        return jsonResponse(
          {
            ok: false,
            message: 'Muitas tentativas seguidas. Aguarda alguns minutos e tenta outra vez.',
          },
          429
        );
      }

      const digits = extractLocalDigits(String(body.phone || ''));
      if (digits.length !== 9 || !digits.startsWith('9')) {
        return jsonResponse(
          {
            ok: false,
            message: 'Escreve um número válido de Angola com 9 dígitos (começa por 9).',
          },
          400
        );
      }

      // Only validates phone format cleanly without leaking account existence, name, or balance.
      return jsonResponse({
        ok: true,
        phone: formatAngolanPhone(digits),
      });
    }

    if (action === 'register') {
      const rl = await checkRateLimit({
        request,
        bucket: 'auth_register',
        maxRequests: 6,
        windowMs: 30 * 60 * 1000,
      });
      if (!rl.allowed) {
        metric('kaiu.security.rate_limit', 1, { bucket: 'auth_register' });
        return jsonResponse(
          {
            ok: false,
            message: 'Muitas tentativas de registo seguidas. Tenta mais tarde.',
          },
          429
        );
      }

      const digits = extractLocalDigits(String(body.phone || ''));
      const name = String(body.name || '').trim();
      const pin = String(body.pin || '').trim();

      if (digits.length !== 9 || !digits.startsWith('9')) {
        return jsonResponse(
          {
            ok: false,
            message: 'Escreve um número válido de Angola com 9 dígitos (começa por 9).',
          },
          400
        );
      }
      if (name.length < 2) {
        return jsonResponse(
          { ok: false, message: 'Escreve o teu nome completo.' },
          400
        );
      }
      if (!/^\d{4}$/.test(pin)) {
        return jsonResponse(
          { ok: false, message: 'Escolhe um PIN com exactamente 4 números.' },
          400
        );
      }

      const [existing, dirCheck] = await Promise.all([
        getAccount(digits),
        getDirectory(),
      ]);
      const alreadyInDir = dirCheck.users.some((u) => u.digits === digits);
      if ((existing && existing.registered) || alreadyInDir) {
        metric('kaiu.auth', 1, { action: 'register', outcome: 'already_exists' });
        return jsonResponse(
          {
            ok: false,
            code: 'ACCOUNT_EXISTS',
            message:
              'Este número já está cadastrado na KAIU. Entra com o teu PIN em vez de criar nova conta.',
          },
          409
        );
      }

      const { salt, hash } = hashPin(pin);
      const phone = formatAngolanPhone(digits);
      const now = new Date().toISOString();

      const account = existing
        ? {
            ...existing,
            name,
            phone,
            registered: true,
            pinSalt: salt,
            pinHash: hash,
            kycTier: 'tier_1' as const,
            failedPinAttempts: 0,
            pinLockedUntil: null,
            processedOfflineIds: existing.processedOfflineIds || [],
            virtualCard: {
              ...existing.virtualCard,
              cardholder: name.toUpperCase().slice(0, 26),
            },
            updatedAt: now,
          }
        : {
            digits,
            phone,
            name,
            registered: true,
            pinSalt: salt,
            pinHash: hash,
            balanceKz: 0,
            offlineBalanceKz: 0,
            kycTier: 'tier_1' as const,
            failedPinAttempts: 0,
            pinLockedUntil: null,
            processedOfflineIds: [],
            cardRevealAudit: [],
            virtualCard: generateVirtualCard(name),
            transactions: [],
            createdAt: now,
            updatedAt: now,
          };

      await saveAccount(account);
      const dir = await upsertDirectoryUser({
        digits,
        phone,
        name,
        initials: getInitials(name),
      });
      const groups = await getUserGroups(digits);
      const token = issueSessionToken(digits);

      metric('kaiu.auth', 1, { action: 'register', outcome: 'success' });

      return jsonResponse({
        ok: true,
        token,
        account: sanitizeAccountForClient(account),
        contacts: dir.users
          .filter((u) => u.digits !== digits)
          .slice(0, 25)
          .map((u) => ({
            id: `u-${u.digits}`,
            name: u.name,
            phone: u.phone,
            note: 'Conta KAIU',
            initials: u.initials,
          })),
        groups,
      });
    }

    if (action === 'login') {
      const rl = await checkRateLimit({
        request,
        bucket: 'auth_login',
        maxRequests: 20,
        windowMs: 15 * 60 * 1000,
      });
      if (!rl.allowed) {
        metric('kaiu.security.rate_limit', 1, { bucket: 'auth_login' });
        return jsonResponse(
          {
            ok: false,
            message: 'Muitas tentativas de entrada neste dispositivo. Aguarda 15 minutos.',
          },
          429
        );
      }

      const digits = extractLocalDigits(String(body.phone || ''));
      const pin = String(body.pin || '').trim();

      if (digits.length !== 9 || !digits.startsWith('9')) {
        return jsonResponse(
          { ok: false, message: 'Escreve um número válido de Angola com 9 dígitos.' },
          400
        );
      }
      if (!/^\d{4}$/.test(pin)) {
        return jsonResponse(
          { ok: false, message: 'Escreve o teu PIN de 4 números.' },
          400
        );
      }

      const account = await getAccount(digits);
      if (!account || !account.registered) {
        metric('kaiu.auth', 1, { action: 'login', outcome: 'invalid' });
        // Neutral error message so login cannot be used to enumerate accounts
        return jsonResponse(
          {
            ok: false,
            message: 'Número ou PIN incorrecto. Verifica os dados ou cria uma nova conta.',
          },
          401
        );
      }

      // P0 #2: Strict 5-attempt lockout with 15-minute cooldown (neutral message prevents enumeration)
      const pinCheck = await assertAndVerifyPin(account, pin, {
        neutralInvalidMessage: true,
      });
      if (!pinCheck.ok) {
        metric('kaiu.auth', 1, {
          action: 'login',
          outcome: pinCheck.locked ? 'locked' : 'invalid_pin',
        });
        return jsonResponse(
          {
            ok: false,
            locked: Boolean(pinCheck.locked),
            retryAfterSeconds: pinCheck.retryAfterSeconds,
            message: pinCheck.message,
          },
          pinCheck.status
        );
      }

      const [dir, groups] = await Promise.all([
        getDirectory(),
        getUserGroups(digits),
      ]);
      const token = issueSessionToken(digits);

      metric('kaiu.auth', 1, { action: 'login', outcome: 'success' });

      return jsonResponse({
        ok: true,
        token,
        account: sanitizeAccountForClient(account),
        contacts: dir.users
          .filter((u) => u.digits !== digits)
          .slice(0, 25)
          .map((u) => ({
            id: `u-${u.digits}`,
            name: u.name,
            phone: u.phone,
            note: 'Conta KAIU',
            initials: u.initials,
          })),
        groups,
      });
    }

    if (action === 'change_pin') {
      const digits = verifySessionToken(request);
      if (!digits) {
        return jsonResponse({ ok: false, message: 'Sessão expirada. Entra outra vez.' }, 401);
      }
      const currentPin = String(body.currentPin || '');
      const newPin = String(body.newPin || '');
      if (!/^\d{4}$/.test(newPin)) {
        return jsonResponse(
          { ok: false, message: 'O novo PIN deve ter 4 números.' },
          400
        );
      }
      const account = await getAccount(digits);
      if (!account) {
        return jsonResponse({ ok: false, message: 'Conta não encontrada.' }, 404);
      }
      const pinCheck = await assertAndVerifyPin(account, currentPin);
      if (!pinCheck.ok) {
        return jsonResponse(
          { ok: false, locked: pinCheck.locked, message: pinCheck.message },
          pinCheck.status
        );
      }
      const { salt, hash } = hashPin(newPin);
      account.pinSalt = salt;
      account.pinHash = hash;
      await saveAccount(account);
      metric('kaiu.auth', 1, { action: 'change_pin', outcome: 'success' });
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, message: 'Pedido inválido.' }, 400);
  } catch (error) {
    console.error('POST /api/auth error:', error);
    metric('kaiu.auth', 1, { action: actionName, outcome: 'error' });
    return jsonResponse(
      { ok: false, message: 'Não foi possível ligar agora. Tenta de novo.' },
      500
    );
  } finally {
    metric('kaiu.auth.duration_ms', performance.now() - startedAt, {
      action: actionName,
    });
  }
}
