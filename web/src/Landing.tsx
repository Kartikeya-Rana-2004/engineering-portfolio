import { Art } from "./Art";
import { fade } from "./route";
import { LIVE, SYSTEMS, type SystemId } from "./projects";

export function Landing({ active }: { active: SystemId | null }) {
  return (
    <main>
      <div className="pb-6">
        <div className="wrap pt-3">
          <div className="grid items-end gap-x-12 gap-y-5 lg:grid-cols-[1.9fr_1fr]" style={fade("title-home")}>
          <h1 className="m-0 max-w-[17ch] text-[clamp(2.6rem,6.2vw,4.75rem)] leading-[0.96] font-extrabold tracking-[-0.045em]">I build data pipelines that survive bad data</h1>
          <p className="m-0 max-w-[44ch] text-pretty text-[1.1875rem]">I’m a data engineer with a degree in Applied Data Science from Penn State. Pick a project to try it.</p>
          </div>
          <ul aria-label="Projects" style={fade("body-home")} className="m-0 mt-8 grid list-none grid-cols-2 gap-3 p-0 sm:gap-4 lg:grid-cols-4">
            {SYSTEMS.map((s, i) => (
              <li key={s.id} className={i === 0 ? "col-span-2 lg:row-span-2" : ""}>
                <a id={`tile-${s.id}`} href={`#/${s.id}`} className="tile">
                  <span className="tile-art" style={{ viewTransitionName: active === s.id ? "art" : undefined }}><Art id={s.id} /></span>
                  <span className="block px-3 pt-1 pb-4 sm:px-5 sm:pb-5">
                    <strong className={`block tracking-[-0.02em] ${i === 0 ? "text-[1.75rem] leading-tight" : "text-[1.0625rem] sm:text-xl"}`}>{s.name}</strong>
                    <span className="block leading-snug text-(--soft)">{s.line}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <section id="why" style={fade("why-home")} className="wrap scroll-mt-6 pt-16">
        <h2 className="m-0 text-[clamp(1.9rem,4vw,3rem)] leading-[1.05] font-extrabold tracking-[-0.03em]">What these five projects solve</h2>
        <p className="mt-4 mb-0 max-w-[62ch] text-[1.1875rem]">When data goes wrong, a dashboard can still load and look fine while its numbers are wrong. Each project deals with one cause. Here’s the question a team might ask, and what’s behind it.</p>
        <ul className="m-0 mt-9 list-none p-0">
          {SYSTEMS.map((s) => (
            <li key={s.id} className="grid grid-cols-1 gap-x-12 gap-y-2 border-t py-6 md:grid-cols-[1fr_1.35fr]">
              <h3 className="m-0 max-w-[24ch] text-[1.375rem] leading-tight font-bold tracking-[-0.015em]">{s.ask}</h3>
              <p className="m-0 max-w-[62ch] text-(--soft)">{s.answer} <a className="link whitespace-nowrap text-(--ink)" href={`#/${s.id}`}>See {s.name}</a></p>
            </li>
          ))}
        </ul>
      </section>
      <section id="work" style={fade("more-home")} className="wrap scroll-mt-6 pt-16 pb-24">
        <h2 className="m-0 text-[clamp(1.9rem,4vw,3rem)] leading-[1.05] font-extrabold tracking-[-0.03em]">Projects with their own site</h2>
        <div className="mt-9 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2">
          {LIVE.map((w) => (
            <a key={w.name} href={w.href} className="group block no-underline">
              <span className="block overflow-hidden rounded-lg border"><img src={w.img} alt="" width={1200} height={750} loading="lazy" className="block h-auto w-full transition-transform duration-500 ease-out group-hover:scale-[1.02]" /></span>
              <h3 className="m-0 mt-4 text-xl font-bold underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">{w.name}</h3>
              <p className="mt-1 mb-0 max-w-[52ch]">{w.problem}</p>
              <p className="mt-2 mb-0 max-w-[52ch] text-(--soft)">{w.line}</p>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
