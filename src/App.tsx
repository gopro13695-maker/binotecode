import { useEffect, useMemo, useState } from 'react';
import { apiRequest, clearAccessToken, getAccessToken, setAccessToken } from './api';
import { originalIcons } from './generated-icons';
import AdminPanel from './AdminPanel';
import './admin.css';
import './customer-extras.css';

const categories = [
  { title: 'Материнские платы', key: 'boards', mark: 'MB', tone: 'boards' },
  { title: 'Клавиатуры', key: 'keyboards', mark: '⌨', tone: 'keyboards' },
  { title: 'Вентиляторы и кулеры', key: 'cooling', mark: '◉', tone: 'cooling' },
  { title: 'Шлейфы', key: 'cables', mark: '〰', tone: 'cables' },
  { title: 'Корпусные детали', key: 'cases', mark: '▧', tone: 'cases' },
  { title: 'Блоки питания', key: 'power', mark: 'ϟ', tone: 'power' },
  { title: 'Экраны и матрицы', key: 'screens', mark: '▣', tone: 'screens' },
  { title: 'Аккумуляторы', key: 'batteries', mark: '▰', tone: 'batteries' },
];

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



type ProductSpec = { label: string; value: string };
type CatalogProduct = {
  id: string | number;
  title: string;
  brand: string;
  category: string;
  price: number;
  article: string;
  capacity: string;
  voltage: string;
  art: string;
  specs: ProductSpec[];
  availableQuantity?: number;
};

const products: CatalogProduct[] = [
  { id: 1, title: 'Аккумулятор Acer AP18E7M для Nitro 7', brand: 'Acer', category: 'Аккумуляторы', price: 5490, article: 'BT-AC-052', capacity: '3574 mAh', voltage: '15.4 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-AC-052'},{label:'Ёмкость аккумулятора',value:'3574 mAh'},{label:'Выходное напряжение',value:'15.4 V'}] },
  { id: 2, title: 'Аккумулятор Samsung AA-PB9NC6B', brand: 'Samsung', category: 'Аккумуляторы', price: 3290, article: 'BT-SA-014', capacity: '4400 mAh', voltage: '11.1 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-SA-014'},{label:'Ёмкость аккумулятора',value:'4400 mAh'},{label:'Выходное напряжение',value:'11.1 V'}] },
  { id: 3, title: 'Аккумулятор Apple A1496 для MacBook Air', brand: 'Apple', category: 'Аккумуляторы', price: 7990, article: 'BT-AP-096', capacity: '7150 mAh', voltage: '7.6 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-AP-096'},{label:'Ёмкость аккумулятора',value:'7150 mAh'},{label:'Выходное напряжение',value:'7.6 V'}] },
  { id: 4, title: 'Аккумулятор LG 2ICP5/60/80', brand: 'LG', category: 'Аккумуляторы', price: 3690, article: 'BT-LG-033', capacity: '4400 mAh', voltage: '11.1 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-LG-033'},{label:'Ёмкость аккумулятора',value:'4400 mAh'},{label:'Выходное напряжение',value:'11.1 V'}] },
  { id: 5, title: 'Аккумулятор Dell 4-cell Type WDX0R', brand: 'Dell', category: 'Аккумуляторы', price: 4190, article: 'BT-DE-041', capacity: '5200 mAh', voltage: '14.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-DE-041'},{label:'Ёмкость аккумулятора',value:'5200 mAh'},{label:'Выходное напряжение',value:'14.8 V'}] },
  { id: 6, title: 'Аккумулятор Xiaomi Mi Notebook', brand: 'Xiaomi', category: 'Аккумуляторы', price: 4890, article: 'BT-XI-026', capacity: '4600 mAh', voltage: '7.6 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-XI-026'},{label:'Ёмкость аккумулятора',value:'4600 mAh'},{label:'Выходное напряжение',value:'7.6 V'}] },
  { id: 7, title: 'Аккумулятор Honor MagicBook', brand: 'Honor', category: 'Аккумуляторы', price: 4590, article: 'BT-HO-018', capacity: '4900 mAh', voltage: '11.4 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-HO-018'},{label:'Ёмкость аккумулятора',value:'4900 mAh'},{label:'Выходное напряжение',value:'11.4 V'}] },
  { id: 8, title: 'Аккумулятор Fujitsu Siemens FPCBP176', brand: 'Fujitsu Siemens', category: 'Аккумуляторы', price: 3790, article: 'BT-FS-031', capacity: '5200 mAh', voltage: '10.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-FS-031'},{label:'Ёмкость аккумулятора',value:'5200 mAh'},{label:'Выходное напряжение',value:'10.8 V'}] },
  { id: 9, title: 'Аккумулятор Lenovo L12S4A02', brand: 'Lenovo', category: 'Аккумуляторы', price: 3490, article: 'BT-LE-021', capacity: '4400 mAh', voltage: '14.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-LE-021'},{label:'Ёмкость аккумулятора',value:'4400 mAh'},{label:'Выходное напряжение',value:'14.8 V'}] },
  { id: 10, title: 'Аккумулятор Clevo P150', brand: 'Clevo', category: 'Аккумуляторы', price: 4390, article: 'BT-CL-009', capacity: '4400 mAh', voltage: '11.1 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-CL-009'},{label:'Ёмкость аккумулятора',value:'4400 mAh'},{label:'Выходное напряжение',value:'11.1 V'}] },
  { id: 11, title: 'Аккумулятор Toshiba PA3817U', brand: 'Toshiba', category: 'Аккумуляторы', price: 3190, article: 'BT-TO-027', capacity: '5200 mAh', voltage: '10.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-TO-027'},{label:'Ёмкость аккумулятора',value:'5200 mAh'},{label:'Выходное напряжение',value:'10.8 V'}] },
  { id: 12, title: 'Аккумулятор Panasonic CF-VZSU', brand: 'Panasonic', category: 'Аккумуляторы', price: 6290, article: 'BT-PA-012', capacity: '5800 mAh', voltage: '10.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-PA-012'},{label:'Ёмкость аккумулятора',value:'5800 mAh'},{label:'Выходное напряжение',value:'10.8 V'}] },
  { id: 13, title: 'Аккумулятор Sony VGP-BPS26', brand: 'Sony', category: 'Аккумуляторы', price: 3890, article: 'BT-SO-035', capacity: '4400 mAh', voltage: '10.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-SO-035'},{label:'Ёмкость аккумулятора',value:'4400 mAh'},{label:'Выходное напряжение',value:'10.8 V'}] },
  { id: 14, title: 'Аккумулятор MSI BTY-M6H', brand: 'MSI', category: 'Аккумуляторы', price: 5690, article: 'BT-MS-043', capacity: '5700 mAh', voltage: '11.1 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-MS-043'},{label:'Ёмкость аккумулятора',value:'5700 mAh'},{label:'Выходное напряжение',value:'11.1 V'}] },
  { id: 15, title: 'Аккумулятор DNS 4-cell', brand: 'DNS', category: 'Аккумуляторы', price: 2890, article: 'BT-DN-006', capacity: '4000 mAh', voltage: '14.8 V', art: 'batteries', specs: [{label:'Артикул',value:'BT-DN-006'},{label:'Ёмкость аккумулятора',value:'4000 mAh'},{label:'Выходное напряжение',value:'14.8 V'}] },
  { id: 16, title: 'Материнская плата MSI B550-A PRO', brand: 'MSI', category: 'Материнские платы', price: 10990, article: 'MB-MSI-550', capacity: '—', voltage: '—', art: 'boards', specs: [{label:'Артикул',value:'MB-MSI-550'},{label:'Форм-фактор',value:'ATX'},{label:'Сокет',value:'AM4'},{label:'Чипсет',value:'AMD B550'}] },
  { id: 17, title: 'Материнская плата ASUS PRIME B450M-K II', brand: 'ASUS', category: 'Материнские платы', price: 7290, article: 'MB-AS-452', capacity: '—', voltage: '—', art: 'boards', specs: [{label:'Артикул',value:'MB-AS-452'},{label:'Форм-фактор',value:'Micro-ATX'},{label:'Сокет',value:'AM4'},{label:'Чипсет',value:'AMD B450'}] },
  { id: 18, title: 'Клавиатура Lenovo IdeaPad 330, чёрная', brand: 'Lenovo', category: 'Клавиатуры', price: 2190, article: 'KB-LE-330', capacity: '—', voltage: '—', art: 'keyboards', specs: [{label:'Артикул',value:'KB-LE-330'},{label:'Раскладка',value:'RU / EN'},{label:'Подсветка',value:'Без подсветки'},{label:'Цвет',value:'Чёрный'}] },
  { id: 19, title: 'Клавиатура Acer Aspire A315', brand: 'Acer', category: 'Клавиатуры', price: 2490, article: 'KB-AC-A315', capacity: '—', voltage: '—', art: 'keyboards', specs: [{label:'Артикул',value:'KB-AC-A315'},{label:'Раскладка',value:'RU / EN'},{label:'Подсветка',value:'Без подсветки'},{label:'Цвет',value:'Чёрный'}] },
  { id: 20, title: 'Вентилятор Acer Nitro 5 AN515', brand: 'Acer', category: 'Вентиляторы и кулеры', price: 1790, article: 'FN-AC-515', capacity: '—', voltage: '—', art: 'cooling', specs: [{label:'Артикул',value:'FN-AC-515'},{label:'Тип',value:'Система охлаждения'},{label:'Совместимость',value:'Acer Nitro 5 AN515'}] },
  { id: 21, title: 'Вентилятор MSI GF63', brand: 'MSI', category: 'Вентиляторы и кулеры', price: 1890, article: 'FN-MS-GF63', capacity: '—', voltage: '—', art: 'cooling', specs: [{label:'Артикул',value:'FN-MS-GF63'},{label:'Тип',value:'Вентилятор CPU'},{label:'Совместимость',value:'MSI GF63'}] },
  { id: 22, title: 'Шлейф матрицы Lenovo IdeaPad 320', brand: 'Lenovo', category: 'Шлейфы', price: 990, article: 'CB-LE-320', capacity: '—', voltage: '—', art: 'cables', specs: [{label:'Артикул',value:'CB-LE-320'},{label:'Назначение',value:'Подключение дисплея'},{label:'Совместимость',value:'Lenovo IdeaPad 320'}] },
  { id: 23, title: 'Шлейф дисплея Apple MacBook Pro', brand: 'Apple', category: 'Шлейфы', price: 3290, article: 'CB-AP-MBP', capacity: '—', voltage: '—', art: 'cables', specs: [{label:'Артикул',value:'CB-AP-MBP'},{label:'Назначение',value:'Подключение дисплея'},{label:'Совместимость',value:'MacBook Pro'}] },
  { id: 24, title: 'Нижняя крышка Dell Inspiron 15', brand: 'Dell', category: 'Корпусные детали', price: 2690, article: 'CS-DE-15', capacity: '—', voltage: '—', art: 'cases', specs: [{label:'Артикул',value:'CS-DE-15'},{label:'Материал',value:'ABS-пластик'},{label:'Совместимость',value:'Dell Inspiron 15'}] },
  { id: 25, title: 'Крышка корпуса Lenovo IdeaPad 330', brand: 'Lenovo', category: 'Корпусные детали', price: 2990, article: 'CS-LE-330', capacity: '—', voltage: '—', art: 'cases', specs: [{label:'Артикул',value:'CS-LE-330'},{label:'Материал',value:'ABS-пластик'},{label:'Совместимость',value:'Lenovo IdeaPad 330'}] },
  { id: 26, title: 'Блок питания Dell 65 W, 19.5 V', brand: 'Dell', category: 'Блоки питания', price: 2490, article: 'PS-DE-65', capacity: '—', voltage: '—', art: 'power', specs: [{label:'Артикул',value:'PS-DE-65'},{label:'Мощность',value:'65 W'},{label:'Выходное напряжение',value:'19.5 V'}] },
  { id: 27, title: 'Блок питания Acer 90 W', brand: 'Acer', category: 'Блоки питания', price: 3290, article: 'PS-AC-90', capacity: '—', voltage: '—', art: 'power', specs: [{label:'Артикул',value:'PS-AC-90'},{label:'Мощность',value:'90 W'},{label:'Выходное напряжение',value:'19 V'}] },
  { id: 28, title: 'Матрица Innolux 15.6″ Full HD IPS', brand: 'LG', category: 'Экраны и матрицы', price: 5490, article: 'LCD-IN-156', capacity: '—', voltage: '—', art: 'screens', specs: [{label:'Артикул',value:'LCD-IN-156'},{label:'Диагональ',value:'15.6″'},{label:'Разрешение',value:'1920 × 1080'},{label:'Тип матрицы',value:'IPS'}] },
  { id: 29, title: 'Матрица Samsung 14″ HD', brand: 'Samsung', category: 'Экраны и матрицы', price: 4190, article: 'LCD-SA-140', capacity: '—', voltage: '—', art: 'screens', specs: [{label:'Артикул',value:'LCD-SA-140'},{label:'Диагональ',value:'14″'},{label:'Разрешение',value:'1366 × 768'},{label:'Тип матрицы',value:'TN'}] },
  { id: 30, title: 'Разъём питания Acer 5.5 × 1.7 мм', brand: 'Acer', category: 'Разъёмы питания', price: 490, article: 'DC-AC-5517', capacity: '—', voltage: '—', art: 'cables', specs: [{label:'Артикул',value:'DC-AC-5517'},{label:'Диаметр',value:'5.5 × 1.7 мм'},{label:'Тип',value:'Разъём питания'}] },
];

