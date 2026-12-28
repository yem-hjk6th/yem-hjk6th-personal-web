// Content collections: projects and publications are read from content/*.yaml
// by Astro's file() loader and checked against these schemas at build time.
// A missing required field, a wrong type or an unknown key fails the build.
// (profile.yaml and experience.yaml are still read directly in lib/content.ts.)
import fs from 'node:fs/promises';
import { defineCollection, reference } from 'astro:content';
import { file, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';
import { load as parseYaml } from 'js-yaml';

const text = z.string().trim().min(1);
// The store does not keep file order, so each loader records it; lib/content.ts sorts by it.
const order = z.number().int().nonnegative();
const withOrder = (items: Record<string, unknown>[]) => items.map((item, i) => ({ ...item, order: i }));

// file() only logs a YAML syntax error and keeps the previous build's entries,
// so a broken file would ship stale content. Parse once up front and let it throw.
type Items = Record<string, unknown>[];
const yamlFile = (fileName: string, parser: (text: string) => Items): Loader => {
  const inner = file(fileName, { parser });
  return {
    ...inner,
    name: 'yaml-file',
    load: async (ctx) => {
      const raw = await fs.readFile(new URL(fileName, ctx.config.root), 'utf8');
      try { parser(raw); } catch (e) { throw new Error(`${fileName}: ${(e as Error).message}`); }
      return inner.load(ctx);
    },
  };
};

const mediaImage = z.object({
  src: text,
  alt: text,
  zoom: z.number().min(1).max(4).optional(),
  focus: z.string().regex(/^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/, 'focus must look like "52% 72%"').optional(),
  fit: z.enum(['cover', 'contain']).optional(),
  credit: text.optional(),
  caption: text.optional(),
}).strict();
// The home card's picture. loop: public/media/<loop>, a five-second film of the page's figure that begins with this picture.
const cardImage = mediaImage.extend({ loop: text.optional() });

// Text that sits with a clip or a story section (components/ClipFigure.astro, [slug].astro). Inline **bold** is allowed.
//   legend:     what the picture's colours and marks mean; paragraphs separated by a blank line
//   terms:      a short term / meaning list (a <dl>)
//   list_intro, list, list_after: a numbered list (or bullets with list_style: bullets) with a line before and after it
const listFields = {
  list_intro: text.optional(),
  list: z.array(text).min(1).optional(),
  list_style: z.literal('bullets').optional(),
  list_after: text.optional(),
};
const mediaVideo = z.object({
  src: text,
  poster: text.optional(),
  caption: text.optional(),
  credit: text.optional(),
  play: z.literal('manual').optional(), // 'manual': the poster stays until the visitor presses Play (read by Video.astro)
  legend: text.optional(),
  terms: z.array(z.object({ term: text, text }).strict()).min(1).optional(),
  // A second file for narrow portrait screens (like narrow_src of images); its own legend, if there is one, replaces legend while it plays.
  narrow_src: text.optional(),
  narrow_poster: text.optional(),
  narrow_legend: text.optional(),
  in_figure: z.literal(true).optional(), // the last step of the live figure of the section: it plays in the frame of the figure, and by itself only where the figure cannot run
  sound: z.literal(true).optional(), // the file (and the narrow one) has a sound track: it starts muted, the bar has a button Sound on/Sound off
  label: text.optional(), // what the clip shows, for visitors who do not see it; without it the caption is read out
  about: text.optional(), // folded under the caption as "About this film"
  words: z.array(z.object({ at: z.string().regex(/^\d+:\d\d$/), text }).strict()).min(1).optional(), // the film in words, with its times: stands in the same fold, below `about`
  ...listFields,
}).strict().refine((v) => !v.words || v.about, 'words need about: they stand in its fold');

// Optional illustrated sections on a project page, shown between "What I did" and "Result".
// `narrow_src` is a second drawing for phones (art direction, e.g. a portrait layout);
// both files are only scaled down and re-encoded.
// `name`: one or two words on the picture, only for `images_layout: wipe`; `rest`, `narrow_rest`: where the edge of such a pair rests, in percent from the left, given with its second image.
// `marks`: places [x, y] in percent of a picture that carry the numbers 1, 2, 3 of its caption, only for `images_layout: row`.
const storyImage = mediaImage.extend({ narrow_src: text.optional(), name: text.optional(), marks: z.array(z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)])).max(5).optional(), rest: z.number().min(0).max(100).optional(), narrow_rest: z.number().min(0).max(100).optional() }).strict();

