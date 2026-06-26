import { Routes } from '@angular/router';
import { AuthLayoutComponent } from './layout/auth-layout/auth-layout.component';
import { authGuard } from './core/auth/auth.guard';

// Module 1 route skeleton. Auth screens currently resolve to a shared
// PlaceholderComponent — each is replaced by its real component as the screens
// are built (see learner-ui-packet/README.md "Screens (7)"). The route paths,
// layout wrapping, and guards are final.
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
        path: 'login',
        title: 'Sign in · Elevity Hub',
        data: { screen: 'Tenant / central login', hint: 'features/auth/login' },
        loadComponent: () =>
          import('./shared/components/placeholder/placeholder.component').then(
            (m) => m.PlaceholderComponent,
          ),
      },
      {
        path: 'workspace-picker',
        title: 'Choose a workspace · Elevity Hub',
        data: {
          screen: 'Workspace picker',
          hint: 'features/auth/workspace-picker',
        },
        loadComponent: () =>
          import('./shared/components/placeholder/placeholder.component').then(
            (m) => m.PlaceholderComponent,
          ),
      },
      {
        path: 'forgot-password',
        title: 'Forgot password · Elevity Hub',
        data: {
          screen: 'Forgot password',
          hint: 'features/auth/forgot-password',
        },
        loadComponent: () =>
          import('./shared/components/placeholder/placeholder.component').then(
            (m) => m.PlaceholderComponent,
          ),
      },
      {
        path: 'reset-password',
        title: 'Reset password · Elevity Hub',
        data: { screen: 'Reset password', hint: 'features/auth/reset-password' },
        loadComponent: () =>
          import('./shared/components/placeholder/placeholder.component').then(
            (m) => m.PlaceholderComponent,
          ),
      },
      {
        path: 'auth/callback',
        title: 'Signing you in · Elevity Hub',
        data: { screen: 'Auth callback', hint: 'features/auth/callback' },
        loadComponent: () =>
          import('./shared/components/placeholder/placeholder.component').then(
            (m) => m.PlaceholderComponent,
          ),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
