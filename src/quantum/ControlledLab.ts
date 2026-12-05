import { QuantumSimulator } from './Simulator.ts';

export type Circuit = 'bell'|'ghz'|'rotation'|'interference';
export type FoldMode = 'linear'|'echo'|'phase'|'measurement';
export type Gate = {kind:'H'|'Rx'|'Rz'|'CNOT';q:number;target?:number;angle?:number};
export type Checkpoint = {label:string;step:number;returnProbability:number;probabilities:number[]};
export type Run = {qubits:number;shots:number;seed:number;circuit:Circuit;mode:FoldMode;angle:number;disturbance:number;counts:Record<string,number>;expected:number[];checkpoints:Checkpoint[];returnRate:number;expectedReturn:number;stderr:number;totalVariation:number};
export function seeded(seed:number){let state=seed>>>0;return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};}
export function makeCircuit(kind:Circuit,n:number,angle:number):Gate[]{
  if(kind==='rotation')return [{kind:'Rx',q:0,angle}];
  if(kind==='interference')return [{kind:'H',q:0},{kind:'Rz',q:0,angle},{kind:'H',q:0}];
  if(kind==='ghz')return [{kind:'H',q:0},...Array.from({length:n-1},(_,i):Gate=>({kind:'CNOT',q:i,target:i+1}))];
  return [{kind:'H',q:0},{kind:'CNOT',q:0,target:1}];
}
function apply(sim:QuantumSimulator,g:Gate,inverse=false){if(g.kind==='CNOT')sim.applyCNOT(g.q,g.target!);else sim.applySingleGate(g.q,g.kind,(inverse?-1:1)*(g.angle??0));}
export function runControlled(config:Omit<Run,'counts'|'expected'|'checkpoints'|'returnRate'|'expectedReturn'|'stderr'|'totalVariation'>):Run{
  const {qubits:n,shots,seed,circuit,mode,angle,disturbance}=config;
  if(!Number.isInteger(n)||n<2||n>8||!Number.isInteger(shots)||shots<1||shots>4096||!Number.isInteger(seed)||!Number.isFinite(angle)||!Number.isFinite(disturbance)||!['bell','ghz','rotation','interference'].includes(circuit)||!['linear','echo','phase','measurement'].includes(mode))throw new RangeError('Invalid experiment settings');
  const sim=new QuantumSimulator(n),gates=makeCircuit(circuit,n,angle),random=seeded(seed),counts:Record<string,number>={},expected=Array(sim.dimension).fill(0) as number[],checkpoints:Checkpoint[]=[];
  const mark=(label:string)=>{const probabilities=Array.from(sim.getProbabilities());checkpoints.push({label,step:checkpoints.length,returnProbability:probabilities[0],probabilities});};
  const forward=(record:boolean)=>{if(record)mark('Initial |0…0⟩');for(const g of gates){apply(sim,g);if(record)mark(g.kind+' q'+g.q+(g.target===undefined?'':' → q'+g.target));}};
  const reverse=(record:boolean)=>{for(const g of [...gates].reverse()){apply(sim,g,true);if(record)mark(g.kind+'† q'+g.q);}};
  // Ensemble expectation: measurement branches are weighted by their Born probabilities.
  sim.reset();forward(true);if(mode==='phase'){sim.applySingleGate(0,'Rz',disturbance);mark('Phase disturbance');}
  if(mode==='measurement'){
    const pre=sim.cloneState(),p=sim.getReducedState(0).prob0;
    for(const outcome of [0,1]){const weight=outcome===0?p:1-p;if(weight<1e-12)continue;sim.restoreState(pre);sim.measureQubit(0,outcome===0?p/2:(1+p)/2);reverse(false);sim.getProbabilities().forEach((v,i)=>expected[i]+=weight*v);}
    // Replay the first physically possible branch for the timeline, not an ensemble statevector.
    sim.restoreState(pre);const outcome=p>1e-12?0:1;sim.measureQubit(0,outcome===0?p/2:(1+p)/2);mark('Measurement: example branch '+outcome);reverse(true);
  }else{if(mode!=='linear')reverse(true);sim.getProbabilities().forEach((v,i)=>expected[i]=v);}
  for(let i=0;i<shots;i++){sim.reset();forward(false);if(mode==='phase')sim.applySingleGate(0,'Rz',disturbance);if(mode==='measurement')sim.measureQubit(0,random());if(mode!=='linear')reverse(false);const result=sim.measureAll(random());counts[result.bitstring]=(counts[result.bitstring]??0)+1;}
  const returnRate=(counts['0'.repeat(n)]??0)/shots,expectedReturn=expected[0];
  const totalVariation=expected.reduce((s,p,i)=>s+Math.abs(p-(counts[i.toString(2).padStart(n,'0')]??0)/shots),0)/2;
  return {...config,counts,expected,checkpoints,returnRate,expectedReturn,stderr:Math.sqrt(Math.max(0,expectedReturn*(1-expectedReturn)/shots)),totalVariation};
}
export function controlledChecks(){
  const base={qubits:2,shots:256,seed:137649,circuit:'bell' as const,angle:Math.PI/2,disturbance:Math.PI};
  const b=runControlled({...base,mode:'linear'}),e=runControlled({...base,mode:'echo'}),p=runControlled({...base,mode:'phase'}),m=runControlled({...base,mode:'measurement'});
  return [{name:'Bell distribution 00 / 11',pass:Math.abs(b.expected[0]-.5)<1e-9&&Math.abs(b.expected[3]-.5)<1e-9},{name:'Unitary reversal returns initial state',pass:Math.abs(e.expectedReturn-1)<1e-9&&e.returnRate===1},{name:'Pi phase disrupts echo',pass:p.expectedReturn<1e-9},{name:'Measurement reduces expected return to 1/2',pass:Math.abs(m.expectedReturn-.5)<1e-9},{name:'Shot totals and seeded reproducibility',pass:Object.values(m.counts).reduce((a,b)=>a+b,0)===base.shots&&JSON.stringify(m.counts)===JSON.stringify(runControlled({...base,mode:'measurement'}).counts)}];
}
