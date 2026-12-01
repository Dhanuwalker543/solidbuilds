import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { DashboardAnalytics } from '../../../core/models/api.models';
import { MonochromeChartComponent } from '../../../shared/components/monochrome-chart.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [FormsModule, MonochromeChartComponent, SkeletonLoaderComponent, CompactNumberPipe],
  template: `
    <div class="space-y-7">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Deep Telemetry</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Traffic &amp; Adoption Analytics</h2>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="glass-surface rounded-full p-1 flex gap-1">
            @for (g of ['daily', 'weekly', 'monthly', 'yearly']; track g) {
              <button
                type="button"
                (click)="granularity = g; load()"
                class="px-3 py-1 rounded-full text-xs capitalize cursor-pointer"
                [class]="granularity === g ? 'bg-[#181A1B] text-[#F4F4F1]' : 'text-[#454849]'"
              >
                {{ g }}
              </button>
            }
          </div>

          <select [(ngModel)]="dataScope" (ngModelChange)="load()" class="glass-input !w-auto !py-1.5 text-xs">
            <option value="all">All Telemetry</option>
            <option value="live">Live Only</option>
            <option value="sample">Sample Only</option>
          </select>
        </div>
      </div>

      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else if (data(); as d) {
        <div class="grid lg:grid-cols-2 gap-6">
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-base font-semibold text-[#181A1B]">Website Visits ({{ granularity }})</h3>
            <app-monochrome-chart [data]="d.visitSeries" type="area"></app-monochrome-chart>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-base font-semibold text-[#181A1B]">Downloads Trend ({{ granularity }})</h3>
            <app-monochrome-chart [data]="d.downloadSeries" type="area"></app-monochrome-chart>
          </div>
        </div>

        <div class="grid lg:grid-cols-2 gap-6">
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-base font-semibold text-[#181A1B]">User Registrations ({{ granularity }})</h3>
            <app-monochrome-chart [data]="d.registrationSeries" type="area"></app-monochrome-chart>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-base font-semibold text-[#181A1B]">Top Downloaded Applications</h3>
            <app-monochrome-chart [data]="topAppSeries(d)" type="bar"></app-monochrome-chart>
          </div>
        </div>

        <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-[#454849]">Visitors by Country</h3>
            <div class="space-y-2.5 text-xs">
              @for (item of d.traffic.countries; track item.label) {
                <div class="flex justify-between">
                  <span>{{ item.label }}</span>
                  <span class="font-mono">{{ item.count }} ({{ item.percentage }}%)</span>
                </div>
              }
            </div>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-[#454849]">Visitors by City</h3>
            <div class="space-y-2.5 text-xs">
              @for (item of d.traffic.cities; track item.label) {
                <div class="flex justify-between">
                  <span>{{ item.label }}</span>
                  <span class="font-mono">{{ item.count }} ({{ item.percentage }}%)</span>
                </div>
              }
            </div>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-[#454849]">Operating Systems</h3>
            <div class="space-y-2.5 text-xs">
              @for (item of d.traffic.operatingSystems; track item.label) {
                <div class="flex justify-between">
                  <span>{{ item.label }}</span>
                  <span class="font-mono">{{ item.count }} ({{ item.percentage }}%)</span>
                </div>
              }
            </div>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-[#454849]">Browsers</h3>
            <div class="space-y-2.5 text-xs">
              @for (item of d.traffic.browsers; track item.label) {
                <div class="flex justify-between">
                  <span>{{ item.label }}</span>
                  <span class="font-mono">{{ item.count }} ({{ item.percentage }}%)</span>
                </div>
              }
            </div>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-[#454849]">Device Types</h3>
            <div class="space-y-2.5 text-xs">
              @for (item of d.traffic.devices; track item.label) {
                <div class="flex justify-between">
                  <span>{{ item.label }}</span>
                  <span class="font-mono">{{ item.count }} ({{ item.percentage }}%)</span>
                </div>
              }
            </div>
          </div>
          <div class="glass-card p-6 space-y-3">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-[#454849]">Least Downloaded Apps</h3>
            <div class="space-y-2.5 text-xs">
              @for (app of d.leastDownloaded; track app.applicationId) {
                <div class="flex justify-between">
                  <span>{{ app.name }}</span>
                  <span class="font-mono">{{ app.totalDownloads | compactNumber }}</span>
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminAnalyticsComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  readonly loading = signal(true);
  readonly data = signal<DashboardAnalytics | null>(null);

  granularity = 'monthly';
  dataScope = 'all';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.adminApi.getDashboardAnalytics({ granularity: this.granularity, dataScope: this.dataScope }).subscribe({
      next: (res) => {
        this.data.set(res.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  topAppSeries(d: DashboardAnalytics) {
    return d.mostDownloaded.map((a) => ({ label: a.name, value: a.totalDownloads, secondaryValue: 0 }));
  }
}
