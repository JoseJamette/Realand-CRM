import { FormEvent, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorBox, Field, Modal, StatusBadge } from '../components/ui';
import { api } from '../lib/api';
import { LOT_STATUS, money, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Lot, LotStatus } from '../types';

interface LotForm {
  block: string;
  number: string;
  areaM2: string;
  price: string;
  registration: string;
  notes: string;
}

const emptyForm: LotForm = { block: '', number: '', areaM2: '', price: '', registration: '', notes: '' };

export function LotsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [block, setBlock] = useState('');
  const [status, setStatus] = useState<'' | LotStatus>('');
  const [q, setQ] = useState('');

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (block) p.set('block', block);
    if (status) p.set('status', status);
    if (q.trim()) p.set('q', q.trim());
    return p.toString();
  }, [block, status, q]);

  const { data: lots, error, reload } = useFetch<Lot[]>(`/lots${query ? `?${query}` : ''}`);
  const { data: blocks, reload: reloadBlocks } = useFetch<string[]>('/lots/blocks');

  const [editing, setEditing] = useState<Lot | 'new' | null>(null);
  const [form, setForm] = useState<LotForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function openForm(lot: Lot | 'new') {
    setEditing(lot);
    setFormError(null);
    setForm(
      lot === 'new'
        ? emptyForm
        : {
            block: lot.block,
            number: lot.number,
            areaM2: String(lot.areaM2),
            price: String(lot.price),
            registration: lot.registration ?? '',
            notes: lot.notes ?? '',
          },
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const body = {
      block: form.block.trim(),
      number: form.number.trim(),
      areaM2: Number(form.areaM2),
      price: Number(form.price),
      registration: form.registration.trim() || undefined,
      notes: form.notes.trim() || undefined,
    };
    try {
      if (editing === 'new') await api('/lots', { body });
      else if (editing) await api(`/lots/${editing.id}`, { method: 'PATCH', body });
      setEditing(null);
      await Promise.all([reload(), reloadBlocks()]);
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  async function remove(lot: Lot) {
    if (!confirm(`¿Eliminar el lote ${lot.block}-${lot.number}? Esta acción no se puede deshacer.`)) return;
    try {
      await api(`/lots/${lot.id}`, { method: 'DELETE' });
      await reload();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  async function exportCsv() {
    const csv = await api<string>('/lots/export.csv', { raw: true });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'lotes.csv' });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importCsv(file: File) {
    try {
      const res = await api<{ created: number; updated: number; skipped: number; errors: { line: number; message: string }[] }>('/lots/import', {
        body: { csv: await file.text() },
      });
      setNotice(
        `Importación: ${res.created} creados, ${res.updated} actualizados, ${res.skipped} omitidos.` +
          (res.errors.length ? ` Avisos: ${res.errors.map((e) => (e.line ? `línea ${e.line}: ` : '') + e.message).join('; ')}` : ''),
      );
      await Promise.all([reload(), reloadBlocks()]);
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Inventario de lotes</h1>
        <div className="row">
          <button className="btn" onClick={exportCsv}>
            Exportar CSV
          </button>
          {isAdmin && (
            <>
              <button className="btn" onClick={() => fileRef.current?.click()}>
                Importar CSV
              </button>
              <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} />
              <button className="btn btn-primary" onClick={() => openForm('new')}>
                Nuevo lote
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="notice" role="status">
          {notice} <button className="btn-icon" onClick={() => setNotice(null)} aria-label="Cerrar aviso">×</button>
        </div>
      )}

      <div className="filters card">
        <Field label="Manzana">
          <select value={block} onChange={(e) => setBlock(e.target.value)} aria-label="Filtrar por manzana">
            <option value="">Todas</option>
            {blocks?.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Estado">
          <select value={status} onChange={(e) => setStatus(e.target.value as LotStatus | '')} aria-label="Filtrar por estado">
            <option value="">Todos</option>
            {Object.entries(LOT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Buscar">
          <input placeholder="N.º de lote, matrícula o nota" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar lotes" />
        </Field>
      </div>

      <ErrorBox message={error} />
      <div className="card table-wrap">
        <table className="table" data-testid="lots-table">
          <thead>
            <tr>
              <th>Lote</th>
              <th className="num">Área</th>
              <th className="num">Precio</th>
              <th className="num">Valor m²</th>
              <th>Matrícula</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lots?.map((l) => (
              <tr key={l.id}>
                <td>
                  <b>
                    {l.block}-{l.number}
                  </b>
                  {l.notes && <div className="muted small">{l.notes}</div>}
                </td>
                <td className="num">{number(l.areaM2)} m²</td>
                <td className="num">{money(l.price)}</td>
                <td className="num">{money(l.pricePerM2)}</td>
                <td>{l.registration ?? '—'}</td>
                <td>
                  <StatusBadge status={l.status} />
                </td>
                <td className="actions">
                  {(l.status === 'available' || l.status === 'offered') && (
                    <Link className="btn btn-small" to={`/offers/new?lot=${l.id}`}>
                      Ofertar
                    </Link>
                  )}
                  {isAdmin && (
                    <>
                      <button className="btn btn-small btn-ghost" onClick={() => openForm(l)}>
                        Editar
                      </button>
                      <button className="btn btn-small btn-ghost danger" onClick={() => remove(l)}>
                        Eliminar
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {lots?.length === 0 && (
              <tr>
                <td colSpan={7} className="muted center">
                  No hay lotes que coincidan con los filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'Nuevo lote' : `Editar lote ${editing.block}-${editing.number}`} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="form-grid">
            <ErrorBox message={formError} />
            <Field label="Manzana">
              <input name="block" value={form.block} onChange={(e) => setForm({ ...form, block: e.target.value })} required />
            </Field>
            <Field label="Número de lote">
              <input name="number" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} required />
            </Field>
            <Field label="Área (m²)">
              <input name="areaM2" type="number" step="0.01" min="0.01" value={form.areaM2} onChange={(e) => setForm({ ...form, areaM2: e.target.value })} required />
            </Field>
            <Field label="Precio (COP)" hint="Pesos colombianos, sin decimales">
              <input name="price" type="number" step="1" min="1" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required />
            </Field>
            <Field label="Matrícula inmobiliaria">
              <input name="registration" value={form.registration} onChange={(e) => setForm({ ...form, registration: e.target.value })} />
            </Field>
            <Field label="Notas">
              <input name="notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancelar
              </button>
              <button className="btn btn-primary">Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
