import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import QRCode from 'qrcode';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { CoffeeDonation } from '../../../core/models/api.models';

@Component({
  selector: 'app-admin-coffee',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule],
  template: `
    <div class="space-y-8">
      <div>
        <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Indian UPI Patronage</span>
        <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Buy Me a Coffee Configuration</h2>
      </div>

      <div class="grid xl:grid-cols-12 gap-7 items-start">
        <!-- UPI Settings Form -->
        <form [formGroup]="form" (ngSubmit)="saveSettings()" class="xl:col-span-7 glass-card p-6 sm:p-8 space-y-5">
          <h3 class="text-lg font-semibold text-[#181A1B]">UPI Payment &amp; QR Setup</h3>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">UPI ID (VPA) *</label>
              <input formControlName="upiId" type="text" placeholder="name@okicici" class="glass-input font-mono" (input)="updateQrPreview()" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Payee Display Name *</label>
              <input formControlName="payeeName" type="text" class="glass-input" (input)="updateQrPreview()" />
            </div>
          </div>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Suggested INR Amounts (comma-separated)</label>
              <input formControlName="suggestedAmountsText" type="text" placeholder="99, 199, 499, 999" class="glass-input font-mono" />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Custom QR Image Upload (optional)</label>
              <div class="flex gap-2">
                <input formControlName="qrCodeImageUrl" type="text" placeholder="Auto-generated if empty" class="glass-input flex-1 text-xs" />
                <label class="btn-pill-glass !py-2 !px-3 !text-xs cursor-pointer shrink-0">
                  Upload
                  <input type="file" accept="image/*" (change)="uploadQrImage($event)" class="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">Payment Instructions *</label>
            <textarea formControlName="paymentInstructions" rows="3" class="glass-input"></textarea>
          </div>

          <div>
            <label class="block text-xs font-medium text-[#252728] mb-1.5">Post-Submission Thank-You Notice *</label>
            <textarea formControlName="thankYouMessage" rows="2" class="glass-input"></textarea>
          </div>

          <div class="flex justify-end pt-2">
            <button type="submit" [disabled]="form.invalid || saving()" class="btn-pill-primary !text-xs">
              {{ saving() ? 'Saving...' : 'Save UPI Configuration' }}
            </button>
          </div>
        </form>

        <!-- Live UPI Link & QR Preview -->
        <div class="xl:col-span-5 glass-card p-6 sm:p-8 space-y-5">
          <h3 class="text-lg font-semibold text-[#181A1B]">Live UPI Preview</h3>
          <div class="flex flex-col items-center p-6 rounded-2xl bg-white/75 border border-[#D9DADB] space-y-4">
            @if (form.value.qrCodeImageUrl) {
              <img [src]="form.value.qrCodeImageUrl" alt="Uploaded UPI QR" class="w-44 h-44 object-contain rounded-xl" />
            } @else if (qrPreview()) {
              <img [src]="qrPreview()" alt="Generated UPI QR" class="w-44 h-44 object-contain" />
            }
            <div class="text-center">
              <p class="text-sm font-semibold text-[#181A1B]">{{ form.value.payeeName }}</p>
              <p class="text-xs font-mono text-[#454849]">{{ form.value.upiId }}</p>
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-[#E8E9E7]/80 border border-[#C5C8C7] text-xs space-y-1">
            <span class="font-semibold text-[#181A1B] block">Configurable UPI Payment URI:</span>
            <p class="font-mono text-[11px] text-[#454849] break-all">{{ sampleUpiUri() }}</p>
          </div>

          <div class="p-4 rounded-2xl bg-[#252728] text-[#F4F4F1] text-xs leading-relaxed">
            <strong>Verification Policy:</strong> Public submissions remain in <em>PendingVerification</em> until an administrator verifies the UTR number below.
          </div>
        </div>
      </div>

      <!-- Donation Verification Ledger -->
      <div class="glass-surface rounded-3xl p-6 space-y-4">
        <h3 class="text-lg font-semibold text-[#181A1B]">UPI Reference Verification Queue</h3>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="border-b border-[#D9DADB] text-[10px] uppercase tracking-wider text-[#454849]">
                <th class="py-3 pr-4">Donor</th>
                <th class="py-3 pr-4">Amount</th>
                <th class="py-3 pr-4">UTR / Ref ID</th>
                <th class="py-3 pr-4">Message</th>
                <th class="py-3 pr-4">Date</th>
                <th class="py-3 pr-4">Verification Status</th>
                <th class="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#D9DADB]/60">
              @for (d of donations(); track d.id) {
                <tr>
                  <td class="py-3 pr-4">
                    <p class="font-semibold text-[#181A1B]">{{ d.donorName }}</p>
                    <p class="text-[11px] text-[#454849]">{{ d.donorEmail || 'Guest' }}</p>
                  </td>
                  <td class="py-3 pr-4 font-mono font-semibold">&#8377;{{ d.amountInr }}</td>
                  <td class="py-3 pr-4 font-mono">{{ d.upiTransactionRef || '—' }}</td>
                  <td class="py-3 pr-4 text-[#454849] max-w-xs truncate">{{ d.message || '—' }}</td>
                  <td class="py-3 pr-4 font-mono text-[#454849]">{{ d.createdAt | date:'mediumDate' }}</td>
                  <td class="py-3 pr-4">
                    <span
                      class="px-2.5 py-0.5 rounded-full text-[10px] border"
                      [class]="d.verificationStatus === 'Verified' ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-[#E8E9E7] border-[#C5C8C7]'"
                    >
                      {{ d.verificationStatus }}
                    </span>
                  </td>
                  <td class="py-3 text-right">
                    <div class="flex justify-end gap-1.5">
                      <button type="button" (click)="verify(d.id, 'Verified')" class="btn-pill-primary !py-1 !px-3 !text-[11px]">Verify</button>
                      <button type="button" (click)="verify(d.id, 'Rejected')" class="btn-pill-glass !py-1 !px-3 !text-[11px]">Reject</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class AdminCoffeeComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly storeApi = inject(StoreApiService);
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly donations = signal<CoffeeDonation[]>([]);
  readonly qrPreview = signal('');
  readonly sampleUpiUri = signal('');

  readonly form = this.fb.nonNullable.group({
    upiId: ['solidbuilds@okicici', Validators.required],
    payeeName: ['SolidBuilds Studio', Validators.required],
    qrCodeImageUrl: [''],
    suggestedAmountsText: ['99, 199, 499, 999'],
    paymentInstructions: ['', Validators.required],
    thankYouMessage: ['', Validators.required],
  });

  ngOnInit(): void {
    this.storeApi.getCoffeeSettings().subscribe({
      next: (res) => {
        if (res.data) {
          this.form.patchValue({
            upiId: res.data.upiId,
            payeeName: res.data.payeeName,
            qrCodeImageUrl: res.data.qrCodeImageUrl ?? '',
            suggestedAmountsText: res.data.suggestedAmounts.join(', '),
            paymentInstructions: res.data.paymentInstructions,
            thankYouMessage: res.data.thankYouMessage,
          });
          this.updateQrPreview();
        }
      },
    });
    this.loadDonations();
  }

  loadDonations(): void {
    this.adminApi.getCoffeeDonations().subscribe({
      next: (res) => this.donations.set(res.data ?? []),
    });
  }

  async updateQrPreview(): Promise<void> {
    const val = this.form.getRawValue();
    const link = this.storeApi.buildUpiDeepLink(val.upiId || 'upi@bank', val.payeeName || 'Payee', 199);
    this.sampleUpiUri.set(link);
    try {
      this.qrPreview.set(await QRCode.toDataURL(link, { width: 200, margin: 1 }));
    } catch {}
  }

  uploadQrImage(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.adminApi.uploadMedia(file, 'coffee').subscribe({
      next: (res) => {
        this.form.patchValue({ qrCodeImageUrl: res.data.url });
        this.toast.success('UPI QR code uploaded');
      },
    });
  }

  saveSettings(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const val = this.form.getRawValue();
    const amounts = val.suggestedAmountsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);

    this.adminApi
      .updateCoffeeSettings({
        upiId: val.upiId,
        payeeName: val.payeeName,
        qrCodeImageUrl: val.qrCodeImageUrl || undefined,
        suggestedAmounts: amounts.length ? amounts : [99, 199, 499],
        paymentInstructions: val.paymentInstructions,
        thankYouMessage: val.thankYouMessage,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.updateQrPreview();
          this.toast.success('UPI Coffee configuration saved');
        },
        error: () => {
          this.saving.set(false);
          this.toast.error('Failed to save settings');
        },
      });
  }

  verify(id: number, status: 'Verified' | 'Rejected'): void {
    this.adminApi.verifyCoffeeDonation(id, status).subscribe({
      next: (res) => {
        this.donations.update((list) => list.map((d) => (d.id === id ? res.data : d)));
        this.toast.success(`Contribution marked ${status}`);
      },
    });
  }
}
