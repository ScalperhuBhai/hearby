import { useCallback, useEffect, useState } from 'react';
import { getItem, setItem } from './storage';

/** Workers a resident saved (handles only, on this device). */
export function useSaved(userId: string | undefined) {
  const key = `hearby.saved.${userId ?? ''}`;
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try { setSaved(JSON.parse(getItem('local', key) ?? '[]') as string[]); } catch { setSaved([]); }
  }, [key]);
  const toggle = useCallback((handle: string) => {
    setSaved((cur) => {
      const next = cur.includes(handle) ? cur.filter((h) => h !== handle) : [...cur, handle];
      setItem('local', key, JSON.stringify(next));
      return next;
    });
  }, [key]);
  return { saved, toggle, isSaved: (h: string) => saved.includes(h) };
}
