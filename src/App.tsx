import { useMemo, useState } from 'react';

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

const catalogCategories = [
  'Аккумуляторы',
  'Блоки питания',
  'Вентиляторы и кулеры',
  'Шлейфы',
  'Блоки питания',
  'Корпусные детали',
  'Разъёмы питания',
  'Клавиатуры',
  'Материнские платы',
];

const brands = [
  'Acer', 'Samsung', 'Apple', 'LG', 'Dell', 'Xiaomi', 'Honor',
  'Fujitsu Siemens', 'Lenovo', 'Clevo', 'Toshiba', 'Panasonic', 'Sony', 'MSI', 'DNS',
];

const products = Array.from({ length: 10 }, (_, index) => ({
  id: index + 1,
  title: 'Acer Nitro 7 AN715-51 (AP18E7M)',
  brand: 'Acer',
  price: 3200,
  article: 'BT-AC-052',
  capacity: '3574 mAh',
  voltage: '15.4 V',
}));

type Page = 'home' | 'catalog' | 'products' | 'product' | 'cart' | 'login' | 'favorites' | 'compare';
type IconName = 'search' | 'pin' | 'phone' | 'compare' | 'heart' | 'settings' | 'user' | 'cart' | 'menu' | 'close' | 'external' | 'trash' | 'battery' | 'filter' | 'sort' | 'back' | 'plus' | 'check';

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    search: 'M20 20l-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
    pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z M12 10a2 2 0 1 0 0-.01',
    phone: 'M7 3h3l2 5-2 2a14 14 0 0 0 4 4l2-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2Z',
    compare: 'M8 4v16M16 4v16M4 8h8M12 16h8M4 8l3-3M4 8l3 3M20 16l-3-3M20 16l-3 3',
    heart: 'M20.8 8.8c0 5.2-8.8 10-8.8 10S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z',
    settings: 'M12 8.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4ZM19.4 13.5l1.2.9-1.2 2.1-1.4-.5a7.8 7.8 0 0 1-1.5.9l-.2 1.5h-2.5l-.4-1.5a7.8 7.8 0 0 1-1.7 0l-.4 1.5H8.8l-.2-1.5a7.8 7.8 0 0 1-1.5-.9l-1.4.5-1.2-2.1 1.2-.9a7.8 7.8 0 0 1 0-1.8l-1.2-.9 1.2-2.1 1.4.5a7.8 7.8 0 0 1 1.5-.9l.2-1.5h2.5l.4 1.5a7.8 7.8 0 0 1 1.7 0l.4-1.5h2.5l.2 1.5a7.8 7.8 0 0 1 1.5.9l1.4-.5 1.2 2.1-1.2.9a7.8 7.8 0 0 1 0 1.8Z',
    user: 'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    cart: 'M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 8H6M10 21h.01M18 21h.01',
    menu: 'M4 7h16M4 12h16M4 17h16',
    close: 'M18 6 6 18M6 6l12 12',
    external: 'M14 4h6v6M20 4l-9 9M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3',
    battery: 'M4 8h15v9H4zM19 11h2v3h-2M7 11v3M11 11v3M15 11v3',
    filter: 'M4 6h16M7 12h10M10 18h4',
    sort: 'M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3',
    back: 'M19 12H5M12 19l-7-7 7-7',
    plus: 'M12 5v14M5 12h14',
    check: 'm5 12 4 4L19 6',
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function BatteryArt({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'battery-product battery-product-compact' : 'battery-product'} aria-hidden="true">
      <div className="battery-cable" />
      <div className="battery-body">
        <div className="battery-label"><i /><i /><i /><i /><i /></div>
        <div className="battery-code">Li-ion · 15.4V</div>
      </div>
    </div>
  );
}

