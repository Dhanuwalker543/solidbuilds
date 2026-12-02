import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  template: `
    <div class="max-w-3xl space-y-7">
      <div>
        <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Platform Governance</span>
        <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">System Settings</h2>
      </div>

      <!-- Platform Metadata Form -->
      <form [formGroup]="form" (ngSubmit)="save()" class="glass-card p-7 sm:p-8 space-y-5">
        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">Platform Name *</label>
            <input formControlName="platformName" type="text" class="glass-input" />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">Concierge Support Email *</label>
            <input formControlName="supportEmail" type="email" class="glass-input" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-[#252728] mb-1.5">Hero Tagline *</label>
          <input formControlName="tagline" type="text" class="glass-input" />
        </div>

        <div>
          <label class="block text-xs font-medium text-[#252728] mb-1.5">User Privacy &amp; Telemetry Disclosure</label>
          <textarea formControlName="privacyDisclosure" rows="4" class="glass-input"></textarea>
        </div>

        <div class="space-y-3 pt-2">
          <label class="flex items-center gap-3 text-xs text-[#252728] cursor-pointer">
            <input formControlName="requireReviewApproval" type="checkbox" class="accent-[#181A1B]" />
            <span>Hold newly submitted user reviews in Pending status until administrator approval</span>
          </label>
          <label class="flex items-center gap-3 text-xs text-[#252728] cursor-pointer">
            <input formControlName="allowPublicRegistration" type="checkbox" class="accent-[#181A1B]" />
            <span>Allow new public user account registrations on /register</span>
          </label>
        </div>

        <div class="flex justify-end pt-3 border-t border-[#D9DADB]">
          <button type="submit" [disabled]="form.invalid || saving()" class="btn-pill-primary !text-xs">
            {{ saving() ? 'Saving...' : 'Save Platform Settings' }}
          </button>
        </div>
      </form>

      <!-- Admin Login OTP Toggle & SMTP Setup -->
      <form [formGroup]="authSmtpForm" (ngSubmit)="saveAuthSmtp()" class="glass-card p-7 sm:p-8 space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D9DADB]">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-[0.2em] text-[#454849]">Authentication &amp; Delivery</span>
            <h3 class="text-lg sm:text-xl font-semibold text-[#181A1B] mt-0.5">Admin OTP &amp; SMTP Setup</h3>
            <p class="text-xs text-[#454849] mt-1">
              Toggle administrator 6-digit email OTP verification on or off, and configure live SMTP mail delivery.
            </p>
          </div>

          <button
            type="button"
            (click)="toggleOtpNow()"
            [disabled]="savingAuthSmtp()"
            class="inline-flex items-center gap-2.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border"
            [class]="authSmtpForm.controls.adminOtpEnabled.value
              ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
              : 'bg-white/75 text-[#252728] border-[#C5C8C7] hover:bg-white'"
          >
            <span
              class="w-2.5 h-2.5 rounded-full"
              [class]="authSmtpForm.controls.adminOtpEnabled.value ? 'bg-[#34C759]' : 'bg-[#A8AAA7]'"
            ></span>
            <span>{{ authSmtpForm.controls.adminOtpEnabled.value ? 'Admin OTP: ON' : 'Admin OTP: OFF' }}</span>
          </button>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">SMTP Host</label>
            <input formControlName="smtpHost" type="text" placeholder="smtp.gmail.com" class="glass-input" />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">SMTP Port</label>
            <input formControlName="smtpPort" type="number" min="1" max="65535" placeholder="587" class="glass-input font-mono" />
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">SMTP Username</label>
            <input formControlName="smtpUsername" type="text" autocomplete="off" placeholder="mailer@example.com" class="glass-input" />
          </div>
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-xs font-medium text-[#252728]">SMTP Password / App Key</label>
              @if (hasSmtpPassword()) {
                <span class="text-[10px] font-mono text-[#454849]">Saved on server</span>
              }
            </div>
            <input
              formControlName="smtpPassword"
              type="password"
              autocomplete="new-password"
              [placeholder]="hasSmtpPassword() ? 'Leave blank to keep saved password' : 'Enter SMTP app password'"
              class="glass-input"
            />
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">From Email Address</label>
            <input formControlName="smtpFromEmail" type="email" placeholder="noreply@solidbuilds.io" class="glass-input" />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">From Display Name</label>
            <input formControlName="smtpFromName" type="text" placeholder="SolidBuilds" class="glass-input" />
          </div>
        </div>

        <label class="flex items-center gap-3 text-xs text-[#252728] cursor-pointer">
          <input formControlName="smtpEnableSsl" type="checkbox" class="accent-[#181A1B]" />
          <span>Require TLS / SSL encryption when connecting to the SMTP server</span>
        </label>

        <!-- Test SMTP Row -->
        <div class="p-4 rounded-2xl bg-[var(--glass-bg-subtle)] border border-[var(--glass-border)] space-y-3">
          <span class="block text-[11px] font-semibold uppercase tracking-wider text-[#252728]">Verify SMTP Delivery</span>
          <div class="flex flex-col sm:flex-row gap-2.5">
            <input
              type="email"
              [(ngModel)]="testRecipientEmail"
              [ngModelOptions]="{ standalone: true }"
              placeholder="recipient@example.com"
              class="glass-input flex-1 !py-2 text-xs"
            />
            <button
              type="button"
              (click)="sendTestEmail()"
              [disabled]="testingSmtp() || !testRecipientEmail.trim()"
              class="btn-pill-glass !py-2 !px-4 !text-xs shrink-0"
            >
              {{ testingSmtp() ? 'Testing...' : 'Send Test Email' }}
            </button>
          </div>
          @if (smtpTestStatus(); as status) {
            <p class="text-xs font-mono" [class]="status.sent ? 'read-more-green inline-block px-3 py-1 rounded-full' : 'text-[#454849]'">
              {{ status.message }}
            </p>
          }
        </div>

        <div class="flex justify-end pt-3 border-t border-[#D9DADB]">
          <button type="submit" [disabled]="authSmtpForm.invalid || savingAuthSmtp()" class="btn-pill-primary !text-xs">
            {{ savingAuthSmtp() ? 'Saving...' : 'Save OTP & SMTP Settings' }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class AdminSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly storeApi = inject(StoreApiService);
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly savingAuthSmtp = signal(false);
  readonly testingSmtp = signal(false);
  readonly hasSmtpPassword = signal(false);
  readonly smtpTestStatus = signal<{ sent: boolean; message: string } | null>(null);
  testRecipientEmail = '';

  readonly form = this.fb.nonNullable.group({
    platformName: ['SolidBuilds', Validators.required],
    tagline: ['Your destination for discovering exceptional applications.', Validators.required],
    supportEmail: ['dhanusubramanir@gmail.com', [Validators.required, Validators.email]],
    privacyDisclosure: [''],
    requireReviewApproval: [false],
    allowPublicRegistration: [true],
  });

  readonly authSmtpForm = this.fb.nonNullable.group({
    adminOtpEnabled: [false],
    smtpHost: [''],
    smtpPort: [587, [Validators.required, Validators.min(1), Validators.max(65535)]],
    smtpEnableSsl: [true],
    smtpUsername: [''],
    smtpPassword: [''],
    smtpFromEmail: [''],
    smtpFromName: ['SolidBuilds'],
  });

  ngOnInit(): void {
    this.storeApi.getPlatformSettings().subscribe({
      next: (res) => {
        if (res.data) this.form.patchValue(res.data);
      },
    });
    this.adminApi.getAuthSmtpSettings().subscribe({
      next: (res) => {
        if (res.data) {
          this.hasSmtpPassword.set(res.data.hasSmtpPassword);
          this.authSmtpForm.patchValue({
            adminOtpEnabled: res.data.adminOtpEnabled,
            smtpHost: res.data.smtpHost,
            smtpPort: res.data.smtpPort,
            smtpEnableSsl: res.data.smtpEnableSsl,
            smtpUsername: res.data.smtpUsername,
            smtpFromEmail: res.data.smtpFromEmail,
            smtpFromName: res.data.smtpFromName || 'SolidBuilds',
            smtpPassword: '',
          });
        }
      },
    });
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.adminApi.updatePlatformSettings(this.form.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('Platform settings saved');
      },
      error: () => {
        this.saving.set(false);
        this.toast.error('Unable to save settings');
      },
    });
  }

  toggleOtpNow(): void {
    const next = !this.authSmtpForm.controls.adminOtpEnabled.value;
    this.authSmtpForm.patchValue({ adminOtpEnabled: next });
    this.saveAuthSmtp();
  }

  saveAuthSmtp(): void {
    if (this.authSmtpForm.invalid || this.savingAuthSmtp()) return;
    this.savingAuthSmtp.set(true);
    const raw = this.authSmtpForm.getRawValue();
    this.adminApi
      .updateAuthSmtpSettings({
        adminOtpEnabled: raw.adminOtpEnabled,
        smtpHost: raw.smtpHost,
        smtpPort: Number(raw.smtpPort) || 587,
        smtpEnableSsl: raw.smtpEnableSsl,
        smtpUsername: raw.smtpUsername,
        smtpPassword: raw.smtpPassword || undefined,
        smtpFromEmail: raw.smtpFromEmail,
        smtpFromName: raw.smtpFromName || 'SolidBuilds',
      })
      .subscribe({
        next: (res) => {
          this.savingAuthSmtp.set(false);
          if (res.data) {
            this.hasSmtpPassword.set(res.data.hasSmtpPassword);
            this.authSmtpForm.patchValue({ smtpPassword: '' });
          }
          this.toast.success(
            'Security & SMTP updated',
            raw.adminOtpEnabled ? 'Admin email OTP is now ON.' : 'Admin OTP is now OFF (email & password login).'
          );
        },
        error: () => {
          this.savingAuthSmtp.set(false);
          this.toast.error('Unable to save OTP & SMTP settings');
        },
      });
  }

  sendTestEmail(): void {
    const to = this.testRecipientEmail.trim();
    if (!to || this.testingSmtp()) return;
    this.testingSmtp.set(true);
    this.smtpTestStatus.set(null);
    this.adminApi.testSmtpSettings(to).subscribe({
      next: (res) => {
        this.testingSmtp.set(false);
        if (res.data) {
          this.smtpTestStatus.set(res.data);
          if (res.data.sent) this.toast.success('SMTP test succeeded', res.data.message);
          else this.toast.error('SMTP test failed', res.data.message);
        }
      },
      error: (err) => {
        this.testingSmtp.set(false);
        this.smtpTestStatus.set({ sent: false, message: err?.error?.message || 'Test request failed.' });
      },
    });
  }
}
