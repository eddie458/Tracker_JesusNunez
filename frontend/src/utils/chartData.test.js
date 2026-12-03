import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectColors, buildStackedChart, chartHours, formatChartDate, projectColor, weekLabel } from './chartData.js';
import { THEMES } from './themes.js';

test('chart colors distinguish repeated defaults and stay stable across row ordering and themes', () => {
  const projects = Array.from({ length: 24 }, (_, i) => ({ label: `Project ${i}`, color: '#0f766e' }));
  projects.push({ label: 'Custom', color: '#ab3456' }, { label: '(none)', color: '#94a3b8' });
  for (const theme of THEMES) {
    const colors = buildProjectColors(projects, theme);
    assert.equal(new Set(colors.values()).size, projects.length);
    assert.deepEqual(colors, buildProjectColors([...projects].reverse(), theme));
    assert.equal(colors.get('Custom'), projectColor('#ab3456'));
    assert.equal(colors.get('(none)'), 'var(--no-project)');
    assert.equal(colors.get('Project 0'), 'var(--chart-0)');
  }
});

test('project colours follow the night lift, and missing colours use the no-project grey', () => {
  assert.equal(projectColor('#AB3456'), 'color-mix(in oklab, #AB3456, #fff var(--project-lift))');
  for (const value of [null, undefined, '', 'red', '#abc', 'url(#x)']) assert.equal(projectColor(value), 'var(--no-project)');
});

test('a custom colour that matches the accent is not handed to another project', () => {
  const theme = THEMES[0];
  const colors = buildProjectColors([{ label: 'A', color: theme.accent[700] }, { label: 'B', color: null }], theme);
  assert.equal(colors.get('A'), projectColor(theme.accent[700]));
  assert.notEqual(colors.get('B'), 'var(--chart-0)');
});

test('stacked chart safely handles project names that resemble property paths and adds numeric strings', () => {
  const rows = [
    { label: '2026-10-05', project: 'A.b[0]', hours: '1.5' },
    { label: '2026-10-05', project: 'A.b[0]', hours: '2' },
    { label: '2026-10-04', project: '__proto__', minutes: '60' },
  ];
  const { data, series } = buildStackedChart(rows, new Map());
  assert.deepEqual(data.map(row => row.label), ['2026-10-04', '2026-10-05']);
  const key = series.find(row => row.name === 'A.b[0]').key;
  assert.equal(data[1][key], 3.5);
  assert.equal(data[0][key], 0);
  assert.equal(Object.getPrototypeOf(data[0]), Object.prototype);
});

test('chart dates are compact, week labels start on Monday, and totals use exact minutes', () => {
  assert.equal(weekLabel('2026-10-07'), '2026-10-05');
  assert.equal(weekLabel('2026-01-01'), '2025-12-29');
  assert.equal(chartHours({ minutes: 20, hours: 0.33 }), 1 / 3);
  assert.ok(!formatChartDate('2026-10-05').includes('2026'));
  assert.ok(formatChartDate('2026-10-05', true).includes('2026'));
});
