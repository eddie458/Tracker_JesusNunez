import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMES, themeVariables } from './themes.js';

// Works out each colour role in tokens.css the way the browser does, for every palette in day and
// night, and checks the pairs pages put together.
const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function declarations(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `tokens.css has ${selector}`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}
const DAY = declarations(":root,\n[data-mode='day']");
const NIGHT = { ...DAY, ...declarations("[data-mode='night']") };

// Colours are { r, g, b } in 0–1 sRGB with an alpha.
const hex = (value) => {
  const full = value.length === 4 ? `#${[...value.slice(1)].map(c => c + c).join('')}` : value;
  return { r: parseInt(full.slice(1, 3), 16) / 255, g: parseInt(full.slice(3, 5), 16) / 255, b: parseInt(full.slice(5, 7), 16) / 255, a: 1 };
};
const toLinear = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
const clamp = c => Math.min(1, Math.max(0, c));

function toOklab({ r, g, b }) {
  const [lr, lg, lb] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const linear = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const [r, g, b] = linear.map(c => clamp(toGamma(clamp(c))));
  return { r, g, b, a: 1 };
}

// Splits a function's arguments on top-level commas.
function args(text) {
  const parts = [];
  let depth = 0, current = '';
  for (const char of text) {
    if (char === ',' && depth === 0) { parts.push(current.trim()); current = ''; continue; }
    if (char === '(') depth++;
    if (char === ')') depth--;
    current += char;
  }
  return [...parts, current.trim()];
}

function resolve(value, roles, ramps) {
  value = value.trim();
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (value.startsWith('#')) return hex(value);
  let match = value.match(/^var\(--([\w-]+)\)$/);
  if (match) {
    if (ramps[`--${match[1]}`]?.startsWith('#')) return hex(ramps[`--${match[1]}`]);
    return resolve(roles[match[1]], roles, ramps);
  }
  match = value.match(/^rgb\(var\(--([\w-]+)\)\)$/);
  if (match) {
    const [r, g, b] = ramps[`--${match[1]}`].split(' ').map(n => Number(n) / 255);
    return { r, g, b, a: 1 };
  }
  match = value.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/);
  if (match) return { r: match[1] / 255, g: match[2] / 255, b: match[3] / 255, a: match[4] ? Number(match[4]) : 1 };
  match = value.match(/^color-mix\(in (srgb|oklab), (.*)\)$/);
  if (match) {
    const [first, second] = args(match[2]).map(part => {
      const weighted = part.match(/^(.*\S)\s+([\d.]+)%$/);
      return weighted ? { color: resolve(weighted[1], roles, ramps), weight: Number(weighted[2]) } : { color: resolve(part, roles, ramps), weight: null };
    });
    const p = first.weight ?? (second.weight == null ? 50 : 100 - second.weight);
    const t = p / 100;
    if (second.color.a === 0) return { ...first.color, a: first.color.a * t };
    if (match[1] === 'srgb') {
      const mix = key => first.color[key] * t + second.color[key] * (1 - t);
      return { r: mix('r'), g: mix('g'), b: mix('b'), a: 1 };
    }
    const [a, b] = [toOklab(first.color), toOklab(second.color)];
    return fromOklab(a.map((v, i) => v * t + b[i] * (1 - t)));
  }
  throw new Error(`Can't resolve ${value}`);
}

const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
const luminance = ({ r, g, b }) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

// A role, or a role at an opacity like Tailwind's bg-warn/10, laid over the colour beneath it.
function paint(name, roles, ramps, beneath) {
  const [role, percent] = name.split('/');
  const color = resolve(`var(--${role})`, roles, ramps);
  return over(percent ? { ...color, a: color.a * Number(percent) / 100 } : color, beneath);
}

// The colours a background role can show: one, or each stop of a gradient such as the band. Light
// text is hardest to read where a gradient is lightest, and that is always at one of its stops.
function backgrounds(name, roles, ramps, beneath) {
  const gradient = roles[name]?.match(/^linear-gradient\((.*)\)$/);
  if (!gradient) return [paint(name, roles, ramps, beneath)];
  return args(gradient[1]).filter(part => !/^[\d.]+deg$/.test(part))
    .map(part => over(resolve(part.replace(/\s+[\d.]+%$/, ''), roles, ramps), beneath));
}

