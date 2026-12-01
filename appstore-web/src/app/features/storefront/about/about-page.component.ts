import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlatformSettings } from '../../../core/models/api.models';
import { StoreApiService } from '../../../core/services/store-api.service';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { ArcScrollDirective, ClipRevealDirective, CursorSpotlightDirective, MagneticDirective, ScrollRevealDirective } from '../../../shared/directives/motion.directives';

@Component({
  selector: 'app-about-page',
  standalone: true,
  imports: [RouterLink, AppIconComponent, ScrollRevealDirective, ArcScrollDirective, ClipRevealDirective, CursorSpotlightDirective, MagneticDirective],
  template: `
    <div class="relative overflow-hidden">
      <!-- Metallic Rings Backdrop -->
      <div class="pointer-events-none absolute top-16 right-[-140px] w-[540px] h-[540px] opacity-60 hidden md:block">
        <div class="metallic-ring-thick w-full h-full"></div>
        <div class="metallic-ring absolute inset-14"></div>
      </div>

      <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 md:py-24 space-y-14 sm:space-y-24 relative z-10">
        <!-- Brand Introduction with Circular Typography Seal -->
        <section class="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div class="space-y-6 sm:space-y-8 max-w-3xl">
            <div class="flex items-center gap-3">
              <span class="circle-index">01</span>
              <span class="text-xs uppercase tracking-[0.22em] text-[#454849]">About SolidBuilds</span>
            </div>
            <h1 class="text-3xl sm:text-6xl lg:text-7xl font-semibold tracking-[-0.035em] leading-[1.03] text-[#181A1B]">
              Software curation built on quiet precision.
            </h1>
            <p class="text-base sm:text-xl text-[#454849] leading-relaxed max-w-2xl">
              We believe discovering desktop and mobile tools should feel calm, transparent, verified, and unburdened by noise.
            </p>
          </div>

          <!-- Circular Typography Seal (desktop / reduced-motion safe) -->
          <div class="hidden md:flex items-center justify-center relative w-28 h-28 shrink-0">
            <svg viewBox="0 0 120 120" class="w-full h-full animate-[spin_28s_linear_infinite] motion-reduce:animate-none text-[#454849]" aria-hidden="true">
              <defs>
                <path id="sbSealCircle" d="M 60, 60 m -44, 0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0" />
              </defs>
              <text class="fill-current text-[9.5px] font-mono uppercase tracking-[0.26em]">
                <textPath href="#sbSealCircle" startOffset="0%">VERIFIED RELEASES · SOLIDBUILDS ·</textPath>
              </text>
            </svg>
            <span class="absolute font-mono text-xs font-semibold text-[#181A1B]">SB</span>
          </div>
        </section>

        <!-- Platform Mission & Difference -->
        <section appScrollReveal class="grid md:grid-cols-12 gap-8 items-start">
          <div class="md:col-span-5 space-y-3">
            <span class="circle-index">02</span>
            <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Our Mission</h2>
            <p class="text-sm text-[#454849] leading-relaxed">
              Every release on SolidBuilds undergoes checksum validation, platform compatibility verification, and structured changelog documentation before entering the public catalog.
            </p>
          </div>
          <div class="md:col-span-7 grid sm:grid-cols-2 gap-5" appArcScroll [arcRadius]="14">
            <div appCursorSpotlight class="glass-card p-6 space-y-2">
              <span class="font-mono text-xs text-[#A8AAA7]">A1</span>
              <h3 class="text-base font-semibold text-[#181A1B]">What Makes Us Different</h3>
              <p class="text-xs text-[#454849] leading-relaxed">
                No sponsored ad slots, no repackaged installers, and no opaque binary mirrors. Every archive records a cryptographic SHA-256 fingerprint.
              </p>
            </div>
            <div appCursorSpotlight class="glass-card p-6 space-y-2">
              <span class="font-mono text-xs text-[#A8AAA7]">A2</span>
              <h3 class="text-base font-semibold text-[#181A1B]">Discovery Experience</h3>
              <p class="text-xs text-[#454849] leading-relaxed">
                Curated collections, fast navigation, and clean layouts make evaluating complex software effortless.
              </p>
            </div>
          </div>
        </section>

        <!-- Our Vision (Dark Luxury Immersive Card) -->
        <section appClipReveal appCursorSpotlight class="glass-card-dark p-10 md:p-16 relative overflow-hidden">
          <div class="pointer-events-none absolute -right-24 -bottom-24 w-96 h-96 opacity-35 hidden sm:block">
            <div class="metallic-ring w-full h-full"></div>
          </div>
          <div class="max-w-3xl space-y-5 relative z-10">
            <span class="inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/25 font-mono text-xs text-[#D9DADB]">03</span>
            <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F4F1]">Our Vision</h2>
            <p class="text-base text-[#D9DADB] leading-relaxed">
              An enduring ecosystem where independent developers reach engineers, professionals, and everyday users directly — backed by transparent analytics and community moderation.
            </p>
          </div>
        </section>

        <!-- Contact & Privacy -->
        <section appScrollReveal class="grid md:grid-cols-2 gap-8 items-stretch">
          <div appCursorSpotlight class="glass-surface rounded-3xl p-8 space-y-4">
            <span class="circle-index">04</span>
            <h3 class="text-2xl font-semibold text-[#181A1B]">Contact Concierge</h3>
            <p class="text-sm text-[#454849] leading-relaxed">
              Questions regarding developer onboarding, binary verification, or support inquiries can be directed to our operations desk.
            </p>
            <p class="font-mono text-sm text-[#181A1B]">
              <a [href]="'mailto:' + (settings()?.supportEmail || 'dhanusubramanir@gmail.com')" class="hover:underline">
                {{ settings()?.supportEmail || 'dhanusubramanir@gmail.com' }}
              </a>
            </p>
            <div class="pt-2">
              <a routerLink="/support" appMagnetic class="btn-pill-primary !text-xs">
                <span>Open Support Ticket</span>
                <app-icon name="arrow-right" [size]="14"></app-icon>
              </a>
            </div>
          </div>

          <div appCursorSpotlight class="glass-surface rounded-3xl p-8 space-y-4">
            <span class="circle-index">05</span>
            <h3 class="text-2xl font-semibold text-[#181A1B]">Privacy &amp; Telemetry</h3>
            <p class="text-sm text-[#454849] leading-relaxed">
              {{ settings()?.privacyDisclosure || 'We collect minimal IP-derived region, browser, and device diagnostics strictly for download integrity and aggregate analytics.' }}
            </p>
            <div class="pt-2">
              <a routerLink="/applications" class="btn-pill-glass !text-xs">Explore Catalog</a>
            </div>
          </div>
        </section>
      </div>
    </div>
  `,
})
export class AboutPageComponent implements OnInit {
  private readonly storeApi = inject(StoreApiService);
  readonly settings = signal<PlatformSettings | null>(null);

  ngOnInit(): void {
    this.storeApi.getPlatformSettings().subscribe({
      next: (res) => {
        if (res.success && res.data) this.settings.set(res.data);
      },
    });
  }
}
