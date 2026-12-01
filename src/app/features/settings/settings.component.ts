import { CommonModule } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnInit,
  TemplateRef,
  ViewChild,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { RouterModule } from '@angular/router';
import { debounceTime } from 'rxjs';
import { DEVELOPER_CREDITS } from '../../core/config/developer-credits.config';
import { DataService } from '../../core/services/data.service';
import {
  ApiEnvironment,
  EnvironmentVariablesService
} from '../../core/services/environment-variables.service';
import { ModalService } from '../../core/services/modal.service';
import { NotificationService } from '../../core/services/notification.service';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import {
  DEFAULT_PREFS,
  DiffDefaultView,
  StorageService,
  ThemeModePreference,
  UserPreferences
} from '../../core/services/storage.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToolRegistryService } from '../../core/services/tool-registry.service';
import { CodeEditorComponent } from '../../shared/components/code-editor/code-editor.component';

type SettingsSectionId =
  | 'all'
  | 'appearance'
  | 'editor'
  | 'tools'
  | 'api'
  | 'favorites'
  | 'data';

interface SettingsNavItem {
  id: SettingsSectionId;
  label: string;
  icon: string;
  keywords: string;
}

interface EnvVarRowForm {
  key: FormControl<string>;
  value: FormControl<string>;
}

interface EnvGroupForm {
  id: FormControl<string>;
  name: FormControl<string>;
  variables: FormArray<FormGroup<EnvVarRowForm>>;
}

