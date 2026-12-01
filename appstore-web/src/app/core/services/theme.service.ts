import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storageKey = 'solidbuilds_theme';
  readonly mode = signal<ThemeMode>('light');

  constructor() {
    const saved = localStorage.getItem(this.storageKey) as ThemeMode | null;
    const prefersDark =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    this.setTheme(saved ?? (prefersDark ? 'dark' : 'light'));
  }

  toggle(): void {
    this.setTheme(this.mode() === 'light' ? 'dark' : 'light');
  }

  setTheme(next: ThemeMode): void {
    this.mode.set(next);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
    }
    localStorage.setItem(this.storageKey, next);
  }
}
