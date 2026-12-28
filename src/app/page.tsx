import Link from "next/link";
import RailwayStage from "@/components/RailwayStage";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SouthWestMap from "@/components/SouthWestMap";

const JOURNAL = [
  ["April 2026", "Project kicks off", "The decision has been made: a brand new 00 gauge model railway at Mum's house. The plan is to blend real railway locations with fictional adaptations, all skewed to fit the available baseboard."],
  ["April 2026", "Planning the layout", "After measuring up the available space, the baseboard dimensions are set. A peninsula and fold-under layout gives the most room for scenery while keeping it practical. The track plan is taking shape as an oval main line with a station, a fiddle yard and working sidings."],
  ["April 2026", "Structures and scenery", "3D models of structures are well underway in Fusion 360. The resin printer will make miniature people, starting with family members, then the passengers, the village and the landscape around the railway."],
];

const NEXT = [
  ["Track laying", "Once the baseboard is ready and the plan is final: Peco Streamline track, wiring for DCC, and careful ballasting."],
  ["Fusion 360 renders", "Pictures of the structures as they are drawn, before they are printed."],
  ["A walk-through scan", "When the layout is built, a photogrammetry scan will turn it into a 3D scene you can explore in the browser."],
];

const BENCH = [
  ["Fusion 360", "Structures, vehicles and small parts are drawn here first."],
  ["RailwayController", "Runs points, signals and routes from the Mac."],
  ["Swiftly S/B", "Track layouts, scenery and operations are planned here."],
  ["Resin printer", "Makes the people. Family first."],
  ["Track", "Peco Streamline 00, code 100."],
  ["Baseboard", "MDF on a timber frame, to a peninsula and fold-under design."],
  ["Control", "DCC, with a computer interface."],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <div className="hero">
          <div className="hero-text wrap">
            <h1>Ben&apos;s Model Railway</h1>
            <p>Real railways of Cornwall and Devon, squeezed onto a baseboard in 00 gauge. Drive this one while the real one gets built.</p>
          </div>
          <RailwayStage />
        </div>

        <section id="plan" className="wrap split">
          <div>
            <h2>The plan</h2>
            <p className="lead">An oval main line with a station, a fiddle yard and working sidings, on a peninsula and fold-under baseboard.</p>
            <p>Places from the real lines will be mixed with invented ones. The railway above is an imagined version, with a harbour, a granite viaduct and an old engine house. It is not the final track plan.</p>
          </div>
          <dl className="facts tall">
            <div><dt>Gauge</dt><dd>00, 16.5 mm between the rails</dd></div>
            <div><dt>Scale</dt><dd>4 mm to the foot, about 1:76</dd></div>
            <div><dt>Control</dt><dd>DCC, so each loco is driven on its own</dd></div>
            <div><dt>Setting</dt><dd>Cornwall and Devon</dd></div>
          </dl>
        </section>

        <section id="journal" className="wrap">
          <h2>Build journal</h2>
          <ol className="journal">
            {JOURNAL.map(([date, title, body]) => <li key={title}><time>{date}</time><div><h3>{title}</h3><p>{body}</p></div></li>)}
          </ol>
          <h3 className="next-title">Still to come</h3>
          <ul className="next">{NEXT.map(([title, body]) => <li key={title}><h4>{title}</h4><p>{body}</p></li>)}</ul>
        </section>

        <section id="workbench" className="wrap split">
          <div>
            <h2>On the workbench</h2>
            <p className="lead">What the railway is being designed, printed and run with.</p>
          </div>
          <dl className="facts tall">{BENCH.map(([name, use]) => <div key={name}><dt>{name}</dt><dd>{use}</dd></div>)}</dl>
        </section>

        <section className="coast">
          <div className="wrap">
            <div className="coast-text">
              <h2>The real thing</h2>
              <p className="lead">Nine lines, from Brunel&apos;s bridge over the Tamar to the beach at Penzance.</p>
              <Link className="button" href="/real-railways">Explore the real railways</Link>
            </div>
            <SouthWestMap active="cornish-main" />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
