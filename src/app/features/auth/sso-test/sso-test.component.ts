// src/app/features/auth/sso-test/sso-test.component.ts
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { apiError } from '../../../core/api/api-error';
import { SsoApiService, type SsoTestPerson } from '../../../core/api/sso-api.service';
import { SSO_ENTRY_PATH, addressParam } from '../../../core/auth/sso';
import { brandName } from '../../../core/brand/brand';

type View = 'code' | 'loading' | 'ready' | 'off' | 'failed';

/** The access code is kept for this browser tab only, so a tester can come back and pick the next learner. */
const CODE_KEY = 'sso-test-code';

/**
 * "/sso-test" (SW26, SW41, client copy): a page for testing the sign-in from the client's app
 * while that app is not connected. It lists the learners (name, karyakar number, designation);
 * "Login" signs the tester in as that learner. The button gets from the API the very address
 * the client's app would send a browser to (/sso?t=<token>) and opens it with a full page
 * load, so the whole path is the real one.
 *
 * The page needs no sign-in and shows real people, so it first asks for an access code
 * (SSO_TEST_CODE on the API). With the page switched off on the API it says so.
 */
@Component({
  selector: 'app-sso-test',
  template: `
    <div class="auth-card auth-card--wide" [class.sso-test--full]="full()">
      <h1 class="page-title" data-testid="sso-test-title">SSO test page</h1>
      <p class="sso-test__note" data-testid="sso-test-note">
        For testing only. Each button signs you in as that learner, the same way {{ app }} will: with a sign-in link that
        works for 2 minutes.
      </p>

      @if (error(); as message) {
        <p class="sso-test__alert" role="alert" data-testid="sso-test-error">{{ message }}</p>
      }

      @switch (view()) {
        @case ('code') {
          <form class="sso-test__form" data-testid="sso-test-code-form" (submit)="enterCode($event, codeInput.value)">
            <label class="sso-test__label" for="sso-test-code">Access code</label>
            <input
              #codeInput
              id="sso-test-code"
              class="form-input"
              type="password"
              autocomplete="off"
              data-testid="sso-test-code"
            />
            <p class="sso-test__help">The person who looks after the LMS server has this code.</p>
            <button type="submit" class="btn-primary" data-testid="sso-test-code-submit">Show the learners</button>
          </form>
        }
        @case ('loading') {
          <p class="page-body" role="status" data-testid="sso-test-loading">Loading the learners…</p>
        }
        @case ('off') {
          <p class="sso-test__alert" data-testid="sso-test-off">
            This test page is switched off. To use it, set SSO_TEST_PAGE=true and an access code in SSO_TEST_CODE (with
            SSO_ENC_KEY) on the LMS API and start the API again.
          </p>
        }
        @case ('failed') {
          <p class="sso-test__alert" role="alert" data-testid="sso-test-failed">
            The learners could not be loaded. Check that the LMS API is running, then try again.
          </p>
          <button type="button" class="btn-primary" data-testid="sso-test-retry" (click)="load()">Try again</button>
        }
        @case ('ready') {
          <form class="sso-test__search" role="search" data-testid="sso-test-search-form" (submit)="search($event, searchInput.value)">
            <input
              #searchInput
              class="form-input"
              type="search"
              maxlength="100"
              placeholder="Search learners"
              aria-label="Search by name, karyakar number or designation"
              data-testid="sso-test-search"
              [value]="query()"
            />
            <button type="submit" class="btn-primary sso-test__login">Search</button>
          </form>
          @if (items().length) {
            <p class="sso-test__count" role="status" data-testid="sso-test-count">Showing {{ items().length }} of {{ total() }}</p>
          } @else {
            <p class="page-body" role="status" data-testid="sso-test-none">No learner found.</p>
          }
          <ul class="sso-test__list">
            @for (p of items(); track $index) {
              <li class="sso-test__row" [attr.data-testid]="'sso-test-row-' + p.number">
                <div class="sso-test__names">
                  <span class="sso-test__name">{{ p.name }}</span>
                  <span class="sso-test__person">Karyakar number: {{ p.number }}</span>
                  @if (p.designation) {
                    <span class="sso-test__person">Designation: {{ p.designation }}</span>
                  }
                </div>
                <button
                  type="button"
                  class="btn-primary sso-test__login"
                  [disabled]="busy() !== null"
                  [attr.aria-label]="'Login as ' + p.name"
                  [attr.data-testid]="'sso-test-login-' + p.number"
                  (click)="login(p)"
                >
                  {{ busy() === p ? 'Signing in…' : 'Login' }}
                </button>
              </li>
            }
          </ul>
          @if (items().length < total()) {
            <button type="button" class="btn-primary sso-test__more" data-testid="sso-test-more" [disabled]="loadingMore()" (click)="more()">
              {{ loadingMore() ? 'Loading…' : 'Show more' }}
            </button>
          }
        }
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }
      .auth-card {
        margin: 0 auto;
      }
      .auth-card.sso-test--full {
        max-width: none;
      }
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
      .sso-test__label {
        display: block;
        margin-bottom: var(--space-2);
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        color: var(--color-text);
      }
      .sso-test__help,
      .sso-test__count {
        margin: var(--space-2) 0 var(--space-3);
        font-size: 0.8125rem;
        line-height: 1.5;
        color: var(--color-text-muted);
      }
      .sso-test__search {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }
      .sso-test__search .form-input {
        flex: 1;
        min-width: 0;
        min-height: 44px;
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
      .sso-test__person {
        font-size: 0.8125rem;
        color: var(--color-text-muted);
        overflow-wrap: anywhere;
      }
      .sso-test__login {
        width: auto;
        min-width: 6.5rem;
        min-height: 44px;
        margin-top: 0;
        padding: var(--space-2) var(--space-4);
        flex-shrink: 0;
      }
      .sso-test__more {
        display: block;
        max-width: 20rem;
        margin: var(--space-4) auto 0;
      }
      @media (min-width: 768px) {
        /* One line for each learner: name, number and designation in columns. */
        .sso-test__names {
          flex: 1;
          display: grid;
          grid-template-columns: 2fr 1fr 1.25fr;
          align-items: center;
          gap: var(--space-4);
        }
        .sso-test__person {
          font-size: 0.875rem;
        }
      }
    `,
  ],
})
export class SsoTestComponent implements OnInit {
  private readonly api = inject(SsoApiService);
  private code = '';
  private page = 1;

