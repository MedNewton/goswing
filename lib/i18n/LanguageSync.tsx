// lib/i18n/LanguageSync.tsx
// Keeps the app language and the account's `language` setting
// (GET/PATCH /v1/me/settings, `en` | `fr`, spec § K.7) in step. Mounted once
// by AuthGate for a signed-in user; renders nothing.
//
// The app is the source of truth: the language picked on this device
// (AsyncStorage LANG_KEY, set by the profile / sign-in pickers) or, without a
// pick, the device language. On sign-in it is applied to i18next and sent to
// the server when the server has another value (so Odoo e-mails and pushes
// use it); every later change in the app is sent too. The server's value is
// not pulled into the app: a new account's server default ('en') cannot be
// told apart from a real choice, and would override a French device.
import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUser } from '@clerk/clerk-expo';

import i18n, { LANG_KEY } from './index';
import * as meApi from '@/lib/api/me';

type Lang = 'en' | 'fr';

const asLang = (v: unknown): Lang | null => {
  const s = typeof v === 'string' ? v.slice(0, 2).toLowerCase() : '';
  return s === 'en' || s === 'fr' ? s : null;
};

export default function LanguageSync(): null {
  const { user } = useUser();
  const userId = user?.id ?? null;
  /** Last language the server is known to hold (null = unknown). */
  const server = useRef<Lang | null>(null);
  /** False until the first comparison with the server is done. */
  const ready = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    ready.current = false;
    server.current = null;

    const push = (lang: Lang): void => {
      if (server.current === lang) return;
      const prev = server.current;
      server.current = lang;
      meApi.patchMySettings({ language: lang }).catch(() => {
        server.current = prev; // retried on the next change or sign-in
      });
    };

    const onChanged = (next: string): void => {
      const lang = asLang(next);
      if (lang && ready.current && !cancelled) push(lang);
    };
    i18n.on('languageChanged', onChanged);

    void (async () => {
      let stored: Lang | null = null;
      try {
        stored = asLang(await AsyncStorage.getItem(LANG_KEY));
      } catch {
        stored = null;
      }
      // The saved pick wins over the device language from app start.
      if (stored && asLang(i18n.language) !== stored) await i18n.changeLanguage(stored);

      let serverHasLanguage = false;
      try {
        const settings = await meApi.getMySettings();
        serverHasLanguage = Object.prototype.hasOwnProperty.call(settings, 'language');
        server.current = asLang(settings.language);
      } catch {
        // Offline or settings unavailable: later changes are still sent.
      }
      if (cancelled) return;
      ready.current = true;
      const current = asLang(i18n.language);
      if (current && serverHasLanguage) push(current);
    })();

    return () => {
      cancelled = true;
      i18n.off('languageChanged', onChanged);
    };
  }, [userId]);

  return null;
}
