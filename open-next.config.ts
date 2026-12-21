import { defineCloudflareConfig } from '@opennextjs/cloudflare';

/**
 * Default overrides only.
 *
 * No incremental cache is configured: every route in this application is
 * dynamic (`export const dynamic = 'force-dynamic'` on all 20 API routes, and
 * the pages are client-rendered against them), so there is no ISR output for
 * an R2 cache to hold. Adding one would be cost and complexity for nothing.
 */
export default defineCloudflareConfig();
