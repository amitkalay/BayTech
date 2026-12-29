import assert from "node:assert/strict";
import { test } from "node:test";
import { roleCategory } from "../lib/job-rules";

const cases: [title: string, department: string, expected: ReturnType<typeof roleCategory>][] = [
  ["Senior Software Engineer, Billing", "Finance", "Software engineering"],
  ["Forward Deployed Engineer", "Sales", "Forward deployed"],
  ["Member of Technical Staff - Systems", "Engineering", "Software engineering"],
  ["Engineering Manager, Payroll", "Engineering", "Engineering management"],
  ["Technical Program Manager, Data Engineering", "", "Programs, operations & other"],
  ["Account Executive, Enterprise", "Revenue", "Sales & partnerships"],
  ["Applied AI Architect, Startups", "Applied AI", "Sales & partnerships"],
  ["Product Marketing Manager", "Marketing", "Marketing & communications"],
  ["Product Manager, Legal", "Product", "Product management"],
  ["Staff Product Designer, Finance", "Design", "Design"],
  ["Recruiter, GTM", "People", "HR & recruiting"],
  ["People Partner", "", "HR & recruiting"],
  ["Data Scientist, Marketing", "Engineering", "Data & research"],
  ["Customer Success Manager", "Sales", "Customer success & support"],
  ["Director, Technical Accounting", "Finance", "Finance & accounting"],
  ["Product Counsel, Spend Software", "Legal", "Legal, policy & compliance"],
  ["Mechanical Design Engineer", "Hardware", "Other engineering, IT & security"],
  ["Workplace Manager", "People", "HR & recruiting"],
  ["Senior Credit Analyst", "[INACTIVE] Talent Acquisition", "Programs, operations & other"],
  ["[Expression of Interest] Research Manager", "Research", null],
];

for (const [title, department, expected] of cases) {
  test(`${title} is ${expected ?? "not an opening"}`, () => assert.equal(roleCategory(title, department), expected));
}
