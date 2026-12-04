/**
 * Validation constants and sanitizers synchronized with firebase-blueprint.json
 * and firestore.rules volumetric limits.
 */
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  NAME_MIN: 2,
  NAME_MAX: 100,
  ORG_NAME_MIN: 2,
  ORG_NAME_MAX: 120,
  SECTOR_MIN: 1,
  SECTOR_MAX: 80,
  SECTORS_MAX: 30,
  EMAIL_MAX: 160,
  PHONE_MAX: 32,
  CATEGORY_MIN: 2,
  CATEGORY_MAX: 60,
  CA_MIN: 1,
  CA_MAX: 40,
  DESCRIPTION_MAX: 400,
  IMAGE_URL_MAX: 300,
  NOTES_MAX: 500,
  SIZES_MAX: 15,
  ITEMS_MAX: 15,
  MAX_QUANTITY_MIN: 1,
  MAX_QUANTITY_MAX: 100,
  STOCK_MIN: 0,
  STOCK_MAX: 100000,
} as const;

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${rand}`.slice(0, BLUEPRINT_LIMITS.ID_MAX);
}

export function isValidBlueprintId(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= BLUEPRINT_LIMITS.ID_MAX &&
    BLUEPRINT_LIMITS.ID_PATTERN.test(value)
  );
}

export function clampString(value: string | undefined | null, maxLength: number): string {
  if (!value) return '';
  return value.trim().slice(0, maxLength);
}

export function normalizePhoneDigits(phone: string | undefined | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string | undefined | null, message: string): string | null {
  const digits = normalizePhoneDigits(phone);
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  const encodedText = encodeURIComponent(clampString(message, 400));
  return `https://wa.me/${digits}?text=${encodedText}`;
}

export function sanitizeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatDateTimeBr(dateLike?: { toDate?: () => Date } | Date | null): string {
  if (!dateLike) return '—';
  const date = typeof (dateLike as { toDate?: () => Date }).toDate === 'function'
    ? (dateLike as { toDate: () => Date }).toDate()
    : dateLike instanceof Date
      ? dateLike
      : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
