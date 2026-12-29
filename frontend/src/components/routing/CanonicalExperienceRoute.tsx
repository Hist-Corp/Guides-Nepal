import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import ExperiencePage from '../../pages/ExperiencePage';
import KathmanduExperiencePage from '../../pages/kathmandu/KathmanduExperiencePage';
import { getCanonicalExperienceBySlug } from '../../utils/canonicalExperience';

// Numeric IDs were created separately for each city, so they are not globally
// unique. These are the old global URLs that can be identified unambiguously.
const legacyExperiencePaths: Record<string, string> = {
  '1': '/city/bhaktapur/experience/bhaktapur-heritage-walk',
  '401': '/city/bhaktapur/experience/bhaktapur-heritage-walk',
};

// Legacy global slugs that map onto ported Kathmandu detail pages. Rendered in
// place (rather than redirected) so the original /experience/<slug> URL keeps
// working with the same layout.
const legacyKathmanduSlugs = new Set([
  'kathmandu-buddhism-monks-tour',
  'kathmandu-highlights-hidden-gems',
]);

const canonicalPathFor = (identifier: string) => {
  if (legacyExperiencePaths[identifier]) return legacyExperiencePaths[identifier];

  return getCanonicalExperienceBySlug(identifier)?.path;
};

/** Redirects legacy global experience URLs to their city-owned detail page. */
const CanonicalExperienceRoute: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const canonicalPath = canonicalPathFor(id);

  if (legacyKathmanduSlugs.has(id)) return <KathmanduExperiencePage />;
  return canonicalPath ? <Navigate to={canonicalPath} replace /> : <ExperiencePage />;
};

export default CanonicalExperienceRoute;
