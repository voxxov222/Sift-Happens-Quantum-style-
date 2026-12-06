import {QuantumSimulator,getSingleQubitUnitary,decomposeUnitaryAxisAngle,buildFractionalUnitary} from './Simulator.ts';
import type {SingleGateName} from './Simulator.ts';
import {rng} from './LiveLearning.js';
export type Gate={name:string;q:number;target?:number;angle?:number};
export type Frame={gate:number;fraction:number;vectors:number[][];probabilities:number[];amplitudes:number[];label:string};
export function parseCircuit(raw:string,n:number):Gate[]{
 if(!Number.isInteger(n)||n<2||n>6)throw Error('Use 2–6 qubits');
 const lines=raw.split(/\n|;/).map(s=>s.trim()).filter(Boolean);if(!lines.length||lines.length>40)throw Error('Enter 1–40 gates');
 return lines.map(line=>{const [name,...args]=line.split(/\s+/),multi=['CNOT','CZ','SWAP'].includes(name),rot=['Rx','Ry','Rz'].includes(name);if(!multi&&!rot&&!['H','X','Y','Z','S','T'].includes(name))throw Error('Unknown gate: '+name);if(args.length!==(multi||rot?2:1))throw Error('Invalid gate: '+line);const q=Number(args[0]),v=Number(args[1]);if(!Number.isInteger(q)||q<0||q>=n||(multi&&(!Number.isInteger(v)||v<0||v>=n||v===q))||(rot&&(!Number.isFinite(v)||Math.abs(v)>3600)))throw Error('Invalid gate parameters: '+line);return {name,q,...(multi?{target:v}:rot?{angle:v*Math.PI/180}:{})};});
}
export function circuitFrames(n:number,gates:Gate[],substeps=12):Frame[]{
 if(!Number.isInteger(n)||n<2||n>6||!Number.isInteger(substeps)||substeps<1||substeps>24||gates.length<1||gates.length>40)throw Error('Invalid circuit');
 const sim=new QuantumSimulator(n),frames:Frame[]=[];
 const snapshot=(gate:number,fraction:number,label:string)=>({gate,fraction,label,vectors:Array.from({length:n},(_,q)=>{const r=sim.getReducedState(q);return [r.rx,r.ry,r.rz];}),probabilities:Array.from(sim.getProbabilities()),amplitudes:Array.from(sim.state)});
 frames.push(snapshot(-1,1,'Initial state'));
 for(let index=0;index<gates.length;index++){const g=gates[index],start=sim.cloneState(),multi=g.target!==undefined,label=g.name+' q'+g.q+(multi?' → q'+g.target:g.angle!==undefined?' '+(g.angle*180/Math.PI).toFixed(1)+'°':'');
 let end:Float64Array|null=null;
 if(multi){if(g.name==='CNOT')sim.applyCNOT(g.q,g.target!);else if(g.name==='CZ')sim.applyCZ(g.q,g.target!);else if(g.name==='SWAP')sim.applySWAP(g.q,g.target!);else throw Error('Invalid multi gate');end=sim.cloneState();}
 const decomposition=multi?null:decomposeUnitaryAxisAngle(getSingleQubitUnitary(g.name as SingleGateName,g.angle));
 for(let j=1;j<=substeps;j++){const t=j/substeps;sim.restoreState(start);if(end){if(j===substeps)sim.restoreState(end);else{const c=Math.cos(Math.PI*t/2),s=Math.sin(Math.PI*t/2);for(let i=0;i<start.length;i+=2){const re=c*start[i]+s*end[i+1],im=c*start[i+1]-s*end[i];sim.state[i]=c*re-s*im;sim.state[i+1]=s*re+c*im;}}}else if(j===substeps)sim.applySingleGate(g.q,g.name as SingleGateName,g.angle);else sim.applyUnitary(g.q,buildFractionalUnitary(decomposition!,t));frames.push(snapshot(index,t,label));}
 }
 return frames;
}
export type QuantumExample={x:number[];y:number;concurrence:number;probabilities:number[];second:number[];theta:number};
export function quantumDataset(seed:number,size:number):QuantumExample[]{
 if(!Number.isSafeInteger(seed)||!Number.isInteger(size)||size<2||size>1000)throw Error('Invalid dataset size');
 const random=rng(seed),sim=new QuantumSimulator(2);
 return Array.from({length:size},(_,i)=>{const y=i%2,concurrence=y?.82+.18*random():.05+.4*random(),theta=Math.asin(concurrence);sim.reset();sim.applySingleGate(0,'Ry',theta);sim.applyCNOT(0,1);for(let q=0;q<2;q++){sim.applySingleGate(q,'Ry',Math.acos(2*random()-1));sim.applySingleGate(q,'Rz',2*Math.PI*random());}const a=sim.getReducedState(0),b=sim.getReducedState(1);return {x:[a.rx,a.ry,a.rz],second:[b.rx,b.ry,b.rz],y,concurrence,theta,probabilities:Array.from(sim.getProbabilities())};});
}
