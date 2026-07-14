import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { syntaxHighlighting, HighlightStyle, bracketMatching } from '@codemirror/language';
import { search, searchKeymap } from '@codemirror/search';
import { tags } from '@lezer/highlight';
import { markdownAutocompletion } from './autocomplete.js';

// Custom dark highlight style with bright, visible colors for all syntax tokens
const markdownHighlightStyle = HighlightStyle.define([
  // Headings — bright blue, bold
  { tag: tags.heading1, color: '#89dceb', fontWeight: 'bold', fontSize: '1.4em' },
  { tag: tags.heading2, color: '#89b4fa', fontWeight: 'bold', fontSize: '1.2em' },
  { tag: tags.heading3, color: '#74c7ec', fontWeight: 'bold', fontSize: '1.1em' },
  { tag: tags.heading, color: '#89b4fa', fontWeight: 'bold' },

  // Emphasis & strong — vivid colors
  { tag: tags.strong, color: '#fab387', fontWeight: 'bold' },
  { tag: tags.emphasis, color: '#a6e3a1', fontStyle: 'italic' },
  { tag: tags.strikethrough, color: '#9399b2', textDecoration: 'line-through' },

  // Links & URLs — clearly visible
  { tag: tags.link, color: '#89b4fa', textDecoration: 'underline' },
  { tag: tags.url, color: '#74c7ec' },

  // Code / monospace
  { tag: tags.monospace, color: '#fab387' },

  // Quote
  { tag: tags.quote, color: '#b4befe', fontStyle: 'italic' },

  // List markers
  { tag: tags.list, color: '#f5c2e7' },

  // Markdown syntax punctuation markers (#, **, *, >, -, ```, etc.)
  // These are the key tokens that were previously invisible
  { tag: tags.processingInstruction, color: '#9399b2' },
  { tag: tags.meta, color: '#bac2de' },
  { tag: tags.punctuation, color: '#9399b2' },
  { tag: tags.squareBracket, color: '#89b4fa' },
  { tag: tags.paren, color: '#89b4fa' },
  { tag: tags.angleBracket, color: '#89b4fa' },
  { tag: tags.brace, color: '#89b4fa' },
  { tag: tags.separator, color: '#9399b2' },
  { tag: tags.contentSeparator, color: '#6c7086' },

  // Content / plain text
  { tag: tags.content, color: '#cdd6f4' },

  // Strings (e.g. link titles)
  { tag: tags.string, color: '#a6e3a1' },

  // Code block language info
  { tag: tags.labelName, color: '#f9e2af' },

  // Keywords / operators in embedded code
  { tag: tags.keyword, color: '#cba6f7' },
  { tag: tags.operator, color: '#89dceb' },
  { tag: tags.number, color: '#fab387' },
  { tag: tags.bool, color: '#fab387' },
  { tag: tags.comment, color: '#6c7086', fontStyle: 'italic' },
  { tag: tags.variableName, color: '#cdd6f4' },
  { tag: tags.function(tags.variableName), color: '#89b4fa' },
  { tag: tags.definition(tags.variableName), color: '#89dceb' },
  { tag: tags.typeName, color: '#f9e2af' },
  { tag: tags.className, color: '#f9e2af' },
  { tag: tags.propertyName, color: '#89b4fa' },
  { tag: tags.atom, color: '#fab387' },
  { tag: tags.null, color: '#f38ba8' },
  { tag: tags.regexp, color: '#f5c2e7' },
]);

const darkTheme = EditorView.theme({
  '&': {
    backgroundColor: '#1e1e2e',
    color: '#cdd6f4',
    height: '100%'
  },
  '.cm-content': {
    caretColor: '#89b4fa'
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: '#89b4fa'
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
    backgroundColor: 'rgba(137, 180, 250, 0.2)'
  },
  '.cm-gutters': {
    backgroundColor: '#181825',
    color: '#6c7086',
    borderRight: '1px solid #45475a'
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#313244',
    color: '#a6adc8'
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(69, 71, 90, 0.3)'
  }
}, { dark: true });

export function createEditor(parent, onChange, onUpdate) {
  const state = EditorState.create({
    doc: '',
    extensions: [
      lineNumbers(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      drawSelection(),
      history(),
      bracketMatching(),
      darkTheme,
      syntaxHighlighting(markdownHighlightStyle),
      markdown({ base: markdownLanguage, codeLanguages: languages }),
      markdownAutocompletion(),
      search({ top: true }),
      keymap.of([
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        indentWithTab
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && onChange) {
          onChange(update.state.doc.toString());
        }
        if ((update.docChanged || update.selectionSet) && onUpdate) {
          onUpdate(update.state);
        }
      }),
      EditorView.lineWrapping
    ]
  });

  const view = new EditorView({
    state,
    parent
  });

  return view;
}

export function setEditorContent(view, content) {
  view.dispatch({
    changes: {
      from: 0,
      to: view.state.doc.length,
      insert: content
    }
  });
}

export function getEditorContent(view) {
  return view.state.doc.toString();
}

export function focusEditorPosition(view, position) {
  const anchor = Math.max(0, Math.min(position, view.state.doc.length));
  view.dispatch({
    selection: { anchor },
    effects: EditorView.scrollIntoView(anchor, { y: 'start', yMargin: 24 })
  });
  view.focus();
}
