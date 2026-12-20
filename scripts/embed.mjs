// Usage: node scripts/embed.mjs DIR MODEL.onnx OUTPUT.jsonl
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import * as ort from "onnxruntime-node";
import sharp from "sharp";
const [dir,model,output]=process.argv.slice(2);
const files=fs.readdirSync(dir,{recursive:true}).filter(f=>/\.(jpe?g|png|webp)$/i.test(f)).sort();
const opts={intraOpNumThreads:2,interOpNumThreads:1,executionProviders:["cpu"]};
const t=Date.now(), area=224**2;
const dino=model.includes('dino');
async function processFile(file,session){
  const p=await sharp(path.join(dir,file)).autoOrient().flatten({background:"#fff"}).toColourspace("srgb").resize(224,224,{fit:"fill",kernel:"cubic"}).raw().toBuffer();
  const x=new Float32Array(3*area);
  for(let c=0;c<3;c++)for(let j=0;j<area;j++) x[c*area+j]=dino?(p[j*3+c]/255-[.485,.456,.406][c])/[.229,.224,.225][c]:p[j*3+c]/127.5-1;
  const r=await session.run({pixel_values:new ort.Tensor("float32",x,[1,3,224,224])});
  const pool=r.pooler_output?.data||r.last_hidden_state.data.subarray(0,384);
  const h=r.last_hidden_state.data;
  const mean=new Float32Array(pool.length);
  for(let i=0;i<h.length;i++)mean[i%mean.length]+=h[i]/(h.length/mean.length);
  const hash=createHash('sha256').update(p).digest('hex');
  fs.appendFileSync(output,JSON.stringify([file.replaceAll('\\','/'),hash,Buffer.from(pool.buffer,pool.byteOffset,pool.byteLength).toString('base64'),Buffer.from(mean.buffer).toString('base64')])+'\n');
}
(async()=>{
  const session=await ort.InferenceSession.create(model,opts);
  const done=new Set(fs.existsSync(output)?fs.readFileSync(output,"utf8").split('\n').filter(Boolean).map(x=>JSON.parse(x)[0]):[]);
  for(let i=0;i<files.length;i++){
    if(done.has(files[i].replaceAll('\\','/')))continue;
    await processFile(files[i],session);
    if(i===5||i%100===0)console.log(i,files.length,(Date.now()-t)/1000);
  }
  await session.release(); process.exit(0);
})().catch(e=>{console.error(e);process.exitCode=1});
