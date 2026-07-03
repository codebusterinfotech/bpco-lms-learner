import { Routes } from '@angular/router';
import { AuthLayoutComponent } from './layout/auth-layout/auth-layout.component';
import { authGuard } from './core/auth/auth.guard';

// Module 1 routes. The authenticated learner surface owns the empty root path;
// the auth screens (login / central login / workspace picker / forgot / reset /
// callback) render inside the AuthLayout shell. Cross-origin (central ↔ tenant)
// transitions are full-page navigations handled inside the components, not here.
export const routes: Routes = [
  // Authenticated learner surface. Owns the empty root path; the guard bounces
  // an unauthenticated user to /login.
  {
    path: '',
    canActivate: [authGuard],
    children: [
      {
        path: '',
        title: 'Home · Elevity Hub',
        loadComponent: () =>
          import('./features/home/home.component').then((m) => m.HomeComponent),
      },
    ],
  },

  // Auth surfaces — centered card on cream, no auth check. Reached by
  // backtracking past the authenticated route above (its children don't match
  // e.g. 'login').
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      {
        // Tenant login, central login, and the Google sign-in error banner all
        // live on /login — the component branches on TenantContextService and
        // reads ?error=<code> for Google failures.
        path: 'login',
        title: 'Sign in · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/login/login-page.component').then(
            (m) => m.LoginPageComponent,
          ),
      },
      {
        path: 'workspace-picker',
        title: 'Choose a workspace · Elevity Hub',
        loadComponent: () =>
          import(
            './features/auth/workspace-picker/workspace-picker.component'
          ).then((m) => m.WorkspacePickerComponent),
      },
      {
        path: 'forgot-password',
        title: 'Forgot password · Elevity Hub',
        loadComponent: () =>
          import(
            './features/auth/forgot-password/forgot-password.component'
          ).then((m) => m.ForgotPasswordComponent),
      },
      {
        path: 'reset-password',
        title: 'Reset password · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password.component').then(
            (m) => m.ResetPasswordComponent,
          ),
      },
      {
        path: 'auth/callback',
        title: 'Signing you in · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/callback/auth-callback.component').then(
            (m) => m.AuthCallbackComponent,
          ),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
