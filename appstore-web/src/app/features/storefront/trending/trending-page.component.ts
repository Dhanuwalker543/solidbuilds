import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApplicationSummary } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { GlassAppCardComponent } from '../../../shared/components/glass-app-card.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { CursorSpotlightDirective, ScrollRevealDirective } from '../../../shared/directives/motion.directives';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-trending-page',
  standalone: true,
  imports: [RouterLink, GlassAppCardComponent, SkeletonLoaderComponent, CursorSpotlightDirective, ScrollRevealDirective, CompactNumberPipe],
  template: `
    <div class="page-shell py-8 sm:py-12 space-y-10 sm:space-y-12">
      <div class="max-w-2xl space-y-3">
        <div class="flex items-center gap-3">
          <span class="circle-index">03</span>
          <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Momentum &amp; Adoption</span>
        </div>
        <h1 class="text-4xl sm:text-5xl font-semibold tracking-tight text-[#181A1B]">Trending Releases</h1>
        <p class="text-sm sm:text-base text-[#454849]">
          Real-time ranking of high-velocity releases and top downloaded software across the marketplace.
        </p>
      </div>

      @if (loading()) {
        <div class="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          @for (s of [1,2,3,4]; track s) { <app-skeleton-loader variant="card"></app-skeleton-loader> }
        </div>
      } @else {
        <!-- Ranked Leaderboard Strip -->
        <section appCursorSpotlight class="glass-surface rounded-3xl p-6 sm:p-8 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold text-[#181A1B]">Top Adopted Leaderboard</h2>
            <span class="text-[11px] font-mono uppercase tracking-wider text-[#454849]">Ranked by Velocity</span>
          </div>
          <div class="divide-y divide-[#D9DADB]/70">
            @for (app of leaderboard(); track app.id; let idx = $index) {
              <div appScrollReveal [revealDelay]="idx * 40" class="py-3 sm:py-3.5 flex items-center justify-between gap-3 sm:gap-4">
                <div class="flex items-center gap-2.5 sm:gap-4 min-w-0">
                  <span
                    class="circle-index !w-7 !h-7 sm:!w-9 sm:!h-9"
                    [class]="idx < 3 ? '!bg-[#181A1B] !text-[#F4F4F1] !border-[#181A1B]' : ''"
                  >
                    {{ (idx + 1).toString().padStart(2, '0') }}
                  </span>
                  <img [src]="app.logoUrl" [alt]="app.name" class="w-9 h-9 sm:w-11 sm:h-11 rounded-xl object-cover shrink-0 bg-[#E8E9E7]" />
                  <div class="min-w-0">
                    <a [routerLink]="['/applications', app.id]" class="text-xs sm:text-sm font-semibold text-[#181A1B] hover:underline truncate block">
                      {{ app.name }}
                    </a>
                    <span class="text-[11px] sm:text-xs text-[#454849] truncate block">{{ app.categoryName }} &middot; v{{ app.currentVersion }}</span>
                  </div>
                </div>
                <div class="flex items-center gap-5 shrink-0 text-xs font-mono">
                  <span class="hidden sm:inline text-[#454849]">{{ app.averageRating.toFixed(1) }} &#9733;</span>
                  <span class="font-semibold text-[#181A1B]">{{ app.totalDownloads | compactNumber }}</span>
                  <a [routerLink]="['/applications', app.id]" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">View</a>
                </div>
              </div>
            }
          </div>
        </section>

        <!-- Trending Cards -->
        <section class="space-y-6">
          <h2 class="text-2xl font-semibold text-[#181A1B]">Rising Now</h2>
          <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
            @for (app of trending(); track app.id) {
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class TrendingPageComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly trending = signal<ApplicationSummary[]>([]);
  readonly leaderboard = signal<ApplicationSummary[]>([]);

  ngOnInit(): void {
    forkJoin({
      trending: this.storeApi.getApplications({ collection: 'trending', pageSize: 8 }),
      top: this.storeApi.getApplications({ collection: 'most-downloaded', pageSize: 6 }),
    }).subscribe({
      next: (res) => {
        this.trending.set(res.trending.data ?? []);
        this.leaderboard.set(res.top.data ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  handleDownload(app: ApplicationSummary): void {
    this.storeApi.recordDownload(app.id).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.storeApi.triggerFileDownload(res.data);
          this.toast.success(`Downloading ${app.name}`);
        }
      },
    });
  }
}
