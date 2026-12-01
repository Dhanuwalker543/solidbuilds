import { Component, ElementRef, EventEmitter, HostListener, Input, Output, inject, signal } from '@angular/core';
import { AppIconComponent } from './app-icon.component';

export interface GlassSelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-glass-select',
  standalone: true,
  imports: [AppIconComponent],
  template: `
    <div class="relative w-full">
      <button
        type="button"
        (click)="toggle($event)"
        [attr.aria-label]="ariaLabel"
        [attr.aria-expanded]="open()"
        class="glass-input flex items-center justify-between gap-2 text-left cursor-pointer select-none !pr-3"
      >
        <span class="truncate text-[#181A1B]">{{ selectedLabel }}</span>
        <app-icon
          name="chevron-down"
          [size]="15"
          [customClass]="'text-[#454849] shrink-0 transition-transform duration-200 ' + (open() ? 'rotate-180' : '')"
        ></app-icon>
      </button>

      @if (open()) {
        <div
          role="listbox"
          class="absolute left-0 right-0 mt-2 z-50 glass-surface-strong rounded-2xl p-1.5 shadow-2xl border border-[#C5C8C7]/85 space-y-0.5"
        >
          @for (opt of options; track opt.value) {
            <button
              type="button"
              role="option"
              [attr.aria-selected]="opt.value === value"
              (click)="select(opt.value)"
              class="w-full px-3 py-2 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-2 transition-all cursor-pointer text-left"
              [class]="opt.value === value
                ? 'bg-[#181A1B] text-[#F4F4F1] font-medium shadow-sm'
                : 'text-[#252728] hover:bg-white/85 hover:text-[#181A1B]'"
            >
              <span class="truncate">{{ opt.label }}</span>
              @if (opt.value === value) {
                <app-icon name="check" [size]="13" customClass="shrink-0"></app-icon>
              }
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class GlassSelectComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  @Input() options: GlassSelectOption[] = [];
  @Input() value = '';
  @Input() placeholder = 'Select';
  @Input() ariaLabel = 'Select option';
  @Output() valueChange = new EventEmitter<string>();

  readonly open = signal(false);

  get selectedLabel(): string {
    return this.options.find((o) => o.value === this.value)?.label ?? this.placeholder;
  }

  toggle(event: Event): void {
    event.stopPropagation();
    this.open.update((v) => !v);
  }

  select(nextValue: string): void {
    this.open.set(false);
    if (nextValue !== this.value) {
      this.value = nextValue;
      this.valueChange.emit(nextValue);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open.set(false);
  }
}
