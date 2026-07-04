// src/app/core/chunk-reload.error-handler.ts
import { ErrorHandler } from '@angular/core';

/** Matches the various browser/bundler phrasings for "a lazy chunk failed to
 * load". After a deploy the server replaces the hashed JS chunks, so a still-
 * open tab that lazy-loads a route (loadComponent) 404s / hits the SPA fallback
 * and throws one of these. */
const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk [\w-]+ failed|dynamically imported module/i;

/** Guards against reload loops: if we reloaded for a chunk error within this
 * window and it happened again, the reload isn't helping (e.g. the new chunk is
 * also broken), so we stop and let the error surface/log instead. */
const RELOAD_GUARD_KEY = 'elevity:chunk-reload-at';
const RELOAD_GUARD_MS = 10_000;

/**
 * Returns true when `error` is a stale-chunk failure AND a reload was triggered
 * (or suppressed by the loop guard) — i.e. the caller should treat it as
 * handled. Shared by the global ErrorHandler and the router navigation-error
 * handler so both recovery paths use one reload-once policy. SSR-safe.
 */
export function maybeReloadForChunkError(error: unknown): boolean {
  if (typeof window === 'undefined') return false;

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String((error as { message?: unknown } | null)?.message ?? error ?? '');

  if (!CHUNK_ERROR_RE.test(message)) return false;

  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY));
    if (last && Date.now() - last < RELOAD_GUARD_MS) {
      // Already reloaded recently — don't loop; let the caller log it.
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // sessionStorage unavailable (private mode / disabled) — reload anyway;
    // a single recovery attempt is better than a dead lazy route.
  }

  window.location.reload();
  return true;
}

/**
 * Global error handler that auto-recovers from stale lazy-chunk errors after a
 * deploy by reloading the tab once (guarded against reload loops). All other
 * errors fall through to the default console.error behaviour.
 */
export class ChunkReloadErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    if (maybeReloadForChunkError(error)) return;
    console.error(error);
  }
}
