export class Controls {
  constructor(game) {
    this.game = game;
    this.keys = new Set();
    const canvas = game.canvas;

    document.addEventListener('keydown', (e) => {
      const { state } = game;
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape' && !this.locked) {
        if (state === 'playing') game.pause();
        else if (state === 'journal') game.resume();
        return;
      }
      if (e.code === 'KeyJ' || e.code === 'Tab') {
        if (state === 'journal') game.resume();
        else game.openJournal();
        return;
      }
      if (state !== 'playing') return;
      this.keys.add(e.code);
      if (e.code === 'KeyF') {
        game.flashlight.toggle();
        game.audio.click();
        game.noise(game.player.x, game.player.z, 2.5);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        game.player.jump();
      }
      if (e.code === 'KeyC') game.player.crouched = !game.player.crouched;
      if (e.code === 'KeyE') game.interaction.use();
      if (e.code === 'KeyG') game.decoy.throw();
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clear());

    document.addEventListener('mousemove', (e) => {
      if (this.locked && game.state === 'playing') game.player.look(e.movementX, e.movementY);
    });
    canvas.addEventListener('click', () => {
      if (game.state === 'playing') this.lock();
    });
    document.addEventListener('pointerlockchange', () => {
      // Esc releases the pointer before any keydown arrives, so pause here.
      if (!this.locked && game.state === 'playing') game.pause();
    });
  }

  get locked() {
    return document.pointerLockElement === this.game.canvas;
  }

  lock() {
    // Browsers reject a re-lock made right after Esc; a click on the canvas retries.
    try {
      this.game.canvas.requestPointerLock()?.catch(() => {});
    } catch {
      /* unsupported */
    }
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  clear() {
    this.keys.clear();
  }

  held(...codes) {
    return codes.some((c) => this.keys.has(c));
  }
}
