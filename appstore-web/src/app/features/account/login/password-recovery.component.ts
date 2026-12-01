import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';

@Component({
  selector: 'app-password-recovery',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent],
  template: `
    <div class="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-14">
      <div class="max-w-md w-full glass-card p-8 sm:p-10 space-y-6">
        <div class="text-center space-y-2">
          <span class="circle-index mx-auto">KEY</span>
          <h1 class="text-2xl font-semibold text-[#181A1B]">Password Recovery</h1>
          <p class="text-xs text-[#454849]">Request a secure verification token and set a new password.</p>
        </div>

        @if (stage() === 'request') {
          <form [formGroup]="requestForm" (ngSubmit)="requestToken()" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Account Email</label>
              <input formControlName="email" type="email" placeholder="you@domain.com" class="glass-input" />
            </div>
            <button type="submit" [disabled]="requestForm.invalid || busy()" class="btn-pill-primary w-full">
              {{ busy() ? 'Generating Token...' : 'Request Reset Token' }}
            </button>
          </form>
        } @else {
          @if (tokenPreview()) {
            <div class="p-3.5 rounded-2xl bg-[#E8E9E7] border border-[#C5C8C7] text-xs space-y-1">
              <span class="text-[#454849] block">Local Development Reset Token:</span>
              <code class="font-mono font-semibold text-[#181A1B]">{{ tokenPreview() }}</code>
            </div>
          }

          <form [formGroup]="resetForm" (ngSubmit)="resetPassword()" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Email</label>
              <input formControlName="email" type="email" class="glass-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Reset Token</label>
              <input formControlName="token" type="text" placeholder="Enter verification token" class="glass-input font-mono" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">New Password (min 8 chars)</label>
              <input formControlName="newPassword" type="password" class="glass-input" />
            </div>
            <button type="submit" [disabled]="resetForm.invalid || busy()" class="btn-pill-primary w-full">
              {{ busy() ? 'Updating Password...' : 'Reset Password' }}
            </button>
          </form>
        }

        <div class="text-center pt-2 border-t border-[#D9DADB]">
          <a routerLink="/login" class="text-xs text-[#252728] hover:underline inline-flex items-center gap-1.5">
            <app-icon name="chevron-left" [size]="14"></app-icon>
            <span>Return to Sign In</span>
          </a>
        </div>
      </div>
    </div>
  `,
})
export class PasswordRecoveryComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly stage = signal<'request' | 'reset'>('request');
  readonly busy = signal(false);
  readonly tokenPreview = signal<string | null>(null);

  readonly requestForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly resetForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    token: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  requestToken(): void {
    if (this.requestForm.invalid || this.busy()) return;
    this.busy.set(true);
    const email = this.requestForm.getRawValue().email;
    this.auth.forgotPassword(email).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.tokenPreview.set(res.data?.tokenPreview ?? null);
        this.resetForm.patchValue({ email, token: res.data?.tokenPreview ?? '' });
        this.stage.set('reset');
        this.toast.info('Reset code issued', res.message);
      },
      error: () => {
        this.busy.set(false);
        this.toast.error('Unable to issue reset token');
      },
    });
  }

  resetPassword(): void {
    if (this.resetForm.invalid || this.busy()) return;
    this.busy.set(true);
    const { email, token, newPassword } = this.resetForm.getRawValue();
    this.auth.resetPassword(email, token, newPassword).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success('Password updated', 'You may now sign in with your new password.');
        this.router.navigate(['/login']);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.error('Reset failed', err?.error?.message || 'Invalid or expired token.');
      },
    });
  }
}
