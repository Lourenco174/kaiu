import { useState, useEffect, useCallback } from 'react';
import {
  ConnectionMode,
  KaiuState,
  KixikilaGroup,
  Transaction,
} from '../types/kaiu';
import {
  createInitialKaiuState,
  KAIU_STATE_VERSION,
  KAIU_STORAGE_KEY,
} from '../data/seed';
import { generatePickupCode } from '../utils/format';

function loadInitialState(): KaiuState {
  try {
    const raw = window.localStorage.getItem(KAIU_STORAGE_KEY);
    if (!raw) return createInitialKaiuState();
    const parsed = JSON.parse(raw) as KaiuState;
    if (!parsed || parsed.version !== KAIU_STATE_VERSION || !parsed.user) {
      return createInitialKaiuState();
    }
    return parsed;
  } catch {
    return createInitialKaiuState();
  }
}

export interface ActionResult {
  ok: boolean;
  message?: string;
  transaction?: Transaction;
  pickupCode?: string;
}

export function useKaiuStore() {
  const [state, setState] = useState<KaiuState>(() => loadInitialState());

  useEffect(() => {
    try {
      window.localStorage.setItem(KAIU_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [state]);

  const completeOnboarding = useCallback((name: string, phone: string, pin: string) => {
    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        name: name.trim() || prev.user.name,
        phone: phone.trim() || prev.user.phone,
        pin: pin.length === 4 ? pin : prev.user.pin,
        onboarded: true,
      },
    }));
  }, []);

  const setConnectionMode = useCallback((mode: ConnectionMode) => {
    setState((prev) => ({ ...prev, connectionMode: mode }));
  }, []);

  const toggleHideBalances = useCallback(() => {
    setState((prev) => ({ ...prev, hideBalances: !prev.hideBalances }));
  }, []);

  const resetDemoData = useCallback((keepOnboarded = true) => {
    const fresh = createInitialKaiuState();
    fresh.user.onboarded = keepOnboarded;
    setState(fresh);
  }, []);

  const moveOfflinePocket = useCallback(
    (direction: 'to_offline' | 'to_main', amountKz: number): ActionResult => {
      if (amountKz <= 0) {
        return { ok: false, message: 'Escolha um valor maior que zero.' };
      }
      if (direction === 'to_offline' && amountKz > state.user.balanceKz) {
        return {
          ok: false,
          message: 'O saldo principal não chega para carregar esse valor.',
        };
      }
      if (direction === 'to_main' && amountKz > state.user.offlineBalanceKz) {
        return {
          ok: false,
          message: 'O Bolso Offline não tem esse valor disponível.',
        };
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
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
        isOffline: state.connectionMode === 'offline',
        source: 'principal',
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz:
            direction === 'to_offline'
              ? prev.user.balanceKz - amountKz
              : prev.user.balanceKz + amountKz,
          offlineBalanceKz:
            direction === 'to_offline'
              ? prev.user.offlineBalanceKz + amountKz
              : prev.user.offlineBalanceKz - amountKz,
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.user.balanceKz, state.user.offlineBalanceKz, state.connectionMode]
  );

  const sendMoney = useCallback(
    (params: {
      recipientName: string;
      recipientPhone: string;
      amountKz: number;
      useOfflinePocket?: boolean;
      viaUssd?: boolean;
      note?: string;
    }): ActionResult => {
      const { recipientName, recipientPhone, amountKz, viaUssd, note } = params;
      if (amountKz <= 0) {
        return { ok: false, message: 'Escreva um valor para enviar.' };
      }

      const fromOffline =
        params.useOfflinePocket ??
        (state.connectionMode === 'offline' || Boolean(viaUssd));

      const available = fromOffline
        ? state.user.offlineBalanceKz
        : state.user.balanceKz;

      if (amountKz > available) {
        return {
          ok: false,
          message: fromOffline
            ? 'O Bolso Offline não chega para este envio. Tente um valor menor ou use o saldo principal.'
            : 'O saldo não chega para este envio. Tente um valor menor.',
        };
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: 'send',
        title: recipientName,
        subtitle: viaUssd
          ? `Envio via menu USSD *404# • ${recipientPhone}`
          : note?.trim() || recipientPhone,
        amountKz: -amountKz,
        createdAt: new Date().toISOString(),
        isOffline: fromOffline || state.connectionMode !== 'online' || Boolean(viaUssd),
        viaUssd: Boolean(viaUssd),
        source: fromOffline ? 'offline_pocket' : 'principal',
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz: fromOffline
            ? prev.user.balanceKz
            : prev.user.balanceKz - amountKz,
          offlineBalanceKz: fromOffline
            ? prev.user.offlineBalanceKz - amountKz
            : prev.user.offlineBalanceKz,
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.user.balanceKz, state.user.offlineBalanceKz, state.connectionMode]
  );

  const simulateReceiveMoney = useCallback(
    (senderName: string, amountKz: number, note?: string): ActionResult => {
      if (amountKz <= 0) {
        return { ok: false, message: 'Escolha um valor maior que zero.' };
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: 'receive',
        title: senderName,
        subtitle: note?.trim() || 'Recebido pelo teu código QR',
        amountKz,
        createdAt: new Date().toISOString(),
        isOffline: state.connectionMode === 'offline',
        source: 'principal',
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz: prev.user.balanceKz + amountKz,
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.connectionMode]
  );

  const payMerchant = useCallback(
    (params: {
      merchantName: string;
      location: string;
      amountKz: number;
      viaUssd?: boolean;
    }): ActionResult => {
      const { merchantName, location, amountKz, viaUssd } = params;
      if (amountKz <= 0) {
        return { ok: false, message: 'Escreva o valor a pagar.' };
      }
      const fromOffline = state.connectionMode === 'offline' || Boolean(viaUssd);
      const available = fromOffline
        ? state.user.offlineBalanceKz
        : state.user.balanceKz;

      if (amountKz > available) {
        return {
          ok: false,
          message: fromOffline
            ? 'O Bolso Offline não chega para este pagamento.'
            : 'O saldo não chega para este pagamento.',
        };
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: 'pay_merchant',
        title: merchantName,
        subtitle: viaUssd
          ? `Pago via USSD *404# • ${location}`
          : fromOffline
            ? `Pago no Bolso Offline • ${location}`
            : `Pago por QR • ${location}`,
        amountKz: -amountKz,
        createdAt: new Date().toISOString(),
        isOffline: fromOffline || state.connectionMode !== 'online',
        viaUssd: Boolean(viaUssd),
        source: fromOffline ? 'offline_pocket' : 'principal',
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz: fromOffline
            ? prev.user.balanceKz
            : prev.user.balanceKz - amountKz,
          offlineBalanceKz: fromOffline
            ? prev.user.offlineBalanceKz - amountKz
            : prev.user.offlineBalanceKz,
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.user.balanceKz, state.user.offlineBalanceKz, state.connectionMode]
  );

  const agentOperation = useCallback(
    (params: {
      mode: 'deposit' | 'withdraw';
      agentName: string;
      market: string;
      amountKz: number;
      viaUssd?: boolean;
    }): ActionResult => {
      const { mode, agentName, market, amountKz, viaUssd } = params;
      if (amountKz <= 0) {
        return { ok: false, message: 'Escolha um valor maior que zero.' };
      }
      if (mode === 'withdraw' && amountKz > state.user.balanceKz) {
        return {
          ok: false,
          message: 'O saldo principal não chega para levantar esse valor.',
        };
      }

      const pickupCode = mode === 'withdraw' ? generatePickupCode() : undefined;

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: mode === 'deposit' ? 'agent_deposit' : 'agent_withdraw',
        title:
          mode === 'deposit'
            ? `Depósito • ${agentName}`
            : `Levantamento • ${agentName}`,
        subtitle: viaUssd ? `${market} • Via USSD *404#` : market,
        amountKz: mode === 'deposit' ? amountKz : -amountKz,
        createdAt: new Date().toISOString(),
        isOffline: state.connectionMode !== 'online' || Boolean(viaUssd),
        viaUssd: Boolean(viaUssd),
        source: 'principal',
        pickupCode,
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz:
            mode === 'deposit'
              ? prev.user.balanceKz + amountKz
              : prev.user.balanceKz - amountKz,
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx, pickupCode };
    },
    [state.user.balanceKz, state.connectionMode]
  );

  const payKixikilaContribution = useCallback(
    (groupId: string, viaUssd = false): ActionResult => {
      const group = state.groups.find((g) => g.id === groupId);
      if (!group) return { ok: false, message: 'Grupo não encontrado.' };

      const me = group.members.find((m) => m.isMe);
      if (!me) return { ok: false, message: 'Não estás neste grupo.' };
      if (me.paidCurrentRound) {
        return { ok: false, message: 'Já pagaste a tua cota desta ronda.' };
      }

      if (group.contributionKz > state.user.balanceKz) {
        return {
          ok: false,
          message: 'O saldo principal não chega para pagar esta cota.',
        };
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: 'kixikila',
        title: group.name,
        subtitle: viaUssd
          ? `Cota da ronda ${group.currentRound} • USSD *404#`
          : `Cota da ronda ${group.currentRound}`,
        amountKz: -group.contributionKz,
        createdAt: new Date().toISOString(),
        isOffline: state.connectionMode !== 'online' || viaUssd,
        viaUssd,
        source: 'principal',
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz: prev.user.balanceKz - group.contributionKz,
        },
        groups: prev.groups.map((g) =>
          g.id !== groupId
            ? g
            : {
                ...g,
                members: g.members.map((m) =>
                  m.isMe ? { ...m, paidCurrentRound: true } : m
                ),
              }
        ),
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.groups, state.user.balanceKz, state.connectionMode]
  );

  const createKixikilaGroup = useCallback(
    (params: {
      name: string;
      contributionKz: number;
      frequency: 'semanal' | 'mensal';
      memberNames: string[];
    }): KixikilaGroup => {
      const cleanMembers = params.memberNames
        .map((n) => n.trim())
        .filter(Boolean);

      const members = [
        {
          id: `km-me-${Date.now()}`,
          name: state.user.name,
          phone: state.user.phone,
          order: 1,
          paidCurrentRound: false,
          receivedPayout: false,
          isMe: true,
        },
        ...cleanMembers.map((name, idx) => ({
          id: `km-${Date.now()}-${idx}`,
          name,
          phone: `+244 92${idx + 2} ${310 + idx * 17} ${410 + idx * 23}`,
          order: idx + 2,
          paidCurrentRound: idx % 2 === 0,
          receivedPayout: false,
        })),
      ];

      const newGroup: KixikilaGroup = {
        id: `grp-${Date.now()}`,
        name: params.name.trim(),
        contributionKz: params.contributionKz,
        frequency: params.frequency,
        nextPayoutDate:
          params.frequency === 'semanal'
            ? 'Próxima Sexta, 18h00'
            : 'Dia 30 deste mês',
        currentRound: 1,
        members,
      };

      setState((prev) => ({
        ...prev,
        groups: [newGroup, ...prev.groups],
      }));

      return newGroup;
    },
    [state.user.name, state.user.phone]
  );

  const topUpVirtualCard = useCallback(
    (amountUsd: number): ActionResult => {
      if (amountUsd <= 0) {
        return { ok: false, message: 'Escolha um valor em dólares.' };
      }
      const costKz = Math.round(amountUsd * state.virtualCard.exchangeRateKzPerUsd);
      if (costKz > state.user.balanceKz) {
        return {
          ok: false,
          message: 'O saldo principal não chega para carregar este valor em dólares.',
        };
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: 'card_topup',
        title: 'Carregamento Cartão Virtual',
        subtitle: `+$${amountUsd.toFixed(2).replace('.', ',')} USD`,
        amountKz: -costKz,
        amountUsd,
        createdAt: new Date().toISOString(),
        isOffline: false,
        source: 'principal',
      };

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          balanceKz: prev.user.balanceKz - costKz,
        },
        virtualCard: {
          ...prev.virtualCard,
          balanceUsd: Number((prev.virtualCard.balanceUsd + amountUsd).toFixed(2)),
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.user.balanceKz, state.virtualCard.exchangeRateKzPerUsd]
  );

  const spendVirtualCard = useCallback(
    (merchantLabel: string, amountUsd: number): ActionResult => {
      if (state.virtualCard.frozen) {
        return {
          ok: false,
          message: 'O cartão está bloqueado. Desbloqueia primeiro para pagar.',
        };
      }
      if (amountUsd > state.virtualCard.balanceUsd) {
        return {
          ok: false,
          message: 'O saldo em dólares do cartão não chega. Carrega primeiro em Kwanzas.',
        };
      }

      const approxKz = Math.round(amountUsd * state.virtualCard.exchangeRateKzPerUsd);
      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        type: 'card_spend',
        title: merchantLabel,
        subtitle: `Cartão Virtual ($${amountUsd.toFixed(2).replace('.', ',')})`,
        amountKz: -approxKz,
        amountUsd: -amountUsd,
        createdAt: new Date().toISOString(),
        isOffline: false,
        source: 'virtual_card',
      };

      setState((prev) => ({
        ...prev,
        virtualCard: {
          ...prev.virtualCard,
          balanceUsd: Number((prev.virtualCard.balanceUsd - amountUsd).toFixed(2)),
        },
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.virtualCard.frozen, state.virtualCard.balanceUsd, state.virtualCard.exchangeRateKzPerUsd]
  );

  const toggleFreezeCard = useCallback(() => {
    setState((prev) => ({
      ...prev,
      virtualCard: {
        ...prev.virtualCard,
        frozen: !prev.virtualCard.frozen,
      },
    }));
  }, []);

  return {
    state,
    completeOnboarding,
    setConnectionMode,
    toggleHideBalances,
    resetDemoData,
    moveOfflinePocket,
    sendMoney,
    simulateReceiveMoney,
    payMerchant,
    agentOperation,
    payKixikilaContribution,
    createKixikilaGroup,
    topUpVirtualCard,
    spendVirtualCard,
    toggleFreezeCard,
  };
}
