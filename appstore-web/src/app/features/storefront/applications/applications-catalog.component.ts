import { Component, ElementRef, HostListener, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ApplicationSummary, CategoryDto, PaginationMeta } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { GlassAppCardComponent } from '../../../shared/components/glass-app-card.component';
import { GlassSelectComponent, GlassSelectOption } from '../../../shared/components/glass-select.component';
import { SearchSuggestionsComponent } from '../../../shared/components/search-suggestions.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { ClipRevealDirective, CursorSpotlightDirective } from '../../../shared/directives/motion.directives';

@Component({
  selector: 'app-applications-catalog',
  standalone: true,
  imports: [
    FormsModule,
    AppIconComponent,
    GlassAppCardComponent,
    GlassSelectComponent,
    SearchSuggestionsComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
    ClipRevealDirective,
    CursorSpotlightDirective,
  ],
  template: `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <!-- Page Header -->
      <div appClipReveal class="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div class="space-y-2">
          <div class="flex items-center gap-3">
            <span class="circle-index">CAT</span>
            <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Verified Directory</span>
            @if (pagination(); as pg) {
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[#E8E9E7] border border-[#C5C8C7] text-[#252728]">
                {{ pg.totalCount }} releases
              </span>
            }
          </div>
          <h1 class="text-3xl sm:text-5xl font-semibold tracking-tight text-[#181A1B]">Applications</h1>
          <p class="text-sm text-[#454849]">Explore verified releases filtered by category, platform, and user ratings.</p>
        </div>

        <!-- Search & Sort Controls -->
        <div class="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <div #searchBox class="relative flex-1 sm:w-72">
            <app-icon name="search" [size]="16" customClass="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#454849]"></app-icon>
            <input
              type="text"
              [(ngModel)]="search"
              (focus)="openSuggestions()"
              (ngModelChange)="onSearchInput($event)"
              (keydown.enter)="applySearchSuggestion($event)"
              placeholder="Search applications..."
              class="glass-input !pl-10 !pr-9"
              autocomplete="off"
            />
            @if (search) {
              <button
                type="button"
                (click)="clearSearch()"
                aria-label="Clear search"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[#454849] hover:text-[#181A1B] cursor-pointer"
              >
                <app-icon name="x" [size]="14"></app-icon>
              </button>
            }
            <app-search-suggestions
              [open]="suggestionsOpen()"
              [query]="search"
              [suggestions]="suggestions()"
              [quickCategories]="categories()"
              [loading]="suggestionsLoading()"
              (selectApp)="openAppDetail($event)"
              (selectQuery)="applySearchQuery($event)"
              (selectCategory)="applyCategorySuggestion($event)"
            ></app-search-suggestions>
          </div>
          <app-glass-select
            class="sm:w-48"
            [options]="sortOptions"
            [value]="sortBy"
            (valueChange)="sortBy = $event; onFilterChange()"
            ariaLabel="Sort applications"
          ></app-glass-select>
        </div>
      </div>

      <!-- Category & Platform Filter Bar -->
      <div appCursorSpotlight class="glass-surface rounded-3xl p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[11px] uppercase tracking-wider text-[#454849] mr-2">Category:</span>
          <button
            type="button"
            (click)="selectCategory(null)"
            class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer"
            [class]="selectedCategoryId === null ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/60 text-[#252728] border-[#C5C8C7] hover:bg-white'"
          >
            All Categories
          </button>
          @for (cat of categories(); track cat.id) {
            <button
              type="button"
              (click)="selectCategory(cat.id)"
              class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer"
              [class]="selectedCategoryId === cat.id ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/60 text-[#252728] border-[#C5C8C7] hover:bg-white'"
            >
              {{ cat.name }}
            </button>
          }
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#D9DADB]/70">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] uppercase tracking-wider text-[#454849] mr-2">Platform:</span>
            @for (plat of platforms; track plat) {
              <button
                type="button"
                (click)="togglePlatform(plat)"
                class="px-3 py-1 rounded-full text-xs border transition-all cursor-pointer"
                [class]="selectedPlatform === plat ? 'bg-[#252728] text-[#F4F4F1] border-[#252728]' : 'bg-white/50 text-[#454849] border-[#C5C8C7] hover:bg-white'"
              >
                {{ plat }}
              </button>
            }
          </div>
          @if (hasActiveFilters()) {
            <button type="button" (click)="clearFilters()" class="text-xs font-medium text-[#252728] hover:underline cursor-pointer">
              Reset Filters
            </button>
          }
        </div>
      </div>

      <!-- Results Grid -->
      @if (loading()) {
        <div class="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          @for (s of [1,2,3,4,5,6,7,8]; track s) {
            <app-skeleton-loader variant="card"></app-skeleton-loader>
          }
        </div>
      } @else if (apps().length === 0) {
        <app-empty-state
          icon="search"
          title="No matching applications"
          message="Try adjusting your search keywords, category, or platform filter."
          actionLabel="Clear All Filters"
          (action)="clearFilters()"
        ></app-empty-state>
      } @else {
        <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-6">
          @for (app of apps(); track app.id) {
            <app-glass-card [app]="app" [mobileFluid]="true" (downloadRequested)="handleDownload($event)"></app-glass-card>
          }
        </div>

        <!-- Pagination -->
        @if (pagination(); as pg) {
          @if (pg.totalPages > 1) {
            <div class="flex items-center justify-between pt-6 border-t border-[#D9DADB]">
              <p class="text-xs font-mono text-[#454849]">
                Page {{ pg.page }} of {{ pg.totalPages }} · {{ pg.totalCount }} applications
              </p>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  [disabled]="!pg.hasPreviousPage"
                  (click)="goToPage(pg.page - 1)"
                  class="btn-pill-glass !py-2 !px-4 !text-xs"
                >
                  Previous
                </button>
                <button
                  type="button"
                  [disabled]="!pg.hasNextPage"
                  (click)="goToPage(pg.page + 1)"
                  class="btn-pill-glass !py-2 !px-4 !text-xs"
                >
                  Next
                </button>
              </div>
            </div>
          }
        }
      }
    </div>
  `,
})
export class ApplicationsCatalogComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly apps = signal<ApplicationSummary[]>([]);
  readonly categories = signal<CategoryDto[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly suggestionsOpen = signal(false);
  readonly suggestionsLoading = signal(false);
  readonly suggestions = signal<ApplicationSummary[]>([]);
  private popularSuggestions: ApplicationSummary[] = [];
  private readonly suggestionInput$ = new Subject<string>();

  @ViewChild('searchBox') searchBox?: ElementRef<HTMLElement>;

  readonly platforms = ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Web'];
  readonly sortOptions: GlassSelectOption[] = [
    { value: '', label: 'Default Order' },
    { value: 'downloads', label: 'Most Downloaded' },
    { value: 'rating', label: 'Highest Rated' },
    { value: 'release', label: 'Newest Release' },
    { value: 'name', label: 'Alphabetical' },
  ];

  search = '';
  selectedCategoryId: number | null = null;
  selectedPlatform = '';
  sortBy = '';
  collection = '';
  page = 1;

  constructor() {
    this.suggestionInput$
      .pipe(
        debounceTime(180),
        distinctUntilChanged(),
        switchMap((term) => {
          const clean = term.trim();
          if (!clean && this.popularSuggestions.length > 0) {
            return of(this.popularSuggestions);
          }
          this.suggestionsLoading.set(true);
          return this.storeApi.getSearchSuggestions(clean, 5).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed()
      )
      .subscribe((items) => {
        if (!this.search.trim() && this.popularSuggestions.length === 0) {
          this.popularSuggestions = items;
        }
        this.suggestions.set(items);
        this.suggestionsLoading.set(false);
      });
  }

  ngOnInit(): void {
    this.storeApi.getPublicCategories().subscribe({
      next: (res) => this.categories.set(res.data ?? []),
    });
    this.storeApi.getSearchSuggestions('', 5).subscribe({
      next: (items) => {
        this.popularSuggestions = items;
        if (!this.search.trim()) {
          this.suggestions.set(items);
        }
      },
    });

    this.route.queryParamMap.subscribe((params) => {
      this.search = params.get('search') ?? '';
      const cat = params.get('categoryId');
      this.selectedCategoryId = cat ? Number(cat) : null;
      this.selectedPlatform = params.get('platform') ?? '';
      this.sortBy = params.get('sortBy') ?? '';
      this.collection = params.get('collection') ?? '';
      this.page = Number(params.get('page') ?? 1) || 1;
      this.loadApplications();
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.suggestionsOpen() && this.searchBox && !this.searchBox.nativeElement.contains(event.target as Node)) {
      this.suggestionsOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.suggestionsOpen.set(false);
  }

  openSuggestions(): void {
    this.suggestionsOpen.set(true);
    if (!this.search.trim() && this.popularSuggestions.length > 0) {
      this.suggestions.set(this.popularSuggestions);
    } else {
      this.suggestionInput$.next(this.search);
    }
  }

  onSearchInput(value: string): void {
    this.suggestionsOpen.set(true);
    this.suggestionInput$.next(value);
    this.onFilterChange();
  }

  applySearchSuggestion(event: Event): void {
    event.preventDefault();
    this.suggestionsOpen.set(false);
    this.onFilterChange();
  }

  applySearchQuery(query: string): void {
    this.search = query;
    this.suggestionsOpen.set(false);
    this.onFilterChange();
  }

  applyCategorySuggestion(cat: CategoryDto): void {
    this.suggestionsOpen.set(false);
    this.selectCategory(cat.id);
  }

  openAppDetail(app: ApplicationSummary): void {
    this.suggestionsOpen.set(false);
    this.router.navigate(['/applications', app.id]);
  }

  clearSearch(): void {
    this.search = '';
    this.suggestions.set(this.popularSuggestions);
    this.onFilterChange();
  }

  loadApplications(): void {
    this.loading.set(true);
    this.storeApi
      .getApplications({
        page: this.page,
        pageSize: 12,
        search: this.search,
        categoryId: this.selectedCategoryId,
        platform: this.selectedPlatform,
        sortBy: this.sortBy,
        sortOrder: this.sortBy === 'name' ? 'asc' : 'desc',
        collection: this.collection,
      })
      .subscribe({
        next: (res) => {
          this.apps.set(res.data ?? []);
          this.pagination.set(res.pagination ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Unable to load applications');
        },
      });
  }

  selectCategory(id: number | null): void {
    this.selectedCategoryId = id;
    this.page = 1;
    this.syncQueryParams();
  }

  togglePlatform(platform: string): void {
    this.selectedPlatform = this.selectedPlatform === platform ? '' : platform;
    this.page = 1;
    this.syncQueryParams();
  }

  onFilterChange(): void {
    this.page = 1;
    this.syncQueryParams();
  }

  goToPage(nextPage: number): void {
    this.page = nextPage;
    this.syncQueryParams();
  }

  hasActiveFilters(): boolean {
    return !!(this.search || this.selectedCategoryId || this.selectedPlatform || this.sortBy || this.collection);
  }

  clearFilters(): void {
    this.search = '';
    this.selectedCategoryId = null;
    this.selectedPlatform = '';
    this.sortBy = '';
    this.collection = '';
    this.page = 1;
    this.syncQueryParams();
  }

  handleDownload(app: ApplicationSummary): void {
    this.storeApi.recordDownload(app.id, this.selectedPlatform || undefined).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.storeApi.triggerFileDownload(res.data);
          this.toast.success(`Downloading ${app.name}`, `v${res.data.version} (${res.data.totalDownloads.toLocaleString()} total)`);
          this.apps.update((list) =>
            list.map((x) => (x.id === app.id ? { ...x, totalDownloads: res.data.totalDownloads } : x))
          );
        }
      },
      error: () => this.toast.error('Download failed'),
    });
  }

  private syncQueryParams(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: this.search || null,
        categoryId: this.selectedCategoryId || null,
        platform: this.selectedPlatform || null,
        sortBy: this.sortBy || null,
        collection: this.collection || null,
        page: this.page > 1 ? this.page : null,
      },
    });
  }
}
