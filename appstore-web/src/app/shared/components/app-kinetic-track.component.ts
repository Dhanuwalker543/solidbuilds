import { Component, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationSummary } from '../../core/models/api.models';

@Component({
  selector: 'app-kinetic-track',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (apps.length > 0) {
      <div class="w-full py-5 sm:py-7 border-b border-[#D9DADB]/70 bg-[#E8E9E7]/45 overflow-x-auto no-scrollbar">
        <div class="page-shell flex flex-col items-center">
          <div
            class="flex items-center justify-start sm:justify-center gap-2.5 sm:gap-3.5 px-4 py-5 min-w-max"
            (mouseleave)="hoveredIndex.set(null)"
          >
            @for (app of apps; track app.id; let idx = $index) {
              <a
                [routerLink]="['/applications', app.id]"
                (mouseenter)="hoveredIndex.set(idx)"
                class="relative group flex flex-col items-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none"
                [style.transform]="dockTransform(idx)"
                [class.z-30]="hoveredIndex() === idx"
                [class.z-20]="hoveredIndex() !== null && Math.abs(hoveredIndex()! - idx) === 1"
              >
                @if (hoveredIndex() === idx) {
                  <span
                    class="hidden sm:block absolute -top-9 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-white text-[#181A1B] text-[11px] font-medium whitespace-nowrap shadow-md border border-[#C5C8C7]/80 pointer-events-none"
                  >
                    {{ app.name }}
                  </span>
                }
                <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-white p-0.5 shadow-sm border border-[#C5C8C7]/75 group-hover:shadow-xl transition-shadow">
                  <img
                    [src]="app.logoUrl"
                    [alt]="app.name"
                    class="w-full h-full object-cover rounded-[13px]"
                    loading="lazy"
                  />
                </div>
              </a>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class AppKineticTrackComponent {
  @Input() apps: ApplicationSummary[] = [];

  readonly hoveredIndex = signal<number | null>(null);
  readonly Math = Math;

  dockTransform(index: number): string {
    const hovered = this.hoveredIndex();
    if (hovered === null) return 'translate3d(0, 0, 0) scale(1)';
    const dist = Math.abs(hovered - index);
    if (dist === 0) return 'translate3d(0, -8px, 0) scale(1.28)';
    if (dist === 1) return 'translate3d(0, -4px, 0) scale(1.13)';
    if (dist === 2) return 'translate3d(0, -1px, 0) scale(1.05)';
    return 'translate3d(0, 0, 0) scale(1)';
  }
}
