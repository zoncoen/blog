import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readPosts } from '../scripts/legacy/hugo-source.mjs';
import { splitSummary, transformHugoBody } from '../src/lib/legacy/transform.ts';

const tweets = {
  1: {
    lang: 'ja',
    html: 'こんにちは <a href="https://example.com/">#tag</a>',
    name: '名前',
    user: 'someone',
    url: 'https://twitter.com/someone/status/1',
    date: 'June 11, 2014',
  },
};
const ctx = {
  relref: (t) => ({ '/posts/build-windows-pc.md': '/2019/07/10/build-windows-pc/' })[t],
  tweets,
  products: { B07B41WS48: { title: 'AMD Ryzen 5 2600 & cooler' } },
};
const t = (body) => transformHugoBody(body, ctx);

test('posts without Hugo or Octopress syntax pass through byte for byte', () => {
  const syntax = /\{\{[<%]|\{\{\s*root_url|amazon-adsystem|speakerdeck-embed/;
  const plain = readPosts().filter((p) => !syntax.test(p.body));
  assert.ok(plain.length >= 10, `expected at least 10 plain posts, got ${plain.length}`);
  for (const p of plain) assert.equal(t(p.body), p.body, p.slug);
});

test('chezmoi template syntax inside code is not a shortcode', () => {
  const body = '```json\n{\n  "email": "{{ .email }}"\n}\n```\n';
  assert.equal(t(body), body);
});

test('highlight becomes a fence in the same language, code unchanged', () => {
  assert.equal(t('{{< highlight go >}}\nfunc main() {}\n{{< /highlight >}}'), '```go\nfunc main() {}\n```');
});

test('a fence outgrows backtick runs inside the highlighted code', () => {
  assert.equal(t('{{< highlight sh >}}\necho ```\n{{< /highlight >}}'), '````sh\necho ```\n````');
});

test("Hugo's escaped shortcode prints literally, even inside code", () => {
  const body = "```sh\nsed -e 's/x/{{</* tweet \\1 */>}}/g'\n```";
  assert.equal(t(body), "```sh\nsed -e 's/x/{{< tweet \\1 >}}/g'\n```");
});

test('figure keeps src and alt', () => {
  assert.equal(
    t('{{<figure src="/images/a.jpg" alt="AMD Ryzen 2700X">}}'),
    '<figure><img src="/images/a.jpg" alt="AMD Ryzen 2700X" loading="lazy"></figure>',
  );
});

test('relref resolves to the target permalink', () => {
  assert.equal(t('[PC]({{< relref "/posts/build-windows-pc.md" >}})'), '[PC](/2019/07/10/build-windows-pc/)');
});

test('tweet renders the recorded text without widgets.js', () => {
  const out = t('{{< tweet user="someone" id="1" >}}');
  assert.match(out, /^<blockquote class="embedded-post" cite="https:\/\/twitter.com\/someone\/status\/1">/);
  assert.match(out, /<p lang="ja">こんにちは <a href="https:\/\/example.com\/">#tag<\/a><\/p>/);
  assert.match(out, /&mdash; 名前 \(@someone\)/);
  assert.doesNotMatch(out, /<script/);
});

test('a tweet without recorded text fails the build', () => {
  assert.throws(() => t('{{< tweet user="x" id="999" >}}'), /tweet 999/);
});

test('Octopress root_url links point at the Hugo permalink', () => {
  assert.equal(
    t('[a]({{ root_url }}/blog/2013/11/12/werkzeug-wsgi-application-profiler)'),
    '[a](/2013/11/12/werkzeug-wsgi-application-profiler/)',
  );
  assert.equal(t('[b]({{ root_url }}//blog/2013/11/11/logging/)'), '[b](/2013/11/11/logging/)');
});

test('Amazon ad iframes become a product card with the same ASIN and tag', () => {
  const iframe = (asin) =>
    `<iframe style="width:120px" src="//rcm-fe.amazon-adsystem.com/e/cm?lt1=_blank&amp;t=zoncoen-22&amp;o=9&amp;asins=${asin}&amp;linkId=x"></iframe>`;
  assert.equal(
    t(iframe('B07B41WS48')),
    '<a class="product-card" href="https://www.amazon.co.jp/dp/B07B41WS48?tag=zoncoen-22">' +
      '<span class="product-card-title">AMD Ryzen 5 2600 &amp; cooler</span>' +
      '<span class="product-card-store">Amazon.co.jp</span></a>',
  );
  assert.throws(() => t(iframe('B000000000')), /no title for ASIN B000000000/);
});

test('Speaker Deck embeds become the player in an iframe with the deck ratio', () => {
  const script = (attrs) =>
    `<script async class="speakerdeck-embed" ${attrs} src="//speakerdeck.com/assets/embed.js"></script>`;
  assert.equal(
    t(script('data-id="a13e" data-ratio="1.33333333333333"')),
    '<figure class="embedded-slides"><iframe src="https://speakerdeck.com/player/a13e" title="Speaker Deck のスライド" ' +
      'loading="lazy" allowfullscreen style="aspect-ratio: 1.3333"></iframe>' +
      '<figcaption><a href="https://speakerdeck.com/player/a13e">Speaker Deck で開く</a></figcaption></figure>',
  );
  assert.match(t(script('data-ratio="1.77" data-id="b2"')), /player\/b2".*aspect-ratio: 1.77"/);
  assert.match(t(script('data-id="c3"')), /aspect-ratio: 1.3333"/);
});

test('every Amazon ASIN in the posts has a title', () => {
  const products = JSON.parse(readFileSync('src/data/amazon-products.json', 'utf8'));
  const asins = readPosts().flatMap((p) =>
    [...p.body.matchAll(/amazon-adsystem[^"]*[?&;]asins=(\w+)/g)].map((m) => m[1]),
  );
  assert.equal(asins.length, 13);
  assert.deepEqual(
    asins.filter((a) => !products[a]),
    [],
  );
});

test('the summary is the part before <!--more-->', () => {
  assert.deepEqual(splitSummary('a\n\n<!--more-->\n\nb'), { summary: 'a\n\n', body: 'a\n\n<!--more-->\n\nb' });
  assert.deepEqual(splitSummary('a'), { summary: null, body: 'a' });
});
