import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { sanitizePreviewHtml } from '../../../shared/utils/html-sanitize.util';
import { ToolHeaderComponent } from '../../../shared/components/tool-header/tool-header.component';
import { CodeEditorComponent } from '../../../shared/components/code-editor/code-editor.component';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-markdown-preview',
  standalone: true,
  imports: [CommonModule, FormsModule, ToolHeaderComponent, CodeEditorComponent],
  template: `
    <div class="markdown-preview-tool p-3 d-flex flex-column flex-grow-1">
      <app-tool-header
        title="Markdown Live Editor & Preview"
        description="Write and preview GitHub-flavored Markdown with live visual rendering, tables, code blocks, and HTML export."
        icon="bi-markdown"
        toolId="markdown-preview"
        [showSampleBtn]="true"
        [showCopyBtn]="true"
        [copyContent]="renderedHtmlRaw"
        [showDownloadBtn]="true"
        [downloadContent]="renderedHtmlRaw"
        downloadFilename="rendered.html"
        (loadSample)="loadSampleData()"
        (clear)="clearAll()"
      ></app-tool-header>

      <!-- Preview Mode Toolbar -->
      <div class="dn-card p-3 mb-3">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="btn-group btn-group-sm" role="group">
            <button
              type="button"
              class="btn btn-outline-secondary"
              [class.active]="viewMode === 'split'"
              (click)="viewMode = 'split'"
            >
              <i class="bi bi-layout-split me-1"></i> Editor & Preview
            </button>
            <button
              type="button"
              class="btn btn-outline-secondary"
              [class.active]="viewMode === 'preview-only'"
              (click)="viewMode = 'preview-only'"
            >
              <i class="bi bi-eye me-1"></i> Full Preview
            </button>
            <button
              type="button"
              class="btn btn-outline-secondary"
              [class.active]="viewMode === 'html-only'"
              (click)="viewMode = 'html-only'"
            >
              <i class="bi bi-code-slash me-1"></i> Raw HTML
            </button>
          </div>

          <div class="d-flex align-items-center gap-2 small text-secondary">
            <span>{{ wordCount }} words</span> &bull;
            <span>{{ charCount }} characters</span>
          </div>
        </div>
      </div>

      <!-- Main Workspace Panels -->
      <div class="row g-3 flex-grow-1">
        <!-- Editor Column -->
        @if (viewMode === 'split') {
          <div class="col-lg-6 d-flex flex-column">
            <app-code-editor
              title="Markdown Source"
              language="markdown"
              [value]="markdownInput"
              (valueChange)="onMarkdownChange($event)"
              placeholder="Write Markdown here..."
              [fillHeight]="true"
            ></app-code-editor>
          </div>
        }

        <!-- Preview Column -->
        <div class="d-flex flex-column" [ngClass]="viewMode === 'split' ? 'col-lg-6' : 'col-12'">
          @if (viewMode === 'html-only') {
            <app-code-editor
              title="Rendered HTML Code"
              language="html"
              [value]="renderedHtmlRaw"
              [readOnly]="true"
              placeholder="Rendered HTML will appear here..."
              [fillHeight]="true"
            ></app-code-editor>
          } @else {
            <div class="dn-card p-4 flex-grow-1 overflow-auto markdown-body-container" style="min-height: 320px;">
              <div class="markdown-rendered-content" [innerHTML]="safeRenderedHtml"></div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .markdown-body-container {
      background-color: var(--dn-surface-card);
      border: 1px solid var(--dn-border);
      color: var(--dn-text-main);
    }
    :host ::ng-deep .markdown-rendered-content {
      color: var(--dn-text-main);
      line-height: 1.6;
      h1, h2, h3, h4, h5, h6 {
        color: var(--dn-text-main);
        font-weight: 700;
        margin-top: 1.25rem;
        margin-bottom: 0.75rem;
        border-bottom: 1px solid var(--dn-border);
        padding-bottom: 0.35rem;
      }
      p, li {
        color: var(--dn-text-main);
      }
      p {
        margin-bottom: 1rem;
      }
      code {
        background-color: var(--dn-surface-2);
        padding: 0.15rem 0.4rem;
        border-radius: 4px;
        border: 1px solid var(--dn-border);
        color: var(--dn-accent);
        font-family: var(--dn-font-mono);
        font-size: 0.9em;
      }
      pre {
        background-color: var(--dn-primary);
        border: 1px solid var(--dn-border);
        padding: 1rem;
        border-radius: 8px;
        overflow-x: auto;
        color: var(--dn-text-main);
        margin: 1rem 0;
        code {
          display: block;
          background-color: transparent;
          padding: 0;
          border: none;
          color: var(--dn-text-main);
          font-size: 0.875rem;
          line-height: 1.55;
        }
      }
      blockquote {
        border-left: 4px solid var(--dn-accent);
        padding: 0.25rem 0 0.25rem 1rem;
        color: var(--dn-text-muted);
        margin: 1rem 0;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin: 1rem 0;
        --bs-table-bg: transparent;
        --bs-table-color: var(--dn-text-main);
        border-color: var(--dn-border);
        th, td {
          border: 1px solid var(--dn-border);
          padding: 0.55rem 0.75rem;
          color: var(--dn-text-main);
          background-color: transparent;
        }
        th {
          background-color: var(--dn-surface-2);
          color: var(--dn-text-main);
          font-weight: 600;
        }
      }
      a {
        color: var(--dn-info);
        text-decoration: underline;
      }
      ul, ol {
        padding-left: 1.5rem;
        margin-bottom: 1rem;
      }
      hr {
        border-color: var(--dn-border);
        margin: 1.5rem 0;
      }
    }
  `]
})
export class MarkdownPreviewComponent implements OnInit {
  private sanitizer = inject(DomSanitizer);
  private notifyService = inject(NotificationService);

