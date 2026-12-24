// Browser versions of the Python in this repository. Same rules, same messages.
import evidence from "./data/evidence.json";

type Row = Record<string, unknown>;
type Rule = { type: string; required?: boolean };
const { contract, model } = evidence;

/* contractwatch/core.py: validate() */
type Time = { ms: number; zoned: boolean } | null;
function time(v: unknown): Time {
  const m = typeof v === "string" ? /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(\.\d{1,6})?)?(Z|[+-]\d\d:\d\d)?)?$/.exec(v) : null;
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map((x) => Number(x ?? 0));
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(2000 + (y % 400), mo, 0)).getUTCDate() || h > 23 || mi > 59 || s > 59) return null;
  const zone = m[8], [zh, zm] = zone && zone !== "Z" ? [Number(zone.slice(1, 3)), Number(zone.slice(4))] : [0, 0];
  if (zh > 23 || zm > 59) return null;
  return { ms: Date.UTC(y, mo - 1, d, h, mi, s) + Number(m[7] ?? 0) * 1000 - (zone?.[0] === "-" ? -1 : 1) * (zh * 60 + zm) * 60000, zoned: !!zone };
}
export function validate(row: unknown): string[] {
  if (typeof row !== "object" || row === null || Array.isArray(row)) return ["record:not_object"];
  const r = row as Row, errors: string[] = [], fields = contract.fields as Record<string, Rule>;
  for (const [name, rule] of Object.entries(fields)) {
    const v = r[name];
    if (v === undefined || v === null || v === "") { if (rule.required) errors.push(`${name}:required`); continue; }
    if (rule.type === "timestamp" ? !time(v) : typeof v !== "string") errors.push(`${name}:type_${rule.type}`);
  }
  for (const k of Object.keys(r).filter((k) => !(k in fields)).sort()) errors.push(`${k}:unknown`);
  for (const c of contract.comparisons) {
    const a = r[c.left], b = r[c.right];
    if (a === undefined || a === null || a === "" || b === undefined || b === null || b === "") continue;
    const x = time(a), y = time(b);
    if (!x || !y || x.zoned !== y.zoned) errors.push("comparison:invalid_timestamp");
    else if (x.ms < y.ms) errors.push(`${c.left}:before_${c.right}`);
  }
  return errors;
}

const SAY: Record<string, string> = { required: "is missing", type_string: "must be text", type_timestamp: "is not a valid date", unknown: "is not in the contract", before_created_date: "is earlier than created_date", not_object: "is not an object", invalid_timestamp: "can’t be compared because a date is invalid" };
export const explain = (e: string) => { const [f, code] = e.split(":"); return `${f === "comparison" ? "The date order" : f} ${SAY[code] ?? code}`; };

/* ledgerstream/core.py: OutboxSource and Projection */
export type Order = { order_id: string; amount_cents: number; status: "placed" | "paid" | "cancelled" };
export type Event = { sequence: number; key: string; version: number; op: "upsert" | "delete"; after: Order | null };
export type Entity = { version: number; deleted: boolean; payload: Order | null };
export type Ledger = { source: Record<string, Entity>; outbox: Event[]; sink: Record<string, Entity>; checkpoint: number };
export const emptyLedger: Ledger = { source: {}, outbox: [], sink: {}, checkpoint: 0 };

/** One transaction: the order and its event are saved together, or neither is. */
export function change(l: Ledger, key: string, after: Order | null, failAfterSource = false): Ledger {
  if (failAfterSource) return l;
  const version = (l.source[key]?.version ?? 0) + 1;
  return { ...l, source: { ...l.source, [key]: { version, deleted: !after, payload: after } }, outbox: [...l.outbox, { sequence: l.outbox.length + 1, key, version, op: after ? "upsert" : "delete", after }] };
}
/** Also one transaction. A crash part way through leaves the copy as it was. */
export function deliver(l: Ledger, from = l.checkpoint, failAfter?: number) {
  const events = l.outbox.filter((e) => e.sequence > from), sink = { ...l.sink };
  let { checkpoint } = l, applied = 0, replayed = 0;
  for (const [i, e] of events.entries()) {
    if (e.sequence <= checkpoint) replayed++;
    else {
      if (!sink[e.key] || e.version > sink[e.key].version) sink[e.key] = { version: e.version, deleted: e.op === "delete", payload: e.after };
      checkpoint = e.sequence; applied++;
    }
    if (failAfter === i + 1) return { ledger: l, applied: 0, replayed: 0, crashed: true };
  }
  return { ledger: { ...l, sink, checkpoint }, applied, replayed, crashed: false };
}

/* demandserve/model.py: feature_vector() and predict_matrix() */
const DAY = 864e5, avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export function predict(target: string, history: number[]) {
  const t = Date.parse(`${target}T00:00:00Z`), d = new Date(t), year = Date.UTC(d.getUTCFullYear(), 0, 1);
  const phase = (2 * Math.PI * ((t - year) / DAY)) / 365.25, weekday = (d.getUTCDay() + 6) % 7;
  const x = [history[13], history[7], history[0], avg(history.slice(7)), avg(history), Math.sin(phase), Math.cos(phase), (t - Date.UTC(2011, 0, 1)) / DAY / 365.25, ...[0, 1, 2, 3, 4, 5].map((i) => Number(weekday === i))];
  return Math.max(0, x.reduce((sum, v, i) => sum + ((v - model.means[i]) / model.scales[i]) * model.weights[i + 1], model.weights[0]));
}
// Every published test prediction must come out the same here.
export const days = evidence.days as [string, number, number][];
for (let i = 14; i < days.length; i++) {
  const got = predict(days[i][0], days.slice(i - 14, i).map((d) => d[1]));
  if (Math.abs(got - days[i][2]) > 0.01) throw new Error(`DemandServe check failed on ${days[i][0]}`);
}
