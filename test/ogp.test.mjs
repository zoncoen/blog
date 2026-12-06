import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { fitTitle, HEIGHT, layout, measure, pieces, renderCard, TITLE, WIDTH } from '../src/lib/ogp.ts';

test('a title breaks between Japanese phrases and at spaces before Latin words', () => {
  assert.deepEqual(pieces('Plannotator Inbox と Tailscale で、エージェントの確認待ちに iPhone から答える'), [
    'Plannotator ',
    'Inbox と ',
    'Tailscale で、',
    'エージェントの',
    '確認待ちに ',
    'iPhone から',
    '答える',
  ]);
  // BudouX keeps these in one phrase; only the space before a Latin word breaks.
  assert.deepEqual(pieces('Gmail ライクにメールを検索する Alfred Workflow をつくった'), [
    'Gmail ライクに',
    'メールを',
    '検索する ',
    'Alfred ',
    'Workflow を',
    'つくった',
  ]);
  // "#" is not a Latin letter: BudouX gives " #isucon" as a phrase of its own.
  assert.deepEqual(pieces('ISUCON3予選に学生枠で参加してみた #isucon').slice(-2), ['参加してみた ', '#isucon']);
  assert.deepEqual(pieces('Software Design 2019 年 10 月号に寄稿させていただきました').slice(0, 3), [
    'Software ',
    'Design ',
    '2019 年 ',
  ]);
});

test('a word wider than the title breaks after its hyphens', async () => {
  // One word wider than the title box even at 48px.
  const { size, parts } = await fitTitle('fluent-plugin-werkzeug-profiler-for-flask-applications を書いた');
  assert.ok(parts.includes('fluent-'), JSON.stringify(parts));
  assert.equal((await measure(parts, size)).overflow, false);
  // A long word that fits at a smaller size stays whole.
  assert.ok(
    (await fitTitle('fluent-plugin-werkzeug-profiler を書いた')).parts.includes('fluent-plugin-werkzeug-profiler を'),
  );
  // A title that fits keeps its words whole.
  assert.deepEqual(pieces('fluent-plugin を書いた'), ['fluent-plugin を', '書いた']);
});

test('no piece sticks out of the title box at the chosen size', async () => {
  for (const title of [
    'GAINWARD GeForce RTX 3070 を購入した',
    'Software Design 2019 年 10 月号に寄稿させていただきました',
  ]) {
    const { size, parts } = await fitTitle(title);
    assert.equal((await measure(parts, size)).overflow, false, title);
  }
});

test('letters past the title box overflow, trailing whitespace past it does not', async () => {
  const size = TITLE.sizes.min;
  const at = async (part) => layout([part], size);
  // The shortest run of "i" wider than the box sticks out by less than one "i".
  let lo = 1;
  let hi = 400;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((await at('i'.repeat(mid))).rights[0] > TITLE.maxWidth) hi = mid;
    else lo = mid + 1;
  }
  const wide = 'i'.repeat(lo);
  const fits = 'i'.repeat(lo - 1);
  const ideographicSpace = String.fromCharCode(0x3000);
  for (const space of ['', ' ', ideographicSpace]) {
    assert.equal(
      (await at(wide + space)).rights[0],
      (await at(wide)).rights[0],
      `letters end where they end (${JSON.stringify(space)})`,
    );
    assert.equal(
      (await measure([wide + space], size)).overflow,
      true,
      `letters past the edge (${JSON.stringify(space)})`,
    );
  }
  for (const space of [' ', '  ', ideographicSpace]) {
    assert.equal(
      (await measure([fits + space], size)).overflow,
      false,
      `whitespace past the edge (${JSON.stringify(space)})`,
    );
  }
  assert.ok(
    (await at(fits + ideographicSpace)).ends[0] > TITLE.maxWidth,
    'the ideographic space reaches past the edge',
  );
});

test('a short title takes the largest size', async () => {
  const { size, lines } = await fitTitle('chezmoi で dotfiles を管理する');
  assert.deepEqual({ size, lines }, { size: 76, lines: 2 });
});

test('a long title takes the largest size that fits in three lines', async () => {
  const title = 'Plannotator Inbox と Tailscale で、エージェントの確認待ちに iPhone から答える';
  const { size, lines, parts } = await fitTitle(title);
  assert.ok(size < 76 && size >= 48, `size ${size}`);
  assert.ok(lines <= 3, `lines ${lines}`);
  const larger = await measure(parts, size + 2);
  assert.ok(larger.lines > 3 || larger.overflow, 'two pixels larger still fits');
});

test('a title too long for three lines at 48px keeps 48px', async () => {
  const title = '今回のISUCON3本戦で我々は，いや，今回も...くっ...なんの成果も!!得られませんでした!! #isucon'.repeat(2);
  const { size, lines } = await fitTitle(title);
  assert.equal(size, 48);
  assert.ok(lines > 3, `lines ${lines}`);
});

test('the card is a 1200×630 PNG', async () => {
  const png = await renderCard({
    site: 'Degorgement',
    title: 'タイトル',
    author: 'zoncoen',
    date: '2026-12-06',
    tags: ['a'],
  });
  const { format, width, height } = await sharp(png).metadata();
  assert.deepEqual({ format, width, height }, { format: 'png', width: WIDTH, height: HEIGHT });
});
