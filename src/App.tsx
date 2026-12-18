import { previewCategories } from './preview-categories';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, FormEvent, ReactNode } from 'react';
import { CHECKOUT_PHONE_ERROR, PICKUP, normalizeCheckoutPhone } from '../shared/store-details.ts';
import { ApiError, apiRequest, clearAccessToken, getAccessToken, setAccessToken } from './api';
import { originalIcons } from './generated-icons';
import AdminPanel from './AdminPanel';
import { ButtonIconMotion, MotionChevron, MotionTextGlyph } from './motion/ButtonIconMotion';
import './admin.css';
import './customer-extras.css';
import './responsive.css';
import './storefront.css';
import './figma-public.css';
import './figma-account.css';
import './figma-catalog-finish.css';
import './figma-commerce-medium.css';
import './figma-info-medium.css';
import './figma-mobile.css';
import { cartProduct, categoryArt, formatDate, mapProduct, mapProductDetail, orderDelivery, orderStatus, paymentStatus, specKey, variantSpecifications } from './shop-data';
import type { Cart, CatalogProduct, Category, CheckoutQuote, Order, OrderDetails, ProductDetail, ProductSpec, ProductSummary, StorefrontCapabilities, User, Variant } from './shop-data';



const homeCategoryAssets: Record<string, string> = {
  boards: '/assets/illustrations/illustrations/Иллюстрация_ материнские платы.png',
  keyboards: '/assets/illustrations/illustrations/Иллюстрация_ клавиатуры.png',
  cooling: '/assets/illustrations/illustrations/Иллюстрация_ вентиляторы и кулеры.png',
  cables: '/assets/illustrations/illustrations/Иллюстрация_ шлейфы.png',
  cases: '/assets/illustrations/illustrations/Иллюстрация_ корпусные детали.png',
  power: '/assets/illustrations/illustrations/Иллюстрация_ блоки питания.png',
  screens: '/assets/illustrations/illustrations/Иллюстрация_ экраны и матрицы.png',
  batteries: '/assets/illustrations/illustrations/Иллюстрация_ аккумуляторы.png',
};


const archiveHomeOrder = [
  'материнские платы', 'клавиатуры', 'вентиляторы и кулеры', 'шлейфы',
  'корпусные детали', 'блоки питания', 'экраны и матрицы', 'аккумуляторы',
];
const categoryPreviewOnly = import.meta.env.BINOTE_CATEGORY_PREVIEW;
const archiveCategoryRank = (name: string) => {
  const rank = archiveHomeOrder.indexOf(specKey(name));
  return rank < 0 ? archiveHomeOrder.length : rank;
};

type Page = 'home' | 'catalog' | 'products' | 'product' | 'cart' | 'checkout' | 'order-success' | 'order-detail' | 'auth' | 'login' | 'login-email' | 'login-code' | 'register' | 'register-code' | 'recover-password' | 'favorites' | 'compare' | 'account' | 'search' | 'contacts' | 'warranty' | 'privacy' | 'admin' | 'admin-preview' | 'not-found';
type AccountTab = 'overview' | 'orders' | 'tracking' | 'profile' | 'favorites' | 'addresses' | 'security';
type IconName = 'search' | 'pin' | 'phone' | 'compare' | 'heart' | 'settings' | 'user' | 'cart' | 'menu' | 'close' | 'external' | 'trash' | 'battery' | 'voltage' | 'filter' | 'sort' | 'sort-alphabet' | 'sort-popular' | 'back' | 'plus' | 'check';

const accountTabs: AccountTab[] = ['overview', 'orders', 'tracking', 'profile', 'favorites', 'addresses', 'security'];
const accountNav: { id: AccountTab; label: string; heading?: string }[] = [
  { id: 'overview', label: 'Обзор', heading: 'Личный кабинет' }, { id: 'orders', label: 'Мои заказы' },
  { id: 'profile', label: 'Личные данные' }, { id: 'favorites', label: 'Избранное' },
  { id: 'addresses', label: 'Адреса доставки' }, { id: 'security', label: 'Безопасность' },
];
const accountOrderFilters = [
  { id: 'all', label: 'Все', matches: (_order: Order) => true },
  { id: 'active', label: 'В обработке', matches: (order: Order) => ['pending_payment', 'confirmed', 'processing'].includes(order.status) },
  { id: 'shipped', label: 'В пути', matches: (order: Order) => order.status === 'shipped' },
  { id: 'delivered', label: 'Получены', matches: (order: Order) => order.status === 'delivered' },
];
const accountEntryPages: Page[] = ['auth', 'login', 'login-email', 'login-code', 'register', 'register-code', 'recover-password'];

function pageFromPath(pathname: string): Page {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (/^\/account\/orders\/[^/]+$/.test(path)) return 'order-detail';
  if (/^\/product\/[^/]+$/.test(path)) return 'product';
  if (path === '/admin-preview') return 'admin-preview';
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  const routes: Record<string, Page> = {
    '/': 'home', '/catalog': 'catalog', '/products': 'products',
    '/cart': 'cart', '/checkout': 'checkout', '/order-success': 'order-success',
    '/login': 'auth', '/login/password': 'login', '/login/email': 'login-email',
    '/login/code': 'login-code', '/register': 'register', '/register/code': 'register-code', '/recover-password': 'recover-password',
    '/favorites': 'favorites', '/compare': 'compare', '/account': 'account',
    '/search': 'search', '/contacts': 'contacts', '/warranty': 'warranty',
    '/privacy': 'privacy', '/404': 'not-found',
  };
  return routes[path] || 'not-found';
}

function routeForPage(page: Page, category: string, brand: string, productId: string, accountTab: AccountTab, query: string, orderId: string, paymentReturn: boolean, sku: string): string {
  if (page === 'catalog') return '/catalog?category=' + encodeURIComponent(category);
  if (page === 'products') return '/products?category=' + encodeURIComponent(category) + '&brand=' + encodeURIComponent(brand);
  if (page === 'product') return '/product/' + encodeURIComponent(productId) + (sku ? '?sku=' + encodeURIComponent(sku) : '');
  if (page === 'account') return '/account?tab=' + accountTab;
  if (page === 'order-detail' && orderId) return '/account/orders/' + encodeURIComponent(orderId) + (paymentReturn ? '?payment=return' : '');
  if (page === 'search') return '/search' + (query.trim() ? '?q=' + encodeURIComponent(query.trim()) : '');
  const routes: Partial<Record<Page, string>> = {
    home:'/', cart:'/cart', checkout:'/checkout', 'order-success':'/order-success',
    auth:'/login', login:'/login/password', 'login-email':'/login/email',
    'login-code':'/login/code', register:'/register', 'register-code':'/register/code', 'recover-password':'/recover-password',
    favorites:'/favorites', compare:'/compare', search:'/search', contacts:'/contacts',
    warranty:'/warranty', privacy:'/privacy', admin:'/admin', 'admin-preview':'/admin-preview',
    'not-found':'/404',
  };
  return routes[page] || '/';
}

function pathId(path: string, prefix: string): string {
  const part = path.slice(prefix.length).replace(/\/+$/, '');
  if (!path.startsWith(prefix) || !part || part.includes('/')) return '';
  try { return decodeURIComponent(part); } catch { return ''; }
}

function readStoredIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) || '[]');
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id: unknown) =>
      (typeof id === 'string' && id.trim().length > 0) ||
      (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    ).map(String))];
  } catch { return []; }
}

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    search: 'M20 20l-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
    pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z M12 10a2 2 0 1 0 0-.01',
    phone: 'M7 3h3l2 5-2 2a14 14 0 0 0 4 4l2-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2Z',
    compare: 'M8 4v16M16 4v16M4 8h8M12 16h8M4 8l3-3M4 8l3 3M20 16l-3-3M20 16l-3 3',
    heart: 'M20.8 8.8c0 5.2-8.8 10-8.8 10S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.6 2.8-.2-.1a1.7 1.7 0 0 0-1.9.3l-.1.1h-3.2l-.1-.2a1.7 1.7 0 0 0-1.5-1 1.7 1.7 0 0 0-1.5 1l-.1.2H6.4l-.1-.1a1.7 1.7 0 0 0-1.9-.3l-.2.1-1.6-2.8.1-.1A1.7 1.7 0 0 0 3 15l-.1-.2v-3.2L3 11.5a1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.6-2.8.2.1a1.7 1.7 0 0 0 1.9-.3l.1-.1h3.2l.1.2a1.7 1.7 0 0 0 1.5 1 1.7 1.7 0 0 0 1.5-1l.1-.2h3.2l.1.1a1.7 1.7 0 0 0 1.9.3l.2-.1 1.6 2.8-.1.1a1.7 1.7 0 0 0-.3 1.9l.1.2v3.2Z',
    user: 'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    cart: 'M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 8H6M10 21h.01M18 21h.01',
    menu: 'M4 7h16M4 12h16M4 17h16',
    close: 'M18 6 6 18M6 6l12 12',
    external: 'M14 4h6v6M20 4l-9 9M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3',
    battery: 'M4 8h15v9H4zM19 11h2v3h-2M7 11v3M11 11v3M15 11v3',
    filter: 'M4 6h16M7 12h10M10 18h4',
    sort: 'M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3',
    'sort-alphabet': 'M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3',
    'sort-popular': 'M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3',
    voltage: 'M13 2 4 14h6l-1 8 9-12h-6z',
    back: 'M19 12H5M12 19l-7-7 7-7',
    plus: 'M12 5v14M5 12h14',
    check: 'm5 12 4 4L19 6',
  };
  if (originalIcons[name]) {
    return <span className="app-icon btn-motion-rest" aria-hidden="true" dangerouslySetInnerHTML={{ __html: originalIcons[name] || '' }} />;
  }
  return <span className="app-icon btn-motion-rest" aria-hidden="true"><svg className="app-icon-fallback" viewBox="0 0 24 24"><path d={paths[name]} /></svg></span>;
}

type StoreButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'primary' | 'secondary' | 'quiet' | 'danger';
  icon?: IconName;
  badge?: ReactNode;
  chevron?: 'right' | 'up' | 'down';
};

function StoreButton({ tone = 'secondary', icon, badge, chevron, children, className = '', type = 'button', ...props }: StoreButtonProps) {
  return <button {...props} type={type} className={'store-button ' + className} data-glyph={icon} data-tone={tone} data-icon-only={children == null || undefined}>
    <span className="control-group">
      {icon && <span className="control-icon"><Icon name={icon} />
        {className === 'store-menu-button' && icon === 'menu'
          ? <><ButtonIconMotion name="menu" variant="compact" /><ButtonIconMotion name="settings" variant="wide" /></>
          : <ButtonIconMotion name={icon} />}
      </span>}
      {children != null && <span className="control-label">{children}</span>}
      {badge && <span className="control-badge" aria-hidden="true">{badge}</span>}
    </span>
    {chevron && <MotionChevron direction={chevron} />}
  </button>;
}


function StoreState({ title, message, action, onAction, pending, error }: {
  title: string; message?: string; action?: string; onAction?: () => void; pending?: boolean; error?: boolean;
}) {
  return <div className="store-state">
    <div role={error ? 'alert' : pending ? 'status' : undefined}><h2>{title}</h2>{message && <p>{message}</p>}</div>
    {action && <StoreButton onClick={onAction}>{action}</StoreButton>}
  </div>;
}

function PreviewProductsNotice() {
  return <StoreState title="Товары не подключены к этому превью" message="Здесь доступны разделы каталога для проверки дизайна." />;
}

function PickupDetails({ details = PICKUP }: { details?: { address: string; location: string; hours: string } }) {
  return <div className="pickup-details">
    <strong>Самовывоз</strong>
    <p>{details.address.replace(/д\. (?=\d)/g, 'д.\u00a0')}</p>
    <p>{details.location.replace(/линия (?=«)/g, 'линия\u00a0')}</p>
    <p>{details.hours}</p>
  </div>;
}

function useViewportOverflow<T extends HTMLElement>(axis: 'horizontal' | 'vertical', active: boolean) {
  const ref = useRef<T>(null);
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const viewport = ref.current;
    if (!active || !viewport) { setOverflowing(false); return; }
    const measure = () => setOverflowing(axis === 'horizontal'
      ? viewport.scrollWidth > viewport.clientWidth + 1
      : viewport.scrollHeight > viewport.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    // Intrinsic content size can change (products added/removed, wrapping or fonts).
    for (const child of viewport.children) observer.observe(child);
    return () => observer.disconnect();
  }, [axis, active]);
  return [ref, active && overflowing] as const;
}

function CategoryArtwork({ src, eager, label }: { src?: string; eager: boolean; label: string }) {
  const [decoded, setDecoded] = useState(false);
  const name = specKey(label);
  const glyph = /разъем|гнездо|штекер/.test(name) ? 'connector' : /переходник|адаптер/.test(name) ? 'adapter' : /аксессуар/.test(name) ? 'accessories' : 'category';
  const outlines = {
    connector: 'M5 8h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z M9 12h6',
    adapter: 'M3 5h7v5H3z M14 14h7v5h-7z M6.5 10v3a4 4 0 0 0 4 4H14 M16 14v-3m3 3v-3',
    accessories: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
    category: 'M5 6h14v12H5z M8 10h8m-8 4h5',
  };
  return <div className="category-art" data-ready={decoded || undefined}>
    {!decoded && <span className="category-art-fallback" aria-hidden="true">
      <span className="category-cue" data-cue={glyph}><svg className="btn-motion-rest" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={outlines[glyph]} /></svg><ButtonIconMotion name={`category-${glyph}`} /></span>
    </span>}
    {src && <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
      onLoad={event => {
        const image = event.currentTarget;
        void image.decode().then(() => setDecoded(image.naturalWidth > 0)).catch(() => setDecoded(false));
      }}
      onError={() => setDecoded(false)} />}
  </div>;
}

function ProductArt({ product, compact = false, decorative = false, showMissingLabel = !compact }: {
  product: CatalogProduct; compact?: boolean; decorative?: boolean; showMissingLabel?: boolean;
}) {
  const image = product.images[0];
  const [failedUrl, setFailedUrl] = useState('');
  if (image?.url && image.url !== failedUrl) return <img className="catalog-product-photo" src={image.url} alt={decorative ? '' : image.alt || product.title} loading={compact ? 'lazy' : undefined} onError={() => setFailedUrl(image.url)} />;
  return <div className="product-photo-missing" aria-hidden={decorative || !showMissingLabel || undefined}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.5"/><path d="m4 17 4-4 3 3 4-4 5 5"/>
    </svg>
    {showMissingLabel && <span>Нет фото</span>}
  </div>;
}

function primarySpecRole(label: string) {
  const key = specKey(label);
  if (/^(емкость(?: аккумулятора| батареи)?|(?:battery )?capacity)$/.test(key)) return 'capacity';
  if (/^(напряжение(?: аккумулятора| батареи)?|выходное напряжение|(?:output |battery )?voltage)$/.test(key)) return 'voltage';
  return undefined;
}

function TechnicalSpecifications({ product, variant, variants, activeSpecs }: { product: CatalogProduct; variant?: Variant; variants: Variant[]; activeSpecs: ProductSpec[] }) {
  const modelSpecs = product.specs.slice(1);
  const primary = [{ label: variant ? 'Артикул варианта' : 'Артикул', value: variant?.sku ?? product.article }];
  const consumed = new Set<ProductSpec>();
  for (const role of ['capacity', 'voltage'] as const) {
    const active = activeSpecs.find(spec => primarySpecRole(spec.label) === role);
    const model = modelSpecs.find(spec => primarySpecRole(spec.label) === role);
    const entry = active ?? model;
    if (!entry) continue;
    primary.push(!active && variant ? { ...entry, label: entry.label + ' (базовая модель)' } : entry);
    consumed.add(entry);
  }
  const activeKeys = new Set(activeSpecs.map(spec => primarySpecRole(spec.label) ?? specKey(spec.label)));
  const otherActive = activeSpecs.filter(spec => !consumed.has(spec));
  const otherModel = modelSpecs.filter(spec => !consumed.has(spec) && !activeKeys.has(primarySpecRole(spec.label) ?? specKey(spec.label)));
  return <>
    <SpecRows specs={primary} />
    {otherActive.length > 0 && <details className="base-product-specs">
      <summary>Другие характеристики варианта</summary><SpecRows specs={otherActive} />
    </details>}
    {otherModel.length > 0 && <details className="base-product-specs">
      <summary>{variants.length ? 'Другие характеристики базовой модели' : 'Другие характеристики'}</summary><SpecRows specs={otherModel} />
    </details>}
  </>;
}

function SpecRows({ specs }: { specs: ProductSpec[] }) {
  return <div className="spec-list">
    {specs.map(spec => <div key={spec.label}><span>{spec.label}</span><b>{spec.value}</b></div>)}
  </div>;
}

function StatusChip({status}:{status:string}) {
  const cls = status === 'Получен' ? 'received' : status === 'Отменён' || status === 'Возврат средств' ? 'closed' : 'transit';
  return <span className={'account-status '+cls}>{status}</span>;
}

