import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOOK_ALIKE, MARK_CONTRAST, PROJECT_PRESETS, badgeInks, colourDistance, contrastRatio, faintIn, inkOn, liftColor,
  lookAlikes, nightShade, presetName, suggestColour,
} from './projectColours.js';
import { THEMES } from './themes.js';

test('the night lift matches CSS color-mix in OKLab', () => {
  // color-mix(in oklab, black, white 50%) is a mid grey of OKLab lightness 0.5.
  assert.equal(liftColor('#000000', 0.5), '#636363');
  assert.equal(liftColor('#ffffff', 0.32), '#ffffff');
  assert.equal(liftColor('#0f766e', 0), '#0f766e');
});

test('badge text is white or black, whichever has more contrast, in day and night', () => {
  for (const hex of ['#0f766e', '#c2410c', '#4338ca', '#a16207', '#be185d', '#f2a600', '#257de0', '#ffffff', '#000000']) {
    const inks = badgeInks(hex);
    const other = (ink) => (ink === '#ffffff' ? '#000000' : '#ffffff');
    assert.ok(contrastRatio(hex, inks.day) >= contrastRatio(hex, other(inks.day)), `${hex} by day`);
    const night = liftColor(hex, 0.32);
    assert.ok(contrastRatio(night, inks.night) >= contrastRatio(night, other(inks.night)), `${hex} at night`);
  }
  assert.equal(inkOn('#0f766e'), '#ffffff');
  assert.equal(inkOn('#f2a600'), '#000000');
  assert.equal(badgeInks(null), null);
  assert.equal(badgeInks('teal'), null);
});

// What the presets promise, for every palette: each preset reads as a line on the canvas and its
// badge text reads on it, by day and at night.
test('every preset stands out on the canvas of all 8 palettes in day and night, with readable badges', () => {
  const failures = [];
  for (const { name, hex } of PROJECT_PRESETS) {
    const inks = badgeInks(hex);
    const night = nightShade(hex);
    if (contrastRatio(hex, inks.day) < 4.5) failures.push(`${name} badge text by day`);
    if (contrastRatio(night, inks.night) < 4.5) failures.push(`${name} badge text at night`);
    for (const theme of THEMES) {
      if (contrastRatio(hex, '#ffffff') < MARK_CONTRAST) failures.push(`${name} on ${theme.id} by day`);
      if (contrastRatio(night, theme.neutral[950]) < MARK_CONTRAST) failures.push(`${name} on ${theme.id} at night`);
    }
  }
  assert.deepEqual(failures, []);
  assert.deepEqual(PROJECT_PRESETS.flatMap(({ hex }) => faintIn(hex)), []);
});

test('every pair of presets stays apart with full colour vision and with red-green colour blindness', () => {
  const close = [];
  for (let i = 0; i < PROJECT_PRESETS.length; i++) {
    for (let j = i + 1; j < PROJECT_PRESETS.length; j++) {
      const [a, b] = [PROJECT_PRESETS[i], PROJECT_PRESETS[j]];
      const { normal, colourBlind } = colourDistance(a.hex, b.hex);
      // The presets meet the usual colour-blind target of 8, above the warning's floor of 6.
      if (normal < LOOK_ALIKE.normal || colourBlind < 8) close.push(`${a.name}/${b.name}: ${normal.toFixed(1)}, ${colourBlind.toFixed(1)}`);
    }
  }
  assert.deepEqual(close, []);
  assert.equal(new Set(PROJECT_PRESETS.map(preset => preset.hex)).size, PROJECT_PRESETS.length);
});

test('look-alikes are found for everyone and for red-green colour blindness, closest first', () => {
  const projects = [
    { id: 1, name: 'Client portal', color: '#0f766e' },
    { id: 2, name: 'Ops & admin', color: '#a16207' },
    { id: 3, name: 'Research', color: '#be185d' },
    { id: 4, name: 'No colour', color: null },
  ];
  // Orange next to amber looks alike to anyone.
  const orange = lookAlikes('#c2410c', projects);
  assert.equal(orange[0].project.name, 'Ops & admin');
  assert.equal(orange[0].everyone, true);
  // Teal is close to amber for anyone, and to pink with red-green colour blindness.
  const teal = lookAlikes('#0f766e', projects.filter(project => project.id !== 1));
  assert.deepEqual(teal.map(match => [match.project.name, match.everyone]), [['Ops & admin', true], ['Research', false]]);
  // A preset beside the other presets looks like none of them.
  for (const { hex } of PROJECT_PRESETS) {
    assert.deepEqual(lookAlikes(hex, PROJECT_PRESETS.filter(preset => preset.hex !== hex).map(preset => ({ color: preset.hex }))), []);
  }
  assert.deepEqual(lookAlikes('#12345', projects), []);
});

test('pale colours are faint by day, and only near-black ones at night', () => {
  assert.deepEqual(faintIn('#fde047'), ['day']);
  assert.deepEqual(faintIn('#000000'), ['night']);
  assert.deepEqual(faintIn('#0f766e'), []);
  assert.deepEqual(faintIn('oops'), []);
});

test('a new project gets the preset furthest from the colours in use', () => {
  assert.equal(suggestColour([]), PROJECT_PRESETS[0].hex);
  const used = PROJECT_PRESETS.slice(0, -1).map(preset => ({ color: preset.hex }));
  assert.equal(suggestColour(used), PROJECT_PRESETS.at(-1).hex);
  assert.equal(presetName('#D03F70'), 'Raspberry');
  assert.equal(presetName('#0f766e'), null);
});
