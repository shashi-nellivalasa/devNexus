import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StorageService } from '../../../core/services/storage.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ModalService } from '../../../core/services/modal.service';

@Component({
  selector: 'app-tool-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="tool-header mb-3 pb-3 border-bottom border-secondary border-opacity-25">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <!-- Title & Category Info -->
        <div class="d-flex align-items-center gap-3">
          <div class="tool-icon-wrapper rounded-2 d-flex align-items-center justify-content-center">
            <i class="bi tool-header-icon" [ngClass]="icon" aria-hidden="true"></i>
          </div>
          <div>
            <div class="d-flex align-items-center gap-2">
              <h1 class="h5 mb-0 fw-medium">{{ title }}</h1>
              @if (badge) {
                <span class="font-mono small text-secondary px-2 py-0.5 rounded border border-secondary border-opacity-25" style="font-size: 0.7rem;">{{ badge }}</span>
              }
              @if (toolId) {
                <button
                  type="button"
                  class="btn btn-sm btn-link p-0 text-decoration-none tool-fav-btn"
                  [class.tool-fav-btn--active]="isFavorite"
                  [attr.aria-label]="isFavorite ? 'Remove from favorites' : 'Add to favorites'"
                  (click)="toggleFavorite()"
                  title="Favorite this tool"
                >
                  <i class="bi" [ngClass]="isFavorite ? 'bi-star-fill' : 'bi-star'" style="font-size: 1rem;"></i>
                </button>
              }
            </div>
            <p class="text-secondary small mb-0 mt-1">{{ description }}</p>
          </div>
        </div>

        <!-- Action Controls -->
        <div class="d-flex align-items-center gap-2 flex-wrap">
          @if (showSampleBtn) {
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
              (click)="loadSample.emit()"
              title="Load representative sample input"
            >
              <i class="bi bi-file-earmark-code" aria-hidden="true"></i>
              <span>Sample</span>
            </button>
          }

          @if (showClearBtn) {
            <button
              type="button"
              class="btn btn-sm btn-outline-danger d-flex align-items-center gap-1"
              (click)="onClearClick()"
              title="Clear current input/output"
            >
              <i class="bi bi-trash3"></i>
              <span>Clear</span>
            </button>
          }

          @if (showCopyBtn) {
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
              (click)="triggerCopy()"
              title="Copy output to clipboard"
            >
              <i class="bi bi-copy"></i>
              <span>Copy</span>
            </button>
          }

          @if (showDownloadBtn) {
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
              (click)="triggerDownload()"
              title="Download file"
            >
              <i class="bi bi-download"></i>
              <span>Download</span>
            </button>
          }

          @if (showActionBtn) {
            <button
              type="button"
              class="btn btn-sm btn-accent d-flex align-items-center gap-1"
              (click)="action.emit()"
            >
              <i class="bi" [ngClass]="actionIcon || 'bi-play-fill'"></i>
              <span>{{ actionLabel || 'Execute' }}</span>
            </button>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .tool-icon-wrapper {
      width: 40px;
      height: 40px;
      background-color: var(--dn-surface-2);
      border: 1px solid var(--dn-border);
      flex-shrink: 0;
    }
    .tool-header-icon {
      font-size: 1.2rem;
      color: var(--dn-text-muted);
    }
    .tool-fav-btn {
      color: var(--dn-text-subtle);
      transition: color 0.14s var(--dn-ease);
      &:hover {
        color: var(--dn-text-main);
      }
      &.tool-fav-btn--active {
        color: var(--dn-accent);
      }
    }
  `]
})
export class ToolHeaderComponent {
  @Input({ required: true }) title!: string;
  @Input({ required: true }) description!: string;
  @Input() icon = 'bi-wrench';
  @Input() toolId?: string;
  @Input() badge?: string;
  @Input() showSampleBtn = false;
  @Input() showClearBtn = true;
  @Input() showCopyBtn = false;
  @Input() copyContent?: string;
  @Input() showDownloadBtn = false;
  @Input() downloadContent?: string;
  @Input() downloadFilename = 'output.txt';
  @Input() showActionBtn = false;
  @Input() actionLabel?: string;
  @Input() actionIcon?: string;

  @Output() loadSample = new EventEmitter<void>();
  @Output() clear = new EventEmitter<void>();
  @Output() action = new EventEmitter<void>();

  private storageService = inject(StorageService);
  private notifyService = inject(NotificationService);
  private modalService = inject(ModalService);

  async onClearClick(): Promise<void> {
    if (this.storageService.preferences().confirmBeforeClear) {
      const ok = await this.modalService.confirm({
        title: 'Clear tool workspace',
        message: 'Clear the current input and output for this utility?',
        confirmText: 'Clear',
        isDestructive: true
      });
      if (!ok) {
        return;
      }
    }
    this.clear.emit();
  }

  get isFavorite(): boolean {
    return this.toolId ? this.storageService.isFavorite(this.toolId) : false;
  }

  toggleFavorite(): void {
    if (this.toolId) {
      this.storageService.toggleFavorite(this.toolId);
      const fav = this.storageService.isFavorite(this.toolId);
      this.notifyService.info(fav ? 'Added to favorites' : 'Removed from favorites');
    }
  }

  triggerCopy(): void {
    if (this.copyContent !== undefined && this.copyContent !== null) {
      navigator.clipboard.writeText(this.copyContent).then(() => {
        this.notifyService.success('Copied to clipboard');
      }).catch(() => {
        this.notifyService.error('Failed to copy to clipboard');
      });
    }
  }

  triggerDownload(): void {
    if (this.downloadContent !== undefined && this.downloadContent !== null) {
      const blob = new Blob([this.downloadContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = this.downloadFilename;
      link.click();
      URL.revokeObjectURL(url);
      this.notifyService.success(`Downloaded ${this.downloadFilename}`);
    }
  }
}
