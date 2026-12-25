import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKSPACE_ROOT = 'd:/Stream App/Anime List';
const ARTWORK_PATH = `${WORKSPACE_ROOT}/src/data/seedArtwork.json`;
const DB_MD_PATH = `${WORKSPACE_ROOT}/MASTER_ANIME_DATABASE.md`;
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

function normalizeKey(input) {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/×/g, 'x')
    .replace(/['’‘"“”.,:;!?&()\-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatEnum(v) {
  if (!v) return undefined;
  const u = v.toUpperCase();
  if (u === 'TV' || u === 'OVA' || u === 'ONA') return u;
  if (u === 'TV_SHORT') return 'TV Short';
  return v.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function extractTitlesFromMarkdown(mdPath = DB_MD_PATH) {
  if (!fs.existsSync(mdPath)) return [];
  const md = fs.readFileSync(mdPath, 'utf8');
  const part1 = md.split('# PART 2')[0] || '';
  const part3 = md.split('# PART 3')[1] || '';

  const watched = [...part1.matchAll(/^\|\s*\d+\s*\|\s*([^|]+?)\s*\|/gm)]
    .map((m) => m[1].trim())
    .filter((t) => t !== 'Official English Title');

  const research = [...part3.matchAll(/^\d+\.\s+(.+?)(?:\s+\*\(.*)?$/gm)].map((m) => m[1].trim());
  return [...new Set([...watched, ...research])];
}

export async function fetchMissingArtwork(inputTitles) {
  const titles = (inputTitles && inputTitles.length > 0 ? inputTitles : extractTitlesFromMarkdown()).filter(Boolean);
  if (titles.length === 0) {
    console.log('No titles specified.');
    return 0;
  }

  const artwork = fs.existsSync(ARTWORK_PATH) ? JSON.parse(fs.readFileSync(ARTWORK_PATH, 'utf8')) : {};
  const query = `query ($s: String) { Page(perPage: 8) { media(search: $s, type: ANIME, sort: [SEARCH_MATCH, POPULARITY_DESC]) { id idMal title { romaji english native } coverImage { extraLarge large } bannerImage format episodes status seasonYear source genres averageScore popularity description(asHtml: false) studios(isMain: true) { nodes { name } } } } }`;

  let added = 0;
  for (const title of titles) {
    const key = normalizeKey(title);
    if (artwork[key]?.coverImage) continue;

    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { s: title } }),
    });
    if (!res.ok) {
      console.warn(`Skipped "${title}" (HTTP ${res.status})`);
      continue;
    }
    const json = await res.json();
    const candidates = json?.data?.Page?.media || [];
    if (candidates.length === 0) continue;

    const best =
      candidates.find((m) => normalizeKey(m.title?.english || '') === key) ||
      candidates.find((m) => normalizeKey(m.title?.romaji || '') === key) ||
      candidates.find((m) => m.format === 'TV') ||
      candidates[0];

    artwork[key] = {
      anilistId: best.id,
      malId: best.idMal ?? undefined,
      coverImage: best.coverImage?.extraLarge ?? best.coverImage?.large ?? undefined,
      bannerImage: best.bannerImage ?? undefined,
      romajiTitle: best.title?.romaji ?? undefined,
      englishTitle: best.title?.english ?? undefined,
      nativeTitle: best.title?.native ?? undefined,
      format: formatEnum(best.format),
      episodes: best.episodes ?? null,
      status: formatEnum(best.status),
      seasonYear: best.seasonYear ?? null,
      source: formatEnum(best.source),
      genres: best.genres ?? [],
      studios: best.studios?.nodes?.map((s) => s.name) ?? [],
      anilistScore: best.averageScore ?? null,
      description: best.description
        ? best.description.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim()
        : undefined,
      checkedAt: new Date().toISOString().slice(0, 10),
    };
    added += 1;
    await new Promise((r) => setTimeout(r, 700));
  }

  if (added > 0) {
    fs.writeFileSync(ARTWORK_PATH, JSON.stringify(artwork, null, 2), 'utf8');
  }
  console.log(`Added artwork for ${added} new title(s).`);
  return added;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  fetchMissingArtwork(process.argv.slice(2)).catch((err) => {
    console.error('fetch-missing-artwork failed:', err.message);
    process.exit(1);
  });
}
