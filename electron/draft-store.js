const fs = require('fs');
const path = require('path');
const { atomicWriteFile, normalizeFormat } = require('./file-utils');

function createDraftStore(userDataPath) {
  const draftPath = path.join(userDataPath, 'recovery', 'draft.json');

  return {
    async get() {
      try {
        const raw = await fs.promises.readFile(draftPath, 'utf8');
        const draft = JSON.parse(raw);
        if (typeof draft.content !== 'string') {
          return null;
        }

        return {
          content: draft.content,
          filePath: typeof draft.filePath === 'string' ? draft.filePath : null,
          format: normalizeFormat(draft.format),
          savedAt: typeof draft.savedAt === 'string' ? draft.savedAt : null
        };
      } catch (error) {
        if (error.code !== 'ENOENT') {
          console.warn('Failed to read recovery draft:', error.message);
        }
        return null;
      }
    },

    async save({ content, filePath, format }) {
      const draft = {
        content: String(content),
        filePath: typeof filePath === 'string' ? filePath : null,
        format: normalizeFormat(format),
        savedAt: new Date().toISOString()
      };

      await atomicWriteFile(draftPath, Buffer.from(JSON.stringify(draft), 'utf8'));
      return { success: true, savedAt: draft.savedAt };
    },

    async clear() {
      await fs.promises.rm(draftPath, { force: true });
      return { success: true };
    }
  };
}

module.exports = { createDraftStore };
