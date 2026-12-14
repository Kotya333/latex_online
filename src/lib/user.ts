import { UserPresence } from "./types";

const SCIENTISTS = [
  "Euler",
  "Gauss",
  "Feynman",
  "Curie",
  "Noether",
  "Lovelace",
  "Turing",
  "Ramanujan",
  "Newton",
  "Hawking",
  "Planck",
  "Maxwell",
  "Fermi",
  "Hilbert",
  "Lagrange",
  "Fourier",
];

const COLORS = [
  { color: "#3b82f6", colorLight: "rgba(59, 130, 246, 0.2)" }, // blue
  { color: "#10b981", colorLight: "rgba(16, 185, 129, 0.2)" }, // emerald
  { color: "#8b5cf6", colorLight: "rgba(139, 92, 246, 0.2)" }, // purple
  { color: "#f59e0b", colorLight: "rgba(245, 158, 11, 0.2)" }, // amber
  { color: "#ec4899", colorLight: "rgba(236, 72, 153, 0.2)" }, // pink
  { color: "#06b6d4", colorLight: "rgba(6, 182, 212, 0.2)" },  // cyan
  { color: "#ef4444", colorLight: "rgba(239, 68, 68, 0.2)" },   // red
  { color: "#14b8a6", colorLight: "rgba(20, 184, 166, 0.2)" }, // teal
];

export function getOrCreateUser(): UserPresence {
  if (typeof window === "undefined") {
    return {
      id: "anonymous",
      name: "Collaborator",
      color: COLORS[0].color,
      colorLight: COLORS[0].colorLight,
    };
  }

  const stored = localStorage.getItem("texspace_user");
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed.id && parsed.name && parsed.color) {
        return parsed;
      }
    } catch {
      // parse error, recreate
    }
  }

  const randomName = SCIENTISTS[Math.floor(Math.random() * SCIENTISTS.length)];
  const randomColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  const id = `user-${Math.random().toString(36).substring(2, 9)}`;

  const user: UserPresence = {
    id,
    name: randomName,
    color: randomColor.color,
    colorLight: randomColor.colorLight,
  };

  localStorage.setItem("texspace_user", JSON.stringify(user));
  return user;
}

export function saveUser(user: UserPresence) {
  if (typeof window !== "undefined") {
    localStorage.setItem("texspace_user", JSON.stringify(user));
  }
}
