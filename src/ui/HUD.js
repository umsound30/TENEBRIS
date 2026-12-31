export class HUD {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.hidden = true;
    this.el.innerHTML = `
      <p class="objective"></p>
      <i class="reticle"></i>
      <p class="prompt"></p>
      <p class="toast"></p>
      <div class="danger"></div>
      <div class="stealth"><span class="stance">Standing</span><span class="meter"><i></i></span><span class="stamina-label">Stamina</span><span class="meter stamina-meter"><i></i></span></div>
      <p class="keys">WASD move &middot; Shift run &middot; Space jump &middot; E interact &middot; C crouch &middot; F light &middot; G pebble decoy &middot; J journal &middot; Esc pause</p>`;
    root.append(this.el);
    this.q = (s) => this.el.querySelector(s);
  }

  stealth(player, watcher) {
    this.q('.stance').textContent = player.crouched ? 'Crouched' : 'Standing';
    this.q('.stealth > .meter:not(.stamina-meter) i').style.transform = `scaleX(${player.noiseLevel})`;
    this.q('.stamina-meter i').style.transform = `scaleX(${player.stamina / 100})`;
    this.q('.stamina-meter i').style.opacity = player.stamina < 18 ? '0.55' : '1';
    this.q('.danger').style.opacity = watcher.threat;
  }

  reset() {
    clearTimeout(this.toastTimer);
    this.q('.toast').classList.remove('on');
    this.q('.danger').style.opacity = 0;
  }

  show() {
    this.el.hidden = false;
  }

  hide() {
    this.el.hidden = true;
  }

  objective(text) {
    this.q('.objective').textContent = text;
  }

  prompt(text) {
    const el = this.q('.prompt');
    const next = text ? `[E] ${text}` : '';
    if (el.textContent !== next) el.textContent = next;
    this.q('.reticle').classList.toggle('active', !!text);
  }

  toast(text, ms = 3000) {
    const el = this.q('.toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('on'), ms);
  }
}
