/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@sentinel/ui'],
  experimental: {
    typedRoutes: true,
  },
};

module.exports = nextConfig;
