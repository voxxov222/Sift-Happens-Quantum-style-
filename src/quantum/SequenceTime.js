export function forecast(values,horizon){
 if(!Array.isArray(values)||values.length<3||values.length>256||values.some(v=>!Number.isFinite(v)||Math.abs(v)>1e9)||!Number.isInteger(horizon)||horizon<1||horizon>30)throw Error("Enter 3–256 finite numbers (±1e9), forecast 1–30 terms.");
 const models=[
 ["Constant",a=>a.at(-1)],
 ["Last difference",a=>2*a.at(-1)-a.at(-2)],
 ["Mean difference",a=>a.at(-1)+(a.at(-1)-a[0])/(a.length-1)],
 ["Median difference",a=>{const d=a.slice(1).map((v,i)=>v-a[i]).sort((x,y)=>x-y),i=Math.floor(d.length/2);return a.at(-1)+(d.length%2?d[i]:(d[i-1]+d[i])/2);}],
 ["Linear regression",a=>{const n=a.length,m=(n-1)/2,y=a.reduce((s,v)=>s+v,0)/n;let num=0,den=0;for(let i=0;i<n;i++){num+=(i-m)*(a[i]-y);den+=(i-m)**2;}return y+num/den*(n-m);}],
 ["Quadratic difference",a=>3*a.at(-1)-3*a.at(-2)+a.at(-3)],
 ["Repeat last 3 differences",a=>a.at(-1)+(a.length>=4?a[a.length-3]-a[a.length-4]:a.at(-1)-a.at(-2))]
 ];
 const start=Math.max(4,values.length-32);
 const rows=models.map(([name,fn])=>{const errors=[];for(let i=start;i<values.length;i++){const p=fn(values.slice(0,i));errors.push(Math.abs(p-values[i]));}const a=values.slice(),next=[];for(let i=0;i<horizon;i++){const p=fn(a);if(!Number.isFinite(p)||Math.abs(p)>1e15)break;a.push(p);next.push(p);}return {name,mae:errors.length?errors.reduce((s,v)=>s+v,0)/errors.length:null,validationCount:errors.length,next};}).sort((a,b)=>(a.mae??Infinity)-(b.mae??Infinity));
 return {values,horizon,models:rows,validationCount:Math.max(0,values.length-start),warning:"Ranked by historical one-step absolute error, not predictive probability. A finite sequence does not uniquely determine its continuation."};
}

export function drawSamples(min,max,k,count,seed){
 if(![min,max,k,count,seed].every(Number.isSafeInteger)||Math.abs(min)>1e6||Math.abs(max)>1e6||max-min+1>10000||k<1||k>100||k>max-min+1||count<1||count>20)throw Error("Invalid draw range, size or count.");
 let state=seed>>>0;const rng=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};const rows=[];for(let j=0;j<count;j++){const a=Array.from({length:max-min+1},(_,i)=>i+min);for(let i=0;i<k;i++){const z=i+Math.floor(rng()*(a.length-i));[a[i],a[z]]=[a[z],a[i]];}rows.push(a.slice(0,k).sort((x,y)=>x-y));}let combinations=1n;const n=BigInt(max-min+1),kk=BigInt(Math.min(k,max-min+1-k));for(let i=1n;i<=kk;i++)combinations=combinations*(n-i+1n)/i;return {min,max,k,count,seed,rows,combinations:combinations.toString(),warning:"Seeded pseudorandom examples, not predictions. In a fair independent draw every valid unordered set has equal probability."};
}

