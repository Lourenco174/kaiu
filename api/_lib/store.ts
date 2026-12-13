import crypto from 'node:crypto';
import { get, put } from '@vercel/blob';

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
  amountUsd?: number;
  createdAt: string;
  isOffline: boolean;
  viaUssd?: boolean;
  source: 'principal' | 'offline_pocket' | 'virtual_card';
  pickupCode?: string;
}

export interface StoredAccount {
  digits: string; // 9 local Angolan digits e.g. 923000000
  phone: string; // +244 923 000 000
  name: string;
  registered: boolean; // false if created by an incoming transfer before user signs up
  pinSalt: string;
  pinHash: string;
  balanceKz: number;
  offlineBalanceKz: number;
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
  const rand4 = () => Math.floor(1000 + Math.random() * 9000).toString();
  const last4 = rand4();
  const cvv = Math.floor(100 + Math.random() * 900).toString();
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
  const n = Math.floor(100000 + Math.random() * 900000).toString();
  return `${n.slice(0, 3)} ${n.slice(3)}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `KX-${code}`;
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

export function sanitizeAccountForClient(account: StoredAccount) {
  return {
    name: account.name,
    phone: account.phone,
    digits: account.digits,
    balanceKz: account.balanceKz,
    offlineBalanceKz: account.offlineBalanceKz,
    onboarded: true,
    virtualCard: account.virtualCard,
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
