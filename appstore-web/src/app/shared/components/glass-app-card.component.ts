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
      (pointerdown)="selectedTransition.set(true)"
      (click)="selectedTransition.set(true)"
      [style.view-transition-name]="selectedTransition() ? 'sb-selected-app' : null"
      [class]="mobileFluid
        ? 'flex md:hidden flex-col items-start w-full min-w-0 group'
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
      <h3 class="mt-2 text-[11px] leading-[1.28] font-medium text-[#181A1B] line-clamp-2 break-words w-full">
        {{ app.name }}
      </h3>
      <div class="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-mono text-[#454849]">
        <span>{{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}</span>
        @if (app.averageRating > 0) {
          <app-icon name="star" [size]="9" [filled]="true" customClass="text-[#252728]"></app-icon>
        }
      </div>
    </a>

    <!-- Desktop / Tablet View (md+): Visual Artwork Glass Card -->
    <article
      [routerLink]="['/applications', app.id]"
      (pointerdown)="selectedTransition.set(true)"
      (click)="selectedTransition.set(true)"
      [style.view-transition-name]="selectedTransition() ? 'sb-selected-app' : null"
      class="hidden md:flex glass-card flex-col justify-between h-full group relative overflow-hidden cursor-pointer"
    >
      <!-- Top Vignette Artwork Strip (Gradual Blur Banner OR Diffused Logo Colour Smudge) -->
      <div class="relative h-28 w-full bg-[#181A1B] border-b border-[#D9DADB]/70 overflow-hidden shrink-0">
        @if (app.bannerUrl) {
          <img
            [src]="app.bannerUrl"
            [alt]="app.name"
            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        } @else {
          <img
            [src]="app.logoUrl"
            [alt]="app.name"
            class="w-full h-full object-cover logo-smudge-bg"
            loading="lazy"
            aria-hidden="true"
          />
        }
        <div class="pointer-events-none absolute inset-0 banner-vignette"></div>
        <div class="pointer-events-none absolute inset-x-0 bottom-0 h-14 gradual-blur-layer bg-gradient-to-t from-[#121415]/60 to-transparent"></div>
        <span class="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#181A1B]/75 backdrop-blur-md text-[10px] font-mono text-[#F4F4F1] border border-white/15">
          <app-icon name="star" [size]="10" [filled]="true"></app-icon>
          {{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}
        </span>
      </div>

      <div class="p-5 -mt-8 relative z-10 flex-1 flex flex-col justify-between">
        <div>
          <div class="flex items-end gap-3 mb-3">
            <div class="w-14 h-14 rounded-2xl p-0.5 bg-white shadow-md border border-[#C5C8C7]/80 shrink-0 overflow-hidden">
              <img
                [src]="app.logoUrl"
                [alt]="app.name"
                class="w-full h-full object-cover rounded-[13px]"
                loading="lazy"
              />
            </div>
            <div class="min-w-0 pb-0.5">
              <span class="text-[10px] font-mono uppercase tracking-[0.14em] text-[#454849] block truncate">
                {{ app.categoryName }}
              </span>
              <h3 class="text-base font-semibold tracking-tight text-[#181A1B] truncate">
                {{ app.name }}
              </h3>
            </div>
          </div>

          <p class="text-xs leading-relaxed text-[#454849] line-clamp-2 min-h-[2.35rem]">
            {{ app.shortDescription }}
          </p>
        </div>

        <div class="mt-4 pt-3.5 border-t border-[#D9DADB]/70 flex items-center justify-between gap-2">
          <div class="font-mono text-[11px] text-[#454849] truncate">
            <span>v{{ app.currentVersion }}</span>
            <span class="mx-1.5 text-[#A8AAA7]">&middot;</span>
            <span>{{ app.totalDownloads | compactNumber }}</span>
          </div>
          <button
            type="button"
            (click)="$event.stopPropagation(); onDownload()"
            [disabled]="downloading()"
            class="btn-pill-primary !py-1.5 !px-3.5 !text-[11px] shrink-0"
          >
            {{ downloading() ? '...' : 'Get' }}
          </button>
        </div>
      </div>
    </article>
  `,
})
export class GlassAppCardComponent {
  @Input({ required: true }) app!: ApplicationSummary;
  @Input() mobileFluid = false;
  @Output() downloadRequested = new EventEmitter<ApplicationSummary>();

  readonly downloading = signal(false);
  readonly selectedTransition = signal(false);

  onDownload(): void {
    this.downloading.set(true);
    this.downloadRequested.emit(this.app);
    setTimeout(() => this.downloading.set(false), 1200);
  }
}
