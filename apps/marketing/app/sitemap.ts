import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_MARKETING_URL ?? 'https://sentinel.example';
  const now = new Date().toISOString();
  return ['/', '/how-it-works', '/security', '/pricing'].map((p) => ({
    url: `${base}${p}`,
    lastModified: now,
  }));
}
