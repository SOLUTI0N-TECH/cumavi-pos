'use client';

import { formatMoney } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

import type { OrderSummary } from '../domain/order';

const SOUND_KEY = 'cumavi.panel.orderSound';

let audio: AudioContext | null = null;

/** Two short tones, made in the browser (no audio file to load). */
function chime(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const start = audio.currentTime;
    for (const [offset, frequency] of [
      [0, 880],
      [0.18, 1320],
    ] as const) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.16);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.18);
    }
  } catch {
    // No sound in this browser: the toast still shows.
  }
}

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

type Permission = NotificationPermission | 'unsupported';

function readPermission(): Permission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

// Browser-only settings as an external store: the server renders the defaults.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const notify = () => listeners.forEach((listener) => listener());

/**
 * Warns about orders that appear in the "new" column after the board loaded:
 * a toast, a chime (unless muted, remembered in this browser) and a browser
 * notification when the tab is in the background and the person allowed it.
 */
export function useNewOrderAlerts(orders: readonly OrderSummary[] | undefined) {
  const t = useTranslations('panel.orders.alerts');
  const known = useRef<Set<string> | null>(null);
  const sound = useSyncExternalStore(subscribe, readSound, () => true);
  const permission = useSyncExternalStore(subscribe, readPermission, (): Permission => 'default');

  useEffect(() => {
    if (!orders) return;
    const fresh = orders.filter((order) => order.status === 'new');
    if (known.current === null) {
      known.current = new Set(fresh.map((order) => order.id));
      return;
    }
    const arrived = fresh.filter((order) => !known.current!.has(order.id));
    for (const order of fresh) known.current.add(order.id);
    if (arrived.length === 0) return;
    if (sound) chime();
    for (const order of arrived) {
      const text = t('newOrder', { number: order.number, total: formatMoney(order.total) });
      toast.info(text, { description: order.customer.name });
      if (permission === 'granted' && document.visibilityState === 'hidden') {
        new Notification(text, { body: order.customer.name, tag: order.id });
      }
    }
  }, [orders, sound, permission, t]);

  const setSound = useCallback((on: boolean) => {
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // Private mode or blocked storage: the chime stays on.
    }
    notify();
    if (on) chime();
  }, []);

  const askPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    await Notification.requestPermission();
    notify();
  }, []);

  return { sound, setSound, permission, askPermission };
}
