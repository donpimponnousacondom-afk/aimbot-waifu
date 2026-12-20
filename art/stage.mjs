// Bundle the already compressed browser assets with the server-only function.
// Run from the project root after npm run build.
import {mkdir,cp,readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
const out=path.resolve(process.argv[2]||'release')
await mkdir(out)
const pkg=JSON.parse(await readFile('package.json','utf8'))
const minimal={name:pkg.name,version:pkg.version,private:true,type:'module',dependencies:{'@vercel/blob':pkg.dependencies['@vercel/blob']}}
for(const p of ['api','server','shared','vercel.json','dist'])await cp(p,path.join(out,p==='dist'?'public':p),{recursive:true})
await writeFile(path.join(out,'package.json'),JSON.stringify(minimal,null,2))
