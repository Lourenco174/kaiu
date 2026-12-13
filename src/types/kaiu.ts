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
  | 'profile'
  | 'verify';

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

export interface FeeRule {
  standardPercent: number;
  promoActive: boolean;
  activePercent: number;
  label: string;
}

export interface FeeSchedule {
  p2p_send: FeeRule;
  merchant_qr: FeeRule;
  agent_withdraw: FeeRule;
  card_topup_spread: FeeRule;
}

export interface UserProfile {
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

// P0 #3: VirtualCard NEVER stores PAN (numberFull) or CVV in client state or API sync.
// Sensitive PAN/CVV are fetched ephemerally in memory via PIN-gated card_reveal.
export interface VirtualCard {
  balanceUsd: number;
  cardholder: string;
  last4: string;
  expiry: string;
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
  feeKz?: number;
  amountUsd?: number;
  createdAt: string;
  isOffline: boolean;
  viaUssd?: boolean;
  source: 'principal' | 'offline_pocket' | 'virtual_card';
  pickupCode?: string;
  receiptCode?: string;
}

export interface VerifiedReceipt {
  code: string;
  type: TransactionType;
  amountKz: number;
  feeKz: number;
  senderMasked: string;
  recipientMasked: string;
  status: 'CONFIRMADO';
  createdAt: string;
  isOffline: boolean;
  note?: string;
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
  receiptCode?: string;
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
  feeSchedule?: FeeSchedule;
  lastSyncedAt: string | null;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
  code?: string;
  locked?: boolean;
  retryAfterSeconds?: number;
  transaction?: Transaction;
  pickupCode?: string;
  receiptCode?: string;
  recipientName?: string;
  recipientRegistered?: boolean;
  payoutRecipientName?: string;
  group?: KixikilaGroup;
}
