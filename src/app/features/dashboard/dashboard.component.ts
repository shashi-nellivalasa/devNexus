import { Component, OnInit, inject, signal, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ToolRegistryService } from '../../core/services/tool-registry.service';
import { ModalService } from '../../core/services/modal.service';
import { StorageService } from '../../core/services/storage.service';
import { DataService } from '../../core/services/data.service';
import { NotificationService } from '../../core/services/notification.service';
import { ToolItem } from '../../core/models/tool.model';
import { ApiCollection } from '../../core/models/api-tester.model';
import { DEVELOPER_CREDITS } from '../../core/config/developer-credits.config';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  template: `
    <div class="dashboard-hub w-100 p-3 p-md-4 d-flex flex-column flex-grow-1 gap-4">
      <!-- 1. Asymmetric Workbench Launch & Live Scratchpad -->
      <section class="hero-command-hub p-3 p-md-4">
        <div class="row g-4 align-items-stretch">
          <div class="col-lg-7 d-flex flex-column justify-content-between gap-3">
            <div>
              <div class="hero-meta-chip mb-3">
                <span>DevNexus v{{ credits.version }}</span>
                <span aria-hidden="true">&middot;</span>
                <span>{{ toolRegistry.tools().length }} local utilities</span>
                <span aria-hidden="true">&middot;</span>
                <span>Offline ready</span>
              </div>

              <h1 class="hero-title h2 mb-2" style="max-width: 28rem;">
                Local workbench for APIs, payloads, and documents
              </h1>
              <p class="hero-desc small mb-0" style="max-width: 36rem; line-height: 1.55;">
                Format JSON, inspect HTTP responses, test expressions, and extract PDF signature boxes right in your browser
              </p>
            </div>

            <!-- Omnisearch Bar -->
            <div class="omnisearch-box position-relative">
              <div class="input-group omnisearch-input-group">
                <span class="input-group-text omnisearch-addon border-0 ps-3">
                  <i class="bi bi-search" aria-hidden="true"></i>
                </span>
                <input
                  type="search"
                  class="form-control omnisearch-field border-0 py-2.5 shadow-none"
                  placeholder="Search utilities"
                  [(ngModel)]="searchQuery"
                  (keyup.enter)="onSearchEnter()"
                  (focus)="isSearchFocused = true"
                  aria-label="Search DevNexus tools"
                />
                <button
                  type="button"
                  class="btn btn-accent omnisearch-trigger px-3 d-flex align-items-center gap-2"
                  (click)="modalService.openCommandPalette()"
                  title="Open command palette"
                >
                  <span class="small">Browse all</span>
                  <kbd class="hero-kbd d-none d-sm-inline">Ctrl + K</kbd>
                </button>
              </div>

              <!-- Instant Search Results Dropdown -->
              @if (searchQuery.trim().length > 0 && isSearchFocused) {
                <div class="search-results-dropdown dn-card p-2 position-absolute w-100">
                  <div class="d-flex align-items-center justify-content-between px-2 py-1.5 border-bottom border-secondary border-opacity-25 mb-1">
                    <div class="d-flex align-items-center gap-2 small">
                      <span class="font-mono text-secondary">{{ filteredSearchResults.length }} result{{ filteredSearchResults.length === 1 ? '' : 's' }}</span>
                      <span class="text-secondary">for "{{ searchQuery }}"</span>
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm btn-link p-0 text-secondary text-decoration-none d-flex align-items-center gap-1"
                      (click)="searchQuery = ''; isSearchFocused = false"
                      title="Clear search"
                    >
                      <i class="bi bi-x"></i>
                      <span>Clear</span>
                    </button>
                  </div>

                  <div class="search-results-list" style="max-height: 320px; overflow-y: auto;">
                    @for (tool of filteredSearchResults; track tool.id) {
                      <a
                        [routerLink]="tool.route"
                        (click)="onToolClick(tool.id)"
                        class="dropdown-tool-row p-2 rounded-2 text-decoration-none d-flex align-items-center justify-content-between mb-1"
                      >
                        <div class="d-flex align-items-center gap-2.5 min-w-0">
                          <div class="tool-icon-circle rounded-2 d-flex align-items-center justify-content-center flex-shrink-0">
                            <i class="bi" [ngClass]="tool.icon"></i>
                          </div>
                          <div class="min-w-0 text-start">
                            <div class="d-flex align-items-center gap-2 flex-wrap">
                              <span class="fw-medium tool-dropdown-title text-truncate">{{ tool.name }}</span>
                              <span class="font-mono text-secondary" style="font-size: 0.7rem;">{{ tool.categoryLabel }}</span>
                            </div>
                            <p class="tool-dropdown-desc small mb-0 text-truncate">{{ tool.description }}</p>
                          </div>
                        </div>

                        <i class="bi bi-arrow-right text-secondary flex-shrink-0 ms-3" aria-hidden="true"></i>
                      </a>
                    }

                    @if (filteredSearchResults.length === 0) {
                      <div class="text-center py-4 text-secondary small">
                        <div class="fw-medium mb-1">No matching utilities for "{{ searchQuery }}"</div>
                        <p class="small text-secondary mb-3">Try JSON, API, Regex, Base64, SQL, or PDF</p>
                        <button type="button" class="btn btn-sm btn-outline-accent" (click)="modalService.openCommandPalette(); searchQuery = ''; isSearchFocused = false">
                          Open command palette
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }

              <div class="d-flex flex-wrap align-items-center gap-2 mt-3">
                <span class="small hero-jump-label">Categories</span>
                @for (cat of toolRegistry.categories(); track cat.id) {
                  @if (cat.tools.length > 0) {
                    <a
                      [routerLink]="cat.tools[0].route"
                      (click)="onToolClick(cat.tools[0].id)"
                      class="btn btn-sm hero-jump-pill py-1 px-2 d-inline-flex align-items-center gap-1"
                    >
                      <i class="bi" [ngClass]="cat.icon" aria-hidden="true"></i>
                      <span>{{ cat.name }}</span>
                    </a>
                  }
                }
              </div>
            </div>
          </div>

          <!-- Live Scratchpad Instrument Panel -->
          <div class="col-lg-5 d-flex flex-column">
            <div class="workbench-scratchpad p-3 d-flex flex-column flex-grow-1">
              <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
                <div class="d-flex align-items-center gap-2">
                  <span class="small fw-medium scratchpad-title">Scratchpad</span>
                  <span class="font-mono text-secondary" style="font-size: 0.72rem;">JSON</span>
                </div>
                <div class="d-flex align-items-center gap-1">
                  <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="formatScratchpadJson()" title="Format JSON">
                    Format
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="copyScratchpad()" title="Copy text">
                    Copy
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="sendScratchpadToFormatter()" title="Open in JSON Formatter">
                    Open tool
                  </button>
                </div>
              </div>
              <textarea
                class="form-control form-control-sm font-mono flex-grow-1 scratchpad-input"
                [(ngModel)]="scratchpadText"
                (ngModelChange)="saveScratchpad()"
                rows="6"
                spellcheck="false"
                aria-label="Workspace scratchpad"
              ></textarea>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Pinned Utilities -->
      <section class="hub-section flex-grow-1 d-flex flex-column">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h2 class="h5 fw-medium mb-0">Pinned utilities</h2>
          <span class="text-secondary small font-mono">
            {{ toolRegistry.favoriteTools().length }} pinned
          </span>
        </div>

        @if (toolRegistry.favoriteTools().length > 0) {
          <div class="row g-3 flex-grow-1">
            @for (tool of toolRegistry.favoriteTools(); track tool.id) {
              <div class="col-sm-6 col-lg-4 col-xl-3 d-flex flex-column">
                <ng-container *ngTemplateOutlet="toolBrowserCard; context: { $implicit: tool }" />
              </div>
            }
          </div>
        } @else {
          <div class="dn-card p-4 flex-grow-1 d-flex flex-column align-items-center justify-content-center text-center text-secondary">
            <p class="mb-3 small">No utilities pinned yet. Pin tools from the sidebar or load a starter set</p>
            <div class="d-flex flex-wrap justify-content-center gap-2">
              <button type="button" class="btn btn-sm btn-outline-secondary" (click)="pinDefaultFavorites()">
                Pin recommended tools
              </button>
              <button type="button" class="btn btn-sm btn-accent" (click)="modalService.openCommandPalette()">
                Browse all utilities
              </button>
            </div>
          </div>
        }
      </section>

      <!-- 3. Keyboard Shortcuts -->
      <section class="hub-section">
        <div class="d-flex align-items-center justify-content-between mb-3">
          <h2 class="h6 fw-medium text-secondary mb-0">Keyboard shortcuts</h2>
        </div>
        <div class="dn-card p-3">
          <div class="row g-2">
            @for (item of keyboardShortcuts; track item.action) {
              <div class="col-sm-6 col-lg-3">
                <div class="shortcut-row d-flex align-items-center justify-content-between gap-2 px-2 py-1.5 rounded-2">
                  <span class="small shortcut-action text-truncate">{{ item.action }}</span>
                  <kbd class="palette-kbd px-1.5 py-0.5 rounded">{{ item.keys }}</kbd>
                </div>
              </div>
            }
          </div>
        </div>
      </section>

      <ng-template #toolBrowserCard let-tool>
        <div class="dn-card p-3 flex-grow-1 tool-browser-card d-flex flex-column justify-content-between position-relative">
          <button
            type="button"
            class="btn btn-sm btn-link position-absolute top-0 end-0 p-2 text-decoration-none favorite-unpin"
            (click)="toggleFavorite(tool.id)"
            title="Remove from favorites"
            aria-label="Remove from favorites"
          >
            <i class="bi bi-star-fill" aria-hidden="true"></i>
          </button>
          <a [routerLink]="tool.route" (click)="onToolClick(tool.id)" class="text-decoration-none flex-grow-1 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex align-items-center justify-content-between mb-2 pe-4">
                <div class="tool-icon-circle rounded-2 d-flex align-items-center justify-content-center">
                  <i class="bi" [ngClass]="tool.icon" aria-hidden="true"></i>
                </div>
                @if (tool.badge) {
                  <span class="font-mono text-secondary" style="font-size: 0.7rem;">
                    {{ tool.badge }}
                  </span>
                }
              </div>
              <h3 class="h6 fw-medium mb-1 card-title-text">{{ tool.name }}</h3>
              <p class="text-secondary small mb-0">{{ tool.description }}</p>
            </div>

            <div class="mt-3 pt-2 border-top border-secondary border-opacity-25 d-flex align-items-center justify-content-between small text-secondary">
              <span>{{ tool.categoryLabel }}</span>
              <i class="bi bi-arrow-right" aria-hidden="true"></i>
            </div>
          </a>
        </div>
      </ng-template>
    </div>
  `,
  styles: [`
    .dashboard-hub {
      width: 100%;
    }

    .omnisearch-box {
      z-index: 30;
    }

    .search-results-dropdown {
      background-color: var(--dn-surface-card) !important;
      border: 1px solid var(--dn-border-light) !important;
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
      z-index: 1050;
      top: calc(100% + 8px);
      left: 0;
      right: 0;
    }

    .dropdown-tool-row {
      color: var(--dn-text-main);
      background-color: transparent;
      border: 1px solid transparent;
      transition: background-color 0.14s var(--dn-ease), border-color 0.14s var(--dn-ease);
      cursor: pointer;

      .tool-dropdown-title {
        color: var(--dn-text-main);
        font-size: 0.875rem;
      }

      .tool-dropdown-desc {
        color: var(--dn-text-muted);
        font-size: 0.78rem;
        max-width: 480px;
      }

      &:hover, &:focus {
        background-color: var(--dn-surface-2);
        border-color: var(--dn-border);

        .tool-icon-circle {
          color: var(--dn-accent);
        }
      }
    }

    .workbench-scratchpad {
      background-color: var(--dn-surface-1);
      border: 1px solid var(--dn-border);
      border-radius: 8px;
    }

    .scratchpad-title {
      color: var(--dn-text-main);
    }

    .scratchpad-input {
      background-color: var(--dn-surface-2);
      border-color: var(--dn-border);
      color: var(--dn-text-main);
      font-size: 0.8rem;
      line-height: 1.45;
      resize: vertical;
      min-height: 168px;
    }

    .card-title-text {
      color: var(--dn-text-main);
    }

    .favorite-unpin {
      color: var(--dn-text-subtle);
      transition: color 0.14s var(--dn-ease);
      &:hover {
        color: var(--dn-accent);
      }
    }

    .tool-icon-circle {
      width: 36px;
      height: 36px;
      background-color: var(--dn-surface-2);
      border: 1px solid var(--dn-border);
      color: var(--dn-text-muted);
      font-size: 1rem;
      transition: color 0.14s var(--dn-ease), border-color 0.14s var(--dn-ease);
    }

    .tool-browser-card {
      transition: border-color 0.15s var(--dn-ease), background-color 0.15s var(--dn-ease);
      &:hover {
        border-color: var(--dn-border-light);
        background-color: var(--dn-surface-2);

        .tool-icon-circle {
          color: var(--dn-accent);
          border-color: var(--dn-border-light);
        }
      }
    }

    .shortcut-row {
      background-color: var(--dn-surface-2);
      border: 1px solid var(--dn-border);
    }

    .shortcut-action {
      color: var(--dn-text-muted);
    }

    .palette-kbd {
      font-family: var(--dn-font-mono);
      font-size: 0.72rem;
      background-color: var(--dn-surface-card);
      color: var(--dn-text-muted);
      border: 1px solid var(--dn-border);
    }
  `]
})
export class DashboardComponent implements OnInit {
  readonly credits = DEVELOPER_CREDITS;

