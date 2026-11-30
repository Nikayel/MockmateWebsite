import bundleAnalyzer from '@next/bundle-analyzer'
import { withPostHogConfig } from '@posthog/nextjs-config'

import { roundSlugRedirects } from './lib/seo/round-slugs.mjs'

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
})

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Deployment IDs are public routing metadata, never credentials. Vercel injects
  // the matching framework deployment ID when Skew Protection is enabled.
  env: {
    NEXT_PUBLIC_SESSION_DEPLOYMENT_ID:
      process.env.VERCEL_SKEW_PROTECTION_ENABLED === '1'
        ? process.env.VERCEL_DEPLOYMENT_ID || ''
        : '',
  },
  // Explicitly disable trailing slashes for consistent URLs
  // This adds automatic 308 redirects from /page/ to /page
  // Prevents "Alternate page with proper canonical tag" in Search Console
  trailingSlash: false,

  // Empty turbopack config to use Turbopack with custom webpack config
  turbopack: {},
  // TypeScript errors must be fixed - do not ignore build errors in production
  // This was previously set to true which masked real bugs
  images: {
    // Enable Next.js image optimization for better performance
    unoptimized: false,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'hebbkx1anhila5yf.public.blob.vercel-storage.com',
      },
    ],
  },
  // Mark firebase-admin as a server-only package (Next.js 15+)
  serverExternalPackages: ['firebase-admin'],

  // The SQL track became the Data Engineering course (SQL is now one section of it), which moved
  // every lesson, level, and workspace URL from /learn/sql/* to /learn/data-engineering/*. The
  // public lesson pages are statically generated with `dynamicParams: false`, so without these the
  // old URLs would hard-404 for every already-indexed page and every existing bookmark. Permanent
  // (308) because the move is permanent and the destination is the canonical URL.
  //
  // The /interview-prep family (hub + 38 statically generated company pages) was retired 2026-08-26:
  // Google sent it zero clicks, its visits were internal-nav self-referral, and its company stats
  // were unsourced. /roadmap/preview is the honest company-prep surface, so everything lands there.
  // Permanent because the retirement is permanent and the old URLs were in the submitted sitemap.
  async redirects() {
    return [
      ...roundSlugRedirects(),
      {
        source: '/learn/sql',
        destination: '/learn/data-engineering',
        permanent: true,
      },
      {
        source: '/learn/sql/:path*',
        destination: '/learn/data-engineering/:path*',
        permanent: true,
      },
      {
        source: '/interview-prep',
        destination: '/roadmap/preview',
        permanent: true,
      },
      {
        source: '/interview-prep/:company',
        destination: '/roadmap/preview',
        permanent: true,
      },
    ]
  },
  // PostHog reverse proxy. The browser talks to first-party /ingest/*, which
  // Vercel rewrites to PostHog's US cloud: ad blockers (ubiquitous in our
  // developer audience) block *.posthog.com but not same-origin paths, and CSP
  // connect-src/script-src 'self' already cover it, so the policy above needs
  // no loosening. The recorder script lives on a separate assets host, hence
  // the first rule. The trailingSlash 308s are harmless here: PostHog answers
  // its endpoints with and without the slash (verified 2026-08-17), so the
  // SEO redirect behavior stays exactly as it is.
  async rewrites() {
    return [
      {
        source: '/ingest/static/:path*',
        destination: 'https://us-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/ingest/:path*',
        destination: 'https://us.i.posthog.com/:path*',
      },
    ]
  },
  // Security headers
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            // Static discovery metadata for agents; no proxy or function invocation.
            key: 'Link',
            value: '</llms.txt>; rel="describedby"'
          },
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            // Allow Firebase OAuth popups to communicate with opener
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=()'
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Note: 'unsafe-inline' is required for Next.js/Turbopack development mode
              // Next.js injects inline scripts for hydration and HMR that need inline execution
              // In production, consider implementing nonce-based CSP for better security
              // us.posthog.com + us-assets are for the PostHog TOOLBAR only (site
              // owner logging in to view heatmaps on the live page); visitor
              // analytics stay same-origin through the /ingest proxy.
              "script-src 'self' 'unsafe-inline' https://js.stripe.com https://www.googletagmanager.com https://cdn.jsdelivr.net https://apis.google.com https://*.googleapis.com https://www.gstatic.com https://accounts.google.com https://us.posthog.com https://us-assets.i.posthog.com 'wasm-unsafe-eval'",
              // Note: 'unsafe-inline' for styles is still needed for Next.js/React inline styles
              // TODO: Implement nonce-based CSP for even stricter security
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://us.posthog.com https://us-assets.i.posthog.com",
              "img-src 'self' data: https: blob:",
              "font-src 'self' data: https://fonts.gstatic.com https://us.posthog.com https://us-assets.i.posthog.com",
              "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebase.com https://*.firebase.googleapis.com https://*.google-analytics.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://oauth2.googleapis.com https://www.googleapis.com wss://*.firebaseio.com https://api.stripe.com https://cdn.jsdelivr.net wss://api.deepgram.com wss://*.deepgram.com https://us.posthog.com https://us-assets.i.posthog.com",
              "worker-src 'self' blob: https://cdn.jsdelivr.net",
              "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://www.youtube.com https://accounts.google.com https://*.googleapis.com https://*.firebaseapp.com https://*.web.app",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'self'",
              "upgrade-insecure-requests"
            ].join('; ')
          }
        ],
      },
      {
        source: '/workers/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Workers require 'unsafe-eval' to compile user-submitted code in the browser sandbox
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
              "img-src 'self' data: https: blob:",
              "font-src 'self' data: https://fonts.gstatic.com",
              "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebase.com https://*.firebase.googleapis.com https://*.google-analytics.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://oauth2.googleapis.com https://www.googleapis.com wss://*.firebaseio.com https://api.stripe.com https://cdn.jsdelivr.net wss://api.deepgram.com wss://*.deepgram.com",
              "worker-src 'self' blob: https://cdn.jsdelivr.net",
              "object-src 'none'",
              "base-uri 'self'",
              "frame-ancestors 'self'",
              "upgrade-insecure-requests"
            ].join('; ')
          }
        ],
      },
    ]
  },
  // Exclude extension directory from Next.js build and watch
  webpack: (config, { isServer }) => {
    config.watchOptions = {
      ...config.watchOptions,
      ignored: ['**/extension/**', '**/node_modules/**'],
    }

    // Exclude firebase-admin from client-side bundle (server-only package)
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        child_process: false,
        crypto: false,
      }

      // Externalize firebase-admin for client builds
      const originalExternals = config.externals
      config.externals = [
        ...(Array.isArray(originalExternals) ? originalExternals : originalExternals ? [originalExternals] : []),
        ({ request }, callback) => {
          if (request === 'firebase-admin') {
            return callback(null, 'commonjs ' + request)
          }
          if (typeof originalExternals === 'function') {
            return originalExternals({ request }, callback)
          }
          callback()
        },
      ]
    }

    return config
  },
}

