import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BayTech — The best Bay Area engineering roles, mapped",
  description: "Verified software engineering and forward deployed roles across San Francisco and the Peninsula—with salary, sponsorship, and office context.",
  applicationName: "BayTech",
  openGraph: {
    title: "BayTech — The best Bay Area engineering roles, mapped",
    description: "Verified roles with the context you need before you apply.",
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
