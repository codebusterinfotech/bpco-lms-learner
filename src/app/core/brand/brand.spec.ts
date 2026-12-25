// SW4 client branding in the learner app (the build setting environment.brandName).
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { AuthLayoutComponent } from '../../layout/auth-layout/auth-layout.component';
import { BrandTitleStrategy, brandIcon, brandName, brandTitle, displayName } from './brand';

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
});
