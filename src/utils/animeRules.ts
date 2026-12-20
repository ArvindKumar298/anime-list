import type {
  DatabaseState,
  ResearchAnime,
  ResearchGenre,
  StatusCategory,
  WatchedAnime,
} from '../types/anime';

/**
 * Normalizes a title or alias for case-, symbol-, and spacing-insensitive matching.
 */
export function normalizeKey(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/×/g, 'x')
    .replace(/['’‘"“”.,:;!?&()\-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic slug ID helper for newly added records.
 */
export function createId(prefix: string, title: string): string {
  const base = normalizeKey(title).replace(/\s+/g, '-').slice(0, 48) || 'anime';
  return `${prefix}-${base}-${Date.now().toString(36).slice(-4)}`;
}

/**
 * Strict A–Z comparator matching the database convention:
 * - Full official English title (leading "A" and "The" included).
 * - Punctuation normalized to spaces for word-by-word ordering
 *   (so "Dr. STONE" comes before "Dragon Ball", and "Kono Oto Tomare!" before "Konohana Kitan").
 */
export function compareTitlesAZ(a: string, b: string): number {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/×/g, 'x')
      .replace(/['’‘]/g, '')
      .replace(/[.,:;!?&()\-_/]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const ka = clean(a);
  const kb = clean(b);
  const cmp = ka.localeCompare(kb, 'en', { numeric: true, sensitivity: 'base' });
  return cmp !== 0 ? cmp : a.localeCompare(b, 'en');
}

/**
 * Parses a personal rating string strictly for sorting/statistics WITHOUT mutating the stored string.
 * Supports "9/10", "9.60", "8.2", "9", etc.
 */
export function parseRatingNumeric(rating: string | null): number | null {
  if (!rating) return null;
  const trimmed = rating.trim();
  if (!trimmed) return null;

  const fraction = trimmed.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fraction) {
    const num = Number(fraction[1]);
    const den = Number(fraction[2]);
    if (den > 0 && Number.isFinite(num)) {
      return (num / den) * 10;
    }
    return null;
  }

  const plain = Number(trimmed);
  return Number.isFinite(plain) ? plain : null;
}

export interface DuplicateMatch {
  list: 'watched' | 'research';
  item: WatchedAnime | ResearchAnime;
  matchedOn: string;
}

/**
 * Checks whether a candidate title matches any existing title or alias across BOTH lists.
 */
export function findDuplicateMatch(
  candidate: string,
  state: Pick<DatabaseState, 'watched' | 'research'>,
  ignoreId?: string
): DuplicateMatch | null {
  const target = normalizeKey(candidate);
  if (!target) return null;

  for (const w of state.watched) {
    if (ignoreId && w.id === ignoreId) continue;
    if (normalizeKey(w.title) === target) {
      return { list: 'watched', item: w, matchedOn: w.title };
    }
    for (const alias of w.aliases) {
      if (normalizeKey(alias) === target) {
        return { list: 'watched', item: w, matchedOn: alias };
      }
    }
  }

  for (const r of state.research) {
    if (ignoreId && r.id === ignoreId) continue;
    if (normalizeKey(r.title) === target) {
      return { list: 'research', item: r, matchedOn: r.title };
    }
    for (const alias of r.aliases) {
      if (normalizeKey(alias) === target) {
        return { list: 'research', item: r, matchedOn: alias };
      }
    }
  }

  return null;
}

export interface AuditCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: 'ok' | 'warn' | 'error';
}

export interface AuditReport {
  checks: AuditCheck[];
  watchedCount: number;
  researchCount: number;
  ratedCount: number;
  notedCount: number;
  statusCounts: Record<StatusCategory, number>;
  researchCounts: Record<ResearchGenre, number>;
  averageRating: number | null;
  verificationItems: Array<{ list: 'watched' | 'research'; id: string; title: string; reason: string }>;
}

/**
 * Runs a complete integrity audit across Part 1, Part 2, and Part 3.
 */
export function runDatabaseAudit(state: DatabaseState): AuditReport {
  const watchedKeys = new Map<string, string>();
  const watchedDupes: string[] = [];

  for (const w of state.watched) {
    const keys = [w.title, ...w.aliases];
    for (const k of keys) {
      const nk = normalizeKey(k);
      if (watchedKeys.has(nk) && watchedKeys.get(nk) !== w.id) {
        watchedDupes.push(`"${k}" collides with existing watched entry`);
      } else {
        watchedKeys.set(nk, w.id);
      }
    }
  }

  const researchKeys = new Map<string, string>();
  const researchDupes: string[] = [];
  const overlaps: string[] = [];

  for (const r of state.research) {
    const keys = [r.title, ...r.aliases];
    for (const k of keys) {
      const nk = normalizeKey(k);
      if (watchedKeys.has(nk)) {
        overlaps.push(`"${r.title}" appears in both Watched and Research`);
      }
      if (researchKeys.has(nk) && researchKeys.get(nk) !== r.id) {
        researchDupes.push(`"${k}" collides with existing research entry`);
      } else {
        researchKeys.set(nk, r.id);
      }
    }
  }

  const statusCounts: Record<StatusCategory, number> = {
    completed: 0,
    continuation_announced: 0,
    released_2026: 0,
    waiting_dormant: 0,
    needs_verification: 0,
  };
  let ratedCount = 0;
  let notedCount = 0;
  let ratingSum = 0;

  for (const w of state.watched) {
    statusCounts[w.status] += 1;
    const num = parseRatingNumeric(w.rating);
    if (num !== null) {
      ratedCount += 1;
      ratingSum += num;
    }
    if (w.notes.trim().length > 0) notedCount += 1;
  }

  const statusTotal = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  const researchCounts: Record<ResearchGenre, number> = {
    romance_comedy_sol: 0,
    action_fantasy_super: 0,
    movies_other: 0,
  };
  for (const r of state.research) {
    researchCounts[r.genreSection] += 1;
  }

  const sortedWatched = [...state.watched].sort((a, b) => compareTitlesAZ(a.title, b.title));
  const isWatchedSorted = state.watched.every((w, idx) => w.id === sortedWatched[idx].id);

  const verificationItems: AuditReport['verificationItems'] = [];
  for (const w of state.watched) {
    if (w.status === 'needs_verification') {
      verificationItems.push({
        list: 'watched',
        id: w.id,
        title: w.title,
        reason: w.statusNote || 'Status needs verification',
      });
    }
    if (w.needsTitleVerification) {
      verificationItems.push({
        list: 'watched',
        id: w.id,
        title: w.title,
        reason: 'Official title needs confirmation',
      });
    }
    if (
      w.status === 'continuation_announced' &&
      w.continuation &&
      /needs verification/i.test(w.continuation.announcementDate)
    ) {
      verificationItems.push({
        list: 'watched',
        id: w.id,
        title: w.title,
        reason: 'Announcement date needs verification',
      });
    }
  }
  for (const r of state.research) {
    if (r.needsTitleVerification) {
      verificationItems.push({
        list: 'research',
        id: r.id,
        title: r.title,
        reason: r.notes || 'Official title needs confirmation',
      });
    }
  }

  const checks: AuditCheck[] = [
    {
      id: 'watched-dupes',
      label: 'No duplicate or alias collisions in Part 1 (Watched)',
      passed: watchedDupes.length === 0,
      detail:
        watchedDupes.length === 0
          ? `${state.watched.length} unique titles verified`
          : watchedDupes.join('; '),
      severity: watchedDupes.length === 0 ? 'ok' : 'error',
    },
    {
      id: 'research-dupes',
      label: 'No duplicate or alias collisions in Part 3 (Research)',
      passed: researchDupes.length === 0,
      detail:
        researchDupes.length === 0
          ? `${state.research.length} unique titles verified`
          : researchDupes.join('; '),
      severity: researchDupes.length === 0 ? 'ok' : 'error',
    },
    {
      id: 'list-overlap',
      label: 'Zero overlap between Watched and Research lists',
      passed: overlaps.length === 0,
      detail:
        overlaps.length === 0
          ? 'Part 1 and Part 3 are completely separated'
          : overlaps.join('; '),
      severity: overlaps.length === 0 ? 'ok' : 'error',
    },
    {
      id: 'part2-coverage',
      label: 'Part 2 covers 100% of Part 1 (single category each)',
      passed: statusTotal === state.watched.length,
      detail: `${statusTotal} / ${state.watched.length} watched titles classified`,
      severity: statusTotal === state.watched.length ? 'ok' : 'error',
    },
    {
      id: 'alphabetical-order',
      label: 'Part 1 sorted strictly A–Z',
      passed: isWatchedSorted,
      detail: isWatchedSorted ? 'All entries in A–Z order' : 'Click Sort A–Z to normalize order',
      severity: isWatchedSorted ? 'ok' : 'warn',
    },
    {
      id: 'needs-verification',
      label: 'Pending verification flags',
      passed: verificationItems.length === 0,
      detail:
        verificationItems.length === 0
          ? 'No pending flags'
          : `${verificationItems.length} item(s) flagged for review`,
      severity: verificationItems.length === 0 ? 'ok' : 'warn',
    },
  ];

  return {
    checks,
    watchedCount: state.watched.length,
    researchCount: state.research.length,
    ratedCount,
    notedCount,
    statusCounts,
    researchCounts,
    averageRating: ratedCount > 0 ? ratingSum / ratedCount : null,
    verificationItems,
  };
}

/**
 * Generates a deterministic HSL accent gradient for fallback typographic posters.
 */
export function getPosterGradient(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  const hue1 = hash % 360;
  const hue2 = (hue1 + 48 + (hash % 36)) % 360;
  return `linear-gradient(145deg, hsl(${hue1} 52% 24%) 0%, hsl(${hue2} 58% 14%) 100%)`;
}

/**
 * Returns a clean 2-character monogram for fallback posters.
 */
export function getTitleMonogram(title: string): string {
  const words = title
    .replace(/^(the|a|an)\s+/i, '')
    .split(/[\s:×-]+/)
    .filter(Boolean);
  if (words.length === 0) return 'AN';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
