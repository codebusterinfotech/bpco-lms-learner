// src/app/core/api/sso-api.service.ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api-client.service';

/** The one-time sign-in address the API gives for a person (it ends in ?exchange=<code>). */
export interface SsoLink {
  url: string;
  expiresInSec: number;
}

/** One row of the SSO test page: a learner. "number" is the karyakar number (the Employee ID). */
export interface SsoTestPerson {
  name: string;
  number: string;
  designation: string | null;
}

export interface SsoTestPeople {
  items: SsoTestPerson[];
  total: number;
  page: number;
  limit: number;
}

/**
 * SW26 (client copy): sign-in the way the client's own apps do it. The client's app sends the
 * browser to /sso?t=<token>; the token is handed to the API, which answers with the one-time
 * sign-in address. The two "test" calls belong to the SSO test page (/sso-test) and answer
 * 404 unless the API has that page switched on.
 */
@Injectable({ providedIn: 'root' })
export class SsoApiService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiClient);

  token(t: string): Promise<SsoLink> {
    return firstValueFrom(this.http.post<SsoLink>(`${this.api.baseUrl}/sso/token`, { t }));
  }

  /** The learners, a page at a time. "code" is the access code of the test page. */
  testPeople(code: string, q: string, page: number): Promise<SsoTestPeople> {
    return firstValueFrom(this.http.post<SsoTestPeople>(`${this.api.baseUrl}/sso/test/people`, { code, q, page }));
  }

  /** The address the client's app would send a browser to for this learner. */
  testToken(code: string, number: string): Promise<{ url: string }> {
    return firstValueFrom(this.http.post<{ url: string }>(`${this.api.baseUrl}/sso/test/token`, { code, number }));
  }
}
