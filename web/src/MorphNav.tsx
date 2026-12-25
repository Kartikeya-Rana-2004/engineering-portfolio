import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Swap } from "@/ui/kit";
import { LIVE, SYSTEMS, type SystemId } from "./projects";

const Arrow = ({ back = false }) => <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={back ? "M12 4 6 10l6 6" : "m8 4 6 6-6 6"} /></svg>;

/**
 * A bar that grows into the list of projects and shrinks back to the one you
 * chose. Sizes are measured, so the shape follows the text.
 */
export function MorphNav({ page }: { page: SystemId }) {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState({ bar: [0, 0], list: [0, 0] });
  const [mark, setMark] = useState<CSSProperties>({ opacity: 0 });
  const nav = useRef<HTMLElement>(null), bar = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const at = SYSTEMS.findIndex((s) => s.id === page), n = SYSTEMS.length;
  const prev = SYSTEMS[(at + n - 1) % n], next = SYSTEMS[(at + 1) % n];

  useLayoutEffect(() => {
    const measure = () => setSize({ bar: [bar.current!.offsetWidth, bar.current!.offsetHeight], list: [list.current!.offsetWidth, list.current!.offsetHeight] });
    const watch = new ResizeObserver(measure);
    watch.observe(bar.current!); watch.observe(list.current!); measure();
    return () => watch.disconnect();
  }, []);
  // Choosing a project closes the list as part of the page's own morph.
  useLayoutEffect(() => setOpen(false), [page]);

  const point = (el: HTMLElement | null) => el && setMark({ opacity: 1, transform: `translate(${el.offsetLeft}px, ${el.offsetTop}px)`, width: el.offsetWidth, height: el.offsetHeight });
  const current = () => list.current!.querySelector<HTMLElement>("[aria-current]");
  // The bar can only take focus once the list has closed.
  const close = (focus = true) => { flushSync(() => setOpen(false)); if (focus) toggle.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    point(current()); current()?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    const away = (e: Event) => !nav.current!.contains(e.target as Node) && close(false);
    addEventListener("keydown", key); addEventListener("pointerdown", away); addEventListener("focusin", away);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", away); removeEventListener("focusin", away); };
  }, [open]);

  const [w, h] = open ? size.list : size.bar;
  const row = { className: "morph-row", onPointerEnter: (e: React.PointerEvent<HTMLElement>) => point(e.currentTarget), onFocus: (e: React.FocusEvent<HTMLElement>) => point(e.currentTarget) };
  return (
    <nav ref={nav} aria-label="Projects" className="morph" data-open={open || undefined} style={{ width: w || undefined, height: h || undefined }}>
      <div ref={bar} className="morph-bar" inert={open}>
        <a className="morph-step" href={`#/${prev.id}`} aria-label={`Previous project, ${prev.name}`}><Arrow back /></a>
        <button ref={toggle} type="button" className="morph-toggle" aria-expanded={open} aria-controls="project-list" onClick={() => setOpen(true)}>
          <span className="sr-only">Choose a project. Now showing </span><Swap>{SYSTEMS[at].name}</Swap>
          <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m3.5 11.5 5.5-5.5 5.5 5.5" strokeLinejoin="round" /></svg>
        </button>
        <a className="morph-step" href={`#/${next.id}`} aria-label={`Next project, ${next.name}`}><Arrow /></a>
      </div>
      <div ref={list} id="project-list" className="morph-list" inert={!open} onPointerLeave={() => point(current())}>
        <span aria-hidden className="morph-mark" style={mark} />
        <div className="grid sm:grid-cols-[1.15fr_1fr] sm:gap-x-3">
          <div>
            {SYSTEMS.map((s) => <a key={s.id} href={`#/${s.id}`} {...row} aria-current={s.id === page ? "page" : undefined} onClick={() => s.id === page && close()}><b>{s.name}</b><span className="morph-line">{s.line}</span></a>)}
          </div>
          <div className="morph-other">
            <p className="m-0 px-3 pt-2 pb-1">With their own site</p>
            {LIVE.map((s) => <a key={s.name} href={s.href} {...row}><b>{s.name}</b></a>)}
            <a href="#/" {...row}><b>All projects</b></a>
          </div>
        </div>
        <button type="button" className="morph-close" onClick={() => close()}>Close</button>
      </div>
    </nav>
  );
}
