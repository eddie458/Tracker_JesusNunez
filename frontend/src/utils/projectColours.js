// Project colours: the presets in the colour picker, the lighter shade drawn at night, the text on
// a project's badge, and the checks behind the picker's warnings, for a colour that is hard to see
// on the page or looks like another project's.
import { THEMES } from './themes.js';

const HEX = /^#([\da-f]{6})$/i;
export const isHexColour = (value) => HEX.test(value ?? '');

const channels = (hex) => [0, 2, 4].map(i => parseInt(HEX.exec(hex)[1].slice(i, i + 2), 16) / 255);
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

const toHex = (linear) => '#' + linear
  .map(c => Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255).toString(16).padStart(2, '0'))
  .join('');

// The colour CSS draws for color-mix(in oklab, hex, #fff amount): how tokens.css lightens project
// colours at night.
export function liftColor(hex, amount) {
  const colour = toOklab(channels(hex).map(toLinear));
  const white = toOklab([1, 1, 1]);
  return toHex(fromOklab(colour.map((value, i) => value + (white[i] - value) * amount)));
}

const luminance = (hex) => channels(hex).map(toLinear).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// White or black, whichever reads better on the colour.
export function inkOn(hex) {
  return contrastRatio(hex, '#ffffff') >= contrastRatio(hex, '#000000') ? '#ffffff' : '#000000';
}

// How far tokens.css lightens project colours at night (--project-lift).
export const NIGHT_LIFT = 0.32;
export const nightShade = (hex) => liftColor(hex, NIGHT_LIFT);

// A line badge's text colour in day and night, or null for a project without a usable colour.
export function badgeInks(hex) {
  if (!isHexColour(hex)) return null;
  return { day: inkOn(hex), night: inkOn(nightShade(hex)) };
}

// How far apart two colours look, as OKLab ΔE ×100 by day and between their night shades,
// whichever is closer: with full colour vision, and with protanopia or deuteranopia, the red-green
// colour blindness most people with a colour vision deficiency have. The simulation is Machado,
// Oliveira and Fernandes (2009) at full severity.
const SIMULATIONS = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};

function seen(hex, kind) {
  const linear = channels(hex).map(toLinear);
  if (!kind) return toOklab(linear);
  return toOklab(SIMULATIONS[kind].map(row => Math.min(1, Math.max(0, row[0] * linear[0] + row[1] * linear[1] + row[2] * linear[2]))));
}

const deltaE = (a, b, kind) => {
  const [x, y] = [seen(a, kind), seen(b, kind)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * 100;
};

export function colourDistance(a, b) {
  const pairs = [[a, b], [nightShade(a), nightShade(b)]];
  return {
    normal: Math.min(...pairs.map(([x, y]) => deltaE(x, y))),
    colourBlind: Math.min(...pairs.flatMap(([x, y]) => [deltaE(x, y, 'protan'), deltaE(x, y, 'deutan')])),
  };
}

// Below these two colours look alike: to anyone, or with red-green colour blindness. Badges also
// carry each project's code, so a colour-blind reader can still tell projects apart between 6 and
// the usual target of 8.
export const LOOK_ALIKE = { normal: 15, colourBlind: 6 };
// A project's line is a mark on the page, so it needs 3:1 against the canvas (WCAG 1.4.11).
export const MARK_CONTRAST = 3;

// Seven presets chosen by computation rather than by eye: every pair stays at least 15 apart with
// full colour vision and 8 apart with protanopia or deuteranopia, by day and in their night shades,
// and each stands 3:1 against the canvas of every palette in day and night.
export const PROJECT_PRESETS = [
  { name: 'Raspberry', hex: '#d03f70' },
  { name: 'Gold', hex: '#b48e23' },
  { name: 'Olive', hex: '#465c00' },
  { name: 'Sky', hex: '#0b9dcb' },
  { name: 'Cobalt', hex: '#0021b9' },
  { name: 'Violet', hex: '#9147e9' },
  { name: 'Plum', hex: '#711654' },
];

export const presetName = (hex) => PROJECT_PRESETS.find(preset => preset.hex === hex?.toLowerCase())?.name ?? null;

// The day canvas is white in every palette; at night it is the palette's darkest neutral.
const NIGHT_CANVASES = THEMES.map(theme => theme.neutral[950]);

// Where a colour's line would be hard to see: on the white day page, or at night on the darkest
// canvas of any palette, after the night lift.
export function faintIn(hex) {
  if (!isHexColour(hex)) return [];
  const night = nightShade(hex);
  return [
    ...(contrastRatio(hex, '#ffffff') < MARK_CONTRAST ? ['day'] : []),
    ...(NIGHT_CANVASES.some(canvas => contrastRatio(night, canvas) < MARK_CONTRAST) ? ['night'] : []),
  ];
}

// The other projects whose colour looks like this one, closest first. `everyone` says whether it
// looks alike with full colour vision too, or only with red-green colour blindness.
export function lookAlikes(hex, projects) {
  if (!isHexColour(hex)) return [];
  return projects
    .filter(project => isHexColour(project.color))
    .map(project => ({ project, ...colourDistance(hex, project.color) }))
    .filter(({ normal, colourBlind }) => normal < LOOK_ALIKE.normal || colourBlind < LOOK_ALIKE.colourBlind)
    .map(match => ({ ...match, everyone: match.normal < LOOK_ALIKE.normal }))
    .sort((x, y) => x.normal - y.normal);
}

// The preset that stands furthest from every colour already in use, for a new project.
export function suggestColour(projects) {
  const used = projects.map(project => project.color).filter(isHexColour);
  let best = PROJECT_PRESETS[0].hex;
  let bestScore = -Infinity;
  for (const { hex } of PROJECT_PRESETS) {
    const score = Math.min(Infinity, ...used.map(colour => {
      const { normal, colourBlind } = colourDistance(hex, colour);
      return Math.min(normal / LOOK_ALIKE.normal, colourBlind / LOOK_ALIKE.colourBlind);
    }));
    if (score > bestScore) { best = hex; bestScore = score; }
  }
  return best;
}
