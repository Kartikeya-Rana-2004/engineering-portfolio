import { useEffect, useRef, useState } from "react";
import { int } from "@/ui/kit";
import evidence from "./data/evidence.json";

const { initial_load: first, replay } = evidence.real;
const TEXT = [
  { title: `${int(first.inserted)} added, ${first.quarantined} set aside`, body: "Two requests claimed to be closed before they were opened. The pipeline kept them out and recorded why." },
  { title: `${replay.inserted} added, ${int(replay.unchanged)} unchanged`, body: "Loading the same file twice changes nothing. No duplicates, no double counting." },
];

/** One dot per accepted request from the recorded run, plus the two rejects. */
export function Hero() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const [w, setW] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(() => setW(canvas.current!.clientWidth));
    watch.observe(canvas.current!);
    return () => watch.disconnect();
  }, []);
  const n = first.accepted, h = w < 600 ? 280 : 305, gap = w ? Math.sqrt((w * (h - 34)) / n) : 1;
  useEffect(() => {
    if (!w) return;
    const el = canvas.current!, dpr = Math.min(devicePixelRatio || 1, 2), g = el.getContext("2d")!;
    el.width = w * dpr; el.height = h * dpr; g.scale(dpr, dpr);
    const cols = Math.floor(w / gap), r = gap * 0.34, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = still ? 1 : Math.min(1, (now - start) / 900), edge = t * (cols + 30);
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const c = i % cols, y = Math.floor(i / cols), near = Math.min(1, Math.max(0, (edge - c) / 30));
        // First load: dots arrive. Replay: a sweep passes and they stay put.
        const size = run === 0 ? near : t < 1 && near > 0 && near < 1 ? 1.35 : 1;
        if (!size) continue;
        g.fillStyle = "#121210"; g.beginPath(); g.arc(c * gap + gap / 2, y * gap + gap / 2, r * size, 0, 7); g.fill();
      }
      g.fillStyle = "#c4290a";
      if (t > 0.6 || run > 0) for (const i of [0, 1]) { g.beginPath(); g.arc(8 + i * 22, h - 10, 7, 0, 7); g.fill(); }
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [w, h, gap, run]);

  const t = TEXT[Math.min(run, 1)];
  return (
    <div>
      <div className="relative">
        <canvas ref={canvas} role="img" aria-label={`${int(n)} dots, one for each accepted New York service request, and two red dots for the rejected ones.`} className="block w-full" style={{ height: h }} />
        <span className="absolute bottom-0 left-13 text-base leading-5 font-semibold">2 rejected</span>
      </div>
      <div className="mt-6 grid items-end gap-x-10 gap-y-4 md:grid-cols-[1fr_auto]">
        <div aria-live="polite"><p className="num m-0 text-[1.6rem] leading-tight font-bold tracking-[-0.02em]">{t.title}</p><p className="mt-1 mb-0 max-w-[58ch]">{t.body}</p></div>
        <button type="button" className="btn btn-main" onClick={() => setRun((r) => (r === 0 ? 1 : 0))}>{run === 0 ? "Load the same file again" : "Start over"}</button>
      </div>
    </div>
  );
}
