import { unstable_cache } from "next/cache";
import compensationCatalog from "../data/published-compensation.json";
import { ashbyCompensation, equityDisclosure, preferEquityRange, type EquityDisclosure } from "./compensation";
import { sponsorshipFromDescription, type PayRange, type Sponsorship } from "./job-view";
import { isExplicitlyRemote, localCity, roleCategory, workModeFor, type Region, type RoleCategory } from "./job-rules";
import { jobOffices, officeCodes, type JobOffice } from "./office-directory";
import { getResearchSnapshot, mergeResearch, postingKey, type JobResearch } from "./research-feed";

export type ATS = "greenhouse" | "ashby" | "lever";

export type Company = {
  name: string;
  ats: ATS;
  board: string;
  /** Show the description, skills and sponsorship from the board feed on cards. Equity is read either way. */
  includeContent?: boolean;
};

export type Job = {
  id: string;
  sourceId?: string;
  source: "employer" | "snapshot";
  checkedAt?: string;
  research?: JobResearch;
  title: string;
  company: string;
  location: string;
  city: string;
  region: Region;
  latitude: number;
  longitude: number;
  /** Street addresses where the job can be based. Without one, the coordinates are the city center. */
  offices?: JobOffice[];
  /** Building codes the employer attached to the posting. */
  officeCodes?: string[];
  workMode: "Bay Area office" | "Portland office" | "Remote option listed";
  category: RoleCategory;
  department?: string;
  postedAt?: string;
  applyUrl: string;
  description?: string;
  descriptionSource?: string;
  employerExcerpt?: string;
  postedWorkplace?: string;
  pay?: { ranges: PayRange[]; statement?: string; source: string; observedAt: string };
  sponsorship?: Sponsorship;
  equity?: EquityDisclosure;
};

export type JobsResponse = {
  jobs: Job[];
  refreshedAt: string;
  sources: { total: number; healthy: number };
  research?: { reviewedAt: string; enriched: number; added: number };
};

// Public career board identifiers. Add companies here as coverage expands.
export const companies: Company[] = [
  { name: "Stripe", ats: "greenhouse", board: "stripe" },
  { name: "Anthropic", ats: "greenhouse", board: "anthropic" },
  { name: "Figma", ats: "greenhouse", board: "figma" },
  { name: "Robinhood", ats: "greenhouse", board: "robinhood" },
  { name: "Datadog", ats: "greenhouse", board: "datadog" },
  { name: "Cloudflare", ats: "greenhouse", board: "cloudflare" },
  { name: "Coinbase", ats: "greenhouse", board: "coinbase" },
  { name: "Asana", ats: "greenhouse", board: "asana" },
  { name: "Brex", ats: "greenhouse", board: "brex" },
  { name: "Scale AI", ats: "greenhouse", board: "scaleai" },
  { name: "Instacart", ats: "greenhouse", board: "instacart" },
  { name: "Pinterest", ats: "greenhouse", board: "pinterest" },
  { name: "Airbnb", ats: "greenhouse", board: "airbnb" },
  { name: "Reddit", ats: "greenhouse", board: "reddit" },
  { name: "Block", ats: "greenhouse", board: "block" },
  { name: "Waymo", ats: "greenhouse", board: "waymo" },
  { name: "Gusto", ats: "greenhouse", board: "gusto" },
  { name: "Discord", ats: "greenhouse", board: "discord" },
  { name: "Dropbox", ats: "greenhouse", board: "dropbox" },
  { name: "Affirm", ats: "greenhouse", board: "affirm", includeContent: true },
  { name: "Chime", ats: "greenhouse", board: "chime" },
  { name: "Twitch", ats: "greenhouse", board: "twitch" },
  { name: "Attentive", ats: "greenhouse", board: "attentive" },
  { name: "MongoDB", ats: "greenhouse", board: "mongodb" },
  { name: "Perplexity", ats: "ashby", board: "perplexity" },
  { name: "Cursor", ats: "ashby", board: "cursor" },
  { name: "Linear", ats: "ashby", board: "linear" },
  { name: "Runway", ats: "ashby", board: "runway" },
  { name: "Modal", ats: "ashby", board: "modal" },
  { name: "Poolside", ats: "ashby", board: "poolside" },
  { name: "ElevenLabs", ats: "ashby", board: "elevenlabs" },
];

const portlandCompanies: Company[] = [
  { name: "Agility Robotics", ats: "greenhouse", board: "agilityrobotics" },
  { name: "Mercury", ats: "greenhouse", board: "mercury" },
  { name: "Panthalassa", ats: "greenhouse", board: "panthalassa" },
  { name: "Schrödinger", ats: "greenhouse", board: "schrdinger" },
  { name: "ZoomInfo", ats: "greenhouse", board: "zoominfo" },
  { name: "DAT Freight & Analytics", ats: "greenhouse", board: "datsolutions" },
  { name: "C1", ats: "ashby", board: "c1" },
];

