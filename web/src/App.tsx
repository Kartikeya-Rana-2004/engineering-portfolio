import type { ReactNode } from "react";
import { CodeBlock } from "@/components/affectui/code-block";
import { Footer, int, pct, repo, SITES } from "@/ui/kit";
import evidence from "./data/evidence.json";
import { ContractDemo, DemandDemo, LedgerDemo } from "./demos";
import { Hero } from "./Hero";
import forecast from "./shots/forecast.webp";
import housing from "./shots/housing.webp";
import sales from "./shots/sales.webp";
import truecost from "./shots/truecost.webp";

const REPO = "engineering-portfolio";
const BOROUGH: Record<string, string> = { BRONX: "Bronx", BROOKLYN: "Brooklyn", QUEENS: "Queens", MANHATTAN: "Manhattan", "STATEN ISLAND": "Staten Island", Unspecified: "Not given" };
const scores = evidence.demand.test;

function Project({ id, name, title, children, docs, code }: { id: string; name: string; title: string; children: ReactNode; docs: string; code: string }) {
  return (
    <section id={id} className="wrap scroll-mt-6 border-t border-(--ink) pt-8 mt-24">
      <div className="mb-9 grid grid-cols-1 gap-x-12 gap-y-3 lg:grid-cols-[1.2fr_1fr]">
        <h2 className="m-0 max-w-[20ch] text-[clamp(1.9rem,4vw,3rem)] leading-[1.05] font-extrabold tracking-[-0.03em]">{title}</h2>
        <p className="m-0 self-end">{name} in Python. <a className="link" href={repo(REPO, docs)}>Read how it works</a> or <a className="link" href={repo(REPO, code)}>see the code</a>.</p>
      </div>
      {children}
    </section>
  );
}

const WORK = [
  { href: SITES.truecost, img: truecost, name: "TrueCost", text: "Sets an AI agent’s token budget before it runs. My Penn State capstone, where I led the project." },
  { href: SITES.housing, img: housing, name: "California house prices", text: "Click a map to estimate 1990 house values with a model that runs in your browser." },
  { href: SITES.sales, img: sales, name: "AdventureWorks sales", text: "A sales dashboard with the Azure, PySpark and dbt code behind it." },
  { href: SITES.forecast, img: forecast, name: "Forecasting a random walk", text: "Twenty ARIMA models, tested fairly against doing almost nothing." },
];

