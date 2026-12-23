/** Split comma- or newline-separated text into trimmed, non-empty capsule items. */
export const splitCapsules = (value: string): string[] =>
  value
    .split(/[,\r\n]+/)
    .map((item) => item.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean);

/** Join capsule items for editing in one input. */
export const joinCapsules = (items: string[]): string => items.join(', ');
