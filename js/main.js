// Mobile menu, footer year, past-event hiding and home-page event preview
document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
    });
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const isUpcoming = (el) => {
    const d = el.dataset.date;
    return !d || new Date(d + "T00:00:00") >= today;
  };

  // Events page: hide events whose date has passed
  const events = document.querySelectorAll(".event[data-date]");
  if (events.length) {
    let shown = 0;
    events.forEach((el) => {
      if (isUpcoming(el)) shown++;
      else el.hidden = true;
    });
    const none = document.getElementById("no-events");
    if (none && shown === 0) none.hidden = false;
  }

  // Home page: copy the next 3 upcoming events from events.html
  const preview = document.getElementById("upcoming-preview");
  if (preview) {
    fetch("events.html")
      .then((r) => r.text())
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const next = [...doc.querySelectorAll(".event[data-date]")]
          .filter(isUpcoming)
          .sort((a, b) => a.dataset.date.localeCompare(b.dataset.date))
          .slice(0, 3);
        if (!next.length) {
          preview.innerHTML = "<p>No upcoming events posted yet. Check back soon!</p>";
          return;
        }
        next.forEach((el) => preview.appendChild(document.importNode(el, true)));
      })
      .catch(() => {
        preview.innerHTML = '<p><a href="events.html">View our upcoming events</a></p>';
      });
  }
});
