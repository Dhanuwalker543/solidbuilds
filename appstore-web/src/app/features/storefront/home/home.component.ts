import { Component, ElementRef, HostListener, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, forkJoin, of, switchMap } from 'rxjs';
import { ApplicationSummary, CategoryDto } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { CoffeeWidgetComponent } from '../../../shared/components/coffee-widget.component';
import { GlassAppCardComponent } from '../../../shared/components/glass-app-card.component';
import { SearchSuggestionsComponent } from '../../../shared/components/search-suggestions.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { ArcScrollDirective, CursorSpotlightDirective, GsapHeroDirective, MagneticDirective, ScrollRevealDirective } from '../../../shared/directives/motion.directives';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    AppIconComponent,
    GlassAppCardComponent,
    SearchSuggestionsComponent,
    SkeletonLoaderComponent,
    CoffeeWidgetComponent,
    ScrollRevealDirective,
    ArcScrollDirective,
    GsapHeroDirective,
    MagneticDirective,
    CursorSpotlightDirective,
    CompactNumberPipe,
  ],
  template: `
    <!-- 01. PREMIUM HERO SECTION -->
    <section class="relative overflow-hidden pt-8 pb-14 sm:pt-14 sm:pb-24 md:pt-20 md:pb-32">
      <!-- Animated Circular Metallic Elements -->
      <div class="pointer-events-none absolute -top-20 -right-24 w-[320px] h-[320px] sm:w-[520px] sm:h-[520px] md:w-[700px] md:h-[700px] opacity-80">
        <div class="metallic-ring-thick w-full h-full"></div>
        <div class="metallic-ring absolute inset-10 sm:inset-16"></div>
        <div class="absolute inset-20 sm:inset-32 rounded-full border border-[#C5C8C7]/45"></div>
      </div>
      <div class="pointer-events-none absolute -bottom-24 -left-24 w-[260px] h-[260px] sm:w-[420px] sm:h-[420px] opacity-55">
        <div class="metallic-ring w-full h-full"></div>
      </div>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div class="grid lg:grid-cols-12 gap-8 sm:gap-12 items-center">
          <!-- Asymmetric Editorial Headline & Search -->
          <div appGsapHero class="lg:col-span-7 space-y-6 sm:space-y-8">
            <div data-hero-stagger class="inline-flex items-center gap-3 px-4 py-1.5 rounded-full glass-surface text-xs text-[#454849]">
              <span class="font-mono text-[#181A1B] font-medium">01</span>
              <span class="h-3 w-px bg-[#C5C8C7]"></span>
              <span class="tracking-wide uppercase text-[11px]">Verified Software Marketplace</span>
            </div>

            <div data-hero-stagger class="space-y-4">
              <h1 class="text-4xl sm:text-6xl lg:text-[4.25rem] font-semibold tracking-[-0.035em] leading-[1.03] text-[#181A1B]">
                Discover.<br />
                Explore.<br />
                <span class="text-[#454849]">Experience.</span>
              </h1>
              <p class="text-base sm:text-lg text-[#454849] max-w-xl leading-relaxed font-normal">
                Your destination for discovering exceptional applications.
              </p>
            </div>

            <!-- Hero Search Bar + CTA -->
            <div #heroSearchBox data-hero-stagger class="relative max-w-2xl z-30">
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
                    <span>Explore Applications</span>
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

            <!-- Platform Highlights -->
            <div class="grid grid-cols-3 gap-4 sm:gap-6 max-w-md pt-1 sm:pt-2">
              <div>
                <span class="block font-mono text-xl sm:text-2xl font-semibold text-[#181A1B]">100%</span>
                <span class="text-[11px] sm:text-xs text-[#454849]">SHA-256 Verified</span>
              </div>
              <div>
                <span class="block font-mono text-xl sm:text-2xl font-semibold text-[#181A1B]">{{ categories().length || 10 }}</span>
                <span class="text-[11px] sm:text-xs text-[#454849]">App Categories</span>
              </div>
              <div>
                <span class="block font-mono text-xl sm:text-2xl font-semibold text-[#181A1B]">6</span>
                <span class="text-[11px] sm:text-xs text-[#454849]">Target Platforms</span>
              </div>
            </div>
          </div>

          <!-- Featured Application Showcase (Arc-Scroll Reactive) -->
          <div class="lg:col-span-5" appArcScroll [arcRadius]="18" [arcRotateFactor]="0.02">
            @if (loading()) {
              <app-skeleton-loader variant="card"></app-skeleton-loader>
            } @else if (activeSpotlight(); as spot) {
              <div appCursorSpotlight class="glass-card-dark p-5 sm:p-7 md:p-8 relative overflow-hidden metallic-sheen">
                <div class="flex items-center justify-between gap-3 mb-4 sm:mb-6">
                  <span class="px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-mono uppercase tracking-wider bg-white/10 text-[#D9DADB] border border-white/15">
                    Featured Release
                  </span>
                  <div class="flex items-center gap-1.5">
                    @for (item of featuredApps(); track item.id; let idx = $index) {
                      <button
                        type="button"
                        (click)="spotlightIndex.set(idx)"
                        class="w-6 h-6 sm:w-7 sm:h-7 rounded-full text-[10px] sm:text-[11px] font-mono transition-all cursor-pointer border"
                        [class]="spotlightIndex() === idx
                          ? 'bg-[#F4F4F1] text-[#181A1B] border-[#F4F4F1]'
                          : 'bg-transparent text-[#C5C8C7] border-white/20 hover:border-white/50'"
                      >
                        0{{ idx + 1 }}
                      </button>
                    }
                  </div>
                </div>

                <div class="flex items-center gap-3 sm:gap-4">
                  <img [src]="spot.logoUrl" [alt]="spot.name" class="w-11 h-11 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-[#F4F4F1] p-0.5 object-cover shrink-0" />
                  <div class="min-w-0">
                    <p class="text-[11px] sm:text-xs text-[#A8AAA7] uppercase tracking-wider">{{ spot.categoryName }}</p>
                    <h2 class="text-xl sm:text-2xl font-semibold text-[#F4F4F1] truncate">{{ spot.name }}</h2>
                    <p class="text-xs text-[#C5C8C7]">{{ spot.developerName }}</p>
                  </div>
                </div>

                <p class="mt-5 text-sm text-[#D9DADB] leading-relaxed">
                  {{ spot.shortDescription }}
                </p>

                <div class="mt-6 pt-5 border-t border-white/10 grid grid-cols-3 gap-3 text-xs">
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

                <div class="mt-6 flex items-center gap-3">
                  <button type="button" (click)="handleDownload(spot)" class="flex-1 py-2.5 px-5 rounded-full bg-[#F4F4F1] text-[#181A1B] text-xs font-semibold hover:bg-white transition-all cursor-pointer inline-flex items-center justify-center gap-2">
                    <app-icon name="download" [size]="14"></app-icon>
                    <span>Download Now</span>
                  </button>
                  <a [routerLink]="['/applications', spot.id]" class="py-2.5 px-4 rounded-full border border-white/25 text-xs text-[#F4F4F1] hover:bg-white/10 transition-all">
                    Inspect
                  </a>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    </section>

    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14 sm:space-y-24 pb-12 sm:pb-16">
      <!-- 02. FEATURED APPLICATIONS -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">02</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Featured Spotlight</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Featured Applications</h2>
            </div>
          </div>
          <a routerLink="/applications" [queryParams]="{ collection: 'featured' }" class="btn-pill-glass !text-xs self-start">
            <span>View All Featured</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
          @if (loading()) {
            @for (s of [1,2,3,4]; track s) {
              <div class="md:hidden w-[88px] shrink-0 space-y-2">
                <div class="w-[80px] h-[80px] rounded-[20px] skeleton-pulse"></div>
                <div class="h-3 w-16 rounded skeleton-pulse"></div>
                <div class="h-2.5 w-8 rounded skeleton-pulse"></div>
              </div>
              <div class="hidden md:block"><app-skeleton-loader variant="card"></app-skeleton-loader></div>
            }
          } @else {
            @for (app of featuredApps(); track app.id; let i = $index) {
              <div class="shrink-0 md:shrink" appScrollReveal [revealDelay]="i * 70">
                <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
              </div>
            }
          }
        </div>
      </section>

      <!-- 03. TRENDING APPLICATIONS -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">03</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Velocity &amp; Momentum</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Trending Applications</h2>
            </div>
          </div>
          <a routerLink="/trending" class="btn-pill-glass !text-xs self-start">
            <span>Explore Trending</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
          @for (app of trendingApps(); track app.id; let i = $index) {
            <div class="shrink-0 md:shrink" appScrollReveal [revealDelay]="i * 70">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>
      </section>

      <!-- 04. MOST DOWNLOADED APPLICATIONS -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">04</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Highest Adoption</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Most Downloaded Applications</h2>
            </div>
          </div>
          <a routerLink="/applications" [queryParams]="{ sortBy: 'downloads' }" class="btn-pill-glass !text-xs self-start">
            <span>Full Leaderboard</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
          @for (app of mostDownloadedApps(); track app.id; let i = $index) {
            <div class="shrink-0 md:shrink" appScrollReveal [revealDelay]="i * 70">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>
      </section>

      <!-- 05. RECENTLY PUBLISHED APPLICATIONS -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">05</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Fresh Releases</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Recently Published Applications</h2>
            </div>
          </div>
          <a routerLink="/applications" [queryParams]="{ sortBy: 'release' }" class="btn-pill-glass !text-xs self-start">
            <span>Recent Releases</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
          @for (app of recentApps(); track app.id; let i = $index) {
            <div class="shrink-0 md:shrink" appScrollReveal [revealDelay]="i * 70">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>
      </section>

      <!-- 06. APPLICATION CATEGORIES -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">06</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Browse Categories</span>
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
              class="glass-card p-3.5 sm:p-5 flex flex-col justify-between min-h-[136px] sm:min-h-[164px] group"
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
                <span class="inline-block mt-2 sm:mt-2.5 text-[10px] sm:text-[11px] font-mono text-[#454849]">
                  {{ cat.applicationCount }} apps
                </span>
              </div>
            </a>
          }
        </div>
      </section>

      <!-- 07. RECOMMENDED APPLICATIONS -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">07</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Top Picks</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Recommended Applications</h2>
            </div>
          </div>
          <a routerLink="/applications" [queryParams]="{ collection: 'recommended' }" class="btn-pill-glass !text-xs self-start">
            <span>View Recommendations</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
          @for (app of recommendedApps(); track app.id; let i = $index) {
            <div class="shrink-0 md:shrink" appScrollReveal [revealDelay]="i * 70">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>
      </section>

      <!-- 08. TOP RATED APPLICATIONS -->
      <section appScrollReveal>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div class="flex items-center gap-4">
            <span class="circle-index">08</span>
            <div>
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Community Consensus</span>
              <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Top Rated Applications</h2>
            </div>
          </div>
          <a routerLink="/applications" [queryParams]="{ sortBy: 'rating' }" class="btn-pill-glass !text-xs self-start">
            <span>Top Rated</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
        </div>

        <div class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
          @for (app of topRatedApps(); track app.id; let i = $index) {
            <div class="shrink-0 md:shrink" appScrollReveal [revealDelay]="i * 70">
              <app-glass-card [app]="app" (downloadRequested)="handleDownload($event)"></app-glass-card>
            </div>
          }
        </div>
      </section>

      <!-- 09. ABOUT US EDITORIAL PREVIEW -->
      <section appScrollReveal class="glass-card p-6 sm:p-8 md:p-14 relative overflow-hidden">
        <div class="pointer-events-none absolute -right-24 -top-24 w-96 h-96 opacity-45">
          <div class="metallic-ring w-full h-full"></div>
        </div>
        <div class="grid lg:grid-cols-12 gap-10 items-center relative z-10">
          <div class="lg:col-span-7 space-y-5">
            <div class="flex items-center gap-3">
              <span class="circle-index">09</span>
              <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Philosophy &amp; Craft</span>
            </div>
            <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight text-[#181A1B] leading-tight">
              Software distribution built for speed, clarity, and trust.
            </h2>
            <p class="text-sm sm:text-base text-[#454849] leading-relaxed max-w-2xl">
              SolidBuilds eliminates dark patterns, bundled adware, and cluttered catalogs. Every published release carries verifiable SHA-256 integrity metadata, transparent platform specifications, and authentic user evaluations.
            </p>
            <div class="flex flex-wrap gap-3 pt-2">
              <a routerLink="/about" class="btn-pill-primary">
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
