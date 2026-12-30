import type { Job } from "./jobs";
import { roleCategory } from "./job-rules";

const aliases: [RegExp, string][] = [
  [/\bsr\b\.?/g, "senior"], [/\bjr\b\.?/g, "junior"], [/\binternship\b/g, "intern"],
  [/\bsenior (staff|principal)\b/g, "$1"],
  [/\bfront[ -]end\b/g, "frontend"], [/\bback[ -]end\b/g, "backend"], [/\bfull[ -]stack\b/g, "fullstack"],
  [/\b(?:swe|sde)\b/g, "software engineer"], [/\bfde\b/g, "forward deployed engineer"],
  [/\btpm\b/g, "technical program manager"], [/\bpm\b/g, "product manager"], [/\bae\b/g, "account executive"],
  [/\bml\b/g, "machine learning"], [/\bdeveloper\b/g, "engineer"],
];
const leadership = new Set(["manager", "director", "head", "vp"]);
const levels = new Set(["intern", "junior", "senior", "staff", "principal", "distinguished"]);

function words(value: string) {
  let text = value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  for (const [pattern, replacement] of aliases) text = text.replace(pattern, replacement);
  return text.replace(/[^a-z0-9+#]+/g, " ").trim().split(" ").filter(Boolean);
}

function split(value: string) {
  const all = words(value);
  return { level: all.filter((word) => levels.has(word)), core: all.filter((word) => !levels.has(word)) };
}

/** How well a posting fits one typed role, from 0 (no match) to 8. */
export function roleMatch(role: string, job: Pick<Job, "title" | "category">): number {
  const wanted = split(role);
  const title = split(job.title);
  if (wanted.level.length === 0 && wanted.core.length === 0) return 0;
  // A stated level must agree. Unlevelled titles still count, and internships are only for people who ask for them.
  const sameLevel = wanted.level.some((level) => title.level.includes(level));
  if (wanted.level.length > 0 && title.level.length > 0 && !sameLevel) return 0;
  if (title.level.includes("intern") && !wanted.level.includes("intern")) return 0;
  // "Manager, Account Executive" manages the role someone typed.
  if (leadership.has(title.core[0]) && !wanted.core.some((word) => leadership.has(word))) return 0;
  if (wanted.core.length === 0) return sameLevel ? 2 : 0;

  const core = wanted.core.join(" ");
  let score = 0;
  if (` ${title.core.join(" ")} `.includes(` ${core} `)) score = 6;
  else {
    const sameCategory = roleCategory(wanted.core.join(" ")) === job.category;
    if (sameCategory && wanted.core.every((word) => title.core.includes(word))) score = 4;
    else if (core === "forward deployed engineer" && job.category === "Forward deployed") score = 4;
    // "Software engineer" also covers backend, frontend, infrastructure and similar titles.
    else if (core === "software engineer" && job.category === "Software engineering") score = 2;
  }
  return score && sameLevel ? score + 2 : score;
}

export function bestRoleMatch(roles: string[], job: Pick<Job, "title" | "category">) {
  return Math.max(0, ...roles.map((role) => roleMatch(role, job)));
}
