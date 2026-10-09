// Component test for the 2FA code step (AuthService mocked).
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/auth/auth.service';
import type { LoginResponse } from '../../../core/auth/auth.models';
import { TwoFactorStepComponent } from './two-factor-step.component';

type Verify = (token: string, code: string, trust: boolean) => Promise<LoginResponse>;

describe('TwoFactorStepComponent', () => {
  /** Renders the step with a fresh AuthService mock for each test. */
  async function render(verify: Verify) {
    const verifyTwoFactor = vi.fn(verify);
    await TestBed.configureTestingModule({
      imports: [TwoFactorStepComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: { verifyTwoFactor } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(TwoFactorStepComponent);
    fixture.componentRef.setInput('challengeToken', 'ch1');
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      form: { controls: { code: { setValue(v: string): void }; trustDevice: { setValue(v: boolean): void } } };
      onSubmit(): Promise<void>;
    };
    return { fixture, component, verifyTwoFactor };
  }

  const httpError = (status: number, code: string) => new HttpErrorResponse({ status, error: { code, message: 'x' } });

  it('sends the code and the trust choice, then emits verified', async () => {
    const res = { user: {}, redirectTo: '/' } as LoginResponse;
    const { fixture, component, verifyTwoFactor } = await render(async () => res);
    const verified = vi.fn();
    fixture.componentInstance.verified.subscribe(verified);

    component.form.controls.code.setValue('123456');
    component.form.controls.trustDevice.setValue(true);
    await component.onSubmit();

    expect(verifyTwoFactor).toHaveBeenCalledWith('ch1', '123456', true);
    expect(verified).toHaveBeenCalledWith(res);
  });

  it('shows a message on a wrong code and stays on the step', async () => {
    const { fixture, component } = await render(async () => {
      throw httpError(400, 'AUTH_2FA_CODE_INVALID');
    });
    component.form.controls.code.setValue('000000');
    await component.onSubmit();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('That code is not valid');
  });

  it('goes back to the password form with a message when the attempt expired', async () => {
    const { fixture, component } = await render(async () => {
      throw httpError(401, 'AUTH_2FA_CHALLENGE_INVALID');
    });
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    component.form.controls.code.setValue('111111');
    await component.onSubmit();
    expect(cancelled).toHaveBeenCalledWith(expect.stringContaining('expired'));
  });

  it('has a trust checkbox and links to the lost-phone reset page', async () => {
    const { fixture } = await render(async () => ({}) as LoginResponse);
    expect(fixture.nativeElement.querySelector('input[type=checkbox]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/2fa-reset"]')).not.toBeNull();
  });
});
