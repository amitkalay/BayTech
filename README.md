# BayTech

BayTech is a job finder for tech company roles in San Francisco and the Peninsula. It covers engineering, product, design, data, sales, marketing, HR, finance, legal, support, and operations. It shows on-site and hybrid positions and links candidates to the employer's original application page.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Job alerts

The job-alert form saves email, region, current filters, and optional application-concierge interest to the private `job_signups` Supabase table. Apply `supabase/migrations/20261210000000_create_job_signups.sql`, then set these server-side environment variables:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

The service-role key is used only by `/api/signups` and must never be exposed to the browser. Row-level security remains enabled with no public policies. `NEXT_PUBLIC_SUPABASE_URL` may supply the project URL, but the service-role key must remain server-only. `BAYTECH_SIGNUP_WEBHOOK_URL` and `BAYTECH_SIGNUP_WEBHOOK_SECRET` are supported as a temporary server-side fallback when Supabase is not configured. The concierge checkbox records interest only; the site does not collect payment or enroll anyone automatically.

## Accounts and auto-apply

Candidates sign in with Google through Supabase Auth at `/account`. Auto-apply needs a resume (PDF or Word, up to 5 MB, in the private `resumes` storage bucket), a LinkedIn URL, first and last name, phone, city, US work authorization, and at least one role. The account page and the API name whatever is missing, and nothing runs until it is added.

Candidates type up to 10 roles, such as “Senior Software Engineer” or “Forward Deployed Engineer”. `lib/role-match.ts` compares them with posting titles in any category. A stated level must agree, and “Software Engineer” also covers backend, frontend and similar titles. Skills, salary, sponsorship need and remote preference refine the ranking. Auto-apply covers Bay Area roles.

A Vercel Cron job (`/api/cron/auto-apply`, Mondays 16:00 UTC) finds each candidate's top matches, 1 to 10 a week, and candidates can also find them right away. Employer APIs accept applications only with the employer's own key, so the Chrome extension in `extension/` submits them from the candidate's browser when they press **Apply**:

1. `/api/account/plans` reads each role's Greenhouse form and splits it into fields the account answers and required questions only the candidate can answer. Agreements, work history and self-identification questions always go to the candidate. Answers are saved per employer in `profiles.saved_answers`; other employers' forms only suggest them.
2. The extension opens the form, fills it, and stops if any required field is empty.
3. The application is recorded as `submitting` before the form is sent, and `submitted` once the employer's confirmation page appears. An interrupted run stays `submitting` until the candidate says what happened, so nobody applies twice.
4. If an employer asks for an emailed code or a captcha, the candidate completes it in the open tab. The extension never tries to get around those checks.

**Server pilot:** for accounts with `profiles.server_apply` set to true, `/api/account/applications/send` does steps 2 to 4 in a headless browser on the server, one role at a time, with nothing to install. It reuses `extension/form.js`. If Greenhouse emails a code, the account page asks for it while the server waits. The browser doesn't hide that it is automated, and a failed bot check ends the attempt. Only an administrator can turn it on, with SQL. Keep `playwright-core` on the release whose Chromium matches `@sparticuz/chromium`.

Auto-apply covers roles on Greenhouse whose forms don't require a full education or employment history section. Ashby roles and those Greenhouse forms are left out of the picks. Unique constraints on the posting ID and on a company + title + city fingerprint keep a candidate from being given the same role twice.

The extension runs on the production domains listed in `extension/manifest.json`, not on preview deployments. After changing it, raise the version there and run `npm run pack:extension` to refresh the download on `/extension`.

Setup:

