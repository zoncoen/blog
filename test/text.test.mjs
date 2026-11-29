import assert from 'node:assert/strict';
import { test } from 'node:test';
import { htmlToText, truncate } from '../src/lib/text.ts';

test('inline tags vanish without adding spaces between Japanese words', () => {
  assert.equal(htmlToText('<p>これは<a href="/x">リンク</a>です。<code>go</code>も</p>'), 'これはリンクです。goも');
});

test('block boundaries become a single space', () => {
  assert.equal(htmlToText('<p>一段落</p>\n<p>二段落</p><ul><li>a</li><li>b</li></ul>'), '一段落 二段落 a b');
});

test('footnote references are dropped', () => {
  assert.equal(
    htmlToText('<p>ネタです<sup><a href="#user-content-fn-1" id="user-content-fnref-1">1</a></sup>．</p>'),
    'ネタです．',
  );
});

test('entities are decoded once', () => {
  assert.equal(
    htmlToText('&quot;a&quot; &amp;amp; &#x3042;&#12354; &lt;b&gt; &unknown;'),
    '"a" &amp; ああ <b> &unknown;',
  );
});

test('the em dash of a quoted post decodes', async () => {
  const { quotedPost } = await import('../src/lib/embeds.ts');
  const html = quotedPost({
    lang: null,
    html: 'hello',
    name: 'N',
    user: 'u',
    url: 'https://x.com/u/status/1',
    date: 'May 1, 2022',
  });
  assert.equal(htmlToText(`<p>intro</p>${html}`), 'intro hello — N (@u) May 1, 2022');
});

test('truncate counts code points and marks the cut', () => {
  assert.equal(truncate('あいうえお', 5), 'あいうえお');
  assert.equal(truncate('あいうえお', 3), 'あいう…');
  assert.equal(truncate('ab cd', 3), 'ab…');
  assert.equal(truncate('😀😀😀', 2), '😀😀…');
});
