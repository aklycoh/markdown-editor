import { autocompletion } from '@codemirror/autocomplete';

const markdownCompletions = [
  // Headings
  { label: '# ', displayLabel: '# 一级标题', detail: 'H1 标题', type: 'keyword', boost: 10 },
  { label: '## ', displayLabel: '## 二级标题', detail: 'H2 标题', type: 'keyword', boost: 9 },
  { label: '### ', displayLabel: '### 三级标题', detail: 'H3 标题', type: 'keyword', boost: 8 },
  { label: '#### ', displayLabel: '#### 四级标题', detail: 'H4 标题', type: 'keyword', boost: 7 },
  { label: '##### ', displayLabel: '##### 五级标题', detail: 'H5 标题', type: 'keyword', boost: 6 },
  { label: '###### ', displayLabel: '###### 六级标题', detail: 'H6 标题', type: 'keyword', boost: 5 },

  // Text formatting
  { label: '**bold**', displayLabel: '**粗体**', detail: '粗体文本', type: 'text', apply: '**${bold}**' },
  { label: '*italic*', displayLabel: '*斜体*', detail: '斜体文本', type: 'text', apply: '*${italic}*' },
  { label: '~~strikethrough~~', displayLabel: '~~删除线~~', detail: '删除线文本', type: 'text', apply: '~~${text}~~' },
  { label: '`code`', displayLabel: '`行内代码`', detail: '行内代码', type: 'text', apply: '`${code}`' },

  // Links and images
  { label: '[link](url)', displayLabel: '[链接](url)', detail: '超链接', type: 'text', apply: '[${text}](url)' },
  { label: '![alt](url)', displayLabel: '![图片](url)', detail: '图片', type: 'text', apply: '![${alt}](url)' },

  // Lists
  { label: '- ', displayLabel: '- 无序列表', detail: '无序列表项', type: 'text' },
  { label: '1. ', displayLabel: '1. 有序列表', detail: '有序列表项', type: 'text' },
  { label: '- [ ] ', displayLabel: '- [ ] 任务列表', detail: '未完成任务', type: 'text' },
  { label: '- [x] ', displayLabel: '- [x] 已完成', detail: '已完成任务', type: 'text' },

  // Block elements
  { label: '> ', displayLabel: '> 引用', detail: '块引用', type: 'text' },
  { label: '---', displayLabel: '--- 分割线', detail: '水平分割线', type: 'text' },
  { label: '```\n\n```', displayLabel: '``` 代码块', detail: '代码块', type: 'text', apply: '```${language}\n${code}\n```' },

  // Table
  { label: '| Column |', displayLabel: '| 表格 |', detail: '表格模板', type: 'text',
    apply: '| 列1 | 列2 | 列3 |\n| --- | --- | --- |\n| 内容 | 内容 | 内容 |' },
];

function markdownCompletionSource(context) {
  // Get the text from the start of the line to the cursor
  const line = context.state.doc.lineAt(context.pos);
  const lineText = line.text.slice(0, context.pos - line.from);

  // Only trigger at the start of a line or after whitespace for block-level completions
  const isLineStart = lineText.trim() === lineText && lineText.length > 0;

  // Match from the beginning of the current "word" or syntax token
  let from = context.pos;

  // Find the start of the current input
  if (isLineStart) {
    from = line.from + (lineText.length - lineText.trimStart().length);
  } else {
    // For inline completions, find the last special character
    const match = lineText.match(/([#*`~\[!\-|>1-9][\S]*)$/);
    if (match) {
      from = context.pos - match[1].length;
    } else if (!context.explicit) {
      return null;
    }
  }

  const inputText = context.state.doc.sliceString(from, context.pos);

  if (!inputText && !context.explicit) {
    return null;
  }

  // Filter completions based on input
  const filtered = markdownCompletions.filter(c => {
    const label = c.label.toLowerCase();
    const input = inputText.toLowerCase();
    return label.startsWith(input) || (c.displayLabel && c.displayLabel.toLowerCase().includes(input));
  });

  if (filtered.length === 0) return null;

  return {
    from,
    options: filtered.map(c => ({
      label: c.displayLabel || c.label,
      detail: c.detail,
      type: c.type,
      boost: c.boost || 0,
      apply: c.apply || c.label
    }))
  };
}

export function markdownAutocompletion() {
  return autocompletion({
    override: [markdownCompletionSource],
    defaultKeymap: true,
    icons: true,
    optionClass: () => '',
    activateOnTyping: true,
  });
}
