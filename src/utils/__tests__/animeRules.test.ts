import { describe, expect, it } from 'vitest';
import { SEED_DATABASE } from '../../data/seedDatabase';
import {
  compareTitlesAZ,
  findDuplicateMatch,
  parseRatingNumeric,
  runDatabaseAudit,
} from '../animeRules';
import { exportDatabaseToMarkdown } from '../markdownExport';

describe('seedDatabase integrity', () => {
  it('contains exactly 55 unique watched titles and 43 research titles', () => {
    expect(SEED_DATABASE.watched).toHaveLength(55);
    expect(SEED_DATABASE.research).toHaveLength(43);
  });

  it('passes all strict audit checks with exact Part 2 distribution', () => {
    const report = runDatabaseAudit(SEED_DATABASE);
    expect(report.watchedCount).toBe(55);
    expect(report.researchCount).toBe(43);
    expect(report.statusCounts.completed).toBe(12);
    expect(report.statusCounts.continuation_announced).toBe(20);
    expect(report.statusCounts.released_2026).toBe(7);
    expect(report.statusCounts.waiting_dormant).toBe(15);
    expect(report.statusCounts.needs_verification).toBe(1);

    const errorChecks = report.checks.filter((c) => c.severity === 'error');
    expect(errorChecks).toHaveLength(0);
    expect(report.checks.find((c) => c.id === 'alphabetical-order')?.passed).toBe(true);
  });

  it('preserves all 16 personal ratings verbatim and all 5 personal notes', () => {
    const rated = SEED_DATABASE.watched.filter((w) => w.rating !== null);
    expect(rated).toHaveLength(16);
    expect(SEED_DATABASE.watched.find((w) => w.title === 'Kamisama Kiss')?.rating).toBe('9/10');
    expect(SEED_DATABASE.watched.find((w) => w.title === 'Violet Evergarden')?.rating).toBe('9.60');
    expect(SEED_DATABASE.watched.find((w) => w.title === 'Kaguya-sama: Love Is War')?.rating).toBe('8.2');

    const noted = SEED_DATABASE.watched.filter((w) => w.notes.trim().length > 0);
    expect(noted).toHaveLength(5);
  });
});

describe('animeRules utilities', () => {
  it('sorts edge-case titles in strict A–Z database order', () => {
    expect(compareTitlesAZ('Dr. STONE', 'Dragon Ball')).toBeLessThan(0);
    expect(compareTitlesAZ("Frieren: Beyond Journey's End", 'Fruits Basket')).toBeLessThan(0);
    expect(compareTitlesAZ('Kaguya-sama: Love Is War', 'Kakuriyo: Bed & Breakfast for Spirits')).toBeLessThan(0);
    expect(compareTitlesAZ('Kono Oto Tomare!', 'Konohana Kitan')).toBeLessThan(0);
    expect(compareTitlesAZ('The Dangers in My Heart', 'The Eminence in Shadow')).toBeLessThan(0);
  });

  it('detects duplicates and aliases across both lists', () => {
    expect(findDuplicateMatch('The Second Prettiest Girl in My Class', SEED_DATABASE)?.list).toBe('watched');
    expect(findDuplicateMatch('Kage no Jitsuryokusha ni Naritakute!', SEED_DATABASE)?.list).toBe('watched');
    expect(findDuplicateMatch('Mikadono Sanshimai wa Angai, Choroi', SEED_DATABASE)?.list).toBe('watched');
    expect(findDuplicateMatch('your lie in april', SEED_DATABASE)?.list).toBe('research');
    expect(findDuplicateMatch('Brand New Unique Anime 2099', SEED_DATABASE)).toBeNull();
  });

  it('parses rating formats accurately for sorting', () => {
    expect(parseRatingNumeric('9/10')).toBe(9);
    expect(parseRatingNumeric('9.60')).toBe(9.6);
    expect(parseRatingNumeric('8.2')).toBe(8.2);
    expect(parseRatingNumeric('7.82')).toBe(7.82);
    expect(parseRatingNumeric(null)).toBeNull();
    expect(parseRatingNumeric('')).toBeNull();
  });
});

describe('markdown export', () => {
  it('exports all sections, counts, exact ratings, and notes', () => {
    const md = exportDatabaseToMarkdown(SEED_DATABASE);
    expect(md).toContain('# PART 1 – ENTIRE WATCHED LIST');
    expect(md).toContain('# PART 2 – WATCHED ANIME STATUS CLASSIFICATION');
    expect(md).toContain('# PART 3 – ANIME RESEARCH LIST');
    expect(md).toContain('**Verified unique count:** 55 titles');
    expect(md).toContain('**Verified count:** 43 titles');
    expect(md).toContain('| Kamisama Kiss | 9/10 |');
    expect(md).toContain('Disappointing++.');
    expect(md).toContain('12 (Cat 1) + 20 (Cat 2) + 7 (Cat 3) + 15 (Cat 4) + 1 (Needs verification)');
  });
});
