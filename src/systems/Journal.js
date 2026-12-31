import { ITEMS } from './Inventory.js';
import { screen, button } from '../ui/dom.js';

export class Journal {
  entries = [];

  constructor(root, onClose) {
    this.el = screen(root, 'journal');
    this.onClose = onClose;
  }

  load(list = []) {
    this.entries = [...list];
  }

  has(id) {
    return this.entries.some((entry) => entry.id === id);
  }

  add(id, title, text) {
    if (!this.has(id)) this.entries.push({ id, title, text });
  }

  serialize() {
    return this.entries;
  }

  show(inventory) {
    const section = (heading, rows, empty) => {
      const wrap = document.createElement('section');
      wrap.innerHTML = `<h3>${heading}</h3>`;
      if (!rows.length) wrap.insertAdjacentHTML('beforeend', `<p class="muted">${empty}</p>`);
      for (const r of rows) {
        const item = document.createElement('article');
        const h = document.createElement('h4');
        const p = document.createElement('p');
        h.textContent = r.title ?? r.name;
        p.textContent = r.text;
        item.append(h, p);
        wrap.append(item);
      }
      return wrap;
    };
    const cols = document.createElement('div');
    cols.className = 'columns';
    cols.append(
      section('Journal', this.entries, 'Nothing recorded yet.'),
      section('Inventory', inventory.serialize().map((id) => ITEMS[id]), 'Your pockets are empty.'),
    );
    this.el.replaceChildren(cols, button('Close (J)', this.onClose));
    this.el.hidden = false;
  }

  hide() {
    this.el.hidden = true;
  }
}
