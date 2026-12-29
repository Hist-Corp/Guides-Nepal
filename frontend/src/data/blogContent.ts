/**
 * Full-length blog post content keyed by slug.
 *
 * Each entry is a complete article for the /blog/:slug detail page. The
 * listing page shows only the excerpt; the detail page renders the full body.
 *
 * Body format is a lightweight markdown subset parsed by BlogDetailPage:
 * `## ` / `### ` headings (h2 builds the "In this guide" TOC), `> ` tip
 * callouts, `- ` / `1. ` lists, `**bold**`, and standalone image lines:
 * `![alt text](image-url "Optional caption")`.
 *
 * Individual blog contents live in ./blogs/ to keep each file manageable.
 */

export interface BlogFullContent {
  [slug: string]: string;
}

import { hiddenGemsKathmandu } from './blogs/hidden-gems-kathmandu';
import { foodieGuideNewariCuisine } from './blogs/foodie-guide-newari-cuisine';
import { pokharaBeyondTouristTrail } from './blogs/pokhara-beyond-tourist-trail';
import { sustainableTravelNepalGuide } from './blogs/sustainable-travel-nepal-guide';
import { bhaktapurWalkingLivingHistory } from './blogs/bhaktapur-walking-living-history';
import { howToBecomeLocalGuideNepal } from './blogs/how-to-become-local-guide-nepal';
import { bardiyaNationalPark } from './blogs/bardiya-national-park';

export const blogFullContent: BlogFullContent = {
  'hidden-gems-kathmandu': hiddenGemsKathmandu,
  'foodie-guide-newari-cuisine': foodieGuideNewariCuisine,
  'pokhara-beyond-tourist-trail': pokharaBeyondTouristTrail,
  'sustainable-travel-nepal-guide': sustainableTravelNepalGuide,
  'bhaktapur-walking-living-history': bhaktapurWalkingLivingHistory,
  'how-to-become-local-guide-nepal': howToBecomeLocalGuideNepal,
  'bardiya-national-park': bardiyaNationalPark,
};

export function getBlogFaqs(content: string): { question: string; answer: string }[] {
  if (!content) return [];
  const faqs: { question: string; answer: string }[] = [];
  const lines = content.split('\n');
  let current: { question: string; answer: string } | null = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(q\d?[:\.]|\*\*q\*\*|question:)/i.test(trimmed)) {
      if (current) faqs.push(current);
      current = { question: trimmed.replace(/^(q\d?[:\.]|\*\*q\*\*|question:)/i, '').trim(), answer: '' };
    } else if (/^(a\d?[:\.]|\*\*a\*\*|answer:)/i.test(trimmed)) {
      if (current) current.answer = trimmed.replace(/^(a\d?[:\.]|\*\*a\*\*|answer:)/i, '').trim();
    } else if (current && trimmed) {
      current.answer = current.answer ? current.answer + ' ' + trimmed : trimmed;
    }
  }
  if (current) faqs.push(current);
  return faqs;
}
