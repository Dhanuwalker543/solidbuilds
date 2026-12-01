import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { App } from './app';
import { AuthService } from './core/auth/auth.service';
import { CompactNumberPipe } from './shared/pipes/format.pipes';

describe('SolidBuilds Core', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient()],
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
});
