import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type SystemId, system } from "./projects";

const read = () => (system(location.hash.replace(/^#\/?/, ""))?.id ?? null) as SystemId | null;

/** Gives a block its own fade, so old and new words never overlap. */
export const fade = (name: string) => ({ viewTransitionName: name, viewTransitionClass: "words" });

/**
 * The page is chosen by the address, so links, Back and bookmarks all work.
 * The browser's view transitions grow a project's picture from the landing
 * page into its own page, and turn one project's picture into the next.
 */
export function useRoute() {
  const [page, setPage] = useState(read);
  // The project whose picture is allowed to morph on the landing page.
  const [active, setActive] = useState(page);
  const now = useRef(page), landingScroll = useRef<number | null>(null);

  useEffect(() => {
    history.scrollRestoration = "manual";
    // Links from before the projects had pages, such as #work and #contact.
    if (!now.current) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    const go = () => {
      const next = read(), from = now.current;
      if (next === from) return;
      if (!from) landingScroll.current = scrollY;
      now.current = next;
      if (next) flushSync(() => setActive(next));
      const swap = () => {
        flushSync(() => setPage(next));
        const target = !next && document.getElementById(location.hash.slice(1));
        if (target) target.scrollIntoView({ behavior: "instant" });
        else if (next) scrollTo({ top: 0, behavior: "instant" });
        else if (landingScroll.current !== null) scrollTo({ top: landingScroll.current, behavior: "instant" });
        else document.getElementById(`tile-${from}`)?.scrollIntoView({ block: "center", behavior: "instant" });
        // Send keyboard and screen reader users to the new content.
        document.getElementById(next ? "title" : `tile-${from}`)?.focus({ preventScroll: true });
      };
      if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
      const root = document.documentElement;
      root.dataset.morphing = "";
      const t = document.startViewTransition(swap);
      t.ready.catch(() => {});
      t.finished.finally(() => { if (now.current === next) delete root.dataset.morphing; });
    };
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);

  useEffect(() => { document.title = page ? `${system(page)!.name}, by Kartikeya Rana` : "Kartikeya Rana, data engineer"; }, [page]);
  return { page, active };
}
