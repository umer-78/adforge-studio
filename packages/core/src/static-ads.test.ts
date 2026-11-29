import { describe, expect, it } from 'vitest';
import { contrastRatio, fitFontSize, IMAGE_AD_MAX, imageAdColorWarnings, imageAdFileName, imageAdSpecSchema, imageAdTotal, planImageAdSet } from './static-ads';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = imageAdSpecSchema.parse({ photoAssetIds: [id(1), id(2)], headlines: ['A', 'B'], subheadlines: ['s1'], ctas: ['Buy'], layouts: ['band', 'split'], aspects: ['1:1', '9:16', '4:5'] });

describe('planImageAdSet', () => {
  it('makes every layout × photo × headline × button in every size', () => {
    const plan = planImageAdSet(base);
    expect(plan).toHaveLength(2 * 2 * 2 * 1 * 3);
    expect(imageAdTotal(base)).toBe(plan.length);
    expect(new Set(plan.map((p) => `${p.designKey}|${p.aspect}`)).size).toBe(plan.length);
    expect(new Set(plan.map((p) => p.designKey)).size).toBe(8);
  });

  it('keeps the canonical size order and pixel sizes', () => {
    const plan = planImageAdSet(base);
    expect(plan.slice(0, 3).map((p) => p.aspect)).toEqual(['9:16', '1:1', '4:5']);
    expect(plan.find((p) => p.aspect === '9:16')).toMatchObject({ width: 1080, height: 1920 });
  });

  it('rotates supporting lines without multiplying the count', () => {
    const spec = { ...base, subheadlines: ['x', 'y'], headlines: ['A', 'B', 'C'] };
    const plan = planImageAdSet(spec);
    expect(plan).toHaveLength(imageAdTotal(spec));
    expect([...new Set(plan.map((p) => `${p.headline}:${p.subheadline}`))].sort()).toEqual(['0:0', '1:1', '2:0']);
    expect(planImageAdSet({ ...base, subheadlines: [] }).every((p) => p.subheadline === null)).toBe(true);
  });

  it('refuses sets over the cap', () => {
    const big = imageAdSpecSchema.parse({ photoAssetIds: [1, 2, 3, 4, 5, 6].map(id), headlines: ['a', 'b', 'c'], ctas: ['x', 'y'], layouts: ['band', 'split', 'card'], aspects: ['1:1', '4:5'] });
    expect(imageAdTotal(big)).toBeGreaterThan(IMAGE_AD_MAX);
    expect(() => planImageAdSet(big)).toThrow(/most one set can make/);
  });
});

describe('spec schema', () => {
  it('fills defaults and rejects bad colours', () => {
    expect(base.font).toBe('sans');
    expect(base.logoAssetId).toBeNull();
    expect(imageAdSpecSchema.safeParse({ ...base, colors: { ...base.colors, text: 'red' } }).success).toBe(false);
    expect(imageAdSpecSchema.safeParse({ ...base, headlines: [] }).success).toBe(false);
  });
});

describe('colours and text', () => {
  it('measures contrast like WCAG', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
  it('warns about unreadable schemes', () => {
    expect(imageAdColorWarnings(base.colors)).toEqual([]);
    expect(imageAdColorWarnings({ background: '#FFFFFF', text: '#EEEEEE', accent: '#FDE047', accentText: '#FFFFFF' })).toHaveLength(2);
  });
  it('sizes headlines within a readable range', () => {
    const short = fitFontSize('Hi', 1000, 2, 1080);
    const long = fitFontSize('A very long headline that keeps going and going for a while', 1000, 2, 1080);
    expect(short).toBeLessThanOrEqual(Math.round(1080 * 0.11));
    expect(long).toBeLessThan(short);
    expect(long).toBeGreaterThanOrEqual(Math.round(1080 * 0.035));
  });
  it('names files safely', () => {
    const [item] = planImageAdSet(base);
    expect(imageAdFileName('Spring sale!/', item!)).toBe('Spring-sale-band-p1-h1-c1-9x16');
  });
});