  public markdownInput = '';
  public renderedHtmlRaw = '';
  public safeRenderedHtml: SafeHtml = '';
  public viewMode: 'split' | 'preview-only' | 'html-only' = 'split';

  get wordCount(): number {
    if (!this.markdownInput.trim()) return 0;
    return this.markdownInput.trim().split(/\s+/).length;
  }

  get charCount(): number {
    return this.markdownInput.length;
  }

  ngOnInit(): void {
    this.loadSampleData();
  }

  onMarkdownChange(val: string): void {
    this.markdownInput = val;
    this.render();
  }

  render(): void {
    this.renderedHtmlRaw = this.parseMarkdown(this.markdownInput);
    const cleaned = sanitizePreviewHtml(this.renderedHtmlRaw);
    this.safeRenderedHtml = this.sanitizer.bypassSecurityTrustHtml(cleaned);
  }

  private parseMarkdown(md: string): string {
    if (!md) return '';

    const codeBlocks: string[] = [];
    const inlineCodes: string[] = [];

    let html = md.replace(/\r\n?/g, '\n');

    // Protect fenced code blocks from subsequent inline/block regex transforms
    html = html.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code class="language-${lang}">${this.escapeHtml(code.trimEnd())}</code></pre>`);
      return `\n\n@@CODEBLOCK_${idx}@@\n\n`;
    });

    // Protect inline code spans
    html = html.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = inlineCodes.length;
      inlineCodes.push(`<code>${this.escapeHtml(code)}</code>`);
      return `@@INLINECODE_${idx}@@`;
    });

    // Headings
    html = html.replace(/^###### (.*$)/gim, '<h6>$1</h6>');
    html = html.replace(/^##### (.*$)/gim, '<h5>$1</h5>');
    html = html.replace(/^#### (.*$)/gim, '<h4>$1</h4>');
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Blockquotes
    html = html.replace(/^\> (.*$)/gim, '<blockquote>$1</blockquote>');

    // Horizontal rule
    html = html.replace(/^---$/gim, '<hr>');

    // Bold & Italic
    html = html.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/~~(.*?)~~/g, '<del>$1</del>');

    // Links & Images
    html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" class="img-fluid rounded my-2">');
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

    // Tables (header row + delimiter row + body rows kept in one unified table)
    html = html.replace(
      /(^\|.+\|[ \t]*\n\|(?:[ \t]*:?-+:?[ \t]*\|)+[ \t]*(?:\n\|.+\|[ \t]*)*)/gm,
      (tableBlock) => {
        const lines = tableBlock.trim().split('\n');
        const parseCells = (line: string): string[] =>
          line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const headerCells = parseCells(lines[0]).map(c => `<th>${c}</th>`).join('');
        const bodyRows = lines.slice(2).map(line => {
          const tdCells = parseCells(line).map(c => `<td>${c}</td>`).join('');
          return `<tr>${tdCells}</tr>`;
        }).join('');
        return `<table class="table table-bordered"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
      }
    );

    // Task lists & Bullet lists
    html = html.replace(/^\s*-\s+\[ \]\s+(.*$)/gim, '<li><input type="checkbox" disabled class="form-check-input me-2"> $1</li>');
    html = html.replace(/^\s*-\s+\[x\]\s+(.*$)/gim, '<li><input type="checkbox" checked disabled class="form-check-input me-2"> $1</li>');
    html = html.replace(/^\s*-\s+(.*$)/gim, '<li>$1</li>');
    html = html.replace(/(<li>.+<\/li>\n?)+/g, '<ul>$&</ul>');

    // Paragraphs
    const paras = html.split(/\n\s*\n/);
    html = paras.map(p => {
      const trimmed = p.trim();
      if (!trimmed) return '';
      if (
        trimmed.startsWith('@@CODEBLOCK_') ||
        trimmed.startsWith('<h') ||
        trimmed.startsWith('<pre') ||
        trimmed.startsWith('<table') ||
        trimmed.startsWith('<ul') ||
        trimmed.startsWith('<blockquote') ||
        trimmed.startsWith('<hr')
      ) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, '<br>')}</p>`;
    }).join('\n');

    // Restore protected inline code and fenced code blocks
    html = html.replace(/@@INLINECODE_(\d+)@@/g, (_, idx) => inlineCodes[Number(idx)] ?? '');
    html = html.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] ?? '');

    return html;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  loadSampleData(): void {
    this.markdownInput = `# DevNexus — Modern Developer Utility Suite

