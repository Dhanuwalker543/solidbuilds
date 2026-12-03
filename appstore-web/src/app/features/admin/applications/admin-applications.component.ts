import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { StoreApiService } from '../../../core/services/store-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { ApplicationDetail, ApplicationSummary, CategoryDto, PaginationMeta, TelegramSourceFile } from '../../../core/models/api.models';
import { extractIconFromApk, formatPackageSize } from '../../../core/utils/apk-icon-extractor';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-admin-applications',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, AppIconComponent, SkeletonLoaderComponent, CompactNumberPipe],
  template: `
    <div class="space-y-7">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Release Lifecycle</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Applications &amp; Publishing</h2>
        </div>
        <button type="button" (click)="openNewForm()" class="btn-pill-primary !text-xs self-start">
          <app-icon name="plus" [size]="15"></app-icon>
          <span>Publish New Application</span>
        </button>
      </div>

      <!-- Publish / Edit Studio Form WITH LIVE PREVIEW -->
      @if (editorOpen()) {
        <section class="glass-surface-strong rounded-3xl p-6 sm:p-8 space-y-6">
          <div class="flex items-center justify-between pb-4 border-b border-[#D9DADB]">
            <div>
              <span class="text-[10px] uppercase tracking-widest text-[#454849]">Publishing Studio</span>
              <h3 class="text-xl font-semibold text-[#181A1B]">
                {{ editingAppId() ? 'Edit Application & Release' : 'Publish New Application' }}
              </h3>
            </div>
            <button type="button" (click)="editorOpen.set(false)" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Close Studio</button>
          </div>

          <div class="grid xl:grid-cols-12 gap-8 items-start">
            <!-- Form Column -->
            <form [formGroup]="appForm" (ngSubmit)="saveApplication()" class="xl:col-span-8 space-y-5">
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Application Name *</label>
                  <input formControlName="name" type="text" placeholder="e.g. Studio Monolith" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Category *</label>
                  <select formControlName="categoryId" class="glass-input">
                    @for (cat of categories(); track cat.id) {
                      <option [ngValue]="cat.id">{{ cat.name }}</option>
                    }
                  </select>
                </div>
              </div>

              <!-- Logo & Banner Uploads -->
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-1.5">
                    <label class="block text-xs font-medium text-[#252728]">Application Logo</label>
                    @if (extractingApkLogo()) {
                      <span class="text-[10px] font-mono text-[#454849]">Scanning APK icon...</span>
                    } @else if (apkLogoExtracted()) {
                      <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#181A1B] text-[#F4F4F1]">Auto from APK</span>
                    }
                  </div>
                  <div class="flex items-center gap-2">
                    <div class="w-10 h-10 rounded-xl bg-[#E8E9E7] border border-[#C5C8C7] overflow-hidden shrink-0 flex items-center justify-center">
                      @if (appForm.value.logoUrl) {
                        <img [src]="appForm.value.logoUrl" alt="Logo preview" class="w-full h-full object-cover" />
                      } @else {
                        <span class="text-[10px] font-mono text-[#454849]">SB</span>
                      }
                    </div>
                    <input formControlName="logoUrl" type="text" placeholder="/storage/Media/logos/..." class="glass-input flex-1" />
                    <label class="btn-pill-glass !py-2 !px-3 !text-xs cursor-pointer shrink-0">
                      Upload
                      <input type="file" accept="image/*" (change)="uploadAsset($event, 'logos', 'logoUrl')" class="hidden" />
                    </label>
                    <label
                      class="btn-pill-glass !py-2 !px-3 !text-xs cursor-pointer shrink-0"
                      title="Extract launcher icon locally from an .apk file without uploading the full APK"
                    >
                      {{ extractingApkLogo() ? '...' : 'From .apk' }}
                      <input type="file" accept=".apk" (change)="extractLogoFromApkPicked($event)" class="hidden" />
                    </label>
                  </div>
                  @if (apkLogoExtracted()) {
                    <p class="text-[11px] text-[#454849] mt-1">Detected from APK. Upload a custom image anytime to override.</p>
                  }
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Application Banner</label>
                  <div class="flex gap-2">
                    <input formControlName="bannerUrl" type="text" placeholder="/storage/Media/banners/..." class="glass-input flex-1" />
                    <label class="btn-pill-glass !py-2 !px-3 !text-xs cursor-pointer shrink-0">
                      Upload
                      <input type="file" accept="image/*" (change)="uploadAsset($event, 'banners', 'bannerUrl')" class="hidden" />
                    </label>
                  </div>
                </div>
              </div>

              <!-- Screenshots Upload -->
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label class="text-xs font-medium text-[#252728]">Screenshots Gallery</label>
                  <label class="text-xs font-medium text-[#181A1B] underline cursor-pointer">
                    + Upload Screenshot
                    <input type="file" accept="image/*" (change)="uploadScreenshot($event)" class="hidden" />
                  </label>
                </div>
                <div class="flex flex-wrap gap-3">
                  @for (shot of screenshotUrls(); track $index) {
                    <div class="relative w-28 h-20 rounded-xl overflow-hidden border border-[#C5C8C7] bg-[#E8E9E7]">
                      <img [src]="shot" alt="Screenshot" class="w-full h-full object-cover" />
                      <button
                        type="button"
                        (click)="removeScreenshotAt($index)"
                        class="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center text-[10px]"
                      >
                        &times;
                      </button>
                    </div>
                  }
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Short Description (max 300 chars) *</label>
                <input formControlName="shortDescription" type="text" class="glass-input" />
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Full Description *</label>
                <textarea formControlName="fullDescription" rows="4" class="glass-input"></textarea>
              </div>

              <div class="grid sm:grid-cols-4 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Version *</label>
                  <input formControlName="currentVersion" type="text" class="glass-input font-mono" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Release Date</label>
                  <input formControlName="releaseDate" type="date" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Size</label>
                  <input formControlName="applicationSize" type="text" placeholder="42.5 MB" class="glass-input font-mono" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Status *</label>
                  <select formControlName="status" class="glass-input">
                    <option value="Draft">Draft</option>
                    <option value="Pending">Pending Approval</option>
                    <option value="Published">Published</option>
                    <option value="Unpublished">Unpublished</option>
                  </select>
                </div>
              </div>

              <!-- Supported Platforms -->
              <div>
                <label class="block text-xs font-medium text-[#252728] mb-2">Supported Platforms *</label>
                <div class="flex flex-wrap gap-2">
                  @for (p of allPlatforms; track p) {
                    <button
                      type="button"
                      (click)="togglePlatform(p)"
                      class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer"
                      [class]="selectedPlatforms().includes(p)
                        ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                        : 'bg-white/65 text-[#454849] border-[#C5C8C7]'"
                    >
                      {{ p }}
                    </button>
                  }
                </div>
              </div>

              <div class="grid sm:grid-cols-3 gap-4">
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Developer Name *</label>
                  <input formControlName="developerName" type="text" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Website URL</label>
                  <input formControlName="applicationWebsite" type="url" class="glass-input" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Privacy Policy URL</label>
                  <input formControlName="privacyPolicyUrl" type="url" class="glass-input" />
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Minimum Requirements</label>
                <input formControlName="minimumRequirements" type="text" placeholder="8 GB RAM, 64-bit OS, 150 MB disk space" class="glass-input" />
              </div>

              <!-- Publishing Method: Binary File Upload vs External URL -->
              <div class="glass-surface rounded-2xl p-5 space-y-4">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="text-xs font-semibold text-[#181A1B]">Distribution Method:</span>
                  <button
                    type="button"
                    (click)="appForm.patchValue({ publishMethod: 'FileUpload' })"
                    class="px-3.5 py-1.5 rounded-full text-xs border cursor-pointer"
                    [class]="appForm.value.publishMethod === 'FileUpload' ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/70 border-[#C5C8C7]'"
                  >
                    1. Upload Application File
                  </button>
                  <button
                    type="button"
                    (click)="appForm.patchValue({ publishMethod: 'ExternalUrl' })"
                    class="px-3.5 py-1.5 rounded-full text-xs border cursor-pointer"
                    [class]="appForm.value.publishMethod === 'ExternalUrl' ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/70 border-[#C5C8C7]'"
                  >
                    2. External Download URL
                  </button>
                </div>

                @if (appForm.value.publishMethod === 'FileUpload') {
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label class="btn-pill-glass !text-xs cursor-pointer">
                      <app-icon name="upload" [size]="14"></app-icon>
                      <span>{{ pendingBinaryFile()?.name || 'Select Binary (.zip, .exe, .dmg, .apk, .deb...)' }}</span>
                      <input type="file" (change)="onBinaryPicked($event)" class="hidden" />
                    </label>
                    <span class="text-[11px] text-[#454849]">Stored securely on filesystem with SHA-256 checksum.</span>
                  </div>
                } @else {
                  <div>
                    <label class="block text-xs font-medium text-[#252728] mb-1.5">External Download URL *</label>
                    <input formControlName="externalDownloadUrl" type="url" placeholder="https://releases.example.com/app-setup.zip" class="glass-input" />
                  </div>
                }
              </div>

              <!-- Mod Tag & Mod Description (Optional) -->
              <div class="glass-surface rounded-2xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="text-xs font-semibold text-[#181A1B] block">Mod Tag &amp; Mod Description (Optional)</span>
                    <span class="text-[11px] text-[#454849]">Mark modified builds with a custom badge and explain unlocked/patched features.</span>
                  </div>
                  @if (appForm.value.modTag?.trim()) {
                    <span class="read-more-green px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold">
                      {{ appForm.value.modTag?.trim() }}
                    </span>
                  }
                </div>

                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-2">Mod Tag Option</label>
                  <div class="flex flex-wrap gap-2 mb-2.5">
                    @for (preset of modTagPresets; track preset) {
                      <button
                        type="button"
                        (click)="setModTagPreset(preset)"
                        class="px-3 py-1 rounded-full text-[11px] border transition-all cursor-pointer"
                        [class]="(appForm.value.modTag || '') === preset
                          ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                          : 'bg-white/70 text-[#454849] border-[#C5C8C7] hover:bg-white'"
                      >
                        {{ preset || 'None (Standard)' }}
                      </button>
                    }
                  </div>
                  <input
                    formControlName="modTag"
                    type="text"
                    maxlength="80"
                    placeholder="e.g. MOD · Pro Unlocked (leave blank for standard release)"
                    class="glass-input"
                  />
                </div>

                <div>
                  <label class="block text-xs font-medium text-[#252728] mb-1.5">Mod Description</label>
                  <textarea
                    formControlName="modDescription"
                    rows="3"
                    maxlength="2000"
                    placeholder="Optional notes explaining what is modified, unlocked, or patched in this build..."
                    class="glass-input"
                  ></textarea>
                </div>
              </div>

              <!-- Flags & Release Notes -->
              <div class="flex flex-wrap gap-5 text-xs text-[#252728]">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input formControlName="isFeatured" type="checkbox" class="accent-[#181A1B]" />
                  <span>Featured on Hero</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input formControlName="isTrending" type="checkbox" class="accent-[#181A1B]" />
                  <span>Trending Collection</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input formControlName="isRecommended" type="checkbox" class="accent-[#181A1B]" />
                  <span>Recommended</span>
                </label>
              </div>

              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Release Notes (Changelog)</label>
                <input formControlName="releaseNotes" type="text" placeholder="Initial verified release..." class="glass-input" />
              </div>

              <div class="flex justify-end gap-3 pt-3 border-t border-[#D9DADB]">
                <button type="button" (click)="editorOpen.set(false)" class="btn-pill-glass !text-xs">Cancel</button>
                <button type="submit" [disabled]="appForm.invalid || selectedPlatforms().length === 0 || saving()" class="btn-pill-primary !text-xs">
                  {{ saving() ? 'Publishing...' : (editingAppId() ? 'Save Application' : 'Create & Publish') }}
                </button>
              </div>
            </form>

            <!-- LIVE PREVIEW CARD -->
            <div class="xl:col-span-4 space-y-4 sticky top-20">
              <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849] block">Live Storefront Preview</span>
              <div class="glass-card p-6 space-y-5">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-14 h-14 rounded-2xl bg-[#E8E9E7] border border-[#C5C8C7] overflow-hidden shrink-0 flex items-center justify-center">
                      @if (appForm.value.logoUrl) {
                        <img [src]="appForm.value.logoUrl" alt="Preview logo" class="w-full h-full object-cover" />
                      } @else {
                        <span class="font-mono text-xs text-[#454849]">APP</span>
                      }
                    </div>
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="px-2.5 py-0.5 rounded-full text-[10px] uppercase bg-[#E8E9E7] border border-[#C5C8C7] text-[#454849]">
                          {{ categoryNameFor(appForm.value.categoryId) }}
                        </span>
                        @if (appForm.value.modTag?.trim()) {
                          <span class="read-more-green px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold">
                            {{ appForm.value.modTag?.trim() }}
                          </span>
                        }
                      </div>
                      <h4 class="mt-1 text-lg font-semibold text-[#181A1B] truncate">
                        {{ appForm.value.name || 'Untitled Application' }}
                      </h4>
                    </div>
                  </div>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#181A1B] text-[#F4F4F1]">
                    {{ appForm.value.status }}
                  </span>
                </div>

                <p class="text-sm text-[#454849] leading-relaxed">
                  {{ appForm.value.shortDescription || 'Your concise application summary will preview here.' }}
                </p>

                @if (appForm.value.modDescription?.trim()) {
                  <div class="p-3 rounded-xl bg-[var(--glass-bg-subtle)] border border-[var(--glass-border)]">
                    <span class="block text-[10px] font-mono uppercase tracking-wider text-[#1F7A42]">Mod Notes</span>
                    <p class="text-xs text-[#252728] line-clamp-2 mt-0.5">{{ appForm.value.modDescription?.trim() }}</p>
                  </div>
                }

                <div class="flex flex-wrap gap-1.5">
                  @for (plat of selectedPlatforms(); track plat) {
                    <span class="px-2 py-0.5 rounded-full text-[10px] bg-white/75 border border-[#C5C8C7]">{{ plat }}</span>
                  }
                </div>

                <div class="pt-4 border-t border-[#D9DADB] flex justify-between text-xs font-mono text-[#454849]">
                  <span>v{{ appForm.value.currentVersion || '1.0.0' }}</span>
                  <span>{{ appForm.value.applicationSize || '12.0 MB' }}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- Filters Bar -->
      <div class="glass-surface rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="relative flex-1 max-w-md">
          <app-icon name="search" [size]="15" customClass="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#454849]"></app-icon>
          <input [(ngModel)]="search" (ngModelChange)="page = 1; loadApps()" type="text" placeholder="Search applications, developers..." class="glass-input !pl-10 !py-2" />
        </div>
        <div class="flex flex-wrap gap-2">
          @for (st of ['', 'Published', 'Pending', 'Draft', 'Unpublished', 'Rejected']; track st) {
            <button
              type="button"
              (click)="statusFilter = st; page = 1; loadApps()"
              class="px-3 py-1.5 rounded-full text-xs border transition-all cursor-pointer"
              [class]="statusFilter === st ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/65 text-[#454849] border-[#C5C8C7]'"
            >
              {{ st || 'All' }}
            </button>
          }
        </div>
      </div>

      <!-- Applications Table -->
      @if (loading()) {
        <app-skeleton-loader variant="table"></app-skeleton-loader>
      } @else {
        <div class="glass-surface rounded-3xl overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-[#D9DADB] bg-white/40 text-[10px] uppercase tracking-wider text-[#454849]">
                  <th class="py-3.5 px-5">Application</th>
                  <th class="py-3.5 px-4">Category</th>
                  <th class="py-3.5 px-4">Version</th>
                  <th class="py-3.5 px-4">Method</th>
                  <th class="py-3.5 px-4 text-right">Downloads</th>
                  <th class="py-3.5 px-4">Status</th>
                  <th class="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#D9DADB]/60">
                @for (app of apps(); track app.id) {
                  <tr class="hover:bg-white/45 transition-colors">
                    <td class="py-3.5 px-5">
                      <div class="flex items-center gap-3">
                        <img [src]="app.logoUrl" [alt]="app.name" class="w-9 h-9 rounded-xl object-cover bg-[#E8E9E7]" />
                        <div>
                          <div class="flex flex-wrap items-center gap-1.5">
                            <p class="font-semibold text-[#181A1B]">{{ app.name }}</p>
                            @if (app.modTag) {
                              <span class="read-more-green px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold">{{ app.modTag }}</span>
                            }
                          </div>
                          <p class="text-[11px] text-[#454849]">{{ app.developerName }}</p>
                        </div>
                      </div>
                    </td>
                    <td class="py-3.5 px-4 text-[#454849]">{{ app.categoryName }}</td>
                    <td class="py-3.5 px-4 font-mono">v{{ app.currentVersion }}</td>
                    <td class="py-3.5 px-4 text-[#454849]">{{ app.publishMethod }}</td>
                    <td class="py-3.5 px-4 text-right font-mono font-semibold">{{ app.totalDownloads | compactNumber }}</td>
                    <td class="py-3.5 px-4">
                      <span
                        class="px-2.5 py-0.5 rounded-full text-[11px] border"
                        [class]="app.status === 'Published'
                          ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]'
                          : 'bg-[#E8E9E7] text-[#252728] border-[#C5C8C7]'"
                      >
                        {{ app.status }}
                      </span>
                    </td>
                    <td class="py-3.5 px-5">
                      <div class="flex items-center justify-end gap-1.5">
                        @if (app.status !== 'Published') {
                          <button type="button" (click)="moderate(app, 'Published')" class="btn-pill-primary !py-1 !px-2.5 !text-[11px]">
                            Approve
                          </button>
                        } @else {
                          <button type="button" (click)="moderate(app, 'Unpublished')" class="btn-pill-glass !py-1 !px-2.5 !text-[11px]">
                            Unpublish
                          </button>
                        }
                        <button type="button" (click)="openVersionModal(app.id)" class="btn-pill-glass !py-1 !px-2.5 !text-[11px]">
                          Versions
                        </button>
                        <button type="button" (click)="openEditForm(app.id)" class="btn-pill-glass !py-1 !px-2.5 !text-[11px]">
                          Edit
                        </button>
                        <button type="button" (click)="deleteApp(app)" class="btn-pill-glass !py-1 !px-2 !text-[11px]">
                          <app-icon name="trash" [size]="12"></app-icon>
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
                <span>Page {{ pg.page }} of {{ pg.totalPages }} ({{ pg.totalCount }} apps)</span>
                <div class="flex gap-2">
                  <button type="button" [disabled]="!pg.hasPreviousPage" (click)="page = pg.page - 1; loadApps()" class="btn-pill-glass !py-1 !px-3 !text-xs">Prev</button>
                  <button type="button" [disabled]="!pg.hasNextPage" (click)="page = pg.page + 1; loadApps()" class="btn-pill-glass !py-1 !px-3 !text-xs">Next</button>
                </div>
              </div>
            }
          }
        </div>
      }
    </div>

    <!-- Version History & Release Update Modal -->
    @if (versionModalApp(); as detail) {
      <div class="fixed inset-0 z-50 bg-[#181A1B]/45 backdrop-blur-sm flex items-center justify-center p-4" (click)="versionModalApp.set(null)">
        <div class="glass-surface-strong rounded-3xl max-w-2xl w-full p-7 space-y-5 max-h-[90vh] overflow-y-auto" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-[#D9DADB] pb-3">
            <div>
              <h3 class="text-lg font-semibold text-[#181A1B]">{{ detail.name }} — Version Releases</h3>
              <p class="text-xs text-[#454849]">Current version: v{{ detail.currentVersion }}</p>
            </div>
            <button type="button" (click)="versionModalApp.set(null)" class="p-1.5 rounded-full hover:bg-white/60">
              <app-icon name="x" [size]="16"></app-icon>
            </button>
          </div>

          <form [formGroup]="versionForm" (ngSubmit)="publishNewVersion(detail.id)" class="p-4 rounded-2xl bg-white/60 border border-[#C5C8C7] space-y-3">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-[#252728]">Push Version Update</h4>
            <div class="grid sm:grid-cols-2 gap-3">
              <input formControlName="versionNumber" type="text" placeholder="e.g. 3.5.0" class="glass-input !py-2 font-mono" />
              <input formControlName="applicationSize" type="text" placeholder="43.1 MB" class="glass-input !py-2 font-mono" />
            </div>
            <textarea formControlName="releaseNotes" rows="2" placeholder="Changelog highlights..." class="glass-input"></textarea>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="btn-pill-glass !py-1.5 !px-3 !text-xs cursor-pointer">
                <app-icon name="upload" [size]="13"></app-icon>
                <span>{{ versionFile()?.name || 'Optional Binary File' }}</span>
                <input type="file" (change)="onVersionFile($event)" class="hidden" />
              </label>
              <button type="submit" [disabled]="versionForm.invalid" class="btn-pill-primary !py-1.5 !px-4 !text-xs">
                Publish Release
              </button>
            </div>
          </form>

          <div class="space-y-3">
            @for (v of detail.versions; track v.id) {
              <div class="p-4 rounded-2xl bg-white/55 border border-[#D9DADB] flex justify-between gap-4 text-xs">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono font-semibold text-[#181A1B]">v{{ v.versionNumber }}</span>
                    @if (v.isCurrent) {
                      <span class="px-2 py-0.5 rounded-full bg-[#181A1B] text-[#F4F4F1] text-[10px]">Current</span>
                    }
                  </div>
                  <p class="text-[#454849] mt-1">{{ v.releaseNotes }}</p>
                  @if (v.sha256Hash) {
                    <p class="font-mono text-[10px] text-[#A8AAA7] mt-1 break-all">SHA-256: {{ v.sha256Hash }}</p>
                  }
                </div>
                <span class="font-mono text-[#454849] shrink-0">{{ v.releaseDate | date:'mediumDate' }}</span>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminApplicationsComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  private readonly adminApi = inject(AdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly pendingTelegramSourceId = signal<number | null>(null);
  readonly apps = signal<ApplicationSummary[]>([]);
  readonly categories = signal<CategoryDto[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);

  readonly editorOpen = signal(false);
  readonly editingAppId = signal<number | null>(null);
  readonly selectedPlatforms = signal<string[]>(['Windows', 'macOS']);
  readonly screenshotUrls = signal<string[]>([]);
  readonly pendingBinaryFile = signal<File | null>(null);

  readonly versionModalApp = signal<ApplicationDetail | null>(null);
  readonly versionFile = signal<File | null>(null);

  readonly allPlatforms = ['Windows', 'Android', 'iOS', 'Linux', 'macOS', 'Web'];
  readonly modTagPresets = ['', 'MOD', 'Pro Unlocked', 'Ad-Free', 'Premium Mod', 'Unlocked'];

  search = '';
  statusFilter = '';
  page = 1;

  readonly appForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    categoryId: [1, [Validators.required]],
    logoUrl: ['/storage/Media/logos/monolith-notes-logo.svg'],
    bannerUrl: [''],
    shortDescription: ['', [Validators.required, Validators.maxLength(300)]],
    fullDescription: ['', [Validators.required]],
    currentVersion: ['1.0.0', [Validators.required]],
    releaseDate: [new Date().toISOString().slice(0, 10)],
    applicationSize: ['18.0 MB'],
    minimumRequirements: ['64-bit OS, 4 GB RAM'],
    developerName: ['', [Validators.required]],
    applicationWebsite: [''],
    privacyPolicyUrl: [''],
    publishMethod: ['ExternalUrl'],
    externalDownloadUrl: [''],
    modTag: ['', [Validators.maxLength(80)]],
    modDescription: ['', [Validators.maxLength(2000)]],
    status: ['Published'],
    isFeatured: [false],
    isTrending: [false],
    isRecommended: [false],
    releaseNotes: ['Initial release'],
  });

  readonly versionForm = this.fb.nonNullable.group({
    versionNumber: ['', Validators.required],
    applicationSize: [''],
    releaseNotes: ['', Validators.required],
  });

  ngOnInit(): void {
    this.adminApi.getCategoriesPaged(1, 50).subscribe({
      next: (res) => {
        this.categories.set(res.data ?? []);
        if (res.data?.length && !this.editorOpen()) this.appForm.patchValue({ categoryId: res.data[0].id });
      },
    });
    this.loadApps();

    const params = this.route.snapshot.queryParamMap;
    const editAppId = Number(params.get('editAppId'));
    const telegramFileId = Number(params.get('telegramFileId'));
    if (editAppId > 0) {
      this.openEditForm(editAppId);
    } else if (telegramFileId > 0) {
      this.prefillFromTelegramFile(telegramFileId);
    }
  }

  loadApps(): void {
    this.loading.set(true);
    this.storeApi
      .getApplications({
        page: this.page,
        pageSize: 25,
        search: this.search,
        status: this.statusFilter,
        sortBy: 'created',
        sortOrder: 'desc',
        publicOnly: false,
      })
      .subscribe({
        next: (res) => {
          this.apps.set(res.data ?? []);
          this.pagination.set(res.pagination ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Failed to load applications');
        },
      });
  }

  categoryNameFor(id?: number | null): string {
    return this.categories().find((c) => c.id === Number(id))?.name || 'Category';
  }

  openNewForm(): void {
    this.editingAppId.set(null);
    this.pendingTelegramSourceId.set(null);
    this.pendingBinaryFile.set(null);
    this.apkLogoExtracted.set(false);
    this.screenshotUrls.set([]);
    this.selectedPlatforms.set(['Windows', 'macOS']);
    this.appForm.reset({
      name: '',
      categoryId: this.categories()[0]?.id ?? 1,
      logoUrl: '/storage/Media/logos/monolith-notes-logo.svg',
      bannerUrl: '',
      shortDescription: '',
      fullDescription: '',
      currentVersion: '1.0.0',
      releaseDate: new Date().toISOString().slice(0, 10),
      applicationSize: '18.0 MB',
      minimumRequirements: '64-bit OS, 4 GB RAM',
      developerName: '',
      applicationWebsite: '',
      privacyPolicyUrl: '',
      publishMethod: 'ExternalUrl',
      externalDownloadUrl: 'https://releases.example.com/setup.zip',
      modTag: '',
      modDescription: '',
      status: 'Published',
      isFeatured: false,
      isTrending: false,
      isRecommended: false,
      releaseNotes: 'Initial verified release.',
    });
    this.editorOpen.set(true);
  }

  openEditForm(id: number): void {
    this.storeApi.getApplicationDetail(id).subscribe({
      next: (res) => {
        const d = res.data;
        this.editingAppId.set(d.id);
        this.pendingBinaryFile.set(null);
    this.apkLogoExtracted.set(false);
        this.selectedPlatforms.set(d.supportedPlatforms);
        this.screenshotUrls.set(d.screenshots.map((s) => s.imageUrl));
        this.appForm.patchValue({
          name: d.name,
          categoryId: d.categoryId,
          logoUrl: d.logoUrl,
          bannerUrl: d.bannerUrl ?? '',
          shortDescription: d.shortDescription,
          fullDescription: d.fullDescription,
          currentVersion: d.currentVersion,
          releaseDate: d.releaseDate.slice(0, 10),
          applicationSize: d.applicationSize,
          minimumRequirements: d.minimumRequirements,
          developerName: d.developerName,
          applicationWebsite: d.applicationWebsite ?? '',
          privacyPolicyUrl: d.privacyPolicyUrl ?? '',
          publishMethod: d.publishMethod,
          externalDownloadUrl: d.externalDownloadUrl ?? '',
          modTag: d.modTag ?? '',
          modDescription: d.modDescription ?? '',
          status: d.status,
          isFeatured: d.isFeatured,
          isTrending: d.isTrending,
          isRecommended: d.isRecommended,
          releaseNotes: d.versions[0]?.releaseNotes ?? '',
        });
        this.editorOpen.set(true);
      },
    });
  }

  setModTagPreset(preset: string): void {
    this.appForm.patchValue({ modTag: preset });
  }

  togglePlatform(platform: string): void {
    this.selectedPlatforms.update((list) =>
      list.includes(platform) ? list.filter((x) => x !== platform) : [...list, platform]
    );
  }

  uploadAsset(event: Event, folder: 'logos' | 'banners', control: 'logoUrl' | 'bannerUrl'): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.adminApi.uploadMedia(file, folder).subscribe({
      next: (res) => {
        if (control === 'logoUrl') this.apkLogoExtracted.set(false);
        this.appForm.patchValue({ [control]: res.data.url });
        this.toast.success('Image uploaded');
      },
      error: () => this.toast.error('Image upload failed'),
    });
  }

  uploadScreenshot(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.adminApi.uploadMedia(file, 'screenshots').subscribe({
      next: (res) => {
        this.screenshotUrls.update((list) => [...list, res.data.url]);
        this.toast.success('Screenshot added');
      },
      error: () => this.toast.error('Screenshot upload failed'),
    });
  }

  removeScreenshotAt(idx: number): void {
    this.screenshotUrls.update((list) => list.filter((_, i) => i !== idx));
  }

  readonly extractingApkLogo = signal(false);
  readonly apkLogoExtracted = signal(false);

  private prefillFromTelegramFile(sourceFileId: number): void {
    this.adminApi.getTelegramFiles({ page: 1, pageSize: 100 }).subscribe({
      next: (res) => {
        const item = (res.data ?? []).find((f) => f.id === sourceFileId);
        if (!item) return;
        this.openNewFromTelegram(item);
      },
    });
  }

  private openNewFromTelegram(item: TelegramSourceFile): void {
    this.openNewForm();
    this.pendingTelegramSourceId.set(item.id);
    const cleanName = item.fileName
      .replace(/\.[^/.]+$/, '')
      .replace(/\s*\(\d+\)\s*$/g, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    const isApk = item.fileName.toLowerCase().endsWith('.apk');
    this.selectedPlatforms.set(isApk ? ['Android'] : ['Windows', 'Android']);
    this.appForm.patchValue({
      name: cleanName || item.fileName,
      applicationSize: item.formattedSize || '18.0 MB',
      publishMethod: 'ExternalUrl',
      externalDownloadUrl: item.botDeepLink,
      logoUrl: item.iconUrl || '/storage/Media/logos/monolith-notes-logo.svg',
      minimumRequirements: isApk ? 'Android 8.0+' : '64-bit OS, 4 GB RAM',
    });
    if (item.iconUrl) {
      this.apkLogoExtracted.set(true);
    }
    this.toast.info('Pre-filled from Telegram Vault', `${item.fileName} ready to publish.`);
  }

  async extractLogoFromApkPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await this.extractAndApplyApkLogo(file, true);
  }

  onBinaryPicked(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.pendingBinaryFile.set(file);

    if (file.name.toLowerCase().endsWith('.apk') && this.appForm.value.publishMethod === 'FileUpload') {
      void this.extractAndApplyApkLogo(file, false);
    }
  }

  private async extractAndApplyApkLogo(file: File, updateSizeIfEmpty: boolean): Promise<void> {
    this.extractingApkLogo.set(true);
    if (updateSizeIfEmpty && file.size > 0) {
      this.appForm.patchValue({ applicationSize: formatPackageSize(file.size) });
    }

    try {
      const localIcon = await extractIconFromApk(file);
      if (localIcon) {
        this.adminApi.uploadMedia(localIcon.file, 'logos').subscribe({
          next: (res) => {
            this.extractingApkLogo.set(false);
            this.appForm.patchValue({ logoUrl: res.data.url });
            this.apkLogoExtracted.set(true);
            this.toast.success('App icon extracted locally from APK', 'Preview updated without uploading the full APK.');
          },
          error: () => {
            this.extractingApkLogo.set(false);
            this.toast.error('Failed to upload extracted icon');
          },
        });
        return;
      }
    } catch {
      // Fall back to server extraction below
    }

    this.adminApi.extractApkLogo(file).subscribe({
      next: (res) => {
        this.extractingApkLogo.set(false);
        if (res.data?.url) {
          this.appForm.patchValue({ logoUrl: res.data.url });
          this.apkLogoExtracted.set(true);
          this.toast.success('App logo extracted from APK', 'Preview updated — you can upload a custom logo to change it.');
        } else {
          this.toast.info('No raster launcher icon found in APK', 'Upload a custom image anytime.');
        }
      },
      error: () => {
        this.extractingApkLogo.set(false);
        this.toast.error('APK icon extraction failed');
      },
    });
  }

  saveApplication(): void {
    if (this.appForm.invalid || this.saving()) return;
    this.saving.set(true);
    const val = this.appForm.getRawValue();
    const payload = {
      ...val,
      modTag: val.modTag.trim() || null,
      modDescription: val.modDescription.trim() || null,
      supportedPlatforms: this.selectedPlatforms(),
      screenshotUrls: this.screenshotUrls(),
    };

    const id = this.editingAppId();
    const pendingTgId = !id ? this.pendingTelegramSourceId() : null;
    const obs = id ? this.adminApi.updateApplication(id, payload) : this.adminApi.createApplication(payload);

    obs.subscribe({
      next: (res) => {
        const savedId = res.data.id;
        if (pendingTgId) {
          this.pendingTelegramSourceId.set(null);
          this.adminApi.linkTelegramFile(pendingTgId, savedId, true, true).subscribe({ error: () => {} });
        }
        const bin = this.pendingBinaryFile();
        if (bin && val.publishMethod === 'FileUpload') {
          this.adminApi.uploadApplicationPackage(savedId, bin, val.currentVersion, val.releaseNotes).subscribe({
            next: () => {
              this.saving.set(false);
              this.editorOpen.set(false);
              this.toast.success('Application & binary package saved');
              this.loadApps();
            },
            error: (err) => {
              this.saving.set(false);
              if (!id) this.editingAppId.set(savedId);
              this.toast.error('App saved, binary upload failed', err?.error?.message || 'Please retry uploading the binary package.');
              this.loadApps();
            },
          });
        } else {
          this.saving.set(false);
          this.editorOpen.set(false);
          this.toast.success(id ? 'Application updated' : 'Application published');
          this.loadApps();
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error('Save failed', err?.error?.message || 'Check required fields.');
      },
    });
  }

  moderate(app: ApplicationSummary, status: string): void {
    this.adminApi.moderateApplication(app.id, status).subscribe({
      next: () => {
        this.toast.success(`${app.name} marked ${status}`);
        this.loadApps();
      },
    });
  }

  openVersionModal(id: number): void {
    this.versionFile.set(null);
    this.versionForm.reset();
    this.storeApi.getApplicationDetail(id).subscribe({
      next: (res) => this.versionModalApp.set(res.data),
    });
  }

  onVersionFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.versionFile.set(file);
  }

  publishNewVersion(appId: number): void {
    if (this.versionForm.invalid) return;
    const val = this.versionForm.getRawValue();
    const bin = this.versionFile();
    if (bin) {
      this.adminApi.uploadApplicationPackage(appId, bin, val.versionNumber, val.releaseNotes).subscribe({
        next: () => {
          this.toast.success(`Version ${val.versionNumber} uploaded & published`);
          this.openVersionModal(appId);
          this.loadApps();
        },
        error: (err) => this.toast.error('Upload failed', err?.error?.message),
      });
    } else {
      this.adminApi.addApplicationVersion(appId, { ...val, setAsCurrent: true }).subscribe({
        next: () => {
          this.toast.success(`Version ${val.versionNumber} published`);
          this.openVersionModal(appId);
          this.loadApps();
        },
      });
    }
  }

  async deleteApp(app: ApplicationSummary): Promise<void> {
    const ok = await this.confirmDialog.confirm({
      title: `Delete "${app.name}"?`,
      message: 'This permanently deletes the application listing, versions, reviews, and uploaded files.',
      confirmLabel: 'Delete Permanently',
      destructive: true,
    });
    if (!ok) return;

    this.adminApi.deleteApplication(app.id).subscribe({
      next: () => {
        this.toast.success('Application deleted');
        this.loadApps();
      },
    });
  }
}