1. Apply `supabase/migrations/20261214000000_accounts_auto_apply.sql`, then `supabase/migrations/20261230000000_auto_apply_submissions.sql` and `supabase/migrations/20261230010000_server_apply_pilot.sql`.
2. In Supabase, enable the Google provider (Authentication → Sign In / Providers) with a Google OAuth client, and add `https://<your-domain>/auth/callback` (and `http://localhost:3000/auth/callback`) to the redirect URLs.
3. In Google Cloud, create a Web OAuth client with the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. While the Google app's publishing status is "Testing", only listed test users can sign in; publishing it requires a home page and privacy policy on Google's Branding page.
4. Set these environment variables:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # server only
CRON_SECRET=a-long-random-string                  # Vercel sends it to the cron route
```

To run the auto-apply tests (`tests/application-plan.test.ts` runs the same way):

```bash
test_dir=$(mktemp -d)
npx tsc node_modules/next/types/global.d.ts tests/auto-apply.test.ts --strict --esModuleInterop --target es2022 --module commonjs --resolveJsonModule --skipLibCheck --outDir "$test_dir"
NODE_PATH="$PWD/node_modules" node --test "$test_dir/tests/auto-apply.test.js"
```

## Job feeds

The server reads public Greenhouse, Ashby, and Lever job boards listed in `lib/jobs.ts`. It keeps every role with an office location in San Francisco or the Peninsula, except talent pools that are not real openings, and separates listings with an explicit remote option from the default office view. The remote filter covers postings already in BayTech’s regional feed. Employer location and eligibility terms are on the role details page. Some boards do not publish a work-arrangement field, so a local office location is shown without claiming a specific in-office schedule. Feed responses are cached for six hours; a scheduled GitHub Action requests `/api/jobs` every six hours to refresh the feeds. Job applications always go to the employer's own site.

`roleCategory` in `lib/job-rules.ts` sorts each posting into a role type for the **Role type** filter, first by its title and then by the employer’s department. Titles that match neither land in “Programs, operations & other”.

To add a company, add its public board name, ATS type, and display name to the `companies` list in `lib/jobs.ts`. To give it a logo, add an image to `public/logos` and map its board in `lib/company-logos.ts`; companies without one show their initials.

## Tech Job Hunt research

`GET /api/jobs` reads the [published Tech Job Hunt research snapshot](https://tech-job-hunt.ryankuck.chatgpt.site/research-snapshot/) server-side. It verifies the opening catalog hash and research release timestamp, then projects eligible San Francisco and Peninsula roles. Greenhouse, Ashby, and Lever posting IDs join the sources. A successfully loaded employer board owns its openings and application links, so a snapshot cannot bring back a posting removed by that board.

Cards label openings from the snapshot with the audit date. Those openings stop appearing at the snapshot’s expiry unless a live board supplies them. Matched employer listings can still show dated research with its original sources. Company guidance is labeled separately from role-specific evidence. Practice prompts are suggested exercises. BayTech caches the regional projection for 30 minutes per server instance. If the snapshot is unavailable or malformed, the employer feeds continue to serve listings. No API token or database migration is required. To roll back the integration, revert the integration commit.

The client adapter powers the filters from published annual USD salary ranges and explicit role-level visa sponsorship statements. A salary floor requires every displayed annual range to meet it. Salary and description excerpts link back to the employer posting. Missing sponsorship evidence stays unknown and is excluded by both explicit filters. Interview information remains in the research panel.

To run the integration regression tests locally:

```bash
test_dir=$(mktemp -d)
npx tsc node_modules/next/types/global.d.ts tests/research-feed.test.ts --strict --esModuleInterop --target es2022 --module commonjs --resolveJsonModule --skipLibCheck --outDir "$test_dir"
NODE_PATH="$PWD/node_modules" node --test "$test_dir/tests/research-feed.test.js"
```

## Portland and employer postings

Use `/?region=portland` to browse Portland-area roles. The default URL and the location menu expose Bay Area locations. The region parameter scopes the feed, the detail lookup, and the map.

Role pages request the original posting by its exact public ATS ID from [Greenhouse](https://developers.greenhouse.io/job-board.html), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api) or [Lever](https://github.com/lever/postings-api). The API only looks up roles present in the selected feed. It returns the employer’s description as plain text, preserving wording and paragraph breaks. If the employer API omits the description, BayTech checks structured markup on the exact hosted posting. The role page links to the original posting and uses an employer excerpt if neither source returns the full description.

Salary and equity appear on the first card render if the employer published them. Equity is read from the live boards: cards show the published percentage or dollar range, or “Equity offered” when the employer states it without a number. `npm run sync:pay` refreshes the bundled pay projection from the current postings, without copying entire descriptions into the feed. The projection expires after three days. Current data on the role page comes directly from the employer. The annual USD filter uses structured annual USD ranges. Cards also show other published periods, currencies, and exact pay quotes from the job description. Set `BAYTECH_PAY_AUDIT_PATH` to write a coverage report with the postings that could not be verified. Employer postings own compensation and description details. The bundled projection is a time-limited cache. If the exact hosted posting returns HTTP 404 or 410 and the API cannot supply it, the audit suppresses that older snapshot row. A newer audit or live employer board can show the role again.

## Map

Results open in a list. Choose **See map** to explore the same filtered office roles by building. Each pin shows the company and its number of matching roles. Click it for the street address, directions, the address source, and every role there. Pins that would overlap group into a count; click the count to zoom in. The map opens on the city with the most matching roles, and **Show all** frames every office. A role open in two offices appears at both. The map uses OpenStreetMap tiles and includes OpenStreetMap attribution.

Job boards publish a city, not a street address, so office addresses live in `lib/office-directory.ts`, keyed by job board, each with its source and the date it was checked. An address researched for one exact posting takes priority. When a posting names a building code (Waymo does), the pin uses that building. If no address is known, the role gets a dashed pin at the city center instead of a guess.

When you add a company or an office moves, update its entry in `lib/office-directory.ts`: address, coordinates (for example from [Nominatim](https://nominatim.openstreetmap.org)), source, and date.

To run the office tests:

```bash
test_dir=$(mktemp -d)
npx tsc node_modules/next/types/global.d.ts tests/offices.test.ts --strict --esModuleInterop --target es2022 --module commonjs --resolveJsonModule --skipLibCheck --outDir "$test_dir"
NODE_PATH="$PWD/node_modules" node --test "$test_dir/tests/offices.test.js"
```

To run the role type tests:

```bash
test_dir=$(mktemp -d)
npx tsc node_modules/next/types/global.d.ts tests/job-rules.test.ts --strict --esModuleInterop --target es2022 --module commonjs --resolveJsonModule --skipLibCheck --outDir "$test_dir"
NODE_PATH="$PWD/node_modules" node --test "$test_dir/tests/job-rules.test.js"
```