// Three ways of losing points side by side, each a column as high as the share of test shapes still named correctly (components/PointColumns.astro).
//   data: the stored results of the page's main figure; object: one of its shapes; kinds: random, patches, plane; nets: before and after the training
const pointColumns = z.object({
  data: z.string().regex(/^\/media\//), object: text, poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, axis: text, slider: text, share: text, calls: text, kinds: z.array(text).length(3), nets: z.array(text).length(2), nets_label: text }).strict(),
}).strict();
// Every test shape as one bar, for two trainings (components/ShapeCity.astro). first: the two shares of the still picture, in percent.
const shapeCity = z.object({
  data: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(), first: z.array(z.number()).length(2),
  words: z.object({ play: text, pause: text, ways: z.array(text).length(3), ways_label: text, nets: z.array(text).length(2), levels: z.array(z.array(text).length(6)).length(3), slider: text, often: text, list: text, all: text }).strict(),
}).strict();
// One logged print replayed in 3D (components/PrintCell.astro). folder: under public/media/; words: every label in the figure
// ('%' stands for the camera letter or the playback rate).
const printCell = z.object({
  folder: text, poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  words: z.object({
    views: text, view_cell: text, view_nozzle: text, view_eye: text, full: text, unfull: text, width: text, speed: text, by: text, short_width: text, short_speed: text, target: text, play: text, pause: text, slider: text,
    rate: text, recorded: text, preset: text, preset_short: text, loop: text, pair: text, model: text, held: text, note_cell: text, note_nozzle: text, note_eye: text,
  }).strict(),
}).strict();
// One part printed twice at the same time, with flat and with curved layers (components/LayerPrint.astro). `path` and `model` are files under public/media/.
const layerPrint = z.object({
  path: text, model: text, poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    flat: text, curved: text, flat_note: text, flat_small: text.optional(), curved_note: text, extruder: text, sim: text, tilt: text, nothing: text, layer: text, of: text, lapse: text, views: text, both: text, close: text, robot: text, full: text, unfull: text, play: text, pause: text, slider: text,
  }).strict(),
}).strict();
// A cut through the same part, drawn at build time from the same path file (components/LayerSection.astro). The largest step to the side is written in the drawing.
const layerSection = z.object({
  path: text, label: text, caption: text, words: z.object({ flat: text, curved: text, flat_note: text, curved_note: text }).strict(),
}).strict();
// Two simulated beads with the same plastic flow, one with camera feedback (components/FeedLoop.astro).
const feedLoop = z.object({
  model: z.string().regex(/^\/media\//), poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  words: z.object({ left: text, right: text, width: text, speed: text, feed: text, target: text, play: text, pause: text }).strict(),
}).strict();
// Four camera pairs around one nozzle, replayed on the photo of the print's board (components/FourPairs.astro).
const fourPairs = z.object({
  folder: text, model: z.string().regex(/^\/media\//), cages: z.string().regex(/^\/media\//), poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  words: z.object({
    views: text, view_head: text, view_top: text, full: text, unfull: text, width: text, speed: text, by: text, short_speed: text, play: text, pause: text, slider: text, rate: text, camera: text, recorded: text, held: text, preset: text, target: text.optional(),
  }).strict(),
}).strict();
// The print head in 3D, step by step (components/HeadTour.astro); the section's image stays as the version without 3D.
const headTour = z.object({
  model: z.string().regex(/^\/media\//), poster: text, narrow_poster: text.optional(), label: text, caption: text,
  words: z.object({ play: text, pause: text, steps: z.record(z.enum(['whole', 'extruder', 'cage', 'cameras', 'scopes']), z.object({ name: text, short: text, text }).strict()), parts: z.record(z.string(), text) }).strict(), // short: said while the steps play by themselves
}).strict();
// Three plywood joints and a small house frame in 3D (components/PlyTenon.astro); the clips stay for pages without scripts.
const plySteps = z.array(z.object({ name: text, text }).strict());
const plyTenon = z.object({
  poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    play: text, pause: text, next: text, inside: text, inside_head: text, apart: text, of: text, slider: text, // apart: follows the name of a joint while it comes apart
    views: z.object({ // the order here is the order of the buttons
      frame: z.object({ name: text, steps: plySteps.length(3), done: text }).strict(),
      beam: z.object({ name: text, tour: text, steps: plySteps.length(5), inside: text }).strict(), // tour: the one sentence of the automatic round
      roof: z.object({ name: text, tour: text, steps: plySteps.length(4), inside: text }).strict(),
      foundation: z.object({ name: text, steps: plySteps.length(6), inside: text }).strict(),
    }).strict(),
    parts: z.record(z.string(), text),
  }).strict(),
}).strict();
// Section X: one unit comes apart in six directions (`arms`) and is cast, then the house is built unit by unit in 3D and opened along its long side (components/SectionX.astro); the section's drawing stays below it.
const sectionX = z.object({
  title: text.optional(), /* over the sentence of the step, where the section's heading stands right above */ path: z.string().regex(/^\/media\//), films: z.object({ wide: z.array(z.string().regex(/^\/media\//)).length(2), narrow: z.array(z.string().regex(/^\/media\//)).length(2) }).strict().optional(), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, slider: text, counter: text, arms_label: text, rooms_label: text, steps: z.record(z.enum(['unit', 'cast', 'base', 'hoist', 'walls', 'tubes', 'room', 'house']), z.object({ name: text, text }).strict()), arms: z.record(z.enum(['roof', 'wall', 'doors', 'window', 'floor', 'cage']), z.object({ name: text, text, parts: z.record(z.string(), text) }).strict()), rooms: z.record(z.enum(['studio', 'court', 'room']), z.object({ name: text, text }).strict()), parts: z.record(z.string(), text) }).strict(),
}).strict();
// Timed extrusion runs as an instrument (components/ClayBench.astro). runs: seconds for 10 mm of clay, three runs per setting;
// the model is fitted to them at build time. words: every label in the figure ('%' stands for a number).
const clayBench = z.object({
  poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  runs: z.array(z.object({ bar: z.number().positive(), motor: z.number().positive(), seconds: z.array(z.number().positive()).length(3) }).strict()).min(4),
  words: z.object({
    pressure: text, motor: text, v: text, r: text, x: text, lane: text, line: text, unit: text, setting: text, tested: text, between: text, key_test: text, key_ring: text, wide: text, even: text, thin: text, match: text, play: text, pause: text,
    tour_gap: text, tour_match: text, tour_between: text, // what the demonstration says, a sentence for each step; at a tested setting it gives the times (tested)
  }).strict(),
}).strict();
// The sensor cage from one to four camera pairs (components/CageFigure.astro).
const cageFig = z.object({
  model: z.string().regex(/^\/media\//), cages: z.string().regex(/^\/media\//), poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  steps: z.array(z.object({ name: text, short: text, text }).strict()).length(4), // short: said while the versions follow each other by themselves
  words: z.object({ steps: text, hint: text, in_view: text, seen: text, blind: text, broke: text, ribs: text, flat: text, play: text, pause: text }).strict(),
}).strict();
// Wood strips that bend while they dry, in 3D (components/WoodBend.astro); it takes the lead slot, and the project's video becomes the version
// without JavaScript or WebGL. The course of the bending and the predicted radii are in scripts/woodbend/data.js.
const woodBend = z.object({
  poster: text, middle_poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    views: text, play: text, pause: text, slider: text, choose: text, humidity: text, mist: text, on: text, off: text, mist_axis: text, humidity_axis: text, drawn: text, time: text, radii: text, curvature: text, eye: text, measured: text, difference: text, none: text, fails: text, none_text: text,
    steps: z.record(z.enum(['chamber', 'bending', 'prediction']), z.object({ name: text, start: text.optional(), text }).strict()), parts: z.record(z.string(), text), models: z.record(z.string(), text), short: z.record(z.string(), text),
  }).strict(),
}).strict();
// A clay column printed along the program's path, its layers from above, and the finished piece (components/ClayColumn.astro).
// path: public/media/<path> (program points and the calculated rest position of the loops); photo: the picture the finished piece is drawn after.
const clayColumn = z.object({
  path: text, poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  photo: z.object({ src: text, alt: text, credit: text }).strict(),
  words: z.object({
    views: text, whole: text, nozzle: text, piece: text, photo: text, core: text, clay: text, drawn: text, taken: text, play: text, pause: text, slider_layer: text, slider_growth: text, layer: text, of: text, height: text, path: text, speed: text,
    plan_now: text, plan_next: text, layer_from: text, layer_to: text, growth_from: text, growth_to: text, tour_whole: text, tour_nozzle: text, tour_piece: text, tour_photo: text, note_whole: text, note_nozzle: text, note_piece: text, note_photo: text, // tour_: short notes while the figure plays by itself
  }).strict(),
}).strict();
// A folded paper bellows in 3D, from flat sheets to the load test (components/BellowsFold.astro). states: rows of the paper's table;
// the project's `video` becomes the version without JavaScript or WebGL.
const bellowsFold = z.object({
  poster: text, middle_poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  states: z.array(z.object({ fold: z.number(), base: z.number(), load: z.number() }).strict()).min(1),
  words: z.object({
    play: text, pause: text, slider: text, degrees: text, steps_label: text, states_label: text, fold: text, base: text, load: text, load_now: text, mountain: text, valley: text, flat: text, carries: text, holds: text, locking: text, axis_load: text, axis_load_short: text,
    tour: z.record(z.enum(['pattern', 'fold', 'join', 'push', 'lock', 'row', 'jump']), text), // short notes while the figure plays by itself; push, lock: compression below and above the angle at which it locks; row, jump: three states side by side, being loaded and loaded
    steps: z.record(z.enum(['pattern', 'fold', 'join', 'compress', 'load']), z.object({ name: text, text }).strict()),
  }).strict(),
}).strict();
// Test shapes with points missing and the answers of five networks (components/CloudTest.astro); data: a JSON file of stored results.
const cloudTest = z.object({
  data: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    says: text, right: text, wrong: text, released: text, same: text, confidence: text, class: text, all: text, left: text, left_all: text, cameras: text, objects: text, kinds_label: text, nets_label: text, slider: text, axis: text, complete: text, complete_short: text, value_share: text, value_views: text, whole_text: text, play: text, pause: text,
    kinds: z.record(z.enum(['random', 'patch', 'plane', 'views']), z.object({ name: text, text }).strict()), nets: z.array(text).length(5), plural: z.record(z.string(), text),
  }).strict(),
}).strict();
// A robot program run by a large arm on a rail (components/RailPrint.astro); cell: meshes, path: the layers. The project's `video` becomes the version without JavaScript or WebGL.
const railPrint = z.object({
  cell: z.string().regex(/^\/media\//), path: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    views: text, whole: text, nozzle: text, top: text, piece: text, play: text, pause: text, slider_layer: text, slider_turn: text, layer: text, of: text, height: text, time: text, lean: text, length: text, length_all: text, axes: text, rail: text, rail_at: text,
    layer_from: text, layer_to: text, turn_from: text, turn_to: text, sim: text, note_piece: text, note_side: text, note_last: text, note_whole: text, note_nozzle: text, note_top: text, // sim stands in the picture all the time; piece, side and last are the round, the other three the views a visitor chooses
  }).strict(),
}).strict();
// Nozzle tilt along a curved layer, planned in the browser (components/TiltPlan.astro); the section's clip stays for pages without JavaScript.
const tiltPlan = z.object({
  model: z.string().regex(/^\/media\//), poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, views: text, view_robot: text, view_dome: text, weight: text, tilt: text, slope: text, blocked: text, cuts: text, cuts_here: text, along: text, axis: text, now_tilt: text, now_slope: text, off: text, turn: text,
    learn: text, learn_stop: text, learn_again: text, learn_hint: text, learn_note: text, learn_state: text, learn_same: text, learned: text }).strict(),
}).strict();
// The heat-flux test box as a cut-away (components/HeatBox.astro); the still picture carries the labels without JavaScript.
const heatBox = z.object({
  poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, views: text, box: text, stack: text, note_box: text, note_stack: text,
    box_foam: text, box_panel: text, box_sensors: text, box_mat: text, box_arduino: text, box_logger: text, stack_sensor: text, stack_couple: text, stack_panel: text, stack_plate: text, stack_mat: text, stack_foam: text }).strict(),
}).strict();
// Two sketches in the nets of a registration network, and the table of all test runs (components/WarpNets.astro); data: a JSON file of stored results.
const warpNets = z.object({
  data: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(), table: text, notes: text.optional(),
  words: z.object({ play: text, pause: text, pull: text, before: text, after: text, score: text, trained: text, trained_on: text, median: text, pairs_label: text }).strict(),
}).strict();
// A sound and the loop that makes it: a string or four comb filters (components/SoundLoop.astro); the section's audio files stay for pages without JavaScript.
const soundLoop = z.object({
  mode: z.enum(['string', 'combs']), src: z.string().regex(/^\/media\//).optional(), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ pluck: text.optional(), phrase: text.optional(), dry: text.optional(), wet: text.optional(), stop: text, slow: text, pause: text, silent: text, live: text, ready: text, time: text,
    round: text.optional(), round_long: text.optional(), wave: text.optional(), overtones: text.optional(), pitch: text.optional(), loss: text.optional() }).strict(),
}).strict();
// One recorded print from seven minutes down to one robot packet (components/RosReplay.astro); the section's clip stays for pages without JavaScript.
const rosReplay = z.object({
  views: z.array(z.enum(['whole', 'ten', 'one', 'reply', 'stop'])).min(1).optional(), // the first ones of the five, if not all
  texts: z.partialRecord(z.enum(['whole', 'ten', 'one', 'reply', 'stop']), text).optional(), // in place of the same ones in `words`, which two pages share
  model: z.string().regex(/^\/media\//), pictures: z.string().regex(/^\/media\//), poster: text, narrow_poster: text.optional(), label: text, caption: text, legend: text.optional(),
  words: z.object({
    play: text, pause: text, views_label: text, zoom: text, gap: text, faster: text, slower: text, real: text, line: text, printed: text, pictures: text, width: text, speed: text, replies: text, number: text, read: text, blind: text,
    camera: text, borescope: text, sent: text, sent_short: text, port: text, matched: text, matched_short: text, difference: text, calculated: text, law: text, robot: text, bridge: text, life: text, alive: text, silent: text, waits: text, leads: text,
    names: z.record(z.enum(['whole', 'ten', 'one', 'reply', 'stop']), text), texts: z.record(z.enum(['whole', 'ten', 'one', 'reply', 'stop']), text),
  }).strict(),
}).strict();
// One printed panel measured by a scanner, by photogrammetry and by a stereo camera (components/ThreeScans.astro). file: the three height maps.
const scanKind = z.object({ name: text, short: text }).strict(), perView = z.object({ all: text, scan: text, photo: text, stereo: text }).strict();
const threeScans = z.object({
  file: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, choose: text, all: text, cut: text, difference: text, split: text, scale_from: text, scale_to: text, found: text, here: text, off: text, key_scan: text, key_sensor: text, bead: text, kinds: z.object({ scan: scanKind, photo: scanKind, stereo: scanKind }).strict(), note: perView.extend({ end: text }), note_diff: perView, note_split: z.object({ photo: text, stereo: text }).strict() }).strict(),
}).strict();
// A panel printed by the arm and grown over by mycelium in 3D (components/MycoPanel.astro). model: the arm (public/); patterns: the three toolpaths
// of the paper's Figure 6 in the order shown, share in per cent of the print area; the project's `video` becomes the version without JavaScript or WebGL.
const mycoPanel = z.object({
  poster: text, middle_poster: text, narrow_poster: text, model: text, label: text, caption: text, legend: text.optional(),
  patterns: z.array(z.object({ name: text, plain: text, share: z.number() }).strict()).length(3),
  words: z.object({
    play: text, pause: text, close: text, whole: text, steps_label: text, layer: text, of: text, week: text, predicted: text, drawn: text, weeks: z.array(text).length(5),
    steps: z.record(z.enum(['space', 'print', 'growth']), z.object({ name: text, start: text.optional(), text }).strict()),
  }).strict(),
}).strict();
// Addresses of earlier sections that are now the last step of a live figure, a film (`in_figure` in the videos of its section): each leads to that step.
const oldPlaces = z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1);
// Xiayan Road Station in 3D: the skylines become two screens and the screens the shell (components/SkylineStation.astro); the section's clip stays for pages
// without JavaScript or WebGL. render: the picture that can be laid over the model.
const skylineStation = z.object({
  poster: text, narrow_poster: text, render: text, label: text, caption: text, legend: text.optional(), anchors: oldPlaces,
  words: z.object({
    play: text, pause: text, slider: text, open: text, whole: text, view: text, compare: text, render_note: text, render: text, model: text, wipe: text, // open: the sentence of the first picture; whole: that of the finished station
    steps: z.record(z.enum(['site', 'lines', 'screens', 'shell', 'blocks', 'facade', 'river']), z.object({ name: text, text }).strict()),
    views: z.record(z.enum(['whole', 'rails', 'facade']), text),
  }).strict(),
}).strict();
// EEG signals turned into a color picture and read by a network, in 3D (components/BrainPicture.astro); the signals are synthetic, the scores are the paper's.
const brainPicture = z.object({
  poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  stops: z.array(z.object({ name: text, text }).strict()).length(5), bands: z.array(z.object({ name: text, hz: text }).strict()).length(3), answers: z.array(text).length(2),
  scores: z.object({ title: text, note: text.optional(), bars: z.array(z.object({ name: text, value: z.number().min(0).max(100) }).strict()).min(1) }).strict(),
  words: z.object({ play: text, pause: text, slider: text }).strict(),
}).strict();
// The office tower of 2021 in 3D: one surface comes down from the roof edge and becomes the canopy (components/TowerSkin.astro). render: the picture that can be laid over the model.
const towerSkin = z.object({
  poster: text, narrow_poster: text, render: text, label: text, caption: text, legend: text.optional(), anchors: oldPlaces,
  words: z.object({
    play: text, pause: text, slider: text, fins: text, fins_count: text, fins_gap: text, fins_mark: text, compare: text, render_note: text, render: text, model: text, wipe: text,
    steps: z.record(z.enum(['tower', 'corner', 'surface', 'arch', 'fins', 'dusk', 'street']), z.object({ name: text, text }).strict()),
  }).strict(),
}).strict();
// Lanling Station in 3D: two cup outlines become the two halves of the roof (components/LanlingCups.astro). render: the picture that can be laid over the model.
const lanlingCups = z.object({
  poster: text, narrow_poster: text, render: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    play: text, pause: text, slider: text, done: text, square: text, cups: text, view: text, compare: text, render_note: text, render: text, model: text, wipe: text,
    steps: z.record(z.enum(['cups', 'stretch', 'depth', 'join', 'lattice']), z.object({ name: text, text }).strict()),
    views: z.record(z.enum(['station', 'square', 'cups']), text),
  }).strict(),
}).strict();
const pairChart = z.object({ title: text, min: z.number(), max: z.number(), ticks: z.array(z.number()).min(2), first: text, second: text, rows: z.array(z.object({ name: text, first: z.number(), second: z.number() }).strict()).min(1), caption: text }).strict();
// The whole Parallel project in one figure: building, corner pulled apart, two stairs (components/Parallel.astro).
const parallel = z.object({
  poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(), list: text,
  anchors: z.array(z.string().regex(/^[a-z0-9-]+$/)), // addresses of earlier sections; each leads to its step (scripts/parallel/mount.js)
  words: z.object({
    play: text, pause: text, slider: text, open: text, // open: says what the buttons of the groups do
    steps: z.record(z.enum(['massing', 'corner', 'egress']), z.object({ name: text, title: text, text, then: z.partialRecord(z.enum(['bar', 'copies', 'roof', 'dusk']), z.object({ title: text, text }).strict()).optional() /* name: on the button; title and text: beside the figure; then: those of the later parts of a step */ }).strict()),
    names: z.record(z.enum(['tenon', 'stringer', 'egress', 'floor', 'steps', 'deck', 'insulation', 'metal', 'skylight']), text),
    groups: z.record(z.enum(['ground', 'frame', 'stair', 'facade', 'roof']), z.object({ name: text, text }).strict()),
    parts: z.array(text).length(41),
  }).strict(),
}).strict();