  public toolRegistry = inject(ToolRegistryService);
  public modalService = inject(ModalService);
  public storageService = inject(StorageService);
  private dataService = inject(DataService);
  private notifyService = inject(NotificationService);
  private router = inject(Router);

  public searchQuery = '';
  public isSearchFocused = false;
  public savedCollections: ApiCollection[] = [];
  public scratchpadText = '';

  private readonly SCRATCHPAD_KEY = 'devnexus_scratchpad';

  public readonly keyboardShortcuts = [
    { action: 'Command palette', keys: 'Ctrl + K' },
    { action: 'Run active action', keys: 'Ctrl + Enter' },
    { action: 'Format input', keys: 'Ctrl + Shift + F' },
    { action: 'Copy output', keys: 'Ctrl + Shift + C' },
    { action: 'Close dialog or menu', keys: 'Escape' },
    { action: 'Move selection', keys: 'Up / Down' },
    { action: 'Switch theme', keys: 'Ctrl + K → Theme' },
    { action: 'Clear workspace', keys: 'Header → Clear' }
  ];

  ngOnInit(): void {
    this.loadWorkspaces();
    this.loadScratchpad();
  }

  get filteredSearchResults(): ToolItem[] {
    return this.toolRegistry.searchTools(this.searchQuery);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.omnisearch-box')) {
      this.isSearchFocused = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.searchQuery = '';
    this.isSearchFocused = false;
  }

