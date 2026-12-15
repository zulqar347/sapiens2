/**
 * Generated media (Higgsfield). Every entry is optional: when it is null the page
 * falls back to the real-time 3D / CSS version, so the site works before and after generation.
 * Paths are relative (no leading slash) so they also work inside the static export preview.
 * See README.md › Assets for where each file came from.
 */

/** Fractional rect [x, y, w, h] of the tray's footprint inside an image (0..1). */
export type Rect = [number, number, number, number];

export type CardMedia = { poster: string; video: string } | null;

export type AvatarMedia = {
  portrait: string;
  idle: string;
  listening: string;
  speaking: string;
  /** optional; falls back to `idle` */
  thinking?: string;
} | null;

export const media: {
  heroPoster: { src: string; trayRect: Rect } | null;
  /** Scroll-scrubbed image sequence of the tray opening (one image per frame). */
  trayFrames: { pattern: string; count: number; trayRect: Rect } | null;
  /** GLB robots, same style; index = role (0 typist, 1 carrier, 2 supervisor). */
  robots: [string | null, string | null, string | null];
  cards: [CardMedia, CardMedia, CardMedia, CardMedia];
  avatar: AvatarMedia;
} = {
  heroPoster: null,
  trayFrames: null,
  robots: [null, null, null],
  cards: [null, null, null, null],
  avatar: null,
};

export const framePath = (pattern: string, i: number) => pattern.replace("%03d", String(i).padStart(3, "0"));
