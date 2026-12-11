import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth';

type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('realand.theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('realand.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) };
}

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);

  const links = [
    { to: '/', label: 'Panel', end: true },
    { to: '/lots', label: 'Lotes' },
    { to: '/offers', label: 'Ofertas' },
    { to: '/calendar', label: 'Calendario' },
    ...(user?.role === 'admin' ? [{ to: '/users', label: 'Usuarios' }] : []),
  ];

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <span>
            Realand <b>CRM</b> <small>Lite</small>
          </span>
        </div>
        <nav onClick={() => setOpen(false)}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="me">
            <strong>{user?.fullName}</strong>
            <small>{user?.role === 'admin' ? 'Administrador' : 'Asesor comercial'}</small>
          </div>
          <div className="row">
            <button className="btn btn-ghost" onClick={toggle} aria-label="Cambiar tema">
              {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            </button>
            <button className="btn btn-ghost" onClick={logout}>
              Salir
            </button>
          </div>
          <small className="version">v{__APP_VERSION__}</small>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="btn-icon menu" onClick={() => setOpen((o) => !o)} aria-label="Menú">
            ☰
          </button>
          <span>Realand CRM Lite</span>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
