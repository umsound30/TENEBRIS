export const ITEMS = {
  gateKey: { name: 'Brass gate key', text: 'Cold to the touch. Opens the gate of Veyr.' },
};

export class Inventory {
  items = new Set();

  load(list = []) {
    this.items = new Set(list);
  }

  add(id) {
    this.items.add(id);
  }

  has(id) {
    return this.items.has(id);
  }

  serialize() {
    return [...this.items];
  }
}
