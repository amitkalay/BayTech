import { localCities, type Region } from "./job-rules";
import type { Job } from "./jobs";

export type JobOffice = {
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  source: string;
  checkedAt: string;
};

type DirectoryOffice = JobOffice & {
  /** City the employer writes in its postings, when the office is in a neighboring city. */
  listedAs?: string;
  /** Building code the employer attaches to its postings, e.g. "US-MTV-EMF680". */
  code?: string;
};

const checkedAt = "2026-12-25";
const office = (address: string, city: string, latitude: number, longitude: number, source: string, extra?: Pick<DirectoryOffice, "listedAs" | "code">): DirectoryOffice =>
  ({ address, city, latitude, longitude, source, checkedAt, ...extra });

// Job boards publish a city, not a street address. These offices come from the
// linked company page, regulatory filing, or lease report, and each point was
// geocoded with OpenStreetMap and checked against the US Census geocoder.
// Keyed by the employer's own job board. The first office in a city is its default.
const directory: Record<string, DirectoryOffice[]> = {
  "greenhouse:affirm": [office("221 Main Street, San Francisco, CA 94105", "San Francisco", 37.790372, -122.392186, "https://www.sec.gov/Archives/edgar/data/0001820953/000162828026059279/afrm-20260630.htm")],
  "greenhouse:airbnb": [office("888 Brannan Street, San Francisco, CA 94103", "San Francisco", 37.771957, -122.405448, "https://www.sec.gov/Archives/edgar/data/1559720/0001559720-26-000004-index.html")],
  "greenhouse:anthropic": [office("500 Howard Street, San Francisco, CA 94105", "San Francisco", 37.788511, -122.396738, "https://www.costar.com/article/390354131/how-anthropic-is-growing-its-office-empire-in-downtown-san-francisco")],
  "greenhouse:asana": [office("633 Folsom Street, San Francisco, CA 94107", "San Francisco", 37.784538, -122.397219, "https://investors.asana.com/static-files/4cb87330-5971-4cab-a100-3d2d3da9594d")],
  "greenhouse:brex": [office("270 Brannan Street, San Francisco, CA 94107", "San Francisco", 37.782498, -122.391551, "https://www.mfamerica.com/press/brex-bets-big-on-soma-grabs-all-of-270-brannan")],
  "greenhouse:chime": [office("101 California Street, San Francisco, CA 94111", "San Francisco", 37.792905, -122.398113, "https://www.sec.gov/Archives/edgar/data/1795586/000179558626000013/chym-20251231.htm")],
  "greenhouse:coinbase": [office("1090 Dr. Maya Angelou Lane, San Francisco, CA 94158", "San Francisco", 37.77555, -122.38925, "https://therealdeal.com/san-francisco/2025/05/28/coinbase-leases-150000-square-feet-in-san-francisco")],
  "greenhouse:datadog": [office("50 Fremont Street, San Francisco, CA 94105", "San Francisco", 37.790511, -122.397243, "https://www.builtinsf.com/company/datadog/offices")],
  "greenhouse:discord": [office("444 De Haro Street, San Francisco, CA 94107", "San Francisco", 37.764159, -122.402012, "https://www.mass.gov/doc/2026-183-discord-inc/download")],
  "greenhouse:figma": [office("760 Market Street, San Francisco, CA 94102", "San Francisco", 37.786667, -122.405035, "https://s206.q4cdn.com/973901332/files/content_files/Q3-26-Figma-10-Q.pdf")],
  "greenhouse:gusto": [office("525 20th Street, San Francisco, CA 94107", "San Francisco", 37.760571, -122.385576, "https://www.builtinsf.com/job/workplace-experience-program-manager/9583196")],
  "greenhouse:mongodb": [
    office("88 Kearny Street, San Francisco, CA 94108", "San Francisco", 37.788736, -122.403472, "https://mongodb.com/company/office-locations"),
  ],
  "greenhouse:pinterest": [
    office("651 Brannan Street, San Francisco, CA 94107", "San Francisco", 37.775708, -122.399696, "https://www.sec.gov/Archives/edgar/data/1506293/0001506293-26-000021-index.html"),
    office("395 Page Mill Road, Palo Alto, CA 94306", "Palo Alto", 37.425307, -122.139506, "https://therealdeal.com/san-francisco/2026/03/25/pinterest-commits-to-office-expansion-in-silicon-valley/"),
  ],
  "greenhouse:reddit": [office("303 2nd Street, San Francisco, CA 94107", "San Francisco", 37.784789, -122.395484, "https://www.sec.gov/Archives/edgar/data/1713445/0001713445-26-000022-index.html")],
  "greenhouse:robinhood": [office("85 Willow Road, Menlo Park, CA 94025", "Menlo Park", 37.452507, -122.167157, "https://robinhood.com/us/en/careers/blog/a-look-inside-robinhoods-menlo-park-office/")],
  "greenhouse:scaleai": [office("650 Townsend Street, San Francisco, CA 94103", "San Francisco", 37.770807, -122.403355, "https://scale.com/legal/privacy")],
  "greenhouse:stripe": [office("354 Oyster Point Boulevard, South San Francisco, CA 94080", "South San Francisco", 37.662547, -122.385873, "https://stripe.com/de-dk/spc/licenses", { listedAs: "San Francisco" })],
  "greenhouse:twitch": [office("350 Bush Street, San Francisco, CA 94104", "San Francisco", 37.791345, -122.403298, "https://www.tweaktown.com/news/95537/amazon-lays-off-500-twitch-employees-subleases-san-francisco-office/index.html")],
  "greenhouse:waymo": [
    office("555 Market Street, San Francisco, CA 94105", "San Francisco", 37.790003, -122.399926, "https://therealdeal.com/sanfrancisco/2023/04/05/waymo-signs-direct-lease-for-78k-sf-in-downtown-sf", { code: "US-SFO-MKT555" }),
    office("680 East Middlefield Road, Mountain View, CA 94043", "Mountain View", 37.393509, -122.051153, "https://therealdeal.com/sanfrancisco/2022/04/28/waymo-grows-mountain-view-hq-on-170k-sf-office-sublease", { code: "US-MTV-EMF680" }),
    office("690 East Middlefield Road, Mountain View, CA 94043", "Mountain View", 37.393428, -122.051093, "https://therealdeal.com/sanfrancisco/2022/04/28/waymo-grows-mountain-view-hq-on-170k-sf-office-sublease", { code: "US-MTV-EMF690" }),
  ],
  "ashby:modal": [office("55 New Montgomery Street, San Francisco, CA 94105", "San Francisco", 37.788215, -122.400928, "https://modal.com/company")],
  "ashby:perplexity": [office("181 Fremont Street, San Francisco, CA 94105", "San Francisco", 37.78944, -122.395306, "https://news.theregistrysf.com/perplexity-ai-completes-81000-sqft-sublease-at-181-fremont-street-taking-over-former-meta-offices-in-san-francisco/")],
};

