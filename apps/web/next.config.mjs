/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Lets a verification build run beside a dev server without sharing .next.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  // QFast markets to restaurants only. Non-restaurant industry pages point to the restaurant page.
  // (Existing non-restaurant businesses keep their guest pages under /c and /b.)
  async redirects() {
    return ['/clinics', '/salons', '/diagnostics', '/service-centres', '/industries', '/for-business'].map((source) => ({
      source,
      destination: '/restaurants',
      permanent: false,
    }));
  },
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
