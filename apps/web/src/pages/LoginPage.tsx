import { FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorBox, Field } from '../components/ui';
import { useTheme } from '../components/Layout';

export function LoginPage() {
  const { user, login } = useAuth();
  useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError((err as Error).message === 'Invalid credentials' ? 'Usuario o contraseña incorrectos' : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="brand brand-lg">
          <img src="/favicon.svg" alt="" width={40} height={40} />
          <span>
            Realand <b>CRM</b> <small>Lite</small>
          </span>
        </div>
        <p className="muted">Inventario, ofertas y planes de pago para proyectos de lotes.</p>
        <ErrorBox message={error} />
        <Field label="Usuario">
          <input name="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </Field>
        <Field label="Contraseña">
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Ingresando…' : 'Ingresar'}
        </button>
        <small className="muted center">Código abierto · MIT · v{__APP_VERSION__}</small>
      </form>
    </div>
  );
}
