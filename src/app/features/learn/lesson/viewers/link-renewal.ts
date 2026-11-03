// src/app/features/learn/lesson/viewers/link-renewal.ts

/** Asks the API for a fresh copy of the lesson's content (with new file links). */
export type RenewContent<T> = () => Promise<T | null>;

/** A link that fails again within this time is not renewed again: the viewer shows its error. */
const RENEW_GAP_MS = 60_000;

/**
 * SEC61 / DEC-76: lesson files come from Bunny's CDN with signed links that run out after
 * 2 to 3 hours. When a file stops loading, the viewer asks for the lesson again, takes the
 * fresh link and carries on from the same spot, so the learner notices nothing. Loads that
 * fail together share one request; at most one renewal a minute, so a link that keeps
 * failing ends in the viewer's normal error.
 */
export class LinkRenewal<T> {
  private lastAt = 0;
  private running: Promise<T | null> | null = null;

  constructor(private readonly source: () => RenewContent<T> | null) {}

  /** Fresh content, or null when none may be asked for now or the request failed. */
  renew(): Promise<T | null> {
    if (this.running) return this.running;
    const fetchFresh = this.source();
    const now = Date.now();
    if (!fetchFresh || now - this.lastAt < RENEW_GAP_MS) return Promise.resolve(null);
    this.lastAt = now;
    this.running = fetchFresh()
      .catch(() => null)
      .finally(() => { this.running = null; });
    return this.running;
  }
}
