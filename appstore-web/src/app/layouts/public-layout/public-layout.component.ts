import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, filter, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ApplicationSummary, CategoryDto } from '../../core/models/api.models';
import { StoreApiService } from '../../core/services/store-api.service';
import { ThemeService } from '../../core/services/theme.service';
import { AppIconComponent } from '../../shared/components/app-icon.component';
import { SearchSuggestionsComponent } from '../../shared/components/search-suggestions.component';

@Component({
  selector: 'app-public-layout',
  standalone: true,
  imports: [FormsModule, RouterOutlet, RouterLink, RouterLinkActive, AppIconComponent, SearchSuggestionsComponent],
  template: `
    <div class="min-h-screen flex flex-col ambient-field text-[#252728]">
      <!-- 4-sided viewport bezel matching Notch frame (mobile + desktop) -->
      <div class="viewport-bezel" aria-hidden="true"></div>

      <!-- Centered Apple-Style Notch Navbar (Desktop + Mobile/Tablet) -->
      <header class="sticky top-0 z-45 pointer-events-none notch-header">
        <!-- Top frame bar synced with Notch -->
        <div class="h-[5px] lg:h-[7px] w-full pointer-events-none" style="background-color: var(--notch-bg);"></div>

        <!-- Centered Desktop Notch -->
        <div class="hidden lg:flex justify-center px-4 pointer-events-none">
          <div class="notch-bar pointer-events-auto px-5 py-2 flex items-center gap-5">
            <!-- Brand -->
            <a routerLink="/" class="flex items-center gap-2 shrink-0 group">
              <span
                class="w-6 h-6 rounded-lg flex items-center justify-center font-mono text-[10px] font-semibold"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
              >
                SB
              </span>
              <span class="text-xs font-semibold tracking-tight" style="color: var(--notch-fg);">SolidBuilds</span>
            </a>

            <span class="h-3.5 w-px" style="background-color: var(--notch-divider);"></span>

            <!-- Nav Links inside Notch -->
            <nav class="flex items-center gap-1" aria-label="Public navigation">
              @for (item of navItems; track item.path) {
                <a
                  [routerLink]="item.path"
                  routerLinkActive="notch-link-active"
                  [routerLinkActiveOptions]="{ exact: item.exact }"
                  class="px-2.5 py-1 rounded-full text-[11px] font-medium opacity-70 hover:opacity-100 transition-all"
                  style="color: var(--notch-fg);"
                >
                  {{ item.label }}
                </a>
              }
            </nav>

            <span class="h-3.5 w-px" style="background-color: var(--notch-divider);"></span>

            <!-- Theme + Dial + Auth inside Notch -->
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="theme.toggle()"
                class="w-7 h-7 rounded-full inline-flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
                [title]="theme.mode() === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'"
                aria-label="Toggle color theme"
              >
                <app-icon [name]="theme.mode() === 'light' ? 'moon' : 'sun'" [size]="13"></app-icon>
              </button>

              <button
                type="button"
                (click)="radialMenuOpen.set(!radialMenuOpen())"
                class="w-7 h-7 rounded-full inline-flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
                title="Orbital Navigation Dial"
                aria-label="Toggle circular navigation dial"
              >
                <app-icon name="compass" [size]="13"></app-icon>
              </button>

              @if (auth.isUserAuthenticated()) {
                <a
                  routerLink="/profile"
                  class="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] font-medium opacity-90 hover:opacity-100 transition-opacity"
                  style="background-color: var(--notch-chip); color: var(--notch-fg);"
                >
                  @if (auth.currentUser()?.profilePictureUrl) {
                    <img [src]="auth.currentUser()!.profilePictureUrl" alt="Avatar" class="w-5 h-5 rounded-full object-cover" />
                  } @else {
                    <span
                      class="w-5 h-5 rounded-full text-[9px] flex items-center justify-center font-semibold"
                      style="background-color: var(--notch-fg); color: var(--notch-bg);"
                    >
                      {{ auth.currentUser()?.fullName?.charAt(0) }}
                    </span>
                  }
                  <span class="max-w-[90px] truncate">{{ auth.currentUser()?.fullName }}</span>
                </a>
                <button
                  type="button"
                  (click)="auth.logoutUser()"
                  class="text-[11px] opacity-70 hover:opacity-100 transition-opacity cursor-pointer pl-1"
                  style="color: var(--notch-fg);"
                >
                  Sign out
                </button>
              } @else {
                <a
                  routerLink="/login"
                  class="px-2.5 py-1 rounded-full text-[11px] font-medium opacity-75 hover:opacity-100 transition-opacity"
                  style="color: var(--notch-fg);"
                >
                  Login
                </a>
                <a
                  routerLink="/register"
                  class="px-3 py-1 rounded-full text-[11px] font-semibold hover:opacity-90 transition-opacity"
                  style="background-color: var(--notch-fg); color: var(--notch-bg);"
                >
                  Register
                </a>
              }
            </div>
          </div>
        </div>

        <!-- Mobile / Tablet Centered Notch (< lg) -->
        <div class="lg:hidden flex justify-center px-5 pointer-events-none">
          <div class="notch-bar pointer-events-auto px-3.5 py-1.5 flex items-center gap-3 max-w-[calc(100vw-44px)]">
            <a routerLink="/" class="flex items-center gap-2 shrink-0">
              <span
                class="w-6 h-6 rounded-lg flex items-center justify-center font-mono text-[10px] font-semibold"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
              >
                SB
              </span>
              <span class="text-xs font-semibold tracking-tight whitespace-nowrap" style="color: var(--notch-fg);">
                SolidBuilds
              </span>
            </a>

            <span class="h-3.5 w-px shrink-0" style="background-color: var(--notch-divider);"></span>

            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                (click)="theme.toggle()"
                class="w-7 h-7 rounded-full inline-flex items-center justify-center opacity-85 hover:opacity-100 transition-opacity cursor-pointer"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
                [title]="theme.mode() === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'"
                aria-label="Toggle color theme"
              >
                <app-icon [name]="theme.mode() === 'light' ? 'moon' : 'sun'" [size]="13"></app-icon>
              </button>

              <button
                type="button"
                (click)="radialMenuOpen.set(!radialMenuOpen())"
                class="hidden sm:inline-flex w-7 h-7 rounded-full items-center justify-center opacity-85 hover:opacity-100 transition-opacity cursor-pointer"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
                title="Orbital Navigation Dial"
                aria-label="Toggle circular navigation dial"
              >
                <app-icon name="compass" [size]="13"></app-icon>
              </button>

              @if (auth.isUserAuthenticated()) {
                <a
                  routerLink="/profile"
                  class="inline-flex items-center justify-center rounded-full p-0.5 opacity-90 hover:opacity-100 transition-opacity"
                  style="background-color: var(--notch-chip); color: var(--notch-fg);"
                  aria-label="User profile"
                >
                  @if (auth.currentUser()?.profilePictureUrl) {
                    <img [src]="auth.currentUser()!.profilePictureUrl" alt="Avatar" class="w-6 h-6 rounded-full object-cover" />
                  } @else {
                    <span
                      class="w-6 h-6 rounded-full text-[9px] flex items-center justify-center font-semibold"
                      style="background-color: var(--notch-fg); color: var(--notch-bg);"
                    >
                      {{ auth.currentUser()?.fullName?.charAt(0) }}
                    </span>
                  }
                </a>
              }

              <button
                type="button"
                (click)="mobileOpen.set(!mobileOpen())"
                class="w-7 h-7 rounded-full inline-flex items-center justify-center opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
                style="background-color: var(--notch-chip); color: var(--notch-fg);"
                aria-label="Toggle menu"
              >
                <app-icon [name]="mobileOpen() ? 'x' : 'menu'" [size]="14"></app-icon>
              </button>
            </div>
          </div>
        </div>

        <!-- Mobile Menu Drawer -->
        @if (mobileOpen()) {
          <div class="lg:hidden pointer-events-auto mt-2.5 mx-4 sm:max-w-md sm:mx-auto glass-surface-strong rounded-3xl p-4 space-y-1.5 shadow-2xl">
            @for (item of navItems; track item.path) {
              <a
                [routerLink]="item.path"
                (click)="mobileOpen.set(false)"
                routerLinkActive="bg-[#181A1B] text-[#F4F4F1]"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                class="block px-4 py-2.5 rounded-2xl text-sm font-medium text-[#252728]"
              >
                {{ item.label }}
              </a>
            }
            <div class="pt-3 mt-2 border-t border-[#D9DADB] flex gap-2">
              @if (auth.isUserAuthenticated()) {
                <a routerLink="/profile" (click)="mobileOpen.set(false)" class="btn-pill-primary flex-1 !text-xs">Profile</a>
                <button type="button" (click)="auth.logoutUser(); mobileOpen.set(false)" class="btn-pill-glass flex-1 !text-xs">Sign out</button>
              } @else {
                <a routerLink="/login" (click)="mobileOpen.set(false)" class="btn-pill-glass flex-1 !text-xs">Login</a>
                <a routerLink="/register" (click)="mobileOpen.set(false)" class="btn-pill-primary flex-1 !text-xs">Register</a>
              }
            </div>
          </div>
        }
      </header>

      <!-- Radial Circular Navigation Overlay -->
      @if (radialMenuOpen()) {
        <div
          class="fixed inset-0 z-50 bg-[#181A1B]/30 backdrop-blur-md flex items-center justify-center p-4"
          (click)="radialMenuOpen.set(false)"
        >
          <div
            class="relative w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] rounded-full glass-surface-strong flex items-center justify-center shadow-2xl"
            (click)="$event.stopPropagation()"
          >
            <!-- Concentric metallic rings -->
            <div class="metallic-ring absolute inset-5"></div>
            <div class="absolute inset-16 rounded-full border border-[#C5C8C7]/60 pointer-events-none"></div>

            <!-- Center Hub -->
            <button
              type="button"
              (click)="radialMenuOpen.set(false)"
              class="w-24 h-24 rounded-full bg-[#181A1B] text-[#F4F4F1] flex flex-col items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer z-10"
            >
              <app-icon name="x" [size]="18"></app-icon>
              <span class="text-[10px] uppercase tracking-widest mt-1 text-[#C5C8C7]">Close</span>
            </button>

            <!-- Radial Orbital Items -->
            @for (item of radialItems; track item.path; let i = $index) {
              <a
                [routerLink]="item.path"
                (click)="radialMenuOpen.set(false)"
                [style.transform]="getRadialTransform(i, radialItems.length)"
                class="absolute px-4 py-2 rounded-full glass-surface hover:bg-[#181A1B] hover:text-[#F4F4F1] text-xs font-medium transition-all duration-300 shadow-md flex items-center gap-2 whitespace-nowrap"
              >
                <span class="font-mono text-[10px] opacity-60">0{{ i + 1 }}</span>
                <span>{{ item.label }}</span>
              </a>
            }
          </div>
        </div>
      }

      <!-- Main Route View -->
      <main class="flex-1">
        <router-outlet></router-outlet>
      </main>

      <!-- Architectural Footer (Full Width) -->
      <footer class="mt-14 sm:mt-20 border-t border-[#D9DADB] bg-[#E8E9E7]/60 backdrop-blur-md">
        <div class="page-shell pt-10 pb-24 md:py-14">
          <div class="grid md:grid-cols-12 gap-8 sm:gap-10 items-start">
            <div class="md:col-span-5 space-y-4">
              <div class="flex items-center gap-3">
                <span class="circle-index">SB</span>
                <div>
                  <h4 class="text-base font-semibold text-[#181A1B]">SolidBuilds</h4>
                  <p class="text-xs text-[#454849]">Curated Software &amp; Verified Releases</p>
                </div>
              </div>
              <p class="text-sm text-[#454849] max-w-sm leading-relaxed">
                Fast discovery for desktop, mobile, and utility software. Verified checksums, transparent telemetry, and clean releases.
              </p>
            </div>

            <div class="md:col-span-2 space-y-2.5">
              <h5 class="text-xs uppercase tracking-widest text-[#454849] font-semibold">Marketplace</h5>
              <ul class="space-y-2 text-sm text-[#252728]">
                <li><a routerLink="/" class="hover:underline">Home</a></li>
                <li><a routerLink="/applications" class="hover:underline">Applications</a></li>
                <li><a routerLink="/categories" class="hover:underline">Categories</a></li>
                <li><a routerLink="/trending" class="hover:underline">Trending</a></li>
              </ul>
            </div>

            <div class="md:col-span-2 space-y-2.5">
              <h5 class="text-xs uppercase tracking-widest text-[#454849] font-semibold">Platform</h5>
              <ul class="space-y-2 text-sm text-[#252728]">
                <li><a routerLink="/about" class="hover:underline">About Us</a></li>
                <li><a routerLink="/support" class="hover:underline">Support Desk</a></li>
                <li><a routerLink="/login" class="hover:underline">Member Login</a></li>
                <li><a routerLink="/register" class="hover:underline">Create Account</a></li>
              </ul>
            </div>

            <div class="md:col-span-3 space-y-2.5">
              <h5 class="text-xs uppercase tracking-widest text-[#454849] font-semibold">Contact &amp; Operations</h5>
              <p class="text-xs text-[#454849] leading-relaxed">
                Direct inquiries &amp; publisher verification:
                <a href="mailto:dhanusubramanir@gmail.com" class="block font-mono text-[#181A1B] hover:underline mt-0.5 break-all">
                  dhanusubramanir&#64;gmail.com
                </a>
              </p>
            </div>
          </div>

          <div class="mt-10 sm:mt-12 pt-6 border-t border-[#C5C8C7]/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#454849] text-center sm:text-left">
            <span>&copy; 2026 SolidBuilds · <a href="mailto:dhanusubramanir@gmail.com" class="hover:underline">dhanusubramanir&#64;gmail.com</a></span>
            <span class="font-mono text-[11px]">SOLIDBUILDS · VERIFIED RELEASES</span>
          </div>
        </div>
      </footer>
      <!-- Mobile Bottom Scroll-to-Hide 5-Slot Glass Pill Bar (Top 4 Categories + Search) -->
      @if (topCategories().length > 0 && !mobileOpen() && !radialMenuOpen()) {
        <div
          class="md:hidden fixed bottom-3.5 inset-x-3.5 z-40 transition-all duration-300 ease-out space-y-2"
          [class]="bottomNavHidden() ? 'translate-y-24 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'"
        >
          @if (mobileSearchOpen()) {
            <div class="relative">
              <app-search-suggestions
                placement="up"
                [open]="true"
                [query]="mobileSearchTerm"
                [suggestions]="mobileSuggestions()"
                [quickCategories]="topCategories()"
                [loading]="mobileSuggestionsLoading()"
                (selectApp)="openMobileSuggestedApp($event)"
                (selectQuery)="submitMobileSearch($event)"
                (selectCategory)="openMobileSuggestedCategory($event)"
              ></app-search-suggestions>
              <form
                (ngSubmit)="submitMobileSearch()"
                class="glass-nav-pill px-3 py-1.5 flex items-center gap-2 shadow-xl"
              >
                <app-icon name="search" [size]="15" customClass="text-[#454849] shrink-0 ml-1"></app-icon>
                <input
                  type="text"
                  [(ngModel)]="mobileSearchTerm"
                  (ngModelChange)="onMobileSearchInput($event)"
                  name="mobileSearch"
                  placeholder="Search SolidBuilds apps..."
                  autocomplete="off"
                  autofocus
                  class="flex-1 bg-transparent text-xs text-[#181A1B] placeholder:text-[#A8AAA7] focus:outline-none py-1"
                />
                <button type="submit" class="btn-pill-primary !py-1 !px-3 !text-[11px]">Go</button>
                <button
                  type="button"
                  (click)="mobileSearchOpen.set(false)"
                  class="w-7 h-7 rounded-full flex items-center justify-center text-[#454849]"
                  aria-label="Close search"
                >
                  <app-icon name="x" [size]="14"></app-icon>
                </button>
              </form>
            </div>
          }

          <nav aria-label="Mobile categories bar" class="glass-nav-pill px-1.5 py-1.5 grid grid-cols-5 items-center gap-0.5">
            @for (cat of topCategories(); track cat.id) {
              <a
                routerLink="/applications"
                [queryParams]="{ categoryId: cat.id }"
                (click)="mobileSearchOpen.set(false)"
                class="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full transition-all min-w-0"
                [class]="activeCategoryId() === cat.id
                  ? 'bg-[#181A1B] text-[#F4F4F1] shadow-sm'
                  : 'text-[#454849] hover:text-[#181A1B]'"
              >
                <app-icon [name]="cat.icon" [size]="17"></app-icon>
                <span class="text-[10px] font-medium leading-tight truncate w-full text-center">
                  {{ shortCategoryLabel(cat.name) }}
                </span>
              </a>
            }
            <button
              type="button"
              (click)="mobileSearchOpen.set(!mobileSearchOpen())"
              class="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full transition-all min-w-0 cursor-pointer"
              [class]="mobileSearchOpen()
                ? 'bg-[#181A1B] text-[#F4F4F1] shadow-sm'
                : 'text-[#252728] hover:text-[#181A1B]'"
              aria-label="Search applications"
            >
              <app-icon name="search" [size]="17"></app-icon>
              <span class="text-[10px] font-medium leading-tight">Search</span>
            </button>
          </nav>
        </div>
      }
    </div>
  `,
})
export class PublicLayoutComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly storeApi = inject(StoreApiService);

  readonly mobileOpen = signal(false);
  readonly radialMenuOpen = signal(false);
  readonly categories = signal<CategoryDto[]>([]);
  readonly topCategories = computed(() =>
    [...this.categories()]
      .sort((a, b) => b.totalDownloads - a.totalDownloads || a.displayOrder - b.displayOrder)
      .slice(0, 4)
  );
  readonly activeCategoryId = signal<number | null>(null);
  readonly isApplicationsRoute = signal(false);
  readonly bottomNavHidden = signal(false);
  readonly mobileSearchOpen = signal(false);
  readonly mobileSuggestions = signal<ApplicationSummary[]>([]);
  readonly mobileSuggestionsLoading = signal(false);
  private mobilePopularSuggestions: ApplicationSummary[] = [];
  private readonly mobileSearchInput$ = new Subject<string>();
  mobileSearchTerm = '';

  constructor() {
    this.mobileSearchInput$
      .pipe(
        debounceTime(180),
        distinctUntilChanged(),
        switchMap((term) => {
          const clean = term.trim();
          if (!clean && this.mobilePopularSuggestions.length > 0) {
            return of(this.mobilePopularSuggestions);
          }
          this.mobileSuggestionsLoading.set(true);
          return this.storeApi.getSearchSuggestions(clean, 4).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed()
      )
      .subscribe((items) => {
        this.mobileSuggestions.set(items);
        this.mobileSuggestionsLoading.set(false);
      });
  }

  private lastScrollY = 0;

  readonly navItems = [
    { label: 'Home', path: '/', exact: true },
    { label: 'Applications', path: '/applications', exact: false },
    { label: 'Categories', path: '/categories', exact: false },
    { label: 'Trending', path: '/trending', exact: false },
    { label: 'About', path: '/about', exact: false },
    { label: 'Support', path: '/support', exact: false },
  ];

  readonly radialItems = [
    { label: 'Home', path: '/' },
    { label: 'Applications', path: '/applications' },
    { label: 'Categories', path: '/categories' },
    { label: 'Trending', path: '/trending' },
    { label: 'About', path: '/about' },
    { label: 'Support', path: '/support' },
  ];

  ngOnInit(): void {
    this.storeApi.getPublicCategories().subscribe({
      next: (res) => this.categories.set(res.data ?? []),
    });
    this.storeApi.getSearchSuggestions('', 4).subscribe({
      next: (items) => {
        this.mobilePopularSuggestions = items;
        if (!this.mobileSearchTerm.trim()) {
          this.mobileSuggestions.set(items);
        }
      },
    });

    this.syncRouteState(this.router.url);
    this.recordVisit(this.router.url);
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => {
      this.syncRouteState(e.urlAfterRedirects);
      this.bottomNavHidden.set(false);
      if (!e.urlAfterRedirects.startsWith('/admin')) {
        this.recordVisit(e.urlAfterRedirects);
      }
    });

    this.route.queryParamMap.subscribe((params) => {
      const cat = params.get('categoryId');
      this.activeCategoryId.set(cat ? Number(cat) : null);
    });
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    const currentY = window.scrollY || document.documentElement.scrollTop || 0;
    if (currentY <= 72) {
      this.bottomNavHidden.set(false);
      this.lastScrollY = currentY;
      return;
    }

    if (currentY > this.lastScrollY + 8) {
      this.bottomNavHidden.set(true);
    } else if (currentY < this.lastScrollY - 6) {
      this.bottomNavHidden.set(false);
    }
    this.lastScrollY = currentY;
  }

  private syncRouteState(url: string): void {
    this.isApplicationsRoute.set(url.startsWith('/applications'));
  }

  shortCategoryLabel(name: string): string {
    if (name === 'Development Tools') return 'Dev Tools';
    return name;
  }

  onMobileSearchInput(value: string): void {
    this.mobileSearchInput$.next(value);
  }

  openMobileSuggestedApp(app: ApplicationSummary): void {
    this.mobileSearchOpen.set(false);
    this.router.navigate(['/applications', app.id]);
  }

  openMobileSuggestedCategory(cat: CategoryDto): void {
    this.mobileSearchOpen.set(false);
    this.router.navigate(['/applications'], { queryParams: { categoryId: cat.id } });
  }

  submitMobileSearch(overrideQuery?: string): void {
    const q = (overrideQuery ?? this.mobileSearchTerm).trim();
    this.mobileSearchOpen.set(false);
    this.router.navigate(['/applications'], { queryParams: q ? { search: q } : {} });
  }

  getRadialTransform(index: number, total: number): string {
    const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
    const radius = window.innerWidth < 640 ? 116 : 155;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  private recordVisit(path: string): void {
    this.storeApi.trackVisit(path || '/').subscribe({ error: () => {} });
  }
}
