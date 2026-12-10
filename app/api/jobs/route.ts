import { readEmployerPosting } from "@/lib/employer-posting";
import { requestedRegion } from "@/lib/job-rules";
import { getJobs } from "@/lib/jobs";

export const maxDuration = 60;

export async function GET(request: Request) {
  // Read request headers so the handler always runs at request time; feed data is cached independently.
  request.headers.get("x-vercel-cron-schedule");
  const { searchParams } = new URL(request.url);
  const data = await getJobs(requestedRegion(searchParams.get("region")));
  const id = searchParams.get("id");
  if (id !== null) {
    const job = data.jobs.find((role) => (role.sourceId ?? role.id) === id);
    if (!job) return Response.json({ job: null }, { status: 404 });
    const posting = await readEmployerPosting(job).catch(() => undefined);
    if (job.source === "snapshot" && posting?.withdrawn) return Response.json({ job: null }, { status: 404 });
    return Response.json({ job, posting }, { headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(data, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
