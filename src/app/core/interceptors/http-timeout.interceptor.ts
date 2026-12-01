import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { timeout, catchError, throwError } from 'rxjs';
import { StorageService } from '../services/storage.service';

/** Default timeout for outbound HTTP requests made by the API tester (ms). */
export const DEFAULT_HTTP_TIMEOUT_MS = 120_000;

export const httpTimeoutInterceptor: HttpInterceptorFn = (req, next) => {
  const storage = inject(StorageService);
  const configuredSeconds = storage.preferences().apiTimeoutSeconds;
  const timeoutMs =
    typeof configuredSeconds === 'number' && configuredSeconds >= 5
      ? Math.min(600, Math.round(configuredSeconds)) * 1000
      : DEFAULT_HTTP_TIMEOUT_MS;

  return next(req).pipe(
    timeout({
      each: timeoutMs,
      with: () =>
        throwError(() => ({
          name: 'TimeoutError',
          message: `Request timed out after ${timeoutMs / 1000}s`
        }))
    }),
    catchError(err => throwError(() => err))
  );
};