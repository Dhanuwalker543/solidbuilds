import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationSummary } from '../../core/models/api.models';
import { CursorSpotlightDirective } from '../directives/motion.directives';
import { CompactNumberPipe } from '../pipes/format.pipes';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-glass-card',
  standalone: true,
  imports: [RouterLink, CompactNumberPipe, AppIconComponent, CursorSpotlightDirective],
  template: `
    <!-- Icon Tile View (Mobile by default, or all viewports when iconOnly=true) -->
    <a
      [routerLink]="['/applications', app.id]"
      (pointerdown)="selectedTransition.set(true)"
      (click)="selectedTransition.set(true)"
      [style.view-transition-name]="selectedTransition() ? 'sb-selected-app' : null"
      [class]="iconOnly
        ? 'flex flex-col items-start w-[88px] sm:w-[104px] shrink-0 snap-start group cursor-pointer'
        : mobileFluid
          ? 'flex md:hidden flex-col items-start w-full min-w-0 group'
          : 'flex md:hidden flex-col items-start w-[88px] shrink-0 snap-start group'"
    >
      <div
        appCursorSpotlight
        [class]="iconOnly
          ? 'w-[88px] h-[88px] sm:w-[104px] sm:h-[104px] rounded-[22px] sm:rounded-[24px] p-1 sm:p-1.5 bg-white/85 border border-[#C5C8C7]/75 shadow-sm overflow-hidden transition-transform duration-300 group-hover:-translate-y-0.5 group-active:scale-95'
          : mobileFluid
            ? 'w-full aspect-square max-w-[92px] rounded-[20px] p-1 bg-white/85 border border-[#C5C8C7]/75 shadow-sm overflow-hidden transition-transform duration-200 group-active:scale-95'
            : 'w-[80px] h-[80px] rounded-[20px] p-1 bg-white/85 border border-[#C5C8C7]/75 shadow-sm overflow-hidden transition-transform duration-200 group-active:scale-95'"
      >
        <img
          [src]="app.logoUrl"
          [alt]="app.name"
          [class]="iconOnly ? 'w-full h-full object-cover rounded-[17px] sm:rounded-[18px] bg-[#E8E9E7]' : 'w-full h-full object-cover rounded-[16px] bg-[#E8E9E7]'"
          loading="lazy"
        />
      </div>
      <h3
        [class]="iconOnly
          ? 'mt-2 text-[11px] sm:text-xs leading-[1.3] font-medium text-[#181A1B] line-clamp-2 break-words w-full'
          : 'mt-2 text-[11px] leading-[1.28] font-medium text-[#181A1B] line-clamp-2 break-words w-full'"
      >
        {{ app.name }}
      </h3>
      <div
        [class]="iconOnly
          ? 'mt-0.5 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-mono text-[#454849] max-w-full'
          : 'mt-0.5 inline-flex items-center gap-1 text-[10px] font-mono text-[#454849] max-w-full'"
      >
        <span class="shrink-0">{{ app.averageRating > 0 ? app.averageRating.toFixed(1) : 'New' }}</span>
        @if (app.averageRating > 0) {
          <app-icon name="star" [size]="9" [filled]="true" customClass="text-[#252728] shrink-0"></app-icon>
        }
        @if (app.modTag) {
          <span class="read-more-green px-1.5 py-0 rounded-full text-[9px] font-semibold truncate max-w-[54px]">
            {{ app.modTag }}
          </span>
        }
      </div>
    </a>

    <!-- Desktop / Tablet View (md+): Visual Artwork Glass Card -->
    @if (!iconOnly) {
      <article
        [routerLink]="['/applications', app.id]"
        (pointerdown)="selectedTransition.set(true)"
        (click)="selectedTransition.set(true)"
        [style.view-transition-name]="selectedTransition() ? 'sb-selected-app' : null"
        appCursorSpotlight
        class="hidden md:flex glass-card flex-col justify-between h-full group relative overflow-hidden cursor-pointer"
      >
      <!-- Top Gradual Blur Banner OR Diffused Logo Colour Smudge -->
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
        <div class="pointer-events-none absolute inset-x-0 bottom-0 h-16 gradual-blur-bottom"></div>
        @if (app.modTag) {
          <span class="absolute top-2.5 left-2.5 z-10 inline-flex items-center px-2 py-0.5 rounded-full read-more-green backdrop-blur-md text-[10px] font-mono font-semibold truncate max-w-[145px]">
            {{ app.modTag }}
          </span>
        }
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
    }
  `,
})
export class GlassAppCardComponent {
  @Input({ required: true }) app!: ApplicationSummary;
  @Input() mobileFluid = false;
  @Input() iconOnly = false;
  @Output() downloadRequested = new EventEmitter<ApplicationSummary>();

  readonly downloading = signal(false);
  readonly selectedTransition = signal(false);

  onDownload(): void {
    this.downloading.set(true);
    this.downloadRequested.emit(this.app);
    setTimeout(() => this.downloading.set(false), 1200);
  }
}
