import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=(await readdir('dist/assets')).map(n=>'/assets/'+n);const html=await readFile('dist/index.html','utf8');const source=await readFile('public/sw.js','utf8');const hash=createHash('sha256').update(html+source).digest('hex').slice(0,12);await writeFile('dist/sw.js',source.replace("'dumpmaker-v1'",`'dumpmaker-${hash}'`).replace("'/manifest.webmanifest']",`'/manifest.webmanifest',${assets.map(a=>JSON.stringify(a)).join(',')}]`));
