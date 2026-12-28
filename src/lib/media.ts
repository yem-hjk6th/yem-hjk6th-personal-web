// Project media: one thumbnail, a list of large images and an optional video,
// referenced from projects.yaml by a path relative to the media folders:
//   images (and video posters): src/assets/media/<slug>/  -> scaled down and
//     re-encoded (AVIF/WebP) by astro:assets; SVG drawings are served unchanged
//   videos: public/media/<slug>/  -> served unchanged (Astro does not process video)
// Images are only ever scaled down and compressed, never cropped or edited.
//
// Images can be shown zoomed in by display only (CSS object-fit, object-position
// and scale); the file itself is never edited:
//   zoom:  number >= 1, e.g. 1.6 (default 1)
//   focus: "X% Y%", the point the zoom centres on, e.g. "52% 72%" (default "50% 50%")
//   fit:   "cover" (fill the frame, cropping) or "contain" (show the whole image).
//          Default: "contain" for SVG drawings among the large images (shown at
//          their own aspect ratio, uncropped), "cover" for everything else.
//          Thumbnails keep their 4:3 frame; with "contain" they letterbox.
// When a field is empty, or its file is not in the repo yet, pages show the
// generated drawing instead.
import fs from 'node:fs';
import path from 'node:path';
import type { ImageMetadata } from 'astro';

export interface MediaImage {
  src: string;
  alt: string;
  zoom?: number;
  focus?: string;
  fit?: 'cover' | 'contain';
  credit?: string;
  caption?: string;
}
export interface MediaVideo {
  src: string; poster?: string; caption?: string; credit?: string;
  legend?: string; terms?: { term: string; text: string }[];
  narrow_src?: string; narrow_poster?: string; narrow_legend?: string; in_figure?: true; sound?: true;
  list_intro?: string; list?: string[]; list_style?: 'bullets'; list_after?: string;
}
export interface PrintCellData { folder: string; poster: string; narrow_poster?: string; label: string; caption: string; legend?: string; words: Record<string, string> }
export interface FourPairsData extends PrintCellData { model: string; cages: string }
export interface WoodBendData {
  poster: string; middle_poster: string; narrow_poster: string; label: string; caption: string; legend?: string;
  words: Record<'views' | 'play' | 'pause' | 'slider' | 'choose' | 'humidity' | 'mist' | 'on' | 'off' | 'mist_axis' | 'humidity_axis' | 'drawn' | 'time' | 'radii' | 'curvature' | 'eye' | 'measured' | 'difference' | 'none' | 'fails' | 'none_text', string>
    & { steps: Record<string, { name: string; start?: string; text: string }>; parts: Record<string, string>; models: Record<string, string>; short: Record<string, string> };
}
export interface BellowsFoldData { poster: string; middle_poster: string; narrow_poster: string; label: string; caption: string; legend?: string; states: { fold: number; base: number; load: number }[]; words: Record<string, string> & { steps: Record<string, { name: string; text: string }>; tour: Record<string, string> } }
export interface CloudTestData { data: string; poster: string; narrow_poster: string; label: string; caption: string; legend?: string; words: Record<string, string> & { kinds: Record<string, { name: string; text: string }>; nets: string[]; plural: Record<string, string> } }
export interface ClayColumnData { path: string; poster: string; narrow_poster?: string; label: string; caption: string; legend?: string; photo: { src: string; alt: string; credit: string }; words: Record<string, string> }
export interface RailPrintData { cell: string; path: string; poster: string; narrow_poster: string; label: string; caption: string; legend?: string; words: Record<string, string> }
export interface MycoPanelData { poster: string; middle_poster: string; narrow_poster: string; model: string; label: string; caption: string; legend?: string; patterns: { name: string; plain: string; share: number }[]; words: Record<'play' | 'pause' | 'close' | 'whole' | 'steps_label' | 'layer' | 'of' | 'week' | 'predicted' | 'drawn', string> & { weeks: string[]; steps: Record<string, { name: string; start?: string; text: string }> } }
export interface ModelViewData { story: 'terrace' | 'garage' | 'seventh' | 'prefab'; poster: string; narrow_poster: string; label: string; caption: string; legend?: string; words?: Record<string, string> }
export interface FigureKindData { is: 'Real robot' | 'Simulation' | 'Offline replay'; of?: string }
export interface Media { thumbnail?: MediaImage & { loop?: string }; images?: MediaImage[]; video?: MediaVideo; print_cell?: PrintCellData; wood_bend?: WoodBendData; bellows_fold?: BellowsFoldData; cloud_test?: CloudTestData; clay_column?: ClayColumnData; myco_panel?: MycoPanelData; rail_print?: RailPrintData; three_scans?: { file: string; poster: string; narrow_poster: string; label: string; caption: string; legend?: string; words: any }; model_view?: ModelViewData; lead_section?: string }

