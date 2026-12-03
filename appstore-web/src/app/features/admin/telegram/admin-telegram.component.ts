import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  ApplicationSummary,
  PaginationMeta,
  TelegramConfig,
  TelegramDiscoveredChat,
  TelegramSourceFile,
} from '../../../core/models/api.models';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractIconFromApk } from '../../../core/utils/apk-icon-extractor';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';

@Component({
  selector: 'app-admin-telegram',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, AppIconComponent, SkeletonLoaderComponent],
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Telegram Vault Distribution</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Telegram Bot &amp; Source Files</h2>
          <p class="text-xs text-[#454849] mt-1">
            Automatically capture files uploaded to your Telegram source group and distribute via AES-256-GCM encrypted
            <span class="font-mono">?start=</span> deep links.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            (click)="syncUpdates()"
            [disabled]="syncing()"
            class="btn-pill-glass !text-xs inline-flex items-center gap-2"
          >
            <app-icon name="refresh" [size]="14"></app-icon>
            <span>{{ syncing() ? 'Syncing...' : 'Sync Source Group' }}</span>
          </button>
          <button
            type="button"
            (click)="registerWebhook()"
            [disabled]="registeringWebhook() || !config()?.hasBotToken"
            class="btn-pill-primary !text-xs inline-flex items-center gap-2"
          >
            <app-icon name="send" [size]="14"></app-icon>
            <span>{{ registeringWebhook() ? 'Registering...' : 'Register Auto Webhook' }}</span>
          </button>
        </div>
      </div>

      <!-- KPI Summary Bar -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="glass-card p-4">
          <span class="text-[10px] font-mono uppercase tracking-[0.18em] text-[#454849]">Vault Files</span>
          <p class="text-2xl font-semibold font-mono text-[#181A1B] mt-1">{{ pagination()?.totalCount ?? files().length }}</p>
        </div>
        <div class="glass-card p-4">
          <span class="text-[10px] font-mono uppercase tracking-[0.18em] text-[#454849]">Linked Apps</span>
          <p class="text-2xl font-semibold font-mono text-[#181A1B] mt-1">{{ linkedCount() }}</p>
        </div>
        <div class="glass-card p-4">
          <span class="text-[10px] font-mono uppercase tracking-[0.18em] text-[#454849]">Bot Deliveries</span>
          <p class="text-2xl font-semibold font-mono text-[#181A1B] mt-1">{{ totalDownloads() }}</p>
        </div>
        <div class="glass-card p-4">
          <span class="text-[10px] font-mono uppercase tracking-[0.18em] text-[#454849]">Webhook Status</span>
          <div class="mt-2 flex items-center gap-2">
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0"
              [class]="config()?.webhookActive ? 'bg-[#34C759]' : 'bg-[#A8AAA7]'"
            ></span>
            <span class="text-xs font-semibold text-[#181A1B]">
              {{ config()?.webhookActive ? 'Active (Live)' : 'Not Registered' }}
            </span>
          </div>
        </div>
      </div>

      <!-- Setup & Connection Card -->
      <div class="glass-card p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#D9DADB]">
          <div>
            <h3 class="text-base font-semibold text-[#181A1B]">Bot &amp; Source Group Configuration</h3>
            <p class="text-xs text-[#454849] mt-0.5">
              1) Create a bot with <span class="font-mono">&#64;BotFather</span> &middot;
              2) Add the bot as <strong>Admin</strong> to your Source Group/Channel &middot;
              3) Paste token, save &amp; register webhook.
            </p>
          </div>
          <button
            type="button"
            (click)="configOpen.set(!configOpen())"
            class="btn-pill-glass !py-1.5 !px-3.5 !text-xs self-start"
          >
            {{ configOpen() ? 'Hide Settings' : 'Edit Bot Settings' }}
          </button>
        </div>

        @if (configOpen()) {
          <form [formGroup]="configForm" (ngSubmit)="saveConfig()" class="space-y-4">
            <div class="grid md:grid-cols-3 gap-4">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label class="text-xs font-medium text-[#252728]">Bot Token (&#64;BotFather)</label>
                  @if (config()?.hasBotToken) {
                    <span class="text-[10px] font-mono text-[#454849]">Saved: {{ config()?.botTokenMasked }}</span>
                  }
                </div>
                <div class="flex gap-2">
                  <input
                    formControlName="botToken"
                    [type]="showToken() ? 'text' : 'password'"
                    [placeholder]="config()?.hasBotToken ? 'Leave blank to keep saved token' : '123456789:AA...'"
                    class="glass-input flex-1 font-mono text-xs"
                  />
                  <button
                    type="button"
                    (click)="showToken.set(!showToken())"
                    class="btn-pill-glass !px-3 !text-[11px] shrink-0"
                    title="Show or hide token"
                  >
                    <app-icon name="eye" [size]="14"></app-icon>
                  </button>
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Bot Username (without &#64;)</label>
                <div class="flex gap-2">
                  <input
                    formControlName="botUsername"
                    type="text"
                    placeholder="SolidBuildsBot"
                    class="glass-input flex-1 font-mono text-xs"
                  />
                  <button
                    type="button"
                    (click)="verifyBot()"
                    [disabled]="verifyingBot()"
                    class="btn-pill-glass !px-3 !text-[11px] shrink-0"
                    title="Verify token via getMe & auto-fill username"
                  >
                    {{ verifyingBot() ? '...' : 'Verify' }}
                  </button>
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Source Group / Channel Chat ID</label>
                <input
                  formControlName="sourceGroupId"
                  type="text"
                  placeholder="-1001234567890"
                  class="glass-input font-mono text-xs"
                />
              </div>
            </div>

            @if (discoveredChats().length > 0) {
              <div class="glass-surface-subtle rounded-2xl p-3.5 space-y-2">
                <p class="text-[11px] font-medium text-[#252728]">Discovered Groups &amp; Channels (click to use as Source Group):</p>
                <div class="flex flex-wrap gap-2">
                  @for (chat of discoveredChats(); track chat.chatId) {
                    <button
                      type="button"
                      (click)="selectDiscoveredChat(chat)"
                      class="px-3 py-1.5 rounded-full border border-[#C5C8C7] bg-white/75 text-xs text-[#181A1B] hover:bg-white cursor-pointer transition-all"
                    >
                      <span class="font-medium">{{ chat.title }}</span>
                      <span class="font-mono text-[10px] text-[#454849] ml-1.5">({{ chat.chatType }}: {{ chat.chatId }})</span>
                    </button>
                  }
                </div>
              </div>
            }

            <div class="space-y-3 pt-1">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label class="text-xs font-medium text-[#252728]">Always-On Edge Webhook URL (Cloudflare Worker, 0ms cold start)</label>
                  @if (configForm.controls.edgeWebhookUrl.value) {
                    <span class="read-more-green px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold">0ms Edge Active</span>
                  }
                </div>
                <input
                  formControlName="edgeWebhookUrl"
                  type="url"
                  placeholder="https://solidbuilds-telegram-bot...workers.dev/webhook (leave blank for Render API)"
                  class="glass-input font-mono text-xs"
                />
              </div>

              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <label class="flex items-center gap-2.5 text-xs text-[#252728] cursor-pointer">
                  <input formControlName="notifyInSourceGroup" type="checkbox" class="accent-[#181A1B]" />
                  <span>Post a confirmation reply with the encrypted link inside the Source Group when a file arrives</span>
                </label>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    (click)="checkWebhookStatus()"
                    class="btn-pill-glass !py-2 !px-3.5 !text-xs"
                  >
                    Check Webhook Status
                  </button>
                  <button
                    type="submit"
                    [disabled]="savingConfig()"
                    class="btn-pill-primary !py-2 !px-5 !text-xs"
                  >
                    {{ savingConfig() ? 'Saving...' : 'Save Bot Settings' }}
                  </button>
                </div>
              </div>
            </div>

            @if (config(); as cfg) {
              <div class="pt-3 border-t border-[#D9DADB] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#454849]">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-medium text-[#252728] shrink-0">Webhook Endpoint:</span>
                  <code class="font-mono truncate px-2 py-0.5 rounded bg-white/60 border border-[#D9DADB]">{{ cfg.webhookUrl }}</code>
                </div>
                @if (cfg.lastWebhookError) {
                  <span class="text-[#9E2A2B] font-mono truncate">{{ cfg.lastWebhookError }}</span>
                } @else if (cfg.lastWebhookAt) {
                  <span class="font-mono">Last event: {{ cfg.lastWebhookAt | date:'short' }}</span>
                }
              </div>
            }
          </form>
        }
      </div>

      <!-- Search & Filter Bar -->
      <div class="glass-surface rounded-3xl p-4 flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-1 min-w-60 items-center gap-2 px-3.5 py-2 rounded-full bg-white/75 border border-[#C5C8C7]">
          <app-icon name="search" [size]="15" customClass="text-[#454849]"></app-icon>
          <input
            [(ngModel)]="search"
            (keyup.enter)="page = 1; loadFiles()"
            type="text"
            placeholder="Search filename, app name, caption, encrypted token..."
            class="w-full bg-transparent text-xs outline-none text-[#181A1B]"
          />
        </div>

        <div class="flex flex-wrap gap-1.5">
          @for (opt of filterOptions; track opt.label) {
            <button
              type="button"
              (click)="linkedFilter = opt.value; page = 1; loadFiles()"
              class="px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all"
              [class]="linkedFilter === opt.value
                ? 'bg-[#181A1B] text-[#F4F4F1]'
                : 'bg-white/65 border border-[#C5C8C7] text-[#252728]'"
            >
              {{ opt.label }}
            </button>
          }
        </div>
      </div>

      <!-- Source Files & Encrypted Deep Links Table -->
      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else {
        <div class="glass-card overflow-x-auto">
          <table class="w-full text-left text-xs min-w-[780px]">
            <thead class="border-b border-[#D9DADB] text-[10px] font-mono uppercase tracking-wider text-[#454849]">
              <tr>
                <th class="px-4 py-3.5">Source File</th>
                <th class="px-3 py-3.5">App ID &amp; Catalog Link</th>
                <th class="px-3 py-3.5">Encrypted Bot Link</th>
                <th class="px-3 py-3.5">Bot DLs</th>
                <th class="px-3 py-3.5">Status</th>
                <th class="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#D9DADB]/70">
              @for (item of files(); track item.id) {
                <tr class="hover:bg-white/40 transition-colors align-top">
                  <!-- File Details -->
                  <td class="px-4 py-3.5 max-w-[220px]">
                    <div class="flex items-start gap-2.5">
                      <div class="w-10 h-10 rounded-xl bg-[#252728] text-[#F4F4F1] flex items-center justify-center shrink-0 mt-0.5 overflow-hidden border border-[#C5C8C7]/60">
                        @if (item.iconUrl) {
                          <img [src]="item.iconUrl" [alt]="item.fileName" class="w-full h-full object-cover" />
                        } @else {
                          <app-icon name="file-text" [size]="16"></app-icon>
                        }
                      </div>
                      <div class="min-w-0">
                        <p class="font-semibold text-[#181A1B] break-all">{{ item.fileName }}</p>
                        <p class="text-[11px] font-mono text-[#454849] mt-0.5">
                          #{{ item.id }} &middot; {{ item.formattedSize }} &middot; Msg {{ item.telegramMessageId }}
                        </p>
                        @if (item.caption) {
                          <p class="text-[11px] text-[#454849] mt-1 line-clamp-2">{{ item.caption }}</p>
                        }
                        <p class="text-[10px] text-[#A8AAA7] mt-1">
                          {{ item.uploadedBy || 'Source Group' }} &middot; {{ item.createdAt | date:'mediumDate' }}
                        </p>
                      </div>
                    </div>
                  </td>

                  <!-- App ID & Inline Linker -->
                  <td class="px-3 py-3.5 min-w-[190px]">
                    @if (item.applicationId) {
                      <div class="flex items-center gap-1.5 mb-2">
                        <span class="px-2 py-0.5 rounded-full bg-[#181A1B] text-[#F4F4F1] font-mono text-[10px] font-semibold">
                          App ID #{{ item.applicationId }}
                        </span>
                        <span class="font-medium text-[#181A1B] truncate max-w-[115px]">{{ item.applicationName }}</span>
                      </div>
                    } @else {
                      <span class="inline-block px-2 py-0.5 rounded-full bg-[#E8E9E7] border border-[#C5C8C7] text-[10px] text-[#454849] mb-2">
                        Unlinked
                      </span>
                    }

                    <div class="flex items-center gap-1.5">
                      <select
                        [ngModel]="selectedAppFor(item)"
                        (ngModelChange)="setPendingApp(item.id, $event)"
                        class="glass-input !py-1 !px-2 !text-[11px] max-w-[130px]"
                      >
                        <option value="">-- Unlinked --</option>
                        @for (app of catalogApps(); track app.id) {
                          <option [value]="app.id">#{{ app.id }} {{ app.name }}</option>
                        }
                      </select>
                      <button
                        type="button"
                        (click)="applyLink(item)"
                        class="btn-pill-glass !py-1 !px-2.5 !text-[11px] shrink-0"
                        title="Link source file and set bot link as External Download URL"
                      >
                        Link
                      </button>
                    </div>
                  </td>

                  <!-- Encrypted Bot Deep Link -->
                  <td class="px-3 py-3.5 max-w-[240px]">
                    <div class="space-y-1.5">
                      <div class="flex items-center gap-1.5">
                        <span class="px-2 py-0.5 rounded bg-white/75 border border-[#C5C8C7] font-mono text-[10px] text-[#252728]">
                          AES-GCM
                        </span>
                        <code class="font-mono text-[11px] text-[#454849] truncate max-w-[155px]" [title]="item.encryptedToken">
                          {{ item.encryptedToken }}
                        </code>
                      </div>

                      @if (item.botDeepLink) {
                        <div class="flex items-center gap-1.5">
                          <code class="font-mono text-[11px] text-[#181A1B] truncate max-w-[155px]" [title]="item.botDeepLink">
                            {{ item.botDeepLink }}
                          </code>
                          <button
                            type="button"
                            (click)="copyLink(item.botDeepLink)"
                            class="btn-pill-glass !py-1 !px-2 !text-[10px] inline-flex items-center gap-1 shrink-0"
                            title="Copy bot link"
                          >
                            <app-icon name="copy" [size]="12"></app-icon>
                            <span>Copy</span>
                          </button>
                          <a
                            [href]="item.botDeepLink"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="btn-pill-glass !py-1 !px-2 !text-[10px] inline-flex items-center shrink-0"
                            title="Open in Telegram"
                          >
                            <app-icon name="external-link" [size]="12"></app-icon>
                          </a>
                        </div>
                      } @else {
                        <p class="text-[11px] text-[#9E2A2B]">Save Bot Username above to complete URL.</p>
                      }
                    </div>
                  </td>

                  <!-- Downloads -->
                  <td class="px-3 py-3.5 font-mono font-medium text-[#181A1B]">
                    {{ item.downloadCount }}
                  </td>

                  <!-- Status -->
                  <td class="px-3 py-3.5">
                    <span
                      class="px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                      [class]="item.isActive ? 'bg-[#181A1B] text-[#F4F4F1]' : 'bg-[#E8E9E7] text-[#454849]'"
                    >
                      {{ item.isActive ? 'Active' : 'Revoked' }}
                    </span>
                  </td>

                  <!-- Row Actions -->
                  <td class="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                    @if (item.canExtractViaBotApi) {
                      <button
                        type="button"
                        (click)="extractIconViaBot(item)"
                        [disabled]="extractingIconId() === item.id"
                        class="btn-pill-glass !py-1 !px-2.5 !text-[11px]"
                        title="Extract icon directly from Telegram Bot API (<= 20 MB APK or thumbnail)"
                      >
                        {{ extractingIconId() === item.id ? 'Extracting...' : 'Bot Icon' }}
                      </button>
                    } @else if (item.fileName.toLowerCase().endsWith('.apk')) {
                      <label
                        class="btn-pill-glass !py-1 !px-2.5 !text-[11px] cursor-pointer inline-flex items-center"
                        title="Telegram Cloud Bot API caps getFile at 20 MB — extract crisp icon locally from your .apk without uploading it"
                      >
                        {{ extractingIconId() === item.id ? 'Extracting...' : 'Icon .apk' }}
                        <input type="file" accept=".apk" (change)="extractIconFromLocalApk($event, item)" class="hidden" />
                      </label>
                    }
                    <button
                      type="button"
                      (click)="publishFromVault(item)"
                      class="btn-pill-primary !py-1 !px-2.5 !text-[11px]"
                      title="Open Applications editor pre-filled with this file, link & extracted icon"
                    >
                      {{ item.applicationId ? 'Edit App' : 'Publish' }}
                    </button>
                    <button
                      type="button"
                      (click)="regenerate(item)"
                      class="btn-pill-glass !py-1 !px-2.5 !text-[11px]"
                      title="Generate a fresh encrypted ?start= link"
                    >
                      Rotate Key
                    </button>
                    <button
                      type="button"
                      (click)="toggleActive(item)"
                      class="btn-pill-glass !py-1 !px-2.5 !text-[11px]"
                    >
                      {{ item.isActive ? 'Revoke' : 'Enable' }}
                    </button>
                    <button
                      type="button"
                      (click)="deleteTarget.set(item)"
                      class="btn-pill-glass !py-1 !px-2.5 !text-[11px] text-[#9E2A2B]"
                      title="Remove vault record"
                    >
                      <app-icon name="trash" [size]="13"></app-icon>
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="px-6 py-12 text-center text-xs text-[#454849]">
                    No Telegram source files recorded yet. Configure your bot above, register the webhook, and send an APK/ZIP into your Telegram Source Group.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Delete Confirmation Modal -->
      @if (deleteTarget(); as victim) {
        <div class="fixed inset-0 z-50 bg-[#181A1B]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div class="glass-surface-strong rounded-3xl max-w-md w-full p-7 space-y-5 shadow-2xl">
            <h3 class="text-lg font-semibold text-[#181A1B]">Remove "{{ victim.fileName }}" from Vault?</h3>
            <p class="text-xs text-[#454849] leading-relaxed">
              The file remains inside your Telegram group, but its encrypted bot link will stop delivering builds.
            </p>
            <div class="flex justify-end gap-2">
              <button type="button" (click)="deleteTarget.set(null)" class="btn-pill-glass !text-xs">Cancel</button>
              <button type="button" (click)="confirmDelete(victim.id)" class="btn-pill-primary !text-xs">Remove Record</button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminTelegramComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly storeApi = inject(StoreApiService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly extractingIconId = signal<number | null>(null);

  readonly config = signal<TelegramConfig | null>(null);
  readonly files = signal<TelegramSourceFile[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly catalogApps = signal<ApplicationSummary[]>([]);
  readonly discoveredChats = signal<TelegramDiscoveredChat[]>([]);
  readonly pendingAppLinks = signal<Record<number, string>>({});

  readonly loading = signal(true);
  readonly configOpen = signal(true);
  readonly showToken = signal(false);
  readonly savingConfig = signal(false);
  readonly verifyingBot = signal(false);
  readonly registeringWebhook = signal(false);
  readonly syncing = signal(false);
  readonly deleteTarget = signal<TelegramSourceFile | null>(null);

  readonly linkedCount = computed(() => this.files().filter((f) => !!f.applicationId).length);
  readonly totalDownloads = computed(() => this.files().reduce((sum, f) => sum + (f.downloadCount || 0), 0));

  readonly filterOptions: Array<{ label: string; value: boolean | null }> = [
    { label: 'All Files', value: null },
    { label: 'Linked to App', value: true },
    { label: 'Unlinked', value: false },
  ];

  search = '';
  linkedFilter: boolean | null = null;
  page = 1;

  readonly configForm = this.fb.nonNullable.group({
    botToken: [''],
    botUsername: [''],
    sourceGroupId: [''],
    edgeWebhookUrl: [''],
    notifyInSourceGroup: [false],
  });

  ngOnInit(): void {
    this.loadConfig();
    this.loadCatalogApps();
    this.loadFiles();
  }

  loadConfig(): void {
    this.adminApi.getTelegramConfig().subscribe({
      next: (res) => {
        if (!res.data) return;
        this.config.set(res.data);
        this.configForm.patchValue({
          botToken: '',
          botUsername: res.data.botUsername || '',
          sourceGroupId: res.data.sourceGroupId || '',
          edgeWebhookUrl: res.data.edgeWebhookUrl || '',
          notifyInSourceGroup: res.data.notifyInSourceGroup,
        });
      },
    });
  }

  loadCatalogApps(): void {
    this.storeApi.getApplications({ page: 1, pageSize: 100, sortBy: 'created', sortOrder: 'desc', publicOnly: false }).subscribe({
      next: (res) => this.catalogApps.set(res.data ?? []),
    });
  }

  loadFiles(): void {
    this.loading.set(true);
    this.adminApi
      .getTelegramFiles({ page: this.page, pageSize: 50, search: this.search, linkedOnly: this.linkedFilter })
      .subscribe({
        next: (res) => {
          this.files.set(res.data ?? []);
          this.pagination.set(res.pagination ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Failed to load Telegram vault files');
        },
      });
  }

  saveConfig(): void {
    this.savingConfig.set(true);
    const val = this.configForm.getRawValue();
    this.adminApi
      .updateTelegramConfig({
        botToken: val.botToken.trim() || undefined,
        botUsername: val.botUsername.trim(),
        sourceGroupId: val.sourceGroupId.trim(),
        edgeWebhookUrl: val.edgeWebhookUrl.trim(),
        notifyInSourceGroup: val.notifyInSourceGroup,
      })
      .subscribe({
        next: (res) => {
          this.savingConfig.set(false);
          this.config.set(res.data);
          this.configForm.patchValue({
            botToken: '',
            botUsername: res.data.botUsername || '',
            sourceGroupId: res.data.sourceGroupId || '',
            edgeWebhookUrl: res.data.edgeWebhookUrl || '',
            notifyInSourceGroup: res.data.notifyInSourceGroup,
          });
          this.toast.success('Telegram configuration saved');
          this.loadFiles();
        },
        error: (err) => {
          this.savingConfig.set(false);
          this.toast.error('Failed to save settings', err?.error?.message);
        },
      });
  }

  verifyBot(): void {
    this.verifyingBot.set(true);
    const token = this.configForm.value.botToken?.trim() || undefined;
    this.adminApi.verifyTelegramBot(token).subscribe({
      next: (res) => {
        this.verifyingBot.set(false);
        if (res.data.ok) {
          this.configForm.patchValue({ botUsername: res.data.botUsername });
          this.toast.success('Bot verified', res.data.message);
          this.loadConfig();
          this.loadFiles();
        } else {
          this.toast.error('Verification failed', res.data.message);
        }
      },
      error: (err) => {
        this.verifyingBot.set(false);
        this.toast.error('Verification error', err?.error?.message);
      },
    });
  }

  registerWebhook(): void {
    this.registeringWebhook.set(true);
    this.adminApi.registerTelegramWebhook().subscribe({
      next: (res) => {
        this.registeringWebhook.set(false);
        if (res.data.ok) {
          this.toast.success('Webhook active', res.data.message);
          this.loadConfig();
        } else {
          this.toast.error('Webhook registration failed', res.data.message);
        }
      },
      error: (err) => {
        this.registeringWebhook.set(false);
        this.toast.error('Webhook registration error', err?.error?.message);
      },
    });
  }

  checkWebhookStatus(): void {
    this.adminApi.getTelegramWebhookStatus().subscribe({
      next: (res) => {
        if (res.data.ok) {
          this.toast.info('Telegram Webhook Status', res.data.message);
          this.loadConfig();
        } else {
          this.toast.error('Webhook Status Error', res.data.message);
        }
      },
    });
  }

  syncUpdates(): void {
    this.syncing.set(true);
    this.adminApi.syncTelegramFiles().subscribe({
      next: (res) => {
        this.syncing.set(false);
        if (res.data.discoveredChats?.length) {
          this.discoveredChats.set(res.data.discoveredChats);
        }
        this.toast.success('Telegram Sync', res.data.message);
        this.loadFiles();
      },
      error: (err) => {
        this.syncing.set(false);
        this.toast.error('Sync notice', err?.error?.message || 'Unable to sync Telegram updates.');
      },
    });
  }

  selectDiscoveredChat(chat: TelegramDiscoveredChat): void {
    this.configForm.patchValue({ sourceGroupId: chat.chatId });
    this.toast.info('Source Group selected', `${chat.title} (${chat.chatId}) — click Save Bot Settings to confirm.`);
  }

  selectedAppFor(item: TelegramSourceFile): string {
    const pending = this.pendingAppLinks()[item.id];
    return pending !== undefined ? pending : String(item.applicationId ?? '');
  }

  setPendingApp(sourceFileId: number, value: string): void {
    this.pendingAppLinks.update((curr) => ({ ...curr, [sourceFileId]: value }));
  }

  applyLink(item: TelegramSourceFile): void {
    const rawVal = this.pendingAppLinks()[item.id];
    const targetAppId = rawVal === '' ? null : Number(rawVal ?? item.applicationId ?? 0) || null;
    this.adminApi.linkTelegramFile(item.id, targetAppId, true).subscribe({
      next: (res) => {
        this.files.update((list) => list.map((f) => (f.id === item.id ? res.data : f)));
        this.toast.success(targetAppId ? `Linked to App #${targetAppId}` : 'Unlinked from application');
      },
      error: (err) => this.toast.error('Link update failed', err?.error?.message),
    });
  }

  regenerate(item: TelegramSourceFile): void {
    this.adminApi.regenerateTelegramToken(item.id).subscribe({
      next: (res) => {
        this.files.update((list) => list.map((f) => (f.id === item.id ? res.data : f)));
        this.toast.success('Rotated encrypted bot link');
      },
      error: (err) => this.toast.error('Rotation failed', err?.error?.message),
    });
  }

  toggleActive(item: TelegramSourceFile): void {
    this.adminApi.toggleTelegramFileActive(item.id, !item.isActive).subscribe({
      next: (res) => {
        this.files.update((list) => list.map((f) => (f.id === item.id ? res.data : f)));
        this.toast.info(res.data.isActive ? 'Bot link activated' : 'Bot link revoked');
      },
    });
  }

  confirmDelete(id: number): void {
    this.adminApi.deleteTelegramFile(id).subscribe({
      next: () => {
        this.deleteTarget.set(null);
        this.files.update((list) => list.filter((f) => f.id !== id));
        this.toast.success('Vault entry deleted');
      },
    });
  }

  extractIconViaBot(item: TelegramSourceFile): void {
    this.extractingIconId.set(item.id);
    this.adminApi.extractTelegramFileIcon(item.id).subscribe({
      next: (res) => {
        this.extractingIconId.set(null);
        this.files.update((list) => list.map((f) => (f.id === item.id ? res.data : f)));
        this.toast.success('Icon extracted via Bot API', res.data.applicationId ? 'Applied to vault entry and linked app.' : 'Ready to publish.');
      },
      error: (err) => {
        this.extractingIconId.set(null);
        this.toast.error('Icon extraction failed', err?.error?.message || 'Try uploading via local Icon .apk picker.');
      },
    });
  }

  async extractIconFromLocalApk(event: Event, item: TelegramSourceFile): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.extractingIconId.set(item.id);
    try {
      const extracted = await extractIconFromApk(file);
      if (!extracted) {
        this.extractingIconId.set(null);
        this.toast.info('No raster icon found', 'Could not locate an ic_launcher PNG/WebP inside this APK.');
        return;
      }

      this.adminApi.uploadMedia(extracted.file, 'logos').subscribe({
        next: (uploadRes) => {
          this.adminApi.setTelegramFileIcon(item.id, uploadRes.data.url, true).subscribe({
            next: (saveRes) => {
              this.extractingIconId.set(null);
              this.files.update((list) => list.map((f) => (f.id === item.id ? saveRes.data : f)));
              this.toast.success('Icon extracted & saved', saveRes.data.applicationId ? 'Updated both Vault entry and linked app logo.' : 'Icon ready to use when publishing.');
            },
            error: () => {
              this.extractingIconId.set(null);
              this.toast.error('Failed to attach extracted icon');
            },
          });
        },
        error: () => {
          this.extractingIconId.set(null);
          this.toast.error('Failed to upload extracted icon');
        },
      });
    } catch {
      this.extractingIconId.set(null);
      this.toast.error('Could not parse APK file locally');
    }
  }

  publishFromVault(item: TelegramSourceFile): void {
    if (item.applicationId) {
      void this.router.navigate(['/admin/applications'], { queryParams: { editAppId: item.applicationId } });
    } else {
      void this.router.navigate(['/admin/applications'], { queryParams: { telegramFileId: item.id } });
    }
  }

  async copyLink(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Encrypted bot link copied');
    } catch {
      this.toast.info('Copy link manually', url);
    }
  }
}
