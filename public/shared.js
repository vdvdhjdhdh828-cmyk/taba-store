import { icons } from './icons.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const egp = (piasters) => new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(piasters) / 100) + ' ج.م';
export const digits = (value) => new Intl.NumberFormat('ar-EG').format(value);
export const icon = (name, size = 24) => '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] ?? icons.package) + '</svg>';
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
export const logo = () => '<span class="brand-mark" aria-hidden="true"><svg width="32" height="32" viewBox="0 0 32 32" fill="none"><path d="M5 23 16 7l11 16M10.5 23h11M16 15l5.5 8" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="16" cy="23" r="1.5" fill="currentColor"/></svg></span>';
export function hydrateIcons(root = document) {
  for (const node of $$('[data-icon]', root)) node.innerHTML = icon(node.dataset.icon, Number(node.dataset.size ?? 24));
  for (const node of $$('[data-logo]', root)) node.innerHTML = logo();
}
export async function api(path, options = {}) {
  const headers = options.method && options.method !== 'GET' ? { 'Content-Type':'application/json' } : {};
  const config = { ...options, headers };
  if (options.body !== undefined) config.body = JSON.stringify(options.body);
  const response = await fetch('/api/' + path, config);
  let data;
  try { data = await response.json(); } catch { throw new Error('الخدمة غير متاحة مؤقتًا. جرّب تاني.'); }
  if (!response.ok) throw Object.assign(new Error(data.message), { status: response.status });
  return data;
}
