import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: true
});

// Add task list support
md.core.ruler.after('inline', 'task-lists', (state) => {
  const tokens = state.tokens;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'inline') {
      const content = tokens[i].content;
      if (content.startsWith('[ ] ')) {
        tokens[i].content = content.slice(4);
        tokens[i].children[0].content = tokens[i].children[0].content.slice(4);
        const checkbox = new state.Token('html_inline', '', 0);
        checkbox.content = '<input type="checkbox" disabled> ';
        tokens[i].children.unshift(checkbox);
      } else if (content.startsWith('[x] ') || content.startsWith('[X] ')) {
        tokens[i].content = content.slice(4);
        tokens[i].children[0].content = tokens[i].children[0].content.slice(4);
        const checkbox = new state.Token('html_inline', '', 0);
        checkbox.content = '<input type="checkbox" checked disabled> ';
        tokens[i].children.unshift(checkbox);
      }
    }
  }
});

export function renderMarkdown(text) {
  return md.render(text);
}

export function setupPreview(previewElement, getContent) {
  let debounceTimer = null;

  function update() {
    const content = getContent();
    previewElement.innerHTML = renderMarkdown(content);
  }

  function debouncedUpdate() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(update, 150);
  }

  // Initial render
  update();

  return { update, debouncedUpdate };
}
