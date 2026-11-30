/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Docker production image uses Next.js standalone output.
  ...(process.env.ACMS_CLOUDFLARE_BUILD === '1' ? {} : {output: 'standalone'}),
  reactStrictMode: true,
  // دسترسی از گوشی/دستگاه دیگر در شبکهٔ محلی هنگام توسعه (ACMS_DEV_ORIGINS را scripts/dev-phone.mjs پر می‌کند).
  allowedDevOrigins: (process.env.ACMS_DEV_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  async headers() {
    return [{source: '/sw.js', headers: [{key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate'}, {key: 'Service-Worker-Allowed', value: '/'}]}];
  },
  // instrumentation.ts در Next.js 15 پایدار است و به فلگ experimental نیاز ندارد.
};
export default nextConfig;
