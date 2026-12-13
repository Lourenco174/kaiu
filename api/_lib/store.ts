import crypto from 'node:crypto';
import { get, put } from '@vercel/blob';
import { metric } from '@vercel/functions';
import {
  FEE_SCHEDULE,
  KYC_TIERS,
  KycTierId,
  PIN_LOCKOUT_MS,
  PIN_MAX_ATTEMPTS,
  todayDateKey,
} from './policy.js';

export type CardTheme = 'emerald' | 'obsidian' | 'sage';

export interface StoredVirtualCard {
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

export interface StoredTransaction {
  id: string;
  type:
    | 'send'
    | 'receive'
    | 'pay_merchant'
    | 'agent_deposit'
    | 'agent_withdraw'
    | 'kixikila'
    | 'card_topup'
    | 'card_spend'
    | 'pocket_move';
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

export interface StoredReceipt {
  code: string;
  type: StoredTransaction['type'];
  amountKz: number;
  feeKz: number;
  senderMasked: string;
  recipientMasked: string;
  status: 'CONFIRMADO';
  createdAt: string;
  isOffline: boolean;
  note?: string;
}

export interface StoredAccount {
  digits: string;
  phone: string;
  name: string;
  registered: boolean;
  pinSalt: string;
  pinHash: string;
  balanceKz: number;
  offlineBalanceKz: number;
  kycTier?: KycTierId;
  dailyOutflowDate?: string;
  dailyOutflowKz?: number;
  failedPinAttempts?: number;
  pinLockedUntil?: string | null;
  lastSecurityAlert?: string | null;
  processedOfflineIds?: string[];
  cardRevealAudit?: Array<{ at: string; ipHash: string }>;
  virtualCard: StoredVirtualCard;
  transactions: StoredTransaction[];
  createdAt: string;
  updatedAt: string;
}

export interface DirectoryEntry {
  digits: string;
  phone: string;
  name: string;
  initials: string;
}

export interface DirectoryDoc {
  users: DirectoryEntry[];
}

export interface StoredKixikilaMember {
  id: string;
  digits: string;
  name: string;
  phone: string;
  order: number;
  paidCurrentRound: boolean;
  receivedPayout: boolean;
}

export interface StoredKixikilaGroup {
  id: string;
  inviteCode: string;
  name: string;
  contributionKz: number;
  frequency: 'semanal' | 'mensal';
  nextPayoutDate: string;
  currentRound: number;
  creatorDigits: string;
  members: StoredKixikilaMember[];
  createdAt: string;
}

export interface GroupsIndexDoc {
  groups: Array<{
    id: string;
    inviteCode: string;
    name: string;
    memberDigits: string[];
  }>;
}

export const STATIC_AGENTS = [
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

export const STATIC_MERCHANTS = [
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

const PREFIX = 'kaiu/v2';

function getSigningSecret(): string {
  return (
    process.env.KAIU_SESSION_SECRET ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    'kaiu-local-dev-secret'
  );
}

export function extractLocalDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.startsWith('244') ? digits.slice(3, 12) : digits.slice(0, 9);
}

export function formatAngolanPhone(digits: string): string {
  const clean = extractLocalDigits(digits);
  if (clean.length !== 9) return `+244 ${clean}`;
  return `+244 ${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6, 9)}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function maskDisplayName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Cliente KAIU';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export function hashPin(pin: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, usedSalt, 32).toString('hex');
  return { salt: usedSalt, hash: derived };
}

export function verifyPin(pin: string, salt: string, expectedHash: string): boolean {
  if (!pin || !salt || !expectedHash) return false;
  const candidate = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export async function assertAndVerifyPin(
  account: StoredAccount,
  pin: string,
  options?: { neutralInvalidMessage?: boolean }
): Promise<
  | { ok: true }
  | { ok: false; status: number; message: string; locked?: boolean; retryAfterSeconds?: number }
> {
  const now = Date.now();
  if (account.pinLockedUntil) {
    const unlockAt = new Date(account.pinLockedUntil).getTime();
    if (unlockAt > now) {
      const remainingSec = Math.max(1, Math.ceil((unlockAt - now) / 1000));
      const remainingMin = Math.max(1, Math.ceil(remainingSec / 60));
      return {
        ok: false,
        status: 429,
        locked: true,
        retryAfterSeconds: remainingSec,
        message: `Conta temporariamente bloqueada após ${PIN_MAX_ATTEMPTS} PINs errados. Tenta outra vez dentro de ${remainingMin} min.`,
      };
    }
    // Cooldown expired cleanly
    account.pinLockedUntil = null;
    account.failedPinAttempts = 0;
  }

  if (!/^\d{4}$/.test(pin) || !verifyPin(pin, account.pinSalt, account.pinHash)) {
    const attempts = (account.failedPinAttempts || 0) + 1;
    account.failedPinAttempts = attempts;

    if (attempts >= PIN_MAX_ATTEMPTS) {
      const untilIso = new Date(now + PIN_LOCKOUT_MS).toISOString();
      account.pinLockedUntil = untilIso;
      account.lastSecurityAlert = `Alerta SMS enviado para ${account.phone}: 5 tentativas de PIN errado bloqueadas por 15 minutos.`;
      await saveAccount(account);
      metric('kaiu.security.pin_lockout', 1, { outcome: 'locked' });
      return {
        ok: false,
        status: 429,
        locked: true,
        retryAfterSeconds: Math.ceil(PIN_LOCKOUT_MS / 1000),
        message: `PIN bloqueado por 15 minutos após ${PIN_MAX_ATTEMPTS} tentativas erradas. Enviámos um aviso de segurança por SMS.`,
      };
    }

    await saveAccount(account);
    const remaining = PIN_MAX_ATTEMPTS - attempts;
    metric('kaiu.security.pin_failed', 1, { outcome: 'wrong_pin' });
    return {
      ok: false,
      status: 401,
      message: options?.neutralInvalidMessage
        ? 'Número ou PIN incorrecto. Verifica os dados ou cria uma nova conta.'
        : `PIN errado. Tens mais ${remaining} tentativa${remaining === 1 ? '' : 's'} antes do bloqueio de 15 minutos.`,
    };
  }

  // Valid PIN — reset counter if needed
  if ((account.failedPinAttempts || 0) > 0 || account.pinLockedUntil) {
    account.failedPinAttempts = 0;
    account.pinLockedUntil = null;
    await saveAccount(account);
  }
  return { ok: true };
}

export function checkAndConsumeDailyOutflow(
  account: StoredAccount,
  outflowKz: number
): { ok: true } | { ok: false; message: string } {
  const tierId: KycTierId = account.kycTier || 'tier_1';
  const tier = KYC_TIERS[tierId];
  const today = todayDateKey();

  if (account.dailyOutflowDate !== today) {
    account.dailyOutflowDate = today;
    account.dailyOutflowKz = 0;
  }

  if (outflowKz > tier.singleTxLimitKz) {
    return {
      ok: false,
      message: `O limite por operação no ${tier.label} é ${tier.singleTxLimitKz.toLocaleString('pt-PT').replace(/,/g, '.')} Kz.`,
    };
  }

  const used = account.dailyOutflowKz || 0;
  if (used + outflowKz > tier.dailyOutflowLimitKz) {
    const remaining = Math.max(0, tier.dailyOutflowLimitKz - used);
    return {
      ok: false,
      message: `Atingiste o limite diário do ${tier.label}. Ainda podes movimentar ${remaining.toLocaleString('pt-PT').replace(/,/g, '.')} Kz hoje.`,
    };
  }

  account.dailyOutflowKz = used + outflowKz;
  return { ok: true };
}

export function issueSessionToken(digits: string): string {
  const payload = Buffer.from(
    JSON.stringify({ d: digits, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !token.includes('.')) return null;

  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      d?: string;
    };
    const digits = extractLocalDigits(parsed.d || '');
    return digits.length === 9 ? digits : null;
  } catch {
    return null;
  }
}

export function generateVirtualCard(name: string): StoredVirtualCard {
  const rand4 = () => crypto.randomInt(1000, 9999).toString();
  const last4 = rand4();
  const cvv = crypto.randomInt(100, 999).toString();
  return {
    balanceUsd: 0,
    cardholder: name.trim().toUpperCase().slice(0, 26) || 'CLIENTE KAIU',
    numberFull: `4532 ${rand4()} ${rand4()} ${last4}`,
    last4,
    expiry: '09/29',
    cvv,
    frozen: false,
    exchangeRateKzPerUsd: 915,
    theme: 'emerald',
  };
}

export function generatePickupCode(): string {
  const n = crypto.randomInt(100000, 999999).toString();
  return `${n.slice(0, 3)} ${n.slice(3)}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return `KX-${code}`;
}

export function generateReceiptCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let p1 = '';
  let p2 = '';
  for (let i = 0; i < 4; i++) {
    p1 += chars[crypto.randomInt(0, chars.length)];
    p2 += chars[crypto.randomInt(0, chars.length)];
  }
  return `KAIU-${p1}-${p2}`;
}

async function readJsonBlob<T>(pathname: string): Promise<T | null> {
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as T;
  } catch (err) {
    console.error('readJsonBlob failed', pathname, err);
    return null;
  }
}

async function writeJsonBlob(pathname: string, data: unknown): Promise<void> {
  await put(pathname, JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

export async function getAccount(digits: string): Promise<StoredAccount | null> {
  return readJsonBlob<StoredAccount>(`${PREFIX}/users/${digits}.json`);
}

export async function saveAccount(account: StoredAccount): Promise<void> {
  account.updatedAt = new Date().toISOString();
  await writeJsonBlob(`${PREFIX}/users/${account.digits}.json`, account);
}

export async function saveReceipt(receipt: StoredReceipt): Promise<void> {
  const normalized = receipt.code.trim().toUpperCase();
  await writeJsonBlob(`${PREFIX}/receipts/${normalized}.json`, {
    ...receipt,
    code: normalized,
  });
}

export async function getReceipt(code: string): Promise<StoredReceipt | null> {
  const normalized = code.trim().toUpperCase();
  if (!/^KAIU-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
    return null;
  }
  return readJsonBlob<StoredReceipt>(`${PREFIX}/receipts/${normalized}.json`);
}

export async function getDirectory(): Promise<DirectoryDoc> {
  const doc = await readJsonBlob<DirectoryDoc>(`${PREFIX}/directory.json`);
  return doc && Array.isArray(doc.users) ? doc : { users: [] };
}

export async function upsertDirectoryUser(entry: DirectoryEntry): Promise<DirectoryDoc> {
  const dir = await getDirectory();
  const idx = dir.users.findIndex((u) => u.digits === entry.digits);
  if (idx >= 0) {
    dir.users[idx] = entry;
  } else {
    dir.users.unshift(entry);
  }
  await writeJsonBlob(`${PREFIX}/directory.json`, dir);
  return dir;
}

export async function getGroupsIndex(): Promise<GroupsIndexDoc> {
  const doc = await readJsonBlob<GroupsIndexDoc>(`${PREFIX}/groups_index.json`);
  return doc && Array.isArray(doc.groups) ? doc : { groups: [] };
}

export async function saveGroupsIndex(index: GroupsIndexDoc): Promise<void> {
  await writeJsonBlob(`${PREFIX}/groups_index.json`, index);
}

export async function getGroup(groupId: string): Promise<StoredKixikilaGroup | null> {
  return readJsonBlob<StoredKixikilaGroup>(`${PREFIX}/groups/${groupId}.json`);
}

export async function saveGroup(group: StoredKixikilaGroup): Promise<void> {
  await writeJsonBlob(`${PREFIX}/groups/${group.id}.json`, group);
}

export async function getUserGroups(digits: string): Promise<StoredKixikilaGroup[]> {
  const index = await getGroupsIndex();
  const mine = index.groups.filter((g) => g.memberDigits.includes(digits));
  const results = await Promise.all(mine.map((g) => getGroup(g.id)));
  return results.filter((g): g is StoredKixikilaGroup => g !== null);
}

// P0 SECURITY: NEVER send numberFull or cvv in normal account responses!
export function sanitizeAccountForClient(account: StoredAccount) {
  const tierId: KycTierId = account.kycTier || 'tier_1';
  const tier = KYC_TIERS[tierId];
  const today = todayDateKey();
  const dailyOutflowKz =
    account.dailyOutflowDate === today ? account.dailyOutflowKz || 0 : 0;

  return {
    name: account.name,
    phone: account.phone,
    digits: account.digits,
    balanceKz: account.balanceKz,
    offlineBalanceKz: account.offlineBalanceKz,
    onboarded: true,
    kycTier: tierId,
    kycTierLabel: tier.label,
    dailyOutflowKz,
    dailyLimitKz: tier.dailyOutflowLimitKz,
    singleTxLimitKz: tier.singleTxLimitKz,
    maxBalanceKz: tier.maxBalanceKz,
    lastSecurityAlert: account.lastSecurityAlert || null,
    feeSchedule: FEE_SCHEDULE,
    virtualCard: {
      balanceUsd: account.virtualCard.balanceUsd,
      cardholder: account.virtualCard.cardholder,
      last4: account.virtualCard.last4,
      expiry: account.virtualCard.expiry,
      frozen: account.virtualCard.frozen,
      exchangeRateKzPerUsd: account.virtualCard.exchangeRateKzPerUsd,
      theme: account.virtualCard.theme || 'emerald',
    },
    transactions: account.transactions,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}
