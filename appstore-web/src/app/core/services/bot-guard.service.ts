import { Injectable, inject, signal } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiResponse, BotChallengePayload, BotChallengeVerified } from '../models/api.models';
import { ToastService } from './toast.service';

const HUMAN_PASS_KEY = 'sb_human_pass_v1';

export interface ActiveChallengeState {
  challenge: BotChallengePayload;
  reasonMessage: string;
  resolve: (passed: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class BotGuardService {
  // Use HttpBackend to avoid circular DI and interceptor recursion with authInterceptor
  private readonly rawHttp = new HttpClient(inject(HttpBackend));
  private readonly toast = inject(ToastService);

  private readonly startTimestamp = Date.now();
  private lastFocusTimestamp = Date.now();
  private interactionCount = 0;
  private listenersAttached = false;

  readonly activeChallenge = signal<ActiveChallengeState | null>(null);
  readonly verifying = signal(false);
  readonly challengeError = signal<string | null>(null);

  constructor() {
    this.attachPassiveListeners();
  }

  markFormFocused(): void {
    this.lastFocusTimestamp = Date.now();
  }

  buildClientSignalsHeader(): string {
    const dwellMs = Math.max(0, Date.now() - Math.max(this.startTimestamp, this.lastFocusTimestamp - 300));
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { webdriver?: boolean }) : undefined;
    return JSON.stringify({
      dwellMs,
      interactions: this.interactionCount,
      webdriver: Boolean(nav?.webdriver),
    });
  }

  getHumanPass(): string | null {
    try {
      const raw = sessionStorage.getItem(HUMAN_PASS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { token: string; expiresAt: string };
      if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
        sessionStorage.removeItem(HUMAN_PASS_KEY);
        return null;
      }
      return parsed.token;
    } catch {
      return null;
    }
  }

  promptChallenge(challenge: BotChallengePayload, reasonMessage: string): Promise<boolean> {
    const existing = this.activeChallenge();
    if (existing) {
      existing.resolve(false);
    }

    this.challengeError.set(null);
    return new Promise<boolean>((resolve) => {
      this.activeChallenge.set({
        challenge,
        reasonMessage,
        resolve,
      });
    });
  }

  async submitChallengeAnswer(answer: string): Promise<void> {
    const current = this.activeChallenge();
    if (!current || this.verifying()) return;

    this.verifying.set(true);
    this.challengeError.set(null);

    try {
      const res = await firstValueFrom(
        this.rawHttp.post<ApiResponse<BotChallengeVerified>>('/api/security/challenge/verify', {
          challengeToken: current.challenge.challengeToken,
          answer: answer.trim(),
        })
      );

      if (res.success && res.data) {
        sessionStorage.setItem(
          HUMAN_PASS_KEY,
          JSON.stringify({ token: res.data.passToken, expiresAt: res.data.expiresAt })
        );
        this.verifying.set(false);
        this.activeChallenge.set(null);
        this.toast.success('Security verification passed', 'Resuming your request automatically.');
        current.resolve(true);
      } else {
        this.verifying.set(false);
        this.challengeError.set(res.message || 'Verification failed. Please try again.');
      }
    } catch (err: unknown) {
      this.verifying.set(false);
      const msg = (err as { error?: { message?: string } })?.error?.message || 'Incorrect answer. Please try again.';
      this.challengeError.set(msg);
      await this.refreshChallengePrompt();
    }
  }

  async refreshChallengePrompt(): Promise<void> {
    const current = this.activeChallenge();
    if (!current) return;

    try {
      const res = await firstValueFrom(this.rawHttp.post<ApiResponse<BotChallengePayload>>('/api/security/challenge/issue', {}));
      if (res.success && res.data) {
        this.activeChallenge.set({
          ...current,
          challenge: res.data,
        });
      }
    } catch {
      // Keep existing prompt if refresh fails
    }
  }

  cancelChallenge(): void {
    const current = this.activeChallenge();
    if (!current) return;
    this.activeChallenge.set(null);
    this.challengeError.set(null);
    current.resolve(false);
  }

  private attachPassiveListeners(): void {
    if (this.listenersAttached || typeof document === 'undefined') return;
    this.listenersAttached = true;

    const bump = () => {
      this.interactionCount += 1;
    };

    document.addEventListener('pointerdown', bump, { passive: true });
    document.addEventListener('keydown', bump, { passive: true });
    document.addEventListener('touchstart', bump, { passive: true });
    document.addEventListener('scroll', bump, { passive: true });
  }
}
