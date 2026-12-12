import { useEffect, useMemo, useState } from 'react';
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

const catalogCategories = [
  { value: 'Аккумуляторы', label: 'Аккумуляторы' },
  { value: 'Блоки питания', label: 'Блоки питания' },
  { value: 'Вентиляторы и кулеры', label: 'Вентиляторы и кулеры' },
  { value: 'Экраны и матрицы', label: 'Экраны и матрицы' },
  { value: 'Шлейфы', label: 'Шлейфы' },
  { value: 'Корпусные детали', label: 'Корпусные детали' },
  { value: 'Разъёмы питания', label: 'Разъёмы питания' },
  { value: 'Клавиатуры', label: 'Клавиатуры' },
  { value: 'Материнские платы', label: 'Материнские платы' },
];

type ProductSpec = { label: string; value: string };
type CatalogProduct = {
  id: number;
  title: string;
  brand: string;
  category: string;
  price: number;
  article: string;
  capacity: string;
  voltage: string;
  art: string;
  specs: ProductSpec[];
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

type Page = 'home' | 'catalog' | 'products' | 'product' | 'cart' | 'checkout' | 'order-success' | 'auth' | 'login' | 'login-email' | 'login-code' | 'register' | 'recover-password' | 'favorites' | 'compare' | 'account' | 'search' | 'contacts' | 'warranty' | 'privacy' | 'admin' | 'admin-preview' | 'not-found';
type AccountTab = 'overview' | 'orders' | 'tracking' | 'profile' | 'favorites' | 'addresses' | 'security';
type StoredOrder = { id: number; customer: string; email: string; phone: string; date: string; items: number; amount: string; payment: string; status: 'Новый' | 'В обработке' | 'Завершён' | 'Отменён'; comment: string; productIds: number[] };
type IconName = 'search' | 'pin' | 'phone' | 'compare' | 'heart' | 'settings' | 'user' | 'cart' | 'menu' | 'close' | 'external' | 'trash' | 'battery' | 'voltage' | 'filter' | 'sort' | 'sort-alphabet' | 'sort-popular' | 'back' | 'plus' | 'check';

const accountTabs: AccountTab[] = ['overview', 'orders', 'tracking', 'profile', 'favorites', 'addresses', 'security'];

function pageFromPath(pathname: string): Page {
  const path = pathname.replace(/\/+$/, '') || '/';
  const productMatch = path.match(/^\/product\/(\d+)$/);
  if (productMatch) return products.some(item => item.id === Number(productMatch[1])) ? 'product' : 'not-found';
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

function routeForPage(page: Page, category: string, brand: string, productId: number, accountTab: AccountTab, query: string): string {
  if (page === 'catalog') return '/catalog?category=' + encodeURIComponent(category);
  if (page === 'products') return '/products?category=' + encodeURIComponent(category) + '&brand=' + encodeURIComponent(brand);
  if (page === 'product') return '/product/' + productId;
  if (page === 'account') return '/account?tab=' + accountTab;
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

function readStoredCity(): string {
  try {
    const value = window.localStorage.getItem('binote-city');
    return value || 'Москва';
  } catch {
    return 'Москва';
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

function ProductCard({ product, onChoose, formatPrice }: {
  product: CatalogProduct;
  onChoose: (id: number) => void;
  formatPrice: (value: number) => string;
}) {
  return (
    <button className="product-card-shared" onClick={() => onChoose(product.id)} aria-label={'Открыть товар: ' + product.title}>
      <span className="product-card-image"><ProductArt product={product} /></span>
      <strong className="product-card-price">{formatPrice(product.price)}</strong>
      <span className="product-card-name">{product.title}</span>
    </button>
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
  const requestedInitialPage = pageFromPath(initialUrl.pathname);
  const initialProductId = Number(initialUrl.pathname.match(/^\/product\/(\d+)$/)?.[1] || 1);
  const initialProduct = products.find(item => item.id === initialProductId) || products[0];
  const initialCategory = initialUrl.searchParams.get('category') || initialProduct.category || 'Аккумуляторы';
  const initialBrand = initialUrl.searchParams.get('brand') || initialProduct.brand || 'Acer';
  const requestedTab = initialUrl.searchParams.get('tab') as AccountTab | null;
  const initialAccountTab = requestedTab && accountTabs.includes(requestedTab) ? requestedTab : 'overview';
  // This prototype keeps account data in the browser only. The redirect below is a UI guard,
  // not a replacement for server-side authentication and authorization.
  const [signedIn, setSignedIn] = useState(false);
  const [page, setPageState] = useState<Page>(() => requestedInitialPage === 'account' ? 'auth' : requestedInitialPage);
  const setPage = (nextPage: Page) => {
    setPageState(nextPage === 'account' && !signedIn ? 'auth' : nextPage);
  };
  const [category, setCategory] = useState(initialCategory);
  const [brand, setBrand] = useState(initialBrand);
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct>(initialProduct);
  const [cart, setCart] = useState<number[]>(() => readStoredIds('binote-cart-v1'));
  const [favorites, setFavorites] = useState<number[]>(() => readStoredIds('binote-favorites-v1'));
  const [compare, setCompare] = useState<number[]>(() => readStoredIds('binote-compare-v1'));
  const [query, setQuery] = useState(initialUrl.searchParams.get('q') || '');
  const [city, setCity] = useState(readStoredCity());
  const [cityModal, setCityModal] = useState(false);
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
  const [checkoutData, setCheckoutData] = useState({ fullName: '', email: '', phone: '', comment: '' });
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'sbp'>('cash');
  const [orderNumber, setOrderNumber] = useState('');
  const [placedOrders, setPlacedOrders] = useState<StoredOrder[]>(() => { try { const value = JSON.parse(window.localStorage.getItem('binote-orders-v1') || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } });
  useEffect(() => { const refreshOrders = () => { try { const value = JSON.parse(window.localStorage.getItem('binote-orders-v1') || '[]'); setPlacedOrders(Array.isArray(value) ? value : []); } catch { setPlacedOrders([]); } }; window.addEventListener('binote-orders-updated', refreshOrders); window.addEventListener('storage', refreshOrders); return () => { window.removeEventListener('binote-orders-updated', refreshOrders); window.removeEventListener('storage', refreshOrders); }; }, []);
  const [accountTab, setAccountTab] = useState<AccountTab>(initialAccountTab);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'processing' | 'transit' | 'received'>('all');
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [editAddressDraft, setEditAddressDraft] = useState('');
  const [authLogin, setAuthLogin] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [authName, setAuthName] = useState('');
  const [authConsent, setAuthConsent] = useState(false);
  const [profileData, setProfileData] = useState({firstName:'Иван',lastName:'Иванов',login:'ivanov',email:'ivanov@mail.ru',phone:'+7 (900) 000-00-00',birthday:''});
  const [passwordDraft, setPasswordDraft] = useState({current:'',next:'',repeat:''});
  const [savedAddresses, setSavedAddresses] = useState([
    {id:1,title:'Дом',recipient:'Иван Иванов',phone:'+7 (900) 000-00-00',address:'г. Москва, ул. Тверская, д. 12, кв. 8',postal:'125009',primary:true},
    {id:2,title:'Работа',recipient:'Иван Иванов',phone:'+7 (900) 000-00-00',address:'г. Москва, ул. Ленинградская, д. 9, офис 14',postal:'125040',primary:false}
  ]);
  const [addressDraft, setAddressDraft] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);

  useEffect(() => {
    const nextUrl = routeForPage(page, category, brand, selectedProduct.id, accountTab, query);
    const currentUrl = window.location.pathname + window.location.search;
    if (currentUrl !== nextUrl) {
      const nextPath = nextUrl.split('?')[0];
      const redirectingFromUnauthenticatedAccount = window.location.pathname === '/account' && page === 'auth' && !signedIn;
      if (window.location.pathname === nextPath || redirectingFromUnauthenticatedAccount) window.history.replaceState({ page }, '', nextUrl);
      else window.history.pushState({ page }, '', nextUrl);
    }
  }, [page, category, brand, selectedProduct.id, accountTab, query, signedIn]);

  useEffect(() => {
    const syncFromHistory = () => {
      const url = new URL(window.location.href);
      const requestedPage = pageFromPath(url.pathname);
      const nextPage = requestedPage === 'account' && !signedIn ? 'auth' : requestedPage;
      if (requestedPage === 'account' && !signedIn) {
        window.history.replaceState({ page: 'auth' }, '', '/login');
      }
      setPageState(nextPage);
      const nextCategory = url.searchParams.get('category');
      const nextBrand = url.searchParams.get('brand');
      if (nextCategory) {
        setCategory(nextCategory);
        setCapacityFilter('Любая ёмкость');
        setVoltageFilter('Любое напряжение');
        setShowFilters(false);
      }
      if (nextBrand) setBrand(nextBrand);
      if (url.pathname === '/search') setQuery(url.searchParams.get('q') || '');
      const nextTab = url.searchParams.get('tab') as AccountTab | null;
      if (nextPage === 'account' && nextTab && accountTabs.includes(nextTab)) setAccountTab(nextTab);
      const productId = Number(url.pathname.match(/^\/product\/(\d+)$/)?.[1] || 0);
      const product = products.find(item => item.id === productId);
      if (product) {
        setSelectedProduct(product);
        setCategory(product.category);
        setBrand(product.brand);
      }
    };
    window.addEventListener('popstate', syncFromHistory);
    return () => window.removeEventListener('popstate', syncFromHistory);
  }, [signedIn]);

  useEffect(() => {
    const titles: Record<Page, string> = {
      home: 'Запчасти и комплектующие для ноутбуков — Бинот',
      catalog: 'Каталог запчастей — Бинот',
      products: category + ' — каталог запчастей — Бинот',
      product: selectedProduct.title + ' — Бинот',
      cart: 'Корзина — Бинот',
      checkout: 'Оформление заказа — Бинот',
      'order-success': 'Заказ оформлен — Бинот',
      auth: 'Вход — Бинот',
      login: 'Вход — Бинот',
      'login-email': 'Вход по почте — Бинот',
      'login-code': 'Подтверждение входа — Бинот',
      register: 'Регистрация — Бинот',
      'recover-password': 'Восстановление пароля — Бинот',
      favorites: 'Избранное — Бинот',
      compare: 'Сравнение товаров — Бинот',
      account: 'Личный кабинет — Бинот',
      search: 'Поиск запчастей — Бинот',
      contacts: 'Контакты — Бинот',
      warranty: 'Возврат и гарантия — Бинот',
      privacy: 'Обработка персональных данных — Бинот',
      admin: 'Панель управления — Бинот',
      'admin-preview': 'Предпросмотр панели управления — Бинот',
      'not-found': 'Страница не найдена — Бинот',
    };
    const descriptions: Record<Page, string> = {
      home: 'Запчасти и комплектующие для ноутбуков: аккумуляторы, клавиатуры, матрицы, блоки питания и системы охлаждения.',
      catalog: 'Каталог запчастей и комплектующих для ноутбуков.',
      products: 'Подбор запчастей и комплектующих: ' + category + '.',
      product: selectedProduct.title + '. Характеристики и цена в каталоге Бинот.',
      cart: 'Товары, добавленные в корзину.',
      checkout: 'Оформление заказа в Бинот.',
      'order-success': 'Информация об оформленном заказе.',
      auth: 'Вход в аккаунт Бинот.',
      login: 'Вход в аккаунт Бинот.',
      'login-email': 'Вход в аккаунт Бинот по электронной почте.',
      'login-code': 'Подтверждение входа в аккаунт Бинот.',
      register: 'Регистрация аккаунта Бинот.',
      'recover-password': 'Восстановление доступа к аккаунту Бинот.',
      favorites: 'Сохранённые товары.',
      compare: 'Сравнение характеристик товаров.',
      account: 'Личные данные, заказы и настройки аккаунта Бинот.',
      search: 'Поиск запчастей и комплектующих для ноутбуков.',
      contacts: 'Контактная информация Бинот.',
      warranty: 'Условия возврата и гарантии.',
      privacy: 'Информация об обработке персональных данных.',
      admin: 'Панель управления.',
      'admin-preview': 'Предпросмотр панели управления.',
      'not-found': 'Запрошенная страница не найдена.',
    };
    const title = titles[page];
    const description = descriptions[page];
    document.title = title;
    const setMeta = (selector: string, value: string) => {
      const element = document.querySelector<HTMLMetaElement>(selector);
      if (element) element.content = value;
    };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const publicBase = 'https://binote-4ro.pages.dev';
    const canonicalUrl = publicBase + window.location.pathname;
    if (canonical) canonical.href = canonicalUrl;
    setMeta('meta[property="og:url"]', canonicalUrl);
    const privatePage = ['cart','checkout','order-success','auth','login','login-email','login-code','register','recover-password','favorites','compare','account','admin','admin-preview'].includes(page);
    setMeta('meta[name="robots"]', privatePage ? 'noindex,nofollow' : 'index,follow');
  }, [page, category, selectedProduct.title]);

  useEffect(() => {
    try { window.localStorage.setItem('binote-cart-v1', JSON.stringify(cart)); } catch { /* Storage is optional. */ }
  }, [cart]);
  useEffect(() => {
    try { window.localStorage.setItem('binote-favorites-v1', JSON.stringify(favorites)); } catch { /* Storage is optional. */ }
  }, [favorites]);
  useEffect(() => {
    try { window.localStorage.setItem('binote-compare-v1', JSON.stringify(compare)); } catch { /* Storage is optional. */ }
  }, [compare]);
  useEffect(() => {
    try { window.localStorage.setItem('binote-city', city); } catch { /* Storage is optional. */ }
  }, [city]);

  useEffect(() => {
    if (!showCookieConsent) return;

    const dialog = document.querySelector<HTMLElement>('.cookie-consent[role="dialog"]');
    if (!dialog) return;

    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(element => element.getAttribute('aria-hidden') !== 'true');

    const focusable = getFocusable();
    focusable[0]?.focus();

    const keepFocusInsideDialog = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (!items.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', keepFocusInsideDialog, true);
    return () => document.removeEventListener('keydown', keepFocusInsideDialog, true);
  }, [showCookieConsent]);

  const visibleProducts = useMemo(() => {
    let list = products.filter(item =>
      (page === 'search' || (item.category === category && item.brand === brand)) &&
      (item.title + ' ' + item.article + ' ' + item.brand + ' ' + item.category).toLowerCase().includes(query.trim().toLowerCase())
    );
    if (page === 'products' && category === 'Аккумуляторы') {
      if (capacityFilter === 'До 3000 mAh') list = list.filter(item => Number.parseInt(item.capacity, 10) < 3000);
      if (capacityFilter === '3000–4000 mAh') list = list.filter(item => Number.parseInt(item.capacity, 10) >= 3000 && Number.parseInt(item.capacity, 10) <= 4000);
      if (capacityFilter === 'От 4000 mAh') list = list.filter(item => Number.parseInt(item.capacity, 10) > 4000);
      if (voltageFilter !== 'Любое напряжение') list = list.filter(item => item.voltage === voltageFilter);
    }
    if (sort === 'price') list = [...list].sort((a, b) => a.price - b.price);
    if (sort === 'alphabet') list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    return list;
  }, [page, category, brand, query, sort, capacityFilter, voltageFilter]);

  const categoryBrands = useMemo(() => {
    const brands = Array.from(new Set(products.filter(item => item.category === category).map(item => item.brand)));
    if (category === 'Аккумуляторы') {
      const order = ['Acer', 'Apple', 'Dell', 'Honor', 'Lenovo', 'Toshiba', 'Panasonic', 'Sony', 'MSI', 'DNS', 'Samsung', 'LG', 'Xiaomi', 'Fujitsu Siemens', 'Clevo'];
      return brands.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    }
    return brands.sort((a, b) => a.localeCompare(b, 'ru'));
  }, [category]);

  const comparedProducts = compare.map(id => products.find(item => item.id === id)).filter((item): item is CatalogProduct => Boolean(item));
  const comparisonRows = Array.from(new Set(comparedProducts.flatMap(item => item.specs.map(spec => spec.label).filter(label => label !== 'Артикул'))));
  const comparisonRowsWithPrice = ['Цена', ...comparisonRows];
  const comparisonRowsData = comparisonRowsWithPrice.map(label => ({ label }));
  const cartTotal = cart.reduce((sum, id) => sum + (products.find(item => item.id === id)?.price || 0), 0);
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
    setBrand(products.find(item => item.category === name)?.brand || 'Acer');
    setCapacityFilter('Любая ёмкость');
    setVoltageFilter('Любое напряжение');
    setShowFilters(false);
    setPage('catalog');
  }

  function openProducts(nextBrand: string) {
    setBrand(nextBrand);
    setPage('products');
  }

  function addToCart(id: number) {
    setCart(current => [...current, id]);
    toast('Товар добавлен в корзину');
  }

  function toggleFavorite(id: number) {
    setFavorites(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function toggleCompare(id: number) {
    setCompare(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function chooseProduct(id: number) {
    const item = products.find(product => product.id === id) || products[0];
    setSelectedProduct(item);
    setPage('product');
  }

  function finishSignIn() {
    setSignedIn(true);
    setAccountTab('overview');
    setPage('account');
    toast('Вход выполнен в демонстрационном режиме');
  }

  function goToAccount(tab: AccountTab) {
    setAccountTab(tab);
    setPage('account');
  }

  const totalUnits = cart.length;
  const customerOrders = placedOrders.map(order => ({
    id: String(order.id),
    name: order.productIds.map(id => products.find(product => product.id === id)?.title).filter(Boolean).join(' · ') || 'Товары из заказа',
    date: order.date,
    status: order.status === 'Новый' ? 'В обработке' : order.status === 'Завершён' ? 'Получен' : order.status,
    price: order.amount
  }));

  if (page === 'not-found') return <main className="not-found-screen">
    <img className="not-found-figma-art" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-3.png" alt="" aria-hidden="true" />
    <h1>Страница не найдена</h1>
    <button className="action-button dark-button not-found-home" onClick={() => { window.history.replaceState({}, '', '/'); setPage('home'); }}><Icon name="cart" />Вернуться на главную</button>
  </main>;
  if (page === 'admin-preview') return <AdminPanel onExit={() => setPage('home')} previewMode />;
  if (page === 'admin') return <AdminPanel onExit={() => setPage('home')} />;

  const accountEntryPage = ['auth', 'login', 'login-email', 'login-code', 'register', 'recover-password'].includes(page);

  return (
    <div className="app-shell">
      {!accountEntryPage && <header className="site-header">
        <button className="wordmark" onClick={() => setPage('home')} aria-label="Бинот — на главную">бинот</button>
        <div className="header-controls">
          <label className="search-field">
            <Icon name="search" />
            <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setPage('search'); }} placeholder="Поиск" aria-label="Поиск товаров" />
          </label>
          <button className="header-pill city-pill" type="button"><Icon name="pin" /><span>{city}</span></button>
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
          <section className="home-screen"><h1 className="seo-only-heading">Запчасти и комплектующие для ноутбуков</h1>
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
            <div className="catalog-columns">
              <nav className="catalog-sidebar" aria-label="Категории каталога">
                {catalogCategories.map(item => (
                  <button key={item.value} className={category === item.value ? 'selected' : ''} onClick={() => { setCategory(item.value); setBrand(products.find(product => product.category === item.value)?.brand || 'Acer'); setCapacityFilter('Любая ёмкость'); setVoltageFilter('Любое напряжение'); setShowFilters(false); }}>{item.label}</button>
                ))}
              </nav>
              <div className="catalog-brands">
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
              {visibleProducts.map(item => <ProductCard key={item.id} product={item} onChoose={chooseProduct} formatPrice={formatPrice} />)}
            </div>
            <div className="products-bottom">
              <div className="bottom-actions inline-actions">
                <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
                <button className="action-button dark-button" onClick={() => setPage('cart')}><Icon name="cart" />Корзина{totalUnits > 0 && <b className="counter">{totalUnits}</b>}</button>
              </div>
              <div className="filter-actions">
                {category === 'Аккумуляторы' && <>
                  <button className="filter-chip" onClick={() => setShowFilters(!showFilters)}><Icon name="battery" />Ёмкость</button>
                  <button className="filter-chip" onClick={() => setShowFilters(!showFilters)}><Icon name="voltage" />Выходное напряжение</button>
                </>}
              </div>
              <button className="mobile-filter-trigger" onClick={() => setShowFilters(!showFilters)}><Icon name="filter" />Фильтры</button>
            </div>
            {showFilters && category === 'Аккумуляторы' && (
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
              <strong className="detail-price">{formatPrice(selectedProduct.price)}</strong>
            </div>
            <div className="detail-bottom">
              <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
              <div className="detail-actions">
                <button className="action-button outline-button" onClick={() => openProducts(selectedProduct.brand)}><Icon name="external" />Перейти к бренду {selectedProduct.brand}</button>
                <button className={'round-action ' + (compare.includes(selectedProduct.id) ? 'active' : '')} aria-label="Сравнить" onClick={() => toggleCompare(selectedProduct.id)}><Icon name="compare" /></button>
                <button className={'round-action ' + (favorites.includes(selectedProduct.id) ? 'active' : '')} aria-label="В избранное" onClick={() => toggleFavorite(selectedProduct.id)}><Icon name="heart" /></button>
                <button className="action-button dark-button" onClick={() => addToCart(selectedProduct.id)}><Icon name="cart" />Добавить в корзину</button>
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
                  {cart.map((id, index) => {
                    const item = products.find(product => product.id === id) || products[0];
                    return (
                      <article className="cart-product" key={index}>
                        <button className="cart-product-main" onClick={() => chooseProduct(id)} aria-label={'Открыть товар: ' + item.title}>
                          <div className="cart-product-image"><ProductArt product={item} compact /></div>
                          <div className="cart-product-info"><strong>{item.title}</strong><b>{formatPrice(item.price)}</b></div>
                        </button>
                        <button className="remove-button" aria-label="Удалить товар" onClick={() => setCart(current => current.filter((_, n) => n !== index))}><Icon name="close" /></button>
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
                    <button className="action-button dark-button" disabled={!cart.length} onClick={() => setPage('checkout')}><Icon name="external" />Оформить заказ</button>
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
              <form className="checkout-layout" onSubmit={(event) => {
                event.preventDefault();
                const nextOrderNumber = Number(String(Date.now()).slice(-6));
                const placedOrder: StoredOrder = {
                  id: nextOrderNumber,
                  customer: checkoutData.fullName.trim(),
                  email: checkoutData.email.trim(),
                  phone: checkoutData.phone.trim(),
                  date: new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' }),
                  items: cart.length,
                  amount: formatPrice(cartTotal),
                  payment: paymentMethod === 'cash' ? 'При получении' : paymentMethod === 'card' ? 'Картой' : 'СБП',
                  status: 'Новый',
                  comment: checkoutData.comment.trim(),
                  productIds: [...cart]
                };
                const nextOrders = [placedOrder, ...placedOrders];
                try { window.localStorage.setItem('binote-orders-v1', JSON.stringify(nextOrders)); }
                catch { toast('Не удалось сохранить заказ в этом браузере'); return; }
                setPlacedOrders(nextOrders);
                setOrderNumber(String(nextOrderNumber));
                setCart([]);
                setPage('order-success');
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
                    <button type="button" className={paymentMethod === 'cash' ? 'payment-option chosen' : 'payment-option'} onClick={() => setPaymentMethod('cash')}>Наличными при получении</button>
                    <button type="button" className={paymentMethod === 'card' ? 'payment-option chosen' : 'payment-option'} onClick={() => setPaymentMethod('card')}>Новой картой</button>
                    <button type="button" className={paymentMethod === 'sbp' ? 'payment-option chosen' : 'payment-option'} onClick={() => setPaymentMethod('sbp')}>СБП</button>
                  </div>
                  <h2 className="checkout-products-title">Товары:</h2>
                  <div className="checkout-products">
                    {cart.map((id, index) => {
                      const item = products.find(product => product.id === id) || products[0];
                      return <div className="checkout-product" key={id + '-' + index}>
                        <div className="checkout-product-art"><ProductArt product={item} compact /></div>
                        <div><strong>{formatPrice(item.price)}</strong><span>{item.title}</span></div>
                      </div>;
                    })}
                  </div>
                  <div className="checkout-total"><span>Итого</span><strong>{formatPrice(cartTotal)}</strong></div>
                  <div className="checkout-buttons">
                    <button type="button" className="action-button cancel-button" onClick={() => setPage('cart')}><Icon name="close" />Отмена</button>
                    <button type="submit" className="action-button dark-button"><Icon name="external" />Подтвердить заказ</button>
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
              <p className="eyebrow">ЗАКАЗ ПРИНЯТ</p>
              <h1>Спасибо за заказ!</h1>
              <p>Номер заказа: <strong>№ {orderNumber}</strong></p>
              <p>Данные заказа сохранены в демонстрационной сессии. Отправка на сервер и уведомление по e-mail будут подключены вместе с backend.</p>
              <button className="action-button blue-button" onClick={() => setPage('home')}>Вернуться на главную</button>
            </div>
          </section>
        )}

        {page === 'auth' && (
          <section className="auth-page">
            <div className="auth-card">
              <button className="auth-choice primary-choice" onClick={() => setPage('login')}>Войти по логину и паролю</button>
              <button className="auth-choice" onClick={() => setPage('login-email')}>Войти с электронной почтой</button>
              <button className="auth-choice" onClick={() => toast('Вход через Google подключим после настройки OAuth на backend')}>Войти с Google</button>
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
              <input type="email" placeholder="example@mail.com" value={checkoutData.email} onChange={event => setCheckoutData(current => ({ ...current, email: event.target.value }))}/>
              <button className="account-auth-submit" onClick={()=>{if(!checkoutData.email.includes('@')){toast('Введите корректную почту');return;}setPage('login-code');}}>Войти</button>
              <div className="account-auth-footer"><span>Нет аккаунта?</span><button onClick={()=>setPage('register')}>Зарегистрироваться</button></div>
              <button className="account-auth-back" onClick={()=>setPage('auth')}>Назад к способам входа</button>
            </div>
          </section>
        )}

        {page === 'register' && (
          <section className="account-auth-screen">
            <div className="account-auth-card register-auth-card">
              <h1>Регистрация</h1>
              <label>Почта<input type="email" value={checkoutData.email} onChange={e=>setCheckoutData(current=>({...current,email:e.target.value}))} placeholder="example@mail.com"/></label>
              <label>Пароль<input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="От 8 до 20 символов"/><small className="auth-password-hint">От 8 до 20 символов</small></label>
              <label>Имя Фамилия<input value={authName} onChange={e=>setAuthName(e.target.value)} placeholder="Для получения заказа"/></label>
              <label className="auth-consent">
                <input type="checkbox" checked={authConsent} onChange={e=>setAuthConsent(e.target.checked)}/>
                <span className="auth-consent-text">Я даю отдельное согласие на обработку персональных данных (<button type="button" className="consent-link" onClick={()=>setPage('privacy')}>прочитать текст согласия</button>)</span><span className="auth-captcha-label">Встроенная капча</span>
              </label>
              <button className="account-auth-submit" onClick={()=>{if(!checkoutData.email.includes('@')||authPassword.length<8||!authName.trim()||!authConsent){toast('Заполните поля и подтвердите согласие');return;}setPage('login-code');}}>Зарегистрироваться</button>
              <button className="account-auth-back" onClick={()=>setPage('auth')}>Назад ко входу</button>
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
              <label>Логин<input value={authLogin} onChange={e=>setAuthLogin(e.target.value)} placeholder="Логин или электронная почта"/></label>
              <label>Пароль<input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="Пароль"/></label>
              <button className="account-auth-forgot" onClick={()=>setPage('login-email')}>Забыли пароль?</button>
              <button className="account-auth-submit" onClick={()=>{if(!authLogin.trim()||!authPassword){toast('Введите логин и пароль');return;}finishSignIn();}}>Войти</button>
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
                  const item = products.find(product => product.id === id);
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
              <img className="favorites-empty-art" src="/assets/compare-empty.webp" alt="" aria-hidden="true" />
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
                    <div className="map-pin"><Icon name="pin"/></div><span className="map-road-label">Пятницкое шоссе</span><span className="map-caption">БИНОТЕ · Павильон 525</span>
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
            {visibleProducts.length ? <div className="search-results-grid">{visibleProducts.map(item=><ProductCard key={item.id} product={item} onChoose={chooseProduct} formatPrice={formatPrice} />)}</div>
            : <div className="search-empty-state">
                <img className="search-empty-art" src="/assets/illustrations/illustrations/Иллюстрация — набор 3D-эмоций-2.png" alt="" aria-hidden="true" />
                <h2>Ничего не найдено</h2>
              </div>}
            <div className="bottom-actions"><button className="action-button blue-button" onClick={()=>setPage('catalog')}><Icon name="menu"/>Открыть каталог</button><button className="action-button dark-button" onClick={()=>setPage('cart')}><Icon name="cart"/>Корзина</button></div>
          </section>
        )}

        {page === 'account' && (
          <section className="account-screen">
            <h1>{({overview:'Личный кабинет',orders:'Мои заказы',tracking:'Отслеживание заказа',profile:'Личные данные',favorites:'Избранное',addresses:'Адреса доставки',security:'Безопасность'} as Record<AccountTab,string>)[accountTab]}</h1>
            <div className="account-layout">
              <aside className="account-sidebar">
                <div className="account-user-card"><div className="account-avatar">ИИ</div><div><b>{profileData.firstName} {profileData.lastName}</b><small>{profileData.email}</small></div></div>
                {([{id:'overview',label:'Обзор'},{id:'orders',label:'Мои заказы'},{id:'profile',label:'Личные данные'},{id:'favorites',label:'Избранное'},{id:'addresses',label:'Адреса доставки'},{id:'security',label:'Безопасность'}] as {id:AccountTab;label:string}[]).map(t=><button key={t.id} className={accountTab===t.id||accountTab==='tracking'&&t.id==='orders'?'active':''} onClick={()=>setAccountTab(t.id)}>{t.label}</button>)}
                <button className="account-logout" onClick={()=>{setSignedIn(false);setPage('home')}}>Выйти из аккаунта</button>
              </aside>
              <div className="account-main">
                {accountTab==='overview'&&<>
                  <div className="account-welcome"><b>Здравствуйте, {profileData.firstName}!</b><span>Управляйте заказами, данными профиля и сохранёнными товарами.</span></div>
                  <div className="account-stats"><div><span>Активных заказов</span><b>1</b></div><div><span>Товаров в избранном</span><b>{favorites.length}</b></div><div><span>Адресов доставки</span><b>{savedAddresses.length}</b></div></div>
                  <div className="account-orders-panel"><div className="account-panel-title"><b>Последние заказы</b><button onClick={()=>setAccountTab('orders')}>Все заказы →</button></div>{(customerOrders.length ? customerOrders : [{id:'10482',name:'Аккумулятор для Acer Aspire 5',date:'11 декабря 2026',status:'В пути',price:'5490₽'},{id:'10473',name:'Материнская плата MSI B550',date:'8 декабря 2026',status:'Получен',price:'8990₽'},{id:'10398',name:'Блок питания 650 W',date:'2 декабря 2026',status:'Получен',price:'3490₽'}]).map(o=><div className="account-order-row" key={o.id}><div><b>Заказ №{o.id}</b><small>{o.name}</small></div><span>{o.date}</span><StatusChip status={o.status}/><strong>{o.price}</strong></div>)}</div>
                </>}
                {accountTab==='orders'&&<>
                  <div className="account-welcome"><b>История заказов</b><span>Все покупки и их статусы в одном месте.</span></div>
                  <div className="account-order-filters" role="group" aria-label="Фильтры заказов">
                    {([{id:'all',label:'Все'},{id:'processing',label:'В обработке'},{id:'transit',label:'В пути'},{id:'received',label:'Получены'}] as {id:'all'|'processing'|'transit'|'received';label:string}[]).map(filter=><button key={filter.id} className={orderStatusFilter===filter.id?'active':''} onClick={()=>setOrderStatusFilter(filter.id)}>{filter.label}</button>)}
                  </div>
                  {(customerOrders.length ? customerOrders : [{id:'10482',name:'Аккумулятор для Acer Aspire 5 — 1 шт.',date:'11 декабря 2026',status:'В пути',price:'5490₽'},{id:'10473',name:'Материнская плата MSI B550 — 1 шт.',date:'8 декабря 2026',status:'Получен',price:'8990₽'},{id:'10398',name:'Блок питания 650 W — 1 шт.',date:'2 декабря 2026',status:'Получен',price:'3490₽'}]).filter(o=>orderStatusFilter==='all'||(orderStatusFilter==='processing'&&o.status==='В обработке')||(orderStatusFilter==='transit'&&o.status==='В пути')||(orderStatusFilter==='received'&&o.status==='Получен')).map(o=><article className="account-order-card" key={o.id}><div><b>Заказ №{o.id}</b><small>{o.date}</small></div><span>{o.name}</span><strong>{o.price}</strong><StatusChip status={o.status}/><button onClick={()=>setAccountTab('tracking')}>{o.status==='В пути'?'Отслеживать доставку →':'Подробнее →'}</button></article>)}
                  {orderStatusFilter==='processing'&&<p className="account-empty">Заказов в обработке пока нет.</p>}
                </>}
                {accountTab==='tracking'&&<>
                  <div className="account-welcome tracking-banner"><b>Заказ №10482</b><span>Аккумулятор для Acer Aspire 5 · 1 шт. · 5490₽</span><StatusChip status="В пути"/></div>
                  <div className="tracking-panel"><h2>Статус доставки</h2><small>Последнее обновление: 11 декабря, 16:40</small>{[{n:'✓',title:'Заказ оформлен',desc:'Продавец подтвердил заказ',date:'9 декабря, 12:24',done:true},{n:'✓',title:'Передан в доставку',desc:'Заказ отправлен со склада',date:'10 декабря, 09:15',done:true},{n:'3',title:'В пути',desc:'Посылка направляется в пункт выдачи',date:'11 декабря, 16:40',done:true},{n:'4',title:'Готов к получению',desc:'Ожидаемая дата — 14 декабря',date:'Ожидается',done:false}].map(s=><div className={'tracking-step '+(s.done?'done':'')} key={s.title}><b>{s.n}</b><div><strong>{s.title}</strong><small>{s.desc}</small></div><span>{s.date}</span></div>)}</div>
                  <div className="tracking-lower"><div><h3>Состав заказа</h3><span>Аккумулятор для Acer Aspire 5 · Артикул: AS16A5K</span><b>5490₽</b></div><div><h3>Получение заказа</h3><span>Пункт выдачи · Москва, ул. Тверская, 12</span><b>Ожидаем 14 декабря</b></div></div>
                </>}
                {accountTab==='profile'&&<>
                  <div className="account-welcome"><b>Данные профиля</b><span>Укажите актуальную информацию — она будет подставляться при оформлении заказа.</span></div>
                  <div className="profile-content"><div className="account-form-card"><h3>Основная информация</h3><div className="profile-input-grid"><label>Имя<input value={profileData.firstName} onChange={e=>setProfileData({...profileData,firstName:e.target.value})}/></label><label>Фамилия<input value={profileData.lastName} onChange={e=>setProfileData({...profileData,lastName:e.target.value})}/></label><label>Логин *<input value={profileData.login} onChange={e=>setProfileData({...profileData,login:e.target.value})}/></label><label>Электронная почта *<input value={profileData.email} onChange={e=>setProfileData({...profileData,email:e.target.value})}/></label><label>Телефон<input value={profileData.phone} onChange={e=>setProfileData({...profileData,phone:e.target.value})}/></label><label>Дата рождения<input type="text" placeholder="ДД.ММ.ГГГГ" value={profileData.birthday} onChange={e=>setProfileData({...profileData,birthday:e.target.value})}/></label></div><div className="account-form-actions"><button className="account-save-button" onClick={()=>toast('Данные профиля сохранены в демонстрационной сессии')}>Сохранить изменения</button><button className="account-cancel-button" onClick={()=>setProfileData({firstName:'Иван',lastName:'Иванов',login:'ivanov',email:'ivanov@mail.ru',phone:'+7 (900) 000-00-00',birthday:''})}>Отменить</button></div></div><aside className="profile-help-card"><b>Что можно указать</b><p>Имя и фамилию, логин, электронную почту, телефон и дату рождения. Указывайте только актуальные сведения, необходимые для обслуживания аккаунта и заказов.</p><b>Обработка персональных данных</b><button onClick={()=>setPage('privacy')}>Подробнее о целях и правилах обработки данных →</button></aside></div>
                </>}
                {accountTab==='favorites'&&<>
                  <div className="account-welcome"><b>Сохранённые товары</b><span>Товары, которые вы отметили в каталоге, чтобы вернуться к ним позже.</span></div>
                  {favorites.length===0?<p className="account-empty">Вы пока не добавили товары в избранное.</p>:<div className="account-favorite-grid">{favorites.map(id=>{const item=products.find(p=>p.id===id)||products[0];return <article key={id}><div className="account-favorite-art"><ProductArt product={item} compact/></div><small>Аккумуляторы</small><b>{item.title}</b><strong>{formatPrice(item.price)}</strong><div><button onClick={()=>addToCart(id)}>В корзину</button><button onClick={()=>toggleFavorite(id)}>Убрать</button></div></article>})}</div>}
                </>}
                {accountTab==='addresses'&&<>
                  <div className="account-welcome"><b>Сохранённые адреса</b><span>Управляйте адресами доставки и выбирайте основной для будущих заказов.</span></div>
                  <div className="account-address-toolbar"><span>Выберите адрес при оформлении заказа.</span><button onClick={()=>setShowAddressForm(v=>!v)}>Добавить адрес</button></div>
                  {showAddressForm&&<div className="address-add-form"><input value={addressDraft} onChange={e=>setAddressDraft(e.target.value)} placeholder="Новый адрес доставки"/><button onClick={()=>{if(addressDraft.trim()){setSavedAddresses(old=>[...old,{id:Math.max(0,...old.map(a=>a.id))+1,title:'Новый адрес',recipient:profileData.firstName+' '+profileData.lastName,phone:profileData.phone,address:addressDraft,postal:'',primary:false}]);setAddressDraft('');setShowAddressForm(false);}}}>Сохранить адрес</button></div>}
                  {savedAddresses.map(a=><article className="account-address-card" key={a.id}>
                    <div><b>{a.title}</b>{a.primary&&<em>По умолчанию</em>}</div>
                    <button className="address-edit-button" onClick={()=>{setEditingAddressId(a.id);setEditAddressDraft(a.address);}}>Изменить</button>
                    {!a.primary&&<button className="address-primary-button" onClick={()=>setSavedAddresses(old=>old.map(x=>({...x,primary:x.id===a.id})))}>Сделать основным</button>}
                    <button className="address-delete-button" onClick={()=>setSavedAddresses(old=>old.filter(x=>x.id!==a.id))}>Удалить</button>
                    <p>Получатель: {a.recipient}</p><p>Телефон: {a.phone}</p>
                    {editingAddressId===a.id?<div className="address-edit-row"><input value={editAddressDraft} onChange={e=>setEditAddressDraft(e.target.value)} aria-label="Адрес доставки"/><button onClick={()=>{if(editAddressDraft.trim()){setSavedAddresses(old=>old.map(x=>x.id===a.id?{...x,address:editAddressDraft.trim()}:x));setEditingAddressId(null);setEditAddressDraft('');}}}>Сохранить</button><button onClick={()=>{setEditingAddressId(null);setEditAddressDraft('');}}>Отмена</button></div>:<strong>{a.address}</strong>}
                    <small>Индекс: {a.postal}</small>
                  </article>)}
                </>}
                {accountTab==='security'&&<>
                  <div className="account-welcome"><b>Безопасность аккаунта</b><span>Управляйте паролем, который используется для входа в Binote.</span></div>
                  <div className="profile-content"><div className="account-form-card"><h3>Изменение пароля</h3><p>Для смены пароля укажите текущий пароль и придумайте новый.</p><label>Текущий пароль<input type="password" value={passwordDraft.current} onChange={e=>setPasswordDraft(v=>({...v,current:e.target.value}))} placeholder="Введите текущий пароль"/></label><label>Новый пароль<input type="password" value={passwordDraft.next} onChange={e=>setPasswordDraft(v=>({...v,next:e.target.value}))} placeholder="Не менее 8 символов"/></label><label>Повторите новый пароль<input type="password" value={passwordDraft.repeat} onChange={e=>setPasswordDraft(v=>({...v,repeat:e.target.value}))} placeholder="Повторите новый пароль"/></label><div className="account-form-actions"><button className="account-save-button" onClick={()=>toast('Изменение пароля подключим к backend')}>Сохранить пароль</button><button className="account-cancel-button" onClick={()=>setPasswordDraft({current:'',next:'',repeat:''})}>Отменить</button></div></div><aside className="profile-help-card"><b>Требования к паролю</b><em>От 8 символов</em><p>Используйте пароль, который не применяете на других сайтах. Не сообщайте его другим лицам.</p><b>Данные для входа</b><p>Логин: {profileData.login}<br/>E-mail: {profileData.email}</p><button className="profile-recovery-link" onClick={()=>setPage('recover-password')}>Не помните пароль?</button></aside></div>
                </>}
              </div>
            </div>
          </section>
        )}


      </main>

      {showCookieConsent && (
        <div className="cookie-consent" role="dialog" aria-modal="true" aria-labelledby="cookie-title">
          <h1 className="cookie-title" id="cookie-title">Мы используем куки</h1>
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
            <p className="eyebrow">ИНФОРМАЦИЯ И ПОМОЩЬ</p><h2>Разделы сайта</h2>
            {[{label:'Контакты',page:'contacts' as Page},{label:'Возврат и гарантия',page:'warranty' as Page},{label:'Согласие на обработку данных',page:'privacy' as Page},{label:'Восстановить пароль',page:'recover-password' as Page}].map(item=><button key={item.page} onClick={()=>{setSiteMenuOpen(false);setPage(item.page);}}>{item.label}<span>→</span></button>)}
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

      {cityModal && (
        <div className="modal-backdrop" onClick={() => setCityModal(false)}>
          <div className="city-modal" onClick={event => event.stopPropagation()}>
            <button className="popover-close" onClick={() => setCityModal(false)} aria-label="Закрыть"><Icon name="close" /></button>
            <p className="eyebrow">ВАШ ГОРОД</p><h2>Выберите город</h2>
            {['Москва', 'Санкт-Петербург', 'Казань', 'Екатеринбург'].map(item => <button key={item} onClick={item === 'Москва' ? undefined : () => { setCity(item); setCityModal(false); }}>{item}{city === item && <Icon name="check" />}</button>)}
          </div>
        </div>
      )}

      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  );
}

export default App;