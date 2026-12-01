import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { ApplicationSummary } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { SupportApiService } from '../../../core/services/support-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { CoffeeWidgetComponent } from '../../../shared/components/coffee-widget.component';
import { GlassSelectComponent, GlassSelectOption } from '../../../shared/components/glass-select.component';
import { ClipRevealDirective } from '../../../shared/directives/motion.directives';

@Component({
  selector: 'app-public-support',
  standalone: true,
  imports: [ReactiveFormsModule, AppIconComponent, CoffeeWidgetComponent, GlassSelectComponent, ClipRevealDirective],
  template: `
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12 sm:space-y-16">
      <!-- Split-Screen Desk: Sticky Context Sidebar + Ticket Card -->
      <div class="grid lg:grid-cols-12 gap-8 items-start">
        <div class="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <div class="flex items-center gap-3">
            <span class="circle-index">SUP</span>
            <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Concierge &amp; Issue Desk</span>
          </div>
          <h1 class="text-3xl sm:text-5xl font-semibold tracking-tight text-[#181A1B]">Support &amp; Requests</h1>
          <p class="text-sm text-[#454849] leading-relaxed">
            Report bugs, diagnose download issues, request new software listings, or ask general marketplace questions.
          </p>
          <div class="glass-surface rounded-2xl p-4 space-y-2 text-xs text-[#454849]">
            <p class="font-semibold text-[#181A1B]">Direct Operations Email</p>
            <p class="font-mono text-[#252728]">dhanusubramanir&#64;gmail.com</p>
            <p class="text-[11px]">Signed-in members receive real-time ticket replies in Profile.</p>
          </div>
        </div>

        <div appClipReveal class="lg:col-span-8 glass-card p-6 sm:p-10">
          @if (createdTicketNumber(); as ticketNo) {
            <div class="text-center py-10 space-y-4 max-w-lg mx-auto">
              <div class="w-14 h-14 mx-auto rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center">
                <app-icon name="check" [size]="22"></app-icon>
              </div>
              <h2 class="text-2xl font-semibold text-[#181A1B]">Ticket {{ ticketNo }} Created</h2>
              <p class="text-sm text-[#454849]">
                Our engineering support desk has logged your inquiry. Signed-in members can track replies directly inside their Profile.
              </p>
              <button type="button" (click)="createdTicketNumber.set(null)" class="btn-pill-glass !text-xs">
                Submit Another Request
              </button>
            </div>
          } @else {
            <form [formGroup]="form" (ngSubmit)="submitTicket()" class="space-y-6">
              <div style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;" aria-hidden="true">
                <label for="support-website-hp">Company Website</label>
                <input id="support-website-hp" formControlName="hpWebsite" type="text" tabindex="-1" autocomplete="off" />
              </div>
              <div class="grid md:grid-cols-2 gap-5">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Contact Email *</label>
                  <input formControlName="email" type="email" placeholder="you@domain.com" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Category *</label>
                  <app-glass-select
                    [options]="categoryOptions"
                    [value]="form.controls.category.value"
                    (valueChange)="form.controls.category.setValue($event)"
                    ariaLabel="Support category"
                  ></app-glass-select>
                </div>
              </div>

              <div class="grid md:grid-cols-2 gap-5">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Subject *</label>
                  <input formControlName="subject" type="text" placeholder="Concise summary of your inquiry" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Related Application (optional)</label>
                  <app-glass-select
                    [options]="appOptions()"
                    [value]="form.controls.applicationId.value ? String(form.controls.applicationId.value) : ''"
                    (valueChange)="form.controls.applicationId.setValue($event ? Number($event) : null)"
                    ariaLabel="Related application"
                  ></app-glass-select>
                </div>
              </div>

            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Description *</label>
              <textarea formControlName="description" rows="5" placeholder="Describe steps to reproduce, OS version, or requested software details..." class="glass-input"></textarea>
            </div>

            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#D9DADB]">
              <div class="flex items-center gap-3">
                <label class="btn-pill-glass !py-2 !px-4 !text-xs cursor-pointer">
                  <app-icon name="upload" [size]="14"></app-icon>
                  <span>{{ uploadedName() || 'Attach Screenshot / Log' }}</span>
                  <input type="file" (change)="onFilePicked($event)" class="hidden" />
                </label>
              </div>
              <button type="submit" [disabled]="form.invalid || submitting()" class="btn-pill-primary">
                <span>{{ submitting() ? 'Submitting Ticket...' : 'Submit Support Query' }}</span>
              </button>
            </div>
          </form>
        }
        </div>
      </div>

      <app-coffee-widget></app-coffee-widget>
    </div>
  `,
})
export class PublicSupportComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly supportApi = inject(SupportApiService);
  private readonly storeApi = inject(StoreApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly String = String;
  readonly Number = Number;

  readonly categories = [
    'Issue',
    'Bug Report',
    'Application Request',
    'Feature Request',
    'General Query',
    'Download Problem',
  ];

  readonly categoryOptions: GlassSelectOption[] = this.categories.map((c) => ({ value: c, label: c }));
  readonly apps = signal<ApplicationSummary[]>([]);
  readonly appOptions = computed<GlassSelectOption[]>(() => [
    { value: '', label: 'None / General Platform' },
    ...this.apps().map((a) => ({ value: String(a.id), label: `${a.name} (v${a.currentVersion})` })),
  ]);
  readonly submitting = signal(false);
  readonly createdTicketNumber = signal<string | null>(null);
  readonly uploadedUrl = signal<string | undefined>(undefined);
  readonly uploadedName = signal<string | undefined>(undefined);

  readonly form = this.fb.nonNullable.group({
    email: [this.auth.currentUser()?.email ?? '', [Validators.required, Validators.email]],
    category: ['General Query', [Validators.required]],
    subject: ['', [Validators.required, Validators.maxLength(200)]],
    applicationId: [null as number | null],
    description: ['', [Validators.required, Validators.minLength(10)]],
    hpWebsite: [''],
  });

  ngOnInit(): void {
    this.storeApi.getApplications({ pageSize: 50 }).subscribe({
      next: (res) => this.apps.set(res.data ?? []),
    });
  }

  onFilePicked(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.supportApi.uploadAttachment(file).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.uploadedUrl.set(res.data.url);
          this.uploadedName.set(res.data.fileName);
          this.toast.success('Attachment uploaded', res.data.fileName);
        }
      },
      error: () => this.toast.error('Upload failed', 'Unsupported file format or size exceeded.'),
    });
  }

  submitTicket(): void {
    if (this.form.invalid || this.submitting()) return;
    this.submitting.set(true);
    const val = this.form.getRawValue();
    this.supportApi
      .createTicket({
        ...val,
        hpWebsite: val.hpWebsite || undefined,
        attachmentUrl: this.uploadedUrl(),
        attachmentName: this.uploadedName(),
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.createdTicketNumber.set(res.data.ticketNumber);
          this.uploadedUrl.set(undefined);
          this.uploadedName.set(undefined);
          this.form.reset({
            email: this.auth.currentUser()?.email ?? '',
            category: 'General Query',
            subject: '',
            applicationId: null,
            description: '',
            hpWebsite: '',
          });
          this.toast.success('Support ticket created', res.data.ticketNumber);
        },
        error: () => {
          this.submitting.set(false);
          this.toast.error('Unable to submit ticket');
        },
      });
  }
}
