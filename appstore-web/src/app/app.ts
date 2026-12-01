import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BotChallengeModalComponent } from './shared/components/bot-challenge-modal.component';
import { ConfirmDialogComponent, ToastContainerComponent } from './shared/components/toast-and-confirm.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastContainerComponent, ConfirmDialogComponent, BotChallengeModalComponent],
  template: `
    <router-outlet></router-outlet>
    <app-toast-container></app-toast-container>
    <app-confirm-dialog></app-confirm-dialog>
    <app-bot-challenge-modal></app-bot-challenge-modal>
  `,
})
export class App {}
