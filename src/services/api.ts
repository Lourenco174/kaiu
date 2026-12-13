import {
  AgentLocation,
  Contact,
  FeeSchedule,
  KixikilaGroup,
  Merchant,
  PendingOfflineOp,
  Transaction,
  VerifiedReceipt,
  VirtualCard,
} from '../types/kaiu';

export interface ServerAccountPayload {
  name: string;
  phone: string;
  digits: string;
  balanceKz: number;
  offlineBalanceKz: number;
  onboarded: boolean;
  kycTier?: 'tier_1' | 'tier_2';
  kycTierLabel?: string;
  dailyOutflowKz?: number;
  dailyLimitKz?: number;
  singleTxLimitKz?: number;
  maxBalanceKz?: number;
  lastSecurityAlert?: string | null;
  feeSchedule?: FeeSchedule;
  virtualCard: VirtualCard;
  transactions: Transaction[];
}

export interface WalletSyncResponse {
  ok: boolean;
  message?: string;
  code?: string;
  locked?: boolean;
  retryAfterSeconds?: number;
  token?: string;
  account?: ServerAccountPayload;
  contacts?: Contact[];
  groups?: KixikilaGroup[];
  agents?: AgentLocation[];
  merchants?: Merchant[];
  transaction?: Transaction;
  pickupCode?: string;
  receiptCode?: string;
  recipientName?: string;
  recipientRegistered?: boolean;
  payoutRecipientName?: string;
  group?: KixikilaGroup;
  synced?: number;
  duplicatesIgnored?: number;
}

export interface CatalogResponse {
  ok: boolean;
  agents?: AgentLocation[];
  merchants?: Merchant[];
  feeSchedule?: FeeSchedule;
  minTransferKz?: number;
}

export interface CardRevealResponse {
  ok: boolean;
  numberFull?: string;
  cvv?: string;
  expiresInSeconds?: number;
  locked?: boolean;
  message?: string;
}

export interface VerifyReceiptResponse {
  ok: boolean;
  valid?: boolean;
  receipt?: VerifiedReceipt;
  message?: string;
}

function getDeviceId(): string {
  try {
    const key = 'kaiu_device_id';
    let id = window.localStorage.getItem(key);
    if (!id) {
      const rand = Math.random().toString(36).slice(2, 10);
      id = `dev-${Date.now().toString(36)}-${rand}`;
      window.localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'dev-web';
  }
}

async function apiJson<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; token?: string | null; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-KAIU-Device': getDeviceId(),
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method: options.method || (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({
    ok: false,
    message: 'Sem resposta do servidor. Verifica a tua ligação.',
  }))) as T;

  return data;
}

export const kaiuApi = {
  getCatalog() {
    return apiJson<CatalogResponse>('/api/catalog', { method: 'GET' });
  },

  verifyReceipt(code: string) {
    return apiJson<VerifyReceiptResponse>(
      `/api/verify?code=${encodeURIComponent(code.trim().toUpperCase())}`,
      { method: 'GET' }
    );
  },

  // P0 #4: Only validates Angolan phone format cleanly (no existence/name/balance enumeration)
  checkPhone(phone: string) {
    return apiJson<{
      ok: boolean;
      phone?: string;
      message?: string;
    }>('/api/auth', {
      body: { action: 'check_phone', phone },
    });
  },

  register(phone: string, name: string, pin: string) {
    return apiJson<WalletSyncResponse>('/api/auth', {
      body: { action: 'register', phone, name, pin },
    });
  },

  login(phone: string, pin: string) {
    return apiJson<WalletSyncResponse>('/api/auth', {
      body: { action: 'login', phone, pin },
    });
  },

  changePin(token: string, currentPin: string, newPin: string) {
    return apiJson<{ ok: boolean; locked?: boolean; message?: string }>('/api/auth', {
      token,
      body: { action: 'change_pin', currentPin, newPin },
    });
  },

  getWallet(token: string) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      method: 'GET',
      token,
    });
  },

  lookupPhone(token: string, phone: string) {
    return apiJson<{
      ok: boolean;
      registered?: boolean;
      name?: string;
      phone?: string;
      digits?: string;
      message?: string;
    }>(`/api/lookup?phone=${encodeURIComponent(phone)}`, {
      method: 'GET',
      token,
    });
  },

  transfer(
    token: string,
    payload: {
      clientRequestId?: string;
      recipientPhone: string;
      recipientName?: string;
      amountKz: number;
      pin: string;
      useOfflinePocket?: boolean;
      viaUssd?: boolean;
      note?: string;
    }
  ) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'transfer', ...payload },
    });
  },

  movePocket(
    token: string,
    direction: 'to_offline' | 'to_main',
    amountKz: number
  ) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'pocket_move', direction, amountKz },
    });
  },

  payMerchant(
    token: string,
    payload: {
      merchantName: string;
      location: string;
      amountKz: number;
      pin: string;
      useOfflinePocket?: boolean;
      viaUssd?: boolean;
    }
  ) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'pay_merchant', ...payload },
    });
  },

  agentOp(
    token: string,
    payload: {
      mode: 'deposit' | 'withdraw';
      agentName: string;
      market: string;
      amountKz: number;
      pin: string;
      viaUssd?: boolean;
    }
  ) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'agent_op', ...payload },
    });
  },

  cardReveal(token: string, pin: string) {
    return apiJson<CardRevealResponse>('/api/wallet', {
      token,
      body: { action: 'card_reveal', pin },
    });
  },

  cardTopUp(token: string, amountUsd: number) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'card_topup', amountUsd },
    });
  },

  cardSpend(token: string, merchantLabel: string, amountUsd: number) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'card_spend', merchantLabel, amountUsd },
    });
  },

  cardToggleFreeze(token: string) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'card_freeze' },
    });
  },

  cardSetTheme(token: string, theme: 'emerald' | 'obsidian' | 'sage') {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'card_theme', theme },
    });
  },

  syncOffline(token: string, items: PendingOfflineOp[]) {
    return apiJson<WalletSyncResponse>('/api/wallet', {
      token,
      body: { action: 'sync_offline', items },
    });
  },

  createGroup(
    token: string,
    payload: {
      name: string;
      contributionKz: number;
      frequency: 'semanal' | 'mensal';
      memberPhones: string[];
    }
  ) {
    return apiJson<WalletSyncResponse>('/api/groups', {
      token,
      body: { action: 'create', ...payload },
    });
  },

  joinGroup(token: string, inviteCode: string) {
    return apiJson<WalletSyncResponse>('/api/groups', {
      token,
      body: { action: 'join', inviteCode },
    });
  },

  payGroup(token: string, groupId: string, pin: string, viaUssd = false) {
    return apiJson<WalletSyncResponse>('/api/groups', {
      token,
      body: { action: 'pay', groupId, pin, viaUssd },
    });
  },
};
