import { spiral, modularCycle, decimalCycle, tetrahedra, angularProfile, rotationComparison, runChecks } from '../quantum/AlphaPrime.js';
import type { Point, Check, Comparison } from '../quantum/AlphaPrime.js';
import type { UniverseSnapshot } from '../scene/QuantumUniverseScene';
import './AlphaPrimeLab.css';

type View = 'spiral' | 'cube' | 'vortex' | 'tetra';
const labels: Record<View,string> = {spiral:'Origin matrix',cube:'Six-face cube',vortex:'Numerical cycles',tetra:'Recursive tetrahedra'};
const COLORS = {cyan:'#65e9ff',violet:'#b99aff',muted:'#526c8f',white:'#ecfaff'};
export class AlphaPrimeLab {
  private dialog = document.createElement('dialog');
  private canvas!: HTMLCanvasElement;
  private mask = document.createElement('canvas');
  private imageCanvas!: HTMLCanvasElement;
  private stats!: HTMLElement;
  private result!: HTMLElement;
  private optical!: HTMLElement;
  private snapshotEl!: HTMLElement;
  private view:View='spiral';
  private radius=3;
  private depth=3;
  private yaw=35;
  private pitch=25;
  private multiplier=2;
  private modulus=9;
  private denominator=7;
  private scale=1;
  private checks:Check[]=[];
  private comparison:Comparison|null=null;
  private imageName='';
  private hasImage=false;
  private imageRequest=0;
  private snapshot:ReturnType<AlphaPrimeLab['capture']>|null=null;
  private history:Array<Record<string,unknown>>=[];
  constructor(private getSnapshot:()=>UniverseSnapshot) {
    this.dialog.className='alpha-lab';
    this.dialog.setAttribute('aria-label','Alpha Prime research laboratory');
    this.dialog.innerHTML=`
      <header class="ap-head"><div><small>SIFT HAPPENS / RESEARCH INSTRUMENT</small><h1>ALPHA PRIME <span>137649</span></h1><p>Numerical recurrence · geometric projection · optical comparison</p></div><button class="btn" data-close>Close lab</button></header>
      <div class="ap-layout">
        <section class="ap-control"><h2>01 / Model controls</h2><label>Geometry<select data-view class="select"><option value="spiral">49-point origin matrix</option><option value="cube">Six-face cube</option><option value="vortex">Modulo / decimal cycles</option><option value="tetra">Recursive tetrahedra</option></select></label>
        <label>Spiral radius <output data-out="radius">3</output><input data-param="radius" type="range" min="0" max="6" value="3"></label>
        <label>Tetrahedral depth <output data-out="depth">3</output><input data-param="depth" type="range" min="0" max="3" value="3"></label>
        <label>Yaw <output data-out="yaw">35</output>°<input data-param="yaw" type="range" min="-180" max="180" value="35"></label>
        <label>Pitch <output data-out="pitch">25</output>°<input data-param="pitch" type="range" min="-90" max="90" value="25"></label>
        <label>Projection scale <output data-out="scale">1</output><input data-param="scale" type="range" min=".5" max="1.5" step=".05" value="1"></label>
        <label>Modular multiplier <output data-out="multiplier">2</output><input data-param="multiplier" type="range" min="1" max="12" value="2"></label>
        <label>Modulus <output data-out="modulus">9</output><input data-param="modulus" type="range" min="2" max="36" value="9"></label>
        <label>Decimal denominator <output data-out="denominator">7</output><input data-param="denominator" type="range" min="2" max="36" value="7"></label>
        <button class="btn" data-reset>Reset model</button><p class="ap-note">137 is an approximation to inverse alpha (~137.036). 649 is a proposed encoding, not an established physical constant.</p></section>
        <section class="ap-stage"><div class="ap-stage-head"><h2>02 / Geometric viewport</h2><span>ORTHOGRAPHIC / MODEL SPACE</span></div><canvas data-model width="640" height="640" aria-label="Interactive geometric projection"></canvas><div data-stats class="ap-stats"></div><p class="ap-note">Drag the viewport to rotate cube and tetrahedra. The recursive tetrahedra are a Sierpinski-type construction, not a proof of a space-filling 64-cell lattice.</p></section>
        <section class="ap-experiments"><h2>03 / Experiment console</h2><button class="btn btn-primary" data-tests>Run mathematical checks</button><div data-result class="ap-results" aria-live="polite">No checks run yet.</div><h3>Optical comparison</h3><label>Local reference image<input type="file" accept="image/png,image/jpeg,image/webp" data-image></label><canvas data-observation width="256" height="256" aria-label="Reference image"></canvas><button class="btn" data-synthetic>Load synthetic control</button><button class="btn" data-compare>Compare angular profiles</button><div data-optical class="ap-results" aria-live="polite">Upload a centered image or use the synthetic control.</div><p class="ap-note">36 angular bins, fixed central annulus, Pearson correlation and cyclic rotation baseline. Exploratory only; image alignment and model selection can inflate similarity. No image leaves this browser.</p><h3>Quantum simulator context</h3><button class="btn" data-capture>Capture current simulator state</button><pre data-snapshot>No capture yet.</pre><p class="ap-note">Records the existing simulator context; no physical coupling between geometry and qubits is assumed.</p><button class="btn" data-export>Export experiment JSON</button></section>
      </div><footer>ALPHA PRIME / EXPERIMENTAL MODEL · Mathematical checks do not establish a quantum theory.</footer>`;
    this.canvas=this.el<HTMLCanvasElement>('[data-model]');
    this.imageCanvas=this.el<HTMLCanvasElement>('[data-observation]');
    this.stats=this.el('[data-stats]');this.result=this.el('[data-result]');this.optical=this.el('[data-optical]');this.snapshotEl=this.el('[data-snapshot]');
    this.mask.width=this.mask.height=256;
    this.el('[data-close]').addEventListener('click',()=>this.dialog.close());
    this.el<HTMLSelectElement>('[data-view]').addEventListener('change',e=>{this.view=(e.target as HTMLSelectElement).value as View;this.draw();});
    this.dialog.querySelectorAll<HTMLInputElement>('[data-param]').forEach(input=>input.addEventListener('input',()=>{
      const key=input.dataset.param as 'radius'|'depth'|'yaw'|'pitch'|'scale'|'multiplier'|'modulus'|'denominator';
      this[key]=Number(input.value);this.el('[data-out="'+key+'"]').textContent=input.value;this.draw();
    }));
    this.el('[data-reset]').addEventListener('click',()=>{this.radius=3;this.depth=3;this.yaw=35;this.pitch=25;this.multiplier=2;this.modulus=9;this.denominator=7;this.scale=1;this.view='spiral';this.sync();this.draw();});
    this.el('[data-tests]').addEventListener('click',()=>this.test());
    this.el<HTMLInputElement>('[data-image]').addEventListener('change',e=>{const f=(e.target as HTMLInputElement).files?.[0];if(f)void this.loadImage(f);});
    this.el('[data-synthetic]').addEventListener('click',()=>{this.imageRequest++;const c=this.imageCanvas.getContext('2d');if(!c)return;c.drawImage(this.mask,0,0);this.imageName='Synthetic identical model control';this.hasImage=true;this.comparison=null;this.optical.textContent='Synthetic reference copied from current model. Expected aligned correlation: 1 unless the profile is constant.';});
    this.el('[data-compare]').addEventListener('click',()=>this.compare());
    this.el('[data-capture]').addEventListener('click',()=>{this.snapshot=this.capture();this.snapshotEl.textContent=JSON.stringify(this.snapshot,null,2);});
    this.el('[data-export]').addEventListener('click',()=>this.export());
    let drag:{x:number;y:number}|null=null;
    this.canvas.addEventListener('pointerdown',e=>{if(this.view!=='cube'&&this.view!=='tetra')return;drag={x:e.clientX,y:e.clientY};this.canvas.setPointerCapture(e.pointerId);});
    this.canvas.addEventListener('pointermove',e=>{if(!drag)return;this.yaw=((this.yaw+(e.clientX-drag.x)*.65+180)%360+360)%360-180;this.pitch=Math.max(-90,Math.min(90,this.pitch+(e.clientY-drag.y)*.65));drag={x:e.clientX,y:e.clientY};this.sync();this.draw();});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(event,()=>{drag=null;});
    this.dialog.addEventListener('keydown',e=>e.stopPropagation());
    document.body.appendChild(this.dialog);
  }
  private el<T extends HTMLElement=HTMLElement>(selector:string):T {const e=this.dialog.querySelector<T>(selector);if(!e)throw new Error('Missing Alpha Prime control '+selector);return e;}
  open(){if(!this.dialog.open){this.dialog.showModal();this.draw();}}
  dispose(){this.imageRequest++;this.dialog.remove();}
  private sync(){this.el<HTMLSelectElement>('[data-view]').value=this.view;for(const key of ['radius','depth','yaw','pitch','scale','multiplier','modulus','denominator'] as const){const val=String(Math.round(this[key]*100)/100);this.el<HTMLInputElement>('[data-param="'+key+'"]').value=val;this.el('[data-out="'+key+'"]').textContent=val;}}
  private settings(){return {view:this.view,radius:this.radius,depth:this.depth,yaw:this.yaw,pitch:this.pitch,scale:this.scale,multiplier:this.multiplier,modulus:this.modulus,denominator:this.denominator};}
  private project(p:Point):[number,number]{const a=this.yaw*Math.PI/180,b=this.pitch*Math.PI/180;const x=p[0]*Math.cos(a)+p[2]*Math.sin(a),z=-p[0]*Math.sin(a)+p[2]*Math.cos(a),y=p[1]*Math.cos(b)-z*Math.sin(b);return [x*.28*this.scale,-y*.28*this.scale];}
  private render(canvas:HTMLCanvasElement,mask:boolean){
    const c=canvas.getContext('2d');if(!c)return;const w=canvas.width,h=canvas.height;
    c.fillStyle=mask?'#000':'#071020';c.fillRect(0,0,w,h);
    const xy=(p:number[])=>[w*(.5+p[0]),h*(.5+p[1])];
    const line=(a:number[],b:number[],color:string,thick=1)=>{const p=xy(a),q=xy(b);c.strokeStyle=mask?'#fff':color;c.lineWidth=thick*w/640;c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.stroke();};
    const dot=(p:number[],color:string,r=4)=>{const q=xy(p);c.beginPath();c.fillStyle=mask?'#fff':color;c.arc(q[0],q[1],r*w/640,0,Math.PI*2);c.fill();};
    const text=(p:number[],s:string,color:string,size=14)=>{if(mask)return;const q=xy(p);c.fillStyle=color;c.font=size*w/640+'px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(s,q[0],q[1]);};
    if(this.view==='spiral'){const s=spiral(this.radius), spacing=.79*this.scale/(2*this.radius+1);const pos=(p:{x:number;y:number})=>[p.x*spacing,-p.y*spacing];for(let i=1;i<s.length;i++)line(pos(s[i-1]),pos(s[i]),COLORS.cyan,1.8);for(const p of s){const q=pos(p);dot(q,p.n===1?COLORS.white:COLORS.violet,p.n===1?8:3);text([q[0],q[1]-.021],String(p.n),COLORS.white,12);}}
    else if(this.view==='cube'){const n=2*this.radius+1;for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){const pt=(u:number,v:number):Point=>{const p:Point=[0,0,0];p[axis]=sign;p[(axis+1)%3]=u;p[(axis+2)%3]=v;return p;};for(let i=0;i<=n;i++){const q=-1+2*i/n;line(this.project(pt(q,-1)),this.project(pt(q,1)),COLORS.cyan,1.4);line(this.project(pt(-1,q)),this.project(pt(1,q)),COLORS.violet,1.4);}dot(this.project(pt(0,0)),COLORS.white,5);}}
    else if(this.view==='tetra'){for(const tet of tetrahedra(this.depth))for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)line(this.project(tet[i]),this.project(tet[j]),i===0?COLORS.cyan:COLORS.violet,1.8);}
    else {const pos=(n:number)=>{const a=2*Math.PI*n/this.modulus;return [.35*this.scale*Math.sin(a),-.35*this.scale*Math.cos(a)];};const cycle=modularCycle(this.multiplier,this.modulus);const seq=[...cycle.values,cycle.repeat];for(let i=1;i<seq.length;i++)line(pos(seq[i-1]),pos(seq[i]),COLORS.cyan,3);
      const dec=decimalCycle(this.denominator).cycle;const digits=Array.from(dec,Number);if(digits.length&&digits.every(n=>n<this.modulus)){const path=[...digits,digits[0]];for(let i=1;i<path.length;i++)line(pos(path[i-1]),pos(path[i]),COLORS.violet,2);}
      for(let n=0;n<this.modulus;n++){const p=pos(n);dot(p,COLORS.white,4);text([p[0]*1.10,p[1]*1.10],String(n===0&&this.modulus===9?9:n),COLORS.white,12);}}
  }
  private draw(){this.render(this.canvas,false);this.render(this.mask,true);const n=2*this.radius+1, cyc=modularCycle(this.multiplier,this.modulus), dec=decimalCycle(this.denominator);const metrics:Record<View,string>={spiral:n+' × '+n+' = '+n*n+' cells · origin (0,0)',cube:'6 × '+n*n+' = '+6*n*n+' surface cells',vortex:'Modular path: '+cyc.values.join(' → ')+' → '+cyc.repeat+' | period '+cyc.period+' | 1/'+this.denominator+' = 0.'+dec.prefix+(dec.cycle?'('+dec.cycle+')':'')+(Array.from(dec.cycle,Number).some(d=>d>=this.modulus)?' | decimal overlay unavailable for this modulus':''),tetra:4**this.depth+' tetrahedra · edge scale 1/'+2**this.depth+' · retained volume '+(100*(1/2)**this.depth).toFixed(2)+'%'};
    this.stats.textContent=labels[this.view]+' | '+metrics[this.view];if(this.comparison){this.comparison=null;this.optical.textContent='Model changed. Run comparison again.';}}
  private test(){this.checks=runChecks();this.result.replaceChildren();const h=document.createElement('strong');h.textContent=this.checks.filter(c=>c.pass).length+'/'+this.checks.length+' canonical mathematical checks passed';this.result.append(h);for(const check of this.checks){const p=document.createElement('div');p.textContent=(check.pass?'PASS · ':'FAIL · ')+check.name;p.className=check.pass?'ap-pass':'ap-fail';this.result.append(p);}this.history.push({type:'math',timestamp:new Date().toISOString(),checks:this.checks,canonicalParameters:true});}
  private async loadImage(file:File){const request=++this.imageRequest;this.hasImage=false;this.comparison=null;this.imageName='';if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024){this.optical.textContent='Choose a PNG, JPEG or WebP under 15 MB.';return;}this.optical.textContent='Decoding image…';try{const image=await createImageBitmap(file);try{if(request!==this.imageRequest)return;const c=this.imageCanvas.getContext('2d');if(!c)throw new Error('Canvas unavailable');const size=Math.min(image.width,image.height);c.fillStyle='#000';c.fillRect(0,0,256,256);c.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,256,256);this.imageName=file.name;this.hasImage=true;this.optical.textContent='Reference loaded (center-cropped). Run comparison.';}finally{image.close();}}catch{if(request===this.imageRequest)this.optical.textContent='Unable to decode this image.';}}
  private compare(){if(!this.hasImage){this.optical.textContent='Load a reference image first.';return;}const a=this.mask.getContext('2d'),b=this.imageCanvas.getContext('2d');if(!a||!b)return;const model=angularProfile(a.getImageData(0,0,256,256).data,256,256), reference=angularProfile(b.getImageData(0,0,256,256).data,256,256);this.comparison=rotationComparison(model,reference);const r=this.comparison;if(!r){this.optical.textContent='Undefined correlation: at least one profile is constant.';return;}this.optical.textContent='Fixed alignment r = '+r.observed.toFixed(4)+' | Best rotated r = '+r.bestCorrelation.toFixed(4)+' at '+r.bestShiftDegrees.toFixed(0)+'° | Rotation fraction ≥ fixed r = '+r.rotationFraction.toFixed(3)+' (descriptive, not a p-value).';this.history.push({type:'optical',timestamp:new Date().toISOString(),settings:this.settings(),reference:this.imageName,modelProfile:model,referenceProfile:reference,comparison:r});}
  private capture(){const s=this.getSnapshot();return {timestamp:new Date().toISOString(),numQubits:s.numQubits,selectedQubit:s.selectedQubit,purity:s.statePurity,entropy:s.stateEntropy,decoherence:s.decoherence,quantumSourceEnabled:s.quantumSourceEnabled,activeVortexDigit:s.activeVortexDigit,vortexMode:s.vortexMode};}
  private export(){const data={schema:'alpha-prime-lab/1',createdAt:new Date().toISOString(),settings:this.settings(),checks:this.checks,reference:this.imageName||null,comparison:this.comparison,simulatorContext:this.snapshot,history:this.history,limitations:'Classical geometry; optical correlation is exploratory and is not evidence of a quantum mechanism.'};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='alpha-prime-experiment.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
