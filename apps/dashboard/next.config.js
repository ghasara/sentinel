/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@sentinel/ui', '@sentinel/types'],
  experimental: {
    typedRoutes: true,
  },
};

module.exports = nextConfig;
