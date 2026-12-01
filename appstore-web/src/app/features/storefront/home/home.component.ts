import { Component, ElementRef, HostListener, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, forkJoin, of, switchMap } from 'rxjs';
import { ApplicationSummary, CategoryDto } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { AmbientParticlesComponent } from '../../../shared/components/ambient-particles.component';
import { CoffeeWidgetComponent } from '../../../shared/components/coffee-widget.component';
import { GlassAppCardComponent } from '../../../shared/components/glass-app-card.component';
import { SearchSuggestionsComponent } from '../../../shared/components/search-suggestions.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { ArcScrollDirective, ClipRevealDirective, CursorSpotlightDirective, GsapHeroDirective, GsapScrollDirective, MagneticDirective, ScrollRevealDirective } from '../../../shared/directives/motion.directives';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    AppIconComponent,
    AmbientParticlesComponent,
    GlassAppCardComponent,
    SearchSuggestionsComponent,
    SkeletonLoaderComponent,
    CoffeeWidgetComponent,
    ScrollRevealDirective,
    ArcScrollDirective,
    GsapHeroDirective,
    GsapScrollDirective,
    ClipRevealDirective,
    MagneticDirective,
    CursorSpotlightDirective,
    CompactNumberPipe,
  ],
  template: `
    <!-- 01. ASYMMETRIC EDITORIAL HERO + AMBIENT PARTICLE FIELD + BENTO SPOTLIGHT -->
    <section class="relative overflow-hidden pt-8 pb-12 sm:pt-14 sm:pb-20 md:pt-20 md:pb-24">
      <app-ambient-particles></app-ambient-particles>
      <div class="pointer-events-none absolute -top-24 -right-24 w-[320px] h-[320px] sm:w-[540px] sm:h-[540px] md:w-[680px] md:h-[680px] opacity-75">
        <div class="metallic-ring-thick w-full h-full"></div>
        <div class="metallic-ring absolute inset-12 sm:inset-18"></div>
      </div>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div class="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <!-- Left: Oversized Display Editorial Column -->
          <div appGsapHero class="lg:col-span-7 flex flex-col justify-between space-y-7 sm:space-y-9">
            <div class="space-y-5 sm:space-y-6">
              <div data-hero-stagger class="inline-flex items-center gap-3 px-4 py-1.5 rounded-full glass-surface text-xs text-[#454849]">
                <span class="font-mono text-[#181A1B] font-medium">01</span>
                <span class="h-3 w-px bg-[#C5C8C7]"></span>
                <span class="tracking-[0.18em] uppercase text-[10px]">Verified Software Marketplace</span>
              </div>

              <h1 data-hero-stagger class="text-4xl sm:text-6xl lg:text-[4.5rem] font-semibold tracking-[-0.04em] leading-[0.98] text-[#181A1B]">
                Discover.<br />
                Explore.<br />
                <span class="text-[#454849]">Experience.</span>
              </h1>

              <p data-hero-stagger class="text-sm sm:text-lg text-[#454849] max-w-xl leading-relaxed">
                Curated applications for Windows, macOS, Linux, iOS, and Web — verified by checksums, transparent metrics, and clean releases.
              </p>
            </div>

            <!-- Hero Search Pill + Suggestions -->
            <div data-hero-stagger class="space-y-6">
              <div #heroSearchBox class="relative max-w-2xl z-30">
                <form (ngSubmit)="submitHeroSearch()" class="glass-surface-strong p-1.5 sm:p-2 rounded-3xl sm:rounded-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div class="flex items-center gap-2.5 sm:gap-3 pl-3.5 sm:pl-4 pr-2 flex-1">
                    <app-icon name="search" [size]="16" customClass="text-[#454849] shrink-0"></app-icon>
                    <input
                      type="text"
                      [(ngModel)]="heroSearchTerm"
                      name="heroSearch"
                      (focus)="openHeroSuggestions()"
                      (ngModelChange)="onHeroSearchInput($event)"
                      placeholder="Search applications, tools, developers..."
                      autocomplete="off"
                      class="w-full bg-transparent text-xs sm:text-sm text-[#181A1B] placeholder:text-[#A8AAA7] focus:outline-none py-1.5 sm:py-2"
                    />
                  </div>
                  <div class="flex items-center gap-2">
                    <button type="submit" class="btn-pill-glass !py-2 sm:!py-2.5 !px-4 sm:!px-5 !text-xs flex-1 sm:flex-none">
                      Search
                    </button>
                    <a routerLink="/applications" appMagnetic class="btn-pill-primary !py-2 sm:!py-2.5 !px-4 sm:!px-5 !text-xs flex-1 sm:flex-none">
                      <span>Explore All</span>
                      <app-icon name="arrow-right" [size]="13"></app-icon>
                    </a>
                  </div>
                </form>
                <app-search-suggestions
                  [open]="heroSuggestionsOpen()"
                  [query]="heroSearchTerm"
                  [suggestions]="heroSuggestions()"
                  [quickCategories]="categories()"
                  [loading]="heroSuggestionsLoading()"
                  (selectApp)="openSuggestedApp($event)"
                  (selectQuery)="navigateToSearch($event)"
                  (selectCategory)="navigateToCategory($event)"
                ></app-search-suggestions>
              </div>

              <!-- Swiss Hairline Telemetry Strip -->
              <div class="pt-4 border-t border-[#D9DADB] grid grid-cols-3 gap-4 max-w-lg">
                <div>
                  <span class="block font-mono text-lg sm:text-2xl font-semibold text-[#181A1B]">100%</span>
                  <span class="text-[11px] text-[#454849]">SHA-256 Verified</span>
                </div>
                <div>
                  <span class="block font-mono text-lg sm:text-2xl font-semibold text-[#181A1B]">{{ categories().length || 10 }}</span>
                  <span class="text-[11px] text-[#454849]">App Categories</span>
                </div>
                <div>
                  <span class="block font-mono text-lg sm:text-2xl font-semibold text-[#181A1B]">6</span>
                  <span class="text-[11px] text-[#454849]">Target OS Platforms</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Right: Dark-Luxury Bento Spotlight Stack -->
          <div class="lg:col-span-5 flex flex-col gap-4" appArcScroll [arcRadius]="14" [arcRotateFactor]="0.015">
            @if (loading()) {
              <app-skeleton-loader variant="card"></app-skeleton-loader>
            } @else if (activeSpotlight(); as spot) {
              <div appCursorSpotlight class="glass-card-dark p-6 sm:p-7 relative overflow-hidden metallic-sheen flex-1 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between gap-3 mb-5">
                    <span class="px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-[0.18em] bg-white/10 text-[#D9DADB] border border-white/15">
                      Featured Spotlight
                    </span>
                    <div class="flex items-center gap-1.5">
                      @for (item of featuredApps(); track item.id; let idx = $index) {
                        <button
                          type="button"
                          (click)="spotlightIndex.set(idx)"
                          class="w-7 h-7 rounded-full text-[11px] font-mono transition-all cursor-pointer border"
                          [class]="spotlightIndex() === idx
                            ? 'bg-[#F4F4F1] text-[#181A1B] border-[#F4F4F1]'
                            : 'bg-transparent text-[#C5C8C7] border-white/20 hover:border-white/50'"
                        >
                          0{{ idx + 1 }}
                        </button>
                      }
                    </div>
                  </div>

                  <div class="flex items-center gap-4">
                    <img [src]="spot.logoUrl" [alt]="spot.name" class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F4F4F1] p-0.5 object-cover shrink-0" />
                    <div class="min-w-0">
                      <p class="text-[10px] font-mono text-[#A8AAA7] uppercase tracking-widest">{{ spot.categoryName }}</p>
                      <h2 class="text-xl sm:text-2xl font-semibold text-[#F4F4F1] truncate">{{ spot.name }}</h2>
                      <p class="text-xs text-[#C5C8C7]">{{ spot.developerName }}</p>
                    </div>
                  </div>

                  <p class="mt-4 text-xs sm:text-sm text-[#D9DADB] leading-relaxed line-clamp-3">
                    {{ spot.shortDescription }}
                  </p>
                </div>

                <div>
                  <div class="mt-5 pt-4 border-t border-white/10 grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <span class="text-[#A8AAA7] block text-[10px] uppercase">Version</span>
                      <span class="font-mono text-[#F4F4F1]">v{{ spot.currentVersion }}</span>
                    </div>
                    <div>
                      <span class="text-[#A8AAA7] block text-[10px] uppercase">Downloads</span>
                      <span class="font-mono text-[#F4F4F1]">{{ spot.totalDownloads | compactNumber }}</span>
                    </div>
                    <div class="text-right">
                      <span class="text-[#A8AAA7] block text-[10px] uppercase">Rating</span>
                      <span class="font-mono text-[#F4F4F1]">{{ spot.averageRating.toFixed(1) }} / 5</span>
                    </div>
                  </div>

                  <div class="mt-5 flex items-center gap-2.5">
                    <button type="button" (click)="handleDownload(spot)" class="flex-1 py-2.5 px-5 rounded-full bg-[#F4F4F1] text-[#181A1B] text-xs font-semibold hover:bg-white transition-all cursor-pointer inline-flex items-center justify-center gap-2">
                      <app-icon name="download" [size]="14"></app-icon>
                      <span>Download v{{ spot.currentVersion }}</span>
                    </button>
                    <a [routerLink]="['/applications', spot.id]" class="py-2.5 px-4 rounded-full border border-white/25 text-xs text-[#F4F4F1] hover:bg-white/10 transition-all">
                      Details
                    </a>
                  </div>
                </div>
              </div>

              <!-- Micro Bento Sub-Tiles (Desktop) -->
              <div class="hidden sm:grid grid-cols-2 gap-3">
                <a routerLink="/trending" class="glass-surface rounded-2xl p-4 flex items-center justify-between hover:bg-white/80 transition-all group">
                  <div>
                    <span class="text-[10px] font-mono uppercase tracking-wider text-[#454849]">Velocity</span>
                    <p class="text-sm font-semibold text-[#181A1B] mt-0.5">Trending Charts</p>
                  </div>
                  <app-icon name="arrow-right" [size]="15" customClass="text-[#454849] group-hover:translate-x-0.5 transition-transform"></app-icon>
                </a>
                <a routerLink="/about" class="glass-surface rounded-2xl p-4 flex items-center justify-between hover:bg-white/80 transition-all group">
                  <div>
                    <span class="text-[10px] font-mono uppercase tracking-wider text-[#454849]">Security</span>
                    <p class="text-sm font-semibold text-[#181A1B] mt-0.5">SHA-256 Standard</p>
                  </div>
                  <app-icon name="shield" [size]="15" customClass="text-[#454849]"></app-icon>
                </a>
              </div>
            }
          </div>
        </div>
      </div>
    </section>

    <!-- KINETIC SWISS HAIRLINE TICKER -->
    <div class="border-y border-[#D9DADB]/80 bg-[#E8E9E7]/45 overflow-hidden py-2.5 mb-10 sm:mb-14">
      <div class="kinetic-track font-mono text-[11px] uppercase tracking-[0.22em] text-[#454849] gap-8">
        <span>SHA-256 VERIFIED BINARIES &nbsp;·&nbsp; ZERO BUNDLED ADWARE &nbsp;·&nbsp; WINDOWS / MACOS / LINUX / IOS / ANDROID / WEB &nbsp;·&nbsp; SOLIDBUILDS MARKETPLACE &nbsp;·&nbsp;</span>
        <span aria-hidden="true">SHA-256 VERIFIED BINARIES &nbsp;·&nbsp; ZERO BUNDLED ADWARE &nbsp;·&nbsp; WINDOWS / MACOS / LINUX / IOS / ANDROID / WEB &nbsp;·&nbsp; SOLIDBUILDS MARKETPLACE &nbsp;·&nbsp;</span>
      </div>
    </div>

    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14 sm:space-y-24 pb-12 sm:pb-16">
      <!-- 02. FEATURED APPLICATIONS — BENTO GALLERY -->
      <section appClipReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">02</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Curated Bento</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Featured Applications</h2>
            </div>
          </div>
          <a routerLink="/applications" [queryParams]="{ collection: 'featured' }" class="btn-pill-glass !text-xs self-start">
            <span>View All Featured</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <!-- Mobile: Preserved compact icon horizontal strip -->
        <div class="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4">
          @for (app of featuredApps(); track app.id) {
            <div class="shrink-0">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>

        <!-- Desktop: True Bento Grid (Lead Hero Banner Card + 3 Supporting Cards) -->
        @if (featuredApps().length > 0) {
          <div class="hidden md:grid md:grid-cols-12 gap-5">
            @if (featuredApps()[0]; as lead) {
              <article
                [routerLink]="['/applications', lead.id]"
                appCursorSpotlight
                class="md:col-span-6 glass-card p-6 flex flex-col justify-between cursor-pointer group overflow-hidden relative"
              >
                <div class="space-y-4">
                  <div class="flex items-center justify-between gap-3">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#E8E9E7] text-[#252728] border border-[#C5C8C7]">
                      Lead Selection · {{ lead.categoryName }}
                    </span>
                    <span class="font-mono text-xs text-[#181A1B]">{{ lead.averageRating.toFixed(1) }} &#9733;</span>
                  </div>
                  @if (lead.bannerUrl) {
                    <div class="h-44 rounded-2xl overflow-hidden border border-[#C5C8C7]/60 bg-[#E8E9E7]">
                      <img [src]="lead.bannerUrl" [alt]="lead.name" class="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" loading="lazy" />
                    </div>
                  }
                  <div class="flex items-center gap-3.5">
                    <img [src]="lead.logoUrl" [alt]="lead.name" class="w-12 h-12 rounded-xl object-cover bg-[#E8E9E7] border border-[#C5C8C7]" />
                    <div class="min-w-0">
                      <h3 class="text-xl font-semibold text-[#181A1B] truncate">{{ lead.name }}</h3>
                      <p class="text-xs text-[#454849] truncate">{{ lead.shortDescription }}</p>
                    </div>
                  </div>
                </div>
                <div class="mt-5 pt-4 border-t border-[#D9DADB]/70 flex items-center justify-between gap-4">
                  <div class="flex items-center gap-4 text-xs font-mono text-[#454849]">
                    <span>v{{ lead.currentVersion }}</span>
                    <span>{{ lead.applicationSize }}</span>
                    <span>{{ lead.totalDownloads | compactNumber }} dl</span>
                  </div>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); handleDownload(lead)"
                    class="btn-pill-primary !py-2 !px-4 !text-xs"
                  >
                    <app-icon name="download" [size]="13"></app-icon>
                    <span>Get Release</span>
                  </button>
                </div>
              </article>
            }

            <div class="md:col-span-6 grid sm:grid-cols-2 gap-5">
              @for (app of featuredApps().slice(1, 3); track app.id) {
                <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
              }
              @if (featuredApps()[3]; as fourth) {
                <article
                  [routerLink]="['/applications', fourth.id]"
                  class="sm:col-span-2 glass-card p-5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div class="flex items-center gap-3.5 min-w-0">
                    <img [src]="fourth.logoUrl" [alt]="fourth.name" class="w-12 h-12 rounded-xl object-cover bg-[#E8E9E7] shrink-0" />
                    <div class="min-w-0">
                      <span class="text-[10px] font-mono uppercase tracking-wider text-[#454849]">{{ fourth.categoryName }}</span>
                      <h3 class="text-base font-semibold text-[#181A1B] truncate">{{ fourth.name }}</h3>
                      <p class="text-xs text-[#454849] truncate">{{ fourth.shortDescription }}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); handleDownload(fourth)"
                    class="btn-pill-glass !py-2 !px-4 !text-xs shrink-0"
                  >
                    Download
                  </button>
                </article>
              }
            </div>
          </div>
        }
      </section>

      <!-- 03. TRENDING APPLICATIONS — SWISS LEADERBOARD STRIP -->
      <section appGsapScroll>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">03</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Velocity Charts</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Trending Releases</h2>
            </div>
          </div>
          <a routerLink="/trending" class="btn-pill-glass !text-xs self-start">
            <span>Full Charts</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4">
          @for (app of trendingApps(); track app.id) {
            <div class="shrink-0">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>

        <div appCursorSpotlight class="hidden md:block glass-surface rounded-3xl overflow-hidden">
          <div class="divide-y divide-[#D9DADB]/70">
            @for (app of trendingApps(); track app.id; let idx = $index) {
              <div
                [routerLink]="['/applications', app.id]"
                class="px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/60 transition-colors cursor-pointer"
              >
                <div class="flex items-center gap-4 min-w-0">
                  <span
                    class="circle-index !w-9 !h-9 shrink-0"
                    [class]="idx === 0 ? '!bg-[#181A1B] !text-[#F4F4F1] !border-[#181A1B]' : ''"
                  >
                    {{ (idx + 1).toString().padStart(2, '0') }}
                  </span>
                  <img [src]="app.logoUrl" [alt]="app.name" class="w-11 h-11 rounded-xl object-cover bg-[#E8E9E7] shrink-0" />
                  <div class="min-w-0">
                    <h3 class="text-sm font-semibold text-[#181A1B] truncate">{{ app.name }}</h3>
                    <p class="text-xs text-[#454849] truncate">{{ app.categoryName }} · {{ app.developerName }} · v{{ app.currentVersion }}</p>
                  </div>
                </div>
                <div class="flex items-center gap-6 shrink-0">
                  <div class="text-right font-mono text-xs">
                    <span class="block text-[#181A1B] font-semibold">{{ app.totalDownloads | compactNumber }}</span>
                    <span class="text-[10px] text-[#454849]">{{ app.averageRating.toFixed(1) }} &#9733;</span>
                  </div>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); handleDownload(app)"
                    class="btn-pill-glass !py-1.5 !px-3.5 !text-xs"
                  >
                    <app-icon name="download" [size]="12"></app-icon>
                    <span>Get</span>
                  </button>
                </div>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- 04. MOST DOWNLOADED & 05. RECENTLY PUBLISHED — ASYMMETRIC SPLIT -->
      <section appScrollReveal class="grid lg:grid-cols-12 gap-8 items-start">
        <div class="lg:col-span-7 space-y-5">
          <div class="flex items-center justify-between gap-4">
            <div class="flex items-center gap-3.5">
              <span class="circle-index">04</span>
              <div>
                <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Highest Adoption</span>
                <h2 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#181A1B]">Most Downloaded</h2>
              </div>
            </div>
            <a routerLink="/applications" [queryParams]="{ sortBy: 'downloads' }" class="text-xs font-medium text-[#454849] hover:text-[#181A1B] hover:underline">
              See all
            </a>
          </div>

          <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible">
            @for (app of mostDownloadedApps(); track app.id) {
              <div class="shrink-0 md:shrink">
                <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
              </div>
            }
          </div>
        </div>

        <div class="lg:col-span-5 space-y-5">
          <div class="flex items-center justify-between gap-4">
            <div class="flex items-center gap-3.5">
              <span class="circle-index">05</span>
              <div>
                <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Fresh Releases</span>
                <h2 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#181A1B]">Recently Added</h2>
              </div>
            </div>
            <a routerLink="/applications" [queryParams]="{ sortBy: 'release' }" class="text-xs font-medium text-[#454849] hover:text-[#181A1B] hover:underline">
              See all
            </a>
          </div>

          <div class="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4">
            @for (app of recentApps(); track app.id) {
              <div class="shrink-0">
                <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
              </div>
            }
          </div>

          <div class="hidden md:grid gap-3">
            @for (app of recentApps(); track app.id) {
              <a
                [routerLink]="['/applications', app.id]"
                class="glass-card p-4 flex items-center justify-between gap-3 group"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <img [src]="app.logoUrl" [alt]="app.name" class="w-11 h-11 rounded-xl object-cover bg-[#E8E9E7] shrink-0" />
                  <div class="min-w-0">
                    <h3 class="text-sm font-semibold text-[#181A1B] truncate">{{ app.name }}</h3>
                    <p class="text-[11px] text-[#454849] truncate">{{ app.categoryName }} · v{{ app.currentVersion }} · {{ app.applicationSize }}</p>
                  </div>
                </div>
                <span class="px-2.5 py-1 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] text-[10px] font-mono text-[#252728] shrink-0 group-hover:bg-[#181A1B] group-hover:text-[#F4F4F1] transition-colors">
                  Inspect
                </span>
              </a>
            }
          </div>
        </div>
      </section>

      <!-- 06. APPLICATION CATEGORIES -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">06</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Directory</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Application Categories</h2>
            </div>
          </div>
          <a routerLink="/categories" class="btn-pill-glass !text-xs self-start">
            <span>Browse All Categories</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          @for (cat of categories(); track cat.id; let idx = $index) {
            <a
              [routerLink]="['/applications']"
              [queryParams]="{ categoryId: cat.id }"
              class="glass-card p-3.5 sm:p-5 flex flex-col justify-between min-h-[132px] sm:min-h-[158px] group"
            >
              <div class="flex items-center justify-between">
                <div class="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#252728] group-hover:bg-[#181A1B] group-hover:text-[#F4F4F1] transition-colors">
                  <app-icon [name]="cat.icon" [size]="15" customClass="sm:w-[18px] sm:h-[18px]"></app-icon>
                </div>
                <span class="font-mono text-[11px] sm:text-xs text-[#A8AAA7]">{{ (idx + 1).toString().padStart(2, '0') }}</span>
              </div>
              <div class="mt-3 sm:mt-4">
                <h3 class="font-semibold text-xs sm:text-sm text-[#181A1B]">{{ cat.name }}</h3>
                <p class="text-[11px] sm:text-xs text-[#454849] mt-1 line-clamp-2">{{ cat.description }}</p>
                <span class="inline-block mt-2 text-[10px] sm:text-[11px] font-mono text-[#454849]">
                  {{ cat.applicationCount }} apps
                </span>
              </div>
            </a>
          }
        </div>
      </section>

      <!-- 07. RECOMMENDED & 08. TOP RATED — DUAL EDITORIAL SHOWCASE -->
      <section appScrollReveal class="grid lg:grid-cols-2 gap-8">
        <div class="glass-surface rounded-3xl p-6 sm:p-7 space-y-5">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="circle-index !w-8 !h-8 !text-[11px]">07</span>
              <div>
                <span class="text-[10px] uppercase tracking-[0.18em] text-[#454849]">Editor Selection</span>
                <h2 class="text-lg font-semibold text-[#181A1B]">Recommended</h2>
              </div>
            </div>
            <a routerLink="/applications" [queryParams]="{ collection: 'recommended' }" class="text-xs font-medium text-[#454849] hover:text-[#181A1B] hover:underline">View all</a>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            @for (app of recommendedApps(); track app.id) {
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            }
          </div>
        </div>

        <div class="glass-surface rounded-3xl p-6 sm:p-7 space-y-5">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="circle-index !w-8 !h-8 !text-[11px]">08</span>
              <div>
                <span class="text-[10px] uppercase tracking-[0.18em] text-[#454849]">Community Consensus</span>
                <h2 class="text-lg font-semibold text-[#181A1B]">Top Rated</h2>
              </div>
            </div>
            <a routerLink="/applications" [queryParams]="{ sortBy: 'rating' }" class="text-xs font-medium text-[#454849] hover:text-[#181A1B] hover:underline">View all</a>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            @for (app of topRatedApps(); track app.id) {
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            }
          </div>
        </div>
      </section>

      <!-- 09. ABOUT US EDITORIAL PREVIEW -->
      <section appScrollReveal class="glass-card p-6 sm:p-8 md:p-14 relative overflow-hidden">
        <div class="pointer-events-none absolute -right-24 -top-24 w-96 h-96 opacity-45 hidden sm:block">
          <div class="metallic-ring w-full h-full"></div>
        </div>
        <div class="grid lg:grid-cols-12 gap-10 items-center relative z-10">
          <div class="lg:col-span-7 space-y-5">
            <div class="flex items-center gap-3">
              <span class="circle-index">09</span>
              <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Philosophy &amp; Trust</span>
            </div>
            <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight text-[#181A1B] leading-tight">
              Software distribution built for speed, clarity, and trust.
            </h2>
            <p class="text-sm sm:text-base text-[#454849] leading-relaxed max-w-2xl">
              SolidBuilds eliminates dark patterns, bundled adware, and cluttered catalogs. Every published release carries verifiable SHA-256 integrity metadata, transparent platform specifications, and authentic user evaluations.
            </p>
            <div class="flex flex-wrap gap-3 pt-2">
              <a routerLink="/about" appMagnetic class="btn-pill-primary">
                <span>Read Our Story</span>
                <app-icon name="arrow-right" [size]="14"></app-icon>
              </a>
              <a routerLink="/support" class="btn-pill-glass">
                <span>Request an Application</span>
              </a>
            </div>
          </div>
          <div class="lg:col-span-5 grid grid-cols-2 gap-4" appArcScroll [arcRadius]="12">
            <div class="glass-surface rounded-2xl p-5">
              <span class="font-mono text-xs text-[#A8AAA7]">01</span>
              <h4 class="mt-2 font-semibold text-sm text-[#181A1B]">Zero Bloat</h4>
              <p class="mt-1 text-xs text-[#454849] leading-relaxed">Clean binaries checked for file integrity before public release.</p>
            </div>
            <div class="glass-surface rounded-2xl p-5">
              <span class="font-mono text-xs text-[#A8AAA7]">02</span>
              <h4 class="mt-2 font-semibold text-sm text-[#181A1B]">Cross-OS</h4>
              <p class="mt-1 text-xs text-[#454849] leading-relaxed">Unified catalog across Windows, macOS, Linux, iOS, Android &amp; Web.</p>
            </div>
            <div class="glass-surface rounded-2xl p-5">
              <span class="font-mono text-xs text-[#A8AAA7]">03</span>
              <h4 class="mt-2 font-semibold text-sm text-[#181A1B]">Moderated Reviews</h4>
              <p class="mt-1 text-xs text-[#454849] leading-relaxed">Spam-resistant ratings from verified community explorers.</p>
            </div>
            <div class="glass-surface rounded-2xl p-5">
              <span class="font-mono text-xs text-[#A8AAA7]">04</span>
              <h4 class="mt-2 font-semibold text-sm text-[#181A1B]">Direct Support</h4>
              <p class="mt-1 text-xs text-[#454849] leading-relaxed">Dedicated issue tracking and responsive engineering concierge.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 10. BUY ME A COFFEE (UPI) -->
      <section appScrollReveal>
        <div class="flex items-center gap-4 mb-6">
          <span class="circle-index">10</span>
          <div>
            <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Patronage</span>
            <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Support the Platform</h2>
          </div>
        </div>
        <app-coffee-widget></app-coffee-widget>
      </section>
    </div>
  `,
})
export class HomeComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly featuredApps = signal<ApplicationSummary[]>([]);
  readonly trendingApps = signal<ApplicationSummary[]>([]);
  readonly mostDownloadedApps = signal<ApplicationSummary[]>([]);
  readonly recentApps = signal<ApplicationSummary[]>([]);
  readonly recommendedApps = signal<ApplicationSummary[]>([]);
  readonly topRatedApps = signal<ApplicationSummary[]>([]);
  readonly categories = signal<CategoryDto[]>([]);
  readonly spotlightIndex = signal(0);
  readonly heroSuggestionsOpen = signal(false);
  readonly heroSuggestionsLoading = signal(false);
  readonly heroSuggestions = signal<ApplicationSummary[]>([]);
  private popularSuggestions: ApplicationSummary[] = [];
  private readonly heroSearchInput$ = new Subject<string>();

  @ViewChild('heroSearchBox') heroSearchBox?: ElementRef<HTMLElement>;

  heroSearchTerm = '';

  constructor() {
    this.heroSearchInput$
      .pipe(
        debounceTime(180),
        distinctUntilChanged(),
        switchMap((term) => {
          const clean = term.trim();
          if (!clean && this.popularSuggestions.length > 0) {
            return of(this.popularSuggestions);
          }
          this.heroSuggestionsLoading.set(true);
          return this.storeApi.getSearchSuggestions(clean, 5).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed()
      )
      .subscribe((items) => {
        this.heroSuggestions.set(items);
        this.heroSuggestionsLoading.set(false);
      });
  }

  activeSpotlight(): ApplicationSummary | null {
    const list = this.featuredApps();
    if (!list.length) return null;
    return list[this.spotlightIndex() % list.length];
  }

  ngOnInit(): void {
    forkJoin({
      featured: this.storeApi.getApplications({ collection: 'featured', pageSize: 4 }),
      trending: this.storeApi.getApplications({ collection: 'trending', pageSize: 4 }),
      mostDownloaded: this.storeApi.getApplications({ collection: 'most-downloaded', pageSize: 4 }),
      recent: this.storeApi.getApplications({ collection: 'recent', pageSize: 4 }),
      recommended: this.storeApi.getApplications({ collection: 'recommended', pageSize: 4 }),
      topRated: this.storeApi.getApplications({ collection: 'top-rated', pageSize: 4 }),
      categories: this.storeApi.getPublicCategories(),
    }).subscribe({
      next: (res) => {
        this.featuredApps.set(res.featured.data ?? []);
        this.trendingApps.set(res.trending.data ?? []);
        this.mostDownloadedApps.set(res.mostDownloaded.data ?? []);
        this.recentApps.set(res.recent.data ?? []);
        this.recommendedApps.set(res.recommended.data ?? []);
        this.topRatedApps.set(res.topRated.data ?? []);
        this.categories.set(res.categories.data ?? []);
        this.popularSuggestions = (res.mostDownloaded.data ?? res.featured.data ?? []).slice(0, 5);
        this.heroSuggestions.set(this.popularSuggestions);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Failed to load catalog', 'Check that the API server is running.');
      },
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.heroSuggestionsOpen() && this.heroSearchBox && !this.heroSearchBox.nativeElement.contains(event.target as Node)) {
      this.heroSuggestionsOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.heroSuggestionsOpen.set(false);
  }

  openHeroSuggestions(): void {
    this.heroSuggestionsOpen.set(true);
    if (!this.heroSearchTerm.trim() && this.popularSuggestions.length > 0) {
      this.heroSuggestions.set(this.popularSuggestions);
    } else {
      this.heroSearchInput$.next(this.heroSearchTerm);
    }
  }

  onHeroSearchInput(value: string): void {
    this.heroSuggestionsOpen.set(true);
    this.heroSearchInput$.next(value);
  }

  openSuggestedApp(app: ApplicationSummary): void {
    this.heroSuggestionsOpen.set(false);
    this.router.navigate(['/applications', app.id]);
  }

  navigateToSearch(query: string): void {
    this.heroSuggestionsOpen.set(false);
    this.router.navigate(['/applications'], { queryParams: { search: query } });
  }

  navigateToCategory(cat: CategoryDto): void {
    this.heroSuggestionsOpen.set(false);
    this.router.navigate(['/applications'], { queryParams: { categoryId: cat.id } });
  }

  submitHeroSearch(): void {
    const q = this.heroSearchTerm.trim();
    this.heroSuggestionsOpen.set(false);
    this.router.navigate(['/applications'], { queryParams: q ? { search: q } : {} });
  }

  handleDownload(app: ApplicationSummary): void {
    this.storeApi.recordDownload(app.id).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.storeApi.triggerFileDownload(res.data);
          this.toast.success(`Downloading ${app.name}`, `Version ${res.data.version} started.`);
          // Update local download counters optimistically
          const bump = (list: ApplicationSummary[]) =>
            list.map((a) => (a.id === app.id ? { ...a, totalDownloads: res.data.totalDownloads } : a));
          this.featuredApps.update(bump);
          this.trendingApps.update(bump);
          this.mostDownloadedApps.update(bump);
          this.recentApps.update(bump);
          this.recommendedApps.update(bump);
          this.topRatedApps.update(bump);
        }
      },
      error: () => this.toast.error('Download failed', 'Could not initiate package download.'),
    });
  }
}
