/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Docker production image uses Next.js standalone output.
  output: 'standalone',
  reactStrictMode: true,
  async headers() {
    return [{source: '/sw.js', headers: [{key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate'}, {key: 'Service-Worker-Allowed', value: '/'}]}];
  },
  // instrumentation.ts در Next.js 15 پایدار است و به فلگ experimental نیاز ندارد.
};
export default nextConfig;