// Upload browser source maps to PostHog at build time so captured exceptions
// symbolicate to real files, functions, and lines instead of "line 1 column
// 12843". withPostHogConfig turns on productionBrowserSourceMaps, injects a
// chunk id into each JS chunk, uploads the maps, and — with deleteAfterUpload —
// strips them from the build output so they are never served to visitors.
//
// It must be the OUTERMOST wrapper, or another wrapper drops its build hooks.
//
// Upload is enabled only when both build secrets are present, so a build without
// them (local `pnpm build`, a preview build with no secret) ships normally
// rather than failing: withPostHogConfig throws when upload is enabled without a
// personal API key or project id. Both are build-time only, never exposed to the
// browser (no NEXT_PUBLIC_ prefix). Host defaults to PostHog US cloud, which is
// this project's region.
const withAnalyzer = withBundleAnalyzer(nextConfig)

const posthogPersonalApiKey = process.env.POSTHOG_PERSONAL_API_KEY
const posthogProjectId = process.env.POSTHOG_PROJECT_ID

export default posthogPersonalApiKey && posthogProjectId
  ? withPostHogConfig(withAnalyzer, {
      personalApiKey: posthogPersonalApiKey,
      projectId: posthogProjectId,
      sourcemaps: {
        deleteAfterUpload: true,
      },
    })
  : withAnalyzer
