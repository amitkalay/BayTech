import type { SupabaseClient } from "@supabase/supabase-js";
import { canFillForm, fetchGreenhouseForm, greenhouseParts } from "./application-plan";
import { missingForAutoApply, profileColumns, rankMatches, remainingThisWeek, type RankedMatch, weekStart, type ApplicationRecord, type CandidateProfile } from "./auto-apply";
import type { Region } from "./job-rules";
import { getJobs, type Job } from "./jobs";

export type RunResult = { userId: string; queued: number; error?: string };

const MAX_FORMS_CHECKED = 40;

/** Walks down the ranking until enough roles are found whose forms are open and can be filled. */
async function pickSubmittable(ranked: RankedMatch[], count: number) {
  const chosen: RankedMatch[] = [];
  const candidates = ranked.slice(0, MAX_FORMS_CHECKED);
  while (chosen.length < count && candidates.length > 0) {
    const batch = candidates.splice(0, count - chosen.length);
    const usable = await Promise.all(batch.map(async (match) => {
      const parts = greenhouseParts(match.key);
      const lookup = parts && await fetchGreenhouseForm(parts.board, parts.id);
      return lookup?.status === "open" && canFillForm(lookup.form);
    }));
    chosen.push(...batch.filter((_, index) => usable[index]));
  }
  return chosen;
}

/**
 * Queues this week's picks for one candidate. Employer APIs accept applications
 * only with the employer's own key, so picks are stored as "ready" and the
 * BayTech extension submits them from the candidate's own browser.
 */
export async function queueWeeklyPicks(db: SupabaseClient, profile: CandidateProfile, jobs: Job[], now = new Date()): Promise<RunResult> {
  const { data: history, error } = await db.from("applications")
    .select("job_key,role_fingerprint,week_start")
    .eq("user_id", profile.id);
  if (error) return { userId: profile.id, queued: 0, error: error.message };
  const remaining = remainingThisWeek(profile, history ?? [], now);
  const picks = remaining ? await pickSubmittable(rankMatches(jobs, profile, history ?? [], now), remaining) : [];
  const week = weekStart(now);
  let queued = 0;
  for (const pick of picks) {
    // Inserted one at a time so a unique-constraint conflict (a concurrent run) skips only that role.
    const { error: insertError } = await db.from("applications").insert({
      user_id: profile.id,
      job_key: pick.key,
      role_fingerprint: pick.fingerprint,
      company: pick.job.company,
      title: pick.job.title,
      city: pick.job.city,
      apply_url: pick.job.applyUrl,
      score: pick.score,
      status: "ready",
      week_start: week,
    });
    if (!insertError) queued += 1;
    else if (insertError.code !== "23505") return { userId: profile.id, queued, error: insertError.message };
  }
  return { userId: profile.id, queued };
}

export async function loadProfile(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from("profiles").select(profileColumns).eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as CandidateProfile | null;
}

/** Weekly job: queues picks for every candidate who turned auto-apply on. */
export async function runWeeklyAutoApply(db: SupabaseClient, now = new Date()) {
  const { data, error } = await db.from("profiles").select(profileColumns).eq("auto_apply_enabled", true);
  if (error) throw new Error(error.message);
  const profiles = (data ?? []) as CandidateProfile[];
  const feeds = new Map<Region, Promise<Job[]>>();
  const jobsFor = (region: Region) => {
    if (!feeds.has(region)) feeds.set(region, getJobs(region).then((response) => response.jobs));
    return feeds.get(region)!;
  };
  const results: RunResult[] = [];
  for (const profile of profiles) {
    // The account page tells the candidate what is missing.
    if (missingForAutoApply(profile).length > 0) continue;
    try {
      results.push(await queueWeeklyPicks(db, profile, await jobsFor(profile.region), now));
    } catch (failure) {
      results.push({ userId: profile.id, queued: 0, error: failure instanceof Error ? failure.message : String(failure) });
    }
  }
  return results;
}

export type { ApplicationRecord };
