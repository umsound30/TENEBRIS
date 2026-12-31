// Timed subtitles. Lines queue up and play one after another.
export class Dialogue {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'subtitle';
    this.el.setAttribute('aria-live', 'polite');
    root.append(this.el);
    this.queue = [];
    this.timer = 0;
  }

  say(speaker, text) {
    this.clear();
    this.push(speaker, text);
  }

  push(speaker, text) {
    this.queue.push({ speaker, text });
  }

  clear() {
    this.queue = [];
    this.timer = 0;
    this.el.classList.remove('on');
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    const line = this.queue.shift();
    if (!line) {
      this.el.classList.remove('on');
      return;
    }
    this.el.replaceChildren();
    if (line.speaker) {
      const b = document.createElement('b');
      b.textContent = line.speaker;
      this.el.append(b);
    }
    this.el.append(line.text);
    this.el.classList.add('on');
    this.timer = 2 + line.text.length * 0.05;
  }
}
