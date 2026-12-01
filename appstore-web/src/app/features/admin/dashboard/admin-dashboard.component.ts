import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { DashboardAnalytics, SecurityOverview } from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { GlassSelectComponent, GlassSelectOption } from '../../../shared/components/glass-select.component';
import { MonochromeChartComponent } from '../../../shared/components/monochrome-chart.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { AnimatedCounterDirective, CursorSpotlightDirective } from '../../../shared/directives/motion.directives';
import { CompactNumberPipe, RelativeTimePipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    AppIconComponent,
    GlassSelectComponent,
    MonochromeChartComponent,
    SkeletonLoaderComponent,
    AnimatedCounterDirective,
    CursorSpotlightDirective,
    CompactNumberPipe,
    RelativeTimePipe,
  ],
  template: `
    <div class="space-y-8">
      <!-- Header + Filters + Data Origin Indicator -->
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2.5 mb-1">
            <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Executive Overview</span>
            @if (data(); as d) {
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[#E8E9E7] border border-[#C5C8C7] text-[#252728]">
                {{ d.liveRecordCount }} live &middot; {{ d.sampleRecordCount }} sample telemetry
              </span>
            }
          </div>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Analytics Dashboard</h2>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <!-- Granularity Toggle -->
          <div class="glass-surface rounded-full p-1 flex items-center gap-1">
            @for (g of ['daily', 'weekly', 'monthly', 'yearly']; track g) {
              <button
                type="button"
                (click)="granularity = g; loadDashboard()"
                class="px-3 py-1 rounded-full text-xs capitalize transition-all cursor-pointer"
                [class]="granularity === g ? 'bg-[#181A1B] text-[#F4F4F1]' : 'text-[#454849] hover:text-[#181A1B]'"
              >
                {{ g }}
              </button>
            }
          </div>

          <!-- Sample vs Live Telemetry Scope -->
          <div class="w-52">
            <app-glass-select
              [options]="dataScopeOptions"
              [value]="dataScope"
              (valueChange)="dataScope = $event; loadDashboard()"
              ariaLabel="Telemetry scope"
            ></app-glass-select>
          </div>

          <input type="date" [(ngModel)]="fromDate" (change)="loadDashboard()" class="glass-input !w-auto !py-1.5 text-xs" title="From date" />
          <input type="date" [(ngModel)]="toDate" (change)="loadDashboard()" class="glass-input !w-auto !py-1.5 text-xs" title="To date" />

          <button type="button" (click)="exportActivitiesCsv()" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">
            <app-icon name="download" [size]="13"></app-icon>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      @if (loading()) {
        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          @for (s of [1,2,3,4,5,6,7,8]; track s) { <app-skeleton-loader variant="kpi"></app-skeleton-loader> }
        </div>
      } @else if (data(); as dash) {
        <!-- 8 Glass KPI Cards -->
        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          @for (kpi of dash.kpis; track kpi.key) {
            <div appCursorSpotlight class="glass-card p-5 flex flex-col justify-between">
              <div class="flex items-start justify-between gap-3">
                <span class="text-xs font-medium text-[#454849]">{{ kpi.label }}</span>
                <div class="w-9 h-9 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B] shrink-0">
                  <app-icon [name]="kpiIcon(kpi.key)" [size]="16"></app-icon>
                </div>
              </div>

              <div class="my-3 flex items-baseline justify-between gap-2">
                <span class="text-3xl font-semibold font-mono tracking-tight text-[#181A1B]" [appAnimatedCounter]="kpi.value">
                  {{ kpi.value }}
                </span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-mono border"
                  [class]="kpi.trendDirection === 'up'
                    ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                    : 'bg-[#E8E9E7] text-[#454849] border-[#C5C8C7]'"
                >
                  {{ kpi.growthPercent > 0 ? '+' : '' }}{{ kpi.growthPercent }}%
                </span>
              </div>

              <p class="text-[11px] text-[#454849]">{{ kpi.subtitle }}</p>
            </div>
          }
        </div>

        <!-- Live Bot & Threat Monitor Bar -->
        @if (securityOverview(); as sec) {
          <div class="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border"
            [class]="sec.openCriticalHighCount > 0 ? 'border-[#181A1B]/50' : 'border-[#C5C8C7]'">
            <div class="flex items-center gap-4">
              <div class="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                [class]="sec.openCriticalHighCount > 0 ? 'bg-[#181A1B] text-[#F4F4F1]' : 'bg-[#E8E9E7] text-[#181A1B]'">
                <app-icon name="shield" [size]="20"></app-icon>
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-semibold text-[#181A1B]">Bot &amp; Suspicious Activity Detector</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-mono"
                    [class]="sec.settings.enabled ? 'bg-[#181A1B] text-[#F4F4F1]' : 'bg-[#E8E9E7] text-[#454849]'">
                    {{ sec.settings.enabled ? 'Active' : 'Paused' }}
                  </span>
                </div>
                <p class="text-xs text-[#454849] mt-0.5">
                  {{ sec.totalEvents }} detections logged &middot; {{ sec.blockedRequestsCount }} blocked &middot; {{ sec.openCriticalHighCount }} open severe alerts &middot; {{ sec.activeBlockedIpsCount }} blocked IPs
                </p>
              </div>
            </div>
            <a routerLink="/admin/security" class="btn-pill-glass !text-xs shrink-0 self-start sm:self-auto">
              <span>Inspect Bot Detector</span>
              <app-icon name="arrow-right" [size]="14"></app-icon>
            </a>
          </div>
        }

        <!-- Primary Charts Row: Website Visits + Download Trends -->
        <div class="grid lg:grid-cols-2 gap-6">
          <div class="glass-card p-6 space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-[10px] uppercase tracking-widest text-[#454849]">A. Traffic Telemetry</span>
                <h3 class="text-base font-semibold text-[#181A1B]">Website Visits ({{ granularity }})</h3>
              </div>
              <a routerLink="/admin/analytics" class="text-xs text-[#252728] hover:underline">Deep Dive</a>
            </div>
            <app-monochrome-chart [data]="dash.visitSeries" type="area"></app-monochrome-chart>
          </div>

          <div class="glass-card p-6 space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-[10px] uppercase tracking-widest text-[#454849]">B. Distribution</span>
                <h3 class="text-base font-semibold text-[#181A1B]">Application Downloads ({{ granularity }})</h3>
              </div>
              <span class="text-xs font-mono text-[#454849]">{{ dash.categoryDownloads.length }} categories</span>
            </div>
            <app-monochrome-chart [data]="dash.downloadSeries" type="area"></app-monochrome-chart>
          </div>
        </div>

        <!-- Secondary Row: Registrations & Active Split + Downloads by Category -->
        <div class="grid lg:grid-cols-12 gap-6">
          <div class="lg:col-span-6 glass-card p-6 space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-[10px] uppercase tracking-widest text-[#454849]">C. Member Growth</span>
                <h3 class="text-base font-semibold text-[#181A1B]">Registered Users Trend</h3>
              </div>
              <div class="flex gap-3 text-xs font-mono">
                <span class="text-[#181A1B]">{{ dash.activeUsersCount }} active</span>
                <span class="text-[#A8AAA7]">{{ dash.inactiveUsersCount }} inactive</span>
              </div>
            </div>
            <app-monochrome-chart [data]="dash.registrationSeries" type="area"></app-monochrome-chart>
          </div>

          <div class="lg:col-span-6 glass-card p-6 space-y-4">
            <div>
              <span class="text-[10px] uppercase tracking-widest text-[#454849]">B. Category Mix</span>
              <h3 class="text-base font-semibold text-[#181A1B]">Downloads by Category</h3>
            </div>
            <div class="space-y-3">
              @for (cat of dash.categoryDownloads; track cat.categoryId) {
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-medium text-[#181A1B]">{{ cat.categoryName }} ({{ cat.appCount }})</span>
                    <span class="font-mono text-[#454849]">{{ cat.totalDownloads | compactNumber }} ({{ cat.sharePercent }}%)</span>
                  </div>
                  <div class="h-2 rounded-full bg-[#E8E9E7] overflow-hidden">
                    <div class="h-full rounded-full bg-[#252728]" [style.width.%]="cat.sharePercent"></div>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>

        <!-- D. Traffic Analytics Breakdown -->
        <div class="glass-card p-6 space-y-5">
          <div>
            <span class="text-[10px] uppercase tracking-widest text-[#454849]">D. Telemetry Breakdown</span>
            <h3 class="text-lg font-semibold text-[#181A1B]">Traffic Analytics (Geography, OS, Browser, Device)</h3>
          </div>
          <div class="grid sm:grid-cols-2 lg:grid-cols-5 gap-6">
            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wider text-[#454849] mb-3">Countries</h4>
              <div class="space-y-2 text-xs">
                @for (item of dash.traffic.countries.slice(0, 5); track item.label) {
                  <div class="flex justify-between">
                    <span class="truncate pr-2 text-[#252728]">{{ item.label }}</span>
                    <span class="font-mono text-[#454849]">{{ item.percentage }}%</span>
                  </div>
                }
              </div>
            </div>
            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wider text-[#454849] mb-3">Cities</h4>
              <div class="space-y-2 text-xs">
                @for (item of dash.traffic.cities.slice(0, 5); track item.label) {
                  <div class="flex justify-between">
                    <span class="truncate pr-2 text-[#252728]">{{ item.label }}</span>
                    <span class="font-mono text-[#454849]">{{ item.count }}</span>
                  </div>
                }
              </div>
            </div>
            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wider text-[#454849] mb-3">Operating Systems</h4>
              <div class="space-y-2 text-xs">
                @for (item of dash.traffic.operatingSystems.slice(0, 5); track item.label) {
                  <div class="flex justify-between">
                    <span class="truncate pr-2 text-[#252728]">{{ item.label }}</span>
                    <span class="font-mono text-[#454849]">{{ item.percentage }}%</span>
                  </div>
                }
              </div>
            </div>
            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wider text-[#454849] mb-3">Browsers</h4>
              <div class="space-y-2 text-xs">
                @for (item of dash.traffic.browsers.slice(0, 5); track item.label) {
                  <div class="flex justify-between">
                    <span class="truncate pr-2 text-[#252728]">{{ item.label }}</span>
                    <span class="font-mono text-[#454849]">{{ item.percentage }}%</span>
                  </div>
                }
              </div>
            </div>
            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wider text-[#454849] mb-3">Devices &amp; IP Loc</h4>
              <div class="space-y-2 text-xs">
                @for (item of dash.traffic.devices; track item.label) {
                  <div class="flex justify-between">
                    <span class="truncate pr-2 text-[#252728]">{{ item.label }}</span>
                    <span class="font-mono text-[#454849]">{{ item.percentage }}%</span>
                  </div>
                }
              </div>
            </div>
          </div>
        </div>

        <!-- Most Downloaded Ranked Table + Least Downloaded & Recent Activities -->
        <div class="grid lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 glass-card p-6 space-y-4 overflow-x-auto">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-semibold text-[#181A1B]">Most Downloaded Applications</h3>
              <a routerLink="/admin/applications" class="text-xs text-[#252728] hover:underline">Manage All</a>
            </div>
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-[#D9DADB] text-[10px] uppercase tracking-wider text-[#454849]">
                  <th class="py-2.5 pr-3">Rank</th>
                  <th class="py-2.5 pr-3">Application</th>
                  <th class="py-2.5 pr-3">Category</th>
                  <th class="py-2.5 pr-3">Version</th>
                  <th class="py-2.5 pr-3 text-right">Downloads</th>
                  <th class="py-2.5 pr-3 text-right">Rating</th>
                  <th class="py-2.5 text-right">Trend</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#D9DADB]/60">
                @for (app of dash.mostDownloaded; track app.applicationId) {
                  <tr class="hover:bg-white/45 transition-colors">
                    <td class="py-3 pr-3 font-mono font-semibold text-[#181A1B]">#{{ app.rank }}</td>
                    <td class="py-3 pr-3">
                      <div class="flex items-center gap-2.5">
                        <img [src]="app.logoUrl" [alt]="app.name" class="w-7 h-7 rounded-lg object-cover bg-[#E8E9E7]" />
                        <span class="font-medium text-[#181A1B]">{{ app.name }}</span>
                      </div>
                    </td>
                    <td class="py-3 pr-3 text-[#454849]">{{ app.categoryName }}</td>
                    <td class="py-3 pr-3 font-mono text-[#454849]">v{{ app.version }}</td>
                    <td class="py-3 pr-3 text-right font-mono font-semibold text-[#181A1B]">{{ app.totalDownloads | compactNumber }}</td>
                    <td class="py-3 pr-3 text-right font-mono">{{ app.averageRating.toFixed(1) }}</td>
                    <td class="py-3 text-right font-mono text-[#252728]">+{{ app.downloadTrendPercent }}%</td>
                  </tr>
                }
              </tbody>
            </table>

            <!-- Least Downloaded Highlight -->
            @if (dash.leastDownloaded.length > 0) {
              <div class="pt-4 border-t border-[#D9DADB]">
                <span class="text-[10px] uppercase tracking-wider text-[#454849] block mb-2">Least Downloaded (Discovery Candidates)</span>
                <div class="flex flex-wrap gap-2">
                  @for (low of dash.leastDownloaded; track low.applicationId) {
                    <span class="px-3 py-1 rounded-full bg-white/65 border border-[#C5C8C7] text-[11px] font-mono text-[#252728]">
                      {{ low.name }} · {{ low.totalDownloads | compactNumber }}
                    </span>
                  }
                </div>
              </div>
            }
          </div>

          <!-- Recent Activities Feed -->
          <div class="lg:col-span-5 glass-card p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-semibold text-[#181A1B]">Recent Activities</h3>
              <span class="text-[11px] font-mono text-[#454849]">{{ dash.recentActivities.length }} events</span>
            </div>
            <div class="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              @for (act of dash.recentActivities; track $index) {
                <div class="p-3.5 rounded-2xl bg-white/60 border border-[#D9DADB] flex items-start justify-between gap-3">
                  <div class="space-y-0.5 min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#E8E9E7] text-[#252728]">
                        {{ act.type }}
                      </span>
                      @if (act.isSampleData) {
                        <span class="text-[9px] uppercase tracking-wider text-[#A8AAA7]">Sample</span>
                      } @else {
                        <span class="text-[9px] uppercase tracking-wider font-semibold text-[#181A1B]">Live</span>
                      }
                    </div>
                    <p class="text-xs font-semibold text-[#181A1B] truncate">{{ act.title }}</p>
                    <p class="text-[11px] text-[#454849] leading-snug">{{ act.description }}</p>
                  </div>
                  <span class="text-[10px] font-mono text-[#A8AAA7] shrink-0">{{ act.occurredAt | relativeTime }}</span>
                </div>
              } @empty {
                <p class="text-xs text-[#454849]">No activity in this date filter.</p>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminDashboardComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly data = signal<DashboardAnalytics | null>(null);
  readonly securityOverview = signal<SecurityOverview | null>(null);

  granularity = 'daily';
  dataScope = 'all';
  readonly dataScopeOptions: GlassSelectOption[] = [
    { value: 'all', label: 'All Telemetry (Live + Sample)' },
    { value: 'live', label: 'Live Real Events Only' },
    { value: 'sample', label: 'Sample Baseline Only' },
  ];
  fromDate = '';
  toDate = '';

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.adminApi.getSecurityOverview(this.dataScope).subscribe({
      next: (res) => {
        if (res.success && res.data) this.securityOverview.set(res.data);
      },
    });
    this.adminApi
      .getDashboardAnalytics({
        granularity: this.granularity,
        dataScope: this.dataScope,
        from: this.fromDate || undefined,
        to: this.toDate || undefined,
      })
      .subscribe({
        next: (res) => {
          this.data.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Failed to load dashboard telemetry');
        },
      });
  }

  exportActivitiesCsv(): void {
    this.adminApi
      .downloadExportReport({
        reportType: 'downloads',
        format: 'csv',
        dataScope: this.dataScope,
        from: this.fromDate || undefined,
        to: this.toDate || undefined,
      })
      .subscribe({
        next: (blob) => {
          this.adminApi.saveBlobFile(blob, `dashboard-activity-${new Date().toISOString().slice(0, 10)}.csv`);
          this.toast.success('Activity CSV exported');
        },
      });
  }

  kpiIcon(key: string): string {
    switch (key) {
      case 'total_apps': return 'layers';
      case 'total_downloads': return 'download';
      case 'registered_users': return 'users';
      case 'website_visits': return 'eye';
      case 'total_reviews': return 'star';
      case 'published_apps': return 'check';
      case 'pending_apps': return 'alert';
      case 'support_queries': return 'message';
      default: return 'grid';
    }
  }
}
