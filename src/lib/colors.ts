/**
 * Shared cursor color palette (used by server on registration and by client UI).
 */
export interface CursorColor {
  color: string;
  colorLight: string;
  label: string;
}

export const CURSOR_COLORS: CursorColor[] = [
  { color: "#3b82f6", colorLight: "rgba(59, 130, 246, 0.2)", label: "Blue" },
  { color: "#10b981", colorLight: "rgba(16, 185, 129, 0.2)", label: "Emerald" },
  { color: "#8b5cf6", colorLight: "rgba(139, 92, 246, 0.2)", label: "Purple" },
  { color: "#f59e0b", colorLight: "rgba(245, 158, 11, 0.2)", label: "Amber" },
  { color: "#ec4899", colorLight: "rgba(236, 72, 153, 0.2)", label: "Pink" },
  { color: "#06b6d4", colorLight: "rgba(6, 182, 212, 0.2)", label: "Cyan" },
  { color: "#ef4444", colorLight: "rgba(239, 68, 68, 0.2)", label: "Red" },
  { color: "#14b8a6", colorLight: "rgba(20, 184, 166, 0.2)", label: "Teal" },
];

export function isKnownCursorColor(color: string): boolean {
  return CURSOR_COLORS.some((c) => c.color === color);
}

/**
 * Converts "#rrggbb" into "rgba(r, g, b, alpha)". Falls back to a translucent
 * version of the default blue if the input is not a hex color.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const r = parseInt(match[1], 16);
  const g = parseInt(match[2], 16);
  const b = parseInt(match[3], 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function colorLightFor(color: string): string {
  const known = CURSOR_COLORS.find((c) => c.color === color);
  if (known) return known.colorLight;
  return hexToRgba(color, 0.2);
}
