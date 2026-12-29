// SW4 client branding in the learner app (the build setting environment.brandName).
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { AuthLayoutComponent } from '../../layout/auth-layout/auth-layout.component';
import { BrandTitleStrategy, brandIcon, brandName, brandText, brandTitle, displayName } from './brand';
import { googleErrorMessage, loginErrorMessage } from '../auth/auth-errors';

@Component({ template: '' })
class BlankPage {}

describe('SW4 client branding (learner app)', () => {
  afterEach(() => {
    environment.brandName = null;
  });

  it('BR-F01 SW4: without the setting the name, the icon and the page titles are ElevityHub', () => {
    expect(brandName()).toBeNull();
    expect(displayName()).toBe('ElevityHub');
    expect(brandIcon()).toBe('elevityhub-icon.svg');
    expect(brandTitle('Sign in · ElevityHub')).toBe('Sign in · ElevityHub');
  });

  it('BR-F02 SW4: with the setting the name, the icon and the page titles are the client\'s', () => {
    expect(brandName('BPCO')).toBe('BPCO');
    expect(displayName('BPCO')).toBe('BPCO');
    expect(brandIcon('BPCO')).toBe('icon.svg');
    expect(brandTitle('Sign in · ElevityHub', 'BPCO')).toBe('Sign in · BPCO');
    expect(brandTitle('ElevityHub', 'BPCO')).toBe('BPCO');
  });

  it('BR-F03 SW4: an empty setting counts as not set', () => {
    expect(brandName('')).toBeNull();
    expect(brandName('   ')).toBeNull();
    expect(displayName('  ')).toBe('ElevityHub');
    expect(brandTitle('Sign in · ElevityHub', ' ')).toBe('Sign in · ElevityHub');
  });

  it('BR-F04 SW4: the sign-in header shows the client\'s name next to its icon', () => {
    environment.brandName = 'BPCO';
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AuthLayoutComponent);
    fixture.detectChanges();
    const mark: HTMLElement = fixture.nativeElement.querySelector('.wordmark');
    expect(mark.textContent?.trim()).toBe('BPCO');
    expect(mark.querySelector('img')?.getAttribute('src')).toBe('icon.svg');
  });

  it('BR-F05 SW4: without the setting the sign-in header is the ElevityHub one', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AuthLayoutComponent);
    fixture.detectChanges();
    const mark: HTMLElement = fixture.nativeElement.querySelector('.wordmark');
    expect(mark.textContent?.trim()).toBe('ElevityHub');
    expect(mark.querySelector('.wordmark-hub')?.textContent).toBe('Hub');
    expect(mark.querySelector('img')?.getAttribute('src')).toBe('elevityhub-icon.svg');
  });

  it('BR-F06 SW4: the browser tab title carries the client\'s name', async () => {
    environment.brandName = 'BPCO';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: BlankPage, title: 'Sign in · ElevityHub' }]),
        { provide: TitleStrategy, useClass: BrandTitleStrategy },
      ],
    });
    await RouterTestingHarness.create('/');
    expect(TestBed.inject(Title).getTitle()).toBe('Sign in · BPCO');
  });

  it('BR-F07 SW60: a text names the client, with the right "a" or "an"', () => {
    expect(brandText('You already have an ElevityHub login.', 'BPCO')).toBe('You already have a BPCO login.');
    expect(brandText('You already have an ElevityHub login.', 'Acme')).toBe('You already have an Acme login.');
    expect(brandText('You already have an ElevityHub login.', null)).toBe('You already have an ElevityHub login.');
  });

  it('BR-F08 SW60: the footer before sign-in has the client\'s name and no ElevityHub links', () => {
    environment.brandName = 'BPCO';
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AuthLayoutComponent);
    fixture.detectChanges();
    const footer: HTMLElement = fixture.nativeElement.querySelector('.page-footer');
    expect(footer.textContent?.trim()).toBe('© 2026 BPCO');
    expect(footer.querySelectorAll('a').length).toBe(0);
    expect(fixture.nativeElement.innerHTML).not.toMatch(/elevityhub/i);
  });

  it('BR-F09 SW60: sign-in problems name the client', () => {
    environment.brandName = 'BPCO';
    expect(googleErrorMessage('AUTH_GOOGLE_EMAIL_NOT_FOUND')).toContain('No BPCO account');
    expect(googleErrorMessage('SOMETHING_ELSE')).toBe('Sign-in failed. Please try again.');
    expect(loginErrorMessage({ code: 'TENANT_SUSPENDED', message: '' })).toBe('This workspace is suspended. Contact BPCO support.');
  });
});
