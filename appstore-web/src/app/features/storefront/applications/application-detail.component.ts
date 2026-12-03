import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ApplicationDetail,
  ApplicationRatingBreakdown,
  ApplicationSummary,
  DownloadResponse,
  ReviewDto,
} from '../../../core/models/api.models';
import { AuthService } from '../../../core/auth/auth.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { GlassAppCardComponent } from '../../../shared/components/glass-app-card.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { ClipRevealDirective, MagneticDirective } from '../../../shared/directives/motion.directives';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-application-detail',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    AppIconComponent,
    GlassAppCardComponent,
    SkeletonLoaderComponent,
    ClipRevealDirective,
    MagneticDirective,
    CompactNumberPipe,
  ],
  template: `
    <div class="page-shell py-8 sm:py-10">
      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else if (app(); as item) {
        <!-- Breadcrumb -->
        <div class="flex items-center gap-2 text-xs text-[#454849] mb-6">
          <a routerLink="/" class="hover:text-[#181A1B]">Home</a>
          <span>/</span>
          <a routerLink="/applications" class="hover:text-[#181A1B]">Applications</a>
          <span>/</span>
          <span class="text-[#181A1B] font-medium">{{ item.name }}</span>
        </div>

        <!-- Hero Card: Gradual Blur Banner OR App Logo Colour Smudge Header (Pinterest / Daily Planner Style) -->
        <section appClipReveal style="view-transition-name: sb-selected-app" class="glass-card overflow-hidden">
          <div class="relative h-52 sm:h-72 w-full bg-[#141517] overflow-hidden flex items-end">
            @if (item.bannerUrl) {
              <img [src]="item.bannerUrl" [alt]="item.name + ' banner'" class="absolute inset-0 w-full h-full object-cover" />
            } @else {
              <img [src]="item.logoUrl" [alt]="item.name" class="absolute inset-0 w-full h-full object-cover logo-smudge-bg" aria-hidden="true" />
            }
            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-40 sm:h-48 gradual-blur-bottom"></div>

            <div class="relative z-10 w-full p-5 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div class="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 min-w-0">
                <div class="w-18 h-18 sm:w-24 sm:h-24 rounded-2xl sm:rounded-3xl p-1 bg-white shadow-xl border border-white/40 shrink-0 overflow-hidden">
                  <img [src]="item.logoUrl" [alt]="item.name" class="w-full h-full object-cover rounded-[14px] sm:rounded-[20px]" />
                </div>
                <div class="space-y-1.5 sm:space-y-2 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="px-3 py-0.5 rounded-full text-xs font-medium bg-white/15 text-[#F4F4F1] border border-white/25 backdrop-blur-md">
                      {{ item.categoryName }}
                    </span>
                    @if (item.modTag) {
                      <span class="read-more-green px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold backdrop-blur-md">
                        {{ item.modTag }}
                      </span>
                    }
                    <span class="font-mono text-xs text-[#D9DADB]">v{{ item.currentVersion }}</span>
                    <span class="font-mono text-xs text-[#A8AAA7]">&middot; {{ item.applicationSize }}</span>
                  </div>
                  <h1 class="text-2xl sm:text-4xl font-semibold tracking-tight text-white break-words">{{ item.name }}</h1>
                  <p class="text-xs sm:text-sm text-[#D9DADB]">
                    By <strong class="font-medium text-white">{{ item.developerName }}</strong>
                    @if (item.applicationWebsite) {
                      &nbsp;&middot;&nbsp;<a [href]="item.applicationWebsite" target="_blank" rel="noopener" class="underline hover:text-white">Website</a>
                    }
                    @if (item.privacyPolicyUrl) {
                      &nbsp;&middot;&nbsp;<a [href]="item.privacyPolicyUrl" target="_blank" rel="noopener" class="underline hover:text-white">Privacy Policy</a>
                    }
                  </p>
                </div>
              </div>

              <!-- Download CTA & Metrics -->
              <div class="flex flex-col sm:items-end gap-2.5 shrink-0">
                <button type="button" appMagnetic (click)="triggerDownload()" [disabled]="downloading()" class="py-3 px-7 rounded-full btn-solid-light text-xs sm:text-sm font-semibold transition-all cursor-pointer inline-flex items-center gap-2 shadow-lg">
                  <app-icon name="download" [size]="16"></app-icon>
                  <span>{{ downloading() ? 'Preparing Package...' : 'Download v' + item.currentVersion }}</span>
                </button>
                <div class="flex items-center gap-3 text-xs text-[#D9DADB]">
                  <span class="inline-flex items-center gap-1">
                    <app-icon name="star" [size]="13" [filled]="true"></app-icon>
                    <strong class="text-white">{{ item.averageRating.toFixed(1) }}</strong> ({{ item.reviewCount }})
                  </span>
                  <span>&middot;</span>
                  <span class="font-mono">{{ item.totalDownloads | compactNumber }} downloads</span>
                </div>
              </div>
            </div>
          </div>

          @if (lastDownload(); as dl) {
            <div class="mx-6 sm:mx-10 mb-8 rounded-2xl border border-[#C5C8C7] bg-white/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <p class="font-semibold text-[#181A1B]">Download Recorded ({{ dl.downloadedAt | date:'medium' }})</p>
                @if (dl.sha256Hash) {
                  <p class="font-mono text-[11px] text-[#454849] mt-0.5 break-all">SHA-256: {{ dl.sha256Hash }}</p>
                }
              </div>
              @if (dl.isExternal && dl.downloadUrl) {
                <a
                  [href]="dl.downloadUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-3.5 py-1.5 rounded-full bg-[#181A1B] text-[#F4F4F1] font-medium text-[11px] shrink-0 inline-flex items-center gap-1.5 hover:opacity-90"
                >
                  <span>Open Download Link</span>
                  <app-icon name="external-link" [size]="12"></app-icon>
                </a>
              } @else {
                <span class="px-3 py-1 rounded-full bg-[#252728] text-[#F4F4F1] font-mono text-[11px] shrink-0">
                  Verified Release
                </span>
              }
            </div>
          }
        </section>

        <!-- Screenshots Gallery -->
        @if (item.screenshots.length > 0) {
          <section class="mt-10 space-y-4">
            <h2 class="text-xl font-semibold text-[#181A1B]">Visual Tour</h2>
            <div class="grid md:grid-cols-2 gap-5">
              @for (shot of item.screenshots; track shot.id) {
                <button
                  type="button"
                  (click)="lightboxUrl.set(shot.imageUrl)"
                  class="glass-card overflow-hidden p-2 text-left cursor-pointer group"
                >
                  <img [src]="shot.imageUrl" [alt]="shot.caption || item.name" class="w-full h-64 object-cover rounded-2xl" />
                  @if (shot.caption) {
                    <p class="px-3 py-2.5 text-xs text-[#454849]">{{ shot.caption }}</p>
                  }
                </button>
              }
            </div>
          </section>
        }

        <!-- Details Grid: Overview + Specs + Version History -->
        <section class="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div class="lg:col-span-8 min-w-0 space-y-8">
            @if (item.modTag || item.modDescription) {
              <div class="glass-surface rounded-3xl p-6 sm:p-7 space-y-3 border border-[#1F7A42]/25">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-[10px] font-mono uppercase tracking-[0.2em] text-[#454849]">Mod Release Notes</span>
                  <span class="read-more-green px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold">
                    {{ item.modTag || 'MOD' }}
                  </span>
                </div>
                @if (item.modDescription) {
                  <p class="text-sm leading-7 text-[#252728] whitespace-pre-line break-words">{{ item.modDescription }}</p>
                }
              </div>
            }

            <div class="glass-surface rounded-3xl p-6 sm:p-7 space-y-4">
              <h2 class="text-xl font-semibold text-[#181A1B]">Overview</h2>
              <div>
                <p
                  class="text-sm leading-7 text-[#252728] whitespace-pre-line break-words transition-all"
                  [class]="isDescriptionLong(item.fullDescription) && !descriptionExpanded() ? 'line-clamp-5' : ''"
                >
                  {{ item.fullDescription }}
                </p>
                @if (isDescriptionLong(item.fullDescription)) {
                  <div class="pt-3.5">
                    <button
                      type="button"
                      (click)="descriptionExpanded.set(!descriptionExpanded())"
                      class="read-more-green inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-tight cursor-pointer transition-colors"
                    >
                      <span>{{ descriptionExpanded() ? 'Show less' : 'Read more' }}</span>
                      <app-icon
                        name="chevron-down"
                        [size]="13"
                        [customClass]="descriptionExpanded() ? 'rotate-180 transition-transform duration-200' : 'transition-transform duration-200'"
                      ></app-icon>
                    </button>
                  </div>
                }
              </div>
            </div>

            <!-- Version History -->
            <div class="glass-surface rounded-3xl p-7 space-y-5">
              <h2 class="text-xl font-semibold text-[#181A1B]">Version History</h2>
              <div class="space-y-4">
                @for (ver of item.versions; track ver.id) {
                  <div class="p-4 rounded-2xl bg-white/60 border border-[#D9DADB] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex items-center gap-2">
                        <span class="font-mono font-semibold text-sm text-[#181A1B]">v{{ ver.versionNumber }}</span>
                        @if (ver.isCurrent) {
                          <span class="px-2 py-0.5 rounded-full bg-[#181A1B] text-[#F4F4F1] text-[10px] uppercase tracking-wider">Current</span>
                        }
                      </div>
                      <p class="text-xs text-[#454849] leading-relaxed">{{ ver.releaseNotes }}</p>
                      @if (ver.sha256Hash) {
                        <p class="text-[10px] font-mono text-[#A8AAA7] break-all">SHA-256: {{ ver.sha256Hash }}</p>
                      }
                    </div>
                    <div class="text-xs font-mono text-[#454849] shrink-0 sm:text-right">
                      <span class="block">{{ ver.releaseDate | date:'mediumDate' }}</span>
                      <span class="text-[#A8AAA7]">{{ ver.applicationSize }}</span>
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>

          <!-- Technical Specifications Sidebar (Split-Screen Pinned) -->
          <aside class="lg:col-span-4 min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div class="glass-surface rounded-3xl p-6 space-y-5">
              <h3 class="text-base font-semibold text-[#181A1B]">Technical Specifications</h3>
              <dl class="space-y-4 text-xs">
                <div class="flex justify-between gap-4 pb-3 border-b border-[#D9DADB]/70">
                  <dt class="text-[#454849]">Release Date</dt>
                  <dd class="font-mono text-[#181A1B]">{{ item.releaseDate | date:'mediumDate' }}</dd>
                </div>
                <div class="flex justify-between gap-4 pb-3 border-b border-[#D9DADB]/70">
                  <dt class="text-[#454849]">Package Size</dt>
                  <dd class="font-mono text-[#181A1B]">{{ item.applicationSize }}</dd>
                </div>
                <div class="flex justify-between gap-4 pb-3 border-b border-[#D9DADB]/70">
                  <dt class="text-[#454849]">Distribution</dt>
                  <dd class="font-medium text-[#181A1B]">{{ item.publishMethod === 'FileUpload' ? 'Hosted Archive' : 'Verified Mirror' }}</dd>
                </div>
                <div class="pb-3 border-b border-[#D9DADB]/70">
                  <dt class="text-[#454849] mb-2">Supported Platforms</dt>
                  <dd class="flex flex-wrap gap-1.5">
                    @for (p of item.supportedPlatforms; track p) {
                      <span class="px-2.5 py-1 rounded-full bg-white/75 border border-[#C5C8C7] text-[11px] font-medium text-[#252728]">
                        {{ p }}
                      </span>
                    }
                  </dd>
                </div>
                <div>
                  <dt class="text-[#454849] mb-1.5">Minimum Requirements</dt>
                  <dd class="text-[#252728] leading-relaxed">{{ item.minimumRequirements || 'Standard 64-bit operating system.' }}</dd>
                </div>
              </dl>
            </div>
          </aside>
        </section>

        <!-- Ratings & Reviews Section -->
        <section class="mt-12 glass-surface rounded-3xl p-7 sm:p-9 space-y-8">
          <div class="grid lg:grid-cols-12 gap-8 items-start">
            <!-- Breakdown -->
            <div class="lg:col-span-4 space-y-4">
              <h2 class="text-xl font-semibold text-[#181A1B]">Ratings &amp; Reviews</h2>
              @if (breakdown(); as bd) {
                <div class="flex items-baseline gap-3">
                  <span class="text-5xl font-semibold font-mono text-[#181A1B]">{{ bd.averageRating.toFixed(1) }}</span>
                  <span class="text-xs text-[#454849]">out of 5 &middot; {{ bd.totalReviews }} reviews</span>
                </div>
                <div class="space-y-2 pt-2">
                  @for (bar of bd.distribution; track bar.stars) {
                    <div class="flex items-center gap-3 text-xs">
                      <span class="w-8 font-mono text-[#454849]">{{ bar.stars }}&#9733;</span>
                      <div class="flex-1 h-2 rounded-full bg-[#E8E9E7] overflow-hidden">
                        <div class="h-full rounded-full bg-[#252728]" [style.width.%]="bar.percentage"></div>
                      </div>
                      <span class="w-9 text-right font-mono text-[#454849]">{{ bar.count }}</span>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Write Review Form -->
            <div class="lg:col-span-8 glass-card p-6">
              @if (auth.isUserAuthenticated()) {
                <h3 class="text-base font-semibold text-[#181A1B]">Write a Review</h3>
                <form [formGroup]="reviewForm" (ngSubmit)="submitReview()" class="mt-4 space-y-4">
                  <div style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;" aria-hidden="true">
                    <label for="review-website-hp">Company Website</label>
                    <input id="review-website-hp" formControlName="hpWebsite" type="text" tabindex="-1" autocomplete="off" />
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="text-xs text-[#454849] mr-2">Rating:</span>
                    @for (star of [1,2,3,4,5]; track star) {
                      <button
                        type="button"
                        (click)="reviewForm.patchValue({ rating: star })"
                        class="p-1.5 rounded-full transition-colors cursor-pointer"
                        [class]="(reviewForm.value.rating ?? 5) >= star ? 'text-[#181A1B]' : 'text-[#C5C8C7]'"
                      >
                        <app-icon name="star" [size]="20" [filled]="(reviewForm.value.rating ?? 5) >= star"></app-icon>
                      </button>
                    }
                  </div>
                  <input formControlName="title" type="text" placeholder="Headline (optional)" class="glass-input" />
                  <textarea formControlName="content" rows="3" placeholder="Share your experience with stability, ergonomics, and performance..." class="glass-input"></textarea>
                  <div class="flex justify-end">
                    <button type="submit" [disabled]="reviewForm.invalid || submittingReview()" class="btn-pill-primary !text-xs">
                      {{ submittingReview() ? 'Submitting...' : 'Submit Review' }}
                    </button>
                  </div>
                </form>
              } @else {
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 class="text-base font-semibold text-[#181A1B]">Share your experience</h3>
                    <p class="text-xs text-[#454849] mt-1">Sign in as a registered member to submit a rating and review.</p>
                  </div>
                  <a routerLink="/login" class="btn-pill-primary !text-xs shrink-0">Sign In to Review</a>
                </div>
              }
            </div>
          </div>

          <!-- Reviews List -->
          <div class="space-y-4 pt-6 border-t border-[#D9DADB]">
            @for (rev of reviews(); track rev.id) {
              <div class="p-5 rounded-2xl bg-white/65 border border-[#D9DADB] flex flex-col sm:flex-row justify-between gap-4">
                <div class="space-y-2">
                  <div class="flex items-center gap-3">
                    <span class="font-semibold text-sm text-[#181A1B]">{{ rev.userName }}</span>
                    <div class="flex items-center gap-0.5 text-[#181A1B]">
                      @for (s of [1,2,3,4,5]; track s) {
                        <app-icon name="star" [size]="12" [filled]="s <= rev.rating"></app-icon>
                      }
                    </div>
                    <span class="text-[11px] font-mono text-[#A8AAA7]">{{ rev.createdAt | date:'mediumDate' }}</span>
                  </div>
                  @if (rev.title) {
                    <h4 class="text-sm font-medium text-[#181A1B]">{{ rev.title }}</h4>
                  }
                  <p class="text-sm text-[#454849] leading-relaxed">{{ rev.content }}</p>
                </div>

                <div class="shrink-0">
                  <button
                    type="button"
                    (click)="reportTarget.set(rev)"
                    class="text-[11px] text-[#A8AAA7] hover:text-[#252728] underline cursor-pointer"
                  >
                    Report
                  </button>
                </div>
              </div>
            } @empty {
              <p class="text-sm text-[#454849]">No published reviews yet for this application.</p>
            }
          </div>
        </section>

        <!-- Related Applications -->
        @if (item.relatedApplications.length > 0) {
          <section class="mt-14 space-y-6">
            <h2 class="text-2xl font-semibold tracking-tight text-[#181A1B]">Related Applications</h2>
            <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
              @for (rel of item.relatedApplications; track rel.id) {
                <app-glass-card [app]="rel" (downloadRequested)="downloadRelated($event)"></app-glass-card>
              }
            </div>
          </section>
        }
      }
    </div>

    <!-- Screenshot Lightbox -->
    @if (lightboxUrl(); as url) {
      <div class="fixed inset-0 z-50 bg-[#181A1B]/75 backdrop-blur-md flex items-center justify-center p-4" (click)="lightboxUrl.set(null)">
        <div class="max-w-5xl w-full relative" (click)="$event.stopPropagation()">
          <button type="button" (click)="lightboxUrl.set(null)" class="btn-pill-glass absolute top-3 right-3 !p-2">
            <app-icon name="x" [size]="18"></app-icon>
          </button>
          <img [src]="url" alt="Application screenshot preview" class="w-full rounded-3xl shadow-2xl border border-[#C5C8C7]" />
        </div>
      </div>
    }

    <!-- Report Review Modal -->
    @if (reportTarget(); as target) {
      <div class="fixed inset-0 z-50 bg-[#181A1B]/40 backdrop-blur-sm flex items-center justify-center p-4" (click)="reportTarget.set(null)">
        <div class="glass-surface-strong rounded-3xl max-w-md w-full p-6 space-y-4" (click)="$event.stopPropagation()">
          <h3 class="text-base font-semibold text-[#181A1B]">Report Review</h3>
          <p class="text-xs text-[#454849]">Tell our moderation team why this review is inappropriate.</p>
          <textarea [(ngModel)]="reportReason" rows="3" placeholder="Spam, abusive content, misleading links..." class="glass-input"></textarea>
          <div class="flex justify-end gap-2">
            <button type="button" (click)="reportTarget.set(null)" class="btn-pill-glass !text-xs">Cancel</button>
            <button type="button" (click)="confirmReport(target)" class="btn-pill-primary !text-xs">Submit Report</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ApplicationDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly storeApi = inject(StoreApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly app = signal<ApplicationDetail | null>(null);
  readonly breakdown = signal<ApplicationRatingBreakdown | null>(null);
  readonly reviews = signal<ReviewDto[]>([]);
  readonly downloading = signal(false);
  readonly submittingReview = signal(false);
  readonly lastDownload = signal<DownloadResponse | null>(null);
  readonly lightboxUrl = signal<string | null>(null);
  readonly reportTarget = signal<ReviewDto | null>(null);
  readonly descriptionExpanded = signal(false);
  reportReason = '';

  readonly reviewForm = this.fb.nonNullable.group({
    rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    title: ['', [Validators.maxLength(150)]],
    content: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(2000)]],
    hpWebsite: [''],
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      if (id) this.loadAll(id);
    });
  }

  private loadAll(id: number): void {
    this.loading.set(true);
    this.lastDownload.set(null);
    this.descriptionExpanded.set(false);
    this.storeApi.getApplicationDetail(id).subscribe({
      next: (res) => {
        this.app.set(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Application not found');
      },
    });
    this.refreshReviews(id);
  }

  isDescriptionLong(text: string | null | undefined): boolean {
    if (!text) return false;
    const lineBreaks = (text.match(/\n/g) ?? []).length;
    return text.trim().length > 260 || lineBreaks >= 4;
  }

  private refreshReviews(id: number): void {
    this.storeApi.getRatingBreakdown(id).subscribe({ next: (res) => this.breakdown.set(res.data) });
    this.storeApi.getReviews(id, 1, 20).subscribe({ next: (res) => this.reviews.set(res.data ?? []) });
  }

  triggerDownload(): void {
    const item = this.app();
    if (!item || this.downloading()) return;
    const directExternalUrl =
      item.publishMethod === 'ExternalUrl' && item.externalDownloadUrl?.trim()
        ? item.externalDownloadUrl.trim()
        : null;
    if (directExternalUrl) {
      window.open(directExternalUrl, '_blank', 'noopener,noreferrer');
    }
    this.downloading.set(true);
    this.storeApi.recordDownload(item.id).subscribe({
      next: (res) => {
        this.downloading.set(false);
        if (res.success && res.data) {
          this.lastDownload.set(res.data);
          this.app.update((a) => (a ? { ...a, totalDownloads: res.data.totalDownloads } : a));
          if (!directExternalUrl) {
            this.storeApi.triggerFileDownload(res.data);
          }
          this.toast.success('Download initiated', `${item.name} v${res.data.version}`);
        }
      },
      error: () => {
        this.downloading.set(false);
        this.toast.error('Download failed');
      },
    });
  }

  downloadRelated(rel: ApplicationSummary): void {
    this.storeApi.recordDownload(rel.id).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.storeApi.triggerFileDownload(res.data);
          this.toast.success(`Downloading ${rel.name}`);
        }
      },
    });
  }

  submitReview(): void {
    const item = this.app();
    if (!item || this.reviewForm.invalid || this.submittingReview()) return;
    this.submittingReview.set(true);
    const val = this.reviewForm.getRawValue();
    this.storeApi
      .submitReview({
        applicationId: item.id,
        rating: val.rating,
        title: val.title || undefined,
        content: val.content,
        hpWebsite: val.hpWebsite || undefined,
      })
      .subscribe({
        next: () => {
          this.submittingReview.set(false);
          this.reviewForm.reset({ rating: 5, title: '', content: '', hpWebsite: '' });
          this.toast.success('Review submitted', 'Thank you for sharing your evaluation.');
          this.loadAll(item.id);
        },
        error: (err) => {
          this.submittingReview.set(false);
          this.toast.error('Could not submit review', err?.error?.message || 'You may have already reviewed this app.');
        },
      });
  }

  confirmReport(rev: ReviewDto): void {
    if (!this.reportReason.trim()) return;
    this.storeApi.reportReview(rev.id, this.reportReason.trim()).subscribe({
      next: () => {
        this.toast.info('Review reported', 'Our moderation team will inspect this entry.');
        this.reportReason = '';
        this.reportTarget.set(null);
      },
      error: () => this.toast.error('Unable to report review'),
    });
  }
}
