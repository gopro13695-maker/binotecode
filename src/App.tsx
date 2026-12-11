import { useMemo, useState } from 'react';

const categories = [
  { title: 'Материнские платы', tone: 'board', mark: 'MB' },
  { title: 'Корпусные детали', tone: 'case', mark: 'CASE' },
  { title: 'Клавиатуры', tone: 'keyboard', mark: '⌨' },
  { title: 'Блоки питания', tone: 'power', mark: '⚡' },
  { title: 'Вентиляторы и кулеры', tone: 'cooling', mark: '◉' },
  { title: 'Шлейфы', tone: 'cable', mark: '〰' },
  { title: 'Аккумуляторы', tone: 'battery', mark: '▰' },
  { title: 'Экраны и матрицы', tone: 'screen', mark: '▣' },
];

const products = [
  { id: 1, title: 'Аккумулятор для ноутбука Acer', code: 'AC-5210', price: 3200, detail: '11.4 В · 5200 мА·ч' },
  { id: 2, title: 'Аккумулятор Acer Aspire', code: 'AS-4402', price: 2850, detail: '10.8 В · 4400 мА·ч' },
  { id: 3, title: 'Батарея для Acer TravelMate', code: 'TM-7820', price: 4100, detail: '14.8 В · 7800 мА·ч' },
  { id: 4, title: 'Аккумулятор Acer Swift', code: 'SF-3900', price: 3650, detail: '11.4 В · 3900 мА·ч' },
];

type Page = 'home' | 'catalog' | 'products' | 'product' | 'cart' | 'login';

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    search: 'M20 20l-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
    pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z M12 10a2 2 0 1 0 0-.01',
    heart: 'M20.8 8.8c0 5.2-8.8 10-8.8 10S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z',
    user: 'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    cart: 'M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 8H6M10 21h.01M18 21h.01',
    menu: 'M4 7h16M4 12h16M4 17h16',
    phone: 'M7 3h3l2 5-2 2a14 14 0 0 0 4 4l2-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2Z',
    close: 'M18 6 6 18M6 6l12 12',
    back: 'M19 12H5M12 19l-7-7 7-7',
    plus: 'M12 5v14M5 12h14',
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name] || paths.search} /></svg>;
}

