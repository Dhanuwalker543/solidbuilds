import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  ApplicationRatingBreakdown,
  ApplicationSummary,
  PaginationMeta,
  ReviewDto,
} from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';

@Component({
  selector: 'app-admin-reviews',
  standalone: true,
  imports: [DatePipe, FormsModule, AppIconComponent, SkeletonLoaderComponent],
  template: `
    <div class="space-y-7">
      <div>
        <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Quality &amp; Moderation</span>
        <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Reviews &amp; Rating Analytics</h2>
      </div>

      <!-- Application-wise Rating Analytics Card -->
      <div class="glass-card p-6 grid lg:grid-cols-12 gap-6 items-center">
        <div class="lg:col-span-5 space-y-3">
          <label class="block text-xs font-semibold uppercase tracking-wider text-[#454849]">Inspect Application Ratings</label>
          <select [(ngModel)]="selectedAnalyticsAppId" (ngModelChange)="loadBreakdown()" class="glass-input">
            @for (a of allApps(); track a.id) {
              <option [ngValue]="a.id">{{ a.name }} ({{ a.averageRating.toFixed(1) }}&#9733;)</option>
            }
          </select>
          @if (breakdown(); as bd) {
            <div class="flex items-baseline gap-3 pt-1">
              <span class="text-4xl font-mono font-semibold text-[#181A1B]">{{ bd.averageRating.toFixed(2) }}</span>
              <span class="text-xs text-[#454849]">average across {{ bd.totalReviews }} approved reviews</span>
            </div>
          }
        </div>
        <div class="lg:col-span-7 space-y-2">
          @if (breakdown(); as bd) {
            @for (row of bd.distribution; track row.stars) {
              <div class="flex items-center gap-3 text-xs">
                <span class="w-10 font-mono text-[#454849]">{{ row.stars }} &#9733;</span>
                <div class="flex-1 h-2.5 rounded-full bg-[#E8E9E7] overflow-hidden">
                  <div class="h-full rounded-full bg-[#252728]" [style.width.%]="row.percentage"></div>
                </div>
                <span class="w-20 text-right font-mono text-[#454849]">{{ row.count }} ({{ row.percentage }}%)</span>
              </div>
            }
          }
        </div>
      </div>

      <!-- Filters -->
      <div class="glass-surface rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="relative flex-1 max-w-md">
          <app-icon name="search" [size]="15" customClass="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#454849]"></app-icon>
          <input [(ngModel)]="search" (ngModelChange)="page = 1; loadReviews()" type="text" placeholder="Search review text, reviewer, app..." class="glass-input !pl-10 !py-2" />
        </div>
        <div class="flex flex-wrap gap-2">
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; loadReviews()" class="glass-input !w-auto !py-2 text-xs">
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Flagged">Flagged</option>
            <option value="Rejected">Rejected</option>
          </select>
          <label class="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/60 border border-[#C5C8C7] text-xs cursor-pointer">
            <input type="checkbox" [(ngModel)]="reportedOnly" (ngModelChange)="page = 1; loadReviews()" class="accent-[#181A1B]" />
            <span>Reported Only</span>
          </label>
        </div>
      </div>

      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else {
        <div class="space-y-4">
          @for (rev of reviews(); track rev.id) {
            <div class="glass-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div class="space-y-2 flex-1">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="font-semibold text-sm text-[#181A1B]">{{ rev.applicationName }}</span>
                  <span class="text-xs text-[#454849]">by {{ rev.userName }}</span>
                  <div class="flex items-center gap-0.5 text-[#181A1B]">
                    @for (s of [1,2,3,4,5]; track s) {
                      <app-icon name="star" [size]="12" [filled]="s <= rev.rating"></app-icon>
                    }
                  </div>
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-medium border bg-[#E8E9E7] border-[#C5C8C7]">
                    {{ rev.status }}
                  </span>
                  @if (rev.isReported) {
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[#181A1B] text-[#F4F4F1]">
                      Flagged ({{ rev.reportCount }})
                    </span>
                  }
                </div>
                @if (rev.title) {
                  <p class="text-xs font-semibold text-[#181A1B]">{{ rev.title }}</p>
                }
                <p class="text-xs text-[#454849] leading-relaxed">{{ rev.content }}</p>
                @if (rev.reportReason) {
                  <p class="text-[11px] font-mono text-[#454849]">Report Reason: {{ rev.reportReason }}</p>
                }
              </div>

              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <span class="text-[11px] font-mono text-[#A8AAA7] mr-2">{{ rev.createdAt | date:'mediumDate' }}</span>
                <button type="button" (click)="moderate(rev, 'Approved')" class="btn-pill-primary !py-1.5 !px-3.5 !text-xs">Approve</button>
                <button type="button" (click)="moderate(rev, 'Rejected')" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Reject</button>
                <button type="button" (click)="removeReview(rev)" class="btn-pill-glass !py-1.5 !px-2.5 !text-xs">
                  <app-icon name="trash" [size]="13"></app-icon>
                </button>
              </div>
            </div>
          } @empty {
            <div class="glass-surface rounded-3xl p-8 text-center text-sm text-[#454849]">
              No reviews match the selected criteria.
            </div>
          }
        </div>

        @if (pagination(); as pg) {
          @if (pg.totalPages > 1) {
            <div class="flex items-center justify-between pt-4 border-t border-[#D9DADB] text-xs font-mono">
              <span>Page {{ pg.page }} of {{ pg.totalPages }}</span>
              <div class="flex gap-2">
                <button type="button" [disabled]="!pg.hasPreviousPage" (click)="page = pg.page - 1; loadReviews()" class="btn-pill-glass !py-1 !px-3 !text-xs">Prev</button>
                <button type="button" [disabled]="!pg.hasNextPage" (click)="page = pg.page + 1; loadReviews()" class="btn-pill-glass !py-1 !px-3 !text-xs">Next</button>
              </div>
            </div>
          }
        }
      }
    </div>
  `,
})
export class AdminReviewsComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly reviews = signal<ReviewDto[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly allApps = signal<ApplicationSummary[]>([]);
  readonly breakdown = signal<ApplicationRatingBreakdown | null>(null);

  selectedAnalyticsAppId = 1;
  search = '';
  statusFilter = '';
  reportedOnly = false;
  page = 1;

  ngOnInit(): void {
    this.storeApi.getApplications({ pageSize: 50, publicOnly: false }).subscribe({
      next: (res) => {
        this.allApps.set(res.data ?? []);
        if (res.data?.length) {
          this.selectedAnalyticsAppId = res.data[0].id;
          this.loadBreakdown();
        }
      },
    });
    this.loadReviews();
  }

  loadBreakdown(): void {
    if (!this.selectedAnalyticsAppId) return;
    this.storeApi.getRatingBreakdown(this.selectedAnalyticsAppId).subscribe({
      next: (res) => this.breakdown.set(res.data),
    });
  }

  loadReviews(): void {
    this.loading.set(true);
    this.storeApi
      .getReviews(undefined, this.page, 12, this.statusFilter || undefined, this.search || undefined, this.reportedOnly)
      .subscribe({
        next: (res) => {
          this.reviews.set(res.data ?? []);
          this.pagination.set(res.pagination ?? null);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  moderate(rev: ReviewDto, status: 'Approved' | 'Rejected'): void {
    this.adminApi.moderateReview(rev.id, status).subscribe({
      next: (res) => {
        this.reviews.update((list) => list.map((r) => (r.id === rev.id ? res.data : r)));
        this.loadBreakdown();
        this.toast.success(`Review ${status.toLowerCase()}`);
      },
    });
  }

  async removeReview(rev: ReviewDto): Promise<void> {
    const ok = await this.confirmDialog.confirm({
      title: 'Delete Review?',
      message: 'This permanently removes the review and recalculates the application rating.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;

    this.adminApi.deleteReview(rev.id).subscribe({
      next: () => {
        this.toast.success('Review deleted');
        this.loadReviews();
        this.loadBreakdown();
      },
    });
  }
}
