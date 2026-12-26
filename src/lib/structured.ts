// Structured data for search engines (schema.org, JSON-LD): whose site this is, which pages belong to it and which papers.
// It ties the name to ORCID, LinkedIn and the DOIs, since many people are called Ye Ma. Every fact comes from content/*.yaml and is on the page too.
import { profile, publications, publicationsFor, tagLabel, type Project, type Publication } from './content';

const graph = (...nodes: object[]) => ({ '@context': 'https://schema.org', '@graph': nodes });
const person = (site: URL) => ({ '@type': 'Person', '@id': new URL('/#person', site).href, name: profile.name, url: new URL('/', site).href });
const website = (site: URL) => ({ '@type': 'WebSite', '@id': new URL('/#website', site).href, name: profile.name, url: new URL('/', site).href }); // the name that Google shows above a result

/** "Datta, I., Ma, Y., & Baharlou, E." -> I. Datta, the owner of the site, E. Baharlou */
const authors = (list: string, site: URL) => [...list.matchAll(/([^\s,&][^,&]*), ((?:[A-Z]\.\s?)+)/g)].map(([, last, first]) => {
  const name = `${first.trim()} ${last}`;
  return name === 'Y. Ma' ? person(site) : { '@type': 'Person', name };
});
const article = (x: Publication, site: URL) => ({
  '@type': 'ScholarlyArticle', name: x.title.replace(' [sic]', ''), author: authors(x.authors, site), datePublished: String(x.year), ...(x.url && { url: x.url }),
});
const papers = (list: Publication[], site: URL) => list.filter((x) => x.type !== 'patent').map((x) => article(x, site));

export function homeData(site: URL) {
  const [jobTitle, school, university] = profile.affiliation.split(', ');
  return graph(
    website(site),
    {
      ...person(site), description: profile.headlines.robotics_cv, jobTitle,
      affiliation: { '@type': 'CollegeOrUniversity', name: university, department: { '@type': 'Organization', name: school } },
      alumniOf: profile.education.filter((e) => !e.years.includes('present')).map((e) => ({ '@type': 'CollegeOrUniversity', name: e.school.split(', ')[0] })),
      sameAs: [profile.contact.linkedin, profile.contact.github, profile.contact.orcid],
    },
    ...papers(publications, site),
  );
}

/** The page is by the owner; who made the project stands in its credits. */
export const projectData = (p: Project, description: string, image: string | undefined, site: URL) => graph({
  '@type': 'WebPage', url: new URL(`/projects/${p.slug}/`, site).href, name: p.title, description, inLanguage: 'en-US',
  ...(image && { image: new URL(image, site).href }), keywords: p.tags.map((t) => tagLabel[t] ?? t), author: person(site), isPartOf: website(site),
  ...(p.publications && { citation: papers(publicationsFor(p), site) }),
});
