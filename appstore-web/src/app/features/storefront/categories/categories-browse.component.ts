import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CategoryDto } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { CursorSpotlightDirective, ScrollRevealDirective } from '../../../shared/directives/motion.directives';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-categories-browse',
  standalone: true,
  imports: [RouterLink, AppIconComponent, SkeletonLoaderComponent, ScrollRevealDirective, CursorSpotlightDirective, CompactNumberPipe],
  template: `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8 sm:space-y-10">
      <div class="max-w-2xl space-y-3">
        <div class="flex items-center gap-3">
          <span class="circle-index">06</span>
          <span class="text-xs uppercase tracking-[0.2em] text-[#454849]">Browse Categories</span>
        </div>
        <h1 class="text-3xl sm:text-5xl font-semibold tracking-tight text-[#181A1B]">Application Categories</h1>
        <p class="text-sm sm:text-base text-[#454849] leading-relaxed">
          Browse every category across the SolidBuilds marketplace — from developer tools and productivity apps to security utilities.
        </p>
      </div>

      @if (loading()) {
        <div class="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
          @for (s of [1,2,3,4,5,6]; track s) { <app-skeleton-loader variant="card"></app-skeleton-loader> }
        </div>
      } @else {
        <div class="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
          @for (cat of categories(); track cat.id; let i = $index) {
            <a
              [routerLink]="['/applications']"
              [queryParams]="{ categoryId: cat.id }"
              appScrollReveal
              appCursorSpotlight
              [revealDelay]="i * 45"
              class="glass-card p-4 sm:p-7 flex flex-col justify-between group overflow-hidden"
              [class.lg:col-span-2]="i === 0"
            >
              <div>
                <div class="flex items-center justify-between mb-4 sm:mb-6">
                  <div class="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B] group-hover:bg-[#181A1B] group-hover:text-[#F4F4F1] transition-colors">
                    <app-icon [name]="cat.icon" [size]="16" customClass="sm:w-[22px] sm:h-[22px]"></app-icon>
                  </div>
                  <span class="circle-index !w-7 !h-7 sm:!w-9 sm:!h-9">{{ (i + 1).toString().padStart(2, '0') }}</span>
                </div>
                <div [class]="i === 0 && cat.imageUrl ? 'grid md:grid-cols-12 gap-5 items-center' : ''">
                  <div [class]="i === 0 && cat.imageUrl ? 'md:col-span-7' : ''">
                    <h2 class="text-base sm:text-xl font-semibold text-[#181A1B]">{{ cat.name }}</h2>
                    <p class="mt-1.5 sm:mt-2 text-xs sm:text-sm text-[#454849] leading-relaxed line-clamp-3">{{ cat.description }}</p>
                  </div>
                  @if (i === 0 && cat.imageUrl) {
                    <div class="hidden md:block md:col-span-5 h-28 rounded-2xl overflow-hidden border border-[#C5C8C7]/60 bg-[#E8E9E7]">
                      <img [src]="cat.imageUrl" [alt]="cat.name" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                    </div>
                  }
                </div>
              </div>
              <div class="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-[#D9DADB] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs font-mono text-[#454849]">
                <span>{{ cat.applicationCount }} apps</span>
                <span>{{ cat.totalDownloads | compactNumber }} downloads</span>
              </div>
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class CategoriesBrowseComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  readonly loading = signal(true);
  readonly categories = signal<CategoryDto[]>([]);

  ngOnInit(): void {
    this.storeApi.getPublicCategories().subscribe({
      next: (res) => {
        this.categories.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
