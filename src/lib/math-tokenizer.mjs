import { tex } from '@mdit/plugin-tex';

function normalizeMathTokens(tokens) {
  for (const token of tokens) {
    if (token.type === 'math_inline' || token.type === 'math_block') {
      // Markdoc preserves fence content in its AST in verbatim
      token.info = token.type === 'math_inline' ? 'math-inline' : 'math';
      token.type = 'fence';
    } else if (token.children) {
      normalizeMathTokens(token.children);
    }
  }
}

export const mathTokenizerExtension = {
  setup(parser) {
    parser.use(tex, {
      // Required option; the renderer is never invoked since Markdoc builds its
      // AST straight from tokens, but the plugin validates it as a function.
      render: () => '',
    });

    parser.core.ruler.push('bpp2_math_normalize', ({ tokens }) => normalizeMathTokens(tokens));
  },
};
