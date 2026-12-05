export function hex(a){return Array.from(a,v=>v.toString(16).padStart(2,"0")).join("");}

export function bitDistance(a,b){if(a.length!==b.length)throw Error("Digest lengths differ");let sum=0;for(let i=0;i<a.length;i++){let x=a[i]^b[i];while(x){sum+=x&1;x>>>=1;}}return sum;}

export function birthday(bits,n){return -Math.expm1(-n*(n-1)/(2*2**bits));}

export function merkleLevels(leaves,combine){if(!leaves.length)throw Error("No leaves");const levels=[leaves.slice()];while(levels.at(-1).length>1){const a=levels.at(-1),b=[];for(let i=0;i<a.length;i+=2)b.push(combine(a[i],a[i+1]??a[i]));levels.push(b);}return levels;}