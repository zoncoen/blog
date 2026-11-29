import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIZES, sizable, sizeTag } from '../src/integrations/responsive-images.mjs';

test('only root-relative images without an author-given size are sized', () => {
  assert.equal(sizable('<img src="/images/a.png" alt="">'), true);
  assert.equal(sizable('<img src="/images/a.png" height="50">'), false);
  assert.equal(sizable('<img width="10" src="/images/a.png">'), false);
  assert.equal(sizable('<img src="//cdn.example.com/a.png">'), false);
  assert.equal(sizable('<img src="https://example.com/a.png">'), false);
  assert.equal(sizable('<img src="data:image/png;base64,AA">'), false);
  assert.equal(sizable('<img alt="">'), false);
});

test('a sized tag keeps its attributes and lists the copies', () => {
  const tag = '<img src="/images/a.png" alt="A" loading="lazy">';
  assert.equal(
    sizeTag(tag, {
      width: 927,
      height: 535,
      copies: [
        { url: '/_img/a-1-700.webp', w: 700 },
        { url: '/_img/a-1-927.webp', w: 927 },
      ],
    }),
    `<img width="927" height="535" srcset="/_img/a-1-700.webp 700w, /_img/a-1-927.webp 927w" sizes="${SIZES}" src="/images/a.png" alt="A" loading="lazy">`,
  );
  assert.equal(
    sizeTag('<img src="/a.gif">', { width: 3, height: 2, copies: [] }),
    '<img width="3" height="2" src="/a.gif">',
  );
});
