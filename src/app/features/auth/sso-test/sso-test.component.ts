// src/app/features/auth/sso-test/sso-test.component.ts
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { apiError } from '../../../core/api/api-error';
import { SsoApiService, type SsoTestDesignation } from '../../../core/api/sso-api.service';
import { SSO_ENTRY_PATH, addressParam } from '../../../core/auth/sso';
import { brandName } from '../../../core/brand/brand';

type View = 'loading' | 'ready' | 'off' | 'failed';

/**
 * "/sso-test" (SW26, client copy): a page for testing the sign-in from the client's app while
 * that app is not connected. It lists the company's designations; "Login" signs the tester in
 * as the test person of that designation. The button gets from the API the very address the
 * client's app would send a browser to (/sso?t=<token>) and opens it with a full page load,
 * so the whole path is the real one.
 *
 * The page needs no sign-in, so the API has it behind its own switch (SSO_TEST_PAGE); with
 * the switch off the page says so and shows no buttons.
 */
@Component({
  selector: 'app-sso-test',
  template: `
    <div class="auth-card auth-card--wide">
      <h1 class="page-title" data-testid="sso-test-title">SSO test page</h1>
      <p class="sso-test__note" data-testid="sso-test-note">
        For testing only. Each button signs you in as the test person of that designation, the same way {{ app }} will:
        with a sign-in link that works for 2 minutes.
      </p>

      @switch (view()) {
        @case ('loading') {
          <p class="page-body" role="status" data-testid="sso-test-loading">Loading the designations…</p>
        }
        @case ('off') {
          <p class="sso-test__alert" data-testid="sso-test-off">
            This test page is switched off. To use it, set SSO_TEST_PAGE=true (with SSO_ENC_KEY) on the LMS API, start the
            API again and run "npm run sso:test-people" there.
          </p>
        }
        @case ('failed') {
          <p class="sso-test__alert" role="alert" data-testid="sso-test-failed">
            The designations could not be loaded. Check that the LMS API is running, then try again.
          </p>
          <button type="button" class="btn-primary" data-testid="sso-test-retry" (click)="load()">Try again</button>
        }
        @case ('ready') {
          @if (error(); as message) {
            <p class="sso-test__alert" role="alert" data-testid="sso-test-error">{{ message }}</p>
          }
          @if (anyMissing()) {
            <p class="sso-test__hint" data-testid="sso-test-missing">
              Some designations have no test person yet. Run "npm run sso:test-people" on the LMS API server, then open this
              page again.
            </p>
          }
          <ul class="sso-test__list">
            @for (d of items(); track d.id) {
              <li class="sso-test__row" [attr.data-testid]="'sso-test-row-' + d.id">
                <div class="sso-test__names">
                  <span class="sso-test__name">{{ d.name }}</span>
                  @if (d.dg_name && d.dg_name !== d.name) {
                    <span class="sso-test__alt" lang="gu">{{ d.dg_name }}</span>
                  }
                  <span class="sso-test__person">{{ d.person ? d.person.number : 'No test person yet' }}</span>
                </div>
                <button
                  type="button"
                  class="btn-primary sso-test__login"
                  [disabled]="!d.person || busyId() !== null"
                  [attr.aria-label]="d.person ? 'Login as ' + d.person.name : null"
                  [attr.data-testid]="'sso-test-login-' + d.id"
                  (click)="login(d)"
                >
                  {{ busyId() === d.id ? 'Signing in…' : 'Login' }}
                </button>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
  styles: [
    `
      .sso-test__note,
      .sso-test__alert {
        margin: 0 0 var(--space-4);
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-md);
        color: var(--color-text);
        font-size: 0.875rem;
        line-height: 1.5;
      }
      .sso-test__note {
        background: var(--color-warning-soft);
      }
      .sso-test__alert {
        background: var(--color-danger-soft);
        border: 1px solid var(--color-danger-border);
        overflow-wrap: anywhere;
      }
      .sso-test__hint {
        margin: 0 0 var(--space-4);
        font-size: 0.8125rem;
        line-height: 1.5;
        color: var(--color-text-muted);
        overflow-wrap: anywhere;
      }
      .sso-test__list {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .sso-test__row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        padding: var(--space-3) 0;
        border-top: 1px solid var(--color-border);
      }
      .sso-test__names {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .sso-test__name {
        font-size: 0.9375rem;
        font-weight: var(--weight-semibold);
        color: var(--color-text);
        overflow-wrap: anywhere;
      }
      .sso-test__alt {
        font-size: 0.875rem;
        color: var(--color-text-muted);
        overflow-wrap: anywhere;
      }
      .sso-test__person {
        font-size: 0.75rem;
        color: var(--color-text-muted);
      }
      .sso-test__login {
        width: auto;
        min-width: 6.5rem;
        min-height: 44px;
        margin-top: 0;
        padding: var(--space-2) var(--space-4);
        flex-shrink: 0;
      }
    `,
  ],
})
export class SsoTestComponent implements OnInit {
  private readonly api = inject(SsoApiService);

  protected readonly app = brandName() ? `the ${brandName()} app` : "your organisation's app";
  protected readonly view = signal<View>('loading');
  protected readonly items = signal<SsoTestDesignation[]>([]);
  protected readonly anyMissing = computed(() => this.items().some((d) => !d.person));
  /** The designation whose sign-in is on its way; every button is off meanwhile. */
  protected readonly busyId = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.view.set('loading');
    try {
      this.items.set((await this.api.testDesignations()).items ?? []);
      this.view.set('ready');
    } catch (err) {
      // 404: the API has the test page (or this sign-in) switched off.
      this.view.set(err instanceof HttpErrorResponse && err.status === 404 ? 'off' : 'failed');
    }
  }

  protected async login(d: SsoTestDesignation): Promise<void> {
    if (!d.person || this.busyId() !== null) return;
    this.busyId.set(d.id);
    this.error.set(null);
    try {
      const token = addressParam((await this.api.testToken(d.id))?.url, 't');
      if (!token) {
        this.fail('The API did not give a sign-in link. Try again.');
        return;
      }
      // A full page load of the address on this site, as when the client's app sends the browser here.
      window.location.assign(`${window.location.origin}${SSO_ENTRY_PATH}?t=${encodeURIComponent(token)}`);
    } catch (err) {
      const e = apiError(err);
      this.fail(e.code && e.code !== 'INTERNAL_ERROR' && e.message ? e.message : 'The sign-in link could not be made. Try again.');
    }
  }

  private fail(message: string): void {
    this.error.set(message);
    this.busyId.set(null);
  }
}
