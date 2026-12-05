import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';

/**
 * Warn before losing unsaved work: blocks in-app navigation (returns the
 * router blocker so the page can show its own dialog) and the browser's
 * reload / close.
 */
export function useUnsavedChanges(when) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!when) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [when]);

  return blocker;
}
