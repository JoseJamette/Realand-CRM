import { FormEvent, useState } from 'react';
import { useAuth } from '../auth';
import { ErrorBox, Field } from '../components/ui';
import { api } from '../lib/api';
import { dateOnly } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Role, User } from '../types';

export function UsersPage() {
  const { user: me } = useAuth();
  const { data, error, reload } = useFetch<User[]>('/users');
  const [form, setForm] = useState({ username: '', fullName: '', password: '', role: 'advisor' as Role });
  const [formError, setFormError] = useState<string | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await api('/users', { body: { ...form, username: form.username.trim().toLowerCase(), fullName: form.fullName.trim() } });
      setForm({ username: '', fullName: '', password: '', role: 'advisor' });
      setFormError(null);
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  async function patch(u: User, body: Partial<User>) {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body });
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  async function remove(u: User) {
    if (!confirm(`¿Eliminar al usuario ${u.username}?`)) return;
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  return (
    <>
      <h1>Usuarios y roles</h1>
      <ErrorBox message={error ?? formError} />
      <div className="grid-2">
        <section className="card table-wrap">
          <table className="table" data-testid="users-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Activo</th>
                <th>Creado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data?.map((u) => (
                <tr key={u.id}>
                  <td>
                    <b>{u.username}</b>
                    <div className="muted small">{u.fullName}</div>
                  </td>
                  <td>
                    <select value={u.role} disabled={u.id === me?.id} onChange={(e) => patch(u, { role: e.target.value as Role })} aria-label={`Rol de ${u.username}`}>
                      <option value="advisor">Asesor</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={u.isActive}
                      disabled={u.id === me?.id}
                      onChange={(e) => patch(u, { isActive: e.target.checked })}
                      aria-label={`${u.username} activo`}
                    />
                  </td>
                  <td>{dateOnly(u.createdAt)}</td>
                  <td>
                    {u.id !== me?.id && (
                      <button className="btn btn-small btn-ghost danger" onClick={() => remove(u)}>
                        Eliminar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2>Nuevo usuario</h2>
          <form className="form-grid" onSubmit={create}>
            <Field label="Usuario" hint="Minúsculas, números, punto, guion">
              <input name="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required pattern="[a-zA-Z0-9._\-]{3,32}" />
            </Field>
            <Field label="Nombre completo">
              <input name="fullName" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </Field>
            <Field label="Contraseña" hint="Mínimo 8 caracteres">
              <input name="password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
            </Field>
            <Field label="Rol">
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                <option value="advisor">Asesor</option>
                <option value="admin">Administrador</option>
              </select>
            </Field>
            <div className="form-actions">
              <button className="btn btn-primary">Crear usuario</button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
