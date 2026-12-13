import { metric } from '@vercel/functions';
import {
  extractLocalDigits,
  formatAngolanPhone,
  generatePickupCode,
  generateVirtualCard,
  getAccount,
  getDirectory,
  getUserGroups,
  jsonResponse,
  sanitizeAccountForClient,
  saveAccount,
  STATIC_AGENTS,
  STATIC_MERCHANTS,
  StoredTransaction,
  verifyPin,
  verifySessionToken,
} from './_lib/store.js';

async function buildWalletPayload(digits: string) {
  const [account, dir, groups] = await Promise.all([
    getAccount(digits),
    getDirectory(),
    getUserGroups(digits),
  ]);
  if (!account) return null;

  return {
    ok: true,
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
  };
}

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now();
  try {
    const digits = verifySessionToken(request);
    if (!digits) {
      return jsonResponse({ ok: false, message: 'Sessão expirada. Entra outra vez.' }, 401);
    }

    const payload = await buildWalletPayload(digits);
    if (!payload) {
      return jsonResponse({ ok: false, message: 'Conta não encontrada.' }, 404);
    }

    metric('kaiu.wallet.sync', 1, { outcome: 'success' });
    return jsonResponse(payload);
  } catch (error) {
    console.error('GET /api/wallet error:', error);
    metric('kaiu.wallet.sync', 1, { outcome: 'error' });
    return jsonResponse(
      { ok: false, message: 'Não foi possível actualizar o saldo agora.' },
      500
    );
  } finally {
    metric('kaiu.wallet.sync.duration_ms', performance.now() - startedAt);
  }
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let actionName = 'unknown';

  try {
    const digits = verifySessionToken(request);
    if (!digits) {
      return jsonResponse({ ok: false, message: 'Sessão expirada. Entra outra vez.' }, 401);
    }

    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    actionName = action || 'unknown';

    const account = await getAccount(digits);
    if (!account) {
      return jsonResponse({ ok: false, message: 'Conta não encontrada.' }, 404);
    }

    // 1. Transfer between phones (creates pending balance if recipient hasn't registered yet!)
    if (action === 'transfer') {
      const pin = String(body.pin || '');
      if (!verifyPin(pin, account.pinSalt, account.pinHash)) {
        return jsonResponse({ ok: false, message: 'PIN errado. Tenta outra vez.' }, 401);
      }

      const recipientDigits = extractLocalDigits(String(body.recipientPhone || ''));
      const amountKz = Math.round(Number(body.amountKz) || 0);
      const useOfflinePocket = Boolean(body.useOfflinePocket);
      const viaUssd = Boolean(body.viaUssd);
      const note = String(body.note || '').trim().slice(0, 80);

      if (recipientDigits.length !== 9) {
        return jsonResponse(
          { ok: false, message: 'Número de destinatário inválido.' },
          400
        );
      }
      if (recipientDigits === digits) {
        return jsonResponse(
          { ok: false, message: 'Não podes enviar para o teu próprio número.' },
          400
        );
      }
      if (amountKz < 100) {
        return jsonResponse(
          { ok: false, message: 'O valor mínimo para enviar é 100 Kz.' },
          400
        );
      }

      const available = useOfflinePocket
        ? account.offlineBalanceKz
        : account.balanceKz;

      if (amountKz > available) {
        return jsonResponse(
          {
            ok: false,
            message: useOfflinePocket
              ? 'O Bolso Offline não chega para este envio.'
              : 'O saldo principal não chega para este envio.',
          },
          400
        );
      }

      const now = new Date().toISOString();
      const recipientPhone = formatAngolanPhone(recipientDigits);
      let recipientAccount = await getAccount(recipientDigits);
      const recipientDisplayName =
        recipientAccount && recipientAccount.registered
          ? recipientAccount.name
          : String(body.recipientName || recipientPhone);

      // Debit sender
      if (useOfflinePocket) {
        account.offlineBalanceKz -= amountKz;
      } else {
        account.balanceKz -= amountKz;
      }

      const senderTx: StoredTransaction = {
        id: `tx-${Date.now()}-out`,
        type: 'send',
        title: recipientDisplayName,
        subtitle: viaUssd
          ? `Envio via USSD *404# • ${recipientPhone}`
          : note || recipientPhone,
        amountKz: -amountKz,
        createdAt: now,
        isOffline: useOfflinePocket || viaUssd,
        viaUssd,
        source: useOfflinePocket ? 'offline_pocket' : 'principal',
      };
      account.transactions = [senderTx, ...account.transactions].slice(0, 120);

      // Credit recipient (or create claimable pending account)
      if (!recipientAccount) {
        recipientAccount = {
          digits: recipientDigits,
          phone: recipientPhone,
          name: recipientPhone,
          registered: false,
          pinSalt: '',
          pinHash: '',
          balanceKz: 0,
          offlineBalanceKz: 0,
          virtualCard: generateVirtualCard(recipientPhone),
          transactions: [],
          createdAt: now,
          updatedAt: now,
        };
      }

      recipientAccount.balanceKz += amountKz;
      const receiverTx: StoredTransaction = {
        id: `tx-${Date.now()}-in`,
        type: 'receive',
        title: account.name,
        subtitle: note || `Recebido de ${account.phone}`,
        amountKz,
        createdAt: now,
        isOffline: false,
        source: 'principal',
      };
      recipientAccount.transactions = [
        receiverTx,
        ...recipientAccount.transactions,
      ].slice(0, 120);

      await Promise.all([saveAccount(account), saveAccount(recipientAccount)]);
      metric('kaiu.transfer', 1, { outcome: 'success', channel: viaUssd ? 'ussd' : 'app' });

      const payload = await buildWalletPayload(digits);
      return jsonResponse({
        ...payload,
        recipientName: recipientDisplayName,
        recipientRegistered: recipientAccount.registered,
        transaction: senderTx,
      });
    }

    // 2. Move between Principal & Bolso Offline
    if (action === 'pocket_move') {
      const direction = body.direction === 'to_main' ? 'to_main' : 'to_offline';
      const amountKz = Math.round(Number(body.amountKz) || 0);
      if (amountKz < 100) {
        return jsonResponse({ ok: false, message: 'Escolhe um valor a partir de 100 Kz.' }, 400);
      }
      if (direction === 'to_offline' && amountKz > account.balanceKz) {
        return jsonResponse(
          { ok: false, message: 'O saldo principal não chega para carregar esse valor.' },
          400
        );
      }
      if (direction === 'to_main' && amountKz > account.offlineBalanceKz) {
        return jsonResponse(
          { ok: false, message: 'O Bolso Offline não tem esse valor disponível.' },
          400
        );
      }

      if (direction === 'to_offline') {
        account.balanceKz -= amountKz;
        account.offlineBalanceKz += amountKz;
      } else {
        account.offlineBalanceKz -= amountKz;
        account.balanceKz += amountKz;
      }

      const tx: StoredTransaction = {
        id: `tx-${Date.now()}-pk`,
        type: 'pocket_move',
        title:
          direction === 'to_offline'
            ? 'Carregamento do Bolso Offline'
            : 'Retirada do Bolso Offline',
        subtitle:
          direction === 'to_offline'
            ? 'Pronto para pagar sem rede'
            : 'Movido para o saldo principal',
        amountKz: direction === 'to_offline' ? -amountKz : amountKz,
        createdAt: new Date().toISOString(),
        isOffline: false,
        source: 'principal',
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);
      await saveAccount(account);

      metric('kaiu.pocket_move', 1, { outcome: 'success', direction });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx });
    }

    // 3. Pay Merchant (or pay another phone via QR!)
    if (action === 'pay_merchant') {
      const pin = String(body.pin || '');
      if (!verifyPin(pin, account.pinSalt, account.pinHash)) {
        return jsonResponse({ ok: false, message: 'PIN errado. Tenta outra vez.' }, 401);
      }

      const merchantName = String(body.merchantName || '').trim();
      const location = String(body.location || 'Luanda').trim();
      const amountKz = Math.round(Number(body.amountKz) || 0);
      const useOfflinePocket = Boolean(body.useOfflinePocket);
      const viaUssd = Boolean(body.viaUssd);

      if (!merchantName || amountKz < 50) {
        return jsonResponse({ ok: false, message: 'Dados de pagamento inválidos.' }, 400);
      }

      const available = useOfflinePocket
        ? account.offlineBalanceKz
        : account.balanceKz;
      if (amountKz > available) {
        return jsonResponse(
          {
            ok: false,
            message: useOfflinePocket
              ? 'O Bolso Offline não chega para este pagamento.'
              : 'O saldo principal não chega para este pagamento.',
          },
          400
        );
      }

      if (useOfflinePocket) {
        account.offlineBalanceKz -= amountKz;
      } else {
        account.balanceKz -= amountKz;
      }

      const tx: StoredTransaction = {
        id: `tx-${Date.now()}-m`,
        type: 'pay_merchant',
        title: merchantName,
        subtitle: viaUssd
          ? `Pago via USSD *404# • ${location}`
          : useOfflinePocket
            ? `Pago no Bolso Offline • ${location}`
            : `Pago por QR • ${location}`,
        amountKz: -amountKz,
        createdAt: new Date().toISOString(),
        isOffline: useOfflinePocket || viaUssd,
        viaUssd,
        source: useOfflinePocket ? 'offline_pocket' : 'principal',
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);
      await saveAccount(account);

      metric('kaiu.pay_merchant', 1, { outcome: 'success' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx });
    }

    // 4. Agent Deposit / Withdraw
    if (action === 'agent_op') {
      const pin = String(body.pin || '');
      if (!verifyPin(pin, account.pinSalt, account.pinHash)) {
        return jsonResponse({ ok: false, message: 'PIN errado. Tenta outra vez.' }, 401);
      }

      const mode = body.mode === 'withdraw' ? 'withdraw' : 'deposit';
      const agentName = String(body.agentName || 'Agente KAIU').trim();
      const market = String(body.market || 'Luanda').trim();
      const amountKz = Math.round(Number(body.amountKz) || 0);
      const viaUssd = Boolean(body.viaUssd);

      if (amountKz < 500) {
        return jsonResponse(
          { ok: false, message: 'O valor mínimo nos agentes é 500 Kz.' },
          400
        );
      }

      if (mode === 'withdraw' && amountKz > account.balanceKz) {
        return jsonResponse(
          { ok: false, message: 'O saldo principal não chega para levantar esse valor.' },
          400
        );
      }

      const pickupCode = mode === 'withdraw' ? generatePickupCode() : undefined;
      if (mode === 'deposit') {
        account.balanceKz += amountKz;
      } else {
        account.balanceKz -= amountKz;
      }

      const tx: StoredTransaction = {
        id: `tx-${Date.now()}-ag`,
        type: mode === 'deposit' ? 'agent_deposit' : 'agent_withdraw',
        title:
          mode === 'deposit'
            ? `Depósito • ${agentName}`
            : `Levantamento • ${agentName}`,
        subtitle: viaUssd ? `${market} • Via USSD *404#` : market,
        amountKz: mode === 'deposit' ? amountKz : -amountKz,
        createdAt: new Date().toISOString(),
        isOffline: viaUssd,
        viaUssd,
        source: 'principal',
        pickupCode,
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);
      await saveAccount(account);

      metric('kaiu.agent_op', 1, { outcome: 'success', mode });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx, pickupCode });
    }

    // 5. Virtual USD Card top-up
    if (action === 'card_topup') {
      const amountUsd = Number(body.amountUsd) || 0;
      if (amountUsd < 1) {
        return jsonResponse({ ok: false, message: 'Escolhe um valor em dólares.' }, 400);
      }
      const costKz = Math.round(amountUsd * account.virtualCard.exchangeRateKzPerUsd);
      if (costKz > account.balanceKz) {
        return jsonResponse(
          { ok: false, message: 'O saldo principal não chega para carregar esse valor em dólares.' },
          400
        );
      }
      account.balanceKz -= costKz;
      account.virtualCard.balanceUsd = Number(
        (account.virtualCard.balanceUsd + amountUsd).toFixed(2)
      );
      const tx: StoredTransaction = {
        id: `tx-${Date.now()}-ct`,
        type: 'card_topup',
        title: 'Carregamento Cartão Virtual',
        subtitle: `+$${amountUsd.toFixed(2).replace('.', ',')} USD`,
        amountKz: -costKz,
        amountUsd,
        createdAt: new Date().toISOString(),
        isOffline: false,
        source: 'principal',
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);
      await saveAccount(account);
      metric('kaiu.card', 1, { outcome: 'success', op: 'topup' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx });
    }

    // 6. Virtual USD Card spend
    if (action === 'card_spend') {
      const merchantLabel = String(body.merchantLabel || '').trim();
      const amountUsd = Number(body.amountUsd) || 0;
      if (account.virtualCard.frozen) {
        return jsonResponse(
          { ok: false, message: 'O cartão está bloqueado. Desbloqueia primeiro para pagar.' },
          400
        );
      }
      if (!merchantLabel || amountUsd <= 0) {
        return jsonResponse({ ok: false, message: 'Dados de pagamento inválidos.' }, 400);
      }
      if (amountUsd > account.virtualCard.balanceUsd) {
        return jsonResponse(
          { ok: false, message: 'O saldo em dólares do cartão não chega. Carrega primeiro em Kwanzas.' },
          400
        );
      }
      const approxKz = Math.round(amountUsd * account.virtualCard.exchangeRateKzPerUsd);
      account.virtualCard.balanceUsd = Number(
        (account.virtualCard.balanceUsd - amountUsd).toFixed(2)
      );
      const tx: StoredTransaction = {
        id: `tx-${Date.now()}-cs`,
        type: 'card_spend',
        title: merchantLabel,
        subtitle: `Cartão Virtual ($${amountUsd.toFixed(2).replace('.', ',')})`,
        amountKz: -approxKz,
        amountUsd: -amountUsd,
        createdAt: new Date().toISOString(),
        isOffline: false,
        source: 'virtual_card',
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);
      await saveAccount(account);
      metric('kaiu.card', 1, { outcome: 'success', op: 'spend' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx });
    }

    // 7. Virtual Card Freeze Toggle
    if (action === 'card_freeze') {
      account.virtualCard.frozen = !account.virtualCard.frozen;
      await saveAccount(account);
      const payload = await buildWalletPayload(digits);
      return jsonResponse(payload);
    }

    // 7b. Virtual Card Theme (emerald | obsidian | sage)
    if (action === 'card_theme') {
      const requested = String(body.theme || '');
      if (
        requested !== 'emerald' &&
        requested !== 'obsidian' &&
        requested !== 'sage'
      ) {
        return jsonResponse({ ok: false, message: 'Cor de cartão inválida.' }, 400);
      }
      account.virtualCard.theme = requested;
      await saveAccount(account);
      metric('kaiu.card', 1, { outcome: 'success', op: 'theme' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse(payload);
    }

    // 8. Sync pending offline pocket operations made without internet
    if (action === 'sync_offline') {
      const items = Array.isArray(body.items) ? body.items : [];
      let synced = 0;
      for (const raw of items) {
        const item = raw as Record<string, unknown>;
        const amountKz = Math.round(Number(item.amountKz) || 0);
        if (amountKz <= 0 || amountKz > account.offlineBalanceKz) continue;

        const kind = String(item.kind || '');
        const now = String(item.createdAt || new Date().toISOString());

        if (kind === 'transfer') {
          const toDigits = extractLocalDigits(String(item.recipientPhone || ''));
          if (toDigits.length !== 9 || toDigits === digits) continue;
          account.offlineBalanceKz -= amountKz;
          const recipientPhone = formatAngolanPhone(toDigits);
          let recipientAccount = await getAccount(toDigits);
          const recipientName =
            recipientAccount && recipientAccount.registered
              ? recipientAccount.name
              : String(item.recipientName || recipientPhone);

          const outTx: StoredTransaction = {
            id: String(item.id || `tx-off-${Date.now()}-${synced}`),
            type: 'send',
            title: recipientName,
            subtitle: `Bolso Offline sincronizado • ${recipientPhone}`,
            amountKz: -amountKz,
            createdAt: now,
            isOffline: true,
            source: 'offline_pocket',
          };
          account.transactions = [outTx, ...account.transactions].slice(0, 120);

          if (!recipientAccount) {
            recipientAccount = {
              digits: toDigits,
              phone: recipientPhone,
              name: recipientPhone,
              registered: false,
              pinSalt: '',
              pinHash: '',
              balanceKz: 0,
              offlineBalanceKz: 0,
              virtualCard: generateVirtualCard(recipientPhone),
              transactions: [],
              createdAt: now,
              updatedAt: now,
            };
          }
          recipientAccount.balanceKz += amountKz;
          const inTx: StoredTransaction = {
            id: `tx-off-in-${Date.now()}-${synced}`,
            type: 'receive',
            title: account.name,
            subtitle: `Recebido (Offline) de ${account.phone}`,
            amountKz,
            createdAt: now,
            isOffline: true,
            source: 'principal',
          };
          recipientAccount.transactions = [inTx, ...recipientAccount.transactions].slice(0, 120);
          await saveAccount(recipientAccount);
          synced++;
        } else if (kind === 'pay_merchant') {
          account.offlineBalanceKz -= amountKz;
          const mTx: StoredTransaction = {
            id: String(item.id || `tx-off-m-${Date.now()}-${synced}`),
            type: 'pay_merchant',
            title: String(item.merchantName || 'Comerciante'),
            subtitle: `Pago no Bolso Offline • ${String(item.location || 'Luanda')}`,
            amountKz: -amountKz,
            createdAt: now,
            isOffline: true,
            source: 'offline_pocket',
          };
          account.transactions = [mTx, ...account.transactions].slice(0, 120);
          synced++;
        }
      }

      if (synced > 0) {
        await saveAccount(account);
      }
      metric('kaiu.offline_sync', synced, { outcome: 'success' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, synced });
    }

    return jsonResponse({ ok: false, message: 'Operação inválida.' }, 400);
  } catch (error) {
    console.error('POST /api/wallet error:', error);
    metric('kaiu.wallet.op', 1, { action: actionName, outcome: 'error' });
    return jsonResponse(
      { ok: false, message: 'Não foi possível concluir a operação agora. Tenta outra vez.' },
      500
    );
  } finally {
    metric('kaiu.wallet.op.duration_ms', performance.now() - startedAt, {
      action: actionName,
    });
  }
}
