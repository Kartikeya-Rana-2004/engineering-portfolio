import { useMemo, useState } from "react";
import { SegmentedControl } from "@/components/affectui/segmented-control";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { EvilLineChart } from "@/components/evilcharts/charts/recharts-line-chart";
import { int, Slider } from "@/ui/kit";
import evidence from "./data/evidence.json";
import { change, days, deliver, emptyLedger, type Entity, explain, type Ledger, type Order, predict, validate } from "./ports";

const { Grid, Line, Tooltip, XAxis, YAxis } = EvilLineChart;
const pretty = (rows: unknown[]) => rows.map((r) => JSON.stringify(r, null, 1).replace(/\n\s*/g, " ")).join("\n\n");

export function ContractDemo() {
  const [which, setWhich] = useState("bad");
  const [text, setText] = useState(pretty(evidence.bad));
  const result = useMemo(() => {
    try {
      const rows = JSON.parse(`[${text.trim().replace(/\}\s*,?\s*\{/g, "},{")}]`) as Record<string, unknown>[];
      return { rows: rows.map((r, i) => ({ id: String((r as { unique_key?: unknown })?.unique_key ?? `Row ${i + 1}`), errors: validate(r) })) };
    } catch { return { rows: null }; }
  }, [text]);
  const bad = result.rows?.filter((r) => r.errors.length).length ?? 0;
  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-2">
      <div>
        <SegmentedControl aria-label="Example rows" size="lg" variant="tray" options={[{ value: "bad", label: "Broken rows" }, { value: "good", label: "Valid rows" }]} value={which} onChange={(v) => { setWhich(v); setText(pretty(v === "bad" ? evidence.bad : evidence.good)); }} />
        <label className="mt-4 mb-2 block font-semibold" htmlFor="rows">Rows to check</label>
        <textarea id="rows" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="block h-72 w-full resize-y rounded-lg border border-(--line-strong) bg-(--wash) p-4 font-mono text-[0.9375rem] leading-relaxed" />
      </div>
      <div aria-live="polite">
        {result.rows === null ? <p className="m-0 text-xl font-bold">These rows aren’t valid JSON. Check for a missing quote or bracket.</p> : <>
          <p className="m-0 text-[1.6rem] leading-tight font-bold tracking-[-0.02em]">{bad === 0 ? `All ${result.rows.length} rows match the contract` : `${bad} of ${result.rows.length} rows rejected`}</p>
          <ul className="m-0 mt-5 list-none p-0">
            {result.rows.map((r, i) => (
              <li key={i} className="border-t py-4"><strong>{r.id}</strong>{r.errors.length === 0 ? <span className="ml-3 text-(--soft)">Accepted</span> : <ul className="mt-1 mb-0 list-disc pl-5 text-(--stop)">{r.errors.map((e) => <li key={e}>{explain(e)}</li>)}</ul>}</li>
            ))}
          </ul>
        </>}
      </div>
    </div>
  );
}

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const AMOUNTS = [5000, 2500, 8000, 1500];
function Orders({ title, items, note }: { title: string; items: Record<string, Entity>; note: string }) {
  const rows = Object.entries(items);
  return (
    <div>
      <h4 className="m-0 text-lg font-bold">{title}</h4>
      <p className="m-0 text-(--soft)">{note}</p>
      <ul className="m-0 mt-3 min-h-44 list-none border-t p-0">
        {rows.length === 0 && <li className="py-3 text-(--soft)">No orders yet</li>}
        {rows.map(([k, e]) => <li key={k} className="num flex justify-between gap-4 border-b py-2.5"><span>{k}</span><span className={e.deleted ? "text-(--soft)" : ""}>{e.deleted ? "Deleted" : `${e.payload!.status === "paid" ? "Paid" : "Placed"}, ${money(e.payload!.amount_cents)}`}</span></li>)}
      </ul>
    </div>
  );
}

