import type { SupabaseClient } from "@supabase/supabase-js";
import { selectWeeklyPicks, weekStart, type ApplicationRecord, type CandidateProfile } from "./auto-apply";
import type { Region } from "./job-rules";
import { getJobs, type Job } from "./jobs";

export type RunResult = { userId: string; queued: number; error?: string };

const profileColumns = "id,email,full_name,linkedin_url,resume_path,resume_filename,auto_apply_enabled,weekly_limit,region,role_category,keywords,min_salary,needs_sponsorship,include_remote";

/**
 * Queues this week's picks for one candidate. Picks are stored as "ready":
 * employer ATS APIs accept applications only with the employer's own key, so
 * the candidate finishes each application on the employer's site.
 */
export async function queueWeeklyPicks(db: SupabaseClient, profile: CandidateProfile, jobs: Job[], now = new Date()): Promise<RunResult> {
  const { data: history, error } = await db.from("applications")
    .select("job_key,role_fingerprint,week_start")
    .eq("user_id", profile.id);
  if (error) return { userId: profile.id, queued: 0, error: error.message };
  const picks = selectWeeklyPicks(jobs, profile, history ?? [], now);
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
    try {
      results.push(await queueWeeklyPicks(db, profile, await jobsFor(profile.region), now));
    } catch (failure) {
      results.push({ userId: profile.id, queued: 0, error: failure instanceof Error ? failure.message : String(failure) });
    }
  }
  return results;
}

export type { ApplicationRecord };
