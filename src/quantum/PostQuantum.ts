import {sequence} from './ResearchMath.js';
import {hex,bitDistance,birthday} from './PostQuantumMath.js';
export type Progress=(lane:string,done:number,total:number,detail:string)=>void;
const enc=new TextEncoder();
const digest=async (algorithm:string,data:Uint8Array<ArrayBuffer>)=>new Uint8Array(await crypto.subtle.digest(algorithm,data));
const sha=(s:string)=>digest('SHA-256',enc.encode(s));
const wait=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const check=(signal:AbortSignal)=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');};
export async function fingerprint(input:string,signal:AbortSignal,progress:Progress){
 const start=performance.now(),raw=enc.encode(input),structure=sequence(input);
 const [a,b,root]=await Promise.all([digest('SHA-256',raw),digest('SHA-512',raw),sha('SIFT-PUBLIC-RESEARCH-ID/v1\\0'+input)]);
 check(signal);progress('structure',1,1,'Character structure and fingerprints');
 return {structure:{length:structure.length,distinct:structure.distinct,entropy:structure.entropy,frequency:structure.frequency,runs:structure.runs,period:structure.period,repeats:structure.repeats},bytes:raw.length,sha256:hex(a),sha512:hex(b),publicResearchRoot:hex(root),rootDefinition:'SHA-256(UTF-8(SIFT-PUBLIC-RESEARCH-ID/v1 followed by literal backslash-zero and input))',elapsedMs:performance.now()-start,operations:3};
}
export async function avalanche(input:string,count:number,signal:AbortSignal,progress:Progress,onSample?:(distance:number)=>void){
 const start=performance.now(),original=enc.encode(input),reference=await digest('SHA-256',original),rows=[] as {bit:number;distance:number}[];
 const limit=Math.min(count,original.length*8);
 for(let i=0;i<limit;i++){check(signal);const changed=original.slice();changed[Math.floor(i/8)]^=1<<(i%8);const h=await digest('SHA-256',changed);const distance=bitDistance(reference,h);rows.push({bit:i,distance});onSample?.(distance);progress('avalanche',i+1,limit,'Single-bit perturbation '+(i+1));if(i%8===0)await wait();}
 return {rows,averageChangedBits:rows.reduce((s,r)=>s+r.distance,0)/Math.max(1,rows.length),elapsedMs:performance.now()-start,operations:rows.length+1,referenceBits:256};
}
export async function collisions(bits:number,limit:number,signal:AbortSignal,progress:Progress,onSample?:(prefix:number)=>void){
 const start=performance.now(),seen=new Map<string,{id:number;digest:string}>(),points=[] as number[];
 let collision:null|{prefix:string;first:{id:number;digest:string};second:{id:number;digest:string}}=null;
 for(let i=0;i<limit;i++){check(signal);const d=hex(await sha('SIFT-SYNTHETIC-COLLISION/v1:'+i));const prefix=d.slice(0,bits/4),first=seen.get(prefix);const point=parseInt(prefix,16);points.push(point);onSample?.(point);if(first){collision={prefix,first,second:{id:i,digest:d}};progress('collision',i+1,limit,'Matching truncated prefix found');break;}seen.set(prefix,{id:i,digest:d});if(i%16===0){progress('collision',i+1,limit,'Synthetic digest '+(i+1));await wait();}}
 return {bits,attempts:points.length,points,collision,fullDigestsDiffer:collision?collision.first.digest!==collision.second.digest:null,birthdayApproximation:birthday(bits,points.length),elapsedMs:performance.now()-start,operations:points.length,domain:'Fixed synthetic messages only; independent of submitted input'};
}
type ModernSubtle={generateKey:(algorithm:string,extractable:boolean,usages:string[])=>Promise<CryptoKeyPair>;encapsulateKey:(algorithm:string,key:CryptoKey,shared:string,extractable:boolean,usages:string[])=>Promise<{sharedKey:CryptoKey;ciphertext:ArrayBuffer}>;decapsulateKey:(algorithm:string,key:CryptoKey,ciphertext:ArrayBuffer,shared:string,extractable:boolean,usages:string[])=>Promise<CryptoKey>};
export async function kemBenchmark(signal:AbortSignal,progress:Progress){
 const s=crypto.subtle as unknown as ModernSubtle,algorithm='ML-KEM-768',start=performance.now(),timings:Record<string,number>={};if(typeof s.encapsulateKey!=='function'||typeof s.decapsulateKey!=='function')return {status:'unsupported',algorithm,reason:'This browser does not expose native KEM operations.',timings,elapsedMs:performance.now()-start,operations:0};
 let operations=0;try{check(signal);let t=performance.now();const pair=await s.generateKey(algorithm,false,['encapsulateKey','decapsulateKey']);timings.keyGeneration=performance.now()-t;operations++;progress('kem',1,4,'Fresh recipient keypair generated');
 check(signal);t=performance.now();const capsule=await s.encapsulateKey(algorithm,pair.publicKey,'AES-GCM',false,['encrypt','decrypt']);timings.encapsulation=performance.now()-t;operations++;progress('kem',2,4,'Fresh shared key encapsulated');
 check(signal);t=performance.now();const recovered=await s.decapsulateKey(algorithm,pair.privateKey,capsule.ciphertext,'AES-GCM',false,['encrypt','decrypt']);timings.decapsulation=performance.now()-t;operations++;progress('kem',3,4,'Recipient decapsulated shared key');
 check(signal);t=performance.now();const iv=crypto.getRandomValues(new Uint8Array(12)),message=enc.encode('SIFT synthetic post-quantum verification'),ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},capsule.sharedKey,message),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},recovered,ciphertext);timings.aeadRoundTrip=performance.now()-t;operations+=2;const verified=hex(new Uint8Array(plain))===hex(message);progress('kem',4,4,'Authenticated round trip '+(verified?'verified':'failed'));
 return {status:verified?'verified':'failed',algorithm,timings,capsuleBytes:capsule.ciphertext.byteLength,verified,elapsedMs:performance.now()-start,operations,reason:'Ephemeral non-extractable keys; no secret material returned.'};
 }catch(e){if(signal.aborted)throw e;return {status:e instanceof DOMException&&e.name==='NotSupportedError'?'unsupported':'error',algorithm,reason:e instanceof Error?e.message:'KEM failed',timings,elapsedMs:performance.now()-start,operations};}
}
