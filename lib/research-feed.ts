import { equityDisclosure, preferEquityRange } from "./compensation";
import { createHash } from "node:crypto";
import { isExplicitlyRemote, localCity, roleCategory, workModeFor, type Region } from "./job-rules";
import type { Job, JobsResponse } from "./jobs";

const SNAPSHOT_URL = "https://tech-job-hunt.ryankuck.chatgpt.site/research-snapshot/";
const CACHE_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;

export type JobResearch = {
  reviewedAt: string;
  address?: string;
  addressSource?: string;
  point?: [latitude: number, longitude: number];
  responsibility?: string;
  listingSource?: string;
  prep?: string;
  interview?: { scope: "role" | "company" | "application"; summary: string; source: string; rounds?: number; ai?: string };
  signals?: { topic: string; detail: string; source: string; scope: "role" | "company" }[];
};

type JsonRecord = Record<string, unknown>;
type Snapshot = { reviewedAt: string; expiresAt: number; jobs: Map<string, Job> };

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function string(value: unknown, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) || undefined : undefined;
}

function https(value: unknown) {
  if (typeof value !== "string" || value.length > 2000) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}

export function postingKey(provider: string, board: string, id: unknown) {
  if (provider !== "greenhouse" && provider !== "ashby" && provider !== "lever") return undefined;
  if (typeof id !== "string" && typeof id !== "number") return undefined;
  if (!/^[a-z0-9_-]+$/i.test(board) || !/^[a-z0-9_-]+$/i.test(String(id))) return undefined;
  return `${provider}:${board.toLowerCase()}:${String(id).toLowerCase()}`;
}

function date(value: unknown) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : undefined;
}

function annualPay(value: unknown): Job["pay"] {
  const details = record(value);
  const source = https(details?.source);
  const observedAt = date(details?.observedAt);
  if (!source || !observedAt || !Array.isArray(details?.pay)) return;
  const ranges = details.pay.flatMap((item) => {
    const range = record(item);
    if (!range || range.currency !== "USD" || range.unit !== "year") return [];
    const { min, max } = range;
    if (typeof min !== "number" || typeof max !== "number" || !Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) return [];
    return [{ min, max, label: string(range.label, 120) }];
  });
  if (ranges.length) return { ranges, source, observedAt };
}

function officePoint(value: unknown, city: NonNullable<ReturnType<typeof localCity>>): JobResearch["point"] {
  const result = record(value);
  const coords = result?.coordinates;
  const name = string(result?.city);
  if (name?.toLowerCase() !== city.name.toLowerCase() || !Array.isArray(coords) || coords.length !== 2) return;
  const [lon, lat] = coords;
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
  if (Math.hypot(lat - city.latitude, lon - city.longitude) > 0.18) return;
  return [lat, lon];
}

function researchFor(
  role: JsonRecord | undefined,
  company: JsonRecord | undefined,
  guides: JsonRecord,
  geocodes: JsonRecord,
  reviewedAt: string,
  id: string,
  city: NonNullable<ReturnType<typeof localCity>>,
  officeCount: number,
): JobResearch | undefined {
  const location = record(role?.location);
  const worksite = (Array.isArray(role?.worksites) ? role.worksites : []).map(record).find((site) =>
    site?.region === city.region && site.city === city.name && string(site.address) && https(site.addressSource ?? site.source));
  const singleOfficeLocation = officeCount === 1 && location?.precision === "street" ? location : undefined;
  const addressRecord = worksite ?? singleOfficeLocation;
  const addressSource = https(addressRecord?.addressSource ?? addressRecord?.source);
  const candidateAddress = addressSource ? string(addressRecord?.address) : undefined;
  const point = candidateAddress ? officePoint(geocodes[candidateAddress], city) : undefined;
  const address = candidateAddress && (worksite || localCity(candidateAddress)?.name === city.name || point) ? candidateAddress : undefined;

  const listing = record(role?.listingScope);
  const listingSource = https(listing?.source);
  const responsibility = listingSource ? string(listing?.responsibilityExample) : undefined;
  const prep = string(role?.prep);
  const guideKey = string(company?.interviewGuide);
  const interview = [record(role?.interview), guideKey ? record(guides[guideKey]) : undefined].flatMap((guide) => {
    const scope = guide?.scope;
    const summary = string(guide?.summary);
    const source = https(guide?.source);
    if (!guide || !summary || !source || (scope !== "role" && scope !== "company" && scope !== "application")) return [];
    const rounds = typeof guide.rounds === "number" && Number.isInteger(guide.rounds) && guide.rounds > 0 ? guide.rounds : undefined;
    return [{ scope, summary, source, rounds, ai: string(guide.ai) } satisfies NonNullable<JobResearch["interview"]>];
  })[0];
  const signals: NonNullable<JobResearch["signals"]> = (Array.isArray(company?.signals) ? company.signals : []).flatMap<NonNullable<JobResearch["signals"]>[number]>((raw) => {
    const signal = record(raw);
    const topic = string(signal?.topic, 100);
    const detail = string(signal?.detail);
    const source = https(signal?.source);
    if (!topic || !detail || !source) return [];
    const tags = Array.isArray(signal?.tags) ? signal.tags : [];
    if (!tags.some((tag) => ["management", "engineering-ai", "code-review", "incident-response", "documentation"].includes(tag))) return [];
    if (signal?.roleId === id) return [{ topic, detail, source, scope: "role" as const }];
    if (!signal?.roleId && signal?.scope === "company") return [{ topic, detail, source, scope: "company" as const }];
    return [];
  });
  signals.sort((a, b) => Number(b.scope === "role") - Number(a.scope === "role"));
  const distinctSignals = [...new Map(signals.map((signal) => [`${signal.scope}:${signal.topic}:${signal.source}`, signal])).values()];
  if (!address && !responsibility && !prep && !interview && !signals.length) return;
  return { reviewedAt, address, addressSource: address ? addressSource : undefined, point, responsibility, listingSource, prep, interview, signals: distinctSignals.slice(0, 3) };
}

