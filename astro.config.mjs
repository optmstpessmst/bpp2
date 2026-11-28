// @ts-check
import { defineConfig } from 'astro/config';
import markdoc from '@astrojs/markdoc';

import cloudflare from '@astrojs/cloudflare';
import latexml from './src/integrations/latexml';
import { mathTokenizerExtension } from './src/lib/math-tokenizer.mjs';

export default defineConfig({
  output: 'static',
  integrations: [markdoc({ allowHTML: true, tokenizerExtension: mathTokenizerExtension }), latexml()],
  adapter: cloudflare({ prerenderEnvironment: 'node' }),
});
