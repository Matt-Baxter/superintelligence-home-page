// Drag and drop shared by every page (window.siDrag). One behaviour everywhere:
// - mouse and pen: the drag starts after the pointer moves 5px, so a plain click still clicks;
// - touch: press and hold for 300ms, so a swipe still scrolls the page;
// - keyboard: Space lifts the focused item, the arrow keys move it, Space or Enter drops it, Escape puts it back;
// - Escape cancels a pointer drag too; the page scrolls when the pointer nears an edge;
// - every pick-up, move and drop is read out in a live region; motion stops under prefers-reduced-motion.
(function () {
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const EASE_MOVE = () => css("--ease-in-out") || "ease-in-out", EASE_OUT = () => css("--ease-out") || "ease-out";
  const NO_DRAG = "a, button, input, select, textarea, label, [data-nodrag]";

  let live;
  function say(msg) {
    if (!live) { live = document.createElement("div"); live.className = "sr-only"; live.setAttribute("aria-live", "assertive"); document.body.append(live); }
    live.textContent = ""; requestAnimationFrame(() => (live.textContent = msg));
  }

  // Move elements in the DOM and slide the others from where they were (FLIP).
  function flip(els, change) {
    if (reduce()) return change();
    const before = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    change();
    for (const e of els) {
      const a = before.get(e), b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (dx || dy) e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 200, easing: EASE_MOVE() });
    }
  }

  function scroller(el, axis) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p)[axis === "x" ? "overflowX" : "overflowY"];
      if (/auto|scroll/.test(o) && (axis === "x" ? p.scrollWidth > p.clientWidth : p.scrollHeight > p.clientHeight)) return p;
    }
    return document.scrollingElement;
  }
  // Scroll the nearest scrollers when (x, y) is within 48px of their edge, faster the closer it is. True if anything moved.
  function edgeScroll(el, x, y) {
    const E = 48, step = (d) => Math.ceil(((E - d) / E) * 16);
    let moved = false;
    for (const axis of ["x", "y"]) {
      const s = scroller(el, axis), page = s === document.scrollingElement;
      const r = page ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : s.getBoundingClientRect();
      const lo = axis === "x" ? x - r.left : y - r.top, hi = axis === "x" ? r.right - x : r.bottom - y, key = axis === "x" ? "scrollLeft" : "scrollTop";
      const was = s[key];
      if (lo >= 0 && lo < E) s[key] -= step(lo); else if (hi >= 0 && hi < E) s[key] += step(hi);
      if (s[key] !== was) moved = true;
    }
    return moved;
  }

  // Swallow the click that follows a drag, so dropping doesn't also open the item.
  function swallowClick() {
    const h = (e) => { e.stopPropagation(); e.preventDefault(); };
    addEventListener("click", h, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", h, { capture: true }), 0);
  }

  let active = null; // the one pointer drag going on: { cancel }
  addEventListener("keydown", (e) => { if (active && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); active.cancel(); } }, true);
  document.addEventListener("touchmove", (e) => { if (active) e.preventDefault(); }, { passive: false });

  // Pointer tracking for items matching `selector` inside `root`: h.start(el, x, y) (return false to refuse),
  // h.move(x, y), h.end(dropped) (dropped is false when cancelled).
  function track(root, selector, h) {
    root.addEventListener("contextmenu", (e) => { if (e.target.closest(selector) && (active || e.pointerType === "touch")) e.preventDefault(); });
    root.addEventListener("pointerdown", (e) => {
      const el = e.target.closest(selector);
      if (!el || !root.contains(el) || active || (e.pointerType === "mouse" && e.button !== 0) || e.target.closest(NO_DRAG)) return;
      const id = e.pointerId, x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === "touch";
      let x = x0, y = y0, begun = false, raf = 0;
      const timer = touch ? setTimeout(() => begin(), 300) : 0;
      const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", cx); active = null; };
      const tick = () => { if (edgeScroll(root, x, y)) h.move(x, y); raf = requestAnimationFrame(tick); };
      function begin() {
        if (h.start(el, x0, y0) === false) return stop();
        begun = true; active = { cancel: () => { stop(); h.end(false); addEventListener("pointerup", (ev) => { if (ev.pointerId === id) swallowClick(); }, { once: true }); } };
        try { el.setPointerCapture(id); } catch (err) { /* the pointer is already gone */ }
        if (x !== x0 || y !== y0) h.move(x, y);
        raf = requestAnimationFrame(tick);
      }
      function mv(ev) {
        if (ev.pointerId !== id) return; x = ev.clientX; y = ev.clientY;
        if (begun) { ev.preventDefault(); h.move(x, y); return; }
        const far = Math.hypot(x - x0, y - y0);
        if (touch) { if (far > 8) stop(); } else if (far > 5) begin();
      }
      function up(ev) { if (ev.pointerId !== id) return; const was = begun; stop(); if (was) { swallowClick(); h.end(true); } }
      function cx(ev) { if (ev.pointerId !== id) return; const was = begun; stop(); if (was) h.end(false); }
      addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", cx);
    });
  }

  // Cards in columns (a board): drag a card to another place or column.
  // opts: item, list (selectors), label(card), where(list), onDrop({ card, list, prev, next, by })
  function sortable(root, opts) {
    const lists = () => [...root.querySelectorAll(opts.list)];
    const cards = (list) => [...list.querySelectorAll(opts.item)];
    const all = () => [...root.querySelectorAll(opts.item)];
    const pos = (card) => { const l = card.closest(opts.list), cs = cards(l); return `${opts.where(l)}, ${cs.indexOf(card) + 1} of ${cs.length}`; };
    const put = (card, list, before) => { if (card.parentElement === list && card.nextElementSibling === before) return; flip(all().filter((c) => c !== card), () => list.insertBefore(card, before)); };
    let d = null;

    function lift(card, by) {
      d = { card, by, home: [card.parentElement, card.nextElementSibling] };
      card.classList.add(by === "key" ? "dnd-held" : "dnd-slot"); root.classList.add("dnd-on");
      say(`Picked up ${opts.label(card)}, in ${pos(card)}.${by === "key" ? " Arrow keys move it, Space drops it, Escape puts it back." : ""}`);
    }
    function settle(dropped) {
      const { card, by, home, ghost } = d; d = null;
      lists().forEach((l) => l.classList.remove("dnd-over")); root.classList.remove("dnd-on");
      if (!dropped) put(card, home[0], home[1]);
      const done = () => { card.classList.remove("dnd-slot", "dnd-held"); ghost?.remove(); };
      if (ghost && !reduce()) {
        const r = card.getBoundingClientRect();
        ghost.animate([{ transform: ghost.style.transform }, { transform: `translate3d(${r.left}px, ${r.top}px, 0)` }], { duration: 180, easing: EASE_OUT(), fill: "forwards" }).onfinish = done;
      } else done();
      if (by === "key") card.focus({ preventScroll: true });
      const moved = card.parentElement !== home[0] || card.nextElementSibling !== home[1];
      if (!dropped) return say(`Put back. ${opts.label(card)} is in ${pos(card)}.`);
      if (!moved) return say(`Dropped ${opts.label(card)} where it was.`);
      say(`Dropped ${opts.label(card)} in ${pos(card)}.`);
      const list = card.closest(opts.list), cs = cards(list), i = cs.indexOf(card);
      opts.onDrop({ card, list, prev: cs[i - 1] || null, next: cs[i + 1] || null, by });
    }

    track(root, opts.item, {
      start(card, x, y) {
        const r = card.getBoundingClientRect(), g = card.cloneNode(true);
        g.classList.add("dnd-ghost"); g.removeAttribute("id"); g.removeAttribute("tabindex"); g.setAttribute("aria-hidden", "true");
        g.style.width = `${r.width}px`; g.style.height = `${r.height}px`; g.style.transform = `translate3d(${r.left}px, ${r.top}px, 0)`;
        document.body.append(g);
        lift(card, "pointer"); d.ghost = g; d.off = [x - r.left, y - r.top];
      },
      move(x, y) {
        d.ghost.style.transform = `translate3d(${x - d.off[0]}px, ${y - d.off[1]}px, 0)`;
        // The column under the pointer, or the nearest one when it's in a gap between columns.
        const dist = (l) => { const r = l.getBoundingClientRect(); return x < r.left ? r.left - x : x > r.right ? x - r.right : 0; };
        const list = lists().reduce((a, l) => (a && dist(a) <= dist(l) ? a : l), null);
        lists().forEach((l) => l.classList.toggle("dnd-over", l === list));
        if (!list) return;
        const before = cards(list).filter((c) => c !== d.card).find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
        put(d.card, list, before);
      },
      end: settle,
    });

    root.addEventListener("keydown", (e) => {
      const card = e.target.closest?.(opts.item); if (!card || !root.contains(card)) return;
      if (!d) {
        if (e.key === " ") { e.preventDefault(); e.stopPropagation(); lift(card, "key"); }
        else if (e.key === "Enter") { e.preventDefault(); card.click(); }
        return;
      }
      if (d.by !== "key" || d.card !== card) return;
      const list = card.closest(opts.list), ls = lists(), cs = cards(list), i = cs.indexOf(card), k = e.key;
      if (k === " " || k === "Enter") { e.preventDefault(); e.stopPropagation(); return settle(true); }
      if (k === "Escape" || k === "Tab") { if (k === "Escape") e.preventDefault(); e.stopPropagation(); return settle(false); }
      let to = null;
      if (k === "ArrowUp" && i > 0) to = [list, cs[i - 1]];
      else if (k === "ArrowDown" && i < cs.length - 1) to = [list, cs[i + 1].nextElementSibling];
      else if (k === "ArrowLeft" || k === "ArrowRight") {
        const l2 = ls[ls.indexOf(list) + (k === "ArrowLeft" ? -1 : 1)];
        if (l2) { const c2 = cards(l2); to = [l2, c2[Math.min(i, c2.length)] || null]; }
      }
      if (!/^Arrow/.test(k)) return;
      e.preventDefault(); e.stopPropagation();
      if (!to) return say(`${opts.label(card)} can't go further that way.`);
      put(card, to[0], to[1]); card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce() ? "auto" : "smooth" });
      say(pos(card));
    });
  }

  window.siDrag = { track, sortable, say, flip, edgeScroll };
})();
