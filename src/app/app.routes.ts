import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { authGuard, guestGuard, passwordChoiceGuard } from './core/auth/auth.guard';
import { ownPasswordPage, passwordSignInPage, signedOutPage, ssoOnlyPage } from './core/auth/sso';
import { TenantContextService } from './core/tenant/tenant-context.service';

/** SW1: a page that only exists with more than one workspace sends the person on instead. */
const multiWorkspaceOnly = (to: string): CanActivateFn => () =>
  inject(TenantContextService).isSingleWorkspace ? inject(Router).parseUrl(to) : true;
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
        title: 'My Learning · ElevityHub',
        loadComponent: () =>
          import('./features/learn/library/library.component').then((m) => m.LibraryComponent),
      },
      {
        path: 'profile',
        title: 'My Profile · ElevityHub',
        canDeactivate: [canDeactivateGuard],
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
      },
      {
        path: 'profile/change-password',
        title: 'Change password · ElevityHub',
        canActivate: [ownPasswordPage], // SW17: a learner who comes in by SSO has no password
        canDeactivate: [canDeactivateGuard],
        loadComponent: () =>
          import('./features/profile/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
      },
      {
        // BP-2.3: "Switch workspace" (profile menu here and in the admin app).
        path: 'switch-workspace',
        title: 'Switch workspace · ElevityHub',
        canActivate: [multiWorkspaceOnly('/')],
        loadComponent: () =>
          import('./features/switch-workspace/switch-workspace.component').then(
            (m) => m.SwitchWorkspaceComponent,
          ),
      },
      // Nav targets whose modules haven't landed yet — keep the shell navigable.
      {
        path: 'courses',
        title: 'My Courses · ElevityHub',
        loadComponent: () =>
          import('./features/learn/library/my-courses.component').then((m) => m.MyCoursesComponent),
      },
      {
        path: 'courses/:enrolmentId',
        title: 'Course · ElevityHub',
        loadComponent: () =>
          import('./features/learn/course/course-shell.component').then((m) => m.CourseShellComponent),
      },
      {
        path: 'courses/:enrolmentId/lessons/:lessonId',
        title: 'Lesson · ElevityHub',
        loadComponent: () =>
          import('./features/learn/lesson/lesson.component').then((m) => m.LessonComponent),
      },
      {
        path: 'courses/:enrolmentId/lessons/:lessonId/quiz',
        title: 'Quiz · ElevityHub',
        loadComponent: () =>
          import('./features/learn/quiz/quiz.component').then((m) => m.QuizComponent),
      },
      {
        path: 'courses/:enrolmentId/complete',
        title: 'Course complete · ElevityHub',
        loadComponent: () =>
          import('./features/learn/completion/completion.component').then((m) => m.CompletionComponent),
      },
      {
        // SW52: the people below me. In the menu only for a person who has somebody below.
        path: 'team',
        title: 'Karyakar · ElevityHub',
        loadComponent: () => import('./features/team/team.component').then((m) => m.TeamComponent),
      },
      {
        // SW71: the numbers of the people below me, per course and per karyakar. In the menu with Karyakar.
        path: 'report',
        title: 'Report · ElevityHub',
        loadComponent: () => import('./features/report/report.component').then((m) => m.ReportComponent),
      },
      {
        // SW72: one course of the report, with the karyakar who have it.
        path: 'report/course/:courseId',
        title: 'Report · ElevityHub',
        loadComponent: () => import('./features/report/report-course.component').then((m) => m.ReportCourseComponent),
      },
      {
        path: 'catalog',
        title: 'Catalog · ElevityHub',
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
        title: 'Certificates · ElevityHub',
        data: { title: 'Certificates' },
        loadComponent: () =>
          import('./features/learn/certificates/cert-library.component').then(
            (m) => m.CertLibraryComponent,
          ),
      },
      {
        path: 'profile/certificates/:certId',
        title: 'Certificate · ElevityHub',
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
        title: 'Search · ElevityHub',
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
        // SW17: with SSO on (client copy) this site has no sign-in page; everything that
        // sends a person to /login (guards, sign out, an ended session) lands on /signed-out.
        path: 'login',
        title: 'Sign in · ElevityHub',
        canActivate: [passwordSignInPage, guestGuard],
        loadComponent: () =>
          import('./features/auth/login/login-page.component').then(
            (m) => m.LoginPageComponent,
          ),
      },
      {
        // SW17: "Sign in from the client's app", the page a person without a session sees with SSO on.
        path: 'signed-out',
        title: 'Signed out · ElevityHub',
        canActivate: [ssoOnlyPage, signedOutPage],
        loadComponent: () =>
          import('./features/auth/signed-out/signed-out.component').then(
            (m) => m.SignedOutComponent,
          ),
      },
      {
        // Workspace paused / suspended (BP-1.7).
        path: 'workspace-unavailable',
        title: 'Workspace unavailable · ElevityHub',
        loadComponent: () =>
          import('./features/auth/workspace-unavailable/workspace-unavailable.component').then(
            (m) => m.WorkspaceUnavailableComponent,
          ),
      },
      {
        // Admin set a temporary password: choose your own first (BP-1.3).
        path: 'choose-password',
        title: 'Choose your password · ElevityHub',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/auth/choose-password/choose-password.component').then(
            (m) => m.ChoosePasswordComponent,
          ),
      },
      {
        path: 'workspace-picker',
        title: 'Choose a workspace · ElevityHub',
        canActivate: [multiWorkspaceOnly('/login')],
        loadComponent: () =>
          import('./features/auth/workspace-picker/workspace-picker.component').then(
            (m) => m.WorkspacePickerComponent,
          ),
      },
      {
        path: 'forgot-password',
        title: 'Forgot password · ElevityHub',
        canActivate: [passwordSignInPage],
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password.component').then(
            (m) => m.ForgotPasswordComponent,
          ),
      },
      {
        path: 'reset-password',
        title: 'Reset password · ElevityHub',
        canActivate: [passwordSignInPage],
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password.component').then(
            (m) => m.ResetPasswordComponent,
          ),
      },
      {
        // SW26: the client's app sends a person here with its own token (?t=); the page swaps it
        // for the one-time code and hands over to auth/callback below.
        path: 'sso',
        title: 'Signing you in · ElevityHub',
        canActivate: [ssoOnlyPage],
        loadComponent: () =>
          import('./features/auth/sso/sso-entry.component').then((m) => m.SsoEntryComponent),
      },
      {
        // SW26, SW41: the SSO test page: a sign-in button for every learner, behind an access code.
        // It shows buttons only while the API has it switched on (SSO_TEST_PAGE).
        path: 'sso-test',
        title: 'SSO test · ElevityHub',
        canActivate: [ssoOnlyPage],
        loadComponent: () =>
          import('./features/auth/sso-test/sso-test.component').then((m) => m.SsoTestComponent),
      },
      {
        path: 'auth/callback',
        title: 'Signing you in · ElevityHub',
        loadComponent: () =>
          import('./features/auth/callback/auth-callback.component').then(
            (m) => m.AuthCallbackComponent,
          ),
      },
      {
        // Lost phone + backup codes: self-serve 2FA reset (DEC-24). No authGuard.
        path: '2fa-reset',
        title: 'Lost your phone? · ElevityHub',
        loadComponent: () =>
          import('./features/auth/two-factor/two-factor-reset.component').then(
            (m) => m.TwoFactorResetComponent,
          ),
      },
      {
        // "Not you? Cancel" link from the 2FA-reset email. No authGuard.
        path: '2fa-reset/cancel',
        title: 'Cancel two-factor reset · ElevityHub',
        loadComponent: () =>
          import('./features/auth/two-factor/two-factor-reset-cancel.component').then(
            (m) => m.TwoFactorResetCancelComponent,
          ),
      },
      {
        // Unauthenticated invite landing — NO authGuard (impl-notes §1, §6).
        path: 'accept-invite',
        title: "You've been invited · ElevityHub",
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
    title: 'Verify certificate · ElevityHub',
    loadComponent: () => import('./features/verify/verify.component').then((m) => m.VerifyComponent),
  },

  { path: '**', redirectTo: '' },
];
