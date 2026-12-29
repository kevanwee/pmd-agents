import {build} from 'esbuild';
import {mkdir, copyFile} from 'node:fs/promises';
await mkdir('dist', {recursive:true});
await mkdir('media', {recursive:true});
await Promise.all([
 build({entryPoints:['src/extension.ts'],bundle:true,platform:'node',format:'cjs',target:'node22',external:['vscode'],outfile:'dist/extension.cjs'}),
 build({entryPoints:['src/artworkWorker.ts'],bundle:true,platform:'node',format:'cjs',target:'node22',outfile:'dist/artwork.cjs'}),
 build({entryPoints:['src/hook.ts'],bundle:true,platform:'node',format:'cjs',target:'node22',outfile:'dist/hook.cjs'}),
 build({entryPoints:['src/webview/app.ts'],bundle:true,platform:'browser',format:'iife',target:'es2022',outfile:'media/app.js'}),
 build({entryPoints:['src/site/map.ts'],bundle:true,minify:true,platform:'browser',format:'esm',target:'es2022',outfile:'docs/site/map.js'}),
 build({entryPoints:['tests/extension.ts'],bundle:true,platform:'node',format:'cjs',external:['vscode'],outfile:'dist/extension-test.cjs'}),
 copyFile('src/webview/style.css','media/style.css'),
 copyFile('src/webview/widget.html','media/widget.html')
]);
console.log('Built extension, artwork setup, observer hook, guild view and site map.');
