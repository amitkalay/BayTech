import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = { title: "Install the extension · BayTech" };

export default function ExtensionPage() {
  return (
    <LegalPage title="Install the BayTech extension">
      <p>The extension fills in and submits your applications from your own Chrome. You need Chrome on a computer.</p>

      <h2>Install</h2>
      <ol>
        <li><a href="/baytech-extension.zip" download>Download the extension</a> and unzip it into a folder you’ll keep.</li>
        <li>Open <strong>chrome://extensions</strong> in Chrome and turn on <strong>Developer mode</strong> at the top right.</li>
        <li>Click <strong>Load unpacked</strong> and choose the folder you unzipped.</li>
        <li>Refresh your <Link href="/account">BayTech account page</Link>. The apply button turns on.</li>
      </ol>

      <h2>What it can do</h2>
      <p>It runs only on your BayTech account page and on the Greenhouse application pages it opens for you. It sends an application only after you press apply. If an employer asks for a code or a captcha, the tab stays open for you to finish.</p>
    </LegalPage>
  );
}
