import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationSummary } from '../../core/models/api.models';
import { CompactNumberPipe } from '../pipes/format.pipes';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-glass-card',
  standalone: true,
  imports: [RouterLink, CompactNumberPipe, AppIconComponent],
  template: `
    <!-- Mobile View (< md): Compact Icon + Title + Rating Tile matching mobile store reference -->
    <a
      [routerLink]="['/applications', app.id]"
      [class]="mobileFluid
        ? 'flex md:hidden flex-col items-start w-full group'
        : 'flex md:hidden flex-col items-start w-[88px] shrink-0 snap-start group'"
    >
      <div
        [class]="mobileFluid
          ? 'w-full aspect-square max-w-[92px] rounded-[20px] p-1 bg-white/85 border border-[#C5C8C7]/75 shadow-sm overflow-hidden transition-transform duration-200 group-active:scale-95'
          : 'w-[80px] h-[80px] rounded-[20px] p-1 bg-white/85 border border-[#C5C8C7]/75 shadow-sm overflow-hidden transition-transform duration-200 group-active:scale-95'"
      >
        <img
          [src]="app.logoUrl"
          [alt]="app.name"
          class="w-full h-full object-cover rounded-[16px] bg-[#E8E9E7]"
          loading="lazy"
        />
      </div>
      <h3 class="mt-2 text-[11px] leading-[1.28] font-medium text-[#181A1B] line-clamp-2 w-full">
        {{ app.name }}
      </h3>
      <div class="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-mono text-[#454849]">
        <span>{{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}</span>
        @if (app.averageRating > 0) {
          <app-icon name="star" [size]="9" [filled]="true" customClass="text-[#252728]"></app-icon>
        }
      </div>
    </a>

    <!-- Desktop / Tablet View (md+): Precision Industrial Glass Card -->
    <article
      [routerLink]="['/applications', app.id]"
      class="hidden md:flex glass-card p-5 flex-col justify-between h-full group relative overflow-hidden cursor-pointer"
    >
      <!-- Subtle specular hairline -->
      <div class="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent"></div>

      <div>
        <div class="flex items-start justify-between gap-3 mb-4">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-13 h-13 rounded-2xl p-0.5 bg-[#E8E9E7] border border-[#C5C8C7]/70 shadow-xs shrink-0 overflow-hidden">
              <img
                [src]="app.logoUrl"
                [alt]="app.name"
                class="w-full h-full object-cover rounded-[13px]"
                loading="lazy"
              />
            </div>
            <div class="min-w-0">
              <span class="text-[10px] font-mono uppercase tracking-[0.14em] text-[#454849] block truncate">
                {{ app.categoryName }}
              </span>
              <h3 class="mt-0.5 text-base font-semibold tracking-tight text-[#181A1B] truncate">
                {{ app.name }}
              </h3>
            </div>
          </div>

          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/75 border border-[#D9DADB] text-[11px] font-mono font-medium text-[#181A1B] shrink-0">
            <app-icon name="star" [size]="11" [filled]="true"></app-icon>
            {{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}
          </span>
        </div>

        <p class="text-xs leading-relaxed text-[#454849] line-clamp-2 min-h-[2.35rem]">
          {{ app.shortDescription }}
        </p>

        <div class="mt-4 pt-3.5 border-t border-[#D9DADB]/70 grid grid-cols-3 gap-2 text-[11px]">
          <div>
            <span class="block text-[9px] font-mono uppercase tracking-wider text-[#A8AAA7]">Ver</span>
            <span class="font-mono font-medium text-[#252728]">v{{ app.currentVersion }}</span>
          </div>
          <div>
            <span class="block text-[9px] font-mono uppercase tracking-wider text-[#A8AAA7]">Size</span>
            <span class="font-mono font-medium text-[#252728]">{{ app.applicationSize }}</span>
          </div>
          <div class="text-right">
            <span class="block text-[9px] font-mono uppercase tracking-wider text-[#A8AAA7]">DL</span>
            <span class="font-mono font-medium text-[#252728]">{{ app.totalDownloads | compactNumber }}</span>
          </div>
        </div>
      </div>

      <div class="mt-5 flex items-center gap-2">
        <button
          type="button"
          (click)="$event.stopPropagation(); onDownload()"
          [disabled]="downloading()"
          class="btn-pill-primary flex-1 !py-2 !text-xs"
        >
          <app-icon name="download" [size]="13"></app-icon>
          <span>{{ downloading() ? 'Preparing...' : 'Get Release' }}</span>
        </button>
        <a
          [routerLink]="['/applications', app.id]"
          (click)="$event.stopPropagation()"
          class="w-9 h-9 rounded-full border border-[#C5C8C7] bg-white/65 hover:bg-white flex items-center justify-center text-[#181A1B] shrink-0 transition-colors"
          aria-label="Inspect application"
        >
          <app-icon name="arrow-right" [size]="14"></app-icon>
        </a>
      </div>
    </article>
  `,
})
export class GlassAppCardComponent {
  @Input({ required: true }) app!: ApplicationSummary;
  @Input() mobileFluid = false;
  @Output() downloadRequested = new EventEmitter<ApplicationSummary>();

  readonly downloading = signal(false);

  onDownload(): void {
    this.downloading.set(true);
    this.downloadRequested.emit(this.app);
    setTimeout(() => this.downloading.set(false), 1200);
  }
}
