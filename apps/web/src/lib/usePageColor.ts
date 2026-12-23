import { useEffect } from 'react';

/** Paint the whole phone in one colour, up to the bar with the clock. Use it once per screen. */
export function usePageColor(color: string): void {
  useEffect(() => {
    document.documentElement.style.setProperty('--page', color);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [color]);
}
