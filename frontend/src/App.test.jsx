import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockUseAuth = vi.fn();
const mockUseThemeMode = vi.fn();

vi.mock('./contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('./contexts/ThemeContext', () => ({
  useThemeMode: () => mockUseThemeMode(),
}));

vi.mock('./hooks/useSessionTimeout', () => ({
  default: () => ({
    showWarning: false,
    secondsLeft: 60,
    dismissWarning: vi.fn(),
    handleLogout: vi.fn(),
  }),
}));

vi.mock('./components/Logo', () => ({
  default: () => <div>Logo</div>,
}));

vi.mock('./components/MenuList', () => ({
  default: () => <div>Menu List</div>,
}));

vi.mock('./components/AppHeader', () => ({
  default: () => <div>App Header</div>,
}));

vi.mock('./pages/Login', () => ({
  default: () => <div>Login Page</div>,
}));

vi.mock('./pages/Dashboard', () => ({
  default: () => <div>Dashboard Page</div>,
}));

vi.mock('./pages/NewRequest', () => ({
  default: () => <div>New Request Page</div>,
}));

vi.mock('./pages/Requests', () => ({
  default: () => <div>Requests Page</div>,
}));

vi.mock('./pages/Users', () => ({
  default: () => <div>Users Page</div>,
}));

vi.mock('./pages/AIChat', () => ({
  default: () => <div>AI Chat Page</div>,
}));

vi.mock('./pages/Inventory', () => ({
  default: () => <div>Inventory Page</div>,
}));

describe('App auth routing', () => {
  beforeEach(() => {
    mockUseThemeMode.mockReturnValue({ isDark: false });
  });

  it('shows login page for logged out user', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: false,
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  it('shows dashboard for logged in user', async () => {
    mockUseAuth.mockReturnValue({
      user: { uid: '123' },
      role: 'admin',
      loading: false,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
  });

  it('redirects logged out user from dashboard to login', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: false,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });
});