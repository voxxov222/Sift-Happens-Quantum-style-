import * as xb from 'xrblocks';
import { AlphaPrimeLab } from './AlphaPrimeLab';
import { ResearchWorkspace, AlphaFoldLab } from './ResearchWorkspace';
import { AdvancedResearch } from './AdvancedResearch';
import { SequenceTimeLab } from './SequenceTimeLab';
import { CryptoLab } from './CryptoLab';
import { PostQuantumLab } from './PostQuantumLab';
import { WillowLab } from './WillowLab';
import { NeuralSequenceLab } from './NeuralSequenceLab';
import { GodEyeLab } from './GodEyeLab';
import { LiveQuantumLab } from './LiveQuantumLab';

import { SingleGateName } from '../quantum/Simulator';
import { parseQCommands, toOpenQASM3 } from '../quantum/CommandParser';
import {
  TaskMode,
  TaskEpochMetrics,
  GroverConfig,
  QAOAConfig,
  ClassifierConfig,
  parseGroverTask,
  applyGroverOracle,
  applyGroverDiffuser,
  getPrefixProbability,
  parseQAOATask,
  runQAOACircuit,
  stepQAOAOptimization,
  parseFeatures,
  runClassifierCircuit,
  computeClassifierLoss,
  trainClassifierEpoch,
} from '../quantum/TaskEngine';
import {
  CameraPerspectiveId,
  QuantumUniverseScene,
  UniverseSnapshot,
  VisualTestSequenceId,
} from '../scene/QuantumUniverseScene';
import { QECCodeType, VortexSequenceMode } from '../quantum/ErrorCorrection';
import {
  EveAttackMode,
  QKDProtocolId,
  QKD_PROTOCOLS,
  buildRateDistanceCurve,
  encryptOtpDemo,
  formatRate,
  sampleCrossSection1D,
} from '../quantum/QKDSimulator';

