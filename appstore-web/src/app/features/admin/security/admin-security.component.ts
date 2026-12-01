import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  BlockedIpRule,
  BotDetectorSettings,
  PaginationMeta,
  SecurityEventItem,
  SecurityOverview,
} from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { MonochromeChartComponent } from '../../../shared/components/monochrome-chart.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { AnimatedCounterDirective } from '../../../shared/directives/motion.directives';
import { RelativeTimePipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-admin-security',
  standalone: true,
  imports: [
    FormsModule,
    AppIconComponent,
    MonochromeChartComponent,
    SkeletonLoaderComponent,
    AnimatedCounterDirective,
    RelativeTimePipe,
  ],
  template: `
    <div class="space-y-8">
      <!-- Header + Scope Filters -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Automated Threat Prevention</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Bot &amp; Suspicious Activity Detector</h2>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <select [(ngModel)]="dataScope" (ngModelChange)="reloadAll()" class="glass-input !w-auto !py-1.5 text-xs">
            <option value="all">All Telemetry (Live + Sample)</option>
            <option value="live">Live Detections Only</option>
            <option value="sample">Sample Baseline Only</option>
          </select>

          <button type="button" (click)="reloadAll()" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">
            <span>Refresh Feed</span>
          </button>
        </div>
      </div>

      @if (loadingOverview()) {
        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          @for (s of [1,2,3,4]; track s) { <app-skeleton-loader variant="kpi"></app-skeleton-loader> }
        </div>
      } @else if (overview(); as ov) {
        <!-- 4 Security KPI Cards -->
        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div class="glass-card p-5 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-3">
              <span class="text-xs font-medium text-[#454849]">Total Detections</span>
              <div class="w-9 h-9 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B]">
                <app-icon name="shield" [size]="16"></app-icon>
              </div>
            </div>
            <div class="my-3 flex items-baseline justify-between">
              <span class="text-3xl font-semibold font-mono text-[#181A1B]" [appAnimatedCounter]="ov.totalEvents">{{ ov.totalEvents }}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#E8E9E7] border border-[#C5C8C7] text-[#252728]">
                {{ ov.detectionsLast24Hours }} in 24h
              </span>
            </div>
            <p class="text-[11px] text-[#454849]">Probes, honeypots, bursts &amp; logins</p>
          </div>

          <div class="glass-card p-5 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-3">
              <span class="text-xs font-medium text-[#454849]">Blocked Attempts</span>
              <div class="w-9 h-9 rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center">
                <app-icon name="lock" [size]="16"></app-icon>
              </div>
            </div>
            <div class="my-3 flex items-baseline justify-between">
              <span class="text-3xl font-semibold font-mono text-[#181A1B]" [appAnimatedCounter]="ov.blockedRequestsCount">{{ ov.blockedRequestsCount }}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#181A1B] text-[#F4F4F1]">
                {{ ov.challengedCount }} challenged
              </span>
            </div>
            <p class="text-[11px] text-[#454849]">Rejected automatically before execution</p>
          </div>

          <div class="glass-card p-5 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-3">
              <span class="text-xs font-medium text-[#454849]">Open High / Critical</span>
              <div class="w-9 h-9 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B]">
                <app-icon name="alert" [size]="16"></app-icon>
              </div>
            </div>
            <div class="my-3 flex items-baseline justify-between">
              <span class="text-3xl font-semibold font-mono text-[#181A1B]" [appAnimatedCounter]="ov.openCriticalHighCount">{{ ov.openCriticalHighCount }}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#E8E9E7] border border-[#C5C8C7] text-[#252728]">
                {{ ov.openCriticalHighCount > 0 ? 'Action Needed' : 'Clear' }}
              </span>
            </div>
            <p class="text-[11px] text-[#454849]">Unresolved severe security incidents</p>
          </div>

          <div class="glass-card p-5 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-3">
              <span class="text-xs font-medium text-[#454849]">Active IP Blocklist</span>
              <div class="w-9 h-9 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B]">
                <app-icon name="globe" [size]="16"></app-icon>
              </div>
            </div>
            <div class="my-3 flex items-baseline justify-between">
              <span class="text-3xl font-semibold font-mono text-[#181A1B]" [appAnimatedCounter]="ov.activeBlockedIpsCount">{{ ov.activeBlockedIpsCount }}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-mono"
                [class]="settingsForm.enabled ? 'bg-[#181A1B] text-[#F4F4F1]' : 'bg-[#E8E9E7] text-[#454849]'">
                {{ settingsForm.enabled ? 'Shield Active' : 'Paused' }}
              </span>
            </div>
            <p class="text-[11px] text-[#454849]">IP addresses currently denied access</p>
          </div>
        </div>

        <!-- Chart + Detector Rules Config -->
        <div class="grid lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 glass-card p-6 space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-[10px] uppercase tracking-widest text-[#454849]">7-Day Activity</span>
                <h3 class="text-base font-semibold text-[#181A1B]">Suspicious Traffic &amp; Bot Detections</h3>
              </div>
              <div class="flex flex-wrap gap-1.5">
                @for (item of ov.byEventType; track item.label) {
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[#E8E9E7] border border-[#C5C8C7]">
                    {{ item.label }}: {{ item.count }}
                  </span>
                }
              </div>
            </div>
            <app-monochrome-chart [data]="ov.trendSeries" type="bar"></app-monochrome-chart>
          </div>

          <div class="lg:col-span-5 glass-card p-6 space-y-4">
            <div>
              <span class="text-[10px] uppercase tracking-widest text-[#454849]">Detection Policy</span>
              <h3 class="text-base font-semibold text-[#181A1B]">Bot Detector Thresholds</h3>
            </div>

            <div class="space-y-3 text-xs">
              <label class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/55 border border-[#D9DADB] cursor-pointer">
                <span class="font-medium text-[#181A1B]">Enable Real-Time Bot Detector</span>
                <input type="checkbox" [(ngModel)]="settingsForm.enabled" class="accent-[#181A1B]" />
              </label>

              <label class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/55 border border-[#D9DADB] cursor-pointer">
                <span class="font-medium text-[#181A1B]">Auto-Block External Critical IPs (24h)</span>
                <input type="checkbox" [(ngModel)]="settingsForm.autoBlockOnCritical" class="accent-[#181A1B]" />
              </label>

              <label class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/55 border border-[#D9DADB] cursor-pointer">
                <span class="font-medium text-[#181A1B]">Trigger Verification Challenge on Anomalies</span>
                <input type="checkbox" [(ngModel)]="settingsForm.challengeEnabled" class="accent-[#181A1B]" />
              </label>

              <div class="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label class="block text-[11px] font-medium text-[#454849] mb-1">Max Failed Logins (2m)</label>
                  <input type="number" min="3" max="25" [(ngModel)]="settingsForm.failedLoginThreshold" class="glass-input !py-1.5 font-mono text-xs" />
                </div>
                <div>
                  <label class="block text-[11px] font-medium text-[#454849] mb-1">Global Limit (req/min)</label>
                  <input type="number" min="30" max="1000" [(ngModel)]="settingsForm.maxRequestsPerMinute" class="glass-input !py-1.5 font-mono text-xs" />
                </div>
              </div>
            </div>

            <div class="flex justify-end pt-2">
              <button type="button" (click)="saveSettings()" [disabled]="savingSettings()" class="btn-pill-primary !text-xs">
                {{ savingSettings() ? 'Saving...' : 'Save Detector Rules' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Security Events Table -->
      <div class="glass-card p-6 space-y-5">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span class="text-[10px] uppercase tracking-widest text-[#454849]">Incident Log</span>
            <h3 class="text-lg font-semibold text-[#181A1B]">Detected Suspicious Activity</h3>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              [(ngModel)]="search"
              (ngModelChange)="page = 1; loadEvents()"
              placeholder="Search IP, path, email..."
              class="glass-input !w-52 !py-1.5 text-xs"
            />
            <select [(ngModel)]="severityFilter" (ngModelChange)="page = 1; loadEvents()" class="glass-input !w-auto !py-1.5 text-xs">
              <option value="">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
            <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; loadEvents()" class="glass-input !w-auto !py-1.5 text-xs">
              <option value="">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Investigating">Investigating</option>
              <option value="Resolved">Resolved</option>
              <option value="FalsePositive">False Positive</option>
            </select>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-[#D9DADB] text-[10px] uppercase tracking-widest text-[#454849]">
                <th class="py-3 pr-3">Severity / Risk</th>
                <th class="py-3 px-3">Event &amp; Endpoint</th>
                <th class="py-3 px-3">Source IP &amp; Signals</th>
                <th class="py-3 px-3">Action</th>
                <th class="py-3 px-3">Status</th>
                <th class="py-3 pl-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#D9DADB]/60 text-xs">
              @for (ev of events(); track ev.id) {
                <tr class="hover:bg-white/45 align-top">
                  <td class="py-3.5 pr-3 whitespace-nowrap">
                    <span
                      class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono border"
                      [class]="ev.severity === 'Critical'
                        ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                        : ev.severity === 'High'
                        ? 'bg-[#454849] text-[#F4F4F1] border-[#454849]'
                        : 'bg-[#E8E9E7] text-[#252728] border-[#C5C8C7]'"
                    >
                      {{ ev.severity }} · {{ ev.riskScore }}
                    </span>
                    <span class="block text-[10px] text-[#454849] mt-1 font-mono">{{ ev.detectedAt | relativeTime }}</span>
                  </td>

                  <td class="py-3.5 px-3 max-w-xs">
                    <p class="font-semibold text-[#181A1B]">{{ ev.eventType }}</p>
                    <p class="font-mono text-[11px] text-[#454849] break-all">{{ ev.requestMethod }} {{ ev.requestPath }}</p>
                    <p class="text-[11px] text-[#454849] mt-1 leading-snug">{{ ev.details }}</p>
                  </td>

                  <td class="py-3.5 px-3 max-w-xs">
                    <p class="font-mono font-medium text-[#181A1B]">{{ ev.ipAddress }}</p>
                    @if (ev.targetEmail) {
                      <p class="text-[10px] text-[#454849] font-mono">Target: {{ ev.targetEmail }}</p>
                    }
                    <div class="flex flex-wrap gap-1 mt-1.5">
                      @for (sig of ev.signals; track $index) {
                        <span class="px-2 py-0.5 rounded-md bg-[#E8E9E7]/85 text-[10px] text-[#252728]">{{ sig }}</span>
                      }
                    </div>
                  </td>

                  <td class="py-3.5 px-3 whitespace-nowrap">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white border border-[#C5C8C7] text-[#181A1B]">
                      {{ ev.actionTaken }}
                    </span>
                  </td>

                  <td class="py-3.5 px-3 whitespace-nowrap">
                    <select
                      [ngModel]="ev.status"
                      (ngModelChange)="changeStatus(ev, $event)"
                      class="glass-input !w-auto !py-1 !px-2 text-[11px]"
                    >
                      <option value="Open">Open</option>
                      <option value="Investigating">Investigating</option>
                      <option value="Resolved">Resolved</option>
                      <option value="FalsePositive">FalsePositive</option>
                    </select>
                  </td>

                  <td class="py-3.5 pl-3 text-right whitespace-nowrap">
                    @if (ev.ipAddress && ev.ipAddress !== '127.0.0.1' && ev.ipAddress !== '::1') {
                      <button
                        type="button"
                        (click)="quickBlockIp(ev)"
                        class="btn-pill-glass !py-1 !px-2.5 !text-[11px]"
                      >
                        Block IP
                      </button>
                    } @else {
                      <span class="text-[10px] font-mono text-[#A8AAA7]">Localhost</span>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="py-8 text-center text-xs text-[#454849]">No matching security detections recorded.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (pagination(); as pg) {
          @if (pg.totalPages > 1) {
            <div class="flex items-center justify-between pt-3 border-t border-[#D9DADB] text-xs">
              <span class="text-[#454849]">Page {{ pg.page }} of {{ pg.totalPages }} ({{ pg.totalCount }} events)</span>
              <div class="flex gap-2">
                <button type="button" [disabled]="!pg.hasPreviousPage" (click)="page = page - 1; loadEvents()" class="btn-pill-glass !py-1 !px-3 !text-xs">Previous</button>
                <button type="button" [disabled]="!pg.hasNextPage" (click)="page = page + 1; loadEvents()" class="btn-pill-glass !py-1 !px-3 !text-xs">Next</button>
              </div>
            </div>
          }
        }
      </div>

      <!-- Blocked IP Rules Management -->
      <div class="glass-card p-6 space-y-5">
        <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span class="text-[10px] uppercase tracking-widest text-[#454849]">Access Control</span>
            <h3 class="text-lg font-semibold text-[#181A1B]">Blocked IP Rules</h3>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <input type="text" [(ngModel)]="newBlockIp" placeholder="IP Address (e.g. 203.0.113.50)" class="glass-input !w-52 !py-1.5 text-xs font-mono" />
            <input type="text" [(ngModel)]="newBlockReason" placeholder="Block reason..." class="glass-input !w-56 !py-1.5 text-xs" />
            <input type="number" min="1" [(ngModel)]="newBlockHours" placeholder="Hours (blank=perm)" class="glass-input !w-36 !py-1.5 text-xs font-mono" />
            <button type="button" (click)="addIpBlock()" class="btn-pill-primary !py-1.5 !px-4 !text-xs">
              Block IP
            </button>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (rule of blockedIps(); track rule.id) {
            <div class="p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3"
              [class]="rule.isActive ? 'bg-white/75 border-[#C5C8C7]' : 'bg-[#E8E9E7]/45 border-[#D9DADB] opacity-65'">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-sm font-semibold text-[#181A1B]">{{ rule.ipAddress }}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-mono"
                    [class]="rule.isActive ? 'bg-[#181A1B] text-[#F4F4F1]' : 'bg-[#E8E9E7] text-[#454849]'">
                    {{ rule.isActive ? 'Active' : 'Inactive' }}
                  </span>
                </div>
                <p class="text-xs text-[#454849] leading-snug">{{ rule.reason }}</p>
              </div>
              <div class="flex items-center justify-between pt-2 border-t border-[#D9DADB] text-[11px] font-mono text-[#454849]">
                <span>{{ rule.hitCount }} blocked hits</span>
                @if (rule.isActive) {
                  <button type="button" (click)="unblock(rule)" class="text-[#181A1B] underline font-sans font-medium cursor-pointer">
                    Unblock
                  </button>
                } @else {
                  <span>Expired / Removed</span>
                }
              </div>
            </div>
          } @empty {
            <p class="text-xs text-[#454849] col-span-full py-4 text-center">No IP block rules configured.</p>
          }
        </div>
      </div>
    </div>
  `,
})
export class AdminSecurityComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly loadingOverview = signal(true);
  readonly savingSettings = signal(false);
  readonly overview = signal<SecurityOverview | null>(null);
  readonly events = signal<SecurityEventItem[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly blockedIps = signal<BlockedIpRule[]>([]);

  dataScope = 'all';
  search = '';
  severityFilter = '';
  statusFilter = '';
  page = 1;

  settingsForm: BotDetectorSettings = {
    enabled: true,
    autoBlockOnCritical: true,
    challengeEnabled: true,
    failedLoginThreshold: 5,
    maxRequestsPerMinute: 120,
  };

  newBlockIp = '';
  newBlockReason = '';
  newBlockHours: number | null = null;

  ngOnInit(): void {
    this.reloadAll();
  }

  reloadAll(): void {
    this.loadingOverview.set(true);
    this.adminApi.getSecurityOverview(this.dataScope).subscribe({
      next: (res) => {
        this.loadingOverview.set(false);
        if (res.success && res.data) {
          this.overview.set(res.data);
          this.settingsForm = { ...res.data.settings };
        }
      },
      error: () => this.loadingOverview.set(false),
    });
    this.loadEvents();
    this.loadBlockedIps();
  }

  loadEvents(): void {
    this.adminApi
      .getSecurityEvents({
        page: this.page,
        pageSize: 10,
        search: this.search,
        severity: this.severityFilter,
        status: this.statusFilter,
        dataScope: this.dataScope,
      })
      .subscribe({
        next: (res) => {
          if (res.success && res.data) {
            this.events.set(res.data);
            this.pagination.set(res.pagination ?? null);
          }
        },
      });
  }

  loadBlockedIps(): void {
    this.adminApi.getBlockedIps().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.blockedIps.set(res.data);
        }
      },
    });
  }

  saveSettings(): void {
    this.savingSettings.set(true);
    this.adminApi.updateBotDetectorSettings(this.settingsForm).subscribe({
      next: (res) => {
        this.savingSettings.set(false);
        if (res.data) this.settingsForm = { ...res.data };
        this.toast.success('Bot detector rules saved');
      },
      error: () => {
        this.savingSettings.set(false);
        this.toast.error('Failed to save rules');
      },
    });
  }

  changeStatus(ev: SecurityEventItem, nextStatus: 'Open' | 'Investigating' | 'Resolved' | 'FalsePositive'): void {
    this.adminApi.updateSecurityEventStatus(ev.id, nextStatus).subscribe({
      next: () => {
        this.toast.success(`Incident #${ev.id} marked ${nextStatus}`);
        this.reloadAll();
      },
      error: () => this.toast.error('Could not update event status'),
    });
  }

  quickBlockIp(ev: SecurityEventItem): void {
    this.adminApi
      .blockIp({
        ipAddress: ev.ipAddress,
        reason: `Blocked from ${ev.eventType} alert on ${ev.requestPath}`,
        severity: ev.severity,
        durationHours: 24,
      })
      .subscribe({
        next: () => {
          this.toast.success(`Blocked IP ${ev.ipAddress} for 24h`);
          this.reloadAll();
        },
        error: () => this.toast.error('Unable to block IP'),
      });
  }

  addIpBlock(): void {
    if (!this.newBlockIp.trim() || !this.newBlockReason.trim()) {
      this.toast.error('Provide both IP address and reason');
      return;
    }
    this.adminApi
      .blockIp({
        ipAddress: this.newBlockIp.trim(),
        reason: this.newBlockReason.trim(),
        severity: 'High',
        durationHours: this.newBlockHours,
      })
      .subscribe({
        next: () => {
          this.toast.success(`IP ${this.newBlockIp.trim()} blocked`);
          this.newBlockIp = '';
          this.newBlockReason = '';
          this.newBlockHours = null;
          this.reloadAll();
        },
        error: () => this.toast.error('Unable to create block rule'),
      });
  }

  unblock(rule: BlockedIpRule): void {
    this.adminApi.unblockIp(rule.id).subscribe({
      next: () => {
        this.toast.success(`Removed block for ${rule.ipAddress}`);
        this.reloadAll();
      },
      error: () => this.toast.error('Unable to unblock IP'),
    });
  }
}
