// Draw new HTML into the page by changing only what differs.
// Replacing everything would lose the user's cursor, focus and half-typed text.

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function draw(target, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const focusedId = document.activeElement?.id;
  matchChildren(target, template.content);
  // Moving an element in the page drops its focus, so put it back.
  if (focusedId && document.activeElement?.id !== focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
}

const keyOf = node => node.dataset?.key || node.id || null;

function matchChildren(current, wanted) {
  const keyed = new Map([...current.childNodes].filter(keyOf).map(n => [keyOf(n), n]));
  const list = [...wanted.childNodes]; // copied, because inserting a node removes it from `wanted`
  list.forEach((want, i) => {
    const here = current.childNodes[i], key = keyOf(want);
    let match = key ? keyed.get(key) : here && !keyOf(here) ? here : null;
    if (match && match.nodeName !== want.nodeName) match = null;
    if (!match) return current.insertBefore(want, here ?? null);
    if (match !== here) current.insertBefore(match, here ?? null);
    matchNode(match, want);
  });
  while (current.childNodes.length > list.length) current.lastChild.remove();
}

function matchNode(node, want) {
  if (node.nodeType !== Node.ELEMENT_NODE) { if (node.nodeValue !== want.nodeValue) node.nodeValue = want.nodeValue; return; }
  for (const { name } of [...node.attributes]) if (!want.hasAttribute(name)) node.removeAttribute(name);
  for (const { name, value } of want.attributes) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  const typing = node === document.activeElement;
  if (node.nodeName === 'TEXTAREA') { if (!typing) node.value = want.value; return; }
  matchChildren(node, want);
  if (node.nodeName === 'INPUT') { node.checked = want.checked; if (!typing) node.value = want.value; }
  if (node.nodeName === 'SELECT') node.value = want.value;
}