interface BackupPayload {
  version?: number;
  exportedAt?: string;
  themeMode?: ThemeModePreference;
  scratchpad?: string;
  preferences?: {
    favorites?: string[];
    recentTools?: string[];
    preferences?: Partial<UserPreferences>;
  };
  apiEnvironments?: {
    activeId: string | null;
    environments: ApiEnvironment[];
  };
  apiWorkspace?: {
    history?: any[];
    collections?: any[];
  };
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, CodeEditorComponent],
  template: `
    <div class="settings-page w-100 p-3 p-md-4 d-flex flex-column flex-grow-1 gap-4">
      <!-- Page Header -->
      <header class="settings-header dn-card p-3 p-md-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-center gap-3">
          <a routerLink="/" class="btn btn-sm btn-outline-secondary d-flex align-items-center justify-content-center settings-back-btn" aria-label="Back to overview">
            <i class="bi bi-arrow-left" aria-hidden="true"></i>
          </a>
          <div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <h1 class="h4 mb-0 fw-semibold">Settings &amp; preferences</h1>
              <span class="badge settings-meta-badge font-tabular">v{{ credits.version }} &middot; Local only</span>
            </div>
            <p class="text-secondary small mb-0 mt-1">
              Configure appearance, Monaco editor behavior, tool defaults, API environments, and browser backups.
            </p>
          </div>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-2">
          <div class="input-group input-group-sm settings-search-group">
            <span class="input-group-text settings-addon"><i class="bi bi-search" aria-hidden="true"></i></span>
            <input
              type="search"
              class="form-control"
              [formControl]="searchControl"
              placeholder="Filter settings..."
              aria-label="Filter settings"
            />
            @if (searchQuery()) {
              <button type="button" class="btn btn-outline-secondary" (click)="searchControl.setValue('')" aria-label="Clear settings filter">
                <i class="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            }
          </div>

          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="resetAllPreferences()">
            <i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i> Reset defaults
          </button>
          <button type="button" class="btn btn-sm btn-accent" (click)="exportAll()" [disabled]="exporting()">
            <i class="bi bi-download me-1" aria-hidden="true"></i> Export backup
          </button>
        </div>
      </header>

      <!-- Workspace Grid: Sticky Category Nav + Settings Panels -->
      <div class="row g-4 flex-grow-1 align-items-start">
        <!-- Left Category Rail -->
        <aside class="col-lg-3 col-xl-2">
          <nav class="dn-card p-2 settings-nav-rail sticky-lg-top" aria-label="Settings sections">
            <div class="px-2 py-1 small settings-nav-label">Categories</div>
            <ul class="nav flex-column gap-1">
              @for (item of navItems; track item.id) {
                <li class="nav-item">
                  <button
                    type="button"
                    class="settings-nav-btn w-100 d-flex align-items-center gap-2 text-start px-2 py-2 rounded-2 border-0"
                    [class.settings-nav-btn--active]="activeSection() === item.id"
                    (click)="selectSection(item.id)"
                  >
                    <i class="bi settings-nav-icon" [ngClass]="item.icon" aria-hidden="true"></i>
                    <span class="small flex-grow-1 text-truncate">{{ item.label }}</span>
                    @if (item.id === 'api') {
                      <span class="font-mono font-tabular settings-count-pill">{{ envService.environments().length }}</span>
                    } @else if (item.id === 'favorites') {
                      <span class="font-mono font-tabular settings-count-pill">{{ storage.favorites().length }}</span>
                    }
                  </button>
                </li>
              }
            </ul>

            <hr class="my-2 settings-divider" />

            <div class="px-2 py-1 d-flex flex-column gap-1 small settings-rail-summary">
              <div class="d-flex justify-content-between">
                <span class="text-secondary">Theme</span>
                <span class="font-mono text-capitalize">{{ theme.themeMode() }}</span>
              </div>
              <div class="d-flex justify-content-between">
                <span class="text-secondary">Timeout</span>
                <span class="font-mono font-tabular">{{ prefs().apiTimeoutSeconds }}s</span>
              </div>
              <div class="d-flex justify-content-between">
                <span class="text-secondary">Offline PWA</span>
                <span class="font-mono">{{ swStatusLabel() }}</span>
              </div>
            </div>
          </nav>
        </aside>

        <!-- Main Reactive Settings Forms -->
        <div class="col-lg-9 col-xl-10 d-flex flex-column gap-4">
          <form [formGroup]="prefsForm" class="d-flex flex-column gap-4">
            <!-- 1. Appearance & Workspace -->
            @if (isSectionVisible('appearance', 'theme dark light system sidebar notifications toast confirm recents')) {
              <section class="dn-card p-3 p-md-4 settings-section">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 settings-section-head">
                  <div>
                    <h2 class="h6 fw-semibold mb-1">Appearance &amp; workspace</h2>
                    <p class="text-secondary small mb-0">Theme synchronization, navigation behavior, notifications, and workspace safety prompts.</p>
                  </div>
                  <span class="settings-status-pill font-mono">Active: {{ theme.currentTheme() }}</span>
                </div>

                <div class="row g-3">
                  <div class="col-12">
                    <label class="form-label small fw-medium mb-2">Color theme</label>
                    <div class="row g-2">
                      @for (opt of themeOptions; track opt.value) {
                        <div class="col-sm-4">
                          <label
                            class="settings-choice-card d-flex align-items-center gap-2 p-3 rounded-3 cursor-pointer"
                            [class.settings-choice-card--active]="prefsForm.controls.themeMode.value === opt.value"
                          >
                            <input
                              type="radio"
                              class="form-check-input mt-0"
                              formControlName="themeMode"
                              [value]="opt.value"
                            />
                            <i class="bi" [ngClass]="opt.icon" aria-hidden="true"></i>
                            <div>
                              <div class="small fw-medium">{{ opt.label }}</div>
                              <div class="text-secondary" style="font-size: 0.72rem;">{{ opt.hint }}</div>
                            </div>
                          </label>
                        </div>
                      }
                    </div>
                  </div>

                  <div class="col-sm-6 col-xl-4">
                    <label class="form-label small fw-medium" for="pref-recent-limit">Recent tools tracked</label>
                    <input
                      id="pref-recent-limit"
                      type="number"
                      class="form-control form-control-sm font-tabular"
                      formControlName="recentToolsLimit"
                      min="1"
                      max="25"
                    />
                    <div class="form-text">Stores between 1 and 25 recently opened tools (cookie, 30-day rolling).</div>
                  </div>

                  <div class="col-sm-6 col-xl-4">
                    <label class="form-label small fw-medium" for="pref-toast-duration">Toast auto-dismiss (ms)</label>
                    <select id="pref-toast-duration" class="form-select form-select-sm font-tabular" formControlName="toastDurationMs">
                      <option [ngValue]="2000">2,000 ms (Quick)</option>
                      <option [ngValue]="3500">3,500 ms (Balanced)</option>
                      <option [ngValue]="5000">5,000 ms (Extended)</option>
                      <option [ngValue]="8000">8,000 ms (Slow)</option>
                    </select>
                    <div class="form-text">Errors remain visible at least 4,000 ms.</div>
                  </div>

                  <div class="col-xl-4 d-flex flex-column justify-content-center gap-2 pt-xl-3">
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-sidebar-collapsed" formControlName="sidebarCollapsed" />
                      <label class="form-check-label small" for="pref-sidebar-collapsed">Collapse desktop sidebar rail</label>
                    </div>
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-notifications" formControlName="notificationsEnabled" />
                      <label class="form-check-label small" for="pref-notifications">Show info &amp; success toasts</label>
                    </div>
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-confirm-clear" formControlName="confirmBeforeClear" />
                      <label class="form-check-label small" for="pref-confirm-clear">Confirm before clearing tool inputs</label>
                    </div>
                  </div>
                </div>
              </section>
            }

            <!-- 2. Code Editor (Monaco & Textarea Fallback) -->
            @if (isSectionVisible('editor', 'code editor monaco font size line height tab wrap minimap numbers bracket ligatures highlight')) {
              <section class="dn-card p-3 p-md-4 settings-section">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 settings-section-head">
                  <div>
                    <h2 class="h6 fw-semibold mb-1">Code editor</h2>
                    <p class="text-secondary small mb-0">Applies live to every Monaco and fallback editor across DevNexus tools.</p>
                  </div>
                  <span class="settings-status-pill font-mono font-tabular">
                    {{ prefs().editorFontSize }}px / {{ prefs().editorLineHeight }}px &middot; {{ prefs().editorTabSize }}sp
                  </span>
                </div>

                <div class="row g-4">
                  <div class="col-xl-7">
                    <div class="row g-3">
                      <div class="col-sm-4">
                        <label class="form-label small fw-medium" for="pref-font-size">Font size (px)</label>
                        <input
                          id="pref-font-size"
                          type="number"
                          class="form-control form-control-sm font-tabular"
                          formControlName="editorFontSize"
                          min="10"
                          max="24"
                        />
                        @if (prefsForm.controls.editorFontSize.invalid) {
                          <div class="text-danger mt-1" style="font-size: 0.72rem;">Enter 10 – 24 px</div>
                        }
                      </div>

                      <div class="col-sm-4">
                        <label class="form-label small fw-medium" for="pref-line-height">Line height (px)</label>
                        <input
                          id="pref-line-height"
                          type="number"
                          class="form-control form-control-sm font-tabular"
                          formControlName="editorLineHeight"
                          min="16"
                          max="32"
                        />
                        @if (prefsForm.controls.editorLineHeight.invalid) {
                          <div class="text-danger mt-1" style="font-size: 0.72rem;">Enter 16 – 32 px</div>
                        }
                      </div>

                      <div class="col-sm-4">
                        <label class="form-label small fw-medium" for="pref-tab-size">Tab width</label>
                        <select id="pref-tab-size" class="form-select form-select-sm font-tabular" formControlName="editorTabSize">
                          <option [ngValue]="2">2 spaces</option>
                          <option [ngValue]="4">4 spaces</option>
                          <option [ngValue]="8">8 spaces</option>
                        </select>
                      </div>

                      <div class="col-sm-6">
                        <div class="settings-toggle-box p-3 rounded-3 d-flex flex-column gap-2">
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-word-wrap" formControlName="wordWrap" />
                            <label class="form-check-label small" for="pref-word-wrap">Word wrap long lines</label>
                          </div>
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-line-numbers" formControlName="editorLineNumbers" />
                            <label class="form-check-label small" for="pref-line-numbers">Show line numbers</label>
                          </div>
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-insert-spaces" formControlName="editorInsertSpaces" />
                            <label class="form-check-label small" for="pref-insert-spaces">Insert spaces on Tab key</label>
                          </div>
                        </div>
                      </div>

                      <div class="col-sm-6">
                        <div class="settings-toggle-box p-3 rounded-3 d-flex flex-column gap-2">
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-minimap" formControlName="editorMinimap" />
                            <label class="form-check-label small" for="pref-minimap">Show Monaco minimap</label>
                          </div>
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-highlight-line" formControlName="editorRenderLineHighlight" />
                            <label class="form-check-label small" for="pref-highlight-line">Highlight active line</label>
                          </div>
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-brackets" formControlName="editorBracketPairColorization" />
                            <label class="form-check-label small" for="pref-brackets">Colorize bracket pairs</label>
                          </div>
                          <div class="form-check form-switch mb-0">
                            <input class="form-check-input" type="checkbox" id="pref-ligatures" formControlName="editorFontLigatures" />
                            <label class="form-check-label small" for="pref-ligatures">Enable font ligatures</label>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Live Preview Pane -->
                  <div class="col-xl-5 d-flex flex-column">
                    <div class="small fw-medium mb-2 d-flex align-items-center justify-content-between">
                      <span>Live editor preview</span>
                      <span class="text-secondary font-mono" style="font-size: 0.72rem;">settings-preview.json</span>
                    </div>
                    <app-code-editor
                      class="flex-grow-1"
                      title="Preview"
                      language="json"
                      [value]="editorPreviewSample"
                      [readOnly]="true"
                      [showClear]="false"
                      [copyable]="false"
                      height="215px"
                    ></app-code-editor>
                  </div>
                </div>
              </section>
            }

            <!-- 3. Tool & Formatter Defaults -->
            @if (isSectionVisible('tools', 'formatter indent tabs sort keys unwrap escaped json diff split unified view')) {
              <section class="dn-card p-3 p-md-4 settings-section">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 settings-section-head">
                  <div>
                    <h2 class="h6 fw-semibold mb-1">Tool &amp; formatter defaults</h2>
                    <p class="text-secondary small mb-0">Initial formatting and comparison defaults applied when opening tools.</p>
                  </div>
                </div>

                <div class="row g-3">
                  <div class="col-sm-6 col-md-4">
                    <label class="form-label small fw-medium" for="pref-default-indent">Default space indentation</label>
                    <select id="pref-default-indent" class="form-select form-select-sm font-tabular" formControlName="defaultIndent">
                      <option [ngValue]="2">2 spaces</option>
                      <option [ngValue]="4">4 spaces</option>
                    </select>
                    <div class="form-text">Used by JSON, SQL, and Build Chunk formatters.</div>
                  </div>

                  <div class="col-sm-6 col-md-4">
                    <label class="form-label small fw-medium" for="pref-diff-view">Default diff layout</label>
                    <select id="pref-diff-view" class="form-select form-select-sm" formControlName="diffDefaultView">
                      <option value="split">Side by side</option>
                      <option value="unified">Unified inline</option>
                    </select>
                    <div class="form-text">Used in JSON Diff and Code Diff viewers.</div>
                  </div>

                  <div class="col-md-4 d-flex flex-column justify-content-center gap-2 pt-md-3">
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-indent-tabs" formControlName="defaultIndentUseTabs" />
                      <label class="form-check-label small" for="pref-indent-tabs">Prefer tabs instead of spaces in formatters</label>
                    </div>
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-json-sort" formControlName="jsonSortKeysDefault" />
                      <label class="form-check-label small" for="pref-json-sort">Sort JSON keys alphabetically by default</label>
                    </div>
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-json-unwrap" formControlName="jsonUnwrapEmbeddedDefault" />
                      <label class="form-check-label small" for="pref-json-unwrap">Auto-unwrap escaped JSON strings</label>
                    </div>
                  </div>
                </div>
              </section>
            }

            <!-- 4a. API & Network Preferences -->
            @if (isSectionVisible('api', 'api network timeout http request history limit environment variables baseUrl token')) {
              <section class="dn-card p-3 p-md-4 settings-section">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 settings-section-head">
                  <div>
                    <h2 class="h6 fw-semibold mb-1">API &amp; network</h2>
                    <p class="text-secondary small mb-0">HTTP request timeout, request history retention, and API environment variables.</p>
                  </div>
                  <span class="settings-status-pill font-mono font-tabular">
                    {{ workspaceStats().historyCount }} requests logged
                  </span>
                </div>

                <div class="row g-3 mb-4 pb-3 border-bottom settings-border-subtle">
                  <div class="col-sm-6 col-md-4">
                    <label class="form-label small fw-medium" for="pref-api-timeout">HTTP request timeout (seconds)</label>
                    <input
                      id="pref-api-timeout"
                      type="number"
                      class="form-control form-control-sm font-tabular"
                      formControlName="apiTimeoutSeconds"
                      min="5"
                      max="600"
                    />
                    <div class="form-text">Enforced by the HTTP timeout interceptor (5s – 600s).</div>
                  </div>

                  <div class="col-sm-6 col-md-4">
                    <label class="form-label small fw-medium" for="pref-history-limit">History retention limit</label>
                    <input
                      id="pref-history-limit"
                      type="number"
                      class="form-control form-control-sm font-tabular"
                      formControlName="apiHistoryLimit"
                      min="5"
                      max="250"
                    />
                    <div class="form-text">Maximum saved entries kept in API request history.</div>
                  </div>

                  <div class="col-md-4 d-flex align-items-center pt-md-3">
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="pref-save-history" formControlName="apiSaveHistory" />
                      <label class="form-check-label small" for="pref-save-history">Automatically log API requests to history</label>
                    </div>
                  </div>
                </div>

                <!-- 4b. API Environments Reactive Manager -->
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                  <div>
                    <h3 class="h6 fw-semibold mb-1">API environments</h3>
                    <p class="text-secondary small mb-0" ngNonBindable>
                      Use double-curly placeholders such as <code class="font-mono">{{baseUrl}}</code> inside API Tester URLs, headers, and bodies.
                    </p>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-secondary" (click)="openAddEnvironmentModal()">
                    <i class="bi bi-plus-lg me-1" aria-hidden="true"></i> Add environment
                  </button>
                </div>

                <div class="mb-3" style="max-width: 340px;">
                  <label class="form-label small fw-medium" for="active-env">Active environment</label>
                  <select id="active-env" class="form-select form-select-sm" [formControl]="activeEnvControl">
                    <option [ngValue]="null">None (no variable substitution)</option>
                    @for (env of envService.environments(); track env.id) {
                      <option [ngValue]="env.id">{{ env.name }}</option>
                    }
                  </select>
                </div>

                <div class="d-flex flex-column gap-3" [formGroup]="envContainerForm">
                  <ng-container formArrayName="environments">
                    @for (envCtrl of envFormArray.controls; track envCtrl.controls.id.value; let envIndex = $index) {
                      <div class="settings-env-card p-3 rounded-3" [formGroup]="envCtrl">
                        <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
                          <div class="input-group input-group-sm" style="max-width: 260px;">
                            <span class="input-group-text settings-addon"><i class="bi bi-layers" aria-hidden="true"></i></span>
                            <input
                              type="text"
                              class="form-control fw-medium"
                              formControlName="name"
                              aria-label="Environment name"
                            />
                          </div>

                          @if (activeEnvControl.value === envCtrl.controls.id.value) {
                            <span class="settings-active-chip font-mono">Active</span>
                          } @else {
                            <button
                              type="button"
                              class="btn btn-sm btn-outline-secondary"
                              (click)="activeEnvControl.setValue(envCtrl.controls.id.value)"
                            >
                              Set active
                            </button>
                          }

                          <div class="ms-auto d-flex align-items-center gap-2">
                            <button
                              type="button"
                              class="btn btn-sm btn-outline-secondary"
                              (click)="openAddVariableModal(envCtrl.controls.id.value)"
                            >
                              <i class="bi bi-plus-lg me-1" aria-hidden="true"></i> Variable
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm btn-outline-danger"
                              (click)="removeEnvironment(envCtrl.controls.id.value, envCtrl.controls.name.value)"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div class="d-flex flex-column gap-2" formArrayName="variables">
                          @for (rowCtrl of envCtrl.controls.variables.controls; track rowCtrl.controls.key.value; let rowIndex = $index) {
                            <div class="input-group input-group-sm" [formGroup]="rowCtrl">
                              <span class="input-group-text settings-addon font-mono" style="min-width: 140px;">
                                {{ rowCtrl.controls.key.value }}
                              </span>
                              <input
                                type="text"
                                class="form-control font-mono"
                                formControlName="value"
                                [attr.aria-label]="'Value for ' + rowCtrl.controls.key.value"
                                placeholder="Empty value"
                              />
                              <button
                                type="button"
                                class="btn btn-outline-danger"
                                (click)="removeEnvVariable(envCtrl.controls.id.value, rowCtrl.controls.key.value)"
                                [attr.aria-label]="'Remove variable ' + rowCtrl.controls.key.value"
                                title="Delete variable"
                              >
                                <i class="bi bi-trash3" aria-hidden="true"></i>
                              </button>
                            </div>
                          }
                          @if (envCtrl.controls.variables.length === 0) {
                            <div class="text-secondary small">No variables defined yet. Add one with the Variable button.</div>
                          }
                        </div>
                      </div>
                    }
                  </ng-container>
                </div>
              </section>
            }
          </form>

          <!-- 5. Pinned Utilities & Scratchpad -->
          @if (isSectionVisible('favorites', 'pinned favorites tools star recent scratchpad navigation')) {
            <section class="dn-card p-3 p-md-4 settings-section">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 settings-section-head">
                <div>
                  <h2 class="h6 fw-semibold mb-1">Pinned tools &amp; scratchpad</h2>
                  <p class="text-secondary small mb-0">
                    Choose which tools appear in Overview &amp; Favorites ({{ storage.favorites().length }} pinned, {{ storage.recentTools().length }} recent).
                  </p>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  <button type="button" class="btn btn-sm btn-outline-secondary" (click)="resetFavoritesToDefault()">
                    Default pins
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    (click)="clearRecentTools()"
                    [disabled]="storage.recentTools().length === 0"
                  >
                    Clear recents
                  </button>
                </div>
              </div>

              <div class="row g-3 mb-3 align-items-center">
                <div class="col-md-5">
                  <div class="input-group input-group-sm">
                    <span class="input-group-text settings-addon"><i class="bi bi-funnel" aria-hidden="true"></i></span>
                    <input
                      type="search"
                      class="form-control"
                      [formControl]="toolFilterControl"
                      placeholder="Filter all 24 tools..."
                      aria-label="Filter tools to pin"
                    />
                  </div>
                </div>
                <div class="col-md-7 d-flex flex-wrap align-items-center justify-content-md-end gap-2">
                  <span class="small text-secondary font-mono font-tabular">
                    Scratchpad size: {{ scratchpadChars() }} chars
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-danger"
                    (click)="clearScratchpad()"
                    [disabled]="scratchpadChars() === 0"
                  >
                    Clear scratchpad
                  </button>
                </div>
              </div>

              <div class="row g-2 settings-tools-grid">
                @for (tool of filteredTools(); track tool.id) {
                  <div class="col-sm-6 col-md-4 col-xl-3">
                    <div
                      class="settings-tool-chip p-2 rounded-2 d-flex align-items-center gap-2"
                      [class.settings-tool-chip--pinned]="storage.isFavorite(tool.id)"
                    >
                      <button
                        type="button"
                        class="btn btn-sm btn-link p-0 text-decoration-none settings-pin-toggle"
                        (click)="storage.toggleFavorite(tool.id)"
                        [attr.aria-label]="(storage.isFavorite(tool.id) ? 'Unpin ' : 'Pin ') + tool.name"
                        [title]="storage.isFavorite(tool.id) ? 'Unpin from favorites' : 'Pin to favorites'"
                      >
                        <i
                          class="bi"
                          [ngClass]="storage.isFavorite(tool.id) ? 'bi-star-fill settings-star-active' : 'bi-star text-secondary'"
                          aria-hidden="true"
                        ></i>
                      </button>
                      <a [routerLink]="tool.route" class="small text-truncate text-decoration-none settings-tool-link flex-grow-1">
                        {{ tool.name }}
                      </a>
                    </div>
                  </div>
                }
              </div>
            </section>
          }

          <!-- 6. Offline PWA, Diagnostics & Backup / Restore -->
          @if (isSectionVisible('data', 'backup export import json pwa offline install service worker storage clear reset indexeddb')) {
            <section class="dn-card p-3 p-md-4 settings-section">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 settings-section-head">
                <div>
                  <h2 class="h6 fw-semibold mb-1">Offline PWA, storage &amp; backup</h2>
                  <p class="text-secondary small mb-0">
                    All settings, API collections, request history, and cookies stay locally in your browser.
                  </p>
                </div>
                @if (pwaInstall.isInstalled()) {
                  <span class="settings-active-chip font-mono">Installed app</span>
                } @else if (pwaInstall.showInstallButton()) {
                  <button type="button" class="btn btn-sm btn-outline-accent" (click)="pwaInstall.install()">
                    <i class="bi bi-download me-1" aria-hidden="true"></i> Install DevNexus app
                  </button>
                }
              </div>

              <!-- Storage Breakdown Tiles -->
              <div class="row g-2 mb-4">
                <div class="col-6 col-md-3">
                  <div class="settings-stat-tile p-3 rounded-3">
                    <div class="small text-secondary">API collections</div>
                    <div class="h5 mb-0 mt-1 font-mono font-tabular">{{ workspaceStats().collectionCount }}</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">{{ workspaceStats().totalSavedRequests }} saved requests</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="settings-stat-tile p-3 rounded-3">
                    <div class="small text-secondary">Request history</div>
                    <div class="h5 mb-0 mt-1 font-mono font-tabular">{{ workspaceStats().historyCount }}</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">Limit: {{ prefs().apiHistoryLimit }}</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="settings-stat-tile p-3 rounded-3">
                    <div class="small text-secondary">Browser storage</div>
                    <div class="h5 mb-0 mt-1 font-mono font-tabular">{{ storageUsageText() }}</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">IndexedDB &amp; local</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="settings-stat-tile p-3 rounded-3">
                    <div class="small text-secondary">Service worker</div>
                    <div class="h5 mb-0 mt-1 font-mono">{{ swStatusLabel() }}</div>
                    <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" style="font-size: 0.72rem;" (click)="checkForPwaUpdate()">
                      Check update
                    </button>
                  </div>
                </div>
              </div>

              <!-- Backup & Danger Zone Actions -->
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-3 border-top settings-border-subtle">
                <div class="d-flex flex-wrap gap-2">
                  <button type="button" class="btn btn-sm btn-accent" (click)="exportAll()" [disabled]="exporting()">
                    <i class="bi bi-download me-1" aria-hidden="true"></i> Export full JSON backup
                  </button>
                  <label class="btn btn-sm btn-outline-secondary mb-0">
                    <i class="bi bi-upload me-1" aria-hidden="true"></i> Import JSON backup
                    <input type="file" accept="application/json,.json" class="d-none" (change)="onImportFile($event)" />
                  </label>
                </div>

                <div class="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    (click)="clearApiHistory()"
                    [disabled]="workspaceStats().historyCount === 0"
                  >
                    Clear API history
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-danger" (click)="clearAllLocalData()">
                    <i class="bi bi-trash3 me-1" aria-hidden="true"></i> Clear all local data
                  </button>
                </div>
              </div>
            </section>
          }
        </div>
      </div>

      <!-- Modal Template: Create Environment -->
      <ng-template #addEnvModalTemplate>
        <form [formGroup]="newEnvForm" (ngSubmit)="submitNewEnvironment()">
          <div class="mb-3">
            <label class="form-label small fw-medium" for="new-env-name">Environment name</label>
            <input
              id="new-env-name"
              type="text"
              class="form-control form-control-sm"
              formControlName="name"
              placeholder="e.g. Production, QA, Local Docker"
            />
            @if (newEnvForm.controls.name.touched && newEnvForm.controls.name.invalid) {
              <div class="text-danger mt-1" style="font-size: 0.74rem;">Environment name is required (max 40 characters).</div>
            }
          </div>
          <div class="mb-3">
            <label class="form-label small fw-medium" for="new-env-url">Initial baseUrl variable</label>
            <input
              id="new-env-url"
              type="text"
              class="form-control form-control-sm font-mono"
              formControlName="baseUrl"
              placeholder="https://api.example.com"
            />
          </div>
          <div class="mb-3">
            <label class="form-label small fw-medium" for="new-env-token">Initial token variable (optional)</label>
            <input
              id="new-env-token"
              type="text"
              class="form-control form-control-sm font-mono"
              formControlName="token"
              placeholder="Bearer or API key"
            />
          </div>
          <div class="d-flex justify-content-end gap-2 pt-2 border-top settings-border-subtle">
            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="modal.close()">Cancel</button>
            <button type="submit" class="btn btn-sm btn-accent" [disabled]="newEnvForm.invalid">Create environment</button>
          </div>
        </form>
      </ng-template>

      <!-- Modal Template: Add Environment Variable -->
      <ng-template #addVarModalTemplate>
        <form [formGroup]="newVarForm" (ngSubmit)="submitNewVariable()">
          <div class="mb-3">
            <label class="form-label small fw-medium" for="new-var-key">Variable key</label>
            <input
              id="new-var-key"
              type="text"
              class="form-control form-control-sm font-mono"
              formControlName="key"
              placeholder="e.g. apiKey, baseUrl"
            />
            @if (newVarForm.controls.key.touched && newVarForm.controls.key.invalid) {
              <div class="text-danger mt-1" style="font-size: 0.74rem;">Use letters, numbers, underscores, hyphens, or dots.</div>
            }
          </div>
          <div class="mb-3">
            <label class="form-label small fw-medium" for="new-var-val">Value</label>
            <input
              id="new-var-val"
              type="text"
              class="form-control form-control-sm font-mono"
              formControlName="value"
              placeholder="Value substituted in requests"
            />
          </div>
          <div class="d-flex justify-content-end gap-2 pt-2 border-top settings-border-subtle">
            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="modal.close()">Cancel</button>
            <button type="submit" class="btn btn-sm btn-accent" [disabled]="newVarForm.invalid">Add variable</button>
          </div>
        </form>
      </ng-template>
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-height: 0;
    }

    .settings-page {
      width: 100%;
    }

    .settings-back-btn {
      width: 34px;
      height: 34px;
    }

    .settings-meta-badge,
    .settings-status-pill {
      font-size: 0.72rem;
      font-weight: 500;
      padding: 0.2rem 0.55rem;
      border-radius: 6px;
      background-color: var(--dn-surface-2);
      border: 1px solid var(--dn-border);
      color: var(--dn-text-muted);
    }

    .settings-active-chip {
      font-size: 0.7rem;
      font-weight: 600;
      padding: 0.18rem 0.55rem;
      border-radius: 6px;
      background-color: var(--dn-accent-subtle);
      color: var(--dn-accent);
      border: 1px solid var(--dn-border-light);
    }

    .settings-search-group {
      width: 220px;
    }

    .settings-addon {
      background-color: var(--dn-surface-2);
      border-color: var(--dn-border);
      color: var(--dn-text-muted);
    }

    .settings-nav-rail {
      top: 16px;
    }

    .settings-nav-label {
      color: var(--dn-text-subtle);
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.02em;
    }

    .settings-nav-btn {
      background: transparent;
      color: var(--dn-text-muted);
      border-left: 2px solid transparent !important;
      transition: background-color 0.14s var(--dn-ease), color 0.14s var(--dn-ease), border-color 0.14s var(--dn-ease);

      &:hover {
        background-color: var(--dn-surface-2);
        color: var(--dn-text-main);
      }

      &.settings-nav-btn--active {
        background-color: var(--dn-accent-subtle);
        color: var(--dn-text-main);
        border-left-color: var(--dn-accent) !important;
        font-weight: 500;

        .settings-nav-icon {
          color: var(--dn-accent);
        }
      }
    }

    .settings-nav-icon {
      font-size: 0.9rem;
      color: var(--dn-text-subtle);
    }

    .settings-count-pill {
      font-size: 0.7rem;
      padding: 0.05rem 0.4rem;
      border-radius: 999px;
      background-color: var(--dn-surface-2);
      color: var(--dn-text-muted);
      border: 1px solid var(--dn-border);
    }

    .settings-divider,
    .settings-section-head,
    .settings-border-subtle {
      border-color: var(--dn-border) !important;
    }

    .settings-section-head {
      border-bottom: 1px solid var(--dn-border);
    }

    .settings-choice-card {
      background-color: var(--dn-surface-1);
      border: 1px solid var(--dn-border);
      transition: border-color 0.14s var(--dn-ease), background-color 0.14s var(--dn-ease);

      &:hover {
        border-color: var(--dn-border-light);
        background-color: var(--dn-surface-2);
      }

      &.settings-choice-card--active {
        border-color: var(--dn-accent);
        background-color: var(--dn-accent-subtle);
      }
    }

    .settings-toggle-box,
    .settings-env-card,
    .settings-stat-tile {
      background-color: var(--dn-surface-1);
      border: 1px solid var(--dn-border);
    }

    .settings-tool-chip {
      background-color: var(--dn-surface-1);
      border: 1px solid var(--dn-border);
      transition: border-color 0.14s var(--dn-ease), background-color 0.14s var(--dn-ease);

      &.settings-tool-chip--pinned {
        border-color: var(--dn-border-light);
        background-color: var(--dn-surface-2);
      }
    }

    .settings-star-active {
      color: var(--dn-accent);
    }

    .settings-tool-link {
      color: var(--dn-text-main);
      &:hover {
        color: var(--dn-accent);
      }
    }

    .cursor-pointer {
      cursor: pointer;
    }
  `]
})
export class SettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly storage = inject(StorageService);
  private readonly data = inject(DataService);
  readonly modal = inject(ModalService);
  private readonly notify = inject(NotificationService);
  readonly envService = inject(EnvironmentVariablesService);
  readonly theme = inject(ThemeService);
  readonly pwaInstall = inject(PwaInstallService);
  private readonly toolRegistry = inject(ToolRegistryService);

  @ViewChild('addEnvModalTemplate') addEnvModalTemplate?: TemplateRef<unknown>;
  @ViewChild('addVarModalTemplate') addVarModalTemplate?: TemplateRef<unknown>;

  readonly credits = DEVELOPER_CREDITS;
  readonly prefs = this.storage.preferences;

  readonly activeSection = signal<SettingsSectionId>('all');
  readonly exporting = signal<boolean>(false);
  readonly searchQuery = signal<string>('');
  readonly toolFilterQuery = signal<string>('');
  readonly scratchpadChars = signal<number>(this.storage.getScratchpad().length);
  readonly storageUsageText = signal<string>('Local');
  readonly swStatusLabel = signal<string>('Browser');
  readonly workspaceStats = signal<{
    historyCount: number;
    collectionCount: number;
    totalSavedRequests: number;
  }>({ historyCount: 0, collectionCount: 0, totalSavedRequests: 0 });

  readonly navItems: SettingsNavItem[] = [
    { id: 'all', label: 'All settings', icon: 'bi-sliders', keywords: 'all' },
    { id: 'appearance', label: 'Appearance', icon: 'bi-palette', keywords: 'theme workspace' },
    { id: 'editor', label: 'Code editor', icon: 'bi-code-square', keywords: 'monaco font' },
    { id: 'tools', label: 'Tool defaults', icon: 'bi-tools', keywords: 'indent diff json' },
    { id: 'api', label: 'API & environments', icon: 'bi-hdd-network', keywords: 'timeout env' },
    { id: 'favorites', label: 'Pinned tools', icon: 'bi-star', keywords: 'favorites recents' },
    { id: 'data', label: 'Offline & backup', icon: 'bi-database', keywords: 'pwa export import' }
  ];

  readonly themeOptions: { value: ThemeModePreference; label: string; hint: string; icon: string }[] = [
    { value: 'dark', label: 'Dark', hint: 'Low-glare charcoal UI', icon: 'bi-moon-stars' },
    { value: 'light', label: 'Light', hint: 'Clean daylight contrast', icon: 'bi-sun' },
    { value: 'system', label: 'System', hint: 'Match OS appearance', icon: 'bi-display' }
  ];

  readonly editorPreviewSample = `{
  "workspace": "DevNexus",
  "editor": {
    "fontSize": 13,
    "ligatures": true,
    "bracketColors": true
  },
  "ready": true
}`;

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly toolFilterControl = new FormControl('', { nonNullable: true });
  readonly activeEnvControl = new FormControl<string | null>(this.envService.activeId());

  readonly prefsForm = this.fb.nonNullable.group({
    themeMode: [this.theme.themeMode() as ThemeModePreference],
    sidebarCollapsed: [this.prefs().sidebarCollapsed],
    notificationsEnabled: [this.prefs().notificationsEnabled],
    toastDurationMs: [this.prefs().toastDurationMs],
    recentToolsLimit: [
      this.prefs().recentToolsLimit,
      [Validators.required, Validators.min(1), Validators.max(25)]
    ],
    confirmBeforeClear: [this.prefs().confirmBeforeClear],

    editorFontSize: [
      this.prefs().editorFontSize,
      [Validators.required, Validators.min(10), Validators.max(24)]
    ],
    editorLineHeight: [
      this.prefs().editorLineHeight,
      [Validators.required, Validators.min(16), Validators.max(32)]
    ],
    editorTabSize: [this.prefs().editorTabSize],
    editorInsertSpaces: [this.prefs().editorInsertSpaces],
    wordWrap: [this.prefs().wordWrap],
    editorLineNumbers: [this.prefs().editorLineNumbers],
    editorMinimap: [this.prefs().editorMinimap],
    editorRenderLineHighlight: [this.prefs().editorRenderLineHighlight],
    editorBracketPairColorization: [this.prefs().editorBracketPairColorization],
    editorFontLigatures: [this.prefs().editorFontLigatures],

    defaultIndent: [this.prefs().defaultIndent],
    defaultIndentUseTabs: [this.prefs().defaultIndentUseTabs],
    jsonSortKeysDefault: [this.prefs().jsonSortKeysDefault],
    jsonUnwrapEmbeddedDefault: [this.prefs().jsonUnwrapEmbeddedDefault],
    diffDefaultView: [this.prefs().diffDefaultView as DiffDefaultView],

    apiTimeoutSeconds: [
      this.prefs().apiTimeoutSeconds,
      [Validators.required, Validators.min(5), Validators.max(600)]
    ],
    apiSaveHistory: [this.prefs().apiSaveHistory],
    apiHistoryLimit: [
      this.prefs().apiHistoryLimit,
      [Validators.required, Validators.min(5), Validators.max(250)]
    ]
  });

  readonly envContainerForm = this.fb.group({
    environments: this.fb.array<FormGroup<EnvGroupForm>>([])
  });

  readonly newEnvForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(40)]],
    baseUrl: ['https://api.example.com'],
    token: ['']
  });

  readonly newVarForm = this.fb.nonNullable.group({
    envId: [''],
    key: ['', [Validators.required, Validators.pattern(/^[a-zA-Z_][a-zA-Z0-9_.-]*$/)]],
    value: ['']
  });

  readonly filteredTools = computed(() => {
    const q = this.toolFilterQuery().trim().toLowerCase();
    const all = this.toolRegistry.tools();
    if (!q) return all;
    return all.filter(
      t =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  });

  get envFormArray(): FormArray<FormGroup<EnvGroupForm>> {
    return this.envContainerForm.controls.environments;
  }

  constructor() {
    effect(() => {
      const mode = this.theme.themeMode();
      if (this.prefsForm.controls.themeMode.value !== mode) {
        this.prefsForm.controls.themeMode.setValue(mode, { emitEvent: false });
      }
      if (this.storage.preferences().themeMode !== mode) {
        this.storage.updatePreferences({ themeMode: mode });
      }
    });

    effect(() => {
      const sidebar = this.storage.preferences().sidebarCollapsed;
      if (this.prefsForm.controls.sidebarCollapsed.value !== sidebar) {
        this.prefsForm.controls.sidebarCollapsed.setValue(sidebar, { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    this.rebuildEnvironmentsForm();
    void this.refreshDiagnostics();

    this.searchControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(val => {
        this.searchQuery.set(val.trim().toLowerCase());
      });

    this.toolFilterControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(val => {
        this.toolFilterQuery.set(val);
      });

    this.prefsForm.valueChanges
      .pipe(debounceTime(60), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.persistValidFormControls();
      });

    this.activeEnvControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(id => {
        this.envService.setActiveEnvironment(id ?? null);
      });

    this.envContainerForm.valueChanges
      .pipe(debounceTime(120), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.persistEnvironmentsFromForm();
      });
  }

  selectSection(section: SettingsSectionId): void {
    this.activeSection.set(section);
  }

  isSectionVisible(section: Exclude<SettingsSectionId, 'all'>, keywords: string): boolean {
    const active = this.activeSection();
    if (active !== 'all' && active !== section) {
      return false;
    }
    const q = this.searchQuery();
    if (!q) {
      return true;
    }
    return keywords.includes(q) || section.includes(q);
  }

  openAddEnvironmentModal(): void {
    this.newEnvForm.reset({
      name: '',
      baseUrl: 'https://api.example.com',
      token: ''
    });
    if (!this.addEnvModalTemplate) return;
    this.modal.open({
      title: 'Create API environment',
      size: 'md',
      template: this.addEnvModalTemplate,
      showFooter: false
    });
  }

  submitNewEnvironment(): void {
    if (this.newEnvForm.invalid) return;
    const raw = this.newEnvForm.getRawValue();
    const trimmedName = raw.name.trim();
    if (!trimmedName) return;

    const id = `env-${Date.now()}`;
    const variables: Record<string, string> = {
      baseUrl: raw.baseUrl.trim()
    };
    if (raw.token.trim()) {
      variables['token'] = raw.token.trim();
    }

    this.envService.upsertEnvironment({ id, name: trimmedName, variables });
    this.envService.setActiveEnvironment(id);
    this.activeEnvControl.setValue(id, { emitEvent: false });
    this.rebuildEnvironmentsForm();
    this.modal.close();
    this.notify.success(`Created environment "${trimmedName}"`);
  }

  openAddVariableModal(envId: string): void {
    this.newVarForm.reset({ envId, key: '', value: '' });
    if (!this.addVarModalTemplate) return;
    this.modal.open({
      title: 'Add environment variable',
      size: 'sm',
      template: this.addVarModalTemplate,
      showFooter: false
    });
  }

  submitNewVariable(): void {
    if (this.newVarForm.invalid) return;
    const { envId, key, value } = this.newVarForm.getRawValue();
    const cleanKey = key.trim();
    if (!cleanKey) return;

    const env = this.envService.environments().find(e => e.id === envId);
    if (!env) return;

    this.envService.upsertEnvironment({
      ...env,
      variables: { ...env.variables, [cleanKey]: value }
    });
    this.rebuildEnvironmentsForm();
    this.modal.close();
    this.notify.success(`Added variable "{{${cleanKey}}}"`);
  }

  removeEnvVariable(envId: string, key: string): void {
    const env = this.envService.environments().find(e => e.id === envId);
    if (!env) return;
    const nextVars = { ...env.variables };
    delete nextVars[key];
    this.envService.upsertEnvironment({ ...env, variables: nextVars });
    this.rebuildEnvironmentsForm();
  }

  async removeEnvironment(id: string, name: string): Promise<void> {
    const ok = await this.modal.confirm({
      title: 'Remove environment',
      message: `Delete "${name || 'this environment'}" and all of its variables?`,
      confirmText: 'Remove',
      isDestructive: true
    });
    if (!ok) return;

    this.envService.removeEnvironment(id);
    this.activeEnvControl.setValue(this.envService.activeId(), { emitEvent: false });
    this.rebuildEnvironmentsForm();
    this.notify.info('Environment removed');
  }

  async resetAllPreferences(): Promise<void> {
    const ok = await this.modal.confirm({
      title: 'Reset all preferences',
      message: 'Restore theme, Code Editor, formatter, and API settings to their default values? Collections and API environments will stay intact.',
      confirmText: 'Reset defaults',
      isDestructive: true
    });
    if (!ok) return;

    this.storage.resetPreferences();
    this.theme.setThemeMode(DEFAULT_PREFS.themeMode);
    this.syncPrefsFormFromStorage();
    this.notify.info('Preferences restored to defaults');
  }

  resetFavoritesToDefault(): void {
    this.storage.resetFavoritesToDefault();
    this.notify.success('Pinned utilities restored to defaults');
  }

  async clearRecentTools(): Promise<void> {
    const ok = await this.modal.confirm({
      title: 'Clear recent utilities',
      message: 'Clear your recently opened tools list?',
      confirmText: 'Clear recents',
      isDestructive: true
    });
    if (!ok) return;
    this.storage.clearRecentTools();
    this.notify.info('Recent utilities cleared');
  }

  async clearScratchpad(): Promise<void> {
    const ok = await this.modal.confirm({
      title: 'Clear Overview scratchpad',
      message: 'Delete the saved text inside the Dashboard scratchpad?',
      confirmText: 'Clear scratchpad',
      isDestructive: true
    });
    if (!ok) return;
    this.storage.clearScratchpad();
    this.scratchpadChars.set(0);
    this.notify.info('Scratchpad cleared');
  }

  async clearApiHistory(): Promise<void> {
    const ok = await this.modal.confirm({
      title: 'Clear API request history',
      message: 'Remove all logged HTTP requests from browser storage? Saved collections are preserved.',
      confirmText: 'Clear history',
      isDestructive: true
    });
    if (!ok) return;
    await this.data.clearHistory();
    await this.refreshDiagnostics();
    this.notify.info('API history cleared');
  }

  async checkForPwaUpdate(): Promise<void> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      this.notify.info('Service worker is not active in this session');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        this.swStatusLabel.set('Unregistered');
        this.notify.info('Offline service worker runs in production builds');
        return;
      }
      await reg.update();
      this.swStatusLabel.set(reg.active ? 'Active' : 'Registered');
      this.notify.success('Checked offline service worker for updates');
    } catch {
      this.notify.error('Could not query service worker');
    }
  }

  async exportAll(): Promise<void> {
    this.exporting.set(true);
    try {
      const payload: BackupPayload = {
        version: 2,
        exportedAt: new Date().toISOString(),
        themeMode: this.theme.themeMode(),
        scratchpad: this.storage.getScratchpad(),
        preferences: this.storage.exportSnapshot(),
        apiEnvironments: this.envService.exportState(),
        apiWorkspace: await this.data.exportWorkspaceSnapshot()
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `devnexus-backup-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.notify.success('Backup downloaded');
    } finally {
      this.exporting.set(false);
    }
  }

  async onImportFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed || typeof parsed !== 'object') {
        this.notify.error('Invalid backup format');
        return;
      }

      const envCount = parsed.apiEnvironments?.environments?.length ?? 0;
      const colCount = parsed.apiWorkspace?.collections?.length ?? 0;
      const histCount = parsed.apiWorkspace?.history?.length ?? 0;
      const ok = await this.modal.confirm({
        title: 'Import JSON backup',
        message: `Restore preferences, ${envCount} API environment(s), ${colCount} collection(s), and ${histCount} history item(s)?`,
        confirmText: 'Import & overwrite'
      });
      if (!ok) return;

      if (parsed.preferences) {
        this.storage.importSnapshot(parsed.preferences);
      }
      if (parsed.themeMode === 'dark' || parsed.themeMode === 'light' || parsed.themeMode === 'system') {
        this.theme.setThemeMode(parsed.themeMode);
      } else if (parsed.preferences?.preferences?.themeMode) {
        this.theme.setThemeMode(parsed.preferences.preferences.themeMode);
      }
      if (typeof parsed.scratchpad === 'string') {
        this.storage.setScratchpad(parsed.scratchpad);
      }
      if (parsed.apiEnvironments) {
        this.envService.importState(parsed.apiEnvironments);
        this.activeEnvControl.setValue(this.envService.activeId(), { emitEvent: false });
      }
      if (parsed.apiWorkspace) {
        await this.data.importWorkspaceSnapshot(parsed.apiWorkspace);
      }

      this.syncPrefsFormFromStorage();
      this.rebuildEnvironmentsForm();
      await this.refreshDiagnostics();
      this.notify.success('Backup restored');
    } catch {
      this.notify.error('Invalid backup file');
    }
  }

  async clearAllLocalData(): Promise<void> {
    const ok = await this.modal.confirm({
      title: 'Clear all local data',
      message: 'This removes favorites, recents, scratchpad, request history, collections, environments, and preferences from this browser.',
      confirmText: 'Clear everything',
      isDestructive: true
    });
    if (!ok) return;

    this.storage.clearAllLocal();
    this.theme.setThemeMode(DEFAULT_PREFS.themeMode);
    this.envService.importState({ activeId: null, environments: [] });
    await this.data.clearAllWorkspaceData();
    this.activeEnvControl.setValue(this.envService.activeId(), { emitEvent: false });
    this.syncPrefsFormFromStorage();
    this.rebuildEnvironmentsForm();
    await this.refreshDiagnostics();
    this.notify.info('All local data cleared');
  }

  private persistValidFormControls(): void {
    const c = this.prefsForm.controls;
    const partial: Partial<UserPreferences> = {
      sidebarCollapsed: c.sidebarCollapsed.value,
      notificationsEnabled: c.notificationsEnabled.value,
      toastDurationMs: Number(c.toastDurationMs.value) || DEFAULT_PREFS.toastDurationMs,
      confirmBeforeClear: c.confirmBeforeClear.value,
      editorTabSize: Number(c.editorTabSize.value) || DEFAULT_PREFS.editorTabSize,
      editorInsertSpaces: c.editorInsertSpaces.value,
      wordWrap: c.wordWrap.value,
      editorLineNumbers: c.editorLineNumbers.value,
      editorMinimap: c.editorMinimap.value,
      editorRenderLineHighlight: c.editorRenderLineHighlight.value,
      editorBracketPairColorization: c.editorBracketPairColorization.value,
      editorFontLigatures: c.editorFontLigatures.value,
      defaultIndent: Number(c.defaultIndent.value) === 4 ? 4 : 2,
      defaultIndentUseTabs: c.defaultIndentUseTabs.value,
      jsonSortKeysDefault: c.jsonSortKeysDefault.value,
      jsonUnwrapEmbeddedDefault: c.jsonUnwrapEmbeddedDefault.value,
      diffDefaultView: c.diffDefaultView.value,
      apiSaveHistory: c.apiSaveHistory.value
    };

    if (c.recentToolsLimit.valid) {
      partial.recentToolsLimit = Number(c.recentToolsLimit.value);
    }
    if (c.editorFontSize.valid) {
      partial.editorFontSize = Number(c.editorFontSize.value);
    }
    if (c.editorLineHeight.valid) {
      partial.editorLineHeight = Number(c.editorLineHeight.value);
    }
    if (c.apiTimeoutSeconds.valid) {
      partial.apiTimeoutSeconds = Number(c.apiTimeoutSeconds.value);
    }
    if (c.apiHistoryLimit.valid) {
      partial.apiHistoryLimit = Number(c.apiHistoryLimit.value);
    }

    const mode = c.themeMode.value;
    partial.themeMode = mode;
    if (this.theme.themeMode() !== mode) {
      this.theme.setThemeMode(mode);
    }

    this.storage.updatePreferences(partial);
  }

  private syncPrefsFormFromStorage(): void {
    const p = this.storage.preferences();
    this.prefsForm.patchValue(
      {
        themeMode: this.theme.themeMode(),
        sidebarCollapsed: p.sidebarCollapsed,
        notificationsEnabled: p.notificationsEnabled,
        toastDurationMs: p.toastDurationMs,
        recentToolsLimit: p.recentToolsLimit,
        confirmBeforeClear: p.confirmBeforeClear,
        editorFontSize: p.editorFontSize,
        editorLineHeight: p.editorLineHeight,
        editorTabSize: p.editorTabSize,
        editorInsertSpaces: p.editorInsertSpaces,
        wordWrap: p.wordWrap,
        editorLineNumbers: p.editorLineNumbers,
        editorMinimap: p.editorMinimap,
        editorRenderLineHighlight: p.editorRenderLineHighlight,
        editorBracketPairColorization: p.editorBracketPairColorization,
        editorFontLigatures: p.editorFontLigatures,
        defaultIndent: p.defaultIndent,
        defaultIndentUseTabs: p.defaultIndentUseTabs,
        jsonSortKeysDefault: p.jsonSortKeysDefault,
        jsonUnwrapEmbeddedDefault: p.jsonUnwrapEmbeddedDefault,
        diffDefaultView: p.diffDefaultView,
        apiTimeoutSeconds: p.apiTimeoutSeconds,
        apiSaveHistory: p.apiSaveHistory,
        apiHistoryLimit: p.apiHistoryLimit
      },
      { emitEvent: false }
    );
  }

  private rebuildEnvironmentsForm(): void {
    const arr = this.envFormArray;
    arr.clear({ emitEvent: false });

    for (const env of this.envService.environments()) {
      const varRows = Object.keys(env.variables).map(key =>
        this.fb.nonNullable.group<EnvVarRowForm>({
          key: this.fb.nonNullable.control(key),
          value: this.fb.nonNullable.control(env.variables[key] ?? '')
        })
      );

      const group = this.fb.group<EnvGroupForm>({
        id: this.fb.nonNullable.control(env.id),
        name: this.fb.nonNullable.control(env.name),
        variables: this.fb.array(varRows)
      });

      arr.push(group, { emitEvent: false });
    }
  }

  private persistEnvironmentsFromForm(): void {
    for (const group of this.envFormArray.controls) {
      const id = group.controls.id.value;
      const name = group.controls.name.value;
      const variables: Record<string, string> = {};
      for (const row of group.controls.variables.controls) {
        variables[row.controls.key.value] = row.controls.value.value;
      }
      const existing = this.envService.environments().find(e => e.id === id);
      if (existing) {
        const sameName = existing.name === name;
        const sameVars = JSON.stringify(existing.variables) === JSON.stringify(variables);
        if (!sameName || !sameVars) {
          this.envService.upsertEnvironment({ id, name, variables });
        }
      }
    }
  }

  private async refreshDiagnostics(): Promise<void> {
    this.scratchpadChars.set(this.storage.getScratchpad().length);
    try {
      const stats = await this.data.getWorkspaceStats();
      this.workspaceStats.set(stats);
    } catch {
      this.workspaceStats.set({ historyCount: 0, collectionCount: 0, totalSavedRequests: 0 });
    }

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        const usedKb = Math.round((estimate.usage || 0) / 1024);
        this.storageUsageText.set(usedKb >= 1024 ? `${(usedKb / 1024).toFixed(1)} MB` : `${usedKb} KB`);
      } catch {
        this.storageUsageText.set('Local');
      }
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        this.swStatusLabel.set(reg ? (reg.active ? 'Active' : 'Registered') : 'Browser');
      } catch {
        this.swStatusLabel.set('Browser');
      }
    }
  }
}