function App() {
  const [page, setPage] = useState<Page>('home');
  const [category, setCategory] = useState('Аккумуляторы');
  const [selected, setSelected] = useState(products[0]);
  const [cart, setCart] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('Москва');
  const [notice, setNotice] = useState('');
  const count = cart.length;
  const visibleProducts = useMemo(() => products.filter(p => p.title.toLowerCase().includes(query.toLowerCase()) || p.code.toLowerCase().includes(query.toLowerCase())), [query]);

  function addToCart(id: number) {
    setCart(current => [...current, id]);
    setNotice('Товар добавлен в корзину');
    window.setTimeout(() => setNotice(''), 2200);
  }

  return <div className="app-shell">
    <header className="site-header">
      <button className="wordmark" onClick={() => setPage('home')}>бинот</button>
      <div className="header-controls">
        <button className="pill city-pill" onClick={() => setCity(city === 'Москва' ? 'Санкт-Петербург' : 'Москва')}><Icon name="pin" />{city}</button>
        <label className="search-pill"><Icon name="search" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Поиск" /></label>
        <button className="icon-pill" aria-label="Избранное"><Icon name="heart" /></button>
        <button className="icon-pill hide-small" aria-label="Позвонить"><Icon name="phone" /></button>
        <button className="pill login-pill" onClick={() => setPage('login')}><Icon name="user" /><span>Войти</span></button>
      </div>
    </header>

    <main>
      {page === 'home' && <>
        <section className="category-grid" aria-label="Категории товаров">
          {categories.map((item, index) => <button key={item.title} className={`category-card ${item.tone}`} onClick={() => { setCategory(item.title); setPage('catalog'); }}>
            <span className="category-mark">{item.mark}</span><span className="category-title">{item.title}</span><span className="category-number">0{index + 1}</span>
          </button>)}
        </section>
        <div className="bottom-actions"><button className="action-button primary" onClick={() => setPage('catalog')}><Icon name="menu" />Открыть каталог</button><button className="action-button dark" onClick={() => setPage('cart')}><Icon name="cart" />Корзина{count > 0 && <b className="count">{count}</b>}</button></div>
      </>}

      {page === 'catalog' && <section className="content-page">
        <div className="page-heading"><button className="back-button" onClick={() => setPage('home')}><Icon name="back" /></button><div><p className="eyebrow">КАТАЛОГ</p><h1>Выберите категорию</h1></div></div>
        <div className="catalog-layout"><nav className="category-nav">{categories.map(item => <button className={category === item.title ? 'active' : ''} key={item.title} onClick={() => setCategory(item.title)}>{item.title}<span>→</span></button>)}</nav><div className="brand-panel"><h2>{category}</h2><p>Выберите производителя</p><div className="brand-grid">{['Acer','Apple','Dell','Honor','Lenovo','Toshiba','Panasonic','Samsung','LG','Xiaomi','Fujitsu Siemens','Clevo','Sony','MSI','DNS'].map(brand => <button key={brand} onClick={() => { setCategory(category + ' ' + brand); setPage('products'); }}>{brand}<span>↗</span></button>)}</div></div></div>
      </section>}

      {page === 'products' && <section className="content-page">
        <div className="page-heading"><button className="back-button" onClick={() => setPage('catalog')}><Icon name="back" /></button><div><p className="eyebrow">КАТАЛОГ / {category.toUpperCase()}</p><h1>{category}</h1></div></div>
        <div className="product-grid">{visibleProducts.map(p => <button className="product-card" key={p.id} onClick={() => { setSelected(p); setPage('product'); }}><div className="product-art battery-art"><span>+</span></div><div className="product-info"><small>АРТИКУЛ {p.code}</small><strong>{p.title}</strong><span>{p.detail}</span><b>{p.price.toLocaleString('ru-RU')} ₽</b></div></button>)}</div>
      </section>}

      {page === 'product' && <section className="content-page product-detail-page">
        <div className="page-heading"><button className="back-button" onClick={() => setPage('products')}><Icon name="back" /></button><div><p className="eyebrow">КАТАЛОГ / АККУМУЛЯТОРЫ ACER</p><h1>{selected.title}</h1></div></div>
        <div className="detail-layout"><div className="detail-art battery-art"><span>+</span></div><div className="detail-info"><h2>{selected.title}</h2><p>Артикул: {selected.code}</p><p>Характеристики: {selected.detail}</p><strong>{selected.price.toLocaleString('ru-RU')} ₽</strong><button className="action-button primary" onClick={() => addToCart(selected.id)}><Icon name="cart" />Добавить в корзину</button></div></div>
      </section>}

      {page === 'cart' && <section className="content-page"><div className="page-heading"><button className="back-button" onClick={() => setPage('home')}><Icon name="back" /></button><div><p className="eyebrow">ВАШ ЗАКАЗ</p><h1>Корзина</h1></div></div><div className="cart-layout"><div className="cart-items">{cart.length === 0 ? <p className="empty-state">В корзине пока нет товаров.</p> : cart.map((id, i) => { const p = products.find(x => x.id === id)!; return <div className="cart-row" key={i}><div className="mini-art battery-art">+</div><div><b>{p.title}</b><small>{p.code}</small></div><strong>{p.price.toLocaleString('ru-RU')} ₽</strong><button onClick={() => setCart(c => c.filter((_, n) => n !== i))} aria-label="Удалить"><Icon name="close" /></button></div>; })}</div><aside className="cart-summary"><h2>Ваш заказ</h2><p>Товаров <b>{count}</b></p><p>Итого <b>{cart.reduce((sum,id) => sum + (products.find(p => p.id === id)?.price || 0),0).toLocaleString('ru-RU')} ₽</b></p><button className="action-button primary" disabled={!count}>Перейти к оформлению</button></aside></div></section>}

      {page === 'login' && <section className="login-page"><div className="login-card"><p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p><h1>Вход</h1><p>Войдите, чтобы управлять заказами и избранным.</p><input placeholder="Электронная почта" type="email" /><input placeholder="Пароль" type="password" /><button className="action-button primary" onClick={() => setNotice('Авторизация будет подключена на этапе backend')}>Продолжить</button><button className="text-button" onClick={() => setPage('home')}>Вернуться на главную</button></div></section>}
    </main>
    {notice && <div className="toast">{notice}</div>}
    <footer><span>бинот</span><span>Запчасти и комплектующие</span><span>© 2026</span></footer>
  </div>;
}

export default App;
