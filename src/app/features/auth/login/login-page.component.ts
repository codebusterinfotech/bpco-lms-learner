// src/app/features/auth/login/login-page.component.ts
import { Component, inject } from '@angular/core';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { TenantLoginComponent } from './tenant-login.component';
import { CentralLoginComponent } from './central-login.component';

/**
 * Routed entry for /login. Branches on the auth surface (implementation-notes.md
 * §1): the central origin (elevityhub.com) shows the workspace-routing central
 * login; a tenant subdomain shows the branded tenant login + Google Sign-In.
 * Both render inside AuthLayout, so each child renders only its own card.
 */
@Component({
  selector: 'app-login-page',
  imports: [TenantLoginComponent, CentralLoginComponent],
  template: `
    @if (tenant.isCentral) {
      <app-central-login />
    } @else {
      <app-tenant-login />
    }
  `,
})
export class LoginPageComponent {
  protected readonly tenant = inject(TenantContextService);
}