  protected readonly app = brandName() ? `the ${brandName()} app` : "your organisation's app";
  protected readonly view = signal<View>('code');
  /** SW43: the list has the whole width of the page; the code and the "switched off" text stay in the small card. */
  protected readonly full = computed(() => this.view() !== 'code' && this.view() !== 'off');
  protected readonly items = signal<SsoTestPerson[]>([]);
  protected readonly total = signal(0);
  protected readonly query = signal('');
  protected readonly loadingMore = signal(false);
  /** The learner whose sign-in is on its way; every button is off meanwhile. */
  protected readonly busy = signal<SsoTestPerson | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.code = this.savedCode();
    if (this.code) void this.load();
  }

  protected enterCode(event: Event, value: string): void {
    event.preventDefault();
    this.code = value.trim();
    if (this.code) void this.load();
    else this.error.set('Type the access code.');
  }

  protected search(event: Event, value: string): void {
    event.preventDefault();
    this.query.set(value.trim());
    void this.load();
  }

  protected async load(): Promise<void> {
    this.view.set('loading');
    this.error.set(null);
    try {
      const res = await this.api.testPeople(this.code, this.query(), 1);
      this.page = 1;
      this.items.set(res.items);
      this.total.set(res.total);
      this.saveCode(this.code);
      this.view.set('ready');
    } catch (err) {
      if (this.refusedCode(err)) return;
      // 404: the API has the test page (or this sign-in) switched off.
      this.view.set(err instanceof HttpErrorResponse && err.status === 404 ? 'off' : 'failed');
    }
  }

  protected async more(): Promise<void> {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    this.error.set(null);
    try {
      const res = await this.api.testPeople(this.code, this.query(), this.page + 1);
      this.page++;
      this.items.update((have) => [...have, ...res.items]);
      this.total.set(res.total);
    } catch (err) {
      if (!this.refusedCode(err)) this.error.set('More learners could not be loaded. Try again.');
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected async login(p: SsoTestPerson): Promise<void> {
    if (this.busy() !== null) return;
    this.busy.set(p);
    this.error.set(null);
    try {
      const token = addressParam((await this.api.testToken(this.code, p.number))?.url, 't');
      if (!token) {
        this.fail('The API did not give a sign-in link. Try again.');
        return;
      }
      // A full page load of the address on this site, as when the client's app sends the browser here.
      window.location.assign(`${window.location.origin}${SSO_ENTRY_PATH}?t=${encodeURIComponent(token)}`);
    } catch (err) {
      if (this.refusedCode(err)) return;
      const e = apiError(err);
      this.fail(e.code && e.code !== 'INTERNAL_ERROR' && e.message ? e.message : 'The sign-in link could not be made. Try again.');
    }
  }

  private fail(message: string): void {
    this.error.set(message);
    this.busy.set(null);
  }

  /** A wrong code (403) or too many wrong ones (429): back to the code, with what the API said. */
  private refusedCode(err: unknown): boolean {
    if (!(err instanceof HttpErrorResponse) || (err.status !== 403 && err.status !== 429)) return false;
    if (err.status === 403) this.saveCode('');
    this.fail(apiError(err).message || 'This access code is not right.');
    this.view.set('code');
    return true;
  }

  // Storage can be closed in a private window: the code is then asked again after a reload.
  private savedCode(): string {
    try {
      return sessionStorage.getItem(CODE_KEY) ?? '';
    } catch {
      return '';
    }
  }

  private saveCode(code: string): void {
    try {
      if (code) sessionStorage.setItem(CODE_KEY, code);
      else sessionStorage.removeItem(CODE_KEY);
    } catch {
      // Nothing to do: see above.
    }
  }
}
