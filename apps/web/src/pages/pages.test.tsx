import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth';
import { StatusBadge } from '../components/ui';
import { App } from '../main';
import { defaultOfferForm, toTermsPayload } from './NewOfferPage';

function jsonResponse(status: number, body: unknown) {
  return { ok: status < 300, status, json: () => Promise.resolve(body), text: () => Promise.resolve('') };
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('toTermsPayload', () => {
  it('converts form strings into numbers for the API', () => {
    const payload = toTermsPayload({ ...defaultOfferForm('lot-1'), discountType: 'percent', discountValue: '5', initialPercent: '25.5' });
    expect(payload).toEqual({
      lotId: 'lot-1',
      discountType: 'percent',
      discountValue: 5,
      separationAmount: 5_000_000,
      initialPercent: 25.5,
      initialInstallments: 3,
      ordinaryInstallments: 24,
      startDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  it('forces the discount to 0 when there is no discount', () => {
    expect(toTermsPayload({ ...defaultOfferForm(), discountType: 'none', discountValue: '99' }).discountValue).toBe(0);
  });
});

describe('StatusBadge', () => {
  it('renders the Spanish label for lot and offer statuses', () => {
    render(
      <>
        <StatusBadge status="separated" />
        <StatusBadge status="abandoned" />
      </>,
    );
    expect(screen.getByText('Separado')).toHaveClass('badge-separated');
    expect(screen.getByText('Abandonada')).toHaveClass('badge-abandoned');
  });
});

describe('routing & login', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('redirects anonymous users to the login page', async () => {
    vi.stubGlobal('fetch', vi.fn());
    renderApp('/lots');
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument();
  });

  it('shows a Spanish error message for wrong credentials', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(401, { message: 'Invalid credentials' })));
    renderApp('/login');
    await userEvent.type(screen.getByLabelText('Usuario'), 'admin');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'bad');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos');
  });

  it('logs in, stores the token and hides admin menus from advisors', async () => {
    const user = { id: 'u1', username: 'asesor', fullName: 'Laura', role: 'advisor', isActive: true, createdAt: '' };
    const dashboard = {
      totalLots: 0, byStatus: { available: 0, offered: 0, separated: 0, sold: 0 }, projectedValue: 0, achievedValue: 0,
      collectedValue: 0, progressPercent: 0, byBlock: [], upcomingInstallments: [],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => Promise.resolve(url.endsWith('/auth/login') ? jsonResponse(200, { accessToken: 'tok', user }) : jsonResponse(200, dashboard))),
    );
    renderApp('/login');
    await userEvent.type(screen.getByLabelText('Usuario'), 'asesor');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'asesor1234');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByText('Panel financiero')).toBeInTheDocument();
    expect(localStorage.getItem('realand.token')).toBe('tok');
    expect(screen.getByRole('link', { name: 'Lotes' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('No hay cuotas pendientes en los próximos 30 días.')).toBeInTheDocument());
  });
});
