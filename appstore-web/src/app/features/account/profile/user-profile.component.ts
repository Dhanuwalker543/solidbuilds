import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { SupportApiService } from '../../../core/services/support-api.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  ReviewDto,
  SupportTicketDetail,
  SupportTicketDto,
  UserDownloadItem,
  UserProfile,
} from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { ClipRevealDirective, CursorSpotlightDirective } from '../../../shared/directives/motion.directives';

@Component({
  selector: 'app-user-profile',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, RouterLink, AppIconComponent, ClipRevealDirective, CursorSpotlightDirective],
  template: `
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      @if (profile(); as user) {
        <!-- Profile Banner Card -->
        <div appClipReveal appCursorSpotlight class="glass-card p-6 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div class="flex items-center gap-5">
            <label class="relative cursor-pointer group shrink-0">
              <div class="w-20 h-20 rounded-full overflow-hidden border-2 border-[#C5C8C7] bg-[#E8E9E7] flex items-center justify-center">
                @if (user.profilePictureUrl) {
                  <img [src]="user.profilePictureUrl" [alt]="user.fullName" class="w-full h-full object-cover" />
                } @else {
                  <span class="text-2xl font-semibold text-[#252728]">{{ user.fullName.charAt(0) }}</span>
                }
              </div>
              <span class="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center shadow">
                <app-icon name="upload" [size]="12"></app-icon>
              </span>
              <input type="file" accept="image/*" (change)="uploadAvatar($event)" class="hidden" />
            </label>

            <div>
              <div class="flex flex-wrap items-center gap-2.5">
                <h1 class="text-2xl sm:text-3xl font-semibold text-[#181A1B]">{{ user.fullName }}</h1>
                <span
                  class="px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
                  [class]="user.isEmailVerified
                    ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                    : 'bg-[#E8E9E7] text-[#454849] border-[#C5C8C7]'"
                >
                  {{ user.isEmailVerified ? 'Verified Email' : 'Unverified Email' }}
                </span>
              </div>
              <p class="text-sm text-[#454849] mt-0.5">{{ user.email }} &middot; {{ user.city }}, {{ user.country }}</p>
              <p class="text-xs font-mono text-[#A8AAA7] mt-1">Member since {{ user.createdAt | date:'mediumDate' }}</p>
            </div>
          </div>

          <button type="button" (click)="auth.logoutUser()" class="btn-pill-glass !text-xs self-start sm:self-center">
            Sign Out
          </button>
        </div>

        <!-- Email Verification Prompt if unverified -->
        @if (!user.isEmailVerified) {
          <div class="glass-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#C5C8C7]">
            <div class="space-y-1">
              <p class="text-sm font-semibold text-[#181A1B]">Verify Your Email Address</p>
              <p class="text-xs text-[#454849]">Enter the verification token sent during registration or issue a fresh code.</p>
              @if (issuedVerifyCode()) {
                <p class="text-xs font-mono text-[#181A1B]">Verification code: <strong>{{ issuedVerifyCode() }}</strong></p>
              }
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <input [(ngModel)]="verificationCode" type="text" placeholder="Enter code" class="glass-input !w-36 !py-1.5 font-mono text-xs" />
              <button type="button" (click)="verifyEmailNow()" class="btn-pill-primary !py-1.5 !px-4 !text-xs">Verify</button>
              <button type="button" (click)="resendVerifyCode()" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Issue Code</button>
            </div>
          </div>
        }

        <!-- Tab Navigation -->
        <div class="flex flex-wrap gap-2">
          @for (tab of tabs; track tab.id) {
            <button
              type="button"
              (click)="activeTab.set(tab.id)"
              class="px-4 py-2 rounded-full text-xs font-medium border transition-all cursor-pointer"
              [class]="activeTab() === tab.id
                ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                : 'bg-white/65 text-[#454849] border-[#C5C8C7] hover:bg-white'"
            >
              {{ tab.label }}
            </button>
          }
        </div>

        <!-- Tab Panels -->
        @if (activeTab() === 'info') {
          <div class="glass-surface rounded-3xl p-7 sm:p-8">
            <h2 class="text-lg font-semibold text-[#181A1B] mb-5">Personal Information</h2>
            <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" class="space-y-4">
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Full Name</label>
                  <input formControlName="fullName" type="text" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Email Address</label>
                  <input [value]="user.email" disabled class="glass-input opacity-65 cursor-not-allowed" />
                </div>
              </div>

              <div class="grid sm:grid-cols-3 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Date of Birth</label>
                  <input formControlName="dateOfBirth" type="date" (change)="syncDob()" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Calculated Age</label>
                  <div class="glass-input font-mono bg-[#E8E9E7]/75">{{ previewAge() }} years</div>
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Phone Number</label>
                  <input formControlName="phoneNumber" type="text" class="glass-input" />
                </div>
              </div>

              <div class="grid sm:grid-cols-3 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Country</label>
                  <input formControlName="country" type="text" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">State</label>
                  <input formControlName="state" type="text" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">City</label>
                  <input formControlName="city" type="text" class="glass-input" />
                </div>
              </div>

              <div class="pt-3 flex justify-end">
                <button type="submit" [disabled]="profileForm.invalid || savingProfile()" class="btn-pill-primary !text-xs">
                  {{ savingProfile() ? 'Saving...' : 'Save Changes' }}
                </button>
              </div>
            </form>
          </div>
        }

        @if (activeTab() === 'downloads') {
          <div class="glass-surface rounded-3xl p-7 space-y-4">
            <h2 class="text-lg font-semibold text-[#181A1B]">Download History</h2>
            @for (dl of downloads(); track dl.id) {
              <div class="p-4 rounded-2xl bg-white/65 border border-[#D9DADB] flex items-center justify-between gap-4">
                <div class="flex items-center gap-3.5">
                  <img [src]="dl.logoUrl" [alt]="dl.applicationName" class="w-11 h-11 rounded-xl bg-[#E8E9E7] object-cover" />
                  <div>
                    <a [routerLink]="['/applications', dl.applicationId]" class="text-sm font-semibold text-[#181A1B] hover:underline">
                      {{ dl.applicationName }}
                    </a>
                    <p class="text-xs text-[#454849] font-mono">v{{ dl.version }} &middot; {{ dl.platform || 'Desktop' }}</p>
                  </div>
                </div>
                <span class="text-xs font-mono text-[#454849]">{{ dl.downloadedAt | date:'medium' }}</span>
              </div>
            } @empty {
              <p class="text-sm text-[#454849]">You have not downloaded any applications yet.</p>
            }
          </div>
        }

        @if (activeTab() === 'reviews') {
          <div class="glass-surface rounded-3xl p-7 space-y-4">
            <h2 class="text-lg font-semibold text-[#181A1B]">My Reviews</h2>
            @for (rev of reviews(); track rev.id) {
              <div class="p-5 rounded-2xl bg-white/65 border border-[#D9DADB] space-y-2">
                <div class="flex items-center justify-between gap-3">
                  <a [routerLink]="['/applications', rev.applicationId]" class="font-semibold text-sm text-[#181A1B] hover:underline">
                    {{ rev.applicationName }}
                  </a>
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] border bg-[#E8E9E7] border-[#C5C8C7] text-[#252728]">
                    {{ rev.status }}
                  </span>
                </div>
                <div class="flex items-center gap-1 text-[#181A1B]">
                  @for (s of [1,2,3,4,5]; track s) {
                    <app-icon name="star" [size]="12" [filled]="s <= rev.rating"></app-icon>
                  }
                  <span class="text-xs font-mono text-[#454849] ml-2">{{ rev.createdAt | date:'mediumDate' }}</span>
                </div>
                <p class="text-sm text-[#454849]">{{ rev.content }}</p>
              </div>
            } @empty {
              <p class="text-sm text-[#454849]">No reviews submitted yet.</p>
            }
          </div>
        }

        @if (activeTab() === 'tickets') {
          <div class="glass-surface rounded-3xl p-7 space-y-5">
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-semibold text-[#181A1B]">Support Tickets</h2>
              <a routerLink="/support" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">New Query</a>
            </div>
            @for (t of tickets(); track t.id) {
              <div class="p-5 rounded-2xl bg-white/65 border border-[#D9DADB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs font-semibold text-[#181A1B]">{{ t.ticketNumber }}</span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] border border-[#C5C8C7] bg-[#E8E9E7]">{{ t.status }}</span>
                  </div>
                  <p class="text-sm font-medium text-[#181A1B] mt-1">{{ t.subject }}</p>
                  <p class="text-xs text-[#454849] mt-0.5">{{ t.category }} &middot; {{ t.createdAt | date:'mediumDate' }}</p>
                </div>
                <button type="button" (click)="openTicketThread(t.id)" class="btn-pill-glass !py-1.5 !px-4 !text-xs shrink-0">
                  View Thread ({{ t.replyCount }})
                </button>
              </div>
            } @empty {
              <p class="text-sm text-[#454849]">No support queries filed yet.</p>
            }

            @if (selectedTicket(); as activeT) {
              <div class="mt-6 p-6 rounded-2xl bg-white/85 border border-[#C5C8C7] space-y-4">
                <div class="flex items-center justify-between border-b border-[#D9DADB] pb-3">
                  <div>
                    <span class="font-mono text-xs text-[#454849]">{{ activeT.ticketNumber }}</span>
                    <h3 class="text-base font-semibold text-[#181A1B]">{{ activeT.subject }}</h3>
                  </div>
                  <button type="button" (click)="selectedTicket.set(null)" class="text-xs text-[#454849] hover:text-[#181A1B]">Close</button>
                </div>
                <p class="text-xs text-[#252728] leading-relaxed">{{ activeT.description }}</p>
                <div class="space-y-2.5 max-h-60 overflow-y-auto">
                  @for (rep of activeT.replies; track rep.id) {
                    <div class="p-3.5 rounded-xl border text-xs"
                      [class]="rep.authorRole === 'User' ? 'bg-[#E8E9E7]/70 border-[#C5C8C7]' : 'bg-[#252728] text-[#F4F4F1] border-[#252728]'">
                      <div class="flex justify-between mb-1 opacity-75">
                        <span class="font-semibold">{{ rep.authorName }}</span>
                        <span class="font-mono">{{ rep.createdAt | date:'short' }}</span>
                      </div>
                      <p>{{ rep.message }}</p>
                    </div>
                  }
                </div>
                <div class="flex gap-2">
                  <input [(ngModel)]="replyText" type="text" placeholder="Write a follow-up reply..." class="glass-input flex-1 !py-2" />
                  <button type="button" (click)="sendReply(activeT.id)" class="btn-pill-primary !py-2 !px-4 !text-xs">Send</button>
                </div>
              </div>
            }
          </div>
        }

        @if (activeTab() === 'settings') {
          <div class="glass-surface rounded-3xl p-7 space-y-6">
            <h2 class="text-lg font-semibold text-[#181A1B]">Security &amp; Account Settings</h2>
            <form [formGroup]="passwordForm" (ngSubmit)="changePassword()" class="max-w-md space-y-4">
              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Current Password</label>
                <input formControlName="currentPassword" type="password" class="glass-input" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">New Password (min 8 chars)</label>
                <input formControlName="newPassword" type="password" class="glass-input" />
              </div>
              <button type="submit" [disabled]="passwordForm.invalid" class="btn-pill-primary !text-xs">
                Update Password
              </button>
            </form>
          </div>
        }
      }
    </div>
  `,
})
export class UserProfileComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly supportApi = inject(SupportApiService);
  private readonly toast = inject(ToastService);

  readonly profile = signal<UserProfile | null>(null);
  readonly downloads = signal<UserDownloadItem[]>([]);
  readonly reviews = signal<ReviewDto[]>([]);
  readonly tickets = signal<SupportTicketDto[]>([]);
  readonly selectedTicket = signal<SupportTicketDetail | null>(null);
  readonly activeTab = signal<'info' | 'downloads' | 'reviews' | 'tickets' | 'settings'>('info');
  readonly savingProfile = signal(false);
  readonly dobSignal = signal('');
  readonly previewAge = computed(() => this.auth.calculateAgeFromDob(this.dobSignal()));
  readonly issuedVerifyCode = signal<string | null>(null);

  verificationCode = '';
  replyText = '';

  readonly tabs: Array<{ id: 'info' | 'downloads' | 'reviews' | 'tickets' | 'settings'; label: string }> = [
    { id: 'info', label: 'Personal Information' },
    { id: 'downloads', label: 'Download History' },
    { id: 'reviews', label: 'My Reviews' },
    { id: 'tickets', label: 'Support Tickets' },
    { id: 'settings', label: 'Account Settings' },
  ];

  readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', Validators.required],
    dateOfBirth: ['', Validators.required],
    phoneNumber: ['', Validators.required],
    country: ['', Validators.required],
    state: ['', Validators.required],
    city: ['', Validators.required],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  ngOnInit(): void {
    const verifyToken = this.route.snapshot.queryParamMap.get('verifyToken');
    if (verifyToken) {
      this.issuedVerifyCode.set(verifyToken);
      this.verificationCode = verifyToken;
    }

    this.auth.refreshProfile().subscribe({
      next: (res) => {
        if (res.data) {
          this.profile.set(res.data);
          const dob = res.data.dateOfBirth.slice(0, 10);
          this.dobSignal.set(dob);
          this.profileForm.patchValue({
            fullName: res.data.fullName,
            dateOfBirth: dob,
            phoneNumber: res.data.phoneNumber,
            country: res.data.country,
            state: res.data.state,
            city: res.data.city,
          });
        }
      },
    });

    this.auth.getMyDownloads().subscribe({ next: (res) => this.downloads.set(res.data ?? []) });
    this.auth.getMyReviews().subscribe({ next: (res) => this.reviews.set(res.data ?? []) });
    this.auth.getMyTickets().subscribe({ next: (res) => this.tickets.set(res.data ?? []) });
  }

  syncDob(): void {
    this.dobSignal.set(this.profileForm.getRawValue().dateOfBirth);
  }

  saveProfile(): void {
    if (this.profileForm.invalid || this.savingProfile()) return;
    this.savingProfile.set(true);
    this.auth.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: (res) => {
        this.savingProfile.set(false);
        this.profile.set(res.data);
        this.toast.success('Profile updated');
      },
      error: () => {
        this.savingProfile.set(false);
        this.toast.error('Failed to update profile');
      },
    });
  }

  uploadAvatar(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.auth.uploadAvatar(file).subscribe({
      next: (res) => {
        this.profile.set(res.data);
        this.toast.success('Profile picture updated');
      },
      error: () => this.toast.error('Upload failed'),
    });
  }

  resendVerifyCode(): void {
    this.auth.resendVerification().subscribe({
      next: (res) => {
        this.issuedVerifyCode.set(res.data?.tokenPreview ?? null);
        if (res.data?.tokenPreview) this.verificationCode = res.data.tokenPreview;
        this.toast.info('Verification code generated');
      },
    });
  }

  verifyEmailNow(): void {
    const email = this.profile()?.email;
    if (!email || !this.verificationCode.trim()) return;
    this.auth.verifyEmail(email, this.verificationCode.trim()).subscribe({
      next: () => {
        this.profile.update((p) => (p ? { ...p, isEmailVerified: true } : p));
        this.toast.success('Email verified');
      },
      error: (err) => this.toast.error('Verification failed', err?.error?.message),
    });
  }

  openTicketThread(id: number): void {
    this.supportApi.getTicketDetail(id).subscribe({
      next: (res) => this.selectedTicket.set(res.data),
    });
  }

  sendReply(ticketId: number): void {
    if (!this.replyText.trim()) return;
    this.supportApi.replyToTicket(ticketId, this.replyText.trim()).subscribe({
      next: (res) => {
        this.replyText = '';
        this.selectedTicket.update((t) => (t ? { ...t, replies: [...t.replies, res.data] } : t));
        this.toast.success('Reply sent');
      },
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid) return;
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.passwordForm.reset();
        this.toast.success('Password changed');
      },
      error: (err) => this.toast.error('Password change failed', err?.error?.message),
    });
  }
}
