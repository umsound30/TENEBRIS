import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './ui/styles.css';
import { Game } from './core/Game.js';

const ui = document.getElementById('ui');

function showStartupError(title, message, details = '') {
  const panel = document.createElement('section');
  panel.className = 'screen solid startup-error';

  const heading = document.createElement('h2');
  heading.textContent = title;

  const description = document.createElement('p');
  description.textContent = message;

  panel.append(heading, description);

  if (details) {
    const diagnostic = document.createElement('pre');
    diagnostic.className = 'startup-error-details';
    diagnostic.textContent = details;
    panel.append(diagnostic);
  }

  const hint = document.createElement('p');
  hint.className = 'muted';
  hint.textContent = 'Try enabling hardware acceleration, updating your graphics driver, and reopening the game in a current version of Firefox, Chrome, or Edge.';
  panel.append(hint);

  ui.replaceChildren(panel);
}

function hasWebGL2() {
  try {
    const testCanvas = document.createElement('canvas');
    const context = testCanvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: false,
    });
    const supported = Boolean(context);
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return supported;
  } catch {
    return false;
  }
}

async function startGame() {
  if (!hasWebGL2()) {
    showStartupError(
      'WebGL 2 is unavailable',
      'TENEBRIS needs WebGL 2, but this browser could not create a WebGL 2 graphics context.',
      'Diagnostic: canvas.getContext("webgl2") returned null.'
    );
    return;
  }

  try {
    const game = new Game(document.getElementById('view'), ui);
    await game.init();
    if (import.meta.env.DEV) window.__game = game;
  } catch (err) {
    console.error('TENEBRIS startup failed:', err);
    const message = err instanceof Error ? err.message : String(err);
    showStartupError(
      'TENEBRIS could not start',
      'WebGL 2 is available, but the game failed during initialization. The diagnostic below can help identify the cause.',
      message
    );
  }
}

startGame();
