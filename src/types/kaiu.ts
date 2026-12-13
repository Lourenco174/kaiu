export type ConnectionMode = 'online' | 'no_data' | 'offline';

export type MainTab = 'home' | 'send' | 'groups' | 'agents' | 'profile';

export type ScreenRoute =
  | 'splash'
  | 'onboarding'
  | 'home'
  | 'send'
  | 'receive'
  | 'pay'
  | 'agents'
  | 'groups'
  | 'card'
  | 'history'
  | 'profile';

export type TransactionType =
  | 'send'
  | 'receive'
  | 'pay_merchant'
  | 'agent_deposit'
  | 'agent_withdraw'
  | 'kixikila'
  | 'card_topup'
  | 'card_spend'
  | 'pocket_move';

export interface UserProfile {
  name: string;
  phone: string;
  digits: string;
  balanceKz: number;
  offlineBalanceKz: number;
  onboarded: boolean;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  note: string;
  initials: string;
  isSelf?: boolean;
}

export interface AgentLocation {
  id: string;
  name: string;
  market: string;
  neighborhood: string;
  distanceLabel: string;
  walkTime: string;
  openUntil: string;
  availableCashKz: number;
  phone: string;
}

export interface Merchant {
  id: string;
  name: string;
  category: string;
  location: string;
  suggestedAmountKz: number;
  qrCodeId: string;
}

export interface KixikilaMember {
  id: string;
  digits: string;
  name: string;
  phone: string;
  order: number;
  paidCurrentRound: boolean;
  receivedPayout: boolean;
  isMe?: boolean;
}

export interface KixikilaGroup {
  id: string;
  inviteCode: string;
  name: string;
  contributionKz: number;
  frequency: 'semanal' | 'mensal';
  nextPayoutDate: string;
  currentRound: number;
  creatorDigits: string;
  members: KixikilaMember[];
}

export type CardTheme = 'emerald' | 'obsidian' | 'sage';

export interface VirtualCard {
  balanceUsd: number;
  cardholder: string;
  numberFull: string;
  last4: string;
  expiry: string;
  cvv: string;
  frozen: boolean;
  exchangeRateKzPerUsd: number;
  theme?: CardTheme;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  subtitle: string;
  amountKz: number;
  amountUsd?: number;
  createdAt: string;
  isOffline: boolean;
  viaUssd?: boolean;
  source: 'principal' | 'offline_pocket' | 'virtual_card';
  pickupCode?: string;
}

export interface PendingOfflineOp {
  id: string;
  kind: 'transfer' | 'pay_merchant';
  recipientPhone?: string;
  recipientName?: string;
  merchantName?: string;
  location?: string;
  amountKz: number;
  createdAt: string;
}

export interface KaiuCelebration {
  title: string;
  amountLabel: string;
  recipientLabel: string;
  voiceText: string;
  subDetail?: string;
  pickupCode?: string;
  isOffline?: boolean;
}

export interface KaiuState {
  version: number;
  token: string | null;
  offlinePinVerifier: string | null;
  user: UserProfile;
  connectionMode: ConnectionMode;
  hideBalances: boolean;
  contacts: Contact[];
  agents: AgentLocation[];
  merchants: Merchant[];
  groups: KixikilaGroup[];
  virtualCard: VirtualCard;
  transactions: Transaction[];
  pendingOfflineOps: PendingOfflineOp[];
  lastSyncedAt: string | null;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
  transaction?: Transaction;
  pickupCode?: string;
  recipientName?: string;
  recipientRegistered?: boolean;
  payoutRecipientName?: string;
  group?: KixikilaGroup;
}
