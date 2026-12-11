import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox, Field, StatusBadge } from '../components/ui';
import { dateOnly, money, OFFER_STATUS } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Offer, OfferStatus } from '../types';

export function OffersPage() {
  const [status, setStatus] = useState<'' | OfferStatus>('');
  const [q, setQ] = useState('');
  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (q.trim()) p.set('q', q.trim());
    return p.toString();
  }, [status, q]);
  const { data, error } = useFetch<Offer[]>(`/offers${query ? `?${query}` : ''}`);

  return (
    <>
      <div className="page-head">
        <h1>Ofertas</h1>
        <Link className="btn btn-primary" to="/offers/new">
          Nueva oferta
        </Link>
      </div>
      <div className="filters card">
        <Field label="Estado">
          <select value={status} onChange={(e) => setStatus(e.target.value as OfferStatus | '')} aria-label="Filtrar ofertas por estado">
            <option value="">Todos</option>
            {Object.entries(OFFER_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Buscar">
          <input placeholder="Cliente, documento o n.º de oferta" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ofertas" />
        </Field>
      </div>
      <ErrorBox message={error} />
      <div className="card table-wrap">
        <table className="table" data-testid="offers-table">
          <thead>
            <tr>
              <th>Oferta</th>
              <th>Cliente</th>
              <th>Lote</th>
              <th className="num">Precio final</th>
              <th className="num">Recaudado</th>
              <th>Estado</th>
              <th>Fecha</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link to={`/offers/${o.id}`}>{o.offerNumber}</Link>
                </td>
                <td>
                  {o.clientName}
                  <div className="muted small">{o.clientDocument}</div>
                </td>
                <td>
                  {o.lotBlock}-{o.lotNumber}
                </td>
                <td className="num">{money(o.finalPrice)}</td>
                <td className="num">{money(o.paidTotal)}</td>
                <td>
                  <StatusBadge status={o.status} />
                </td>
                <td>{dateOnly(o.createdAt)}</td>
              </tr>
            ))}
            {data?.length === 0 && (
              <tr>
                <td colSpan={7} className="muted center">
                  No hay ofertas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
