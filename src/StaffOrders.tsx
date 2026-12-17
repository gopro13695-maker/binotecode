import { useEffect, useState } from 'react';
import { apiRequest } from './api';
import { formatDate, orderStatus, paymentStatus } from './shop-data';
import type { Order, OrderDetails } from './shop-data';

const nextStatus: Record<string, { status: string; label: string }> = {
  confirmed: { status: 'processing', label: 'Начать обработку' },
  processing: { status: 'shipped', label: 'Отметить отправку' },
  shipped: { status: 'delivered', label: 'Отметить получение' },
};
const money = (kopecks: number) => (kopecks / 100).toLocaleString('ru-RU') + ' ₽';

export default function StaffOrders({ canUpdate }: { canUpdate: boolean }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [openId, setOpenId] = useState('');
  const [detail, setDetail] = useState<OrderDetails | null>(null);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [provider, setProvider] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: Order[] }>('/admin/orders?limit=100', { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) { setOrders(result.items); setError(''); }
    }).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Не удалось загрузить заказы'); });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!openId) return;
    const controller = new AbortController();
    setDetailError('');
    apiRequest<OrderDetails>('/admin/orders/' + encodeURIComponent(openId), { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setDetail(result);
    }).catch(error => { if (!controller.signal.aborted) setDetailError(error instanceof Error ? error.message : 'Не удалось открыть заказ'); });
    return () => controller.abort();
  }, [openId, reload]);

  const selected = detail?.order.id === openId ? detail : null;
  const transition = selected && canUpdate ? nextStatus[selected.order.status] : undefined;
  const filtered = orders?.filter(order => order.order_number.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')));
  return <section className="staff-orders">
    <div className="admin-heading"><div><h1>Заказы</h1><p>До 100 последних заказов магазина</p></div><button className="admin-outline-button" onClick={() => setReload(value => value + 1)}>Обновить</button></div>
    <label className="staff-order-search">Поиск по номеру заказа<input value={query} onChange={event => setQuery(event.target.value)} /></label>
    {error ? <p className="admin-error" role="alert">{error}</p> : !orders ? <p role="status">Загружаем заказы…</p> : !filtered?.length && <p>Заказы не найдены.</p>}
    <div className="staff-order-list">{filtered?.map(order => <article key={order.id} className="staff-order-card">
      <div><strong>№ {order.order_number}</strong><time>{formatDate(order.created_at)}</time></div>
      <span>{orderStatus(order.status)}</span>
      <span>{order.status === 'cancelled' && order.payment_status === 'pending' ? 'Не оплачен' : paymentStatus(order.payment_status)}</span>
      <strong>{money(order.total_kopecks)}</strong>
      <button className="admin-outline-button" disabled={busy} aria-expanded={openId === order.id} onClick={() => {
        setOpenId(current => current === order.id ? '' : order.id);
        setTrackingNumber(''); setProvider(''); setDetailError('');
      }}>{openId === order.id ? 'Свернуть' : 'Открыть'}</button>
      {openId === order.id && <div className="staff-order-details">
        {detailError && <p className="admin-error" role="alert">{detailError}</p>}
        {!selected && !detailError && <p role="status">Загружаем заказ…</p>}
        {selected && <>
          <h2>Состав заказа</h2>
          <ul>{selected.items.map(item => <li key={item.id}>{item.name_snapshot} · {item.sku_snapshot} · {item.quantity} шт. · {money(item.line_total_kopecks)}</li>)}</ul>
          {selected.order.comment && <p>Комментарий покупателя: {selected.order.comment}</p>}
          {transition && <form onSubmit={async event => {
            event.preventDefault();
            if (busy) return;
            setBusy(true); setDetailError('');
            const status=transition.status;
            try {
              await apiRequest('/admin/orders/' + encodeURIComponent(order.id) + '/status', {
                method:'PATCH', body: JSON.stringify({ status, ...(status === 'shipped' ? { provider, trackingNumber } : {}) }),
              });
              setReload(value => value + 1);
            } catch (error) { setDetailError(error instanceof Error ? error.message : 'Не удалось изменить статус'); }
            finally { setBusy(false); }
          }}>
            {transition.status === 'shipped' && <><label>Перевозчик (необязательно)<input value={provider} onChange={event => setProvider(event.target.value)} maxLength={100} /></label><label>Трек-номер (необязательно)<input value={trackingNumber} onChange={event => setTrackingNumber(event.target.value)} maxLength={160} /></label></>}
            <button type="submit" className="admin-light-button" disabled={busy}>{busy ? 'Сохраняем…' : transition.label}</button>
          </form>}
        </>}
      </div>}
    </article>)}</div>
  </section>;
}
