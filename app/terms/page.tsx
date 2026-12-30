import type { Metadata } from "next";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms of service · BayTech" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service">
      <p>By using BayTech (baytechjobs.fyi) you agree to these terms.</p>

      <h2>The service</h2>
      <p>BayTech lists technology company roles from employers’ public career boards and, if you opt in, finds a weekly list of roles that match your preferences. When you press apply, you authorize BayTech to submit your details and answers to those employers, through its Chrome extension or, if your account is in our server pilot, from BayTech’s server. You are responsible for those answers being true and for any agreement you accept in them. BayTech is not an employer or recruiter and does not guarantee interviews, offers, or the accuracy of employer listings, pay or sponsorship details.</p>

      <h2>Your account</h2>
      <p>You sign in with your Google account and are responsible for activity under it. Only upload a resume and profile information that you have the right to share, and keep it accurate.</p>

      <h2>Acceptable use</h2>
      <p>Do not misuse the service, attempt to access other people’s data, or interfere with the site or the employer boards it reads.</p>

      <h2>No warranty</h2>
      <p>BayTech is provided as is, without warranties of any kind. To the extent allowed by law, BayTech is not liable for any loss arising from your use of the service or of employer websites linked from it.</p>

      <h2>Changes and ending use</h2>
      <p>We may update these terms or the service. You can stop using BayTech and ask us to delete your account at any time, as described in the <a href="/privacy">privacy policy</a>.</p>
    </LegalPage>
  );
}
