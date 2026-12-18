import { PICKUP } from "../shared/store-details.ts";

export type ProductSpec = { label: string; value: string };
export type ProductImage = { url: string; alt?: string | null };
export type CatalogProduct = {
  id: string;
  title: string;
  brand: string;
  category: string;
  categoryId: string;
  price: number;
  priceFrom: boolean;
  variantSkus: string[];
  article: string;
  art: string;
  specs: ProductSpec[];
  availableQuantity: number;
  images: ProductImage[];
  description?: string | null;
};

export type ProductSummary = {
  id: string;
  name: string;
  brand_name: string | null;
  category_name: string | null;
  category_id: string | null;
  sku: string;
  price_kopecks: number;
  available_quantity: number;
  orderable_quantity?: number;
  price_from?: number;
  variant_skus_json?: string | null;
  image_url?: string | null;
  description?: string | null;
};

export type Variant = { id: string; sku: string; name: string; price_kopecks: number; available_quantity: number; attributes_json?: string | null };
export type ProductDetail = {
  product: Omit<ProductSummary, 'available_quantity'>;
  attributes: { id: string; name: string; value: string; unit: string | null }[];
  images: ProductImage[];
  variants: Variant[];
  availableQuantity: number;
};
export type Category = { id: string; name: string; parent_id?: string | null };
export type CartLine = { cart_line_id: string; product_id: string; variant_id: string | null; quantity: number; product_name: string; variant_name?: string | null; sku: string; price_kopecks: number; available_quantity: number };
export type Cart = { cartId: string; items: CartLine[]; subtotalKopecks: number };
export type StorefrontCapabilities = { onlinePaymentAvailable: boolean; pickupAvailable: boolean };
export type CheckoutQuote = { cartId: string; cartVersion: number; items: CartLine[]; totalKopecks: number; deliveryKopecks: number };
export type User = { id: string; email: string; fullName: string };
export type Order = { id: string; order_number: string; status: string; payment_status: string; delivery_status: string; total_kopecks: number; created_at: number };
export type OrderDetails = {
  order: Order & { comment?: string; delivery_snapshot_json?: string };
  items: { id: string; name_snapshot: string; sku_snapshot: string; quantity: number; line_total_kopecks: number }[];
  history: { new_status: string; comment: string | null; created_at: number }[];
};

export function categoryArt(name: string) {
  const value = name.toLowerCase();
  if (/аккумулятор|батар/.test(value)) return 'batteries';
  if (value.includes('материн')) return 'boards';
  if (value.includes('клавиатур')) return 'keyboards';
  if (/вентилятор|кулер|охлажд/.test(value)) return 'cooling';
  if (value.includes('шлейф')) return 'cables';
  if (value.includes('питан')) return 'power';
  if (/экран|матриц/.test(value)) return 'screens';
  return 'cases';
}

export function mapProduct(row: ProductSummary): CatalogProduct {
  let variantSkus: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.variant_skus_json || '[]');
    if (Array.isArray(parsed)) variantSkus = parsed.filter((sku): sku is string => typeof sku === 'string');
  } catch { /* Older APIs can omit variant search summaries. */ }
  const category = row.category_name || 'Запчасти';
  return {
    id: String(row.id), title: row.name, category, categoryId: row.category_id || '', brand: row.brand_name || 'Без бренда',
    price: row.price_kopecks / 100, priceFrom: row.price_from === 1, variantSkus, article: row.sku, art: categoryArt(category), description: row.description,
    specs: [{ label: 'Артикул', value: row.sku }], availableQuantity: row.orderable_quantity ?? row.available_quantity,
    images: row.image_url ? [{ url: row.image_url }] : [],
  };
}

export function specKey(label: string) {
  return label.trim().normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е');
}

export function variantSpecifications(variant?: Variant): ProductSpec[] {
  if (!variant?.attributes_json) return [];
  let decoded: unknown;
  try { decoded = JSON.parse(variant.attributes_json); } catch { return []; }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return [];
  const scalar = (value: unknown) => typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  const specs = new Map<string, ProductSpec>();
  for (const [key, entry] of Object.entries(decoded)) {
    const label = key.trim();
    const structured = entry && typeof entry === 'object' && !Array.isArray(entry);
    const value = scalar(structured ? entry.value : entry);
    const unit = structured && typeof entry.unit === 'string' ? entry.unit.trim() : '';
    if (label && value) specs.set(specKey(label), { label, value: unit ? value + ' ' + unit : value });
  }
  return [...specs.values()];
}

export function mapProductDetail(detail: ProductDetail): CatalogProduct {
  const product = mapProduct({ ...detail.product, available_quantity: detail.availableQuantity });
  const prices = detail.variants.map(item => item.price_kopecks / 100);
  return {
    ...product, price: prices.length ? Math.min(...prices) : product.price, priceFrom: new Set(prices).size > 1,
    images: detail.images, variantSkus: detail.variants.map(variant => variant.sku),
    specs: [...product.specs, ...detail.attributes.map(attr => ({ label: attr.name, value: [attr.value, attr.unit].filter(Boolean).join(' ') }))],
  };
}

export function cartProduct(line: CartLine): CatalogProduct {
  return mapProduct({ id: line.product_id, name: line.product_name, sku: line.sku, brand_name: null, category_name: null, category_id: null, price_kopecks: line.price_kopecks, available_quantity: line.available_quantity });
}

export function orderDelivery(value?: string) {
  try {
    const snapshot = JSON.parse(value || '{}') as Record<string, unknown>;
    const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
    if (snapshot?.method === 'pickup') return {
      method: 'pickup', address: text(snapshot.address) || PICKUP.address,
      location: text(snapshot.location) || PICKUP.location, hours: text(snapshot.hours) || PICKUP.hours,
    };
    if (snapshot?.method === 'courier') return {
      method: 'courier', address: [snapshot.city, snapshot.street, snapshot.building].map(text).filter(Boolean).join(', '),
      location: '', hours: '',
    };
  } catch { /* Don't invent a delivery method for old or incomplete order records. */ }
  return null;
}

const orderStatuses: Record<string, string> = {
  pending_payment: 'Ожидает оплаты', confirmed: 'Подтверждён', processing: 'В работе',
  shipped: 'В пути', delivered: 'Получен', cancelled: 'Отменён', refunded: 'Возврат средств',
};
const paymentStatuses: Record<string, string> = {
  pending: 'Ожидает оплаты', authorized: 'Авторизована', paid: 'Оплачен', failed: 'Не прошла',
  partially_refunded: 'Возвращена частично', refunded: 'Возвращена',
};
export const orderStatus = (status: string) => orderStatuses[status] ?? 'Неизвестный статус';
export const paymentStatus = (status: string) => paymentStatuses[status] ?? 'Неизвестный статус';
export function formatDate(value: number) {
  return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' }).format(value);
}