/**
 * A media item resolved for rendering. `asset` is set for raster images, `svgUrl`
 * for SVG drawings; `url` is whichever applies, null when the file is missing.
 */
export interface ResolvedImage extends MediaImage {
  asset: ImageMetadata | null;
  svgUrl: string | null;
  url: string | null;
  path: string;
  zoom: number;
  focus: string;
}

const PREFIX = '../assets/media/';
// Eager imports can emit unused images. Keep these model and print-head photos local, and the drawings of Section X and Parallel, whose live figures show the same parts.
const raster = import.meta.glob<ImageMetadata>([
  '../assets/media/**/*.{jpg,jpeg,png,webp,avif}',
  '!../assets/media/student-work/section_x_explosion{,_legend}.jpg',
  '!../assets/media/student-work/parallel_detail_axon_legend.jpg',
  '!../assets/media/vision-guided-pellet-extrusion/photo_extruder_hopper_on_robot.jpg',
  '!../assets/media/vision-guided-pellet-extrusion/photo_head_earlier_cage_on_robot.jpg',
], { eager: true, import: 'default' });
const svgs = import.meta.glob<string>('../assets/media/**/*.svg', { eager: true, query: '?url', import: 'default' });
const videoRoot = path.resolve(process.cwd(), 'public/media');
const FOCUS = /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/;

/** Raster image (or video poster) by its path under src/assets/media/. */
export const rasterAsset = (src: string): ImageMetadata | null => raster[PREFIX + src] ?? null;
export const svgAsset = (src: string): string | null => svgs[PREFIX + src] ?? null;
/** Width and height of a drawing from its viewBox: the page keeps the place while the file loads. */
export function svgSize(src: string): { width: number; height: number } | null {
  const box = /viewBox="([^"]+)"/.exec(fs.readFileSync(path.resolve(process.cwd(), 'src/assets/media', src), 'utf8').slice(0, 4000))?.[1].trim().split(/[\s,]+/).map(Number);
  return box?.length === 4 && box[2] > 0 && box[3] > 0 ? { width: Math.round(box[2]), height: Math.round(box[3]) } : null;
}

export function resolveImage(img: MediaImage | undefined, slug: string): ResolvedImage | null {
  if (!img) return null;
  if (!img.src || !img.alt) throw new Error(`${slug}: every media image needs src and alt`);
  const zoom = img.zoom ?? 1;
  const focus = img.focus ?? '50% 50%';
  if (typeof zoom !== 'number' || zoom < 1 || zoom > 4) throw new Error(`${slug}: media zoom must be a number from 1 to 4 (got ${img.zoom})`);
  if (!FOCUS.test(focus)) throw new Error(`${slug}: media focus must look like "52% 72%" (got ${img.focus})`);
  if (img.fit !== undefined && img.fit !== 'cover' && img.fit !== 'contain') throw new Error(`${slug}: media fit must be "cover" or "contain" (got ${img.fit})`);
  const asset = rasterAsset(img.src);
  const svgUrl = svgs[PREFIX + img.src] ?? null;
  return { ...img, zoom, focus, asset, svgUrl, url: asset?.src ?? svgUrl, path: `src/assets/media/${img.src}` };
}

export function resolveVideo(v: MediaVideo | undefined, slug: string) {
  if (!v) return null;
  if (!v.src) throw new Error(`${slug}: media video needs src`);
  const url = fs.existsSync(path.join(videoRoot, v.src)) ? `/media/${v.src}` : null;
  const narrowUrl = v.narrow_src && fs.existsSync(path.join(videoRoot, v.narrow_src)) ? `/media/${v.narrow_src}` : null;
  if (v.narrow_src && !narrowUrl) throw new Error(`${slug}: narrow video public/media/${v.narrow_src} is not in the repo`);
  return { ...v, url, poster: v.poster ? rasterAsset(v.poster) : null, narrowUrl, narrowPoster: v.narrow_poster ? rasterAsset(v.narrow_poster) : null, path: `public/media/${v.src}` };
}

/** Small inline markup for site text: HTML is escaped, **bold** becomes <strong>. */
export const inline = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

/** Story audio: public/media/<path>, served unchanged. A missing file fails the build. */
export interface MediaAudio { src: string; label: string; caption?: string }
export function resolveAudio(a: MediaAudio, slug: string) {
  if (!fs.existsSync(path.join(videoRoot, a.src))) throw new Error(`${slug}: story audio public/media/${a.src} is not in the repo`);
  return { ...a, url: `/media/${a.src}` };
}
