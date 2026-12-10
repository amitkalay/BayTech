# BayTech

BayTech is a job finder for software engineering and forward deployed engineering roles in San Francisco and the Peninsula. It shows on-site and hybrid positions and links candidates to the employer's original application page.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Job feeds

The server reads public Greenhouse, Ashby, and Lever job boards listed in `lib/jobs.ts`. It keeps only engineering titles with an office location in San Francisco or the Peninsula, and separates listings with an explicit remote option from the default office view. The remote filter covers postings already in BayTech’s regional feed. Employer location and eligibility terms are on the role details page. Some boards do not publish a work-arrangement field, so a local office location is shown without claiming a specific in-office schedule. Feed responses are cached for six hours; a scheduled GitHub Action requests `/api/jobs` every six hours to refresh the feeds. Job applications always go to the employer's own site.

To add a company, add its public board name, ATS type, and display name to the `companies` list in `lib/jobs.ts`.

## Tech Job Hunt research

`GET /api/jobs` reads the [published Tech Job Hunt research snapshot](https://tech-job-hunt.ryankuck.chatgpt.site/research-snapshot/) server-side. It verifies the opening catalog hash and research release timestamp, then projects eligible San Francisco and Peninsula software engineering and forward deployed roles. Greenhouse, Ashby, and Lever posting IDs join the sources. A successfully loaded employer board owns its openings and application links, so a snapshot cannot bring back a posting removed by that board.

Cards label openings from the snapshot with the audit date. Those openings stop appearing at the snapshot’s expiry unless a live board supplies them. Matched employer listings can still show dated research with its original sources. Company guidance is labeled separately from role-specific evidence. Practice prompts are suggested exercises. BayTech caches the regional projection for 30 minutes per server instance. If the snapshot is unavailable or malformed, the employer feeds continue to serve listings. No API token or database migration is required. To roll back the integration, revert the integration commit.

The client adapter powers the filters from published annual USD salary ranges and explicit role-level visa sponsorship statements. A salary floor requires every displayed annual range to meet it. Salary and description excerpts link back to the employer posting. Missing sponsorship evidence stays unknown and is excluded by both explicit filters. Interview information remains in the research panel.

To run the integration regression tests locally:

```bash
test_dir=$(mktemp -d)
npx tsc node_modules/next/types/global.d.ts tests/research-feed.test.ts --strict --esModuleInterop --target es2022 --module commonjs --skipLibCheck --outDir "$test_dir"
node --test "$test_dir/tests/research-feed.test.js"
```

## Map

Results open in a list. Choose **See map** to explore the same filtered office roles by location. The interactive map uses OpenStreetMap tiles and includes OpenStreetMap attribution. Markers use sourced, geocoded office locations when available. Other roles use city-center markers. Cards include the address source when the snapshot supplies one.