export function evolve(config){
 const {qubits:n,duration,T1,Tphi,beta,wavelength,speed,amplitude,positions,gates,initial}=config;
 if(!Number.isInteger(n)||n<1||n>4||![duration,T1,Tphi,beta,wavelength,speed,amplitude].every(Number.isFinite)||duration<=0||duration>1e6||T1<=0||Tphi<=0||beta<0||beta>=1||wavelength<=0||wavelength<1e-6||speed<0||speed>1e6||amplitude<0||amplitude>4||positions.length!==n||positions.some(x=>!Number.isFinite(x)||Math.abs(x)>1000)||gates.length>12||!["zero","one","plus"].includes(initial))throw Error("Invalid time laboratory settings");
 const dim=1<<n,sz=dim*dim,r=new Float64Array(sz),im=new Float64Array(sz),clock=Math.sqrt(1-beta*beta),mask=q=>1<<(n-1-q);
 r[0]=1;
 function transform(map){const nr=new Float64Array(sz),ni=new Float64Array(sz);for(let a=0;a<dim;a++)for(let b=0;b<dim;b++){const re=r[a*dim+b],iv=im[a*dim+b];if(Math.abs(re)+Math.abs(iv)<1e-16)continue;for(const [u,ur,ui] of map[a])for(const [v,vr,vi] of map[b]){const x=ur*vr+ui*vi,y=ui*vr-ur*vi,idx=u*dim+v;nr[idx]+=re*x-iv*y;ni[idx]+=re*y+iv*x;}}r.set(nr);im.set(ni);}
 function gate(kind,q,target,angle,phase){const bit=mask(q),co=Math.cos(angle/2),si=Math.sin(angle/2);if(kind==="CNOT"){transform(Array.from({length:dim},(_,a)=>[[a&bit?a^mask(target):a,1,0]]));return;}transform(Array.from({length:dim},(_,a)=>{const one=!!(a&bit);if(kind==="H")return [[a,(one?-1:1)*Math.SQRT1_2,0],[a^bit,Math.SQRT1_2,0]];if(kind==="X")return [[a^bit,1,0]];if(kind==="Rz")return [[a,co,one?si:-si]];return [[a,co,0],[a^bit,(one?-1:1)*si*Math.sin(phase),-si*Math.cos(phase)]];}));}
 if(initial!=="zero")for(let q=0;q<n;q++)gate(initial==="one"?"X":"H",q,0,0,0);
 const events=gates.map((g,i)=>({...g,index:i})).sort((a,b)=>a.time-b.time||a.index-b.index);for(const g of events)if(!["H","X","Rx","Rz","CNOT"].includes(g.kind)||!Number.isInteger(g.q)||g.q<0||g.q>=n||!Number.isFinite(g.time)||g.time<0||g.time>duration||!Number.isFinite(g.angle)||Math.abs(g.angle)>3600||(g.kind==="CNOT"&&(!Number.isInteger(g.target)||g.target<0||g.target>=n||g.target===g.q)))throw Error("Invalid gate placement, time or target");
 function dissipate(dt){const tau=dt*clock,p=Math.exp(-tau/T1),d=Math.exp(-tau/Tphi);for(let q=0;q<n;q++){const bit=mask(q),nr=new Float64Array(sz),ni=new Float64Array(sz);for(let a=0;a<dim;a++)for(let b=0;b<dim;b++){const a1=!!(a&bit),b1=!!(b&bit),k=a*dim+b,f=a1&&b1?p:a1||b1?Math.sqrt(p)*d:1;nr[k]+=r[k]*f;ni[k]+=im[k]*f;if(a1&&b1){const j=(a^bit)*dim+(b^bit);nr[j]+=r[k]*(1-p);ni[j]+=im[k]*(1-p);}}r.set(nr);im.set(ni);}}
 let time=0,ei=0;const samples=[],applied=[];
 const phaseAt=(q,t)=>2*Math.PI*((positions[q]-speed*t)/wavelength%1);
 for(let s=0;s<=100;s++){const t=duration*s/100;while(ei<events.length&&events[ei].time<=t+1e-12){const g=events[ei++];dissipate(Math.max(0,g.time-time));time=g.time;const phase=phaseAt(g.q,g.time),angle=g.angle*Math.PI/180*(g.kind==="Rx"?amplitude:1);gate(g.kind,g.q,g.target,angle,phase);applied.push({...g,properTime:g.time*clock,phase});}dissipate(Math.max(0,t-time));time=t;const probabilities=Array.from({length:dim},(_,i)=>r[i*dim+i]);const excited=[],coherence=[];for(let q=0;q<n;q++){const bit=mask(q);let p=0,cr=0,ci=0;for(let a=0;a<dim;a++){if(a&bit)p+=probabilities[a];else{const j=a*dim+(a|bit);cr+=r[j];ci+=im[j];}}excited.push(p);coherence.push(2*Math.hypot(cr,ci));}let purity=0;for(let i=0;i<sz;i++)purity+=r[i]*r[i]+im[i]*im[i];samples.push({t,tau:t*clock,probabilities,excited,coherence,purity,trace:probabilities.reduce((a,b)=>a+b,0),referenceT1:Math.exp(-t*clock/T1),referenceT2:Math.exp(-t*clock*(1/(2*T1)+1/Tphi)),wave:positions.map((_,q)=>amplitude*Math.cos(phaseAt(q,t)))});}
 return {config,clockFactor:clock,gamma:1/clock,T2:1/(1/(2*T1)+1/Tphi),samples,applied,finalDensity:{real:Array.from(r),imaginary:Array.from(im),dimension:dim}};
}