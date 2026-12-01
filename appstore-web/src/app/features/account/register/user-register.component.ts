import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { ClipRevealDirective, CursorSpotlightDirective } from '../../../shared/directives/motion.directives';

@Component({
  selector: 'app-user-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent, ClipRevealDirective, CursorSpotlightDirective],
  template: `
    <div class="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div appClipReveal appCursorSpotlight class="glass-card p-6 sm:p-10 space-y-8">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-3 mb-2">
              <span class="circle-index">REG</span>
              <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Member Onboarding</span>
            </div>
            <h1 class="text-3xl font-semibold tracking-tight text-[#181A1B]">Create Your Account</h1>
            <p class="text-xs text-[#454849] mt-1">All fields help personalize regional availability and safeguard downloads.</p>
          </div>

          <!-- Profile Picture Preview Picker -->
          <label class="flex flex-col items-center gap-2 cursor-pointer group shrink-0">
            <div class="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-dashed border-[#C5C8C7] bg-white/70 overflow-hidden flex items-center justify-center group-hover:border-[#181A1B] transition-colors">
              @if (avatarPreview()) {
                <img [src]="avatarPreview()!" alt="Avatar preview" class="w-full h-full object-cover" />
              } @else {
                <app-icon name="user" [size]="26" customClass="text-[#A8AAA7]"></app-icon>
              }
            </div>
            <span class="text-[11px] font-medium text-[#252728] underline">Upload Photo</span>
            <input type="file" accept="image/*" (change)="onAvatarPicked($event)" class="hidden" />
          </label>
        </div>

        @if (errorMessage()) {
          <div class="p-3.5 rounded-2xl bg-[#252728] text-[#F4F4F1] text-xs flex items-center gap-2.5">
            <app-icon name="alert" [size]="15"></app-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-5">
          <div style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;" aria-hidden="true">
            <label for="reg-website-hp">Company Website</label>
            <input id="reg-website-hp" formControlName="hpWebsite" type="text" tabindex="-1" autocomplete="off" />
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Full Name *</label>
              <input formControlName="fullName" type="text" placeholder="Jordan Hayes" class="glass-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Email Address *</label>
              <input formControlName="email" type="email" placeholder="jordan@example.com" class="glass-input" />
            </div>
          </div>

          <div class="grid sm:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Password (min 8 chars) *</label>
              <input formControlName="password" type="password" placeholder="Create strong password" class="glass-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Date of Birth *</label>
              <input formControlName="dateOfBirth" type="date" (change)="syncDob()" class="glass-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Calculated Age</label>
              <div class="glass-input bg-[#E8E9E7]/75 font-mono text-[#181A1B] flex items-center justify-between">
                <span>{{ calculatedAge() > 0 ? calculatedAge() + ' years' : 'Select DOB' }}</span>
                <span class="text-[10px] uppercase text-[#454849]">Auto</span>
              </div>
            </div>
          </div>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Phone Number *</label>
              <input formControlName="phoneNumber" type="tel" placeholder="+91 98200 12345" class="glass-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Country *</label>
              <input formControlName="country" type="text" placeholder="India" class="glass-input" />
            </div>
          </div>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">State / Province *</label>
              <input formControlName="state" type="text" placeholder="Maharashtra" class="glass-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">City *</label>
              <input formControlName="city" type="text" placeholder="Mumbai" class="glass-input" />
            </div>
          </div>

          <div class="pt-4 border-t border-[#D9DADB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p class="text-xs text-[#454849]">
              Already registered?
              <a routerLink="/login" class="font-semibold text-[#181A1B] underline">Sign In</a>
            </p>
            <button type="submit" [disabled]="form.invalid || calculatedAge() < 13 || loading()" class="btn-pill-primary !px-8">
              {{ loading() ? 'Creating Account...' : 'Complete Registration' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class UserRegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly avatarPreview = signal<string | null>(null);
  readonly dobValue = signal<string>('');
  readonly calculatedAge = computed(() => this.auth.calculateAgeFromDob(this.dobValue()));

  private selectedFile: File | null = null;

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    dateOfBirth: ['', [Validators.required]],
    phoneNumber: ['', [Validators.required, Validators.maxLength(30)]],
    country: ['', [Validators.required, Validators.maxLength(100)]],
    state: ['', [Validators.required, Validators.maxLength(100)]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    hpWebsite: [''],
  });

  syncDob(): void {
    this.dobValue.set(this.form.getRawValue().dateOfBirth);
  }

  onAvatarPicked(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.selectedFile = file;
    const reader = new FileReader();
    reader.onload = () => this.avatarPreview.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  submit(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const val = this.form.getRawValue();
    const fd = new FormData();
    fd.append('fullName', val.fullName);
    fd.append('email', val.email);
    fd.append('password', val.password);
    fd.append('dateOfBirth', val.dateOfBirth);
    fd.append('phoneNumber', val.phoneNumber);
    fd.append('country', val.country);
    fd.append('state', val.state);
    fd.append('city', val.city);
    if (val.hpWebsite) {
      fd.append('hpWebsite', val.hpWebsite);
    }
    if (this.selectedFile) {
      fd.append('profilePicture', this.selectedFile);
    }

    this.auth.register(fd).subscribe({
      next: (res) => {
        this.loading.set(false);
        const tokenNote = res.data.verificationTokenPreview
          ? `Verification code: ${res.data.verificationTokenPreview}`
          : 'Welcome to SolidBuilds.';
        this.toast.success('Account created', tokenNote);
        this.router.navigate(['/profile'], {
          queryParams: res.data.verificationTokenPreview ? { verifyToken: res.data.verificationTokenPreview } : {},
        });
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'Registration failed. Please check your entries.');
      },
    });
  }
}
