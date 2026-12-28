// Loads the site text at build time. Projects and publications come from the
// content collections (src/content.config.ts: content/*.yaml checked against
// schemas); profile and experience are read from their YAML files directly.
// All visible copy comes from content/*.yaml; nothing here adds facts.
import fs from 'node:fs';
import path from 'node:path';
import { load as parseYaml } from 'js-yaml';
import { getCollection, type CollectionEntry } from 'astro:content';
import type { Media } from './media';

const dir = path.resolve(process.cwd(), 'content');
const load = <T>(name: string): T => parseYaml(fs.readFileSync(path.join(dir, name), 'utf8')) as T;

export type Link = CollectionEntry<'projects'>['data']['links'][number];
export type Project = Omit<CollectionEntry<'projects'>['data'], 'media'> & { media: Media };
export type Publication = CollectionEntry<'publications'>['data'];
export interface Experience { role: string; org: string; location?: string; years?: string; summary: string }
export interface Profile {
  name: string;
  affiliation: string;
  location: string;
  headlines: { robotics_cv: string; aec_fabrication: string };
  /** Films of the home page by audience id: files under public/media, narrow_src for upright phones. */
  films?: Partial<Record<'robotics-cv' | 'aec-fabrication', { src: string; narrow_src?: string; length: string; title: string }>>;
  bio: string;
  // Fab lab and shop examples for the About section.
  shop?: { heading: string; intro: string; items: { machine: string; made: string; link?: string; note?: string }[]; after?: string };
  contact: { email: string; linkedin: string; github: string; orcid: string };
  education: { degree: string; school: string; years: string; detail?: string }[];
}
type Name = 'projects' | 'publications' | 'presentations' | 'exhibitions';
const entries = async <C extends Name>(c: C): Promise<CollectionEntry<C>['data'][]> => {
  const list = (await getCollection(c)).map((e) => e.data as CollectionEntry<C>['data']).sort((x, y) => x.order - y.order);
  if (!list.length) throw new Error(`content: no ${c} loaded; check the YAML file`);
  return list;
};

export const profile = load<Profile>('profile.yaml');
const built = (await entries('projects')) as Project[];
for (const p of built.filter((q) => q.after)) { built.splice(built.indexOf(p), 1); const k = built.findIndex((q) => q.slug === p.after); if (k < 0) throw new Error(`content.ts: ${p.slug} stands after ${p.after}, which is not there`); built.splice(k + 1, 0, p); }
/** Addresses of older pages whose content stands on another one now (`replaces:` in projects.yaml): from, the page it leads to, and its part. */
export const moved = built.flatMap((p) => (p.replaces ?? []).map(({ slug, to, ids }) => ({ from: slug, page: p, to, ids: { ...Object.fromEntries((p.story ?? []).flatMap((s) => [s.id, ...(s.parts ?? []).map((q) => q.id)]).map((id) => [id, id])), ...ids } })));
export const projects = built.filter((p) => !moved.some((m) => m.from === p.slug));
/** an entry by its slug: a series page shows the live figures of others (`figure_of` in a section) */
export const entryOf = (slug: string): Project | undefined => built.find((p) => p.slug === slug);
const figuresOf = (p: Project) => (p.story ?? []).flatMap((s) => (s.figure_of ? [s.figure_of.project] : []));
/** the series page that shows the figure of this project */
export const seriesOf = (slug: string) => projects.find((p) => figuresOf(p).includes(slug));
/** what the home page, Next and the sitemap list: a project that stands in a series keeps its page and its address, and the series stands for it */
const ORDER = ['vision-guided-pellet-extrusion', 'robotic-printing', 'clay-paste-extruder', 'selected-vdc-work', 'hsr-station-competitions', 'student-work', 'cs-projects', 'mycelium-mineral-panels', 'wood-hygroscopic-ml', 'tachi-miura-bellows']; // others follow in the order of projects.yaml
const rank = (slug: string) => (ORDER.includes(slug) ? ORDER.indexOf(slug) : ORDER.length);
export const catalog = projects.filter((p) => !seriesOf(p.slug)).sort((a, b) => rank(a.slug) - rank(b.slug));
export const experience = load<Experience[]>('experience.yaml');
export const publications = await entries('publications');
export const presentations = await entries('presentations');
export const exhibitions = await entries('exhibitions');

/** Publications a project links to (`publications:` in projects.yaml), in that order. */
export const publicationsFor = (p: Project) =>
  (p.publications ?? []).map((r) => publications.find((x) => x.id === r.id)!);

// The two routes of the home page. What each one shows, and in which order, stands in `routes` below; a project that is in neither list goes by its tags.
export const audiences = [
  {
    id: 'robotics-cv',
    label: 'Robotics and vision',
    headline: profile.headlines.robotics_cv,
    tags: ['robotics', 'cv', 'ml', 'software', '3d'],
  },
  {
    id: 'aec-fabrication',
    label: 'Architecture and construction',
    headline: profile.headlines.aec_fabrication,
    tags: ['aec', 'fabrication', 'design'],
  },
] as const;

export type AudienceId = (typeof audiences)[number]['id'];

// The projects that say most to these readers come first.
const routes: Record<AudienceId, string[]> = {
  'robotics-cv': ['vision-guided-pellet-extrusion', 'robotic-printing', 'cs-projects', 'clay-paste-extruder', 'mycelium-mineral-panels', 'wood-hygroscopic-ml'],
  'aec-fabrication': ['selected-vdc-work', 'hsr-station-competitions', 'clay-paste-extruder', 'student-work', 'mycelium-mineral-panels', 'wood-hygroscopic-ml', 'tachi-miura-bellows'],
};
for (const slug of [...ORDER, ...Object.values(routes).flat()]) if (!built.some((p) => p.slug === slug)) throw new Error(`content.ts: no project ${slug}`);
export const audiencesFor = (p: Project): AudienceId[] =>
  audiences.filter((a) => (Object.values(routes).flat().includes(p.slug) ? routes[a.id].includes(p.slug) : p.tags.some((t) => (a.tags as readonly string[]).includes(t)))).map((a) => a.id);
/** Place of a project in the list of each audience it belongs to. */
export const placesOf = (p: Project) => Object.fromEntries(audiencesFor(p).map((a) => {
  const k = routes[a].indexOf(p.slug);
  return [a, k < 0 ? routes[a].length + projects.indexOf(p) : k];
})) as Partial<Record<AudienceId, number>>;

export const tagLabel: Record<string, string> = {
  robotics: 'Robotics',
  cv: 'Computer vision',
  ml: 'Machine learning',
  software: 'Software',
  '3d': '3D',
  fabrication: 'Fabrication',
  aec: 'AEC',
  design: 'Design',
  sensing: 'Sensing',
};

/** The listing's metadata line: years · place · role. */
export const metaLine = (p: Project) => [p.years, p.meta.place, p.meta.role].filter(Boolean).join(' · ');

/** First sentence of a field, for compact listings. */
export const firstSentence = (s: string) => {
  const m = s.match(/^(.+?[.!?])(\s|$)/);
  return m ? m[1] : s;
};

const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export const contactLinks = [
  { label: 'Email', href: `mailto:${profile.contact.email}`, text: profile.contact.email },
  { label: 'LinkedIn', href: profile.contact.linkedin, text: bare(profile.contact.linkedin) },
  { label: 'GitHub', href: profile.contact.github, text: bare(profile.contact.github) },
  { label: 'ORCID', href: profile.contact.orcid, text: bare(profile.contact.orcid) },
];
