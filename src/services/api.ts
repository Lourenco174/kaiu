import {
  AgentLocation,
  Contact,
  KixikilaGroup,
  Merchant,
  PendingOfflineOp,
  Transaction,
  VirtualCard,
} from '../types/kaiu';

export interface ServerAccountPayload {
  name: string;
  phone: string;
  digits: string;
  balanceKz: number;
  offlineBalanceKz: number;
  onboarded: boolean;
  virtualCard: VirtualCard;
  transactions: Transaction[];
}

export interface WalletSyncResponse {
  ok: boolean;
  message?: string;
  token?: string;
  account?: ServerAccountPayload;
  contacts?: Contact[];
  groups?: KixikilaGroup[];
  agents?: AgentLocation[];
  merchants?: Merchant[];
  transaction?: Transaction;
  pickupCode?: string;
  recipientName?: string;
  recipientRegistered?: boolean;
  payoutRecipientName?: string;
  group?: KixikilaGroup;
  synced?: number;
  code?: string;
}

async function apiJson<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; token?: string | null; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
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
  checkPhone(phone: string) {
    return apiJson<{
      ok: boolean;
      exists?: boolean;
      firstName?: string;
      phone?: string;
      hasPendingBalance?: boolean;
      pendingBalanceKz?: number;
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
    return apiJson<{ ok: boolean; message?: string }>('/api/auth', {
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
