import type { ExternalMetadata } from '../types/anime';
import { normalizeKey } from '../utils/animeRules';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const JIKAN_ENDPOINT = 'https://api.jikan.moe/v4';

const ANILIST_QUERY = `
query ($search: String) {
  Page(perPage: 10) {
    media(search: $search, type: ANIME, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
      id
      idMal
      title {
        romaji
        english
        native
      }
      coverImage {
        extraLarge
        large
      }
      bannerImage
      format
      episodes
      status
      seasonYear
      source
      genres
      averageScore
      popularity
      description(asHtml: false)
      studios(isMain: true) {
        nodes {
          name
        }
      }
    }
  }
}
`;

function sanitizeDescription(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatEnumLabel(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const upper = value.toUpperCase();
  if (upper === 'TV' || upper === 'OVA' || upper === 'ONA') return upper;
  if (upper === 'TV_SHORT') return 'TV Short';
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

interface AniListMedia {
  id: number;
  idMal?: number | null;
  title?: { romaji?: string | null; english?: string | null; native?: string | null };
  coverImage?: { extraLarge?: string | null; large?: string | null };
  bannerImage?: string | null;
  format?: string | null;
  episodes?: number | null;
  status?: string | null;
  seasonYear?: number | null;
  source?: string | null;
  genres?: string[];
  averageScore?: number | null;
  popularity?: number | null;
  description?: string | null;
  studios?: { nodes?: Array<{ name: string }> };
}

interface AniListResponse {
  data?: {
    Page?: {
      media?: AniListMedia[];
    };
  };
}

interface JikanAnimeResponse {
  data?: {
    mal_id: number;
    score?: number | null;
    members?: number | null;
    images?: { jpg?: { large_image_url?: string } };
  };
}

/**
 * Picks the best matching AniList entry so main TV series / exact movies beat spin-off mini-shorts.
 */
function pickBestMedia(query: string, candidates: AniListMedia[]): AniListMedia | undefined {
  if (candidates.length === 0) return undefined;
  const qNorm = normalizeKey(query);

  const formatWeight = (fmt: string | null | undefined): number => {
    switch (fmt) {
      case 'TV':
        return 220;
      case 'MOVIE':
        return 140;
      case 'ONA':
        return 40;
      case 'OVA':
      case 'SPECIAL':
        return 10;
      case 'TV_SHORT':
        return -60;
      default:
        return 0;
    }
  };

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const m of candidates) {
    let score = formatWeight(m.format);
    const eng = normalizeKey(m.title?.english ?? '');
    const rom = normalizeKey(m.title?.romaji ?? '');

    if (eng === qNorm || rom === qNorm) {
      score += 1000;
    } else if (
      (eng && (eng.startsWith(qNorm) || qNorm.startsWith(eng))) ||
      (rom && (rom.startsWith(qNorm) || qNorm.startsWith(rom)))
    ) {
      score += 320;
    } else if ((eng && eng.includes(qNorm)) || (rom && rom.includes(qNorm))) {
      score += 120;
    }

    // Penalize obvious sequels/mini-extras when searching base title without part/season keyword
    if (
      !/\b(part|season|cour|mini|special|ova|ona)\b/i.test(query) &&
      /\b(part\s+\d+|mini anime|mahou)\b/i.test(`${m.title?.english ?? ''} ${m.title?.romaji ?? ''}`)
    ) {
      score -= 180;
    }

    // Popularity tiebreaker (capped so exact matches still dominate)
    score += Math.min((m.popularity ?? 0) / 5000, 120);

    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  return best;
}

export async function fetchAniListMetadata(
  title: string,
  signal?: AbortSignal
): Promise<ExternalMetadata> {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: ANILIST_QUERY, variables: { search: title } }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`AniList HTTP ${res.status}`);
  }

  const json = (await res.json()) as AniListResponse;
  const candidates = json.data?.Page?.media ?? [];
  const media = pickBestMedia(title, candidates);
  if (!media) {
    throw new Error(`No AniList match found for "${title}"`);
  }

  const today = new Date().toISOString().slice(0, 10);

  return {
    anilistId: media.id,
    malId: media.idMal ?? undefined,
    coverImage: media.coverImage?.extraLarge ?? media.coverImage?.large ?? undefined,
    bannerImage: media.bannerImage ?? undefined,
    romajiTitle: media.title?.romaji ?? undefined,
    englishTitle: media.title?.english ?? undefined,
    nativeTitle: media.title?.native ?? undefined,
    format: formatEnumLabel(media.format),
    episodes: media.episodes ?? null,
    status: formatEnumLabel(media.status),
    seasonYear: media.seasonYear ?? null,
    source: formatEnumLabel(media.source),
    genres: media.genres ?? [],
    studios: media.studios?.nodes?.map((s) => s.name) ?? [],
    anilistScore: media.averageScore ?? null,
    description: sanitizeDescription(media.description),
    checkedAt: today,
  };
}

export async function fetchJikanScore(
  malId: number,
  signal?: AbortSignal
): Promise<{ malScore: number | null; malMembers: number | null; fallbackCover?: string }> {
  const res = await fetch(`${JIKAN_ENDPOINT}/anime/${malId}`, { signal });
  if (!res.ok) {
    throw new Error(`Jikan HTTP ${res.status}`);
  }
  const json = (await res.json()) as JikanAnimeResponse;
  return {
    malScore: json.data?.score ?? null,
    malMembers: json.data?.members ?? null,
    fallbackCover: json.data?.images?.jpg?.large_image_url,
  };
}

/**
 * Fetches AniList metadata first, then optionally enriches with MAL score via Jikan.
 * Never throws on Jikan failure so AniList results always remain usable.
 */
export async function fetchFullMetadata(
  title: string,
  options?: { includeJikan?: boolean; signal?: AbortSignal }
): Promise<ExternalMetadata> {
  const meta = await fetchAniListMetadata(title, options?.signal);

  if (options?.includeJikan !== false && meta.malId) {
    try {
      const jikan = await fetchJikanScore(meta.malId, options?.signal);
      meta.malScore = jikan.malScore;
      meta.malMembers = jikan.malMembers;
      if (!meta.coverImage && jikan.fallbackCover) {
        meta.coverImage = jikan.fallbackCover;
      }
    } catch {
      // Keep AniList data intact if Jikan rate-limits or fails
    }
  }

  return meta;
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
