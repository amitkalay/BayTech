import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BayTech — Bay Area engineering jobs, mapped to the office",
  description: "Search verified Bay Area engineering openings and compare location, salary, and sponsorship before you apply.",
  applicationName: "BayTech",
  openGraph: {
    title: "BayTech — Bay Area engineering jobs, mapped to the office",
    description: "Verified openings with the context you need before you apply.",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
