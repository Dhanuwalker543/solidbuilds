import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { ToastService } from '../../../core/services/toast.service';
import { CategoryDto, PaginationMeta } from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';
import { CompactNumberPipe } from '../../../shared/pipes/format.pipes';

@Component({
  selector: 'app-admin-categories',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, AppIconComponent, SkeletonLoaderComponent, EmptyStateComponent, CompactNumberPipe],
  template: `
    <div class="space-y-7">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Catalog Taxonomy</span>
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Category Management</h2>
        </div>
        <button type="button" (click)="openCreate()" class="btn-pill-primary !text-xs self-start">
          <app-icon name="plus" [size]="15"></app-icon>
          <span>Add Category</span>
        </button>
      </div>

      <!-- Search & Filter Bar -->
      <div class="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div class="relative flex-1 max-w-md">
          <app-icon name="search" [size]="15" customClass="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#454849]"></app-icon>
          <input
            [(ngModel)]="search"
            (ngModelChange)="page = 1; loadCategories()"
            type="text"
            placeholder="Search categories..."
            class="glass-input !pl-10 !py-2"
          />
        </div>
        <div class="flex items-center gap-2">
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; loadCategories()" class="glass-input !w-auto !py-2 text-xs">
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      <!-- Glass Category Cards Grid -->
      @if (loading()) {
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          @for (s of [1,2,3,4,5,6]; track s) { <app-skeleton-loader variant="card"></app-skeleton-loader> }
        </div>
      } @else if (categories().length === 0) {
        <app-empty-state
          icon="compass"
          title="No categories found"
          message="Create a category or clear your search filter."
          actionLabel="Add Category"
          (action)="openCreate()"
        ></app-empty-state>
      } @else {
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          @for (cat of categories(); track cat.id) {
            <div class="glass-card p-6 flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-3 mb-4">
                  <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-2xl bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#181A1B]">
                      <app-icon [name]="cat.icon" [size]="20"></app-icon>
                    </div>
                    <div>
                      <span class="font-mono text-[10px] uppercase tracking-wider text-[#454849]">Order #{{ cat.displayOrder }}</span>
                      <h3 class="text-base font-semibold text-[#181A1B]">{{ cat.name }}</h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="toggleActive(cat)"
                    class="px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer"
                    [class]="cat.isActive ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-[#E8E9E7] text-[#454849] border-[#C5C8C7]'"
                  >
                    {{ cat.isActive ? 'Active' : 'Inactive' }}
                  </button>
                </div>

                @if (cat.imageUrl) {
                  <div class="mb-4 h-28 rounded-2xl overflow-hidden border border-[#D9DADB] bg-[#E8E9E7]">
                    <img [src]="cat.imageUrl" [alt]="cat.name" class="w-full h-full object-cover" />
                  </div>
                }

                <p class="text-xs text-[#454849] leading-relaxed line-clamp-2">{{ cat.description }}</p>
              </div>

              <div class="mt-5 pt-4 border-t border-[#D9DADB] space-y-3">
                <div class="flex justify-between text-[11px] font-mono text-[#454849]">
                  <span>{{ cat.applicationCount }} apps &middot; {{ cat.totalDownloads | compactNumber }} dl</span>
                  <span>{{ cat.createdAt | date:'mediumDate' }}</span>
                </div>
                <div class="flex gap-2">
                  <button type="button" (click)="openEdit(cat)" class="btn-pill-glass flex-1 !py-1.5 !text-xs">
                    <app-icon name="edit" [size]="13"></app-icon>
                    <span>Edit</span>
                  </button>
                  <button type="button" (click)="removeCategory(cat)" class="btn-pill-glass !py-1.5 !px-3 !text-xs" title="Delete category">
                    <app-icon name="trash" [size]="13"></app-icon>
                  </button>
                </div>
              </div>
            </div>
          }
        </div>

        @if (pagination(); as pg) {
          @if (pg.totalPages > 1) {
            <div class="flex items-center justify-between pt-4 border-t border-[#D9DADB] text-xs font-mono">
              <span>Page {{ pg.page }} of {{ pg.totalPages }} ({{ pg.totalCount }} total)</span>
              <div class="flex gap-2">
                <button type="button" [disabled]="!pg.hasPreviousPage" (click)="page = pg.page - 1; loadCategories()" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Prev</button>
                <button type="button" [disabled]="!pg.hasNextPage" (click)="page = pg.page + 1; loadCategories()" class="btn-pill-glass !py-1.5 !px-3.5 !text-xs">Next</button>
              </div>
            </div>
          }
        }
      }
    </div>

    <!-- Create / Edit Drawer Modal -->
    @if (modalOpen()) {
      <div class="fixed inset-0 z-50 bg-[#181A1B]/40 backdrop-blur-sm flex items-center justify-center p-4" (click)="modalOpen.set(false)">
        <div class="glass-surface-strong rounded-3xl max-w-lg w-full p-7 space-y-5 shadow-2xl" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between">
            <h3 class="text-lg font-semibold text-[#181A1B]">{{ editingId() ? 'Edit Category' : 'Add New Category' }}</h3>
            <button type="button" (click)="modalOpen.set(false)" class="p-1.5 rounded-full hover:bg-white/60">
              <app-icon name="x" [size]="16"></app-icon>
            </button>
          </div>

          <form [formGroup]="form" (ngSubmit)="saveCategory()" class="space-y-4">
            <div class="grid sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Category Name *</label>
                <input formControlName="name" type="text" placeholder="e.g. Productivity" class="glass-input" />
              </div>
              <div>
                <label class="block text-xs font-medium text-[#252728] mb-1.5">Display Order *</label>
                <input formControlName="displayOrder" type="number" class="glass-input font-mono" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Description</label>
              <textarea formControlName="description" rows="2" class="glass-input" placeholder="Concise description of apps in this category..."></textarea>
            </div>

            <div>
              <label class="block text-xs font-medium text-[#252728] mb-2">Icon Selection</label>
              <div class="flex flex-wrap gap-2">
                @for (ic of availableIcons; track ic) {
                  <button
                    type="button"
                    (click)="form.patchValue({ icon: ic })"
                    class="w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer"
                    [class]="form.value.icon === ic ? 'bg-[#181A1B] text-[#F4F4F1] border-[#181A1B]' : 'bg-white/65 text-[#454849] border-[#C5C8C7]'"
                    [title]="ic"
                  >
                    <app-icon [name]="ic" [size]="16"></app-icon>
                  </button>
                }
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-[#252728] mb-1.5">Category Image (Upload or URL)</label>
              <div class="flex gap-2">
                <input formControlName="imageUrl" type="text" placeholder="/storage/Media/categories/..." class="glass-input flex-1" />
                <label class="btn-pill-glass !py-2 !px-3.5 !text-xs cursor-pointer shrink-0">
                  Upload
                  <input type="file" accept="image/*" (change)="uploadCategoryImage($event)" class="hidden" />
                </label>
              </div>
            </div>

            <label class="flex items-center gap-2 text-xs text-[#252728] cursor-pointer">
              <input formControlName="isActive" type="checkbox" class="accent-[#181A1B]" />
              <span>Active and visible in public catalog</span>
            </label>

            <div class="flex justify-end gap-2.5 pt-2 border-t border-[#D9DADB]">
              <button type="button" (click)="modalOpen.set(false)" class="btn-pill-glass !text-xs">Cancel</button>
              <button type="submit" [disabled]="form.invalid || saving()" class="btn-pill-primary !text-xs">
                {{ saving() ? 'Saving...' : 'Save Category' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class AdminCategoriesComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly categories = signal<CategoryDto[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);

  readonly availableIcons = ['layers', 'terminal', 'compass', 'sliders', 'shield', 'aperture', 'briefcase', 'book', 'disc', 'cube', 'grid'];

  search = '';
  statusFilter: 'all' | 'active' | 'inactive' = 'all';
  page = 1;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(500)]],
    icon: ['layers'],
    imageUrl: [''],
    displayOrder: [1, [Validators.required]],
    isActive: [true],
  });

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading.set(true);
    const activeParam = this.statusFilter === 'all' ? null : this.statusFilter === 'active';
    this.adminApi.getCategoriesPaged(this.page, 9, this.search, activeParam).subscribe({
      next: (res) => {
        this.categories.set(res.data ?? []);
        this.pagination.set(res.pagination ?? null);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Unable to load categories');
      },
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset({ name: '', description: '', icon: 'layers', imageUrl: '', displayOrder: (this.categories().length || 0) + 1, isActive: true });
    this.modalOpen.set(true);
  }

  openEdit(cat: CategoryDto): void {
    this.editingId.set(cat.id);
    this.form.patchValue({
      name: cat.name,
      description: cat.description,
      icon: cat.icon,
      imageUrl: cat.imageUrl ?? '',
      displayOrder: cat.displayOrder,
      isActive: cat.isActive,
    });
    this.modalOpen.set(true);
  }

  uploadCategoryImage(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.adminApi.uploadMedia(file, 'categories').subscribe({
      next: (res) => {
        if (res.data?.url) {
          this.form.patchValue({ imageUrl: res.data.url });
          this.toast.success('Category image uploaded');
        }
      },
      error: () => this.toast.error('Image upload failed'),
    });
  }

  saveCategory(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const raw = this.form.getRawValue();
    const payload = { ...raw, imageUrl: raw.imageUrl || undefined };
    const id = this.editingId();

    const obs = id ? this.adminApi.updateCategory(id, payload) : this.adminApi.createCategory(payload);
    obs.subscribe({
      next: () => {
        this.saving.set(false);
        this.modalOpen.set(false);
        this.toast.success(id ? 'Category updated' : 'Category created');
        this.loadCategories();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error('Validation error', err?.error?.message || 'Duplicate or invalid category.');
      },
    });
  }

  toggleActive(cat: CategoryDto): void {
    this.adminApi.toggleCategoryStatus(cat.id, !cat.isActive).subscribe({
      next: (res) => {
        this.categories.update((list) => list.map((c) => (c.id === cat.id ? res.data : c)));
        this.toast.info(`${cat.name} ${res.data.isActive ? 'activated' : 'deactivated'}`);
      },
    });
  }

  async removeCategory(cat: CategoryDto): Promise<void> {
    const ok = await this.confirmDialog.confirm({
      title: `Delete "${cat.name}"?`,
      message: 'Categories containing applications cannot be deleted until apps are reassigned.',
      confirmLabel: 'Delete Category',
      destructive: true,
    });
    if (!ok) return;

    this.adminApi.deleteCategory(cat.id).subscribe({
      next: () => {
        this.toast.success('Category deleted');
        this.loadCategories();
      },
      error: (err) => this.toast.error('Cannot delete category', err?.error?.message),
    });
  }
}
