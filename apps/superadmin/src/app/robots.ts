import type { MetadataRoute } from 'next';

/** The superadmin is not for search engines (ADM-R3). */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
