import { RESEARCH_GENRE_META, type DatabaseState, type ResearchGenre } from '../types/anime';
import { compareTitlesAZ } from './animeRules';

/**
 * Serializes the full database state back to the user's MASTER_ANIME_DATABASE.md format.
 */
export function exportDatabaseToMarkdown(state: DatabaseState): string {
  const watchedSorted = [...state.watched].sort((a, b) => compareTitlesAZ(a.title, b.title));
  const rated = state.watched.filter((w) => w.rating && w.rating.trim().length > 0);
  const noted = state.watched.filter((w) => w.notes && w.notes.trim().length > 0);

  const byStatus = (s: DatabaseState['watched'][number]['status']) =>
    watchedSorted.filter((w) => w.status === s);

  const cat1 = byStatus('completed');
  const cat2 = byStatus('continuation_announced');
  const cat3 = byStatus('released_2026');
  const cat4 = byStatus('waiting_dormant');
  const verify = byStatus('needs_verification');

  const lines: string[] = [];

  lines.push('# MASTER ANIME DATABASE – PERSONAL TRACKING SYSTEM');
  lines.push('');
  lines.push(`**Last updated:** ${state.lastUpdated}  `);
  lines.push(`**Last status verification (Part 2):** ${state.lastStatusCheck}  `);
  lines.push(
    '**Sorting rule:** Strict A–Z by full official English title (including leading articles `A` and `The`, ignoring case/punctuation; word-by-word for abbreviations).'
  );
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('# PART 1 – ENTIRE WATCHED LIST');
  lines.push('');
  lines.push(`**Verified unique count:** ${watchedSorted.length} titles`);
  lines.push('');
  lines.push('## 1.1 Current watched anime (A–Z)');
  lines.push('');
  lines.push('| # | Official English Title | Personal Rating | Personal Notes | Seasons / Info |');
  lines.push('|---:|---|---:|---|---|');
  watchedSorted.forEach((w, idx) => {
    lines.push(
      `| ${idx + 1} | ${w.title} | ${w.rating ?? '—'} | ${w.notes || '—'} | ${w.seasonsInfo || '—'} |`
    );
  });

  lines.push('');
  lines.push('## 1.2 Existing personal ratings (exact formats preserved)');
  lines.push('');
  lines.push('| Anime | Rating |');
  lines.push('|---|---:|');
  rated.forEach((w) => {
    lines.push(`| ${w.title} | ${w.rating} |`);
  });

  lines.push('');
  lines.push('## 1.3 Existing personal notes');
  lines.push('');
  noted.forEach((w) => {
    lines.push(`- **${w.title}:** ${w.notes}`);
  });

  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('# PART 2 – WATCHED ANIME STATUS CLASSIFICATION');
  lines.push('');
  lines.push(`**Checked on:** ${state.lastStatusCheck}  `);
  lines.push(
    `**Coverage check:** ${cat1.length} (Cat 1) + ${cat2.length} (Cat 2) + ${cat3.length} (Cat 3) + ${cat4.length} (Cat 4) + ${verify.length} (Needs verification) = **${cat1.length + cat2.length + cat3.length + cat4.length + verify.length} / ${watchedSorted.length} watched titles**.`
  );

  lines.push('');
  lines.push(`## CATEGORY 1 – STORY / ANIME COMPLETED (${cat1.length})`);
  lines.push('');
  cat1.forEach((w, idx) => {
    lines.push(`${idx + 1}. **${w.title}**${w.statusNote ? ` — ${w.statusNote}` : ''}`);
  });

  lines.push('');
  lines.push(`## CATEGORY 2 – OFFICIAL CONTINUATION ANNOUNCED (${cat2.length})`);
  lines.push('');
  lines.push('| # | Anime Title | Announced Continuation | Announcement Date | Expected Release Date | Production Status |');
  lines.push('|---:|---|---|---|---|---|');
  cat2.forEach((w, idx) => {
    const c = w.continuation;
    lines.push(
      `| ${idx + 1} | ${w.title} | ${c?.announcedContinuation ?? w.statusNote ?? 'TBA'} | ${c?.announcementDate ?? 'Needs verification'} | ${c?.expectedReleaseDate ?? 'TBA'} | ${c?.productionStatus ?? 'Announced'} |`
    );
  });

  lines.push('');
  lines.push(`## CATEGORY 3 – RELEASED IN 2026, NO CONTINUATION ANNOUNCED (${cat3.length})`);
  lines.push('');
  cat3.forEach((w, idx) => {
    lines.push(`${idx + 1}. **${w.title}**${w.statusNote ? ` — ${w.statusNote}` : ''}`);
  });

  lines.push('');
  lines.push(`## CATEGORY 4 – WAITING / DORMANT (${cat4.length})`);
  lines.push('');
  cat4.forEach((w, idx) => {
    lines.push(`${idx + 1}. **${w.title}**${w.statusNote ? ` — ${w.statusNote}` : ''}`);
  });

  lines.push('');
  lines.push(`## NEEDS VERIFICATION (${verify.length})`);
  lines.push('');
  if (verify.length === 0) {
    lines.push('- None.');
  } else {
    verify.forEach((w) => {
      lines.push(`- **${w.title}** — ${w.statusNote}`);
    });
  }

  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('# PART 3 – ANIME RESEARCH LIST');
  lines.push('');
  lines.push(`**Verified count:** ${state.research.length} titles`);

  const genres: ResearchGenre[] = ['romance_comedy_sol', 'action_fantasy_super', 'movies_other'];
  for (const genre of genres) {
    const items = state.research
      .filter((r) => r.genreSection === genre)
      .sort((a, b) => compareTitlesAZ(a.title, b.title));
    lines.push('');
    lines.push(`## ${RESEARCH_GENRE_META[genre].label} (${items.length})`);
    lines.push('');
    items.forEach((r, idx) => {
      lines.push(`${idx + 1}. ${r.title}${r.notes ? ` *(${r.notes})*` : ''}`);
    });
  }

  if (state.movements.length > 0) {
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('# MOVEMENT LOG');
    lines.push('');
    lines.push('| Date | Title | From | To | Reason |');
    lines.push('|---|---|---|---|---|');
    state.movements.forEach((m) => {
      lines.push(`| ${m.date} | ${m.title} | ${m.from} | ${m.to} | ${m.reason} |`);
    });
  }

  lines.push('');
  return lines.join('\n');
}

export function exportDatabaseToJson(state: DatabaseState): string {
  return JSON.stringify(state, null, 2);
}

export function parseImportedJson(raw: string): DatabaseState {
  const parsed = JSON.parse(raw) as Partial<DatabaseState>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON structure.');
  }
  if (!Array.isArray(parsed.watched) || !Array.isArray(parsed.research)) {
    throw new Error('JSON must contain "watched" and "research" arrays.');
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    lastUpdated: parsed.lastUpdated || new Date().toISOString().slice(0, 10),
    lastStatusCheck: parsed.lastStatusCheck || new Date().toISOString().slice(0, 10),
    watched: parsed.watched,
    research: parsed.research,
    movements: Array.isArray(parsed.movements) ? parsed.movements : [],
    reconciliationLog: Array.isArray(parsed.reconciliationLog) ? parsed.reconciliationLog : [],
    metadataCache:
      parsed.metadataCache && typeof parsed.metadataCache === 'object' ? parsed.metadataCache : {},
  };
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
