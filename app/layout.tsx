import type { Metadata } from "next";
import "./globals.css";

const deploymentUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(deploymentUrl),
  title: "BayTech — Bay Area engineering jobs, mapped to the office",
  description: "Find the best Bay Area engineering jobs with employer-published pay and real office context.",
  applicationName: "BayTech",
  openGraph: {
    title: "BayTech — Bay Area engineering jobs, mapped to the office",
    description: "The best engineering jobs, mapped with employer-published pay and real office context.",
    siteName: "BayTech",
    url: "/",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BayTech — The best engineering jobs, mapped",
    description: "Employer-direct roles with published pay and real office context.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
