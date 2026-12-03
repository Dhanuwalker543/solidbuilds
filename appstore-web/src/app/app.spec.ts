import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { App } from './app';
import { AuthService } from './core/auth/auth.service';
import { resolveBackendAssetUrl } from './core/interceptors/auth.interceptor';
import { CompactNumberPipe } from './shared/pipes/format.pipes';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

describe('SolidBuilds Core', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'admin/login', component: DummyRouteComponent },
          { path: 'admin/settings', component: DummyRouteComponent },
        ]),
        provideHttpClient(),
      ],
    }).compileComponents();
  });

  it('creates root application component', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('calculates age accurately from date of birth', () => {
    const auth = TestBed.inject(AuthService);
    const today = new Date();
    const dobYear = today.getFullYear() - 25;
    const dob = `${dobYear}-01-01`;
    const age = auth.calculateAgeFromDob(dob);
    expect(age).toBeGreaterThanOrEqual(24);
    expect(age).toBeLessThanOrEqual(26);
  });

  it('formats compact download counts cleanly', () => {
    const pipe = new CompactNumberPipe();
    expect(pipe.transform(18420)).toBe('18.4K');
    expect(pipe.transform(1250000)).toBe('1.3M');
    expect(pipe.transform(420)).toBe('420');
  });

  it('rejects expired admin sessions and redirects to /admin/login', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/settings');
    localStorage.setItem(
      'atelier_admin_session_v1',
      JSON.stringify({
        token: 'expired-jwt',
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        user: {
          id: 1,
          fullName: 'SolidBuilds Administrator',
          email: 'ops.admin@solidbuilds.io',
          age: 28,
          isBlocked: false,
          roles: ['Admin'],
        },
      }),
    );

    const auth = TestBed.inject(AuthService);
    const navigateSpy = vi.spyOn(router, 'navigate');

    expect(auth.ensureValidAdminSession()).toBe(false);
    expect(localStorage.getItem('atelier_admin_session_v1')).toBeNull();

    auth.verifyAdminSessionWithServer();
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/login'], {
      queryParams: { returnUrl: '/admin/settings' },
    });
  });

  it('accepts valid non-expired admin session across hydration', () => {
    localStorage.setItem(
      'atelier_admin_session_v1',
      JSON.stringify({
        token: 'valid-jwt',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        user: {
          id: 1,
          fullName: 'SolidBuilds Administrator',
          email: 'ops.admin@solidbuilds.io',
          age: 28,
          isBlocked: false,
          roles: ['Admin'],
        },
      }),
    );

    const auth = TestBed.inject(AuthService);
    expect(auth.ensureValidAdminSession()).toBe(true);
    expect(auth.isAdminAuthenticated()).toBe(true);
    expect(auth.getAdminToken()).toBe('valid-jwt');
  });

  it('resolves both /storage media and /api application binary URLs to the backend origin', () => {
    const api = 'https://solidbuilds.onrender.com/';
    expect(resolveBackendAssetUrl('/storage/Media/logos/app.svg', api)).toBe(
      'https://solidbuilds.onrender.com/storage/Media/logos/app.svg',
    );
    expect(resolveBackendAssetUrl('/api/applications/17/file', api)).toBe(
      'https://solidbuilds.onrender.com/api/applications/17/file',
    );
    expect(resolveBackendAssetUrl('/applications/17', api)).toBe('/applications/17');

    // Edge-cached production mode routes /storage/Media/* via same-origin Pages Function and direct /file via Render
    expect(
      resolveBackendAssetUrl('https://solidbuilds.onrender.com/storage/Media/logos/app.png', '', api),
    ).toBe('/storage/Media/logos/app.png');
    expect(resolveBackendAssetUrl('/api/applications/17/file', '', api)).toBe(
      'https://solidbuilds.onrender.com/api/applications/17/file',
    );
  });
});
