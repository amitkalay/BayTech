import { formatPayRange } from "@/lib/job-view";
import { isBaseSalaryLabel, isEquityRange } from "@/lib/compensation";
import type { Job } from "@/lib/jobs";

export default function RoleCompensation({ job }: { job: Job }) {
  const { pay, equity } = job;
  const baseRanges = pay?.ranges.filter((range) => isBaseSalaryLabel(range.label)) ?? [];
  const otherRanges = pay?.ranges.filter((range) => !isBaseSalaryLabel(range.label)) ?? [];
  if (!baseRanges.length && !otherRanges.length && !pay?.statement && !equity) return null;

  return (
    <dl className="role-compensation" onClick={(event) => event.stopPropagation()}>
      {pay && baseRanges.length > 0 && (
        <div>
          <dt>Base salary range</dt>
          <dd>
            <a href={pay.source} target="_blank" rel="noreferrer">
              {baseRanges.map((range) => <span key={`${range.min}:${range.max}:${range.label}`}>{formatPayRange({ ...range, label: /^base salary$/i.test(range.label ?? "") ? undefined : range.label })}</span>)}
            </a>
          </dd>
        </div>
      )}
      {pay && otherRanges.length > 0 && (
        <div>
          <dt>Published pay range</dt>
          <dd><a href={pay.source} target="_blank" rel="noreferrer">
            {otherRanges.map((range) => <span key={`${range.min}:${range.max}:${range.label}`}>{formatPayRange(range)}</span>)}
          </a></dd>
        </div>
      )}
      {pay?.statement && (
        <div>
          <dt>Published pay</dt>
          <dd><a href={pay.source} target="_blank" rel="noreferrer">{pay.statement}</a></dd>
        </div>
      )}
      {equity && (
        <div>
          <dt>{isEquityRange(equity) ? "Equity range" : "Equity"}</dt>
          <dd><a href={equity.source} target="_blank" rel="noreferrer">{equity.text}</a></dd>
        </div>
      )}
    </dl>
  );
}
