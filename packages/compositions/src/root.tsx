import { Composition } from 'remotion';
import { createTimeline } from '@adforge/core';
import { calculateMotionMetadata, MotionTemplateComposition, type MotionCompositionProps } from './motion/MotionComposition';
import { calculateStaticAdMetadata, StaticAdComposition, type StaticAdProps } from './static/StaticAd';
import { calculateTimelineMetadata } from './timeline/metadata';
import { TimelineComposition, type TimelineCompositionProps } from './timeline/Timeline';

export const TIMELINE_COMPOSITION_ID = 'Timeline';
export const MOTION_COMPOSITION_ID = 'MotionTemplate';
export const STATIC_AD_COMPOSITION_ID = 'StaticAd';

const defaultTimeline: TimelineCompositionProps = { timeline: createTimeline(), assets: {} };
const defaultStaticAd: StaticAdProps = {
  layout: 'band',
  width: 1080,
  height: 1080,
  photoSrc: '',
  headline: 'Your headline',
  cta: 'Shop now',
  colors: { background: '#111827', text: '#FFFFFF', accent: '#C2410C', accentText: '#FFFFFF' },
  font: 'sans',
};
const defaultMotion: MotionCompositionProps = { templateId: 'kinetic-title', props: {}, background: '#0B0B12' };

export function RemotionRoot() {
  return (
    <>
      <Composition
        id={TIMELINE_COMPOSITION_ID}
        component={TimelineComposition}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultTimeline}
        calculateMetadata={calculateTimelineMetadata}
      />
      <Composition
        id={MOTION_COMPOSITION_ID}
        component={MotionTemplateComposition}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultMotion}
        calculateMetadata={calculateMotionMetadata}
      />
      <Composition
        id={STATIC_AD_COMPOSITION_ID}
        component={StaticAdComposition}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={defaultStaticAd}
        calculateMetadata={calculateStaticAdMetadata}
      />
    </>
  );
}
