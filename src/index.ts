import * as xb from 'xrblocks';

import { QuantumUniverseScene, detectSoftwareWebGL } from './scene/QuantumUniverseScene';
import { QuantumXRController } from './xr/QuantumXRController';
import { QuantumHUD } from './ui/QuantumHUD';
import { SuiteShell } from './ui/SuiteShell';

async function bootstrap(): Promise<void> {
  const canvasMount = document.getElementById('canvas-mount');
  const hudRoot = document.getElementById('hud-root');
  if (!canvasMount || !hudRoot) {
    throw new Error('Missing #canvas-mount or #hud-root container in index.html');
  }

  const isSoftwareGl = detectSoftwareWebGL();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Quantum Qubit Universe 3D Canvas');
  canvasMount.appendChild(canvas);

  const options = new xb.Options();
  options.canvas = canvas;
  options.antialias = !isSoftwareGl;
  options.referenceSpaceType = 'local-floor';
  options.enableHands();
  options.hands.visualization = true;
  options.enableReticles();
  options.xrButton.enabled = false;
  options.enableSimulator = false;
  options.xrButton.alwaysAutostartSimulator = false;
  options.simulator.instructions.showAutomatically = false;
  options.setAppTitle('Quantum Qubit Universe');
  options.setAppDescription(
    'Interactive 3D & WebXR quantum statevector simulator with live Bloch spheres and wave interference.'
  );

  const universeScene = new QuantumUniverseScene(isSoftwareGl);
  const xrController = new QuantumXRController(universeScene);

  xb.add(universeScene);
  xb.add(xrController);

  await xb.init(options);

  const hud = new QuantumHUD(hudRoot, universeScene);
  const suite = new SuiteShell(universeScene);
  document.body.dataset.state = 'running';

  // Expose debug handle on window for verification & inspection
  (window as unknown as Record<string, unknown>).__quantumApp = {
    scene: universeScene,
    xr: xrController,
    hud,
    suite,
  };
}

document.addEventListener('DOMContentLoaded', () => {
  void bootstrap();
});
