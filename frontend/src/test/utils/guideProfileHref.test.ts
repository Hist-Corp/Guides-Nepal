import { describe, expect, it } from 'vitest';
import { guideProfileHref } from '../../utils/guides';

describe('guideProfileHref', () => {
  it('links the catalog profile a guide actually has', () => {
    expect(guideProfileHref({ slug: 'apicha' })).toBe('/guidesprofile/apicha');
  });

  it('offers no link when the guide has no catalog profile', () => {
    expect(guideProfileHref({ slug: null })).toBeNull();
    expect(guideProfileHref({})).toBeNull();
  });
});
