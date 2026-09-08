// src/app/core/auth/recaptcha.service.ts
import { Injectable } from '@angular/core';

declare global {
  interface Window {
    grecaptcha?: {
      ready(cb: () => void): void;
      execute(siteKey: string, opts: { action: string }): Promise<string>;
    };
  }
}

/**
 * Google reCAPTCHA v3, loaded lazily. The API only asks for a token after
 * repeated failed logins (it answers AUTH_CAPTCHA_REQUIRED with the site key),
 * so the script is never fetched during a normal sign-in and the badge never
 * appears for the overwhelming majority of learners.
 *
 * Mirrors the admin UI's service of the same name; the two apps are separate
 * repos, so this is a deliberate duplicate rather than a shared package.
 */
@Injectable({ providedIn: 'root' })
export class RecaptchaService {
  private loading?: Promise<void>;
  private loadedKey?: string;

  /** Inject the reCAPTCHA script once per site key. */
  private load(siteKey: string): Promise<void> {
    if (this.loading && this.loadedKey === siteKey) return this.loading;
    this.loadedKey = siteKey;
    this.loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        // Let a later attempt retry instead of caching the rejection forever.
        this.loading = undefined;
        reject(new Error('Could not load the security check.'));
      };
      document.head.appendChild(script);
    });
    return this.loading;
  }

  /** Load (if needed) and mint a token for `action`. */
  async execute(siteKey: string, action = 'login'): Promise<string> {
    await this.load(siteKey);
    const grecaptcha = window.grecaptcha;
    if (!grecaptcha) throw new Error('Could not load the security check.');
    await new Promise<void>((resolve) => grecaptcha.ready(resolve));
    return grecaptcha.execute(siteKey, { action });
  }
}
