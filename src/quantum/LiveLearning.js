export function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s+.5)/4294967296;};}

export function initModel(seed,width=16){if(!Number.isInteger(width)||width<4||width>32)throw Error("Invalid width");const random=rng(seed),w=Array.from({length:width},()=>Array.from({length:3},()=> (random()*2-1)*1.2)),b=Array.from({length:width},()=> (random()*2-1)*.5),v=Array.from({length:width},()=> (random()*2-1)/Math.sqrt(width));return {w,b,v,c:0};}

export function infer(m,x){const h=m.w.map((w,j)=>Math.tanh(w.reduce((s,v,i)=>s+v*x[i],m.b[j]))),logit=h.reduce((s,v,j)=>s+v*m.v[j],m.c),p=1/(1+Math.exp(-logit));return {h,p};}

export function trainOne(m,x,y,lr){const {h,p}=infer(m,x),err=p-y;for(let j=0;j<h.length;j++){const d=err*m.v[j]*(1-h[j]*h[j]);m.v[j]-=lr*err*h[j];m.b[j]-=lr*d;for(let k=0;k<3;k++)m.w[j][k]-=lr*d*x[k];}m.c-=lr*err;return {p,h,loss:-(y*Math.log(Math.max(1e-12,p))+(1-y)*Math.log(Math.max(1e-12,1-p)))};}

export function metrics(m,rows){let loss=0,correct=0;for(const r of rows){const p=infer(m,r.x).p;loss-=r.y*Math.log(Math.max(1e-12,p))+(1-r.y)*Math.log(Math.max(1e-12,1-p));correct+=Number((p>=.5?1:0)===r.y);}return {loss:loss/rows.length,accuracy:correct/rows.length};}

export function shuffle(n,random){const a=Array.from({length:n},(_,i)=>i);for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}