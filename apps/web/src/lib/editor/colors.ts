/**
 * Fixed 8-color cursor palette for collaborative presence.
 * Assigned by join order rotation (index % CURSOR_COLORS.length).
 * Index 5 (Violet #8b5cf6) is reserved for AI Peer (PRES-04, v2 scope).
 * All colors pass WCAG AA contrast against oklch(0.145 0 0) background.
 */
export const CURSOR_COLORS = [
  { name: 'Indigo', hex: '#6366f1' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Sky', hex: '#0ea5e9' },
  { name: 'Violet', hex: '#8b5cf6' },
  { name: 'Orange', hex: '#f97316' },
  { name: 'Teal', hex: '#14b8a6' },
] as const

/** AI_PEER_COLOR_INDEX is reserved — skip it when assigning to human users. */
export const AI_PEER_COLOR_INDEX = 5

/**
 * Get a cursor color for a human user by join-order index.
 * Skips index 5 (Violet) which is reserved for the AI peer.
 */
export function getColorForIndex(index: number): string {
  // Build filtered palette excluding AI peer color
  const humanColors = CURSOR_COLORS.filter((_, i) => i !== AI_PEER_COLOR_INDEX)
  return humanColors[index % humanColors.length].hex
}
