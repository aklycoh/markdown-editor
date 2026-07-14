const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createDraftStore } = require('../electron/draft-store');

test('draft store saves, restores, and clears a recovery draft', async (t) => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'markdown-editor-draft-'));
  t.after(() => fs.promises.rm(directory, { recursive: true, force: true }));
  const store = createDraftStore(directory);
  const format = { encoding: 'utf8', bom: true, eol: 'crlf' };

  await store.save({
    content: '# 未保存内容',
    filePath: 'D:\\notes\\draft.md',
    format
  });

  const restored = await store.get();
  assert.equal(restored.content, '# 未保存内容');
  assert.equal(restored.filePath, 'D:\\notes\\draft.md');
  assert.deepEqual(restored.format, format);
  assert.ok(restored.savedAt);

  await store.clear();
  assert.equal(await store.get(), null);
});
