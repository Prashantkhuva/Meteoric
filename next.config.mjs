/** @type {import('next').NextConfig} */
const nextConfig = {
  // The test rig builds beside a running dev server.
  distDir: process.env.RIG_DIST || ".next",
  poweredByHeader: false,
  experimental: {
    // Vercel restored this cache from an older build and served the old index.css.
    turbopackFileSystemCacheForBuild: false,
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          ...(!isDev
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=15552000; includeSubDomains; preload",
                },
              ]
            : []),
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: isDev
              ? "default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com 'unsafe-eval' https://analytics.ahrefs.com https://www.googletagmanager.com https://va.vercel-scripts.com https://cal.com https://app.cal.com https://embed.cal.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com https://frontend-cdn.perplexity.ai; img-src 'self' data: blob: https: https://vercel.com https://asset.cloudinary.com; connect-src 'self' https://open.er-api.com https://*.supabase.co https://analytics.ahrefs.com https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com https://vitals.vercel-insights.com https://cal.com https://app.cal.com https://cloudflareinsights.com; frame-src https://challenges.cloudflare.com https://cal.com https://app.cal.com https://embed.cal.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
              : "default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://analytics.ahrefs.com https://www.googletagmanager.com https://va.vercel-scripts.com https://cal.com https://app.cal.com https://embed.cal.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com https://frontend-cdn.perplexity.ai; img-src 'self' data: blob: https: https://vercel.com https://asset.cloudinary.com; connect-src 'self' https://open.er-api.com https://*.supabase.co https://analytics.ahrefs.com https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com https://vitals.vercel-insights.com https://cal.com https://app.cal.com https://cloudflareinsights.com; frame-src https://challenges.cloudflare.com https://cal.com https://app.cal.com https://embed.cal.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
          },
        ],
      },
      // Non-indexable surfaces: preview/share links, admin, auth, editor.
      // Doubles up with robots.txt disallow as defense in depth.
      ...[
        "/preview/:path*",
        "/share/:path*",
        "/admin/:path*",
        "/login",
        "/editor",
      ].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
    ];
  },
  async redirects() {
    return [
      // Legacy Vercel deployment domain -> canonical production domain.
      {
        source: "/:path*",
        has: [{ type: "host", value: "withmeteoric.vercel.app" }],
        destination: "https://withmeteoric.com/:path*",
        permanent: true,
      },
      // Spam ?q= URLs on pages go to the home page. API routes use ?q= as a
      // real parameter (lead search autocomplete), so they are left alone.
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "query", key: "q" }],
        destination: "/",
        permanent: true,
      },
      {
        source: "/case-studies",
        destination: "/work",
        permanent: true,
      },
      {
        source: "/blog/building-a-saas-prototype-in-3-weeks-a-case-study",
        destination: "/blog/how-to-scope-a-saas-prototype-to-ship-in-weeks",
        permanent: true,
      },
      {
        source: "/services/saas-development-agency",
        destination: "/services/saas-development",
        permanent: true,
      },
      {
        source: "/services/web-development-agency-for-startups",
        destination: "/services/startup-web-development",
        permanent: true,
      },
      {
        source: "/services/api-development",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/services/ui-ux-design",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/services/technical-consulting",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/services/full-stack-development",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/technologies/node-js",
        destination: "/services/web-applications",
        permanent: true,
      },
      {
        source: "/technologies/react",
        destination: "/services/nextjs-development",
        permanent: true,
      },
      {
        source: "/technologies/:path*",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/services/seo-content-strategy",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/services/performance-optimization",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/services/landing-page-design",
        destination: "/services",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
