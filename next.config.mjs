/**
 * Two build targets share this file.
 *
 *   npm run build     -> Node. `next start`, local SQLite. What the existing
 *                        end-to-end gate runs against.
 *   npm run cf:build  -> Cloudflare. OpenNext compiles the same source into a
 *                        Worker talking to D1. Sets CF_BUILD=1.
 *
 * Everything conditional below keys off CF_BUILD, so that adding the Cloudflare
 * target changed nothing about the Node one.
 */
import { fileURLToPath } from 'node:url';

const CF = process.env.CF_BUILD === '1';

/** Absolute, because a relative alias target resolves against the importer. */
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const NODE_ADAPTER_STUB = here('./src/lib/adapters-unavailable.ts');
const CF_CLIENT_STUB = here('./src/lib/cf-client-unavailable.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // OpenNext bundles the Worker from Next's standalone output. The Node build
  // does not need it, and emitting it there would only slow the build down.
  ...(CF ? { output: 'standalone' } : {}),
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }];
  },
  // The Cloudflare build runs Turbopack, because the Cloudflare-runtime Prisma
  // client imports its query compiler as `.wasm?module` and webpack cannot
  // parse that suffix at all. Turbopack ignores the `webpack()` hook below, so
  // the adapter aliases have to be declared here as well.
  ...(CF ? {
    turbopack: {
      // Relative, not absolute: Turbopack rejects a Windows absolute path here
      // with "windows imports are not implemented yet". Webpack below needs the
      // opposite, an absolute path, because it resolves a relative alias target
      // against the importing module rather than the project root.
      resolveAlias: {
        '@prisma/adapter-better-sqlite3': './src/lib/adapters-unavailable.ts',
        '@prisma/adapter-pg': './src/lib/adapters-unavailable.ts',
      },
    },
  } : {}),
  webpack(config, { isServer, webpack }) {
    if (!CF) {
      // The Cloudflare client ships its query compiler as a `.wasm?module`,
      // a suffix webpack cannot parse. db.ts imports it statically so that
      // neither runtime needs a dynamic import, so the Node build stubs it.
      // Unreachable here: off workerd `getCloudflareContext()` throws and
      // `d1Binding()` returns null.
      //
      // This has to be a module replacement rather than a resolve.alias:
      // Next applies the tsconfig `@/*` paths first, so by the time aliases
      // are consulted the request is already an absolute path and no alias
      // key can match it. NormalModuleReplacementPlugin matches the resolved
      // resource, which is what we actually have.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /[\\/]generated[\\/]prisma-cf[\\/]/,
          CF_CLIENT_STUB,
        ),
      );
    }
    if (CF && isServer) {
      // src/lib/db.ts imports every adapter statically so the Node path keeps
      // working untouched. The Node ones must not reach the Worker bundle:
      // better-sqlite3 is a native module workerd cannot load, and pg opens
      // raw TCP sockets.
      //
      // Aliasing them away is safe because the branch that constructs them is
      // unreachable on workerd - there `getCloudflareContext().env.DB` always
      // yields a binding, and the D1 client is used instead.
      config.resolve.alias = {
        ...config.resolve.alias,
        '@prisma/adapter-better-sqlite3': false,
        '@prisma/adapter-pg': false,
        'better-sqlite3': false,
      };
    }
    return config;
  },
};

export default nextConfig;

// Hands `next dev` the real Cloudflare bindings, local D1 included, so that
// development exercises the deployed code path. Opt in with CF_DEV=1
// (`npm run cf:dev`); the plain `npm run dev` stays on Node and SQLite.
if (process.env.CF_DEV === '1') {
  const { initOpenNextCloudflareForDev } = await import('@opennextjs/cloudflare');
  await initOpenNextCloudflareForDev();
}
