export function screen(root, className) {
  const el = document.createElement('div');
  el.className = `screen ${className}`;
  el.hidden = true;
  root.append(el);
  return el;
}

export function button(label, onClick, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

export function heading(tag, text, className = '') {
  const h = document.createElement(tag);
  h.textContent = text;
  h.className = className;
  return h;
}
