import { createHash } from 'node:crypto';

export const problem = (status, message) => Object.assign(new Error(message), { status });
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export const uuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export function field(value, label, max, min = 0) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean.length < min || clean.length > max) {
    throw problem(400, `راجع حقل «${label}».`);
  }
  return clean;
}

export function integer(value, label, max, min = 0) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw problem(400, `راجع حقل «${label}».`);
  return value;
}

export function enabled(value) {
  if (typeof value !== 'boolean') throw problem(400, 'اختيار الحالة غير صالح.');
  return value;
}

export function phone(value, optional = false) {
  const clean = field(value, 'رقم الهاتف', 25).replace(/[\s()-]/g, '')
    .replace(/[٠-٩۰-۹]/g, (char) => String(char.codePointAt(0) % 16))
    .replace(/^(?:\+20|0020)/, '0');
  if (!clean && optional) return '';
  if (!/^01[0125]\d{8}$/.test(clean)) throw problem(400, 'اكتب رقم موبايل مصري صحيح.');
  return clean;
}

export function imageBytes(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 680000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw problem(400, 'اختار صورة بحجم مناسب.');
  }
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw problem(400, 'صيغة الصورة غير صالحة.');
  }
  return bytes;
}
