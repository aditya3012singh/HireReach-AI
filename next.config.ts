import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "nodemailer"],
  outputFileTracingIncludes: {
    "/api/**": ["./resume.tex", "./ADITYA_SINGH_RESUME.pdf"],
  },
};

export default nextConfig;
