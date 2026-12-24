"use client";

import { useState } from "react";
import { companyLogo } from "@/lib/company-logos";
import type { Job } from "@/lib/jobs";

function initials(company: string) {
  return company.split(/\s+/).map((word) => word[0]).join("").slice(0, 2).toUpperCase();
}

export default function CompanyMark({ job }: { job: Job }) {
  const [failed, setFailed] = useState(false);
  const logo = companyLogo(job);
  return (
    <div className="company-mark" aria-hidden="true">
      {/* Small local files: next/image adds nothing and blocks SVG by default. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo && !failed ? <img src={logo} alt="" width={26} height={26} loading="lazy" decoding="async" onError={() => setFailed(true)} /> : initials(job.company)}
    </div>
  );
}
