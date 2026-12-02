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
export class ArcScrollDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private reducedMotion = false;
  private isVisible = true;
  private observer?: IntersectionObserver;

  @Input() arcRadius = 26;
  @Input() arcAngleOffset = 0;
  @Input() arcRotateFactor = 0.03;

  ngOnInit(): void {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.reducedMotion || window.innerWidth < 768) return;

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          this.isVisible = entries.some((e) => e.isIntersecting);
        },
        { rootMargin: '120px 0px' }
      );
      this.observer.observe(this.el.nativeElement);
    }
    this.updateTransform();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.reducedMotion || !this.isVisible || window.innerWidth < 768) return;
    requestAnimationFrame(() => this.updateTransform());
  }

  private updateTransform(): void {
    if (this.reducedMotion || !this.isVisible || window.innerWidth < 768) return;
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

  ngOnDestroy(): void {
    this.observer?.disconnect();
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

@Directive({
  selector: '[appMagnetic]',
  standalone: true,
})
export class MagneticDirective implements OnInit {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private enabled = false;

  @Input() magneticStrength = 0.16;

  ngOnInit(): void {
    this.enabled =
      typeof window !== 'undefined' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      window.matchMedia('(pointer: fine)').matches;
    if (this.enabled) {
      this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)');
    }
  }

  @HostListener('mousemove', ['$event'])
  onMouseMove(e: MouseEvent): void {
    if (!this.enabled) return;
    const rect = this.el.nativeElement.getBoundingClientRect();
    const dx = Math.max(-6, Math.min(6, (e.clientX - (rect.left + rect.width * 0.5)) * this.magneticStrength));
    const dy = Math.max(-5, Math.min(5, (e.clientY - (rect.top + rect.height * 0.5)) * this.magneticStrength));
    this.renderer.setStyle(this.el.nativeElement, 'transform', `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`);
  }

  @HostListener('mouseleave')
  onMouseLeave(): void {
    if (!this.enabled) return;
    this.renderer.setStyle(this.el.nativeElement, 'transform', 'translate3d(0, 0, 0)');
  }
}

@Directive({
  selector: '[appCursorSpotlight]',
  standalone: true,
})
export class CursorSpotlightDirective implements OnInit {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private enabled = false;
  private insideGroup = false;

  @Input() spotlightTone: 'light' | 'dark' | 'auto' = 'auto';

  ngOnInit(): void {
    this.enabled =
      typeof window !== 'undefined' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      window.matchMedia('(pointer: fine)').matches;
    this.renderer.addClass(this.el.nativeElement, 'spotlight-card');
    if (this.spotlightTone === 'dark') {
      this.renderer.addClass(this.el.nativeElement, 'spotlight-card-dark');
    }
    this.insideGroup = Boolean(this.el.nativeElement.closest('[appSpotlightGroup]'));
  }

  @HostListener('mousemove', ['$event'])
  onMouseMove(e: MouseEvent): void {
    if (!this.enabled || this.insideGroup) return;
    const rect = this.el.nativeElement.getBoundingClientRect();
    const x = `${(e.clientX - rect.left).toFixed(0)}px`;
    const y = `${(e.clientY - rect.top).toFixed(0)}px`;
    this.el.nativeElement.style.setProperty('--spot-x', x);
    this.el.nativeElement.style.setProperty('--spot-y', y);
    this.el.nativeElement.style.setProperty('--spot-opacity', '1');
    this.el.nativeElement.style.setProperty('--spot-border-opacity', '1');
  }

  @HostListener('mouseleave')
  onMouseLeave(): void {
    if (!this.enabled || this.insideGroup) return;
    this.el.nativeElement.style.setProperty('--spot-opacity', '0');
    this.el.nativeElement.style.setProperty('--spot-border-opacity', '0');
  }
}

@Directive({
  selector: '[appSpotlightGroup]',
  standalone: true,
})
export class SpotlightGroupDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private enabled = false;
  private rafId?: number;

  ngOnInit(): void {
    this.enabled =
      typeof window !== 'undefined' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      window.matchMedia('(pointer: fine)').matches;
  }

  @HostListener('mousemove', ['$event'])
  onMouseMove(e: MouseEvent): void {
    if (!this.enabled) return;
    const cx = e.clientX;
    const cy = e.clientY;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => this.updateCards(cx, cy));
  }

  @HostListener('mouseleave')
  onMouseLeave(): void {
    if (!this.enabled) return;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    const cards = this.el.nativeElement.querySelectorAll('.spotlight-card') as NodeListOf<HTMLElement>;
    cards.forEach((card) => {
      card.style.setProperty('--spot-opacity', '0');
      card.style.setProperty('--spot-border-opacity', '0');
    });
  }

  private updateCards(cx: number, cy: number): void {
    const proximity = 150;
    const cards = this.el.nativeElement.querySelectorAll('.spotlight-card') as NodeListOf<HTMLElement>;
    cards.forEach((card) => {
      const rect = card.getBoundingClientRect();
      const x = cx - rect.left;
      const y = cy - rect.top;
      card.style.setProperty('--spot-x', `${x.toFixed(0)}px`);
      card.style.setProperty('--spot-y', `${y.toFixed(0)}px`);

      const dx = Math.max(0, rect.left - cx, cx - rect.right);
      const dy = Math.max(0, rect.top - cy, cy - rect.bottom);
      const dist = Math.hypot(dx, dy);

      if (dist === 0) {
        card.style.setProperty('--spot-opacity', '1');
        card.style.setProperty('--spot-border-opacity', '1');
      } else if (dist < proximity) {
        const borderAlpha = (1 - dist / proximity) * 0.92;
        card.style.setProperty('--spot-opacity', '0');
        card.style.setProperty('--spot-border-opacity', borderAlpha.toFixed(2));
      } else {
        card.style.setProperty('--spot-opacity', '0');
        card.style.setProperty('--spot-border-opacity', '0');
      }
    });
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}

@Directive({
  selector: '[appClipReveal]',
  standalone: true,
})
export class ClipRevealDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private observer?: IntersectionObserver;

  ngOnInit(): void {
    const node = this.el.nativeElement;
    this.renderer.addClass(node, 'clip-reveal');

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
      { threshold: 0.06 }
    );
    this.observer.observe(node);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}

@Directive({
  selector: '[appGsapHero]',
  standalone: true,
})
export class GsapHeroDirective implements OnInit {
  private readonly el = inject(ElementRef<HTMLElement>);

  async ngOnInit(): Promise<void> {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const targets = Array.from(this.el.nativeElement.querySelectorAll('[data-hero-stagger]')) as HTMLElement[];
    if (targets.length === 0) return;

    try {
      const { gsap } = await import('gsap');
      gsap.fromTo(
        targets,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.065,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
    } catch {
      // Fallback: leave elements visible
    }
  }
}

@Directive({
  selector: '[appGsapScroll]',
  standalone: true,
})
export class GsapScrollDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private triggerInstance?: { kill: () => void };

  @Input() scrollY = 18;

  async ngOnInit(): Promise<void> {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      window.innerWidth < 768
    ) {
      return;
    }

    try {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ]);
      gsap.registerPlugin(ScrollTrigger);

      const tween = gsap.fromTo(
        this.el.nativeElement,
        { y: this.scrollY, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.6,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: this.el.nativeElement,
            start: 'top 88%',
            once: true,
          },
        }
      );
      this.triggerInstance = tween.scrollTrigger;
    } catch {
      // Fallback gracefully
    }
  }

  ngOnDestroy(): void {
    this.triggerInstance?.kill();
  }
}