  onSearchEnter(): void {
    const results = this.filteredSearchResults;
    if (results.length > 0) {
      this.router.navigateByUrl(results[0].route);
      this.searchQuery = '';
    } else {
      this.modalService.openCommandPalette();
    }
  }

  onToolClick(toolId: string): void {
    this.storageService.trackRecent(toolId);
    this.searchQuery = '';
  }

  toggleFavorite(toolId: string): void {
    this.storageService.toggleFavorite(toolId);
    const fav = this.storageService.isFavorite(toolId);
    this.notifyService.info(fav ? 'Pinned to favorites' : 'Removed from favorites');
  }

  pinDefaultFavorites(): void {
    ['api-tester', 'json-formatter', 'typescript-playground', 'regex-tester'].forEach(id => {
      if (!this.storageService.isFavorite(id)) {
        this.storageService.toggleFavorite(id);
      }
    });
    this.notifyService.success('Pinned recommended utilities');
  }

  private async loadWorkspaces(): Promise<void> {
    try {
      this.savedCollections = await this.dataService.getCollections();
    } catch {
      this.savedCollections = [];
    }
  }

  private loadScratchpad(): void {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(this.SCRATCHPAD_KEY);
      if (saved) {
        this.scratchpadText = saved;
      } else {
        this.scratchpadText = '{\n  "workspace": "DevNexus Hub",\n  "status": "ready",\n  "active": true\n}';
      }
    }
  }

  saveScratchpad(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.SCRATCHPAD_KEY, this.scratchpadText);
    }
  }

  formatScratchpadJson(): void {
    try {
      if (this.scratchpadText.trim()) {
        const parsed = JSON.parse(this.scratchpadText);
        this.scratchpadText = JSON.stringify(parsed, null, 2);
        this.saveScratchpad();
        this.notifyService.success('Formatted scratchpad JSON');
      }
    } catch {
      this.notifyService.warning('Scratchpad content is not valid JSON');
    }
  }

  copyScratchpad(): void {
    if (this.scratchpadText) {
      navigator.clipboard.writeText(this.scratchpadText).then(() => {
        this.notifyService.success('Copied scratchpad');
      });
    }
  }

  sendScratchpadToFormatter(): void {
    this.saveScratchpad();
    this.router.navigate(['/tools/json-formatter']);
  }
}
