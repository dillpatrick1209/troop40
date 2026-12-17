// Visual effects for the Troop 40 site: scroll reveals, campfire sparks,
// tilting cards, button ripples, and the Scout Law description window.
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
    const targets = ".btn, .cal-nav button, .year-filter button, .event-actions a";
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

  // ---------- Scout Law: description window that opens under the traits ----------
  function initScoutLaw() {
    const wrap = $(".law-wrap");
    if (!wrap) return;
    const panel = document.createElement("div");
    panel.className = "law-panel";
    panel.id = "law-panel";
    panel.innerHTML =
      '<div class="law-panel-inner"><div class="law-panel-card" role="region" aria-labelledby="law-panel-title">' +
      '<button type="button" class="law-panel-close" aria-label="Close description">&times;</button>' +
      '<div class="law-panel-content" aria-live="polite"><p class="law-panel-kicker">A Scout is</p>' +
      '<h3 id="law-panel-title"></h3><div class="law-panel-body"></div></div></div></div>';
    wrap.appendChild(panel);
    const card = $(".law-panel-card", panel);
    const content = $(".law-panel-content", panel);
    const title = $("h3", panel);
    const body = $(".law-panel-body", panel);
    let current = null;

    // Point the window's arrow at the chosen trait
    function aim(btn) {
      const b = btn.getBoundingClientRect();
      card.style.setProperty("--arrow-x", `${b.left + b.width / 2 - wrap.getBoundingClientRect().left}px`);
    }

    function open(btn) {
      const wasOpen = Boolean(current);
      if (current) current.setAttribute("aria-expanded", "false");
      current = btn;
      btn.setAttribute("aria-expanded", "true");
      title.textContent = $(".label", btn).textContent.trim();
      const desc = $(".trait-desc", btn.closest("li"));
      body.innerHTML = desc ? desc.innerHTML : "";
      if (wasOpen) {
        aim(btn); // the arrow glides over to the new trait
      } else {
        card.classList.add("snap"); // on first open the arrow starts on the trait
        aim(btn);
        void card.offsetWidth;
        card.classList.remove("snap");
      }
      content.classList.remove("swap");
      void content.offsetWidth; // restart the fade for the new text
      content.classList.add("swap");
      panel.classList.add("open");
      // If the window opens past the bottom of the screen, scroll just enough to show it
      if (!wasOpen) {
        setTimeout(() => {
          if (current !== btn) return;
          const over = panel.getBoundingClientRect().bottom - window.innerHeight;
          if (over > 0) window.scrollBy({ top: over + 16, behavior: reduce ? "auto" : "smooth" });
        }, reduce ? 0 : 470);
      }
    }

    function close(returnFocus) {
      if (!current) return;
      const btn = current;
      current = null;
      btn.setAttribute("aria-expanded", "false");
      panel.classList.remove("open");
      if (returnFocus) btn.focus();
    }

    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest(".law-trait");
      if (btn) {
        if (btn === current) close(false);
        else open(btn);
        return;
      }
      if (e.target.closest(".law-panel-close")) close(true);
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && current) close(true); });
    window.addEventListener("resize", () => { if (current) aim(current); });
  }

  initScroll();
  initReveal();
  initSparks();
  initHeroGlow();
  initTilt();
  initRipple();
  initScoutLaw();
})();
