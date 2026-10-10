import { Routes } from '@angular/router';
import { authGuard, passwordChoiceGuard } from './core/auth/auth.guard';
import { canDeactivateGuard } from './core/guards/can-deactivate.guard';
import { AppShellComponent } from './layout/app-shell/app-shell.component';
import { AuthLayoutComponent } from './layout/auth-layout/auth-layout.component';

// Two path:'' groups. The first is the authenticated learner surface inside the
// app shell (sidebar + topbar + bottom nav); its authGuard bounces unauthed
// users to /login. The second renders the auth screens (login/forgot/reset/
// callback/accept-invite) inside the AuthLayout — reached by "backtracking"
// when the shell group's children don't match the URL (e.g. 'login',
// 'accept-invite'), so those routes are NOT guarded.
export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard, passwordChoiceGuard],
    component: AppShellComponent,
    children: [
      {
        path: '',
        title: 'My Learning · Elevity Hub',
        loadComponent: () =>
          import('./features/learn/library/library.component').then((m) => m.LibraryComponent),
      },
      {
        path: 'profile',
        title: 'My Profile · Elevity Hub',
        canDeactivate: [canDeactivateGuard],
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
      },
      {
        path: 'profile/change-password',
        title: 'Change password · Elevity Hub',
        canDeactivate: [canDeactivateGuard],
        loadComponent: () =>
          import('./features/profile/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
      },
      {
        // BP-2.3: "Switch workspace" (profile menu here and in the admin app).
        path: 'switch-workspace',
        title: 'Switch workspace · Elevity Hub',
        loadComponent: () =>
          import('./features/switch-workspace/switch-workspace.component').then(
            (m) => m.SwitchWorkspaceComponent,
          ),
      },
      // Nav targets whose modules haven't landed yet — keep the shell navigable.
      {
        path: 'courses',
        title: 'My Courses · Elevity Hub',
        loadComponent: () =>
          import('./features/learn/library/my-courses.component').then((m) => m.MyCoursesComponent),
      },
      {
        path: 'courses/:enrolmentId',
        title: 'Course · Elevity Hub',
        loadComponent: () =>
          import('./features/learn/course/course-shell.component').then((m) => m.CourseShellComponent),
      },
      {
        path: 'courses/:enrolmentId/lessons/:lessonId',
        title: 'Lesson · Elevity Hub',
        loadComponent: () =>
          import('./features/learn/lesson/lesson.component').then((m) => m.LessonComponent),
      },
      {
        path: 'courses/:enrolmentId/lessons/:lessonId/quiz',
        title: 'Quiz · Elevity Hub',
        loadComponent: () =>
          import('./features/learn/quiz/quiz.component').then((m) => m.QuizComponent),
      },
      {
        path: 'courses/:enrolmentId/complete',
        title: 'Course complete · Elevity Hub',
        loadComponent: () =>
          import('./features/learn/completion/completion.component').then((m) => m.CompletionComponent),
      },
      {
        path: 'catalog',
        title: 'Catalog · Elevity Hub',
        data: { title: 'Catalog' },
        loadComponent: () =>
          import('./features/coming-soon/coming-soon.component').then(
            (m) => m.ComingSoonComponent,
          ),
      },
      // Certificates live UNDER My Profile (mockup IA) — a Profile sub-page,
      // mirroring profile/change-password. Nesting also makes the shell's
      // Profile nav/tab active on these routes via its prefix match.
      {
        path: 'profile/certificates',
        title: 'Certificates · Elevity Hub',
        data: { title: 'Certificates' },
        loadComponent: () =>
          import('./features/learn/certificates/cert-library.component').then(
            (m) => m.CertLibraryComponent,
          ),
      },
      {
        path: 'profile/certificates/:certId',
        title: 'Certificate · Elevity Hub',
        data: { title: 'Certificate' },
        loadComponent: () =>
          import('./features/learn/certificates/cert-detail.component').then(
            (m) => m.CertDetailComponent,
          ),
      },
      // Certificates used to sit at the top level; redirect the old paths to the
      // Profile sub-page so bookmarks/deep-links don't dead-end at the home
      // fallback (params are carried through).
      { path: 'certificates', redirectTo: 'profile/certificates', pathMatch: 'full' },
      { path: 'certificates/:certId', redirectTo: 'profile/certificates/:certId' },
      {
        path: 'search',
        title: 'Search · Elevity Hub',
        data: { title: 'Search' },
        loadComponent: () =>
          import('./features/coming-soon/coming-soon.component').then(
            (m) => m.ComingSoonComponent,
          ),
      },
    ],
  },

  // Auth surfaces — centered card on cream, no auth check.
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      {
        path: 'login',
        title: 'Sign in · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/login/login-page.component').then(
            (m) => m.LoginPageComponent,
          ),
      },
      {
        // Workspace paused / suspended (BP-1.7).
        path: 'workspace-unavailable',
        title: 'Workspace unavailable · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/workspace-unavailable/workspace-unavailable.component').then(
            (m) => m.WorkspaceUnavailableComponent,
          ),
      },
      {
        // Admin set a temporary password: choose your own first (BP-1.3).
        path: 'choose-password',
        title: 'Choose your password · Elevity Hub',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/auth/choose-password/choose-password.component').then(
            (m) => m.ChoosePasswordComponent,
          ),
      },
      {
        path: 'workspace-picker',
        title: 'Choose a workspace · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/workspace-picker/workspace-picker.component').then(
            (m) => m.WorkspacePickerComponent,
          ),
      },
      {
        path: 'forgot-password',
        title: 'Forgot password · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password.component').then(
            (m) => m.ForgotPasswordComponent,
          ),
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
      {
        // Lost phone + backup codes: self-serve 2FA reset (DEC-24). No authGuard.
        path: '2fa-reset',
        title: 'Lost your phone? · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/two-factor/two-factor-reset.component').then(
            (m) => m.TwoFactorResetComponent,
          ),
      },
      {
        // "Not you? Cancel" link from the 2FA-reset email. No authGuard.
        path: '2fa-reset/cancel',
        title: 'Cancel two-factor reset · Elevity Hub',
        loadComponent: () =>
          import('./features/auth/two-factor/two-factor-reset-cancel.component').then(
            (m) => m.TwoFactorResetCancelComponent,
          ),
      },
      {
        // Unauthenticated invite landing — NO authGuard (impl-notes §1, §6).
        path: 'accept-invite',
        title: "You've been invited · Elevity Hub",
        loadComponent: () =>
          import('./features/accept-invite/accept-invite.component').then(
            (m) => m.AcceptInviteComponent,
          ),
      },
    ],
  },

  // Public certificate verification — no auth, no shared layout (own full-page
  // shell). Cross-tenant: a third party opens /verify/<cert id> to confirm a cert.
  {
    path: 'verify/:certId',
    title: 'Verify certificate · Elevity Hub',
    loadComponent: () => import('./features/verify/verify.component').then((m) => m.VerifyComponent),
  },

  { path: '**', redirectTo: '' },
];
