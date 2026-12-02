import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../src/lib/config.js';
import { buildUrlFilter, normalizeUrl } from '../../src/lib/urls.js';
import { addPage, pruneFilteredPages } from '../../src/lib/state.js';

const DIRECTORY = 'https://www.luton.gov.uk/planning-building-control/planning/conservation-design-natural-environment/find-tree-preservation-order';

function fleetFilter() {
  const target = loadConfig().targets.find((t) => t.domain === 'www.luton.gov.uk');
  return buildUrlFilter(target);
}

test('facet exclusion: the fleet default rejects facet URLs, encoded or not', () => {
  const keep = fleetFilter();
  assert.equal(keep(`${DIRECTORY}?f%5B0%5D=localgov_directories_facets%3A115`), false);
  assert.equal(keep(`${DIRECTORY}?f%5B0%5D=localgov_directories_facets%3A115&f%5B1%5D=localgov_directories_facets%3A156`), false);
  assert.equal(keep(`${DIRECTORY}?f[0]=localgov_directories_facets:115`), false);
  assert.equal(keep(`${DIRECTORY}?page=2&f%5B0%5D=type%3Anews`), false);
  assert.equal(keep(`${DIRECTORY}?F%5B0%5D=x`), false);
});

test('facet exclusion: directory pages, their pagination and detail pages are kept', () => {
  const keep = fleetFilter();
  assert.equal(keep(DIRECTORY), true);
  assert.equal(keep(`${DIRECTORY}?page=3`), true);
  assert.equal(keep(`${DIRECTORY}/tree-preservation-order-tpo-e107001`), true);
  assert.equal(keep('https://www.luton.gov.uk/search?filter=bins'), true);
  assert.equal(keep('https://www.luton.gov.uk/f[0]/not-a-query'), true);
});

test('facet exclusion: a normalized facet link is excluded', () => {
  const keep = fleetFilter();
  const origin = 'https://www.luton.gov.uk';
  const norm = normalizeUrl(`${DIRECTORY}?f[0]=localgov_directories_facets:115`, origin, 'www.luton.gov.uk', origin, []);
  assert.ok(norm, 'facet link normalizes');
  assert.equal(keep(norm), false);
});

test('config: a target url_exclude adds to defaults.url_exclude', () => {
  const c = loadConfig(`
defaults:
  url_exclude: ['/[?&]f(\\[|%5B)\\d+(\\]|%5D)=/i']
targets:
  - domain: a.example.gov.uk
  - domain: b.example.gov.uk
    url_exclude: ['/news/']
`);
  assert.deepEqual(c.targets[0].url_exclude, ['/[?&]f(\\[|%5B)\\d+(\\]|%5D)=/i']);
  assert.deepEqual(c.targets[1].url_exclude, ['/[?&]f(\\[|%5B)\\d+(\\]|%5D)=/i', '/news/']);
});

test('config: url_exclude must be a list', () => {
  assert.throws(() => loadConfig('targets:\n  - domain: a.example.gov.uk\n    url_exclude: "/news/"\n'), /url_exclude must be a list/);
});

test('pruneFilteredPages: removes rejected entries, keeps priority and accepted ones', () => {
  const state = { domain: 'www.luton.gov.uk', pages: {} };
  addPage(state, 'dir', DIRECTORY, 1);
  addPage(state, 'facet1', `${DIRECTORY}?f%5B0%5D=localgov_directories_facets%3A115`, 2);
  addPage(state, 'facet2', `${DIRECTORY}?f%5B0%5D=localgov_directories_facets%3A115&f%5B1%5D=localgov_directories_facets%3A156`, 3);
  addPage(state, 'pinned', `${DIRECTORY}?f%5B0%5D=localgov_directories_facets%3A200`, 0, { priority: true });
  const removed = pruneFilteredPages(state, fleetFilter());
  assert.equal(removed, 2);
  assert.deepEqual(Object.keys(state.pages).sort(), ['dir', 'pinned']);
});

test('pruneFilteredPages: a pass-everything filter removes nothing', () => {
  const state = { domain: 'x', pages: {} };
  addPage(state, 'a', 'https://x.example/a?f%5B0%5D=y', 1);
  assert.equal(pruneFilteredPages(state, buildUrlFilter({})), 0);
  assert.equal(Object.keys(state.pages).length, 1);
});
