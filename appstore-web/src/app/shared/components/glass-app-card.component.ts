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

    <!-- Desktop / Tablet View (md+): Full Glassmorphism Card (Preserved) -->
    <article
      [routerLink]="['/applications', app.id]"
      class="hidden md:flex glass-card p-6 flex-col justify-between h-full group relative overflow-hidden cursor-pointer"
    >
      <!-- Subtle reflective top rim accent -->
      <div class="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent"></div>

      <div>
        <!-- Header: Icon + Metadata -->
        <div class="flex items-start justify-between gap-4 mb-5">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="relative w-14 h-14 rounded-2xl p-0.5 bg-gradient-to-b from-white/90 to-[#C5C8C7]/60 shadow-sm shrink-0">
              <img
                [src]="app.logoUrl"
                [alt]="app.name"
                class="w-full h-full object-cover rounded-[14px] bg-[#E8E9E7]"
                loading="lazy"
              />
            </div>
            <div class="min-w-0">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tracking-wide uppercase bg-[#E8E9E7]/80 text-[#454849] border border-[#C5C8C7]/60">
                {{ app.categoryName }}
              </span>
              <h3 class="mt-1.5 text-lg font-semibold tracking-tight text-[#181A1B] truncate group-hover:text-[#252728]">
                {{ app.name }}
              </h3>
            </div>
          </div>

          <div class="text-right shrink-0">
            <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/70 border border-[#D9DADB] text-xs font-medium text-[#252728]">
              <app-icon name="star" [size]="12" [filled]="true" customClass="text-[#252728]"></app-icon>
              <span>{{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}</span>
            </div>
          </div>
        </div>

        <!-- Description -->
        <p class="text-sm leading-relaxed text-[#454849] line-clamp-2 min-h-[2.75rem]">
          {{ app.shortDescription }}
        </p>

        <!-- Technical specs pill bar -->
        <div class="mt-5 pt-4 border-t border-[#D9DADB]/70 grid grid-cols-3 gap-2 text-xs">
          <div>
            <span class="block text-[10px] uppercase tracking-wider text-[#A8AAA7]">Version</span>
            <span class="font-mono font-medium text-[#252728]">v{{ app.currentVersion }}</span>
          </div>
          <div>
            <span class="block text-[10px] uppercase tracking-wider text-[#A8AAA7]">Size</span>
            <span class="font-mono font-medium text-[#252728]">{{ app.applicationSize }}</span>
          </div>
          <div class="text-right">
            <span class="block text-[10px] uppercase tracking-wider text-[#A8AAA7]">Downloads</span>
            <span class="font-mono font-medium text-[#252728]">{{ app.totalDownloads | compactNumber }}</span>
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div class="mt-6 flex items-center gap-2.5">
        <button
          type="button"
          (click)="$event.stopPropagation(); onDownload()"
          [disabled]="downloading()"
          class="btn-pill-primary flex-1 !py-2.5 !text-xs"
        >
          <app-icon name="download" [size]="14"></app-icon>
          <span>{{ downloading() ? 'Preparing...' : 'Download' }}</span>
        </button>
        <a
          [routerLink]="['/applications', app.id]"
          (click)="$event.stopPropagation()"
          class="btn-pill-glass !py-2.5 !px-4 !text-xs shrink-0"
        >
          <span>View Details</span>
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
