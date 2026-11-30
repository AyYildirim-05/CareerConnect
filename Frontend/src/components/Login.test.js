import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mockLogin = jest.fn();
const mockNavigate = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ login: mockLogin })
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate
}));

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  ).set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Login', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockLogin.mockReset();
    mockNavigate.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('validates required and malformed fields before calling login', async () => {
    act(() => {
      root.render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(container.textContent).toContain('Email address is required.');
    expect(container.textContent).toContain('Password is required.');
    expect(mockLogin).not.toHaveBeenCalled();

    const emailInput = container.querySelector('#email');
    await act(async () => {
      setInputValue(emailInput, 'not-an-email');
    });
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });
    expect(container.textContent).toContain(
      'Please enter a valid email address.'
    );
  });

  test('submits credentials and navigates to /dashboard on success', async () => {
    mockLogin.mockResolvedValue({ user: { id: 'u1' } });

    act(() => {
      root.render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );
    });

    await act(async () => {
      setInputValue(container.querySelector('#email'), '  alex@example.com  ');
      setInputValue(container.querySelector('#password'), 'secret123');
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(mockLogin).toHaveBeenCalledWith('alex@example.com', 'secret123');
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
  });

  test('displays server error alert when authentication fails', async () => {
    mockLogin.mockRejectedValue({ error: 'Invalid email or password.' });

    act(() => {
      root.render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );
    });

    await act(async () => {
      setInputValue(container.querySelector('#email'), 'alex@example.com');
      setInputValue(container.querySelector('#password'), 'wrongpass');
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(container.textContent).toContain('Invalid email or password.');
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
