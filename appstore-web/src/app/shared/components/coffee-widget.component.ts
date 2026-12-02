import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import QRCode from 'qrcode';
import { CoffeeSettings } from '../../core/models/api.models';
import { StoreApiService } from '../../core/services/store-api.service';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-coffee-widget',
  standalone: true,
  imports: [ReactiveFormsModule, AppIconComponent],
  template: `
    <div class="glass-card p-5 sm:p-7 md:p-10 relative overflow-hidden">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        <!-- Left: UPI QR & Payment Instructions -->
        <div class="lg:col-span-5 min-w-0 space-y-5 sm:space-y-6">
          <div class="flex items-center gap-3">
            <span class="circle-index">UPI</span>
            <div>
              <p class="text-xs uppercase tracking-widest text-[#454849]">Independent Support</p>
              <h3 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#181A1B]">Buy Me a Coffee</h3>
            </div>
          </div>

          <p class="text-sm text-[#454849] leading-relaxed">
            {{ settings()?.paymentInstructions || 'Scan the QR code or launch your UPI app, then enter your 12-digit UTR / transaction reference below.' }}
          </p>

          <!-- Suggested Amount Selector -->
          <div>
            <span class="block text-xs uppercase tracking-wider text-[#454849] mb-2.5">Select Contribution (INR)</span>
            <div class="flex flex-wrap gap-2">
              @for (amt of settings()?.suggestedAmounts ?? [99, 199, 499, 999]; track amt) {
                <button
                  type="button"
                  (click)="selectAmount(amt)"
                  class="px-4 py-2 rounded-full text-xs font-mono font-medium border transition-all cursor-pointer"
                  [class]="selectedAmount() === amt
                    ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                    : 'bg-white/65 text-[#252728] border-[#C5C8C7] hover:bg-white'"
                >
                  &#8377;{{ amt }}
                </button>
              }
            </div>
            <div class="mt-3">
              <label class="text-xs text-[#454849] block mb-1">Custom Amount (INR)</label>
              <input
                type="number"
                min="1"
                max="100000"
                [value]="selectedAmount()"
                (input)="onCustomAmount($event)"
                class="glass-input font-mono !py-2"
              />
            </div>
          </div>

          <!-- QR Preview & UPI ID -->
          <div class="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
            <div class="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl qr-white-frame p-2 border border-[#D9DADB] shrink-0 flex items-center justify-center shadow-xs">
              @if (settings()?.qrCodeImageUrl) {
                <img [src]="settings()!.qrCodeImageUrl" alt="UPI QR Code" class="w-full h-full object-contain rounded-lg" />
              } @else if (qrDataUrl()) {
                <img [src]="qrDataUrl()" alt="Dynamic UPI QR Code" class="w-full h-full object-contain" />
              } @else {
                <span class="text-[10px] font-mono text-[#454849] text-center">Generating QR...</span>
              }
            </div>
            <div class="space-y-2.5 text-center sm:text-left min-w-0 flex-1">
              <div>
                <span class="text-[10px] uppercase tracking-widest text-[#A8AAA7] block">Payee</span>
                <p class="text-sm font-semibold text-[#181A1B]">{{ settings()?.payeeName || 'SolidBuilds' }}</p>
              </div>
              <div>
                <span class="text-[10px] uppercase tracking-widest text-[#A8AAA7] block">UPI ID</span>
                <p class="text-xs font-mono text-[#252728] break-all">{{ settings()?.upiId || 'dhanusubramanir@okicici' }}</p>
              </div>
              <div class="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
                <a [href]="upiLink() || '#'" class="btn-pill-primary !py-2 !px-4 !text-xs">
                  <span>Open UPI App</span>
                </a>
                <button type="button" (click)="copyUpiId()" class="btn-pill-glass !py-2 !px-3.5 !text-xs">
                  Copy ID
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: UTR Reference Submission for Verification -->
        <div class="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 md:p-8">
          <h4 class="text-lg font-semibold text-[#181A1B]">Submit UPI Reference for Verification</h4>
          <p class="text-xs text-[#454849] mt-1 leading-relaxed">
            Payments are never automatically marked successful until an administrator verifies your 12-digit UTR / transaction reference.
          </p>

          @if (submittedNotice()) {
            <div class="mt-5 rounded-2xl border border-[#C5C8C7] bg-[#E8E9E7]/85 p-5 space-y-2">
              <div class="flex items-center gap-2 text-[#181A1B] font-medium text-sm">
                <app-icon name="alert" [size]="16"></app-icon>
                <span>Reference Recorded — Pending Verification</span>
              </div>
              <p class="text-xs text-[#454849] leading-relaxed">{{ submittedNotice() }}</p>
              <button type="button" (click)="submittedNotice.set(null)" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs mt-2">
                Submit Another Reference
              </button>
            </div>
          } @else {
            <form [formGroup]="form" (ngSubmit)="submitReference()" class="mt-5 space-y-4">
              <div style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;" aria-hidden="true">
                <label for="coffee-website-hp">Company Website</label>
                <input id="coffee-website-hp" formControlName="hpWebsite" type="text" tabindex="-1" autocomplete="off" />
              </div>
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Your Name *</label>
                  <input formControlName="donorName" type="text" placeholder="Alex Mercer" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Email (optional)</label>
                  <input formControlName="donorEmail" type="email" placeholder="alex@example.com" class="glass-input" />
                </div>
              </div>

              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Amount Paid (INR) *</label>
                  <input formControlName="amountInr" type="number" class="glass-input font-mono" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">UPI UTR / Transaction Ref *</label>
                  <input formControlName="upiTransactionRef" type="text" placeholder="e.g. 431982041192" class="glass-input font-mono" />
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Note (optional)</label>
                <textarea formControlName="message" rows="2" placeholder="Leave an appreciation note..." class="glass-input"></textarea>
              </div>

              <div class="flex items-center justify-between gap-4 pt-2">
                <span class="text-[11px] text-[#454849]">Status upon submission: <strong>Pending Verification</strong></span>
                <button type="submit" [disabled]="form.invalid || submitting()" class="btn-pill-primary">
                  <app-icon name="coffee" [size]="15"></app-icon>
                  <span>{{ submitting() ? 'Submitting...' : 'Submit Reference' }}</span>
                </button>
              </div>
            </form>
          }
        </div>
      </div>
    </div>
  `,
})
export class CoffeeWidgetComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly settings = signal<CoffeeSettings | null>(null);
  readonly selectedAmount = signal<number>(199);
  readonly qrDataUrl = signal<string>('');
  readonly upiLink = signal<string>('');
  readonly submitting = signal(false);
  readonly submittedNotice = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    donorName: ['', [Validators.required, Validators.maxLength(120)]],
    donorEmail: ['', [Validators.email]],
    amountInr: [199, [Validators.required, Validators.min(1), Validators.max(100000)]],
    upiTransactionRef: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(120)]],
    message: [''],
    hpWebsite: [''],
  });

  ngOnInit(): void {
    this.refreshQr(this.selectedAmount());
    this.storeApi.getCoffeeSettings().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.settings.set(res.data);
          const first = res.data.suggestedAmounts?.[1] ?? res.data.suggestedAmounts?.[0] ?? 199;
          this.selectAmount(first);
        }
      },
    });
  }

  selectAmount(amount: number): void {
    const clean = Math.max(1, Number(amount) || 99);
    this.selectedAmount.set(clean);
    this.form.patchValue({ amountInr: clean });
    this.refreshQr(clean);
  }

  onCustomAmount(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (val > 0) this.selectAmount(val);
  }

  private async refreshQr(amount: number): Promise<void> {
    const s = this.settings();
    const upiId = s?.upiId || 'dhanusubramanir@okicici';
    const payeeName = s?.payeeName || 'SolidBuilds';
    const link = this.storeApi.buildUpiDeepLink(upiId, payeeName, amount);
    this.upiLink.set(link);
    try {
      const dataUrl = await QRCode.toDataURL(link, {
        width: 220,
        margin: 1,
        color: { dark: '#181A1B', light: '#FFFFFF' },
      });
      this.qrDataUrl.set(dataUrl);
    } catch {
      this.qrDataUrl.set('');
    }
  }

  copyUpiId(): void {
    const id = this.settings()?.upiId || 'dhanusubramanir@okicici';
    navigator.clipboard?.writeText(id);
    this.toast.success('UPI ID copied', id);
  }

  submitReference(): void {
    if (this.form.invalid || this.submitting()) return;
    this.submitting.set(true);
    const val = this.form.getRawValue();
    this.storeApi
      .submitCoffeeDonation({
        donorName: val.donorName,
        donorEmail: val.donorEmail || undefined,
        amountInr: val.amountInr,
        upiTransactionRef: val.upiTransactionRef,
        message: val.message || undefined,
        hpWebsite: val.hpWebsite || undefined,
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          const msg =
            this.settings()?.thankYouMessage ??
            'Your UTR reference has been queued for manual payment verification.';
          this.submittedNotice.set(msg);
          this.form.reset({ donorName: '', donorEmail: '', amountInr: this.selectedAmount(), upiTransactionRef: '', message: '' });
          this.toast.info('Reference submitted', 'Awaiting administrator verification.');
        },
        error: () => {
          this.submitting.set(false);
          this.toast.error('Submission failed', 'Please verify your UTR reference and try again.');
        },
      });
  }
}
