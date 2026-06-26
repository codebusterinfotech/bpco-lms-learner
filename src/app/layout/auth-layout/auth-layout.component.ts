// src/app/layout/auth-layout/auth-layout.component.ts
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Shared chrome for the learner auth screens (login / central login / workspace
 * picker / forgot / reset / callback): Elevity wordmark, centered card on the
 * warm cream background, and a page footer. Each screen renders its own in-card
 * content. Fully responsive — the card fills the viewport on mobile.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet],
  templateUrl: './auth-layout.component.html',
  styleUrl: './auth-layout.component.scss',
})
export class AuthLayoutComponent {}
