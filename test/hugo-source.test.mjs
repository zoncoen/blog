import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readPosts } from '../scripts/legacy/hugo-source.mjs';

const yamlPost = (lines) => `---\ntitle: t\ndate: 2024-01-02T03:04:05+09:00\n${lines}\n---\nbody\n`;
const tomlPost = (lines) => `+++\ntitle = "t"\ndate = "2024-01-02T03:04:05+09:00"\n${lines}\n+++\nbody\n`;

const slugsOf = (posts) => {
  const dir = mkdtempSync(join(tmpdir(), 'posts-'));
  for (const [slug, text] of Object.entries(posts)) writeFileSync(join(dir, `${slug}.md`), text);
  return readPosts(dir).map((p) => p.slug);
};

// Every boolean spelling below is a boolean to Hugo 0.151 (yaml.v2), Hugo
// 0.168 and the parsers here alike, so both builds agree on these posts.
test('a boolean draft key, in any case, decides whether the post is published', () => {
  const posts = {
    'no-key': yamlPost(''),
    'yaml-true': yamlPost('draft: true'),
    'yaml-true-capital': yamlPost('draft: True'),
    'yaml-true-upper': yamlPost('draft: TRUE'),
    'yaml-key-capital': yamlPost('Draft: true'),
    'yaml-false': yamlPost('draft: false'),
    'yaml-false-capital': yamlPost('draft: False'),
    'toml-true': tomlPost('draft = true'),
    'toml-key-upper': tomlPost('DRAFT = true'),
    'toml-false': tomlPost('draft = false'),
  };
  assert.deepEqual(slugsOf(posts).sort(), ['no-key', 'toml-false', 'yaml-false', 'yaml-false-capital']);
});

// Frontmatter Hugo might read as a draft by rules of its own (YAML 1.1
// words, `published`, keys built by merges or tags) stops the build instead
// of being guessed.
const REFUSED = [
  ['draft: "true"', /must be true or false/],
  ['draft: yes', /must be true or false/],
  ['draft: on', /must be true or false/],
  ['draft: 1', /must be true or false/],
  ['draft: 0', /must be true or false/],
  ['draft:', /must be true or false/],
  ['draft: ""', /must be true or false/],
  ['draft: [true]', /must be true or false/],
  ['draft: false\nDraft: true', /more than one draft key/],
  ['published: false', /instead of `published`/],
  ['Published: true', /instead of `Published`/],
  ['<<: {draft: true}', /keys must be plain names/],
  ['draft: false\n<<: {draft: true}', /keys must be plain names/],
  ['draft: false\n!!merge <<: {draft: true}', /keys must be plain names/],
  ['d: &d {draft: true}\ndraft: false\n!!merge <<: *d', /keys must be plain names/],
  ['!!str draft: true', /keys must be plain names/],
  ['draft: false\ndraft: true', /unique/],
];

for (const [lines, message] of REFUSED) {
  test(`the build stops on ${JSON.stringify(lines)}, naming the file`, () => {
    assert.throws(
      () => slugsOf({ post: yamlPost(lines) }),
      (e) => message.test(e.message) && /post\.md: /.test(e.message),
    );
  });
}

test('the build stops on a TOML draft that is not a boolean', () => {
  assert.throws(() => slugsOf({ post: tomlPost('draft = "true"') }), /must be true or false/);
  assert.throws(() => slugsOf({ post: tomlPost('draft = 1') }), /must be true or false/);
});
