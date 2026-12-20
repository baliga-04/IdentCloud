// Reproduce the local input checks independently of the trained classifier.
import {readFile, readdir, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {checkScene} from '../lib/inference'
import {photoPixels, PhotoError} from '../lib/photo'

async function main() {
  const [dir, target]=process.argv.slice(2)
  const files=(await readdir(dir,{recursive:true})).filter(s=>/\.jpe?g$/i.test(s)).sort()
  const rejected:Record<string,string>={}
  for (const name of files) {
    const data=await readFile(path.join(dir,name))
    const req=new Request('http://localhost/api/analyze',{method:'POST',body:new Uint8Array(data),headers:{'Content-Type':'image/jpeg'}})
    const key=name.replaceAll('\\','/')
    try {
      const result=checkScene(await photoPixels(req,AbortSignal.timeout(15000)))
      if(result) rejected[key]=result.status
    } catch(e) {
      if (!(e instanceof PhotoError)) throw e
      rejected[key]='invalid'
    }
  }
  await writeFile(target,JSON.stringify(rejected,null,2))
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
