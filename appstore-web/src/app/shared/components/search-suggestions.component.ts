import { DecimalPipe } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ApplicationSummary, CategoryDto } from '../../core/models/api.models';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-search-suggestions',
  standalone: true,
  imports: [DecimalPipe, AppIconComponent],
  template: `
    @if (open) {
      <div
        class="absolute left-0 right-0 z-50 glass-surface-strong rounded-2xl sm:rounded-3xl p-2 shadow-2xl border border-[#C5C8C7]/85 space-y-1.5"
        [class]="placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'"
        (mousedown)="$event.preventDefault()"
      >
        @if (loading) {
          <div class="px-3 py-2.5 text-xs text-[#454849] flex items-center gap-2">
            <span class="w-3.5 h-3.5 rounded-full border-2 border-[#C5C8C7] border-t-[#181A1B] animate-spin"></span>
            <span>Finding matching applications...</span>
          </div>
        } @else {
          @if (suggestions.length > 0) {
            <div class="px-2.5 pt-1 pb-0.5 text-[10px] uppercase tracking-widest text-[#454849] font-medium">
              {{ query.trim() ? 'Matching Applications' : 'Popular Releases' }}
            </div>
            <div class="space-y-0.5 max-h-64 overflow-y-auto no-scrollbar">
              @for (app of suggestions; track app.id) {
                <button
                  type="button"
                  (click)="selectApp.emit(app)"
                  class="w-full px-2.5 py-2 rounded-xl hover:bg-white/85 transition-all flex items-center justify-between gap-2.5 text-left cursor-pointer group"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    @if (app.logoUrl) {
                      <img
                        [src]="app.logoUrl"
                        [alt]="app.name"
                        class="w-8 h-8 rounded-xl object-cover border border-[#C5C8C7]/70 shrink-0 bg-white"
                      />
                    } @else {
                      <div class="w-8 h-8 rounded-xl bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center text-[10px] font-mono shrink-0">
                        {{ app.name.slice(0, 2).toUpperCase() }}
                      </div>
                    }
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-[#181A1B] truncate">{{ app.name }}</p>
                      <p class="text-[11px] text-[#454849] truncate">
                        {{ app.categoryName }}
                        @if (app.supportedPlatforms.length) {
                          · {{ app.supportedPlatforms[0] }}
                        }
                      </p>
                    </div>
                  </div>
                  <div class="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[#454849]">
                    @if (app.averageRating > 0) {
                      <span class="inline-flex items-center gap-0.5 text-[#181A1B]">
                        <app-icon name="star" [size]="11" [filled]="true"></app-icon>
                        {{ app.averageRating | number:'1.1-1' }}
                      </span>
                    }
                    <app-icon name="arrow-right" [size]="12" customClass="opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"></app-icon>
                  </div>
                </button>
              }
            </div>
          } @else if (query.trim()) {
            <div class="px-3 py-2.5 text-xs text-[#454849]">
              No matching applications for "<span class="font-medium text-[#181A1B]">{{ query.trim() }}</span>".
            </div>
          }

          @if (query.trim()) {
            <button
              type="button"
              (click)="selectQuery.emit(query.trim())"
              class="w-full px-3 py-2 rounded-xl bg-[#E8E9E7]/75 hover:bg-[#181A1B] hover:text-[#F4F4F1] text-xs font-medium text-[#181A1B] flex items-center justify-between gap-2 transition-all cursor-pointer"
            >
              <span class="flex items-center gap-2 truncate">
                <app-icon name="search" [size]="13" customClass="shrink-0"></app-icon>
                <span class="truncate">Search all results for "{{ query.trim() }}"</span>
              </span>
              <app-icon name="chevron-right" [size]="13" customClass="shrink-0"></app-icon>
            </button>
          } @else if (quickCategories.length > 0) {
            <div class="pt-1.5 mt-1 border-t border-[#D9DADB]/70 px-2 pb-1">
              <div class="text-[10px] uppercase tracking-widest text-[#454849] font-medium mb-1.5">
                Quick Categories
              </div>
              <div class="flex flex-wrap gap-1.5">
                @for (cat of quickCategories.slice(0, 4); track cat.id) {
                  <button
                    type="button"
                    (click)="selectCategory.emit(cat)"
                    class="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/70 border border-[#C5C8C7] text-[#252728] hover:bg-[#181A1B] hover:text-[#F4F4F1] hover:border-[#181A1B] transition-all cursor-pointer"
                  >
                    {{ cat.name }}
                  </button>
                }
              </div>
            </div>
          }
        }
      </div>
    }
  `,
})
export class SearchSuggestionsComponent {
  @Input() open = false;
  @Input() query = '';
  @Input() suggestions: ApplicationSummary[] = [];
  @Input() quickCategories: CategoryDto[] = [];
  @Input() loading = false;
  @Input() placement: 'down' | 'up' = 'down';

  @Output() selectApp = new EventEmitter<ApplicationSummary>();
  @Output() selectQuery = new EventEmitter<string>();
  @Output() selectCategory = new EventEmitter<CategoryDto>();
}
