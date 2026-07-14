const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

test('Electron starts the main window and renderer', { timeout: 20000 }, async (t) => {
  const userDataPath = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'markdown-editor-smoke-'));
  t.after(() => fs.promises.rm(userDataPath, { recursive: true, force: true }));

  const electronPath = require('electron');
  const child = spawn(electronPath, ['.'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      MARKDOWN_EDITOR_SMOKE_TEST: '1',
      MARKDOWN_EDITOR_SMOKE_USER_DATA: userDataPath
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  t.after(() => {
    if (!child.killed) {
      child.kill();
    }
  });

  const exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });

  assert.equal(exitCode, 0, output);
});
