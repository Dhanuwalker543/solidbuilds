import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { ReportData } from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { MonochromeChartComponent } from '../../../shared/components/monochrome-chart.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';

@Component({
  selector: 'app-admin-reports',
  standalone: true,
  imports: [DatePipe, FormsModule, AppIconComponent, MonochromeChartComponent, SkeletonLoaderComponent],
  template: `
    <div class="space-y-7">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Intelligence &amp; Exports</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Reports Center</h2>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" (click)="exportReport('csv')" class="btn-pill-glass !py-2 !px-4 !text-xs">
            <app-icon name="download" [size]="14"></app-icon>
            <span>CSV Export</span>
          </button>
          <button type="button" (click)="exportReport('excel')" class="btn-pill-glass !py-2 !px-4 !text-xs">
            <app-icon name="download" [size]="14"></app-icon>
            <span>Excel (.xlsx)</span>
          </button>
          <button type="button" (click)="exportReport('pdf')" class="btn-pill-primary !py-2 !px-4 !text-xs">
            <app-icon name="file-text" [size]="14"></app-icon>
            <span>PDF Export</span>
          </button>
        </div>
      </div>

      <!-- Report Selector Pills -->
      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        @for (r of reportTypes; track r.id) {
          <button
            type="button"
            (click)="reportType = r.id; loadReport()"
            class="glass-card p-4 text-left transition-all cursor-pointer"
            [class]="reportType === r.id ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : ''"
          >
            <span class="text-[10px] font-mono uppercase tracking-wider opacity-70 block">{{ r.code }}</span>
            <span class="text-xs font-semibold block mt-1">{{ r.label }}</span>
          </button>
        }
      </div>

      <!-- Date, Granularity, Scope Filters -->
      <div class="glass-surface rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <select [(ngModel)]="granularity" (ngModelChange)="loadReport()" class="glass-input !w-auto !py-1.5 text-xs">
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
        <select [(ngModel)]="dataScope" (ngModelChange)="loadReport()" class="glass-input !w-auto !py-1.5 text-xs">
          <option value="all">All Telemetry</option>
          <option value="live">Live Only</option>
          <option value="sample">Sample Only</option>
        </select>
        <input type="date" [(ngModel)]="fromDate" (change)="loadReport()" class="glass-input !w-auto !py-1.5 text-xs" />
        <input type="date" [(ngModel)]="toDate" (change)="loadReport()" class="glass-input !w-auto !py-1.5 text-xs" />
      </div>

      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else if (report(); as rep) {
        <!-- Summary & Chart -->
        <div class="glass-card p-6 space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D9DADB] pb-4">
            <div>
              <h3 class="text-lg font-semibold text-[#181A1B]">{{ rep.title }}</h3>
              <p class="text-xs text-[#454849]">{{ rep.subtitle }}</p>
            </div>
            <span class="text-[11px] font-mono text-[#454849]">Generated {{ rep.generatedAt | date:'medium' }}</span>
          </div>

          <app-monochrome-chart [data]="rep.chartSeries" type="bar"></app-monochrome-chart>
        </div>

        <!-- Data Preview Table -->
        <div class="glass-surface rounded-3xl overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-[#D9DADB] bg-white/40 text-[10px] uppercase tracking-wider text-[#454849]">
                  @for (col of rep.columns; track col.key) {
                    <th class="py-3.5 px-4">{{ col.header }}</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-[#D9DADB]/60">
                @for (row of rep.rows; track $index) {
                  <tr class="hover:bg-white/45">
                    @for (col of rep.columns; track col.key) {
                      <td class="py-3 px-4 text-[#252728]">{{ row[col.key] ?? '—' }}</td>
                    }
                  </tr>
                } @empty {
                  <tr>
                    <td [attr.colspan]="rep.columns.length" class="py-8 text-center text-[#454849]">No rows in this report window.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminReportsComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly reportTypes = [
    { id: 'visits', code: 'R-01', label: 'Website Visits Report' },
    { id: 'downloads', code: 'R-02', label: 'Application Downloads Report' },
    { id: 'most-downloaded', code: 'R-03', label: 'Most Downloaded Applications' },
    { id: 'users', code: 'R-04', label: 'Registered Users Report' },
    { id: 'user-activity', code: 'R-05', label: 'User Activity Report' },
    { id: 'reviews', code: 'R-06', label: 'Reviews Report' },
    { id: 'support', code: 'R-07', label: 'Support Queries Report' },
    { id: 'categories', code: 'R-08', label: 'Category Performance Report' },
  ];

  readonly loading = signal(true);
  readonly report = signal<ReportData | null>(null);

  reportType = 'downloads';
  granularity = 'monthly';
  dataScope = 'all';
  fromDate = '';
  toDate = '';

  ngOnInit(): void {
    this.loadReport();
  }

  loadReport(): void {
    this.loading.set(true);
    this.adminApi
      .previewReport({
        reportType: this.reportType,
        granularity: this.granularity,
        from: this.fromDate || undefined,
        to: this.toDate || undefined,
        dataScope: this.dataScope,
      })
      .subscribe({
        next: (res) => {
          this.report.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Failed to generate report preview');
        },
      });
  }

  exportReport(format: 'csv' | 'excel' | 'pdf'): void {
    this.adminApi
      .downloadExportReport({
        reportType: this.reportType,
        format,
        granularity: this.granularity,
        from: this.fromDate || undefined,
        to: this.toDate || undefined,
        dataScope: this.dataScope,
      })
      .subscribe({
        next: (blob) => {
          const ext = format === 'excel' ? 'xlsx' : format;
          this.adminApi.saveBlobFile(blob, `${this.reportType}-report.${ext}`);
          this.toast.success(`Downloaded ${format.toUpperCase()} report`);
        },
        error: () => this.toast.error('Export failed'),
      });
  }
}
