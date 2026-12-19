import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/render-with-providers.tsx';
import { ForgotPasswordPage } from '../ForgotPasswordPage.tsx';
import { LoginPage } from '../LoginPage.tsx';

const { authApiMock } = vi.hoisted(() => ({
  authApiMock: { forgotPassword: vi.fn(), resetPassword: vi.fn(), login: vi.fn() },
}));

vi.mock('../../api/auth.ts', () => ({ authApi: authApiMock }));

const renderPage = () =>
  renderWithProviders(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>,
  );

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('sends the email and shows the generic confirmation', async () => {
    authApiMock.forgotPassword.mockResolvedValue({ message: 'ok' });
    renderPage();

    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /enviar enlace/i }));

    expect(await screen.findByText(/si el correo está registrado/i)).toBeDefined();
    expect(authApiMock.forgotPassword).toHaveBeenCalledWith({ email: 'ana@example.com' });
  });

  it('shows the server message when the request is rate limited', async () => {
    authApiMock.forgotPassword.mockRejectedValue(new Error('Demasiados intentos. Probá de nuevo en 60 minutos.'));
    renderPage();

    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /enviar enlace/i }));

    expect(await screen.findByText(/demasiados intentos/i)).toBeDefined();
  });

  it('is reachable from the login page with one link', () => {
    renderWithProviders(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: /olvidaste tu contraseña/i });
    expect(link.getAttribute('href')).toBe('/forgot-password');
  });
});