function cleanText(value?: string) {
  return (value ?? "").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"').replace(/\s+/g, " ").trim();
}

function makeJob(
  company: Company,
  input: {
    id?: string | number;
    sourceId?: string;
    title?: string;
    location?: string;
    workplaceType?: string;
    isRemote?: boolean;
    url?: string;
    department?: string;
    postedAt?: string;
    description?: string;
    equityText?: string;
    compensation?: unknown;
    officeNames?: (string | undefined)[];
  },
  region: Region,
): Job | null {
  const title = cleanText(input.title);
  const location = cleanText(input.location);
  const city = localCity(location, region);
  const department = cleanText(input.department);
  const category = roleCategory(title, department);
  if (!city || !category || !input.url) return null;
  const remote = isExplicitlyRemote(input.workplaceType, input.isRemote, location, title);
  const description = cleanText(input.description);
  const codes = officeCodes(input.officeNames ?? []);
  const compensation = ashbyCompensation(input.compensation, input.url, new Date().toISOString());
  return {
    id: `${company.board}-${input.id ?? title}`,
    sourceId: postingKey(company.ats, company.board, input.sourceId ?? input.id),
    source: "employer",
    title,
    company: company.name,
    location,
    city: city.name,
    region: city.region,
    latitude: city.latitude,
    longitude: city.longitude,
    officeCodes: codes.length ? codes : undefined,
    workMode: workModeFor(city.region, remote),
    category,
    department: department || undefined,
    postedAt: input.postedAt,
    applyUrl: input.url,
    description: description.slice(0, 360) || undefined,
    descriptionSource: description ? input.url : undefined,
    employerExcerpt: description ? description.slice(0, 900) : undefined,
    postedWorkplace: cleanText(input.workplaceType) || undefined,
    sponsorship: sponsorshipFromDescription(description),
    pay: compensation.pay,
    equity: preferEquityRange(compensation.equity, equityDisclosure(description || cleanText(input.equityText), input.url)),
  };
}

async function fetchJson(url: string, includeContent = false) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "BayTechJobMap/1.0 (+https://github.com/amitkalay/BayTech)" },
    ...(includeContent ? { cache: "no-store" as const } : { next: { revalidate: 21_600 } }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Feed responded ${response.status}`);
  return response.json();
}

async function fetchCompany(company: Company, region: Region, includeContent = false): Promise<Job[]> {
    if (company.ats === "greenhouse") {
      const url = `https://boards-api.greenhouse.io/v1/boards/${company.board}/jobs`;
      const data = await fetchJson(includeContent ? `${url}?content=true` : url, includeContent);
      if (!Array.isArray(data.jobs)) throw new Error("Invalid employer feed");
      return data.jobs.map((job: Record<string, unknown>) => {
        const location = (job.location as { name?: string } | undefined)?.name ?? "";
        const departments = (job.departments as { name?: string }[] | undefined)?.map((item) => item.name).join(", ");
        return makeJob(company, {
          id: job.id as string | number,
          title: job.title as string,
          location,
          url: job.absolute_url as string,
          department: departments,
          postedAt: (job.first_published ?? job.updated_at) as string | undefined,
          description: company.includeContent ? job.content as string : undefined,
          equityText: job.content as string,
          officeNames: (job.offices as { name?: string }[] | undefined)?.map((item) => item.name),
        }, region);
      }).filter((job: Job | null): job is Job => Boolean(job));
    }
    if (company.ats === "ashby") {
      const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${company.board}?includeCompensation=true`);
      if (!Array.isArray(data.jobs)) throw new Error("Invalid employer feed");
      return data.jobs.map((job: Record<string, unknown>) => makeJob(company, {
        id: job.id as string | undefined,
        sourceId: ashbyId(job.jobUrl ?? job.applyUrl),
        title: job.title as string,
        location: [job.location, ...(Array.isArray(job.secondaryLocations) ? job.secondaryLocations.map((entry) => typeof entry === "string" ? entry : entry?.location) : [])].filter(Boolean).join("; "),
        workplaceType: job.workplaceType as string | undefined,
        isRemote: job.isRemote as boolean | undefined,
        url: (job.jobUrl ?? job.applyUrl) as string,
        department: (job.department ?? job.team) as string | undefined,
        postedAt: job.publishedAt as string | undefined,
        description: (job.descriptionPlain ?? job.descriptionHtml ?? job.description) as string | undefined,
        compensation: job.compensation,
      }, region)).filter((job: Job | null): job is Job => Boolean(job));
    }
    const data = await fetchJson(`https://api.lever.co/v0/postings/${company.board}?mode=json`);
    if (!Array.isArray(data)) throw new Error("Invalid employer feed");
    return data.map((job: Record<string, unknown>) => {
      const categories = job.categories as Record<string, string> | undefined;
      return makeJob(company, {
        id: job.id as string,
        title: job.text as string,
        location: (job.location as string) ?? categories?.location,
        workplaceType: job.workplaceType as string | undefined,
        url: (job.hostedUrl ?? job.applyUrl) as string,
        department: categories?.team ?? categories?.department,
        postedAt: typeof job.createdAt === "number" ? new Date(job.createdAt).toISOString() : undefined,
        description: job.descriptionPlain as string | undefined,
      }, region);
    }).filter((job: Job | null): job is Job => Boolean(job));
}