type Page = 'home' | 'catalog' | 'products' | 'product' | 'cart' | 'checkout' | 'order-success' | 'order-detail' | 'auth' | 'login' | 'login-email' | 'login-code' | 'register' | 'recover-password' | 'favorites' | 'compare' | 'account' | 'search' | 'contacts' | 'warranty' | 'privacy' | 'admin' | 'admin-preview' | 'not-found';
type AccountTab = 'overview' | 'orders' | 'tracking' | 'profile' | 'favorites' | 'addresses' | 'security';
type IconName = 'search' | 'pin' | 'phone' | 'compare' | 'heart' | 'settings' | 'user' | 'cart' | 'menu' | 'close' | 'external' | 'trash' | 'battery' | 'voltage' | 'filter' | 'sort' | 'sort-alphabet' | 'sort-popular' | 'back' | 'plus' | 'check';

const accountTabs: AccountTab[] = ['overview', 'orders', 'tracking', 'profile', 'favorites', 'addresses', 'security'];

function pageFromPath(pathname: string): Page {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (/^\/account\/orders\/[^/]+$/.test(path)) return 'order-detail';
  if (/^\/product\/[^/]+$/.test(path)) return 'product';
  if (path.startsWith('/admin-preview')) return 'admin-preview';
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  const routes: Record<string, Page> = {
    '/': 'home', '/catalog': 'catalog', '/products': 'products',
    '/cart': 'cart', '/checkout': 'checkout', '/order-success': 'order-success',
    '/login': 'auth', '/login/password': 'login', '/login/email': 'login-email',
    '/login/code': 'login-code', '/register': 'register', '/recover-password': 'recover-password',
    '/favorites': 'favorites', '/compare': 'compare', '/account': 'account',
    '/search': 'search', '/contacts': 'contacts', '/warranty': 'warranty',
    '/privacy': 'privacy', '/404': 'not-found',
  };
  return routes[path] || 'not-found';
}

function routeForPage(page: Page, category: string, brand: string, productId: string | number, accountTab: AccountTab, query: string, orderId: string, paymentReturn: boolean): string {
  if (page === 'catalog') return '/catalog?category=' + encodeURIComponent(category);
  if (page === 'products') return '/products?category=' + encodeURIComponent(category) + '&brand=' + encodeURIComponent(brand);
  if (page === 'product') return '/product/' + productId;
  if (page === 'account') return '/account?tab=' + accountTab;
  if (page === 'order-detail' && orderId) return '/account/orders/' + encodeURIComponent(orderId) + (paymentReturn ? '?payment=return' : '');
  if (page === 'search') return '/search' + (query.trim() ? '?q=' + encodeURIComponent(query.trim()) : '');
  const routes: Partial<Record<Page, string>> = {
    home:'/', cart:'/cart', checkout:'/checkout', 'order-success':'/order-success',
    auth:'/login', login:'/login/password', 'login-email':'/login/email',
    'login-code':'/login/code', register:'/register', 'recover-password':'/recover-password',
    favorites:'/favorites', compare:'/compare', search:'/search', contacts:'/contacts',
    warranty:'/warranty', privacy:'/privacy', admin:'/admin', 'admin-preview':'/admin-preview',
    'not-found':'/404',
  };
  return routes[page] || '/';
}

