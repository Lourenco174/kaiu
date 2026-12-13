import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActionResult,
  CardTheme,
  ConnectionMode,
  KaiuState,
  KixikilaGroup,
  PendingOfflineOp,
  Transaction,
} from '../types/kaiu';
import {
  CardRevealResponse,
  kaiuApi,
  VerifyReceiptResponse,
  WalletSyncResponse,
} from '../services/api';

const STORAGE_KEY = 'kaiu_prod_state_v2';
const STATE_VERSION = 2;

const DEFAULT_AGENTS = [
  {
    id: 'ag-congolenses',
    name: 'Agente Tia Rosa',
    market: 'Mercado dos Congolenses',
    neighborhood: 'Rangel, Luanda',
    distanceLabel: '180 m',
    walkTime: '2 min a pé',
    openUntil: '19h00',
    availableCashKz: 450000,
    phone: '+244 922 104 320',
  },
  {
    id: 'ag-zango',
    name: 'Kiosque União',
    market: 'Zango',
    neighborhood: 'Zango 3 • Paragem Central',
    distanceLabel: '650 m',
    walkTime: '8 min a pé',
    openUntil: '20h00',
    availableCashKz: 280000,
    phone: '+244 926 883 110',
  },
  {
    id: 'ag-kikolo',
    name: 'Agente Papa Mateus',
    market: 'Kikolo',
    neighborhood: 'Entrada Sul do Mercado',
    distanceLabel: '1,2 km',
    walkTime: '14 min a pé',
    openUntil: '18h30',
    availableCashKz: 600000,
    phone: '+244 923 771 450',
  },
  {
    id: 'ag-cazenga',
    name: 'Loja Esperança',
    market: 'Cazenga',
    neighborhood: 'Hoji-ya-Henda • Rua 5',
    distanceLabel: '2,1 km',
    walkTime: '22 min a pé',
    openUntil: '19h30',
    availableCashKz: 350000,
    phone: '+244 934 219 008',
  },
];

const DEFAULT_MERCHANTS = [
  {
    id: 'm-domingas',
    name: 'Banca da Mamã Domingas',
    category: 'Frescos e cereais',
    location: 'Mercado dos Congolenses',
    suggestedAmountKz: 3500,
    qrCodeId: 'KAIU-MRCH-01',
  },
  {
    id: 'm-cantina',
    name: 'Cantina Sabor do Bairro',
    category: 'Comida pronta',
    location: 'Zango 3',
    suggestedAmountKz: 2000,
    qrCodeId: 'KAIU-MRCH-02',
  },
  {
    id: 'm-farmacia',
    name: 'Farmácia Saúde Viva',
    category: 'Medicamentos',
    location: 'Cazenga',
    suggestedAmountKz: 4800,
    qrCodeId: 'KAIU-MRCH-03',
  },
  {
    id: 'm-tecidos',
    name: 'Loja de Capulanas Kikolo',
    category: 'Tecidos e roupa',
    location: 'Mercado do Kikolo',
    suggestedAmountKz: 7500,
    qrCodeId: 'KAIU-MRCH-04',
  },
];

