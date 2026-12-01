import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AdminUserDetail, AdminUserListItem, PaginationMeta } from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [DatePipe, FormsModule, AppIconComponent, SkeletonLoaderComponent],
  template: `
    <div class="space-y-7">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Member Directory</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Registered Users</h2>
        </div>
        <div class="flex gap-2">
          <button type="button" (click)="exportUsers('csv')" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Export CSV</button>
          <button type="button" (click)="exportUsers('excel')" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Export Excel</button>
          <button type="button" (click)="exportUsers('pdf')" class="btn-pill-primary !py-1.5 !px-3.5 !text-xs">Export PDF</button>
        </div>
      </div>

      <!-- Privacy Notice -->
      <div class="glass-surface rounded-2xl p-4 flex items-start gap-3 text-xs text-[#454849]">
        <app-icon name="shield" [size]="16" customClass="text-[#181A1B] shrink-0 mt-0.5"></app-icon>
        <p>
          <strong>Privacy Compliance:</strong> IP addresses are partially masked in administrative views. Telemetry is stored exclusively for security auditing and download diagnostics.
        </p>
      </div>

      <!-- Search & Filter -->
      <div class="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div class="relative flex-1 max-w-md">
          <app-icon name="search" [size]="15" customClass="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#454849]"></app-icon>
          <input [(ngModel)]="search" (ngModelChange)="page = 1; loadUsers()" type="text" placeholder="Search name, email, country, city..." class="glass-input !pl-10 !py-2" />
        </div>
        <div class="flex flex-wrap gap-2">
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; loadUsers()" class="glass-input !w-auto !py-2 text-xs">
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
          <input [(ngModel)]="countryFilter" (ngModelChange)="page = 1; loadUsers()" type="text" placeholder="Filter country..." class="glass-input !w-40 !py-2 text-xs" />
        </div>
      </div>

      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else {
        <div class="glass-surface rounded-3xl overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-[#D9DADB] bg-white/40 text-[10px] uppercase tracking-wider text-[#454849]">
                  <th class="py-3.5 px-4">ID</th>
                  <th class="py-3.5 px-4">Full Name</th>
                  <th class="py-3.5 px-4">Email Address</th>
                  <th class="py-3.5 px-3">Age</th>
                  <th class="py-3.5 px-4">Phone</th>
                  <th class="py-3.5 px-4">Location</th>
                  <th class="py-3.5 px-4">Registered</th>
                  <th class="py-3.5 px-4">Last Login</th>
                  <th class="py-3.5 px-4">Status</th>
                  <th class="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#D9DADB]/60">
                @for (u of users(); track u.id) {
                  <tr class="hover:bg-white/45 transition-colors">
                    <td class="py-3 px-4 font-mono text-[#454849]">#{{ u.id }}</td>
                    <td class="py-3 px-4 font-semibold text-[#181A1B]">{{ u.fullName }}</td>
                    <td class="py-3 px-4 text-[#454849]">{{ u.email }}</td>
                    <td class="py-3 px-3 font-mono">{{ u.age }}</td>
                    <td class="py-3 px-4 font-mono text-[#454849]">{{ u.phoneNumber }}</td>
                    <td class="py-3 px-4 text-[#454849]">{{ u.city }}, {{ u.country }}</td>
                    <td class="py-3 px-4 font-mono text-[#454849]">{{ u.createdAt | date:'mediumDate' }}</td>
                    <td class="py-3 px-4 font-mono text-[#454849]">{{ u.lastLoginAt ? (u.lastLoginAt | date:'short') : 'Never' }}</td>
                    <td class="py-3 px-4">
                      <span
                        class="px-2.5 py-0.5 rounded-full text-[10px] font-medium border"
                        [class]="u.isActive ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-[#E8E9E7] text-[#454849] border-[#C5C8C7]'"
                      >
                        {{ u.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="py-3 px-4">
                      <div class="flex items-center justify-end gap-1.5">
                        <button type="button" (click)="openUserDetail(u.id)" class="btn-pill-glass !py-1 !px-2.5 !text-[11px]">Details</button>
                        <button type="button" (click)="toggleStatus(u)" class="btn-pill-glass !py-1 !px-2.5 !text-[11px]">
                          {{ u.isActive ? 'Deactivate' : 'Activate' }}
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (pagination(); as pg) {
            @if (pg.totalPages > 1) {
              <div class="px-5 py-3.5 border-t border-[#D9DADB] flex items-center justify-between text-xs font-mono">
                <span>Page {{ pg.page }} of {{ pg.totalPages }} ({{ pg.totalCount }} users)</span>
                <div class="flex gap-2">
                  <button type="button" [disabled]="!pg.hasPreviousPage" (click)="page = pg.page - 1; loadUsers()" class="btn-pill-glass !py-1 !px-3 !text-xs">Prev</button>
                  <button type="button" [disabled]="!pg.hasNextPage" (click)="page = pg.page + 1; loadUsers()" class="btn-pill-glass !py-1 !px-3 !text-xs">Next</button>
                </div>
              </div>
            }
          }
        </div>
      }
    </div>

    <!-- User Details & Activity Drawer Modal -->
    @if (detail(); as d) {
      <div class="fixed inset-0 z-50 bg-[#181A1B]/45 backdrop-blur-sm flex items-center justify-center p-4" (click)="detail.set(null)">
        <div class="glass-surface-strong rounded-3xl max-w-4xl w-full p-7 space-y-6 max-h-[90vh] overflow-y-auto shadow-2xl" (click)="$event.stopPropagation()">
          <div class="flex items-start justify-between border-b border-[#D9DADB] pb-4">
            <div class="flex items-center gap-4">
              <div class="w-14 h-14 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] overflow-hidden flex items-center justify-center">
                @if (d.profilePictureUrl) {
                  <img [src]="d.profilePictureUrl" [alt]="d.fullName" class="w-full h-full object-cover" />
                } @else {
                  <span class="font-semibold text-lg">{{ d.fullName.charAt(0) }}</span>
                }
              </div>
              <div>
                <h3 class="text-xl font-semibold text-[#181A1B]">{{ d.fullName }}</h3>
                <p class="text-xs text-[#454849]">{{ d.email }} &middot; {{ d.phoneNumber }} &middot; Age {{ d.age }}</p>
                <p class="text-[11px] font-mono text-[#A8AAA7]">{{ d.city }}, {{ d.state }}, {{ d.country }}</p>
              </div>
            </div>
            <button type="button" (click)="detail.set(null)" class="p-1.5 rounded-full hover:bg-white/60">
              <app-icon name="x" [size]="16"></app-icon>
            </button>
          </div>

          <!-- Telemetry & Activity Details -->
          <div class="grid sm:grid-cols-3 gap-4 text-xs">
            <div class="p-4 rounded-2xl bg-white/65 border border-[#D9DADB]">
              <span class="text-[10px] uppercase tracking-wider text-[#454849] block">Registration IP</span>
              <span class="font-mono font-medium text-[#181A1B]">{{ d.registrationIp || 'N/A' }}</span>
            </div>
            <div class="p-4 rounded-2xl bg-white/65 border border-[#D9DADB]">
              <span class="text-[10px] uppercase tracking-wider text-[#454849] block">Last Login IP &amp; Location</span>
              <span class="font-mono font-medium text-[#181A1B] block">{{ d.lastLoginIp || 'N/A' }}</span>
              <span class="text-[11px] text-[#454849]">{{ d.lastLoginLocation || 'Unknown' }}</span>
            </div>
            <div class="p-4 rounded-2xl bg-white/65 border border-[#D9DADB]">
              <span class="text-[10px] uppercase tracking-wider text-[#454849] block">Environment</span>
              <span class="font-medium text-[#181A1B]">{{ d.lastLoginBrowser }} &middot; {{ d.lastLoginOs }}</span>
              <span class="block text-[11px] text-[#454849]">Device: {{ d.lastLoginDevice }}</span>
            </div>
          </div>

          <!-- Sub-tabs: Login History, Downloads, Reviews, Tickets -->
          <div class="flex flex-wrap gap-2">
            @for (tab of ['logins', 'downloads', 'reviews', 'tickets']; track tab) {
              <button
                type="button"
                (click)="detailTab.set(tab)"
                class="px-3.5 py-1.5 rounded-full text-xs capitalize border cursor-pointer"
                [class]="detailTab() === tab ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/65 text-[#454849] border-[#C5C8C7]'"
              >
                {{ tab }}
              </button>
            }
          </div>

          @if (detailTab() === 'logins') {
            <div class="space-y-2 max-h-56 overflow-y-auto">
              @for (l of d.loginHistory; track l.id) {
                <div class="p-3 rounded-xl bg-white/60 border border-[#D9DADB] flex justify-between text-xs">
                  <span>{{ l.browser }} on {{ l.operatingSystem }} ({{ l.device }}) &middot; {{ l.approximateLocation }}</span>
                  <span class="font-mono text-[#454849]">{{ l.loggedInAt | date:'short' }}</span>
                </div>
              } @empty {
                <p class="text-xs text-[#454849]">No login history recorded.</p>
              }
            </div>
          } @else if (detailTab() === 'downloads') {
            <div class="space-y-2 max-h-56 overflow-y-auto">
              @for (dl of d.downloadHistory; track dl.id) {
                <div class="p-3 rounded-xl bg-white/60 border border-[#D9DADB] flex justify-between text-xs">
                  <span class="font-medium">{{ dl.applicationName }} (v{{ dl.version }}) · {{ dl.platform }}</span>
                  <span class="font-mono text-[#454849]">{{ dl.downloadedAt | date:'medium' }}</span>
                </div>
              } @empty {
                <p class="text-xs text-[#454849]">No downloads recorded for this user.</p>
              }
            </div>
          } @else if (detailTab() === 'reviews') {
            <div class="space-y-2 max-h-56 overflow-y-auto">
              @for (rev of d.reviews; track rev.id) {
                <div class="p-3 rounded-xl bg-white/60 border border-[#D9DADB] text-xs space-y-1">
                  <div class="flex justify-between">
                    <strong>{{ rev.applicationName }} ({{ rev.rating }}/5)</strong>
                    <span class="font-mono">{{ rev.status }}</span>
                  </div>
                  <p class="text-[#454849]">{{ rev.content }}</p>
                </div>
              } @empty {
                <p class="text-xs text-[#454849]">No reviews submitted.</p>
              }
            </div>
          } @else {
            <div class="space-y-2 max-h-56 overflow-y-auto">
              @for (t of d.supportTickets; track t.id) {
                <div class="p-3 rounded-xl bg-white/60 border border-[#D9DADB] flex justify-between text-xs">
                  <span><strong>{{ t.ticketNumber }}</strong>: {{ t.subject }} ({{ t.status }})</span>
                  <span class="font-mono text-[#454849]">{{ t.createdAt | date:'mediumDate' }}</span>
                </div>
              } @empty {
                <p class="text-xs text-[#454849]">No support tickets filed.</p>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class AdminUsersComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly users = signal<AdminUserListItem[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly detail = signal<AdminUserDetail | null>(null);
  readonly detailTab = signal<string>('logins');

  search = '';
  statusFilter = 'all';
  countryFilter = '';
  page = 1;

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.loading.set(true);
    const isActive = this.statusFilter === 'all' ? null : this.statusFilter === 'active';
    this.adminApi
      .getUsers({ page: this.page, pageSize: 12, search: this.search, isActive, country: this.countryFilter })
      .subscribe({
        next: (res) => {
          this.users.set(res.data ?? []);
          this.pagination.set(res.pagination ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Unable to load users');
        },
      });
  }

  openUserDetail(id: number): void {
    this.detailTab.set('logins');
    this.adminApi.getUserDetail(id).subscribe({
      next: (res) => this.detail.set(res.data),
      error: () => this.toast.error('Failed to load user details'),
    });
  }

  toggleStatus(u: AdminUserListItem): void {
    this.adminApi.updateUserStatus(u.id, !u.isActive).subscribe({
      next: (res) => {
        this.users.update((list) => list.map((x) => (x.id === u.id ? res.data : x)));
        this.toast.success(`${u.fullName} ${res.data.isActive ? 'activated' : 'deactivated'}`);
      },
      error: (err) => this.toast.error('Action failed', err?.error?.message),
    });
  }

  exportUsers(format: 'csv' | 'excel' | 'pdf'): void {
    this.adminApi.downloadExportReport({ reportType: 'users', format }).subscribe({
      next: (blob) => {
        const ext = format === 'excel' ? 'xlsx' : format;
        this.adminApi.saveBlobFile(blob, `registered-users.${ext}`);
        this.toast.success(`Exported ${format.toUpperCase()} report`);
      },
    });
  }
}
