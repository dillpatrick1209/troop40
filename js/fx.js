// Visual effects for the Troop 40 site: scroll reveals, campfire sparks,
// tilting cards, button ripples, and the Scout Law water buttons + pop-ups.
// Anyone whose device asks for reduced motion gets a still version.
(() => {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  // Elements that rise into view on scroll. Keep in step with the
  // "Scroll reveal" rules in css/styles.css.
  const REVEAL = "main section:not(.hero):not(.page-hero) :is(h2, .container > p, .section-intro, .table-heading, table, blockquote, details, .card, .info, .event, .past-event, .photo-grid button, .law li, .subscribe, .calendar, .heritage-emblem, .heritage-text > p, .year-filter, .cta .container > *), .site-footer .footer-grid > div";

  // ---------- scroll progress bar, header, back-to-top, banner parallax ----------
  function initScroll() {
    const bar = document.createElement("div");
    bar.className = "scroll-progress";
    document.body.prepend(bar);

    const toTop = document.createElement("button");
    toTop.type = "button";
    toTop.className = "to-top";
    toTop.setAttribute("aria-label", "Back to top");
    toTop.innerHTML = "&#8593;";
    toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }));
    document.body.appendChild(toTop);

    const header = $(".site-header");
    const banner = $(".hero, .page-hero");
    const bannerContent = banner && $(".container", banner);
    let queued = false;
    const update = () => {
      queued = false;
      const y = window.scrollY;
      const max = root.scrollHeight - window.innerHeight;
      bar.style.setProperty("--progress", max > 0 ? Math.min(1, y / max).toFixed(4) : "0");
      if (header) header.classList.toggle("scrolled", y > 10);
      toTop.classList.toggle("show", y > 600);
      // Banner text drifts down and fades as you scroll past it
      if (!reduce && bannerContent) {
        const h = banner.offsetHeight;
        bannerContent.style.transform = y > 0 && y < h ? `translateY(${(y * 0.35).toFixed(1)}px)` : "";
        bannerContent.style.opacity = y > 0 && y < h ? Math.max(0, 1 - y / (h * 0.9)).toFixed(3) : "";
      }
    };
    window.addEventListener("scroll", () => {
      if (!queued) { queued = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // ---------- content rises into place as it scrolls into view ----------
  function countUp(el) {
    const to = Number(el.dataset.count);
    const from = Number(el.dataset.from || 0);
    if (!Number.isFinite(to)) return;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1400);
      el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function initReveal() {
    if (reduce || !root.classList.contains("fx")) return;
    const io = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((entry, i) => {
        const el = entry.target;
        io.unobserve(el);
        const delay = Math.min(i, 9) * 0.08; // things revealed together arrive one after another
        el.style.setProperty("--d", `${delay}s`);
        el.classList.add("in");
        $$("[data-count]", el).forEach(countUp);
        setTimeout(() => el.classList.add("done"), (delay + 1) * 1000);
      });
    }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });

    const register = (node) => {
      const found = node.matches(REVEAL) ? [node] : [];
      found.push(...node.querySelectorAll(REVEAL));
      for (const el of found) {
        if (el.dataset.fx) continue;
        el.dataset.fx = "1";
        io.observe(el);
      }
    };
    register(document.body);
    // Events and photos load after the page, so watch for them too
    new MutationObserver((mutations) => {
      for (const m of mutations) for (const n of m.addedNodes) if (n.nodeType === 1) register(n);
    }).observe(document.body, { childList: true, subtree: true });
    root.classList.add("fx-ready");
  }

  // ---------- campfire sparks rising through the banners ----------
  function initSparks() {
    if (reduce) return;
    for (const banner of $$(".hero, .page-hero")) {
      const box = document.createElement("div");
      box.className = "sparks";
      box.setAttribute("aria-hidden", "true");
      const count = banner.classList.contains("hero") ? 26 : 12;
      for (let i = 0; i < count; i++) {
        const spark = document.createElement("i");
        spark.className = "spark";
        spark.style.cssText = [
          `--x:${(Math.random() * 100).toFixed(1)}%`,
          `--s:${(2 + Math.random() * 4).toFixed(1)}px`,
          `--t:${(5 + Math.random() * 7).toFixed(1)}s`,
          `--delay:${(-Math.random() * 12).toFixed(1)}s`,
          `--drift:${Math.round(Math.random() * 90 - 45)}px`,
        ].join(";");
        box.appendChild(spark);
      }
      banner.insertBefore(box, $(".container", banner));
      const setRise = () => box.style.setProperty("--rise", `${banner.offsetHeight + 30}px`);
      setRise();
      window.addEventListener("resize", setRise);
    }
  }

  // ---------- glow that follows the mouse over the home banner ----------
  function initHeroGlow() {
    const hero = $(".hero");
    if (!hero || reduce) return;
    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = hero.getBoundingClientRect();
      hero.style.setProperty("--mx", `${e.clientX - r.left}px`);
      hero.style.setProperty("--my", `${e.clientY - r.top}px`);
      hero.classList.add("lit");
    });
    hero.addEventListener("pointerleave", () => hero.classList.remove("lit"));
  }

  // ---------- cards tilt toward the mouse ----------
  function initTilt() {
    if (reduce || !window.matchMedia("(hover: hover)").matches) return;
    for (const card of $$(".card")) {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.transform = `perspective(900px) rotateX(${((0.5 - py) * 12).toFixed(2)}deg) ` +
          `rotateY(${((px - 0.5) * 14).toFixed(2)}deg) translateY(-6px)`;
        card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        card.classList.add("tilting");
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("tilting");
        card.style.transform = "";
      });
    }
  }

  // ---------- ripple where buttons are pressed ----------
  function initRipple() {
    if (reduce) return;
    const targets = ".btn, .law-trait, .cal-nav button, .year-filter button, .event-actions a";
    document.addEventListener("pointerdown", (e) => {
      const el = e.target.closest(targets);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const ripple = document.createElement("span");
      ripple.className = "ripple";
      ripple.style.cssText = `--x:${e.clientX - r.left}px;--y:${e.clientY - r.top}px;` +
        `--r:${Math.max(r.width, r.height) * 2.4}px`;
      el.appendChild(ripple);
      ripple.addEventListener("animationend", () => ripple.remove());
    });
  }

  // ---------- Scout Law: splash + description pop-up ----------
  function splash(e, btn) {
    if (reduce) return;
    const r = btn.getBoundingClientRect();
    const x = e.detail ? e.clientX : r.left + r.width / 2; // keyboard clicks splash from the middle
    const y = e.detail ? e.clientY : r.top + r.height / 2;
    const color = getComputedStyle(btn.closest("li")).getPropertyValue("--fill").trim();
    for (let i = 0; i < 12; i++) {
      const drop = document.createElement("i");
      drop.className = "droplet";
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2; // mostly upward
      const dist = 28 + Math.random() * 52;
      drop.style.cssText = `left:${x}px;top:${y}px;--c:${color};` +
        `--dx:${(Math.cos(angle) * dist).toFixed(1)}px;--dy:${(Math.sin(angle) * dist).toFixed(1)}px;` +
        `--sz:${(4 + Math.random() * 5).toFixed(1)}px`;
      document.body.appendChild(drop);
      drop.addEventListener("animationend", () => drop.remove());
    }
  }

  function initScoutLaw() {
    const wrap = $(".law-wrap");
    if (!wrap) return;
    // The stylesheet draws a white copy of each name inside the water from data-label.
    // aria-label keeps screen readers from reading the name twice.
    $$(".law-trait", wrap).forEach((btn) => {
      const name = $(".label", btn).textContent.trim();
      btn.dataset.label = name;
      btn.setAttribute("aria-label", name);
    });
    const pop = document.createElement("div");
    pop.className = "law-pop";
    pop.id = "law-pop";
    pop.hidden = true;
    pop.tabIndex = -1;
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-labelledby", "law-pop-title");
    pop.innerHTML = '<button type="button" class="law-pop-close" aria-label="Close">&times;</button>' +
      '<p class="law-pop-kicker">A Scout is</p><h3 id="law-pop-title"></h3><div class="law-pop-body"></div>';
    wrap.appendChild(pop);
    const title = $("h3", pop);
    const body = $(".law-pop-body", pop);
    let current = null;
    let hideTimer = 0;

    // Put the pop-up under the trait, kept inside the page width, with its arrow on the trait
    function place(btn) {
      const w = wrap.getBoundingClientRect();
      const b = btn.getBoundingClientRect();
      const center = b.left - w.left + b.width / 2;
      const left = Math.max(0, Math.min(center - pop.offsetWidth / 2, w.width - pop.offsetWidth));
      pop.style.left = `${left}px`;
      pop.style.top = `${b.bottom - w.top + 14}px`;
      pop.style.setProperty("--arrow-x", `${center - left}px`);
    }

    function open(btn) {
      clearTimeout(hideTimer);
      if (current) current.setAttribute("aria-expanded", "false");
      current = btn;
      btn.setAttribute("aria-expanded", "true");
      const li = btn.closest("li");
      const name = $(".label", btn).textContent.trim();
      title.textContent = "";
      [...name].forEach((ch, i) => {
        const span = document.createElement("span");
        span.textContent = ch;
        span.style.setProperty("--i", i);
        title.appendChild(span);
      });
      const desc = $(".trait-desc", li);
      body.innerHTML = desc ? desc.innerHTML : "";
      pop.style.setProperty("--fill", getComputedStyle(li).getPropertyValue("--fill").trim());
      pop.hidden = false;
      pop.classList.remove("closing", "show");
      place(btn);
      void pop.offsetWidth; // restart the pop-in animation
      pop.classList.add("show");
      pop.focus({ preventScroll: true });
    }

    function close(returnFocus) {
      if (!current) return;
      const btn = current;
      current = null;
      btn.setAttribute("aria-expanded", "false");
      pop.classList.remove("show");
      pop.classList.add("closing");
      hideTimer = setTimeout(() => { pop.hidden = true; }, reduce ? 0 : 200);
      if (returnFocus) btn.focus();
    }

    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest(".law-trait");
      if (btn) {
        if (btn === current) close(false);
        else { open(btn); splash(e, btn); }
        return;
      }
      if (e.target.closest(".law-pop-close")) close(true);
    });
    document.addEventListener("click", (e) => { if (current && !wrap.contains(e.target)) close(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && current) close(true); });
    window.addEventListener("resize", () => { if (current) place(current); });
  }

  initScroll();
  initReveal();
  initSparks();
  initHeroGlow();
  initTilt();
  initRipple();
  initScoutLaw();
})();
