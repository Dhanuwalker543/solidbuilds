import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BotGuardService } from '../../core/services/bot-guard.service';
import { AppIconComponent } from './app-icon.component';

@Component({
  selector: 'app-bot-challenge-modal',
  standalone: true,
  imports: [FormsModule, AppIconComponent],
  template: `
    @if (botGuard.activeChallenge(); as active) {
      <div class="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#181A1B]/45 backdrop-blur-sm">
        <div class="glass-surface-strong rounded-3xl max-w-md w-full p-7 shadow-2xl border border-[#C5C8C7] space-y-5">
          <div class="flex items-start gap-3.5">
            <div class="w-10 h-10 rounded-full bg-[#181A1B] text-[#F4F4F1] flex items-center justify-center shrink-0">
              <app-icon name="shield" [size]="18"></app-icon>
            </div>
            <div>
              <span class="block text-[10px] uppercase tracking-[0.2em] text-[#454849]">Automated Activity Shield</span>
              <h3 class="text-lg font-semibold text-[#181A1B]">Quick Security Verification</h3>
            </div>
          </div>

          <p class="text-xs text-[#454849] leading-relaxed">
            {{ active.reasonMessage }}
          </p>

          <div class="p-4 rounded-2xl bg-[#E8E9E7]/85 border border-[#C5C8C7]/80 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-semibold text-[#181A1B] font-mono">{{ active.challenge.prompt }}</span>
              <button
                type="button"
                (click)="botGuard.refreshChallengePrompt()"
                class="text-[11px] font-medium text-[#252728] underline cursor-pointer"
              >
                New check
              </button>
            </div>

            <input
              type="text"
              inputmode="numeric"
              [(ngModel)]="answer"
              (keyup.enter)="verify()"
              placeholder="Enter numeric answer..."
              class="glass-input font-mono text-center"
              autofocus
            />
          </div>

          @if (botGuard.challengeError(); as errMsg) {
            <div class="p-3 rounded-xl bg-[#252728] text-[#F4F4F1] text-xs flex items-center gap-2">
              <app-icon name="alert" [size]="14"></app-icon>
              <span>{{ errMsg }}</span>
            </div>
          }

          <div class="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              (click)="cancel()"
              class="btn-pill-glass !text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              [disabled]="!answer.trim() || botGuard.verifying()"
              (click)="verify()"
              class="btn-pill-primary !text-xs"
            >
              {{ botGuard.verifying() ? 'Verifying...' : 'Verify & Continue' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class BotChallengeModalComponent {
  readonly botGuard = inject(BotGuardService);
  answer = '';

  async verify(): Promise<void> {
    if (!this.answer.trim() || this.botGuard.verifying()) return;
    await this.botGuard.submitChallengeAnswer(this.answer);
    this.answer = '';
  }

  cancel(): void {
    this.answer = '';
    this.botGuard.cancelChallenge();
  }
}
