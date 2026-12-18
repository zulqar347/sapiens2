import type { NextConfig } from "next";

/**
 * Two build modes:
 *  - default (`npm run dev`, `npm run build`): full app with the /api/agent route handler.
 *  - static (`npm run build:static`, STATIC_EXPORT=1): `output: "export"` into ./out.
 *    Server-only files are named `*.api.ts(x)` (the API routes, the /admin page); the static build drops the "api.ts"
 *    page extension so Next never sees it (export mode can't host POST handlers),
 *    and the agent section runs in demo mode.
 */
const isStatic = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  output: isStatic ? "export" : undefined,
  pageExtensions: isStatic ? ["tsx", "ts"] : ["tsx", "ts", "api.ts", "api.tsx"],
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_STATIC_EXPORT: isStatic ? "1" : "0",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
