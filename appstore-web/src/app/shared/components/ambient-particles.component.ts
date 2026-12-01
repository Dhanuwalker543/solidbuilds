import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';

interface ParticleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

@Component({
  selector: 'app-ambient-particles',
  standalone: true,
  template: `<canvas #canvas class="pointer-events-none absolute inset-0 w-full h-full opacity-55" aria-hidden="true"></canvas>`,
})
export class AmbientParticlesComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas') canvasRef?: ElementRef<HTMLCanvasElement>;

  private ctx: CanvasRenderingContext2D | null = null;
  private particles: ParticleNode[] = [];
  private rafId?: number;
  private observer?: IntersectionObserver;
  private isVisible = true;
  private reducedMotion = false;
  private width = 0;
  private height = 0;
  private mouseX = -9999;
  private mouseY = -9999;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || typeof window === 'undefined') return;

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;

    this.resizeCanvas();
    this.initParticles();

    if (this.reducedMotion) {
      this.drawFrame();
      return;
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          if (visible && !this.isVisible) {
            this.isVisible = true;
            this.loop();
          } else if (!visible) {
            this.isVisible = false;
            if (this.rafId) cancelAnimationFrame(this.rafId);
          }
        },
        { threshold: 0.01 }
      );
      this.observer.observe(canvas);
    }

    this.loop();
  }

  @HostListener('window:resize')
  onResize(): void {
    this.resizeCanvas();
  }

  @HostListener('window:mousemove', ['$event'])
  onMouseMove(e: MouseEvent): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || window.innerWidth < 768) return;
    const rect = canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
  }

  private resizeCanvas(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const parent = canvas.parentElement;
    this.width = parent?.clientWidth || window.innerWidth;
    this.height = parent?.clientHeight || 520;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(this.width * dpr);
    canvas.height = Math.floor(this.height * dpr);
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private initParticles(): void {
    const count = window.innerWidth < 768 ? 8 : 22;
    this.particles = Array.from({ length: count }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      r: Math.random() * 1.4 + 0.9,
    }));
  }

  private loop = (): void => {
    if (!this.isVisible || this.reducedMotion) return;
    this.updateParticles();
    this.drawFrame();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateParticles(): void {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > this.width) p.vx *= -1;
      if (p.y < 0 || p.y > this.height) p.vy *= -1;

      const dx = this.mouseX - p.x;
      const dy = this.mouseY - p.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0 && distSq < 18000) {
        p.x += dx * 0.0025;
        p.y += dy * 0.0025;
      }
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const dotColor = isDark ? 'rgba(197, 200, 199, 0.34)' : 'rgba(69, 72, 73, 0.24)';
    const lineColor = isDark ? 'rgba(197, 200, 199, 0.09)' : 'rgba(69, 72, 73, 0.08)';

    ctx.fillStyle = dotColor;
    for (const p of this.particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 0.8;
    for (let i = 0; i < this.particles.length; i++) {
      for (let j = i + 1; j < this.particles.length; j++) {
        const a = this.particles[i];
        const b = this.particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy < 14400) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.observer?.disconnect();
  }
}
