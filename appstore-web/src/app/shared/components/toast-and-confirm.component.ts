import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [AppIconComponent],
  template: `
    <div class="fixed bottom-5 right-5 z-[90] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="pointer-events-auto rounded-2xl p-4 flex items-start gap-3 transition-all duration-300"
          [class]="toast.kind === 'error' ? 'glass-card-dark border-[#A8AAA7]/40' : 'glass-surface-strong'"
          role="status"
        >
          <div
            class="w-8 h-8 rounded-full flex items-center justify-center shrink-0 border"
            [class]="toast.kind === 'error'
              ? 'bg-[#454849] border-[#A8AAA7]/40 text-[#F4F4F1]'
              : toast.kind === 'success'
              ? 'bg-[#252728] border-[#252728] text-[#F4F4F1]'
              : 'bg-[#E8E9E7] border-[#C5C8C7] text-[#252728]'"
          >
            <app-icon [name]="toast.kind === 'error' ? 'alert' : toast.kind === 'success' ? 'check' : 'bell'" [size]="15"></app-icon>
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium" [class]="toast.kind === 'error' ? 'text-[#F4F4F1]' : 'text-[#181A1B]'">
              {{ toast.title }}
            </p>
            @if (toast.description) {
              <p class="text-xs mt-0.5 leading-relaxed" [class]="toast.kind === 'error' ? 'text-[#D9DADB]' : 'text-[#454849]'">
                {{ toast.description }}
              </p>
            }
          </div>
          <button
            type="button"
            (click)="toastService.dismiss(toast.id)"
            class="opacity-60 hover:opacity-100 p-1 rounded-full"
            aria-label="Dismiss notification"
          >
            <app-icon name="x" [size]="14"></app-icon>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  template: `
    @if (dialog.pending(); as modal) {
      <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#181A1B]/35 backdrop-blur-sm">
        <div class="glass-surface-strong rounded-3xl max-w-md w-full p-7 shadow-2xl border border-[#C5C8C7]">
          <h3 class="text-lg font-semibold text-[#181A1B]">{{ modal.title }}</h3>
          <p class="mt-2.5 text-sm text-[#454849] leading-relaxed">{{ modal.message }}</p>
          <div class="mt-6 flex items-center justify-end gap-3">
            <button type="button" (click)="dialog.respond(false)" class="btn-pill-glass !text-xs">
              {{ modal.cancelLabel }}
            </button>
            <button
              type="button"
              (click)="dialog.respond(true)"
              class="btn-pill-primary !text-xs"
            >
              {{ modal.confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly dialog = inject(ConfirmDialogService);
}
