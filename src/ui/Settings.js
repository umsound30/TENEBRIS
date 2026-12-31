const DEFAULTS = { quality: 'medium', volume: 0.7, ambience: 0.75, sensitivity: 1 };

export class Settings {
  constructor(game) {
    this.game = game;
    this.values = { ...DEFAULTS, ...game.save.data.settings };
  }

  apply() {
    const { view, level, audio } = this.game;
    view.setQuality(this.values.quality);
    level.weather.setCount(view.quality.rain);
    level.vegetation.grass.setQuality(view.quality.grass, view.quality.grassDistance);
    audio.setVolume(this.values.volume);
    audio.setAmbienceVolume(this.values.ambience ?? DEFAULTS.ambience);
  }

  set(key, value) {
    this.values[key] = value;
    this.game.save.writeSettings(this.values);
    const { view, level, audio } = this.game;
    if (key === 'quality') {
      view.setQuality(value);
      level.weather.setCount(view.quality.rain);
      level.vegetation.grass.setQuality(view.quality.grass, view.quality.grassDistance);
    } else if (key === 'volume') {
      audio.setVolume(value);
    } else if (key === 'ambience') {
      audio.setAmbienceVolume(value);
    }
  }

  panel() {
    const wrap = document.createElement('div');
    wrap.className = 'settings';
    wrap.innerHTML = `
      <label>Graphics
        <select name="quality">
          <option value="low">Low — integrated graphics</option>
          <option value="medium">Medium — balanced</option>
          <option value="high">High — stronger GPU</option>
          <option value="ultra">Ultra — maximum detail</option>
        </select>
      </label>
      <label>Effects volume <input name="volume" type="range" min="0" max="1" step="0.05"></label>
      <label>Environment volume <input name="ambience" type="range" min="0" max="1" step="0.05"></label>
      <label>Mouse sensitivity <input name="sensitivity" type="range" min="0.3" max="2.5" step="0.1"></label>`;
    for (const input of wrap.querySelectorAll('select, input')) {
      input.value = this.values[input.name];
      input.addEventListener('input', () =>
        this.set(input.name, input.name === 'quality' ? input.value : Number(input.value)));
    }
    return wrap;
  }
}
