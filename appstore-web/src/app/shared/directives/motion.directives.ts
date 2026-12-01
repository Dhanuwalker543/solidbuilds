import {
  Directive,
  ElementRef,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Renderer2,
  SimpleChanges,
  inject,
} from '@angular/core';

@Directive({
  selector: '[appScrollReveal]',
  standalone: true,
})
export class ScrollRevealDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private observer?: IntersectionObserver;

  @Input() revealDelay = 0;

  ngOnInit(): void {
    const node = this.el.nativeElement;
    this.renderer.addClass(node, 'reveal-item');
    this.renderer.setStyle(node, '--reveal-delay', `${this.revealDelay}ms`);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
      this.renderer.addClass(node, 'is-revealed');
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this.renderer.addClass(node, 'is-revealed');
            this.observer?.unobserve(node);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );
    this.observer.observe(node);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}

@Directive({
  selector: '[appArcScroll]',
  standalone: true,
})
export class ArcScrollDirective implements OnInit {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private reducedMotion = false;

  @Input() arcRadius = 26;
  @Input() arcAngleOffset = 0;
  @Input() arcRotateFactor = 0.03;

  ngOnInit(): void {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.updateTransform();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.reducedMotion) return;
    requestAnimationFrame(() => this.updateTransform());
  }

  private updateTransform(): void {
    if (this.reducedMotion) return;
    const rect = this.el.nativeElement.getBoundingClientRect();
    const viewportCenter = window.innerHeight * 0.5;
    const progress = (rect.top + rect.height * 0.5 - viewportCenter) / window.innerHeight;
    const clamped = Math.max(-1.2, Math.min(1.2, progress));
    const angle = clamped * 0.65 + this.arcAngleOffset;
    const x = Math.sin(angle) * this.arcRadius;
    const y = (1 - Math.cos(angle)) * (this.arcRadius * 0.55);
    const deg = clamped * 18 * this.arcRotateFactor * 20;
    this.renderer.setStyle(this.el.nativeElement, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${deg.toFixed(2)}deg)`);
  }
}

@Directive({
  selector: '[appAnimatedCounter]',
  standalone: true,
})
export class AnimatedCounterDirective implements OnChanges, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  @Input('appAnimatedCounter') targetValue = 0;
  @Input() counterSuffix = '';

  private rafId?: number;
  private currentShown = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if ('targetValue' in changes) {
      this.animateTo(Number(this.targetValue) || 0);
    }
  }

  private animateTo(target: number): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.el.nativeElement.textContent = target.toLocaleString() + this.counterSuffix;
      this.currentShown = target;
      return;
    }

    const start = this.currentShown;
    const duration = 680;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const val = Math.round(start + (target - start) * eased);
      this.currentShown = val;
      this.el.nativeElement.textContent = val.toLocaleString() + this.counterSuffix;
      if (elapsed < 1) {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
