import type { Job } from "./jobs";
import type { Region } from "./job-rules";
import { bestRoleMatch } from "./role-match";

export const DEFAULT_WEEKLY_LIMIT = 5;
export const MAX_WEEKLY_LIMIT = 10;
export const MAX_ROLES = 10;

export type WorkStatus = "authorized" | "authorized_needs_sponsorship" | "needs_sponsorship";
export const workStatuses: Record<WorkStatus, string> = {
  authorized: "Authorized, no sponsorship needed now or later",
  authorized_needs_sponsorship: "Authorized now, will need sponsorship later",
  needs_sponsorship: "Not authorized yet, need sponsorship",
};

/** The candidate's answers to employer questions, keyed by `answerKey`. */
export type SavedAnswers = Record<string, string | string[]>;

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
  /** Job titles the candidate typed, such as "Senior Software Engineer". */
  roles: string[];
  phone?: string | null;
  location?: string | null;
  work_status?: WorkStatus | null;
  saved_answers?: SavedAnswers;
  keywords: string[];
  min_salary?: number | null;
  needs_sponsorship: boolean;
  include_remote: boolean;
  /** Pilot: BayTech's server submits applications. Set by an administrator, never by the candidate. */
  server_apply?: boolean;
};

export type ApplicationStatus = "ready" | "submitting" | "submitted" | "skipped";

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
  status_note?: string | null;
  /** When an employer last asked for a code it emailed to the candidate. */
  code_requested_at?: string | null;
  week_start: string;
  created_at: string;
};

export type ProfileUpdate = Partial<Omit<CandidateProfile, "id" | "email" | "saved_answers" | "server_apply">>;

export const profileColumns = "id,email,full_name,linkedin_url,resume_path,resume_filename,auto_apply_enabled,weekly_limit,region,roles,phone,location,work_status,saved_answers,keywords,min_salary,needs_sponsorship,include_remote,server_apply";

type Requirements = Pick<CandidateProfile, "full_name" | "linkedin_url" | "resume_path" | "phone" | "location" | "work_status" | "roles">;

/** What an account still needs before BayTech can apply to anything for this candidate. */
export function missingForAutoApply(profile: Requirements): string[] {
  const missing: string[] = [];
  if (!profile.resume_path) missing.push("your resume");
  if (!profile.linkedin_url) missing.push("your LinkedIn URL");
  if ((profile.full_name ?? "").trim().split(/\s+/).filter(Boolean).length < 2) missing.push("your first and last name");
  if (!profile.phone) missing.push("your phone number");
  if (!profile.location) missing.push("your city");
  if (!profile.work_status) missing.push("your US work authorization");
  if (!profile.roles?.length) missing.push("at least one role");
  return missing;
}

export function missingMessage(missing: string[]) {
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0];
  return `Auto-apply can’t work without ${list}. Add ${missing.length > 1 ? "them" : "it"} to your profile and save.`;
}

/** Trims, drops blanks and repeats, and caps a list the candidate typed. */
function cleanList(value: unknown, maxLength: number, maxItems: number) {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const seen = new Set<string>();
  return raw.map((item) => String(item).trim().replace(/\s+/g, " ").slice(0, maxLength)).filter((item) => {
    if (!item || seen.has(item.toLowerCase())) return false;
    seen.add(item.toLowerCase());
    return true;
  }).slice(0, maxItems);
}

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
  if (body.roles !== undefined) update.roles = cleanList(body.roles, 80, MAX_ROLES);
  if (body.keywords !== undefined) update.keywords = cleanList(body.keywords, 40, 20);
  if (body.phone !== undefined) {
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (phone && (!/^\+?[\d\s().-]{7,30}$/.test(phone) || phone.replace(/\D/g, "").length < 7)) throw new Error("Enter a phone number like +1 415 555 0123.");
    update.phone = phone || null;
  }
  if (body.location !== undefined) update.location = typeof body.location === "string" ? body.location.trim().slice(0, 120) || null : null;
  if (body.work_status !== undefined) {
    update.work_status = typeof body.work_status === "string" && Object.hasOwn(workStatuses, body.work_status) ? body.work_status as WorkStatus : null;
    update.needs_sponsorship = Boolean(update.work_status && update.work_status !== "authorized");
  }
  if (body.min_salary !== undefined) {
    const salary = body.min_salary === null || body.min_salary === "" ? null : Number(body.min_salary);
    if (salary !== null && (!Number.isFinite(salary) || salary < 0 || salary > 2_000_000)) throw new Error("Enter a minimum salary in US dollars.");
    update.min_salary = salary === null ? null : Math.round(salary);
  }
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
  const roleScore = bestRoleMatch(profile.roles, job);
  if (roleScore === 0) return null;
  if (job.workMode === "Remote option listed" && !profile.include_remote) return null;
  if (profile.needs_sponsorship && job.sponsorship?.status === "unavailable") return null;
  const ranges = annualUsdRanges(job);
  if (profile.min_salary && ranges.length > 0 && ranges.some((range) => range.max < profile.min_salary!)) return null;

  let score = roleScore;
  const title = `${job.title} ${job.department ?? ""}`;
  const details = `${job.employerExcerpt ?? ""} ${job.description ?? ""} ${job.research?.responsibility ?? ""}`;
  for (const keyword of profile.keywords) {
    const pattern = keywordPattern(keyword);
    if (pattern.test(title)) score += 3;
    else if (pattern.test(details)) score += 1;
  }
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

/** The Chrome extension fills Greenhouse application forms, so auto-apply only picks roles hosted there. */
export function canAutoApply(job: Job) {
  return /^greenhouse:[a-z0-9_-]+:\d+$/.test(job.sourceId ?? "");
}

export type RankedMatch = { job: Job; score: number; key: string; fingerprint: string };
type History = Pick<ApplicationRecord, "job_key" | "role_fingerprint" | "week_start">[];

/** How many more roles this candidate can be given this week. */
export function remainingThisWeek(profile: CandidateProfile, history: History, now = new Date()) {
  const week = weekStart(now);
  return Math.max(0, clampWeeklyLimit(profile.weekly_limit) - history.filter((record) => record.week_start === week).length);
}

/**
 * Ranks every role that fits, best first, leaving out anything the candidate
 * already had (by posting id or by repost of the same role).
 */
export function rankMatches(jobs: Job[], profile: CandidateProfile, history: History, now = new Date()): RankedMatch[] {
  const seenKeys = new Set(history.map((record) => record.job_key));
  const seenRoles = new Set(history.map((record) => record.role_fingerprint));
  const posted = (job: Job) => Date.parse(job.postedAt ?? job.checkedAt ?? "") || 0;
  return jobs.filter(canAutoApply)
    .map((job) => ({ job, score: scoreJob(job, profile, now.valueOf()), key: jobKey(job), fingerprint: roleFingerprint(job) }))
    .filter((match): match is RankedMatch => match.score !== null)
    .sort((a, b) => b.score - a.score || posted(b.job) - posted(a.job))
    .filter((match) => {
      if (seenKeys.has(match.key) || seenRoles.has(match.fingerprint)) return false;
      seenKeys.add(match.key);
      seenRoles.add(match.fingerprint);
      return true;
    });
}

/** The candidate's top roles for this week, up to their weekly limit. */
export function selectWeeklyPicks(jobs: Job[], profile: CandidateProfile, history: History, now = new Date()) {
  return rankMatches(jobs, profile, history, now).slice(0, remainingThisWeek(profile, history, now));
}
