import { useState } from 'react';
import { HeadingWords } from '../components/HeadingWords';
import { githubRepositories } from '../content/githubRepositories';
import { portfolioContent } from '../content/realPortfolio';
import { ProjectCard } from '../components/ProjectCard';

export function ProjectsPage() {
  const [query, setQuery] = useState('');
  const { projects, links } = portfolioContent;
  const [featuredProject, ...supportingProjects] = projects;
  const caseStudyRepositories = new Set(projects.map((project) => project.repositoryUrl ?? project.url));
  const moreRepositories = githubRepositories
    .map((repository) => ({ ...repository, url: `${links.github}/${repository.name}` }))
    .filter(({ url }) => !caseStudyRepositories.has(url));

  const searchTerm = query.trim().toLowerCase();
  const matches = moreRepositories.filter(({ name, description, language }) =>
    [name, description, language].some(value => value?.toLowerCase().includes(searchTerm))
  );

  return (
    <div className="portfolio-page portfolio-frame projects-page-container">
      <header className="portfolio-cell page-intro-header">
        <h1 className="page-main-title"><HeadingWords>Projects</HeadingWords></h1>
      </header>

      <section className="portfolio-row projects-featured-section" aria-label="Featured project">
        <ProjectCard project={featuredProject} variant="featured" />
      </section>

      <section className="portfolio-row projects-supporting-section" aria-label="Supporting projects">
        <div className="projects-supporting-grid">
          {supportingProjects.map((project) => (
            <div className="project-grid-panel" key={project.slug}>
              <ProjectCard project={project} variant="full" />
            </div>
          ))}
        </div>
      </section>

      <section className="portfolio-row" aria-labelledby="github-projects-heading">
        <header className="portfolio-cell projects-repository-heading">
          <h2 id="github-projects-heading" className="portfolio-section-heading"><HeadingWords>More on GitHub</HeadingWords></h2>
          <input
            className="projects-repository-search"
            type="search"
            aria-label="Search GitHub projects by name, description, or language"
            placeholder="Search by name, description, or language"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
          <p role="status" className="projects-repository-status">
            {matches.length === 0 ? 'No matching projects. Try another search.' :
              `${matches.length} ${matches.length === 1 ? 'project' : 'projects'}`}
          </p>
        </header>
        <ul className="projects-supporting-grid projects-repository-grid" role="list">
          {matches.map(({ name, url, description, language, fork, archived }) => {
            const metadata = [language, fork && 'Fork', archived && 'Archived'].filter(Boolean).join(' · ');
            return (
              <li className="portfolio-cell project-repository-cell" key={name}>
                <h3 className="card-title project-repository-title">
                  <a className="card-title-link" href={url} target="_blank" rel="noreferrer">
                    {name} <span aria-hidden="true">↗</span>
                  </a>
                </h3>
                {description && <p className="card-description">{description}</p>}
                {metadata && <p className="card-meta-row">{metadata}</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
