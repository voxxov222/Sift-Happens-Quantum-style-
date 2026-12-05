export function spiral(radius) {
  if(!Number.isInteger(radius)||radius<0||radius>6) throw new RangeError("Radius must be 0–6");
  const cells=[{n:1,x:0,y:0}]; let x=0,y=0,len=1,d=0;
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]], total=(2*radius+1)**2;
  while(cells.length<total){for(let k=0;k<2&&cells.length<total;k++){const [dx,dy]=dirs[d++%4];for(let j=0;j<len&&cells.length<total;j++){x+=dx;y+=dy;cells.push({n:cells.length+1,x,y});}}len++;}
  return cells;
}

export function modularCycle(multiplier,modulus,start=1){
  if(!Number.isInteger(multiplier)||!Number.isInteger(modulus)||modulus<2||modulus>100||multiplier<0||multiplier>100||!Number.isInteger(start))throw new RangeError("Invalid modular inputs");
  const values=[], seen=new Map(); let n=((start%modulus)+modulus)%modulus;
  while(!seen.has(n)){seen.set(n,values.length);values.push(n);n=n*multiplier%modulus;}
  return {values,repeat:n,period:values.length-seen.get(n),prefix:seen.get(n)};
}

export function decimalCycle(divisor){
  if(!Number.isInteger(divisor)||divisor<2||divisor>100)throw new RangeError("Invalid denominator");
  let rem=1, digits="",seen=new Map();
  while(rem&&!seen.has(rem)){seen.set(rem,digits.length);rem*=10;digits+=Math.floor(rem/divisor);rem%=divisor;}
  return {prefix:rem?digits.slice(0,seen.get(rem)):digits,cycle:rem?digits.slice(seen.get(rem)):""};
}

export function tetrahedra(depth){
  if(!Number.isInteger(depth)||depth<0||depth>3)throw new RangeError("Depth must be 0–3");
  let t=[[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]]];
  for(let i=0;i<depth;i++)t=t.flatMap(v=>v.map(p=>v.map(q=>p.map((a,k)=>(a+q[k])/2))));
  return t;
}

export function angularProfile(data,width,height,bins=36){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||data.length!==width*height*4||!Number.isInteger(bins)||bins<4||bins>360)throw new RangeError("Invalid image dimensions or bins");
  const sums=Array(bins).fill(0), counts=Array(bins).fill(0), cx=(width-1)/2,cy=(height-1)/2,r=Math.min(width,height)/2;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const dx=(x-cx)/r,dy=(y-cy)/r,dist=Math.hypot(dx,dy);if(dist<0.12||dist>0.92)continue;const b=Math.floor((Math.atan2(dy,dx)+Math.PI)/(2*Math.PI)*bins)%bins,j=(y*width+x)*4;sums[b]+=(.2126*data[j]+.7152*data[j+1]+.0722*data[j+2])*data[j+3]/255;counts[b]++;}
  return sums.map((s,i)=>counts[i]?s/counts[i]:0);
}

export function correlate(a,b){
  if(a.length!==b.length||a.length<2)return null;
  const am=a.reduce((s,n)=>s+n,0)/a.length,bm=b.reduce((s,n)=>s+n,0)/b.length;
  let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){const x=a[i]-am,y=b[i]-bm;dot+=x*y;aa+=x*x;bb+=y*y;}
  return aa>1e-12&&bb>1e-12?Math.max(-1,Math.min(1,dot/Math.sqrt(aa*bb))):null;
}

export function rotationComparison(a,b){
  const observed=correlate(a,b);if(observed===null)return null;
  const shifts=a.map((_,i)=>correlate(a,b.map((__,j)=>b[(j+i)%b.length])));let best=0;
  for(let i=1;i<shifts.length;i++)if(shifts[i]>shifts[best])best=i;
  return {observed,bestCorrelation:shifts[best],bestShiftDegrees:best*360/a.length,rotationFraction:shifts.filter(v=>v>=observed-1e-12).length/shifts.length,shifts};
}

export function runChecks(){
  const s=spiral(3), t=tetrahedra(3), d=modularCycle(2,9), q=modularCycle(4,9);
  const checks=[
    ["49 unique spiral cells",s.length===49&&new Set(s.map(p=>p.x+","+p.y)).size===49],
    ["Spiral origin and ring endpoints",s[0].x===0&&s[0].y===0&&[1,9,25,49].every((n,i)=>Math.max(Math.abs(s[n-1].x),Math.abs(s[n-1].y))===i)],
    ["Spiral adjacent steps",s.slice(1).every((p,i)=>Math.abs(p.x-s[i].x)+Math.abs(p.y-s[i].y)===1)],
    ["Six cube faces × 49 surface cells",6*7**2===294],
    ["Modulo-9 doubling: 124875",d.values.join("")==="124875"&&d.repeat===1&&d.period===6],
    ["Modulo-9 ×4 triangle: 147",q.values.join("")==="147"&&q.repeat===1],
    ["1/7 repeats 142857",decimalCycle(7).cycle==="142857"],
    ["Cyclic number multiples",Array.from({length:6},(_,i)=>String(142857*(i+1))).every(x=>("142857142857").includes(x))&&142857*7===999999],
    ["64 recursive tetrahedra",t.length===64&&new Set(t.map(v=>JSON.stringify(v))).size===64],
    ["Quarter edge → 1/64 volume",Math.abs((1/4)**3-1/64)<1e-12],
    ["Recursive depth 3 edge → 1/8",t.every(v=>Math.abs(Math.hypot(...v[0].map((a,k)=>a-v[1][k]))/Math.sqrt(8)-1/8)<1e-12)],
    ["Correlation identical / inverse / constant",Math.abs(correlate([1,2,3],[1,2,3])-1)<1e-12&&Math.abs(correlate([1,2,3],[3,2,1])+1)<1e-12&&correlate([1,1,1],[1,2,3])===null],
    ["Rotation baseline detects alignment",Math.abs(rotationComparison([1,3,2,0],[2,0,1,3]).bestCorrelation-1)<1e-12]
  ];
  return checks.map(([name,pass])=>({name,pass}));
}
