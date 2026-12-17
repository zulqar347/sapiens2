/**
 * Generated media (Higgsfield). Every entry is optional: when it is null the page
 * falls back to the real-time 3D / CSS version, so the site works before and after generation.
 * Paths are relative (no leading slash) so they also work inside the static export preview.
 * See README.md › Assets for where each file came from.
 */

export type CardMedia = { poster: string; video: string } | null;

export type AvatarMedia = {
  portrait: string;
  idle: string;
  listening: string;
  speaking: string;
  /** optional; falls back to `idle` */
  thinking?: string;
} | null;

/** Hero film: an ambient loop that plays before the first scroll, then a journey scrubbed by scroll (one image per frame).
 *  The journey's first frame matches the loop's shot, so the hand-over has no cut. Frames after the first `journey` ones
 *  are the walk-in (scrubbed while the agent section comes in), and `idle` loops from the walk's last frame once it is in. */
export type HeroFilm = { poster: string; loop: string; frames: { pattern: string; count: number }; journey: number; idle: string | null } | null;

export const media: {
  heroFilm: HeroFilm;
  /** GLB robots, same style; index = role (0 typist, 1 carrier, 2 supervisor). */
  robots: [string | null, string | null, string | null];
  cards: [CardMedia, CardMedia, CardMedia, CardMedia];
  avatar: AvatarMedia;
} = {
  // Higgsfield Minimax 2.3 (loop, text-to-video) + Minimax 2.3 Fast (journey, from the loop's first frame), 2026-12-16; walk-in: Minimax 2.3 from the journey's last frame; idle: Minimax 2.3 Fast from the walk-in at 4.2s (second account)
  heroFilm: { poster: "media/hero/poster.webp", loop: "media/hero/loop.mp4", frames: { pattern: "media/hero/f/%03d.webp", count: 121 }, journey: 71, idle: "media/hero/idle.mp4" },
  robots: [null, null, null],
  cards: [null, null, null, null],
  avatar: null,
};

export const framePath = (pattern: string, i: number) => pattern.replace("%03d", String(i).padStart(3, "0"));
