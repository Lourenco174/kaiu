import { metric } from '@vercel/functions';
import {
  extractLocalDigits,
  formatAngolanPhone,
  generateInviteCode,
  getAccount,
  getGroup,
  getGroupsIndex,
  getUserGroups,
  jsonResponse,
  sanitizeAccountForClient,
  saveAccount,
  saveGroup,
  saveGroupsIndex,
  StoredKixikilaGroup,
  StoredKixikilaMember,
  StoredTransaction,
  verifyPin,
  verifySessionToken,
} from './_lib/store.js';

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

    if (action === 'create') {
      const name = String(body.name || '').trim();
      const contributionKz = Math.round(Number(body.contributionKz) || 0);
      const frequency = body.frequency === 'mensal' ? 'mensal' : 'semanal';
      const invitePhonesRaw = Array.isArray(body.memberPhones) ? body.memberPhones : [];

      if (name.length < 3) {
        return jsonResponse({ ok: false, message: 'Dá um nome ao grupo de kixikila.' }, 400);
      }
      if (contributionKz < 1000) {
        return jsonResponse(
          { ok: false, message: 'A contribuição mínima é 1.000 Kz.' },
          400
        );
      }

      const members: StoredKixikilaMember[] = [
        {
          id: `km-${digits}`,
          digits,
          name: account.name,
          phone: account.phone,
          order: 1,
          paidCurrentRound: false,
          receivedPayout: false,
        },
      ];

      const seenDigits = new Set<string>([digits]);
      for (const rawPhone of invitePhonesRaw) {
        const d = extractLocalDigits(String(rawPhone || ''));
        if (d.length !== 9 || seenDigits.has(d)) continue;
        seenDigits.add(d);
        const existingUser = await getAccount(d);
        members.push({
          id: `km-${d}`,
          digits: d,
          name:
            existingUser && existingUser.registered
              ? existingUser.name
              : formatAngolanPhone(d),
          phone: formatAngolanPhone(d),
          order: members.length + 1,
          paidCurrentRound: false,
          receivedPayout: false,
        });
      }

      const groupId = `grp-${Date.now()}`;
      const inviteCode = generateInviteCode();
      const group: StoredKixikilaGroup = {
        id: groupId,
        inviteCode,
        name,
        contributionKz,
        frequency,
        nextPayoutDate:
          frequency === 'semanal' ? 'Próxima Sexta, 18h00' : 'Dia 30 deste mês',
        currentRound: 1,
        creatorDigits: digits,
        members,
        createdAt: new Date().toISOString(),
      };

      const index = await getGroupsIndex();
      index.groups.unshift({
        id: groupId,
        inviteCode,
        name,
        memberDigits: members.map((m) => m.digits),
      });

      await Promise.all([saveGroup(group), saveGroupsIndex(index)]);
      const groups = await getUserGroups(digits);
      metric('kaiu.groups', 1, { action: 'create', outcome: 'success' });

      return jsonResponse({ ok: true, group, groups });
    }

    if (action === 'join') {
      const code = String(body.inviteCode || '').trim().toUpperCase();
      if (!code) {
        return jsonResponse({ ok: false, message: 'Escreve o código do grupo (ex: KX-4829).' }, 400);
      }

      const index = await getGroupsIndex();
      const entry = index.groups.find((g) => g.inviteCode.toUpperCase() === code);
      if (!entry) {
        return jsonResponse(
          { ok: false, message: 'Não encontrámos nenhum grupo com esse código.' },
          404
        );
      }

      const group = await getGroup(entry.id);
      if (!group) {
        return jsonResponse({ ok: false, message: 'Grupo não encontrado.' }, 404);
      }

      const already = group.members.some((m) => m.digits === digits);
      if (!already) {
        group.members.push({
          id: `km-${digits}`,
          digits,
          name: account.name,
          phone: account.phone,
          order: group.members.length + 1,
          paidCurrentRound: false,
          receivedPayout: false,
        });
        if (!entry.memberDigits.includes(digits)) {
          entry.memberDigits.push(digits);
        }
        await Promise.all([saveGroup(group), saveGroupsIndex(index)]);
      }

      const groups = await getUserGroups(digits);
      metric('kaiu.groups', 1, { action: 'join', outcome: 'success' });
      return jsonResponse({ ok: true, group, groups });
    }

    if (action === 'pay') {
      const pin = String(body.pin || '');
      if (!verifyPin(pin, account.pinSalt, account.pinHash)) {
        return jsonResponse({ ok: false, message: 'PIN errado. Tenta outra vez.' }, 401);
      }

      const groupId = String(body.groupId || '');
      const viaUssd = Boolean(body.viaUssd);
      const group = await getGroup(groupId);
      if (!group) {
        return jsonResponse({ ok: false, message: 'Grupo não encontrado.' }, 404);
      }

      const me = group.members.find((m) => m.digits === digits);
      if (!me) {
        return jsonResponse({ ok: false, message: 'Não fazes parte deste grupo.' }, 403);
      }
      if (me.paidCurrentRound) {
        return jsonResponse(
          { ok: false, message: 'Já pagaste a tua cota desta ronda.' },
          400
        );
      }
      if (group.contributionKz > account.balanceKz) {
        return jsonResponse(
          { ok: false, message: 'O saldo principal não chega para pagar esta cota.' },
          400
        );
      }

      account.balanceKz -= group.contributionKz;
      const now = new Date().toISOString();
      const myTx: StoredTransaction = {
        id: `tx-${Date.now()}-kx`,
        type: 'kixikila',
        title: group.name,
        subtitle: viaUssd
          ? `Cota da ronda ${group.currentRound} • USSD *404#`
          : `Cota da ronda ${group.currentRound}`,
        amountKz: -group.contributionKz,
        createdAt: now,
        isOffline: viaUssd,
        viaUssd,
        source: 'principal',
      };
      account.transactions = [myTx, ...account.transactions].slice(0, 120);

      me.paidCurrentRound = true;

      // If ALL members paid in a multi-member group, automatically pay out the pot to the round recipient!
      let payoutRecipientName: string | undefined;
      if (group.members.length >= 2 && group.members.every((m) => m.paidCurrentRound)) {
        const recipient =
          group.members.find((m) => !m.receivedPayout) || group.members[0];
        if (recipient) {
          const potKz = group.contributionKz * group.members.length;
          recipient.receivedPayout = true;
          payoutRecipientName = recipient.name;

          const recipientAcc =
            recipient.digits === digits ? account : await getAccount(recipient.digits);
          if (recipientAcc) {
            recipientAcc.balanceKz += potKz;
            const potTx: StoredTransaction = {
              id: `tx-${Date.now()}-kx-pot`,
              type: 'receive',
              title: `Pote • ${group.name}`,
              subtitle: `Ronda ${group.currentRound} recebida (${group.members.length} membros)`,
              amountKz: potKz,
              createdAt: now,
              isOffline: false,
              source: 'principal',
            };
            recipientAcc.transactions = [potTx, ...recipientAcc.transactions].slice(0, 120);
            if (recipient.digits !== digits) {
              await saveAccount(recipientAcc);
            }
          }

          // Advance to next round
          const allReceived = group.members.every((m) => m.receivedPayout);
          group.currentRound += 1;
          for (const m of group.members) {
            m.paidCurrentRound = false;
            if (allReceived) m.receivedPayout = false;
          }
        }
      }

      await Promise.all([saveAccount(account), saveGroup(group)]);
      const groups = await getUserGroups(digits);
      metric('kaiu.groups', 1, { action: 'pay', outcome: 'success' });

      return jsonResponse({
        ok: true,
        account: sanitizeAccountForClient(account),
        group,
        groups,
        payoutRecipientName,
      });
    }

    return jsonResponse({ ok: false, message: 'Pedido inválido.' }, 400);
  } catch (error) {
    console.error('POST /api/groups error:', error);
    metric('kaiu.groups', 1, { action: actionName, outcome: 'error' });
    return jsonResponse(
      { ok: false, message: 'Não foi possível actualizar o grupo agora.' },
      500
    );
  } finally {
    metric('kaiu.groups.duration_ms', performance.now() - startedAt, {
      action: actionName,
    });
  }
}
