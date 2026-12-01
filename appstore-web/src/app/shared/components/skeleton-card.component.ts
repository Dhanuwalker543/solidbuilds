import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-skeleton-loader',
  standalone: true,
  template: `
    @if (variant === 'card') {
      <div class="glass-card p-6 space-y-5">
        <div class="flex items-center gap-3.5">
          <div class="w-14 h-14 rounded-2xl skeleton-pulse"></div>
          <div class="flex-1 space-y-2">
            <div class="h-3 w-20 rounded-full skeleton-pulse"></div>
            <div class="h-5 w-40 rounded-lg skeleton-pulse"></div>
          </div>
        </div>
        <div class="space-y-2">
          <div class="h-3.5 w-full rounded skeleton-pulse"></div>
          <div class="h-3.5 w-4/5 rounded skeleton-pulse"></div>
        </div>
        <div class="pt-4 border-t border-[#D9DADB]/60 flex justify-between">
          <div class="h-4 w-16 rounded skeleton-pulse"></div>
          <div class="h-4 w-16 rounded skeleton-pulse"></div>
          <div class="h-4 w-16 rounded skeleton-pulse"></div>
        </div>
        <div class="flex gap-2.5">
          <div class="h-9 flex-1 rounded-full skeleton-pulse"></div>
          <div class="h-9 w-28 rounded-full skeleton-pulse"></div>
        </div>
      </div>
    } @else if (variant === 'kpi') {
      <div class="glass-card p-5 space-y-3">
        <div class="flex justify-between items-center">
          <div class="h-3 w-24 rounded skeleton-pulse"></div>
          <div class="w-9 h-9 rounded-full skeleton-pulse"></div>
        </div>
        <div class="h-8 w-28 rounded-lg skeleton-pulse"></div>
        <div class="h-3 w-32 rounded skeleton-pulse"></div>
      </div>
    } @else {
      <div class="glass-surface rounded-2xl p-5 space-y-3">
        @for (row of [1,2,3,4,5]; track row) {
          <div class="h-11 w-full rounded-xl skeleton-pulse"></div>
        }
      </div>
    }
  `,
})
export class SkeletonLoaderComponent {
  @Input() variant: 'card' | 'kpi' | 'table' = 'card';
}
