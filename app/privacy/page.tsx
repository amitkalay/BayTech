import type { Metadata } from "next";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy policy · BayTech" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>BayTech (baytechjobs.fyi) helps people find technology company roles and keeps a weekly list of matching jobs for people who create an account. This policy explains what we collect and how we use it.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>From Google sign-in:</strong> your email address and, if Google provides it, your name. We do not receive your Google password or access to your Gmail, Drive or other Google data.</li>
        <li><strong>What you add:</strong> an optional LinkedIn profile link, an optional resume file, and your job preferences (region, role type, skills, salary floor, sponsorship need and remote preference).</li>
        <li><strong>Your job picks:</strong> the roles BayTech queues for you each week and whether you marked them submitted or skipped.</li>
        <li><strong>Job alerts:</strong> if you sign up for alerts, your email, region and filter choices.</li>
      </ul>

      <h2>How we use it</h2>
      <p>We use this information to sign you in, rank open roles against your preferences, queue up to your chosen number of roles each week, and make sure the same role is never queued for you twice. Applications are completed by you on each employer’s own website; BayTech does not send your resume or profile to employers.</p>

      <h2>Where it is stored</h2>
      <p>Account data and resumes are stored with Supabase. Resumes are kept in private storage that only you can open while signed in. The site is hosted on Vercel. We do not sell your information or use it for advertising.</p>

      <h2>Your choices</h2>
      <p>You can edit your profile, replace or remove your resume, and turn weekly picks off at any time from your account page. To delete your account and all associated data, contact us using the support email shown on BayTech’s Google sign-in screen, and we will delete it.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top of this page.</p>
    </LegalPage>
  );
}
