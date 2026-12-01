import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { ClipRevealDirective, CursorSpotlightDirective } from '../../../shared/directives/motion.directives';

@Component({
  selector: 'app-user-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent, ClipRevealDirective, CursorSpotlightDirective],
  template: `
    <div class="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-14 relative overflow-hidden">
      <div class="pointer-events-none absolute w-[560px] h-[560px] opacity-40 hidden sm:block">
        <div class="metallic-ring w-full h-full"></div>
      </div>

      <div appClipReveal appCursorSpotlight class="max-w-md w-full glass-card p-8 sm:p-10 relative z-10 space-y-7">
        <div class="space-y-2 text-center">
          <span class="circle-index mx-auto">IN</span>
          <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Welcome Back</h1>
          <p class="text-xs text-[#454849]">Sign in to manage downloads, reviews, and support tickets.</p>
        </div>

        @if (errorMessage()) {
          <div class="p-3.5 rounded-2xl bg-[#252728] text-[#F4F4F1] text-xs flex items-center gap-2.5">
            <app-icon name="alert" [size]="15"></app-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;" aria-hidden="true">
            <label for="login-website-hp">Company Website</label>
            <input id="login-website-hp" formControlName="hpWebsite" type="text" tabindex="-1" autocomplete="off" />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">Email Address</label>
            <input formControlName="email" type="email" placeholder="alex.mercer@solidbuilds.io" class="glass-input" />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-xs font-medium text-[#252728]">Password</label>
              <a routerLink="/forgot-password" class="text-[11px] text-[#454849] hover:text-[#181A1B] underline">
                Forgot password?
              </a>
            </div>
            <input formControlName="password" type="password" placeholder="Enter your password" class="glass-input" />
          </div>

          <label class="flex items-center gap-2.5 text-xs text-[#454849] cursor-pointer select-none">
            <input formControlName="rememberMe" type="checkbox" class="rounded border-[#C5C8C7] accent-[#181A1B]" />
            <span>Keep me signed in on this device</span>
          </label>

          <button type="submit" [disabled]="form.invalid || loading()" class="btn-pill-primary w-full !py-3">
            {{ loading() ? 'Authenticating...' : 'Sign In' }}
          </button>
        </form>

        <!-- Demo Member Autofill -->
        <div class="p-3.5 rounded-2xl bg-[#E8E9E7]/75 border border-[#C5C8C7]/70 flex items-center justify-between gap-3 text-[11px]">
          <div class="text-[#454849]">
            <span class="block font-semibold text-[#252728]">Demo Member Account</span>
            <span class="font-mono">alex.mercer&#64;solidbuilds.io</span>
          </div>
          <button type="button" (click)="fillDemo()" class="btn-pill-glass !py-1.5 !px-3 !text-[11px]">
            Use Demo
          </button>
        </div>

        <p class="text-center text-xs text-[#454849]">
          New to SolidBuilds?
          <a routerLink="/register" class="font-semibold text-[#181A1B] hover:underline">Create an account</a>
        </p>
      </div>
    </div>
  `,
})
export class UserLoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    rememberMe: [true],
    hpWebsite: [''],
  });

  fillDemo(): void {
    this.form.patchValue({ email: 'alex.mercer@solidbuilds.io', password: 'User@12345', rememberMe: true });
  }

  submit(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { email, password, rememberMe, hpWebsite } = this.form.getRawValue();
    this.auth.login(email, password, rememberMe, hpWebsite || undefined).subscribe({
      next: () => {
        this.loading.set(false);
        this.toast.success('Welcome back', 'Signed in successfully.');
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/profile';
        this.router.navigateByUrl(returnUrl);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'Invalid email or password.');
      },
    });
  }
}
