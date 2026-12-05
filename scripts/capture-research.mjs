import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const base=process.env.SIFT_CAPTURE_URL || 'http://127.0.0.1:4173';
const dir='docs/screenshots';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
const results=[];
const labs=[
 {id:'gods-eye',menu:'godeye',actions:['[data-run]','[data-pause]','[data-helix-dna]','[data-helix]']},
 {id:'neural-sequence',menu:'neural',actions:['[data-run]']},
 {id:'willow',menu:'willow',actions:['[data-qec]','[data-shor]','[data-analyze]']},
 {id:'post-quantum',menu:'postquantum',actions:['[data-run]']},
 {id:'shor',menu:'crypto3d',actions:['[data-run]']},
 {id:'number-geometry',menu:'geometry',actions:['[data-run]']},
 {id:'quantum-time',menu:'time',actions:['[data-run]']},
 {id:'alpha-fold',button:'Alpha Fold',actions:['[data-run]']},
 {id:'alpha-prime',button:'Alpha Prime',actions:[]}
];
try{
 for(const lab of labs){
  try{
   await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForSelector('body[data-state="running"]',{timeout:60000});
   if(lab.menu)await page.getByLabel('Advanced research tools',{exact:true}).selectOption(lab.menu);
   else await page.getByRole('button',{name:lab.button,exact:true}).click();
   const dialog=page.locator('dialog[open]').last();
   await dialog.waitFor({state:'visible',timeout:15000});
   for(const action of lab.actions){const button=dialog.locator(action);if(await button.count())await button.click({timeout:10000});}
   if(lab.id==='post-quantum')await dialog.locator('[data-run]').waitFor({state:'visible'}).then(()=>page.waitForFunction(()=>!document.querySelector('dialog[open] [data-run]')?.disabled,{},{timeout:30000}));
   if(lab.id==='neural-sequence'){const slider=dialog.locator('[data-step]');await slider.evaluate(e=>{e.value=String(Math.min(35,Number(e.max)));e.dispatchEvent(new Event('input',{bubbles:true}));});}
   await page.waitForTimeout(1000);
   await dialog.evaluate(e=>{e.scrollTop=0;});
   await page.screenshot({path:dir+'/'+lab.id+'.png',animations:'disabled'});
   results.push({id:lab.id,status:'captured',file:lab.id+'.png'});
  }catch(error){results.push({id:lab.id,status:'failed',error:String(error)});}
 }
}finally{await browser.close();await writeFile(dir+'/manifest.json',JSON.stringify({url:base,capturedAt:new Date().toISOString(),results},null,2));}
console.log(results);if(results.some(x=>x.status==='failed'))process.exitCode=1;
