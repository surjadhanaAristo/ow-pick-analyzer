// Cozy dropdowns: replaces the look of native <select>s with a soft popover list.
// The real <select> stays in the page (hidden) as the source of truth, so all
// existing code that reads .value or listens for "change" keeps working.
const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
const indexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex");
const disabledDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "disabled");
let openList = null;

function closeOpen() { if (openList) { openList.close(); openList = null; } }
addEventListener("pointerdown", (e) => { if (openList && !openList.root.contains(e.target) && !openList.list.contains(e.target)) closeOpen(); });
addEventListener("resize", closeOpen);
addEventListener("scroll", (e) => { if (openList && !openList.list.contains(e.target)) closeOpen(); }, true);

export function enhanceSelect(sel, { onOpen } = {}) {
  if (sel.dataset.fancy) return;
  sel.dataset.fancy = "1";
  const root = document.createElement("div");
  root.className = "fsel";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fsel-btn";
  btn.setAttribute("aria-haspopup", "listbox");
  const label = document.createElement("span");
  label.className = "fsel-label";
  const chev = document.createElement("span");
  chev.className = "fsel-chev";
  btn.append(label, chev);
  const list = document.createElement("div");
  list.className = "fsel-list";
  list.setAttribute("role", "listbox");
  sel.after(root);
  root.append(btn, sel); // button first so clicking the <label> text opens it
  // Clean up lists left behind by dropdowns that were re-rendered away.
  document.querySelectorAll(".fsel-list").forEach((l) => l._owner && !l._owner.isConnected && l.remove());
  list._owner = root;
  document.body.append(list); // lives on <body> so panels with overflow:hidden never clip it
  sel.classList.add("fsel-native");
  sel.tabIndex = -1;
  sel.setAttribute("aria-hidden", "true");

  let active = -1;
  const opts = () => [...sel.options];
  const sync = () => {
    const o = sel.options[sel.selectedIndex];
    label.textContent = o ? o.textContent : "";
    btn.disabled = sel.disabled;
    root.classList.toggle("disabled", sel.disabled);
  };
  // Keep the button in sync when code sets .value / .selectedIndex / .disabled directly.
  Object.defineProperty(sel, "value", { get() { return valueDesc.get.call(this); }, set(v) { valueDesc.set.call(this, v); sync(); }, configurable: true });
  Object.defineProperty(sel, "selectedIndex", { get() { return indexDesc.get.call(this); }, set(v) { indexDesc.set.call(this, v); sync(); }, configurable: true });
  Object.defineProperty(sel, "disabled", { get() { return disabledDesc.get.call(this); }, set(v) { disabledDesc.set.call(this, v); sync(); }, configurable: true });
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true });
  sel.addEventListener("change", sync);

  function build() {
    list.innerHTML = "";
    let i = 0;
    const addOpt = (o) => {
      const idx = i++;
      const item = document.createElement("div");
      item.className = "fsel-opt" + (o.selected ? " sel" : "");
      item.setAttribute("role", "option");
      item.textContent = o.textContent;
      item.dataset.idx = idx;
      item.onpointerenter = () => setActive(idx, false);
      item.onclick = () => choose(idx);
      list.append(item);
    };
    for (const node of sel.children) {
      if (node.tagName === "OPTGROUP") {
        const g = document.createElement("div");
        g.className = "fsel-group";
        g.textContent = node.label;
        list.append(g);
        [...node.children].forEach(addOpt);
      } else addOpt(node);
    }
  }
  const items = () => [...list.querySelectorAll(".fsel-opt")];
  function setActive(idx, scroll = true) {
    active = idx;
    items().forEach((it, j) => it.classList.toggle("active", j === idx));
    if (scroll) items()[idx]?.scrollIntoView({ block: "nearest" });
  }
  function choose(idx) {
    const changed = sel.selectedIndex !== idx;
    indexDesc.set.call(sel, idx);
    sync();
    close();
    btn.focus();
    if (changed) sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function open() {
    if (sel.disabled) return;
    closeOpen();
    build();
    // Open upward if there isn't room below.
    const r = btn.getBoundingClientRect();
    const up = innerHeight - r.bottom < 260 && r.top > innerHeight - r.bottom;
    list.classList.toggle("up", up);
    list.style.minWidth = r.width + "px";
    list.style.maxHeight = Math.min(300, (up ? r.top : innerHeight - r.bottom) - 16) + "px";
    list.style.top = up ? "" : r.bottom + 6 + "px";
    list.style.bottom = up ? innerHeight - r.top + 6 + "px" : "";
    list.style.left = Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 180) - 8)) + "px";
    root.classList.add("open"); list.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    setActive(sel.selectedIndex);
    openList = { root, list, close };
    onOpen?.();
  }
  function close() {
    root.classList.remove("open"); list.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    if (openList?.root === root) openList = null;
  }
  btn.onclick = () => (root.classList.contains("open") ? close() : open());
  let typed = "", typedAt = 0;
  btn.onkeydown = (e) => {
    const isOpen = root.classList.contains("open");
    const n = opts().length;
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      if (!isOpen) return open();
      setActive(Math.max(0, Math.min(n - 1, active + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Home" && isOpen) { e.preventDefault(); setActive(0); }
    else if (e.key === "End" && isOpen) { e.preventDefault(); setActive(n - 1); }
    else if ((e.key === "Enter" || e.key === " ") && isOpen) { e.preventDefault(); choose(active); }
    else if (e.key === "Escape" && isOpen) { e.preventDefault(); close(); }
    else if (e.key === "Tab" && isOpen) close();
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const now = Date.now();
      typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
      typedAt = now;
      const idx = opts().findIndex((o) => o.textContent.toLowerCase().startsWith(typed));
      if (idx >= 0) { if (isOpen) setActive(idx); else choose(idx); }
    }
  };
  sync();
  return root;
}

export function enhanceAll(scope = document, opts) {
  scope.querySelectorAll("select").forEach((s) => enhanceSelect(s, opts));
}
