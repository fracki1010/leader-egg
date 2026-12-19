import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/render-with-providers.tsx';
import { ResetPasswordPage } from '../ResetPasswordPage.tsx';
import { ApiError } from '../../api/client.ts';

const { authApiMock } = vi.hoisted(() => ({
  authApiMock: { forgotPassword: vi.fn(), resetPassword: vi.fn() },
}));

vi.mock('../../api/auth.ts', () => ({ authApi: authApiMock }));

const renderPage = (url: string) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[url]}>
      <ResetPasswordPage />
    </MemoryRouter>,
  );

const fill = (password: string, confirm = password) => {
  fireEvent.change(screen.getByLabelText(/^nueva contraseña/i), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/repetí la contraseña/i), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: /guardar contraseña/i }));
};

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('sends the token from the URL with the new password and confirms', async () => {
    authApiMock.resetPassword.mockResolvedValue({ message: 'ok' });
    renderPage('/reset-password?token=abc123');

    fill('brand-new-secret');

    expect(await screen.findByText(/tu contraseña se actualizó/i)).toBeDefined();
    expect(authApiMock.resetPassword).toHaveBeenCalledWith({ token: 'abc123', newPassword: 'brand-new-secret' });
    expect(screen.getByRole('link', { name: /ingresar/i }).getAttribute('href')).toBe('/login');
  });

  it('shows the single refusal message when the server rejects the link', async () => {
    authApiMock.resetPassword.mockRejectedValue(new ApiError('El enlace no es válido o ya venció.', 400));
    renderPage('/reset-password?token=used');

    fill('brand-new-secret');

    expect(await screen.findByText(/el enlace no es válido o ya venció/i)).toBeDefined();
    expect(screen.getByRole('link', { name: /pedí uno nuevo/i }).getAttribute('href')).toBe('/forgot-password');
  });

  it('shows the refusal right away when the URL has no token', () => {
    renderPage('/reset-password');

    expect(screen.getByText(/el enlace no es válido o ya venció/i)).toBeDefined();
    expect(screen.queryByLabelText(/^nueva contraseña/i)).toBeNull();
  });

  it('does not call the server when the passwords differ or are too short', () => {
    renderPage('/reset-password?token=abc123');

    fill('brand-new-secret', 'different-secret');
    expect(screen.getByText(/las contraseñas no coinciden/i)).toBeDefined();

    fill('short');
    expect(screen.getByText(/al menos 8 caracteres/i)).toBeDefined();
    expect(authApiMock.resetPassword).not.toHaveBeenCalled();
  });
});
