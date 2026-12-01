import { Component, EventEmitter, HostListener, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { ThemeService } from '../../core/services/theme.service';
import { ModalService } from '../../core/services/modal.service';
import { ToolRegistryService } from '../../core/services/tool-registry.service';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import { DEVELOPER_CREDITS } from '../../core/config/developer-credits.config';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <header class="app-header px-3 py-2 border-bottom border-secondary border-opacity-25 d-flex align-items-center justify-content-between position-sticky top-0 z-3 gap-2">
      <!-- Left: Mobile Toggle & Brand Logo -->
      <div class="d-flex align-items-center gap-3">
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary d-md-none p-1"
          (click)="toggleMobileSidebar.emit()"
          aria-label="Toggle Navigation"
        >
          <i class="bi bi-list fs-5"></i>
        </button>

        <a routerLink="/" class="brand-lockup text-decoration-none d-flex align-items-center gap-2" aria-label="DevNexus home">
          <span class="brand-mark-frame" aria-hidden="true">
            <img src="svgviewer-output.svg" alt="" width="24" height="24" class="brand-mark" />
          </span>
          <span class="brand-wordmark d-none d-md-flex flex-column">
            <span class="brand-title">DevNexus</span>
            <span class="brand-tagline">Developer toolbox</span>
          </span>
        </a>
      </div>

      <!-- Center: Global Quick Search / Command Palette Bar -->
      <div class="header-search-container flex-grow-1 mx-md-3 d-none d-sm-block">
        <button
          type="button"
          class="btn w-100 search-trigger-btn d-flex align-items-center justify-content-between px-3 text-start"
          (click)="modalService.openCommandPalette()"
        >
          <span class="d-flex align-items-center gap-2 small search-trigger-label">
            <i class="bi bi-search" aria-hidden="true"></i>
            <span class="text-truncate">Search utilities</span>
          </span>
          <kbd class="header-kbd small d-none d-md-inline">Ctrl + K</kbd>
        </button>
      </div>

      <button
        type="button"
        class="btn btn-sm btn-outline-secondary d-sm-none header-icon-btn"
        (click)="modalService.openCommandPalette()"
        aria-label="Open search"
      >
        <i class="bi bi-search"></i>
      </button>

      <!-- Right: Favorites, Recents, Install, Settings, Theme, GitHub -->
      <div class="d-flex align-items-center gap-2 header-actions">
        <!-- Favorites Dropdown -->
        <div class="dropdown position-relative">
          <button
            class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-2 dropdown-toggle header-icon-btn"
            type="button"
            [class.show]="isFavoritesOpen()"
            [attr.aria-expanded]="isFavoritesOpen()"
            (click)="toggleFavorites($event)"
            title="Pinned utilities"
          >
            <i class="bi bi-star header-muted-icon" aria-hidden="true"></i>
            <span class="d-none d-lg-inline small">Favorites</span>
            <span class="font-mono small header-count">{{ toolRegistry.favoriteTools().length }}</span>
          </button>
          <ul
            class="dropdown-menu dropdown-menu-end dn-card p-1"
            [class.show]="isFavoritesOpen()"
            style="min-width: 248px; position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 1050;"
            (click)="$event.stopPropagation()"
          >
            <li class="dropdown-header small py-1" style="font-size: 0.72rem;">Pinned utilities</li>
            @for (tool of toolRegistry.favoriteTools(); track tool.id) {
              <li>
                <a
                  class="dropdown-item small d-flex align-items-center gap-2 rounded-2 py-1.5 cursor-pointer"
                  [routerLink]="tool.route"
                  (click)="closeDropdowns()"
                >
                  <i class="bi header-muted-icon" [ngClass]="tool.icon" aria-hidden="true"></i>
                  <span class="text-truncate">{{ tool.name }}</span>
                </a>
              </li>
            }
            @if (toolRegistry.favoriteTools().length === 0) {
              <li class="px-3 py-2 text-secondary small text-center">No favorites added yet</li>
            }
          </ul>
        </div>

        <!-- Recently Used Dropdown -->
        <div class="dropdown position-relative">
          <button
            class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-2 dropdown-toggle header-icon-btn"
            type="button"
            [class.show]="isRecentOpen()"
            [attr.aria-expanded]="isRecentOpen()"
            (click)="toggleRecent($event)"
            title="Recent utilities"
          >
            <i class="bi bi-clock-history header-muted-icon" aria-hidden="true"></i>
            <span class="d-none d-lg-inline small">Recent</span>
          </button>
          <ul
            class="dropdown-menu dropdown-menu-end dn-card p-1"
            [class.show]="isRecentOpen()"
            style="min-width: 248px; position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 1050;"
            (click)="$event.stopPropagation()"
          >
            <li class="dropdown-header small py-1" style="font-size: 0.72rem;">Recently opened</li>
            @for (tool of toolRegistry.recentTools(); track tool.id) {
              <li>
                <a
                  class="dropdown-item small d-flex align-items-center gap-2 rounded-2 py-1.5 cursor-pointer"
                  [routerLink]="tool.route"
                  (click)="closeDropdowns()"
                >
                  <i class="bi header-muted-icon" [ngClass]="tool.icon" aria-hidden="true"></i>
                  <span class="text-truncate">{{ tool.name }}</span>
                </a>
              </li>
            }
            @if (toolRegistry.recentTools().length === 0) {
              <li class="px-3 py-2 text-secondary small text-center">No recent tools</li>
            }
          </ul>
        </div>

        <!-- Install Web App (PWA) -->
        @if (pwaInstall.showInstallButton()) {
          <button
            type="button"
            class="btn btn-sm btn-outline-accent d-flex align-items-center gap-2 header-install-btn"
            (click)="pwaInstall.install()"
            title="Install DevNexus as an offline desktop/mobile app"
            aria-label="Install DevNexus app"
          >
            <i class="bi bi-download" aria-hidden="true"></i>
            <span class="d-none d-lg-inline small">Install app</span>
          </button>
        }

        <a
          routerLink="/settings"
          class="btn btn-sm btn-outline-secondary header-icon-btn d-flex align-items-center justify-content-center"
          title="Settings & backup"
          aria-label="Settings"
        >
          <i class="bi bi-gear" aria-hidden="true"></i>
        </a>

        <!-- Theme Switcher -->
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary header-icon-btn d-flex align-items-center justify-content-center"
          (click)="themeService.toggleTheme()"
          [title]="themeService.currentTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
          aria-label="Toggle theme"
        >
          @if (themeService.currentTheme() === 'dark') {
            <i class="bi bi-sun" aria-hidden="true"></i>
          } @else {
            <i class="bi bi-moon-stars" aria-hidden="true"></i>
          }
        </button>

        <!-- GitHub Link -->
        <a
          [href]="developerCredits.githubUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-sm btn-outline-secondary header-icon-btn d-flex align-items-center justify-content-center"
          title="Developer GitHub"
          aria-label="Developer GitHub"
        >
          <i class="bi bi-github" aria-hidden="true"></i>
        </a>
      </div>
    </header>
  `,
  styles: [`
    .app-header {
      min-height: 56px;
      background-color: var(--dn-surface-1);
    }
    .header-search-container {
      max-width: 440px;
    }
    .header-icon-btn {
      min-width: 36px;
      min-height: 36px;
      padding: 0.25rem 0.5rem;
      border-radius: 8px;
      border-color: var(--dn-border);
      color: var(--dn-text-main);
    }
    .header-muted-icon {
      color: var(--dn-text-subtle);
      font-size: 0.95rem;
    }
    .header-count {
      color: var(--dn-text-subtle);
      font-size: 0.75rem;
    }
    .header-install-btn {
      min-height: 36px;
      border-radius: 8px;
      white-space: nowrap;
    }
    .brand-lockup {
      color: var(--dn-text-main);
      transition: opacity 0.15s var(--dn-ease);
      &:hover {
        opacity: 0.88;
      }
    }
    .brand-mark-frame {
      width: 36px;
      height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      border-radius: 8px;
      background: var(--dn-surface-2);
      border: 1px solid var(--dn-border);
    }
    .brand-title {
      font-size: 1rem;
      font-weight: 600;
      line-height: 1.15;
      color: var(--dn-text-main);
    }
    .brand-tagline {
      font-size: 0.72rem;
      color: var(--dn-text-subtle);
      line-height: 1.25;
    }
    .brand-mark {
      flex-shrink: 0;
    }
    .search-trigger-btn {
      height: 36px;
      border-radius: 8px;
      background-color: var(--dn-surface-2);
      border: 1px solid var(--dn-border);
      color: var(--dn-text-muted);
      transition: border-color 0.15s var(--dn-ease), background-color 0.15s var(--dn-ease);
      &:hover,
      &:focus-visible {
        border-color: var(--dn-border-light);
        background-color: var(--dn-surface-3);
      }
    }
    .search-trigger-label {
      color: var(--dn-text-muted);
      min-width: 0;
    }
    .header-kbd {
      border: 1px solid var(--dn-border);
      background: var(--dn-surface-card);
      color: var(--dn-text-subtle);
      font-size: 0.7rem;
      font-family: var(--dn-font-mono);
      border-radius: 4px;
      padding: 0.1rem 0.4rem;
    }
    .dropdown-menu {
      background-color: var(--dn-surface-card);
      display: none;
      &.show {
        display: block;
      }
    }
    .dropdown-item {
      color: var(--dn-text-main);
      &:hover {
        background-color: var(--dn-surface-2);
      }
    }
    .cursor-pointer {
      cursor: pointer;
    }
  `]
})
export class HeaderComponent {
  public themeService = inject(ThemeService);
  public modalService = inject(ModalService);
  public toolRegistry = inject(ToolRegistryService);
  public pwaInstall = inject(PwaInstallService);
  public readonly developerCredits = DEVELOPER_CREDITS;

  @Output() toggleMobileSidebar = new EventEmitter<void>();

  public readonly isFavoritesOpen = signal<boolean>(false);
  public readonly isRecentOpen = signal<boolean>(false);

  toggleFavorites(event: MouseEvent): void {
    event.stopPropagation();
    this.isRecentOpen.set(false);
    this.isFavoritesOpen.update(v => !v);
  }

  toggleRecent(event: MouseEvent): void {
    event.stopPropagation();
    this.isFavoritesOpen.set(false);
    this.isRecentOpen.update(v => !v);
  }

  closeDropdowns(): void {
    this.isFavoritesOpen.set(false);
    this.isRecentOpen.set(false);
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.closeDropdowns();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeDropdowns();
  }
}
