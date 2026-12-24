import { useEffect, useState } from "react";

const hasMatchMedia = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function";

/**
 * Tracks a CSS media query. Without matchMedia (tests, old browsers) it
 * returns `fallback`, which defaults to the desktop layout.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
  const [matches, setMatches] = useState(() =>
    hasMatchMedia() ? window.matchMedia(query).matches : fallback,
  );

  useEffect(() => {
    if (!hasMatchMedia()) return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}
