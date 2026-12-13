import { metric } from '@vercel/functions';
import {
  computeOperationFee,
  KYC_TIERS,
  MIN_AGENT_OP_KZ,
  MIN_MERCHANT_PAY_KZ,
  MIN_TRANSFER_KZ,
} from './_lib/policy.js';
import { checkRateLimit, getClientIpHash } from './_lib/ratelimit.js';
import {
  assertAndVerifyPin,
  checkAndConsumeDailyOutflow,
  extractLocalDigits,
  formatAngolanPhone,
  generatePickupCode,
  generateReceiptCode,
  generateVirtualCard,
  getAccount,
  getDirectory,
  getUserGroups,
  jsonResponse,
  maskDisplayName,
  sanitizeAccountForClient,
  saveAccount,
  saveReceipt,
  StoredTransaction,
  verifySessionToken,
} from './_lib/store.js';

// Lean wallet payload: no static agents/merchants repeated on every sync (cached via /api/catalog)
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

    // 1. P2P Transfer (minimum 10 Kz, 5-attempt PIN lockout, idempotency, KYC daily limits, verifiable receipt)
    if (action === 'transfer') {
      const clientRequestId = String(body.clientRequestId || '').trim();
      if (clientRequestId) {
        const existingTx = account.transactions.find((t) => t.id === clientRequestId);
        if (existingTx) {
          const payload = await buildWalletPayload(digits);
          return jsonResponse({
            ...payload,
            idempotent: true,
            recipientName: existingTx.title,
            transaction: existingTx,
            receiptCode: existingTx.receiptCode,
          });
        }
      }

      const pinCheck = await assertAndVerifyPin(account, String(body.pin || ''));
      if (!pinCheck.ok) {
        return jsonResponse(
          { ok: false, locked: pinCheck.locked, message: pinCheck.message },
          pinCheck.status
        );
      }

      const recipientDigits = extractLocalDigits(String(body.recipientPhone || ''));
      const amountKz = Math.round(Number(body.amountKz) || 0);
      const useOfflinePocket = Boolean(body.useOfflinePocket);
      const viaUssd = Boolean(body.viaUssd);
      const note = String(body.note || '').trim().slice(0, 80);

      if (recipientDigits.length !== 9 || !recipientDigits.startsWith('9')) {
        return jsonResponse({ ok: false, message: 'Número de destinatário inválido.' }, 400);
      }
      if (recipientDigits === digits) {
        return jsonResponse(
          { ok: false, message: 'Não podes enviar para o teu próprio número.' },
          400
        );
      }
      if (amountKz < MIN_TRANSFER_KZ) {
        return jsonResponse(
          { ok: false, message: `O valor mínimo para enviar é ${MIN_TRANSFER_KZ} Kz.` },
          400
        );
      }

      const { feeKz } = computeOperationFee('p2p_send', amountKz);
      const totalDebitKz = amountKz + feeKz;

      const available = useOfflinePocket
        ? account.offlineBalanceKz
        : account.balanceKz;

      if (totalDebitKz > available) {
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

      const limitCheck = checkAndConsumeDailyOutflow(account, totalDebitKz);
      if (!limitCheck.ok) {
        return jsonResponse({ ok: false, message: limitCheck.message }, 400);
      }

      const now = new Date().toISOString();
      const recipientPhone = formatAngolanPhone(recipientDigits);
      let recipientAccount = await getAccount(recipientDigits);
      const recipientDisplayName =
        recipientAccount && recipientAccount.registered
          ? recipientAccount.name
          : String(body.recipientName || recipientPhone);

      const receiptCode = generateReceiptCode();

      if (useOfflinePocket) {
        account.offlineBalanceKz -= totalDebitKz;
      } else {
        account.balanceKz -= totalDebitKz;
      }

      const senderTx: StoredTransaction = {
        id: clientRequestId || `tx-${Date.now()}-out`,
        type: 'send',
        title: recipientDisplayName,
        subtitle: viaUssd
          ? `Envio via USSD *404# • ${recipientPhone}`
          : note || recipientPhone,
        amountKz: -totalDebitKz,
        feeKz,
        createdAt: now,
        isOffline: useOfflinePocket || viaUssd,
        viaUssd,
        source: useOfflinePocket ? 'offline_pocket' : 'principal',
        receiptCode,
      };
      account.transactions = [senderTx, ...account.transactions].slice(0, 120);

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
          kycTier: 'tier_1',
          processedOfflineIds: [],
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
        receiptCode,
      };
      recipientAccount.transactions = [
        receiverTx,
        ...recipientAccount.transactions,
      ].slice(0, 120);

      await Promise.all([
        saveAccount(account),
        saveAccount(recipientAccount),
        saveReceipt({
          code: receiptCode,
          type: 'send',
          amountKz,
          feeKz,
          senderMasked: maskDisplayName(account.name),
          recipientMasked: maskDisplayName(recipientDisplayName),
          status: 'CONFIRMADO',
          createdAt: now,
          isOffline: useOfflinePocket || viaUssd,
          note: note || undefined,
        }),
      ]);

      metric('kaiu.transfer', 1, { outcome: 'success', channel: viaUssd ? 'ussd' : 'app' });

      const payload = await buildWalletPayload(digits);
      return jsonResponse({
        ...payload,
        recipientName: recipientDisplayName,
        recipientRegistered: recipientAccount.registered,
        transaction: senderTx,
        receiptCode,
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

    // 3. Pay Merchant
    if (action === 'pay_merchant') {
      const pinCheck = await assertAndVerifyPin(account, String(body.pin || ''));
      if (!pinCheck.ok) {
        return jsonResponse(
          { ok: false, locked: pinCheck.locked, message: pinCheck.message },
          pinCheck.status
        );
      }

      const merchantName = String(body.merchantName || '').trim();
      const location = String(body.location || 'Luanda').trim();
      const amountKz = Math.round(Number(body.amountKz) || 0);
      const useOfflinePocket = Boolean(body.useOfflinePocket);
      const viaUssd = Boolean(body.viaUssd);

      if (!merchantName || amountKz < MIN_MERCHANT_PAY_KZ) {
        return jsonResponse(
          { ok: false, message: `O valor mínimo para pagar é ${MIN_MERCHANT_PAY_KZ} Kz.` },
          400
        );
      }

      const { feeKz } = computeOperationFee('merchant_qr', amountKz);
      const totalDebitKz = amountKz + feeKz;
      const available = useOfflinePocket
        ? account.offlineBalanceKz
        : account.balanceKz;

      if (totalDebitKz > available) {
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

      const limitCheck = checkAndConsumeDailyOutflow(account, totalDebitKz);
      if (!limitCheck.ok) {
        return jsonResponse({ ok: false, message: limitCheck.message }, 400);
      }

      const now = new Date().toISOString();
      const receiptCode = generateReceiptCode();

      if (useOfflinePocket) {
        account.offlineBalanceKz -= totalDebitKz;
      } else {
        account.balanceKz -= totalDebitKz;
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
        amountKz: -totalDebitKz,
        feeKz,
        createdAt: now,
        isOffline: useOfflinePocket || viaUssd,
        viaUssd,
        source: useOfflinePocket ? 'offline_pocket' : 'principal',
        receiptCode,
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);

      await Promise.all([
        saveAccount(account),
        saveReceipt({
          code: receiptCode,
          type: 'pay_merchant',
          amountKz,
          feeKz,
          senderMasked: maskDisplayName(account.name),
          recipientMasked: merchantName,
          status: 'CONFIRMADO',
          createdAt: now,
          isOffline: useOfflinePocket || viaUssd,
          note: location,
        }),
      ]);

      metric('kaiu.pay_merchant', 1, { outcome: 'success' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx, receiptCode });
    }

    // 4. Agent Deposit / Withdraw
    if (action === 'agent_op') {
      const pinCheck = await assertAndVerifyPin(account, String(body.pin || ''));
      if (!pinCheck.ok) {
        return jsonResponse(
          { ok: false, locked: pinCheck.locked, message: pinCheck.message },
          pinCheck.status
        );
      }

      const mode = body.mode === 'withdraw' ? 'withdraw' : 'deposit';
      const agentName = String(body.agentName || 'Agente KAIU').trim();
      const market = String(body.market || 'Luanda').trim();
      const amountKz = Math.round(Number(body.amountKz) || 0);
      const viaUssd = Boolean(body.viaUssd);

      if (amountKz < MIN_AGENT_OP_KZ) {
        return jsonResponse(
          { ok: false, message: `O valor mínimo nos agentes é ${MIN_AGENT_OP_KZ} Kz.` },
          400
        );
      }

      const tier = KYC_TIERS[account.kycTier || 'tier_1'];
      if (mode === 'deposit') {
        if (account.balanceKz + account.offlineBalanceKz + amountKz > tier.maxBalanceKz) {
          return jsonResponse(
            {
              ok: false,
              message: `O saldo máximo no ${tier.label} é ${tier.maxBalanceKz.toLocaleString('pt-PT').replace(/,/g, '.')} Kz.`,
            },
            400
          );
        }
      }

      const feeInfo =
        mode === 'withdraw'
          ? computeOperationFee('agent_withdraw', amountKz)
          : { feeKz: 0 };

      if (mode === 'withdraw') {
        if (amountKz + feeInfo.feeKz > account.balanceKz) {
          return jsonResponse(
            { ok: false, message: 'O saldo principal não chega para levantar esse valor.' },
            400
          );
        }
        const limitCheck = checkAndConsumeDailyOutflow(account, amountKz + feeInfo.feeKz);
        if (!limitCheck.ok) {
          return jsonResponse({ ok: false, message: limitCheck.message }, 400);
        }
      }

      const now = new Date().toISOString();
      const pickupCode = mode === 'withdraw' ? generatePickupCode() : undefined;
      const receiptCode = generateReceiptCode();

      if (mode === 'deposit') {
        account.balanceKz += amountKz;
      } else {
        account.balanceKz -= amountKz + feeInfo.feeKz;
      }

      const tx: StoredTransaction = {
        id: `tx-${Date.now()}-ag`,
        type: mode === 'deposit' ? 'agent_deposit' : 'agent_withdraw',
        title:
          mode === 'deposit'
            ? `Depósito • ${agentName}`
            : `Levantamento • ${agentName}`,
        subtitle: viaUssd ? `${market} • Via USSD *404#` : market,
        amountKz: mode === 'deposit' ? amountKz : -(amountKz + feeInfo.feeKz),
        feeKz: feeInfo.feeKz,
        createdAt: now,
        isOffline: viaUssd,
        viaUssd,
        source: 'principal',
        pickupCode,
        receiptCode,
      };
      account.transactions = [tx, ...account.transactions].slice(0, 120);

      await Promise.all([
        saveAccount(account),
        saveReceipt({
          code: receiptCode,
          type: tx.type,
          amountKz,
          feeKz: feeInfo.feeKz,
          senderMasked:
            mode === 'deposit' ? agentName : maskDisplayName(account.name),
          recipientMasked:
            mode === 'deposit' ? maskDisplayName(account.name) : agentName,
          status: 'CONFIRMADO',
          createdAt: now,
          isOffline: viaUssd,
          note: market,
        }),
      ]);

      metric('kaiu.agent_op', 1, { outcome: 'success', mode });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, transaction: tx, pickupCode, receiptCode });
    }

    // 5. P0 #3: Virtual Card Reveal (PIN-gated, one-time, audited!)
    if (action === 'card_reveal') {
      const rl = await checkRateLimit({
        request,
        bucket: 'card_reveal',
        keyOverride: `usr_${digits}`,
        maxRequests: 10,
        windowMs: 15 * 60 * 1000,
      });
      if (!rl.allowed) {
        return jsonResponse(
          { ok: false, message: 'Muitos pedidos para ver os dados do cartão. Aguarda alguns minutos.' },
          429
        );
      }

      const pinCheck = await assertAndVerifyPin(account, String(body.pin || ''));
      if (!pinCheck.ok) {
        return jsonResponse(
          { ok: false, locked: pinCheck.locked, message: pinCheck.message },
          pinCheck.status
        );
      }

      const auditEntry = {
        at: new Date().toISOString(),
        ipHash: getClientIpHash(request),
      };
      account.cardRevealAudit = [auditEntry, ...(account.cardRevealAudit || [])].slice(0, 30);
      await saveAccount(account);
      metric('kaiu.card.reveal', 1, { outcome: 'success' });

      return jsonResponse({
        ok: true,
        numberFull: account.virtualCard.numberFull,
        cvv: account.virtualCard.cvv,
        expiresInSeconds: 30,
      });
    }

    // 6. Virtual USD Card top-up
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
      const limitCheck = checkAndConsumeDailyOutflow(account, costKz);
      if (!limitCheck.ok) {
        return jsonResponse({ ok: false, message: limitCheck.message }, 400);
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

    // 7. Virtual USD Card spend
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

    // 8. Virtual Card Freeze Toggle
    if (action === 'card_freeze') {
      account.virtualCard.frozen = !account.virtualCard.frozen;
      await saveAccount(account);
      const payload = await buildWalletPayload(digits);
      return jsonResponse(payload);
    }

    // 9. Virtual Card Theme (emerald | obsidian | sage)
    if (action === 'card_theme') {
      const requested = String(body.theme || '');
      if (requested !== 'emerald' && requested !== 'obsidian' && requested !== 'sage') {
        return jsonResponse({ ok: false, message: 'Cor de cartão inválida.' }, 400);
      }
      account.virtualCard.theme = requested;
      await saveAccount(account);
      metric('kaiu.card', 1, { outcome: 'success', op: 'theme' });
      const payload = await buildWalletPayload(digits);
      return jsonResponse(payload);
    }

    // 10. P0 #1: STRICTLY IDEMPOTENT Offline Sync (unique key per item.id — NEVER double-debits!)
    if (action === 'sync_offline') {
      const items = Array.isArray(body.items) ? body.items : [];
      const processedSet = new Set<string>(account.processedOfflineIds || []);
      for (const existingTx of account.transactions) {
        processedSet.add(existingTx.id);
      }

      let synced = 0;
      let duplicatesIgnored = 0;
      const results: Array<{ id: string; status: 'synced' | 'duplicate' | 'rejected'; transaction?: StoredTransaction }> = [];

      for (const raw of items) {
        const item = raw as Record<string, unknown>;
        const itemId = String(item.id || '').trim();
        if (!itemId) {
          results.push({ id: '', status: 'rejected' });
          continue;
        }

        // IDEMPOTENCY GUARD: If this item.id was already processed, return original tx WITHOUT debiting or crediting again!
        if (processedSet.has(itemId)) {
          duplicatesIgnored++;
          const origTx = account.transactions.find((t) => t.id === itemId);
          results.push({ id: itemId, status: 'duplicate', transaction: origTx });
          continue;
        }

        const amountKz = Math.round(Number(item.amountKz) || 0);
        if (amountKz < MIN_TRANSFER_KZ || amountKz > account.offlineBalanceKz) {
          results.push({ id: itemId, status: 'rejected' });
          continue;
        }

        const kind = String(item.kind || '');
        const now = String(item.createdAt || new Date().toISOString());

        if (kind === 'transfer') {
          const toDigits = extractLocalDigits(String(item.recipientPhone || ''));
          if (toDigits.length !== 9 || !toDigits.startsWith('9') || toDigits === digits) {
            results.push({ id: itemId, status: 'rejected' });
            continue;
          }

          account.offlineBalanceKz -= amountKz;
          processedSet.add(itemId);

          const recipientPhone = formatAngolanPhone(toDigits);
          let recipientAccount = await getAccount(toDigits);
          const recipientName =
            recipientAccount && recipientAccount.registered
              ? recipientAccount.name
              : String(item.recipientName || recipientPhone);

          const receiptCode = generateReceiptCode();

          const outTx: StoredTransaction = {
            id: itemId,
            type: 'send',
            title: recipientName,
            subtitle: `Bolso Offline sincronizado • ${recipientPhone}`,
            amountKz: -amountKz,
            feeKz: 0,
            createdAt: now,
            isOffline: true,
            source: 'offline_pocket',
            receiptCode,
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
              kycTier: 'tier_1',
              processedOfflineIds: [],
              virtualCard: generateVirtualCard(recipientPhone),
              transactions: [],
              createdAt: now,
              updatedAt: now,
            };
          }

          const creditId = `in:${itemId}`;
          const recipientAlreadyCredited = recipientAccount.transactions.some(
            (t) => t.id === creditId
          );
          if (!recipientAlreadyCredited) {
            recipientAccount.balanceKz += amountKz;
            const inTx: StoredTransaction = {
              id: creditId,
              type: 'receive',
              title: account.name,
              subtitle: `Recebido (Offline) de ${account.phone}`,
              amountKz,
              createdAt: now,
              isOffline: true,
              source: 'principal',
              receiptCode,
            };
            recipientAccount.transactions = [inTx, ...recipientAccount.transactions].slice(0, 120);
            await saveAccount(recipientAccount);
          }

          await saveReceipt({
            code: receiptCode,
            type: 'send',
            amountKz,
            feeKz: 0,
            senderMasked: maskDisplayName(account.name),
            recipientMasked: maskDisplayName(recipientName),
            status: 'CONFIRMADO',
            createdAt: now,
            isOffline: true,
          });

          synced++;
          results.push({ id: itemId, status: 'synced', transaction: outTx });
        } else if (kind === 'pay_merchant') {
          account.offlineBalanceKz -= amountKz;
          processedSet.add(itemId);

          const merchantName = String(item.merchantName || 'Comerciante');
          const location = String(item.location || 'Luanda');
          const receiptCode = generateReceiptCode();

          const mTx: StoredTransaction = {
            id: itemId,
            type: 'pay_merchant',
            title: merchantName,
            subtitle: `Pago no Bolso Offline • ${location}`,
            amountKz: -amountKz,
            feeKz: 0,
            createdAt: now,
            isOffline: true,
            source: 'offline_pocket',
            receiptCode,
          };
          account.transactions = [mTx, ...account.transactions].slice(0, 120);

          await saveReceipt({
            code: receiptCode,
            type: 'pay_merchant',
            amountKz,
            feeKz: 0,
            senderMasked: maskDisplayName(account.name),
            recipientMasked: merchantName,
            status: 'CONFIRMADO',
            createdAt: now,
            isOffline: true,
            note: location,
          });

          synced++;
          results.push({ id: itemId, status: 'synced', transaction: mTx });
        }
      }

      if (synced > 0) {
        account.processedOfflineIds = Array.from(processedSet).slice(-500);
        await saveAccount(account);
      }

      metric('kaiu.offline_sync', synced, {
        outcome: duplicatesIgnored > 0 ? 'deduped' : 'success',
      });
      const payload = await buildWalletPayload(digits);
      return jsonResponse({ ...payload, synced, duplicatesIgnored, results });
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
