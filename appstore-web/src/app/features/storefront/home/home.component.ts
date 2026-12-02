import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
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
import { ClipRevealDirective, CursorSpotlightDirective, GsapHeroDirective, GsapScrollDirective, MagneticDirective, ScrollRevealDirective, SpotlightGroupDirective } from '../../../shared/directives/motion.directives';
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
    GsapHeroDirective,
    GsapScrollDirective,
    ClipRevealDirective,
    MagneticDirective,
    CursorSpotlightDirective,
    SpotlightGroupDirective,
    CompactNumberPipe,
  ],
  template: `
    <!-- 01. SWISS EDITORIAL HERO + BENTO CAROUSEL STAGE -->
    <section class="relative overflow-hidden swiss-grid-bg pt-5 pb-9 sm:pt-8 sm:pb-12 border-b border-[#D9DADB]/80">
      <app-ambient-particles></app-ambient-particles>

      <div class="page-shell relative z-10 space-y-6 sm:space-y-8">
        <!-- Compact Top Editorial Masthead + Search Bar -->
        <div appGsapHero class="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-end">
          <div class="lg:col-span-6 min-w-0 space-y-2.5 sm:space-y-3">
            <div data-hero-stagger class="inline-flex items-center gap-2.5 px-3 py-1 rounded-full border border-[#C5C8C7] bg-white/75 text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#454849]">
              <span class="w-1.5 h-1.5 rounded-full bg-[#181A1B]"></span>
              <span>SolidBuilds Release Catalog</span>
            </div>

            <h1 data-hero-stagger class="text-3xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-[-0.045em] leading-[0.98] text-[#181A1B]">
              Essential tools.
              <span class="text-[#454849] font-normal block sm:inline"> Verified builds.</span>
            </h1>

            <p data-hero-stagger class="text-xs sm:text-sm text-[#454849] max-w-xl leading-relaxed">
              Curated desktop, mobile, and CLI releases for builders — shipped with SHA-256 verification and transparent telemetry.
            </p>
          </div>

          <div data-hero-stagger class="lg:col-span-6 min-w-0 space-y-3">
            <div #heroSearchBox class="relative z-30">
              <form (ngSubmit)="submitHeroSearch()" class="glass-surface-strong p-1.5 rounded-2xl sm:rounded-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shadow-lg">
                <div class="flex items-center gap-2.5 pl-3.5 pr-2 flex-1 min-w-0">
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
                <div class="flex items-center gap-1.5 shrink-0">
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

            <div class="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[11px] sm:text-xs">
              <div>
                <span class="font-mono font-semibold text-[#181A1B]">100%</span>
                <span class="text-[#454849] ml-1">SHA-256 Verified</span>
              </div>
              <div>
                <span class="font-mono font-semibold text-[#181A1B]">{{ categories().length || 10 }}</span>
                <span class="text-[#454849] ml-1">Categories</span>
              </div>
              <div>
                <span class="font-mono font-semibold text-[#181A1B]">6</span>
                <span class="text-[#454849] ml-1">Platforms</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Full-Width Microsoft-Store-Style Bento Carousel + Fluent Cursor Glow -->
        @if (loading()) {
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div class="lg:col-span-7 xl:col-span-8">
              <app-skeleton-loader variant="card"></app-skeleton-loader>
            </div>
            <div class="lg:col-span-5 xl:col-span-4 hidden lg:block">
              <app-skeleton-loader variant="card"></app-skeleton-loader>
            </div>
          </div>
        } @else if (activeCarouselSlide(); as slide) {
          <div appSpotlightGroup class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
            <!-- Left Main Bento Carousel (60-66%) -->
            <div class="lg:col-span-7 xl:col-span-8 min-w-0 flex flex-col">
              <div
                class="relative group min-w-0 flex-1"
                (mouseenter)="carouselPaused.set(true)"
                (mouseleave)="carouselPaused.set(false)"
                (touchstart)="onCarouselTouchStart($event)"
                (touchend)="onCarouselTouchEnd($event)"
              >
                <article
                  [routerLink]="['/applications', slide.id]"
                  (pointerdown)="selectedTransitionAppId.set(slide.id)"
                  (click)="selectedTransitionAppId.set(slide.id)"
                  [style.view-transition-name]="selectedTransitionAppId() === slide.id ? 'sb-selected-app' : null"
                  appCursorSpotlight
                  spotlightTone="dark"
                  class="relative w-full h-[300px] sm:h-[360px] lg:h-[420px] min-w-0 rounded-3xl overflow-hidden border border-white/15 bg-[#141619] cursor-pointer shadow-2xl"
                >
                  @if (slide.bannerUrl) {
                    <img
                      [src]="slide.bannerUrl"
                      [alt]="slide.name"
                      class="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                  } @else {
                    <img
                      [src]="slide.logoUrl"
                      [alt]="slide.name"
                      class="absolute inset-0 w-full h-full object-cover logo-smudge-bg"
                      aria-hidden="true"
                    />
                  }

                  <!-- Progressive Left Gradual Blur (Zero Vignette) -->
                  <div class="pointer-events-none absolute inset-y-0 left-0 w-[94%] sm:w-[76%] gradual-blur-left"></div>
                  <div class="pointer-events-none absolute inset-x-0 bottom-0 h-28 sm:hidden gradual-blur-bottom"></div>

                  <!-- Caption Block (Left Zone) -->
                  <div class="relative z-10 h-full p-5 sm:p-8 lg:p-10 flex flex-col justify-between max-w-full sm:max-w-[56%] min-w-0">
                    <div class="flex flex-wrap items-center gap-2 min-w-0">
                      <span class="px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[10px] font-mono uppercase tracking-[0.16em] text-[#F4F4F1] truncate max-w-[200px] sm:max-w-none">
                        {{ slide.categoryName }} &middot; v{{ slide.currentVersion }}
                      </span>
                      <span class="font-mono text-[10.5px] text-[#F4F4F1] px-2 py-0.5 rounded-full bg-white/12 border border-white/15 shrink-0">
                        {{ slide.averageRating.toFixed(1) }} &#9733;
                      </span>
                    </div>

                    <div class="space-y-3 sm:space-y-4 min-w-0">
                      <div class="flex items-center gap-3 sm:gap-3.5 min-w-0">
                        <img [src]="slide.logoUrl" [alt]="slide.name" class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F4F4F1] p-0.5 object-cover shrink-0 shadow-lg" />
                        <div class="min-w-0 flex-1">
                          <h2 class="text-xl sm:text-3xl lg:text-[2.15rem] font-semibold tracking-tight text-white truncate">
                            {{ slide.name }}
                          </h2>
                          <p class="text-[11px] font-mono text-[#D9DADB] truncate">{{ slide.totalDownloads | compactNumber }} downloads</p>
                        </div>
                      </div>

                      <p class="text-xs sm:text-sm text-[#E8E9E7] leading-relaxed line-clamp-2 break-words">
                        {{ slide.shortDescription }}
                      </p>

                      <div class="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5">
                        <button
                          type="button"
                          (click)="$event.stopPropagation(); handleDownload(slide)"
                          class="py-2 px-4 sm:px-5 rounded-full btn-solid-light text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-md"
                        >
                          <app-icon name="download" [size]="13"></app-icon>
                          <span>Get Release</span>
                        </button>
                        <a
                          [routerLink]="['/applications', slide.id]"
                          (click)="$event.stopPropagation()"
                          class="py-2 px-4 rounded-full border border-white/30 bg-white/10 backdrop-blur-sm text-xs font-medium text-[#F4F4F1] hover:bg-white/20 transition-all"
                        >
                          Details
                        </a>
                      </div>
                    </div>
                  </div>
                </article>

                @if (carouselSlides().length > 1) {
                  <!-- Left / Right Carousel Arrows -->
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); prevSlide()"
                    aria-label="Previous spotlight app"
                    class="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-[#181A1B]/70 backdrop-blur-md border border-white/25 text-white inline-flex items-center justify-center opacity-85 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-[#181A1B] transition-all cursor-pointer shadow-lg"
                  >
                    <app-icon name="chevron-left" [size]="15"></app-icon>
                  </button>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); nextSlide()"
                    aria-label="Next spotlight app"
                    class="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-[#181A1B]/70 backdrop-blur-md border border-white/25 text-white inline-flex items-center justify-center opacity-85 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-[#181A1B] transition-all cursor-pointer shadow-lg"
                  >
                    <app-icon name="chevron-right" [size]="15"></app-icon>
                  </button>
                }
              </div>

              @if (carouselSlides().length > 1) {
                <!-- Centered Pill Progress Dots below Carousel -->
                <div class="mt-3 flex items-center justify-center gap-1.5" role="tablist" aria-label="Featured carousel slides">
                  @for (item of carouselSlides(); track item.id; let idx = $index) {
                    <button
                      type="button"
                      (click)="goToSlide(idx)"
                      [attr.aria-label]="'Show ' + item.name"
                      class="h-1.5 rounded-full transition-all duration-300 cursor-pointer"
                      [class]="(activeSlideIndex() % carouselSlides().length) === idx
                        ? 'w-6 bg-[#181A1B]'
                        : 'w-1.5 bg-[#A8AAA7]/60 hover:bg-[#454849]'"
                    ></button>
                  }
                </div>
              }
            </div>

            <!-- Right 3-Card Bento Highlight Stack (Top Wide + 2 Bottom Compact) -->
            @if (sideTopApp(); as topApp) {
              <div class="lg:col-span-5 xl:col-span-4 min-w-0 flex flex-col gap-3.5 sm:gap-4 lg:h-[420px]">
                <!-- Top Wide Bento Tile -->
                <article
                  [routerLink]="['/applications', topApp.id]"
                  (pointerdown)="selectedTransitionAppId.set(topApp.id)"
                  (click)="selectedTransitionAppId.set(topApp.id)"
                  [style.view-transition-name]="selectedTransitionAppId() === topApp.id ? 'sb-selected-app' : null"
                  appCursorSpotlight
                  spotlightTone="dark"
                  class="relative w-full h-[180px] sm:h-[205px] lg:flex-[1.12] min-w-0 rounded-3xl overflow-hidden border border-white/15 bg-[#141619] cursor-pointer group shadow-xl flex flex-col justify-between"
                >
                  @if (topApp.bannerUrl) {
                    <img
                      [src]="topApp.bannerUrl"
                      [alt]="topApp.name"
                      class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  } @else {
                    <img
                      [src]="topApp.logoUrl"
                      [alt]="topApp.name"
                      class="absolute inset-0 w-full h-full object-cover logo-smudge-bg"
                      aria-hidden="true"
                    />
                  }
                  <div class="pointer-events-none absolute inset-y-0 left-0 w-[88%] gradual-blur-left"></div>

                  <div class="relative z-10 p-4 sm:p-5 h-full flex flex-col justify-between max-w-[70%] min-w-0">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <img [src]="topApp.logoUrl" [alt]="topApp.name" class="w-9 h-9 rounded-xl bg-[#F4F4F1] p-0.5 object-cover shrink-0 shadow" />
                      <span class="text-[9.5px] font-mono uppercase tracking-[0.16em] text-[#D9DADB] truncate">{{ topApp.categoryName }}</span>
                    </div>
                    <div class="space-y-2 min-w-0">
                      <h3 class="text-lg sm:text-xl font-semibold text-white truncate">{{ topApp.name }}</h3>
                      <p class="text-[11px] text-[#E8E9E7] line-clamp-2 break-words leading-snug">{{ topApp.shortDescription }}</p>
                      <button
                        type="button"
                        (click)="$event.stopPropagation(); handleDownload(topApp)"
                        class="py-1 px-3.5 rounded-full btn-solid-light text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>Get</span>
                      </button>
                    </div>
                  </div>
                </article>

                <!-- Bottom 2 Compact Bento Tiles -->
                @if (sideBottomApps().length > 0) {
                  <div class="grid grid-cols-2 gap-3 sm:gap-4 h-[156px] sm:h-[175px] lg:flex-[0.88] min-w-0">
                    @for (bApp of sideBottomApps(); track bApp.id) {
                      <article
                        [routerLink]="['/applications', bApp.id]"
                        (pointerdown)="selectedTransitionAppId.set(bApp.id)"
                        (click)="selectedTransitionAppId.set(bApp.id)"
                        [style.view-transition-name]="selectedTransitionAppId() === bApp.id ? 'sb-selected-app' : null"
                        appCursorSpotlight
                        spotlightTone="dark"
                        class="relative w-full h-full min-w-0 rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 bg-[#141619] cursor-pointer group shadow-lg flex flex-col justify-end"
                      >
                        @if (bApp.bannerUrl) {
                          <img
                            [src]="bApp.bannerUrl"
                            [alt]="bApp.name"
                            class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                          />
                        } @else {
                          <img
                            [src]="bApp.logoUrl"
                            [alt]="bApp.name"
                            class="absolute inset-0 w-full h-full object-cover logo-smudge-bg"
                            aria-hidden="true"
                          />
                        }
                        <div class="pointer-events-none absolute inset-x-0 bottom-0 h-[74%] gradual-blur-bottom"></div>

                        <div class="relative z-10 p-3 sm:p-4 flex items-center gap-2 min-w-0">
                          <img [src]="bApp.logoUrl" [alt]="bApp.name" class="w-8 h-8 rounded-lg bg-[#F4F4F1] p-0.5 object-cover shrink-0 shadow" />
                          <div class="min-w-0 flex-1">
                            <span class="text-[9px] font-mono uppercase tracking-wider text-[#C5C8C7] block truncate">{{ bApp.categoryName }}</span>
                            <h4 class="text-xs sm:text-sm font-semibold text-white truncate">{{ bApp.name }}</h4>
                          </div>
                        </div>
                      </article>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }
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
          <div appSpotlightGroup class="hidden md:grid md:grid-cols-12 gap-5">
            @for (app of featuredApps().slice(0, 4); track app.id; let idx = $index) {
              <article
                [routerLink]="['/applications', app.id]"
                (pointerdown)="selectedTransitionAppId.set(app.id)"
                (click)="selectedTransitionAppId.set(app.id)"
                [style.view-transition-name]="selectedTransitionAppId() === app.id ? 'sb-selected-app' : null"
                appCursorSpotlight
                spotlightTone="dark"
                [class]="featuredBentoClass(featuredApps().slice(0, 4).length, idx)"
                class="relative rounded-3xl overflow-hidden border border-[#C5C8C7]/70 flex flex-col justify-end cursor-pointer group shadow-lg bg-[#141517]"
              >
                @if (app.bannerUrl) {
                  <img [src]="app.bannerUrl" [alt]="app.name" class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" loading="lazy" />
                } @else {
                  <img [src]="app.logoUrl" [alt]="app.name" class="absolute inset-0 w-full h-full object-cover logo-smudge-bg" loading="lazy" aria-hidden="true" />
                }
                <div class="pointer-events-none absolute inset-x-0 bottom-0 h-44 gradual-blur-bottom"></div>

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

      <!-- CATEGORIES SHOWCASE — SLIDING APP ROWS WITH CURSOR GLOW & VIEW ALL -->
      <section appScrollReveal class="space-y-8 sm:space-y-10">
        <div class="flex items-end justify-between gap-4 border-t border-[#181A1B]/20 pt-5">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#454849]">Browse by Discipline</span>
            <h2 class="text-2xl sm:text-4xl font-semibold tracking-tight text-[#181A1B] mt-1">Categories</h2>
          </div>
          <a routerLink="/categories" class="btn-pill-glass !text-xs shrink-0">
            <span>All Categories</span>
            <app-icon name="arrow-right" [size]="13"></app-icon>
          </a>
        </div>

        <div class="space-y-8">
          @for (shelf of categoryShelves(); track shelf.category.id) {
            <div class="space-y-3.5 min-w-0">
              <!-- Shelf Header + Slide Controls -->
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-8 h-8 rounded-xl bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B] shrink-0">
                    <app-icon [name]="shelf.category.icon" [size]="15"></app-icon>
                  </span>
                  <div class="min-w-0">
                    <h3 class="text-base sm:text-xl font-semibold tracking-tight text-[#181A1B] truncate">
                      {{ shelf.category.name }}
                    </h3>
                  </div>
                  <span class="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#E8E9E7]/80 text-[#454849] border border-[#C5C8C7]/60 shrink-0">
                    {{ shelf.apps.length }} apps
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    (click)="slideCategoryTrack(catTrack, -1)"
                    [attr.aria-label]="'Slide ' + shelf.category.name + ' left'"
                    class="hidden sm:inline-flex w-7 h-7 rounded-full glass-surface items-center justify-center text-[#181A1B] hover:scale-105 transition-transform cursor-pointer"
                  >
                    <app-icon name="chevron-left" [size]="14"></app-icon>
                  </button>
                  <button
                    type="button"
                    (click)="slideCategoryTrack(catTrack, 1)"
                    [attr.aria-label]="'Slide ' + shelf.category.name + ' right'"
                    class="hidden sm:inline-flex w-7 h-7 rounded-full glass-surface items-center justify-center text-[#181A1B] hover:scale-105 transition-transform cursor-pointer"
                  >
                    <app-icon name="chevron-right" [size]="14"></app-icon>
                  </button>
                  <a
                    routerLink="/applications"
                    [queryParams]="{ categoryId: shelf.category.id }"
                    class="text-[11px] font-mono text-[#454849] hover:text-[#181A1B] hover:underline ml-1"
                  >
                    View all &rarr;
                  </a>
                </div>
              </div>

              <!-- Sliding App Cards Track with Fluent Cursor Glow + Trailing View All -->
              <div
                #catTrack
                appSpotlightGroup
                class="flex overflow-x-auto scroll-smooth snap-x snap-mandatory gap-3.5 sm:gap-4 pb-2 pt-1 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0"
              >
                @for (app of shelf.apps; track app.id; let idx = $index) {
                  <article
                    [routerLink]="['/applications', app.id]"
                    (pointerdown)="selectedTransitionAppId.set(app.id)"
                    (click)="selectedTransitionAppId.set(app.id)"
                    [style.view-transition-name]="selectedTransitionAppId() === app.id ? 'sb-selected-app' : null"
                    [style.--slide-idx]="idx"
                    appCursorSpotlight
                    spotlightTone="dark"
                    class="category-slide-card relative w-[240px] sm:w-[276px] h-[168px] sm:h-[184px] shrink-0 snap-start rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 bg-[#141619] cursor-pointer group shadow-lg flex flex-col justify-between"
                  >
                    @if (app.bannerUrl) {
                      <img
                        [src]="app.bannerUrl"
                        [alt]="app.name"
                        class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                        loading="lazy"
                      />
                    } @else {
                      <img
                        [src]="app.logoUrl"
                        [alt]="app.name"
                        class="absolute inset-0 w-full h-full object-cover logo-smudge-bg"
                        loading="lazy"
                        aria-hidden="true"
                      />
                    }
                    <div class="pointer-events-none absolute inset-x-0 bottom-0 h-[76%] gradual-blur-bottom"></div>

                    <div class="relative z-10 p-3 flex justify-end">
                      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#181A1B]/70 backdrop-blur-md text-[10px] font-mono text-[#F4F4F1] border border-white/15">
                        <app-icon name="star" [size]="9" [filled]="true"></app-icon>
                        {{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}
                      </span>
                    </div>

                    <div class="relative z-10 p-3.5 sm:p-4 flex items-end justify-between gap-2.5 min-w-0">
                      <div class="flex items-center gap-2.5 min-w-0 flex-1">
                        <img [src]="app.logoUrl" [alt]="app.name" class="w-10 h-10 rounded-xl bg-[#F4F4F1] p-0.5 object-cover shrink-0 shadow" />
                        <div class="min-w-0 flex-1">
                          <h4 class="text-sm font-semibold text-white truncate">{{ app.name }}</h4>
                          <p class="text-[11px] text-[#D9DADB] truncate">{{ app.shortDescription }}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        (click)="$event.stopPropagation(); handleDownload(app)"
                        class="py-1.5 px-3 rounded-full btn-solid-light text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Get
                      </button>
                    </div>
                  </article>
                }

                <!-- Trailing Per-Category View All Card -->
                <a
                  routerLink="/applications"
                  [queryParams]="{ categoryId: shelf.category.id }"
                  appCursorSpotlight
                  [style.--slide-idx]="shelf.apps.length"
                  class="category-slide-card glass-surface relative w-[148px] sm:w-[172px] h-[168px] sm:h-[184px] shrink-0 snap-start rounded-2xl sm:rounded-3xl p-4 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer group border border-[#C5C8C7]/75"
                >
                  <span class="w-10 h-10 rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
                    <app-icon name="arrow-right" [size]="16"></app-icon>
                  </span>
                  <div class="min-w-0 w-full">
                    <span class="block text-xs font-semibold text-[#181A1B]">View All</span>
                    <span class="block text-[10.5px] font-mono text-[#454849] truncate mt-0.5">{{ shelf.category.name }}</span>
                  </div>
                </a>
              </div>
            </div>
          }
        </div>

        <!-- Final View All CTA after all Categories -->
        <div class="pt-2 flex justify-center sm:justify-end">
          <a routerLink="/applications" appMagnetic class="btn-pill-primary !py-2.5 !px-6 !text-xs">
            <span>View All Applications</span>
            <app-icon name="arrow-right" [size]="14"></app-icon>
          </a>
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
          <div appSpotlightGroup class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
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
          <div appSpotlightGroup class="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-6 md:overflow-visible">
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
export class HomeComponent implements OnInit, OnDestroy {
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
  readonly catalogApps = signal<ApplicationSummary[]>([]);
  readonly categories = signal<CategoryDto[]>([]);
  readonly categoryShelves = computed<{ category: CategoryDto; apps: ApplicationSummary[] }[]>(() => {
    const grouped = new Map<number, ApplicationSummary[]>();
    for (const app of this.catalogApps()) {
      const bucket = grouped.get(app.categoryId) ?? [];
      bucket.push(app);
      grouped.set(app.categoryId, bucket);
    }
    return this.categories()
      .map((cat) => ({ category: cat, apps: grouped.get(cat.id) ?? [] }))
      .filter((shelf) => shelf.apps.length > 0);
  });
  readonly dockApps = computed<ApplicationSummary[]>(() => {
    const map = new Map<number, ApplicationSummary>();
    for (const list of [this.featuredApps(), this.trendingApps(), this.mostDownloadedApps(), this.recentApps()]) {
      for (const item of list) {
        if (!map.has(item.id)) map.set(item.id, item);
      }
    }
    return Array.from(map.values()).slice(0, 12);
  });
  readonly carouselPool = computed<ApplicationSummary[]>(() => {
    const map = new Map<number, ApplicationSummary>();
    for (const list of [this.featuredApps(), this.trendingApps(), this.mostDownloadedApps(), this.recommendedApps()]) {
      for (const item of list) {
        if (!map.has(item.id)) map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  });
  readonly carouselSlides = computed<ApplicationSummary[]>(() => this.carouselPool().slice(0, 5));
  readonly activeSlideIndex = signal(0);
  readonly carouselPaused = signal(false);
  readonly activeCarouselSlide = computed<ApplicationSummary | null>(() => {
    const slides = this.carouselSlides();
    if (!slides.length) return null;
    return slides[this.activeSlideIndex() % slides.length];
  });
  readonly sideTopApp = computed<ApplicationSummary | null>(() => {
    const pool = this.carouselPool();
    if (pool.length <= 1) return null;
    const picked = pool.find((a) => !this.carouselSlides().slice(0, 1).some((s) => s.id === a.id));
    return picked ?? pool[1] ?? null;
  });
  readonly sideBottomApps = computed<ApplicationSummary[]>(() => {
    const pool = this.carouselPool();
    const top = this.sideTopApp();
    const leadId = this.carouselSlides()[0]?.id;
    return pool.filter((a) => a.id !== top?.id && a.id !== leadId).slice(0, 2);
  });
  readonly selectedTransitionAppId = signal<number | null>(null);
  private carouselTimer?: ReturnType<typeof setInterval>;
  private touchStartX = 0;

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

  ngOnInit(): void {
    forkJoin({
      featured: this.storeApi.getApplications({ collection: 'featured', pageSize: 4 }),
      trending: this.storeApi.getApplications({ collection: 'trending', pageSize: 4 }),
      mostDownloaded: this.storeApi.getApplications({ collection: 'most-downloaded', pageSize: 4 }),
      recent: this.storeApi.getApplications({ collection: 'recent', pageSize: 4 }),
      recommended: this.storeApi.getApplications({ collection: 'recommended', pageSize: 4 }),
      topRated: this.storeApi.getApplications({ collection: 'top-rated', pageSize: 4 }),
      catalog: this.storeApi.getApplications({ page: 1, pageSize: 60, sortBy: 'downloads', sortOrder: 'desc' }),
      categories: this.storeApi.getPublicCategories(),
    }).subscribe({
      next: (res) => {
        this.featuredApps.set(res.featured.data ?? []);
        this.trendingApps.set(res.trending.data ?? []);
        this.mostDownloadedApps.set(res.mostDownloaded.data ?? []);
        this.recentApps.set(res.recent.data ?? []);
        this.recommendedApps.set(res.recommended.data ?? []);
        this.topRatedApps.set(res.topRated.data ?? []);
        this.catalogApps.set(res.catalog.data ?? []);
        this.categories.set(res.categories.data ?? []);
        this.popularSuggestions = (res.mostDownloaded.data ?? res.featured.data ?? []).slice(0, 5);
        this.heroSuggestions.set(this.popularSuggestions);
        this.loading.set(false);
        this.startCarouselAutoplay();
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Failed to load catalog', 'Check that the API server is running.');
      },
    });
  }

  ngOnDestroy(): void {
    if (this.carouselTimer) clearInterval(this.carouselTimer);
  }

  private startCarouselAutoplay(): void {
    if (this.carouselTimer) clearInterval(this.carouselTimer);
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    this.carouselTimer = setInterval(() => {
      const len = this.carouselSlides().length;
      if (len > 1 && !this.carouselPaused()) {
        this.activeSlideIndex.update((i) => (i + 1) % len);
      }
    }, 5500);
  }

  nextSlide(): void {
    const len = this.carouselSlides().length;
    if (len < 2) return;
    this.activeSlideIndex.update((i) => (i + 1) % len);
    this.startCarouselAutoplay();
  }

  prevSlide(): void {
    const len = this.carouselSlides().length;
    if (len < 2) return;
    this.activeSlideIndex.update((i) => (i - 1 + len) % len);
    this.startCarouselAutoplay();
  }

  goToSlide(idx: number): void {
    this.activeSlideIndex.set(idx);
    this.startCarouselAutoplay();
  }

  onCarouselTouchStart(e: TouchEvent): void {
    this.touchStartX = e.changedTouches[0]?.clientX ?? 0;
  }

  onCarouselTouchEnd(e: TouchEvent): void {
    const endX = e.changedTouches[0]?.clientX ?? 0;
    const dx = endX - this.touchStartX;
    if (Math.abs(dx) > 42) {
      if (dx < 0) this.nextSlide();
      else this.prevSlide();
    }
  }

  slideCategoryTrack(container: HTMLElement, direction: -1 | 1): void {
    const distance = Math.max(240, Math.round(container.clientWidth * 0.72));
    container.scrollBy({ left: direction * distance, behavior: 'smooth' });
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
          this.catalogApps.update(bump);
        }
      },
      error: () => this.toast.error('Download failed', 'Could not initiate package download.'),
    });
  }
}