// Six wood strips in eight measured states and all measured changes (components/StripStates.astro); the numbers are in scripts/strips/strips.json.
const stripStates = z.object({
  poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ states: z.record(z.enum(['sanded', 'days14', 'days19', 'wet17', 'wet20', 'dried', 'wet2', 'hours4']), z.object({ name: text, short: text, text }).strict()) }).catchall(text),
}).strict();

// A scanned machine, the free space around its nozzle and the mount fitted into it version by version (components/ScanFit.astro); scan and mount: packs of scripts/scanfit/.
const scanFit = z.object({
  scan: z.string().regex(/^\/media\//), mount: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({
    views: text, play: text, pause: text, version: text, versions_tab: text, places_tab: text, ball: text, turn: text, level: text, low: text,
    run: z.object({ name: text, when: text, text }).strict(), // short, run: said while the story goes on by itself; run: all versions in a row
    scan: z.object({ tab: text, name: text, what: text, short: text, text, slider: text, done: text }).strict(),
    free: z.object({ tab: text, name: text, short: text, text, fits: text, fits_what: text, tight: text, tight_what: text }).strict(),
    versions: z.array(z.object({ name: text, when: text, text }).strict()).length(5), // the bodies in the pack
    robot: z.object({ tab: text, name: text, what: text, short: text, text }).strict(), places: z.array(z.object({ tab: text, mm: text, name: text, text }).strict()).length(3),
  }).strict(),
}).strict();
// What the nozzle of a robot on a rail reaches along a printed wall (components/ReachStory.astro). reach: computed distances and the person; cell: the robot.
const reachStory = z.object({
  reach: z.string().regex(/^\/media\//), cell: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, carriage: text, carriage_slider: text, lean: text, lean_slider: text, said: text, all: text, first: text, steps: z.record(z.enum(['fixed', 'moving', 'tilted', 'mine']), z.object({ name: text, text }).strict()) }).strict(), // said: for screen readers, % = the length in reach; all: the same when it is the whole wall; first: the number in the still picture
}).strict();
// A real print as the points measured by a stereo camera on the robot (components/StereoPrint.astro). picture: false takes the view "Picture to points" away.
const stereoStep = z.object({ name: text, from: text, way: text, to: text, slider: text, short: text, text }).strict(); // short: said while the steps follow each other by themselves
const stereoPrint = z.object({
  file: text, picture: z.boolean(), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ views: text, play: text, pause: text, layer: text, camera: text, tool: text, path: text, picture: text, steps: z.object({ print: stereoStep, shot: stereoStep, robot: stereoStep }).strict() }).strict(),
}).strict();

