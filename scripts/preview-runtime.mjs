import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// React 19 no longer ships UMD files. Bundle both globals together so hooks,
// portals and roots share exactly one React instance in the offline fixtures.
const root = new URL('../', import.meta.url);
const runtime = await build({
  stdin: {
    resolveDir: fileURLToPath(root),
    contents: `window.React = require('react');
      window.ReactDOM = {...require('react-dom'), ...require('react-dom/client')};`,
  },
  bundle: true, write: false, platform: 'browser',
  define: { 'process.env.NODE_ENV': '"production"' },
});
export const react = runtime.outputFiles[0].text;
export const client = await readFile(new URL('client.js', root), 'utf8');