export function LedgerDemo() {
  const start = useMemo(() => change(change(emptyLedger, "order-1", { order_id: "order-1", amount_cents: 5000, status: "placed" }), "order-2", { order_id: "order-2", amount_cents: 2500, status: "paid" }), []);
  const [l, setL] = useState<Ledger>(start);
  const [said, setSaid] = useState("Two orders are saved. Their events are waiting to be sent.");
  const waiting = l.outbox.length - l.checkpoint;
  const count = Object.keys(l.source).length;
  const unpaid = Object.entries(l.source).find(([, e]) => !e.deleted && e.payload?.status === "placed");
  const fresh = (): Order => ({ order_id: `order-${count + 1}`, amount_cents: AMOUNTS[count % AMOUNTS.length], status: "placed" });
  const act = (next: Ledger, words: string) => { setL(next); setSaid(words); };
  const send = (from?: number, failAfter?: number) => {
    const r = deliver(l, from, failAfter);
    act(r.ledger, r.crashed ? "The copy crashed after one event. Its whole batch was undone, so it can safely start again." : from === 0 ? `Sent every event again. ${r.replayed} were already applied and skipped${r.applied ? `, ${r.applied} ${r.applied === 1 ? "was" : "were"} new` : ""}.` : `${r.applied} ${r.applied === 1 ? "event" : "events"} applied. The copy now matches.`);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn" disabled={count >= 4} onClick={() => { const o = fresh(); act(change(l, o.order_id, o), `${o.order_id} and its event were saved together.`); }}>Place an order</button>
        <button type="button" className="btn" disabled={!unpaid} onClick={() => unpaid && act(change(l, unpaid[0], { ...unpaid[1].payload!, status: "paid" }), `${unpaid[0]} was marked paid. That’s version ${unpaid[1].version + 1}.`)}>Mark one paid</button>
        <button type="button" className="btn" onClick={() => act(change(l, "", null, true), "The database crashed while saving. The order was undone too, so no event is missing.")}>Crash while saving</button>
        <button type="button" className="btn btn-main" disabled={!waiting} onClick={() => send()}>Send events</button>
        <button type="button" className="btn" disabled={!waiting} onClick={() => send(undefined, 1)}>Crash while sending</button>
        <button type="button" className="btn" disabled={!l.checkpoint} onClick={() => send(0)}>Send everything again</button>
      </div>
      <p aria-live="polite" className="mt-6 mb-0 min-h-[2.6em] max-w-[46ch] text-[1.6rem] leading-tight font-bold tracking-[-0.02em]">{said}</p>
      <div className="mt-6 grid grid-cols-1 gap-10 md:grid-cols-2">
        <Orders title="Orders database" items={l.source} note={`${l.outbox.length} events written`} />
        <Orders title="Reporting copy" items={l.sink} note={waiting ? `${waiting} ${waiting === 1 ? "event" : "events"} behind` : "Up to date"} />
      </div>
    </div>
  );
}

const nice = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export function DemandDemo() {
  const [i, setI] = useState(60);
  const [yesterday, setYesterday] = useState<number | null>(null);
  const day = days[i], past = days.slice(i - 14, i).map((d) => d[1]), real = past[13];
  const shown = yesterday ?? real;
  const guess = predict(day[0], [...past.slice(0, 13), shown]);
  const chart = useMemo(() => days.map(([d, actual, predicted]) => ({ day: nice(d), actual, predicted: Math.round(predicted) })), []);
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
      <div>
        <div aria-live="polite">
          <div className="text-(--soft)">Rentals predicted for {nice(day[0])}, 2012</div>
          <div className="text-[3.5rem] leading-none font-extrabold tracking-[-0.03em]"><AnimatedNumber value={guess} duration={0.4} startOnView={false} /></div>
          <p className="num mt-2 mb-0">{yesterday === null ? `The actual count was ${int(day[1])}.` : `With the real count for the day before, ${int(real)}, it predicts ${int(day[2])}.`}</p>
        </div>
        <div className="mt-6 grid gap-5">
          <Slider label="Day to predict" value={i} onChange={(v) => { setI(v); setYesterday(null); }} min={14} max={days.length - 1} step={1} format={(v) => nice(days[v][0])} />
          <Slider label="Rentals the day before" value={shown} onChange={setYesterday} min={0} max={9000} step={1} format={int} />
        </div>
        <button type="button" className="btn mt-5" disabled={yesterday === null} onClick={() => setYesterday(null)}>Use the real count</button>
      </div>
      <div>
        <div className="mb-3 flex flex-wrap gap-x-6"><strong>Daily rentals, Aug to Dec 2012</strong><span className="flex items-center gap-2"><i className="h-[3px] w-5 bg-(--pale)" />Actual</span><span className="flex items-center gap-2"><i className="h-[3px] w-5 bg-(--taxi)" />Predicted</span></div>
        <EvilLineChart data={chart} config={{ actual: { label: "Actual", colors: { light: ["#85857c"], dark: ["#85857c"] } }, predicted: { label: "Predicted", colors: { light: ["#ffcd1c"], dark: ["#ffcd1c"] } } }} className="h-80 w-full" curveType="linear">
          <Grid /><XAxis dataKey="day" minTickGap={50} fontSize={15} tick={{ fill: "var(--soft)" }} /><YAxis width={60} fontSize={15} tick={{ fill: "var(--soft)" }} tickFormatter={int} /><Tooltip />
          <Line dataKey="actual" strokeWidth={2.5} strokeVariant="solid" /><Line dataKey="predicted" strokeWidth={2} strokeVariant="solid" />
        </EvilLineChart>
      </div>
    </div>
  );
}
