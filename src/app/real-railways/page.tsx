import type { Metadata } from "next";
import LineGuide from "@/components/LineGuide";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Real railways of Cornwall and Devon | Ben's Model Railway",
  description: "The main line, branches and heritage railways that inspire Ben's model railway, on a map.",
};

export default function RealRailways() {
  return (
    <>
      <SiteHeader />
      <main>
        <header className="page-head wrap">
          <h1>Real railways of Cornwall and Devon</h1>
          <p>The layout borrows from all of these lines, bent and shortened to fit a baseboard. Pick one on the map, or read down the line from Plymouth.</p>
        </header>
        <LineGuide />
      </main>
      <SiteFooter />
    </>
  );
}
