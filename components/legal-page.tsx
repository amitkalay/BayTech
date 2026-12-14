import Link from "next/link";
import type { ReactNode } from "react";

export const legalUpdated = "December 14, 2026";

export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="role-detail legal-page">
      <nav className="role-detail-nav"><Link href="/" className="role-detail-brand">baytech<span>.</span></Link><Link href="/">← All roles</Link></nav>
      <header>
        <p className="role-detail-kicker">BayTech · Updated {legalUpdated}</p>
        <h1>{title}</h1>
      </header>
      {children}
      <p className="legal-links"><Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of service</Link></p>
    </main>
  );
}
