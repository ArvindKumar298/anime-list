import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchMissingArtwork } from './fetch-missing-artwork.mjs';

const WORKSPACE_ROOT = 'd:/Stream App/Anime List';
const GIST_ID = process.env.ANIME_GIST_ID || '313421a7bcb416e3be3dd6ad10ca78dc';
const GIST_JSON_FILE = 'master-anime-database.json';
const GIST_MD_FILE = 'MASTER_ANIME_DATABASE.md';
const GITHUB_API_BASE = 'https://api.github.com';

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

function compareTitlesAZ(a, b) {
  const clean = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/×/g, 'x')
      .replace(/['’‘]/g, '')
      .replace(/[.,:;!?&()\-_/]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const cmp = clean(a).localeCompare(clean(b), 'en', { numeric: true, sensitivity: 'base' });
  return cmp !== 0 ? cmp : String(a).localeCompare(String(b), 'en');
}

function createId(prefix, title) {
  const base = normalizeKey(title).replace(/\s+/g, '-').slice(0, 48) || 'anime';
  return `${prefix}-${base}-${Date.now().toString(36).slice(-4)}`;
}

function findEntry(list, title, aliases = []) {
  const keys = new Set([title, ...aliases].map(normalizeKey).filter(Boolean));
  return list.find((item) => {
    const itemKeys = [item.title, ...(item.aliases || [])].map(normalizeKey);
    return itemKeys.some((k) => keys.has(k));
  });
}

export function renderMarkdown(state) {
  const watchedSorted = [...state.watched].sort((a, b) => compareTitlesAZ(a.title, b.title));
  const rated = watchedSorted.filter((w) => w.rating && String(w.rating).trim().length > 0);
  const noted = watchedSorted.filter((w) => w.notes && w.notes.trim().length > 0);
  const byStatus = (s) => watchedSorted.filter((w) => w.status === s);

  const cat1 = byStatus('completed');
  const cat2 = byStatus('continuation_announced');
  const cat3 = byStatus('released_2026');
  const cat4 = byStatus('waiting_dormant');
  const verify = byStatus('needs_verification');

  const lines = [
    '# MASTER ANIME DATABASE – PERSONAL TRACKING SYSTEM',
    '',
    `**Last updated:** ${state.lastUpdated}  `,
    `**Last status verification (Part 2):** ${state.lastStatusCheck}  `,
    '**Sorting rule:** Strict A–Z by full official English title (including leading articles `A` and `The`, ignoring case/punctuation; word-by-word for abbreviations).',
    '',
    '---',
    '',
    '# PART 1 – ENTIRE WATCHED LIST',
    '',
    `**Verified unique count:** ${watchedSorted.length} titles`,
    '',
    '## 1.1 Current watched anime (A–Z)',
    '',
    '| # | Official English Title | Personal Rating | Personal Notes | Seasons / Info |',
    '|---:|---|---:|---|---|',
    ...watchedSorted.map(
      (w, idx) =>
        `| ${idx + 1} | ${w.title} | ${w.rating ?? '—'} | ${w.notes || '—'} | ${w.seasonsInfo || '—'} |`
    ),
    '',
    '## 1.2 Existing personal ratings (exact formats preserved)',
    '',
    '| Anime | Rating |',
    '|---|---:|',
    ...rated.map((w) => `| ${w.title} | ${w.rating} |`),
    '',
    '## 1.3 Existing personal notes',
    '',
    ...noted.map((w) => `- **${w.title}:** ${w.notes}`),
    '',
    '---',
    '',
    '# PART 2 – WATCHED ANIME STATUS CLASSIFICATION',
    '',
    `**Checked on:** ${state.lastStatusCheck}  `,
    `**Coverage check:** ${cat1.length} (Cat 1) + ${cat2.length} (Cat 2) + ${cat3.length} (Cat 3) + ${cat4.length} (Cat 4) + ${verify.length} (Needs verification) = **${cat1.length + cat2.length + cat3.length + cat4.length + verify.length} / ${watchedSorted.length} watched titles**.`,
    '',
    `## CATEGORY 1 – STORY / ANIME COMPLETED (${cat1.length})`,
    '',
    ...cat1.map((w, idx) => `${idx + 1}. **${w.title}**${w.statusNote ? ` — ${w.statusNote}` : ''}`),
    '',
    `## CATEGORY 2 – OFFICIAL CONTINUATION ANNOUNCED (${cat2.length})`,
    '',
    '| # | Anime Title | Announced Continuation | Announcement Date | Expected Release Date | Production Status |',
    '|---:|---|---|---|---|---|',
    ...cat2.map((w, idx) => {
      const c = w.continuation;
      return `| ${idx + 1} | ${w.title} | ${c?.announcedContinuation ?? w.statusNote ?? 'TBA'} | ${c?.announcementDate ?? 'Needs verification'} | ${c?.expectedReleaseDate ?? 'TBA'} | ${c?.productionStatus ?? 'Announced'} |`;
    }),
    '',
    `## CATEGORY 3 – RELEASED IN 2026, NO CONTINUATION ANNOUNCED (${cat3.length})`,
    '',
    ...cat3.map((w, idx) => `${idx + 1}. **${w.title}**${w.statusNote ? ` — ${w.statusNote}` : ''}`),
    '',
    `## CATEGORY 4 – WAITING / DORMANT (${cat4.length})`,
    '',
    ...cat4.map((w, idx) => `${idx + 1}. **${w.title}**${w.statusNote ? ` — ${w.statusNote}` : ''}`),
    '',
    `## NEEDS VERIFICATION (${verify.length})`,
    '',
    ...(verify.length === 0
      ? ['- None.']
      : verify.map((w) => `- **${w.title}** — ${w.statusNote}`)),
    '',
    '---',
    '',
    '# PART 3 – ANIME RESEARCH LIST',
    '',
    `**Verified count:** ${state.research.length} titles`,
  ];

  const genreLabels = {
    romance_comedy_sol: 'Romance / Comedy / Slice of Life',
    action_fantasy_super: 'Action / Fantasy / Adventure / Supernatural',
    movies_other: 'Movies / Other Genres',
  };

  for (const genre of ['romance_comedy_sol', 'action_fantasy_super', 'movies_other']) {
    const items = state.research
      .filter((r) => r.genreSection === genre)
      .sort((a, b) => compareTitlesAZ(a.title, b.title));
    lines.push('', `## ${genreLabels[genre]} (${items.length})`, '');
    items.forEach((r, idx) => {
      lines.push(`${idx + 1}. ${r.title}${r.notes ? ` *(${r.notes})*` : ''}`);
    });
  }

  if (Array.isArray(state.movements) && state.movements.length > 0) {
    lines.push('', '---', '', '# MOVEMENT LOG', '', '| Date | Title | From | To | Reason |', '|---|---|---|---|---|');
    state.movements.forEach((m) => {
      lines.push(`| ${m.date} | ${m.title} | ${m.from} | ${m.to} | ${m.reason} |`);
    });
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Pure conflict-safe merge: preserves all live remote UI edits while applying structured chat updates.
 */
export function applyChatPatch(remoteState, patch, today = new Date().toISOString().slice(0, 10)) {
  const next = {
    version: remoteState.version ?? 1,
    lastUpdated: today,
    lastStatusCheck: patch.statusChecked ? today : remoteState.lastStatusCheck ?? today,
    watched: [...(remoteState.watched || [])],
    research: [...(remoteState.research || [])],
    movements: [...(remoteState.movements || [])],
    reconciliationLog: [...(remoteState.reconciliationLog || [])],
  };

  const summary = {
    addedWatched: [],
    movedToWatched: [],
    updatedWatched: [],
    addedResearch: [],
    skippedDuplicates: [],
  };

  // 1. Add / move finished watched anime
  for (const w of patch.finished || []) {
    const existingWatched = findEntry(next.watched, w.title, w.aliases);
    if (existingWatched) {
      let changed = false;
      if (w.rating && !existingWatched.rating) {
        existingWatched.rating = String(w.rating).trim();
        changed = true;
      }
      if (w.notes && !existingWatched.notes.includes(w.notes.trim())) {
        existingWatched.notes = [existingWatched.notes, w.notes.trim()].filter(Boolean).join(' ');
        changed = true;
      }
      if (changed) summary.updatedWatched.push(existingWatched.title);
      else summary.skippedDuplicates.push(existingWatched.title);
      continue;
    }

    const fromResearch = findEntry(next.research, w.title, w.aliases);
    if (fromResearch) {
      next.research = next.research.filter((r) => r.id !== fromResearch.id);
    }

    const item = {
      id: createId('w', w.title),
      title: w.title.trim(),
      aliases: Array.from(new Set([...(fromResearch?.aliases || []), ...(w.aliases || [])])),
      rating: w.rating ? String(w.rating).trim() : null,
      notes: (w.notes ?? fromResearch?.notes ?? '').trim(),
      seasonsInfo: (w.seasonsInfo || (fromResearch ? 'Watched (moved from Research List)' : 'Watched (from chat sync)')).trim(),
      status: w.status || 'needs_verification',
      statusNote: (w.statusNote || 'Verify official adaptation status.').trim(),
      ...(w.status === 'continuation_announced' && w.continuation ? { continuation: w.continuation } : {}),
      addedAt: today,
    };

    next.watched.push(item);
    next.movements.unshift({
      id: createId('m', item.title),
      animeId: item.id,
      title: item.title,
      from: fromResearch ? 'research' : 'new',
      to: item.status,
      reason: `Auto-synced from chat. ${item.statusNote}`.trim(),
      date: today,
    });

    if (fromResearch) summary.movedToWatched.push(item.title);
    else summary.addedWatched.push(item.title);
  }

  // 2. Explicit rating / note updates
  for (const r of patch.ratings || []) {
    const existing = findEntry(next.watched, r.title, r.aliases);
    if (existing) {
      if (r.rating !== undefined) existing.rating = r.rating ? String(r.rating).trim() : existing.rating;
      if (r.notes) existing.notes = r.notes.trim();
      summary.updatedWatched.push(existing.title);
    }
  }

  // 3. Add research titles (never duplicate watched or research)
  for (const r of patch.research || []) {
    if (findEntry(next.watched, r.title, r.aliases) || findEntry(next.research, r.title, r.aliases)) {
      summary.skippedDuplicates.push(r.title);
      continue;
    }
    next.research.push({
      id: createId('r', r.title),
      title: r.title.trim(),
      aliases: r.aliases || [],
      genreSection: r.genreSection || 'movies_other',
      notes: (r.notes || '').trim(),
      addedAt: today,
    });
    summary.addedResearch.push(r.title.trim());
  }

  next.watched.sort((a, b) => compareTitlesAZ(a.title, b.title));
  next.research.sort((a, b) => compareTitlesAZ(a.title, b.title));

  return { state: next, summary };
}

async function main() {
  const patchPath = process.argv[2];
  if (!patchPath || !fs.existsSync(patchPath)) {
    throw new Error('Usage: node scripts/sync-to-gist.mjs <path-to-patch.json>');
  }

  const token = process.env.ANIME_GIST_TOKEN;
  if (!token) {
    throw new Error(
      'Missing ANIME_GIST_TOKEN environment variable. Set it in Windows User Environment Variables (never commit your token to Git).'
    );
  }

  const patch = JSON.parse(fs.readFileSync(patchPath, 'utf8'));
  const headers = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  // GET live Gist first so edits from phone/laptop UI are preserved
  const getRes = await fetch(`${GITHUB_API_BASE}/gists/${encodeURIComponent(GIST_ID)}`, { headers });
  if (!getRes.ok) {
    throw new Error(`GET Gist failed (HTTP ${getRes.status})`);
  }
  const gist = await getRes.json();
  const remoteFile = gist.files?.[GIST_JSON_FILE];
  if (!remoteFile?.content) {
    throw new Error(`Gist is missing ${GIST_JSON_FILE}`);
  }
  const remoteState = JSON.parse(remoteFile.content);

  const { state: merged, summary } = applyChatPatch(remoteState, patch);
  const changed =
    summary.addedWatched.length > 0 ||
    summary.movedToWatched.length > 0 ||
    summary.updatedWatched.length > 0 ||
    summary.addedResearch.length > 0;

  if (!changed) {
    console.log(JSON.stringify({ updated: false, summary }, null, 2));
    return;
  }

  const markdown = renderMarkdown(merged);
  const patchRes = await fetch(`${GITHUB_API_BASE}/gists/${encodeURIComponent(GIST_ID)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      files: {
        [GIST_JSON_FILE]: { content: JSON.stringify(merged, null, 2) },
        [GIST_MD_FILE]: { content: markdown },
      },
    }),
  });
  if (!patchRes.ok) {
    throw new Error(`PATCH Gist failed (HTTP ${patchRes.status})`);
  }

  // Keep local MASTER_ANIME_DATABASE.md synced
  fs.writeFileSync(path.join(WORKSPACE_ROOT, GIST_MD_FILE), markdown, 'utf8');

  // Auto-fetch artwork for any newly added titles so seedArtwork.json stays complete
  const newTitles = [...summary.addedWatched, ...summary.movedToWatched, ...summary.addedResearch];
  if (newTitles.length > 0) {
    await fetchMissingArtwork(newTitles);
  }

  console.log(JSON.stringify({ updated: true, gistId: GIST_ID, summary }, null, 2));
}

// Run only when invoked directly via CLI
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error('sync-to-gist failed:', err.message);
    process.exit(1);
  });
}
