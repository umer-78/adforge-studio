import type { CSSProperties } from 'react';
import { AbsoluteFill, Img, type CalculateMetadataFunction } from 'remotion';
import { fitFontSize, IMAGE_AD_FONTS, type ImageAdFont, type ImageAdLayout, type ImageAdSpec } from '@adforge/core';
import { useFonts } from '../fonts';

export interface StaticAdProps {
  layout: ImageAdLayout;
  width: number;
  height: number;
  photoSrc: string;
  logoSrc?: string | null;
  headline: string;
  subheadline?: string | null;
  cta: string;
  colors: ImageAdSpec['colors'];
  font: ImageAdFont;
  [key: string]: unknown;
}

const BODY = 'Geist';

/** One static image ad. Rendered as a single still at the size in its props. */
export function StaticAdComposition(p: StaticAdProps) {
  const font = IMAGE_AD_FONTS[p.font] ?? IMAGE_AD_FONTS.sans;
  useFonts(font.family === BODY ? [{ family: BODY, weights: [500, 600, 700] }] : [{ family: font.family, weights: [font.weight] }, { family: BODY, weights: [500, 600, 700] }]);
  const W = p.width;
  const H = p.height;
  const short = Math.min(W, H);
  const pad = Math.round(short * 0.06);
  const landscape = W / H > 1.2;
  const tall = H / W > 1.4;

  const photo = (style: CSSProperties) => <Img src={p.photoSrc} style={{ objectFit: 'cover', display: 'block', ...style }} />;

  const buttonFont = Math.round(short * (tall ? 0.048 : 0.042));
  const gap = Math.round(short * 0.025);
  /** Headline, supporting line and button; the headline shrinks to fit `maxH` when given. */
  const copy = (boxW: number, align: 'left' | 'center', lines: number, scale = 1, maxH?: number) => {
    let size = fitFontSize(p.headline, boxW, lines, short, scale);
    if (maxH) {
      const button = buttonFont * 1.25 + short * 0.044 + short * 0.01;
      const perSize = lines * 1.08 + (p.subheadline ? 0.42 * 1.3 * 2 : 0);
      size = Math.max(Math.round(short * 0.03), Math.min(size, Math.floor((maxH - button - gap * 2) / perSize)));
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: align === 'center' ? 'center' : 'flex-start', textAlign: align, gap, width: boxW }}>
        <div style={{ fontFamily: `"${font.family}", sans-serif`, fontWeight: font.weight, fontSize: size, lineHeight: 1.08, letterSpacing: '-0.01em', color: p.colors.text }}>{p.headline}</div>
        {p.subheadline ? <div style={{ fontFamily: `"${BODY}", sans-serif`, fontWeight: 500, fontSize: Math.max(Math.round(short * 0.026), Math.round(size * 0.42)), lineHeight: 1.3, color: p.colors.text, opacity: 0.85 }}>{p.subheadline}</div> : null}
        {button}
      </div>
    );
  };
  const button = (
    <div
      style={{
        marginTop: Math.round(short * 0.01),
        fontFamily: `"${BODY}", sans-serif`,
        fontWeight: 700,
        fontSize: buttonFont,
        lineHeight: 1.25,
        padding: `${Math.round(short * 0.022)}px ${Math.round(short * 0.05)}px`,
        borderRadius: Math.round(short * 0.02),
        background: p.colors.accent,
        color: p.colors.accentText,
        whiteSpace: 'nowrap',
      }}
    >
      {p.cta}
    </div>
  );

  const logo = (style: CSSProperties) =>
    p.logoSrc ? <Img src={p.logoSrc} style={{ position: 'absolute', height: Math.round(short * 0.08), maxWidth: Math.round(short * 0.3), objectFit: 'contain', ...style }} /> : null;

  let body;
  switch (p.layout) {
    case 'split': {
      const photoShare = 0.55;
      body = landscape ? (
        <>
          {photo({ position: 'absolute', left: 0, top: 0, width: W * photoShare, height: H })}
          <div style={{ position: 'absolute', left: W * photoShare, top: 0, width: W * (1 - photoShare), height: H, display: 'flex', alignItems: 'center', padding: pad, boxSizing: 'border-box' }}>{copy(W * (1 - photoShare) - pad * 2, 'left', 3, 0.8, H - pad * 2)}</div>
          {logo({ right: pad, top: pad })}
        </>
      ) : (
        <>
          {photo({ position: 'absolute', left: 0, top: 0, width: W, height: H * photoShare })}
          <div style={{ position: 'absolute', left: 0, top: H * photoShare, width: W, height: H * (1 - photoShare), display: 'flex', alignItems: 'center', justifyContent: 'center', padding: pad, boxSizing: 'border-box' }}>{copy(W - pad * 2, 'center', 2, 1, H * (1 - photoShare) - pad * 2)}</div>
          {logo({ left: pad, top: pad })}
        </>
      );
      break;
    }
    case 'framed': {
      const frame = pad;
      if (landscape) {
        const photoW = W * 0.52;
        body = (
          <>
            {photo({ position: 'absolute', left: frame, top: frame, width: photoW, height: H - frame * 2, borderRadius: Math.round(short * 0.03) })}
            <div style={{ position: 'absolute', left: frame * 2 + photoW, top: 0, width: W - photoW - frame * 3, height: H, display: 'flex', alignItems: 'center' }}>{copy(W - photoW - frame * 3, 'left', 3, 0.8, H - frame * 2)}</div>
            {logo({ right: frame, top: frame })}
          </>
        );
        break;
      }
      body = (
        <>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: frame, paddingBottom: tall ? frame * 2.4 : frame, gap: frame, boxSizing: 'border-box' }}>
            {photo({ flex: '1 1 0', minHeight: 0, width: '100%', borderRadius: Math.round(short * 0.03) })}
            {copy(W - frame * 2, 'center', 2, 1, H * (tall ? 0.3 : 0.4))}
          </div>
          {logo({ right: frame * 1.6, top: frame * 1.6 })}
        </>
      );
      break;
    }
    case 'card': {
      const cardW = landscape ? W * 0.42 : W - pad * 2;
      body = (
        <>
          {photo({ position: 'absolute', inset: 0, width: W, height: H })}
          <div
            style={{
              position: 'absolute',
              ...(landscape ? { right: pad, top: '50%', transform: 'translateY(-50%)' } : { left: pad, bottom: pad * (tall ? 2.2 : 1) }),
              width: cardW,
              padding: pad,
              boxSizing: 'border-box',
              borderRadius: Math.round(short * 0.035),
              background: p.colors.background,
              boxShadow: `0 ${Math.round(short * 0.02)}px ${Math.round(short * 0.06)}px rgba(0,0,0,0.35)`,
            }}
          >
            {copy(cardW - pad * 2, 'left', 3, landscape ? 0.75 : 0.9, landscape ? H - pad * 4 : H * 0.4)}
          </div>
          {logo({ left: pad, top: pad })}
        </>
      );
      break;
    }
    case 'headline-top': {
      if (landscape) {
        body = (
          <>
            {photo({ position: 'absolute', right: 0, top: 0, width: W * 0.5, height: H })}
            <div style={{ position: 'absolute', left: pad, top: 0, width: W * 0.5 - pad * 2, height: H, display: 'flex', alignItems: 'center' }}>{copy(W * 0.5 - pad * 2, 'left', 3, 0.85, H - pad * 2)}</div>
            {logo({ left: pad, top: pad })}
          </>
        );
        break;
      }
      const headSize = Math.min(fitFontSize(p.headline, W - pad * 2, 2, short, 1.1), Math.floor((H * (tall ? 0.22 : 0.24)) / (2 * 1.05)));
      body = (
        <>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: pad, paddingTop: tall ? pad * 2.2 : pad, paddingBottom: tall ? pad * 2.4 : pad, gap: Math.round(pad * 0.6), boxSizing: 'border-box', textAlign: 'center' }}>
            <div style={{ fontFamily: `"${font.family}", sans-serif`, fontWeight: font.weight, fontSize: headSize, lineHeight: 1.05, color: p.colors.text, width: W - pad * 2 }}>{p.headline}</div>
            {photo({ flex: '1 1 0', minHeight: 0, width: W, objectFit: 'contain' })}
            {p.subheadline ? <div style={{ fontFamily: `"${BODY}", sans-serif`, fontWeight: 500, fontSize: Math.round(short * 0.034), lineHeight: 1.3, color: p.colors.text, opacity: 0.85 }}>{p.subheadline}</div> : null}
            {button}
          </div>
          {logo({ right: pad, top: pad })}
        </>
      );
      break;
    }
    default: {
      // band
      body = landscape ? (
        <>
          {photo({ position: 'absolute', left: 0, top: 0, width: W, height: H * 0.62 })}
          <div style={{ position: 'absolute', left: 0, bottom: 0, width: W, height: H * 0.38, padding: `0 ${pad}px`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{copy(W - pad * 2, 'center', 1, 0.7, H * 0.38 - pad)}</div>
          {logo({ left: pad, top: pad })}
        </>
      ) : (
        <>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {photo({ flex: '1 1 0', minHeight: 0, width: W })}
            <div style={{ padding: pad, paddingBottom: tall ? pad * 2.4 : pad, display: 'flex', justifyContent: 'center' }}>{copy(W - pad * 2, 'center', 2, 0.9, H * (tall ? 0.3 : 0.4))}</div>
          </div>
          {logo({ left: pad, top: pad })}
        </>
      );
    }
  }

  return <AbsoluteFill style={{ background: p.colors.background, overflow: 'hidden' }}>{body}</AbsoluteFill>;
}

export const calculateStaticAdMetadata: CalculateMetadataFunction<StaticAdProps> = ({ props }) => ({
  width: Math.max(2, Math.round(props.width / 2) * 2),
  height: Math.max(2, Math.round(props.height / 2) * 2),
  durationInFrames: 1,
  fps: 30,
});
