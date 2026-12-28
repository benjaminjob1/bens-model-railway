import Link from "next/link";
import RailwayStage from "@/components/RailwayStage";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SouthWestMap from "@/components/SouthWestMap";

const JOURNAL = [
  ["December 2026", "Into the loft", "The railway now has a home: the boards round the loft hatch. The space, the track and the trains have been measured up, and three track plans drawn to fit. The one at the top of this page is plan C."],
  ["April 2026", "Project kicks off", "The decision has been made: a brand new 00 gauge model railway at Mum's house. The plan is to blend real railway locations with fictional adaptations, all skewed to fit the available baseboard."],
  ["April 2026", "Planning the layout", "After measuring up the available space, the baseboard dimensions are set. A peninsula and fold-under layout gives the most room for scenery while keeping it practical. The track plan is taking shape as an oval main line with a station, a fiddle yard and working sidings."],
  ["April 2026", "Structures and scenery", "3D models of structures are well underway in Fusion 360. The resin printer will make miniature people, starting with family members, then the passengers, the village and the landscape around the railway."],
];

const NEXT = [
  ["Track laying", "Once the plan is final: laying the Hornby and Peco track, wiring for DCC, and careful ballasting."],
  ["Fusion 360 renders", "Pictures of the structures as they are drawn, before they are printed."],
  ["A walk-through scan", "When the layout is built, a photogrammetry scan will turn it into a 3D scene you can explore in the browser."],
];

const BENCH = [
  ["Fusion 360", "Structures, vehicles and small parts are drawn here first."],
  ["RailwayController", "Runs points, signals and routes from the Mac."],
  ["Swiftly S/B", "Track layouts, scenery and operations are planned here."],
  ["Resin printer", "Makes the people. Family first."],
  ["Track", "Mostly Hornby set track that is already here, with Peco Streamline code 100 where a spot needs it."],
  ["Baseboard", "A ring of boards on timber legs, already built round the loft hatch."],
  ["Control", "DCC, with a computer interface."],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <div className="hero">
          <div className="hero-text wrap">
            <h1>Drive the loft railway</h1>
            <p>A 00 gauge layout inspired by Cornwall and Devon. Take the controls here while the real one gets built.</p>
          </div>
          <RailwayStage />
        </div>

        <section id="plan" className="wrap split">
          <div>
            <h2>The plan</h2>
            <p className="lead">One circuit round the loft hatch, with a station, a long passing loop and two sidings.</p>
            <p>The baseboards are already up. They make a ring about 2.2 by 1.9 metres, with the hatch in the middle to drive from and the roof sloping down on both sides. This is plan C, one of three track plans, and nothing is final yet.</p>
          </div>
          <dl className="facts tall">
            <div><dt>Gauge</dt><dd>00, 16.5 mm between the rails</dd></div>
            <div><dt>Scale</dt><dd>4 mm to the foot, about 1:76</dd></div>
            <div><dt>Control</dt><dd>DCC, so each loco is driven on its own</dd></div>
            <div><dt>Curves</dt><dd>505 mm on the main line, 438 mm on the loop</dd></div>
            <div><dt>Longest train</dt><dd>About 1.4 m, and it fits in the loop</dd></div>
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
