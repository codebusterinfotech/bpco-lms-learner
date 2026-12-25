import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { refreshInterceptor } from './core/auth/refresh.interceptor';
import { provideServiceWorker } from '@angular/service-worker';
import {
  provideRouter,
  TitleStrategy,
  withInMemoryScrolling,
  withNavigationErrorHandler,
} from '@angular/router';
import {
  provideHttpClient,
  withFetch,
  withInterceptors,
} from '@angular/common/http';
import { providePrimeNG } from 'primeng/config';
import { MessageService } from 'primeng/api';
import Aura from '@primeuix/themes/aura';

import { routes } from './app.routes';
import { tokenInterceptor } from './core/auth/token.interceptor';
import { errorInterceptor } from './core/api/error.interceptor';
import { loggingInterceptor } from './core/api/logging.interceptor';
import { mockApiInterceptor } from './core/api/mock/mock-api.interceptor';
import { AuthService } from './core/auth/auth.service';
import { BrandTitleStrategy, brandName } from './core/brand/brand';
import {
  ChunkReloadErrorHandler,
  maybeReloadForChunkError,
} from './core/chunk-reload.error-handler';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      // A loadComponent() failure after a deploy (old hashed chunk 404s) surfaces
      // here — auto-reload once to fetch the fresh bundle (loop-guarded).
      withNavigationErrorHandler((e) => {
        maybeReloadForChunkError(e.error);
      }),
    ),
    // Recover from stale lazy-chunk errors thrown outside navigation too.
    { provide: ErrorHandler, useClass: ChunkReloadErrorHandler },
    // SW4: the client's name in the browser tab title, only when a client name is set.
    ...(brandName() ? [{ provide: TitleStrategy, useClass: BrandTitleStrategy }] : []),
    // Cookie-based auth → every request sends credentials (token.interceptor).
    // The dev-only mockApiInterceptor is registered LAST (nearest the backend)
    // so the real token/error interceptors still wrap its responses; it is
    // omitted entirely unless environment.enableMockApi is true.
    provideHttpClient(
      withFetch(),
      withInterceptors([
        // Response logging only in local dev / mock builds, never on DEV or production (GL-21).
        ...(environment.logApiResponses ? [loggingInterceptor] : []),
        tokenInterceptor,
        errorInterceptor,
        // After errorInterceptor so an expired token is renewed before the 401 handling (BP-1.4).
        refreshInterceptor,
        ...(environment.enableMockApi ? [mockApiInterceptor] : []),
      ]),
    ),
    // Restore the session (refresh cookie → /me) before the app renders.
    provideAppInitializer(() => inject(AuthService).bootstrapSession()),
    // Global toast host for transient auth messages (sign-in expired, etc.).
    MessageService,
    // PWA. Disabled under `ng serve` (the dev build emits no ngsw-worker.js).
    // registerWhenStable defers registration until the app settles so the SW
    // install doesn't compete with the first paint; the 30s ceiling covers
    // screens that never reach stability (e.g. a polling encode status).
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    // PrimeNG 21 styled theming — Aura preset. darkModeSelector pinned to an
    // unused class so the learner UI stays in its light warm-orange palette.
    providePrimeNG({
      theme: {
        preset: Aura,
        options: {
          darkModeSelector: '.app-dark',
          cssLayer: { name: 'primeng', order: 'primeng' },
        },
      },
    }),
  ],
};
