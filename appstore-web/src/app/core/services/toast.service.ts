import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private counter = 0;
  readonly toasts = signal<ToastMessage[]>([]);

  success(title: string, description?: string): void {
    this.push('success', title, description);
  }

  error(title: string, description?: string): void {
    this.push('error', title, description);
  }

  info(title: string, description?: string): void {
    this.push('info', title, description);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private push(kind: ToastMessage['kind'], title: string, description?: string): void {
    const id = ++this.counter;
    this.toasts.update((list) => [...list, { id, kind, title, description }]);
    setTimeout(() => this.dismiss(id), 4500);
  }
}
