import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BayTech — Bay Area engineering jobs, mapped to the office",
  description: "Find the best Bay Area engineering jobs with employer-published pay and real office context.",
  applicationName: "BayTech",
  openGraph: {
    title: "BayTech — Bay Area engineering jobs, mapped to the office",
    description: "The best engineering jobs, mapped with employer-published pay and real office context.",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