Welcome to **DevNexus**, the ultimate workstation utility.

> "Simplicity is prerequisite for reliability." &mdash; Edsger W. Dijkstra

---

### Features Overview

- [x] High-performance Monaco code editors
- [x] Postman-inspired **Advanced API Tester**
- [x] OpenAPI 3.x / Swagger UI Explorer
- [x] Client-side JSON & String manipulation
- [ ] Direct cloud sync (privacy-first local storage)

### Quick Code Example

\`\`\`typescript
import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-root',
  standalone: true,
  template: '<h1>{{ title() }}</h1>'
})
export class AppComponent {
  readonly title = signal('DevNexus');
}
\`\`\`

### Comparison Matrix

| Feature | DevToys | Postman | DevNexus |
| :--- | :--- | :--- | :--- |
| Offline Tools | Yes | Partial | **Yes** |
| API Tester | No | Yes | **Yes** |
| OpenAPI Explorer | No | Partial | **Yes** |
| TypeScript Compiler | No | No | **Yes** |

Check out the [Project Documentation](https://github.com) for more details!`;

    this.render();
    this.notifyService.info('Sample Markdown loaded');
  }

  clearAll(): void {
    this.markdownInput = '';
    this.renderedHtmlRaw = '';
    this.safeRenderedHtml = '';
  }
}

