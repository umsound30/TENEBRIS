const KEY = 'tenebris.save.v1';

export class SaveManager {
  constructor() {
    this.data = { unlocked: 1, run: null, settings: {} };
    try {
      Object.assign(this.data, JSON.parse(localStorage.getItem(KEY)) ?? {});
    } catch {
      // Storage blocked or corrupted: play on without it.
    }
  }

  flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Progress lasts for this session only.
    }
  }

  writeRun(run) {
    this.data.run = structuredClone(run);
    this.flush();
  }

  completeChapter(n) {
    this.data.unlocked = Math.max(this.data.unlocked, n + 1);
    this.data.run = null;
    this.flush();
  }

  writeSettings(settings) {
    this.data.settings = settings;
    this.flush();
  }
}
