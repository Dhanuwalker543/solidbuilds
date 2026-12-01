import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationSummary } from '../../core/models/api.models';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-kinetic-track',
  standalone: true,
  imports: [RouterLink, AppIconComponent],
  template: `
    @if (apps.length > 0) {
      <section class="relative w-full border-b border-[#D9DADB]/70 bg-[#E8E9E7]/45 select-none">
        <!-- Left & Right Nudge Buttons -->
        <button
          type="button"
          (click)="nudge(-1)"
          aria-label="Scroll apps left"
          class="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full glass-surface-strong items-center justify-center text-[#181A1B] hover:scale-105 transition-transform cursor-pointer shadow-md"
        >
          <app-icon name="chevron-left" [size]="15"></app-icon>
        </button>

        <button
          type="button"
          (click)="nudge(1)"
          aria-label="Scroll apps right"
          class="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full glass-surface-strong items-center justify-center text-[#181A1B] hover:scale-105 transition-transform cursor-pointer shadow-md"
        >
          <app-icon name="chevron-right" [size]="15"></app-icon>
        </button>

        <!-- Full-Width Clipped Viewport with Generous Top Room so Floating Labels Never Clip -->
        <div
          #viewport
          class="w-full pt-12 pb-6 sm:pt-14 sm:pb-7 [overflow-x:clip] [overflow-y:visible]"
          (mouseenter)="paused.set(true)"
          (mouseleave)="paused.set(false); hoveredUid.set(null)"
        >
          <div
            #track
            class="flex items-center gap-3 sm:gap-4 w-max will-change-transform px-2"
            [style.transform]="'translate3d(' + offsetX().toFixed(1) + 'px, 0, 0)'"
          >
            @for (item of doubleTrack(); track item.uid) {
              <a
                [routerLink]="['/applications', item.app.id]"
                (pointerdown)="selectedUid.set(item.uid)"
                (click)="selectedUid.set(item.uid)"
                (mouseenter)="hoveredUid.set(item.uid)"
                [style.view-transition-name]="selectedUid() === item.uid ? 'sb-selected-app' : null"
                class="relative group flex flex-col items-center shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                [style.transform]="dockTransform(item.index)"
                [class.z-40]="hoveredUid() === item.uid"
                [class.z-20]="hoveredIndex() !== null && Math.abs(hoveredIndex()! - item.index) === 1"
              >
                @if (hoveredUid() === item.uid) {
                  <span
                    class="hidden sm:block absolute -top-10 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-white text-[#181A1B] text-[11px] font-medium whitespace-nowrap shadow-lg border border-[#C5C8C7]/90 pointer-events-none z-50"
                  >
                    {{ item.app.name }}
                  </span>
                }
                <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-white p-0.5 shadow-sm border border-[#C5C8C7]/80 group-hover:shadow-xl transition-shadow">
                  <img
                    [src]="item.app.logoUrl"
                    [alt]="item.app.name"
                    class="w-full h-full object-cover rounded-[13px]"
                    loading="lazy"
                  />
                </div>
              </a>
            }
          </div>
        </div>
      </section>
    }
  `,
})
export class AppKineticTrackComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() apps: ApplicationSummary[] = [];

  @ViewChild('viewport') viewportRef?: ElementRef<HTMLElement>;
  @ViewChild('track') trackRef?: ElementRef<HTMLElement>;

  readonly hoveredUid = signal<string | null>(null);
  readonly selectedUid = signal<string | null>(null);
  readonly paused = signal(false);
  readonly offsetX = signal(0);
  readonly doubleTrack = signal<{ uid: string; index: number; app: ApplicationSummary }[]>([]);
  readonly Math = Math;

  private halfWidth = 0;
  private velocity = 0;
  private lastScrollY = 0;
  private rafId?: number;
  private observer?: IntersectionObserver;
  private isVisible = true;
  private reducedMotion = false;

  hoveredIndex(): number | null {
    const uid = this.hoveredUid();
    if (!uid) return null;
    return this.doubleTrack().find((x) => x.uid === uid)?.index ?? null;
  }

  dockTransform(index: number): string {
    const hovered = this.hoveredIndex();
    if (hovered === null) return 'translate3d(0, 0, 0) scale(1)';
    const dist = Math.abs(hovered - index);
    if (dist === 0) return 'translate3d(0, -8px, 0) scale(1.26)';
    if (dist === 1) return 'translate3d(0, -4px, 0) scale(1.13)';
    if (dist === 2) return 'translate3d(0, -1px, 0) scale(1.05)';
    return 'translate3d(0, 0, 0) scale(1)';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('apps' in changes) {
      this.rebuildTrack();
    }
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lastScrollY = window.scrollY || 0;
    this.measureHalfWidth();

    if (this.viewportRef?.nativeElement && typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          this.isVisible = entries.some((e) => e.isIntersecting);
        },
        { rootMargin: '80px 0px' }
      );
      this.observer.observe(this.viewportRef.nativeElement);
    }

    if (!this.reducedMotion) {
      this.loop();
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    this.measureHalfWidth();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.reducedMotion || !this.isVisible) return;
    const currentY = window.scrollY || 0;
    const delta = currentY - this.lastScrollY;
    this.lastScrollY = currentY;
    this.velocity = Math.max(-18, Math.min(18, this.velocity + delta * 0.14));
  }

  nudge(direction: -1 | 1): void {
    this.velocity += -direction * 14;
    if (this.reducedMotion) {
      this.offsetX.update((v) => this.wrapOffset(v - direction * 240));
    }
  }

  private rebuildTrack(): void {
    if (!this.apps || this.apps.length === 0) {
      this.doubleTrack.set([]);
      return;
    }

    // Repeat base set enough times to span even ultra-wide 2560px screens seamlessly
    const minItemsPerHalf = 22;
    const baseSet: ApplicationSummary[] = [];
    while (baseSet.length < minItemsPerHalf) {
      baseSet.push(...this.apps);
    }

    const full = [...baseSet, ...baseSet].map((app, index) => ({
      uid: `dock-${index}-${app.id}`,
      index,
      app,
    }));
    this.doubleTrack.set(full);
    setTimeout(() => this.measureHalfWidth(), 0);
  }

  private measureHalfWidth(): void {
    const el = this.trackRef?.nativeElement;
    if (!el) return;
    this.halfWidth = el.scrollWidth * 0.5;
  }

  private wrapOffset(next: number): number {
    if (this.halfWidth <= 0) return next;
    let wrapped = next;
    if (wrapped <= -this.halfWidth) wrapped += this.halfWidth;
    if (wrapped > 0) wrapped -= this.halfWidth;
    return wrapped;
  }

  private loop = (): void => {
    if (this.isVisible) {
      if (this.halfWidth <= 0) this.measureHalfWidth();
      const baseSpeed = this.paused() ? 0 : -0.55;
      if (baseSpeed !== 0 || Math.abs(this.velocity) > 0.05) {
        this.offsetX.update((v) => this.wrapOffset(v + baseSpeed - this.velocity));
        this.velocity *= 0.91;
        if (Math.abs(this.velocity) < 0.04) this.velocity = 0;
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.observer?.disconnect();
  }
}
