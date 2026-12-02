import {validate} from '@forge/manifest';
import {build} from 'esbuild';
const parsed=await validate(false);
if(parsed.errors?.length || parsed.success===false) {
  console.error(JSON.stringify(parsed,null,2));
  process.exit(1);
}
const code=await build({entryPoints:['src/index.jsx'],bundle:true,format:'iife',platform:'browser',write:false,logLevel:'silent'});
console.log(`Forge manifest validated; native panel bundle compiled successfully (${code.outputFiles[0].contents.length} bytes).`);
