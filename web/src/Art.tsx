import { days } from "./ports";
import type { SystemId } from "./projects";

const GOOD = "var(--taxi)", STOP = "var(--stop)", PALE = "var(--pale)";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const recent = days.slice(-70);
const line = (col: 1 | 2) => recent.map((d, i) => `${i ? "L" : "M"}${(20 + (i / 69) * 280).toFixed(1)} ${(182 - ((d[col] as number) / 8600) * 160).toFixed(1)}`).join("");

/** One drawing per system, showing the problem it handles. */
const DRAWINGS: Record<SystemId, React.ReactNode> = {
  // Everything loads except two rejects.
  civicflow: <>{range(200).map((i) => <circle key={i} cx={27 + (i % 20) * 14} cy={22 + Math.floor(i / 20) * 14} r="4.6" fill={GOOD} />)}<circle cx="27" cy="177" r="7" fill={STOP} /><circle cx="48" cy="177" r="7" fill={STOP} /></>,
  // Rows that fit their columns, and one that doesn't.
  contractwatch: range(6).map((r) => [[24, 56], [92, 92], [196, 40], [248, 48]].map(([x, w], c) => (
    <rect key={`${r}${c}`} x={r === 3 && c > 0 ? x + 14 : x} y={21 + r * 28} width={r === 3 && c === 1 ? 118 : r === 3 && c === 2 ? 26 : r === 3 && c === 3 ? 34 : w} height="17" rx="2" fill={r === 3 ? STOP : GOOD} transform={r === 3 && c === 2 ? "translate(24 0)" : undefined} />
  ))),
  // Each saved order has its copy. The last is still on its way.
  ledgerstream: range(5).map((r) => <g key={r}><rect x="24" y={20 + r * 34} width="96" height="24" rx="2" fill={GOOD} /><path d={`M126 ${32 + r * 34}H${r === 4 ? 160 : 194}`} stroke={r === 4 ? STOP : GOOD} strokeWidth="3" />{r === 4 ? <><circle cx="164" cy={32 + r * 34} r="7" fill={STOP} /><rect x="201.5" y={21.5 + r * 34} width="93" height="21" rx="2" fill="none" stroke={PALE} strokeWidth="3" /></> : <rect x="200" y={20 + r * 34} width="96" height="24" rx="2" fill={GOOD} />}</g>),
  // Finished batches carry a marker. The unfinished one stays hidden.
  awsflow: range(4).map((c) => <g key={c}>{range(c === 3 ? 3 : 5).map((r) => <rect key={r} x={24 + c * 72 + (c === 3 ? 1.5 : 0)} y={156 - r * 25 + (c === 3 ? 1.5 : 0)} width={c === 3 ? 53 : 56} height={c === 3 ? 16 : 19} rx="2" fill={c === 3 ? "none" : GOOD} stroke={c === 3 ? PALE : "none"} strokeWidth="3" />)}{c < 3 && <circle cx={52 + c * 72} cy="35" r="9" fill="var(--ink)" />}</g>),
  // The model's last 70 test days, from the saved results.
  demandserve: <><path d={line(1)} fill="none" stroke={PALE} strokeWidth="3" strokeLinejoin="round" /><path d={line(2)} fill="none" stroke={GOOD} strokeWidth="4" strokeLinejoin="round" /></>,
};
export function Art({ id }: { id: SystemId }) {
  return <svg viewBox="0 0 320 200" aria-hidden className="block h-full w-full">{DRAWINGS[id]}</svg>;
}
