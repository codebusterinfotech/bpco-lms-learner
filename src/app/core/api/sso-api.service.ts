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

/** One row of the SSO test page: a designation and its test person (null until the command has made one). */
export interface SsoTestDesignation {
  id: number;
  name: string;
  dg_name: string;
  person: { name: string; number: string } | null;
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

  testDesignations(): Promise<{ items: SsoTestDesignation[] }> {
    return firstValueFrom(this.http.get<{ items: SsoTestDesignation[] }>(`${this.api.baseUrl}/sso/test/designations`));
  }

  /** The address the client's app would send a browser to for this designation's test person. */
  testToken(designationId: number): Promise<{ url: string }> {
    return firstValueFrom(this.http.post<{ url: string }>(`${this.api.baseUrl}/sso/test/token`, { designation_id: designationId }));
  }
}
