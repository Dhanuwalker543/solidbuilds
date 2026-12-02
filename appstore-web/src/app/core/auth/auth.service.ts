import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { ToastService } from '../services/toast.service';
import {
  AdminOtpChallengeResponse,
  ApiResponse,
  AuthResponse,
  ReviewDto,
  SupportTicketDto,
  TokenDispatchResponse,
  UserDownloadItem,
  UserProfile,
} from '../models/api.models';

interface StoredSession {
  token: string;
  expiresAt: string;
  user: UserProfile;
}

const USER_SESSION_KEY = 'atelier_user_session_v1';
const ADMIN_SESSION_KEY = 'atelier_admin_session_v1';

@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly _nowTick = signal(Date.now());
  private readonly _userSession = signal<StoredSession | null>(this.loadSession(USER_SESSION_KEY));
  private readonly _adminSession = signal<StoredSession | null>(this.loadSession(ADMIN_SESSION_KEY));
  private adminExpiryTimer?: ReturnType<typeof setTimeout>;
  private readonly sessionWatchInterval?: ReturnType<typeof setInterval>;
  private redirectingExpiredAdmin = false;

  readonly currentUser = computed(() => this._userSession()?.user ?? null);
  readonly currentAdmin = computed(() => this._adminSession()?.user ?? null);
  readonly isUserAuthenticated = computed(() => {
    this._nowTick();
    return !!this._userSession()?.token && !this.isExpired(this._userSession());
  });
  readonly isAdminAuthenticated = computed(() => {
    this._nowTick();
    const sess = this._adminSession();
    return !!sess?.token && !this.isExpired(sess) && sess.user.roles.includes('Admin');
  });

  constructor() {
    this.scheduleAdminExpiryTimer();
    if (typeof window !== 'undefined') {
      this.sessionWatchInterval = setInterval(() => this.checkAdminSessionClock(), 15000);
      window.addEventListener('focus', this.onWindowResume);
      window.addEventListener('storage', this.onStorageChanged);
    }
  }

  ngOnDestroy(): void {
    if (this.adminExpiryTimer) clearTimeout(this.adminExpiryTimer);
    if (this.sessionWatchInterval) clearInterval(this.sessionWatchInterval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', this.onWindowResume);
      window.removeEventListener('storage', this.onStorageChanged);
    }
  }

  private readonly onWindowResume = (): void => {
    this.checkAdminSessionClock();
  };

  private readonly onStorageChanged = (e: StorageEvent): void => {
    if (e.key === ADMIN_SESSION_KEY || e.key === null) {
      const latest = this.loadSession(ADMIN_SESSION_KEY);
      this._adminSession.set(latest);
      if (!latest && this.router.url.startsWith('/admin') && !this.router.url.startsWith('/admin/login')) {
        this.handleAdminSessionExpired(this.router.url);
      }
    }
    if (e.key === USER_SESSION_KEY || e.key === null) {
      this._userSession.set(this.loadSession(USER_SESSION_KEY));
    }
  };

  getUserToken(): string | null {
    const sess = this._userSession();
    if (!sess || this.isExpired(sess)) return null;
    return sess.token;
  }

  getAdminToken(): string | null {
    const sess = this._adminSession();
    if (!sess || this.isExpired(sess) || !sess.user.roles.includes('Admin')) return null;
    return sess.token;
  }

  ensureValidAdminSession(): boolean {
    const sess = this._adminSession() ?? this.loadSession(ADMIN_SESSION_KEY);
    if (!sess || this.isExpired(sess) || !sess.user.roles.includes('Admin')) {
      if (this._adminSession()) {
        this.clearAdminStorage();
      }
      return false;
    }
    if (this._adminSession() !== sess) {
      this._adminSession.set(sess);
    }
    return true;
  }

  verifyAdminSessionWithServer(): void {
    if (!this.ensureValidAdminSession()) {
      this.handleAdminSessionExpired(this.router.url);
      return;
    }
    this.http.get<ApiResponse<UserProfile>>('/api/auth/profile').subscribe({
      next: (res) => {
        if (!res.success || !res.data || !res.data.roles.includes('Admin')) {
          this.handleAdminSessionExpired(this.router.url);
          return;
        }
        const current = this._adminSession();
        if (current) {
          const updated: StoredSession = { ...current, user: res.data };
          this._adminSession.set(updated);
          this.persistUpdatedSession(ADMIN_SESSION_KEY, updated);
        }
      },
      error: () => {
        // Interceptor redirects 401/403; network/transient errors are ignored gracefully to avoid spurious kicks
      },
    });
  }

  handleAdminSessionExpired(returnUrl?: string): void {
    const hadSession = !!this._adminSession() || !!localStorage.getItem(ADMIN_SESSION_KEY) || !!sessionStorage.getItem(ADMIN_SESSION_KEY);
    this.clearAdminStorage();
    if (this.redirectingExpiredAdmin) return;

    const currentUrl = returnUrl || this.router.url;
    if (currentUrl.startsWith('/admin/login')) return;

    this.redirectingExpiredAdmin = true;
    if (hadSession) {
      this.toast.error('Admin session expired', 'Please sign in again to continue.');
    }
    this.router
      .navigate(['/admin/login'], {
        queryParams: currentUrl.startsWith('/admin') ? { returnUrl: currentUrl } : undefined,
      })
      .finally(() => {
        this.redirectingExpiredAdmin = false;
      });
  }

  private checkAdminSessionClock(): void {
    this._nowTick.set(Date.now());
    const sess = this._adminSession();
    if (sess && this.isExpired(sess)) {
      this.clearAdminStorage();
      if (this.router.url.startsWith('/admin') && !this.router.url.startsWith('/admin/login')) {
        this.handleAdminSessionExpired(this.router.url);
      }
    }
    const userSess = this._userSession();
    if (userSess && this.isExpired(userSess)) {
      localStorage.removeItem(USER_SESSION_KEY);
      sessionStorage.removeItem(USER_SESSION_KEY);
      this._userSession.set(null);
    }
  }

  private clearAdminStorage(): void {
    if (this.adminExpiryTimer) {
      clearTimeout(this.adminExpiryTimer);
      this.adminExpiryTimer = undefined;
    }
    localStorage.removeItem(ADMIN_SESSION_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    this._adminSession.set(null);
  }

  private scheduleAdminExpiryTimer(): void {
    if (this.adminExpiryTimer) {
      clearTimeout(this.adminExpiryTimer);
      this.adminExpiryTimer = undefined;
    }
    const sess = this._adminSession();
    if (!sess?.expiresAt) return;
    const msLeft = new Date(sess.expiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      this.checkAdminSessionClock();
      return;
    }
    // JavaScript setTimeout caps around 2^31 - 1 ms (~24.8 days)
    const clampedMs = Math.min(msLeft + 50, 2_147_000_000);
    this.adminExpiryTimer = setTimeout(() => this.checkAdminSessionClock(), clampedMs);
  }

  register(formData: FormData): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>('/api/auth/register', formData).pipe(
      tap((res) => {
        if (res.success && res.data) {
          this.saveSession(USER_SESSION_KEY, res.data, true);
          this._userSession.set({ token: res.data.token, expiresAt: res.data.expiresAt, user: res.data.user });
        }
      })
    );
  }

  login(email: string, password: string, rememberMe: boolean, hpWebsite?: string): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>('/api/auth/login', { email, password, rememberMe, hpWebsite }).pipe(
      tap((res) => {
        if (res.success && res.data) {
          this.saveSession(USER_SESSION_KEY, res.data, rememberMe);
          this._userSession.set({ token: res.data.token, expiresAt: res.data.expiresAt, user: res.data.user });
        }
      })
    );
  }

  adminLogin(email: string, password: string, rememberMe: boolean): Observable<ApiResponse<AdminOtpChallengeResponse>> {
    return this.http.post<ApiResponse<AdminOtpChallengeResponse>>('/api/auth/admin-login', { email, password, rememberMe }).pipe(
      tap((res) => {
        if (res.success && res.data && !res.data.otpRequired && res.data.auth) {
          this.saveSession(ADMIN_SESSION_KEY, res.data.auth, rememberMe);
          this._adminSession.set({
            token: res.data.auth.token,
            expiresAt: res.data.auth.expiresAt,
            user: res.data.auth.user,
          });
          this.scheduleAdminExpiryTimer();
        }
      })
    );
  }

  verifyAdminOtp(email: string, otpCode: string, rememberMe: boolean): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>('/api/auth/admin-verify-otp', { email, otpCode, rememberMe }).pipe(
      tap((res) => {
        if (res.success && res.data) {
          this.saveSession(ADMIN_SESSION_KEY, res.data, rememberMe);
          this._adminSession.set({ token: res.data.token, expiresAt: res.data.expiresAt, user: res.data.user });
          this.scheduleAdminExpiryTimer();
        }
      })
    );
  }

  forgotPassword(email: string): Observable<ApiResponse<TokenDispatchResponse>> {
    return this.http.post<ApiResponse<TokenDispatchResponse>>('/api/auth/forgot-password', { email });
  }

  resetPassword(email: string, token: string, newPassword: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>('/api/auth/reset-password', { email, token, newPassword });
  }

  verifyEmail(email: string, token: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>('/api/auth/verify-email', { email, token }).pipe(
      tap(() => {
        const current = this._userSession();
        if (current && current.user.email.toLowerCase() === email.toLowerCase()) {
          const updated: StoredSession = { ...current, user: { ...current.user, isEmailVerified: true } };
          this._userSession.set(updated);
          this.persistUpdatedSession(USER_SESSION_KEY, updated);
        }
      })
    );
  }

  resendVerification(): Observable<ApiResponse<TokenDispatchResponse>> {
    return this.http.post<ApiResponse<TokenDispatchResponse>>('/api/auth/resend-verification', {});
  }

  refreshProfile(): Observable<ApiResponse<UserProfile>> {
    return this.http.get<ApiResponse<UserProfile>>('/api/auth/profile').pipe(
      tap((res) => {
        if (res.success && res.data) {
          const current = this._userSession();
          if (current) {
            const updated: StoredSession = { ...current, user: res.data };
            this._userSession.set(updated);
            this.persistUpdatedSession(USER_SESSION_KEY, updated);
          }
        }
      })
    );
  }

  updateProfile(payload: {
    fullName: string;
    dateOfBirth: string;
    phoneNumber: string;
    country: string;
    state: string;
    city: string;
  }): Observable<ApiResponse<UserProfile>> {
    return this.http.put<ApiResponse<UserProfile>>('/api/auth/profile', payload).pipe(
      tap((res) => {
        if (res.success && res.data) {
          const current = this._userSession();
          if (current) {
            const updated: StoredSession = { ...current, user: res.data };
            this._userSession.set(updated);
            this.persistUpdatedSession(USER_SESSION_KEY, updated);
          }
        }
      })
    );
  }

  uploadAvatar(file: File): Observable<ApiResponse<UserProfile>> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<ApiResponse<UserProfile>>('/api/auth/profile/avatar', fd).pipe(
      tap((res) => {
        if (res.success && res.data) {
          const current = this._userSession();
          if (current) {
            const updated: StoredSession = { ...current, user: res.data };
            this._userSession.set(updated);
            this.persistUpdatedSession(USER_SESSION_KEY, updated);
          }
        }
      })
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>('/api/auth/change-password', { currentPassword, newPassword });
  }

  getMyDownloads(): Observable<ApiResponse<UserDownloadItem[]>> {
    return this.http.get<ApiResponse<UserDownloadItem[]>>('/api/auth/my-downloads');
  }

  getMyReviews(): Observable<ApiResponse<ReviewDto[]>> {
    return this.http.get<ApiResponse<ReviewDto[]>>('/api/auth/my-reviews');
  }

  getMyTickets(): Observable<ApiResponse<SupportTicketDto[]>> {
    return this.http.get<ApiResponse<SupportTicketDto[]>>('/api/auth/my-tickets');
  }

  calculateAgeFromDob(dobString: string): number {
    if (!dobString) return 0;
    const dob = new Date(dobString);
    if (Number.isNaN(dob.getTime())) return 0;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return Math.max(0, age);
  }

  logoutUser(): void {
    localStorage.removeItem(USER_SESSION_KEY);
    sessionStorage.removeItem(USER_SESSION_KEY);
    this._userSession.set(null);
    this.router.navigate(['/']);
  }

  logoutAdmin(): void {
    localStorage.removeItem(ADMIN_SESSION_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    this._adminSession.set(null);
    this.router.navigate(['/admin/login']);
  }

  private saveSession(key: string, auth: AuthResponse, rememberMe: boolean): void {
    const payload = JSON.stringify({ token: auth.token, expiresAt: auth.expiresAt, user: auth.user });
    if (rememberMe) {
      localStorage.setItem(key, payload);
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, payload);
      localStorage.removeItem(key);
    }
  }

  private persistUpdatedSession(key: string, sess: StoredSession): void {
    const json = JSON.stringify(sess);
    if (localStorage.getItem(key)) localStorage.setItem(key, json);
    else sessionStorage.setItem(key, json);
  }

  private loadSession(key: string): StoredSession | null {
    try {
      const raw = localStorage.getItem(key) ?? sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredSession;
      if (this.isExpired(parsed)) {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private isExpired(sess: StoredSession | null): boolean {
    if (!sess?.expiresAt) return true;
    return new Date(sess.expiresAt).getTime() <= Date.now();
  }
}