export function projectSnapshot(openingData: unknown, researchData: unknown, worksiteData: unknown, region: Region = "bay"): Snapshot {
  const openings = record(openingData);
  const research = record(researchData);
  const roles = record(research?.roles);
  const companies = record(research?.companies) ?? {};
  const guides = record(research?.interviewGuides) ?? {};
  const geocodes = record(record(worksiteData)?.points) ?? {};
  const reviewedAt = date(research?.reviewedAt);
  const auditedAt = date(openings?.checkedAt);
  const expiry = date(openings?.expiresAt);
  if (openings?.schemaVersion !== 2 || !Array.isArray(openings.items) || !roles || !reviewedAt || !auditedAt || !expiry ||
      Date.parse(expiry) <= Date.parse(auditedAt) || Date.parse(expiry) - Date.parse(auditedAt) > 7 * 86_400_000) {
    throw new Error("Unsupported research snapshot");
  }
  const jobs = new Map<string, Job>();
  for (const raw of openings.items) {
    const item = record(raw);
    const id = string(item?.id);
    const [provider, board, jobId, extra] = id?.split(":") ?? [];
    const title = string(item?.title);
    const company = string(item?.company, 160);
    const location = string(item?.location);
    const applyUrl = https(item?.applyUrl);
    const city = location && localCity(location, region);
    const offices = Array.isArray(item?.offices) ? item.offices.map(record) : [];
    if (!id || extra !== undefined || id !== postingKey(provider, board, jobId) || !title || !company || !location ||
        !applyUrl || !city || !offices.some((office) => office?.region === city.region && office.city === city.name) ||
        !string(item?.applicationEvidence)) continue;

    const role = record(roles[id]);
    const facts = record(role?.postingFacts);
    const department = string(facts?.team) ?? string(facts?.department);
    const category = roleCategory(title, department);
    if (!category) continue;
    const remote = isExplicitlyRemote(string(facts?.workplace), false, location, title);
    if (!remote && item?.remoteListed !== false) continue;
    const employer = record(companies[company.toLowerCase().replace(/[^a-z0-9]/g, "")]);
    const detail = researchFor(role, employer, guides, geocodes, reviewedAt, id, city, offices.length);
    const brief = record(role?.brief);
    const descriptionSource = https(brief?.source) ?? detail?.listingSource;
    const responsibilities = brief && Array.isArray(brief.responsibilities)
      ? brief.responsibilities.slice(0, 2).map((item) => string(item)).filter(Boolean).join(" ")
      : undefined;
    const description = descriptionSource ? responsibilities || detail?.responsibility : undefined;
    const pay = annualPay(role?.listingDetails);
    const equity = pay?.ranges.map((range) => range.label && equityDisclosure(range.label, pay.source)).find(Boolean) || undefined;
    jobs.set(id, {
      id,
      sourceId: id,
      source: "snapshot",
      checkedAt: auditedAt,
      title,
      company,
      location,
      city: city.name,
      region: city.region,
      latitude: detail?.point?.[0] ?? city.latitude,
      longitude: detail?.point?.[1] ?? city.longitude,
      workMode: workModeFor(city.region, remote),
      category,
      department,
      applyUrl,
      description,
      descriptionSource: description ? descriptionSource : undefined,
      pay,
      equity,
      research: detail,
    });
  }
  return { reviewedAt, expiresAt: Date.parse(expiry), jobs };
}

