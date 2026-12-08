import { useEffect, useState } from 'react';
import type { ExperienceAgency } from '../services/agenciesApi';

interface AgencySelectableGuide {
  id: number | string;
}

/**
 * The traveller's agency choice in "Who you'll meet".
 *
 * Choosing an agency also selects one of its guides, so the calendar, price
 * and booking keep working unchanged, and the agency travels with the booking.
 * The choice is dropped as soon as availability moves the traveller to a guide
 * outside the agency, so a booking is never sent with a mismatched pair.
 */
export function useAgencySelection({
  guides,
  selectedGuideId,
  onSelectGuide,
  resetKey,
}: {
  /** Guides the traveller can book on this page, in display order. */
  guides: readonly AgencySelectableGuide[];
  selectedGuideId: number | string | null;
  onSelectGuide: (id: number | string) => void;
  /** Changing this (for example the experience slug) drops the current agency. */
  resetKey?: unknown;
}) {
  const [selectedAgency, setSelectedAgency] = useState<ExperienceAgency | null>(null);

  useEffect(() => {
    setSelectedAgency(null);
  }, [resetKey]);

  // If availability moves the traveller to a guide outside the chosen agency,
  // drop the agency so the booking is not sent with a mismatched pair.
  useEffect(() => {
    if (
      selectedAgency &&
      selectedGuideId !== null &&
      selectedGuideId !== undefined &&
      !selectedAgency.guide_ids.includes(Number(selectedGuideId))
    ) {
      setSelectedAgency(null);
    }
  }, [selectedAgency, selectedGuideId]);

  const selectAgency = (agency: ExperienceAgency | null) => {
    setSelectedAgency(agency);
    if (!agency) return;
    const match = guides.find((guide) => agency.guide_ids.includes(Number(guide.id)));
    if (match) onSelectGuide(match.id);
  };

  return { selectedAgency, selectAgency };
}
