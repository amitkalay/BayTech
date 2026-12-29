import type { Job } from "./jobs";
import { isEngineeringCategory, type EngineeringCategory, type Region } from "./job-rules";

export const DEFAULT_WEEKLY_LIMIT = 5;
export const MAX_WEEKLY_LIMIT = 10;

export type CandidateProfile = {
  id: string;
  email: string;
  full_name?: string | null;
  linkedin_url?: string | null;
  resume_path?: string | null;
  resume_filename?: string | null;
  auto_apply_enabled: boolean;
  weekly_limit: number;
  region: Region;
  /** "all" means every engineering category. Candidates opted in before other roles were listed. */
  role_category: "all" | EngineeringCategory;
  keywords: string[];
  min_salary?: number | null;
  needs_sponsorship: boolean;
  include_remote: boolean;
};

export type ApplicationStatus = "ready" | "submitted" | "skipped";

export type ApplicationRecord = {
  id: string;
  job_key: string;
  role_fingerprint: string;
  company: string;
  title: string;
  city?: string | null;
  apply_url: string;
  score: number;
  status: ApplicationStatus;
  week_start: string;
  created_at: string;
};

export type ProfileUpdate = Partial<Omit<CandidateProfile, "id" | "email">>;

const linkedInPattern = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/[^/?#\s]+\/?$/i;

export function normalizeLinkedIn(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new Error("LinkedIn profile must be a link.");
  let url = value.trim();
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = url.replace(/^http:\/\//i, "https://").replace(/[?#].*$/, "");
  if (!linkedInPattern.test(url)) throw new Error("Enter a LinkedIn profile link like https://www.linkedin.com/in/your-name.");
  return url;
}

export function clampWeeklyLimit(value: unknown) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return DEFAULT_WEEKLY_LIMIT;
  return Math.min(MAX_WEEKLY_LIMIT, Math.max(1, number));
}

/** Validates the editable profile fields sent by the account page. Throws with a user-facing message. */
export function parseProfileUpdate(body: Record<string, unknown>): ProfileUpdate {
  const update: ProfileUpdate = {};
  const linkedin = normalizeLinkedIn(body.linkedin_url);
  if (linkedin !== undefined) update.linkedin_url = linkedin;
  if (body.full_name !== undefined) update.full_name = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 120) || null : null;
  if (body.auto_apply_enabled !== undefined) update.auto_apply_enabled = body.auto_apply_enabled === true;
  if (body.weekly_limit !== undefined) {
    const limit = Number(body.weekly_limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_WEEKLY_LIMIT) throw new Error(`Weekly applications must be between 1 and ${MAX_WEEKLY_LIMIT}.`);
    update.weekly_limit = limit;
  }
  if (body.region !== undefined) update.region = body.region === "portland" ? "portland" : "bay";
  if (body.role_category !== undefined) {
    update.role_category = isEngineeringCategory(body.role_category) ? body.role_category : "all";
  }
  if (body.keywords !== undefined) {
    const raw = Array.isArray(body.keywords) ? body.keywords : typeof body.keywords === "string" ? body.keywords.split(",") : [];
    const seen = new Set<string>();
    update.keywords = raw.map((item) => String(item).trim().slice(0, 40)).filter((item) => {
      if (!item || seen.has(item.toLowerCase())) return false;
      seen.add(item.toLowerCase());
      return true;
    }).slice(0, 20);
  }
  if (body.min_salary !== undefined) {
    const salary = body.min_salary === null || body.min_salary === "" ? null : Number(body.min_salary);
    if (salary !== null && (!Number.isFinite(salary) || salary < 0 || salary > 2_000_000)) throw new Error("Enter a minimum salary in US dollars.");
    update.min_salary = salary === null ? null : Math.round(salary);
  }
  if (body.needs_sponsorship !== undefined) update.needs_sponsorship = body.needs_sponsorship === true;
  if (body.include_remote !== undefined) update.include_remote = body.include_remote === true;
  return update;
}

export function jobKey(job: Job) {
  return job.sourceId ?? job.id;
}

