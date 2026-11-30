import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLive, legacyUrls, urlPath } from '../scripts/check-live.mjs';

const SITE = 'https://example.test';

// A site of three files, and a fake server that serves `served` (path → body)
// and answers 404 for anything else.
function site() {
  const dir = mkdtempSync(join(tmpdir(), 'check-live-'));
  mkdirSync(join(dir, 'a b'));
  writeFileSync(join(dir, 'index.html'), 'home');
  writeFileSync(join(dir, 'a b', 'index.html'), 'page');
  writeFileSync(join(dir, '.hidden'), 'dot');
  return dir;
}
const served = () =>
  new Map([
    ['/', 'home'],
    ['/a%20b/', 'page'],
    ['/.hidden', 'dot'],
    ['/old/', 'redirect'],
  ]);
const fakeFetch =
  (map, calls = []) =>
  async (url, init) => {
    assert.equal(init.redirect, 'manual');
    const path = url.slice(SITE.length);
    calls.push(path);
    const body = map.get(path);
    if (typeof body === 'object' && body) return new Response(null, body);
    return body === undefined ? new Response('missing', { status: 404 }) : new Response(body);
  };
const run = (map, pages = ['/', '/old/']) => checkLive({ dir: site(), site: SITE, pages, fetchImpl: fakeFetch(map) });

test('a site that serves every file and page passes', async () => {
  const calls = [];
  const result = await checkLive({
    dir: site(),
    site: SITE,
    pages: ['/', '/old/'],
    fetchImpl: fakeFetch(served(), calls),
  });
  assert.deepEqual(result.problems, []);
  assert.equal(result.checked, 5);
  const probe = calls.filter((p) => p.startsWith('/check-live-'));
  assert.equal(probe.length, 1);
  assert.deepEqual(calls.filter((p) => !probe.includes(p)).sort(), ['/', '/.hidden', '/a%20b/', '/old/']);
});

test('a file served with other bytes is reported', async () => {
  const map = served();
  map.set('/a%20b/', 'changed');
  assert.deepEqual((await run(map)).problems, [{ path: '/a b/', problem: 'served bytes differ from the file' }]);
});

test('a legacy page that is also a file is compared by bytes', async () => {
  const map = served();
  map.set('/', 'changed');
  assert.deepEqual((await run(map, ['/'])).problems, [{ path: '/', problem: 'served bytes differ from the file' }]);
});

test('an empty directory stops the check instead of passing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-live-'));
  await assert.rejects(checkLive({ dir, site: SITE, pages: ['/'], fetchImpl: fakeFetch(served()) }), /holds no files/);
});

test('the script runs when called through a symlinked path', () => {
  const links = mkdtempSync(join(tmpdir(), 'check-live-'));
  const link = join(links, 'check-live.mjs');
  symlinkSync(fileURLToPath(new URL('../scripts/check-live.mjs', import.meta.url)), link);
  const empty = mkdtempSync(join(tmpdir(), 'check-live-'));
  const child = spawnSync(process.execPath, [link, empty], { encoding: 'utf8' });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /holds no files/);
});

test('a file or page that is not served is reported', async () => {
  const map = served();
  map.delete('/.hidden');
  map.delete('/old/');
  assert.deepEqual((await run(map)).problems, [
    { path: '/.hidden', problem: 'status 404' },
    { path: '/old/', problem: 'status 404' },
  ]);
});

test('a redirect is reported with its target', async () => {
  const map = served();
  map.set('/', { status: 301, headers: { location: 'https://elsewhere.test/' } });
  assert.deepEqual((await run(map)).problems, [{ path: '/', problem: 'status 301 to https://elsewhere.test/' }]);
});

test('a missing page that does not answer 404 is reported', async () => {
  const map = served();
  const fetchImpl = async (url, init) =>
    url.includes('/check-live-') ? new Response('soft 404') : fakeFetch(map)(url, init);
  const { problems } = await checkLive({ dir: site(), site: SITE, pages: [], fetchImpl });
  assert.equal(problems.length, 1);
  assert.match(problems[0].problem, /^status 200, not 404$/);
});

test('a failed request is reported, not thrown', async () => {
  const fetchImpl = async () => {
    throw new Error('offline');
  };
  const { problems } = await checkLive({ dir: site(), site: SITE, pages: [], fetchImpl });
  assert.equal(problems.length, 4);
  assert.ok(problems.every((p) => p.problem === 'request failed: offline'));
});

test('a file name with ? or # is fetched at its own path, not as a query or fragment', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-live-'));
  writeFileSync(join(dir, 'q?x#y.txt'), 'odd');
  const calls = [];
  const map = new Map([['/q%3Fx%23y.txt', 'odd']]);
  const { problems } = await checkLive({ dir, site: SITE, pages: [], fetchImpl: fakeFetch(map, calls) });
  assert.deepEqual(problems, []);
  assert.ok(calls.includes('/q%3Fx%23y.txt'));
});

test('an index.html is checked at its directory URL', () => {
  assert.equal(urlPath('index.html'), '/');
  assert.equal(urlPath(join('2013', 'first-post', 'index.html')), '/2013/first-post/');
  assert.equal(urlPath('index.xml'), '/index.xml');
  assert.equal(urlPath('404.html'), '/404.html');
  assert.equal(urlPath(join('a', 'not-index.html')), '/a/not-index.html');
});

test('the pages checked by default are the Hugo site URLs', () => {
  const urls = legacyUrls();
  assert.equal(urls.length, 180);
  assert.ok(urls.includes('/2013/07/29/first-post/'));
});
