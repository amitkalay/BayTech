"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import RoleCompensation from "@/components/role-compensation";
import { preferEquityRange } from "@/lib/compensation";
import { requestedRegion } from "@/lib/job-rules";
import type { Job } from "@/lib/jobs";
import type { PostingEvidence } from "@/lib/employer-posting";

function RoleDetails() {
  const params = useSearchParams();
  const id = params.get("id");
  const region = requestedRegion(params.get("region"));
  const [result, setResult] = useState<{ id: string | null; job?: Job; posting?: PostingEvidence; failed?: boolean } | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetch(`/api/jobs?region=${region}&id=${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) return {};
        if (!response.ok) throw new Error("Unable to load the current listings");
        return response.json() as Promise<{ job?: Job; posting?: PostingEvidence }>;
      })
      .then(({ job, posting }) => setResult({ id, job, posting }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ id, failed: true });
      });
    return () => controller.abort();
  }, [id, region]);

  const job = result?.id === id ? result?.job : undefined;
  const posting = result?.id === id ? result?.posting : undefined;
  const title = !id ? "Choose a role" : result?.id !== id ? "Loading role…" :
    result.failed ? "Listings are temporarily unavailable" : "This posting is no longer in the current listings";

  return (
    <main className="role-detail">
      <nav className="role-detail-nav"><Link href={region === "portland" ? "/?region=portland" : "/"} className="role-detail-brand">baytech<span>.</span></Link><Link href={region === "portland" ? "/?region=portland" : "/"}>← All roles</Link></nav>
      {job ? <>
        <header>
          <p className="role-detail-kicker">{job.company} · Current opening</p>
          <h1>{job.title}</h1>
          <RoleCompensation job={{ ...job, pay: posting?.pay ?? job.pay, equity: preferEquityRange(posting?.equity, job.equity) }} />
          <a className="role-detail-apply" href={job.applyUrl} target="_blank" rel="noreferrer">Open company application <span>↗</span></a>
        </header>
        <h2>At a glance</h2>
        <dl>
          <div><dt>Listed location</dt><dd>{job.location}</dd></div>
          {job.offices && <div><dt>Office address</dt><dd>{job.offices.map((office) => <div key={office.address}><a href={office.source} target="_blank" rel="noreferrer">{office.address}</a></div>)}</dd></div>}
          {job.department && <div><dt>Team or department</dt><dd>{job.department}</dd></div>}
          {job.postedWorkplace && <div><dt>Work arrangement</dt><dd>{job.postedWorkplace}</dd></div>}
          {job.sponsorship && <div><dt>Visa sponsorship</dt><dd>{job.sponsorship.text}</dd></div>}
        </dl>
        {posting?.description ? <section><h2>From the employer</h2><p className="employer-description">{posting.description}</p></section> :
          job.employerExcerpt && <section><h2>From the employer</h2><p>{job.employerExcerpt}</p></section>}
      </> : <h1>{title}</h1>}
    </main>
  );
}

export default function RolePage() {
  return <Suspense fallback={<main className="role-detail">Loading role…</main>}><RoleDetails /></Suspense>;
}