export function mergeResearch(live: Job[], healthyBoards: Set<string>, snapshot: Snapshot | null, now: number, region: Region = "bay", withdrawn?: Record<string, { observedAt: string }>): Pick<JobsResponse, "jobs" | "research"> {
  const jobs = new Map<string, Job>();
  let enriched = 0;
  let added = 0;
  for (const job of live) {
    if (job.region !== region) continue;
    const key = job.sourceId ?? job.id;
    if (jobs.has(key)) continue;
    const match = snapshot?.jobs.get(key);
    const localMatch = match?.city === job.city ? match : undefined;
    const research = localMatch?.research;
    const currentMatch = snapshot && now < snapshot.expiresAt ? localMatch : undefined;
    if (research) enriched++;
    jobs.set(key, research || currentMatch ? {
      ...job,
      latitude: research?.point?.[0] ?? job.latitude,
      longitude: research?.point?.[1] ?? job.longitude,
      description: job.description ?? currentMatch?.description,
      descriptionSource: job.descriptionSource ?? currentMatch?.descriptionSource,
      pay: job.pay ?? currentMatch?.pay,
      equity: preferEquityRange(job.equity, currentMatch?.equity),
      research,
    } : job);
  }

  if (snapshot && now < snapshot.expiresAt) {
    for (const [id, job] of snapshot.jobs) {
      if (job.region !== region || jobs.has(id) || healthyBoards.has(id.slice(0, id.lastIndexOf(":")))) continue;
      const withdrawal = withdrawn?.[id];
      if (withdrawal && Date.parse(withdrawal.observedAt) >= Date.parse(job.checkedAt ?? "")) continue;
      jobs.set(id, job);
      added++;
    }
  }

  return {
    jobs: [...jobs.values()],
    research: snapshot ? { reviewedAt: snapshot.reviewedAt, enriched, added } : undefined,
  };
}

async function download(path: string) {
  const response = await fetch(new URL(path, SNAPSHOT_URL), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Research feed responded ${response.status}`);
  return response.text();
}

async function loadSnapshot() {
  const [coverageBody, openingsBody, researchBody, worksitesBody] = await Promise.all([
    download("coverage.json"),
    download("openings.json"),
    download("research.json"),
    download("worksites.json"),
  ]);
  const coverage = JSON.parse(coverageBody);
  const research = JSON.parse(researchBody);
  if (createHash("sha256").update(openingsBody).digest("hex") !== coverage?.catalogHash ||
      research?.reviewedAt !== coverage?.researchReviewedAt) throw new Error("Research snapshot release mismatch");
  const openings = JSON.parse(openingsBody);
  const worksites = JSON.parse(worksitesBody);
  return {
    bay: projectSnapshot(openings, research, worksites, "bay"),
    portland: projectSnapshot(openings, research, worksites, "portland"),
  };
}

// Cache only the projected rows. Concurrent requests share a refresh per server instance.
let cached: { nextRefreshAt: number; snapshot: Record<Region, Snapshot> } | undefined;
let pending: Promise<Record<Region, Snapshot> | null> | undefined;
let retryAt = 0;

async function getResearchSnapshots() {
  const now = Date.now();
  if (cached && cached.nextRefreshAt > now) return cached.snapshot;
  if (pending) return pending;
  if (now < retryAt) return cached?.snapshot ?? null;

  pending = loadSnapshot().then((snapshot) => {
    cached = { nextRefreshAt: Date.now() + CACHE_MS, snapshot };
    return snapshot;
  }).catch((error: unknown) => {
    console.warn("BayTech research snapshot unavailable", error instanceof Error ? error.message : String(error));
    retryAt = Date.now() + RETRY_MS;
    return cached?.snapshot ?? null;
  }).finally(() => { pending = undefined; });
  return pending;
}

export async function getResearchSnapshot(region: Region) {
  return (await getResearchSnapshots())?.[region] ?? null;
}
