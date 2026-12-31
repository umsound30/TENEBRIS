import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './ui/styles.css';
import { Game } from './core/Game.js';

const game = new Game(document.getElementById('view'), document.getElementById('ui'));
game.init().catch((err) => {
  console.error(err);
  document.getElementById('ui').innerHTML =
    '<div class="screen solid"><h2>Unable to start</h2><p>TENEBRIS needs a browser with WebGL 2 enabled.</p></div>';
});

if (import.meta.env.DEV) window.__game = game;
