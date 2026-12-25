import type { ReactNode } from "react";
import { CodeBlock } from "@/components/affectui/code-block";
import { Footer, int, pct, repo } from "@/ui/kit";
import { Art } from "./Art";
import evidence from "./data/evidence.json";
import { ContractDemo, DemandDemo, LedgerDemo } from "./demos";
import { Hero } from "./Hero";
import { Landing } from "./Landing";
import { MorphNav } from "./MorphNav";
import { type System, type SystemId, system } from "./projects";
import { fade, useRoute } from "./route";

const REPO = "engineering-portfolio";
const BOROUGH: Record<string, string> = { BRONX: "Bronx", BROOKLYN: "Brooklyn", QUEENS: "Queens", MANHATTAN: "Manhattan", "STATEN ISLAND": "Staten Island", Unspecified: "Not given" };
const scores = evidence.demand.test;
const most = Math.max(...evidence.boroughs.map((b) => b[1] as number));

const BODY: Record<SystemId, () => ReactNode> = {
  civicflow: () => (
    <>
      <p className="mt-0 mb-7 max-w-[62ch]">Each dot is a real New York City service request that CivicFlow loaded.</p>
      <Hero />
      <div className="mt-16 grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
        <div className="grid content-start gap-5">
          <p className="m-0">CivicFlow stores each file untouched, checks every row, then updates only the rows that changed.</p>
          <p className="m-0">If more than 5% of a file is bad, it stops before touching the clean data.</p>
          <p className="m-0 text-(--soft)">Tested on the first {int(evidence.real.initial_load.source_rows)} requests from January 2025. That’s a sample, so the borough counts don’t describe the whole city.</p>
        </div>
        <div>
          <h3 className="m-0 mb-3 text-lg font-bold">Requests loaded by borough</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            {evidence.boroughs.map(([name, n]) => <li key={name} className="grid grid-cols-[7.5rem_1fr_3.5rem] items-center gap-3"><span>{BOROUGH[name as string]}</span><span className="h-6 bg-(--taxi)" style={{ width: `${((n as number) / most) * 100}%` }} /><span className="num text-right">{int(n as number)}</span></li>)}
          </ul>
        </div>
      </div>
    </>
  ),
  contractwatch: () => (
    <>
      <p className="mt-0 mb-7 max-w-[62ch]">A contract says what each field must be. Edit the rows and the check runs as you type, with the same contract the pipeline uses.</p>
      <ContractDemo />
    </>
  ),
  ledgerstream: () => (
    <>
      <p className="mt-0 mb-7 max-w-[62ch]">Place an order, then crash it at different moments and see if the two sides still match. The orders here are made up.</p>
      <LedgerDemo />
    </>
  ),
  awsflow: () => (
    <>
      <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
        <ol className="m-0 grid list-decimal gap-4 pl-5 marker:font-bold">
          <li><strong>A file lands in S3.</strong> EventBridge puts a message on a queue.</li>
          <li><strong>A Lambda worker checks each row</strong> and writes the good ones by date. After five failed tries, the message moves to a separate queue for review.</li>
          <li><strong>A completion marker is written last.</strong> Queries only read batches that have one.</li>
          <li><strong>Athena works out the date folders itself,</strong> so nothing has to scan for new ones.</li>
        </ol>
        <CodeBlock code={JSON.stringify(evidence.projection, null, 2)} language="json" filename="infra/awsflow/template.json" />
      </div>
      <p className="mt-7 mb-0 max-w-[62ch] text-(--soft)">Not deployed to AWS. It ran locally on the same New York sample, against a stand-in for S3, and accepted {int(evidence.aws.accepted)} rows.</p>
    </>
  ),
  demandserve: () => (
    <>
      <DemandDemo />
      <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0 overflow-x-auto">
        <p className="m-0"><strong>It’s close to a tie.</strong> The model avoids more of the big misses, so its RMSE is {pct(1 - scores.ridge.rmse / scores.yesterday.rmse)} lower. Its average miss is slightly worse than repeating yesterday’s count.</p>
        <table className="w-full border-collapse self-start text-left">
          <thead><tr className="border-b-2 border-(--ink)"><th className="py-2.5 pr-4">Method</th><th className="py-2.5 pr-4 text-right">Average miss</th><th className="py-2.5 text-right">RMSE</th></tr></thead>
          <tbody>{([["DemandServe model", scores.ridge], ["Same as yesterday", scores.yesterday], ["Same day last week", scores.same_weekday_last_week]] as const).map(([n, s]) => <tr key={n} className="border-b"><td className="py-2.5 pr-4">{n}</td><td className="py-2.5 pr-4 text-right">{int(s.mae)}</td><td className="py-2.5 text-right">{int(s.rmse)}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  ),
};

function Page({ s }: { s: System }) {
  return (
    <main>
      <div className="border-b">
        <div className="wrap grid grid-cols-1 items-end gap-x-14 gap-y-8 pt-4 pb-12 md:grid-cols-[1.5fr_1fr]">
          <div style={fade(`title-${s.id}`)}>
            <h1 id="title" tabIndex={-1} className="m-0 max-w-[16ch] text-[clamp(2.4rem,5.6vw,4.5rem)] leading-[0.98] font-extrabold tracking-[-0.04em]">{s.title}</h1>
            <p className="mt-5 mb-0 text-[1.1875rem]">{s.name}, written in Python. <a className="link" href={repo(REPO, `docs/${s.id}.md`)}>Read how it works</a> or <a className="link" href={repo(REPO, s.code)}>see the code</a>.</p>
          </div>
          <div className="tile-art w-full max-w-104 md:justify-self-end" style={{ viewTransitionName: "art" }}><Art id={s.id} /></div>
        </div>
      </div>
      <div className="wrap pt-14 pb-24" style={fade(`body-${s.id}`)}>
        <section className="grid grid-cols-1 gap-x-14 gap-y-9 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <h2 className="m-0 text-[1.625rem] leading-tight font-bold tracking-[-0.02em]">The problem</h2>
            <p className="mt-3 mb-0 max-w-[54ch] text-[1.25rem] leading-normal">{s.problem}</p>
          </div>
          <dl className="m-0 grid content-start gap-6">
            <div><dt className="font-bold">Who runs into it</dt><dd className="m-0 mt-1 max-w-[52ch] text-(--soft)">{s.who}</dd></div>
            <div><dt className="font-bold">Why this is useful</dt><dd className="m-0 mt-1 max-w-[52ch] text-(--soft)">{s.useful}</dd></div>
          </dl>
        </section>
        <section className="mt-16">
          <h2 className="mt-0 mb-4 text-[1.625rem] leading-tight font-bold tracking-[-0.02em]">{s.id === "awsflow" ? "How it works" : "Try it"}</h2>
          {BODY[s.id]()}
        </section>
      </div>
    </main>
  );
}

const Contact = () => (
  <section id="contact" className="bg-(--taxi) text-(--on-accent)">
      <div className="wrap grid grid-cols-1 gap-x-12 gap-y-8 py-16 sm:py-24 lg:grid-cols-[1.4fr_1fr]">
        <h2 className="m-0 max-w-[14ch] text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.98] font-extrabold tracking-[-0.04em]">Hiring a data engineer for 2027?</h2>
        <div className="self-end">
          <p className="mt-0 max-w-[44ch] text-[1.1875rem]">I graduated from Penn State in December 2026 and can start full-time in January 2027. I’m in State College, Pennsylvania, and open to moving or remote work.</p>
          <div className="mt-6 flex flex-wrap gap-3"><a className="btn border-(--on-accent)! bg-(--on-accent)! text-(--taxi)! no-underline" href="mailto:kartikeyarana2004@gmail.com">Email me</a><a className="btn border-(--on-accent)! bg-transparent! text-(--on-accent)! no-underline" href="https://linkedin.com/in/kartikeyarana2004">View LinkedIn</a></div>
        </div>
      </div>
    </section>
);

export default function App() {
  const { page, active } = useRoute();
  return (
    <div id="top">
      <header>
        <div className="wrap flex flex-wrap items-center justify-between gap-x-8 py-5">
          <a href="#/" className="inline-flex min-h-11 items-center font-bold no-underline">Kartikeya Rana</a>
          <nav aria-label="Site" className="flex gap-6">
            {page && <a className="link inline-flex min-h-11 items-center" href="#/">All projects</a>}
            <a className={`link min-h-11 items-center ${page ? "hidden sm:inline-flex" : "inline-flex"}`} href="https://github.com/Kartikeya-Rana-2004">GitHub</a>
            <a className="link inline-flex min-h-11 items-center" href="mailto:kartikeyarana2004@gmail.com">Email</a>
          </nav>
        </div>
      </header>
      {page ? <Page key={page} s={system(page)!} /> : <Landing active={active} />}
      <Contact />
      <div className={`[&>footer]:mt-0 [&>footer]:border-0 ${page ? "pb-20" : ""}`}><Footer>Numbers for the five Python projects come from <a className="link" href={`https://github.com/Kartikeya-Rana-2004/${REPO}/tree/main/evidence`}>saved test results</a>.</Footer></div>
      {page && <MorphNav page={page} />}
    </div>
  );
}
