import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toast } from 'primeng/toast';
import { ConfirmDialogComponent } from './shared/confirm/confirm-dialog.component';
import { BottomSheetHostComponent } from './features/learn/shared/components/bottom-sheet/bottom-sheet-host.component';
import { PwaBannerComponent } from './core/pwa/pwa-banner.component';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    Toast,
    ConfirmDialogComponent,
    BottomSheetHostComponent,
    PwaBannerComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly title = signal('elevity-hub-learner');
}
