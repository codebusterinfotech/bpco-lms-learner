// src/app/core/api/api-client.service.ts
import { Injectable } from '@angular/core';

/**
 * Thin base for API access. The base URL is always same-origin: on a tenant
 * subdomain it resolves to https://acme.elevityhub.com/api/v1, on central to
 * https://elevityhub.com/api/v1 (api-spec.md §2.1). Once the backend publishes
 * openapi.json, the generated client (src/app/api-client) becomes the primary
 * surface; this holds the base URL until then.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  get baseUrl(): string {
    return `${window.location.origin}/api/v1`;
  }
}
