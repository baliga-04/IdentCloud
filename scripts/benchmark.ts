import {readFile, readdir, appendFile} from 'node:fs/promises'
import path from 'node:path'
import {analyze} from '../lib/inference'
import {photoPixels} from '../lib/photo'

async function run() {
  const [dir, target]=process.argv.slice(2)
  const files=(await readdir(dir,{recursive:true})).filter(s=>/\.(jpg|jpeg|png|webp)$/i.test(s)).sort()
  for (const name of files) {
    const data=await readFile(path.join(dir,name))
    const mime=/\.png$/i.test(name)?'png':/\.webp$/i.test(name)?'webp':'jpeg'
    const req=new Request('http://localhost/api/analyze',{method:'POST',body:new Uint8Array(data),headers:{'Content-Type':'image/'+mime}})
    let label='invalid'
    try {
      const signal=AbortSignal.timeout(15000)
      const prediction=await analyze(await photoPixels(req,signal),signal)
      label=prediction.name || prediction.status
    } catch(e) { if (!(e instanceof Error && e.name==='Error' && 'status' in e)) throw e }
    await appendFile(target,JSON.stringify([name.replaceAll('\\','/'),label])+'\n')
  }
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
