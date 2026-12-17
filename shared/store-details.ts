/** Existing storefront pickup details, shared with the checkout snapshot. */
export const PICKUP = {
  city: 'Москва',
  address: 'г. Москва, Пятницкое шоссе, д. 18',
  location: 'Павильон 525, 2-й этаж, линия «Ж»',
  hours: 'Ежедневно, 10:00–19:00',
} as const;

export const CHECKOUT_PHONE_ERROR = 'Введите телефон с кодом страны без добавочного номера.';

export function normalizeCheckoutPhone(value: string): string | null {
  const phone = value.trim();
  if (!phone || phone.length > 32 || !/^\+?[0-9\s().-]+$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, '');
  if (!phone.startsWith('+')) {
    // Recognize the Russian domestic trunk prefix, not an unknown country's local number.
    return /^[78]\d{10}$/.test(digits) ? '+7' + digits.slice(1) : null;
  }
  if (digits.startsWith('7')) return /^7\d{10}$/.test(digits) ? '+' + digits : null;
  return /^[1-9]\d{7,14}$/.test(digits) ? '+' + digits : null;
}
