export function formatKz(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${rounded < 0 ? '-' : ''}${formatted} Kz`;
}

export function formatKzNumber(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2).replace('.', ',')}`;
}

export function normalizeAngolanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  let local = digits;
  if (local.startsWith('244')) {
    local = local.slice(3);
  }
  local = local.slice(0, 9);
  if (local.length === 0) return '';
  if (local.length <= 3) return `+244 ${local}`;
  if (local.length <= 6) return `+244 ${local.slice(0, 3)} ${local.slice(3)}`;
  return `+244 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 9)}`;
}

export function extractLocalDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.startsWith('244') ? digits.slice(3, 12) : digits.slice(0, 9);
}

export function formatTimeLabel(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Agora mesmo';
  if (diffMin < 60) return `Há ${diffMin} min`;
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isToday) return `Hoje, ${hh}:${mm}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return `Ontem, ${hh}:${mm}`;
  const dd = date.getDate().toString().padStart(2, '0');
  const mo = (date.getMonth() + 1).toString().padStart(2, '0');
  return `${dd}/${mo}, ${hh}:${mm}`;
}

export function generatePickupCode(): string {
  const n = Math.floor(100000 + Math.random() * 900000).toString();
  return `${n.slice(0, 3)} ${n.slice(3)}`;
}
