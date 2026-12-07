import { QuantumUniverseScene } from '../scene/QuantumUniverseScene';
import { renderReadmeView } from './ReadmeView';
import { SuiteModulesController } from './SuiteModulesView';

export type SuiteModuleId =
  | 'home'
  | 'universe'
  | 'studio'
  | 'bell'
  | 'lab'
  | 'timelines'
  | 'shor'
  | 'readme';

interface SuiteCardDef {
  id: SuiteModuleId;
  title: string;
  tag: string;
  color: string;
  bg: string;
  keyHint: string;
  desc: string;
}

const SUITE_MODULES: SuiteCardDef[] = [
  {
    id: 'universe',
    title: 'Quantum Qubit Universe (3D & WebXR)',
    tag: 'LIVE 3D & WEBXR',
    color: '#22d3ee',
    bg: 'rgba(34, 211, 238, 0.14)',
    keyHint: 'U',
    desc: 'Full 5–8 qubit floating Bloch field with direct vector dragging, entanglement threads, wave interference shaders, QKD channel, 4D overlays, and VR/AR hand tracking.',
  },
  {
    id: 'studio',
    title: 'Higher Mind Quantum Studio',
    tag: '3D LAB BUILDER',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    keyHint: '1',
    desc: 'Build a 3D lab around an experiment: wire instruments, place light-ray pins, switch 4 spatial worlds, and run the automated Phase Sweep Agent.',
  },
  {
    id: 'bell',
    title: 'The Bell Arena',
    tag: 'ENTANGLEMENT & ML',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    keyHint: '2',
    desc: 'Entangled Alice & Bob measurement angles, live CHSH meter breaking S > 2.0, Linear ML adversary Race Mode, and 16×16 phase correlation matrix.',
  },
  {
    id: 'lab',
    title: 'Single-Qubit Quantum Lab',
    tag: 'BLOCH & CIRCUITS',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    keyHint: '3',
    desc: 'Step through H, X, Y, Z, S, T, Rx, Ry, Rz gates with an interactive phase wheel, 1024-shot histograms, Bell Pair mode, and 2×2 Density Matrix heatmap.',
  },
  {
    id: 'timelines',
    title: 'Quantum Timelines',
    tag: 'INTERFEROMETER',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.14)',
    keyHint: '4',
    desc: 'Four-station Mach-Zehnder interferometer timeline with phase steering, Path Record distinguishability, phasor sums, and Pin & Fork futures.',
  },
  {
    id: 'shor',
    title: 'Shor’s Algorithm Lock Lab',
    tag: 'FACTORIZATION',
    color: '#fb7185',
    bg: 'rgba(251, 113, 133, 0.14)',
    keyHint: '5',
    desc: 'Unlock composite moduli or alphanumeric keys using a 256-bin QFT† period-finding spectrum and classical GCD factor extraction.',
  },
];

export class SuiteShell {
  private readonly appEl: HTMLElement;
  private readonly homeEl: HTMLElement;
  private readonly moduleViewEl: HTMLElement;
  private readonly readmeViewEl: HTMLElement;
  private readonly studioOverlayEl: HTMLElement;
  private readonly viewportWrapEl: HTMLElement;
  private readonly activeTitleEl: HTMLElement;
  private readonly cmdModalEl: HTMLElement;
  private readonly cmdInputEl: HTMLInputElement;
  private readonly cmdListEl: HTMLElement;

  private readonly scene: QuantumUniverseScene;
  private readonly modules: SuiteModulesController;
  private activeId: SuiteModuleId = 'home';

