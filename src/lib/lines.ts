// Lines shown on the Real Railways page. Dates checked in December 2026 against the pages in `source`.

export interface Stop { name: string; at: [lat: number, lon: number]; closed?: boolean; label?: "n" | "s" | "e" | "w" | "bay" | "nw" }
export interface Line {
  id: string;
  name: string;
  route: string;
  status: "Open" | "Heritage" | "Closed";
  opened: string;
  length: string;
  intro: string;
  events: [year: string, text: string][];
  stops: Stop[];
  source: string;
}

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;
const plymouth: [number, number] = [50.378, -4.143];

export const LINES: Line[] = [
  {
    id: "cornish-main", name: "Cornish Main Line", route: "Plymouth to Penzance", status: "Open", opened: "1852 and 1859", length: "79½ miles",
    intro: "The spine of the county, and the main inspiration for the layout. It leaves Devon over Brunel's Royal Albert Bridge, crosses valley after valley on tall granite viaducts, and ends beside the beach at Penzance. Every branch on this page joins it.",
    events: [
      ["1837", "The Hayle Railway opens to carry copper and tin ore. Part of its route, around Camborne and Redruth, was later taken into the main line."],
      ["1852", "The West Cornwall Railway takes over the Hayle Railway and opens from Penzance as far as Truro."],
      ["1859", "The Royal Albert Bridge opens at Saltash on 2 May. Public trains run between Plymouth and Truro two days later."],
      ["1867", "Passenger trains run through between Plymouth and Penzance at last, once broad gauge rails reach the far west."],
      ["1888", "Angarrack viaduct is rebuilt in stone, with eleven granite arches in place of Brunel's timber."],
    ],
    stops: [
      { name: "Plymouth", at: plymouth, label: "e" }, { name: "Saltash", at: [50.407, -4.209] }, { name: "St Germans", at: [50.394, -4.308] },
      { name: "Menheniot", at: [50.426, -4.409] }, { name: "Liskeard", at: [50.447, -4.4675], label: "n" }, { name: "Bodmin Parkway", at: [50.4458, -4.6629] },
      { name: "Lostwithiel", at: [50.407, -4.6658] }, { name: "Par", at: [50.355, -4.7045], label: "e" }, { name: "St Austell", at: [50.3395, -4.7895], label: "bay" },
      { name: "Truro", at: [50.2638, -5.0648], label: "e" }, { name: "Redruth", at: [50.233, -5.226] }, { name: "Camborne", at: [50.2105, -5.2975] },
      { name: "Hayle", at: [50.1855, -5.42] }, { name: "St Erth", at: [50.1705, -5.444] }, { name: "Penzance", at: [50.1215, -5.5325], label: "bay" },
    ],
    source: wiki("Cornish_Main_Line"),
  },
  {
    id: "tamar-valley", name: "Tamar Valley Line", route: "Plymouth to Gunnislake", status: "Open", opened: "1890 and 1908", length: "14 miles",
    intro: "Trains climb up the Devon bank of the Tamar, change direction at Bere Alston, then cross into Cornwall high above the river at Calstock.",
    events: [
      ["1890", "The Plymouth, Devonport and South Western Junction Railway opens its line through Bere Alston on 2 June."],
      ["1908", "The branch over Calstock viaduct opens on 2 March."],
      ["1960s", "The Beeching report lists the line for closure. It is kept open because the roads in the valley are so poor."],
    ],
    stops: [{ name: "Plymouth", at: plymouth }, { name: "Keyham", at: [50.39, -4.18] }, { name: "Bere Ferrers", at: [50.4515, -4.181] }, { name: "Bere Alston", at: [50.4855, -4.2005], label: "e" }, { name: "Calstock", at: [50.498, -4.209] }, { name: "Gunnislake", at: [50.516, -4.2195], label: "n" }],
    source: wiki("Tamar_Valley_Line"),
  },
  {
    id: "looe-valley", name: "Looe Valley Line", route: "Liskeard to Looe", status: "Open", opened: "1860", length: "8¾ miles",
    intro: "The branch drops from Liskeard under the main line viaduct, reverses at Coombe Junction, then follows the East Looe River to the sea. The guard still changes the points by hand at the junction.",
    events: [
      ["1860", "Opens on 27 December to carry goods between Moorswater and the quay at Looe."],
      ["1879", "Passenger trains begin on 11 September."],
      ["1901", "A steep, curving link finally joins the branch to the main line at Liskeard."],
      ["1966", "Reprieved from closure under the Beeching cuts."],
    ],
    stops: [{ name: "Liskeard", at: [50.447, -4.4675] }, { name: "Causeland", at: [50.405, -4.467] }, { name: "Looe", at: [50.3595, -4.456], label: "s" }],
    source: wiki("Looe_Valley_Line"),
  },
  {
    id: "bodmin", name: "Bodmin Railway", route: "Bodmin Parkway to Boscarne Junction", status: "Heritage", opened: "1887 and 1888", length: "6 miles",
    intro: "Steam trains climb as steeply as 1 in 37 from the main line up to Bodmin General, then reverse and drop towards the Camel valley, where they meet the route of one of Cornwall's oldest railways.",
    events: [
      ["1834", "The Bodmin and Wadebridge Railway opens in the valley below the town."],
      ["1887", "The Great Western reaches Bodmin from the main line, and carries on to Boscarne Junction a year later."],
      ["1990", "Volunteers bring trains back between Bodmin General and Bodmin Parkway, and on to Boscarne Junction in 1996."],
    ],
    stops: [{ name: "Bodmin Parkway", at: [50.4458, -4.6629] }, { name: "Bodmin General", at: [50.4665, -4.715], label: "nw" }, { name: "Boscarne Junction", at: [50.474, -4.76] }],
    source: wiki("Bodmin_and_Wenford_Railway"),
  },
  {
    id: "newquay", name: "Atlantic Coast Line", route: "Par to Newquay", status: "Open", opened: "1849 to 1876", length: "20¾ miles",
    intro: "From coast to coast across the clay country. The line climbs through the Luxulyan valley, below the Treffry viaduct, and crosses Goss Moor on its way to the surf at Newquay.",
    events: [
      ["1849", "Joseph Treffry's tramway opens from Newquay harbour, worked without locomotives."],
      ["1874", "The Cornwall Minerals Railway rebuilds and joins the tramways into a through route."],
      ["1876", "Passenger trains begin on 20 June."],
      ["2026", "A new passing loop on Goss Moor allows an hourly service between Par and Newquay."],
    ],
    stops: [{ name: "Par", at: [50.355, -4.7045] }, { name: "Luxulyan", at: [50.39, -4.747] }, { name: "Bugle", at: [50.4, -4.792] }, { name: "Roche", at: [50.4185, -4.83] }, { name: "St Columb Road", at: [50.3985, -4.9408] }, { name: "Quintrell Downs", at: [50.404, -5.0275] }, { name: "Newquay", at: [50.415, -5.0755], label: "n" }],
    source: wiki("Atlantic_Coast_Line_(Cornwall)"),
  },
  {
    id: "maritime", name: "Maritime Line", route: "Truro to Falmouth Docks", status: "Open", opened: "1863", length: "11¾ miles",
    intro: "Built as the main line to a great packet port and left as a branch. The first viaducts here were Brunel's timber fans on stone piers, and some of the old piers still stand beside their replacements.",
    events: [
      ["1863", "Opens on 24 August, four years after the main line reached Truro."],
      ["1934", "Collegewood, 954 feet long, is the last of the timber viaducts to be replaced in stone."],
      ["2009", "A passing loop at Penryn doubles the number of trains the branch can carry."],
    ],
    stops: [{ name: "Truro", at: [50.2638, -5.0648] }, { name: "Perranwell", at: [50.2165, -5.1117] }, { name: "Penryn", at: [50.1707, -5.1115] }, { name: "Falmouth Docks", at: [50.1507, -5.056], label: "e" }],
    source: wiki("Maritime_Line"),
  },
  {
    id: "perranporth", name: "Perranporth line", route: "Chacewater to Newquay", status: "Closed", opened: "1903 and 1905", length: "About 18 miles",
    intro: "A late arrival along the north coast, with small halts for beaches and mining villages. One stretch near Newlyn East still has trains, on the 15 inch gauge Lappa Valley Railway.",
    events: [
      ["1903", "Opens to Perranporth on 6 July."],
      ["1905", "Reaches Newquay in January. Six halts open that August, Mithian among them."],
      ["1963", "Passenger trains stop on 4 February."],
    ],
    stops: [{ name: "Chacewater", at: [50.2585, -5.165], closed: true }, { name: "St Agnes", at: [50.305, -5.193], closed: true }, { name: "Perranporth", at: [50.343, -5.151], closed: true, label: "w" }, { name: "Shepherds", at: [50.362, -5.06], closed: true }, { name: "Newquay", at: [50.415, -5.0755] }],
    source: wiki("Truro_and_Newquay_Railway"),
  },
  {
    id: "helston", name: "Helston branch", route: "Gwinear Road to Helston", status: "Heritage", opened: "1887", length: "About 8½ miles",
    intro: "Broccoli, rabbits and flowers went up this branch, and holidaymakers for the Lizard came down it. Volunteers have relaid part of it and call it the most southerly heritage railway in Britain.",
    events: [
      ["1887", "The first train runs on 9 May."],
      ["1962", "Passenger trains stop in November. Goods follow in October 1964."],
      ["2002", "The Helston Railway Preservation Society is formed."],
      ["2011", "Passenger trains return in December. They now run between Prospidnick and Truthall Halt."],
    ],
    stops: [{ name: "Gwinear Road", at: [50.198, -5.345], closed: true }, { name: "Praze", at: [50.17, -5.325], closed: true }, { name: "Nancegollan", at: [50.14, -5.305], closed: true }, { name: "Truthall Halt", at: [50.1235, -5.287] }, { name: "Helston", at: [50.1085, -5.27], closed: true, label: "s" }],
    source: wiki("Helston_Railway"),
  },
  {
    id: "st-ives-bay", name: "St Ives Bay Line", route: "St Erth to St Ives", status: "Open", opened: "1877", length: "4¼ miles",
    intro: "Four miles beside the Hayle estuary and along the cliffs above Carbis Bay, on many lists of the prettiest railway journeys in England.",
    events: [
      ["1877", "Opens on 1 June, laid to Brunel's 7 foot broad gauge."],
      ["1892", "Converted to standard gauge along with the rest of the Great Western in May."],
      ["1960s", "Listed for closure, then reprieved by the transport minister, Barbara Castle."],
    ],
    stops: [{ name: "St Erth", at: [50.1705, -5.444] }, { name: "Lelant", at: [50.184, -5.437] }, { name: "Carbis Bay", at: [50.197, -5.4635] }, { name: "St Ives", at: [50.209, -5.478], label: "n" }],
    source: wiki("St_Ives_Bay_Line"),
  },
];