/** Building codes in the employer's own office labels, such as "Mountain View (US-MTV-EMF680)". */
export function officeCodes(names: (string | undefined)[]) {
  return names.flatMap((name) => name?.match(/\((US-[A-Z]{3}-[A-Z0-9]+)\)/)?.[1] ?? []);
}

/** Offices where this job can be based, one entry per building. Empty when no address is known. */
export function jobOffices(job: Pick<Job, "sourceId" | "city" | "location" | "officeCodes" | "research">, region: Region): JobOffice[] {
  const { address, point, addressSource, reviewedAt } = job.research ?? {};
  if (address && point && addressSource && reviewedAt) {
    // An address researched for this exact posting beats the company's usual office.
    return [{ address, city: job.city, latitude: point[0], longitude: point[1], source: addressSource, checkedAt: reviewedAt }];
  }
  const board = job.sourceId?.split(":").slice(0, 2).join(":");
  const known = board && Object.hasOwn(directory, board) ? directory[board] : [];
  const cities = new Set([job.city, ...localCities(job.location, region).map(({ name }) => name)]);
  return [...cities].flatMap((city) => {
    const local = known.filter((entry) => (entry.listedAs ?? entry.city) === city);
    // Codes look like US-MTV-EMF680: the first two parts identify the city.
    const area = local[0]?.code?.slice(0, 7);
    const posted = area ? (job.officeCodes ?? []).filter((code) => code.startsWith(area)) : [];
    // A posting that names a building we have no address for stays at city level.
    return posted.length ? local.filter(({ code }) => code && posted.includes(code)) : local.slice(0, 1);
  }).map(({ address, city, latitude, longitude, source, checkedAt }) => ({ address, city, latitude, longitude, source, checkedAt }));
}
