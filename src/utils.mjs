export function nowIso() {
  return new Date().toISOString();
}

export function normalizeText(value) {
  return String(value ?? '').trim();
}

export function includesIgnoreCase(source, keyword) {
  return normalizeText(source).toLowerCase().includes(normalizeText(keyword).toLowerCase());
}

export function toNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}
