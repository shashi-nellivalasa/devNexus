import { Injectable, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  timestamp: number;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly storage = inject(StorageService);
  public readonly toasts = signal<ToastItem[]>([]);

  public show(
    message: string,
    type: 'success' | 'error' | 'info' | 'warning' = 'info',
    title?: string,
    durationMs?: number
  ): void {
    const prefs = this.storage.preferences();
    if (!prefs.notificationsEnabled && type !== 'error') {
      return;
    }

    const effectiveDuration =
      durationMs ??
      (type === 'error'
        ? Math.max(4000, prefs.toastDurationMs || 3500)
        : (prefs.toastDurationMs || 3500));

    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const toast: ToastItem = {
      id,
      message,
      type,
      title: title || (type === 'success' ? 'Success' : type === 'error' ? 'Error' : 'Notification'),
      timestamp: Date.now()
    };

    this.toasts.update(list => [...list, toast]);

    setTimeout(() => {
      this.dismiss(id);
    }, effectiveDuration);
  }

  public success(message: string, title = 'Success'): void {
    this.show(message, 'success', title);
  }

  public error(message: string, title = 'Error'): void {
    this.show(message, 'error', title);
  }

  public info(message: string, title = 'Info'): void {
    this.show(message, 'info', title);
  }

  public warning(message: string, title = 'Warning'): void {
    this.show(message, 'warning', title);
  }

  public dismiss(id: string): void {
    this.toasts.update(list => list.filter(t => t.id !== id));
  }
}

