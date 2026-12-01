import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="max-w-3xl space-y-7">
      <div>
        <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Platform Governance</span>
        <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">System Settings</h2>
      </div>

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
    </div>
  `,
})
export class AdminSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly storeApi = inject(StoreApiService);
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);

  readonly form = this.fb.nonNullable.group({
    platformName: ['SolidBuilds', Validators.required],
    tagline: ['Your destination for discovering exceptional applications.', Validators.required],
    supportEmail: ['dhanusubramanir@gmail.com', [Validators.required, Validators.email]],
    privacyDisclosure: [''],
    requireReviewApproval: [false],
    allowPublicRegistration: [true],
  });

  ngOnInit(): void {
    this.storeApi.getPlatformSettings().subscribe({
      next: (res) => {
        if (res.data) this.form.patchValue(res.data);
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
}
