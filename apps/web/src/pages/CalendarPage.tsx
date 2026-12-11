import { FormEvent, useMemo, useState } from 'react';
import { useAuth } from '../auth';
import { ErrorBox, Field } from '../components/ui';
import { api } from '../lib/api';
import { useFetch } from '../lib/useFetch';
import type { Appointment, Lot } from '../types';

function localInputValue(d: Date): string {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
}

export function CalendarPage() {
  const { user } = useAuth();
  const { data, error, reload } = useFetch<Appointment[]>('/appointments');
  const { data: lots } = useFetch<Lot[]>('/lots');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(10, 0, 0, 0);
    return localInputValue(d);
  });
  const [duration, setDuration] = useState('60');
  const [clientName, setClientName] = useState('');
  const [lotId, setLotId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of data ?? []) {
      const key = new Date(a.startsAt).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()];
  }, [data]);

  async function add(e: FormEvent) {
    e.preventDefault();
    try {
      await api('/appointments', {
        body: {
          title: title.trim(),
          // the input holds local time; send it as an absolute instant (UTC) to the API
          startsAt: new Date(startsAt).toISOString(),
          durationMinutes: Number(duration),
          clientName: clientName.trim() || undefined,
          lotId: lotId || undefined,
        },
      });
      setTitle('');
      setClientName('');
      setLotId('');
      setFormError(null);
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  async function remove(a: Appointment) {
    if (!confirm(`¿Eliminar la cita "${a.title}"?`)) return;
    try {
      await api(`/appointments/${a.id}`, { method: 'DELETE' });
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  return (
    <>
      <h1>Calendario comercial</h1>
      <div className="grid-2">
        <section className="card">
          <h2>Próximas citas</h2>
          <ErrorBox message={error} />
          {grouped.length === 0 && <p className="muted">No hay citas programadas.</p>}
          {grouped.map(([day, items]) => (
            <div key={day} className="day">
              <h3>{day}</h3>
              <ul className="agenda">
                {items.map((a) => (
                  <li key={a.id}>
                    <time>{new Date(a.startsAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</time>
                    <div>
                      <b>{a.title}</b>
                      <div className="muted small">
                        {[a.clientName, a.lotBlock ? `Lote ${a.lotBlock}-${a.lotNumber}` : null, `${a.durationMinutes} min`].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {(user?.role === 'admin' || a.createdBy === user?.id) && (
                      <button className="btn btn-small btn-ghost danger" onClick={() => remove(a)}>
                        Eliminar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        <section className="card">
          <h2>Agendar cita</h2>
          <form className="form-grid" onSubmit={add}>
            <ErrorBox message={formError} />
            <Field label="Título">
              <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} placeholder="Visita al proyecto" />
            </Field>
            <Field label="Fecha y hora">
              <input name="startsAt" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
            </Field>
            <Field label="Duración">
              <select value={duration} onChange={(e) => setDuration(e.target.value)}>
                {[15, 30, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Cliente">
              <input name="clientName" value={clientName} onChange={(e) => setClientName(e.target.value)} />
            </Field>
            <Field label="Lote (opcional)">
              <select value={lotId} onChange={(e) => setLotId(e.target.value)}>
                <option value="">Ninguno</option>
                {lots?.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.block}-{l.number}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-actions">
              <button className="btn btn-primary">Agendar</button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
