"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import RoleCompensation from "@/components/role-compensation";
import { isBaseSalaryLabel } from "@/lib/compensation";
import { formatPayRange } from "@/lib/job-view";
import type { Job, JobsResponse } from "@/lib/jobs";

function RoleDetails() {
  const id = useSearchParams().get("id");
  const [result, setResult] = useState<{ id: string | null; job?: Job; failed?: boolean } | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetch("/api/jobs", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load the current listings");
        return response.json() as Promise<JobsResponse>;
      })
      .then(({ jobs }) => setResult({ id, job: jobs.find((job) => (job.sourceId ?? job.id) === id) }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ id, failed: true });
      });
    return () => controller.abort();
  }, [id]);

  const job = result?.id === id ? result?.job : undefined;
  const otherPay = job?.pay?.ranges.filter((range) => !isBaseSalaryLabel(range.label));
  const title = !id ? "Choose a role" : result?.id !== id ? "Loading role…" :
    result.failed ? "Listings are temporarily unavailable" : "This posting is no longer in the current listings";

  return (
    <main className="role-detail">
      <nav className="role-detail-nav"><Link href="/" className="role-detail-brand">baytech<span>.</span></Link><Link href="/">← All roles</Link></nav>
      {job ? <>
        <header>
          <p className="role-detail-kicker">{job.company} · Current opening</p>
          <h1>{job.title}</h1>
          <RoleCompensation job={job} />
          <a className="role-detail-apply" href={job.applyUrl} target="_blank" rel="noreferrer">Open company application <span>↗</span></a>
        </header>
        <h2>At a glance</h2>
        <dl>
          <div><dt>Listed location</dt><dd>{job.location}</dd></div>
          {job.department && <div><dt>Team or department</dt><dd>{job.department}</dd></div>}
          {job.postedWorkplace && <div><dt>Work arrangement</dt><dd>{job.postedWorkplace}</dd></div>}
          {job.pay && otherPay?.length ? <div><dt>Published pay range</dt><dd><ul>{otherPay.map((range, index) => <li key={index}>{formatPayRange(range)}</li>)}</ul><a href={job.pay.source} target="_blank" rel="noreferrer">Pay source ↗</a></dd></div> : null}
          {job.sponsorship && <div><dt>Visa sponsorship</dt><dd>{job.sponsorship.text}</dd></div>}
        </dl>
        {job.employerExcerpt && <section><h2>From the employer</h2><p>{job.employerExcerpt}</p></section>}
      </> : <h1>{title}</h1>}
    </main>
  );
}

export default function RolePage() {
  return <Suspense fallback={<main className="role-detail">Loading role…</main>}><RoleDetails /></Suspense>;
}
