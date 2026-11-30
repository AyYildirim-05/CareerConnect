import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

global.IS_REACT_ACT_ENVIRONMENT = true;

let mockAuth = {};

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuth
}));

function renderWithRoutes(protectedElement, initialPath = '/secret') {
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
        <Route path="/recruiter/company" element={<div>Company Setup</div>} />
        <Route path="/secret" element={protectedElement} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('renders loading indicator while auth or company session is loading', () => {
    mockAuth = {
      user: null,
      isAuthenticated: false,
      loading: true,
      company: null,
      companyLoaded: false
    };

    act(() => {
      root.render(
        renderWithRoutes(
          <ProtectedRoute>
            <div>Secret Content</div>
          </ProtectedRoute>
        )
      );
    });

    expect(container.textContent).toContain('Loading session...');
  });

  test('redirects unauthenticated users to /login', () => {
    mockAuth = {
      user: null,
      isAuthenticated: false,
      loading: false,
      company: null,
      companyLoaded: true
    };

    act(() => {
      root.render(
        renderWithRoutes(
          <ProtectedRoute>
            <div>Secret Content</div>
          </ProtectedRoute>
        )
      );
    });

    expect(container.textContent).toContain('Login Page');
    expect(container.textContent).not.toContain('Secret Content');
  });

  test('redirects users whose role is not in allowedRoles to /dashboard', () => {
    mockAuth = {
      user: { id: 'u1', role: 'Job Seeker' },
      isAuthenticated: true,
      loading: false,
      company: null,
      companyLoaded: true
    };

    act(() => {
      root.render(
        renderWithRoutes(
          <ProtectedRoute allowedRoles={['Recruiter']}>
            <div>Recruiter Only</div>
          </ProtectedRoute>
        )
      );
    });

    expect(container.textContent).toContain('Dashboard Page');
    expect(container.textContent).not.toContain('Recruiter Only');
  });

  test('redirects Recruiter without company to /recruiter/company by default', () => {
    mockAuth = {
      user: { id: 'r1', role: 'Recruiter' },
      isAuthenticated: true,
      loading: false,
      company: null,
      companyLoaded: true
    };

    act(() => {
      root.render(
        renderWithRoutes(
          <ProtectedRoute allowedRoles={['Recruiter']}>
            <div>Recruiter Jobs</div>
          </ProtectedRoute>
        )
      );
    });
    expect(container.textContent).toContain('Company Setup');
  });

  test('allows Recruiter without company when allowWithoutCompany is enabled', () => {
    mockAuth = {
      user: { id: 'r1', role: 'Recruiter' },
      isAuthenticated: true,
      loading: false,
      company: null,
      companyLoaded: true
    };

    act(() => {
      root.render(
        renderWithRoutes(
          <ProtectedRoute allowedRoles={['Recruiter']} allowWithoutCompany>
            <div>Recruiter Profile</div>
          </ProtectedRoute>
        )
      );
    });
    expect(container.textContent).toContain('Recruiter Profile');
  });
});
