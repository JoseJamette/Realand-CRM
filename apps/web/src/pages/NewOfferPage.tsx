import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorBox, Field } from '../components/ui';
import { api } from '../lib/api';
import { dateOnly, INSTALLMENT_KIND, money, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { DiscountType, Lot, Offer, PaymentPlan } from '../types';

export interface OfferFormState {
  lotId: string;
  clientName: string;
  clientDocument: string;
  clientEmail: string;
  clientPhone: string;
  discountType: DiscountType;
  discountValue: string;
  separationAmount: string;
  initialPercent: string;
  initialInstallments: string;
  ordinaryInstallments: string;
  startDate: string;
  notes: string;
}

export const defaultOfferForm = (lotId = ''): OfferFormState => ({
  lotId,
  clientName: '',
  clientDocument: '',
  clientEmail: '',
  clientPhone: '',
  discountType: 'none',
  discountValue: '0',
  separationAmount: '5000000',
  initialPercent: '30',
  initialInstallments: '3',
  ordinaryInstallments: '24',
  startDate: new Date().toISOString().slice(0, 10),
  notes: '',
});

/** Converts the string-based form state into the API payload for the payment terms. */
export function toTermsPayload(f: OfferFormState) {
  return {
    lotId: f.lotId,
    discountType: f.discountType,
    discountValue: f.discountType === 'none' ? 0 : Number(f.discountValue || 0),
    separationAmount: Number(f.separationAmount),
    initialPercent: Number(f.initialPercent),
    initialInstallments: Number(f.initialInstallments),
    ordinaryInstallments: Number(f.ordinaryInstallments),
    startDate: f.startDate,
  };
}

export function NewOfferPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: lots } = useFetch<Lot[]>('/lots');
  const [form, setForm] = useState<OfferFormState>(() => defaultOfferForm(params.get('lot') ?? ''));
  const [plan, setPlan] = useState<PaymentPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const offerable = useMemo(() => lots?.filter((l) => l.status === 'available' || l.status === 'offered') ?? [], [lots]);
  const selected = lots?.find((l) => l.id === form.lotId);
  const terms = useMemo(() => toTermsPayload(form), [form]);
  const set = (k: keyof OfferFormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // live preview of the payment plan, debounced
  useEffect(() => {
    if (!terms.lotId) {
      setPlan(null);
      return;
    }
    const t = setTimeout(() => {
      api<PaymentPlan>('/offers/preview', { body: terms })
        .then((p) => {
          setPlan(p);
          setPlanError(null);
        })
        .catch((e) => {
          setPlan(null);
          setPlanError((e as Error).message);
        });
    }, 300);
    return () => clearTimeout(t);
  }, [terms]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSaveError(null);
    try {
      const offer = await api<Offer>('/offers', {
        body: {
          ...terms,
          clientName: form.clientName.trim(),
          clientDocument: form.clientDocument.trim(),
          clientEmail: form.clientEmail.trim() || undefined,
          clientPhone: form.clientPhone.trim() || undefined,
          notes: form.notes.trim() || undefined,
        },
      });
      navigate(`/offers/${offer.id}`);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Nueva oferta</h1>
      <form className="grid-2" onSubmit={submit}>
        <section className="card form-grid">
          <h2 className="span-2">Lote y cliente</h2>
          <Field label="Lote">
            <select name="lotId" value={form.lotId} onChange={set('lotId')} required>
              <option value="">Selecciona un lote…</option>
              {offerable.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.block}-{l.number} · {number(l.areaM2)} m² · {money(l.price)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Precio de lista">
            <input value={selected ? money(selected.price) : '—'} readOnly tabIndex={-1} />
          </Field>
          <Field label="Nombre del cliente">
            <input name="clientName" value={form.clientName} onChange={set('clientName')} required minLength={3} />
          </Field>
          <Field label="Documento de identidad">
            <input name="clientDocument" value={form.clientDocument} onChange={set('clientDocument')} required minLength={3} />
          </Field>
          <Field label="Correo">
            <input name="clientEmail" type="email" value={form.clientEmail} onChange={set('clientEmail')} />
          </Field>
          <Field label="Teléfono">
            <input name="clientPhone" value={form.clientPhone} onChange={set('clientPhone')} />
          </Field>

          <h2 className="span-2">Condiciones de pago</h2>
          <Field label="Descuento">
            <select name="discountType" value={form.discountType} onChange={set('discountType')}>
              <option value="none">Sin descuento</option>
              <option value="percent">Porcentaje</option>
              <option value="fixed">Valor fijo</option>
            </select>
          </Field>
          <Field label={form.discountType === 'percent' ? 'Descuento (%)' : 'Descuento (COP)'}>
            <input name="discountValue" type="number" min="0" step="any" value={form.discountValue} onChange={set('discountValue')} disabled={form.discountType === 'none'} />
          </Field>
          <Field label="Separación (COP)" hint="Primer pago, hace parte de la cuota inicial">
            <input name="separationAmount" type="number" min="1" step="1" value={form.separationAmount} onChange={set('separationAmount')} required />
          </Field>
          <Field label="Cuota inicial (%)">
            <input name="initialPercent" type="number" min="0.01" max="100" step="0.01" value={form.initialPercent} onChange={set('initialPercent')} required />
          </Field>
          <Field label="N.º de cuotas iniciales">
            <input name="initialInstallments" type="number" min="0" max="120" step="1" value={form.initialInstallments} onChange={set('initialInstallments')} required />
          </Field>
          <Field label="N.º de cuotas ordinarias">
            <input name="ordinaryInstallments" type="number" min="0" max="360" step="1" value={form.ordinaryInstallments} onChange={set('ordinaryInstallments')} required />
          </Field>
          <Field label="Fecha de separación">
            <input name="startDate" type="date" value={form.startDate} onChange={set('startDate')} required />
          </Field>
          <Field label="Notas">
            <input name="notes" value={form.notes} onChange={set('notes')} />
          </Field>
          <div className="span-2">
            <ErrorBox message={saveError} />
            <button className="btn btn-primary btn-block" disabled={busy || !plan}>
              {busy ? 'Guardando…' : 'Crear oferta'}
            </button>
          </div>
        </section>

        <section className="card" aria-live="polite">
          <h2>Plan de pagos</h2>
          {!form.lotId && <p className="muted">Selecciona un lote para calcular el plan.</p>}
          <ErrorBox message={planError} />
          {plan && (
            <>
              <dl className="summary" data-testid="plan-summary">
                <dt>Precio final</dt>
                <dd>{money(plan.finalPrice)}</dd>
                <dt>Descuento</dt>
                <dd>{money(plan.discountAmount)}</dd>
                <dt>Cuota inicial</dt>
                <dd>{money(plan.initialTotal)}</dd>
                <dt>Saldo financiado</dt>
                <dd>{money(plan.financedTotal)}</dd>
              </dl>
              <div className="table-wrap scroll-y">
                <table className="table compact" data-testid="plan-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Concepto</th>
                      <th>Fecha</th>
                      <th className="num">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.installments.map((i) => (
                      <tr key={i.seq}>
                        <td>{i.seq}</td>
                        <td>{INSTALLMENT_KIND[i.kind]}</td>
                        <td>{dateOnly(i.dueDate)}</td>
                        <td className="num">{money(i.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </form>
    </>
  );
}
