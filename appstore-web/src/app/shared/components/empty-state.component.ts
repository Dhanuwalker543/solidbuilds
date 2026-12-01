import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [AppIconComponent],
  template: `
    <div class="glass-surface rounded-3xl p-10 text-center max-w-lg mx-auto">
      <div class="w-14 h-14 mx-auto rounded-full bg-[#E8E9E7] border border-[#C5C8C7] flex items-center justify-center text-[#454849]">
        <app-icon [name]="icon" [size]="24"></app-icon>
      </div>
      <h3 class="mt-4 text-lg font-semibold text-[#181A1B]">{{ title }}</h3>
      <p class="mt-2 text-sm text-[#454849] leading-relaxed">{{ message }}</p>
      @if (actionLabel) {
        <button type="button" (click)="action.emit()" class="btn-pill-glass mt-5 !text-xs">
          {{ actionLabel }}
        </button>
      }
    </div>
  `,
})
export class EmptyStateComponent {
  @Input() icon = 'alert';
  @Input() title = 'Nothing here yet';
  @Input() message = 'No records match your current criteria.';
  @Input() actionLabel = '';
  @Output() action = new EventEmitter<void>();
}
