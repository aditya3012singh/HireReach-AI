import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HireReach AI | Smart Recruiter & Referral Email Outreach",
  description:
    "AI-powered LaTeX resume tailoring, recruiter email discovery, and Gmail outreach automation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#fafafa] text-zinc-900 font-sans selection:bg-zinc-900 selection:text-white">
        {children}
      </body>
    </html>
  );
}