function App() {
  const [page, setPage] = useState<Page>('home');
  const [category, setCategory] = useState('Аккумуляторы');
  const [brand, setBrand] = useState('Acer');
  const [selectedProduct, setSelectedProduct] = useState(products[0]);
  const [cart, setCart] = useState<number[]>([]);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [compare, setCompare] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('Москва');
  const [cityModal, setCityModal] = useState(false);
  const [notice, setNotice] = useState('');
  const [sort, setSort] = useState<'popular' | 'alphabet' | 'price'>('popular');
  const [showFilters, setShowFilters] = useState(false);
  const [capacityFilter, setCapacityFilter] = useState('Любая ёмкость');
  const [voltageFilter, setVoltageFilter] = useState('Любое напряжение');
  const [delivery, setDelivery] = useState<'pickup' | 'courier'>('pickup');

  const visibleProducts = useMemo(() => {
    let list = products.filter(item =>
      (item.title + ' ' + item.article + ' ' + item.brand).toLowerCase().includes(query.toLowerCase())
    );
    if (sort === 'price') list = [...list].sort((a, b) => a.price - b.price);
    if (sort === 'alphabet') list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    return list;
  }, [query, sort]);

  const cartTotal = cart.reduce((sum, id) => sum + (products.find(item => item.id === id)?.price || 0), 0);
  const formatPrice = (value: number) => value.toLocaleString('ru-RU') + '₽';

  function toast(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2300);
  }

  function openCategory(name: string) {
    setCategory(name);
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

  const totalUnits = cart.length;

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="wordmark" onClick={() => setPage('home')} aria-label="На главную">бинот</button>
        <div className="header-controls">
          <label className="search-field">
            <Icon name="search" />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Поиск" aria-label="Поиск товаров" />
          </label>
          <button className="header-pill city-pill" onClick={() => setCityModal(true)}><Icon name="pin" /><span>{city}</span></button>
          <button className="header-icon" aria-label="Позвонить" onClick={() => toast('Телефон: 8 800 000-00-00')}><Icon name="phone" /></button>
          <button className={'header-icon ' + (compare.length ? 'is-active' : '')} aria-label="Сравнение" onClick={() => setPage('compare')}><Icon name="compare" /></button>
          <button className={'header-icon ' + (favorites.length ? 'is-active' : '')} aria-label="Избранное" onClick={() => setPage('favorites')}><Icon name="heart" /></button>
          <button className="header-icon" aria-label="Настройки" onClick={() => setCityModal(true)}><Icon name="settings" /></button>
          <button className="header-pill login-pill" onClick={() => setPage('login')}><Icon name="user" /><span>Войти</span></button>
        </div>
      </header>

      <main>
        {page === 'home' && (
          <section className="home-screen">
            <div className="category-grid" aria-label="Категории товаров">
              {categories.map((item, index) => (
                <button className={'category-card ' + item.tone} key={item.key} onClick={() => openCategory(item.title)}>
                  <span className="category-title">{item.title}</span>
                  <span className="category-art"><span>{item.mark}</span></span>
                  <span className="category-index">0{index + 1}</span>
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
                {catalogCategories.map((item, index) => (
                  <button key={item + index} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>
                ))}
              </nav>
              <div className="catalog-brands">
                <div className="brand-list">
                  {brands.map(item => (
                    <button key={item} onClick={() => openProducts(item)}>{category} {item}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="catalog-bottom">
              <button className="action-button blue-button" onClick={() => setPage('home')}><Icon name="close" />Закрыть каталог</button>
              <div className="catalog-sort">
                <span>Сортировка</span>
                <button className={sort === 'alphabet' ? 'sort-chip active' : 'sort-chip'} onClick={() => setSort('alphabet')}><Icon name="sort" />По алфавиту</button>
                <button className={sort === 'popular' ? 'sort-chip active' : 'sort-chip'} onClick={() => setSort('popular')}><Icon name="sort" />По популярности</button>
              </div>
            </div>
          </section>
        )}

        {page === 'products' && (
          <section className="products-screen">
            <h1 className="listing-title">{category} {brand}</h1>
            <div className="listing-grid">
              {visibleProducts.map(item => (
                <article className="listing-card" key={item.id}>
                  <button className="listing-main" onClick={() => chooseProduct(item.id)}>
                    <div className="listing-image"><BatteryArt /></div>
                    <strong className="listing-price">{formatPrice(item.price)}</strong>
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
                <button className="filter-chip" onClick={() => setShowFilters(!showFilters)}><Icon name="filter" />Выходное напряжение</button>
              </div>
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
            <div className="detail-image"><BatteryArt /></div>
            <div className="detail-content">
              <h1>{selectedProduct.title}</h1>
              <div className="spec-list">
                <div><span>Артикул</span><b>{selectedProduct.article}</b></div>
                <div><span>Ёмкость аккумулятора</span><b>{selectedProduct.capacity}</b></div>
                <div><span>Выходное напряжение</span><b>{selectedProduct.voltage}</b></div>
              </div>
              <strong className="detail-price">{formatPrice(selectedProduct.price)}</strong>
            </div>
            <div className="detail-bottom">
              <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
              <div className="detail-actions">
                <button className="action-button outline-button" onClick={() => toast('Страница бренда будет подключена к каталогу')}><Icon name="external" />Перейти к бренду {selectedProduct.brand}</button>
                <button className={'round-action ' + (compare.includes(selectedProduct.id) ? 'active' : '')} aria-label="Сравнить" onClick={() => toggleCompare(selectedProduct.id)}><Icon name="compare" /></button>
                <button className={'round-action ' + (favorites.includes(selectedProduct.id) ? 'active' : '')} aria-label="В избранное" onClick={() => toggleFavorite(selectedProduct.id)}><Icon name="heart" /></button>
                <button className="action-button dark-button" onClick={() => addToCart(selectedProduct.id)}><Icon name="cart" />Добавить в корзину</button>
              </div>
            </div>
          </section>
        )}

        {page === 'cart' && (
          <section className="cart-screen">
            <h1>Корзина</h1>
            <div className="cart-layout">
              <div className="cart-products">
                {cart.length === 0 ? <p className="empty-cart">В корзине пока нет товаров.</p> : cart.map((id, index) => {
                  const item = products.find(product => product.id === id) || products[0];
                  return (
                    <article className="cart-product" key={index}>
                      <div className="cart-product-image"><BatteryArt compact /></div>
                      <div className="cart-product-info"><strong>{item.title}</strong><b>{formatPrice(item.price)}</b></div>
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
                <button className={'delivery-option unavailable ' + (delivery === 'courier' ? 'chosen' : '')} onClick={() => setDelivery('courier')}>
                  <strong>Доставка и ПВЗ</strong><span>Временно недоступно</span>
                </button>
                <div className="checkout-actions">
                  <button className="promo-button" onClick={() => toast('Поле промокода появится после подключения оформления')}>Промокод</button>
                  <button className="action-button dark-button" disabled={!cart.length} onClick={() => toast('Оформление заказа подключим на этапе backend')}><Icon name="external" />Оформить заказ</button>
                </div>
              </aside>
            </div>
            <div className="cart-bottom">
              <button className="action-button blue-button" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button>
              <button className="clear-button" onClick={() => setCart([])}><Icon name="trash" />Очистить</button>
            </div>
          </section>
        )}

        {page === 'login' && (
          <section className="simple-screen">
            <div className="simple-card">
              <p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p>
              <h1>Вход</h1>
              <p>Войдите, чтобы управлять заказами и избранным.</p>
              <input placeholder="Электронная почта" type="email" />
              <input placeholder="Пароль" type="password" />
              <button className="action-button blue-button" onClick={() => toast('Авторизация подключается на этапе backend')}>Продолжить</button>
            </div>
          </section>
        )}

        {page === 'favorites' && (
          <section className="simple-screen"><div className="simple-card wide-card"><p className="eyebrow">ВАШИ ТОВАРЫ</p><h1>Избранное</h1>
            {favorites.length ? <div className="compact-list">{favorites.map(id => <button key={id} onClick={() => chooseProduct(id)}>{products[id - 1].title} <span>{formatPrice(products[id - 1].price)}</span></button>)}</div> : <p>Вы пока не добавили товары в избранное.</p>}
          </div></section>
        )}

        {page === 'compare' && (
          <section className="simple-screen"><div className="simple-card wide-card"><p className="eyebrow">СРАВНЕНИЕ ТОВАРОВ</p><h1>Сравнение</h1>
            {compare.length ? <div className="compact-list">{compare.map(id => <button key={id} onClick={() => chooseProduct(id)}>{products[id - 1].title} <span>{formatPrice(products[id - 1].price)}</span></button>)}</div> : <p>Добавьте товары к сравнению из каталога или карточки товара.</p>}
          </div></section>
        )}
      </main>

      {cityModal && (
        <div className="modal-backdrop" onClick={() => setCityModal(false)}>
          <div className="city-modal" onClick={event => event.stopPropagation()}>
            <button className="popover-close" onClick={() => setCityModal(false)} aria-label="Закрыть"><Icon name="close" /></button>
            <p className="eyebrow">ВАШ ГОРОД</p><h2>Выберите город</h2>
            {['Москва', 'Санкт-Петербург', 'Казань', 'Екатеринбург'].map(item => <button key={item} onClick={() => { setCity(item); setCityModal(false); }}>{item}{city === item && <Icon name="check" />}</button>)}
          </div>
        </div>
      )}

      {notice && <div className="toast" role="status">{notice}</div>}
      <footer className="site-footer"><span>бинот</span><span>Запчасти и комплектующие</span><span>© 2026</span></footer>
    </div>
  );
}

export default App;