function readStoredIds(key: string): number[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter((id): id is number => Number.isInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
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
    return <span className="app-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: originalIcons[name] || '' }} />;
  }
  return <svg className="app-icon-fallback" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function BatteryArt({ compact = false, voltage = '15.4 V' }: { compact?: boolean; voltage?: string }) {
  return (
    <div className={compact ? 'battery-product battery-product-compact' : 'battery-product'} aria-hidden="true">
      <div className="battery-cable" />
      <div className="battery-body">
        <div className="battery-label"><i /><i /><i /><i /><i /></div>
        <div className="battery-code">Li-ion · {voltage}</div>
      </div>
    </div>
  );
}


function ProductArt({ product, compact = false }: { product: CatalogProduct; compact?: boolean }) {
  if (product.art === 'batteries') return <BatteryArt compact={compact} voltage={product.voltage} />;
  return (
    <div className={'product-art product-art-' + product.art + (compact ? ' compact' : '')} aria-hidden="true">
      <CategoryIllustration type={product.art} />
    </div>
  );
}

function CategoryIllustration({ type }: { type: string }) {
  const common = { fill: 'none', stroke: '#202326', strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className={'category-illustration illustration-' + type} viewBox="0 0 420 300" role="presentation">
      {type === 'boards' && <g transform="rotate(-8 210 150)">
        <path d="M66 54 338 42 367 235 85 252Z" fill="#243d52" stroke="#172c3c" strokeWidth="8" />
        <path d="M96 82h78v64H96zM217 76h89v83h-89z" fill="#364b60" stroke="#101c27" strokeWidth="6"/>
        <path d="M114 100h42v27h-42zM234 94h55v48h-55z" fill="#151d26"/>
        {Array.from({length:7},(_,i)=><path key={i} d={"M"+(92+i*12)+" 184v30"} stroke="#b6c1ca" strokeWidth="5"/>)}
        <path d="M74 100h-16v72h16M338 86h18v60h-18M140 47v-14h74v14" {...common}/>
        <circle cx="330" cy="210" r="13" fill="#b5c3cc"/><circle cx="98" cy="226" r="8" fill="#b5c3cc"/>
      </g>}
      {type === 'keyboards' && <g transform="rotate(-10 210 150)">
        <path d="m49 90 300-30 30 142-302 31Z" fill="#25292d" stroke="#111518" strokeWidth="9"/>
        {Array.from({length:4},(_,row)=>Array.from({length:13},(_,col)=><rect key={row+'-'+col} x={70+col*21+row*2} y={91+row*28-col*.7} width="15" height="17" rx="3" fill={row===0?'#68717a':'#555e67'} stroke="#a9b0b6" strokeWidth="1.6"/>))}
        <path d="m133 204 128-13 4 17-128 13z" fill="#49515a"/>
      </g>}
      {type === 'cooling' && <g transform="rotate(-8 210 150)">
        <rect x="95" y="50" width="230" height="205" rx="36" fill="#25282b" stroke="#101214" strokeWidth="8"/>
        <circle cx="210" cy="150" r="88" fill="#343a40" stroke="#0f1215" strokeWidth="9"/>
        <circle cx="210" cy="150" r="70" fill="#151a20" stroke="#858d95" strokeWidth="5"/>
        {Array.from({length:7},(_,i)=><path key={i} d={"M210 150 Q"+(210+Math.cos(i*Math.PI/3.5)*82)+" "+(150+Math.sin(i*Math.PI/3.5)*82)+" "+(210+Math.cos((i+.4)*Math.PI/3.5)*30)+" "+(150+Math.sin((i+.4)*Math.PI/3.5)*30)} fill="#5b626a" stroke="#171b20" strokeWidth="4"/>)}
        <circle cx="210" cy="150" r="26" fill="#707983" stroke="#14181d" strokeWidth="5"/>
        <circle cx="113" cy="68" r="9" fill="#b9c1c6"/><circle cx="307" cy="68" r="9" fill="#b9c1c6"/><circle cx="113" cy="237" r="9" fill="#b9c1c6"/><circle cx="307" cy="237" r="9" fill="#b9c1c6"/>
      </g>}
      {type === 'cables' && <g>
        <path d="M62 175c40-104 123-135 205-78 58 41 80 119 28 139-45 18-99-42-144-49-33-5-62 16-67 41-4 18 12 30 30 29" fill="none" stroke="#e0a32a" strokeWidth="28" strokeLinecap="round"/>
        <path d="M62 175c40-104 123-135 205-78 58 41 80 119 28 139-45 18-99-42-144-49-33-5-62 16-67 41-4 18 12 30 30 29" fill="none" stroke="#f8c64b" strokeWidth="18" strokeLinecap="round"/>
        <rect x="30" y="147" width="58" height="65" rx="8" fill="#343b43" transform="rotate(18 59 180)"/>
        <rect x="275" y="213" width="78" height="50" rx="8" fill="#343b43" transform="rotate(-12 314 238)"/>
        {Array.from({length:6},(_,i)=><path key={i} d={"M"+(291+i*8)+" 220v30"} stroke="#d4d7d9" strokeWidth="4"/>)}
      </g>}
      {type === 'cases' && <g transform="rotate(-8 210 150)">
        <path d="M49 103 333 60q20-3 24 18l13 109q2 18-17 23L73 250q-20 4-24-17L36 126q-3-18 13-23Z" fill="#8d9399" stroke="#454b51" strokeWidth="7"/>
        <path d="m76 119 253-39 14 92-253 41z" fill="#aeb4b9" stroke="#6b7177" strokeWidth="4"/>
        {Array.from({length:12},(_,i)=><path key={i} d={"M"+(123+i*13)+" 188l2 26"} stroke="#5d646b" strokeWidth="4"/>)}
        <rect x="79" y="117" width="40" height="13" rx="6" fill="#3c444b"/><rect x="296" y="82" width="30" height="12" rx="5" fill="#3c444b"/>
        <circle cx="80" cy="220" r="7" fill="#333b42"/><circle cx="337" cy="180" r="7" fill="#333b42"/>
      </g>}
      {type === 'power' && <g transform="rotate(-8 210 150)">
        <rect x="106" y="72" width="174" height="132" rx="34" fill="#f3f3f0" stroke="#c4c9c8" strokeWidth="7"/>
        <path d="M280 117c61-6 79 25 58 66-12 25-37 31-73 26" fill="none" stroke="#e9e9e5" strokeWidth="17" strokeLinecap="round"/>
        <path d="M105 115c-24-13-40-8-43 12-3 15 7 28 23 32" fill="none" stroke="#dddeda" strokeWidth="13" strokeLinecap="round"/>
        <rect x="67" y="111" width="15" height="27" rx="3" fill="#bcc3c2"/><rect x="93" y="85" width="10" height="47" rx="4" fill="#b7bfbe"/>
        <path d="M123 71V49h40M175 71V49h40" stroke="#b8c0be" strokeWidth="9" strokeLinecap="round"/>
      </g>}
      {type === 'screens' && <g transform="rotate(-7 210 150)">
        <path d="M66 57h282q18 0 18 18v154H48V75q0-18 18-18Z" fill="#222b37" stroke="#111923" strokeWidth="8"/>
        <path d="M66 75h282v135H66z" fill="#2589ed"/>
        <path d="m66 75 282 135M348 75 66 210" stroke="#8ac4ff" strokeWidth="3" opacity=".35"/>
        <path d="M48 229h318l-22 26H70Z" fill="#a9b0b5" stroke="#4b535b" strokeWidth="5"/>
        <path d="M182 255h54l9 23h-73z" fill="#727b83"/>
      </g>}
      {type === 'batteries' && <g transform="rotate(-13 210 150)">
        <path d="M63 109q0-18 19-21l250-18q20-1 22 17l12 94q2 19-17 23L99 229q-18 2-23-16Z" fill="#292c31" stroke="#111419" strokeWidth="8"/>
        <path d="m94 109 245-19 6 62-245 20z" fill="#171a1f" stroke="#697078" strokeWidth="4"/>
        <path d="m107 117 206-16 2 38-206 16z" fill="#343941"/>
        <path d="M112 125h188M112 135h132M112 145h155" stroke="#9da5ad" strokeWidth="3" opacity=".8"/>
        <path d="M105 220v12h30v-12M318 198v12h27v-12" fill="#777f87"/>
        <path d="M66 132c-34-12-52 2-57 22" fill="none" stroke="#24282c" strokeWidth="6"/>
      </g>}
    </svg>
  );
}

function StatusChip({status}:{status:string}) {
  const cls=status==='Получен'?'received':'transit';
  return <span className={'account-status '+cls}>{status}</span>;
}

function App() {
  const initialUrl = new URL(window.location.href);
  const initialOrderId = initialUrl.pathname.match(/^\/account\/orders\/([^/]+)$/)?.[1] || '';
  const initialPaymentReturn = initialUrl.searchParams.get('payment') === 'return';
  const initialProductId = initialUrl.pathname.match(/^\/product\/([^/]+)$/)?.[1] || '1';
  const initialProduct = products.find(item => String(item.id) === initialProductId) || products[0];
  const initialCategory = initialUrl.searchParams.get('category') || initialProduct.category || 'Аккумуляторы';
  const initialBrand = initialUrl.searchParams.get('brand') || initialProduct.brand || 'Acer';
  const requestedTab = initialUrl.searchParams.get('tab') as AccountTab | null;
  const initialAccountTab = requestedTab && accountTabs.includes(requestedTab) ? requestedTab : 'overview';
  const [page, setPageState] = useState<Page>(() => pageFromPath(initialUrl.pathname));
  const setPage = (nextPage: Page) => setPageState(nextPage);
  const [category, setCategory] = useState(initialCategory);
  const [brand, setBrand] = useState(initialBrand);
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct>(initialProduct);
  const [cart, setCart] = useState<Array<string | number>>([]);
  const [serverCartLines, setServerCartLines] = useState<Array<Record<string, any>>>([]);
  const [cartBusy, setCartBusy] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [serverCategories, setServerCategories] = useState<Array<{id:string;name:string;parent_id?:string|null}>>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [productVariants, setProductVariants] = useState<Array<Record<string, any>>>([]);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [favorites, setFavorites] = useState<Array<string | number>>(() => readStoredIds('binote-favorites-v1'));
  const [compare, setCompare] = useState<Array<string | number>>(() => readStoredIds('binote-compare-v1'));
  const [query, setQuery] = useState(initialUrl.searchParams.get('q') || '');
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [showCookieConsent, setShowCookieConsent] = useState(() => {
    try { return window.localStorage.getItem('binote-cookie-choice') === null; }
    catch { return false; }
  });
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [sort, setSort] = useState<'popular' | 'alphabet' | 'price'>('popular');
  const [showFilters, setShowFilters] = useState(false);
  const [capacityFilter, setCapacityFilter] = useState('Любая ёмкость');
  const [voltageFilter, setVoltageFilter] = useState('Любое напряжение');
  const [delivery, setDelivery] = useState<'pickup' | 'courier'>('pickup');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [serverCartCount, setServerCartCount] = useState<number|null>(null);
  const [serverCartLoading, setServerCartLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [checkoutData, setCheckoutData] = useState({ fullName: '', email: '', phone: '', comment: '' });
  const [orderNumber, setOrderNumber] = useState('');
  const [activeOrderId, setActiveOrderId] = useState(initialOrderId);
  const [paymentReturn, setPaymentReturn] = useState(initialPaymentReturn);
  const [orderDetails, setOrderDetails] = useState<{order:Record<string,unknown>;items:Array<Record<string,unknown>>;history:Array<Record<string,unknown>>}|null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [authToken, setAuthToken] = useState<string|null>(() => getAccessToken());
  const [signedIn, setSignedIn] = useState(() => Boolean(getAccessToken()));
  const [accountTab, setAccountTab] = useState<AccountTab>(initialAccountTab);
  const [authLogin, setAuthLogin] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [authName, setAuthName] = useState('');
  const [authConsent, setAuthConsent] = useState(false);
  const [registerErrors, setRegisterErrors] = useState<{ email?: string; password?: string; name?: string; consent?: string }>({});
  const [profileData, setProfileData] = useState({firstName:'Иван',lastName:'Иванов',login:'ivanov',email:'ivanov@mail.ru',phone:'+7 (900) 000-00-00',birthday:''});
  const [savedAddresses, setSavedAddresses] = useState([
    {id:1,title:'Дом',recipient:'Иван Иванов',phone:'+7 (900) 000-00-00',address:'г. Москва, ул. Тверская, д. 12, кв. 8',postal:'125009',primary:true},
    {id:2,title:'Работа',recipient:'Иван Иванов',phone:'+7 (900) 000-00-00',address:'г. Москва, ул. Ленинградская, д. 9, офис 14',postal:'125040',primary:false}
  ]);
  const [addressDraft, setAddressDraft] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);

  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    Promise.all([
      apiRequest<{items:Array<Record<string,any>>}>('/catalog/categories'),
      apiRequest<{items:Array<Record<string,any>>;pages:number}>('/products?limit=100&page=1')
    ]).then(async ([categoryResult, productResult]) => {
      if (!active) return;
      const remainingPages=await Promise.all(Array.from({length:Math.max(0,Number(productResult.pages||1)-1)},(_,index)=>apiRequest<{items:Array<Record<string,any>>}>('/products?limit=100&page='+(index+2))));
      const allProductItems=[...productResult.items,...remainingPages.flatMap(page=>page.items)];
      setServerCategories(categoryResult.items.map(item => ({id:String(item.id),name:String(item.name),parent_id:item.parent_id ? String(item.parent_id) : null})));
      const artFor = (name:string) => {
        const value=name.toLowerCase();
        if(value.includes('аккумулятор')||value.includes('батар'))return 'batteries';
        if(value.includes('материн'))return 'boards';
        if(value.includes('клавиатур'))return 'keyboards';
        if(value.includes('вентилятор')||value.includes('кулер')||value.includes('охлажд'))return 'cooling';
        if(value.includes('шлейф'))return 'cables';
        if(value.includes('корпус'))return 'cases';
        if(value.includes('питан'))return 'power';
        if(value.includes('экран')||value.includes('матриц'))return 'screens';
        return 'cases';
      };
      const mapped = allProductItems.map(item => {
        const cat=String(item.category_name || 'Запчасти');
        const sku=String(item.sku || '');
        return {id:String(item.id),title:String(item.name),brand:String(item.brand_name || 'Без бренда'),category:cat,price:Number(item.price_kopecks || 0)/100,availableQuantity:Number(item.available_quantity||0),article:sku,capacity:'—',voltage:'—',art:artFor(cat),specs:[{label:'Артикул',value:sku}]};
      });
      setCatalogProducts(mapped);
      setCatalogError('');
            const requestedProductId=window.location.pathname.match(/^\/product\/([^/]+)$/)?.[1] || '';
      if(requestedProductId){
        const requestedProduct=mapped.find(item=>String(item.id)===requestedProductId);
        if(requestedProduct)setSelectedProduct(requestedProduct);
        else setPage('catalog');
      }else if(mapped.length && !mapped.some(item=>String(item.id)===String(selectedProduct.id))){
        setSelectedProduct(mapped[0]);
      }
      if(mapped.length && !categoryResult.items.some(item=>item.name===category)) setCategory(mapped[0].category);
    }).catch(error => {
      if (active) setCatalogError(error instanceof Error ? error.message : 'Не удалось загрузить каталог');
    }).finally(() => { if(active)setCatalogLoading(false); });
    return () => {active=false;};
  }, []);

  useEffect(() => {
    if (!authToken) return;
    let active = true;
    apiRequest<{user:{id:string;email:string;fullName:string}}>('/auth/me')
      .then(({user}) => {
        if (!active) return;
        const names = user.fullName.trim().split(/\\s+/);
        setProfileData(current => ({...current, firstName:names[0] || '', lastName:names.slice(1).join(' '), email:user.email || ''}));
        setCheckoutData(current => ({...current,fullName:user.fullName,email:user.email || ''}));
        setSignedIn(true);
      })
      .catch(() => {
        if (!active) return;
        clearAccessToken();
        setAuthToken(null);
        setSignedIn(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authToken) { setServerCartLines([]); setCart([]); return; }
    let active = true;
    apiRequest<{items:Array<Record<string,any>>}>('/cart')
      .then(result => {
        if (!active) return;
        setServerCartLines(result.items);
        setCart(result.items.flatMap(item => Array.from({length:Number(item.quantity)||0},()=>String(item.product_id))));
      })
      .catch(error => { if(active) toast(error instanceof Error ? error.message : 'Не удалось загрузить корзину'); });
    return () => {active=false;};
  }, [authToken]);

  useEffect(() => {
    if (page !== 'checkout' || !authToken) { setServerCartCount(null); return; }
    let active = true;
    setServerCartLoading(true);
    apiRequest<{items:Array<Record<string,any>>}>('/cart')
      .then(result => { if (active) setServerCartCount(result.items.reduce((sum,item:any)=>sum+Number(item.quantity||0),0)); })
      .catch(error => { if (active) { setServerCartCount(0); toast(error instanceof Error ? error.message : 'Не удалось загрузить корзину'); } })
      .finally(() => { if (active) setServerCartLoading(false); });
    return () => { active = false; };
  }, [page, authToken]);

  useEffect(() => {
    if (page !== 'order-detail' || !activeOrderId || !authToken) return;
    let active = true;
    let attempts = 0;
    let timer: number | undefined;
    const loadOrder = async () => {
      try {
        const result = await apiRequest<{order:Record<string,unknown>;items:Array<Record<string,unknown>>;history:Array<Record<string,unknown>>}>('/account/orders/' + encodeURIComponent(activeOrderId));
        if (!active) return;
        setOrderDetails(result);
        setOrderLoading(false);
        if (result.order.payment_status !== 'pending') {
          setPaymentReturn(false);
          if (timer) window.clearInterval(timer);
        }
      } catch (error) {
        if (!active) return;
        setOrderLoading(false);
        if (attempts === 0) toast(error instanceof Error ? error.message : 'Не удалось загрузить заказ');
      }
    };
    setOrderLoading(true);
    void loadOrder();
    if (paymentReturn) {
      timer = window.setInterval(() => {
        attempts += 1;
        if (attempts >= 24) { if (timer) window.clearInterval(timer); return; }
        void loadOrder();
      }, 5000);
    }
    return () => { active = false; if (timer) window.clearInterval(timer); };
  }, [page, activeOrderId, authToken, paymentReturn]);

  useEffect(() => {
    const nextUrl = routeForPage(page, category, brand, selectedProduct.id, accountTab, query, activeOrderId, paymentReturn);
    const currentUrl = window.location.pathname + window.location.search;
    if (currentUrl !== nextUrl) {
      const nextPath = nextUrl.split('?')[0];
      if (window.location.pathname === nextPath) window.history.replaceState({ page }, '', nextUrl);
      else window.history.pushState({ page }, '', nextUrl);
    }
  }, [page, category, brand, selectedProduct.id, accountTab, query, activeOrderId, paymentReturn]);

  useEffect(() => {
    const pageTitles: Record<Page, string> = {
      home: 'Запчасти и комплектующие для ноутбуков — Бинот', catalog: 'Каталог запчастей — Бинот',
      products: category + ' ' + brand + ' — Бинот', product: selectedProduct.title + ' — Бинот',
      cart: 'Корзина — Бинот', checkout: 'Оформление заказа — Бинот', 'order-success': 'Заказ принят — Бинот', 'order-detail': 'Заказ — Бинот',
      auth: 'Вход в аккаунт — Бинот', login: 'Вход в аккаунт — Бинот', 'login-email': 'Вход по электронной почте — Бинот',
      'login-code': 'Подтверждение входа — Бинот', register: 'Регистрация — Бинот', 'recover-password': 'Восстановление пароля — Бинот',
      favorites: 'Избранное — Бинот', compare: 'Сравнение товаров — Бинот', account: 'Личный кабинет — Бинот',
      search: 'Поиск товаров — Бинот', contacts: 'Контакты — Бинот', warranty: 'Возврат и гарантия — Бинот',
      privacy: 'Политика конфиденциальности — Бинот', admin: 'Административная панель — Бинот',
      'admin-preview': 'Демо админ-панели — Бинот', 'not-found': 'Страница не найдена — Бинот',
    };
    const descriptions: Partial<Record<Page, string>> = {
      home: 'Каталог запчастей и комплектующих для ноутбуков: аккумуляторы, клавиатуры, системы охлаждения и другие детали.',
      catalog: 'Каталог запчастей и комплектующих для ноутбуков. Выберите категорию и производителя.',
      products: 'Подборка ' + category + ' бренда ' + brand + '. Характеристики и цены товаров.',
      product: selectedProduct.title + '. Характеристики, артикул и цена.',
      search: 'Поиск запчастей и комплектующих для ноутбуков.',
      contacts: 'Контактная информация и способы связи с магазином Бинот.',
      warranty: 'Информация о возврате товаров и гарантийных условиях.',
      privacy: 'Информация об обработке персональных данных.',
    };
    const noIndex = ['cart','checkout','order-success','auth','login','login-email','login-code','register','recover-password','favorites','compare','account','admin','admin-preview','not-found','search'].includes(page);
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
      canonical.href = window.location.origin + window.location.pathname + window.location.search;
    } else if (canonical) canonical.remove();
  }, [page, category, brand, selectedProduct.id, query]);

  useEffect(() => {
    const syncFromHistory = () => {
      const url = new URL(window.location.href);
      const nextPage = pageFromPath(url.pathname);
      setPageState(nextPage);
      const nextCategory = url.searchParams.get('category');
      const nextBrand = url.searchParams.get('brand');
      if (nextCategory) setCategory(nextCategory);
      if (nextBrand) setBrand(nextBrand);
      if (url.pathname === '/search') setQuery(url.searchParams.get('q') || '');
      const nextTab = url.searchParams.get('tab') as AccountTab | null;
      if (nextTab && accountTabs.includes(nextTab)) setAccountTab(nextTab);
      const orderIdFromPath = url.pathname.match(/^\/account\/orders\/([^/]+)$/)?.[1] || '';
      setActiveOrderId(orderIdFromPath);
      setPaymentReturn(url.searchParams.get('payment') === 'return');
      const productId = url.pathname.match(/^\/product\/([^/]+)$/)?.[1] || '';
      const product = catalogProducts.find(item => String(item.id) === productId);
      if (product) {
        setSelectedProduct(product);
        setCategory(product.category);
        setBrand(product.brand);
      }
    };
    window.addEventListener('popstate', syncFromHistory);
    return () => window.removeEventListener('popstate', syncFromHistory);
  }, [catalogProducts]);
  useEffect(() => {
    try { window.localStorage.setItem('binote-favorites-v1', JSON.stringify(favorites)); } catch { /* Storage is optional. */ }
  }, [favorites]);
  useEffect(() => {
    try { window.localStorage.setItem('binote-compare-v1', JSON.stringify(compare)); } catch { /* Storage is optional. */ }
  }, [compare]);

  const visibleProducts = useMemo(() => {
    let list = catalogProducts.filter(item =>
      (page === 'search' || (item.category === category && item.brand === brand)) &&
      (item.title + ' ' + item.article + ' ' + item.brand + ' ' + item.category).toLowerCase().includes(query.trim().toLowerCase())
    );
    if (capacityFilter === 'До 3000 mAh') list = list.filter(item => Number.parseInt(item.capacity, 10) < 3000);
    if (capacityFilter === '3000–4000 mAh') list = list.filter(item => Number.parseInt(item.capacity, 10) >= 3000 && Number.parseInt(item.capacity, 10) <= 4000);
    if (capacityFilter === 'От 4000 mAh') list = list.filter(item => Number.parseInt(item.capacity, 10) > 4000);
    if (voltageFilter !== 'Любое напряжение') list = list.filter(item => item.voltage === voltageFilter);
    if (sort === 'price') list = [...list].sort((a, b) => a.price - b.price);
    if (sort === 'alphabet') list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    return list;
  }, [page, category, brand, query, sort, capacityFilter, voltageFilter]);

  const categoryBrands = useMemo(() => {
    const brands = Array.from(new Set(catalogProducts.filter(item => item.category === category).map(item => item.brand)));
    if (category === 'Аккумуляторы') {
      const order = ['Acer', 'Apple', 'Dell', 'Honor', 'Lenovo', 'Toshiba', 'Panasonic', 'Sony', 'MSI', 'DNS', 'Samsung', 'LG', 'Xiaomi', 'Fujitsu Siemens', 'Clevo'];
      return brands.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    }
    return brands.sort((a, b) => a.localeCompare(b, 'ru'));
  }, [category, catalogProducts]);

  const comparedProducts = compare.map(id => catalogProducts.find(item => String(item.id) === String(id))).filter((item): item is CatalogProduct => Boolean(item));
  const comparisonRows = Array.from(new Set(comparedProducts.flatMap(item => item.specs.map(spec => spec.label).filter(label => label !== 'Артикул'))));
  const comparisonRowsWithPrice = ['Цена', ...comparisonRows];
  const comparisonRowsData = comparisonRowsWithPrice.map(label => ({ label }));
  const cartTotal = serverCartLines.reduce((sum,item) => sum + Number(item.price_kopecks || 0) * Number(item.quantity || 0) / 100, 0);
  const formatPrice = (value: number) => value.toLocaleString('ru-RU').replace(/\u00a0/g, '') + '₽';

  function toast(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2300);
  }

  function saveCookieChoice(choice: 'necessary' | 'all') {
    try { window.localStorage.setItem('binote-cookie-choice', choice); }
    catch { /* The preference remains session-only when storage is disabled. */ }
    setShowCookieConsent(false);
  }

  function openCategory(name: string) {
    setCategory(name);
    setBrand(catalogProducts.find(item => item.category === name)?.brand || '');
    setPage('catalog');
  }

  function openProducts(nextBrand: string) {
    setBrand(nextBrand);
    setPage('products');
  }

  async function addToCart(productId: string | number) {
    if (!authToken || !signedIn) { setPage('auth'); toast('Войдите в аккаунт, чтобы добавить товар в корзину'); return; }
    if (cartBusy) return;
    const targetProduct=catalogProducts.find(item=>String(item.id)===String(productId));
    if(!targetProduct)return;
    if(String(selectedProduct.id)!==String(productId)){await chooseProduct(productId);toast('Проверьте характеристики и выберите вариант товара.');return;}
    if (productVariants.length > 0 && !selectedVariantId) { toast('Сначала выберите вариант товара'); return; }
    const chosenVariant=productVariants.find(variant=>String(variant.id)===selectedVariantId);
    const stock=productVariants.length>0?Number(chosenVariant?.available_quantity||0):Number(targetProduct.availableQuantity||0);
    if(stock<1){toast('Товара сейчас нет в наличии');return;}
    setCartBusy(true);
    try {
      const result = await apiRequest<{items:Array<Record<string,any>>}>('/cart/items',{method:'POST',body:JSON.stringify({productId:String(productId),variantId:selectedVariantId || undefined,quantity:1})});
      setServerCartLines(result.items);
      setCart(result.items.flatMap(item => Array.from({length:Number(item.quantity)||0},()=>String(item.product_id))));
      toast('Товар добавлен в корзину');
    } catch(error) { toast(error instanceof Error ? error.message : 'Не удалось добавить товар'); }
    finally {setCartBusy(false);}
  }

  function toggleFavorite(id: string | number) {
    setFavorites(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function toggleCompare(id: string | number) {
    setCompare(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  async function chooseProduct(id: string | number) {
    const item = catalogProducts.find(product => String(product.id) === String(id));
    if (!item) return;
    setSelectedProduct(item);
    setSelectedVariantId('');
    setProductVariants([]);
    setPage('product');
    try {
      const detail = await apiRequest<{product:Record<string,any>;attributes:Array<Record<string,any>>;variants:Array<Record<string,any>>;availableQuantity:number}>('/products/'+encodeURIComponent(String(id)));
      setProductVariants(detail.variants || []);
      const specs=[{label:'Артикул',value:String(detail.product.sku || item.article)},...(detail.attributes||[]).map(attr=>({label:String(attr.name),value:String(attr.value)+(attr.unit?' '+attr.unit:'')}))];
      setSelectedProduct({...item,specs,price:Number(detail.product.price_kopecks || item.price*100)/100,article:String(detail.product.sku || item.article),availableQuantity:Number(detail.availableQuantity||0)});
    } catch(error) { toast(error instanceof Error ? error.message : 'Не удалось загрузить характеристики товара'); }
  }

  async function finishSignIn() {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const result = await apiRequest<{user:{id:string;email:string;fullName:string};accessToken:string}>('/auth/login', {
        method:'POST', body:JSON.stringify({email:authLogin.trim(),password:authPassword})
      });
      setAccessToken(result.accessToken);
      setAuthToken(result.accessToken);
      setSignedIn(true);
      const names = result.user.fullName.trim().split(/\\s+/);
      setProfileData(current => ({...current,firstName:names[0] || '',lastName:names.slice(1).join(' '),email:result.user.email || ''}));
      setCheckoutData(current => ({...current,fullName:result.user.fullName,email:result.user.email || ''}));
      setAccountTab('overview');
      setPage('account');
      toast('Вы вошли в аккаунт');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Не удалось войти');
    } finally { setAuthBusy(false); }
  }

  async function registerAccount() {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const result = await apiRequest<{user:{id:string;email:string;fullName:string};accessToken:string}>('/auth/register', {
        method:'POST', body:JSON.stringify({email:checkoutData.email.trim(),password:authPassword,fullName:authName.trim()})
      });
      setAccessToken(result.accessToken);
      setAuthToken(result.accessToken);
      setSignedIn(true);
      const names = result.user.fullName.trim().split(/\\s+/);
      setProfileData(current => ({...current,firstName:names[0] || '',lastName:names.slice(1).join(' '),email:result.user.email || ''}));
      setAccountTab('overview');
      setPage('account');
      toast('Аккаунт создан');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Не удалось зарегистрироваться');
    } finally { setAuthBusy(false); }
  }

  async function startOrderPayment(orderId: string) {
    if (!orderId) return;
    try {
      const result = await apiRequest<{confirmationUrl:string}>('/orders/' + encodeURIComponent(orderId) + '/payment', {method:'POST'});
      if (!result.confirmationUrl || !result.confirmationUrl.startsWith('https://')) throw new Error('Платёжная ссылка недоступна');
      window.location.assign(result.confirmationUrl);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Не удалось создать платёж');
    }
  }

  async function logout() {
    try { await apiRequest('/auth/logout', {method:'POST'}); } catch { /* Local logout still completes. */ }
    clearAccessToken();
    setAuthToken(null);
    setSignedIn(false);
    setPage('home');
  }

  function goToAccount(tab: AccountTab) {
    setAccountTab(tab);
    setPage('account');
  }

  const totalUnits = serverCartLines.reduce((sum,item)=>sum+Number(item.quantity||0),0);

  if (page === 'not-found') return <main className="not-found-screen">
    <img className="not-found-figma-art" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-3.png" alt="" aria-hidden="true" />
    <h1>Страница не найдена</h1>
    <button className="action-button dark-button not-found-home" onClick={() => { window.history.replaceState({}, '', '/'); setPage('home'); }}><Icon name="cart" />Вернуться на главную</button>
  </main>;
  if (page === 'admin-preview') return <AdminPanel onExit={() => setPage('home')} previewMode accessToken={authToken} />;
  if (page === 'admin') return <AdminPanel onExit={() => setPage(authToken ? 'home' : 'login')} accessToken={authToken} />;

  const accountEntryPage = ['auth', 'login', 'login-email', 'login-code', 'register', 'recover-password'].includes(page);

  return (
    <div className="app-shell">
      {!accountEntryPage && <header className="site-header">
        <button className="wordmark" onClick={() => setPage('home')} aria-label="На главную">бинот</button>
        <button className="mobile-account-button" type="button" aria-label={signedIn ? 'Личный кабинет' : 'Войти в аккаунт'} title={signedIn ? 'Личный кабинет' : 'Войти'} onClick={() => signedIn ? goToAccount('overview') : setPage('auth')}><Icon name="user" /></button>
        <button className="mobile-menu-button" type="button" aria-label="Открыть меню" aria-expanded={siteMenuOpen} onClick={() => setSiteMenuOpen(true)}><Icon name="menu" /></button>
        <div className="header-controls">
          <label className="search-field">
            <Icon name="search" />
            <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setPage('search'); }} placeholder="Поиск" aria-label="Поиск товаров" />
          </label>
          <div className="header-pill city-pill" aria-label="Город доставки: Москва"><Icon name="pin" /><span>Москва</span></div>
          <button className="header-icon" aria-label="Контакты" title="Контакты" onClick={() => setPage('contacts')}><Icon name="phone" /></button>
          <button className={'header-icon ' + (compare.length ? 'is-active' : '')} aria-label="Сравнение" onClick={() => setPage('compare')}><Icon name="compare" /></button>
          <button className={'header-icon ' + (favorites.length ? 'is-active' : '')} aria-label="Избранное" onClick={() => signedIn ? goToAccount('favorites') : setPage('favorites')}><Icon name="heart" /></button>
          <button className="header-icon" aria-label="Административная панель" title="Административная панель" onClick={() => setPage('admin')}><Icon name="settings" /></button>
          <button className="header-pill login-pill" onClick={() => signedIn ? goToAccount('overview') : setPage('auth')}><Icon name="user" /><span>{signedIn ? 'Иван' : 'Войти'}</span></button>
        </div>
      </header>}
      {accountEntryPage && <header className="auth-header"><button onClick={() => setPage('home')}>бинот аккаунт</button></header>}

      <main>
        {page === 'home' && (
          <section className="home-screen">
            <h1 className="visually-hidden">Запчасти и комплектующие для ноутбуков</h1>
            <div className="category-grid" aria-label="Категории товаров">
              {categories.map(item => (
                <button className={'category-card ' + item.tone} key={item.key} onClick={() => openCategory(item.title)}>
                  <span className="category-title">{item.title}</span>
                  <div className="category-art"><img src={homeCategoryAssets[item.key]} alt="" draggable={false} /></div>
                </button>
              ))}
            </div>
            <div className="bottom-actions">
              <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
              <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина{totalUnits > 0 && <b className="counter">{totalUnits}</b>}</button>
            </div>
          </section>
        )}

        {page === 'catalog' && (
          <section className="catalog-screen">
            <h1 className="visually-hidden">Каталог запчастей — {category}</h1>
            <div className="catalog-columns">
              <nav className="catalog-sidebar" aria-label="Категории каталога">
                {serverCategories.filter(item => !item.parent_id).map(item => (
                  <button key={item.id} className={category === item.name ? 'selected' : ''} onClick={() => { setCategory(item.name); setBrand(catalogProducts.find(product => product.category === item.name)?.brand || ''); }}>{item.name}</button>
                ))}
              </nav>
              <div className="catalog-brands">
                {catalogLoading && <p className="catalog-loading">Загружаем каталог…</p>}
                {catalogError && <p className="catalog-error">{catalogError}</p>}
                {!catalogLoading && !catalogError && catalogProducts.length===0 && <p className="catalog-error">Каталог пока пуст. Товары появятся после добавления в административной панели.</p>}
                <div className="brand-list">
                  {categoryBrands.map(item => (
                    <button key={item} onClick={() => openProducts(item)}>{category} {item}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="catalog-bottom">
              <button className="action-button blue-button" onClick={() => setPage('home')}><Icon name="close" />Закрыть каталог</button>
              <div className="catalog-sort">
                <span>Сортировка</span>
                <button className={sort === 'alphabet' ? 'sort-chip active' : 'sort-chip'} onClick={() => setSort('alphabet')}><Icon name="sort-alphabet" />По алфавиту</button>
                <button className={sort === 'popular' ? 'sort-chip active' : 'sort-chip'} onClick={() => setSort('popular')}><Icon name="sort-popular" />По популярности</button>
              </div>
            </div>
          </section>
        )}

        {page === 'products' && (
          <section className="products-screen">
            <h1 className="listing-title">{category} {brand}</h1>
            <div className="listing-grid">
              {visibleProducts.length === 0 && <p className="empty-cart">По выбранным параметрам товары не найдены.</p>}
              {visibleProducts.map(item => (
                <article className="listing-card" key={item.id}>
                  <button className="listing-main" onClick={() => chooseProduct(item.id)}>
                    <div className="listing-image"><ProductArt product={item} /></div>
                    <strong className="listing-price">{formatPrice(item.price)}</strong>
                    <span className="listing-stock">{Number(item.availableQuantity||0)>0?'В наличии':'Нет в наличии'}</span>
                    <span className="listing-name">{item.title}</span>
                  </button>
                  <div className="listing-controls">
                    <button aria-label="В избранное" className={favorites.includes(item.id) ? 'active' : ''} onClick={() => toggleFavorite(item.id)}><Icon name="heart" /></button>
                    <button aria-label="Сравнить" className={compare.includes(item.id) ? 'active' : ''} onClick={() => toggleCompare(item.id)}><Icon name="compare" /></button>
                  </div>
                </article>
              ))}
            </div>
            <div className="products-bottom">
              <div className="bottom-actions inline-actions">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина{totalUnits > 0 && <b className="counter">{totalUnits}</b>}</button>
              </div>
              <div className="filter-actions">
                <button className="filter-chip" onClick={() => setShowFilters(!showFilters)}><Icon name="battery" />Ёмкость</button>
                <button className="filter-chip" onClick={() => setShowFilters(!showFilters)}><Icon name="voltage" />Выходное напряжение</button>
              </div>
              <button className="mobile-filter-trigger" onClick={() => setShowFilters(!showFilters)}><Icon name="filter" />Фильтры</button>
            </div>
            {showFilters && (
              <div className="filter-popover">
                <button className="popover-close" onClick={() => setShowFilters(false)} aria-label="Закрыть"><Icon name="close" /></button>
                <label>Ёмкость<select value={capacityFilter} onChange={event => setCapacityFilter(event.target.value)}><option>Любая ёмкость</option><option>До 3000 mAh</option><option>3000–4000 mAh</option><option>От 4000 mAh</option></select></label>
                <label>Напряжение<select value={voltageFilter} onChange={event => setVoltageFilter(event.target.value)}><option>Любое напряжение</option><option>10.8 V</option><option>11.1 V</option><option>15.4 V</option></select></label>
                <button className="action-button blue-button" onClick={() => setShowFilters(false)}>Применить</button>
              </div>
            )}
          </section>
        )}

        {page === 'product' && (
          <section className="detail-screen">
            <div className="detail-image"><ProductArt product={selectedProduct} /></div>
            <div className="detail-content">
              <h1>{selectedProduct.title}</h1>
              <div className="spec-list">
                {selectedProduct.specs.map(spec => <div key={spec.label}><span>{spec.label}</span><b>{spec.value}</b></div>)}
              </div>
              <strong className="detail-price">{formatPrice(selectedVariantId ? Number(productVariants.find(v=>String(v.id)===selectedVariantId)?.price_kopecks||selectedProduct.price*100)/100 : selectedProduct.price)}</strong>
              <p className="product-stock-status">{productVariants.length>0?(selectedVariantId?(Number(productVariants.find(v=>String(v.id)===selectedVariantId)?.available_quantity||0)>0?'В наличии: '+String(productVariants.find(v=>String(v.id)===selectedVariantId)?.available_quantity)+' шт.':'Нет в наличии'):'Выберите вариант для проверки остатка'):(Number(selectedProduct.availableQuantity||0)>0?'В наличии: '+selectedProduct.availableQuantity+' шт.':'Нет в наличии')}</p>
              {productVariants.length > 0 && <label className="product-variant-select">Вариант товара<select value={selectedVariantId} onChange={event=>setSelectedVariantId(event.target.value)}><option value="">Выберите вариант</option>{productVariants.map(variant=><option key={String(variant.id)} value={String(variant.id)}>{String(variant.name || variant.sku)} — {formatPrice(Number(variant.price_kopecks||0)/100)} · остаток {Number(variant.available_quantity||0)}</option>)}</select></label>}
              {productVariants.length > 0 && <label className="product-variant-select">Вариант товара
                <select value={selectedVariantId} onChange={event=>setSelectedVariantId(event.target.value)}>
                  <option value="">Выберите вариант</option>
                  {productVariants.map(variant=><option key={String(variant.id)} value={String(variant.id)}>{String(variant.name || variant.sku)} — {formatPrice(Number(variant.price_kopecks||0)/100)} · остаток {Number(variant.available_quantity||0)}</option>)}
                </select>
              </label>}

            </div>
            <div className="detail-bottom">
              <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
              <div className="detail-actions">
                <button className="action-button outline-button" onClick={() => openProducts(selectedProduct.brand)}><Icon name="external" />Перейти к бренду {selectedProduct.brand}</button>
                <button className={'round-action ' + (compare.includes(selectedProduct.id) ? 'active' : '')} aria-label="Сравнить" onClick={() => toggleCompare(selectedProduct.id)}><Icon name="compare" /></button>
                <button className={'round-action ' + (favorites.includes(selectedProduct.id) ? 'active' : '')} aria-label="В избранное" onClick={() => toggleFavorite(selectedProduct.id)}><Icon name="heart" /></button>
                <button className="action-button dark-button" disabled={cartBusy || (productVariants.length>0 && !selectedVariantId)} onClick={() => void addToCart(selectedProduct.id)}><Icon name="cart" />{cartBusy ? 'Добавляем…' : 'Добавить в корзину'}</button>
              </div>
            </div>
          </section>
        )}

        {page === 'cart' && (
          cart.length === 0 ? (
            <section className="cart-empty-screen">
              <h1>Корзина</h1>
              <div className="cart-empty-art">
                <img src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций.png" alt="" aria-hidden="true" />
              </div>
              <h2>Упс, тут пусто</h2>
              <button className="action-button blue-button cart-empty-catalog" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
            </section>
          ) : (
            <section className="cart-screen">
              <h1>Корзина</h1>
              <div className="cart-layout">
                <div className="cart-products">
                  {serverCartLines.map((line, index) => {
                    const item = catalogProducts.find(product => String(product.id) === String(line.product_id)) || {id:String(line.product_id),title:String(line.product_name || 'Товар'),brand:'',category:'',price:Number(line.price_kopecks || 0)/100,article:String(line.sku || ''),capacity:'—',voltage:'—',art:'cases',specs:[]};
                    return (
                      <article className="cart-product" key={String(line.cart_line_id || index)}>
                        <button className="cart-product-main" onClick={() => void chooseProduct(String(line.product_id))} aria-label={'Открыть товар: ' + item.title}>
                          <div className="cart-product-image"><ProductArt product={item} compact /></div>
                          <div className="cart-product-info"><strong>{item.title}</strong><small>{line.sku || item.article} · {line.quantity} шт.</small><b>{formatPrice(Number(line.price_kopecks || 0)/100)}</b></div>
                        </button>
                        <button className="remove-button" aria-label="Удалить товар" disabled={cartBusy} onClick={async () => {
                          setCartBusy(true);
                          try { const result=await apiRequest<{items:Array<Record<string,any>>}>('/cart/items/'+encodeURIComponent(String(line.cart_line_id)),{method:'DELETE'}); setServerCartLines(result.items); setCart(result.items.flatMap(row=>Array.from({length:Number(row.quantity)||0},()=>String(row.product_id)))); }
                          catch(error){toast(error instanceof Error?error.message:'Не удалось удалить товар');}
                          finally{setCartBusy(false);}
                        }}><Icon name="close" /></button>
                      </article>
                    );
                  })}
                </div>
                <aside className="cart-summary">
                  <div className="summary-head"><h2>Ваша корзина</h2><span>{cart.length} {cart.length === 1 ? 'товар' : 'товаров'} · {formatPrice(cartTotal)}</span></div>
                  <div className="summary-row"><span>Товары ({cart.length})</span><b>{formatPrice(cartTotal)}</b></div>
                  <div className="summary-row"><span>Скидка</span><b>0₽</b></div>
                  <div className="summary-total"><span>Итого</span><b>{formatPrice(cartTotal)}</b></div>
                  <h3>Способ доставки</h3>
                  <button className={'delivery-option ' + (delivery === 'pickup' ? 'chosen' : '')} onClick={() => setDelivery('pickup')}>
                    <strong>Самовывоз</strong>
                    <span>г. Москва, Пятницкое шоссе, д.18, пав.525, 2-й этаж, линия "Ж".</span>
                    <small>Бесплатно <em>с 10:00 до 18:00</em></small>
                  </button>
                  <button type="button" className={'delivery-option unavailable ' + (delivery === 'courier' ? 'chosen' : '')} disabled aria-disabled="true">
                    <strong>Доставка и ПВЗ</strong><span>Временно недоступно</span>
                  </button>
                  <div className="checkout-actions">
                    <button className="promo-button" onClick={() => toast('Поле промокода появится после подключения оформления')}>Промокод</button>
                    <button className="action-button dark-button" disabled={!cart.length} onClick={() => { if (!signedIn) { setPage('auth'); toast('Войдите в аккаунт для оформления заказа'); } else setPage('checkout'); }}><Icon name="external" />Оформить заказ</button>
                  </div>
                </aside>
              </div>
              <div className="cart-bottom">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="clear-button" onClick={() => setCart([])}><Icon name="trash" />Очистить</button>
              </div>
            </section>
          )
        )}

        {page === 'checkout' && (
          <section className="checkout-screen">
            <h1>Оформление заказа</h1>
            {cart.length === 0 ? (
              <div className="checkout-empty">
                <p>В корзине пока нет товаров.</p>
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
              </div>
            ) : (
              <form className="checkout-layout" onSubmit={async (event) => {
                event.preventDefault();
                if (!signedIn || !authToken) { setPage('auth'); toast('Войдите в аккаунт для оформления заказа'); return; }
                if (checkoutBusy) return;
                if (serverCartLoading || serverCartCount === null) { toast('Загружаем корзину…'); return; }
                if (serverCartCount === 0) { toast('Корзина магазина пока пуста. Каталог и складские остатки ещё не загружены на сервер.'); return; }
                setCheckoutBusy(true);
                try {
                  const checkoutBody = {deliveryMethod:'pickup',phone:checkoutData.phone,comment:checkoutData.comment};
                  await apiRequest('/checkout/quote', {method:'POST',body:JSON.stringify(checkoutBody)});
                  const order = await apiRequest<{orderId:string;orderNumber:string}>('/checkout/orders', {
                    method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify(checkoutBody)
                  });
                  setActiveOrderId(order.orderId);
                  setOrderNumber(order.orderNumber);
                  setCart([]);
                  setOrderDetails(null);
                  setPaymentReturn(false);
                  setPage('order-detail');
                  await startOrderPayment(order.orderId);
                } catch (error) {
                  const apiError = error as Error & {code?:string};
                  toast(apiError.code === 'CART_EMPTY'
                    ? 'Серверная корзина пока пуста: каталог и складские остатки ещё не загружены в базу магазина.'
                    : (apiError.message || 'Не удалось оформить заказ'));
                } finally { setCheckoutBusy(false); }
              }}>
                <div className="checkout-fields">
                  <label>ФИО
                    <input required autoComplete="name" value={checkoutData.fullName} onChange={event => setCheckoutData(current => ({ ...current, fullName: event.target.value }))} />
                  </label>
                  <label>E-mail
                    <input required type="email" autoComplete="email" value={checkoutData.email} onChange={event => setCheckoutData(current => ({ ...current, email: event.target.value }))} />
                  </label>
                  <label>Телефон
                    <input required type="tel" autoComplete="tel" value={checkoutData.phone} onChange={event => setCheckoutData(current => ({ ...current, phone: event.target.value }))} />
                  </label>
                  <label className="disabled-field">Адрес доставки
                    <input disabled placeholder="Недоступно для вашего заказа" />
                  </label>
                  <label>Комментарий к заказу
                    <textarea rows={2} value={checkoutData.comment} onChange={event => setCheckoutData(current => ({ ...current, comment: event.target.value }))} />
                  </label>
                </div>
                <aside className="checkout-summary">
                  <h2>Способ оплаты</h2>
                  <div className="payment-options">
                    <div className="payment-option chosen" aria-label="Онлайн-оплата через ЮKassa">
                      <strong>Онлайн-оплата через ЮKassa</strong>
                      <span>Банковская карта и СБП — доступные способы будут показаны на защищённой странице оплаты.</span>
                    </div>
                  </div>
                  {serverCartCount === 0 && <p className="checkout-backend-notice">Добавьте товар в корзину, чтобы перейти к оформлению заказа.</p>}
                  <h2 className="checkout-products-title">Товары:</h2>
                  <div className="checkout-products">
                    {serverCartLines.map((line,index) => {
                      const item=catalogProducts.find(product=>String(product.id)===String(line.product_id)) || {id:String(line.product_id),title:String(line.product_name||'Товар'),brand:'',category:'',price:Number(line.price_kopecks||0)/100,article:String(line.sku||''),capacity:'—',voltage:'—',art:'cases',specs:[]};
                      return <div className="checkout-product" key={String(line.cart_line_id||index)}>
                        <div className="checkout-product-art"><ProductArt product={item} compact /></div>
                        <div><strong>{formatPrice(Number(line.price_kopecks||0)*Number(line.quantity||0)/100)}</strong><span>{item.title} · {line.quantity} шт.</span></div>
                      </div>;
                    })}
                  </div>
                  <div className="checkout-total"><span>Итого</span><strong>{formatPrice(cartTotal)}</strong></div>
                  <div className="checkout-buttons">
                    <button type="button" className="action-button cancel-button" onClick={() => setPage('cart')}><Icon name="close" />Отмена</button>
                    <button type="submit" disabled={checkoutBusy || serverCartLoading || serverCartCount === 0 || serverCartCount === null} className="action-button dark-button"><Icon name="external" />{checkoutBusy ? "Оформляем…" : "Перейти к оплате"}</button>
                  </div>
                </aside>
              </form>
            )}
          </section>
        )}

        {page === 'order-success' && (
          <section className="simple-screen">
            <div className="simple-card success-card">
              <div className="success-mark"><Icon name="check" /></div>
              <p className="eyebrow">ЗАКАЗ СОЗДАН</p>
              <h1>Заказ оформлен</h1>
              <p>Номер заказа: <strong>№ {orderNumber}</strong></p>
              <button className="action-button blue-button" onClick={() => setPage('order-detail')}>Перейти к оплате</button>
            </div>
          </section>
        )}

        {page === 'order-detail' && (
          <section className="order-detail-screen">
            <div className="order-detail-heading">
              <div><p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p><h1>Заказ {orderDetails?.order?.order_number ? '№ ' + String(orderDetails.order.order_number) : orderNumber ? '№ ' + orderNumber : ''}</h1></div>
              <button className="account-auth-back" onClick={() => setPage('account')}>В личный кабинет</button>
            </div>
            {orderLoading && !orderDetails && <p className="order-detail-state">Загружаем данные заказа…</p>}
            {!orderLoading && !orderDetails && <div className="order-detail-state"><p>Не удалось загрузить заказ. Проверьте авторизацию.</p><button className="action-button blue-button" onClick={() => {setOrderLoading(true);void apiRequest('/account/orders/'+encodeURIComponent(activeOrderId)).then((result:any)=>setOrderDetails(result)).catch((error:Error)=>toast(error.message)).finally(()=>setOrderLoading(false));}}>Повторить</button></div>}
            {orderDetails && <>
              <div className="order-detail-status"><span>Статус заказа</span><strong>{String(orderDetails.order.status)}</strong><span>Оплата</span><strong>{String(orderDetails.order.payment_status)}</strong></div>
              <div className="order-detail-content">
                <div className="order-detail-items">
                  <h2>Состав заказа</h2>
                  {orderDetails.items.map((item,index)=><article className="order-detail-item" key={String(item.id || index)}><div><b>{String(item.name_snapshot || 'Товар')}</b><small>Артикул: {String(item.sku_snapshot || '—')} · {String(item.quantity)} шт.</small></div><strong>{formatPrice(Number(item.line_total_kopecks || 0)/100)}</strong></article>)}
                </div>
                <aside className="order-detail-total">
                  <h2>Итого</h2><strong>{formatPrice(Number(orderDetails.order.total_kopecks || 0)/100)}</strong>
                  {orderDetails.order.payment_status === 'pending' ? <><p>Заказ ожидает оплаты. После оплаты статус обновится автоматически.</p><button className="action-button dark-button" onClick={()=>void startOrderPayment(activeOrderId)}>Оплатить через ЮKassa</button></> : <p>{orderDetails.order.payment_status === 'paid' ? 'Оплата подтверждена.' : 'Текущий статус оплаты: ' + String(orderDetails.order.payment_status)}</p>}
                </aside>
              </div>
              <div className="order-detail-footer"><button className="action-button blue-button" onClick={() => setPage('account')}>Мои заказы</button><button className="action-button cancel-button" onClick={() => setPage('home')}>На главную</button></div>
            </>}
          </section>
        )}

        {page === 'auth' && (
          <section className="auth-page">
            <h1 className="visually-hidden">Вход в аккаунт</h1>
            <div className="auth-card">
              <button className="auth-choice primary-choice" onClick={() => setPage('login')}>Войти по почте и паролю</button>
              <button className="auth-choice" onClick={() => setPage('login-email')}>Войти с электронной почтой</button>
              <button className="auth-choice" onClick={() => toast('Вход через VK ID подключим после настройки OAuth на backend')}>Войти с VK ID</button>
              <button className="auth-choice" onClick={() => toast('Вход через Yandex ID подключим после настройки OAuth на backend')}>Войти с Yandex ID</button>
              <div className="auth-register"><span>Нет аккаунта?</span><button onClick={() => setPage('register')}>Зарегистрироваться</button></div>
            </div>
            <button className="auth-admin-link" onClick={() => setPage('admin')}>Для сотрудников — вход в админ-панель</button>
          </section>
        )}

        {page === 'login-email' && (
          <section className="account-auth-screen">
            <div className="account-auth-card">
              <h1>Электронная почта</h1>
              <label className="auth-field-label" htmlFor="login-email-input">Электронная почта</label>
              <input id="login-email-input" type="email" autoComplete="email" placeholder="example@mail.com" value={checkoutData.email} onChange={event => setCheckoutData(current => ({ ...current, email: event.target.value }))}/>
              <button className="account-auth-submit" onClick={()=>{if(!checkoutData.email.includes('@')){toast('Введите корректную почту');return;}setAuthLogin(checkoutData.email.trim());setPage('login');}}>Продолжить</button>
              <div className="account-auth-footer"><span>Нет аккаунта?</span><button onClick={()=>setPage('register')}>Зарегистрироваться</button></div>
              <button className="account-auth-back" onClick={()=>setPage('auth')}>Назад к способам входа</button>
            </div>
          </section>
        )}

        {page === 'register' && (
          <section className="account-auth-screen">
            <div className="account-auth-card register-auth-card">
              <h1>Регистрация</h1>
              <label>Почта
                <input id="register-email" type="email" autoComplete="email" aria-invalid={Boolean(registerErrors.email)} aria-describedby={registerErrors.email ? 'register-email-error' : undefined} value={checkoutData.email} onChange={e=>{setCheckoutData(current=>({...current,email:e.target.value}));setRegisterErrors(current=>({...current,email:undefined}));}} placeholder="example@mail.com"/>
                {registerErrors.email && <span className="field-error" id="register-email-error">{registerErrors.email}</span>}
              </label>
              <label>Пароль
                <input id="register-password" type="password" autoComplete="new-password" aria-invalid={Boolean(registerErrors.password)} aria-describedby={registerErrors.password ? 'register-password-error' : undefined} value={authPassword} onChange={e=>{setAuthPassword(e.target.value);setRegisterErrors(current=>({...current,password:undefined}));}} placeholder="Не менее 12 символов"/>
                {registerErrors.password && <span className="field-error" id="register-password-error">{registerErrors.password}</span>}
              </label>
              <label>Имя Фамилия
                <input id="register-name" autoComplete="name" aria-invalid={Boolean(registerErrors.name)} aria-describedby={registerErrors.name ? 'register-name-error' : undefined} value={authName} onChange={e=>{setAuthName(e.target.value);setRegisterErrors(current=>({...current,name:undefined}));}} placeholder="Для получения заказа"/>
                {registerErrors.name && <span className="field-error" id="register-name-error">{registerErrors.name}</span>}
              </label>
              <label className={'auth-consent' + (registerErrors.consent ? ' has-error' : '')}>
                <input type="checkbox" checked={authConsent} aria-invalid={Boolean(registerErrors.consent)} aria-describedby={registerErrors.consent ? 'register-consent-error' : undefined} onChange={e=>{setAuthConsent(e.target.checked);setRegisterErrors(current=>({...current,consent:undefined}));}}/>
                <span>Я даю отдельное согласие на обработку персональных данных (<button type="button" className="consent-link" onClick={()=>setPage('privacy')}>прочитать текст согласия</button>)</span>
              </label>
              {registerErrors.consent && <span className="field-error" id="register-consent-error">{registerErrors.consent}</span>}
              <button className="account-auth-submit" disabled={authBusy} onClick={async ()=>{
                const errors = {
                  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(checkoutData.email) ? undefined : 'Введите корректный адрес электронной почты.',
                  password: authPassword.length >= 12 ? undefined : 'Пароль должен содержать не менее 12 символов.',
                  name: authName.trim().length >= 2 ? undefined : 'Укажите имя и фамилию.',
                  consent: authConsent ? undefined : 'Необходимо подтвердить согласие на обработку данных.',
                };
                setRegisterErrors(errors);
                if (Object.values(errors).some(Boolean)) return;
                await registerAccount();
              }}>{authBusy ? 'Создаём аккаунт…' : 'Зарегистрироваться'}</button>
              <button className="account-auth-back" onClick={() => setPage('auth')}>Назад ко входу</button>
            </div>
          </section>
        )}

        {page === 'recover-password' && (
          <section className="account-auth-screen">
            <div className="account-auth-card recovery-auth-card">
              <h1>Восстановление пароля</h1>
              <p>Введите адрес электронной почты, указанный при регистрации. Инструкции для восстановления пароля появятся после подключения сервиса авторизации.</p>
              <label>Электронная почта<input type="email" placeholder="example@mail.com" value={checkoutData.email} onChange={event=>setCheckoutData(current=>({...current,email:event.target.value}))}/></label>
              <button className="account-auth-submit" onClick={()=>{if(!checkoutData.email.includes('@')){toast('Введите корректную почту');return;}toast('Функция восстановления станет доступна после подключения backend');}}>Отправить ссылку</button>
              <button className="account-auth-back" onClick={()=>setPage('login')}>Вернуться ко входу</button>
            </div>
          </section>
        )}

        {page === 'login-code' && (
          <section className="account-auth-screen">
            <div className="account-auth-card">
              <h1>Код на {checkoutData.email||'вашу почту'}</h1>
              <p>Введите четырёхзначный код из письма.</p>
              <input className="account-code-input" inputMode="numeric" maxLength={4} value={authCode} onChange={e=>setAuthCode(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0000"/>
              <button className="account-auth-submit" onClick={()=>{if(authCode.length!==4){toast('Введите код из четырёх цифр');return;}finishSignIn();}}>Войти</button>
              <button className="account-auth-back" onClick={()=>setPage('login-email')}>Изменить электронную почту</button>
            </div>
          </section>
        )}

        {page === 'login' && (
          <section className="account-auth-screen">
            <div className="account-auth-card">
              <h1>Логин и пароль</h1>
              <label>Электронная почта<input type="email" autoComplete="email" value={authLogin} onChange={e=>setAuthLogin(e.target.value)} placeholder="example@mail.com"/></label>
              <label>Пароль<input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="Пароль"/></label>
              <button className="account-auth-forgot" onClick={()=>setPage('login-email')}>Забыли пароль?</button>
              <button className="account-auth-submit" disabled={authBusy} onClick={()=>{if(!authLogin.trim()||!authPassword){toast('Введите почту и пароль');return;}void finishSignIn();}}>{authBusy ? 'Входим…' : 'Войти'}</button>
              <div className="account-auth-footer"><span>Нет аккаунта?</span><button onClick={()=>setPage('register')}>Зарегистрироваться</button></div>
              <button className="account-auth-back" onClick={()=>setPage('auth')}>Назад к способам входа</button>
            </div>
          </section>
        )}

        {page === 'favorites' && (
          favorites.length === 0 ? (
            <section className="favorites-empty-screen">
              <h1>Избранные</h1>
              <img className="favorites-empty-art" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-1.png" alt="" aria-hidden="true" />
              <h2>Упс, тут пусто</h2>
              <div className="favorites-empty-actions">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина</button>
              </div>
            </section>
          ) : (
            <section className="favorites-products-page">
              <h1>Избранные</h1>
              <div className="favorites-products-grid">
                {favorites.map(id => {
                  const item = catalogProducts.find(product => String(product.id) === String(id));
                  if (!item) return null;
                  return (
                    <button className="favorites-product-card" key={id} onClick={() => chooseProduct(id)} aria-label={`Открыть товар: ${item.title}`}>
                      <span className="favorites-product-image"><ProductArt product={item} /></span>
                      <strong className="favorites-product-price">{formatPrice(item.price)}</strong>
                      <span className="favorites-product-name">{item.title}</span>
                    </button>
                  );
                })}
              </div>
              <div className="favorites-empty-actions">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина</button>
              </div>
            </section>
          )
        )}

        {page === 'compare' && (
          compare.length === 0 ? (
            <section className="favorites-empty-screen">
              <h1>Сравнение</h1>
              <img className="favorites-empty-art" src="/assets/compare-empty.svg" alt="" aria-hidden="true" />
              <h2>Упс, тут пусто</h2>
              <div className="favorites-empty-actions">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина</button>
              </div>
            </section>
          ) : (
            <section className="comparison-page">
              <h1>Сравнение товаров</h1>
              <p className="comparison-subtitle">Сравните характеристики выбранных товаров.</p>
              <div className="comparison-content">
                <div className="comparison-toolbar">
                  <strong>В сравнении {comparedProducts.length} {comparedProducts.length === 1 ? 'товар' : comparedProducts.length >= 2 && comparedProducts.length <= 4 ? 'товара' : 'товаров'}</strong>
                  <button className="comparison-clear" onClick={() => setCompare([])}>Очистить сравнение</button>
                </div>
                <div className="comparison-scroll">
                  <div className="comparison-table" style={{width: `${300 + 24 + comparedProducts.length * 496 + Math.max(0, comparedProducts.length - 1) * 24}px`}}>
                    <div className="comparison-products-row">
                      <div className="comparison-label-spacer" />
                      {comparedProducts.map(item => (
                        <article className="comparison-product" key={item.id}>
                          <div className="comparison-product-main">
                            <div className="comparison-product-art"><ProductArt product={item} compact /></div>
                            <div className="comparison-product-description">
                              <span>{item.category.toUpperCase()} · {item.brand.toUpperCase()}</span>
                              <strong>{item.title}</strong>
                            </div>
                          </div>
                          <div className="comparison-product-actions">
                            <button className="comparison-add-cart" onClick={() => addToCart(item.id)}>В корзину</button>
                            <button className="comparison-remove" onClick={() => toggleCompare(item.id)}>Убрать</button>
                          </div>
                        </article>
                      ))}
                    </div>
                    {comparisonRowsData.map((row, index) => (
                      <div className={`comparison-data-row ${index % 2 === 0 ? 'is-gray' : ''}`} key={row.label}>
                        <strong className="comparison-row-label">{row.label}</strong>
                        {comparedProducts.map(item => (
                          <span className="comparison-cell" key={item.id}>{row.label === 'Цена' ? formatPrice(item.price) : item.specs.find(spec => spec.label === row.label)?.value || '—'}</span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="comparison-note">Перед покупкой проверьте, что характеристики выбранных товаров соответствуют требованиям вашего ноутбука.</div>
              </div>
              <div className="favorites-empty-actions">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина</button>
              </div>
            </section>
          )
        )}

        {page === 'contacts' && (
          <section className="info-page contacts-page">
            <h1>Контакты</h1>
            <div className="contacts-layout">
              <article className="info-outline-card contacts-details">
                <h2>Контактная информация</h2>
                <p>Свяжитесь с нами — поможем с выбором комплектующих и вопросами по заказу.</p>
                <div><small>Телефон</small><a href="tel:+79251859612">+7 (925) 185-96-12</a></div>
                <div><small>Электронная почта</small><a href="mailto:binote.ru@yandex.ru">binote.ru@yandex.ru</a></div>
                <div><small>Мессенджер</small><a href="https://max.ru/" target="_blank" rel="noreferrer">Мы в MAX</a></div>
                <div><small>График работы</small><b>Ежедневно, без выходных</b><span>10:00–19:00</span></div>
                <div><small>Адрес магазина</small><b>125464, г. Москва, Пятницкое шоссе, д. 18<br/>Павильон 525, 2-й этаж, линия «Ж»</b></div>
              </article>
              <div className="contacts-right">
                <article className="info-outline-card contacts-map-card">
                  <h2>Как нас найти</h2>
                  <small>Пятницкое шоссе, д. 18 · павильон 525</small>
                  <div className="schematic-map">
                    <div className="map-block map-block-a"/><div className="map-block map-block-b"/><div className="map-block map-block-c"/>
                    <div className="map-road road-horizontal"/><div className="map-road road-horizontal road-second"/>
                    <div className="map-road road-vertical"/><div className="map-road road-vertical road-second"/>
                    <div className="map-pin"><Icon name="pin"/></div><span className="map-caption">БИНОТЕ · Павильон 525</span>
                  </div>
                  <div className="map-footer"><span>Схема условная, не в масштабе.</span><button onClick={()=>toast('Ссылка на карту появится после подключения адреса магазина')}>Открыть в Яндекс Картах</button></div>
                </article>
                <article className="contact-feedback-card">
                  <div><b>Остались вопросы?</b><span>Оставьте сообщение и контактные данные — специалисты свяжутся с вами в ближайшее рабочее время.</span></div>
                  <button onClick={()=>setFeedbackOpen(true)}>Обратная связь</button>
                </article>
              </div>
            </div>
            <div className="info-page-actions"><button className="action-button blue-button" onClick={()=>setPage('catalog')}><Icon name="menu"/>Открыть каталог</button><button className="action-button dark-button" onClick={()=>setPage('cart')}><Icon name="cart"/>Корзина</button></div>
          </section>
        )}

        {page === 'warranty' && (
          <section className="info-page">
            <h1>Возврат и гарантия</h1>
            <div className="warranty-layout">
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
              <aside className="warranty-aside">
                <article className="warranty-blue-card"><h2>Как оформить возврат</h2><ol><li>Обратитесь к продавцу по телефону или e-mail.</li><li>Запросите актуальный адрес и согласуйте передачу товара.</li><li>Подготовьте товар, документы и опишите причину обращения.</li></ol><small>Перед возвратом свяжитесь с продавцом и согласуйте адрес и способ отправки. Нельзя ограничивать дистанционного покупателя только личным визитом, если это лишает его практически доступного способа возврата.</small></article>
                <article className="info-outline-card"><h2>Гарантийные сроки</h2><p>Если гарантийный срок установлен, требования по недостаткам заявляются в течение этого срока. При дистанционной продаже он обычно исчисляется со дня передачи товара покупателю.</p><p>Если гарантийный срок не установлен, требования по недостаткам в общем случае могут предъявляться в разумный срок, но в пределах двух лет со дня передачи товара, если более длительный срок не установлен законом или договором. Для проверки причины недостатка может потребоваться экспертиза.</p></article>
                <article className="info-outline-card"><h2>Контакты магазина</h2><b>+7 (925) 185-96-12</b><p>binote.ru@yandex.ru</p><p>Москва, Пятницкое шоссе, д. 18, пав. 525, 2-й этаж, линия «Ж».</p><p>Ежедневно, 10:00–19:00</p></article>
              </aside>
            </div>
            <div className="info-page-actions"><button className="action-button blue-button" onClick={()=>setPage('catalog')}><Icon name="menu"/>Открыть каталог</button><button className="action-button dark-button" onClick={()=>setPage('cart')}><Icon name="cart"/>Корзина</button></div>
          </section>
        )}

        {page === 'privacy' && (
          <section className="info-page legal-page">
            <h1>Согласие на обработку персональных данных</h1>
            <article className="info-outline-card legal-document">
              <p>Эта страница — проект текста согласия для проверки и утверждения оператором персональных данных. Согласие должно быть отдельным, конкретным, информированным, сознательным и однозначным документом, а не скрытой частью оферты или других условий.</p>
              <h2>Оператор персональных данных</h2>
              <p>До публикации здесь необходимо указать полное наименование оператора, его юридический адрес и контактные данные. Сейчас эти сведения не заполнены, поэтому текст нельзя считать готовым юридическим документом.</p>
              <h2>Какие данные могут обрабатываться</h2>
              <p>В зависимости от выбранного сценария: имя и фамилия, номер телефона, адрес электронной почты, адрес доставки, сведения о заказах и обращения в службу поддержки. Не следует собирать данные, которые не нужны для конкретной цели.</p>
              <h2>Цели обработки</h2>
              <p>Регистрация и обслуживание учётной записи, приём и выполнение заказа, доставка товара, связь по вопросам покупки и клиентская поддержка. Рекламные рассылки и маркетинговые сообщения должны иметь отдельное правовое основание и не включаться автоматически в согласие, необходимое для покупки.</p>
              <h2>Срок и отзыв согласия</h2>
              <p>В утверждённой версии необходимо определить срок обработки для каждой цели, порядок хранения и удаления данных, а также способ отзыва согласия и контакт для обращений субъекта персональных данных.</p>
              <h2>Защита данных</h2>
              <p>Оператор обязан определить правовые основания, обеспечить законность и безопасность обработки, ограничить доступ к данным и использовать их только для заявленных целей.</p>
              <p>Для вопросов по обработке персональных данных можно использовать адрес <a href="mailto:binote.ru@yandex.ru">binote.ru@yandex.ru</a>; перед публикацией необходимо подтвердить, что этот адрес назначен для таких обращений.</p>
              <div className="legal-placeholder-note">НЕ ГОТОВО К ПУБЛИКАЦИИ. Необходимо заполнить юридические реквизиты оператора, конкретные правовые основания, сроки хранения, список подрядчиков/получателей и процедуру отзыва согласия. Получение согласия должно фиксироваться отдельно от других документов.</div>
            </article>
            <div className="info-page-actions"><button className="action-button blue-button" onClick={()=>setPage('home')}>На главную</button></div>
          </section>
        )}

        {page === 'search' && (
          <section className="search-results-page">
            <div className="search-results-heading"><h1>Результаты поиска</h1><span>Найдено: {visibleProducts.length}</span></div>
            {visibleProducts.length ? <div className="search-results-grid">{visibleProducts.map(item=><article className="search-result-card" key={item.id}><button className="search-result-image" onClick={()=>chooseProduct(item.id)}><ProductArt product={item}/></button><strong>{formatPrice(item.price)}</strong><button className="search-result-title" onClick={()=>chooseProduct(item.id)}>{item.title}</button><div><button onClick={()=>addToCart(item.id)}>В корзину</button><button onClick={()=>toggleFavorite(item.id)}>В избранное</button></div></article>)}</div>
            : <div className="search-empty-state">
                <img className="search-empty-art" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-2.png" alt="" aria-hidden="true" />
                <h2>Ничего не найдено</h2>
              </div>}
            <div className="bottom-actions"><button className="action-button blue-button" onClick={()=>setPage('catalog')}><Icon name="menu"/>Открыть каталог</button><button className="action-button dark-button" onClick={()=>setPage('cart')}><Icon name="cart"/>Корзина</button></div>
          </section>
        )}

        {page === 'account' && (
          <section className="account-screen">
            <h1>Личный кабинет</h1>
            <div className="account-layout">
              <aside className="account-sidebar">
                <div className="account-user-card"><div className="account-avatar">ИИ</div><div><b>{profileData.firstName} {profileData.lastName}</b><small>{profileData.email}</small></div></div>
                {([{id:'overview',label:'Обзор'},{id:'orders',label:'Мои заказы'},{id:'profile',label:'Личные данные'},{id:'favorites',label:'Избранное'},{id:'addresses',label:'Адреса доставки'},{id:'security',label:'Безопасность'}] as {id:AccountTab;label:string}[]).map(t=><button key={t.id} className={accountTab===t.id||accountTab==='tracking'&&t.id==='orders'?'active':''} onClick={()=>setAccountTab(t.id)}>{t.label}</button>)}
                <button className="account-logout" onClick={()=>{void logout();}}>Выйти из аккаунта</button>
              </aside>
              <div className="account-main">
                {accountTab==='overview'&&<>
                  <div className="account-welcome"><b>Здравствуйте, {profileData.firstName}!</b><span>Управляйте заказами, данными профиля и сохранёнными товарами.</span></div>
                  <div className="account-stats"><div><span>Активных заказов</span><b>1</b></div><div><span>Товаров в избранном</span><b>{favorites.length}</b></div><div><span>Адресов доставки</span><b>{savedAddresses.length}</b></div></div>
                  <div className="account-orders-panel"><div className="account-panel-title"><b>Последние заказы</b><button onClick={()=>setAccountTab('orders')}>Все заказы →</button></div>{[{id:'10482',name:'Аккумулятор для Acer Aspire 5',date:'11 декабря 2026',status:'В пути',price:'5 490 ₽'},{id:'10473',name:'Материнская плата MSI B550',date:'8 декабря 2026',status:'Получен',price:'8 990 ₽'},{id:'10398',name:'Блок питания 650 W',date:'2 декабря 2026',status:'Получен',price:'3 490 ₽'}].map(o=><div className="account-order-row" key={o.id}><div><b>Заказ №{o.id}</b><small>{o.name}</small></div><span>{o.date}</span><StatusChip status={o.status}/><strong>{o.price}</strong></div>)}</div>
                </>}
                {accountTab==='orders'&&<>
                  <div className="account-welcome"><b>История заказов</b><span>Все покупки и их статусы в одном месте.</span></div>
                  {[{id:'10482',name:'Аккумулятор для Acer Aspire 5 — 1 шт.',date:'11 декабря 2026',status:'В пути',price:'5 490 ₽'},{id:'10473',name:'Материнская плата MSI B550 — 1 шт.',date:'8 декабря 2026',status:'Получен',price:'8 990 ₽'},{id:'10398',name:'Блок питания 650 W — 1 шт.',date:'2 декабря 2026',status:'Получен',price:'3 490 ₽'}].map(o=><article className="account-order-card" key={o.id}><div><b>Заказ №{o.id}</b><small>{o.date}</small></div><span>{o.name}</span><strong>{o.price}</strong><StatusChip status={o.status}/><button onClick={()=>setAccountTab('tracking')}>{o.status==='В пути'?'Отслеживать доставку →':'Подробнее →'}</button></article>)}
                </>}
                {accountTab==='tracking'&&<>
                  <div className="account-welcome tracking-banner"><b>Заказ №10482</b><span>Аккумулятор для Acer Aspire 5 · 1 шт. · 5 490 ₽</span><StatusChip status="В пути"/></div>
                  <div className="tracking-panel"><h2>Статус доставки</h2><small>Последнее обновление: 11 декабря, 16:40</small>{[{n:'✓',title:'Заказ оформлен',desc:'Продавец подтвердил заказ',date:'9 декабря, 12:24',done:true},{n:'✓',title:'Передан в доставку',desc:'Заказ отправлен со склада',date:'10 декабря, 09:15',done:true},{n:'3',title:'В пути',desc:'Посылка направляется в пункт выдачи',date:'11 декабря, 16:40',done:true},{n:'4',title:'Готов к получению',desc:'Ожидаемая дата — 14 декабря',date:'Ожидается',done:false}].map(s=><div className={'tracking-step '+(s.done?'done':'')} key={s.title}><b>{s.n}</b><div><strong>{s.title}</strong><small>{s.desc}</small></div><span>{s.date}</span></div>)}</div>
                  <div className="tracking-lower"><div><h3>Состав заказа</h3><span>Аккумулятор для Acer Aspire 5 · Артикул: AS16A5K</span><b>5 490 ₽</b></div><div><h3>Получение заказа</h3><span>Пункт выдачи · Москва, ул. Тверская, 12</span><b>Ожидаем 14 декабря</b></div></div>
                </>}
                {accountTab==='profile'&&<>
                  <div className="account-welcome"><b>Данные профиля</b><span>Укажите актуальную информацию — она будет подставляться при оформлении заказа.</span></div>
                  <div className="profile-content"><div className="account-form-card"><h3>Основная информация</h3><div className="profile-input-grid"><label>Имя<input value={profileData.firstName} onChange={e=>setProfileData({...profileData,firstName:e.target.value})}/></label><label>Фамилия<input value={profileData.lastName} onChange={e=>setProfileData({...profileData,lastName:e.target.value})}/></label><label>Логин *<input value={profileData.login} onChange={e=>setProfileData({...profileData,login:e.target.value})}/></label><label>Электронная почта *<input value={profileData.email} onChange={e=>setProfileData({...profileData,email:e.target.value})}/></label><label>Телефон<input value={profileData.phone} onChange={e=>setProfileData({...profileData,phone:e.target.value})}/></label><label>Дата рождения<input type="text" placeholder="ДД.ММ.ГГГГ" value={profileData.birthday} onChange={e=>setProfileData({...profileData,birthday:e.target.value})}/></label></div><button className="account-save-button" onClick={()=>toast('Данные профиля сохранены в демонстрационной сессии')}>Сохранить изменения</button></div><aside className="profile-help-card"><b>Ваши данные</b><p>Binote использует персональные данные для регистрации пользователя, клиентской поддержки, информирования об акциях и выполнения обязательств перед покупателем.</p><b>Обработка персональных данных</b><button onClick={()=>toast('Документ будет добавлен в разделе контента')}>Подробнее о целях и правилах обработки данных →</button></aside></div>
                </>}
                {accountTab==='favorites'&&<>
                  <div className="account-welcome"><b>Сохранённые товары</b><span>Товары, которые вы отметили в каталоге, чтобы вернуться к ним позже.</span></div>
                  {favorites.length===0?<p className="account-empty">Вы пока не добавили товары в избранное.</p>:<div className="account-favorite-grid">{favorites.map(id=>{const item=catalogProducts.find(p=>String(p.id)===String(id));if(!item)return null;return <article key={id}><div className="account-favorite-art"><ProductArt product={item} compact/></div><small>Аккумуляторы</small><b>{item.title}</b><strong>{formatPrice(item.price)}</strong><div><button onClick={()=>addToCart(id)}>В корзину</button><button onClick={()=>toggleFavorite(id)}>Убрать</button></div></article>})}</div>}
                </>}
                {accountTab==='addresses'&&<>
                  <div className="account-welcome"><b>Сохранённые адреса</b><span>Демонстрационные записи — здесь будут отображаться адреса пользователя.</span></div>
                  <div className="account-address-toolbar"><span>Выберите адрес при оформлении заказа.</span><button onClick={()=>setShowAddressForm(v=>!v)}>Добавить адрес</button></div>
                  {showAddressForm&&<div className="address-add-form"><input value={addressDraft} onChange={e=>setAddressDraft(e.target.value)} placeholder="Новый адрес доставки"/><button onClick={()=>{if(addressDraft.trim()){setSavedAddresses(old=>[...old,{id:Math.max(0,...old.map(a=>a.id))+1,title:'Новый адрес',recipient:profileData.firstName+' '+profileData.lastName,phone:profileData.phone,address:addressDraft,postal:'',primary:false}]);setAddressDraft('');setShowAddressForm(false);}}}>Сохранить адрес</button></div>}
                  {savedAddresses.map(a=><article className="account-address-card" key={a.id}><div><b>{a.title}</b>{a.primary&&<em>По умолчанию</em>}</div><button onClick={()=>setSavedAddresses(old=>old.map(x=>({...x,primary:x.id===a.id})))}>Сделать основным</button><button onClick={()=>setSavedAddresses(old=>old.filter(x=>x.id!==a.id))}>Удалить</button><p>Получатель: {a.recipient}</p><p>Телефон: {a.phone}</p><strong>{a.address}</strong><small>Индекс: {a.postal}</small></article>)}
                </>}
                {accountTab==='security'&&<>
                  <div className="account-welcome"><b>Безопасность аккаунта</b><span>Управляйте паролем, который используется для входа в Binote.</span></div>
                  <div className="profile-content"><div className="account-form-card"><h3>Изменение пароля</h3><p>Для смены пароля укажите текущий пароль и придумайте новый.</p><label>Текущий пароль<input type="password" placeholder="Введите текущий пароль"/></label><label>Новый пароль<input type="password" placeholder="Не менее 8 символов"/></label><label>Повторите новый пароль<input type="password" placeholder="Повторите новый пароль"/></label><button className="account-save-button" onClick={()=>toast('Изменение пароля подключим к backend')}>Сохранить пароль</button></div><aside className="profile-help-card"><b>Требования к паролю</b><em>От 8 символов</em><p>Используйте пароль, который не применяете на других сайтах. Не сообщайте его другим лицам.</p><b>Данные для входа</b><p>Логин: {profileData.login}<br/>E-mail: {profileData.email}</p></aside></div>
                </>}
              </div>
            </div>
          </section>
        )}


      </main>

      {showCookieConsent && (
        <div className="cookie-consent" role="dialog" aria-modal="true" aria-labelledby="cookie-title">
          <h2 className="cookie-title" id="cookie-title">Мы используем куки</h2>
          <p className="cookie-description">Мы используем обязательные cookies для работы сайта. Вы можете принять только необходимые файлы или разрешить все cookies. <button type="button" onClick={() => { setShowCookieConsent(false); setPage('privacy'); }}>Политика конфиденциальности</button></p>
          <img
            className="cookie-art"
            src="/assets/illustrations/illustrations/Иллюстрация — проверка, печенье и карта.png"
            alt=""
            aria-hidden="true"
          />
          <div className="cookie-actions">
            <button className="cookie-refuse" onClick={() => saveCookieChoice('necessary')}>Отказаться</button>
            <button className="cookie-selected" onClick={() => saveCookieChoice('necessary')}>Принять нужные</button>
            <button className="cookie-accept" onClick={() => saveCookieChoice('all')}>Принять все</button>
          </div>
        </div>
      )}

      {siteMenuOpen && (
        <div className="modal-backdrop" onClick={()=>setSiteMenuOpen(false)}>
          <div className="site-menu-modal" onClick={event=>event.stopPropagation()}>
            <button className="popover-close" onClick={()=>setSiteMenuOpen(false)} aria-label="Закрыть"><Icon name="close"/></button>
            <p className="eyebrow">НАВИГАЦИЯ</p><h2>Разделы сайта</h2>
                        <button onClick={() => { setSiteMenuOpen(false); setPage('contacts'); }}>Контакты<span>→</span></button>
            <button onClick={() => { setSiteMenuOpen(false); setPage(signedIn ? 'account' : 'auth'); }}>{signedIn ? 'Личный кабинет' : 'Войти'}<span>→</span></button>
            <button onClick={() => { setSiteMenuOpen(false); setPage('favorites'); }}>Избранное<span>→</span></button>
            <button onClick={() => { setSiteMenuOpen(false); setPage('compare'); }}>Сравнение<span>→</span></button>
            <button onClick={() => { setSiteMenuOpen(false); setPage('cart'); }}>Корзина<span>→</span></button>
            <p className="eyebrow menu-secondary-heading">ИНФОРМАЦИЯ И ПОМОЩЬ</p>
            {[{label:'Возврат и гарантия',page:'warranty' as Page},{label:'Согласие на обработку данных',page:'privacy' as Page},{label:'Восстановить пароль',page:'recover-password' as Page}].map(item=><button key={item.page} onClick={()=>{setSiteMenuOpen(false);setPage(item.page);}}>{item.label}<span>→</span></button>)}
            <button className="staff-menu-link" onClick={()=>{setSiteMenuOpen(false);setPage('admin');}}>Для сотрудников — административная панель<span>→</span></button>
            <button onClick={()=>{setSiteMenuOpen(false);setPage('admin-preview');}}>Посмотреть админ-панель (демо)</button>
            <button onClick={()=>{setSiteMenuOpen(false);setShowCookieConsent(true);}}>Настройки cookie</button>
          </div>
        </div>
      )}

      {feedbackOpen && (
        <div className="modal-backdrop" onClick={()=>setFeedbackOpen(false)}>
          <div className="feedback-modal" onClick={event=>event.stopPropagation()}>
            <button className="popover-close" onClick={()=>setFeedbackOpen(false)} aria-label="Закрыть"><Icon name="close"/></button>
            <p className="eyebrow">ОБРАТНАЯ СВЯЗЬ</p><h2>Оставить сообщение</h2>
            <label>Ваше имя<input placeholder="Имя и фамилия"/></label>
            <label>Электронная почта<input type="email" placeholder="example@mail.com"/></label>
            <label>Сообщение<textarea value={feedbackMessage} onChange={event=>setFeedbackMessage(event.target.value)} placeholder="Напишите ваш вопрос"/></label>
            <button className="action-button dark-button" onClick={()=>{if(!feedbackMessage.trim()){toast('Напишите сообщение');return;}setFeedbackOpen(false);setFeedbackMessage('');toast('Форма будет отправляться после подключения backend');}}>Отправить</button>
          </div>
        </div>
      )}

      {notice && <div className="toast" role="status" aria-live="polite">{notice}</div>}
    </div>
  );
}

export default App;