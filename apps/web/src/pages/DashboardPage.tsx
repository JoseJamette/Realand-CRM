import { Link } from 'react-router-dom';
import { ErrorBox, Kpi } from '../components/ui';
import { dateOnly, LOT_STATUS, money, moneyShort } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Dashboard, LotStatus } from '../types';

const ORDER: LotStatus[] = ['available', 'offered', 'separated', 'sold'];

export function DashboardPage() {
  const { data, error } = useFetch<Dashboard>('/dashboard');
  if (error) return <ErrorBox message={error} />;
  if (!data) return <p className="muted">Cargando…</p>;

  return (
    <>
      <h1>Panel financiero</h1>
      <div className="kpis">
        <Kpi label="Valor proyectado" value={moneyShort(data.projectedValue)} sub={`${data.totalLots} lotes en inventario`} />
        <Kpi label="Valor alcanzado" value={moneyShort(data.achievedValue)} sub="Ofertas aceptadas" />
        <Kpi label="Recaudado" value={moneyShort(data.collectedValue)} sub="Cuotas marcadas como pagadas" />
        <Kpi label="Avance de ventas" value={`${data.progressPercent.toLocaleString('es-CO')} %`} sub="Lotes separados o vendidos" />
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Inventario por estado</h2>
          <div className="stacked" aria-label="Distribución por estado">
            {ORDER.map((s) =>
              data.byStatus[s] ? (
                <div key={s} className={`seg seg-${s}`} style={{ flex: data.byStatus[s] }} title={`${LOT_STATUS[s]}: ${data.byStatus[s]}`} />
              ) : null,
            )}
          </div>
          <ul className="legend">
            {ORDER.map((s) => (
              <li key={s}>
                <span className={`dot seg-${s}`} />
                {LOT_STATUS[s]} <b>{data.byStatus[s]}</b>
              </li>
            ))}
          </ul>
          <h3>Avance por manzana</h3>
          {data.byBlock.map((b) => (
            <div key={b.block} className="bar-row">
              <span>Manzana {b.block}</span>
              <div className="bar">
                <div style={{ width: `${(b.committed / b.total) * 100}%` }} />
              </div>
              <span className="muted">
                {b.committed}/{b.total}
              </span>
            </div>
          ))}
        </section>

        <section className="card">
          <h2>Cuotas de los próximos 30 días</h2>
          {data.upcomingInstallments.length === 0 ? (
            <p className="muted">No hay cuotas pendientes en los próximos 30 días.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Lote</th>
                  <th className="num">Valor</th>
                </tr>
              </thead>
              <tbody>
                {data.upcomingInstallments.map((u, i) => (
                  <tr key={i}>
                    <td>{dateOnly(u.dueDate)}</td>
                    <td>
                      <Link to={`/offers/${u.offerId}`}>{u.clientName}</Link>
                    </td>
                    <td>{u.lot}</td>
                    <td className="num">{money(u.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
