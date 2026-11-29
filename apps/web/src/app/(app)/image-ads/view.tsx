'use client';

import { StaticAdComposition, type StaticAdProps } from '@adforge/compositions';
import { Thumbnail } from '@remotion/player';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FolderOpen, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  IMAGE_AD_FONTS,
  IMAGE_AD_LAYOUT_LABELS,
  IMAGE_AD_LAYOUTS,
  IMAGE_AD_MAX,
  imageAdColorWarnings,
  imageAdTotal,
  PACK_ASPECTS,
  PACK_SIZES,
  type ImageAdFont,
  type ImageAdLayout,
  type ImageAdSpec,
  type PackAspect,
} from '@adforge/core';
import { AssetThumb } from '@/components/app/asset-card';
import { AssetPicker } from '@/components/app/asset-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ColorInput } from '@/components/ui/color-input';
import { Input } from '@/components/ui/input';
import { EmptyState, Field, Notice, Progress, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { api, errorMessage } from '@/lib/api-client';
import type { AssetView, DownloadLink, ImageAdSetView, Page } from '@/lib/types';
import { cn } from '@/lib/utils';
import { saveAsZip } from '@/lib/zip-download';

const SAMPLE_PHOTO = '/landing/sample-bottle.webp';

const PRESET_COLORS: { label: string; colors: ImageAdSpec['colors'] }[] = [
  { label: 'Night', colors: { background: '#111827', text: '#FFFFFF', accent: '#C2410C', accentText: '#FFFFFF' } },
  { label: 'Clean', colors: { background: '#FFFFFF', text: '#111111', accent: '#2563EB', accentText: '#FFFFFF' } },
  { label: 'Cream', colors: { background: '#F6F0E6', text: '#2B2118', accent: '#1F5135', accentText: '#FFFFFF' } },
  { label: 'Bold', colors: { background: '#FDE047', text: '#111111', accent: '#111111', accentText: '#FDE047' } },
];

/** A list of short lines the user can add to and remove from. */
function LineList({ label, hint, values, onChange, max, maxLength, placeholder, min = 1 }: { label: string; hint?: string; values: string[]; onChange: (v: string[]) => void; max: number; maxLength: number; placeholder: string; min?: number }) {
  return (
    <Field label={label} hint={hint}>
      <div className="space-y-2">
        {values.map((v, i) => (
          <div key={i} className="flex gap-2">
            <Input value={v} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))} />
            {values.length > min && (
              <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(values.filter((_, j) => j !== i))}>
                <X className="size-4" />
              </Button>
            )}
          </div>
        ))}
        {values.length < max && (
          <Button variant="ghost" size="sm" onClick={() => onChange([...values, ''])}>
            <Plus className="size-4" /> Add
          </Button>
        )}
      </div>
    </Field>
  );
}

