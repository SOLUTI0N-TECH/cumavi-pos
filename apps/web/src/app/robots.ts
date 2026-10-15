import type { MetadataRoute } from 'next';

/** Stores are public; the business panel is not for search engines (PAN-S6). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/panel/' },
  };
}
