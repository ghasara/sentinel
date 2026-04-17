/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@sentinel/ui'],
  // typedRoutes reports false positives on static pages during `tsc --noEmit`
  // runs that don't pre-build the app. Dashboard keeps typedRoutes on because
  // the value of catching bad dynamic routes is higher; marketing is static.
  experimental: {},
};

module.exports = nextConfig;