async function computePinVerifier(digits: string, pin: string): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const data = new TextEncoder().encode(`kaiu-ao-pin:${digits}:${pin}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

function createEmptyState(): KaiuState {
  return {
    version: STATE_VERSION,
    token: null,
    offlinePinVerifier: null,
    user: {
      name: '',
      phone: '',
      digits: '',
      balanceKz: 0,
      offlineBalanceKz: 0,
      onboarded: false,
      kycTier: 'tier_1',
      kycTierLabel: 'Escalão 1 — Só telemóvel',
      dailyOutflowKz: 0,
      dailyLimitKz: 50000,
      singleTxLimitKz: 30000,
      maxBalanceKz: 250000,
      lastSecurityAlert: null,
    },
    connectionMode:
      typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online',
    hideBalances: false,
    contacts: [],
    agents: DEFAULT_AGENTS,
    merchants: DEFAULT_MERCHANTS,
    groups: [],
    virtualCard: {
      balanceUsd: 0,
      cardholder: 'CLIENTE KAIU',
      last4: '0000',
      expiry: '09/29',
      frozen: false,
      exchangeRateKzPerUsd: 915,
      theme: 'emerald',
    },
    transactions: [],
    pendingOfflineOps: [],
    lastSyncedAt: null,
  };
}

function sanitizeCardSnapshot(
  raw: Partial<KaiuState['virtualCard']> | undefined
): KaiuState['virtualCard'] {
  return {
    balanceUsd: Number(raw?.balanceUsd) || 0,
    cardholder: raw?.cardholder || 'CLIENTE KAIU',
    last4: raw?.last4 || '0000',
    expiry: raw?.expiry || '09/29',
    frozen: Boolean(raw?.frozen),
    exchangeRateKzPerUsd: Number(raw?.exchangeRateKzPerUsd) || 915,
    theme: raw?.theme || 'emerald',
  };
}

function loadState(): KaiuState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as KaiuState;
    if (!parsed || parsed.version !== STATE_VERSION || !parsed.user) {
      return createEmptyState();
    }
    return {
      ...createEmptyState(),
      ...parsed,
      // P0 #3: Defensively purge any legacy persisted PAN/CVV
      virtualCard: sanitizeCardSnapshot(parsed.virtualCard),
      agents: parsed.agents?.length ? parsed.agents : DEFAULT_AGENTS,
      merchants: parsed.merchants?.length ? parsed.merchants : DEFAULT_MERCHANTS,
    };
  } catch {
    return createEmptyState();
  }
}

function decorateGroupsForUser(
  groups: KixikilaGroup[] | undefined,
  myDigits: string
): KixikilaGroup[] {
  if (!groups) return [];
  return groups.map((g) => ({
    ...g,
    members: g.members.map((m) => ({
      ...m,
      isMe: m.digits === myDigits,
    })),
  }));
}

export function useKaiuStore(onIncomingTransfer?: (tx: Transaction) => void) {
  const [state, setState] = useState<KaiuState>(() => loadState());
  const [syncing, setSyncing] = useState(false);
  const flushingOfflineRef = useRef(false);
  const seenIncomingIdsRef = useRef<Set<string>>(
    new Set(state.transactions.map((t) => t.id))
  );
  const onIncomingRef = useRef(onIncomingTransfer);
  onIncomingRef.current = onIncomingTransfer;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Fetch static catalog (agents, merchants, fees) once via cacheable /api/catalog
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    let cancelled = false;
    void kaiuApi
      .getCatalog()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setState((prev) => ({
          ...prev,
          agents: res.agents?.length ? res.agents : prev.agents,
          merchants: res.merchants?.length ? res.merchants : prev.merchants,
          feeSchedule: res.feeSchedule || prev.feeSchedule,
        }));
      })
      .catch(() => {
        // Keep cached defaults cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyServerSnapshot = useCallback(
    (res: WalletSyncResponse, tokenOverride?: string | null, detectIncoming = false) => {
      if (!res.ok) return;

      if (detectIncoming && res.account?.transactions) {
        const newReceive = res.account.transactions.find(
          (tx) => tx.type === 'receive' && !seenIncomingIdsRef.current.has(tx.id)
        );
        for (const tx of res.account.transactions) {
          seenIncomingIdsRef.current.add(tx.id);
        }
        if (newReceive) {
          onIncomingRef.current?.(newReceive);
        }
      } else if (res.account?.transactions) {
        for (const tx of res.account.transactions) {
          seenIncomingIdsRef.current.add(tx.id);
        }
      }

      setState((prev) => {
        const nextToken = tokenOverride !== undefined ? tokenOverride : prev.token;
        const myDigits = res.account?.digits || prev.user.digits;
        return {
          ...prev,
          token: nextToken,
          user: res.account
            ? {
                name: res.account.name,
                phone: res.account.phone,
                digits: res.account.digits,
                balanceKz: res.account.balanceKz,
                offlineBalanceKz: res.account.offlineBalanceKz,
                onboarded: true,
                kycTier: res.account.kycTier ?? prev.user.kycTier,
                kycTierLabel: res.account.kycTierLabel ?? prev.user.kycTierLabel,
                dailyOutflowKz: res.account.dailyOutflowKz ?? prev.user.dailyOutflowKz,
                dailyLimitKz: res.account.dailyLimitKz ?? prev.user.dailyLimitKz,
                singleTxLimitKz: res.account.singleTxLimitKz ?? prev.user.singleTxLimitKz,
                maxBalanceKz: res.account.maxBalanceKz ?? prev.user.maxBalanceKz,
                lastSecurityAlert:
                  res.account.lastSecurityAlert !== undefined
                    ? res.account.lastSecurityAlert
                    : prev.user.lastSecurityAlert,
              }
            : prev.user,
          feeSchedule: res.account?.feeSchedule || prev.feeSchedule,
          virtualCard: res.account?.virtualCard
            ? sanitizeCardSnapshot(res.account.virtualCard)
            : prev.virtualCard,
          transactions: res.account?.transactions || prev.transactions,
          contacts: res.contacts ?? prev.contacts,
          groups: res.groups
            ? decorateGroupsForUser(res.groups, myDigits)
            : prev.groups,
          agents: res.agents?.length ? res.agents : prev.agents,
          merchants: res.merchants?.length ? res.merchants : prev.merchants,
          lastSyncedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  // Sync wallet + flush offline queue when online (strictly idempotent on server + locked client flush)
  const syncNow = useCallback(
    async (detectIncoming = true) => {
      if (!state.token) return;
      if (state.connectionMode === 'offline') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      setSyncing(true);
      try {
        if (state.pendingOfflineOps.length > 0 && !flushingOfflineRef.current) {
          flushingOfflineRef.current = true;
          try {
            const batch = [...state.pendingOfflineOps];
            const sentIds = new Set(batch.map((b) => b.id));
            const syncRes = await kaiuApi.syncOffline(state.token, batch);
            if (syncRes.ok) {
              setState((prev) => ({
                ...prev,
                pendingOfflineOps: prev.pendingOfflineOps.filter(
                  (op) => !sentIds.has(op.id)
                ),
              }));
              applyServerSnapshot(syncRes, undefined, false);
            }
          } finally {
            flushingOfflineRef.current = false;
          }
        }

        const res = await kaiuApi.getWallet(state.token);
        if (res.ok) {
          applyServerSnapshot(res, undefined, detectIncoming);
        }
      } catch {
        // Keep cached snapshot cleanly if network drops
      } finally {
        setSyncing(false);
      }
    },
    [state.token, state.connectionMode, state.pendingOfflineOps, applyServerSnapshot]
  );

  // Automatic real-time polling every 4.5s while logged in & online
  useEffect(() => {
    if (!state.token || state.connectionMode === 'offline') return;

    void syncNow(false);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNow(true);
      }
    }, 4500);

    const handleOnline = () => {
      setState((prev) => ({ ...prev, connectionMode: 'online' }));
      void syncNow(true);
    };
    const handleOffline = () => {
      setState((prev) => ({ ...prev, connectionMode: 'offline' }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [state.token, state.connectionMode, syncNow]);

  const checkPhone = useCallback((phone: string) => {
    return kaiuApi.checkPhone(phone);
  }, []);

  const verifyReceipt = useCallback((code: string): Promise<VerifyReceiptResponse> => {
    return kaiuApi.verifyReceipt(code);
  }, []);

  const registerAccount = useCallback(
    async (phone: string, name: string, pin: string): Promise<ActionResult> => {
      try {
        const res = await kaiuApi.register(phone, name, pin);
        if (!res.ok || !res.token) {
          return {
            ok: false,
            code: res.code,
            message: res.message || 'Não foi possível criar a tua conta.',
          };
        }
        const verifier = await computePinVerifier(res.account?.digits || '', pin);
        seenIncomingIdsRef.current = new Set(
          (res.account?.transactions || []).map((t) => t.id)
        );
        applyServerSnapshot(res, res.token, false);
        if (verifier) {
          setState((prev) => ({ ...prev, offlinePinVerifier: verifier }));
        }
        return { ok: true };
      } catch {
        return {
          ok: false,
          message: 'Sem ligação à internet para criar a conta. Tenta outra vez.',
        };
      }
    },
    [applyServerSnapshot]
  );

  const loginAccount = useCallback(
    async (phone: string, pin: string): Promise<ActionResult> => {
      try {
        const res = await kaiuApi.login(phone, pin);
        if (!res.ok || !res.token) {
          return {
            ok: false,
            locked: res.locked,
            retryAfterSeconds: res.retryAfterSeconds,
            message: res.message || 'Não foi possível entrar. Verifica o número e o PIN.',
          };
        }
        const verifier = await computePinVerifier(res.account?.digits || '', pin);
        seenIncomingIdsRef.current = new Set(
          (res.account?.transactions || []).map((t) => t.id)
        );
        applyServerSnapshot(res, res.token, false);
        if (verifier) {
          setState((prev) => ({ ...prev, offlinePinVerifier: verifier }));
        }
        return { ok: true };
      } catch {
        return {
          ok: false,
          message: 'Sem ligação à internet para entrar. Tenta outra vez.',
        };
      }
    },
    [applyServerSnapshot]
  );

  const logout = useCallback(() => {
    seenIncomingIdsRef.current.clear();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setState(createEmptyState());
  }, []);

  const unlockWithPin = useCallback(
    async (pin: string): Promise<ActionResult> => {
      if (!state.user.phone || !state.user.digits) {
        return { ok: false, message: 'Sessão não encontrada. Entra com o teu número.' };
      }

      const offlineNow =
        state.connectionMode === 'offline' ||
        (typeof navigator !== 'undefined' && !navigator.onLine);

      if (offlineNow) {
        if (!state.offlinePinVerifier) {
          return {
            ok: false,
            message: 'Liga a internet uma vez para confirmar o teu PIN.',
          };
        }
        const candidate = await computePinVerifier(state.user.digits, pin);
        if (candidate && candidate === state.offlinePinVerifier) {
          return { ok: true };
        }
        return { ok: false, message: 'PIN errado. Tenta outra vez.' };
      }

      try {
        const res = await kaiuApi.login(state.user.phone, pin);
        if (!res.ok || !res.token) {
          return {
            ok: false,
            locked: res.locked,
            retryAfterSeconds: res.retryAfterSeconds,
            message: res.message || 'PIN errado. Tenta outra vez.',
          };
        }
        const verifier = await computePinVerifier(state.user.digits, pin);
        applyServerSnapshot(res, res.token, true);
        if (verifier) {
          setState((prev) => ({ ...prev, offlinePinVerifier: verifier }));
        }
        return { ok: true };
      } catch {
        if (state.offlinePinVerifier) {
          const candidate = await computePinVerifier(state.user.digits, pin);
          if (candidate && candidate === state.offlinePinVerifier) {
            setState((prev) => ({ ...prev, connectionMode: 'offline' }));
            return { ok: true };
          }
        }
        return { ok: false, message: 'Sem ligação agora. Tenta outra vez.' };
      }
    },
    [
      state.user.phone,
      state.user.digits,
      state.connectionMode,
      state.offlinePinVerifier,
      applyServerSnapshot,
    ]
  );

  const changePin = useCallback(
    async (currentPin: string, newPin: string): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.changePin(state.token, currentPin, newPin);
        if (res.ok && state.user.digits) {
          const verifier = await computePinVerifier(state.user.digits, newPin);
          if (verifier) {
            setState((prev) => ({ ...prev, offlinePinVerifier: verifier }));
          }
        }
        return { ok: res.ok, locked: res.locked, message: res.message };
      } catch {
        return { ok: false, message: 'Sem ligação para alterar o PIN agora.' };
      }
    },
    [state.token, state.user.digits]
  );

  const lookupRecipient = useCallback(
    async (phone: string) => {
      if (!state.token) {
        return { ok: false, message: 'Entra na tua conta primeiro.' };
      }
      if (state.connectionMode === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return {
          ok: true,
          registered: false,
          name: phone,
          phone,
        };
      }
      try {
        return await kaiuApi.lookupPhone(state.token, phone);
      } catch {
        return { ok: true, registered: false, name: phone, phone };
      }
    },
    [state.token, state.connectionMode]
  );

  const setConnectionMode = useCallback((mode: ConnectionMode) => {
    setState((prev) => ({ ...prev, connectionMode: mode }));
  }, []);

  const toggleHideBalances = useCallback(() => {
    setState((prev) => ({ ...prev, hideBalances: !prev.hideBalances }));
  }, []);

  const moveOfflinePocket = useCallback(
    async (direction: 'to_offline' | 'to_main', amountKz: number): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.movePocket(state.token, direction, amountKz);
        if (!res.ok) return { ok: false, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return { ok: true, transaction: res.transaction };
      } catch {
        return { ok: false, message: 'Precisas de ligação para carregar o Bolso Offline.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const sendMoney = useCallback(
    async (params: {
      recipientName: string;
      recipientPhone: string;
      amountKz: number;
      pin: string;
      useOfflinePocket?: boolean;
      viaUssd?: boolean;
      note?: string;
    }): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };

      const offlineNow =
        state.connectionMode === 'offline' ||
        (typeof navigator !== 'undefined' && !navigator.onLine);

      if (offlineNow) {
        if (params.amountKz > state.user.offlineBalanceKz) {
          return {
            ok: false,
            message: 'O Bolso Offline não chega para este envio sem rede.',
          };
        }
        const now = new Date().toISOString();
        const opId = `tx-off-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const op: PendingOfflineOp = {
          id: opId,
          kind: 'transfer',
          recipientPhone: params.recipientPhone,
          recipientName: params.recipientName,
          amountKz: params.amountKz,
          createdAt: now,
        };
        const localTx: Transaction = {
          id: opId,
          type: 'send',
          title: params.recipientName,
          subtitle: `Bolso Offline (aguarda rede) • ${params.recipientPhone}`,
          amountKz: -params.amountKz,
          createdAt: now,
          isOffline: true,
          viaUssd: Boolean(params.viaUssd),
          source: 'offline_pocket',
        };
        seenIncomingIdsRef.current.add(opId);
        setState((prev) => ({
          ...prev,
          user: {
            ...prev.user,
            offlineBalanceKz: prev.user.offlineBalanceKz - params.amountKz,
          },
          transactions: [localTx, ...prev.transactions],
          pendingOfflineOps: [...prev.pendingOfflineOps, op],
        }));
        return { ok: true, transaction: localTx, recipientName: params.recipientName };
      }

      try {
        const clientRequestId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const res = await kaiuApi.transfer(state.token, {
          ...params,
          clientRequestId,
        });
        if (!res.ok) return { ok: false, locked: res.locked, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return {
          ok: true,
          transaction: res.transaction,
          receiptCode: res.receiptCode || res.transaction?.receiptCode,
          recipientName: res.recipientName,
          recipientRegistered: res.recipientRegistered,
        };
      } catch {
        return {
          ok: false,
          message: 'Ligação fraca. Tenta novamente ou usa o Modo Offline.',
        };
      }
    },
    [state.token, state.connectionMode, state.user.offlineBalanceKz, applyServerSnapshot]
  );

  const payMerchant = useCallback(
    async (params: {
      merchantName: string;
      location: string;
      amountKz: number;
      pin: string;
      viaUssd?: boolean;
    }): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };

      const offlineNow =
        state.connectionMode === 'offline' ||
        (typeof navigator !== 'undefined' && !navigator.onLine);

      if (offlineNow) {
        if (params.amountKz > state.user.offlineBalanceKz) {
          return {
            ok: false,
            message: 'O Bolso Offline não chega para este pagamento sem rede.',
          };
        }
        const now = new Date().toISOString();
        const opId = `tx-off-m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const op: PendingOfflineOp = {
          id: opId,
          kind: 'pay_merchant',
          merchantName: params.merchantName,
          location: params.location,
          amountKz: params.amountKz,
          createdAt: now,
        };
        const localTx: Transaction = {
          id: opId,
          type: 'pay_merchant',
          title: params.merchantName,
          subtitle: `Pago no Bolso Offline • ${params.location}`,
          amountKz: -params.amountKz,
          createdAt: now,
          isOffline: true,
          viaUssd: Boolean(params.viaUssd),
          source: 'offline_pocket',
        };
        seenIncomingIdsRef.current.add(opId);
        setState((prev) => ({
          ...prev,
          user: {
            ...prev.user,
            offlineBalanceKz: prev.user.offlineBalanceKz - params.amountKz,
          },
          transactions: [localTx, ...prev.transactions],
          pendingOfflineOps: [...prev.pendingOfflineOps, op],
        }));
        return { ok: true, transaction: localTx };
      }

      try {
        const res = await kaiuApi.payMerchant(state.token, {
          ...params,
          useOfflinePocket: state.connectionMode !== 'online' || Boolean(params.viaUssd),
        });
        if (!res.ok) return { ok: false, locked: res.locked, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return {
          ok: true,
          transaction: res.transaction,
          receiptCode: res.receiptCode || res.transaction?.receiptCode,
        };
      } catch {
        return { ok: false, message: 'Não foi possível concluir o pagamento agora.' };
      }
    },
    [state.token, state.connectionMode, state.user.offlineBalanceKz, applyServerSnapshot]
  );

  const agentOperation = useCallback(
    async (params: {
      mode: 'deposit' | 'withdraw';
      agentName: string;
      market: string;
      amountKz: number;
      pin: string;
      viaUssd?: boolean;
    }): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.agentOp(state.token, params);
        if (!res.ok) return { ok: false, locked: res.locked, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return {
          ok: true,
          transaction: res.transaction,
          pickupCode: res.pickupCode,
          receiptCode: res.receiptCode || res.transaction?.receiptCode,
        };
      } catch {
        return { ok: false, message: 'Sem ligação para falar com o agente agora.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const createKixikilaGroup = useCallback(
    async (params: {
      name: string;
      contributionKz: number;
      frequency: 'semanal' | 'mensal';
      memberPhones: string[];
    }): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.createGroup(state.token, params);
        if (!res.ok) return { ok: false, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return { ok: true, group: res.group };
      } catch {
        return { ok: false, message: 'Não foi possível criar o grupo agora.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const joinKixikilaGroup = useCallback(
    async (inviteCode: string): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.joinGroup(state.token, inviteCode);
        if (!res.ok) return { ok: false, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return { ok: true, group: res.group };
      } catch {
        return { ok: false, message: 'Não foi possível entrar no grupo agora.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const payKixikilaContribution = useCallback(
    async (groupId: string, pin: string, viaUssd = false): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.payGroup(state.token, groupId, pin, viaUssd);
        if (!res.ok) return { ok: false, locked: res.locked, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return {
          ok: true,
          payoutRecipientName: res.payoutRecipientName,
          receiptCode: res.receiptCode,
        };
      } catch {
        return { ok: false, message: 'Não foi possível pagar a cota agora.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const revealVirtualCard = useCallback(
    async (pin: string): Promise<CardRevealResponse> => {
      if (!state.token) {
        return { ok: false, message: 'Entra na tua conta primeiro.' };
      }
      try {
        return await kaiuApi.cardReveal(state.token, pin);
      } catch {
        return { ok: false, message: 'Sem ligação para revelar os dados do cartão.' };
      }
    },
    [state.token]
  );

  const topUpVirtualCard = useCallback(
    async (amountUsd: number): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.cardTopUp(state.token, amountUsd);
        if (!res.ok) return { ok: false, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return { ok: true, transaction: res.transaction };
      } catch {
        return { ok: false, message: 'Não foi possível carregar o cartão agora.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const spendVirtualCard = useCallback(
    async (merchantLabel: string, amountUsd: number): Promise<ActionResult> => {
      if (!state.token) return { ok: false, message: 'Entra na tua conta primeiro.' };
      try {
        const res = await kaiuApi.cardSpend(state.token, merchantLabel, amountUsd);
        if (!res.ok) return { ok: false, message: res.message };
        applyServerSnapshot(res, undefined, false);
        return { ok: true, transaction: res.transaction };
      } catch {
        return { ok: false, message: 'Não foi possível concluir o pagamento agora.' };
      }
    },
    [state.token, applyServerSnapshot]
  );

  const toggleFreezeCard = useCallback(async () => {
    if (!state.token) return;
    try {
      const res = await kaiuApi.cardToggleFreeze(state.token);
      if (res.ok) applyServerSnapshot(res, undefined, false);
    } catch {
      // ignore
    }
  }, [state.token, applyServerSnapshot]);

  const setCardTheme = useCallback(
    async (theme: CardTheme) => {
      setState((prev) => ({
        ...prev,
        virtualCard: {
          ...prev.virtualCard,
          theme,
        },
      }));
      if (!state.token) return;
      try {
        const res = await kaiuApi.cardSetTheme(state.token, theme);
        if (res.ok) applyServerSnapshot(res, undefined, false);
      } catch {
        // Keep optimistic local preference cleanly
      }
    },
    [state.token, applyServerSnapshot]
  );

  return {
    state,
    syncing,
    syncNow,
    checkPhone,
    verifyReceipt,
    registerAccount,
    loginAccount,
    unlockWithPin,
    logout,
    changePin,
    lookupRecipient,
    setConnectionMode,
    toggleHideBalances,
    moveOfflinePocket,
    sendMoney,
    payMerchant,
    agentOperation,
    payKixikilaContribution,
    createKixikilaGroup,
    joinKixikilaGroup,
    revealVirtualCard,
    topUpVirtualCard,
    spendVirtualCard,
    toggleFreezeCard,
    setCardTheme,
  };
}
