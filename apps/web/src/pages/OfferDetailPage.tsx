import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorBox, Kpi, StatusBadge } from '../components/ui';
import { api } from '../lib/api';
import { dateOnly, INSTALLMENT_KIND, money, moneyShort, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Offer } from '../types';

export function OfferDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: offer, error, setData } = useFetch<Offer>(`/offers/${id}`);
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <ErrorBox message={error} />;
  if (!offer) return <p className="muted">Cargando…</p>;

  async function run(action: 'accept' | 'abandon' | 'reopen') {
    try {
      setData(await api<Offer>(`/offers/${offer!.id}/${action}`, { method: 'POST' }));
      setActionError(null);
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  async function togglePaid(installmentId: string, paid: boolean) {
    const previous = offer!;
    // optimistic update: the checkbox reacts immediately, the server response then replaces the data
    setData({ ...previous, installments: previous.installments?.map((i) => (i.id === installmentId ? { ...i, paid } : i)) });
    try {
      setData(await api<Offer>(`/offers/${previous.id}/installments/${installmentId}/paid`, { method: 'PUT', body: { paid } }));
      setActionError(null);
    } catch (e) {
      setData(previous);
      setActionError((e as Error).message);
    }
  }

  async function remove() {
    if (!confirm('¿Eliminar esta oferta? Esta acción no se puede deshacer.')) return;
    try {
      await api(`/offers/${offer!.id}`, { method: 'DELETE' });
      navigate('/offers');
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  const installments = offer.installments ?? [];
  const paidCount = installments.filter((i) => i.paid).length;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/offers" className="muted small">
            ← Ofertas
          </Link>
          <h1>
            Oferta {offer.offerNumber} <StatusBadge status={offer.status} />
          </h1>
        </div>
        <div className="row">
          <button className="btn" onClick={() => import('../lib/offerPdf').then((m) => m.downloadOfferPdf(offer))}>
            Descargar PDF
          </button>
          {offer.status === 'pending' && (
            <button className="btn btn-primary" onClick={() => run('accept')}>
              Aceptar oferta
            </button>
          )}
          {offer.status !== 'abandoned' && (
            <button className="btn btn-ghost danger" onClick={() => run('abandon')}>
              Marcar abandonada
            </button>
          )}
          {offer.status === 'abandoned' && (
            <button className="btn" onClick={() => run('reopen')}>
              Reabrir
            </button>
          )}
          {user?.role === 'admin' && offer.status !== 'accepted' && (
            <button className="btn btn-ghost danger" onClick={remove}>
              Eliminar
            </button>
          )}
        </div>
      </div>
      <ErrorBox message={actionError} />

      <div className="kpis">
        <Kpi label="Precio final" value={moneyShort(offer.finalPrice)} sub={`Lista ${money(offer.listPrice)}`} />
        <Kpi label="Recaudado" value={moneyShort(offer.paidTotal)} sub={`${paidCount} de ${installments.length} cuotas`} />
        <Kpi label="Saldo" value={moneyShort(offer.finalPrice - offer.paidTotal)} />
        <Kpi label="Lote" value={`${offer.lotBlock}-${offer.lotNumber}`} sub={offer.lotAreaM2 ? `${number(offer.lotAreaM2)} m²` : undefined} />
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Cliente</h2>
          <dl className="summary">
            <dt>Nombre</dt>
            <dd>{offer.clientName}</dd>
            <dt>Documento</dt>
            <dd>{offer.clientDocument}</dd>
            <dt>Correo</dt>
            <dd>{offer.clientEmail ?? '—'}</dd>
            <dt>Teléfono</dt>
            <dd>{offer.clientPhone ?? '—'}</dd>
            <dt>Asesor</dt>
            <dd>{offer.createdByName ?? '—'}</dd>
            <dt>Notas</dt>
            <dd>{offer.notes ?? '—'}</dd>
          </dl>
        </section>
        <section className="card">
          <h2>Condiciones</h2>
          <dl className="summary">
            <dt>Descuento</dt>
            <dd>{offer.discountType === 'none' ? 'Sin descuento' : offer.discountType === 'percent' ? `${number(offer.discountValue)} %` : money(offer.discountValue)}</dd>
            <dt>Separación</dt>
            <dd>{money(offer.separationAmount)}</dd>
            <dt>Cuota inicial</dt>
            <dd>{number(offer.initialPercent)} % en {offer.initialInstallments} cuotas</dd>
            <dt>Financiación</dt>
            <dd>{offer.ordinaryInstallments} cuotas ordinarias</dd>
            <dt>Inicio</dt>
            <dd>{dateOnly(offer.startDate)}</dd>
          </dl>
        </section>
      </div>

      <section className="card">
        <h2>Plan de pagos</h2>
        {offer.status !== 'accepted' && <p className="muted">Los pagos se registran cuando la oferta está aceptada.</p>}
        <div className="table-wrap">
          <table className="table compact" data-testid="installments-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Concepto</th>
                <th>Fecha</th>
                <th className="num">Valor</th>
                <th>Pagada</th>
              </tr>
            </thead>
            <tbody>
              {installments.map((i) => (
                <tr key={i.id} className={!i.paid && i.dueDate < today && offer.status === 'accepted' ? 'overdue' : ''}>
                  <td>{i.seq}</td>
                  <td>{INSTALLMENT_KIND[i.kind]}</td>
                  <td>{dateOnly(i.dueDate)}</td>
                  <td className="num">{money(i.amount)}</td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Cuota ${i.seq} pagada`}
                      checked={i.paid}
                      disabled={offer.status !== 'accepted'}
                      onChange={(e) => togglePaid(i.id, e.target.checked)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
