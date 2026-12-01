import { Injectable, signal } from '@angular/core';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface PendingConfirm extends ConfirmDialogOptions {
  resolve: (accepted: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  readonly pending = signal<PendingConfirm | null>(null);

  confirm(options: ConfirmDialogOptions): Promise<boolean> {
    return new Promise((resolve) => {
      this.pending.set({
        confirmLabel: 'Confirm',
        cancelLabel: 'Cancel',
        destructive: false,
        ...options,
        resolve,
      });
    });
  }

  respond(accepted: boolean): void {
    const current = this.pending();
    if (current) {
      this.pending.set(null);
      current.resolve(accepted);
    }
  }
}
