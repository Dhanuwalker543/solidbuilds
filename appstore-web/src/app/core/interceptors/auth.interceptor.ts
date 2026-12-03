import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { BotChallengePayload } from '../models/api.models';
import { BotGuardService } from '../services/bot-guard.service';
import { ToastService } from '../services/toast.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const botGuard = inject(BotGuardService);

  const isAdminRoute = router.url.startsWith('/admin');
  const url = req.url;

  const isAdminOnlyEndpoint =
    url.startsWith('/api/analytics') && !url.includes('track-visit') ||
    url.startsWith('/api/reports') ||
    url.startsWith('/api/users') ||
    url.startsWith('/api/security') && !url.includes('/challenge/') ||
    url.startsWith('/api/media') ||
    url.startsWith('/api/telegram') ||
    url.startsWith('/api/coffee/donations') && req.method !== 'POST' ||
    (url === '/api/coffee' && req.method === 'PUT') ||
    (url.startsWith('/api/settings') && (req.method === 'PUT' || url.includes('/admin/'))) ||
    url.includes('/moderate') ||
    (url.includes('/upload') && !url.includes('/profile/avatar') && !url.includes('/support/upload-attachment'));

  if (isAdminRoute && !router.url.startsWith('/admin/login') && !auth.ensureValidAdminSession()) {
    auth.handleAdminSessionExpired(router.url);
    return throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Admin session expired' }));
  }

  const token =
    isAdminRoute || isAdminOnlyEndpoint
      ? auth.getAdminToken() ?? auth.getUserToken()
      : auth.getUserToken() ?? auth.getAdminToken();

  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const isPublicPost = req.method === 'POST' && !url.includes('/api/security/challenge');
  if (isPublicPost) {
    headers['X-Client-Signals'] = botGuard.buildClientSignalsHeader();
  }

  const humanPass = botGuard.getHumanPass();
  if (humanPass) {
    headers['X-Human-Pass'] = humanPass;
  }

  const apiBase = environment.apiBaseUrl.replace(/\/+$/, '');
  const directRenderBase = (environment.directRenderBaseUrl ?? '').replace(/\/+$/, '');
  const useDirectRender =
    !!directRenderBase &&
    (/^\/api\/applications\/\d+\/(upload|versions|file)(\?|$)/i.test(url) ||
      /^\/api\/media\/extract-apk-logo(\?|$)/i.test(url));
  const effectiveApiBase = useDirectRender ? directRenderBase : apiBase;
  const targetUrl = effectiveApiBase && url.startsWith('/api') ? `${effectiveApiBase}${url}` : url;

  const cloned =
    Object.keys(headers).length > 0 || targetUrl !== url
      ? req.clone({
          url: targetUrl,
          setHeaders: Object.keys(headers).length > 0 ? headers : undefined,
        })
      : req;

  return next(cloned).pipe(
    map((event) => {
      if (event instanceof HttpResponse && event.body && typeof event.body === 'object') {
        return event.clone({ body: prefixMediaUrls(event.body, apiBase, directRenderBase) });
      }
      return event;
    }),
    catchError((err: HttpErrorResponse) => {
      const botData = err.error?.data as
        | { botDetected?: boolean; botChallengeRequired?: boolean; challenge?: BotChallengePayload }
        | undefined;

      if (err.status === 429 && botData?.botChallengeRequired && botData.challenge && !url.includes('/api/security/challenge')) {
        return from(botGuard.promptChallenge(botData.challenge, err.error?.message || 'Please verify to continue.')).pipe(
          switchMap((passed) => {
            if (!passed) return throwError(() => err);
            const refreshedPass = botGuard.getHumanPass();
            const retryHeaders = refreshedPass ? { ...headers, 'X-Human-Pass': refreshedPass } : headers;
            return next(req.clone({ setHeaders: retryHeaders }));
          })
        );
      }

      if (err.status === 403 && botData?.botDetected) {
        toast.error('Security Check Blocked', err.error?.message || 'Automated or blocked request rejected.');
      } else if ((err.status === 401 || err.status === 403) && (isAdminRoute || isAdminOnlyEndpoint) && !url.includes('/api/auth/admin-login') && !url.includes('/api/auth/admin-verify-otp')) {
        auth.handleAdminSessionExpired(router.url);
      } else if (err.status >= 500) {
        toast.error('A server error occurred. Please try again shortly.');
      }
      return throwError(() => err);
    })
  );
};

export function resolveBackendAssetUrl(
  value: string,
  apiBase = environment.apiBaseUrl,
  directRenderBase = environment.directRenderBaseUrl ?? '',
): string {
  const cleanBase = apiBase.replace(/\/+$/, '');
  const cleanRender = directRenderBase.replace(/\/+$/, '');
  if (!cleanBase && cleanRender && value.startsWith(`${cleanRender}/storage/`)) {
    return value.slice(cleanRender.length);
  }
  if (/^\/api\/applications\/\d+\/file(\?.*)?$/i.test(value)) {
    const fileHost = cleanBase || cleanRender;
    return fileHost ? `${fileHost}${value}` : value;
  }
  if (!cleanBase) return value;
  if (value.startsWith('/storage/')) {
    return `${cleanBase}${value}`;
  }
  return value;
}

function prefixMediaUrls<T>(value: T, apiBase: string, directRenderBase = ''): T {
  if (typeof value === 'string') {
    return resolveBackendAssetUrl(value, apiBase, directRenderBase) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => prefixMediaUrls(item, apiBase, directRenderBase)) as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = prefixMediaUrls(v, apiBase, directRenderBase);
    }
    return out as T;
  }
  return value;
}
