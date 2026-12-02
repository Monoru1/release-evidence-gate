import { mkdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';
await mkdir('demo-dist',{recursive:true});
await Promise.all(['index.html','style.css'].map(f=>copyFile('demo/'+f,'demo-dist/'+f)));
await build({entryPoints:['demo/ui.mjs'],bundle:true,format:'esm',target:'es2022',minify:true,outfile:'demo-dist/ui.mjs'});
console.log('Packaged synthetic lab to demo-dist/; this is not the Forge app.');