export default function App() {
  const most = Math.max(...evidence.boroughs.map((b) => b[1] as number));
  return (
    <div id="top">
      <div className="bg-(--taxi)">
        <header className="wrap flex flex-wrap items-center justify-between gap-x-8 py-5">
          <a href="#top" className="font-bold no-underline">Kartikeya Rana</a>
          <nav aria-label="Site" className="flex gap-6"><a className="link inline-flex min-h-11 items-center" href="#work">More work</a><a className="link inline-flex min-h-11 items-center" href="https://github.com/Kartikeya-Rana-2004">GitHub</a><a className="link inline-flex min-h-11 items-center" href="#contact">Contact</a></nav>
        </header>
        <div className="wrap pt-6 pb-12">
          <h1 className="m-0 max-w-[15ch] text-[clamp(2.7rem,8vw,6.25rem)] leading-[0.95] font-extrabold tracking-[-0.045em]">I build data pipelines that survive bad data</h1>
          <p className="mt-6 mb-10 max-w-[50ch] text-[1.1875rem]">I’m a data engineer finishing Applied Data Science at Penn State. Each dot below is a real New York City service request my pipeline loaded.</p>
          <Hero />
        </div>
      </div>

      <main>
        <Project id="civicflow" name="CivicFlow" title="Load the same file twice and nothing breaks" docs="docs/civicflow.md" code="civicflow/pipeline.py">
          <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
            <div className="grid content-start gap-5">
              <p className="m-0">City records arrive late, repeat and get corrected. CivicFlow stores each file untouched, checks every row, then updates only the rows that changed.</p>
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
        </Project>

        <Project id="contractwatch" name="ContractWatch" title="Catch a broken file before it spreads" docs="docs/contractwatch.md" code="contractwatch/core.py">
          <p className="mt-0 mb-7 max-w-[62ch]">A contract says what each field must be. Edit the rows and the check runs as you type, with the same contract the pipeline uses.</p>
          <ContractDemo />
        </Project>

        <Project id="ledgerstream" name="LedgerStream" title="Crash it halfway and the totals still match" docs="docs/ledgerstream.md" code="ledgerstream/core.py">
          <p className="mt-0 mb-7 max-w-[62ch]">Two systems drift apart when one saves and the other misses the message. Here each order is saved together with its event, so neither can exist alone. Try to break it.</p>
          <LedgerDemo />
        </Project>

        <Project id="awsflow" name="AWSFlow" title="Readers never see a half-written batch" docs="docs/awsflow.md" code="awsflow/worker.py">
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
        </Project>

        <Project id="demandserve" name="DemandServe" title="A forecast that has to beat “same as yesterday”" docs="docs/demandserve.md" code="demandserve/model.py">
          <DemandDemo />
          <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0 overflow-x-auto">
            <p className="m-0"><strong>It’s close to a tie.</strong> The model avoids more of the big misses, so its RMSE is {pct(1 - scores.ridge.rmse / scores.yesterday.rmse)} lower. Its average miss is slightly worse than repeating yesterday’s count.</p>
            <table className="w-full border-collapse self-start text-left">
              <thead><tr className="border-b-2 border-(--ink)"><th className="py-2.5 pr-4">Method</th><th className="py-2.5 pr-4 text-right">Average miss</th><th className="py-2.5 text-right">RMSE</th></tr></thead>
              <tbody>{([["DemandServe model", scores.ridge], ["Same as yesterday", scores.yesterday], ["Same day last week", scores.same_weekday_last_week]] as const).map(([n, s]) => <tr key={n} className="border-b"><td className="py-2.5 pr-4">{n}</td><td className="py-2.5 pr-4 text-right">{int(s.mae)}</td><td className="py-2.5 text-right">{int(s.rmse)}</td></tr>)}</tbody>
            </table>
          </div>
        </Project>

        <section id="work" className="wrap mt-24 scroll-mt-6 border-t border-(--ink) pt-8">
          <h2 className="m-0 text-[clamp(1.9rem,4vw,3rem)] leading-[1.05] font-extrabold tracking-[-0.03em]">More work you can try</h2>
          <div className="mt-9 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2">
            {WORK.map((w) => (
              <a key={w.name} href={w.href} className="group block no-underline">
                <span className="block overflow-hidden rounded-lg border"><img src={w.img} alt="" width={1200} height={750} loading="lazy" className="block h-auto w-full transition-transform duration-500 ease-out group-hover:scale-[1.02]" /></span>
                <h3 className="m-0 mt-4 text-xl font-bold underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">{w.name}</h3>
                <p className="m-0 max-w-[48ch] text-(--soft)">{w.text}</p>
              </a>
            ))}
          </div>
        </section>

        <section id="contact" className="mt-24 bg-(--ink) text-white">
          <div className="wrap grid grid-cols-1 gap-x-12 gap-y-8 py-16 sm:py-24 lg:grid-cols-[1.4fr_1fr]">
            <h2 className="m-0 max-w-[14ch] text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.98] font-extrabold tracking-[-0.04em]">Hiring a data engineer for 2027?</h2>
            <div className="self-end">
              <p className="mt-0 max-w-[44ch] text-[1.1875rem]">I graduate in December 2026 and can start full-time in January. I’m in State College, Pennsylvania, and open to moving or remote work.</p>
              <div className="mt-6 flex flex-wrap gap-3"><a className="btn border-(--taxi)! bg-(--taxi)! text-(--ink)! no-underline" href="mailto:kartikeyarana2004@gmail.com">Email me</a><a className="btn border-white/40! bg-transparent! text-white! no-underline" href="https://linkedin.com/in/kartikeyarana2004">View LinkedIn</a></div>
            </div>
          </div>
        </section>
      </main>
      <div className="[&>footer]:mt-0 [&>footer]:border-0"><Footer>Every number on this page comes from <a className="link" href={`https://github.com/Kartikeya-Rana-2004/${REPO}/tree/main/evidence`}>saved test results</a>.</Footer></div>
    </div>
  );
}
