import * as z from 'zod';
import { PACK_ASPECTS, PACK_SIZES, type PackAspect } from './constants';

/** Static image ad layouts. Each one places the photo, headline, button and logo differently. */
export const IMAGE_AD_LAYOUTS = ['band', 'split', 'framed', 'card', 'headline-top'] as const;
export type ImageAdLayout = (typeof IMAGE_AD_LAYOUTS)[number];

export const IMAGE_AD_LAYOUT_LABELS: Record<ImageAdLayout, { label: string; description: string }> = {
  band: { label: 'Bottom band', description: 'Full photo, copy on a solid band at the bottom' },
  split: { label: 'Split', description: 'Photo on one half, copy on the other' },
  framed: { label: 'Framed', description: 'Photo inside a coloured frame, copy below' },
  card: { label: 'Card', description: 'Full photo with a floating copy card' },
  'headline-top': { label: 'Headline on top', description: 'Big headline above the photo, button below' },
};

export const IMAGE_AD_FONTS = {
  sans: { label: 'Clean', family: 'Geist', weight: 700 },
  display: { label: 'Bold', family: 'Unbounded', weight: 800 },
  serif: { label: 'Elegant', family: 'Playfair Display', weight: 700 },
} as const;
export type ImageAdFont = keyof typeof IMAGE_AD_FONTS;

/** Most images one set may make; the database caps `total` at the same number. */
export const IMAGE_AD_MAX = 200;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #1A1A2E');
const line = (max: number) => z.string().trim().min(1).max(max);

export const imageAdSpecSchema = z.object({
  photoAssetIds: z.array(z.string().uuid()).min(1).max(6),
  logoAssetId: z.string().uuid().nullable().default(null),
  headlines: z.array(line(90)).min(1).max(5),
  subheadlines: z.array(line(140)).max(3).default([]),
  ctas: z.array(line(24)).min(1).max(3),
  colors: z
    .object({ background: hex, text: hex, accent: hex, accentText: hex })
    .default({ background: '#111827', text: '#FFFFFF', accent: '#C2410C', accentText: '#FFFFFF' }),
  font: z.enum(Object.keys(IMAGE_AD_FONTS) as [ImageAdFont, ...ImageAdFont[]]).default('sans'),
  layouts: z.array(z.enum(IMAGE_AD_LAYOUTS)).min(1).max(IMAGE_AD_LAYOUTS.length),
  aspects: z.array(z.enum(PACK_ASPECTS)).min(1).max(PACK_ASPECTS.length),
});
export type ImageAdSpec = z.infer<typeof imageAdSpecSchema>;

export const imageAdSetCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  spec: imageAdSpecSchema,
});

export interface ImageAdPlanItem {
  /** Same for every size of one design, so sizes can be grouped. */
  designKey: string;
  layout: ImageAdLayout;
  aspect: PackAspect;
  width: number;
  height: number;
  photo: number;
  headline: number;
  /** Index into subheadlines, or null when there are none. */
  subheadline: number | null;
  cta: number;
}

export interface ImageAdItem extends ImageAdPlanItem {
  assetId: string;
  bytes: number;
}

const uniq = <T>(xs: readonly T[]) => [...new Set(xs)];

/** Number of designs (before sizes) a spec makes. */
export function imageAdDesignCount(spec: Pick<ImageAdSpec, 'layouts' | 'photoAssetIds' | 'headlines' | 'ctas'>): number {
  return uniq(spec.layouts).length * spec.photoAssetIds.length * spec.headlines.length * spec.ctas.length;
}

export function imageAdTotal(spec: Pick<ImageAdSpec, 'layouts' | 'photoAssetIds' | 'headlines' | 'ctas' | 'aspects'>): number {
  return imageAdDesignCount(spec) * uniq(spec.aspects).length;
}

/**
 * Every layout × photo × headline × button, each in every size. Subheadlines rotate with the
 * headline so they never multiply the count.
 */
export function planImageAdSet(spec: ImageAdSpec): ImageAdPlanItem[] {
  const total = imageAdTotal(spec);
  if (total > IMAGE_AD_MAX) throw new Error(`That makes ${total} images. The most one set can make is ${IMAGE_AD_MAX}: drop a layout, size, photo or headline.`);
  const layouts = IMAGE_AD_LAYOUTS.filter((l) => spec.layouts.includes(l));
  const aspects = PACK_ASPECTS.filter((a) => spec.aspects.includes(a));
  const out: ImageAdPlanItem[] = [];
  for (const layout of layouts)
    for (let photo = 0; photo < spec.photoAssetIds.length; photo++)
      for (let headline = 0; headline < spec.headlines.length; headline++)
        for (let cta = 0; cta < spec.ctas.length; cta++) {
          const designKey = `${layout}-p${photo + 1}-h${headline + 1}-c${cta + 1}`;
          const subheadline = spec.subheadlines.length ? headline % spec.subheadlines.length : null;
          for (const aspect of aspects) {
            const { width, height } = PACK_SIZES[aspect];
            out.push({ designKey, layout, aspect, width, height, photo, headline, subheadline, cta });
          }
        }
  return out;
}

/** File name for one finished image. */
export function imageAdFileName(setName: string, item: ImageAdPlanItem): string {
  const base = setName.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'image-ad';
  return `${base}-${item.designKey}-${item.aspect.replace(':', 'x')}`;
}

// --- Colour contrast (WCAG 2) ---

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: string): number {
  const n = Number.parseInt(color.replace('#', ''), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Readability warnings for a colour scheme: text on the background and on the button. */
export function imageAdColorWarnings(colors: ImageAdSpec['colors']): string[] {
  const out: string[] = [];
  if (contrastRatio(colors.text, colors.background) < 4.5) out.push('The text is hard to read on the background colour.');
  if (contrastRatio(colors.accentText, colors.accent) < 4.5) out.push('The button text is hard to read on the button colour.');
  return out;
}

/**
 * Headline font size in pixels: as large as fits the box at roughly `lines` lines, using an
 * average glyph width of 0.56 em, clamped to a readable range for the canvas.
 */
export function fitFontSize(text: string, boxWidth: number, maxLines: number, canvasShort: number, scale = 1): number {
  const chars = Math.max(6, text.length);
  const perLine = Math.ceil(chars / maxLines);
  const fit = boxWidth / (perLine * 0.56);
  const min = canvasShort * 0.035;
  const max = canvasShort * 0.11 * scale;
  return Math.round(Math.max(min, Math.min(max, fit)));
}
