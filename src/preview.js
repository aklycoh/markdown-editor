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

function resolveResourceUrl(resource, baseUrl) {
  if (!resource || resource.startsWith('#') || /^[a-z][a-z\d+.-]*:/i.test(resource)) {
    return resource;
  }

  if (!baseUrl) {
    return resource;
  }

  try {
    return new URL(resource, baseUrl).href;
  } catch {
    return resource;
  }
}

export function setupPreview(previewElement, getContext) {
  let debounceTimer = null;
  let currentBaseUrl = null;

  function update() {
    const context = getContext();
    const content = typeof context === 'string' ? context : context.content;
    currentBaseUrl = typeof context === 'string' ? null : context.baseUrl;
    previewElement.innerHTML = renderMarkdown(content);

    previewElement.querySelectorAll('img[src]').forEach((image) => {
      image.src = resolveResourceUrl(image.getAttribute('src'), currentBaseUrl);
    });
  }

  function debouncedUpdate() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(update, 150);
  }

  // Initial render
  update();

  previewElement.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) {
      return;
    }

    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) {
      return;
    }

    event.preventDefault();
    const resolvedHref = resolveResourceUrl(href, currentBaseUrl);
    window.electronAPI.openExternal(resolvedHref);
  });

  return { update, debouncedUpdate };
}
