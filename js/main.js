// Troop 40 website scripts.
// Events and photos are added in Pages CMS (saved under content/). The GitHub
// workflow runs scripts/build.py, which turns them into data/events.json and
// data/slideshow.json for this script to read.
(() => {
  "use strict";

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const pad = (n) => String(n).padStart(2, "0");
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const todayIso = () => isoDate(new Date());
  const lastDay = (ev) => ev.end_date || ev.date;
  const isUpcoming = (ev) => lastDay(ev) >= todayIso(); // events stay "upcoming" through their last day
  const onDay = (ev, iso) => ev.date <= iso && iso <= lastDay(ev);
  const catSlug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "other";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Escape text from the CMS, turn web addresses into links and keep line breaks.
  const URL_RE = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;
  const richText = (text) => {
    const s = String(text ?? "");
    let out = "", last = 0;
    for (const m of s.matchAll(URL_RE)) {
      out += esc(s.slice(last, m.index)) +
        `<a href="${esc(m[0])}" target="_blank" rel="noopener">${esc(m[0])}</a>`;
      last = m.index + m[0].length;
    }
    return (out + esc(s.slice(last))).replace(/\n/g, "<br>");
  };

  const dtf = (opts) => new Intl.DateTimeFormat("en-US", opts);
  const MONTH_SHORT = dtf({ month: "short" });
  const DAY_LONG = dtf({ weekday: "short", month: "short", day: "numeric", year: "numeric" });

  function dateRange(ev) {
    const start = parseDate(ev.date);
    if (!ev.end_date) return DAY_LONG.format(start);
    const end = parseDate(ev.end_date);
    return DAY_LONG.formatRange ? DAY_LONG.formatRange(start, end)
      : `${DAY_LONG.format(start)} – ${DAY_LONG.format(end)}`;
  }

  // "7:00 PM – 8:30 PM" -> "7 PM", for the small calendar chips
  const shortTime = (t) => (t || "").split(" – ")[0].replace(":00", "");

  let eventsPromise;
  const loadEvents = () => {
    eventsPromise = eventsPromise || fetch("data/events.json", { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data) => data.events || []);
    return eventsPromise;
  };
  const loadError = (el, what) => {
    el.innerHTML = `<p class="empty">Sorry, ${what} couldn't be loaded right now. Please try again later.</p>`;
  };

  // Jump to #ev-... links once the content they point to has been added
  const scrollToHash = () => {
    if (!location.hash) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView();
  };

  // ---------- event cards ----------
  function badge(ev) {
    const start = parseDate(ev.date);
    const end = parseDate(lastDay(ev));
    const m1 = MONTH_SHORT.format(start);
    const m2 = MONTH_SHORT.format(end);
    if (!ev.end_date) {
      return `<div class="event-date"><span class="month">${m1}</span><span class="day">${start.getDate()}</span></div>`;
    }
    return `<div class="event-date multi"><span class="month">${m1 === m2 ? m1 : `${m1}–${m2}`}</span>` +
      `<span class="day">${start.getDate()}–${end.getDate()}</span></div>`;
  }

  const tag = (ev) => ev.category
    ? ` <span class="tag" data-cat="${catSlug(ev.category)}">${esc(ev.category)}</span>` : "";

  const eventHref = (ev) => (isUpcoming(ev) ? "events.html" : "past-events.html") + `#ev-${ev.id}`;

  function eventCard(ev, { full = true } = {}) {
    const meta = [dateRange(ev), ev.time, ev.location].filter(Boolean).map(esc).join(" &middot; ");
    const title = full ? esc(ev.title) : `<a href="${esc(eventHref(ev))}">${esc(ev.title)}</a>`;
    return `
      <article class="event" ${full ? `id="ev-${esc(ev.id)}"` : ""} data-cat="${catSlug(ev.category)}">
        ${badge(ev)}
        <div class="event-body">
          <h3>${title}${tag(ev)}</h3>
          <p class="event-meta">${meta}</p>
          ${full && ev.details ? `<p class="event-details">${richText(ev.details)}</p>` : ""}
          ${full ? `<p class="event-actions">
            <a href="${esc(ev.google)}" target="_blank" rel="noopener">+ Google Calendar</a>
            <a href="${esc(ev.ics)}" download>+ Apple / Outlook</a>
          </p>` : ""}
        </div>
      </article>`;
  }

  // ---------- home page: next three events ----------
  function initPreview() {
    const box = $("#upcoming-preview");
    if (!box) return;
    loadEvents().then((events) => {
      const next = events.filter(isUpcoming).slice(0, 3);
      box.innerHTML = next.length ? next.map((ev) => eventCard(ev, { full: false })).join("")
        : `<p class="empty">No upcoming events are posted yet. Check back soon!</p>`;
    }).catch(() => {
      box.innerHTML = `<p class="empty"><a href="events.html">See the troop calendar</a></p>`;
    });
  }

  // ---------- home page: rolling strip of past events ----------
  // Shows the placeholder cards in index.html until past events are logged.
  function initRoll() {
    const roll = $("#past-roll");
    if (!roll) return;
    const track = $(".roll-track", roll);
    const start = () => {
      const cards = [...track.children];
      if (!cards.length) return;
      // Repeat the cards to fill a wide screen, then double them so the loop is seamless.
      let set = cards.map((c) => c.outerHTML);
      while (set.length < 6) set = set.concat(cards.map((c) => c.outerHTML));
      const copy = set.map((h) => h.replace("<a ", '<a tabindex="-1" aria-hidden="true" '));
      track.innerHTML = set.join("") + copy.join("");
      roll.style.setProperty("--roll-time", `${set.length * 6}s`);
      roll.classList.add("rolling");
    };
    loadEvents().then((events) => {
      const past = events.filter((ev) => !isUpcoming(ev)).reverse().slice(0, 12);
      if (past.length) {
        track.innerHTML = past.map((ev) => {
          const p = (ev.photos || [])[0];
          const photo = p ? `<img src="${esc(encodeURI(p.thumb || p.src))}" alt="" loading="lazy">`
            : `<span aria-hidden="true">&#9978;</span>`;
          return `<a class="roll-card" href="${esc(eventHref(ev))}" data-cat="${catSlug(ev.category)}">` +
            `<div class="roll-photo">${photo}</div><div class="roll-text">` +
            `<span class="roll-date">${esc(dateRange(ev))}</span><h3>${esc(ev.title)}</h3></div></a>`;
        }).join("");
      }
    }).catch(() => {}).finally(start);
  }

  // ---------- calendar page ----------
  function initCalendarPage() {
    const cal = $("#calendar");
    const list = $("#upcoming-list");
    if (!cal || !list) return;

    // Subscribe links point at this site's own calendar.ics feed
    const feed = new URL("calendar.ics", location.href).href;
    const webcal = feed.replace(/^https?:/, "webcal:");
    $("#subscribe-apple").href = webcal;
    $("#subscribe-google").href = "https://calendar.google.com/calendar/render?cid=" + encodeURIComponent(webcal);
    $("#feed-url").textContent = feed;
    const copy = $("#copy-feed");
    copy.addEventListener("click", () => {
      navigator.clipboard.writeText(feed).then(() => {
        copy.textContent = "Copied!";
        setTimeout(() => { copy.textContent = "Copy link"; }, 2000);
      }).catch(() => {});
    });

    loadEvents().then((events) => {
      const upcoming = events.filter(isUpcoming);
      list.innerHTML = upcoming.length ? upcoming.map((ev) => eventCard(ev)).join("")
        : `<p class="empty">No upcoming events are posted yet. Check back soon!</p>`;
      buildCalendar(cal, events);
      scrollToHash();
    }).catch(() => {
      loadError(list, "events");
      loadError(cal, "the calendar");
    });
  }

  function buildCalendar(root, events) {
    const now = new Date();
    let view = new Date(now.getFullYear(), now.getMonth(), 1);
    // If nothing happens this month, open on the month of the next event
    const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const touchesMonth = (ev, key) => ev.date.slice(0, 7) <= key && lastDay(ev).slice(0, 7) >= key;
    const next = events.find(isUpcoming);
    if (next && !events.some((ev) => touchesMonth(ev, monthKey(view)))) {
      const d = parseDate(next.date);
      view = new Date(d.getFullYear(), d.getMonth(), 1);
    }

    root.innerHTML = `
      <div class="cal-header">
        <h3 class="cal-title" aria-live="polite"></h3>
        <div class="cal-nav">
          <button type="button" data-step="-1" aria-label="Previous month">&#8249;</button>
          <button type="button" data-step="0">Today</button>
          <button type="button" data-step="1" aria-label="Next month">&#8250;</button>
        </div>
      </div>
      <div class="cal-grid"></div>
      <div class="cal-day-panel" aria-live="polite" hidden></div>`;
    const title = $(".cal-title", root);
    const grid = $(".cal-grid", root);
    const panel = $(".cal-day-panel", root);
    const MONTH_YEAR = dtf({ month: "long", year: "numeric" });
    const DAY_FULL = dtf({ weekday: "long", month: "long", day: "numeric" });

    function draw() {
      const y = view.getFullYear();
      const m = view.getMonth();
      title.textContent = MONTH_YEAR.format(view);
      panel.hidden = true;
      const firstDow = new Date(y, m, 1).getDay();
      const days = new Date(y, m + 1, 0).getDate();
      const cells = Math.ceil((firstDow + days) / 7) * 7;
      const today = todayIso();
      let html = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .map((d) => `<div class="cal-dow">${d}</div>`).join("");
      for (let i = 0; i < cells; i++) {
        const d = new Date(y, m, 1 - firstDow + i);
        const iso = isoDate(d);
        const dayEvents = events.filter((ev) => onDay(ev, iso));
        const classes = ["cal-cell", d.getMonth() !== m && "other-month", iso === today && "today"]
          .filter(Boolean).join(" ");
        const n = dayEvents.length;
        const num = n
          ? `<button type="button" class="cal-num" data-date="${iso}" aria-label="${DAY_FULL.format(d)}, ${n} event${n > 1 ? "s" : ""}">${d.getDate()}` +
            `<span class="cal-dots">${dayEvents.map((ev) => `<i class="cal-dot" data-cat="${catSlug(ev.category)}"></i>`).join("")}</span></button>`
          : `<span class="cal-num">${d.getDate()}</span>`;
        const chips = dayEvents.map((ev) => {
          const time = ev.time && ev.date === iso ? `<b>${esc(shortTime(ev.time))}</b> ` : "";
          return `<a class="cal-chip${isUpcoming(ev) ? "" : " past"}" data-cat="${catSlug(ev.category)}" ` +
            `href="${esc(eventHref(ev))}" title="${esc(ev.title)}">${time}${esc(ev.title)}</a>`;
        }).join("");
        html += `<div class="${classes}">${num}${chips}</div>`;
      }
      grid.innerHTML = html;
    }

    root.addEventListener("click", (e) => {
      const step = e.target.closest("[data-step]");
      if (step) {
        const s = Number(step.dataset.step);
        view = s ? new Date(view.getFullYear(), view.getMonth() + s, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
        draw();
        grid.classList.remove("slide-next", "slide-prev"); // slide the new month in
        void grid.offsetWidth;
        grid.classList.add(s < 0 ? "slide-prev" : "slide-next");
        return;
      }
      const day = e.target.closest("button.cal-num");
      if (!day) return;
      const iso = day.dataset.date;
      grid.querySelectorAll(".selected").forEach((c) => c.classList.remove("selected"));
      day.parentElement.classList.add("selected");
      panel.innerHTML = `<h4>${DAY_FULL.format(parseDate(iso))}</h4>` + events.filter((ev) => onDay(ev, iso))
        .map((ev) => `<p><a href="${esc(eventHref(ev))}">${esc(ev.title)}</a>` +
          [ev.time, ev.location].filter(Boolean).map((x) => ` &middot; ${esc(x)}`).join("") + "</p>")
        .join("");
      panel.hidden = false;
    });

    draw();
  }

  // ---------- past events page ----------
  function initPastPage() {
    const list = $("#past-list");
    if (!list) return;
    const filter = $("#year-filter");
    const viewer = initLightbox();

    loadEvents().then((events) => {
      const past = events.filter((ev) => !isUpcoming(ev)).reverse(); // newest first
      if (!past.length) {
        list.innerHTML = `<p class="empty">No past events yet. Check back after our next adventure!</p>`;
        return;
      }
      const years = [...new Set(past.map((ev) => ev.date.slice(0, 4)))];

      function render(year) {
        const shown = year ? past.filter((ev) => ev.date.startsWith(year)) : past;
        let html = "";
        let current = "";
        for (const ev of shown) {
          const y = ev.date.slice(0, 4);
          if (y !== current) { html += `<h2 class="past-year">${y}</h2>`; current = y; }
          html += pastCard(ev);
        }
        list.innerHTML = html;
      }

      if (years.length > 1) {
        filter.innerHTML = [["", "All years"], ...years.map((y) => [y, y])]
          .map(([value, label]) => `<button type="button" data-year="${value}" aria-pressed="${value === ""}">${label}</button>`)
          .join("");
        filter.hidden = false;
        filter.addEventListener("click", (e) => {
          const b = e.target.closest("button");
          if (!b) return;
          filter.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          render(b.dataset.year);
        });
      }
      render("");
      scrollToHash();

      list.addEventListener("click", (e) => {
        const b = e.target.closest(".past-photos button");
        if (!b) return;
        const box = b.parentElement;
        if (b.dataset.step) {
          box.classList.add("manual");
          stepPhoto(box, Number(b.dataset.step));
        } else if (viewer) {
          const ev = past.find((x) => x.id === b.closest(".past-event").dataset.id);
          viewer.open(ev.photos, Number(box.dataset.index), ev.title, b);
        }
      });
      autoplayPhotos(list);
    }).catch(() => loadError(list, "past events"));
  }

  // Photo window on the left (cover photo first), write-up on the right.
  function pastCard(ev) {
    const photos = ev.photos || [];
    const many = photos.length > 1;
    const slides = photos.map((p, i) => {
      const src = esc(encodeURI(p.thumb || p.src));
      return `<img ${i ? "data-src" : "src"}="${src}" alt=""${i ? "" : ' class="active"'}>`; // the rest load when needed
    }).join("");
    const show = photos.length ? `
        <div class="past-photos" data-index="0">
          <button type="button" class="past-open" aria-label="Open photo 1 of ${photos.length} from ${esc(ev.title)}">${slides}</button>
          ${many ? `<button type="button" class="past-step prev" data-step="-1" aria-label="Previous photo">&#8249;</button>
          <button type="button" class="past-step next" data-step="1" aria-label="Next photo">&#8250;</button>
          <span class="past-count" aria-hidden="true">1 / ${photos.length}</span>` : ""}
        </div>` : "";
    return `
      <article class="past-event${show ? " has-photos" : ""}" id="ev-${esc(ev.id)}" data-id="${esc(ev.id)}" data-cat="${catSlug(ev.category)}">${show}
        <div class="past-text">
          <p class="past-date">${esc(dateRange(ev))}</p>
          <h3>${esc(ev.title)}${tag(ev)}</h3>
          ${ev.location ? `<p class="event-meta">${esc(ev.location)}</p>` : ""}
          ${ev.recap || ev.details ? `<p class="recap">${richText(ev.recap || ev.details)}</p>` : ""}
        </div>
      </article>`;
  }

  function stepPhoto(box, step) {
    const imgs = box.querySelectorAll(".past-open img");
    const load = (im) => { if (im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } };
    const i = (Number(box.dataset.index) + step + imgs.length) % imgs.length;
    box.dataset.index = i;
    load(imgs[i]);
    load(imgs[(i + 1) % imgs.length]); // get the next one ready
    imgs.forEach((im, j) => im.classList.toggle("active", j === i));
    const open = $(".past-open", box);
    open.setAttribute("aria-label", open.getAttribute("aria-label").replace(/photo \d+/, `photo ${i + 1}`));
    $(".past-count", box).textContent = `${i + 1} / ${imgs.length}`;
  }

  // Change photos every few seconds, but not while someone is looking closely,
  // has used the arrows, or has asked their device for less motion.
  function autoplayPhotos(list) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setInterval(() => {
      if (document.hidden || !$("#lightbox").hidden) return;
      list.querySelectorAll(".past-photos:not(.manual)").forEach((box) => {
        const r = box.getBoundingClientRect();
        const onScreen = r.bottom > 0 && r.top < innerHeight;
        if ($(".past-step", box) && onScreen && !box.matches(":hover, :focus-within")) stepPhoto(box, 1);
      });
    }, 4500);
  }

  // ---------- photo viewer ----------
  function initLightbox() {
    const box = $("#lightbox");
    if (!box) return null;
    const img = $("img", box);
    const caption = $("figcaption", box);
    const closeBtn = $(".lightbox-close", box);
    const prevBtn = $(".lightbox-prev", box);
    const nextBtn = $(".lightbox-next", box);
    let photos = [];
    let index = 0;
    let title = "";
    let opener = null;

    function show(i) {
      index = (i + photos.length) % photos.length;
      img.src = encodeURI(photos[index].src);
      img.classList.remove("swap"); // replay the zoom-in for each photo
      void img.offsetWidth;
      img.classList.add("swap");
      img.alt = `Photo ${index + 1} of ${photos.length} from ${title}`;
      caption.textContent = `${title} · ${index + 1} of ${photos.length}`;
      prevBtn.hidden = nextBtn.hidden = photos.length < 2;
      // Load the neighbours so arrowing through is instant
      [index + 1, index - 1].forEach((j) => {
        new Image().src = encodeURI(photos[(j + photos.length) % photos.length].src);
      });
    }
    function close() {
      box.hidden = true;
      document.body.style.overflow = "";
      img.removeAttribute("src");
      if (opener) opener.focus();
    }

    closeBtn.addEventListener("click", close);
    prevBtn.addEventListener("click", () => show(index - 1));
    nextBtn.addEventListener("click", () => show(index + 1));
    box.addEventListener("click", (e) => { if (e.target === box) close(); });
    document.addEventListener("keydown", (e) => {
      if (box.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft" && photos.length > 1) show(index - 1);
      else if (e.key === "ArrowRight" && photos.length > 1) show(index + 1);
      else if (e.key === "Tab") { // keep keyboard focus inside the viewer
        const buttons = [closeBtn, prevBtn, nextBtn].filter((b) => !b.hidden);
        const at = buttons.indexOf(document.activeElement);
        e.preventDefault();
        buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    });
    let touchX = null;
    box.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (touchX === null || photos.length < 2) return;
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
      touchX = null;
    });

    return {
      open(list, i, eventTitle, from) {
        photos = list;
        title = eventTitle;
        opener = from;
        box.hidden = false;
        document.body.style.overflow = "hidden";
        show(i);
        closeBtn.focus();
      },
    };
  }

  // ---------- home page slideshow ----------
  function initSlideshow() {
    const hero = $(".hero");
    const holder = $(".hero-slides");
    if (!hero || !holder) return;
    const pauseBtn = $(".hero-pause");

    fetch("data/slideshow.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : { photos: [] }))
      .then(({ photos = [] }) => {
        const srcs = photos.map((p) => (typeof p === "string" ? p : p && p.src)).filter(Boolean);
        if (!srcs.length) return;
        const slides = srcs.map(() => holder.appendChild(Object.assign(document.createElement("div"), { className: "hero-slide" })));
        const state = srcs.map(() => null); // null = not loaded, true = ready, false = broken
        let current = -1;
        let paused = false;

        const load = (i) => new Promise((resolve) => {
          if (state[i] !== null) return resolve(state[i]);
          const im = new Image();
          im.onload = () => {
            slides[i].style.backgroundImage = `url("${encodeURI(srcs[i])}")`;
            state[i] = true;
            resolve(true);
          };
          im.onerror = () => { state[i] = false; resolve(false); };
          im.src = encodeURI(srcs[i]);
        });

        async function show(i, tries = 0) {
          if (tries >= slides.length) return;
          if (!(await load(i))) { show((i + 1) % slides.length, tries + 1); return; }
          slides.forEach((s, j) => s.classList.toggle("active", j === i));
          current = i;
          hero.classList.add("has-slides");
          if (slides.length > 1) load((i + 1) % slides.length); // get the next one ready
        }

        show(0);
        if (slides.length < 2) return;
        setInterval(() => {
          if (!paused && !document.hidden) show((current + 1) % slides.length);
        }, 7000);
        if (pauseBtn) {
          pauseBtn.hidden = false;
          pauseBtn.addEventListener("click", () => {
            paused = !paused;
            pauseBtn.setAttribute("aria-pressed", String(paused));
            pauseBtn.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
          });
        }
      })
      .catch(() => {}); // no photos: the plain green banner stays
  }

  // ---------- Join page sign-up form ----------
  // Sends the form to Formspree in the background and shows the result on the page.
  function initSignup() {
    const form = $(".signup");
    if (!form) return;
    const status = $(".form-status", form);
    const button = $("button[type=submit]", form);
    const say = (text, kind) => { status.textContent = text; status.className = `form-status ${kind || ""}`; };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (form.action.includes("YOUR_FORM_ID")) {
        say("The sign-up form isn't connected yet. Please email RVCTroop40scouts@gmail.com instead.", "error");
        return;
      }
      button.disabled = true;
      say("Sending\u2026");
      try {
        const res = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(res.statusText);
        form.reset();
        say("Thanks! Your sign-up was sent. A troop leader will be in touch soon.", "ok");
      } catch (err) {
        say("Something went wrong sending the form. Please try again, or email RVCTroop40scouts@gmail.com.", "error");
      }
      button.disabled = false;
    });
  }

  // ---------- every page ----------
  document.addEventListener("DOMContentLoaded", () => {
    const toggle = $(".nav-toggle");
    const links = $(".nav-links");
    if (toggle && links) {
      toggle.addEventListener("click", () => {
        const open = links.classList.toggle("open");
        toggle.setAttribute("aria-expanded", open);
      });
    }
    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();

    initSlideshow();
    initPreview();
    initRoll();
    initCalendarPage();
    initPastPage();
    initSignup();
  });
})();