function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string; title?: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            title={o.title}
            aria-pressed={on}
            onClick={() => onChange(on ? (value.length > 1 ? value.filter((v) => v !== o.value) : value) : [...value, o.value])}
            className={cn('rounded-full border px-3 py-1 text-xs transition', on ? 'border-primary bg-primary/10 text-foreground' : 'text-muted-foreground hover:border-primary/50')}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Preview({ props }: { props: StaticAdProps }) {
  return (
    <div className="mx-auto overflow-hidden rounded-xl border shadow-sm" style={{ width: '100%', maxWidth: props.width >= props.height ? 520 : 340, aspectRatio: `${props.width} / ${props.height}` }}>
      <Thumbnail component={StaticAdComposition} inputProps={props} compositionWidth={props.width} compositionHeight={props.height} frameToDisplay={0} durationInFrames={1} fps={30} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

function SetCard({ set, open, onOpen }: { set: ImageAdSetView; open: boolean; onOpen: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: ['image-ads', 'set', set.id],
    queryFn: () => api.get<ImageAdSetView>(`/image-ads/${set.id}`),
    enabled: open,
    refetchInterval: (q) => (q.state.data && !['queued', 'rendering'].includes(q.state.data.status) ? false : 3000),
  });
  const view = detail.data ?? set;
  const [zip, setZip] = useState<number | null>(null);
  const remove = useMutation({
    mutationFn: () => api.delete(`/image-ads/${set.id}`),
    onSuccess: () => {
      toast.success('Removed. The images stay in your Library.');
      void qc.invalidateQueries({ queryKey: ['image-ads'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const download = async () => {
    const full = detail.data ?? (await detail.refetch()).data;
    const ids = (full ?? view).items.map((i) => i.assetId);
    if (!ids.length) return;
    setZip(0);
    try {
      const { files } = await api.post<{ files: DownloadLink[] }>('/assets/download-links', { ids });
      await saveAsZip(files, `${view.name} (${files.length} image ads)`, setZip);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setZip(null);
    }
  };
  const busy = view.status === 'queued' || view.status === 'rendering';
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <div className="truncate font-medium">{view.name}</div>
          <div className="text-xs text-muted-foreground">
            {view.done} of {view.total} images · {new Date(view.createdAt).toLocaleString()}
          </div>
        </button>
        <Badge variant={view.status === 'failed' ? 'destructive' : view.status === 'ready' ? 'success' : 'secondary'}>{view.status === 'rendering' ? 'Making' : view.status}</Badge>
        {view.folderId && (
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/library?folder=${view.folderId}`}>
              <FolderOpen className="size-4" /> Library
            </Link>
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={!view.done || zip !== null} loading={zip !== null} onClick={() => void download()}>
          <Download className="size-4" /> ZIP
        </Button>
        <Button variant="ghost" size="icon" aria-label="Remove set" disabled={busy} onClick={() => remove.mutate()}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      {busy && <Progress className="mt-3" value={(view.done / Math.max(1, view.total)) * 100} />}
      {view.error && <p className="mt-2 text-xs text-destructive">{view.error}</p>}
      {zip !== null && <Progress className="mt-3" value={zip * 100} />}
      {open && (
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {view.items.map((i) =>
            i.asset ? (
              <a key={i.assetId} href={`/api/assets/${i.assetId}/download`} className="group relative overflow-hidden rounded-lg border bg-muted" style={{ aspectRatio: `${i.width} / ${i.height}` }} title={`${i.designKey} · ${i.aspect}`}>
                <AssetThumb asset={i.asset} className="size-full" hoverPlay={false} />
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">{i.aspect}</span>
              </a>
            ) : null,
          )}
          {busy && Array.from({ length: Math.min(6, view.total - view.done) }, (_, k) => <Skeleton key={k} className="aspect-square rounded-lg" />)}
        </div>
      )}
    </div>
  );
}

/** Builds a static image ad set: every layout, photo, headline and button in every chosen size. */
export function ImageAdsView() {
  const qc = useQueryClient();
  const [name, setName] = useState('Spring sale');
  const [photos, setPhotos] = useState<AssetView[]>([]);
  const [logo, setLogo] = useState<AssetView | null>(null);
  const [picker, setPicker] = useState<'photos' | 'logo' | null>(null);
  const [headlines, setHeadlines] = useState(['Glow that lasts all day']);
  const [subheadlines, setSubheadlines] = useState<string[]>([]);
  const [ctas, setCtas] = useState(['Shop now']);
  const [colors, setColors] = useState(PRESET_COLORS[0]!.colors);
  const [font, setFont] = useState<ImageAdFont>('sans');
  const [layouts, setLayouts] = useState<ImageAdLayout[]>(['band', 'card']);
  const [aspects, setAspects] = useState<PackAspect[]>(['1:1', '4:5', '9:16']);
  const [previewLayout, setPreviewLayout] = useState<ImageAdLayout>('band');
  const [previewAspect, setPreviewAspect] = useState<PackAspect>('1:1');
  const [openId, setOpenId] = useState<string | null>(null);

  const clean = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);
  const spec: ImageAdSpec = { photoAssetIds: photos.map((p) => p.id), logoAssetId: logo?.id ?? null, headlines: clean(headlines), subheadlines: clean(subheadlines), ctas: clean(ctas), colors, font, layouts, aspects };
  const total = imageAdTotal(spec);
  const warnings = imageAdColorWarnings(colors);
  const shownLayout = layouts.includes(previewLayout) ? previewLayout : layouts[0]!;
  const shownAspect = aspects.includes(previewAspect) ? previewAspect : aspects[0]!;
  const size = PACK_SIZES[shownAspect];
  const previewProps: StaticAdProps = {
    layout: shownLayout,
    width: size.width,
    height: size.height,
    photoSrc: photos[0]?.url ?? photos[0]?.thumbnailUrl ?? SAMPLE_PHOTO,
    logoSrc: logo?.url ?? logo?.thumbnailUrl ?? null,
    headline: spec.headlines[0] ?? 'Your headline',
    subheadline: spec.subheadlines[0] ?? null,
    cta: spec.ctas[0] ?? 'Shop now',
    colors,
    font,
  };

  const sets = useQuery({
    queryKey: ['image-ads'],
    queryFn: () => api.get<Page<ImageAdSetView>>('/image-ads'),
    refetchInterval: (q) => (q.state.data?.items.some((s) => s.status === 'queued' || s.status === 'rendering') ? 4000 : false),
  });

  const create = useMutation({
    mutationFn: () => api.post<ImageAdSetView>('/image-ads', { name: name.trim() || 'Image ads', spec }),
    onSuccess: (set) => {
      toast.success(`Making ${set.total} image ads`);
      setOpenId(set.id);
      void qc.invalidateQueries({ queryKey: ['image-ads'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const ready = photos.length > 0 && spec.headlines.length > 0 && spec.ctas.length > 0 && total > 0 && total <= IMAGE_AD_MAX;

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(320px,440px)_minmax(0,1fr)]">
        <div className="space-y-5 rounded-2xl border bg-card p-5">
          <Field label="Set name">
            <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Photos" hint="Up to 6. Each one makes its own designs.">
            <div className="flex flex-wrap gap-2">
              {photos.map((a) => (
                <div key={a.id} className="group relative size-16 overflow-hidden rounded-lg border">
                  <AssetThumb asset={a} className="size-full" hoverPlay={false} />
                  <button type="button" aria-label="Remove" onClick={() => setPhotos((p) => p.filter((x) => x.id !== a.id))} className="absolute top-0.5 right-0.5 hidden size-5 items-center justify-center rounded-full bg-black/65 text-white group-hover:flex">
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {photos.length < 6 && (
                <button type="button" onClick={() => setPicker('photos')} className="flex size-16 items-center justify-center rounded-lg border border-dashed text-muted-foreground hover:border-primary/60 hover:text-foreground" aria-label="Add photos">
                  <ImagePlus className="size-5" />
                </button>
              )}
            </div>
          </Field>
          <Field label="Logo" hint="Optional. A PNG with a transparent background looks best.">
            <div className="flex items-center gap-2">
              {logo ? (
                <>
                  <div className="size-12 overflow-hidden rounded-lg border bg-muted">
                    <AssetThumb asset={logo} className="size-full" hoverPlay={false} />
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setLogo(null)}>
                    Remove
                  </Button>
                </>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setPicker('logo')}>
                  <Plus className="size-4" /> Add logo
                </Button>
              )}
            </div>
          </Field>
          <LineList label="Headlines" hint="Each headline makes its own designs." values={headlines} onChange={setHeadlines} max={5} maxLength={90} placeholder="Glow that lasts all day" />
          <LineList label="Supporting lines" hint="Optional. They rotate with the headlines, so they add no extra images." values={subheadlines} onChange={setSubheadlines} max={3} maxLength={140} placeholder="Vitamin C serum, made for sensitive skin" min={0} />
          <LineList label="Buttons" values={ctas} onChange={setCtas} max={3} maxLength={24} placeholder="Shop now" />
          <Field label="Colours">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {PRESET_COLORS.map((p) => (
                  <button key={p.label} type="button" onClick={() => setColors(p.colors)} className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:border-primary/50">
                    <span className="size-3 rounded-full border" style={{ background: p.colors.background }} />
                    <span className="size-3 rounded-full border" style={{ background: p.colors.accent }} />
                    {p.label}
                  </button>
                ))}
              </div>
              {(
                [
                  ['background', 'Background'],
                  ['text', 'Text'],
                  ['accent', 'Button'],
                  ['accentText', 'Button text'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">{label}</span>
                  <ColorInput value={colors[key]} onChange={(v) => setColors((c) => ({ ...c, [key]: v }))} swatches={[]} />
                </div>
              ))}
              {warnings.map((w) => (
                <p key={w} className="text-xs text-amber-600 dark:text-amber-400">
                  {w}
                </p>
              ))}
            </div>
          </Field>
          <Field label="Font">
            <Segmented value={font} onChange={setFont} options={(Object.keys(IMAGE_AD_FONTS) as ImageAdFont[]).map((f) => ({ value: f, label: IMAGE_AD_FONTS[f].label }))} />
          </Field>
          <Field label="Layouts">
            <Chips options={IMAGE_AD_LAYOUTS.map((l) => ({ value: l, label: IMAGE_AD_LAYOUT_LABELS[l].label, title: IMAGE_AD_LAYOUT_LABELS[l].description }))} value={layouts} onChange={setLayouts} />
          </Field>
          <Field label="Sizes">
            <Chips options={PACK_ASPECTS.map((a) => ({ value: a, label: PACK_SIZES[a].label }))} value={aspects} onChange={setAspects} />
          </Field>
          <div className="space-y-3 border-t pt-4">
            <div className="flex items-center justify-between text-sm">
              <span>
                <span className="font-semibold">{total}</span> images
              </span>
              <span className="text-xs text-muted-foreground">Free, no AI credits</span>
            </div>
            {total > IMAGE_AD_MAX && <Notice tone="warning">That is more than {IMAGE_AD_MAX}. Drop a layout, size, photo or headline.</Notice>}
            <Button variant="brand" className="w-full" disabled={!ready} loading={create.isPending} onClick={() => create.mutate()}>
              Make {total || ''} image ads
            </Button>
            {!photos.length && <p className="text-xs text-muted-foreground">Add at least one photo to start.</p>}
          </div>
        </div>
        <div className="space-y-4 rounded-2xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Preview</h3>
            <div className="flex flex-wrap gap-2">
              <Segmented size="sm" value={shownLayout} onChange={setPreviewLayout} options={layouts.map((l) => ({ value: l, label: IMAGE_AD_LAYOUT_LABELS[l].label }))} />
              <Segmented size="sm" value={shownAspect} onChange={setPreviewAspect} options={aspects.map((a) => ({ value: a, label: a }))} />
            </div>
          </div>
          <Preview props={previewProps} />
          <p className="text-center text-xs text-muted-foreground">
            The first photo, headline and button. Every combination is made at {size.width}×{size.height} and the other sizes you picked.
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your image ad sets</h2>
        {sets.isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : sets.data?.items.length ? (
          sets.data.items.map((s) => <SetCard key={s.id} set={s} open={openId === s.id} onOpen={() => setOpenId(openId === s.id ? null : s.id)} />)
        ) : (
          <EmptyState icon={<ImagePlus className="size-6" />} title="No image ads yet" description="Pick photos, write a headline and a button, then make every size at once." />
        )}
      </section>

      <AssetPicker open={picker === 'photos'} onOpenChange={(v) => setPicker(v ? 'photos' : null)} types={['image']} multiple max={6} initial={photos} title="Photos for the ads" onPick={setPhotos} />
      <AssetPicker open={picker === 'logo'} onOpenChange={(v) => setPicker(v ? 'logo' : null)} types={['image']} title="Logo" onPick={(a) => setLogo(a[0] ?? null)} />
    </div>
  );
}
