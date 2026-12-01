import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent],
  template: `
    <div class="min-h-screen ambient-field flex items-center justify-center p-4 relative overflow-hidden">
      <!-- Metallic Rings -->
      <div class="pointer-events-none absolute w-[640px] h-[640px] opacity-45">
        <div class="metallic-ring-thick w-full h-full"></div>
        <div class="metallic-ring absolute inset-16"></div>
      </div>

      <div class="max-w-md w-full glass-card-dark p-8 sm:p-10 relative z-10 space-y-7">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full border border-white/25 flex items-center justify-center font-mono text-xs text-[#F4F4F1]">
              SB
            </div>
            <div>
              <span class="block text-[10px] uppercase tracking-[0.22em] text-[#A8AAA7]">SolidBuilds Admin</span>
              <h1 class="text-xl font-semibold text-[#F4F4F1]">Administrator Console</h1>
            </div>
          </div>
          <a routerLink="/" class="text-xs text-[#C5C8C7] hover:text-white underline">Storefront</a>
        </div>

        @if (errorMessage()) {
          <div class="p-3.5 rounded-2xl bg-white/10 border border-white/20 text-xs text-[#F4F4F1] flex items-center gap-2.5">
            <app-icon name="alert" [size]="15"></app-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        @if (step() === 'credentials') {
          <form [formGroup]="form" (ngSubmit)="submitCredentials()" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-[#D9DADB] mb-1.5">Administrator Email</label>
              <input
                formControlName="email"
                type="email"
                placeholder="dhanusubramanir@gmail.com"
                class="w-full rounded-xl bg-white/10 border border-white/20 px-4 py-2.5 text-sm text-[#F4F4F1] placeholder:text-[#A8AAA7] focus:outline-none focus:border-white/60"
              />
            </div>

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-medium text-[#D9DADB]">Password</label>
                <a routerLink="/forgot-password" class="text-[11px] text-[#C5C8C7] hover:text-white underline">Forgot password?</a>
              </div>
              <input
                formControlName="password"
                type="password"
                placeholder="Enter administrator password"
                class="w-full rounded-xl bg-white/10 border border-white/20 px-4 py-2.5 text-sm text-[#F4F4F1] placeholder:text-[#A8AAA7] focus:outline-none focus:border-white/60"
              />
            </div>

            <label class="flex items-center gap-2.5 text-xs text-[#C5C8C7] cursor-pointer select-none">
              <input formControlName="rememberMe" type="checkbox" class="accent-[#F4F4F1]" />
              <span>Remember authenticated session (14 days)</span>
            </label>

            <button
              type="submit"
              [disabled]="form.invalid || loading()"
              class="w-full py-3 rounded-full bg-[#F4F4F1] text-[#181A1B] text-sm font-semibold hover:bg-white transition-all cursor-pointer disabled:opacity-50"
            >
              {{ loading() ? 'Sending OTP...' : 'Send OTP to Continue' }}
            </button>
          </form>

          <div class="p-3.5 rounded-2xl bg-white/5 border border-white/15 flex items-center justify-between gap-3 text-[11px]">
            <div class="min-w-0">
              <span class="block font-medium text-[#F4F4F1]">Administrator Login ID</span>
              <span class="font-mono text-[#A8AAA7] break-all">dhanusubramanir&#64;gmail.com</span>
            </div>
            <button
              type="button"
              (click)="fillDemoAdmin()"
              class="px-3 py-1.5 rounded-full border border-white/25 text-[#F4F4F1] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              Autofill
            </button>
          </div>
        } @else {
          <form [formGroup]="otpForm" (ngSubmit)="submitOtp()" class="space-y-4">
            <div class="p-3.5 rounded-2xl bg-white/5 border border-white/15 text-xs space-y-1">
              <p class="font-medium text-[#F4F4F1]">OTP Verification Required</p>
              <p class="text-[#C5C8C7]">
                Enter the 6-digit verification code sent to
                <span class="font-mono text-[#F4F4F1]">{{ challengeEmail() }}</span>.
              </p>
            </div>

            @if (otpPreview()) {
              <div class="p-3 rounded-2xl bg-white/10 border border-white/25 flex items-center justify-between gap-2 text-xs">
                <span class="text-[#D9DADB]">Local OTP Preview: <strong class="font-mono text-white tracking-widest">{{ otpPreview() }}</strong></span>
                <button
                  type="button"
                  (click)="otpForm.patchValue({ otpCode: otpPreview()! })"
                  class="px-2.5 py-1 rounded-full bg-[#F4F4F1] text-[#181A1B] font-medium text-[11px] cursor-pointer"
                >
                  Fill OTP
                </button>
              </div>
            }

            <div>
              <label class="block text-xs font-medium text-[#D9DADB] mb-1.5">6-Digit OTP Code</label>
              <input
                formControlName="otpCode"
                type="text"
                maxlength="6"
                inputmode="numeric"
                placeholder="000000"
                class="w-full rounded-xl bg-white/10 border border-white/20 px-4 py-3 text-center font-mono text-xl tracking-[0.45em] text-[#F4F4F1] placeholder:text-[#A8AAA7] focus:outline-none focus:border-white/60"
              />
            </div>

            <button
              type="submit"
              [disabled]="otpForm.invalid || loading()"
              class="w-full py-3 rounded-full bg-[#F4F4F1] text-[#181A1B] text-sm font-semibold hover:bg-white transition-all cursor-pointer disabled:opacity-50"
            >
              {{ loading() ? 'Verifying OTP...' : 'Verify OTP & Sign In' }}
            </button>

            <div class="flex items-center justify-between text-xs pt-1">
              <button type="button" (click)="step.set('credentials'); errorMessage.set(null)" class="text-[#C5C8C7] hover:text-white underline cursor-pointer">
                Back
              </button>
              <button type="button" (click)="submitCredentials()" [disabled]="loading()" class="text-[#C5C8C7] hover:text-white underline cursor-pointer">
                Resend OTP
              </button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
})
export class AdminLoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly step = signal<'credentials' | 'otp'>('credentials');
  readonly challengeEmail = signal('dhanusubramanir@gmail.com');
  readonly otpPreview = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['dhanusubramanir@gmail.com', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    rememberMe: [true],
  });

  readonly otpForm = this.fb.nonNullable.group({
    otpCode: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  fillDemoAdmin(): void {
    this.form.patchValue({ email: 'dhanusubramanir@gmail.com', password: 'Admin@12345', rememberMe: true });
  }

  submitCredentials(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { email, password, rememberMe } = this.form.getRawValue();
    this.auth.adminLogin(email, password, rememberMe).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.challengeEmail.set(res.data.email);
        this.otpPreview.set(res.data.otpPreview ?? null);
        this.otpForm.reset({ otpCode: '' });
        this.step.set('otp');
        this.toast.info('OTP Issued', res.data.message);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'Administrator authentication failed.');
      },
    });
  }

  submitOtp(): void {
    if (this.otpForm.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { rememberMe } = this.form.getRawValue();
    const { otpCode } = this.otpForm.getRawValue();
    this.auth.verifyAdminOtp(this.challengeEmail(), otpCode, rememberMe).subscribe({
      next: () => {
        this.loading.set(false);
        this.toast.success('Admin OTP verified');
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/admin/dashboard';
        this.router.navigateByUrl(returnUrl);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'Invalid or expired OTP code.');
      },
    });
  }
}
