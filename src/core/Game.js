import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { SceneManager } from './SceneManager.js';
import { AssetLoader } from './AssetLoader.js';
import { SaveManager } from './SaveManager.js';
import { Player } from '../player/Player.ts';
import { Controls } from '../player/Controls.js';
import { Flashlight } from '../player/Flashlight.js';
import { Interaction } from '../systems/Interaction.js';
import { Inventory } from '../systems/Inventory.js';
import { Journal } from '../systems/Journal.js';
import { AudioManager } from '../systems/AudioManager.js';
import { NoiseDecoy } from '../systems/NoiseDecoy.js';
import { StoryManager } from '../story/StoryManager.js';
import { Dialogue } from '../story/Dialogue.js';
import { Arrival } from '../levels/Arrival.js';
import { MainMenu } from '../ui/MainMenu.js';
import { HUD } from '../ui/HUD.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { Settings } from '../ui/Settings.js';

// States: loading | menu | playing | paused | journal | complete
export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.state = 'loading';
    this.elapsed = 0;
  }

  async init() {
    this.save = new SaveManager();
    this.settings = new Settings(this);
    this.view = new SceneManager(this.canvas);
    this.assets = new AssetLoader();
    this.audio = new AudioManager();
    this.decoy = new NoiseDecoy(this);
    this.menu = new MainMenu(this);

    const progress = this.menu.showLoading();
    this.physics = await new PhysicsWorld().init();
    await this.assets.load(progress);

    this.hud = new HUD(this.ui);
    this.dialogue = new Dialogue(this.ui);
    this.inventory = new Inventory();
    this.journal = new Journal(this.ui, () => this.resume());
    this.controls = new Controls(this);
    this.player = new Player(this);
    this.flashlight = new Flashlight(this.view);
    this.interaction = new Interaction(this);
    this.pauseMenu = new PauseMenu(this);
    this.story = new StoryManager(this);
    this.level = new Arrival(this);
    this.physics.addLevelColliders(this.level.colliders);
    this.physics.addDynamicBodies(this.level.env.dynamicBodies);
    this.player.attachPhysics();
    this.settings.apply();
    this.view.renderer.compile(this.view.scene, this.view.camera);
    progress(1, 'The village is waiting');

    await new Promise((r) => setTimeout(r, 400));
    this.toMenu();

    this.clock = new THREE.Timer();
    this.clock.connect(document);
    this.view.renderer.setAnimationLoop((t) => {
      try {
        this.tick(t);
      } catch (error) {
        console.error('TENEBRIS runtime error:', error);
        this.view.renderer.setAnimationLoop(null);
        this.showRuntimeError(error);
      }
    });
  }

  tick(t) {
    this.clock.update(t);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.state === 'playing') {
      this.player.update(dt);
      this.decoy.update(dt);
      this.interaction.update();
      this.story.update(dt);
      this.level.watcher.update(dt);
      this.hud.stealth(this.player, this.level.watcher);
      this.dialogue.update(dt);
    } else if (this.state === 'menu') {
      this.menuCamera();
    }
    if (this.state !== 'paused' && this.state !== 'journal') {
      this.level.update(dt, this.elapsed);
    }
    this.flashlight.update(dt);
    this.physics.step(dt);
    this.view.render();
  }


  showRuntimeError(error) {
    const panel = document.createElement('section');
    panel.className = 'screen solid startup-error';

    const heading = document.createElement('h2');
    heading.textContent = 'TENEBRIS runtime error';

    const description = document.createElement('p');
    description.textContent = 'The game started, but an error stopped its update loop. Share the diagnostic below so the issue can be fixed.';

    const diagnostic = document.createElement('pre');
    diagnostic.className = 'startup-error-details';
    diagnostic.textContent = error instanceof Error
      ? (error.stack || error.message)
      : String(error);

    panel.append(heading, description, diagnostic);
    this.ui.replaceChildren(panel);
  }

  menuCamera() {
    const t = this.elapsed * 0.07;
    const cam = this.view.camera;
    cam.position.set(Math.sin(t) * 2.5, 2.4 + Math.sin(t * 1.7) * 0.25, 17 + Math.cos(t) * 2);
    cam.lookAt(Math.sin(t * 0.8) * 1.5, 3.2, -30);
  }

  /** Start a run. Pass saved data to continue, or nothing for a new game. */
  start(data = null) {
    this.audio.unlock();
    this.audio.setActive(true);
    this.menu.hide();
    this.dialogue.clear();
    this.level.reset();
    this.decoy.reset();
    this.inventory.load(data?.inventory);
    this.journal.load(data?.journal);
    this.player.spawn(data?.player ?? this.level.spawn);
    this.hud.reset();
    this.flashlight.set(data?.flashlight ?? true);
    this.level.restoreDoors(data?.doors);
    this.story.begin(data?.flags);
    this.state = 'playing';
    this.hud.show();
    this.controls.lock();
    if (!data) this.persist();
  }

  persist() {
    this.save.writeRun({
      chapter: 1,
      player: this.player.serialize(),
      flashlight: this.flashlight.on,
      inventory: this.inventory.serialize(),
      journal: this.journal.serialize(),
      flags: this.story.flags,
      doors: this.level.doors.map((d) => d.open),
    });
  }

  /** Something made a sound at (x, z) that carries `radius` metres. */
  noise(x, z, radius, event = { kind: 'world', confidence: 0.55 }) {
    if (this.state !== 'playing') return;
    const weatherMask = this.level.weather?.soundTransmissionAt(x, z) ?? 1;
    const effectiveRadius = radius * weatherMask;
    this.player.noiseLevel = Math.max(this.player.noiseLevel, Math.min(1, effectiveRadius / 22));
    this.level.watcher.hear(x, z, effectiveRadius, event);
  }

  die() {
    this.audio.setActive(false);
    const { watcher } = this.level;
    this.state = 'dead';
    this.player.yaw = Math.atan2(this.player.x - watcher.x, this.player.z - watcher.z);
    this.player.pitch = 0.35;
    this.player.eye = 1.68;
    this.player.apply(0);
    this.audio.scream();
    this.controls.clear();
    this.controls.unlock();
    this.hud.hide();
    this.dialogue.clear();
    this.menu.showDeath();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.audio.setActive(false);
    this.state = 'paused';
    this.persist();
    this.controls.clear();
    this.pauseMenu.show();
  }

  openJournal() {
    if (this.state !== 'playing') return;
    this.audio.setActive(false);
    this.state = 'journal';
    this.controls.clear();
    this.journal.show(this.inventory);
    this.controls.unlock();
  }

  resume() {
    this.audio.setActive(true);
    this.pauseMenu.hide();
    this.journal.hide();
    this.state = 'playing';
    this.controls.lock();
  }

  completeChapter() {
    this.audio.setActive(false);
    this.state = 'complete';
    this.controls.clear();
    this.controls.unlock();
    this.save.completeChapter(1);
    this.hud.hide();
    this.dialogue.clear();
    this.menu.showChapterComplete();
  }

  toMenu() {
    this.audio.setActive(false);
    this.pauseMenu.hide();
    this.journal.hide();
    this.hud.hide();
    this.dialogue.clear();
    this.state = 'menu';
    this.controls.unlock();
    this.level.reset();
    this.flashlight.set(false);
    this.menu.show();
  }
}
