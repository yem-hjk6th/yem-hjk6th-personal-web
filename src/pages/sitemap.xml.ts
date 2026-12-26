import type { APIContext } from 'astro';
import { projects } from '../lib/content';

// Sitemap: the home page and every project page; absolute URLs from the `site` config, no lastmod.
export function GET({ site }: APIContext) {
  const paths = ['/', ...projects.map((p) => `/projects/${p.slug}/`)];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
