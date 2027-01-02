import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthForm } from './AuthForm';

describe('AuthForm', () => {
  it('renderuje formularz logowania i pozwala przełączyć na rejestrację', async () => {
    const user = userEvent.setup();
    render(<AuthForm onLogin={vi.fn()} onRegister={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /logowanie/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /załóż konto|rejestracja/i }));
    expect(screen.getByRole('heading', { name: /rejestracja/i })).toBeInTheDocument();
  });

  it('wywołuje onLogin z podanym emailem i hasłem', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<AuthForm onLogin={onLogin} onRegister={vi.fn()} />);

    await user.type(screen.getByLabelText(/email/i), 'jan@gmail.com');
    await user.type(screen.getByLabelText(/hasło/i), 'Bezpieczne1!');
    await user.click(screen.getByRole('button', { name: /zaloguj/i }));

    expect(onLogin).toHaveBeenCalledWith('jan@gmail.com', 'Bezpieczne1!');
  });

  it('wyświetla komunikat błędu zwrócony przez serwer w role="alert"', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockRejectedValue(new Error('Nieprawidłowy email lub hasło'));
    render(<AuthForm onLogin={onLogin} onRegister={vi.fn()} />);

    await user.type(screen.getByLabelText(/email/i), 'jan@gmail.com');
    await user.type(screen.getByLabelText(/hasło/i), 'ZleHaslo1!');
    await user.click(screen.getByRole('button', { name: /zaloguj/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Nieprawidłowy email lub hasło');
  });
});
