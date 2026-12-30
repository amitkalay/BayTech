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
        <li><strong>What you add:</strong> your LinkedIn profile link, resume file, phone number, city, US work authorization, job preferences (roles, skills, salary floor and remote preference), and your answers to questions employers ask on their application forms. Some employers require voluntary self-identification questions, such as gender or veteran status; we store those answers only if you enter them.</li>
        <li><strong>Your job picks:</strong> the roles BayTech queues for you each week and whether you marked them submitted or skipped.</li>
        <li><strong>Job alerts:</strong> if you sign up for alerts, your email, region and filter choices.</li>
      </ul>

      <h2>How we use it</h2>
      <p>We use this information to sign you in, rank open roles against your preferences, find up to your chosen number of roles each week, and make sure you never apply to the same role twice. When you choose to apply, the BayTech Chrome extension enters your details, answers and resume into each employer’s application form and submits it from your browser. Each employer then handles your application under its own privacy policy. If your account is in our server pilot, a browser on BayTech’s server does this instead, and any code an employer emails you is used once and deleted. The extension works only on your BayTech account page and on the Greenhouse application pages it opens.</p>

      <h2>Where it is stored</h2>
      <p>Account data and resumes are stored with Supabase. Resumes are kept in private storage that only you can open while signed in. The site is hosted on Vercel. We do not sell your information or use it for advertising.</p>

      <h2>Your choices</h2>
      <p>You can edit your profile, replace or remove your resume, and turn weekly picks off at any time from your account page. To delete your account and all associated data, contact us using the support email shown on BayTech’s Google sign-in screen, and we will delete it.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top of this page.</p>
    </LegalPage>
  );
}