/** Identifies a role across reposts: same company, title and city. */
export function roleFingerprint(job: Pick<Job, "company" | "title" | "city">) {
  const clean = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
  return `${clean(job.company)}|${clean(job.title)}|${clean(job.city)}`;
}

/** Monday (UTC) of the week containing `date`, as YYYY-MM-DD. */
export function weekStart(date = new Date()) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

function annualUsdRanges(job: Job) {
  return (job.pay?.ranges ?? []).filter((range) => (range.currency ?? "USD") === "USD" && (range.unit ?? "year") === "year");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keywordPattern(keyword: string) {
  return new RegExp(`(?:^|[^a-z0-9+#])${escapeRegExp(keyword.toLowerCase())}(?![a-z0-9+#])`, "i");
}

/** Returns a match score, or null when the role does not fit the candidate's hard requirements. */
export function scoreJob(job: Job, profile: CandidateProfile, now = Date.now()): number | null {
  if (job.region !== profile.region) return null;
  if (!isEngineeringCategory(job.category)) return null;
  if (profile.role_category !== "all" && job.category !== profile.role_category) return null;
  if (job.workMode === "Remote option listed" && !profile.include_remote) return null;
  if (profile.needs_sponsorship && job.sponsorship?.status === "unavailable") return null;
  const ranges = annualUsdRanges(job);
  if (profile.min_salary && ranges.length > 0 && ranges.some((range) => range.max < profile.min_salary!)) return null;

  let score = 0;
  const title = `${job.title} ${job.department ?? ""}`;
  const details = `${job.employerExcerpt ?? ""} ${job.description ?? ""} ${job.research?.responsibility ?? ""}`;
  for (const keyword of profile.keywords) {
    const pattern = keywordPattern(keyword);
    if (pattern.test(title)) score += 3;
    else if (pattern.test(details)) score += 1;
  }
  if (profile.keywords.length > 0 && score === 0) return null;
  if (profile.min_salary && ranges.length > 0) score += 1;
  if (profile.needs_sponsorship && job.sponsorship?.status === "available") score += 2;
  const posted = Date.parse(job.postedAt ?? job.checkedAt ?? "");
  if (Number.isFinite(posted)) {
    const days = Math.max(0, (now - posted) / 86_400_000);
    score += Math.max(0, 2 - days / 7);
  }
  if (job.source === "employer") score += 0.5;
  return Math.round(score * 100) / 100;
}

/**
 * Picks the candidate's top roles for this week, skipping anything they were
 * already queued for (by posting id or by repost of the same role).
 */
export function selectWeeklyPicks(
  jobs: Job[],
  profile: CandidateProfile,
  history: Pick<ApplicationRecord, "job_key" | "role_fingerprint" | "week_start">[],
  now = new Date(),
) {
  const week = weekStart(now);
  const usedThisWeek = history.filter((record) => record.week_start === week).length;
  const remaining = Math.max(0, clampWeeklyLimit(profile.weekly_limit) - usedThisWeek);
  if (remaining === 0) return [];
  const seenKeys = new Set(history.map((record) => record.job_key));
  const seenRoles = new Set(history.map((record) => record.role_fingerprint));
  const picks: { job: Job; score: number; key: string; fingerprint: string }[] = [];
  for (const job of jobs) {
    const key = jobKey(job);
    const fingerprint = roleFingerprint(job);
    if (seenKeys.has(key) || seenRoles.has(fingerprint)) continue;
    const score = scoreJob(job, profile, now.valueOf());
    if (score === null) continue;
    picks.push({ job, score, key, fingerprint });
  }
  picks.sort((a, b) => b.score - a.score ||
    (Date.parse(b.job.postedAt ?? b.job.checkedAt ?? "") || 0) - (Date.parse(a.job.postedAt ?? a.job.checkedAt ?? "") || 0));
  const chosen: typeof picks = [];
  for (const pick of picks) {
    if (chosen.some((item) => item.key === pick.key || item.fingerprint === pick.fingerprint)) continue;
    chosen.push(pick);
    if (chosen.length === remaining) break;
  }
  return chosen;
}
