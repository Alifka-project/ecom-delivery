import { useEffect } from 'react';
import { useSettings } from './useConfig';

export const defaultDocumentTitle = (s: { businessName: string; businessTagline: string }) => `${s.businessName} — ${s.businessTagline}`;

/**
 * Sets the browser tab title to "<title> · <business name>" while the calling page is shown,
 * and puts the default title back when it goes away. Does nothing while `title` is empty
 * (for example while the page's data is still loading).
 *
 * Call it from leaf pages, or from a layout whose child pages don't call it themselves:
 * effects run child-first, so a layout would overwrite its children's titles.
 */
export function useDocumentTitle(title: string | null | undefined) {
  const settings = useSettings();
  useEffect(() => {
    if (!title) return;
    document.title = `${title} · ${settings.businessName}`;
    return () => {
      document.title = defaultDocumentTitle(settings);
    };
  }, [title, settings]);
}
