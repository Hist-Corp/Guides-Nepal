/**
 * Full-length blog post content keyed by slug.
 *
 * Each entry is a complete article for the /blog/:slug detail page. The
 * listing page shows only the excerpt; the detail page renders the full body.
 *
 * Body format is a lightweight markdown subset parsed by BlogDetailPage:
 * `## ` / `### ` headings (h2 builds the "In this guide" TOC), `> ` tip
 * callouts, `- ` / `1. ` lists, `**bold**`, `[link text](/internal-path)`,
 * and standalone image lines:
 * `![alt text](image-url "Optional caption")`.
 *
 * Individual blog contents live in ./blogs/ to keep each file manageable.
 */

export interface BlogFullContent {
  [slug: string]: string;
}

export interface BlogFaq {
  question: string;
  answer: string;
}

import { hiddenGemsKathmandu } from './blogs/hidden-gems-kathmandu';
import { foodieGuideNewariCuisine } from './blogs/foodie-guide-newari-cuisine';
import { pokharaBeyondTouristTrail } from './blogs/pokhara-beyond-tourist-trail';
import { sustainableTravelNepalGuide } from './blogs/sustainable-travel-nepal-guide';
import { bhaktapurWalkingLivingHistory } from './blogs/bhaktapur-walking-living-history';
import { howToBecomeLocalGuideNepal } from './blogs/how-to-become-local-guide-nepal';
import { bardiyaNationalPark } from './blogs/bardiya-national-park';
import { completeNepalTravelGuide } from './blogs/complete-nepal-travel-guide';
import { bestPlacesToVisitInNepal } from './blogs/best-places-to-visit-in-nepal';
import { bestTimeToVisitNepal } from './blogs/best-time-to-visit-nepal';
import { whyHireLocalGuideInNepal } from './blogs/why-hire-local-guide-in-nepal';

export const blogFullContent: BlogFullContent = {
  'complete-nepal-travel-guide': completeNepalTravelGuide,
  'best-places-to-visit-in-nepal': bestPlacesToVisitInNepal,
  'best-time-to-visit-nepal': bestTimeToVisitNepal,
  'why-hire-local-guide-in-nepal': whyHireLocalGuideInNepal,
  'hidden-gems-kathmandu': hiddenGemsKathmandu,
  'foodie-guide-newari-cuisine': foodieGuideNewariCuisine,
  'pokhara-beyond-tourist-trail': pokharaBeyondTouristTrail,
  'sustainable-travel-nepal-guide': sustainableTravelNepalGuide,
  'bhaktapur-walking-living-history': bhaktapurWalkingLivingHistory,
  'how-to-become-local-guide-nepal': howToBecomeLocalGuideNepal,
  'bardiya-national-park': bardiyaNationalPark,
};

/** Pull visible FAQ pairs from a markdown article's FAQ section. */
export function getBlogFaqs(raw: string): BlogFaq[] {
  const lines = raw.split('\n');
  const faqs: BlogFaq[] = [];
  let inFaq = false;
  let current: BlogFaq | null = null;

  const flush = () => {
    if (current?.question && current.answer.trim()) {
      faqs.push({ question: current.question, answer: current.answer.trim() });
    }
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === '## Frequently Asked Questions') {
      inFaq = true;
      continue;
    }
    if (!inFaq) continue;
    if (line.startsWith('## ')) {
      flush();
      break;
    }
    if (!line) continue;
    const question = line.match(/^\*\*(.+?)\*\*$/);
    if (question) {
      flush();
      current = { question: question[1].trim(), answer: '' };
      continue;
    }
    if (current) {
      current.answer = current.answer ? `${current.answer} ${line}` : line;
    }
  }
  flush();
  return faqs;
}
