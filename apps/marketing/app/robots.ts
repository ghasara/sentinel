import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_MARKETING_URL ?? 'https://sentinel.example';
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/install/'] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
