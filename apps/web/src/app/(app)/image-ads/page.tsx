import { Suspense } from 'react';
import { PageContainer } from '@/components/app/page';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { ImageAdsView } from './view';

export const metadata = { title: 'Image Ads' };

export default function ImageAdsPage() {
  return (
    <PageContainer wide>
      <PageHeader eyebrow="Static ads" title="Image Ads" description="Photos, headlines and buttons in every layout and size at once, ready for feeds, stories and link posts." />
      <Suspense fallback={<Skeleton className="h-[70vh] rounded-2xl" />}>
        <ImageAdsView />
      </Suspense>
    </PageContainer>
  );
}
