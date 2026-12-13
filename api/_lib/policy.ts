export type KycTierId = 'tier_1' | 'tier_2';

export interface KycTierPolicy {
  id: KycTierId;
  label: string;
  requirements: string;
  dailyOutflowLimitKz: number;
  singleTxLimitKz: number;
  maxBalanceKz: number;
}

export const MIN_TRANSFER_KZ = 10;
export const MIN_MERCHANT_PAY_KZ = 10;
export const MIN_AGENT_OP_KZ = 200;

export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export const KYC_TIERS: Record<KycTierId, KycTierPolicy> = {
  tier_1: {
    id: 'tier_1',
    label: 'Escalão 1 — Só telemóvel',
    requirements: 'Número +244 e PIN de 4 dígitos',
    dailyOutflowLimitKz: 50000,
    singleTxLimitKz: 30000,
    maxBalanceKz: 250000,
  },
  tier_2: {
    id: 'tier_2',
    label: 'Escalão 2 — BI verificado',
    requirements: 'Bilhete de Identidade verificado num agente KAIU',
    dailyOutflowLimitKz: 500000,
    singleTxLimitKz: 250000,
    maxBalanceKz: 2500000,
  },
};

export interface FeeRule {
  standardPercent: number;
  promoActive: boolean;
  activePercent: number;
  label: string;
}

export const FEE_SCHEDULE: Record<
  'p2p_send' | 'merchant_qr' | 'agent_withdraw' | 'card_topup_spread',
  FeeRule
> = {
  p2p_send: {
    standardPercent: 0.5,
    promoActive: true,
    activePercent: 0,
    label: '0 Kz (Promoção • tabela normal 0,5%)',
  },
  merchant_qr: {
    standardPercent: 1.0,
    promoActive: true,
    activePercent: 0,
    label: '0 Kz (Promoção • tabela normal 1,0%)',
  },
  agent_withdraw: {
    standardPercent: 1.5,
    promoActive: true,
    activePercent: 0,
    label: '0 Kz (Promoção • tabela normal 1,5%)',
  },
  card_topup_spread: {
    standardPercent: 1.5,
    promoActive: false,
    activePercent: 1.5,
    label: '1,5% incluído no câmbio USD',
  },
};

export function computeOperationFee(
  kind: 'p2p_send' | 'merchant_qr' | 'agent_withdraw',
  amountKz: number
): { feeKz: number; standardFeeKz: number; label: string } {
  const rule = FEE_SCHEDULE[kind];
  const standardFeeKz = Math.round((amountKz * rule.standardPercent) / 100);
  const feeKz = rule.promoActive
    ? 0
    : Math.round((amountKz * rule.activePercent) / 100);
  return { feeKz, standardFeeKz, label: rule.label };
}

export function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}
