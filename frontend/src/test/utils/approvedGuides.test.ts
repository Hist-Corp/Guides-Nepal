import { describe, expect, it } from 'vitest';
import { mergeGuides } from '../../utils/approvedGuides';

const guide = (id: number | string, name: string) => ({ id, name, role: 'Guide' });
const assigned = (id: number | string, name: string) => guide(id, name) as never;

describe('mergeGuides', () => {
  it('keeps one card when the same guide is listed twice', () => {
    expect(mergeGuides([guide(2, 'Sujal'), guide(2, 'Sujal')], [])).toHaveLength(1);
  });

  it('matches by name when the two sources use different ids', () => {
    expect(mergeGuides([guide(2, 'Sujal')], [assigned(7, '  sujal ')])).toHaveLength(1);
  });

  it('keeps guides who are different people', () => {
    const merged = mergeGuides([guide(2, 'Sujal')], [assigned(9, 'Ram LAang')]);
    expect(merged.map((g) => g.name)).toEqual(['Sujal', 'Ram LAang']);
  });
});