function ratio(theme, mode, fg, bg) {
  const roles = mode === 'night' ? NIGHT : DAY;
  const ramps = themeVariables(theme.id);
  const canvas = resolve('var(--canvas)', roles, ramps);
  return Math.min(...backgrounds(bg, roles, ramps, canvas).map((back) => {
    const front = paint(fg, roles, ramps, back);
    const [hi, lo] = [luminance(front), luminance(back)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }));
}

// [text or mark, what it sits on, the WCAG minimum]
const TEXT = 4.5;
const GRAPHIC = 3;
const PAIRS = [
  ...['canvas', 'surface', 'surface-2'].flatMap(bg => [['ink', bg, TEXT], ['ink-2', bg, TEXT]]),
  // ink-3 is for the canvas and surface only; it is too light for text on surface-2.
  ['ink-3', 'canvas', TEXT], ['ink-3', 'surface', TEXT],
  ['signal-ink', 'canvas', TEXT], ['signal-ink', 'surface', TEXT], ['signal-ink', 'signal-soft', TEXT],
  ['on-signal', 'signal', TEXT], ['on-signal', 'signal-hover', TEXT],
  // Statuses and alerts, on the canvas and on a selected table row.
  ['danger', 'canvas', TEXT], ['danger', 'surface', TEXT], ['danger', 'danger/10', TEXT], ['on-danger', 'danger', TEXT],
  ['warn', 'canvas', TEXT], ['warn', 'surface', TEXT], ['warn', 'warn/10', TEXT],
  ['ok', 'canvas', TEXT], ['ok', 'surface', TEXT],
  // The toast is ink with canvas text, and Undo in the inverse signal colour. A chosen pill is the same.
  ['canvas', 'ink', TEXT], ['signal-inverse', 'ink', TEXT],
  // The rail: names, the signed-in person's role, and the current page on the signal colour.
  ['rail-ink', 'rail', TEXT], ['rail-ink-2', 'rail', TEXT], ['on-rail-signal', 'rail-signal', TEXT],
  // Focus rings, selected borders and chart marks, and the rail's current page against the rail.
  ['signal', 'canvas', GRAPHIC], ['signal', 'surface', GRAPHIC], ['chart', 'canvas', GRAPHIC],
  ['no-project', 'canvas', GRAPHIC], ['rail-signal', 'rail', GRAPHIC], ['rail-ink', 'rail', GRAPHIC],
  // Text straight on the page, between panels; quiet text there is page-ink-3.
  ['ink', 'page', TEXT], ['ink-2', 'page', TEXT], ['page-ink-3', 'page', TEXT],
  // The band, at every stop of its gradient: titles and figures, labels and notes, the main action,
  // and the sparkline's marks. Focus rings on the band are band-ink.
  ['band-ink', 'band', TEXT], ['band-ink-2', 'band', TEXT],
  ['on-band-action', 'band-action', TEXT], ['on-band-action', 'band-action-hover', TEXT],
  ['band-mark', 'band', GRAPHIC], ['band-now', 'band', GRAPHIC], ['band-action', 'band', GRAPHIC], ['band-ink', 'band', GRAPHIC],
  // Sign in's picture: its stations and times are white on the deeper band colour.
  ['band-ink', 'art', TEXT],
];

test('every palette meets WCAG AA for text and marks in day and night', () => {
  const failures = [];
  for (const theme of THEMES) {
    for (const mode of ['day', 'night']) {
      for (const [fg, bg, min] of PAIRS) {
        const value = ratio(theme, mode, fg, bg);
        if (value < min) failures.push(`${theme.id} ${mode}: ${fg} on ${bg} is ${value.toFixed(2)}:1, needs ${min}:1`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('the contrast maths matches known values', () => {
  const ramps = themeVariables('sage');
  assert.equal(Math.round(ratio(THEMES[0], 'day', 'ink', 'canvas') * 100) / 100,
    Math.round((1.05 / (luminance(resolve('rgb(var(--neutral-950))', DAY, ramps)) + 0.05)) * 100) / 100);
  const white = hex('#fff');
  assert.equal(Math.round((luminance(white) + 0.05) / (luminance(hex('#767676')) + 0.05) * 10) / 10, 4.5);
  const mixed = resolve('color-mix(in oklab, #000 50%, #fff)', {}, {});
  assert.ok(mixed.r > 0.3 && mixed.r < 0.5, 'oklab mid-grey is lighter than sRGB 50%');
  assert.deepEqual(resolve('color-mix(in srgb, #ffffff 16%, transparent)', {}, {}), { r: 1, g: 1, b: 1, a: 0.16 });
  // The band is checked at each of its stops: three by day, two at night.
  assert.equal(backgrounds('band', DAY, ramps, white).length, 3);
  assert.equal(backgrounds('band', NIGHT, ramps, white).length, 2);
  assert.deepEqual(backgrounds('band', DAY, ramps, white)[0], resolve('rgb(var(--accent-700))', DAY, ramps));
});