// A second print seen by a stereo camera from 30 places (components/OrbitScan.astro); folder: data and pictures of scripts/orbitscan/. join: one sentence per shot.
const orbitStep = z.object({ name: text, text: z.array(text).min(1) }).strict(), twoEnds = z.array(text).length(2);
const orbitScan = z.object({
  folder: z.string().regex(/^\/media\/.+\/$/), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ steps: z.object({ views: orbitStep, heights: orbitStep, join: orbitStep.extend({ text: z.array(text).length(3) }) }).strict(), ends: z.object({ views: twoEnds, heights: twoEnds, join: twoEnds, seat: twoEnds }).strict(), slider: z.object({ views: text, heights: text, join: text, seat: text }).strict() }).catchall(text),
}).strict();

// A print bed measured with a sheet of paper, and one print program in two versions, flat and following the bed (components/UnevenBed.astro); the numbers are in scripts/unevenbed/bed.json.
const unevenBed = z.object({
  poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ steps: z.record(z.enum(['bed', 'touch', 'flat', 'follow']), z.object({ tab: text, name: text, text }).strict()) }).catchall(text),
}).strict();

// One marker seen by a camera on a robot arm from 18 places (components/HandEye.astro); poses and results: scripts/handeye/poses.json.
const handEye = z.object({
  model: z.string().regex(/^\/media\//), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  words: z.object({ play: text, pause: text, playing: text, size: text, file: text, paper: text, mean: text, unit: text, close: text, camera: text, assumed: text, off: text, all: text, states: z.record(z.enum(['file', 'between', 'printed', 'best', 'small']), z.object({ name: text, text }).strict()) }).strict(), // playing: below the picture while the shots follow each other by themselves
  check: text, // always in view: what the result is worth
}).strict();

// What the figure below shows (components/FigureKind.astro). Offline replay: software runs on the recording of a real print. of: which robot or print, in a few words.
const kind = z.object({ is: z.enum(['Real robot', 'Simulation', 'Offline replay']), of: text.optional() }).strict();
// One part of a section that shows several studies (`parts:`): a smaller heading, an address and a figure of its own.
const storyPart = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  heading: text,
  fold: z.literal(true).optional(), // closed at first, like a section with `fold`
  body: text,
  kind: kind.optional(),
  layer_print: layerPrint.optional(), hand_eye: handEye.optional(), orbit_scan: orbitScan.optional(), layer_section: layerSection.optional(),
  link: z.object({ label: text, url: z.string().regex(/^(\/|https:\/\/)/, 'link url must start with / or https://') }).strict().optional(),
}).strict();
// The big sheet of a project: drag, zoom, places (components/SheetWalk.astro). path: folder under public/media/ with the tiles; from: where the first view of a phone begins, in metres along the sheet.
const sheetWalk = z.object({
  path: text, from: z.number(), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(),
  places: z.array(z.object({ name: text, at: z.array(z.number()).length(3) }).strict()).min(2), // at: middle along the sheet, height of the middle, width of the view, in metres; the first one is the whole sheet
  words: z.object({ in: text, out: text, full: text, unfull: text, places: text, keys: text, shown: text.includes('%') }).strict(),
}).strict();

