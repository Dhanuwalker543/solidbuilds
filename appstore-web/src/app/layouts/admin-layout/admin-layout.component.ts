import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ThemeService } from '../../core/services/theme.service';
import { NotificationItem } from '../../core/models/api.models';
import { AppIconComponent } from '../../shared/components/app-icon.component';
import { RelativeTimePipe } from '../../shared/pipes/format.pipes';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppIconComponent, RelativeTimePipe],
  template: `
    <div class="min-h-screen ambient-field flex text-[#252728]">
      <!-- Mobile backdrop -->
      @if (sidebarOpen()) {
        <div class="fixed inset-0 z-40 bg-[#181A1B]/30 backdrop-blur-xs lg:hidden" (click)="sidebarOpen.set(false)"></div>
      }

      <!-- Glass Sidebar -->
      <aside
        class="fixed lg:sticky top-0 left-0 z-50 h-screen w-68 glass-sidebar flex flex-col justify-between transition-transform duration-300 shrink-0"
        [class]="sidebarOpen() ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'"
      >
        <div class="p-5 overflow-y-auto flex-1">
          <!-- Brand -->
          <div class="flex items-center justify-between mb-7">
            <a routerLink="/admin/dashboard" class="flex items-center gap-3">
              <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center font-mono text-[11px] sm:text-xs">
                SB
              </div>
              <div>
                <span class="block text-sm font-semibold text-[#181A1B] tracking-tight">SolidBuilds Console</span>
                <span class="block text-[10px] uppercase tracking-[0.18em] text-[#454849]">Administration</span>
              </div>
            </a>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="theme.toggle()"
                class="w-8 h-8 rounded-full border border-[#C5C8C7] bg-white/65 inline-flex items-center justify-center text-[#252728] hover:bg-white transition-all cursor-pointer"
                [title]="theme.mode() === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'"
                aria-label="Toggle color theme"
              >
                <app-icon [name]="theme.mode() === 'light' ? 'moon' : 'sun'" [size]="14"></app-icon>
              </button>
              <button type="button" (click)="sidebarOpen.set(false)" class="lg:hidden p-1.5 rounded-full hover:bg-white/60">
                <app-icon name="x" [size]="16"></app-icon>
              </button>
            </div>
          </div>

          <!-- Nav Links (All 10 Admin Sections) -->
          <nav class="space-y-1" aria-label="Admin navigation">
            @for (item of navItems; track item.path) {
              <a
                [routerLink]="item.path"
                routerLinkActive="bg-[#181A1B] text-[#F4F4F1] shadow-md"
                (click)="sidebarOpen.set(false)"
                class="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-medium text-[#454849] hover:text-[#181A1B] hover:bg-white/60 transition-all"
              >
                <app-icon [name]="item.icon" [size]="16"></app-icon>
                <span>{{ item.label }}</span>
              </a>
            }
          </nav>
        </div>

        <!-- Bottom Admin Session Info -->
        <div class="p-4 border-t border-[#C5C8C7]/60 space-y-2.5">
          <a
            routerLink="/"
            target="_blank"
            class="flex items-center justify-between px-3.5 py-2 rounded-xl bg-white/55 border border-[#C5C8C7]/70 text-xs font-medium text-[#252728] hover:bg-white transition-all"
          >
            <span>Public Storefront</span>
            <app-icon name="external-link" [size]="13"></app-icon>
          </a>
          <div class="flex items-center justify-between gap-2 px-2 py-1">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-[#181A1B] truncate">{{ auth.currentAdmin()?.fullName }}</p>
              <p class="text-[11px] text-[#454849] truncate">{{ auth.currentAdmin()?.email }}</p>
            </div>
            <button
              type="button"
              (click)="auth.logoutAdmin()"
              class="btn-pill-glass !py-1.5 !px-3 !text-[11px] shrink-0"
            >
              Exit
            </button>
          </div>
        </div>
      </aside>

      <!-- Main Admin Content Shell -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- Top Bar -->
        <header class="sticky top-0 z-30 px-4 sm:px-7 py-3.5 border-b border-[#C5C8C7]/55 bg-[#F4F4F1]/75 backdrop-blur-xl flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <button
              type="button"
              (click)="sidebarOpen.set(true)"
              class="lg:hidden w-8 h-8 rounded-full bg-white/70 border border-[#C5C8C7] flex items-center justify-center"
              aria-label="Open sidebar"
            >
              <app-icon name="menu" [size]="15"></app-icon>
            </button>
            <div>
              <span class="text-[10px] uppercase tracking-[0.2em] text-[#454849] block">SolidBuilds Management Suite</span>
              <h1 class="text-sm font-semibold text-[#181A1B]">Marketplace Operations</h1>
            </div>
          </div>

          <!-- Notifications + Admin Badge -->
          <div class="flex items-center gap-3 relative">
            <button
              type="button"
              (click)="notifOpen.set(!notifOpen())"
              class="relative w-9 h-9 rounded-full bg-white/70 border border-[#C5C8C7] flex items-center justify-center hover:bg-white transition-all cursor-pointer"
              aria-label="Admin notifications"
            >
              <app-icon name="bell" [size]="16"></app-icon>
              @if (unreadCount() > 0) {
                <span class="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#181A1B] text-[#F4F4F1] text-[10px] font-mono flex items-center justify-center">
                  {{ unreadCount() }}
                </span>
              }
            </button>

            @if (notifOpen()) {
              <div class="absolute right-0 top-12 w-80 sm:w-96 glass-surface-strong rounded-3xl p-4 shadow-2xl z-50">
                <div class="flex items-center justify-between pb-3 border-b border-[#D9DADB]">
                  <span class="text-xs font-semibold uppercase tracking-wider text-[#181A1B]">Notifications</span>
                  <button type="button" (click)="notifOpen.set(false)" class="text-xs text-[#454849] hover:text-[#181A1B]">Close</button>
                </div>
                <div class="mt-3 space-y-2 max-h-72 overflow-y-auto">
                  @for (n of notifications(); track n.id) {
                    <div
                      (click)="markRead(n)"
                      class="p-3 rounded-2xl border transition-all cursor-pointer"
                      [class]="n.isRead ? 'bg-white/35 border-[#D9DADB]/60 opacity-75' : 'bg-white/80 border-[#C5C8C7]'"
                    >
                      <div class="flex justify-between items-start gap-2">
                        <p class="text-xs font-semibold text-[#181A1B]">{{ n.title }}</p>
                        <span class="text-[10px] text-[#454849] shrink-0">{{ n.createdAt | relativeTime }}</span>
                      </div>
                      <p class="text-[11px] text-[#454849] mt-1 leading-relaxed">{{ n.message }}</p>
                    </div>
                  } @empty {
                    <p class="text-xs text-[#454849] py-6 text-center">No notifications.</p>
                  }
                </div>
              </div>
            }
          </div>
        </header>

        <main class="flex-1 p-4 sm:p-7 max-w-[1440px] w-full mx-auto">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
})
export class AdminLayoutComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly adminApi = inject(AdminApiService);

  readonly sidebarOpen = signal(false);
  readonly notifOpen = signal(false);
  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((n) => !n.isRead).length);

  readonly navItems = [
    { label: 'Dashboard', path: '/admin/dashboard', icon: 'grid' },
    { label: 'Applications', path: '/admin/applications', icon: 'layers' },
    { label: 'Telegram Vault', path: '/admin/telegram', icon: 'send' },
    { label: 'Categories', path: '/admin/categories', icon: 'compass' },
    { label: 'Users', path: '/admin/users', icon: 'users' },
    { label: 'Reviews', path: '/admin/reviews', icon: 'star' },
    { label: 'Analytics', path: '/admin/analytics', icon: 'chart' },
    { label: 'Reports', path: '/admin/reports', icon: 'file-text' },
    { label: 'Support', path: '/admin/support', icon: 'message' },
    { label: 'Bot Detector', path: '/admin/security', icon: 'shield' },
    { label: 'Buy Me a Coffee', path: '/admin/coffee', icon: 'coffee' },
    { label: 'Settings', path: '/admin/settings', icon: 'settings' },
  ];

  ngOnInit(): void {
    this.auth.verifyAdminSessionWithServer();
    this.adminApi.getNotifications().subscribe({
      next: (res) => {
        if (res.success && res.data) this.notifications.set(res.data);
      },
    });
  }

  markRead(item: NotificationItem): void {
    if (!item.isRead) {
      this.adminApi.markNotificationRead(item.id).subscribe({
        next: () => {
          this.notifications.update((list) => list.map((x) => (x.id === item.id ? { ...x, isRead: true } : x)));
        },
      });
    }
  }
}