  constructor(scene: QuantumUniverseScene) {
    this.scene = scene;
    this.appEl = document.getElementById('suite-app')!;
    this.homeEl = document.getElementById('suite-home')!;
    this.moduleViewEl = document.getElementById('suite-module-view')!;
    this.readmeViewEl = document.getElementById('suite-readme-view')!;
    this.studioOverlayEl = document.getElementById('suite-studio-overlay')!;
    this.viewportWrapEl = document.getElementById('universe-viewport-wrap')!;
    this.activeTitleEl = document.getElementById('suite-active-title')!;
    this.cmdModalEl = document.getElementById('suite-cmd-modal')!;
    this.cmdInputEl = document.getElementById('suite-cmd-input') as HTMLInputElement;
    this.cmdListEl = document.getElementById('suite-cmd-list')!;

    this.modules = new SuiteModulesController(scene, (qScript, opts) => {
      if (qScript) {
        this.scene.runCommandScript(qScript);
      }
      if (opts?.wave !== undefined) {
        this.scene.setWaveFieldEnabled(opts.wave);
      }
      if (opts?.doubleSlit !== undefined) {
        this.scene.setDoubleSlitEnabled(opts.doubleSlit);
      }
      this.openModule('universe');
    });

    this.renderLauncherCards();
    this.bindEvents();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.openModule('universe');
    } else if (params.get('view') === 'readme') {
      this.openModule('readme');
    } else {
      this.openModule('home');
    }
  }

  private renderLauncherCards(): void {
    const grid = document.getElementById('suite-cards-grid');
    if (!grid) return;
    grid.innerHTML = '';

    for (const mod of SUITE_MODULES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'suite-card';
      card.dataset.launch = mod.id;
      card.innerHTML = `
        <div>
          <div class="suite-card-top">
            <span class="suite-card-tag" style="color:${mod.color};background:${mod.bg};">${mod.tag}</span>
            <h3>${mod.title}</h3>
          </div>
          <p>${mod.desc}</p>
        </div>
        <div class="suite-card-foot" style="color:${mod.color};">
          <span>Open Interactive Tool (${mod.keyHint})</span>
          <span aria-hidden="true">→</span>
        </div>
      `;
      card.addEventListener('click', () => this.openModule(mod.id));
      grid.appendChild(card);
    }
  }

  private bindEvents(): void {
    document.querySelectorAll<HTMLElement>('.suite-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.app as SuiteModuleId | undefined;
        if (id) this.openModule(id);
      });
    });

    document.querySelectorAll<HTMLElement>('[data-launch]').forEach((btn) => {
      if (btn.classList.contains('suite-card')) return;
      btn.addEventListener('click', () => {
        const id = btn.dataset.launch as SuiteModuleId | undefined;
        if (id) this.openModule(id);
      });
    });

    document.getElementById('suite-launch-universe')?.addEventListener('click', () => {
      this.openModule('universe');
    });
    document.getElementById('suite-launch-readme')?.addEventListener('click', () => {
      this.openModule('readme');
    });
    document.getElementById('suite-go-home')?.addEventListener('click', () => {
      this.openModule('home');
    });
    document.getElementById('suite-open-readme-top')?.addEventListener('click', () => {
      this.openModule('readme');
    });
    document.getElementById('suite-collapse')?.addEventListener('click', () => {
      this.appEl.classList.toggle('rail-collapsed');
      window.setTimeout(() => this.scene.onResize(), 50);
    });

    document.getElementById('suite-cmd-open')?.addEventListener('click', () => {
      this.openCommandPalette();
    });
    this.cmdInputEl.addEventListener('input', () => {
      this.renderCmdList(this.cmdInputEl.value);
    });
    this.cmdModalEl.addEventListener('click', (e) => {
      if (e.target === this.cmdModalEl) {
        this.cmdModalEl.classList.add('hidden');
      }
    });

    window.addEventListener('keydown', this.onKeyDown);
  }

  private openCommandPalette(): void {
    this.cmdModalEl.classList.remove('hidden');
    this.cmdInputEl.value = '';
    this.renderCmdList('');
    this.cmdInputEl.focus();
  }

  private renderCmdList(query: string): void {
    const lq = query.toLowerCase().trim();
    const allItems: Array<{ id: SuiteModuleId; title: string; tag: string }> = [
      { id: 'home', title: 'Suite Launcher (All Modules)', tag: 'KEY 0' },
      ...SUITE_MODULES.map((m) => ({ id: m.id, title: m.title, tag: `KEY ${m.keyHint}` })),
      { id: 'readme', title: 'README & Visual Architecture Docs', tag: 'KEY R' },
    ];
    const items = allItems.filter(
      (item) => item.title.toLowerCase().includes(lq) || item.tag.toLowerCase().includes(lq)
    );

    this.cmdListEl.innerHTML = '';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suite-cmd-item';
      btn.innerHTML = `<span>${item.title}</span><span class="suite-kbd">${item.tag}</span>`;
      btn.addEventListener('click', () => this.openModule(item.id));
      this.cmdListEl.appendChild(btn);
    }
  }

  public openModule(id: SuiteModuleId): void {
    this.activeId = id;
    document.body.dataset.suiteModule = id;

    document.querySelectorAll<HTMLElement>('.suite-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.app === id);
    });

    this.homeEl.classList.add('hidden');
    this.moduleViewEl.classList.add('hidden');
    this.readmeViewEl.classList.add('hidden');
    this.studioOverlayEl.classList.add('hidden');

    const show3DViewport = id === 'universe' || id === 'studio';
    this.viewportWrapEl.classList.toggle('viewport-inactive', !show3DViewport);

    if (id === 'home') {
      this.homeEl.classList.remove('hidden');
      this.activeTitleEl.textContent = '6 Modules · Real Statevector Engine · Suite Launcher';
    } else if (id === 'universe') {
      this.activeTitleEl.textContent = 'Active Module · LIVE 3D & WEBXR · Quantum Qubit Universe';
      window.setTimeout(() => this.scene.onResize(), 20);
    } else if (id === 'studio') {
      this.studioOverlayEl.classList.remove('hidden');
      this.modules.renderStudioOverlay(this.studioOverlayEl);
      this.activeTitleEl.textContent = 'Active Module · 3D LAB BUILDER · Higher Mind Quantum Studio';
      window.setTimeout(() => this.scene.onResize(), 20);
    } else if (id === 'readme') {
      this.readmeViewEl.classList.remove('hidden');
      renderReadmeView(this.readmeViewEl, {
        onOpenModule: (modId) => this.openModule(modId as SuiteModuleId),
        onRunInUniverse: (qScript, opts) => {
          this.scene.runCommandScript(qScript);
          if (opts?.enableWave !== undefined) this.scene.setWaveFieldEnabled(opts.enableWave);
          if (opts?.enableFourD !== undefined) this.scene.setDoubleSlitEnabled(opts.enableFourD);
          this.openModule('universe');
        },
      });
      this.activeTitleEl.textContent = 'Active Module · DOCUMENTATION · Professional README & Gallery';
    } else {
      this.moduleViewEl.classList.remove('hidden');
      if (id === 'bell') {
        this.modules.renderBellArena(this.moduleViewEl);
        this.activeTitleEl.textContent = 'Active Module · ENTANGLEMENT & ML · The Bell Arena';
      } else if (id === 'lab') {
        this.modules.renderSingleQubitLab(this.moduleViewEl);
        this.activeTitleEl.textContent = 'Active Module · BLOCH & CIRCUITS · Single-Qubit Quantum Lab';
      } else if (id === 'timelines') {
        this.modules.renderTimelines(this.moduleViewEl);
        this.activeTitleEl.textContent = 'Active Module · INTERFEROMETER · Quantum Timelines';
      } else if (id === 'shor') {
        this.modules.renderShorLock(this.moduleViewEl);
        this.activeTitleEl.textContent = 'Active Module · FACTORIZATION · Shor’s Algorithm Lock Lab';
      }
    }

    this.cmdModalEl.classList.add('hidden');
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.openCommandPalette();
      return;
    }
    if (e.key === 'Escape' && !this.cmdModalEl.classList.contains('hidden')) {
      this.cmdModalEl.classList.add('hidden');
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey) return;

    const k = e.key.toLowerCase();
    const map: Record<string, SuiteModuleId> = {
      '0': 'home',
      u: 'universe',
      '1': 'studio',
      '2': 'bell',
      '3': 'lab',
      '4': 'timelines',
      '5': 'shor',
      r: 'readme',
    };
    if (map[k]) {
      this.openModule(map[k]);
    }
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.modules.dispose();
  }
}
