import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { TimeSeriesPoint } from '../../core/models/api.models';

@Component({
  selector: 'app-monochrome-chart',
  standalone: true,
  template: `
    <div class="relative w-full">
      @if (!data || data.length === 0) {
        <div class="h-56 flex items-center justify-center text-sm text-[#A8AAA7] border border-dashed border-[#C5C8C7] rounded-2xl">
          No telemetry records in selected range.
        </div>
      } @else if (type === 'area') {
        <div class="relative select-none">
          <svg viewBox="0 0 640 220" class="w-full h-56 overflow-visible">
            <defs>
              <linearGradient [attr.id]="gradId" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#252728" stop-opacity="0.22"></stop>
                <stop offset="100%" stop-color="#252728" stop-opacity="0.01"></stop>
              </linearGradient>
            </defs>
            <!-- Horizontal gridlines -->
            @for (line of [40, 85, 130, 175]; track line) {
              <line x1="24" [attr.y1]="line" x2="620" [attr.y2]="line" stroke="#D9DADB" stroke-dasharray="3 4" stroke-width="1"></line>
            }
            <!-- Area fill -->
            <path [attr.d]="areaPath" [attr.fill]="'url(#' + gradId + ')'"></path>
            <!-- Primary stroke -->
            <path [attr.d]="linePath" fill="none" stroke="#252728" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>
            <!-- Interactive nodes -->
            @for (pt of plottedPoints; track $index) {
              <g
                (mouseenter)="hoveredIdx = $index"
                (mouseleave)="hoveredIdx = null"
                class="cursor-pointer"
              >
                <circle
                  [attr.cx]="pt.x"
                  [attr.cy]="pt.y"
                  [attr.r]="hoveredIdx === $index ? 6 : 3.5"
                  [attr.fill]="hoveredIdx === $index ? '#181A1B' : '#F4F4F1'"
                  stroke="#252728"
                  stroke-width="2"
                ></circle>
                <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="14" fill="transparent"></circle>
              </g>
            }
          </svg>
          <!-- X Axis Labels -->
          <div class="flex justify-between px-4 mt-1 text-[11px] font-mono text-[#454849]">
            @for (pt of plottedPoints; track $index) {
              @if ($index === 0 || $index === plottedPoints.length - 1 || $index % labelStride === 0) {
                <span>{{ pt.label }}</span>
              }
            }
          </div>
          @if (hoveredIdx !== null && plottedPoints[hoveredIdx]; as active) {
            <div
              class="absolute top-2 right-3 glass-card-dark px-3.5 py-2 text-xs pointer-events-none"
            >
              <span class="text-[#C5C8C7] block">{{ active.label }}</span>
              <span class="font-mono font-semibold text-sm">{{ active.value.toLocaleString() }}</span>
            </div>
          }
        </div>
      } @else {
        <!-- Horizontal / Vertical Bar Chart -->
        <div class="space-y-3">
          @for (item of data; track item.label) {
            <div class="group">
              <div class="flex items-center justify-between text-xs mb-1">
                <span class="font-medium text-[#252728] truncate pr-3">{{ item.label }}</span>
                <span class="font-mono text-[#454849]">{{ item.value.toLocaleString() }}</span>
              </div>
              <div class="h-2.5 w-full rounded-full bg-[#E8E9E7] border border-[#D9DADB]/80 overflow-hidden">
                <div
                  class="h-full rounded-full bg-[#252728] transition-all duration-500 group-hover:bg-[#181A1B]"
                  [style.width.%]="maxVal > 0 ? Math.max(3, (item.value / maxVal) * 100) : 0"
                ></div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class MonochromeChartComponent implements OnChanges {
  @Input() data: TimeSeriesPoint[] = [];
  @Input() type: 'area' | 'bar' = 'area';

  readonly Math = Math;
  readonly gradId = `monoGrad_${Math.random().toString(36).slice(2, 8)}`;

  hoveredIdx: number | null = null;
  linePath = '';
  areaPath = '';
  maxVal = 1;
  labelStride = 2;
  plottedPoints: Array<{ x: number; y: number; label: string; value: number }> = [];

  ngOnChanges(_changes: SimpleChanges): void {
    this.computeGeometry();
  }

  private computeGeometry(): void {
    const items = this.data ?? [];
    if (items.length === 0) {
      this.plottedPoints = [];
      this.linePath = '';
      this.areaPath = '';
      this.maxVal = 1;
      return;
    }

    this.maxVal = Math.max(1, ...items.map((d) => d.value));
    this.labelStride = Math.max(1, Math.ceil(items.length / 6));

    const left = 28;
    const right = 616;
    const top = 28;
    const bottom = 180;
    const spanX = items.length > 1 ? (right - left) / (items.length - 1) : 0;

    this.plottedPoints = items.map((pt, i) => {
      const x = items.length === 1 ? (left + right) / 2 : left + i * spanX;
      const ratio = pt.value / this.maxVal;
      const y = bottom - ratio * (bottom - top);
      return { x, y, label: pt.label, value: pt.value };
    });

    this.linePath = this.plottedPoints
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const first = this.plottedPoints[0];
    const last = this.plottedPoints[this.plottedPoints.length - 1];
    this.areaPath = `${this.linePath} L ${last.x.toFixed(1)} ${bottom} L ${first.x.toFixed(1)} ${bottom} Z`;
  }
}
