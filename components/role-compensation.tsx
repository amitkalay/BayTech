import { formatPayRange } from "@/lib/job-view";
import { isBaseSalaryLabel } from "@/lib/compensation";
import type { Job } from "@/lib/jobs";

export default function RoleCompensation({ job }: { job: Job }) {
  const pay = job.pay;
  const baseRanges = pay?.ranges.filter((range) => isBaseSalaryLabel(range.label));
  return (
    <dl className="role-compensation" onClick={(event) => event.stopPropagation()}>
      <div>
        <dt>Base salary range</dt>
        <dd>{pay && baseRanges?.length ? (
          <a href={pay.source} target="_blank" rel="noreferrer">
            {baseRanges.map((range) => <span key={`${range.min}:${range.max}:${range.label}`}>{formatPayRange({ ...range, label: /^base salary$/i.test(range.label ?? "") ? undefined : range.label })}</span>)}
          </a>
        ) : "Undisclosed"}</dd>
      </div>
      <div>
        <dt>Equity</dt>
        <dd>{job.equity ? <a href={job.equity.source} target="_blank" rel="noreferrer">{job.equity.text}</a> : "Undisclosed"}</dd>
      </div>
    </dl>
  );
}
