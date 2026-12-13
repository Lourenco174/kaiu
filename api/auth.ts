import { metric } from '@vercel/functions';
import {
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
  STATIC_AGENTS,
  STATIC_MERCHANTS,
  upsertDirectoryUser,
  verifyPin,
  verifySessionToken,
} from './_lib/store.js';

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let actionName = 'unknown';

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    actionName = action || 'unknown';

    if (action === 'check_phone') {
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
      const [existing, dir] = await Promise.all([
        getAccount(digits),
        getDirectory(),
      ]);
      const inDirectory = dir.users.find((u) => u.digits === digits);
      if ((existing && existing.registered) || inDirectory) {
        const displayName = existing?.name || inDirectory?.name || '';
        return jsonResponse({
          ok: true,
          exists: true,
          firstName: displayName.split(' ')[0],
          phone: existing?.phone || inDirectory?.phone || formatAngolanPhone(digits),
        });
      }
      return jsonResponse({
        ok: true,
        exists: false,
        hasPendingBalance: Boolean(existing && existing.balanceKz > 0),
        pendingBalanceKz: existing ? existing.balanceKz : 0,
        phone: formatAngolanPhone(digits),
      });
    }

    if (action === 'register') {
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
              'Este número já está cadastrado na KAIU. Não é possível registar duas vezes — entra com o teu PIN.',
          },
          409
        );
      }

      const { salt, hash } = hashPin(pin);
      const phone = formatAngolanPhone(digits);
      const now = new Date().toISOString();

      // If another phone already sent money to this number before signup, preserve that balance & history!
      const account = existing
        ? {
            ...existing,
            name,
            phone,
            registered: true,
            pinSalt: salt,
            pinHash: hash,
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
        agents: STATIC_AGENTS,
        merchants: STATIC_MERCHANTS,
      });
    }

    if (action === 'login') {
      const digits = extractLocalDigits(String(body.phone || ''));
      const pin = String(body.pin || '').trim();

      if (digits.length !== 9) {
        return jsonResponse(
          { ok: false, message: 'Escreve os 9 números do teu telemóvel.' },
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
        metric('kaiu.auth', 1, { action: 'login', outcome: 'not_found' });
        return jsonResponse(
          {
            ok: false,
            code: 'NOT_FOUND',
            message: 'Este número ainda não tem conta KAIU. Cria a tua conta primeiro.',
          },
          404
        );
      }

      if (!verifyPin(pin, account.pinSalt, account.pinHash)) {
        metric('kaiu.auth', 1, { action: 'login', outcome: 'invalid_pin' });
        return jsonResponse(
          { ok: false, message: 'PIN errado. Tenta outra vez.' },
          401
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
        agents: STATIC_AGENTS,
        merchants: STATIC_MERCHANTS,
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
      if (!account || !verifyPin(currentPin, account.pinSalt, account.pinHash)) {
        return jsonResponse({ ok: false, message: 'O PIN actual está errado.' }, 401);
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
