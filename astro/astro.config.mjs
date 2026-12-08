// Site Eloy : une page HTML statique par adresse (voir scripts/prerender.mjs)
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://www.eloy-assurances-patrimoine.fr',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'never' },
  compressHTML: false,
  devToolbar: { enabled: false },
});