// A section of a series page: the live figure of another project (components/SeriesFigure.astro), with a caption and a legend of its own if these are given (legend: false: none).
// row: two to four small pictures below it; files: a quiet line of files to open.
const figureOf = z.object({ project: z.string().regex(/^[a-z0-9-]+$/), caption: text.optional(), legend: z.union([text, z.literal(false)]).optional(), row: z.array(storyImage).min(2).max(4).optional(), files: z.array(z.object({ label: text, href: z.string().regex(/^\/media\//, 'a file of the site') }).strict()).min(1).max(4).optional() }).strict();

const storySection = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  heading: text,
  sub: text.optional(), // a quiet second line under the heading: name and year of the project
  fold: z.literal(true).optional(), // closed at first, opens on a tap (components/StoryFold.astro): body, list and live figure
  group: text.optional(), // small label above the heading when it differs from the previous section's
  // A larger heading: this section and the next ones belong together, up to the next chapter. The first chapter begins above the figure in the lead slot, so it must be at the first section.
  chapter: z.object({ id: z.string().regex(/^[a-z0-9-]+$/), heading: text, label: text.optional(), text: text.optional() }).strict().optional(),
  was_on: z.string().regex(/^[a-z0-9-]+$/).optional(), // the page on which this section stood before: its old address there leads here
  after_result: z.literal(true).optional(), // the section takes up a question that the result leaves open: it stands behind the result
  body: text,
  kind: kind.optional(),
  ...listFields,
  list_when: z.literal('no_scripts').optional(), // the list repeats the steps of a live figure: only for pages without JavaScript
  images: z.array(storyImage).optional(),
  // 'pair': two landscape images share one row from 40rem (stacked on phones); default: each landscape image spans the row.
  // 'wipe': the first two images, from one camera, lie one over the other, with an edge that can be drawn across (components/WipePair.astro); more images stand below them.
  // 'wide': from 64rem on the images are as wide as the figure at the top of the page.
  // 'row': two to four small pictures of one thing beside each other, each with a name (components/FigureRow.astro).
  images_layout: z.enum(['pair', 'wipe', 'wide', 'row']).optional(),
  videos: z.array(mediaVideo).optional(),
  videos_when: z.literal('no_scripts').optional(), // the clips repeat a live figure of the page: only for pages without JavaScript
  videos_first: z.literal(true).optional(), // the clips stand above the images
  point_columns: pointColumns.optional(),
  shape_city: shapeCity.optional(),
  print_cell: printCell.optional(),
  layer_print: layerPrint.optional(),
  rail_print: railPrint.optional(),
  layer_section: layerSection.optional(),
  feed_loop: feedLoop.optional(),
  four_pairs: fourPairs.optional(),
  head_tour: headTour.optional(),
  ply_tenon: plyTenon.optional(),
  section_x: sectionX.optional(),
  strip_states: stripStates.optional(),
  scan_fit: scanFit.optional(),
  reach_story: reachStory.optional(),
  stereo_print: stereoPrint.optional(),
  orbit_scan: orbitScan.optional(),
  three_scans: threeScans.optional(),
  uneven_bed: unevenBed.optional(),
  hand_eye: handEye.optional(),
  skyline_station: skylineStation.optional(),
  pair_chart: pairChart.optional(),
  clay_bench: clayBench.optional(),
  cage_fig: cageFig.optional(),
  tilt_plan: tiltPlan.optional(),
  ros_replay: rosReplay.optional(),
  heat_box: heatBox.optional(),
  sound_loop: soundLoop.optional(),
  warp_nets: warpNets.optional(),
  brain_picture: brainPicture.optional(),
  parallel: parallel.optional(),
  tower_skin: towerSkin.optional(),
  figure_of: figureOf.optional(),
  lanling_cups: lanlingCups.optional(),
  sheet_walk: sheetWalk.optional(),
  // Audio clips (public/media/<slug>/*.mp3), each with its own play button; never autoplayed or preloaded.
  audios: z.array(z.object({ src: text, label: text, caption: text.optional() }).strict()).optional(),
  link: z.object({ label: text, url: z.string().regex(/^(\/|https:\/\/)/, 'link url must start with / or https://') }).strict().optional(),
  parts: z.array(storyPart).min(1).optional(), // the list on the page names the section only; the address of a part leads to the part
}).strict();

// A building model with its clash list, sheets and schedule (components/ModelView.astro). story: a name from the list in that component.
const modelView = z.object({ story: z.enum(['terrace', 'garage', 'seventh', 'prefab']), poster: text, narrow_poster: text, label: text, caption: text, legend: text.optional(), words: z.record(z.string(), text).optional() }).strict();

// `media: []` means "no media yet".
const media = z.union([
  z.array(z.never()).max(0).transform(() => ({})),
  z.object({ thumbnail: cardImage.optional(), images: z.array(mediaImage).optional(), video: mediaVideo.optional(), print_cell: printCell.optional(), wood_bend: woodBend.optional(), bellows_fold: bellowsFold.optional(), cloud_test: cloudTest.optional(), clay_column: clayColumn.optional(), myco_panel: mycoPanel.optional(), rail_print: railPrint.optional(), three_scans: threeScans.optional(), model_view: modelView.optional(), lead_section: text.optional() }).strict(), // lead_section: id of the story section whose live figure takes the lead slot
]);

const projects = defineCollection({
  // Entry ids come from each item's `slug`.
  loader: yamlFile('content/projects.yaml', (t) => withOrder(parseYaml(t) as Items)),
  schema: z.object({
    order,
    slug: z.string().regex(/^[a-z0-9-]+$/),
    after: text.optional(), // the page that it follows in the lists, wherever it stands in the file
    title: text,
    years: text,
    meta: z.object({ place: text.optional(), role: text, card_role: text.optional() }).strict(), // card_role: a shorter role for the list on the home page
    tags: z.array(text).min(1),
    areas: text.optional(), // the line "Areas" at the top in words of its own, instead of the names of the tags
    status: z.literal('draft').optional(),
    draft_note: text.optional(), // one small line at the top, shown only while status is draft
    // Older pages whose content stands on this one: where this page is built, they leave the lists, and their addresses lead here (pages/projects/[moved].astro).
    // to: the part that opens, else the top of the page; ids: parts of the old page that have another name here, old: new; new may be an address on another page
    replaces: z.array(z.object({ slug: z.string().regex(/^[a-z0-9-]+$/), to: text.optional(), ids: z.record(z.string(), text).optional() }).strict()).min(1).optional(),
    card_summary: text.optional(), // one sentence for the home list and grid; falls back to the first sentence of `problem`
    key_result: text.optional(), // one or two sentences directly under the page title
    // What a shared link and a search result show: what the project is, in at most 160 characters (more is cut off there).
    // picture: shown instead of the home card's picture; both are cut to 1200 x 630 around their middle.
    share: z.object({ text: text.max(160), picture: z.object({ src: text, alt: text }).strict().optional() }).strict().optional(),
    role: text,
    credits: text,
    problem: text,
    what_i_did: text,
    story: z.array(storySection).optional(),
    result: text.nullable(),
    publications: z.array(reference('publications')).optional(),
    // A link is an external URL or a path on this site (e.g. /projects/x/#section).
    links: z.array(z.object({ label: text, url: z.union([z.url(), z.string().regex(/^\/[^/]/, 'link url must be a full URL or start with /')]) }).strict()),
    media,
  }).strict(),
});

const publicationsFile = (text: string) => parseYaml(text) as Record<'publications' | 'presentations' | 'exhibitions', Items>;

const publications = defineCollection({
  loader: yamlFile('content/publications.yaml', (t) => withOrder(publicationsFile(t).publications)),
  schema: z.object({
    order,
    id: z.string().regex(/^[a-z0-9-]+$/),
    type: z.enum(['conference paper', 'journal paper', 'patent']),
    authors: text,
    year: z.number().int(),
    title: text,
    venue: text,
    doi: text.nullable().optional(),
    url: z.url().optional(),
  }).strict(),
});

// Presentations and exhibitions have no ids in the file; number them in order.
const talk = z.object({ order, id: z.string(), title: text, venue: text, year: z.number().int() }).strict();
const numbered = (key: 'presentations' | 'exhibitions') => (t: string) =>
  withOrder(publicationsFile(t)[key]).map((item, i) => ({ id: `${key}-${i + 1}`, ...item }));

const presentations = defineCollection({ loader: yamlFile('content/publications.yaml', numbered('presentations')), schema: talk });
const exhibitions = defineCollection({ loader: yamlFile('content/publications.yaml', numbered('exhibitions')), schema: talk });

export const collections = { projects, publications, presentations, exhibitions };
