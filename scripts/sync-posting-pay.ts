import { rename, writeFile } from "node:fs/promises";
import { getJobs } from "../lib/jobs";
import { readAshbyBoard, readEmployerPosting, sourceParts } from "../lib/employer-posting";
import type { PostingEvidence } from "../lib/employer-posting";
import type { Job } from "../lib/jobs";

const destination = "data/published-compensation.json";

async function sync() {
  const catalogs = await Promise.all([getJobs("bay"), getJobs("portland")]);
  const candidates = new Map(catalogs.flatMap(({ jobs }) => jobs).flatMap((job) => sourceParts(job) && job.sourceId
    ? [[job.sourceId, job] as const] : []));
  if (!candidates.size) throw new Error("No eligible employer postings");
  const batches = new Map<string, Job[]>();
  for (const [id, job] of candidates) {
    const { provider, board } = sourceParts(job)!;
    const key = provider === "ashby" ? `${provider}:${board}` : id;
    const batch = batches.get(key) ?? [];
    batch.push(job);
    batches.set(key, batch);
  }
  const queue = batches.values();
  const rows = new Map<string, Pick<PostingEvidence, "pay" | "equity">>();
  const withdrawn = new Map<string, NonNullable<PostingEvidence["withdrawn"]>>();
  let checked = 0;
  let descriptions = 0;
  let unavailable = 0;
  let pageDescriptions = 0;
  const missing: { id: string; url: string; reason: string }[] = [];
  function recordGap(job: Job, reason: string) {
    missing.push({ id: job.sourceId!, url: job.applyUrl, reason });
  }
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const batch of queue) {
      const parts = sourceParts(batch[0])!;
      try {
        const ashby = parts.provider === "ashby" ? await readAshbyBoard(parts.board).catch(() => new Map<string, unknown>()) : undefined;
        for (const job of batch) {
          const result = await readEmployerPosting(job, ashby);
          if (!result) {
            unavailable++;
            recordGap(job, "no-exact-employer-response");
            continue;
          }
          if (result.withdrawn) {
            withdrawn.set(job.sourceId!, result.withdrawn);
            continue;
          }
          checked++;
          if (result.description) descriptions++;
          else recordGap(job, "employer-response-without-description");
          if (result.via === "posting-page") pageDescriptions++;
          if (result.pay || result.equity) rows.set(job.sourceId!, { pay: result.pay, equity: result.equity });
        }
      } catch {
        unavailable += batch.length;
        batch.forEach((job) => recordGap(job, "employer-request-failed"));
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }));

  if (!rows.size || checked < candidates.size / 2) throw new Error(`Employer coverage too low to replace compensation data (${checked}/${candidates.size})`);
  const payload = Object.fromEntries([...rows.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const lines = Object.entries(payload).map(([id, value]) => `  ${JSON.stringify(id)}: ${JSON.stringify(value)}`);
  await writeFile(destination + ".tmp", `{\n  "observedAt": ${JSON.stringify(new Date().toISOString())},\n  "roles": {\n${lines.join(",\n")}\n  },\n  "withdrawn": ${JSON.stringify(Object.fromEntries([...withdrawn].sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n}\n`);
  await rename(destination + ".tmp", destination);
  const audit = { candidates: candidates.size, checked, descriptions, pageDescriptions, compensation: rows.size, withdrawn: withdrawn.size, unavailable };
  if (process.env.BAYTECH_PAY_AUDIT_PATH) {
    await writeFile(process.env.BAYTECH_PAY_AUDIT_PATH, JSON.stringify({ ...audit, missing }, null, 2));
  }
  console.log(JSON.stringify(audit));
}

sync().catch((error) => { console.error(error); process.exitCode = 1; });
