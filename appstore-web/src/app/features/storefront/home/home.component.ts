import { Component, ElementRef, HostListener, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, forkJoin, of, switchMap } from 'rxjs';
import { ApplicationSummary, CategoryDto } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { AmbientParticlesComponent } from '../../../shared/components/ambient-particles.component';
import { AppKineticTrackComponent } from '../../../shared/components/app-kinetic-track.component';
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
    AppKineticTrackComponent,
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
    <!-- 01. SWISS EDITORIAL STAGE HERO + ARTWORK SPOTLIGHT -->
    <section class="relative overflow-hidden swiss-grid-bg pt-8 pb-12 sm:pt-14 sm:pb-18 border-b border-[#D9DADB]/80">
      <app-ambient-particles></app-ambient-particles>

      <div class="page-shell relative z-10">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <!-- Left: Editorial Typography + Search Pill -->
          <div appGsapHero class="lg:col-span-6 min-w-0 w-full flex flex-col justify-between space-y-6 sm:space-y-8">
            <div class="space-y-4 sm:space-y-6">
              <div data-hero-stagger class="inline-flex items-center gap-2.5 px-3.5 py-1 rounded-full border border-[#C5C8C7] bg-white/75 text-[11px] font-mono uppercase tracking-[0.18em] text-[#454849]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#181A1B]"></span>
                <span>SolidBuilds Release Catalog</span>
              </div>

              <h1 data-hero-stagger class="text-4xl sm:text-6xl lg:text-[4.25rem] font-semibold tracking-[-0.045em] leading-[0.96] text-[#181A1B]">
                Essential tools.<br />
                <span class="text-[#454849] font-normal">Verified builds.</span>
              </h1>

              <p data-hero-stagger class="text-sm sm:text-base text-[#454849] max-w-lg leading-relaxed">
                Curated desktop, mobile, and CLI releases for builders — shipped with SHA-256 verification and transparent telemetry.
              </p>
            </div>

            <!-- Search Bar + Live Suggestions -->
            <div data-hero-stagger class="space-y-5">
              <div #heroSearchBox class="relative max-w-xl z-30">
                <form (ngSubmit)="submitHeroSearch()" class="glass-surface-strong p-1.5 rounded-2xl sm:rounded-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shadow-lg">
                  <div class="flex items-center gap-2.5 pl-3.5 pr-2 flex-1">
                    <app-icon name="search" [size]="16" customClass="text-[#454849] shrink-0"></app-icon>
                    <input
                      type="text"
                      [(ngModel)]="heroSearchTerm"
                      name="heroSearch"
                      (focus)="openHeroSuggestions()"
                      (ngModelChange)="onHeroSearchInput($event)"
                      placeholder="Search SolidBuilds apps, categories..."
                      autocomplete="off"
                      class="w-full bg-transparent text-xs sm:text-sm text-[#181A1B] placeholder:text-[#A8AAA7] focus:outline-none py-1.5 sm:py-2"
                    />
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="submit" class="btn-pill-glass !py-2 !px-4 !text-xs flex-1 sm:flex-none">Search</button>
                    <a routerLink="/applications" appMagnetic class="btn-pill-primary !py-2 !px-4 !text-xs flex-1 sm:flex-none">
                      <span>Catalog</span>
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

              <!-- Platform Architecture Strip -->
              <div class="pt-4 border-t border-[#D9DADB] flex flex-wrap items-center gap-x-8 gap-y-2 text-xs">
                <div>
                  <span class="font-mono font-semibold text-[#181A1B] text-base">100%</span>
                  <span class="text-[#454849] ml-1.5">SHA-256 Verified</span>
                </div>
                <div>
                  <span class="font-mono font-semibold text-[#181A1B] text-base">{{ categories().length || 10 }}</span>
                  <span class="text-[#454849] ml-1.5">Categories</span>
                </div>
                <div>
                  <span class="font-mono font-semibold text-[#181A1B] text-base">6</span>
                  <span class="text-[#454849] ml-1.5">Platforms</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Right: Magazine Banner Spotlight Stage -->
          <div class="lg:col-span-6 min-w-0 w-full flex flex-col gap-3" appArcScroll [arcRadius]="12" [arcRotateFactor]="0.01">
            @if (loading()) {
              <app-skeleton-loader variant="card"></app-skeleton-loader>
            } @else if (activeSpotlight(); as spot) {
              <div appCursorSpotlight class="glass-card-dark w-full max-w-full min-w-0 rounded-3xl overflow-hidden flex-1 flex flex-col justify-between shadow-2xl border border-white/15">
                <!-- Artwork Banner Vignette OR Logo Colour Smudge + Gradual Blur -->
                <div class="relative h-48 sm:h-56 w-full overflow-hidden border-b border-white/10 bg-[#121415]">
                  @if (spot.bannerUrl) {
                    <img [src]="spot.bannerUrl" [alt]="spot.name" class="w-full h-full object-cover" />
                  } @else {
                    <img [src]="spot.logoUrl" [alt]="spot.name" class="w-full h-full object-cover logo-smudge-bg" aria-hidden="true" />
                  }
                  <div class="pointer-events-none absolute inset-0 banner-vignette"></div>
                  <div class="pointer-events-none absolute inset-x-0 bottom-0 h-24 gradual-blur-layer bg-gradient-to-t from-[#121415]/95 to-transparent"></div>
                  <div class="absolute top-3.5 left-3.5 right-3.5 sm:top-4 sm:left-4 sm:right-4 z-10 flex items-center justify-between gap-2 min-w-0">
                    <span class="px-2.5 sm:px-3 py-1 rounded-full text-[9.5px] sm:text-[10px] font-mono uppercase tracking-[0.16em] bg-[#181A1B]/75 backdrop-blur-md text-[#F4F4F1] border border-white/20 truncate">
                      Editor's Spotlight
                    </span>
                    <div class="flex items-center gap-1 shrink-0">
                      @for (item of featuredApps(); track item.id; let idx = $index) {
                        <button
                          type="button"
                          (click)="spotlightIndex.set(idx)"
                          class="w-6.5 h-6.5 sm:w-7 sm:h-7 rounded-full text-[11px] font-mono transition-all cursor-pointer border backdrop-blur-md"
                          [class]="spotlightIndex() === idx
                            ? 'btn-solid-light border-[#F4F4F1]'
                            : 'bg-[#181A1B]/60 text-[#D9DADB] border-white/25 hover:border-white/60'"
                        >
                          {{ idx + 1 }}
                        </button>
                      }
                    </div>
                  </div>
                </div>

                <div class="p-4 sm:p-6 space-y-4 min-w-0 w-full">
                  <div class="flex items-center justify-between gap-2.5 sm:gap-4 min-w-0">
                    <div class="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
                      <img [src]="spot.logoUrl" [alt]="spot.name" class="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-[#F4F4F1] p-0.5 object-cover shrink-0 shadow" />
                      <div class="min-w-0 flex-1">
                        <p class="text-[10px] font-mono text-[#A8AAA7] uppercase tracking-wider sm:tracking-widest truncate">{{ spot.categoryName }} · v{{ spot.currentVersion }}</p>
                        <h2 class="text-lg sm:text-2xl font-semibold text-[#F4F4F1] truncate">{{ spot.name }}</h2>
                      </div>
                    </div>
                    <span class="font-mono text-xs text-[#F4F4F1] px-2.5 py-1 rounded-full bg-white/10 border border-white/15 shrink-0">
                      {{ spot.averageRating.toFixed(1) }} &#9733;
                    </span>
                  </div>

                  <p class="text-xs sm:text-sm text-[#D9DADB] leading-relaxed line-clamp-2 break-words">
                    {{ spot.shortDescription }}
                  </p>

                  <div class="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 pt-1">
                    <button type="button" (click)="handleDownload(spot)" class="flex-1 min-w-0 py-2.5 px-4 sm:px-5 rounded-full btn-solid-light text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-2">
                      <app-icon name="download" [size]="14"></app-icon>
                      <span class="truncate">Download Release</span>
                    </button>
                    <a [routerLink]="['/applications', spot.id]" class="py-2.5 px-4 rounded-full border border-white/25 text-xs text-[#F4F4F1] hover:bg-white/10 transition-all shrink-0">
                      Inspect
                    </a>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    </section>

    <!-- INTERACTIVE APP DOCK KINETIC TRACK -->
    <div class="mb-10 sm:mb-14 w-full [overflow-x:clip]">
      <app-kinetic-track [apps]="dockApps()"></app-kinetic-track>
    </div>

    <div class="page-shell space-y-16 sm:space-y-24 pb-12 sm:pb-16">
      <!-- TODAY'S CURATED STORY BENTO (FEATURED) -->
      <section appClipReveal>
        <div class="flex items-end justify-between gap-4 border-t border-[#181A1B]/20 pt-5 mb-6 sm:mb-8">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#454849]">Today &middot; Curated Editorial</span>
            <h2 class="text-2xl sm:text-4xl font-semibold tracking-tight text-[#181A1B] mt-1">Featured Releases</h2>
          </div>
          <a routerLink="/applications" [queryParams]="{ collection: 'featured' }" class="btn-pill-glass !text-xs">
            <span>All Featured</span>
            <app-icon name="arrow-right" [size]="13"></app-icon>
          </a>
        </div>

        <!-- Mobile compact icon strip preserved -->
        <div class="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4">
          @for (app of featuredApps(); track app.id) {
            <div class="shrink-0">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>

        <!-- Desktop: Balanced Apple Today Bento (100% Full Width, Zero Empty Spaces) -->
        @if (featuredApps().length > 0) {
          <div class="hidden md:grid md:grid-cols-12 gap-5">
            @for (app of featuredApps().slice(0, 4); track app.id; let idx = $index) {
              <article
                [routerLink]="['/applications', app.id]"
                (pointerdown)="selectedTransitionAppId.set(app.id)"
                (click)="selectedTransitionAppId.set(app.id)"
                [style.view-transition-name]="selectedTransitionAppId() === app.id ? 'sb-selected-app' : null"
                appCursorSpotlight
                [class]="featuredBentoClass(featuredApps().slice(0, 4).length, idx)"
                class="relative rounded-3xl overflow-hidden border border-[#C5C8C7]/70 flex flex-col justify-end cursor-pointer group shadow-lg bg-[#141517]"
              >
                @if (app.bannerUrl) {
                  <img [src]="app.bannerUrl" [alt]="app.name" class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" loading="lazy" />
                } @else {
                  <img [src]="app.logoUrl" [alt]="app.name" class="absolute inset-0 w-full h-full object-cover logo-smudge-bg" loading="lazy" aria-hidden="true" />
                }
                <div class="pointer-events-none absolute inset-0 banner-vignette"></div>
                <div class="pointer-events-none absolute inset-x-0 bottom-0 h-44 gradual-blur-layer bg-gradient-to-t from-[#121415]/95 via-[#121415]/55 to-transparent"></div>

                <div class="relative z-10 p-6 flex items-end justify-between gap-4">
                  <div class="flex items-center gap-3.5 min-w-0">
                    <img [src]="app.logoUrl" [alt]="app.name" class="w-13 h-13 rounded-2xl bg-[#F4F4F1] p-0.5 object-cover shrink-0 shadow" />
                    <div class="min-w-0">
                      <span class="text-[10px] font-mono uppercase tracking-[0.2em] text-[#C5C8C7] block">{{ app.categoryName }}</span>
                      <h3 class="text-xl font-semibold text-[#F4F4F1] truncate">{{ app.name }}</h3>
                      <p class="text-xs text-[#D9DADB] truncate max-w-md">{{ app.shortDescription }}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); handleDownload(app)"
                    class="py-2 px-4 rounded-full btn-solid-light text-xs font-semibold transition-all cursor-pointer shrink-0"
                  >
                    Get
                  </button>
                </div>
              </article>
            }
          </div>
        }
      </section>

      <!-- TOP CHARTS — APPLE APP STORE RANKED GRID (TRENDING + MOST DOWNLOADED) -->
      <section appGsapScroll>
        <div class="flex items-end justify-between gap-4 border-t border-[#181A1B]/20 pt-5 mb-6 sm:mb-8">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#454849]">Real-Time Rankings</span>
            <h2 class="text-2xl sm:text-4xl font-semibold tracking-tight text-[#181A1B] mt-1">Top Charts</h2>
          </div>
          <a routerLink="/trending" class="btn-pill-glass !text-xs">
            <span>Full Leaderboard</span>
            <app-icon name="arrow-right" [size]="13"></app-icon>
          </a>
        </div>

        <div class="flex md:hidden overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4">
          @for (app of trendingApps(); track app.id) {
            <div class="shrink-0">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>

        <div class="hidden md:grid md:grid-cols-2 gap-6">
          <!-- Column A: Trending -->
          <div class="glass-surface rounded-3xl p-6 space-y-3 min-w-0">
            <div class="flex items-center justify-between pb-2 border-b border-[#D9DADB]/80">
              <h3 class="text-sm font-semibold text-[#181A1B]">Trending Now</h3>
              <a routerLink="/trending" class="text-[11px] font-mono text-[#454849] hover:text-[#181A1B] hover:underline">See all</a>
            </div>
            <div class="divide-y divide-[#D9DADB]/60">
              @for (app of trendingApps().slice(0, 4); track app.id; let idx = $index) {
                <div
                  [routerLink]="['/applications', app.id]"
                  class="py-3 flex items-center justify-between gap-3 hover:bg-white/50 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="w-6 text-center font-mono text-sm font-semibold text-[#181A1B]">{{ idx + 1 }}</span>
                    <img [src]="app.logoUrl" [alt]="app.name" class="w-11 h-11 rounded-2xl object-cover bg-[#E8E9E7] shrink-0" />
                    <div class="min-w-0">
                      <h4 class="text-sm font-semibold text-[#181A1B] truncate">{{ app.name }}</h4>
                      <p class="text-[11px] text-[#454849] truncate">{{ app.categoryName }} · {{ app.averageRating.toFixed(1) }} &#9733;</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); handleDownload(app)"
                    class="btn-pill-glass !py-1.5 !px-3.5 !text-xs shrink-0"
                  >
                    Get
                  </button>
                </div>
              }
            </div>
          </div>

          <!-- Column B: Most Downloaded -->
          <div class="glass-surface rounded-3xl p-6 space-y-3 min-w-0">
            <div class="flex items-center justify-between pb-2 border-b border-[#D9DADB]/80">
              <h3 class="text-sm font-semibold text-[#181A1B]">Most Downloaded</h3>
              <a routerLink="/applications" [queryParams]="{ sortBy: 'downloads' }" class="text-[11px] font-mono text-[#454849] hover:text-[#181A1B] hover:underline">See all</a>
            </div>
            <div class="divide-y divide-[#D9DADB]/60">
              @for (app of mostDownloadedApps().slice(0, 4); track app.id; let idx = $index) {
                <div
                  [routerLink]="['/applications', app.id]"
                  class="py-3 flex items-center justify-between gap-3 hover:bg-white/50 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="w-6 text-center font-mono text-sm font-semibold text-[#181A1B]">{{ idx + 1 }}</span>
                    <img [src]="app.logoUrl" [alt]="app.name" class="w-11 h-11 rounded-2xl object-cover bg-[#E8E9E7] shrink-0" />
                    <div class="min-w-0">
                      <h4 class="text-sm font-semibold text-[#181A1B] truncate">{{ app.name }}</h4>
                      <p class="text-[11px] text-[#454849] truncate">{{ app.totalDownloads | compactNumber }} downloads</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); handleDownload(app)"
                    class="btn-pill-glass !py-1.5 !px-3.5 !text-xs shrink-0"
                  >
                    Get
                  </button>
                </div>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- VISUAL CATEGORIES GALLERY -->
      <section appScrollReveal>
        <div class="flex items-end justify-between gap-4 border-t border-[#181A1B]/20 pt-5 mb-6 sm:mb-8">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#454849]">Browse by Discipline</span>
            <h2 class="text-2xl sm:text-4xl font-semibold tracking-tight text-[#181A1B] mt-1">Categories</h2>
          </div>
          <a routerLink="/categories" class="btn-pill-glass !text-xs">
            <span>All Categories</span>
            <app-icon name="arrow-right" [size]="13"></app-icon>
          </a>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          @for (cat of categories(); track cat.id) {
            <a
              [routerLink]="['/applications']"
              [queryParams]="{ categoryId: cat.id }"
              class="relative rounded-2xl overflow-hidden h-32 sm:h-40 border border-[#C5C8C7]/70 flex flex-col justify-between p-4 group bg-[#181A1B]"
            >
              @if (cat.imageUrl) {
                <img [src]="cat.imageUrl" [alt]="cat.name" class="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 group-hover:opacity-70 transition-all duration-500" loading="lazy" />
              }
              <div class="absolute inset-0 bg-gradient-to-t from-[#121415]/95 via-[#121415]/50 to-[#121415]/25"></div>
              <div class="relative z-10 flex items-center justify-between text-[#F4F4F1]">
                <span class="w-8 h-8 rounded-full bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center">
                  <app-icon [name]="cat.icon" [size]="15"></app-icon>
                </span>
                <span class="text-[10px] font-mono text-[#D9DADB]">{{ cat.applicationCount }} apps</span>
              </div>
              <div class="relative z-10">
                <h3 class="font-semibold text-sm text-[#F4F4F1] truncate">{{ cat.name }}</h3>
              </div>
            </a>
          }
        </div>
      </section>

      <!-- FRESH & RECOMMENDED DISCOVERY SHELF -->
      <section appScrollReveal class="space-y-12">
        <div>
          <div class="flex items-end justify-between gap-4 border-t border-[#181A1B]/20 pt-5 mb-6">
            <div>
              <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#454849]">Editor Picks</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B] mt-1">Recommended Software</h2>
            </div>
            <a routerLink="/applications" [queryParams]="{ collection: 'recommended' }" class="btn-pill-glass !text-xs">View All</a>
          </div>
          <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
            @for (app of recommendedApps(); track app.id) {
              <div class="shrink-0 md:shrink">
                <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
              </div>
            }
          </div>
        </div>

        <div>
          <div class="flex items-end justify-between gap-4 border-t border-[#181A1B]/20 pt-5 mb-6">
            <div>
              <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#454849]">Recent &amp; Highest Rated</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B] mt-1">New &amp; Top Rated</h2>
            </div>
            <a routerLink="/applications" [queryParams]="{ sortBy: 'rating' }" class="btn-pill-glass !text-xs">Explore Directory</a>
          </div>
          <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
            @for (app of topRatedApps(); track app.id) {
              <div class="shrink-0 md:shrink">
                <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- EDITORIAL MANIFESTO -->
      <section appScrollReveal class="glass-card-dark p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div class="space-y-2.5 max-w-2xl relative z-10">
          <span class="text-[10px] font-mono uppercase tracking-[0.2em] text-[#A8AAA7]">SolidBuilds Standard</span>
          <h2 class="text-2xl sm:text-3xl font-semibold text-[#F4F4F1] leading-tight">
            Clean binaries, verified checksums, zero clutter.
          </h2>
          <p class="text-xs sm:text-sm text-[#D9DADB] leading-relaxed">
            Every build distributed here publishes cryptographic hashes, platform requirements, and direct support access.
          </p>
        </div>
        <div class="flex flex-wrap gap-2.5 shrink-0 relative z-10">
          <a routerLink="/about" appMagnetic class="py-2.5 px-5 rounded-full btn-solid-light text-xs font-semibold transition-all">Read More</a>
          <a routerLink="/support" class="py-2.5 px-5 rounded-full border border-white/25 text-xs text-[#F4F4F1] hover:bg-white/10 transition-all">Support Desk</a>
        </div>
      </section>

      <!-- BUY ME A COFFEE (FULL WIDTH ALIGNED) -->
      <section appScrollReveal>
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
  readonly dockApps = computed<ApplicationSummary[]>(() => {
    const map = new Map<number, ApplicationSummary>();
    for (const list of [this.featuredApps(), this.trendingApps(), this.mostDownloadedApps(), this.recentApps()]) {
      for (const item of list) {
        if (!map.has(item.id)) map.set(item.id, item);
      }
    }
    return Array.from(map.values()).slice(0, 12);
  });
  readonly spotlightIndex = signal(0);
  readonly selectedTransitionAppId = signal<number | null>(null);

  featuredBentoClass(total: number, index: number): string {
    if (total === 1) return 'md:col-span-12 h-80';
    if (total === 2) return 'md:col-span-6 h-80';
    if (total === 3) {
      if (index === 0) return 'md:col-span-7 md:row-span-2 min-h-[24rem]';
      return 'md:col-span-5 h-44 sm:h-[11.35rem]';
    }
    return index === 0 || index === 3 ? 'md:col-span-7 h-76' : 'md:col-span-5 h-76';
  }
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