function App() {
  const initialUrl = new URL(window.location.href);
  const initialOrderId = pathId(initialUrl.pathname, '/account/orders/');
  const initialPaymentReturn = initialUrl.searchParams.get('payment') === 'return';
  const initialProductId = pathId(initialUrl.pathname, '/product/');
  const initialCategory = initialUrl.searchParams.get('category') || '';
  const initialBrand = initialUrl.searchParams.get('brand') || '';
  const requestedTab = initialUrl.searchParams.get('tab') as AccountTab | null;
  const initialAccountTab = requestedTab && accountTabs.includes(requestedTab) ? requestedTab : 'overview';
  const [page, setPageState] = useState<Page>(() => pageFromPath(initialUrl.pathname));
  const setPage = (nextPage: Page) => setPageState(nextPage);
  const [category, setCategory] = useState(initialCategory);
  const [brand, setBrand] = useState(initialBrand);
  const [productRouteId, setProductRouteId] = useState(initialProductId);
  const [productSkuHint, setProductSkuHint] = useState(initialUrl.searchParams.get('sku')?.trim().slice(0, 64) || '');
  const [productDetail, setProductDetail] = useState<{ routeId: string; product: CatalogProduct; variants: Variant[] } | null>(null);
  const [productError, setProductError] = useState<{ routeId: string; message: string; notFound: boolean } | null>(null);
  const [productRetry, setProductRetry] = useState(0);
  const [variantSelection, setVariantSelection] = useState<{ productRouteId: string; variantId: string } | null>(null);
  const selectedVariantId = variantSelection?.productRouteId === productRouteId ? variantSelection.variantId : '';
  const [activeImage, setActiveImage] = useState(0);
  const [serverCart, setServerCart] = useState<Cart | null>(null);
  const [cartError, setCartError] = useState('');
  const [cartBusy, setCartBusy] = useState(false);
  const [cartRetry, setCartRetry] = useState(0);
  const cartLock = useRef(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [serverCategories, setServerCategories] = useState<Category[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const productCatalogReady = !categoryPreviewOnly && !catalogLoading && !catalogError;
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [knownDetails, setKnownDetails] = useState<Record<string, CatalogProduct>>({});
  const [favorites, setFavorites] = useState(() => readStoredIds('binote-favorites-v1'));
  const [compare, setCompare] = useState(() => readStoredIds('binote-compare-v1'));
  const [query, setQuery] = useState(initialUrl.searchParams.get('q') || '');
  const [searchVariantDetails, setSearchVariantDetails] = useState<{ productId: string; sku: string; variant: Variant | null } | null>(null);
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const siteMenu = useRef<HTMLDialogElement>(null);
  const siteMenuOpener = useRef<HTMLButtonElement>(null);
  const cookieDialog = useRef<HTMLDialogElement>(null);
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);
  const [cookieChoicePending, setCookieChoicePending] = useState(() => {
    try { return window.localStorage.getItem('binote-cookie-choice') === null; }
    catch { return false; }
  });
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);
  // Reading the document only suspends an unanswered first-visit prompt.
  const showCookieConsent = cookieSettingsOpen || (cookieChoicePending && page !== 'privacy');
  const [notice, setNotice] = useState('');
  const [sort, setSort] = useState<'recent' | 'alphabet' | 'price'>('recent');
  const [brandSort, setBrandSort] = useState<'count' | 'alphabet'>('count');
  const [showFilters, setShowFilters] = useState(false);
  const listingResultsRef = useRef<HTMLDivElement>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [draftFilters, setDraftFilters] = useState<{ sort: typeof sort; inStockOnly: boolean }>({ sort: 'recent', inStockOnly: false });
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [capabilities, setCapabilities] = useState<StorefrontCapabilities | null>(null);
  const [capabilityError, setCapabilityError] = useState('');
  const [capabilityRetry, setCapabilityRetry] = useState(0);
  const [checkoutQuote, setCheckoutQuote] = useState<CheckoutQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [checkoutError, setCheckoutError] = useState('');
  const [priceReview, setPriceReview] = useState<{ cartId: string; previousTotalKopecks: number } | null>(null);
  const priceReviewPanel = useRef<HTMLElement>(null);
  const focusedPriceReview = useRef<typeof priceReview>(null);
  const [checkoutUncertain, setCheckoutUncertain] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const phoneInput = useRef<HTMLInputElement>(null);
  const checkoutLock = useRef(false);
  const checkoutKey = useRef<{ cartId: string; key: string } | null>(null);
  const paymentLock = useRef(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentUnavailable, setPaymentUnavailable] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [checkoutData, setCheckoutData] = useState({ phone: '', comment: '' });
  const [activeOrderId, setActiveOrderId] = useState(initialOrderId);
  const [createdOrderId, setCreatedOrderId] = useState('');
  const [paymentReturn, setPaymentReturn] = useState(initialPaymentReturn);
  const [orderResult, setOrderResult] = useState<OrderDetails | null>(null);
  const [orderError, setOrderError] = useState('');
  const [orderRetry, setOrderRetry] = useState(0);
  const [accountOrders, setAccountOrders] = useState<Order[] | null>(null);
  const [accountOrdersError, setAccountOrdersError] = useState('');
  const [accountOrdersRetry, setAccountOrdersRetry] = useState(0);
  const [authToken, setAuthToken] = useState<string | null>(() => getAccessToken());
  const signedIn = Boolean(authToken);
  const [user, setUser] = useState<User | null>(null);
  const [accountTab, setAccountTab] = useState<AccountTab>(initialAccountTab);
  const [accountOrdersFilter, setAccountOrdersFilter] = useState('all');
  const [clearFavoritesOpen, setClearFavoritesOpen] = useState(false);
  const [authError, setAuthError] = useState('');
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const freshReceipt = page === 'order-detail' && signedIn && Boolean(activeOrderId) && activeOrderId === createdOrderId && !paymentReturn;
  const customerScreen = freshReceipt ? 'order-receipt' :
    accountEntryPages.includes(page) || page === 'account' || page === 'order-detail' ? page + (page === 'account' ? ':' + accountTab : '') : '';
  const previousCustomerScreen = useRef(customerScreen);
  useEffect(() => {
    if (customerScreen !== previousCustomerScreen.current) {
      previousCustomerScreen.current = customerScreen;
      if (customerScreen) accountHeading.current?.focus();
    }
  }, [customerScreen]);
  const [authLogin, setAuthLogin] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authNext, setAuthNext] = useState<Page | null>(null);
  const [authName, setAuthName] = useState('');
  const [authConsent, setAuthConsent] = useState(false);
  const [registerErrors, setRegisterErrors] = useState<{ email?: string; password?: string; name?: string; consent?: string }>({});
  const [profileEdit, setProfileEdit] = useState<string | null>(null);
  const profileDraft = profileEdit ?? user?.fullName ?? '';
  const profileRevision = useRef(0);
  const [profileBusy, setProfileBusy] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState({currentPassword: '', newPassword: '', repeated: ''});
  const [passwordBusy, setPasswordBusy] = useState(false);
  const noticeTimer = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const init = { signal: controller.signal };
    setCatalogError('');
    if (categoryPreviewOnly) {
      setServerCategories(previewCategories);
      setCategory(current => current || previewCategories[0]?.name || '');
      setCatalogLoading(false);
      return;
    }
    setCatalogLoading(true);
    Promise.all([
      apiRequest<{ items: Category[] }>('/catalog/categories', init),
      apiRequest<{ items: ProductSummary[]; pages: number }>('/products?limit=100&page=1', init),
    ]).then(async ([categoryResult, productResult]) => {
      if (controller.signal.aborted) return;
      setServerCategories(categoryResult.items);
      setCategory(current => current || categoryResult.items.find(item => !item.parent_id)?.name || '');
      const items = [...productResult.items];
      // Bound the number of simultaneous requests even in a large catalog.
      for (let firstPage = 2; firstPage <= productResult.pages; firstPage += 4) {
        const pages = await Promise.all(Array.from({ length: Math.min(4, productResult.pages - firstPage + 1) }, (_, index) =>
          apiRequest<{ items: ProductSummary[] }>('/products?limit=100&page=' + (firstPage + index), init)
        ));
        if (controller.signal.aborted) return;
        items.push(...pages.flatMap(result => result.items));
      }
      if (!controller.signal.aborted) setCatalogProducts(items.map(mapProduct));
    }).catch(error => {
      if (!controller.signal.aborted) setCatalogError(error instanceof Error ? error.message : 'Не удалось загрузить каталог');
    }).finally(() => { if (!controller.signal.aborted) setCatalogLoading(false); });
    return () => controller.abort();
  }, [catalogRetry]);

  useEffect(() => {
    if (page !== 'product' || !productRouteId) return;
    const controller = new AbortController();
    setProductError(null);
    setProductDetail(null);
    setActiveImage(0);
    apiRequest<ProductDetail>('/products/' + encodeURIComponent(productRouteId), { signal: controller.signal })
      .then(detail => {
        if (controller.signal.aborted) return;
        const product = mapProductDetail(detail);
        setProductDetail({ routeId: productRouteId, product, variants: detail.variants });
        setKnownDetails(previous => ({ ...previous, [product.id]: product }));
      }).catch(error => {
        if (!controller.signal.aborted) setProductError({ routeId: productRouteId, message: error instanceof Error ? error.message : 'Не удалось загрузить товар', notFound: error instanceof ApiError && error.status === 404 });
      });
    return () => controller.abort();
  }, [page, productRouteId, productRetry]);

  useEffect(() => {
    if (!authToken) return;
    const controller = new AbortController();
    const revision = profileRevision.current;
    const isCurrent = () => !controller.signal.aborted && getAccessToken() === authToken && profileRevision.current === revision;
    apiRequest<{ user: User }>('/auth/me', { signal: controller.signal })
      .then(response => { if (isCurrent()) setUser(response.user); })
      .catch(error => {
        if (!isCurrent()) return;
        if (error instanceof ApiError && error.status === 401) {
          updateSession(null);
        } else toast('Не удалось загрузить профиль. Попробуйте обновить страницу.');
      });
    return () => controller.abort();
  }, [authToken]);

  useEffect(() => {
    setServerCart(null);
    setCartError('');
    if (!authToken) return;
    const controller = new AbortController();
    apiRequest<Cart>('/cart', { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setServerCart(result); })
      .catch(error => { if (!controller.signal.aborted) setCartError(error instanceof Error ? error.message : 'Не удалось загрузить корзину'); });
    return () => controller.abort();
  }, [authToken, cartRetry]);

  useEffect(() => {
    if (page !== 'cart' && page !== 'checkout' && page !== 'order-detail') return;
    const controller = new AbortController();
    setCapabilities(null);
    setCapabilityError('');
    apiRequest<StorefrontCapabilities>('/storefront/capabilities', { signal: controller.signal })
      .then(value => {
        if (controller.signal.aborted) return;
        if (typeof value.onlinePaymentAvailable !== 'boolean' || typeof value.pickupAvailable !== 'boolean') throw new Error('Invalid storefront capabilities');
        setCapabilities(value);
      })
      .catch(() => { if (!controller.signal.aborted) setCapabilityError('Не удалось проверить доступность оформления. Повторите попытку.'); });
    return () => controller.abort();
  }, [page, capabilityRetry]);

  useEffect(() => {
    setCheckoutQuote(null);
    setQuoteError('');
    if (page !== 'checkout' || !authToken || !serverCart?.items.length || !capabilities?.onlinePaymentAvailable || !capabilities.pickupAvailable) return;
    const controller = new AbortController();
    const refreshChangedCart = () => {
      // The old cart may have been checked out in another tab. Never submit the new one automatically.
      checkoutKey.current = null;
      setCheckoutUncertain(false);
      setPriceReview(null);
      setCheckoutData(current => ({ ...current, comment: '' }));
      setCheckoutError('Корзина изменилась. Проверьте товары перед оформлением.');
      setServerCart(null);
      setCartRetry(value => value + 1);
    };
    apiRequest<CheckoutQuote>('/checkout/quote', { method: 'POST', body: JSON.stringify({ deliveryMethod: 'pickup' }), signal: controller.signal })
      .then(value => {
        if (controller.signal.aborted || getAccessToken() !== authToken) return;
        if (value.cartId !== serverCart.cartId) refreshChangedCart();
        else setCheckoutQuote(value);
      })
      .catch(error => {
        if (controller.signal.aborted || getAccessToken() !== authToken) return;
        if (error instanceof ApiError && error.code === 'CART_EMPTY') refreshChangedCart();
        else setQuoteError(error instanceof Error ? error.message : 'Не удалось проверить товары и сумму заказа');
      });
    return () => controller.abort();
  }, [page, authToken, serverCart, capabilities, quoteRetry]);

  useEffect(() => {
    if (page !== 'account' || !authToken) return;
    const controller = new AbortController();
    setAccountOrdersError('');
    apiRequest<{ items: Order[] }>('/account/orders', { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setAccountOrders(result.items); })
      .catch(error => { if (!controller.signal.aborted) setAccountOrdersError(error instanceof Error ? error.message : 'Не удалось загрузить заказы'); });
    return () => controller.abort();
  }, [page, authToken, accountOrdersRetry]);

  useEffect(() => {
    if (page !== 'order-detail' || !activeOrderId || !authToken) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let attempts = 0;
    const loadOrder = async () => {
      try {
        const result = await apiRequest<OrderDetails>('/account/orders/' + encodeURIComponent(activeOrderId), { signal: controller.signal });
        if (controller.signal.aborted) return;
        setOrderResult(result);
        setOrderError('');
        if (result.order.status !== 'pending_payment' || result.order.payment_status !== 'pending') {
          setPaymentReturn(false);
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (attempts === 0) setOrderError(error instanceof Error ? error.message : 'Не удалось загрузить заказ');
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return;
      }
      if (paymentReturn && ++attempts < 24) timer = window.setTimeout(loadOrder, 5000);
    };
    setOrderError('');
    void loadOrder();
    return () => { controller.abort(); if (timer !== undefined) window.clearTimeout(timer); };
  }, [page, activeOrderId, authToken, paymentReturn, orderRetry]);

  useEffect(() => {
    const nextUrl = routeForPage(page, category, brand, productRouteId, accountTab, query, activeOrderId, paymentReturn, productSkuHint);
    const currentUrl = window.location.pathname + window.location.search;
    if ((page !== 'product' || productRouteId) && currentUrl !== nextUrl) {
      const nextPath = nextUrl.split('?')[0];
      // Account sections are destinations; normalizing a bare account URL is not.
      const currentTab = new URLSearchParams(window.location.search).get('tab');
      const currentAccountTab = accountTabs.find(tab => tab === currentTab) ?? 'overview';
      const changesAccountSection = page === 'account' && accountTab !== currentAccountTab;
      if (window.location.pathname === nextPath && !changesAccountSection) window.history.replaceState({ page }, '', nextUrl);
      else window.history.pushState({ page }, '', nextUrl);
    }
  }, [page, category, brand, productRouteId, accountTab, query, activeOrderId, paymentReturn, productSkuHint]);

  const activeProduct = productDetail?.routeId === productRouteId ? productDetail : null;
  const selectedProduct = activeProduct?.product;
  const activeProductError = productError?.routeId === productRouteId ? productError : null;
  const productVariants = activeProduct?.variants ?? [];
  useEffect(() => {
    if (page !== 'product' || !activeProduct || !productSkuHint) return;
    const match = activeProduct.variants.find(variant => variant.sku.toUpperCase() === productSkuHint.toUpperCase());
    if (match) setVariantSelection(current => current?.productRouteId === productRouteId && current.variantId === match.id ? current : { productRouteId, variantId: match.id });
  }, [page, activeProduct, productSkuHint, productRouteId]);
  const selectedVariant = productVariants.find(variant => variant.id === selectedVariantId);
  const variantLabel = (variant: Variant) => {
    const name = variant.name?.trim();
    if (!name) return variant.sku;
    return productVariants.some(other => other.id !== variant.id && other.name?.trim() === name) ? name + ' · ' + variant.sku : name;
  };
  const activeVariantSpecs = variantSpecifications(selectedVariant);
  const orderDetails = signedIn && orderResult?.order.id === activeOrderId ? orderResult : null;
  const savedDelivery = orderDelivery(orderDetails?.order.delivery_snapshot_json);
  const checkoutAvailable = capabilities?.onlinePaymentAvailable === true && capabilities.pickupAvailable;
  const verifiedQuote = checkoutAvailable && checkoutQuote?.cartId === serverCart?.cartId ? checkoutQuote : null;
  const activePriceReview = priceReview?.cartId === serverCart?.cartId ? priceReview : null;
  const canReadPriceReview = page === 'checkout' && Boolean(verifiedQuote) && !checkoutBusy;
  useEffect(() => {
    const panel = priceReviewPanel.current;
    if (!canReadPriceReview || !activePriceReview || !panel || focusedPriceReview.current === activePriceReview) return;
    // Announce the new decision once, with the verified values in the focus target.
    focusedPriceReview.current = activePriceReview;
    panel.focus();
  }, [activePriceReview, canReadPriceReview]);
  const awaitingPayment = orderDetails?.order.status === 'pending_payment' && orderDetails.order.payment_status === 'pending';
  const serverCartLines = signedIn ? serverCart?.items ?? [] : [];
  const totalUnits = serverCartLines.reduce((sum, item) => sum + item.quantity, 0);
  const cartBadge = totalUnits > 99 ? '99+' : totalUnits || undefined;
  const cartLabel = 'Корзина' + (totalUnits ? ', ' + totalUnits + ' шт.' : '');
  const selectedCartLine = selectedProduct && (!productVariants.length || selectedVariant)
    ? serverCartLines.find(line => line.product_id === selectedProduct.id && line.variant_id === (selectedVariant?.id ?? null))
    : undefined;
  const selectedUnits = selectedCartLine?.quantity ?? 0;
  const detailStock = selectedVariant?.available_quantity ?? selectedProduct?.availableQuantity ?? 0;
  // An older Worker may aggregate a product's stock across warehouses, but its
  // cart line already reports the amount that can actually be fulfilled together.
  const selectedStock = Math.min(detailStock, selectedCartLine?.available_quantity ?? detailStock);
  const selectedCartLimit = Math.min(99, selectedStock);
  const cartTotal = signedIn ? (serverCart?.subtotalKopecks ?? 0) / 100 : 0;
  const cartLoading = signedIn && !serverCart && !cartError;

  useEffect(() => {
    const pageTitles: Record<Page, string> = {
      home: 'Запчасти и комплектующие для ноутбуков — Бинот', catalog: 'Каталог запчастей — Бинот',
      products: category + ' ' + brand + ' — Бинот', product: (selectedProduct?.title || 'Товар') + ' — Бинот',
      cart: 'Корзина — Бинот', checkout: 'Оформление заказа — Бинот', 'order-success': 'Заказ принят — Бинот', 'order-detail': 'Заказ — Бинот',
      auth: 'Вход в аккаунт — Бинот', login: 'Вход в аккаунт — Бинот', 'login-email': 'Вход по электронной почте — Бинот',
      'login-code': 'Подтверждение входа — Бинот', register: 'Регистрация — Бинот', 'register-code': 'Подтверждение регистрации — Бинот', 'recover-password': 'Восстановление пароля — Бинот',
      favorites: 'Избранное — Бинот', compare: 'Сравнение товаров — Бинот', account: 'Личный кабинет — Бинот',
      search: 'Поиск товаров — Бинот', contacts: 'Контакты — Бинот', warranty: 'Возврат и гарантия — Бинот',
      privacy: 'Политика конфиденциальности — Бинот', admin: 'Административная панель — Бинот',
      'admin-preview': 'Демо админ-панели — Бинот', 'not-found': 'Страница не найдена — Бинот',
    };
    const descriptions: Partial<Record<Page, string>> = {
      home: 'Каталог запчастей и комплектующих для ноутбуков: аккумуляторы, клавиатуры, системы охлаждения и другие детали.',
      catalog: 'Каталог запчастей и комплектующих для ноутбуков. Выберите категорию и производителя.',
      products: 'Подборка ' + category + ' бренда ' + brand + '. Характеристики и цены товаров.',
      product: selectedProduct ? selectedProduct.title + '. Характеристики, артикул и цена.' : undefined,
      search: 'Поиск запчастей и комплектующих для ноутбуков.',
      contacts: 'Контактная информация и способы связи с магазином Бинот.',
      warranty: 'Информация о возврате товаров и гарантийных условиях.',
      privacy: 'Информация об обработке персональных данных.',
    };
    const noIndex = ['cart','checkout','order-success','order-detail','auth','login','login-email','login-code','register','register-code','recover-password','favorites','compare','account','admin','admin-preview','not-found','search'].includes(page) || (page === 'product' && !selectedProduct);
    document.title = pageTitles[page];
    const setMeta = (kind: 'name' | 'property', key: string, value: string) => {
      let element = document.head.querySelector('meta[' + kind + '="' + key + '"]') as HTMLMetaElement | null;
      if (!element) { element = document.createElement('meta'); element.setAttribute(kind, key); document.head.appendChild(element); }
      element.content = value;
    };
    setMeta('name', 'description', descriptions[page] || pageTitles[page]);
    setMeta('name', 'robots', noIndex ? 'noindex,follow' : 'index,follow');
    setMeta('property', 'og:title', pageTitles[page]);
    setMeta('property', 'og:description', descriptions[page] || pageTitles[page]);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:url', window.location.origin + window.location.pathname + window.location.search);
    setMeta('property', 'og:image', window.location.origin + '/assets/og-binote.svg');
    let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!noIndex) {
      if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
      canonical.href = window.location.origin + window.location.pathname + (page === 'product' ? '' : window.location.search);
    } else if (canonical) canonical.remove();
  }, [page, category, brand, selectedProduct, query, activeOrderId]);

  useEffect(() => {
    const syncFromHistory = () => {
      const url = new URL(window.location.href);
      const nextPage = pageFromPath(url.pathname);
      setPageState(nextPage);
      setCategory(url.searchParams.get('category') || '');
      setBrand(url.searchParams.get('brand') || '');
      setQuery(url.searchParams.get('q') || '');
      const nextTab = url.searchParams.get('tab') as AccountTab | null;
      setAccountTab(nextTab && accountTabs.includes(nextTab) ? nextTab : 'overview');
      setActiveOrderId(pathId(url.pathname, '/account/orders/'));
      setCreatedOrderId('');
      setPaymentReturn(url.searchParams.get('payment') === 'return');
      setPaymentError('');
      setProductRouteId(pathId(url.pathname, '/product/'));
      setProductSkuHint(url.searchParams.get('sku')?.trim().slice(0, 64) || '');
      setVariantSelection(null);
    };
    window.addEventListener('popstate', syncFromHistory);
    return () => window.removeEventListener('popstate', syncFromHistory);
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem('binote-favorites-v1', JSON.stringify(favorites)); } catch { /* Storage is optional. */ }
  }, [favorites]);
  useEffect(() => {
    try { window.localStorage.setItem('binote-compare-v1', JSON.stringify(compare)); } catch { /* Storage is optional. */ }
  }, [compare]);

  const selectedCategory = serverCategories.find(item => item.name === category);
  const categoryIds = useMemo(() => {
    if (!selectedCategory) return new Set<string>();
    const ids = new Set([selectedCategory.id]);
    for (let changed = true; changed;) {
      changed = false;
      for (const item of serverCategories) {
        if (item.parent_id && ids.has(item.parent_id) && !ids.has(item.id)) { ids.add(item.id); changed = true; }
      }
    }
    return ids;
  }, [selectedCategory, serverCategories]);
  const categoryProducts = useMemo(() => catalogProducts.filter(item => !category || categoryIds.has(item.categoryId) || item.category === category), [catalogProducts, categoryIds, category]);
  const visibleProducts = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('ru');
    let list = page === 'search'
      ? catalogProducts.filter(item => [item.title, item.article, item.brand, item.category, item.description, ...item.variantSkus].join(' ').toLocaleLowerCase('ru').includes(search))
      : categoryProducts.filter(item => !brand || item.brand === brand);
    if (inStockOnly && page !== 'search') list = list.filter(item => item.availableQuantity > 0);
    if (sort === 'price') list = [...list].sort((a, b) => a.price - b.price);
    if (sort === 'alphabet') list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    return list;
  }, [catalogProducts, categoryProducts, page, brand, query, sort, inStockOnly]);

  // The list exposes searchable SKUs, but not a specific variant's live price or stock.
  // Read only the single unambiguous exact match, never assume a fuzzy result's configuration.
  const searchSku = page === 'search' ? query.trim().toUpperCase() : '';
  const exactVariantProducts = searchSku && productCatalogReady
    ? visibleProducts.filter(item => item.variantSkus.some(sku => sku.toUpperCase() === searchSku)) : [];
  const exactSearchProductId = exactVariantProducts.length === 1 && !visibleProducts.some(item => item.article.toUpperCase() === searchSku)
    ? exactVariantProducts[0].id : '';
  useEffect(() => {
    setSearchVariantDetails(null);
    if (!exactSearchProductId || !searchSku) return;
    const controller = new AbortController();
    const update = (variant: Variant | null) => {
      if (!controller.signal.aborted) setSearchVariantDetails({ productId: exactSearchProductId, sku: searchSku, variant });
    };
    void apiRequest<ProductDetail>('/products/' + encodeURIComponent(exactSearchProductId), { signal: controller.signal })
      .then(detail => {
        const match = detail.product.id === exactSearchProductId ? detail.variants.find(item =>
          item.sku.toUpperCase() === searchSku && Number.isFinite(item.price_kopecks) && Number.isFinite(item.available_quantity)) : undefined;
        update(match ?? null);
      }).catch(() => update(null));
    return () => controller.abort();
  }, [exactSearchProductId, searchSku]);

  const rootCategories = serverCategories.filter(item => !item.parent_id);
  const homeCategories = rootCategories.map(item => {
    const art = categoryArt(item.name);
    const label = specKey(item.name);
    // These exports depict specific parts. Don't substitute a charger for a connector or a laptop case for accessories.
    const illustrated = !(art === 'power' && /разъем|гнездо|штекер|переходник/.test(label)) && !(art === 'cases' && !label.includes('корпус'));
    return {
      ...item, art, artwork: illustrated ? homeCategoryAssets[art] : undefined,
    };
  });
  const illustratedCategories = homeCategories.filter(item => item.artwork).sort((a, b) => archiveCategoryRank(a.name) - archiveCategoryRank(b.name));
  const referenceCategories = illustratedCategories.slice(0, archiveHomeOrder.length);
  const fullReferenceShelf = referenceCategories.length === archiveHomeOrder.length && referenceCategories.every((item, index) => archiveCategoryRank(item.name) === index);
  const textCategories = homeCategories.filter(item => !item.artwork);
  const categoryBrands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of categoryProducts) counts.set(item.brand, (counts.get(item.brand) ?? 0) + 1);
    return [...counts].sort(([nameA, countA], [nameB, countB]) => (brandSort === 'count' ? countB - countA : 0) || nameA.localeCompare(nameB, 'ru')).map(([name]) => name);
  }, [categoryProducts, brandSort]);

  useEffect(() => {
    if (page !== 'compare') return;
    const controller = new AbortController();
    const ids = compare.filter(id => !knownDetails[id]);
    if (!ids.length) return;
    void Promise.allSettled(ids.map(async id => {
      const detail = await apiRequest<ProductDetail>('/products/' + encodeURIComponent(id), { signal: controller.signal });
      return mapProductDetail(detail);
    })).then(results => {
      if (controller.signal.aborted) return;
      const updates = results.flatMap(result => result.status === 'fulfilled' ? [[result.value.id, result.value]] : []);
      if (updates.length) setKnownDetails(current => ({ ...current, ...Object.fromEntries(updates) }));
    });
    return () => controller.abort();
  }, [page, compare, knownDetails]);

  const findCatalogProduct = (id: string) => knownDetails[id] ?? catalogProducts.find(item => item.id === id);
  const comparedProducts = compare.map(findCatalogProduct).filter((item): item is CatalogProduct => Boolean(item));
  const favoriteProducts = favorites.map(findCatalogProduct).filter((item): item is CatalogProduct => Boolean(item));
  const comparisonRowsData = ['Цена', ...new Set(comparedProducts.flatMap(item => item.specs.map(spec => spec.label).filter(label => label !== 'Цена')))].map(label => ({ label }));
  const [comparisonViewport, comparisonOverflows] = useViewportOverflow<HTMLDivElement>('horizontal', page === 'compare' && comparedProducts.length > 0);
  const [menuViewport, menuOverflows] = useViewportOverflow<HTMLElement>('vertical', siteMenuOpen);
  const formatPrice = (value: number) => value.toLocaleString('ru-RU') + ' ₽';

  function toast(message: string) {
    window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3500);
  }

  function closeCookieDialog() {
    // Close before unmounting so the dialog restores the active element from when it opened.
    cookieDialog.current?.close();
    setCookieSettingsOpen(false);
  }

  function saveCookieChoice(choice: 'necessary' | 'all') {
    try { window.localStorage.setItem('binote-cookie-choice', choice); }
    catch { /* The preference remains session-only when storage is disabled. */ }
    setCookieChoicePending(false);
    closeCookieDialog();
  }

  function closeSiteMenu() {
    siteMenu.current?.close();
    setSiteMenuOpen(false);
  }

  function navigateFromMenu(next: Page) {
    closeSiteMenu();
    setPage(next);
    if (next === 'warranty') window.scrollTo(0, 0);
  }

  function openCategory(name: string) {
    setCatalogPickerOpen(false);
    setCategory(name);
    setBrand('');
    setInStockOnly(false);
    setPage('catalog');
  }

  function openProducts(nextBrand: string, nextCategory = category) {
    setBrand(nextBrand);
    setCategory(nextCategory);
    setInStockOnly(false);
    setShowFilters(false);
    setPage('products');
  }

  function requireSignIn(next: Page) {
    setAuthNext(next);
    setPage('auth');
  }

  function chooseProduct(id: string, variantId?: string | null, skuHint = '') {
    setProductRouteId(id);
    setProductSkuHint(skuHint);
    setVariantSelection(variantId ? { productRouteId: id, variantId } : null);
    setProductError(null);
    setPage('product');
  }

  async function changeCart(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object): Promise<boolean> {
    if (cartLock.current || !authToken) return false;
    cartLock.current = true;
    setCartBusy(true);
    try {
      const result = await apiRequest<Cart>(path, { method, body: body && JSON.stringify(body) });
      if (getAccessToken() !== authToken) return false;
      setServerCart(result);
      setCartError('');
      if (page === 'product' && selectedProduct) {
        const freshLine = result.items.find(line => line.product_id === selectedProduct.id && line.variant_id === (selectedVariant?.id ?? null));
        if (freshLine && freshLine.available_quantity > detailStock) setProductRetry(value => value + 1);
      }
      return true;
    } catch (error) {
      if (getAccessToken() === authToken) {
        toast(error instanceof Error ? error.message : 'Не удалось изменить корзину');
        if (error instanceof ApiError && ['CART_QUANTITY_UNAVAILABLE', 'CART_LINE_NOT_FOUND', 'CART_CHANGED'].includes(error.code)) {
          setCartRetry(value => value + 1);
          if (page === 'product') setProductRetry(value => value + 1);
          if (page === 'account' && accountTab === 'favorites') {
            setKnownDetails({});
            setCatalogRetry(value => value + 1);
          }
        }
      }
      return false;
    } finally { cartLock.current = false; setCartBusy(false); }
  }

  async function addToCart() {
    if (!selectedProduct) return;
    if (!signedIn) { requireSignIn('product'); return; }
    if ((productVariants.length && !selectedVariant) || selectedUnits >= selectedCartLimit) { toast('Доступное количество уже в корзине'); return; }
    if (await changeCart('/cart/items', 'POST', { productId: selectedProduct.id, variantId: selectedVariant?.id, quantity: 1 })) toast('Товар добавлен в корзину');
  }

  function toggleFavorite(id: string) {
    setFavorites(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function toggleCompare(id: string) {
    setCompare(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function removeFromComparison(item?: CatalogProduct) {
    const index = item ? comparedProducts.findIndex(product => product.id === item.id) : -1;
    const neighbor = index >= 0 ? comparedProducts[index + 1] ?? comparedProducts[index - 1] : undefined;
    setCompare(current => item ? current.filter(id => id !== item.id) : []);
    // The activated button leaves the page. Keep keyboard users at the same
    // position in the list, or announce the empty state after the last removal.
    requestAnimationFrame(() => document.getElementById(neighbor ? 'comparison-remove-' + neighbor.id : 'comparison-empty-title')?.focus());
  }

  function updateSession(session: { user: User; accessToken: string } | null) {
    if (session) setAccessToken(session.accessToken);
    else clearAccessToken();
    setAuthToken(session?.accessToken ?? null);
    setUser(session?.user ?? null);
    setProfileEdit(null);
    setProfileBusy(false);
  }

  function signedInAs(result: { user: User; accessToken: string }) {
    updateSession(result);
    setAuthPassword('');
    if (authNext) { setPage(authNext); setAuthNext(null); }
    else { setAccountTab('overview'); setPage('account'); }
  }

  async function finishSignIn(event: FormEvent) {
    event.preventDefault();
    if (authBusy) return;
    setAuthError('');
    setAuthBusy(true);
    try {
      signedInAs(await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email: authLogin.trim(), password: authPassword }) }));
      toast('Вы вошли в аккаунт');
    } catch (error) { setAuthError(error instanceof Error ? error.message : 'Не удалось войти'); }
    finally { setAuthBusy(false); }
  }

  async function registerAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (authBusy) return;
    setAuthError('');
    const errors = {
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authLogin.trim()) ? undefined : 'Введите корректный адрес электронной почты.',
      password: authPassword.length >= 12 && authPassword.length <= 128 ? undefined : 'Введите от 12 до 128 символов.',
      name: authName.trim().length >= 2 ? undefined : 'Укажите имя и фамилию.',
      consent: authConsent ? undefined : 'Необходимо подтвердить согласие на обработку данных.',
    };
    setRegisterErrors(errors);
    const firstInvalid = Object.entries(errors).find(([, message]) => message);
    if (firstInvalid) {
      event.currentTarget.querySelector<HTMLElement>('#register-' + firstInvalid[0])?.focus();
      return;
    }
    setAuthBusy(true);
    try {
      signedInAs(await apiRequest('/auth/register', { method: 'POST', body: JSON.stringify({ email: authLogin.trim(), password: authPassword, fullName: authName.trim() }) }));
      toast('Аккаунт создан');
    } catch (error) {
      if (error instanceof ApiError && error.fields) setRegisterErrors({ email: error.fields.email, password: error.fields.password, name: error.fields.fullName });
      setAuthError(error instanceof Error ? error.message : 'Не удалось зарегистрироваться');
    } finally { setAuthBusy(false); }
  }

  function goBackToCart() {
    setCartRetry(value => value + 1);
    setPage('cart');
  }

  async function submitCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authToken || !serverCart || !verifiedQuote || verifiedQuote.totalKopecks <= 0 || checkoutLock.current) return;
    const phone = normalizeCheckoutPhone(checkoutData.phone);
    if (!phone) {
      setPhoneError(CHECKOUT_PHONE_ERROR);
      phoneInput.current?.focus();
      return;
    }

    setPhoneError('');
    setCheckoutError('');
    checkoutLock.current = true;
    setCheckoutBusy(true);
    try {
      // Keep the same key until the server definitively rejects the attempt or returns the order.
      const attempt = checkoutKey.current?.cartId === serverCart.cartId ? checkoutKey.current : { cartId: serverCart.cartId, key: crypto.randomUUID() };
      checkoutKey.current = attempt;
      const order = await apiRequest<{ orderId: string; orderNumber: string }>('/checkout/orders', {
        method: 'POST', headers: { 'Idempotency-Key': attempt.key },
        body: JSON.stringify({
          deliveryMethod: 'pickup', phone, comment: checkoutData.comment,
          expectedCartId: verifiedQuote.cartId, expectedCartVersion: verifiedQuote.cartVersion,
          expectedTotalKopecks: verifiedQuote.totalKopecks,
        }),
      });
      if (getAccessToken() !== authToken) return;
      checkoutKey.current = null;
      setCheckoutUncertain(false);
      setPriceReview(null);
      setCheckoutData(current => ({ ...current, comment: '' }));
      setServerCart(null);
      setCartRetry(value => value + 1);
      setAccountOrders(null);
      openOrder(order.orderId, true);
    } catch (error) {
      if (getAccessToken() !== authToken) return;
      const apiError = error instanceof ApiError ? error : null;
      if (apiError?.fields?.phone) {
        setPhoneError(apiError.fields.phone);
        phoneInput.current?.focus();
      } else if (apiError && ['CHECKOUT_CART_CHANGED', 'CHECKOUT_TOTAL_CHANGED', 'CHECKOUT_QUOTE_REQUIRED', 'CHECKOUT_CONFLICT', 'INSUFFICIENT_STOCK', 'CART_EMPTY'].includes(apiError.code)) {
        checkoutKey.current = null;
        setCheckoutUncertain(false);
        setCheckoutError(apiError.message);
        // Update the view, never create a new order until the buyer reviews and submits it again.
        if (apiError.code === 'CHECKOUT_TOTAL_CHANGED') {
          setPriceReview({ cartId: verifiedQuote.cartId, previousTotalKopecks: verifiedQuote.totalKopecks });
          setCheckoutQuote(null);
          setQuoteRetry(value => value + 1);
        } else {
          setPriceReview(null);
          setCartRetry(value => value + 1);
        }
      } else if (apiError && ['CHECKOUT_PAYMENT_UNAVAILABLE', 'DELIVERY_METHOD_DISABLED'].includes(apiError.code)) {
        checkoutKey.current = null;
        setCheckoutUncertain(false);
        setCapabilityRetry(value => value + 1);
        setCheckoutError(apiError.message);
      } else {
        const finalError = apiError && apiError.status >= 400 && apiError.status < 500 && apiError.code !== 'REQUEST_IN_PROGRESS';
        setCheckoutUncertain(!finalError);
        if (finalError) setCheckoutError(apiError.message);
        else setCheckoutError('Не удалось подтвердить оформление. Повторите попытку: второй заказ не создастся.');
      }
    } finally {
      checkoutLock.current = false;
      setCheckoutBusy(false);
    }
  }

  async function startOrderPayment(orderId: string) {
    if (!orderId || paymentLock.current || !signedIn) return;
    paymentLock.current = true;
    setPaymentBusy(true);
    setPaymentError('');
    try {
      const result = await apiRequest<{ confirmationUrl?: string; processed?: boolean }>('/orders/' + encodeURIComponent(orderId) + '/payment', { method: 'POST' });
      if (result.processed) { setOrderRetry(value => value + 1); return; }
      if (!result.confirmationUrl || !result.confirmationUrl.startsWith('https://')) throw new Error('Платёжная ссылка недоступна');
      window.location.assign(result.confirmationUrl);
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Не удалось создать платёж';
      if (error instanceof ApiError && ['PAYMENT_PROVIDER_NOT_CONFIGURED', 'PAYMENT_RETURN_URL_INVALID'].includes(error.code)) {
        setPaymentUnavailable(true);
        setPaymentError('');
      } else setPaymentError(text);
    } finally { paymentLock.current = false; setPaymentBusy(false); }
  }

  async function logout() {
    const request = apiRequest('/auth/logout', { method: 'POST' });
    updateSession(null);
    setAccountOrders(null);
    setOrderResult(null);
    setCreatedOrderId('');
    setServerCart(null);
    setCartError('');
    setCheckoutData({ phone: '', comment: '' });
    setCheckoutError('');
    setCheckoutUncertain(false);
    setPriceReview(null);
    setPhoneError('');
    setAuthNext(null);
    setPasswordDraft({ currentPassword: '', newPassword: '', repeated: '' });
    checkoutKey.current = null;
    setPage('home');
    try { await request; } catch { /* Local logout still completes. */ }
  }

  function goToAccount(tab: AccountTab) {
    setClearFavoritesOpen(false);
    if (tab !== 'orders' && tab !== 'tracking') setAccountOrdersFilter('all');
    setAccountTab(tab);
    setPage('account');
  }

  function openOrder(id: string, justCreated = false) {
    setActiveOrderId(id);
    setCreatedOrderId(justCreated ? id : '');
    setOrderError('');
    setPaymentError('');
    setPaymentUnavailable(false);
    setPaymentReturn(false);
    setPage('order-detail');
  }

  function renderOrderPayment(receipt = false) {
    if (!awaitingPayment) return null;
    return <div className={'order-payment-state' + (receipt ? ' receipt-payment' : '')}>
      {paymentReturn && <><p>Ждём подтверждения платежа. Не оплачивайте заказ повторно, пока не обновится статус.</p>
        <StoreButton onClick={() => setOrderRetry(value => value + 1)}>Обновить статус</StoreButton></>}
      {paymentError && <p role="alert">{paymentError}</p>}
      {paymentUnavailable || capabilities?.onlinePaymentAvailable === false
        ? <p><b>Онлайн-оплата временно недоступна.</b> Если нужна помощь с заказом, откройте контакты магазина.</p>
        : capabilityError ? <><p role="alert">{capabilityError}</p><StoreButton onClick={() => setCapabilityRetry(value => value + 1)}>Проверить оплату</StoreButton></>
        : !capabilities ? <p role="status">Проверяем доступность оплаты…</p>
        : !paymentReturn && <>{!receipt && <p>Заказ ещё не оплачен. После подтверждения платежа статус обновится.</p>}
          <StoreButton tone="primary" disabled={paymentBusy} onClick={() => void startOrderPayment(activeOrderId)}>{paymentBusy ? 'Открываем оплату…' : 'Оплатить через ЮKassa'}</StoreButton></>}
    </div>;
  }

  function openAuth(next: Page) {
    setAuthError('');
    setAuthPassword('');
    setPage(next);
  }

  function renderAuthRegister() {
    return <div className="account-auth-footer"><span>Нет аккаунта?</span><StoreButton type="button" className="binote-auth-neutral" onClick={() => openAuth('register')}>Зарегистрироваться</StoreButton></div>;
  }

  function renderAccountRail(activeTab: AccountTab) {
    return <aside className="account-sidebar">
      <div className="account-user-card"><div className="account-avatar" aria-hidden="true" /><div><b>{user?.fullName || 'Ваш аккаунт'}</b><small>{user?.email}</small></div></div>
      <nav className="binote-account-nav" aria-label="Разделы личного кабинета">
        {accountNav.map(tab => {
          const active = activeTab === tab.id || (activeTab === 'tracking' && tab.id === 'orders');
          return <StoreButton key={tab.id} className="account-tab" aria-current={active ? 'page' : undefined} data-selected={active || undefined} onClick={() => goToAccount(tab.id)}>{tab.label}</StoreButton>;
        })}
      </nav>
      <StoreButton className="account-logout" tone="quiet" aria-label="Выйти из аккаунта" onClick={() => void logout()}>Выйти из аккаунта</StoreButton>
    </aside>;
  }

  function renderOrders(limit?: number) {
    if (accountOrdersError) return <StoreState title="Не удалось загрузить заказы" message={accountOrdersError} action="Повторить" onAction={() => setAccountOrdersRetry(value => value + 1)} error />;
    if (!accountOrders) return <p role="status">Загружаем заказы…</p>;
    if (!accountOrders.length) return <p className="account-empty">У вас пока нет заказов.</p>;
    if (limit) return <div className="binote-order-table" role="table" aria-label="Последние заказы">
      <div className="binote-order-table-head" role="row"><span role="columnheader">Заказ и номер</span><span role="columnheader">Дата</span><span role="columnheader">Статус</span><span role="columnheader">Сумма</span></div>
      {accountOrders.slice(0, limit).map(order => <div className="binote-order-table-row" role="row" key={order.id}>
        <span role="cell"><button className="binote-order-number" onClick={() => openOrder(order.id)}>Заказ № {order.order_number}</button></span>
        <span role="cell"><time dateTime={new Date(order.created_at).toISOString()}>{formatDate(order.created_at)}</time></span>
        <span role="cell"><StatusChip status={orderStatus(order.status)} /></span>
        <strong role="cell">{formatPrice(order.total_kopecks / 100)}</strong>
      </div>)}
    </div>;
    const matches = accountOrderFilters.find(filter => filter.id === accountOrdersFilter)?.matches ?? accountOrderFilters[0].matches;
    const visibleOrders = accountOrders.filter(matches);
    return <>
      <div className="binote-order-filters" role="group" aria-label="Фильтр заказов">{accountOrderFilters.map(filter =>
        <StoreButton key={filter.id} aria-pressed={accountOrdersFilter === filter.id} onClick={() => setAccountOrdersFilter(filter.id)}>{filter.label}<span className="binote-filter-count">{accountOrders.filter(filter.matches).length}</span></StoreButton>)}</div>
      {!visibleOrders.length && <p className="account-empty" role="status">Нет заказов с этим статусом.</p>}
      <div className="binote-order-list">{visibleOrders.map(order =>
        <article className="account-order-card customer-order-card" key={order.id}>
          <div className="customer-order-reference"><b id={'customer-order-number-' + order.id}>Заказ № {order.order_number}</b>
            <time dateTime={new Date(order.created_at).toISOString()}>{formatDate(order.created_at)}</time>
          </div>
          <StatusChip status={orderStatus(order.status)} />
          <strong className="customer-order-price">{formatPrice(order.total_kopecks / 100)}</strong>
          <StoreButton tone="quiet" aria-describedby={'customer-order-number-' + order.id} onClick={() => openOrder(order.id)}>{order.status === 'shipped' ? 'Отследить заказ' : 'Подробнее'} <MotionTextGlyph name="inline-arrow">→</MotionTextGlyph></StoreButton>
        </article>)}</div>
    </>;
  }

  function renderAccountFavorite(item: CatalogProduct) {
    const selectOptions = item.priceFrom || item.variantSkus.length > 0;
    const soldOut = item.availableQuantity <= 0;
    const quantity = serverCartLines.find(line => line.product_id === item.id && !line.variant_id)?.quantity ?? 0;
    return <article className="binote-saved-card" key={item.id}>
      <button className="binote-saved-product" id={'account-favorite-' + item.id} onClick={() => chooseProduct(item.id)}>
        <span className="binote-saved-image"><ProductArt product={item} compact decorative /></span>
        <span className="binote-saved-description"><small>{item.category}</small><b>{item.title}</b><strong>{item.priceFrom ? 'от ' : ''}{formatPrice(item.price)}</strong><small>Артикул: {item.article}</small>
          <small>{soldOut ? 'Нет в наличии' : 'В наличии: ' + item.availableQuantity + ' шт.'}</small></span>
      </button>
      <div className="binote-saved-actions" role="group" aria-label={'Действия с товаром: ' + item.title}>
        <StoreButton tone="primary" className="binote-account-blue" disabled={!selectOptions && (soldOut || quantity >= Math.min(99, item.availableQuantity) || cartBusy || cartLoading || Boolean(cartError))} onClick={async () => {
          if (selectOptions) { chooseProduct(item.id); return; }
          if (await changeCart('/cart/items', 'POST', { productId: item.id, quantity: 1 })) toast('Товар добавлен в корзину');
        }}>{selectOptions ? 'Выбрать' : soldOut ? 'Нет в наличии' : quantity >= Math.min(99, item.availableQuantity) ? 'Уже в корзине' : cartError ? 'Корзина недоступна' : 'В корзину'}</StoreButton>
        <StoreButton tone="danger" onClick={() => {
          const index = favoriteProducts.findIndex(product => product.id === item.id);
          const neighbor = favoriteProducts[index + 1] ?? favoriteProducts[index - 1];
          toggleFavorite(item.id);
          requestAnimationFrame(() => (neighbor ? document.getElementById('account-favorite-' + neighbor.id) : accountHeading.current)?.focus());
        }}>Убрать</StoreButton>
      </div>
    </article>;
  }

  function renderHomeCategory(item: (typeof homeCategories)[number], index: number) {
    return <button className={'category-card' + (item.artwork ? '' : ' category-card-generic')} key={item.id} data-artwork={item.artwork ? item.art : undefined} aria-label={item.name} onClick={() => openCategory(item.name)}>
      <span className="category-title">{item.name}</span>
      <CategoryArtwork key={item.artwork || 'fallback'} src={item.artwork} eager={index < 8} label={item.name} />
      {!item.artwork && <MotionChevron />}
    </button>;
  }

  function figmaCatalogButton(close = false) {
    return <StoreButton className="figma-action-primary" tone="primary" icon={close ? 'close' : 'menu'} onClick={() => setPage(close ? 'home' : 'catalog')}>
      {close ? 'Закрыть каталог' : 'Открыть каталог'}
    </StoreButton>;
  }

  function figmaCartButton() {
    return <StoreButton className="figma-action-dark" tone="primary" icon="cart" badge={cartBadge} aria-label={cartLabel} onClick={() => setPage('cart')}>Корзина</StoreButton>;
  }

  function figmaBrowseActions(className = '') {
    return <nav className={'figma-actions ' + className} aria-label="Быстрые действия">{figmaCatalogButton()}{figmaCartButton()}</nav>;
  }

  function productPurchaseControl(wide = false) {
    if (!selectedProduct) return null;
    return <StoreButton className={'purchase-button' + (wide ? ' figma-action-dark' : '')} tone="primary" icon="cart"
      aria-label={cartBusy ? 'Добавляем…' : signedIn ? 'Добавить в корзину' : 'Войти, чтобы добавить в корзину'}
      disabled={cartBusy || cartLoading || Boolean(productVariants.length && !selectedVariant) || selectedUnits >= selectedCartLimit}
      onClick={() => void addToCart()}>{cartBusy ? 'Добавляем…' : signedIn ? (wide ? 'Добавить в корзину' : 'В корзину') : 'Войти, чтобы добавить'}</StoreButton>;
  }

  function cartStatusControl(className = '') {
    return selectedUnits > 0 && <StoreButton className={'purchase-cart-status ' + className} tone="quiet" aria-label={'Открыть корзину · ' + selectedUnits + ' шт.'} onClick={() => setPage('cart')}>В корзине: {selectedUnits} шт.</StoreButton>;
  }

  function productUtilityControls(includeCartStatus = true) {
    if (!selectedProduct) return null;
    const id = selectedProduct.id;
    return <div className="product-icon-actions" role="group" aria-label="Действия с товаром">
      <StoreButton tone="quiet" icon="compare" aria-label="Сравнить" title="Сравнить" aria-pressed={compare.includes(id)} onClick={() => toggleCompare(id)} />
      <StoreButton tone="quiet" icon="heart" aria-label="В избранное" title="В избранное" aria-pressed={favorites.includes(id)} onClick={() => toggleFavorite(id)} />
      {includeCartStatus && cartStatusControl()}
    </div>;
  }

  function renderProductCard(item: CatalogProduct, surface: 'catalog' | 'search' | 'saved' = 'catalog') {
    const exact = surface === 'search' && item.id === exactSearchProductId;
    const matchingDetails = exact && searchVariantDetails?.productId === item.id && searchVariantDetails.sku === searchSku ? searchVariantDetails : null;
    const variant = matchingDetails?.variant;
    const linkedSku = surface === 'search' ? item.variantSkus.find(sku => sku.toUpperCase() === searchSku) : undefined;
    return <article className={'listing-card' + (surface === 'catalog' ? '' : ' ' + surface + '-hit')} key={item.id}>
      <button className={'listing-main' + (surface === 'search' ? ' search-hit-main' : '')} onClick={() => chooseProduct(item.id, null, linkedSku)}>
        <div className="listing-image"><ProductArt product={item} decorative /></div>
        <span className="listing-info">
          <span className="listing-name">{item.title}</span>
          {exact ? <span className="listing-variant-detail">
            {variant?.name && <span>{variant.name}</span>}
            <span>Артикул: {variant?.sku || linkedSku}</span>
          </span> : <span className="listing-sku">Артикул: {item.article}</span>}
          {variant ? <span className="listing-offer">
            <strong className="listing-price">{formatPrice(variant.price_kopecks / 100)}</strong>
            <span className="listing-stock" data-in-stock={variant.available_quantity > 0}>{variant.available_quantity > 0 ? 'В наличии: ' + variant.available_quantity + ' шт.' : 'Нет в наличии'}</span>
          </span> : exact ? <span className="listing-variant-status">{matchingDetails ? 'Цена и наличие в карточке товара' : 'Проверяем цену и наличие…'}</span> : <span className="listing-offer">
            <strong className="listing-price">{item.priceFrom && <span className="listing-price-prefix">от </span>}{formatPrice(item.price)}</strong>
            <span className="listing-stock" data-in-stock={item.availableQuantity > 0}>{item.availableQuantity > 0 ? 'В наличии' : 'Нет в наличии'}</span>
          </span>}
        </span>
      </button>
      <div className="listing-controls" role="group" aria-label={'Действия с товаром: ' + item.title}>
        <StoreButton tone="quiet" icon="heart" aria-label="В избранное" title="В избранное" aria-pressed={favorites.includes(item.id)} onClick={() => toggleFavorite(item.id)} />
        <StoreButton tone="quiet" icon="compare" aria-label="Сравнить" title="Сравнить" aria-pressed={compare.includes(item.id)} onClick={() => toggleCompare(item.id)} />
      </div>
    </article>;
  }

  if (page === 'not-found') return <main className="not-found-screen">
    <img className="not-found-figma-art" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-3.png" alt="" aria-hidden="true" />
    <h1>Страница не<br />найдена</h1>
    <button className="action-button dark-button not-found-home" onClick={() => { window.history.replaceState({}, '', '/'); setPage('home'); }}><span className="btn-motion-anchor"><Icon name="external" /><ButtonIconMotion name="external" /></span>Вернуться на главную</button>
  </main>;
  if (page === 'admin-preview') return <AdminPanel onExit={() => setPage('home')} previewMode accessToken={authToken} />;
  if (page === 'admin') return <AdminPanel onExit={() => authToken ? setPage('home') : requireSignIn('admin')} accessToken={authToken} />;

  const accountEntryPage = accountEntryPages.includes(page);
  const firstName = user?.fullName.trim().split(/\s+/)[0];
  const headerAccountLabel = signedIn ? (firstName && firstName.length <= 6 ? firstName : 'Аккаунт') : 'Войти';

  return (
    <div className="app-shell storefront">
      {!accountEntryPage && !freshReceipt && <><a className="store-skip-link" href="#store-main">К содержанию</a><header className="site-header store-header">
        <button className="wordmark" onClick={() => setPage('home')} aria-label="На главную">бинот</button>
        <form className="store-search" role="search" onSubmit={event => { event.preventDefault(); setPage('search'); }}>
          <input type="search" enterKeyHint="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Поиск" aria-label="Поиск товаров" />
          <button className="store-search-submit" type="submit" aria-label="Найти"><Icon name="search" /><ButtonIconMotion name="search" /></button>
        </form>
        <div className="store-header-tools">
          <span className="figma-header-city" aria-label="Город самовывоза: Москва"><Icon name="pin" />Москва</span>
          <StoreButton className="figma-header-tool" icon="phone" tone="quiet" aria-label="Контакты" title="Контакты" onClick={() => setPage('contacts')} />
          <StoreButton className="figma-header-tool" icon="compare" tone="quiet" aria-label="Сравнение" title="Сравнение" data-selected={compare.length > 0 || undefined} onClick={() => setPage('compare')} />
          <StoreButton className="figma-header-tool" icon="heart" tone="quiet" aria-label="Избранное" title="Избранное" data-selected={favorites.length > 0 || undefined} onClick={() => signedIn ? goToAccount('favorites') : setPage('favorites')} />
          <StoreButton className="store-cart-button" icon="cart" tone="quiet" badge={cartBadge} aria-label={cartLabel} title="Корзина" onClick={() => setPage('cart')}>Корзина</StoreButton>
          <StoreButton className="store-menu-button" icon="menu" tone="quiet" badge={cartBadge} aria-label="Открыть меню" aria-description={totalUnits ? cartLabel : undefined} title="Разделы сайта" aria-haspopup="dialog" aria-expanded={siteMenuOpen} aria-controls="site-menu" onClick={event => { siteMenuOpener.current = event.currentTarget; siteMenu.current?.showModal(); setSiteMenuOpen(true); }} />
          <StoreButton className="store-account-button" icon="user" tone="quiet" data-name-layout={signedIn ? (headerAccountLabel.length > 4 ? 'compact' : 'full') : undefined} aria-label={signedIn ? 'Личный кабинет' : 'Войти в аккаунт'} onClick={() => signedIn ? goToAccount('overview') : setPage('auth')}>{headerAccountLabel}</StoreButton>
        </div>
      </header></>}
      {accountEntryPage && <header className="store-auth-header"><button className="store-auth-brand" aria-label="Бинот, на главную" onClick={() => setPage('home')}>бинот<span>аккаунт</span></button></header>}

      <main id="store-main" tabIndex={-1}>
        {page === 'home' && (
          <section className="home-screen shop-width">
            <div className="home-intro">
              <h1>Запчасти для ноутбуков</h1>
            </div>
            {catalogLoading && !homeCategories.length && <StoreState pending title="Загружаем категории…" />}
            {catalogError && !homeCategories.length && <StoreState title="Не удалось загрузить категории" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />}
            {!catalogLoading && !catalogError && !homeCategories.length && <StoreState title="Категорий пока нет" />}
            <div className="figma-home-shelf" data-complete={fullReferenceShelf || undefined}>
              {referenceCategories.length > 0 && <div className="category-grid" role="group" aria-label="Категории товаров">{referenceCategories.map(renderHomeCategory)}</div>}
            </div>
            {illustratedCategories.length > referenceCategories.length && <div className="category-grid figma-more-illustrated" role="group" aria-label="Дополнительные категории">{illustratedCategories.slice(referenceCategories.length).map((item, index) => renderHomeCategory(item, index + referenceCategories.length))}</div>}
            {textCategories.length > 0 && <div className="category-more" role="group" aria-label="Другие категории">{textCategories.map(renderHomeCategory)}</div>}
            {figmaBrowseActions('figma-home-actions')}
          </section>
        )}

        {page === 'catalog' && (
          <section className="catalog-screen shop-width figma-frame">
            <div className="store-page-heading"><h1>Каталог</h1></div>
            <div className="catalog-columns">
              <div className="catalog-choices">
                <h2 className="catalog-sidebar-title">Категории</h2>
                {rootCategories.length > 0 && <StoreButton className="catalog-picker" chevron={catalogPickerOpen ? 'up' : 'down'} aria-expanded={catalogPickerOpen} aria-controls="catalog-categories" onClick={() => setCatalogPickerOpen(!catalogPickerOpen)}>
                  <span className="catalog-picker-caption">Категория</span>{selectedCategory?.name || 'Выбрать категорию'}
                </StoreButton>}
                <nav className="catalog-sidebar" id="catalog-categories" aria-label="Категории каталога" data-expanded={catalogPickerOpen}>
                  {rootCategories.map(item => <StoreButton key={item.id} tone="quiet" chevron="right" aria-pressed={category === item.name} onClick={() => {
                    openCategory(item.name);
                    if (window.matchMedia('(max-width: 620px)').matches) document.querySelector<HTMLButtonElement>('.catalog-picker')?.focus({ preventScroll: true });
                  }}>{item.name}</StoreButton>)}
                </nav>
              </div>
              <section className="catalog-brands" aria-labelledby="catalog-brand-heading">
                <h2 id="catalog-brand-heading">Бренды</h2>
                {selectedCategory && <p className="catalog-current-category">{selectedCategory.name}</p>}
                {catalogLoading ? <StoreState pending title="Загружаем каталог…" />
                  : catalogError ? <StoreState title="Не удалось загрузить каталог" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />
                  : categoryPreviewOnly ? <PreviewProductsNotice />
                  : !categoryProducts.length ? <StoreState title="В этой категории пока нет товаров" message="Выберите другую категорию или воспользуйтесь поиском." />
                  : <div className="brand-list">
                    {categoryBrands.map(item => <StoreButton key={item} aria-label={item} chevron="right" onClick={() => openProducts(item)}><span className="figma-brand-prefix" aria-hidden="true">{selectedCategory ? selectedCategory.name + ' ' : ''}</span>{item}</StoreButton>)}
                    {categoryBrands.length > 1 && <StoreButton chevron="right" onClick={() => openProducts('')}>Все бренды</StoreButton>}
                  </div>}
              </section>
            </div>
            <div className="figma-actions figma-catalog-actions">
              {figmaCatalogButton(true)}
              <div className="figma-catalog-sort" role="group" aria-label="Сортировка брендов">
                <span>Сортировка</span>
                <StoreButton tone="quiet" icon="sort-alphabet" aria-pressed={brandSort === 'alphabet'} onClick={() => setBrandSort('alphabet')}>По алфавиту</StoreButton>
                <StoreButton tone="quiet" icon="sort-popular" aria-pressed={brandSort === 'count'} onClick={() => setBrandSort('count')}>По числу товаров</StoreButton>
              </div>
            </div>
          </section>
        )}

        {page === 'products' && (
          <section className="products-screen shop-width figma-frame figma-listing-frame">
            <StoreButton className="store-back" tone="quiet" icon="back" onClick={() => setPage('catalog')}>Каталог</StoreButton>
            <div className="store-page-heading listing-heading">
              <h1 className="listing-title">{[category, brand].filter(Boolean).join(' ') || 'Товары'}</h1>
            </div>
            <div className="listing-toolbar">
              {productCatalogReady && <p>Товаров: {visibleProducts.length}</p>}
              <StoreButton id="listing-filter-toggle" icon="filter" disabled={!productCatalogReady} aria-expanded={showFilters} aria-controls="listing-filters" data-selected={(inStockOnly || sort !== 'recent') || undefined} onClick={() => {
                if (!showFilters) {
                  setDraftFilters({ inStockOnly, sort });
                  requestAnimationFrame(() => document.querySelector<HTMLSelectElement>('#listing-filters select')?.focus());
                }
                setShowFilters(!showFilters);
              }}>Фильтры</StoreButton>
              {visibleProducts.length > 10 && <span className="listing-scroll-note" id="listing-scroll-instructions">Прокрутите список, чтобы увидеть все {visibleProducts.length} товаров</span>}
            </div>
            <div id="listing-filters" className="listing-filters" hidden={!showFilters} onKeyDown={event => {
              if (event.key === 'Escape') { setShowFilters(false); document.getElementById('listing-filter-toggle')?.focus(); }
            }}>
              <label className="store-field">Сортировка<select value={draftFilters.sort} onChange={event => setDraftFilters(current => ({ ...current, sort: event.target.value as typeof sort }))}><option value="recent">Сначала новые</option><option value="alphabet">По алфавиту</option><option value="price">Сначала дешевле</option></select></label>
              <label className="listing-stock-filter"><input type="checkbox" checked={draftFilters.inStockOnly} onChange={event => setDraftFilters(current => ({ ...current, inStockOnly: event.target.checked }))} />Только в наличии</label>
              <StoreButton tone="primary" onClick={() => { setSort(draftFilters.sort); setInStockOnly(draftFilters.inStockOnly); setShowFilters(false); listingResultsRef.current?.scrollTo({ top: 0 }); document.getElementById('listing-filter-toggle')?.focus(); }}>Применить</StoreButton>
            </div>
            <div ref={listingResultsRef} className="listing-results" aria-label="Товары каталога" aria-describedby={visibleProducts.length > 10 ? 'listing-scroll-instructions' : undefined} role="region" tabIndex={visibleProducts.length > 10 ? 0 : undefined}>
              {catalogLoading ? <StoreState pending title="Загружаем товары…" />
                : catalogError ? <StoreState title="Не удалось загрузить товары" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />
                : categoryPreviewOnly ? <PreviewProductsNotice />
                : visibleProducts.length ? <div className="listing-grid">{visibleProducts.map(item => renderProductCard(item))}</div>
                : <StoreState title="Товары не найдены" message="Измените фильтры или выберите другую категорию."
                    action={inStockOnly ? 'Сбросить фильтры' : 'Открыть каталог'}
                    onAction={inStockOnly ? () => { setInStockOnly(false); setSort('recent'); } : () => setPage('catalog')} />}
            </div>

            {figmaBrowseActions()}
          </section>
        )}

        {page === 'product' && (selectedProduct ? (
          <section className="detail-screen shop-width figma-detail-frame">
            <nav className="detail-navigation figma-compact-only" aria-label="Навигация по товарам">
              <StoreButton tone="quiet" icon="back" onClick={() => openCategory(selectedProduct.category)}>Каталог</StoreButton>
              <StoreButton tone="quiet" aria-label={'Товары бренда ' + selectedProduct.brand} onClick={() => openProducts(selectedProduct.brand, selectedProduct.category)}>{selectedProduct.brand}</StoreButton>
            </nav>
            <div className="detail-gallery">
              <div className="detail-image"><ProductArt product={{ ...selectedProduct, specs: selectedVariant ? activeVariantSpecs : selectedProduct.specs, images: selectedProduct.images.slice(activeImage, activeImage + 1) }} /></div>
              {selectedProduct.images.length > 1 && <div className="detail-image-picker" aria-label="Фотографии товара">{selectedProduct.images.map((image, index) => <button key={image.url} type="button" aria-label={'Фотография ' + (index + 1)} aria-pressed={index === activeImage} onClick={() => setActiveImage(index)}><img src={image.url} alt="" loading="lazy" /></button>)}</div>}
            </div>
            <div className="detail-content">
              <h1>{selectedProduct.title}</h1>
              {selectedProduct.description && <p className="detail-description">{selectedProduct.description}</p>}
              <div className="product-configuration">
                {productVariants.length > 0 && <label className="product-variant-select store-field">Вариант товара
                  <span className="variant-field-control">
                    <span className="variant-display" aria-hidden="true"><span>{selectedVariant ? variantLabel(selectedVariant) : 'Выберите вариант'}</span><MotionChevron direction="down" /></span>
                    <select value={selectedVariantId} onChange={event => {
                      const variantId = event.target.value;
                      setVariantSelection({ productRouteId, variantId });
                      setProductSkuHint(productVariants.find(item => item.id === variantId)?.sku || '');
                    }}>
                      <option value="">Выберите вариант</option>
                      {productVariants.map(variant => <option key={variant.id} value={variant.id}>{variantLabel(variant)}</option>)}
                    </select>
                  </span>
                </label>}
                <div className="purchase-state" aria-live="polite">
                  <strong className="detail-price">{selectedProduct.priceFrom && !selectedVariant ? 'от ' : ''}{formatPrice(selectedVariant ? selectedVariant.price_kopecks / 100 : selectedProduct.price)}</strong>
                  <span className="product-stock-status">{productVariants.length && !selectedVariant ? 'Выберите вариант, чтобы проверить наличие' : selectedStock > 0 ? 'В наличии: ' + selectedStock + ' шт.' : 'Нет в наличии'}</span>
                </div>
                {cartStatusControl('figma-visible-cart-status')}
                <div className="detail-bottom">
                  <div className="detail-actions">
                    {productPurchaseControl()}
                    {productUtilityControls()}
                  </div>
                </div>
              </div>
              <TechnicalSpecifications product={selectedProduct} variant={selectedVariant} variants={productVariants} activeSpecs={activeVariantSpecs} />
            </div>
            <div className="figma-actions figma-detail-footer" aria-label="Навигация и покупка">
              {figmaCatalogButton()}
              <div className="figma-detail-purchase">
                <StoreButton className="figma-brand-link" icon="external" aria-label={'Товары бренда ' + selectedProduct.brand} onClick={() => openProducts(selectedProduct.brand, selectedProduct.category)}>Перейти к бренду {selectedProduct.brand}</StoreButton>
                {productUtilityControls(false)}
                {productPurchaseControl(true)}
              </div>
            </div>
          </section>
        ) : (
          <section className="simple-screen"><div className="simple-card shop-state">
            {!productRouteId || activeProductError?.notFound ? <h1>Товар не найден</h1> : activeProductError ? <><h1>Не удалось загрузить товар</h1><p role="alert">{activeProductError.message}</p><button onClick={() => setProductRetry(value => value + 1)}>Повторить</button></> : <h1 role="status">Загружаем товар…</h1>}
            <StoreButton tone="primary" icon="menu" onClick={() => setPage('catalog')}>Открыть каталог</StoreButton>
          </div></section>
        ))}

        {page === 'cart' && (
          cartLoading || cartError ? (
            <section className="simple-screen"><div className="simple-card shop-state"><h1>Корзина</h1>{cartError ? <><p role="alert">{cartError}</p><button onClick={() => setCartRetry(value => value + 1)}>Повторить</button></> : <p role="status">Загружаем корзину…</p>}</div></section>
          ) : !totalUnits ? (
            <section className="store-empty shop-width figma-empty-frame figma-cart-empty" data-signed-empty={signedIn || undefined}>
              <div><p className="store-kicker">Корзина</p>{signedIn ? <h1 aria-label="Корзина пуста"><span className="figma-compact-only">Корзина пуста</span><span className="figma-only">Упс, тут пусто</span></h1> : <h1>Войдите, чтобы открыть корзину</h1>}
                {!signedIn && <p>В аккаунте сохраняются выбранные товары и заказы.</p>}
                <div className="customer-action-group figma-compact-only">
                  {!signedIn && <StoreButton tone="primary" onClick={() => requireSignIn('cart')}>Войти</StoreButton>}
                  <StoreButton icon="menu" tone={signedIn ? 'primary' : 'secondary'} onClick={() => setPage('catalog')}>Открыть каталог</StoreButton>
                </div>
              </div>
              <img src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций.png" alt="" />
              <div className="figma-actions">{!signedIn && <StoreButton tone="primary" className="figma-action-dark" icon="user" onClick={() => requireSignIn('cart')}>Войти</StoreButton>}{figmaCatalogButton()}</div>
            </section>
          ) : (
            <section className="cart-screen shop-width figma-cart-frame">
              <h1>Корзина</h1>
              <div className="cart-layout">
                <div className="cart-items-section"><div className="cart-products">
                  {serverCartLines.map(line => {
                    const item = findCatalogProduct(line.product_id) || cartProduct(line);
                    const itemPath = '/cart/items/' + encodeURIComponent(line.cart_line_id);
                    return (
                      <article className="cart-product customer-cart-product" key={line.cart_line_id}>
                        <button className="cart-product-main" onClick={() => chooseProduct(line.product_id, line.variant_id, line.variant_id ? line.sku : '')} aria-label={'Открыть товар: ' + item.title + ' · ' + line.sku}>
                          <div className="cart-product-image"><ProductArt product={item} compact /></div>
                          <div className="cart-product-info"><strong>{item.title}</strong>{line.variant_name && <span>{line.variant_name}</span>}<small>Артикул: {line.sku}</small><b>{formatPrice(line.price_kopecks * line.quantity / 100)}</b></div>
                        </button>
                        <div className="cart-line-controls">
                          <div className="cart-quantity" role="group" aria-label={'Количество: ' + line.sku}>
                            <StoreButton tone="quiet" aria-label={'Уменьшить количество: ' + line.sku} disabled={cartBusy || line.quantity <= 1} onClick={() => void changeCart(itemPath, 'PATCH', { quantity: line.quantity - 1 })}><MotionTextGlyph name="minus">−</MotionTextGlyph></StoreButton>
                            <output aria-live="polite">{line.quantity}</output>
                            <StoreButton tone="quiet" aria-label={'Увеличить количество: ' + line.sku} disabled={cartBusy || line.quantity >= Math.min(99, line.available_quantity)} onClick={() => void changeCart(itemPath, 'PATCH', { quantity: line.quantity + 1 })}><MotionTextGlyph name="plus">+</MotionTextGlyph></StoreButton>
                          </div>
                          <StoreButton tone="danger" icon="trash" aria-label={'Удалить товар: ' + line.sku} disabled={cartBusy} onClick={() => void changeCart(itemPath, 'DELETE')} />
                          {line.quantity > line.available_quantity && <small className="cart-stock-warning">{line.available_quantity > 0 ? 'Доступно: ' + line.available_quantity + ' шт. Уменьшите количество.' : 'Товара нет в наличии. Удалите его из корзины, чтобы продолжить.'}</small>}
                        </div>
                      </article>
                    );
                  })}
                </div>
                <div className="cart-bottom">
                  <StoreButton className="figma-compact-only" tone="quiet" icon="back" aria-label="Открыть каталог" onClick={() => setPage('catalog')}>Каталог</StoreButton>
                  <div className="figma-actions figma-cart-catalog">{figmaCatalogButton()}</div>
                  <StoreButton className="figma-cart-clear" tone="danger" icon="trash" disabled={cartBusy} onClick={() => void changeCart('/cart', 'DELETE')}>Очистить корзину</StoreButton>
                </div></div>
                <aside className="cart-summary">
                  <div className="summary-head"><h2>Ваша корзина</h2><span>{totalUnits} шт.</span></div>
                  <dl className="figma-only figma-cart-amounts">
                    <div><dt>Товары ({totalUnits})</dt><dd>{formatPrice(cartTotal)}</dd></div>
                    <div><dt>Самовывоз</dt><dd>{capabilities?.pickupAvailable ? 'Бесплатно' : capabilities?.pickupAvailable === false ? 'Недоступен' : capabilityError ? 'Не удалось проверить' : 'Проверяем…'}</dd></div>
                  </dl>
                  <div className="summary-total"><span>Итого</span><b>{formatPrice(cartTotal)}</b></div>
                  <h3 className="figma-only">Способ получения</h3>
                  <PickupDetails />
                  {capabilities && !checkoutAvailable && <p>{capabilities.pickupAvailable ? 'Онлайн-оплата временно недоступна. Товары останутся в корзине.' : 'Самовывоз временно недоступен.'}</p>}
                  <div className="checkout-actions">
                    <StoreButton className={capabilities && !checkoutAvailable ? undefined : 'figma-action-dark'} tone={capabilities && !checkoutAvailable ? 'secondary' : 'primary'}
                      disabled={cartBusy || serverCartLines.some(line => line.quantity > line.available_quantity)} onClick={() => { setCheckoutError(''); setPriceReview(null); setPage('checkout'); }}>
                      {capabilities && !checkoutAvailable ? 'Условия оформления' : 'Оформить заказ'}
                    </StoreButton>
                  </div>
                </aside>
              </div>
            </section>
          )
        )}

        {page === 'checkout' && (
          <section className="checkout-screen shop-width figma-checkout-frame">
            <h1>Оформление заказа</h1>
            {!signedIn ? <StoreState title="Войдите, чтобы оформить заказ" action="Войти" onAction={() => requireSignIn('checkout')} />
            : cartLoading ? <StoreState pending title="Загружаем корзину…" />
            : cartError ? <StoreState title="Не удалось загрузить корзину" message={cartError} error action="Повторить" onAction={() => setCartRetry(value => value + 1)} />
            : !totalUnits ? <StoreState title="В корзине пока нет товаров" action="Открыть каталог" onAction={() => setPage('catalog')} />
            : (
              <>
                {capabilityError ? <div className="checkout-notice"><StoreState title="Не удалось проверить оформление" message={capabilityError}
                  error action="Повторить" onAction={() => setCapabilityRetry(value => value + 1)} /></div>
                  : !capabilities ? <div className="checkout-notice"><StoreState pending title="Проверяем доступность оформления…" /></div>
                  : !checkoutAvailable && <div className="checkout-notice"><StoreState
                    title={capabilities.pickupAvailable ? 'Онлайн-оплата временно недоступна' : 'Самовывоз временно недоступен'}
                    message="Пока заказ нельзя оформить. Выбранные товары останутся в корзине." action="Контакты магазина" onAction={() => setPage('contacts')} /></div>}
                <form className="checkout-layout" noValidate onSubmit={submitCheckout}>
                  <div className="checkout-fields">
                    <section className="checkout-pickup"><h2>Способ получения</h2><PickupDetails /></section>
                    {checkoutAvailable && <>
                      <h2>Контактные данные</h2>
                      {user && <dl className="checkout-identity" aria-label="Получатель заказа">
                        <div><dt>ФИО</dt><dd>{user.fullName}</dd></div>
                        <div><dt>Электронная почта</dt><dd>{user.email}</dd></div>
                      </dl>}
                      <label className="checkout-phone">Телефон
                        <input ref={phoneInput} required maxLength={32} type="tel" autoComplete="tel" placeholder="+7 (999) 123-45-67"
                          aria-invalid={Boolean(phoneError)} aria-describedby={'checkout-phone-hint' + (phoneError ? ' checkout-phone-error' : '')}
                          value={checkoutData.phone} onChange={event => { setCheckoutData(current => ({ ...current, phone: event.target.value })); setPhoneError(''); }} />
                        <small id="checkout-phone-hint">Номер для связи по заказу. Укажите код страны.</small>
                        {phoneError && <span id="checkout-phone-error" className="checkout-field-error" role="alert">{phoneError}</span>}
                      </label>
                      <label>Комментарий к заказу <small>Необязательно</small>
                        <textarea rows={3} maxLength={1000} value={checkoutData.comment} onChange={event => setCheckoutData(current => ({ ...current, comment: event.target.value }))} />
                      </label>
                    </>}
                  </div>
                  <aside className="checkout-summary">
                    {checkoutAvailable && <div className="figma-only figma-payment-context"><h2>Способ оплаты</h2><p>Оплата через ЮKassa после создания заказа. Сейчас деньги не списываются.</p></div>}
                    <h2>Ваш заказ</h2>
                    <div className="checkout-products">
                      {(verifiedQuote?.items ?? serverCartLines).map(line => {
                        const item = findCatalogProduct(line.product_id) || cartProduct(line);
                        return <div className="checkout-product" key={line.cart_line_id}>
                          <div className="checkout-product-art"><ProductArt product={item} compact /></div>
                          <div><b>{item.title}</b>{line.variant_name && <span>{line.variant_name}</span>}
                            <span>Артикул: {line.sku} · {line.quantity} шт.</span>
                            <strong>{formatPrice(line.price_kopecks * line.quantity / 100)}</strong>
                          </div>
                        </div>;
                      })}
                    </div>
                    <div className="checkout-total"><span>{verifiedQuote ? 'Итого' : 'Товары в корзине'}</span>
                      <strong>{formatPrice(verifiedQuote ? verifiedQuote.totalKopecks / 100 : cartTotal)}</strong></div>
                    {checkoutAvailable && <p className="checkout-payment-note figma-compact-only">Оплата через ЮKassa после создания заказа. Сейчас деньги не списываются.</p>}
                    {verifiedQuote?.totalKopecks === 0 && <p className="checkout-payment-note">Онлайн-оплата для нулевой суммы недоступна. Если нужна помощь, откройте контакты магазина.</p>}
                    {checkoutAvailable && !verifiedQuote && !quoteError && !activePriceReview && <p role="status" className="checkout-payment-note">Проверяем наличие и сумму заказа…</p>}
                    {quoteError && <div className="checkout-feedback"><p role="alert">{quoteError}</p>
                      <StoreButton tone="quiet" onClick={() => setQuoteRetry(value => value + 1)}>Проверить снова</StoreButton></div>}
                    {activePriceReview && <section className="checkout-feedback checkout-price-review" ref={priceReviewPanel} tabIndex={-1}
                      aria-labelledby="checkout-price-review-heading" aria-describedby="checkout-price-review-totals checkout-price-review-next">
                      <h3 id="checkout-price-review-heading">Цена заказа изменилась</h3>
                      <dl id="checkout-price-review-totals">
                        <div><dt>Прежний итог</dt><dd>{formatPrice(activePriceReview.previousTotalKopecks / 100)}</dd></div>
                        <div><dt>Новый итог</dt><dd>{verifiedQuote ? formatPrice(verifiedQuote.totalKopecks / 100) : 'Уточняется…'}</dd></div>
                      </dl>
                      <p id="checkout-price-review-next">{!verifiedQuote ? 'Проверяем новый итог.' : verifiedQuote.totalKopecks > 0 ? 'Подтвердите новую сумму, чтобы создать заказ.' : 'Вернитесь в корзину: заказ пока нельзя оформить.'}</p>
                    </section>}
                    {checkoutError && checkoutError !== quoteError && (!activePriceReview || checkoutUncertain) && <div className="checkout-feedback"><p role="alert">{checkoutError}</p>
                      {checkoutUncertain && <StoreButton tone="quiet" onClick={() => goToAccount('orders')}>Проверить мои заказы</StoreButton>}</div>}
                    <div className={'checkout-buttons' + (activePriceReview ? ' checkout-reconfirm-actions' : '')}>
                      <StoreButton onClick={goBackToCart} disabled={checkoutBusy}>В корзину</StoreButton>
                      <StoreButton className="figma-action-dark" tone="primary" type="submit" disabled={!verifiedQuote || verifiedQuote.totalKopecks <= 0 || checkoutBusy || cartBusy}>
                        {checkoutBusy ? 'Оформляем…' : checkoutUncertain ? 'Повторить оформление' : activePriceReview ? 'Подтвердить цену' : 'Создать заказ'}
                      </StoreButton>
                    </div>
                  </aside>
                </form>
              </>
            )}
          </section>
        )}

        {page === 'order-success' && (
          <section className="simple-screen"><div className="simple-card shop-state"><h1>Ваши заказы</h1><p>Проверить статус и оплату можно в личном кабинете.</p><StoreButton onClick={() => goToAccount('orders')}>Мои заказы</StoreButton></div></section>
        )}

        {freshReceipt && (
          <section className="order-receipt" aria-labelledby="order-receipt-title">
            <div className="order-receipt-copy">
              <h1 id="order-receipt-title" ref={accountHeading} tabIndex={-1}><span className="figma-compact-only">Заказ создан</span><span className="figma-only">Заказ успешно{}<br />оформлен</span></h1>
              {orderError ? <div className="receipt-retry"><p role="alert">{orderError}</p><StoreButton onClick={() => setOrderRetry(value => value + 1)}>Повторить</StoreButton></div>
              : orderDetails ? <>
                <p className="receipt-reference">Заказ № <b>{orderDetails.order.order_number}</b></p>
                <dl className="order-detail-status receipt-status">
                  <div><dt>Оплата</dt><dd>{awaitingPayment || (orderDetails.order.status === 'cancelled' && orderDetails.order.payment_status === 'pending') ? 'Не оплачен' : paymentStatus(orderDetails.order.payment_status)}</dd></div>
                  <div><dt>Итого</dt><dd>{formatPrice(orderDetails.order.total_kopecks / 100)}</dd></div>
                </dl>
              </> : <p role="status">Загружаем данные заказа…</p>}
            </div>
            <img className="order-receipt-symbol" src="/assets/order-confirmation-3d.png" alt="" width={607} height={887} />
            <div className="order-receipt-actions" aria-label="Действия с заказом">
              {renderOrderPayment(true)}
              <div className="order-receipt-next">
                <StoreButton className="receipt-details-button" onClick={() => setCreatedOrderId('')}>Где мой заказ?</StoreButton>
                <StoreButton className="receipt-done" tone="primary" onClick={() => { setCreatedOrderId(''); setPage('home'); }}>Готово</StoreButton>
                {awaitingPayment && (paymentUnavailable || capabilities?.onlinePaymentAvailable === false) && <StoreButton tone="quiet" onClick={() => setPage('contacts')}>Контакты магазина</StoreButton>}
              </div>
            </div>
          </section>
        )}

        {page === 'order-detail' && !freshReceipt && (
          <section className="account-screen binote-account-screen binote-order-screen" data-awaiting-payment={awaitingPayment || undefined}>
            <h1 ref={accountHeading} tabIndex={-1}>Отслеживание заказа</h1>
            <div className={'account-layout' + (!signedIn ? ' is-signed-out' : '')}>
              {signedIn && renderAccountRail('tracking')}
              <div className="account-main">
            {!signedIn ? <div className="order-detail-state"><p>Войдите, чтобы посмотреть заказ.</p><StoreButton tone="primary" onClick={() => requireSignIn('order-detail')}>Войти</StoreButton></div>
            : !activeOrderId || orderError ? <div className="order-detail-state"><p role="alert">{orderError || 'Заказ не найден'}</p>{activeOrderId && <StoreButton onClick={() => setOrderRetry(value => value + 1)}>Повторить</StoreButton>}</div>
            : !orderDetails ? <p className="order-detail-state" role="status">Загружаем данные заказа…</p>
            : <>
              <div className="account-welcome tracking-banner"><b>Заказ № {orderDetails.order.order_number}</b>
                <span>от {formatDate(orderDetails.order.created_at)} · {formatPrice(orderDetails.order.total_kopecks / 100)}</span>
                <StatusChip status={orderDetails.order.status === 'pending_payment' ? 'Создан' : orderStatus(orderDetails.order.status)} />
              </div>
              <section className="binote-order-tracking">
                <h2>{savedDelivery?.method === 'courier' ? 'Статус доставки' : 'Статус заказа'}</h2>
                <dl className="order-detail-status"><div><dt>Оплата:</dt><dd>{orderDetails.order.status === 'cancelled' && orderDetails.order.payment_status === 'pending' ? 'Не оплачен' : paymentStatus(orderDetails.order.payment_status)}</dd></div></dl>
                {orderDetails.history.length ? <ol className="binote-tracking-events" aria-label="История заказа">{orderDetails.history.map((event, index) =>
                  <li key={index}><div><b>{event.new_status === 'pending_payment' ? 'Заказ оформлен' : orderStatus(event.new_status)}</b>{event.comment && <small>{event.comment}</small>}</div><time dateTime={new Date(event.created_at).toISOString()}>{formatDate(event.created_at)}</time></li>)}</ol>
                  : <p>История статусов пока отсутствует.</p>}
              </section>
              <div className={'order-detail-content' + (awaitingPayment ? ' order-payment-first' : '')}>
                <div className="order-detail-items">
                  <h2>Состав заказа</h2>
                  {orderDetails.items.map(item => <article className="order-detail-item" key={item.id}><div><b>{item.name_snapshot}</b><small>Артикул: {item.sku_snapshot} · {item.quantity} шт.</small></div><strong>{formatPrice(item.line_total_kopecks / 100)}</strong></article>)}
                  <div className="binote-order-subtotal"><b>Итого</b><strong>{formatPrice(orderDetails.order.total_kopecks / 100)}</strong></div>
                  {orderDetails.order.comment && <div className="order-customer-comment"><b>Ваш комментарий</b><p>{orderDetails.order.comment}</p></div>}
                </div>
                <aside className="order-detail-total">
                  <h2>Получение заказа</h2>
                  {!savedDelivery && <p>Способ получения не указан в данных заказа.</p>}
                  {savedDelivery?.method === 'pickup' && <PickupDetails details={savedDelivery} />}
                  {savedDelivery?.method === 'courier' && <div className="pickup-details"><strong>Курьерская доставка</strong>{savedDelivery.address && <p>{savedDelivery.address}</p>}</div>}
                  {renderOrderPayment()}
                </aside>
              </div>
              <div className="order-detail-footer"><StoreButton onClick={() => goToAccount('orders')}>Мои заказы</StoreButton><StoreButton tone="quiet" onClick={() => setPage('contacts')}>Контакты магазина</StoreButton></div>
            </>}
              </div>
            </div>
          </section>
        )}

        {page === 'auth' && (
          <section className="auth-page binote-auth-screen is-choice">
            <div className="auth-card binote-auth-choice">
              <h1 className="binote-auth-sr" ref={accountHeading} tabIndex={-1}>Вход в аккаунт</h1>
              <StoreButton className="binote-auth-method" tone="primary" onClick={() => openAuth('login')}>Войти по почте и паролю</StoreButton>
              <StoreButton className="binote-auth-method binote-auth-neutral" onClick={() => openAuth('login-email')}>Войти с электронной почтой</StoreButton>
              {['Google', 'VK ID', 'Yandex ID'].map(provider =>
                <StoreButton className="binote-auth-method binote-auth-neutral binote-auth-provider" key={provider} disabled>Войти через {provider}<small>Недоступно</small></StoreButton>)}
              {renderAuthRegister()}
            </div>
            <StoreButton className="auth-admin-link" tone="quiet" onClick={() => setPage('admin')}>Вход для сотрудников</StoreButton>
          </section>
        )}

        {page === 'register' && (
          <section className="account-auth-screen binote-auth-screen is-register">
            <form noValidate className="account-auth-card register-auth-card" onSubmit={registerAccount}>
              <h1 ref={accountHeading} tabIndex={-1}>Регистрация</h1>
              <label>Почта
                <input id="register-email" required type="email" autoComplete="email" aria-invalid={Boolean(registerErrors.email)} aria-describedby={registerErrors.email ? 'register-email-error' : undefined} value={authLogin} onChange={e=>{setAuthLogin(e.target.value);setRegisterErrors(current=>({...current,email:undefined}));}} placeholder="example@mail.com"/>
                {registerErrors.email && <span className="field-error" id="register-email-error">{registerErrors.email}</span>}
              </label>
              <label>Пароль
                <input id="register-password" aria-label="Пароль" required type="password" autoComplete="new-password" aria-invalid={Boolean(registerErrors.password)} aria-describedby={registerErrors.password ? 'register-password-rule register-password-error' : 'register-password-rule'} value={authPassword} onChange={e=>{setAuthPassword(e.target.value);setRegisterErrors(current=>({...current,password:undefined}));}} minLength={12} maxLength={128}/>
                <span className="register-password-rule" id="register-password-rule">От 12 до 128 символов</span>
                {registerErrors.password && <span className="field-error" id="register-password-error">{registerErrors.password}</span>}
              </label>
              <label className="register-name-field"><span>Имя и фамилия <small>(для получения заказа)</small></span>
                <input id="register-name" required maxLength={120} autoComplete="name" aria-invalid={Boolean(registerErrors.name)} aria-describedby={registerErrors.name ? 'register-name-error' : undefined} value={authName} onChange={e=>{setAuthName(e.target.value);setRegisterErrors(current=>({...current,name:undefined}));}}/>
                {registerErrors.name && <span className="field-error" id="register-name-error">{registerErrors.name}</span>}
              </label>
              <div className={'auth-consent' + (registerErrors.consent ? ' has-error' : '')}>
                <input id="register-consent" required type="checkbox" checked={authConsent} aria-invalid={Boolean(registerErrors.consent)} aria-describedby={registerErrors.consent ? 'register-consent-error' : undefined} onChange={e=>{setAuthConsent(e.target.checked);setRegisterErrors(current=>({...current,consent:undefined}));}}/>
                <div className="consent-copy">
                  <label htmlFor="register-consent">Я даю отдельное согласие на обработку персональных данных.</label>
                  <a className="consent-link" href="/privacy" onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); setPage('privacy'); }}>Прочитать текст согласия</a>
                </div>
              </div>
              {registerErrors.consent && <span className="field-error" id="register-consent-error">{registerErrors.consent}</span>}
              {authError && <p className="field-error" role="alert">{authError}</p>}
              <StoreButton type="submit" tone="primary" className="account-auth-submit" disabled={authBusy}>{authBusy ? 'Создаём аккаунт…' : 'Зарегистрироваться'}</StoreButton>
            </form>
            <button type="button" className="account-auth-back" onClick={() => openAuth('auth')}>Назад ко входу</button>
          </section>
        )}

        {page === 'login-email' && (
          <section className="account-auth-screen binote-auth-screen is-email">
            <form className="account-auth-card" onSubmit={event => { event.preventDefault(); openAuth('login'); }}>
              <h1 ref={accountHeading} tabIndex={-1}>Электронная почта</h1>
              <label className="binote-auth-email"><span className="binote-auth-sr">Электронная почта</span>
                <input type="email" autoComplete="username" required value={authLogin} onChange={event => setAuthLogin(event.target.value)} placeholder="example@mail.com" />
              </label>
              <button type="button" className="account-auth-forgot" onClick={() => openAuth('login-code')}>Вход по коду пока недоступен</button>
              <StoreButton type="submit" tone="primary" className="account-auth-submit">Продолжить с паролем</StoreButton>
              {renderAuthRegister()}
            </form>
            <button type="button" className="account-auth-back" onClick={() => openAuth('auth')}>Назад к способам входа</button>
          </section>
        )}

        {(page === 'login-code' || page === 'register-code') && (
          <section className="account-auth-screen binote-auth-screen is-code">
            <div className="account-auth-card">
              <h1 ref={accountHeading} tabIndex={-1}>Код на электронную почту</h1>
              <p>{page === 'register-code' ? 'Подтверждение регистрации по коду недоступно. Для создания аккаунта используйте почту и пароль.' : 'Вход по коду недоступен. Войдите с паролем: письмо с кодом не отправлено.'}</p>
              <StoreButton tone="primary" className="account-auth-submit" onClick={() => openAuth(page === 'register-code' ? 'register' : 'login')}>{page === 'register-code' ? 'Вернуться к регистрации' : 'Войти с паролем'}</StoreButton>
              {page === 'login-code' && renderAuthRegister()}
            </div>
            <button type="button" className="account-auth-back" onClick={() => openAuth(page === 'register-code' ? 'auth' : 'login-email')}>Назад</button>
          </section>
        )}

        {page === 'recover-password' && (
          <section className="account-auth-screen binote-auth-screen is-recovery"><div className="account-auth-card recovery-auth-card">
            <h1 ref={accountHeading} tabIndex={-1}>Восстановление пароля</h1>
            <p>Автоматическое восстановление пароля пока недоступно. Для помощи со входом свяжитесь с магазином.</p>
            <StoreButton tone="primary" className="account-auth-submit" onClick={() => setPage('contacts')}>Контакты магазина</StoreButton>
            <button type="button" className="account-auth-back" onClick={() => openAuth('login')}>Вернуться ко входу</button>
          </div></section>
        )}

        {page === 'login' && (
          <section className="account-auth-screen binote-auth-screen is-password">
            <form className="account-auth-card" onSubmit={finishSignIn}>
              <h1 ref={accountHeading} tabIndex={-1}>Логин и пароль</h1>
              <label>Электронная почта<input type="email" autoComplete="username" required value={authLogin} onChange={event => { setAuthLogin(event.target.value); setAuthError(''); }} /></label>
              <label>Пароль<input type="password" autoComplete="current-password" required maxLength={128} value={authPassword} onChange={event => { setAuthPassword(event.target.value); setAuthError(''); }} /></label>
              {authError && <p className="field-error" role="alert">{authError}</p>}
              <button type="button" className="account-auth-forgot" onClick={() => openAuth('recover-password')}>Забыли пароль?</button>
              <StoreButton type="submit" tone="primary" className="account-auth-submit" disabled={authBusy}>{authBusy ? 'Входим…' : 'Войти'}</StoreButton>
              {renderAuthRegister()}
            </form>
            <button type="button" className="account-auth-back" onClick={() => openAuth('auth')}>Назад к способам входа</button>
          </section>
        )}

        {page === 'favorites' && (
          !favoriteProducts.length && favorites.length > 0 && catalogError ? (
            <section className="products-screen shop-width"><h1>Избранное</h1>
              <StoreState title="Не удалось загрузить избранное" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />
            </section>
          ) : !favoriteProducts.length && !catalogLoading ? (
            <section className="store-empty shop-width figma-empty-frame figma-favorites-empty">
              <div><p className="store-kicker">Избранное</p><h1 aria-label="В избранном пока пусто"><span className="figma-compact-only">В избранном пока пусто</span><span className="figma-only">Упс, тут пусто</span></h1>
                <div className="favorites-empty-actions"><StoreButton tone="primary" icon="menu" onClick={() => setPage('catalog')}>Открыть каталог</StoreButton></div>
              </div>
              <img src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-1.png" alt="" aria-hidden="true" />
              {figmaBrowseActions()}
            </section>
          ) : (
            <section className="products-screen shop-width figma-frame figma-favorites-frame">
              <div className="store-page-heading"><h1>Избранное</h1></div>
              {!favoriteProducts.length && catalogLoading ? <StoreState pending title="Загружаем избранное…" />
                : <div className="listing-grid">{favoriteProducts.map(item => renderProductCard(item, 'saved'))}</div>}
              {figmaBrowseActions()}
            </section>
          )
        )}

        {page === 'compare' && (
          !comparedProducts.length && compare.length > 0 && catalogError ? (
            <section className="products-screen shop-width"><h1>Сравнение</h1>
              <StoreState title="Не удалось загрузить сравнение" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />
            </section>
          ) : !comparedProducts.length && !catalogLoading ? (
            <section className="store-empty shop-width">
              <div><p className="store-kicker">Сравнение</p><h1 id="comparison-empty-title" tabIndex={-1}>Список сравнения пуст</h1><p>Добавьте товары, чтобы сопоставить их характеристики и цены.</p>
                <div className="favorites-empty-actions"><StoreButton tone="primary" icon="menu" onClick={() => setPage('catalog')}>Открыть каталог</StoreButton></div>
              </div>
              <img src="/assets/compare-empty.svg" alt="" aria-hidden="true" />
            </section>
          ) : (
            <section className="comparison-page shop-width figma-frame">
              <h1>Сравнение товаров</h1>
              <p className="comparison-subtitle figma-only">Сравните характеристики выбранных товаров.</p>
              {catalogLoading && !comparedProducts.length && <p role="status">Загружаем товары…</p>}
              <div className="comparison-content">
                <div className="comparison-toolbar">
                  <strong>В сравнении {comparedProducts.length} {comparedProducts.length === 1 ? 'товар' : comparedProducts.length >= 2 && comparedProducts.length <= 4 ? 'товара' : 'товаров'}</strong>
                  <StoreButton className="comparison-clear" tone="danger" icon="trash" aria-label="Очистить сравнение" onClick={() => removeFromComparison()}><span className="figma-compact-only">Очистить</span><span className="figma-only">Очистить сравнение</span></StoreButton>
                </div>
                {comparisonOverflows && <p className="comparison-scroll-hint" id="comparison-scroll-hint">
                  <span aria-hidden="true">↔</span> Прокрутите таблицу вбок.
                </p>}
                <div ref={comparisonViewport} className="comparison-scroll" tabIndex={comparisonOverflows ? 0 : undefined} role="region" aria-label="Таблица сравнения"
                  aria-describedby={comparisonOverflows ? 'comparison-scroll-hint' : undefined}>
                  <table className="comparison-table" role="table" aria-label="Характеристики выбранных товаров">
                    <thead role="rowgroup"><tr className="comparison-products-row" role="row">
                      <th className="comparison-label-spacer" role="columnheader" scope="col"><span className="visually-hidden">Характеристика</span></th>
                      {comparedProducts.map((item, column) => (
                        <th className="comparison-product" role="columnheader" scope="col" key={item.id}
                          id={'comparison-column-' + column} abbr={item.title} aria-label={item.title}>
                          <div className="comparison-product-main">
                            <div className="comparison-product-art"><ProductArt product={item} compact decorative showMissingLabel /></div>
                            <div className="comparison-product-description">
                              <span className="comparison-byline"><span className="comparison-category">{item.category}<span aria-hidden="true"> · </span></span>{item.brand}</span>
                              <strong className="comparison-name-wide">{item.title}</strong>
                              <details className="comparison-name-compact">
                                <summary aria-label={'Полное название: ' + item.title}><span className="comparison-title-text">{item.title}</span><MotionChevron direction="disclosure" /></summary>
                              </details>
                            </div>
                          </div>
                          <div className="comparison-product-actions">
                            <StoreButton className="comparison-open" onClick={() => chooseProduct(item.id)}>К товару</StoreButton>
                            <StoreButton tone="quiet" icon="heart" aria-label={'В избранное: ' + item.title} aria-pressed={favorites.includes(item.id)} onClick={() => toggleFavorite(item.id)} />
                            <StoreButton tone="danger" id={'comparison-remove-' + item.id} aria-label={'Убрать из сравнения: ' + item.title} onClick={() => removeFromComparison(item)}>Убрать</StoreButton>
                          </div>
                        </th>
                      ))}
                    </tr></thead>
                    <tbody role="rowgroup">{comparisonRowsData.map((row, index) => (
                      <tr className={`comparison-data-row ${index % 2 === 0 ? 'is-gray' : ''}`} role="row" key={row.label}>
                        <th className="comparison-row-label" role="rowheader" scope="row" id={'comparison-row-' + index}>{row.label}</th>
                        {comparedProducts.map((item, column) => (
                          <td className="comparison-cell" role="cell" key={item.id} headers={`comparison-row-${index} comparison-column-${column}`}>{row.label === 'Цена' ? (item.priceFrom ? 'от ' : '') + formatPrice(item.price) : item.specs.find(spec => spec.label === row.label)?.value || '—'}</td>
                        ))}
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                <div className="comparison-note">Проверьте, подходит ли деталь к вашей модели ноутбука.</div>
              </div>
              <div className="favorites-empty-actions figma-compact-only">
                <StoreButton tone="quiet" icon="back" onClick={() => setPage('catalog')}>Вернуться в каталог</StoreButton>
              </div>
              {figmaBrowseActions()}
            </section>
          )
        )}

        {page === 'contacts' && (
          <section className="info-page contacts-page figma-info-frame">
            <h1>Контакты</h1>
            <div className="contacts-layout">
              <article className="info-outline-card contacts-details">
                <h2>Контактная информация</h2>
                <p>Свяжитесь с нами — поможем с выбором комплектующих и вопросами по заказу.</p>
                <div><small>Телефон</small><a href="tel:+79251859612">+7 (925) 185-96-12</a></div>
                <div><small>Электронная почта</small><a href="mailto:binote.ru@yandex.ru">binote.ru@yandex.ru</a></div>
                <div><small>График работы</small><b>Ежедневно, без выходных</b><span>10:00–19:00</span></div>
                <div><small>Адрес магазина</small><b>{PICKUP.address}<br/>{PICKUP.location}</b></div>
              </article>
              <div className="contacts-right">
                <article className="info-outline-card contacts-map-card">
                  <h2>Как нас найти</h2>
                  <small>Пятницкое шоссе, д. 18 · павильон 525</small>
                  <div className="schematic-map">
                    <div className="map-block map-block-a"/><div className="map-block map-block-b"/><div className="map-block map-block-c"/>
                    <div className="map-road road-horizontal"/><div className="map-road road-horizontal road-second"/>
                    <div className="map-road road-vertical"/><div className="map-road road-vertical road-second"/>
                    <div className="map-pin" aria-hidden="true" /><span className="map-caption">БИНОТЕ<span className="map-divider"> · </span><span className="map-pavilion">Павильон 525</span></span>
                  </div>
                  <div className="map-footer"><span>Схема условная, не в масштабе.</span><a className="map-link" href={'https://yandex.ru/maps/?text=' + encodeURIComponent('Москва, Пятницкое шоссе, 18')} target="_blank" rel="noreferrer">Найти здание на карте</a></div>
                </article>
                <article className="contact-feedback-card">
                  <div><b>Остались вопросы?</b><span>Напишите в магазин по электронной почте.</span></div>
                  <a className="feedback-link" href="mailto:binote.ru@yandex.ru">Написать в магазин</a>
                </article>
              </div>
            </div>
            {figmaBrowseActions()}
          </section>
        )}

        {page === 'warranty' && (
          <section className="info-page warranty-page figma-info-frame">
            <h1>Возврат и гарантия</h1>
            <div className="warranty-layout">
              <aside className="warranty-aside">
                <article className="warranty-blue-card warranty-return-start"><h2>Как оформить возврат</h2><ol><li>Обратитесь к продавцу по телефону или e-mail.</li><li>Запросите актуальный адрес и согласуйте передачу товара.</li><li>Подготовьте товар, документы и опишите причину обращения.</li></ol>
                  <div className="warranty-contact-actions figma-compact-only">
                    <a href="tel:+79251859612">Позвонить в магазин</a>
                    <a href="mailto:binote.ru@yandex.ru">Написать в магазин</a>
                  </div>
                  <small>Перед возвратом свяжитесь с продавцом и согласуйте адрес и способ отправки. Нельзя ограничивать дистанционного покупателя только личным визитом, если это лишает его практически доступного способа возврата.</small></article>
                <article className="info-outline-card"><h2>Гарантийные сроки</h2><p>Если гарантийный срок установлен, требования по недостаткам заявляются в течение этого срока. При дистанционной продаже он обычно исчисляется со дня передачи товара покупателю.</p><p>Если гарантийный срок не установлен, требования по недостаткам в общем случае могут предъявляться в разумный срок, но в пределах двух лет со дня передачи товара, если более длительный срок не установлен законом или договором. Для проверки причины недостатка может потребоваться экспертиза.</p></article>
                <article className="info-outline-card"><h2>Контакты магазина</h2><a href="tel:+79251859612">+7 (925) 185-96-12</a><p><a href="mailto:binote.ru@yandex.ru">binote.ru@yandex.ru</a></p><p>{PICKUP.address}. {PICKUP.location}.</p><p>{PICKUP.hours}</p></article>
              </aside>
              <div className="warranty-main">
                <article className="info-outline-card">
                  <h2>Возврат товара надлежащего качества</h2>
                  <p>При дистанционной покупке от товара надлежащего качества можно отказаться до его передачи, а после получения — в течение 7 дней. Если при доставке покупателю не предоставили письменную информацию о порядке и сроках возврата, срок отказа увеличивается до 3 месяцев. Для возврата должны быть сохранены товарный вид и потребительские свойства; для технически сложных товаров также учитываются комплектность, упаковка и документация. Отсутствие кассового чека само по себе не исключает возможность подтвердить покупку другими способами.</p>
                  <div className="warranty-facts"><div><b>До передачи</b><span>Отказаться можно в любое время.</span></div><div><b>7 дней</b><span>Обычный срок после получения дистанционного заказа.</span></div></div>
                  <p>Продавец должен сообщить понятный порядок возврата и предложить практически доступный способ передать товар обратно. Если указанный способ создаёт неоправданные затруднения, покупатель вправе запросить у продавца адрес и порядок возврата либо согласовать иной способ передачи. Деньги возвращаются в течение 10 дней со дня предъявления требования; продавец вправе учитывать расходы на обратную доставку в предусмотренных законом случаях.</p>
                </article>
                <article className="info-outline-card">
                  <h2>Если в товаре обнаружен недостаток</h2>
                  <p>Если недостаток не был оговорён продавцом, покупатель вправе выбрать один из предусмотренных законом способов защиты.</p>
                  <div className="warranty-facts four"><div><b>Ремонт</b><span>Бесплатное устранение недостатка или возмещение расходов.</span></div><div><b>Замена</b><span>На ту же модель или другой товар с перерасчётом цены.</span></div><div><b>Снижение цены</b><span>Соразмерное уменьшение покупной стоимости.</span></div><div><b>Возврат денег</b><span>Отказ от договора и возврат уплаченной суммы.</span></div></div>
                  <p>Сроки предъявления требований зависят от гарантии на конкретный товар. Условия и процедура рассмотрения обращения уточняются при оформлении заявки.</p>
                </article>
              </div>

            </div>
            {figmaBrowseActions()}
          </section>
        )}

        {page === 'privacy' && (
          <section className="info-page legal-page figma-info-frame">
            <h1>Согласие на обработку персональных данных</h1>
            <div className="legal-layout">
            <article className="info-outline-card legal-document">
              <p>Эта страница — проект текста согласия для проверки и утверждения оператором персональных данных. Согласие должно быть отдельным, конкретным, информированным, сознательным и однозначным документом, а не скрытой частью оферты или других условий.</p>
              <h2>Оператор персональных данных</h2>
              <p>До публикации здесь необходимо указать полное наименование оператора, его юридический адрес и контактные данные. Сейчас эти сведения не заполнены, поэтому текст нельзя считать готовым юридическим документом.</p>
              <div className="legal-topic-grid">
                <section className="legal-topic" aria-labelledby="legal-topics-purposes">
                  <h2 id="legal-topics-purposes">Цели обработки</h2>
                  <ul><li>Регистрация и обслуживание учётной записи</li><li>Приём и выполнение заказа</li><li>Доставка товара</li><li>Связь по вопросам покупки и клиентская поддержка</li></ul>
                  <p>Рекламные рассылки и маркетинговые сообщения должны иметь отдельное правовое основание и не включаться автоматически в согласие, необходимое для покупки.</p>
                </section>
                <section className="legal-topic" aria-labelledby="legal-topics-data">
                  <h2 id="legal-topics-data">Какие данные могут обрабатываться</h2>
                  <p>В зависимости от выбранного сценария:</p>
                  <ul><li>Имя и фамилия</li><li>Номер телефона</li><li>Адрес электронной почты</li><li>Адрес доставки</li><li>Сведения о заказах и обращения в службу поддержки</li></ul>
                  <p>Не следует собирать данные, которые не нужны для конкретной цели.</p>
                </section>
                <section className="legal-topic" aria-labelledby="legal-topics-retention">
                  <h2 id="legal-topics-retention">Срок и отзыв согласия</h2>
                  <p>В утверждённой версии необходимо определить срок обработки для каждой цели, порядок хранения и удаления данных, а также способ отзыва согласия и контакт для обращений субъекта персональных данных.</p>
                </section>
                <section className="legal-topic" aria-labelledby="legal-topics-protection">
                  <h2 id="legal-topics-protection">Защита данных</h2>
                  <p>Оператор обязан определить правовые основания, обеспечить законность и безопасность обработки, ограничить доступ к данным и использовать их только для заявленных целей.</p>
                </section>
              </div>
              <p>Для вопросов по обработке персональных данных можно использовать адрес <a href="mailto:binote.ru@yandex.ru">binote.ru@yandex.ru</a>; перед публикацией необходимо подтвердить, что этот адрес назначен для таких обращений.</p>
            </article>
            <aside className="legal-draft-aside" aria-labelledby="legal-draft-title">
              <div className="legal-placeholder-note"><h2 id="legal-draft-title">Не готово к публикации</h2><p>Необходимо заполнить юридические реквизиты оператора, конкретные правовые основания, сроки хранения, список подрядчиков/получателей и процедуру отзыва согласия. Получение согласия должно фиксироваться отдельно от других документов.</p></div>
              <div className="info-outline-card"><h2>Связаться с магазином</h2><p>По вопросам работы магазина используйте контакты Binote.</p>
                <address className="legal-store-address">
                  <a href="tel:+79251859612">+7 (925) 185-96-12</a>
                  <a href="mailto:binote.ru@yandex.ru">binote.ru@yandex.ru</a>
                  <span>{PICKUP.address}<br/>{PICKUP.location}</span><span>{PICKUP.hours}</span>
                </address>
                <StoreButton onClick={() => setPage('contacts')}>Контакты магазина</StoreButton>
              </div>
            </aside>
            </div>
            <div className="legal-home-link figma-compact-only"><StoreButton icon="back" onClick={() => setPage('home')}>На главную</StoreButton></div>
            {figmaBrowseActions()}
          </section>
        )}

        {page === 'search' && (
          <section className="products-screen shop-width figma-frame figma-search-frame">
            <StoreButton className="store-back" tone="quiet" icon="back" onClick={() => setPage('catalog')}>Каталог</StoreButton>
            <div className="store-page-heading listing-heading"><div><h1>Результаты поиска</h1>{productCatalogReady && query.trim() && <p>Найдено: {visibleProducts.length}</p>}</div></div>
            {categoryPreviewOnly ? <PreviewProductsNotice />
              : !query.trim() ? <StoreState title="Введите поисковый запрос" message="Можно искать по названию, бренду или артикулу." />
              : catalogLoading ? <StoreState pending title="Ищем товары…" />
              : catalogError ? <StoreState title="Не удалось выполнить поиск" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />
              : visibleProducts.length ? <div className="listing-grid">{visibleProducts.map(item => renderProductCard(item, 'search'))}</div>
              : <div className="figma-search-empty">
                <StoreState title={'Ничего не\nнайдено'} />
                <img className="figma-only" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-2.png" alt="" />
              </div>}
            {figmaBrowseActions()}
          </section>
        )}

        {page === 'account' && (
          <section className="account-screen binote-account-screen" data-account-tab={accountTab}>
            <h1 ref={accountHeading} tabIndex={-1}>{accountTab === 'tracking' ? 'Отслеживание заказов' : accountNav.find(tab => tab.id === accountTab)?.heading || accountNav.find(tab => tab.id === accountTab)?.label}</h1>
            {!signedIn ? <div className="simple-card shop-state"><p>Войдите, чтобы посмотреть заказы и данные профиля.</p><StoreButton tone="primary" onClick={() => requireSignIn('account')}>Войти</StoreButton></div> :
            <div className="account-layout">
              {renderAccountRail(accountTab)}
              <div className="account-main">
                {accountTab === 'overview' && <>
                  <div className="account-welcome"><b>{user?.fullName ? 'Здравствуйте, ' + user.fullName.split(/\s+/)[0] + '!' : 'Ваш аккаунт'}</b><span>Управляйте заказами, данными профиля и сохранёнными товарами.</span></div>
                  <div className="account-stats"><div><span>Активных заказов</span><b>{accountOrders?.filter(order => ['pending_payment', 'confirmed', 'processing', 'shipped'].includes(order.status)).length ?? '—'}</b></div><div><span>Товаров в избранном</span><b>{favorites.length}</b></div><div><span>Получение заказов</span><b>Самовывоз</b></div></div>
                  <div className="account-orders-panel"><div className="account-panel-title"><b>Последние заказы</b><button onClick={() => goToAccount('orders')}>Все заказы <MotionTextGlyph name="inline-arrow">→</MotionTextGlyph></button></div>{renderOrders(3)}</div>
                </>}
                {(accountTab === 'orders' || accountTab === 'tracking') && <>
                  <div className="account-welcome"><b>{accountTab === 'tracking' ? 'Отслеживание заказов' : 'История заказов'}</b><span>{accountTab === 'tracking' ? 'Выберите заказ, чтобы проверить его статус и способ получения.' : 'Ваши заказы и их текущие статусы.'}</span></div>
                  {renderOrders()}
                </>}
                {accountTab === 'profile' && <>
                  <div className="account-welcome"><b>Данные профиля</b><span>Эти данные используются при оформлении заказа.</span></div>
                  <div className="profile-content">
                    <form className="account-form-card" onSubmit={async event => {
                      event.preventDefault();
                      if (profileBusy || !user) return;
                      setProfileBusy(true);
                      try {
                        const result = await apiRequest<{ user: User }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ fullName: profileDraft.trim() }) });
                        if (getAccessToken() !== authToken) return;
                        // A pending login-time GET may contain the name from before this save.
                        profileRevision.current++;
                        setUser(result.user);
                        setProfileEdit(current => current === profileEdit ? null : current);
                        toast('Имя сохранено');
                      } catch (error) {
                        if (getAccessToken() === authToken) toast(error instanceof Error ? error.message : 'Не удалось сохранить имя');
                      } finally { if (getAccessToken() === authToken) setProfileBusy(false); }
                    }}>
                      <h2>Основная информация</h2>
                      <div className="profile-input-grid">
                      <label>Имя и фамилия<input required minLength={2} maxLength={120} autoComplete="name" value={profileDraft} onChange={event => setProfileEdit(event.target.value)} /></label>
                      <label>Электронная почта<input type="email" autoComplete="email" value={user?.email || ''} readOnly /></label>
                      </div>
                      <div className="binote-form-actions"><button className="account-save-button" disabled={profileBusy || !user || user.fullName === profileDraft.trim()}>{profileBusy ? 'Сохраняем…' : 'Сохранить изменения'}</button><StoreButton type="button" onClick={() => setProfileEdit(null)} disabled={profileBusy || !user || user.fullName === profileDraft}>Отменить</StoreButton></div>
                    </form>
                    <aside className="profile-help-card"><b>Ваши данные</b><p>Имя используется при оформлении заказа. Электронная почта привязана к этому аккаунту.</p><b>Обработка персональных данных</b><button onClick={() => setPage('privacy')}>Сведения об обработке данных <MotionTextGlyph name="inline-arrow">→</MotionTextGlyph></button></aside>
                  </div>
                </>}
                {accountTab === 'favorites' && <>
                  <div className="account-welcome"><b>Сохранённые товары</b><span>Избранное хранится в этом браузере.</span></div>
                  {favorites.length > 0 && <div className="binote-saved-toolbar"><span>Сохранено: {favorites.length}</span>
                    <StoreButton tone="danger" aria-expanded={clearFavoritesOpen} aria-controls={clearFavoritesOpen ? 'binote-clear-favorites' : undefined} onClick={() => setClearFavoritesOpen(!clearFavoritesOpen)}>Очистить список</StoreButton></div>}
                  {clearFavoritesOpen && favorites.length > 0 && <div className="binote-clear-favorites" id="binote-clear-favorites"><p>Убрать все товары из избранного в этом браузере?</p>
                    <StoreButton tone="danger" onClick={() => { setFavorites([]); setClearFavoritesOpen(false); accountHeading.current?.focus(); }}>Очистить избранное</StoreButton>
                    <StoreButton onClick={() => setClearFavoritesOpen(false)}>Отменить</StoreButton></div>}
                  {catalogLoading && !favoriteProducts.length && favorites.length ? <StoreState pending title="Загружаем избранное…" />
                    : !favoriteProducts.length && favorites.length > 0 && catalogError ? <StoreState title="Не удалось загрузить избранное" message={catalogError} action="Повторить" onAction={() => setCatalogRetry(value => value + 1)} error />
                    : !favoriteProducts.length ? <p className="account-empty">Вы пока не добавили товары в избранное.</p>
                    : <div className="binote-saved-grid">{favoriteProducts.map(renderAccountFavorite)}</div>}
                </>}
                {accountTab === 'addresses' && <>
                  <div className="account-welcome"><b>Сохранённые адреса</b><span>Курьерская доставка недоступна. Адреса доставки не нужно добавлять.</span></div>
                  <article className="binote-account-pickup"><h2>Получение заказа</h2><PickupDetails /><StoreButton tone="quiet" onClick={() => setPage('contacts')}>Контакты магазина <MotionTextGlyph name="inline-arrow">→</MotionTextGlyph></StoreButton></article>
                </>}
                {accountTab === 'security' && <>
                  <div className="account-welcome"><b>Безопасность аккаунта</b><span>Изменение пароля завершит остальные сеансы входа.</span></div>
                  <div className="profile-content binote-security-content"><form className="account-form-card" onSubmit={async event => {
                    event.preventDefault();
                    if (passwordBusy) return;
                    if (passwordDraft.newPassword !== passwordDraft.repeated) { toast('Новые пароли не совпадают'); return; }
                    setPasswordBusy(true);
                    try {
                      await apiRequest('/auth/password/change', { method: 'POST', body: JSON.stringify({ currentPassword: passwordDraft.currentPassword, newPassword: passwordDraft.newPassword }) });
                      if (getAccessToken() !== authToken) return;
                      setPasswordDraft({ currentPassword: '', newPassword: '', repeated: '' });
                      toast('Пароль изменён');
                    } catch (error) { toast(error instanceof Error ? error.message : 'Не удалось изменить пароль'); }
                    finally { setPasswordBusy(false); }
                  }}>
                    <h2>Изменение пароля</h2><p>Укажите текущий пароль и придумайте новый.</p>
                    <label>Текущий пароль<input required type="password" autoComplete="current-password" maxLength={128} placeholder="Введите текущий пароль" value={passwordDraft.currentPassword} onChange={event => setPasswordDraft(current => ({ ...current, currentPassword: event.target.value }))} /></label>
                    <label>Новый пароль<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} placeholder="От 12 до 128 символов" value={passwordDraft.newPassword} onChange={event => setPasswordDraft(current => ({ ...current, newPassword: event.target.value }))} /></label>
                    <label>Повторите новый пароль<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} placeholder="Повторите новый пароль" value={passwordDraft.repeated} onChange={event => setPasswordDraft(current => ({ ...current, repeated: event.target.value }))} /></label>
                    <div className="binote-form-actions"><button className="account-save-button" disabled={passwordBusy}>{passwordBusy ? 'Сохраняем…' : 'Сохранить пароль'}</button>
                      <StoreButton type="button" onClick={() => setPasswordDraft({ currentPassword: '', newPassword: '', repeated: '' })} disabled={passwordBusy}>Отменить</StoreButton></div>
                  </form><aside className="profile-help-card"><b>Требования к паролю</b><em>От 12 до 128 символов</em>
                    <p>Используйте пароль, который не применяете на других сайтах. Не сообщайте его другим лицам.</p>
                    <b>Данные для входа</b><p>{user?.email}</p>
                    <button onClick={() => openAuth('recover-password')}>Не помните текущий пароль?</button>
                  </aside></div>
                </>}
              </div>
            </div>}
          </section>
        )}

        {(page === 'account' || (page === 'order-detail' && !freshReceipt)) && <nav className="binote-account-dock" aria-label="Быстрые действия магазина">
          <StoreButton className="figma-action-primary" tone="primary" icon="menu" onClick={() => setPage('catalog')}>Открыть каталог</StoreButton>
          <StoreButton className="figma-action-dark" tone="primary" icon="cart" badge={cartBadge} aria-label={cartLabel} onClick={() => setPage('cart')}>Корзина</StoreButton>
        </nav>}
      </main>

      {showCookieConsent && (
        <dialog className="store-cookie" aria-labelledby="cookie-title" ref={node => { cookieDialog.current = node; if (node && !node.open) { node.showModal(); node.querySelector<HTMLElement>('#cookie-title')?.focus({ preventScroll: true }); } }} onCancel={event => {
          event.preventDefault();
          if (cookieSettingsOpen) closeCookieDialog();
          else saveCookieChoice('necessary');
        }}>
          <img className="figma-only cookie-archive-art" src="/assets/illustrations/illustrations/Иллюстрация — проверка, печенье и карта.png" alt="" />
          <h2 id="cookie-title" tabIndex={-1}>Мы используем{' '}<br className="figma-only" />куки</h2>
          <p>Необходимые файлы помогают сайту работать. Вы можете ограничиться ими или разрешить все файлы.</p>
          <a className="cookie-policy" href="/privacy" onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); closeCookieDialog(); setPage('privacy'); }}>Политика конфиденциальности</a>
          <div className="store-cookie-actions">
            <StoreButton onClick={() => saveCookieChoice('necessary')} aria-description="Оставить только необходимые файлы">Принять нужные</StoreButton>
            <StoreButton tone="primary" onClick={() => saveCookieChoice('all')}>Принять все</StoreButton>
          </div>
        </dialog>
      )}

      <dialog ref={siteMenu} id="site-menu" className="store-menu" aria-labelledby="site-menu-title" onClose={() => setSiteMenuOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) closeSiteMenu(); }}>
        <div className="store-menu-panel">
          <header className="store-menu-heading"><h2 id="site-menu-title">Разделы сайта</h2>
            <StoreButton tone="quiet" icon="close" aria-label="Закрыть меню" onClick={closeSiteMenu} />
          </header>
          <nav ref={menuViewport} className="store-menu-links" aria-label="Разделы магазина"
            aria-describedby={menuOverflows ? 'store-menu-scroll-hint' : undefined}>
            <StoreButton chevron="right" tone="quiet" onClick={() => navigateFromMenu('catalog')}>Каталог</StoreButton>
            <StoreButton chevron="right" tone="quiet" onClick={() => navigateFromMenu('contacts')}>Контакты</StoreButton>
            <StoreButton chevron="right" tone="quiet" onClick={() => navigateFromMenu(signedIn ? 'account' : 'auth')}>{signedIn ? 'Личный кабинет' : 'Войти'}</StoreButton>
            <StoreButton chevron="right" tone="quiet" onClick={() => navigateFromMenu('favorites')}>Избранное</StoreButton>
            <StoreButton chevron="right" tone="quiet" onClick={() => navigateFromMenu('compare')}>Сравнение</StoreButton>
            <StoreButton chevron="right" tone="quiet" badge={cartBadge} aria-label={cartLabel} onClick={() => navigateFromMenu('cart')}>Корзина</StoreButton>
            <p className="store-kicker">Информация и помощь</p>
            {[{ label: 'Возврат и гарантия', page: 'warranty' }, { label: 'Согласие на обработку данных', page: 'privacy' }, { label: 'Восстановить пароль', page: 'recover-password' }, { label: 'Для сотрудников', page: 'admin' }].map(item =>
              <StoreButton chevron="right" key={item.page} tone="quiet" onClick={() => navigateFromMenu(item.page as Page)}>{item.label}</StoreButton>
            )}
            <StoreButton chevron="right" tone="quiet" icon="settings" onClick={() => { closeSiteMenu(); siteMenuOpener.current?.focus({ preventScroll: true }); setCookieSettingsOpen(true); }}>Настройки cookie</StoreButton>
          </nav>
          {menuOverflows && <p className="store-menu-scroll-hint" id="store-menu-scroll-hint"><span aria-hidden="true">↕</span> Прокрутите меню, чтобы увидеть все разделы.</p>}
        </div>
      </dialog>

      {notice && <div className="toast" role="status" aria-live="polite">{notice}</div>}
    </div>
  );
}

export default App;