type DrawerTab = 'state' | 'circuit' | 'playback' | 'purity' | 'crypto' | 'tasks' | 'qkd' | 'lab' | 'hardware' | 'research';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export class QuantumHUD {
  private readonly root: HTMLElement;
  private readonly scene: QuantumUniverseScene;
  private readonly alphaPrime: AlphaPrimeLab;
  private readonly researchWorkspace: ResearchWorkspace;
  private readonly alphaFold: AlphaFoldLab;
  private readonly advancedResearch: AdvancedResearch;
  private readonly sequenceTimeLab: SequenceTimeLab;
  private readonly cryptoLab: CryptoLab;
  private readonly postQuantumLab: PostQuantumLab;
  private readonly willowLab: WillowLab;
  private readonly neuralSequenceLab: NeuralSequenceLab;
  private readonly godEyeLab: GodEyeLab;
  private readonly liveQuantumLab: LiveQuantumLab;

  private activeTab: DrawerTab = 'state';
  private drawerOpen = typeof window === 'undefined' ? true : window.innerWidth > 768;
  private hudHidden = false;
  private drawerMinimized = false;
  private toolbarMode: 'open' | 'minimized' | 'closed' = 'open';
  private dockMode: 'open' | 'minimized' | 'closed' = 'open';
  private tabResizeObserver?: ResizeObserver;
  private syncTabSlider?: () => void;
  private guideOpen = false;
  private rotationAngle = Math.PI / 2;

  // Task & ML state
  private taskMode: TaskMode = 'grover';
  private taskText = 'apple, banana, *cherry, date';
  private featureText = '0.9, -0.5, 1.2, 0.3';
  private groverConfig: GroverConfig | null = null;
  private groverIteration = 0;
  private qaoaConfig: QAOAConfig | null = null;
  private classifierConfig: ClassifierConfig | null = null;
  private epochHistory: TaskEpochMetrics[] = [];
  private autoTimer: number | null = null;

  // Hardware / XR / QKD feedback state
  private commandError = '';
  private terminalOutput = 'Ready. Type Q commands or click preset tool buttons (WILLOW, DWAVE, SEARCH, ABSORB, HELP).';
  private hardwareStatus = 'Enter an IBM Quantum API key and backend name to submit OpenQASM 3.0 circuits to real hardware.';
  private hardwareCounts: Record<string, number> | null = null;
  private xrStatusMessage = '';
  private vrSupported = false;
  private arSupported = false;
  private otpPlaintext = 'QUANTUM KEY';
  private cryptoInputText = 'RSA-2048 N=0xC781FE9012A34';
  private cryptoInfluenceStrength = 0.85;

  // DOM refs
  private statusSummaryEl!: HTMLElement;
  private drawerEl!: HTMLElement;
  private drawerBodyEl!: HTMLElement;
  private dockEl!: HTMLElement;
  private restoreBtn!: HTMLButtonElement;
  private drawerToggleBtn!: HTMLButtonElement;
  private toolbarEl!: HTMLElement;
  private dockWrapEl!: HTMLElement;
  private restoreStrip!: HTMLElement;
  private restoreToolbar!: HTMLButtonElement;
  private restoreDrawer!: HTMLButtonElement;
  private restoreDock!: HTMLButtonElement;
  private toolbarMinBtn!: HTMLButtonElement;
  private drawerMinBtn!: HTMLButtonElement;
  private dockMinBtn!: HTMLButtonElement;
  private vrBtn!: HTMLButtonElement;
  private arBtn!: HTMLButtonElement;
  private modalBackdrop!: HTMLElement;

  // Persistent interactive elements inside tabs (kept stable across live ticks)
  private qCommandTextarea: HTMLTextAreaElement | null = null;
  private lastSyncedCommandLog = '';
  private draggingBasisIndex: number | null = null;
  private unsubscribe?: () => void;

  constructor(root: HTMLElement, scene: QuantumUniverseScene) {
    this.root = root;
    this.scene = scene;
    this.alphaPrime = new AlphaPrimeLab(() => this.scene.getSnapshot());
    this.researchWorkspace = new ResearchWorkspace(() => this.scene.getSnapshot());
    this.alphaFold = new AlphaFoldLab();
    this.advancedResearch = new AdvancedResearch();
    this.sequenceTimeLab = new SequenceTimeLab();
    this.cryptoLab = new CryptoLab();
    this.postQuantumLab = new PostQuantumLab();
    this.willowLab = new WillowLab();
    this.neuralSequenceLab = new NeuralSequenceLab();
    this.godEyeLab = new GodEyeLab();
    this.liveQuantumLab = new LiveQuantumLab();
    this.buildShell();
    void this.detectWebXRSupport();

    this.unsubscribe = this.scene.subscribe((snap, immediate) =>
      this.renderFromSnapshot(snap, immediate)
    );
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointermove', this.onWindowPointerMove);
  }

  private async detectWebXRSupport(): Promise<void> {
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr) {
      this.xrStatusMessage = 'WebXR unavailable in this browser; use XR Simulator.';
      return;
    }
    try {
      this.vrSupported = await xr.isSessionSupported('immersive-vr');
    } catch {
      this.vrSupported = false;
    }
    try {
      this.arSupported = await xr.isSessionSupported('immersive-ar');
    } catch {
      this.arSupported = false;
    }
    this.vrBtn.title = this.vrSupported
      ? 'Enter immersive WebXR VR session'
      : 'Immersive VR not detected (opens error/hint or use XR Simulator)';
    this.arBtn.title = this.arSupported
      ? 'Enter immersive WebXR AR passthrough session'
      : 'Immersive AR not detected (opens error/hint or use XR Simulator)';
  }

  private async enterXRMode(mode: 'immersive-vr' | 'immersive-ar'): Promise<void> {
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr) {
      this.xrStatusMessage = 'WebXR API unavailable here — launching XR Simulator instead.';
      this.renderFromSnapshot(this.scene.getSnapshot(), true);
      await xb.core.startSimulator();
      return;
    }
    try {
      const supported = await xr.isSessionSupported(mode);
      if (!supported) {
        this.xrStatusMessage = `${mode === 'immersive-ar' ? 'AR' : 'VR'} headset not detected; click XR Simulator to preview.`;
        this.renderFromSnapshot(this.scene.getSnapshot(), true);
        return;
      }
      const session = await xr.requestSession(mode, {
        requiredFeatures: ['local-floor'],
        optionalFeatures: ['hand-tracking'],
      });
      if (this.scene.isSoftwareGl) {
        xb.core.resume();
      }
      await xb.core.renderer.xr.setSession(session);
      this.xrStatusMessage = `Active ${mode === 'immersive-ar' ? 'AR' : 'VR'} session`;
      this.renderFromSnapshot(this.scene.getSnapshot(), true);
    } catch (err) {
      this.xrStatusMessage = `XR start failed: ${err instanceof Error ? err.message : String(err)}`;
      this.renderFromSnapshot(this.scene.getSnapshot(), true);
    }
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    // 1. Top Bar
    const topBar = document.createElement('header');
    topBar.className = 'top-bar hud-interactive';
    this.toolbarEl = topBar;

    const brandZone = document.createElement('div');
    brandZone.className = 'brand-zone';
    const title = document.createElement('h1');
    title.className = 'brand-title';
    title.textContent = 'Quantum Qubit Universe';
    this.statusSummaryEl = document.createElement('span');
    this.statusSummaryEl.className = 'status-summary';
    this.statusSummaryEl.textContent = '5 Qubits · Simulated state evolution · q0';
    brandZone.append(title, this.statusSummaryEl);

    const actions = document.createElement('div');
    actions.className = 'top-actions';

    this.vrBtn = document.createElement('button');
    this.vrBtn.type = 'button';
    this.vrBtn.className = 'btn btn-xr';
    this.vrBtn.textContent = 'Enter VR';
    this.vrBtn.addEventListener('click', () => void this.enterXRMode('immersive-vr'));

    this.arBtn = document.createElement('button');
    this.arBtn.type = 'button';
    this.arBtn.className = 'btn btn-xr';
    this.arBtn.textContent = 'Enter AR';
    this.arBtn.addEventListener('click', () => void this.enterXRMode('immersive-ar'));

    const simBtn = document.createElement('button');
    simBtn.type = 'button';
    simBtn.className = 'btn';
    simBtn.textContent = 'XR Simulator';
    simBtn.addEventListener('click', async () => {
      if (this.scene.isSoftwareGl) xb.core.resume();
      await xb.core.startSimulator();
    });

    const guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.className = 'btn';
    guideBtn.textContent = 'What am I looking at?';
    guideBtn.addEventListener('click', () => {
      this.guideOpen = true;
      this.renderGuideModal();
    });

    this.drawerToggleBtn = document.createElement('button');
    this.drawerToggleBtn.type = 'button';
    this.drawerToggleBtn.className = 'btn';
    this.drawerToggleBtn.textContent = this.drawerOpen ? 'Hide Panel' : 'Inspector';
    this.drawerToggleBtn.setAttribute('aria-controls', 'quantum-inspector');
    this.drawerToggleBtn.addEventListener('click', () => this.setDrawerMode(!this.drawerOpen || this.drawerMinimized ? 'open' : 'closed'));

    const hideHudBtn = document.createElement('button');
    hideHudBtn.type = 'button';
    hideHudBtn.className = 'btn';
    hideHudBtn.textContent = 'Hide HUD (H)';
    hideHudBtn.addEventListener('click', () => this.toggleHudHidden(true));

    const alphaBtn = document.createElement('button');
    alphaBtn.type = 'button';
    alphaBtn.className = 'btn btn-primary';
    alphaBtn.textContent = 'Alpha Prime';
    alphaBtn.addEventListener('click', () => this.alphaPrime.open());
    const workspaceBtn = document.createElement('button');
    workspaceBtn.type = 'button';
    workspaceBtn.className = 'btn btn-primary';
    workspaceBtn.textContent = 'Sandbox';
    workspaceBtn.addEventListener('click', () => this.researchWorkspace.open());
    const foldBtn = document.createElement('button');
    foldBtn.type = 'button';
    foldBtn.className = 'btn btn-primary';
    foldBtn.textContent = 'Alpha Fold';
    foldBtn.addEventListener('click', () => this.alphaFold.open());
    const researchSelect = document.createElement('select');
    researchSelect.className='btn btn-primary'; researchSelect.setAttribute('aria-label','Advanced research tools');
    for(const [value,label] of [['','Research tools ▾'],['sequence','Sequence Observatory'],['equation','Equation Studio'],['geometry','Number Geometry'],['quantum','Quantum Correlations'],['forecast','Follow the Sequence'],['time','Quantum Time & Decay'],['crypto3d','Quantum Cryptography 3D'],['postquantum','Post-Quantum Analysis'],['willow','Willow Quantum Lab'],['neural','Neural Sequence Mind'],['godeye','God’s Eye Qubit Engine'],['livecircuit','Live Circuit Theatre'],['quantumlearning','Quantum Learning Theatre']]){const option=document.createElement('option');option.value=value;option.textContent=label;researchSelect.append(option);}
    researchSelect.addEventListener('change',()=>{const m=researchSelect.value;researchSelect.value='';if(m==='sequence'||m==='equation'||m==='geometry'||m==='quantum')this.advancedResearch.open(m);else if(m==='forecast'||m==='time')this.sequenceTimeLab.open(m);else if(m==='crypto3d')this.cryptoLab.open();else if(m==='postquantum')this.postQuantumLab.open();else if(m==='willow')this.willowLab.open();else if(m==='neural')this.neuralSequenceLab.open();else if(m==='godeye')this.godEyeLab.open();else if(m==='livecircuit')this.liveQuantumLab.open('circuit');else if(m==='quantumlearning')this.liveQuantumLab.open('learning');});
    actions.append(this.vrBtn, this.arBtn, simBtn, guideBtn, alphaBtn, workspaceBtn, foldBtn, researchSelect, this.drawerToggleBtn, hideHudBtn);
    const toolbarControls = document.createElement('div');
    toolbarControls.className = 'hud-window-actions';
    this.toolbarMinBtn = this.windowButton('−', 'Minimize toolbar', () => this.setToolbarMode(this.toolbarMode === 'minimized' ? 'open' : 'minimized'));
    toolbarControls.append(this.toolbarMinBtn, this.windowButton('×', 'Close toolbar', () => this.setToolbarMode('closed')));
    topBar.append(brandZone, actions, toolbarControls);

    // Closed overlays remain independently recoverable without a keyboard.
    this.restoreStrip = document.createElement('nav');
    this.restoreStrip.className = 'hud-panel-restore hud-interactive';
    this.restoreStrip.setAttribute('aria-label', 'Restore closed overlays');
    this.restoreToolbar = this.windowButton('Show toolbar', 'Restore toolbar', () => this.setToolbarMode('open'));
    this.restoreDrawer = this.windowButton('Show inspector', 'Restore inspector', () => this.setDrawerMode('open'));
    this.restoreDock = this.windowButton('Show gates', 'Restore gate controls', () => this.setDockMode('open'));
    this.restoreStrip.append(this.restoreToolbar, this.restoreDrawer, this.restoreDock);

    // 2. Middle Drawer
    const middle = document.createElement('div');
    middle.className = 'hud-middle';

    this.drawerEl = document.createElement('aside');
    this.drawerEl.className = `inspector-drawer hud-interactive${this.drawerOpen ? '' : ' collapsed'}`;
    this.drawerEl.setAttribute('aria-label', 'Quantum Inspector');
    this.drawerEl.id = 'quantum-inspector';
    const drawerHeader = document.createElement('div');
    drawerHeader.className = 'hud-panel-header';
    const drawerTitle = document.createElement('strong');
    drawerTitle.textContent = 'Quantum Inspector';
    const drawerControls = document.createElement('div');
    drawerControls.className = 'hud-window-actions';
    this.drawerMinBtn = this.windowButton('−', 'Minimize inspector', () => this.setDrawerMode(this.drawerMinimized ? 'open' : 'minimized'));
    drawerControls.append(this.drawerMinBtn, this.windowButton('×', 'Close inspector', () => this.setDrawerMode('closed')));
    drawerHeader.append(drawerTitle, drawerControls);

    const tabs = document.createElement('div');
    tabs.className = 'drawer-tabs';
    tabs.id = 'quantum-inspector-tabs';
    tabs.setAttribute('aria-label', 'Inspector menu options');
    const tabDefs: Array<{ id: DrawerTab; label: string }> = [
      { id: 'state', label: 'State' },
      { id: 'circuit', label: 'Circuit' },
      { id: 'playback', label: 'Playback' },
      { id: 'purity', label: 'Purity & Noise' },
      { id: 'crypto', label: 'Crypto x100' },
      { id: 'tasks', label: 'Tasks' },
      { id: 'qkd', label: 'QKD' },
      { id: 'lab', label: 'Lab 4D' },
      { id: 'hardware', label: 'HW' },
      { id: 'research', label: 'Research' },
    ];
    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tab-btn${def.id === this.activeTab ? ' active' : ''}`;
      btn.dataset.tab = def.id;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        this.activeTab = def.id;
        tabs.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.tab === this.activeTab);
        });
        this.qCommandTextarea = null;
        this.drawerBodyEl.scrollTop = 0;
        this.renderDrawerTab(this.scene.getSnapshot());
        const left = btn.offsetLeft - tabs.offsetLeft;
        if (left < tabs.scrollLeft) tabs.scrollLeft = left;
        else if (left + btn.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = left + btn.offsetWidth - tabs.clientWidth;
        this.syncTabSlider?.();
      });
      tabs.appendChild(btn);
    }

    this.drawerBodyEl = document.createElement('div');
    this.drawerBodyEl.className = 'drawer-body';

    // A dedicated range slider stays visible even on OSes with auto-hidden scrollbars.
    const tabNavigation = document.createElement('div');
    tabNavigation.className = 'drawer-tab-navigation';
    const prevTab = this.windowButton('◀', 'Scroll inspector tabs left', () => { tabs.scrollLeft -= Math.max(100, tabs.clientWidth * .75); });
    const nextTab = this.windowButton('▶', 'Scroll inspector tabs right', () => { tabs.scrollLeft += Math.max(100, tabs.clientWidth * .75); });
    const tabSlider = document.createElement('input');
    tabSlider.type = 'range';
    tabSlider.min = '0'; tabSlider.max = '1000'; tabSlider.step = '1'; tabSlider.value = '0';
    tabSlider.className = 'drawer-scroll-slider';
    tabSlider.setAttribute('aria-label', 'Scroll inspector menu left or right');
    tabSlider.setAttribute('aria-controls', tabs.id);
    this.syncTabSlider = () => {
      const max = Math.max(0, tabs.scrollWidth - tabs.clientWidth);
      if (!tabs.clientWidth) return;
      const pos = Math.max(0, Math.min(max, tabs.scrollLeft));
      tabSlider.value = String(max ? Math.round(pos / max * 1000) : 0);
      tabSlider.disabled = max <= 1;
      prevTab.disabled = pos <= 1;
      nextTab.disabled = max - pos <= 1;
      tabSlider.setAttribute('aria-valuetext', `${Math.round(max ? pos / max * 100 : 0)}% scrolled`);
    };
    tabSlider.addEventListener('input', () => { tabs.scrollLeft = Number(tabSlider.value) / 1000 * Math.max(0, tabs.scrollWidth - tabs.clientWidth); });
    tabs.addEventListener('scroll', this.syncTabSlider, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      this.tabResizeObserver = new ResizeObserver(() => this.syncTabSlider?.());
      this.tabResizeObserver.observe(tabs);
    }
    tabNavigation.append(prevTab, tabSlider, nextTab);
    const widthControl = document.createElement('label');
    widthControl.className = 'drawer-width-control';
    widthControl.textContent = 'Panel width';
    const widthSlider = document.createElement('input');
    widthSlider.type = 'range'; widthSlider.min = '300'; widthSlider.max = '760'; widthSlider.step = '10'; widthSlider.value = '370';
    widthSlider.setAttribute('aria-label', 'Inspector panel width');
    widthSlider.addEventListener('input', () => { this.drawerEl.style.setProperty('--inspector-width', `${widthSlider.value}px`); this.syncTabSlider?.(); });
    widthControl.append(widthSlider);
    this.drawerEl.append(drawerHeader, tabs, tabNavigation, widthControl, this.drawerBodyEl);
    middle.appendChild(this.drawerEl);

    // 3. Bottom Dock
    const dockWrap = document.createElement('div');
    dockWrap.className = 'bottom-dock-wrap';
    this.dockWrapEl = dockWrap;
    this.dockEl = document.createElement('section');
    this.dockEl.className = 'bottom-dock hud-interactive';
    this.dockEl.setAttribute('aria-label', 'Quantum Gate Controls');
    const dockHeader = document.createElement('div');
    dockHeader.className = 'hud-panel-header dock-panel-header hud-interactive';
    const dockTitle = document.createElement('strong');
    dockTitle.textContent = 'Quantum Gate Controls';
    const dockControls = document.createElement('div');
    dockControls.className = 'hud-window-actions';
    this.dockMinBtn = this.windowButton('−', 'Minimize gate controls', () => this.setDockMode(this.dockMode === 'minimized' ? 'open' : 'minimized'));
    dockControls.append(this.dockMinBtn, this.windowButton('×', 'Close gate controls', () => this.setDockMode('closed')));
    dockHeader.append(dockTitle, dockControls);
    dockWrap.append(dockHeader, this.dockEl);

    // 4. Restore HUD button (when hidden)
    this.restoreBtn = document.createElement('button');
    this.restoreBtn.type = 'button';
    this.restoreBtn.className = 'btn btn-primary hud-restore-btn';
    this.restoreBtn.textContent = 'Show HUD (H)';
    this.restoreBtn.hidden = true;
    this.restoreBtn.addEventListener('click', () => this.toggleHudHidden(false));

    // 5. Modal container
    this.modalBackdrop = document.createElement('div');
    this.modalBackdrop.className = 'modal-backdrop';
    this.modalBackdrop.hidden = true;
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) {
        this.guideOpen = false;
        this.renderGuideModal();
      }
    });

    this.root.append(topBar, this.restoreStrip, middle, dockWrap, this.restoreBtn, this.modalBackdrop);
    this.setDrawerMode(this.drawerOpen ? 'open' : 'closed');
    this.setToolbarMode('open');
    this.setDockMode('open');
    this.renderGuideModal();
  }

  private windowButton(text: string, label: string, action: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn hud-window-btn'; btn.textContent = text;
    btn.title = label; btn.setAttribute('aria-label', label); btn.addEventListener('click', action);
    return btn;
  }

  private setMinButton(btn: HTMLButtonElement, minimized: boolean, name: string): void {
    const label = `${minimized ? 'Restore' : 'Minimize'} ${name}`;
    btn.textContent = minimized ? '+' : '−'; btn.title = label;
    btn.setAttribute('aria-label', label); btn.setAttribute('aria-expanded', String(!minimized));
  }

  private updateRestoreStrip(): void {
    this.restoreToolbar.hidden = this.toolbarMode !== 'closed';
    this.restoreDrawer.hidden = this.drawerOpen;
    this.restoreDock.hidden = this.dockMode !== 'closed';
    this.restoreStrip.hidden = this.restoreToolbar.hidden && this.restoreDrawer.hidden && this.restoreDock.hidden;
  }

  private setToolbarMode(mode: 'open' | 'minimized' | 'closed'): void {
    this.toolbarMode = mode;
    this.toolbarEl.hidden = mode === 'closed';
    this.toolbarEl.classList.toggle('panel-minimized', mode === 'minimized');
    this.setMinButton(this.toolbarMinBtn, mode === 'minimized', 'toolbar');
    this.updateRestoreStrip();
  }

  private setDrawerMode(mode: 'open' | 'minimized' | 'closed'): void {
    this.drawerOpen = mode !== 'closed'; this.drawerMinimized = mode === 'minimized';
    this.drawerEl.classList.toggle('collapsed', !this.drawerOpen);
    this.drawerEl.classList.toggle('panel-minimized', this.drawerMinimized);
    this.drawerToggleBtn.textContent = mode === 'open' ? 'Hide Panel' : 'Inspector';
    this.drawerToggleBtn.setAttribute('aria-expanded', String(mode === 'open'));
    this.setMinButton(this.drawerMinBtn, this.drawerMinimized, 'inspector');
    this.updateRestoreStrip();
    if (mode === 'open') this.syncTabSlider?.();
  }

  private setDockMode(mode: 'open' | 'minimized' | 'closed'): void {
    this.dockMode = mode;
    this.dockWrapEl.hidden = mode === 'closed';
    this.dockWrapEl.classList.toggle('panel-minimized', mode === 'minimized');
    this.setMinButton(this.dockMinBtn, mode === 'minimized', 'gate controls');
    this.updateRestoreStrip();
  }

  private toggleHudHidden(hidden: boolean): void {
    this.hudHidden = hidden;
    this.root.classList.toggle('hud-hidden', hidden);
    this.restoreBtn.hidden = !hidden;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'h' || e.key === 'H') {
      this.toggleHudHidden(!this.hudHidden);
    } else if (e.key === 'Escape' && this.guideOpen) {
      this.guideOpen = false;
      this.renderGuideModal();
    }
  };

  private renderFromSnapshot(snap: UniverseSnapshot, immediate = true): void {
    const sourceBadge = snap.quantumSourceEnabled
      ? 'Quantum-sourced measurement'
      : 'Simulated state evolution';
    const xrNote = this.xrStatusMessage ? ` · ${this.xrStatusMessage}` : '';
    this.statusSummaryEl.textContent = `${snap.numQubits} Qubits · ${sourceBadge} · q${snap.selectedQubit}${xrNote}`;

    if (!immediate) {
      if (this.activeTab === 'state') {
        this.updateStateTabDynamicOnly(snap);
      } else if (this.activeTab === 'circuit') {
        this.updateCircuitTabDynamicOnly(snap);
      } else if (this.activeTab === 'qkd') {
        this.updateQkdTabDynamicOnly(snap);
      } else if (this.activeTab === 'lab') {
        this.updateLabTabDynamicOnly(snap);
      }
      return;
    }

    this.renderBottomDock(snap);
    this.renderDrawerTab(snap);
  }

  private renderBottomDock(snap: UniverseSnapshot): void {
    // Avoid rebuilding if user is actively typing angle input
    const activeEl = document.activeElement;
    if (activeEl && this.dockEl.contains(activeEl) && activeEl.tagName === 'INPUT') {
      return;
    }

    this.dockEl.innerHTML = '';

    // Row 1: Qubit selector + single-qubit gates + rotation angle
    const row1 = document.createElement('div');
    row1.className = 'dock-row';

    for (let q = 0; q < snap.numQubits; q++) {
      const qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = `qubit-btn${q === snap.selectedQubit ? ' active' : ''}`;
      qBtn.textContent = `q${q}`;
      qBtn.addEventListener('click', () => this.scene.selectQubit(q));
      row1.appendChild(qBtn);
    }

    const div1 = document.createElement('span');
    div1.className = 'dock-divider';
    row1.appendChild(div1);

    const singleGates: SingleGateName[] = ['X', 'Y', 'Z', 'H', 'S', 'T'];
    for (const g of singleGates) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-gate';
      btn.textContent = g;
      btn.title = `Apply ${g} gate to q${snap.selectedQubit}`;
      btn.addEventListener('click', () => this.scene.applySingleGate(snap.selectedQubit, g));
      row1.appendChild(btn);
    }

    const rotGates: SingleGateName[] = ['Rx', 'Ry', 'Rz'];
    for (const g of rotGates) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-gate';
      btn.textContent = g;
      btn.title = `Apply ${g}(${this.rotationAngle.toFixed(2)}) to q${snap.selectedQubit}`;
      btn.addEventListener('click', () =>
        this.scene.applySingleGate(snap.selectedQubit, g, this.rotationAngle)
      );
      row1.appendChild(btn);
    }

    const angleInput = document.createElement('input');
    angleInput.type = 'number';
    angleInput.step = '0.157';
    angleInput.value = this.rotationAngle.toFixed(2);
    angleInput.className = 'input';
    angleInput.style.width = '70px';
    angleInput.setAttribute('aria-label', 'Rotation angle in radians');
    angleInput.addEventListener('change', () => {
      const val = Number(angleInput.value);
      if (Number.isFinite(val)) this.rotationAngle = val;
    });
    row1.appendChild(angleInput);

    // Row 2: Multi-qubit gates + Measure + Toggles
    const row2 = document.createElement('div');
    row2.className = 'dock-row';

    const nextQ = (snap.selectedQubit + 1) % snap.numQubits;
    const thirdQ = (snap.selectedQubit + 2) % snap.numQubits;

    const multiBtns: Array<{ label: string; title: string; onClick: () => void }> = [
      {
        label: `CNOT q${snap.selectedQubit}→q${nextQ}`,
        title: 'Controlled-NOT entangling gate',
        onClick: () => this.scene.applyMultiGate('CNOT', [snap.selectedQubit, nextQ]),
      },
      {
        label: `CZ q${snap.selectedQubit},q${nextQ}`,
        title: 'Controlled-Z phase gate',
        onClick: () => this.scene.applyMultiGate('CZ', [snap.selectedQubit, nextQ]),
      },
      {
        label: `SWAP q${snap.selectedQubit}↔q${nextQ}`,
        title: 'Swap states between qubits',
        onClick: () => this.scene.applyMultiGate('SWAP', [snap.selectedQubit, nextQ]),
      },
      {
        label: `Toffoli`,
        title: `CCX q${snap.selectedQubit}, q${nextQ} → q${thirdQ}`,
        onClick: () =>
          this.scene.applyMultiGate('Toffoli', [snap.selectedQubit, nextQ, thirdQ]),
      },
      {
        label: 'Bell Pair',
        title: `Create entangled Bell pair on q${snap.selectedQubit} and q${nextQ}`,
        onClick: () => this.scene.createBellPair(snap.selectedQubit, nextQ),
      },
    ];

    for (const def of multiBtns) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-gate';
      b.textContent = def.label;
      b.title = def.title;
      b.addEventListener('click', def.onClick);
      row2.appendChild(b);
    }

    const div2 = document.createElement('span');
    div2.className = 'dock-divider';
    row2.appendChild(div2);

    const measBtn = document.createElement('button');
    measBtn.type = 'button';
    measBtn.className = 'btn btn-primary btn-gate';
    measBtn.textContent = `Measure q${snap.selectedQubit}`;
    measBtn.addEventListener('click', () => this.scene.measureQubit(snap.selectedQubit));

    const measAllBtn = document.createElement('button');
    measAllBtn.type = 'button';
    measAllBtn.className = 'btn btn-primary btn-gate';
    measAllBtn.textContent = 'Measure All';
    measAllBtn.addEventListener('click', () => this.scene.measureAll());

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-danger btn-gate';
    resetBtn.textContent = 'Reset |0⟩';
    resetBtn.addEventListener('click', () => this.scene.resetRegister());

    row2.append(measBtn, measAllBtn, resetBtn);

    const div3 = document.createElement('span');
    div3.className = 'dock-divider';
    row2.appendChild(div3);

    const toggles: Array<{ label: string; active: boolean; onClick: () => void }> = [
      {
        label: 'Wave Field',
        active: snap.waveFieldEnabled,
        onClick: () => this.scene.setWaveFieldEnabled(!snap.waveFieldEnabled),
      },
      {
        label: 'Isolate',
        active: snap.isolateMode,
        onClick: () => this.scene.setIsolateMode(!snap.isolateMode),
      },
      {
        label: 'Influence',
        active: snap.influenceMode,
        onClick: () => this.scene.setInfluenceMode(!snap.influenceMode),
      },
      {
        label: 'Quantum Source',
        active: snap.quantumSourceEnabled,
        onClick: () => void this.scene.setQuantumSourceEnabled(!snap.quantumSourceEnabled),
      },
    ];

    for (const t of toggles) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn btn-gate${t.active ? ' btn-active' : ''}`;
      b.setAttribute('aria-pressed', String(t.active));
      b.textContent = t.label;
      b.addEventListener('click', t.onClick);
      row2.appendChild(b);
    }

    this.dockEl.append(row1, row2);
  }

  private renderDrawerTab(snap: UniverseSnapshot): void {
    // Do not clobber focused sliders or text inputs inside drawer during animation ticks
    const active = document.activeElement;
    if (
      active &&
      this.drawerBodyEl.contains(active) &&
      (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT' || active.tagName === 'SELECT')
    ) {
      if (this.activeTab === 'state') {
        this.updateStateTabDynamicOnly(snap);
      } else if (this.activeTab === 'circuit') {
        this.updateCircuitTabDynamicOnly(snap);
      } else if (this.activeTab === 'purity') {
        this.updatePurityTabDynamicOnly(snap);
      } else if (this.activeTab === 'lab') {
        this.updateLabTabDynamicOnly(snap);
      }
      return;
    }

    if (this.activeTab === 'state') {
      this.renderStateTab(snap);
    } else if (this.activeTab === 'circuit') {
      this.renderCircuitTab(snap);
    } else if (this.activeTab === 'playback') {
      this.renderPlaybackTab(snap);
    } else if (this.activeTab === 'purity') {
      this.renderPurityTab(snap);
    } else if (this.activeTab === 'crypto') {
      this.renderCryptoTab(snap);
    } else if (this.activeTab === 'tasks') {
      this.renderTasksTab(snap);
    } else if (this.activeTab === 'qkd') {
      this.renderQkdTab(snap);
    } else if (this.activeTab === 'lab') {
      this.renderLabTab(snap);
    } else if (this.activeTab === 'research') {
      this.renderResearchTab(snap);
    } else {
      this.renderHardwareTab(snap);
    }
  }

  private updateStateTabDynamicOnly(snap: UniverseSnapshot): void {
    const banner = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="threshold-banner"]');
    const thresholdVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="threshold-val"]');
    if (thresholdVal) thresholdVal.textContent = `${Math.round(snap.threshold * 100)}%`;
    if (banner) {
      banner.className = `threshold-banner${snap.lockedOutcome ? ' locked' : ''}`;
      banner.textContent = snap.lockedOutcome
        ? `LOCKED: ${snap.lockedOutcome.label} crossed ${(snap.threshold * 100).toFixed(0)}% (${(
            snap.lockedOutcome.probability * 100
          ).toFixed(1)}%)`
        : `SUPERPOSITION: max outcome < ${(snap.threshold * 100).toFixed(0)}% threshold`;
    }
    const histWrap = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="hist-list"]');
    if (histWrap) this.fillHistogramRows(histWrap, snap);
  }

  private renderStateTab(snap: UniverseSnapshot): void {
    const tableScroll = this.drawerBodyEl.querySelector<HTMLElement>('.state-table-scroll')?.scrollLeft ?? 0;
    this.drawerBodyEl.innerHTML = '';
    const qState = this.scene.simulator.getReducedState(snap.selectedQubit);
    const isMixed = qState.length < 0.96;

    // 1. Selected Qubit Metrics
    const sec1 = document.createElement('section');
    sec1.className = 'section';
    const hdr1 = document.createElement('div');
    hdr1.className = 'section-header';
    hdr1.innerHTML = `<h3 class="section-title">Selected Qubit q${snap.selectedQubit}</h3><span class="mono-val">${
      isMixed ? 'Entangled / Mixed' : 'Pure State'
    }</span>`;

    const alphaStr = `${qState.alpha.re.toFixed(3)}${qState.alpha.im >= 0 ? '+' : ''}${qState.alpha.im.toFixed(3)}i`;
    const betaStr = `${qState.beta.re.toFixed(3)}${qState.beta.im >= 0 ? '+' : ''}${qState.beta.im.toFixed(3)}i`;

    const grid = document.createElement('div');
    grid.className = 'metrics-grid';
    const cells: Array<[string, string]> = [
      ['α (|0⟩ coeff)', alphaStr],
      ['β (|1⟩ coeff)', betaStr],
      ['Angles θ / φ', `${qState.theta.toFixed(2)} / ${qState.phi.toFixed(2)} rad`],
      ['Bloch |r| / Purity', `${qState.length.toFixed(3)} / ${qState.purity.toFixed(3)}`],
      ['P(|0⟩) / P(|1⟩)', `${(qState.prob0 * 100).toFixed(1)}% / ${(qState.prob1 * 100).toFixed(1)}%`],
      ['Entropy S(ρ)', `${qState.entropy.toFixed(3)} bits`],
    ];
    for (const [lbl, val] of cells) {
      const c = document.createElement('div');
      c.className = 'metric-cell';
      c.innerHTML = `<span class="metric-label">${escapeHtml(lbl)}</span><span class="metric-value">${escapeHtml(val)}</span>`;
      grid.appendChild(c);
    }

    sec1.append(hdr1, grid);

    if (snap.lastMeasurement) {
      const mBanner = document.createElement('div');
      mBanner.className = 'threshold-banner';
      const targetStr = snap.lastMeasurement.qubit === 'all' ? 'All' : `q${snap.lastMeasurement.qubit}`;
      mBanner.textContent = `Measured ${targetStr} → ${snap.lastMeasurement.bitstring} (${(
        snap.lastMeasurement.probability * 100
      ).toFixed(1)}%) · ${snap.lastMeasurement.sourceLabel} [${snap.lastMeasurement.rngDetail}]`;
      sec1.appendChild(mBanner);
    }

    // 2. Outcome Threshold Control
    const sec2 = document.createElement('section');
    sec2.className = 'section';
    const hdr2 = document.createElement('div');
    hdr2.className = 'section-header';
    hdr2.innerHTML = `<h3 class="section-title">Outcome Threshold Lock</h3><span class="mono-val" data-role="threshold-val">${Math.round(
      snap.threshold * 100
    )}%</span>`;

    const threshSlider = document.createElement('input');
    threshSlider.type = 'range';
    threshSlider.className = 'range-input';
    threshSlider.min = '0.1';
    threshSlider.max = '0.99';
    threshSlider.step = '0.01';
    threshSlider.value = String(snap.threshold);
    threshSlider.setAttribute('aria-label', 'Outcome threshold');
    threshSlider.addEventListener('input', () => {
      this.scene.setThreshold(Number(threshSlider.value));
    });

    const tBanner = document.createElement('div');
    tBanner.dataset.role = 'threshold-banner';
    tBanner.className = `threshold-banner${snap.lockedOutcome ? ' locked' : ''}`;
    tBanner.textContent = snap.lockedOutcome
      ? `LOCKED: ${snap.lockedOutcome.label} crossed ${(snap.threshold * 100).toFixed(0)}% (${(
          snap.lockedOutcome.probability * 100
        ).toFixed(1)}%)`
      : `SUPERPOSITION: max outcome < ${(snap.threshold * 100).toFixed(0)}% threshold`;

    sec2.append(hdr2, threshSlider, tBanner);

    // 3. Probability Histogram
    const sec3 = document.createElement('section');
    sec3.className = 'section';
    const hdr3 = document.createElement('div');
    hdr3.className = 'section-header';
    hdr3.innerHTML = `<h3 class="section-title">Probability Histogram</h3><span class="mono-val">${
      snap.influenceMode ? 'Drag bars (Influence)' : 'Simulated state evolution'
    }</span>`;

    const histList = document.createElement('div');
    histList.className = 'hist-list';
    histList.dataset.role = 'hist-list';
    this.fillHistogramRows(histList, snap);
    sec3.append(hdr3, histList);

    // 4. Statevector Table
    const sec4 = document.createElement('section');
    sec4.className = 'section';
    sec4.innerHTML = `<div class="section-header"><h3 class="section-title">State Vector Table</h3><span class="mono-val">Top ${Math.min(
      12,
      this.scene.simulator.dimension
    )} / ${this.scene.simulator.dimension}</span></div>`;

    const table = document.createElement('table');
    table.className = 'sv-table';
    table.innerHTML = `<thead><tr><th>Basis</th><th>Amplitude</th><th>Phase</th><th>Prob</th></tr></thead>`;
    const tbody = document.createElement('tbody');
    const topBasis = this.scene.simulator.getTopBasisStates(12);
    for (const st of topBasis) {
      const tr = document.createElement('tr');
      const amp = `${st.re.toFixed(2)}${st.im >= 0 ? '+' : ''}${st.im.toFixed(2)}i`;
      tr.innerHTML = `<td>${escapeHtml(st.label)}</td><td>${escapeHtml(amp)}</td><td>${st.phase.toFixed(
        2
      )}</td><td>${(st.probability * 100).toFixed(1)}%</td>`;
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    const tableWrap = document.createElement('div');
    tableWrap.className = 'state-table-scroll';
    tableWrap.tabIndex = 0;
    tableWrap.setAttribute('role', 'region');
    tableWrap.setAttribute('aria-label', 'State vector table — scroll horizontally for all columns');
    tableWrap.appendChild(table);
    sec4.appendChild(tableWrap);

    this.drawerBodyEl.append(sec1, sec2, sec3, sec4);
    tableWrap.scrollLeft = tableScroll;
  }

  private fillHistogramRows(container: HTMLElement, snap: UniverseSnapshot): void {
    container.innerHTML = '';
    const basis = this.scene.simulator.getTopBasisStates(10);
    for (const st of basis) {
      const row = document.createElement('div');
      row.className = 'hist-row';

      const lbl = document.createElement('span');
      lbl.textContent = st.label;

      const track = document.createElement('div');
      track.className = `hist-track${snap.influenceMode ? ' influence-draggable' : ''}`;
      if (snap.influenceMode) {
        track.title = `Drag horizontally to nudge ${st.label} probability`;
        track.addEventListener('pointerdown', (e) => {
          this.draggingBasisIndex = st.index;
          this.applyBarNudgeFromEvent(track, st.index, e);
        });
      }

      const fill = document.createElement('div');
      const isLocked = snap.lockedOutcome?.index === st.index;
      fill.className = `hist-fill${isLocked ? ' locked' : ''}`;
      fill.style.width = `${Math.max(1, st.probability * 100).toFixed(1)}%`;
      track.appendChild(fill);

      const pct = document.createElement('span');
      pct.style.textAlign = 'right';
      pct.textContent = `${(st.probability * 100).toFixed(1)}%`;

      row.append(lbl, track, pct);
      container.appendChild(row);
    }
  }

  private applyBarNudgeFromEvent(track: HTMLElement, basisIndex: number, e: PointerEvent): void {
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / Math.max(1, rect.width)));
    this.scene.nudgeBasisProbability(basisIndex, ratio);
  }

  private onWindowPointerMove = (e: PointerEvent): void => {
    if (this.draggingBasisIndex === null) return;
    const track = this.drawerBodyEl.querySelector<HTMLElement>('.hist-track');
    if (track) {
      this.applyBarNudgeFromEvent(track, this.draggingBasisIndex, e);
    }
  };

  private onWindowPointerUp = (): void => {
    this.draggingBasisIndex = null;
  };

  private renderCircuitTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';

    // 1. Qubit count selector (5..8)
    const secCount = document.createElement('section');
    secCount.className = 'section';
    secCount.innerHTML = `<div class="section-header"><h3 class="section-title">Register Size</h3><span class="mono-val">${snap.numQubits} Qubits (2^${snap.numQubits} states)</span></div>`;
    const countRow = document.createElement('div');
    countRow.className = 'row-gap';
    for (const n of [5, 6, 7, 8]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `qubit-btn${snap.numQubits === n ? ' active' : ''}`;
      btn.textContent = `${n}Q`;
      btn.addEventListener('click', () => this.scene.setNumQubits(n));
      countRow.appendChild(btn);
    }
    secCount.appendChild(countRow);

    // 2. Interactive Quantum Terminal & Q Command Log
    const secCmd = document.createElement('section');
    secCmd.className = 'section';
    secCmd.innerHTML = `<div class="section-header"><h3 class="section-title">Quantum Terminal &amp; Q Log</h3><span class="mono-val">${snap.commandLog.length} ops</span></div>`;

    const textarea = document.createElement('textarea');
    textarea.className = 'textarea';
    textarea.setAttribute('aria-label', 'Q Command Script / Terminal');
    textarea.placeholder = 'WILLOW | DWAVE | SEARCH <q> | ABSORB <url> | H q0; CNOT q0,q1';
    const joinedLog = snap.commandLog.join('; ');
    textarea.value = joinedLog;
    this.lastSyncedCommandLog = joinedLog;
    this.qCommandTextarea = textarea;

    const btnRow = document.createElement('div');
    btnRow.className = 'row-gap';
    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'btn btn-primary';
    runBtn.textContent = 'Run Terminal';
    runBtn.addEventListener('click', () => {
      const res = this.scene.runCommandScript(textarea.value);
      this.commandError = res.ok ? '' : res.error ?? 'Invalid command';
      if (res.output) this.terminalOutput = res.output;
      this.renderCircuitTab(this.scene.getSnapshot());
    });

    const willowBtn = document.createElement('button');
    willowBtn.type = 'button';
    willowBtn.className = 'btn';
    willowBtn.textContent = 'Willow 105Q';
    willowBtn.addEventListener('click', () => {
      textarea.value = 'WILLOW';
      const res = this.scene.runCommandScript('WILLOW');
      this.commandError = res.ok ? '' : res.error ?? '';
      if (res.output) this.terminalOutput = res.output;
      this.renderCircuitTab(this.scene.getSnapshot());
    });

    const dwaveBtn = document.createElement('button');
    dwaveBtn.type = 'button';
    dwaveBtn.className = 'btn';
    dwaveBtn.textContent = 'D-Wave Anneal';
    dwaveBtn.addEventListener('click', () => {
      textarea.value = 'DWAVE';
      const res = this.scene.runCommandScript('DWAVE');
      this.commandError = res.ok ? '' : res.error ?? '';
      if (res.output) this.terminalOutput = res.output;
      this.renderCircuitTab(this.scene.getSnapshot());
    });

    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'btn';
    searchBtn.textContent = 'Google Search';
    searchBtn.addEventListener('click', () => {
      const q = 'SEARCH surface code error correction';
      textarea.value = q;
      const res = this.scene.runCommandScript(q);
      this.commandError = res.ok ? '' : res.error ?? '';
      if (res.output) this.terminalOutput = res.output;
      this.renderCircuitTab(this.scene.getSnapshot());
    });

    const absorbBtn = document.createElement('button');
    absorbBtn.type = 'button';
    absorbBtn.textContent = 'Absorb Repo';
    absorbBtn.className = 'btn';
    absorbBtn.addEventListener('click', () => {
      const q = 'ABSORB github.com/quantum-ai/cirq';
      textarea.value = q;
      const res = this.scene.runCommandScript(q);
      this.commandError = res.ok ? '' : res.error ?? '';
      if (res.output) this.terminalOutput = res.output;
      this.renderCircuitTab(this.scene.getSnapshot());
    });

    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.textContent = 'Help';
    helpBtn.className = 'btn';
    helpBtn.addEventListener('click', () => {
      const q = 'HELP';
      textarea.value = q;
      const res = this.scene.runCommandScript(q);
      this.commandError = res.ok ? '' : res.error ?? '';
      if (res.output) this.terminalOutput = res.output;
      this.renderCircuitTab(this.scene.getSnapshot());
    });

    btnRow.append(runBtn, willowBtn, dwaveBtn, searchBtn, absorbBtn, helpBtn);
    secCmd.append(textarea, btnRow);

    const termConsole = document.createElement('div');
    termConsole.className = 'terminal-console';
    termConsole.textContent = this.terminalOutput;
    secCmd.appendChild(termConsole);

    if (this.commandError) {
      const errNote = document.createElement('p');
      errNote.className = 'threshold-banner locked';
      errNote.textContent = this.commandError;
      secCmd.appendChild(errNote);
    }

    // 3. Decoherence (T1/T2) Slider
    const secNoise = document.createElement('section');
    secNoise.className = 'section';
    const noiseHdr = document.createElement('div');
    noiseHdr.className = 'section-header';
    const noiseVal = document.createElement('span');
    noiseVal.className = 'mono-val';
    noiseVal.textContent = `${Math.round(snap.decoherence * 100)}%`;
    noiseHdr.innerHTML = `<h3 class="section-title">Decoherence (T1/T2 Noise)</h3>`;
    noiseHdr.appendChild(noiseVal);

    const noiseSlider = document.createElement('input');
    noiseSlider.type = 'range';
    noiseSlider.className = 'range-input';
    noiseSlider.min = '0';
    noiseSlider.max = '1';
    noiseSlider.step = '0.02';
    noiseSlider.value = String(snap.decoherence);
    noiseSlider.setAttribute('aria-label', 'Decoherence T1 T2 noise level');
    noiseSlider.addEventListener('input', () => {
      const v = Number(noiseSlider.value);
      noiseVal.textContent = `${Math.round(v * 100)}%`;
      this.scene.setDecoherence(v);
    });
    secNoise.append(noiseHdr, noiseSlider);

    // 4. Cross-Section View, Perspective Switcher & Live 1D Wave-Function Plot
    const secSlice = document.createElement('section');
    secSlice.className = 'section';
    const sliceHdr = document.createElement('div');
    sliceHdr.className = 'section-header';
    const sliceVal = document.createElement('span');
    sliceVal.className = 'mono-val';
    sliceVal.dataset.role = 'slice-val';
    sliceVal.textContent = `${snap.crossSectionOffset.toFixed(2)} m · Peak |Ψ|² ${snap.crossSectionPeak.toFixed(2)}`;
    sliceHdr.innerHTML = `<h3 class="section-title">Cross-Section View &amp; Perspective</h3>`;
    sliceHdr.appendChild(sliceVal);

    const perspGrid = document.createElement('div');
    perspGrid.className = 'toggle-grid';
    const perspDefs: Array<{ id: CameraPerspectiveId; label: string }> = [
      { id: 'perspective', label: '3D Perspective' },
      { id: 'cross_section', label: 'Cross-Section' },
      { id: 'top_down', label: 'Top-Down Plan' },
      { id: 'optical_bench', label: 'Optical Bench' },
      { id: 'interior', label: 'Interior God POV' },
      { id: 'alpha', label: 'Alpha Wireframe' },
      { id: 'radio_spectrum', label: 'Radio Spectrum' },
      { id: 'realistic', label: 'Realistic PBR' },
      { id: 'miniature', label: 'Miniature Universe' },
      { id: 'microscope', label: 'Microscope View' },
      { id: 'telescope', label: 'Telescope View' },
      { id: 'high_detail', label: 'High Detail' },
      { id: 'xray', label: 'X-Ray Cutaway' },
      { id: '4d', label: '4D Tesseract' },
      { id: '5d', label: '5D Spacetime' },
      { id: 'holographic_tilt', label: 'Holographic Tilt' },
      { id: 'magnetic', label: 'Magnetic Flux' },
      { id: 'gravity_blackhole', label: 'Black Hole Gravity' },
      { id: 'multiverse', label: 'Multiverse View' },
      { id: 'split_quad', label: 'Split Quad View' },
    ];
    for (const def of perspDefs) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = `btn${snap.cameraPerspective === def.id ? ' btn-active' : ''}`;
      pBtn.setAttribute('aria-pressed', String(snap.cameraPerspective === def.id));
      pBtn.textContent = def.label;
      pBtn.addEventListener('click', () => this.scene.setCameraPerspective(def.id));
      perspGrid.appendChild(pBtn);
    }

    const sliceSlider = document.createElement('input');
    sliceSlider.type = 'range';
    sliceSlider.className = 'range-input';
    sliceSlider.min = '-1.2';
    sliceSlider.max = '1.2';
    sliceSlider.step = '0.02';
    sliceSlider.value = String(snap.crossSectionOffset);
    sliceSlider.setAttribute('aria-label', 'Wave interference cross-section offset');
    sliceSlider.addEventListener('input', () => {
      const v = Number(sliceSlider.value);
      this.scene.setCrossSectionOffset(v);
      const curSnap = this.scene.getSnapshot();
      sliceVal.textContent = `${v.toFixed(2)} m · Peak |Ψ|² ${curSnap.crossSectionPeak.toFixed(2)}`;
      const wavePlot = this.drawerBodyEl.querySelector<SVGSVGElement>('[data-role="cross-1d-svg"]');
      if (wavePlot) this.updateCrossSectionSvg(wavePlot, curSnap);
    });

    const surfaceBtn = document.createElement('button');
    surfaceBtn.type = 'button';
    surfaceBtn.className = `btn${snap.surfacePlotEnabled ? ' btn-active' : ''}`;
    surfaceBtn.setAttribute('aria-pressed', String(snap.surfacePlotEnabled));
    surfaceBtn.textContent = snap.surfacePlotEnabled
      ? '2D Surface Heightfield: ON'
      : 'Show 2D Probability Surface';
    surfaceBtn.addEventListener('click', () =>
      this.scene.setSurfacePlotEnabled(!snap.surfacePlotEnabled)
    );

    const wave1DSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    wave1DSvg.setAttribute('viewBox', '0 0 320 92');
    wave1DSvg.setAttribute('class', 'loss-svg');
    wave1DSvg.style.height = '92px';
    wave1DSvg.dataset.role = 'cross-1d-svg';
    this.updateCrossSectionSvg(wave1DSvg, snap);

    secSlice.append(sliceHdr, perspGrid, sliceSlider, surfaceBtn, wave1DSvg);

    this.drawerBodyEl.append(secCount, secCmd, secNoise, secSlice);
  }

  private updateCircuitTabDynamicOnly(snap: UniverseSnapshot): void {
    const sliceVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="slice-val"]');
    if (sliceVal) {
      sliceVal.textContent = `${snap.crossSectionOffset.toFixed(2)} m · Peak |Ψ|² ${snap.crossSectionPeak.toFixed(2)}`;
    }
    const wavePlot = this.drawerBodyEl.querySelector<SVGSVGElement>('[data-role="cross-1d-svg"]');
    if (wavePlot) {
      this.updateCrossSectionSvg(wavePlot, snap);
    }
  }

  private updateCrossSectionSvg(svg: SVGSVGElement, snap: UniverseSnapshot): void {
    const basis = this.scene.simulator.getTopBasisStates(16);
    const t = xb.core.elapsedTime || 0;
    const samples = sampleCrossSection1D(basis, snap.crossSectionOffset, snap.freqMhz, t, 48, 1.25);

    let maxAmp = 0.25;
    for (const s of samples) {
      maxAmp = Math.max(maxAmp, Math.abs(s.psiRe), Math.abs(s.psiIm), s.density);
    }

    const rePts = samples
      .map((s, i) => {
        const x = 8 + (i / (samples.length - 1)) * 304;
        const y = 46 - (s.psiRe / maxAmp) * 34;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const imPts = samples
      .map((s, i) => {
        const x = 8 + (i / (samples.length - 1)) * 304;
        const y = 46 - (s.psiIm / maxAmp) * 34;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const densPts = samples
      .map((s, i) => {
        const x = 8 + (i / (samples.length - 1)) * 304;
        const y = 84 - Math.min(1, s.density / maxAmp) * 70;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    svg.innerHTML = `
      <line x1="8" x2="312" y1="46" y2="46" stroke="rgba(148,163,184,0.22)" stroke-width="1" />
      <polyline fill="none" stroke="rgba(16,185,129,0.55)" stroke-width="1.4" stroke-dasharray="3 2" points="${densPts}" />
      <polyline fill="none" stroke="#a855f7" stroke-width="1.6" points="${imPts}" />
      <polyline fill="none" stroke="#22d3ee" stroke-width="2.1" points="${rePts}" />
      <text x="10" y="14" fill="#9fb2d4" font-size="9" font-family="monospace">1D Cross-Section Ψ(x) [Re cyan · Im purple · |Ψ|² green]</text>
    `;
  }

  private renderTasksTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';

    const secSetup = document.createElement('section');
    secSetup.className = 'section';
    secSetup.innerHTML = `<div class="section-header"><h3 class="section-title">Quantum Tasks & ML</h3><span class="mono-val">${this.epochHistory.length} steps</span></div>`;

    const modeGroup = document.createElement('div');
    modeGroup.className = 'field-group';
    const modeLbl = document.createElement('label');
    modeLbl.className = 'field-label';
    modeLbl.textContent = 'Algorithm Mode';
    const modeSelect = document.createElement('select');
    modeSelect.className = 'select';
    modeSelect.innerHTML = `
      <option value="grover">1. Search / Choose (Grover's Algorithm)</option>
      <option value="qaoa">2. Optimization (QAOA MaxCut)</option>
      <option value="classifier">3. Classification (Variational Quantum Classifier)</option>
    `;
    modeSelect.value = this.taskMode;
    modeSelect.addEventListener('change', () => {
      this.stopAutoTask();
      this.taskMode = modeSelect.value as TaskMode;
      this.epochHistory = [];
      if (this.taskMode === 'grover') this.taskText = 'apple, banana, *cherry, date';
      else if (this.taskMode === 'qaoa') this.taskText = '3, 1, 4, 2';
      else this.taskText = 'class 1';
      this.renderTasksTab(this.scene.getSnapshot());
    });
    modeGroup.append(modeLbl, modeSelect);

    const taskGroup = document.createElement('div');
    taskGroup.className = 'field-group';
    const taskLbl = document.createElement('label');
    taskLbl.className = 'field-label';
    taskLbl.textContent =
      this.taskMode === 'grover'
        ? 'Task Options or Target Index (mark target with *)'
        : this.taskMode === 'qaoa'
          ? 'Graph Edge Weights (comma-separated)'
          : 'Target Class (0 or 1)';
    const taskInput = document.createElement('input');
    taskInput.type = 'text';
    taskInput.className = 'input';
    taskInput.value = this.taskText;
    taskInput.addEventListener('input', () => {
      this.taskText = taskInput.value;
    });
    taskGroup.append(taskLbl, taskInput);

    const featGroup = document.createElement('div');
    featGroup.className = 'field-group';
    const featLbl = document.createElement('label');
    featLbl.className = 'field-label';
    featLbl.textContent = 'Feature Vector → Rotation Angles (rad)';
    const featInput = document.createElement('input');
    featInput.type = 'text';
    featInput.className = 'input';
    featInput.value = this.featureText;
    featInput.addEventListener('input', () => {
      this.featureText = featInput.value;
    });
    featGroup.append(featLbl, featInput);

    const btnRow = document.createElement('div');
    btnRow.className = 'row-gap';

    const initBtn = document.createElement('button');
    initBtn.type = 'button';
    initBtn.className = 'btn';
    initBtn.textContent = 'Initialize';
    initBtn.addEventListener('click', () => this.initTaskCircuit(snap.numQubits));

    const stepBtn = document.createElement('button');
    stepBtn.type = 'button';
    stepBtn.className = 'btn btn-primary';
    stepBtn.textContent = 'Step Epoch';
    stepBtn.addEventListener('click', () => this.stepTaskEpoch(snap.numQubits));

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'btn btn-active';
    autoBtn.textContent = this.autoTimer !== null ? 'Stop Auto' : 'Train / Run Auto';
    autoBtn.addEventListener('click', () => {
      if (this.autoTimer !== null) {
        this.stopAutoTask();
        this.renderTasksTab(this.scene.getSnapshot());
      } else {
        this.runAutoTask(snap.numQubits);
      }
    });

    btnRow.append(initBtn, stepBtn, autoBtn);
    secSetup.append(modeGroup, taskGroup, featGroup, btnRow);

    // Live SVG Loss / Probability Curve
    const secChart = document.createElement('section');
    secChart.className = 'section';
    const chartTitle =
      this.taskMode === 'grover'
        ? 'Target Amplitude Probability'
        : this.taskMode === 'qaoa'
          ? 'Expected MaxCut Cost (-Loss)'
          : 'VQC Loss Convergence';
    secChart.innerHTML = `<div class="section-header"><h3 class="section-title">${chartTitle}</h3><span class="mono-val">${
      this.epochHistory.length > 0
        ? `${(this.epochHistory[this.epochHistory.length - 1].targetProbability * 100).toFixed(1)}%`
        : 'Ready'
    }</span></div>`;

    secChart.appendChild(this.buildLossSvg());

    const lastSummary =
      this.epochHistory.length > 0
        ? this.epochHistory[this.epochHistory.length - 1].summary
        : 'Click Initialize or Train / Run Auto to watch amplitudes evolve toward the answer.';
    const note = document.createElement('div');
    note.className = 'threshold-banner';
    note.textContent = lastSummary;
    secChart.appendChild(note);

    this.drawerBodyEl.append(secSetup, secChart);
  }

  private initTaskCircuit(numQubits: number): void {
    this.stopAutoTask();
    this.epochHistory = [];
    const sim = this.scene.simulator;

    if (this.taskMode === 'grover') {
      this.groverConfig = parseGroverTask(this.taskText, numQubits);
      this.groverIteration = 0;
      sim.reset();
      for (let q = 0; q < this.groverConfig.searchQubits; q++) {
        sim.applySingleGate(q, 'H');
      }
      const p = getPrefixProbability(
        sim,
        this.groverConfig.searchQubits,
        this.groverConfig.targetIndex
      );
      this.epochHistory.push({
        epoch: 0,
        lossOrCost: 1 - p,
        targetProbability: p,
        summary: `Grover Init (${this.groverConfig.targetLabel}): P=${(p * 100).toFixed(1)}% · Optimal=${this.groverConfig.optimalIterations} iters`,
        commands: [`H q0..q${this.groverConfig.searchQubits - 1}`],
      });
      this.scene.appendCommand(`RESET; H q0..q${this.groverConfig.searchQubits - 1}`);
    } else if (this.taskMode === 'qaoa') {
      this.qaoaConfig = parseQAOATask(this.taskText, numQubits);
      runQAOACircuit(sim, this.qaoaConfig, this.qaoaConfig.gamma, this.qaoaConfig.beta);
      const metrics = stepQAOAOptimization(sim, this.qaoaConfig, 0);
      this.epochHistory.push(metrics);
      this.scene.appendCommand(`RESET; H q0`);
    } else {
      this.classifierConfig = parseFeatures(this.featureText, this.taskText, numQubits);
      runClassifierCircuit(sim, this.classifierConfig.features, this.classifierConfig.weights);
      const { loss, probTarget } = computeClassifierLoss(sim, this.classifierConfig.targetClass);
      this.epochHistory.push({
        epoch: 0,
        lossOrCost: loss,
        targetProbability: probTarget,
        summary: `VQC Init: Loss=${loss.toFixed(4)} P(|${this.classifierConfig.targetClass}⟩)=${(
          probTarget * 100
        ).toFixed(1)}%`,
        commands: [`Ry(${this.classifierConfig.features[0].toFixed(2)}) q0`],
      });
      this.scene.appendCommand(`Ry(${this.classifierConfig.features[0].toFixed(2)}) q0`);
    }

    this.scene.syncVisualsFromSimulator();
    this.scene.notifyListeners(true);
  }

  private stepTaskEpoch(numQubits: number): void {
    const sim = this.scene.simulator;

    if (this.taskMode === 'grover') {
      if (!this.groverConfig || this.epochHistory.length === 0) {
        this.initTaskCircuit(numQubits);
        return;
      }
      this.groverIteration++;
      applyGroverOracle(sim, this.groverConfig.searchQubits, this.groverConfig.targetIndex);
      applyGroverDiffuser(sim, this.groverConfig.searchQubits);
      const p = getPrefixProbability(
        sim,
        this.groverConfig.searchQubits,
        this.groverConfig.targetIndex
      );
      const stepMetric: TaskEpochMetrics = {
        epoch: this.groverIteration,
        lossOrCost: 1 - p,
        targetProbability: p,
        summary: `Grover Iter ${this.groverIteration} (${this.groverConfig.targetLabel}): P=${(
          p * 100
        ).toFixed(1)}%`,
        commands: [`# Grover Oracle + Diffuser #${this.groverIteration}`],
      };
      this.epochHistory.push(stepMetric);
      this.scene.appendCommand(`H q0`);
    } else if (this.taskMode === 'qaoa') {
      if (!this.qaoaConfig || this.epochHistory.length === 0) {
        this.initTaskCircuit(numQubits);
      }
      const nextEpoch = this.epochHistory.length;
      const metric = stepQAOAOptimization(sim, this.qaoaConfig!, nextEpoch);
      this.epochHistory.push(metric);
      this.scene.appendCommand(`Rz(${this.qaoaConfig!.gamma.toFixed(2)}) q0`);
    } else {
      if (!this.classifierConfig || this.epochHistory.length === 0) {
        this.initTaskCircuit(numQubits);
      }
      const nextEpoch = this.epochHistory.length;
      const metric = trainClassifierEpoch(sim, this.classifierConfig!, nextEpoch);
      this.epochHistory.push(metric);
      this.scene.appendCommand(`Ry(${this.classifierConfig!.weights[0].toFixed(2)}) q0`);
    }

    this.scene.syncVisualsFromSimulator();
    this.scene.notifyListeners(true);
  }

  private runAutoTask(numQubits: number): void {
    this.initTaskCircuit(numQubits);
    const totalSteps =
      this.taskMode === 'grover'
        ? Math.max(1, this.groverConfig?.optimalIterations ?? 2)
        : 12;

    let count = 0;
    this.autoTimer = window.setInterval(() => {
      count++;
      this.stepTaskEpoch(numQubits);
      if (count >= totalSteps) {
        this.stopAutoTask();
        this.renderTasksTab(this.scene.getSnapshot());
      }
    }, 260);
  }

  private stopAutoTask(): void {
    if (this.autoTimer !== null) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  private buildLossSvg(): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 320 110');
    svg.setAttribute('class', 'loss-svg');

    // Gridlines
    for (const y of [20, 55, 90]) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '12');
      line.setAttribute('x2', '308');
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', 'rgba(148,163,184,0.16)');
      line.setAttribute('stroke-width', '1');
      svg.appendChild(line);
    }

    if (this.epochHistory.length >= 1) {
      const vals = this.epochHistory.map((e) =>
        this.taskMode === 'grover' ? e.targetProbability : e.lossOrCost
      );
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const span = Math.max(0.05, maxV - minV);

      const points = vals
        .map((v, idx) => {
          const x =
            vals.length === 1 ? 160 : 14 + (idx / (vals.length - 1)) * 292;
          const norm = (v - minV) / span;
          const y = 94 - norm * 76;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', this.taskMode === 'grover' ? '#10b981' : '#22d3ee');
      poly.setAttribute('stroke-width', '2.5');
      poly.setAttribute('points', points);
      svg.appendChild(poly);

      vals.forEach((v, idx) => {
        const x = vals.length === 1 ? 160 : 14 + (idx / (vals.length - 1)) * 292;
        const y = 94 - ((v - minV) / span) * 76;
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', x.toFixed(1));
        dot.setAttribute('cy', y.toFixed(1));
        dot.setAttribute('r', '3.5');
        dot.setAttribute('fill', '#e0f2fe');
        svg.appendChild(dot);
      });
    }

    return svg;
  }

  private renderQkdTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';
    const res = snap.qkdResult;

    // 1. Protocol Selection & 3D Channel Toggle
    const secProto = document.createElement('section');
    secProto.className = 'section';
    secProto.innerHTML = `<div class="section-header"><h3 class="section-title">Quantum Key Distribution (QKD)</h3><span class="mono-val">${res.protocol.family}</span></div>`;

    const actionGrid = document.createElement('div');
    actionGrid.className = 'toggle-grid';
    const channelBtn = document.createElement('button');
    channelBtn.type = 'button';
    channelBtn.className = `btn${snap.qkdChannelEnabled ? ' btn-active' : ''}`;
    channelBtn.setAttribute('aria-pressed', String(snap.qkdChannelEnabled));
    channelBtn.textContent = snap.qkdChannelEnabled ? '3D Fiber Channel: ON' : 'Show 3D Fiber Link';
    channelBtn.addEventListener('click', () =>
      this.scene.setQkdChannelEnabled(!snap.qkdChannelEnabled)
    );

    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'btn btn-primary';
    runBtn.textContent = 'Run QKD Exchange';
    runBtn.addEventListener('click', () => this.scene.runQkdRound());
    actionGrid.append(channelBtn, runBtn);

    const protoSelect = document.createElement('select');
    protoSelect.className = 'select';
    protoSelect.setAttribute('aria-label', 'QKD Protocol Family');
    protoSelect.innerHTML = (Object.keys(QKD_PROTOCOLS) as QKDProtocolId[])
      .map((id) => `<option value="${id}">${escapeHtml(QKD_PROTOCOLS[id].name)}</option>`)
      .join('');
    protoSelect.value = snap.qkdProtocol;
    protoSelect.addEventListener('change', () => {
      this.scene.setQkdProtocol(protoSelect.value as QKDProtocolId);
    });

    const protoNote = document.createElement('p');
    protoNote.className = 'muted-note';
    protoNote.textContent = res.protocol.summary;

    secProto.append(actionGrid, protoSelect, protoNote);

    // 2. Fiber Distance & Eavesdropper (Eve) Controls
    const secParams = document.createElement('section');
    secParams.className = 'section';
    secParams.innerHTML = `<div class="section-header"><h3 class="section-title">Channel &amp; Eve Eavesdropping</h3><span class="mono-val" data-role="qkd-loss">${(
      res.distanceKm * 0.2
    ).toFixed(1)} dB loss</span></div>`;

    const distLbl = document.createElement('div');
    distLbl.className = 'field-label';
    distLbl.innerHTML = `<span>Optical Fiber Distance</span><span class="mono-val">${snap.qkdDistanceKm} km</span>`;
    const distSlider = document.createElement('input');
    distSlider.type = 'range';
    distSlider.className = 'range-input';
    distSlider.min = '5';
    distSlider.max = '600';
    distSlider.step = '5';
    distSlider.value = String(snap.qkdDistanceKm);
    distSlider.setAttribute('aria-label', 'QKD optical fiber distance in km');
    distSlider.addEventListener('input', () => {
      const km = Number(distSlider.value);
      distLbl.querySelector('span:last-child')!.textContent = `${km} km`;
      this.scene.setQkdDistanceKm(km);
    });

    const atkSelect = document.createElement('select');
    atkSelect.className = 'select';
    atkSelect.setAttribute('aria-label', 'Eve Attack Strategy');
    atkSelect.innerHTML = `
      <option value="none">Attack: None (Natural Channel Loss)</option>
      <option value="intercept_resend">Attack: Intercept-Resend (+25% error)</option>
      <option value="pns">Attack: Photon-Number-Splitting (PNS)</option>
      <option value="detector_blinding">Attack: Detector Blinding Side-Channel</option>
    `;
    atkSelect.value = snap.qkdAttackMode;
    atkSelect.addEventListener('change', () => {
      this.scene.setQkdAttackMode(atkSelect.value as EveAttackMode);
    });

    const eveLbl = document.createElement('div');
    eveLbl.className = 'field-label';
    eveLbl.innerHTML = `<span>Eve Intercept Fraction</span><span class="mono-val">${Math.round(
      snap.qkdEveRate * 100
    )}%</span>`;
    const eveSlider = document.createElement('input');
    eveSlider.type = 'range';
    eveSlider.className = 'range-input';
    eveSlider.min = '0';
    eveSlider.max = '1';
    eveSlider.step = '0.05';
    eveSlider.value = String(snap.qkdEveRate);
    eveSlider.setAttribute('aria-label', 'Eve intercept fraction');
    eveSlider.addEventListener('input', () => {
      const r = Number(eveSlider.value);
      eveLbl.querySelector('span:last-child')!.textContent = `${Math.round(r * 100)}%`;
      this.scene.setQkdEveRate(r);
    });

    secParams.append(distLbl, distSlider, atkSelect, eveLbl, eveSlider);

    // 3. Telemetry Metrics & Rate-Distance PLOB Comparison
    const secTelemetry = document.createElement('section');
    secTelemetry.className = 'section';

    const statusClass = res.compromisedBySideChannel
      ? 'danger'
      : res.aborted
        ? 'locked'
        : 'secure';
    const statusBanner = document.createElement('div');
    statusBanner.className = `threshold-banner ${statusClass}`;
    statusBanner.dataset.role = 'qkd-status-banner';
    statusBanner.textContent = `${res.statusLabel}: ${res.statusDetail}`;

    const metricsGrid = document.createElement('div');
    metricsGrid.className = 'metrics-grid';
    metricsGrid.dataset.role = 'qkd-metrics';
    const qkdCells: Array<[string, string]> = [
      ['QBER / Bound', `${(res.qber * 100).toFixed(2)}% / ${(res.qberThreshold * 100).toFixed(1)}%`],
      ['CHSH Bell S', res.chshS !== null ? `${res.chshS.toFixed(3)} (>2.02)` : 'N/A (Phase/DV)'],
      ['Secure Key Rate', formatRate(res.secureRateBps)],
      ['PLOB Limit', `${formatRate(res.plobBoundBps)}${res.beatsPlob ? ' ★ BEAT' : ''}`],
    ];
    for (const [lbl, val] of qkdCells) {
      const c = document.createElement('div');
      c.className = 'metric-cell';
      c.innerHTML = `<span class="metric-label">${escapeHtml(lbl)}</span><span class="metric-value">${escapeHtml(val)}</span>`;
      metricsGrid.appendChild(c);
    }

    const rateSvg = this.buildQkdRateCurveSvg(snap.qkdProtocol, snap.qkdDistanceKm);
    rateSvg.dataset.role = 'qkd-rate-svg';
    secTelemetry.append(statusBanner, metricsGrid, rateSvg);

    // 4. Sample Sifted Pulses, OTP Key Usage & PQC Context
    const secOtp = document.createElement('section');
    secOtp.className = 'section';
    secOtp.innerHTML = `<div class="section-header"><h3 class="section-title">Sifted Key &amp; One-Time Pad (OTP)</h3><span class="mono-val" data-role="qkd-key-hex">${res.finalKeyHex.slice(0, 12)}</span></div>`;

    const pulseStrip = document.createElement('div');
    pulseStrip.className = 'pulse-strip';
    for (const p of res.pulses) {
      const chip = document.createElement('div');
      chip.className = `pulse-chip${p.eveTouched ? ' eve' : p.sifted ? ' sifted' : ''}`;
      chip.title = `Round ${p.round}: Alice ${p.aliceBit}(${p.aliceBasis}), Bob (${p.bobBasis})${p.eveTouched ? ' [Eve]' : ''}`;
      chip.innerHTML = `${p.aliceBasis}${p.bobBasis}<br>${p.sifted ? (p.error ? '!' : p.aliceBit) : '·'}`;
      pulseStrip.appendChild(chip);
    }

    const otpInput = document.createElement('input');
    otpInput.type = 'text';
    otpInput.className = 'input';
    otpInput.value = this.otpPlaintext;
    otpInput.setAttribute('aria-label', 'One-Time Pad plaintext input');

    const otpOut = document.createElement('div');
    otpOut.className = 'threshold-banner';
    otpOut.textContent = `OTP Cipher: ${encryptOtpDemo(this.otpPlaintext, res.finalKeyHex)}`;
    otpInput.addEventListener('input', () => {
      this.otpPlaintext = otpInput.value;
      otpOut.textContent = `OTP Cipher: ${encryptOtpDemo(this.otpPlaintext, res.finalKeyHex)}`;
    });

    const pqcNote = document.createElement('p');
    pqcNote.className = 'muted-note';
    pqcNote.textContent =
      'QKD requires an authenticated classical channel (e.g. NIST ML-DSA / PQC) and does not replace bulk encryption. NSA CNSA 2.0 & UK NCSC favor PQC software (ML-KEM) over QKD hardware for general enterprise networks.';

    secOtp.append(pulseStrip, otpInput, otpOut, pqcNote);

    this.drawerBodyEl.append(secProto, secParams, secTelemetry, secOtp);
  }

  private updateQkdTabDynamicOnly(snap: UniverseSnapshot): void {
    const res = snap.qkdResult;
    const lossEl = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="qkd-loss"]');
    if (lossEl) lossEl.textContent = `${(res.distanceKm * 0.2).toFixed(1)} dB loss`;

    const bannerEl = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="qkd-status-banner"]');
    if (bannerEl) {
      const statusClass = res.compromisedBySideChannel
        ? 'danger'
        : res.aborted
          ? 'locked'
          : 'secure';
      bannerEl.className = `threshold-banner ${statusClass}`;
      bannerEl.textContent = `${res.statusLabel}: ${res.statusDetail}`;
    }

    const metricsEl = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="qkd-metrics"]');
    if (metricsEl) {
      const qkdCells: Array<[string, string]> = [
        ['QBER / Bound', `${(res.qber * 100).toFixed(2)}% / ${(res.qberThreshold * 100).toFixed(1)}%`],
        ['CHSH Bell S', res.chshS !== null ? `${res.chshS.toFixed(3)} (>2.02)` : 'N/A (Phase/DV)'],
        ['Secure Key Rate', formatRate(res.secureRateBps)],
        ['PLOB Limit', `${formatRate(res.plobBoundBps)}${res.beatsPlob ? ' ★ BEAT' : ''}`],
      ];
      metricsEl.innerHTML = qkdCells
        .map(
          ([lbl, val]) =>
            `<div class="metric-cell"><span class="metric-label">${escapeHtml(lbl)}</span><span class="metric-value">${escapeHtml(val)}</span></div>`
        )
        .join('');
    }

    const oldSvg = this.drawerBodyEl.querySelector<SVGSVGElement>('[data-role="qkd-rate-svg"]');
    if (oldSvg && oldSvg.parentElement) {
      const newSvg = this.buildQkdRateCurveSvg(snap.qkdProtocol, snap.qkdDistanceKm);
      newSvg.dataset.role = 'qkd-rate-svg';
      oldSvg.parentElement.replaceChild(newSvg, oldSvg);
    }

    const keyHexEl = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="qkd-key-hex"]');
    if (keyHexEl) keyHexEl.textContent = res.finalKeyHex.slice(0, 12);
  }

  private buildQkdRateCurveSvg(protocol: QKDProtocolId, activeKm: number): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 320 96');
    svg.setAttribute('class', 'loss-svg');
    svg.style.height = '96px';

    const pts = buildRateDistanceCurve(protocol);
    const toY = (bps: number) => {
      const logR = bps <= 0 ? -4 : Math.max(-4, Math.min(9, Math.log10(bps)));
      return 84 - ((logR + 4) / 13) * 66;
    };
    const toX = (km: number) => 12 + (km / 500) * 296;

    const protoPoly = pts.map((p) => `${toX(p.distanceKm).toFixed(1)},${toY(p.protocolRateBps).toFixed(1)}`).join(' ');
    const plobPoly = pts.map((p) => `${toX(p.distanceKm).toFixed(1)},${toY(p.plobRateBps).toFixed(1)}`).join(' ');
    const markerX = toX(Math.min(500, activeKm));

    svg.innerHTML = `
      <line x1="12" x2="308" y1="50" y2="50" stroke="rgba(148,163,184,0.16)" stroke-width="1" />
      <polyline fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="4 3" points="${plobPoly}" />
      <polyline fill="none" stroke="#22d3ee" stroke-width="2.2" points="${protoPoly}" />
      <line x1="${markerX.toFixed(1)}" x2="${markerX.toFixed(1)}" y1="14" y2="86" stroke="#10b981" stroke-width="1.2" />
      <text x="12" y="13" fill="#9fb2d4" font-size="9" font-family="monospace">Rate (log bps) vs Distance · Cyan: ${QKD_PROTOCOLS[protocol].family} · Dashed: PLOB</text>
    `;
    return svg;
  }

  private renderHardwareTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';

    // 1. Genuine Quantum Source Switch
    const secRng = document.createElement('section');
    secRng.className = 'section';
    secRng.innerHTML = `<div class="section-header"><h3 class="section-title">Entropy Source</h3><span class="mono-val">${
      snap.quantumSourceEnabled ? 'Quantum-sourced measurement' : 'Simulated state evolution'
    }</span></div>`;

    const rngToggleBtn = document.createElement('button');
    rngToggleBtn.type = 'button';
    rngToggleBtn.className = `btn${snap.quantumSourceEnabled ? ' btn-active' : ''}`;
    rngToggleBtn.textContent = snap.quantumSourceEnabled
      ? 'Quantum Source: ON (ANU QRNG + CSPRNG fallback)'
      : 'Quantum Source: OFF (Local PRNG)';
    rngToggleBtn.addEventListener('click', () => {
      void this.scene.setQuantumSourceEnabled(!snap.quantumSourceEnabled);
    });

    const rngStatusNote = document.createElement('p');
    rngStatusNote.className = 'muted-note';
    rngStatusNote.textContent = `Provider status: ${snap.rngStatus}. Measurements are always labeled honestly as "Simulated state evolution" or "Quantum-sourced measurement".`;

    secRng.append(rngToggleBtn, rngStatusNote);

    // 2. IBM Quantum / Qiskit Runtime Empty Config Slot
    const secIbm = document.createElement('section');
    secIbm.className = 'section';
    secIbm.innerHTML = `<div class="section-header"><h3 class="section-title">IBM Quantum / Qiskit Runtime</h3><span class="mono-val">Hardware Slot</span></div>`;

    const keyGroup = document.createElement('div');
    keyGroup.className = 'field-group';
    const keyLbl = document.createElement('label');
    keyLbl.className = 'field-label';
    keyLbl.textContent = 'IBM Quantum API Key (empty config slot)';
    const keyInput = document.createElement('input');
    keyInput.type = 'password';
    keyInput.className = 'input';
    keyInput.placeholder = 'Paste IBM Quantum / Qiskit Runtime token...';
    keyInput.value = this.scene.rng.ibmConfig.apiKey;
    keyInput.addEventListener('input', () => {
      this.scene.rng.ibmConfig.apiKey = keyInput.value;
    });
    keyGroup.append(keyLbl, keyInput);

    const backendGroup = document.createElement('div');
    backendGroup.className = 'field-group';
    const backendLbl = document.createElement('label');
    backendLbl.className = 'field-label';
    backendLbl.textContent = 'Backend Name';
    const backendInput = document.createElement('input');
    backendInput.type = 'text';
    backendInput.className = 'input';
    backendInput.placeholder = 'e.g. ibm_brisbane';
    backendInput.value = this.scene.rng.ibmConfig.backend;
    backendInput.addEventListener('input', () => {
      this.scene.rng.ibmConfig.backend = backendInput.value;
    });
    backendGroup.append(backendLbl, backendInput);

    let qasmPreview = 'OPENQASM 3.0;\ninclude "stdgates.inc";';
    try {
      const cmds = parseQCommands(snap.commandLog.join('; '), snap.numQubits);
      qasmPreview = toOpenQASM3(cmds, snap.numQubits);
    } catch {
      // Keep fallback OpenQASM header
    }

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'btn btn-primary';
    submitBtn.textContent = 'Run Circuit on IBM Quantum';
    submitBtn.addEventListener('click', async () => {
      this.hardwareStatus = 'Submitting OpenQASM 3.0 circuit to Qiskit Runtime...';
      this.renderHardwareTab(this.scene.getSnapshot());
      const res = await this.scene.rng.submitToIBMQuantum(qasmPreview, 1024);
      this.hardwareStatus = res.message;
      this.hardwareCounts = res.counts ?? null;
      this.renderHardwareTab(this.scene.getSnapshot());
    });

    const statusBanner = document.createElement('div');
    statusBanner.className = 'threshold-banner';
    statusBanner.textContent = this.hardwareStatus;

    const qasmBox = document.createElement('textarea');
    qasmBox.className = 'textarea';
    qasmBox.readOnly = true;
    qasmBox.value = qasmPreview;
    qasmBox.setAttribute('aria-label', 'Generated OpenQASM 3.0 circuit');

    secIbm.append(keyGroup, backendGroup, submitBtn, statusBanner, qasmBox);

    if (this.hardwareCounts) {
      const countsHist = document.createElement('div');
      countsHist.className = 'hist-list';
      const totalShots = Math.max(
        1,
        Object.values(this.hardwareCounts).reduce((a, b) => a + b, 0)
      );
      for (const [bits, count] of Object.entries(this.hardwareCounts)) {
        const row = document.createElement('div');
        row.className = 'hist-row';
        const pct = (count / totalShots) * 100;
        row.innerHTML = `<span>|${escapeHtml(bits)}⟩</span><div class="hist-track"><div class="hist-fill" style="width:${pct.toFixed(
          1
        )}%"></div></div><span style="text-align:right">${count}</span>`;
        countsHist.appendChild(row);
      }
      secIbm.appendChild(countsHist);
    }

    this.drawerBodyEl.append(secRng, secIbm);
  }

  private updateLabTabDynamicOnly(snap: UniverseSnapshot): void {
    const vortexVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="vortex-digit"]');
    if (vortexVal) {
      vortexVal.textContent = `${snap.vortexMode === 'open' ? 'Open 124875' : 'Closed 142857'} · Node ${snap.activeVortexDigit}`;
    }
    const freqVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="freq-val"]');
    if (freqVal) {
      freqVal.textContent = `${snap.freqMhz.toFixed(0)} MHz`;
    }
    const resVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="res-val"]');
    if (resVal) {
      resVal.textContent = `${snap.resonanceZone.toFixed(2)} m`;
    }
    const audioVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="audio-val"]');
    if (audioVal) {
      audioVal.textContent = `${snap.audioEnabled ? 'ON' : 'OFF'} · ${snap.audibleHz.toFixed(0)} Hz`;
    }
  }

  private renderLabTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';

    // 1. 4D Overlays, Opposite Spin Dual Vectors & Interior God's-Eye POV
    const secView = document.createElement('section');
    secView.className = 'section';
    secView.innerHTML = `<div class="section-header"><h3 class="section-title">4D Overlay, Spin &amp; POV</h3><span class="mono-val">q${snap.selectedQubit}</span></div>`;

    const viewGrid = document.createElement('div');
    viewGrid.className = 'toggle-grid';
    const viewButtons: Array<{ label: string; active: boolean; onClick: () => void }> = [
      {
        label: snap.interiorPov ? 'Exit Interior View' : "God's-Eye Interior POV",
        active: snap.interiorPov,
        onClick: () => this.scene.setInteriorPov(!snap.interiorPov),
      },
      {
        label: '4D Tesseract Overlay',
        active: snap.tesseractEnabled,
        onClick: () => this.scene.setTesseractEnabled(!snap.tesseractEnabled),
      },
      {
        label: 'Dual Opposite-Spin Vectors',
        active: snap.dualVectorEnabled,
        onClick: () => this.scene.setDualVectorEnabled(!snap.dualVectorEnabled),
      },
      {
        label: 'Optical Bench Double-Slit',
        active: snap.doubleSlitEnabled,
        onClick: () => this.scene.setDoubleSlitEnabled(!snap.doubleSlitEnabled),
      },
      {
        label: 'Bloch Orbital Clouds',
        active: snap.orbitalCloudEnabled,
        onClick: () => this.scene.setOrbitalCloudEnabled(!snap.orbitalCloudEnabled),
      },
      {
        label: 'Reality Superposition',
        active: snap.realityInterferenceEnabled,
        onClick: () =>
          this.scene.setRealityInterferenceEnabled(!snap.realityInterferenceEnabled),
      },
    ];
    for (const def of viewButtons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn${def.active ? ' btn-active' : ''}`;
      btn.setAttribute('aria-pressed', String(def.active));
      btn.textContent = def.label;
      btn.addEventListener('click', def.onClick);
      viewGrid.appendChild(btn);
    }
    secView.appendChild(viewGrid);

    // 2. Self-Correcting Quantum Error Codes (QEC)
    const secQec = document.createElement('section');
    secQec.className = 'section';
    secQec.innerHTML = `<div class="section-header"><h3 class="section-title">Self-Correcting Error Codes</h3><span class="mono-val">${snap.qecCodeType === 'bitflip' ? '3Q Bit-Flip' : '3Q Phase-Flip'}</span></div>`;

    const qecSelect = document.createElement('select');
    qecSelect.className = 'select';
    qecSelect.setAttribute('aria-label', 'Quantum Error Correction Code');
    qecSelect.innerHTML = `
      <option value="bitflip">3-Qubit Bit-Flip Repetition Code (Z0Z1, Z1Z2)</option>
      <option value="phaseflip">3-Qubit Phase-Flip Code (X0X1, X1X2)</option>
    `;
    qecSelect.value = snap.qecCodeType;
    qecSelect.addEventListener('change', () => {
      this.scene.setQECCodeType(qecSelect.value as QECCodeType);
    });

    const qecRow = document.createElement('div');
    qecRow.className = 'row-gap';
    const encBtn = document.createElement('button');
    encBtn.type = 'button';
    encBtn.className = 'btn';
    encBtn.textContent = 'Encode q0..q2';
    encBtn.addEventListener('click', () => this.scene.encodeQEC());

    const errXBtn = document.createElement('button');
    errXBtn.type = 'button';
    errXBtn.className = 'btn btn-danger';
    errXBtn.textContent = `Inject ${snap.qecCodeType === 'bitflip' ? 'X' : 'Z'} q${Math.min(2, snap.selectedQubit)}`;
    errXBtn.addEventListener('click', () => {
      const target = Math.min(2, snap.selectedQubit);
      this.scene.injectQECNoiseError(target, snap.qecCodeType === 'bitflip' ? 'X' : 'Z');
    });

    const fixBtn = document.createElement('button');
    fixBtn.type = 'button';
    fixBtn.className = 'btn btn-primary';
    fixBtn.textContent = 'Self-Correct Syndrome';
    fixBtn.addEventListener('click', () => this.scene.selfCorrectQEC());

    qecRow.append(encBtn, errXBtn, fixBtn);

    const qecBanner = document.createElement('div');
    qecBanner.className = `threshold-banner${snap.qecReport && snap.qecReport.fidelityAfter > 0.99 ? ' locked' : ''}`;
    qecBanner.textContent = snap.qecReport
      ? snap.qecReport.summary
      : 'Encode q0..q2, inject an X or Z error, then run Self-Correct Syndrome to recover fidelity.';

    secQec.append(qecSelect, qecRow, qecBanner);

    // 3. 64-Tetrahedron Vortex Matrix (124875 / 142857) & Information Catalyst
    const secVortex = document.createElement('section');
    secVortex.className = 'section';
    const vortexHdr = document.createElement('div');
    vortexHdr.className = 'section-header';
    const vortexVal = document.createElement('span');
    vortexVal.className = 'mono-val';
    vortexVal.dataset.role = 'vortex-digit';
    vortexVal.textContent = `${snap.vortexMode === 'open' ? 'Open 124875' : 'Closed 142857'} · Node ${snap.activeVortexDigit}`;
    vortexHdr.innerHTML = `<h3 class="section-title">64-Tetrahedron Vortex</h3>`;
    vortexHdr.appendChild(vortexVal);

    const vortexBtnRow = document.createElement('div');
    vortexBtnRow.className = 'toggle-grid';

    const matrixBtn = document.createElement('button');
    matrixBtn.type = 'button';
    matrixBtn.className = `btn${snap.vortexMatrixEnabled ? ' btn-active' : ''}`;
    matrixBtn.textContent = '64-Tetra Matrix';
    matrixBtn.addEventListener('click', () =>
      this.scene.setVortexMatrixEnabled(!snap.vortexMatrixEnabled)
    );

    const catalystBtn = document.createElement('button');
    catalystBtn.type = 'button';
    catalystBtn.className = `btn${snap.catalystEnabled ? ' btn-active' : ''}`;
    catalystBtn.textContent = 'Info Catalyst Beam';
    catalystBtn.addEventListener('click', () => this.scene.setCatalystEnabled(!snap.catalystEnabled));

    const seqOpenBtn = document.createElement('button');
    seqOpenBtn.type = 'button';
    seqOpenBtn.className = `btn${snap.vortexMode === 'open' ? ' btn-active' : ''}`;
    seqOpenBtn.textContent = 'Open: 1-2-4-8-7-5';
    seqOpenBtn.addEventListener('click', () => this.scene.setVortexMode('open' as VortexSequenceMode));

    const seqClosedBtn = document.createElement('button');
    seqClosedBtn.type = 'button';
    seqClosedBtn.className = `btn${snap.vortexMode === 'closed' ? ' btn-active' : ''}`;
    seqClosedBtn.textContent = 'Closed: 1-4-2-8-5-7';
    seqClosedBtn.addEventListener('click', () => this.scene.setVortexMode('closed' as VortexSequenceMode));

    vortexBtnRow.append(matrixBtn, catalystBtn, seqOpenBtn, seqClosedBtn);

    const stepVortexRow = document.createElement('div');
    stepVortexRow.className = 'field-group';
    const speedLbl = document.createElement('div');
    speedLbl.className = 'field-label';
    speedLbl.innerHTML = `<span>Catalyst Tracer Pace (Visual c×)</span><span class="mono-val">${snap.catalystSpeed.toFixed(1)}×</span>`;
    const speedSlider = document.createElement('input');
    speedSlider.type = 'range';
    speedSlider.className = 'range-input';
    speedSlider.min = '0.5';
    speedSlider.max = '10';
    speedSlider.step = '0.5';
    speedSlider.value = String(snap.catalystSpeed);
    speedSlider.setAttribute('aria-label', 'Information Catalyst tracer speed');
    speedSlider.addEventListener('input', () => {
      const v = Number(speedSlider.value);
      speedLbl.querySelector('span:last-child')!.textContent = `${v.toFixed(1)}×`;
      this.scene.setCatalystSpeed(v);
    });
    const stepVBtn = document.createElement('button');
    stepVBtn.type = 'button';
    stepVBtn.className = 'btn';
    stepVBtn.textContent = 'Step Vortex Sequence';
    stepVBtn.addEventListener('click', () => this.scene.stepVortexSequence());
    stepVortexRow.append(speedLbl, speedSlider, stepVBtn);

    secVortex.append(vortexHdr, vortexBtnRow, stepVortexRow);

    // 4. Visual Test Sequences, MHz Bandwidth, Resonance Zone & UV Color Cancellation
    const secWave = document.createElement('section');
    secWave.className = 'section';
    secWave.innerHTML = `<div class="section-header"><h3 class="section-title">3D Wave, MHz &amp; UV Spectrum</h3><span class="mono-val">${snap.uvSpectrumEnabled ? 'UV Rainbow' : 'Classic'}</span></div>`;

    const presetSelect = document.createElement('select');
    presetSelect.className = 'select';
    presetSelect.setAttribute('aria-label', 'Visual Test Sequence Preset');
    presetSelect.innerHTML = `
      <option value="default">Preset: Default Quantum Field</option>
      <option value="double_slit">Preset 1: Coherent Double-Slit</option>
      <option value="uv_cancel">Preset 2: UV Rainbow Color Cancellation</option>
      <option value="vortex_124875">Preset 3: 64-Tetra Open Flux (124875)</option>
      <option value="vortex_142857">Preset 4: Closed Loop + Quasicrystal (142857)</option>
      <option value="resonance_jar">Preset 5: Resonance Star-in-a-Jar</option>
    `;
    presetSelect.value = snap.visualTestSequence;
    presetSelect.addEventListener('change', () => {
      this.scene.applyVisualTestSequence(presetSelect.value as VisualTestSequenceId);
    });

    const uvBtn = document.createElement('button');
    uvBtn.type = 'button';
    uvBtn.className = `btn${snap.uvSpectrumEnabled ? ' btn-active' : ''}`;
    uvBtn.textContent = 'UV Rainbow Color Cancellation';
    uvBtn.addEventListener('click', () => this.scene.setUvSpectrumEnabled(!snap.uvSpectrumEnabled));

    const freqLbl = document.createElement('div');
    freqLbl.className = 'field-label';
    freqLbl.innerHTML = `<span>Frequency Bandwidth (MHz)</span><span class="mono-val" data-role="freq-val">${snap.freqMhz.toFixed(0)} MHz</span>`;
    const freqSlider = document.createElement('input');
    freqSlider.type = 'range';
    freqSlider.className = 'range-input';
    freqSlider.min = '1';
    freqSlider.max = '1200';
    freqSlider.step = '5';
    freqSlider.value = String(snap.freqMhz);
    freqSlider.setAttribute('aria-label', 'Frequency bandwidth in MHz');
    freqSlider.addEventListener('input', () => {
      const v = Number(freqSlider.value);
      freqLbl.querySelector('span:last-child')!.textContent = `${v.toFixed(0)} MHz`;
      this.scene.setFreqMhz(v);
    });

    const resLbl = document.createElement('div');
    resLbl.className = 'field-label';
    resLbl.innerHTML = `<span>Resonance Zone Radius</span><span class="mono-val" data-role="res-val">${snap.resonanceZone.toFixed(2)} m</span>`;
    const resSlider = document.createElement('input');
    resSlider.type = 'range';
    resSlider.className = 'range-input';
    resSlider.min = '0.25';
    resSlider.max = '1.60';
    resSlider.step = '0.05';
    resSlider.value = String(snap.resonanceZone);
    resSlider.setAttribute('aria-label', 'Resonance zone radius');
    resSlider.addEventListener('input', () => {
      const v = Number(resSlider.value);
      resLbl.querySelector('span:last-child')!.textContent = `${v.toFixed(2)} m`;
      this.scene.setResonanceZone(v);
    });

    secWave.append(presetSelect, uvBtn, freqLbl, freqSlider, resLbl, resSlider);

    // 5. Light-Ray Pins, Quasicrystal Morph, Star in a Jar & Sound
    const secLab = document.createElement('section');
    secLab.className = 'section';
    const labHdr = document.createElement('div');
    labHdr.className = 'section-header';
    const audioVal = document.createElement('span');
    audioVal.className = 'mono-val';
    audioVal.dataset.role = 'audio-val';
    audioVal.textContent = `${snap.audioEnabled ? 'ON' : 'OFF'} · ${snap.audibleHz.toFixed(0)} Hz`;
    labHdr.innerHTML = `<h3 class="section-title">Pins, Quasicrystal &amp; Star in a Jar</h3>`;
    labHdr.appendChild(audioVal);

    const labGrid = document.createElement('div');
    labGrid.className = 'toggle-grid';

    const pinModeBtn = document.createElement('button');
    pinModeBtn.type = 'button';
    pinModeBtn.className = `btn${snap.pinPlacementMode ? ' btn-active' : ''}`;
    pinModeBtn.textContent = snap.pinPlacementMode
      ? `Click Wave to Pin (${snap.pinCount})`
      : `Place Light-Ray Pin (${snap.pinCount})`;
    pinModeBtn.addEventListener('click', () => this.scene.setPinPlacementMode(!snap.pinPlacementMode));

    const clearPinBtn = document.createElement('button');
    clearPinBtn.type = 'button';
    clearPinBtn.className = 'btn';
    clearPinBtn.textContent = 'Clear Ray Pins';
    clearPinBtn.addEventListener('click', () => this.scene.clearLightRayPins());

    const quasiBtn = document.createElement('button');
    quasiBtn.type = 'button';
    quasiBtn.className = `btn${snap.quasicrystalEnabled ? ' btn-active' : ''}`;
    quasiBtn.textContent = 'Quasicrystal Morph';
    quasiBtn.addEventListener('click', () =>
      this.scene.setQuasicrystalEnabled(!snap.quasicrystalEnabled)
    );

    const jarBtn = document.createElement('button');
    jarBtn.type = 'button';
    jarBtn.className = `btn${snap.starJarEnabled ? ' btn-active' : ''}`;
    jarBtn.textContent = 'Star in a Jar (Sonolum.)';
    jarBtn.addEventListener('click', () => this.scene.setStarJarEnabled(!snap.starJarEnabled));

    labGrid.append(pinModeBtn, clearPinBtn, quasiBtn, jarBtn);

    const soundBtn = document.createElement('button');
    soundBtn.type = 'button';
    soundBtn.className = `btn${snap.audioEnabled ? ' btn-active' : ''}`;
    soundBtn.textContent = snap.audioEnabled
      ? `Sound Pitch Synth: ON (${snap.audibleHz.toFixed(0)} Hz)`
      : 'Sound Pitch Synth: OFF';
    soundBtn.addEventListener('click', () => void this.scene.setAudioEnabled(!snap.audioEnabled));

    const volLbl = document.createElement('div');
    volLbl.className = 'field-label';
    volLbl.innerHTML = `<span>Harmonic Volume</span><span class="mono-val">${Math.round(snap.audioVolume * 100)}%</span>`;
    const volSlider = document.createElement('input');
    volSlider.type = 'range';
    volSlider.className = 'range-input';
    volSlider.min = '0';
    volSlider.max = '1';
    volSlider.step = '0.05';
    volSlider.value = String(snap.audioVolume);
    volSlider.setAttribute('aria-label', 'Sound synthesizer volume');
    volSlider.addEventListener('input', () => {
      const v = Number(volSlider.value);
      volLbl.querySelector('span:last-child')!.textContent = `${Math.round(v * 100)}%`;
      this.scene.setAudioVolume(v);
    });

    secLab.append(labHdr, labGrid, soundBtn, volLbl, volSlider);

    // 4. Interactive Environments & Presentation Mode
    const secEnv = document.createElement('section');
    secEnv.className = 'section';
    secEnv.innerHTML = `<div class="section-header"><h3 class="section-title">Environments &amp; Presentation Mode</h3><span class="mono-val">Sandbox</span></div>`;

    const envGrid = document.createElement('div');
    envGrid.className = 'toggle-grid';
    const envs = [
      { id: 'entanglement_lab', label: 'Entanglement Lab' },
      { id: 'tesseract_core', label: '4D Tesseract Core' },
      { id: 'singularity', label: 'Singularity Horizon' },
      { id: 'multiverse_grid', label: 'Multiverse Lattice' },
      { id: 'clean_canvas', label: 'Clean Canvas Sandbox' },
    ];
    for (const env of envs) {
      const eBtn = document.createElement('button');
      eBtn.type = 'button';
      eBtn.className = 'btn';
      eBtn.textContent = env.label;
      eBtn.addEventListener('click', () => this.scene.loadEnvironment(env.id as any));
      envGrid.appendChild(eBtn);
    }

    const presRow = document.createElement('div');
    presRow.className = 'row-gap';
    const startPresBtn = document.createElement('button');
    startPresBtn.type = 'button';
    startPresBtn.className = 'btn btn-primary';
    startPresBtn.textContent = 'Start Presentation Tour';
    startPresBtn.addEventListener('click', () => this.scene.startPresentationMode());

    const stopPresBtn = document.createElement('button');
    stopPresBtn.type = 'button';
    stopPresBtn.className = 'btn btn-danger';
    stopPresBtn.textContent = 'Stop Tour';
    stopPresBtn.addEventListener('click', () => this.scene.stopPresentationMode());
    presRow.append(startPresBtn, stopPresBtn);
    secEnv.append(envGrid, presRow);

    // 5. Clean Canvas & Custom Element Creator
    const secCustom = document.createElement('section');
    secCustom.className = 'section';
    secCustom.innerHTML = `<div class="section-header"><h3 class="section-title">Clean Canvas Element Creator</h3><span class="mono-val">Builder</span></div>`;

    const typeSelect = document.createElement('select');
    typeSelect.className = 'select';
    typeSelect.innerHTML = `
      <option value="qubit">Holographic Q-Bit Node</option>
      <option value="gravity_node">Gravitational Flux Node</option>
      <option value="blackhole">Micro Black Hole Singularity</option>
    `;

    const stateSelect = document.createElement('select');
    stateSelect.className = 'select';
    stateSelect.innerHTML = `
      <option value="in">In Reality (Stable)</option>
      <option value="out">Out of Reality (Phase Shifted)</option>
      <option value="superposition">Superposition State</option>
    `;

    const addElemBtn = document.createElement('button');
    addElemBtn.type = 'button';
    addElemBtn.className = 'btn btn-primary';
    addElemBtn.textContent = 'Spawn Custom Element to Canvas';
    addElemBtn.addEventListener('click', () => {
      this.scene.addCustomElement({
        type: typeSelect.value,
        density: 1.0,
        gravity: 0.8,
        realityState: stateSelect.value,
        rotationSpeed: 0.05,
      });
      this.renderLabTab(this.scene.getSnapshot());
    });

    secCustom.append(typeSelect, stateSelect, addElemBtn);

    this.drawerBodyEl.append(secView, secQec, secVortex, secWave, secLab, secEnv, secCustom);
  }

  private renderGuideModal(): void {
    this.modalBackdrop.hidden = !this.guideOpen;
    if (!this.guideOpen) {
      this.modalBackdrop.innerHTML = '';
      return;
    }

    this.modalBackdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="guide-title">
        <div class="section-header">
          <h2 id="guide-title">What am I looking at?</h2>
          <button type="button" class="btn" id="close-guide-btn">Close</button>
        </div>
        <p class="muted-note">
          Each glowing sphere is a <strong>Bloch sphere</strong> representing one qubit in a real 2ⁿ complex quantum statevector.
        </p>
        <ul class="guide-list">
          <li><strong>Opposite-Spin |0⟩ &amp; |1⟩ Poles:</strong> Counter-rotating spin rings mark +½ (North) and −½ (South). Toggle <em>Dual Opposite-Spin Vectors</em> or <em>God's-Eye Interior POV</em> in the <strong>Lab 4D</strong> tab to inspect from inside the sphere.</li>
          <li><strong>4D Tesseract, 64-Tetrahedron &amp; Quasicrystal:</strong> Geometric overlays visualize 4D hypercube rotations, <em>1-2-4-8-7-5</em> open vs <em>1-4-2-8-5-7</em> closed vortex paths, and pin-morphed quasicrystal lattices.</li>
          <li><strong>Double-Slit &amp; UV Rainbow Cancellation:</strong> Coherent apertures diffract waves across the interference field; π-out-of-phase overlap cancels complementary colors into dark nodal bands.</li>
          <li><strong>Self-Correcting Error Codes (QEC):</strong> Encode a 3-qubit bit-flip or phase-flip repetition block, inject an X or Z error, and run syndrome measurement to automatically restore state fidelity.</li>
          <li><strong>Cross-Section &amp; Perspective Views:</strong> Switch camera perspectives in the <strong>Circuit</strong> tab to slice through the live wave field with a 1D Ψ amplitude graph and 2D probability heightfield.</li>
          <li><strong>Quantum Cryptography (QKD):</strong> Test BB84, Decoy-State, E91, MDI, Twin-Field, CV-QKD, and DI-QKD over simulated telecom fiber against Intercept-Resend, PNS, and Detector-Blinding attacks alongside honest PQC context.</li>
          <li><strong>Star in a Jar &amp; Pitch Synth:</strong> Visualizes acoustic cavitation resonance synchronized to MHz bandwidth and Bloch elevation pitch.</li>
        </ul>
      </div>
    `;

    this.modalBackdrop
      .querySelector<HTMLButtonElement>('#close-guide-btn')
      ?.addEventListener('click', () => {
        this.guideOpen = false;
        this.renderGuideModal();
      });
  }

  public dispose(): void {
    this.tabResizeObserver?.disconnect();
    this.alphaPrime.dispose();
    this.researchWorkspace.dispose();
    this.alphaFold.dispose();
    this.advancedResearch.dispose();
    this.sequenceTimeLab.dispose();
    this.cryptoLab.dispose();
    this.postQuantumLab.dispose();
    this.willowLab.dispose();
    this.neuralSequenceLab.dispose();
    this.godEyeLab.dispose();
    this.liveQuantumLab.dispose();
    this.stopAutoTask();
    this.unsubscribe?.();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
  }

  private researchNotes: Array<{ type: 'note' | 'search' | 'repo' | 'test'; title: string; content: string; timestamp: string }> = [
    {
      type: 'note',
      title: 'Initial Research Context',
      content: 'Quantum Qubit Universe active with multi-qubit statevector simulator, QKD protocols, 4D overlays, and search memory tools.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ];
  private researchInputText = 'surface code error correction thresholds';

  private renderResearchTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';

    // 1. Research & Command Query Section
    const secQuery = document.createElement('section');
    secQuery.className = 'section';
    secQuery.innerHTML = `<div class="section-header"><h3 class="section-title">Research &amp; AI Memory Console</h3><span class="mono-val">${this.researchNotes.length} notes</span></div>`;

    const textarea = document.createElement('textarea');
    textarea.className = 'textarea';
    textarea.setAttribute('aria-label', 'Research prompt or repository URL');
    textarea.placeholder = 'Enter prompt, complex task description, Google search query, or GitHub repo URL...';
    textarea.value = this.researchInputText;
    textarea.addEventListener('input', () => {
      this.researchInputText = textarea.value;
    });

    const btnRow = document.createElement('div');
    btnRow.className = 'toggle-grid';

    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'btn btn-primary';
    searchBtn.textContent = 'Google Search & Synthesize';
    searchBtn.addEventListener('click', () => {
      const res = this.scene.runResearchQuery(this.researchInputText, 'search');
      this.researchNotes.unshift({
        type: 'search',
        title: res.title,
        content: res.content,
        timestamp: new Date().toLocaleTimeString(),
      });
      this.renderResearchTab(this.scene.getSnapshot());
    });

    const repoBtn = document.createElement('button');
    repoBtn.type = 'button';
    repoBtn.className = 'btn';
    repoBtn.textContent = 'Adapt Addon Repo';
    repoBtn.addEventListener('click', () => {
      const res = this.scene.runResearchQuery(this.researchInputText, 'repo');
      this.researchNotes.unshift({
        type: 'repo',
        title: res.title,
        content: res.content,
        timestamp: new Date().toLocaleTimeString(),
      });
      this.renderResearchTab(this.scene.getSnapshot());
    });

    const taskBtn = document.createElement('button');
    taskBtn.type = 'button';
    taskBtn.className = 'btn';
    taskBtn.textContent = 'Solve Complex Task';
    taskBtn.addEventListener('click', () => {
      const res = this.scene.runResearchQuery(this.researchInputText, 'task');
      this.researchNotes.unshift({
        type: 'test',
        title: res.title,
        content: res.content,
        timestamp: new Date().toLocaleTimeString(),
      });
      this.renderResearchTab(this.scene.getSnapshot());
    });

    const noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'btn';
    noteBtn.textContent = 'Save Context Note';
    noteBtn.addEventListener('click', () => {
      if (!this.researchInputText.trim()) return;
      this.researchNotes.unshift({
        type: 'note',
        title: 'User Context Note',
        content: this.researchInputText.trim(),
        timestamp: new Date().toLocaleTimeString(),
      });
      this.renderResearchTab(this.scene.getSnapshot());
    });

    btnRow.append(searchBtn, repoBtn, taskBtn, noteBtn);
    secQuery.append(textarea, btnRow);

    // 2. Memory & Timeline Log
    const secLog = document.createElement('section');
    secLog.className = 'section';
    const logHdr = document.createElement('div');
    logHdr.className = 'section-header';
    logHdr.innerHTML = `<h3 class="section-title">Research Memory &amp; Context Log</h3>`;
    const clearLogBtn = document.createElement('button');
    clearLogBtn.type = 'button';
    clearLogBtn.className = 'btn';
    clearLogBtn.textContent = 'Clear Memory';
    clearLogBtn.addEventListener('click', () => {
      this.researchNotes = [];
      this.renderResearchTab(this.scene.getSnapshot());
    });
    logHdr.appendChild(clearLogBtn);
    secLog.appendChild(logHdr);

    const logList = document.createElement('div');
    logList.className = 'stack-gap';
    for (const note of this.researchNotes) {
      const card = document.createElement('div');
      card.className = 'terminal-console';
      card.style.maxHeight = '180px';
      card.innerHTML = `<strong style="color:var(--text-primary)">[${note.type.toUpperCase()}] ${escapeHtml(note.title)}</strong> <span style="color:var(--text-muted); font-size:0.7rem;">(${note.timestamp})</span><br/>${escapeHtml(note.content)}`;
      logList.appendChild(card);
    }
    secLog.appendChild(logList);

    this.drawerBodyEl.append(secQuery, secLog);
  }

  private renderPlaybackTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';

    const steps = snap.recordingSteps;
    const currentIdx = Math.max(0, Math.min(snap.playbackIndex, steps.length - 1));
    const isPlaying = snap.isPlayingBack;

    // Header / Control bar
    const secControls = document.createElement('section');
    secControls.className = 'section';
    secControls.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Circuit Execution &amp; Playback</h3>
        <span class="mono-val" style="color: ${isPlaying ? 'var(--neon-green)' : 'var(--neon-cyan)'}">
          ${isPlaying ? '▶ PLAYING' : '⏸ PAUSED'} · Step ${steps.length > 0 ? currentIdx + 1 : 0}/${steps.length}
        </span>
      </div>
    `;

    // Scrubber slider
    const scrubberWrap = document.createElement('div');
    scrubberWrap.style.display = 'flex';
    scrubberWrap.style.flexDirection = 'column';
    scrubberWrap.style.gap = '6px';
    scrubberWrap.style.marginBottom = '12px';

    const scrubberHeader = document.createElement('div');
    scrubberHeader.style.display = 'flex';
    scrubberHeader.style.justifyContent = 'space-between';
    scrubberHeader.style.fontSize = '0.78rem';
    scrubberHeader.style.color = 'var(--text-muted)';
    scrubberHeader.innerHTML = `
      <span>Step: <strong style="color:var(--text-primary)">${steps.length > 0 ? currentIdx : 0}</strong> / ${Math.max(0, steps.length - 1)}</span>
      <span>State: <strong style="color:var(--neon-cyan)">${steps[currentIdx]?.command || 'Initial State'}</strong></span>
    `;

    const scrubber = document.createElement('input');
    scrubber.type = 'range';
    scrubber.min = '0';
    scrubber.max = String(Math.max(0, steps.length - 1));
    scrubber.value = String(currentIdx);
    scrubber.className = 'slider';
    scrubber.disabled = steps.length <= 1;
    scrubber.setAttribute('aria-label', 'Step-by-step circuit scrubber');
    scrubber.addEventListener('input', () => {
      const targetIdx = Number(scrubber.value);
      this.scene.stepTo(targetIdx);
    });

    scrubberWrap.append(scrubberHeader, scrubber);
    secControls.appendChild(scrubberWrap);

    // Playback Action Buttons
    const btnRow = document.createElement('div');
    btnRow.className = 'toggle-grid';

    const rewindBtn = document.createElement('button');
    rewindBtn.type = 'button';
    rewindBtn.className = 'btn';
    rewindBtn.innerHTML = '⏮ Rewind';
    rewindBtn.title = 'Rewind circuit to initial state |00...0⟩';
    rewindBtn.disabled = steps.length <= 1 || currentIdx === 0;
    rewindBtn.addEventListener('click', () => this.scene.rewindCircuit());

    const stepBackBtn = document.createElement('button');
    stepBackBtn.type = 'button';
    stepBackBtn.className = 'btn';
    stepBackBtn.innerHTML = '◀ Step';
    stepBackBtn.title = 'Step backward 1 operation';
    stepBackBtn.disabled = steps.length <= 1 || currentIdx <= 0;
    stepBackBtn.addEventListener('click', () => this.scene.stepBackward());

    const playPauseBtn = document.createElement('button');
    playPauseBtn.type = 'button';
    playPauseBtn.className = `btn ${isPlaying ? 'btn-active' : 'btn-primary'}`;
    playPauseBtn.innerHTML = isPlaying ? '⏸ Pause' : '▶ Play';
    playPauseBtn.title = isPlaying ? 'Pause circuit playback' : 'Play circuit sequence step-by-step';
    playPauseBtn.disabled = steps.length <= 1;
    playPauseBtn.addEventListener('click', () => {
      if (isPlaying) {
        this.scene.pauseCircuit();
      } else {
        this.scene.playCircuit();
      }
    });

    const stepFwdBtn = document.createElement('button');
    stepFwdBtn.type = 'button';
    stepFwdBtn.className = 'btn';
    stepFwdBtn.innerHTML = 'Step ▶';
    stepFwdBtn.title = 'Step forward 1 operation';
    stepFwdBtn.disabled = steps.length <= 1 || currentIdx >= steps.length - 1;
    stepFwdBtn.addEventListener('click', () => this.scene.stepForward());

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn';
    resetBtn.innerHTML = '↺ Clear All';
    resetBtn.title = 'Reset quantum register and clear recording';
    resetBtn.addEventListener('click', () => this.scene.resetRegister());

    btnRow.append(rewindBtn, stepBackBtn, playPauseBtn, stepFwdBtn, resetBtn);
    secControls.appendChild(btnRow);

    // Operations Timeline List
    const secList = document.createElement('section');
    secList.className = 'section';
    secList.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Recorded Operations Log</h3>
        <span class="mono-val">${steps.length} checkpoints</span>
      </div>
    `;

    if (steps.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'terminal-console';
      emptyMsg.textContent = 'No quantum operations recorded yet. Apply gates in the dock or run circuit commands to build a recording timeline.';
      secList.appendChild(emptyMsg);
    } else {
      const listWrap = document.createElement('div');
      listWrap.className = 'stack-gap';
      listWrap.style.maxHeight = '320px';
      listWrap.style.overflowY = 'auto';

      steps.forEach((st, idx) => {
        const isCurrent = idx === currentIdx;
        const row = document.createElement('div');
        row.className = `metric-cell`;
        row.style.cursor = 'pointer';
        row.style.display = 'flex';
        row.style.justifyContent = 'space-between';
        row.style.alignItems = 'center';
        row.style.padding = '8px 12px';
        row.style.borderRadius = '8px';
        row.style.border = isCurrent ? '1px solid var(--neon-cyan)' : '1px solid rgba(255,255,255,0.06)';
        row.style.background = isCurrent ? 'rgba(0, 240, 255, 0.12)' : 'rgba(255, 255, 255, 0.02)';
        row.title = `Click to jump to Step #${idx}: ${st.command}`;

        row.innerHTML = `
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-family:monospace; font-size:0.75rem; color:${isCurrent ? 'var(--neon-cyan)' : 'var(--text-muted)'}; min-width:26px;">
              #${idx}
            </span>
            <strong style="color:${isCurrent ? 'var(--text-primary)' : 'var(--text-muted)'}; font-family:monospace;">
              ${escapeHtml(st.command)}
            </strong>
          </div>
          <div style="display:flex; gap:12px; font-size:0.72rem; color:var(--text-muted);">
            <span>γ: <strong style="color:var(--text-primary)">${st.purity.toFixed(3)}</strong></span>
            <span>S: <strong style="color:var(--text-primary)">${st.entropy.toFixed(3)}</strong></span>
          </div>
        `;

        row.addEventListener('click', () => {
          this.scene.stepTo(idx);
        });
        listWrap.appendChild(row);
      });

      secList.appendChild(listWrap);
    }

    this.drawerBodyEl.append(secControls, secList);
  }

  private renderPurityTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';
    const qState = this.scene.simulator.getReducedState(snap.selectedQubit);
    const vectorLen = qState.length;
    const isPure = snap.statePurity >= 0.98 && snap.decoherence < 0.05;

    // 1. Purity & Entropy Metrics Overview
    const secMetrics = document.createElement('section');
    secMetrics.className = 'section';
    secMetrics.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Quantum State Purity &amp; Decoherence</h3>
        <span class="mono-val" data-role="status-tag" style="color:${isPure ? 'var(--neon-green)' : 'var(--neon-orange)'}">
          ${isPure ? 'Pure State (Tr(ρ²)=1)' : 'Mixed State (Noise Active)'}
        </span>
      </div>
      <div class="metric-grid">
        <div class="metric-cell">
          <span class="metric-label">System Purity γ</span>
          <span class="metric-value" data-role="metric-purity" style="color:var(--neon-cyan);">${snap.statePurity.toFixed(3)}</span>
        </div>
        <div class="metric-cell">
          <span class="metric-label">Von Neumann S(ρ)</span>
          <span class="metric-value" data-role="metric-entropy" style="color:var(--neon-magenta);">${snap.stateEntropy.toFixed(3)}</span>
        </div>
        <div class="metric-cell">
          <span class="metric-label">Mixedness (1 - γ)</span>
          <span class="metric-value" data-role="metric-mixedness">${(1 - snap.statePurity).toFixed(3)}</span>
        </div>
        <div class="metric-cell">
          <span class="metric-label">q${snap.selectedQubit} Bloch |r|</span>
          <span class="metric-value" data-role="metric-vector-len" style="color:${vectorLen > 0.95 ? 'var(--neon-green)' : 'var(--neon-orange)'};">${vectorLen.toFixed(3)}</span>
        </div>
      </div>
    `;

    // 2. Real-Time Entropy Tracking Graph (SVG)
    const secGraph = document.createElement('section');
    secGraph.className = 'section';
    secGraph.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Real-Time Entropy History S(t)</h3>
        <span class="mono-val" data-role="live-entropy-val">S = ${snap.stateEntropy.toFixed(3)} bits</span>
      </div>
      <div class="terminal-console" style="padding: 10px; background: rgba(5, 10, 25, 0.85); border-radius: 8px;">
        <svg data-role="entropy-svg" viewBox="0 0 340 120" style="width: 100%; height: 120px; overflow: visible;">
          <defs>
            <linearGradient id="entropyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#00f0ff" stop-opacity="0.45"/>
              <stop offset="100%" stop-color="#00f0ff" stop-opacity="0.0"/>
            </linearGradient>
            <linearGradient id="purityGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ff00aa" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#ff00aa" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          <g class="grid-lines" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3,3">
            <line x1="30" y1="15" x2="330" y2="15" />
            <line x1="30" y1="55" x2="330" y2="55" />
            <line x1="30" y1="95" x2="330" y2="95" />
          </g>
          <text x="25" y="18" fill="var(--text-muted)" font-size="9" text-anchor="end">S_max</text>
          <text x="25" y="58" fill="var(--text-muted)" font-size="9" text-anchor="end">S/2</text>
          <text x="25" y="98" fill="var(--text-muted)" font-size="9" text-anchor="end">0.0</text>
          <path class="entropy-area" fill="url(#entropyGrad)" d="" />
          <path class="entropy-path" fill="none" stroke="#00f0ff" stroke-width="2.2" stroke-linecap="round" d="" />
          <circle class="entropy-dot" cx="0" cy="0" r="4" fill="#00f0ff" stroke="#ffffff" stroke-width="1.5" />
        </svg>
        <div style="display:flex; justify-content:space-between; margin-top:6px; font-size:0.7rem; color:var(--text-muted);">
          <span>Past Time (seconds)</span>
          <span style="color:var(--neon-cyan)">● Entropy S(ρ)</span>
          <span>Current (t=0)</span>
        </div>
      </div>
    `;

    const svg = secGraph.querySelector<SVGSVGElement>('[data-role="entropy-svg"]');
    if (svg) {
      this.updateEntropySvg(svg, snap);
    }

    // 3. Decoherence Noise Slider & Controls
    const secNoise = document.createElement('section');
    secNoise.className = 'section';
    secNoise.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Decoherence Noise Parameters (T1 / T2)</h3>
        <span class="mono-val" data-role="metric-decoherence">${Math.round(snap.decoherence * 100)}% Noise</span>
      </div>
      <p style="font-size:0.78rem; color:var(--text-muted); margin-bottom:8px;">
        Adjust noise level to simulate environmental thermal bath coupling. Watch the Bloch sphere state vectors shrink towards the interior (0,0,0) as phase coherence dissipates!
      </p>
    `;

    const sliderWrap = document.createElement('div');
    sliderWrap.style.display = 'flex';
    sliderWrap.style.flexDirection = 'column';
    sliderWrap.style.gap = '8px';

    const noiseSlider = document.createElement('input');
    noiseSlider.type = 'range';
    noiseSlider.min = '0';
    noiseSlider.max = '1';
    noiseSlider.step = '0.01';
    noiseSlider.value = String(snap.decoherence);
    noiseSlider.className = 'slider';
    noiseSlider.setAttribute('aria-label', 'Decoherence Noise Level');
    noiseSlider.addEventListener('input', () => {
      const val = Number(noiseSlider.value);
      this.scene.setDecoherence(val);
    });

    const presetRow = document.createElement('div');
    presetRow.className = 'toggle-grid';

    const presets: Array<{ label: string; val: number }> = [
      { label: 'Pure (0%)', val: 0.0 },
      { label: 'Mild (20%)', val: 0.2 },
      { label: 'Medium (50%)', val: 0.5 },
      { label: 'High (80%)', val: 0.8 },
      { label: 'Max (98%)', val: 0.98 },
    ];

    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = p.label;
      b.addEventListener('click', () => {
        noiseSlider.value = String(p.val);
        this.scene.setDecoherence(p.val);
      });
      presetRow.appendChild(b);
    }

    sliderWrap.append(noiseSlider, presetRow);
    secNoise.appendChild(sliderWrap);

    // 4. Quantum Information Theory Card
    const secTheory = document.createElement('section');
    secTheory.className = 'section';
    secTheory.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Bloch Vector Shrinkage &amp; Density Matrix</h3>
      </div>
      <div class="terminal-console" style="font-size:0.75rem; line-height:1.45; color:var(--text-muted);">
        <strong style="color:var(--neon-cyan)">• Pure States:</strong> |ψ⟩ corresponds to Bloch vector length |r| = 1 on the outer sphere surface. Tr(ρ²) = 1, S(ρ) = 0.<br/>
        <strong style="color:var(--neon-orange)">• Mixed States:</strong> Environmental decoherence and entanglement contract the vector into the sphere interior: |r| &lt; 1. Tr(ρ²) &lt; 1.<br/>
        <strong style="color:var(--neon-magenta)">• Maximal Entropy:</strong> At |r| = 0, the state is completely mixed (I/2), representing complete loss of quantum information.
      </div>
    `;

    this.drawerBodyEl.append(secMetrics, secGraph, secNoise, secTheory);
  }

  private updateEntropySvg(svg: SVGSVGElement, snap: UniverseSnapshot): void {
    const history = snap.entropyHistory;
    if (!history || history.length === 0) return;

    const width = 340;
    const height = 120;
    const padX = 35;
    const padY = 20;
    const plotW = width - padX - 15;
    const plotH = height - 2 * padY;

    // Max entropy for N qubits is N * ln(2) / ln(2) = N bits
    const maxEntropy = Math.max(1.0, snap.numQubits);

    let pathD = '';
    let areaD = '';

    const pts: Array<{ x: number; y: number }> = [];
    const count = history.length;

    for (let i = 0; i < count; i++) {
      const pt = history[i];
      const x = padX + (count > 1 ? (i / (count - 1)) * plotW : plotW);
      const clampedEntropy = Math.max(0, Math.min(maxEntropy, pt.entropy));
      const y = height - padY - (clampedEntropy / maxEntropy) * plotH;
      pts.push({ x, y });
    }

    if (pts.length > 0) {
      pathD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        pathD += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
      }
      areaD = `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

      const pathEl = svg.querySelector<SVGPathElement>('.entropy-path');
      const areaEl = svg.querySelector<SVGPathElement>('.entropy-area');
      const dotEl = svg.querySelector<SVGCircleElement>('.entropy-dot');

      if (pathEl) pathEl.setAttribute('d', pathD);
      if (areaEl) areaEl.setAttribute('d', areaD);
      if (dotEl && pts.length > 0) {
        const last = pts[pts.length - 1];
        dotEl.setAttribute('cx', String(last.x.toFixed(1)));
        dotEl.setAttribute('cy', String(last.y.toFixed(1)));
      }
    }
  }

  private updatePurityTabDynamicOnly(snap: UniverseSnapshot): void {
    const qState = this.scene.simulator.getReducedState(snap.selectedQubit);
    const vectorLen = qState.length;
    const isPure = snap.statePurity >= 0.98 && snap.decoherence < 0.05;

    const statusTag = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="status-tag"]');
    if (statusTag) {
      statusTag.textContent = isPure ? 'Pure State (Tr(ρ²)=1)' : 'Mixed State (Noise Active)';
      statusTag.style.color = isPure ? 'var(--neon-green)' : 'var(--neon-orange)';
    }

    const purityVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="metric-purity"]');
    if (purityVal) purityVal.textContent = snap.statePurity.toFixed(3);

    const entropyVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="metric-entropy"]');
    if (entropyVal) entropyVal.textContent = snap.stateEntropy.toFixed(3);

    const liveEntropyVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="live-entropy-val"]');
    if (liveEntropyVal) liveEntropyVal.textContent = `S = ${snap.stateEntropy.toFixed(3)} bits`;

    const mixedVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="metric-mixedness"]');
    if (mixedVal) mixedVal.textContent = (1 - snap.statePurity).toFixed(3);

    const vecLenVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="metric-vector-len"]');
    if (vecLenVal) {
      vecLenVal.textContent = vectorLen.toFixed(3);
      vecLenVal.style.color = vectorLen > 0.95 ? 'var(--neon-green)' : 'var(--neon-orange)';
    }

    const decoVal = this.drawerBodyEl.querySelector<HTMLElement>('[data-role="metric-decoherence"]');
    if (decoVal) decoVal.textContent = `${Math.round(snap.decoherence * 100)}% Noise`;

    const svg = this.drawerBodyEl.querySelector<SVGSVGElement>('[data-role="entropy-svg"]');
    if (svg) this.updateEntropySvg(svg, snap);
  }

  private renderCryptoTab(snap: UniverseSnapshot): void {
    this.drawerBodyEl.innerHTML = '';
    const res = snap.cryptoResult;

    // 1. User Text Box & Calculation Controls Section
    const secInput = document.createElement('section');
    secInput.className = 'section';
    secInput.innerHTML = `
      <div class="section-header">
        <h3 class="section-title">Cryptanalysis &amp; Quantum Interference Sequence (x100)</h3>
        <span class="mono-val" style="color:var(--neon-cyan)">100 Parallel Branches</span>
      </div>
      <p style="font-size:0.78rem; color:var(--text-muted); margin-bottom:8px;">
        Enter any cryptographic key, modulus, hash, or public cipher text below. The quantum engine synthesizes 100 parallel phase-interference trial branches to demonstrate exponential Shor/Grover speedup.
      </p>
    `;

    const textarea = document.createElement('textarea');
    textarea.className = 'textarea';
    textarea.setAttribute('aria-label', 'Cryptographic sequence or public target key');
    textarea.placeholder = 'Enter target cipher, RSA-2048 modulus, ECC public key, or QKD bitstream...';
    textarea.value = this.cryptoInputText;
    textarea.rows = 3;
    textarea.addEventListener('input', () => {
      this.cryptoInputText = textarea.value;
    });

    // Preset attack targets
    const presetLabel = document.createElement('div');
    presetLabel.style.fontSize = '0.72rem';
    presetLabel.style.color = 'var(--text-muted)';
    presetLabel.style.margin = '6px 0 4px 0';
    presetLabel.textContent = 'Attack Target Presets:';

    const presetGrid = document.createElement('div');
    presetGrid.className = 'toggle-grid';

    const presets: Array<{ label: string; text: string }> = [
      { label: 'RSA-2048 Modulus', text: 'RSA-2048 N=0xC781FE9012A349F8... [Shor Order Finding]' },
      { label: 'ECC-256 secp256k1', text: 'ECC-256 Public Q=0x0479BE667EF9DC... [Discrete Log]' },
      { label: 'AES-128 Key Space', text: 'AES-128 Cipher 0xA4F91B2C... [Grover Amplitude Amplification]' },
      { label: 'BB84 QKD Intercept', text: 'BB84 Stream Eve-in-the-Middle Attack [Photon Splitting]' },
    ];

    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = p.label;
      b.addEventListener('click', () => {
        this.cryptoInputText = p.text;
        textarea.value = p.text;
      });
      presetGrid.appendChild(b);
    }

    // State Influence Slider
    const influenceWrap = document.createElement('div');
    influenceWrap.style.display = 'flex';
    influenceWrap.style.flexDirection = 'column';
    influenceWrap.style.gap = '6px';
    influenceWrap.style.marginTop = '10px';

    const influenceHdr = document.createElement('div');
    influenceHdr.style.display = 'flex';
    influenceHdr.style.justifyContent = 'space-between';
    influenceHdr.style.fontSize = '0.78rem';
    influenceHdr.style.color = 'var(--text-muted)';
    influenceHdr.innerHTML = `
      <span>Quantum Influence Bias: <strong style="color:var(--neon-green)">${Math.round(this.cryptoInfluenceStrength * 100)}%</strong></span>
      <span>Amplitude Overdrive</span>
    `;

    const influenceSlider = document.createElement('input');
    influenceSlider.type = 'range';
    influenceSlider.min = '0';
    influenceSlider.max = '1';
    influenceSlider.step = '0.05';
    influenceSlider.value = String(this.cryptoInfluenceStrength);
    influenceSlider.className = 'slider';
    influenceSlider.setAttribute('aria-label', 'Quantum Influence Strength');
    influenceSlider.addEventListener('input', () => {
      this.cryptoInfluenceStrength = Number(influenceSlider.value);
      influenceHdr.innerHTML = `
        <span>Quantum Influence Bias: <strong style="color:var(--neon-green)">${Math.round(this.cryptoInfluenceStrength * 100)}%</strong></span>
        <span>Amplitude Overdrive</span>
      `;
    });

    influenceWrap.append(influenceHdr, influenceSlider);

    // Run action buttons
    const actRow = document.createElement('div');
    actRow.className = 'toggle-grid';
    actRow.style.marginTop = '10px';

    const crackBtn = document.createElement('button');
    crackBtn.type = 'button';
    crackBtn.className = 'btn btn-primary';
    crackBtn.innerHTML = '⚡ Run Cryptanalysis x100';
    crackBtn.title = 'Execute 100-branch parallel quantum statevector interference search';
    crackBtn.addEventListener('click', () => {
      this.scene.runCryptoCrackSequence(this.cryptoInputText, this.cryptoInfluenceStrength);
    });

    const nudgeBtn = document.createElement('button');
    nudgeBtn.type = 'button';
    nudgeBtn.className = 'btn';
    nudgeBtn.innerHTML = 'Phase Bias (+20%)';
    nudgeBtn.title = 'Nudge quantum state vector phase towards cracked resonance';
    nudgeBtn.addEventListener('click', () => {
      this.scene.influenceCryptoState(0.2);
    });

    actRow.append(crackBtn, nudgeBtn);
    secInput.append(textarea, presetLabel, presetGrid, influenceWrap, actRow);

    // 2. Results Dashboard
    const secResult = document.createElement('section');
    secResult.className = 'section';

    if (!res) {
      secResult.innerHTML = `
        <div class="section-header">
          <h3 class="section-title">Cryptanalysis Dashboard</h3>
          <span class="mono-val">Idle</span>
        </div>
        <div class="terminal-console">
          Click "Run Cryptanalysis x100" above to trigger parallel wave interference across 100 quantum trial branches.
        </div>
      `;
    } else {
      secResult.innerHTML = `
        <div class="section-header">
          <h3 class="section-title">Quantum Cryptanalysis Results</h3>
          <span class="mono-val" style="color:var(--neon-green)">SUCCESS (${(res.probabilitySuccess * 100).toFixed(1)}%)</span>
        </div>
        <div class="metric-grid">
          <div class="metric-cell">
            <span class="metric-label">Target Protocol</span>
            <span class="metric-value" style="color:var(--neon-cyan)">${res.algorithm}-${res.keyLengthBits}</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Advantage Factor</span>
            <span class="metric-value" style="color:var(--neon-green)">${res.quantumAdvantageFactor}</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Quantum Speedup</span>
            <span class="metric-value" style="color:var(--neon-magenta)">${res.quantumSpeedup}</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Entropy Reduction</span>
            <span class="metric-value">-${res.entropyReductionBits.toFixed(1)} bits</span>
          </div>
        </div>
        <div class="terminal-console" style="margin-top:10px; font-size:0.75rem;">
          <strong style="color:var(--neon-green)">Cracked Key Sequence:</strong><br/>
          <span style="font-family:monospace; color:var(--text-primary); word-break:break-all;">${escapeHtml(res.crackedSequence)}</span><br/><br/>
          <span style="color:var(--text-muted)">Iterations: <strong>${res.iterationsRun}</strong> · Amplitude Boost: <strong>+${(res.influenceDelta * 100).toFixed(1)}%</strong></span>
        </div>
      `;

      // 3. 100 Parallel Quantum Trial Branches Visualization (10x10 Matrix)
      const secMatrix = document.createElement('section');
      secMatrix.className = 'section';
      secMatrix.innerHTML = `
        <div class="section-header">
          <h3 class="section-title">100 Parallel Quantum Interference Needles</h3>
          <span class="mono-val" style="color:var(--neon-cyan)">${res.branchStates.filter((b) => b.converged).length} Converged</span>
        </div>
        <p style="font-size:0.75rem; color:var(--text-muted); margin-bottom:8px;">
          100 simultaneously evaluated superposition paths. Green glowing pins indicate resonant constructive interference matching the cracked secret key:
        </p>
      `;

      const grid100 = document.createElement('div');
      grid100.style.display = 'grid';
      grid100.style.gridTemplateColumns = 'repeat(10, 1fr)';
      grid100.style.gap = '3px';
      grid100.style.background = 'rgba(5, 12, 30, 0.9)';
      grid100.style.padding = '8px';
      grid100.style.borderRadius = '8px';
      grid100.style.border = '1px solid rgba(255,255,255,0.08)';

      res.branchStates.forEach((branch) => {
        const cell = document.createElement('div');
        cell.style.aspectRatio = '1 / 1';
        cell.style.borderRadius = '3px';
        cell.style.display = 'flex';
        cell.style.alignItems = 'center';
        cell.style.justifyContent = 'center';
        cell.style.fontSize = '0.55rem';
        cell.style.fontFamily = 'monospace';
        cell.title = `Branch #${branch.branchId}: amp=${branch.amplitude.toFixed(2)}, phase=${((branch.phase * 180) / Math.PI).toFixed(0)}°, ${branch.converged ? 'CONVERGED' : 'Interfering'}`;

        if (branch.converged) {
          cell.style.background = 'rgba(0, 255, 136, 0.45)';
          cell.style.border = '1px solid #00ff88';
          cell.style.boxShadow = '0 0 6px rgba(0, 255, 136, 0.6)';
          cell.style.color = '#ffffff';
          cell.textContent = '★';
        } else {
          const hue = Math.round((branch.phase / (2 * Math.PI)) * 360) % 360;
          cell.style.background = `hsla(${hue}, 80%, 45%, ${Math.max(0.15, branch.amplitude * 0.4)})`;
          cell.style.border = '1px solid rgba(255, 255, 255, 0.05)';
        }
        grid100.appendChild(cell);
      });

      secMatrix.appendChild(grid100);
      secResult.appendChild(secMatrix);
    }

    this.drawerBodyEl.append(secInput, secResult);
  }
}

