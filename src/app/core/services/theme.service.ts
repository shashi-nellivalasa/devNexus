import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';

export type AppTheme = 'dark' | 'light';
export type ThemeMode = 'dark' | 'light' | 'system';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly STORAGE_KEY = 'devnexus_theme';
  private readonly MODE_STORAGE_KEY = 'devnexus_theme_mode';

  public readonly themeMode = signal<ThemeMode>('dark');
  public readonly currentTheme = signal<AppTheme>('dark');

  constructor() {
    this.initTheme();

    if (typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: light)');
      const onMediaChange = (event: MediaQueryListEvent): void => {
        if (this.themeMode() === 'system') {
          this.currentTheme.set(event.matches ? 'light' : 'dark');
        }
      };
      media.addEventListener?.('change', onMediaChange);
      this.destroyRef.onDestroy(() => {
        media.removeEventListener?.('change', onMediaChange);
      });
    }

    // Effect to reactively update document attributes
    effect(() => {
      const theme = this.currentTheme();
      const mode = this.themeMode();
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-bs-theme', theme);
        localStorage.setItem(this.STORAGE_KEY, theme);
        localStorage.setItem(this.MODE_STORAGE_KEY, mode);
      }
    });
  }

  private resolveSystemTheme(): AppTheme {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
    return 'dark';
  }

  private initTheme(): void {
    if (typeof localStorage !== 'undefined') {
      const savedMode = localStorage.getItem(this.MODE_STORAGE_KEY) as ThemeMode | null;
      if (savedMode === 'system') {
        this.themeMode.set('system');
        this.currentTheme.set(this.resolveSystemTheme());
        return;
      }
      if (savedMode === 'dark' || savedMode === 'light') {
        this.themeMode.set(savedMode);
        this.currentTheme.set(savedMode);
        return;
      }
      const saved = localStorage.getItem(this.STORAGE_KEY) as AppTheme | null;
      if (saved === 'dark' || saved === 'light') {
        this.themeMode.set(saved);
        this.currentTheme.set(saved);
        return;
      }
      const sys = this.resolveSystemTheme();
      this.themeMode.set('system');
      this.currentTheme.set(sys);
      return;
    }
    this.themeMode.set('dark');
    this.currentTheme.set('dark');
  }

  public toggleTheme(): void {
    const next: AppTheme = this.currentTheme() === 'dark' ? 'light' : 'dark';
    this.setTheme(next);
  }

  public setTheme(theme: AppTheme): void {
    this.themeMode.set(theme);
    this.currentTheme.set(theme);
  }

  public setThemeMode(mode: ThemeMode): void {
    this.themeMode.set(mode);
    this.currentTheme.set(mode === 'system' ? this.resolveSystemTheme() : mode);
  }
}

