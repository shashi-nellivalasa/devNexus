import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { ModalService } from './modal.service';
import { NotificationService } from './notification.service';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

@Injectable({
  providedIn: 'root'
})
export class PwaInstallService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalService = inject(ModalService);
  private readonly notifyService = inject(NotificationService);

  private readonly deferredPrompt = signal<BeforeInstallPromptEvent | null>(null);
  private readonly isIosDevice = signal<boolean>(false);

  public readonly isInstalled = signal<boolean>(false);
  public readonly canPromptInstall = computed(() => !this.isInstalled() && this.deferredPrompt() !== null);
  public readonly isIosInstallHint = computed(
    () => !this.isInstalled() && !this.canPromptInstall() && this.isIosDevice()
  );
  public readonly showInstallButton = computed(() => this.canPromptInstall() || this.isIosInstallHint());

  constructor() {
    if (typeof window === 'undefined') return;

    const standaloneQuery = window.matchMedia?.('(display-mode: standalone)');
    const checkStandalone = (): boolean =>
      Boolean(standaloneQuery?.matches || (window.navigator as { standalone?: boolean }).standalone === true);

    this.isInstalled.set(checkStandalone());
    this.isIosDevice.set(this.detectIos());

    const onBeforeInstall = (event: Event): void => {
      event.preventDefault();
      this.deferredPrompt.set(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = (): void => {
      this.deferredPrompt.set(null);
      this.isInstalled.set(true);
      this.notifyService.success('DevNexus installed for offline use');
    };

    const onDisplayModeChange = (): void => {
      this.isInstalled.set(checkStandalone());
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    standaloneQuery?.addEventListener?.('change', onDisplayModeChange);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      standaloneQuery?.removeEventListener?.('change', onDisplayModeChange);
    });
  }

  public async install(): Promise<void> {
    const promptEvent = this.deferredPrompt();
    if (promptEvent) {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      this.deferredPrompt.set(null);
      if (outcome === 'accepted') {
        this.isInstalled.set(true);
      }
      return;
    }

    if (this.isIosInstallHint()) {
      await this.modalService.confirm({
        title: 'Install DevNexus',
        message: 'Tap the Share button in Safari, then choose "Add to Home Screen" to install DevNexus.',
        confirmText: 'Got it',
        cancelText: 'Close'
      });
    }
  }

  private detectIos(): boolean {
    const ua = window.navigator?.userAgent || '';
    const platform = window.navigator?.platform || '';
    const touchPoints = window.navigator?.maxTouchPoints || 0;
    return /iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1);
  }
}