// Raw Greenhouse feeds with descriptions exceed Next's fetch cache limit, so
// cache the projected jobs: in the shared data cache when Next is running (the
// pay sync script calls this outside Next), and briefly in memory so requests on
// one instance share a download.
const FEED_SECONDS = 21_600;
const MEMORY_MS = 5 * 60_000;
const detailedBoards = new Map<string, { expiresAt: number; jobs: Promise<Job[]> }>();

function detailedJobs(company: Company, region: Region): Promise<Job[]> {
  if (!process.env.NEXT_RUNTIME) return fetchCompany(company, region, true);
  return unstable_cache(() => fetchCompany(company, region, true), ["detailed-board-v3", region, company.board], { revalidate: FEED_SECONDS })();
}

function companyJobs(company: Company, region: Region): Promise<Job[]> {
  if (company.ats !== "greenhouse") return fetchCompany(company, region);
  const cacheKey = `${region}:${company.board}`;
  const cached = detailedBoards.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.jobs;
  // If the detailed feed fails, keep the listings up without equity.
  const jobs = detailedJobs(company, region).catch(() => fetchCompany(company, region));
  jobs.catch(() => detailedBoards.delete(cacheKey));
  detailedBoards.set(cacheKey, { expiresAt: Date.now() + MEMORY_MS, jobs });
  return jobs;
}

function ashbyId(value: unknown) {
  if (typeof value !== "string") return undefined;
  return value.match(/\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(?:\/application)?\/?(?:[?#]|$)/i)?.[1];
}

export async function getJobs(region: Region = "bay"): Promise<JobsResponse> {
  const boards = region === "portland" ? [...companies, ...portlandCompanies] : companies;
  const [results, snapshot] = await Promise.all([
    Promise.all(boards.map(async (company) => {
      try {
        return { jobs: await companyJobs(company, region), healthy: true, company };
      } catch {
        return { jobs: [], healthy: false, company };
      }
    })),
    getResearchSnapshot(region),
  ]);
  const healthy = results.filter((result) => result.healthy);
  const healthyBoards = new Set(healthy.map(({ company }) => `${company.ats}:${company.board.toLowerCase()}`));
  const published = compensationCatalog as {
    observedAt?: string;
    roles?: Record<string, Pick<Job, "pay" | "equity">>;
    withdrawn?: Record<string, { observedAt: string }>;
  };
  const now = Date.now();
  const observed = Date.parse(published.observedAt ?? "");
  const recent = observed <= now && now - observed < 3 * 86_400_000;
  const disclosures = recent ? published.roles : undefined;
  const withdrawn = recent ? published.withdrawn : undefined;
  const jobs = results.flatMap((result) => result.jobs.map((job) => {
    const disclosure = job.sourceId ? disclosures?.[job.sourceId] : undefined;
    return disclosure ? { ...job, pay: job.pay ?? disclosure.pay, equity: preferEquityRange(job.equity, disclosure.equity) } : job;
  }));
  const merged = mergeResearch(jobs, healthyBoards, snapshot, now, region, withdrawn);
  if (disclosures) {
    merged.jobs = merged.jobs.map((job) => {
      const disclosure = job.source === "snapshot" && job.sourceId ? disclosures[job.sourceId] : undefined;
      return disclosure ? { ...job, pay: disclosure.pay ?? job.pay, equity: preferEquityRange(disclosure.equity, job.equity) } : job;
    });
  }
  merged.jobs = merged.jobs.map((job) => {
    const offices = jobOffices(job, region);
    return offices.length ? { ...job, offices, latitude: offices[0].latitude, longitude: offices[0].longitude } : job;
  });
  merged.jobs.sort((a, b) => (Date.parse(b.postedAt ?? b.checkedAt ?? "") || 0) - (Date.parse(a.postedAt ?? a.checkedAt ?? "") || 0));
  return {
    ...merged,
    refreshedAt: new Date().toISOString(),
    sources: { total: boards.length, healthy: healthy.length },
  };
}
