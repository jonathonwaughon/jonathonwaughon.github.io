/* =========================================================
   PROJECTS PAGE: one card per entry in content/projects.json.
   Blank fields are simply left out, so half-filled entries look fine.
   (The sidebar's project subtabs come from the same file; see js/nav.js.)
   ========================================================= */
(() => {
  const list = document.getElementById("projectList");
  if (!list) return;
  const ROOT = document.body.dataset.root || "";

  // skill ids -> display names, from content/skills.json (optional)
  const skillNames = fetch(ROOT + "content/skills.json", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : {}))
    .then((d) => {
      const names = {};
      (d.groups || []).forEach((g) => (g.skills || []).forEach((s) => { if (s && s.id) names[s.id] = s.name; }));
      return names;
    })
    .catch(() => ({}));

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const has = (v) => typeof v === "string" && v.trim() !== "";

  // "2026-05" -> "May 2026"; anything else is shown as written ("present", "Summer 2025", ...)
  function prettyDate(s) {
    const m = /^(\d{4})-(\d{1,2})$/.exec((s || "").trim());
    if (!m) return (s || "").trim();
    const d = new Date(+m[1], +m[2] - 1, 1);
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }

  function card(p, i, names) {
    const art = el("article", "card project reveal");
    art.id = window.projectAnchor(p, i);
    art.style.setProperty("--d", Math.min(i, 6) * 80 + "ms");

    const top = el("div", "project-top");
    if (has(p.category)) top.appendChild(el("span", "project-cat", p.category));
    const dates = [p.startdate, p.enddate].filter(has).map(prettyDate);
    if (dates.length) top.appendChild(el("span", "project-dates", dates.join(" – ")));
    if (top.childNodes.length) art.appendChild(top);

    art.appendChild(el("h2", "", has(p.title) ? p.title : window.projectLabel(p, i)));
    if (has(p.shortsummary)) art.appendChild(el("p", "project-short", p.shortsummary));

    if (has(p.image)) {
      const img = el("img", "project-img");
      img.src = /^(https?:)?\/\//.test(p.image) ? p.image : ROOT + p.image;
      img.alt = "";
      img.loading = "lazy";
      art.appendChild(img);
    }
    if (has(p.longsummary)) art.appendChild(el("p", "project-long", p.longsummary));

    const details = (Array.isArray(p.details) ? p.details : []).filter(has);
    if (details.length) {
      const ul = el("ul", "project-details");
      details.forEach((d) => ul.appendChild(el("li", "", d)));
      art.appendChild(ul);
    }

    const skills = (Array.isArray(p.skills) ? p.skills : []).filter(has);
    if (skills.length) {
      const tags = el("div", "project-tags");
      skills.forEach((s) => tags.appendChild(el("span", "project-tag", names[s] || s)));
      art.appendChild(tags);
    }

    const links = p.links || {};
    const btns = el("div", "project-links");
    if (has(links.live)) btns.appendChild(Object.assign(el("a", "btn btn-primary", "View it"), { href: links.live }));
    if (has(links.code)) btns.appendChild(Object.assign(el("a", "btn btn-outline", "Code"), { href: links.code }));
    if (btns.childNodes.length) art.appendChild(btns);

    // nothing filled in yet
    if (art.childNodes.length === 1) art.appendChild(el("p", "project-soon", "Details coming soon."));
    return art;
  }

  Promise.all([window.loadProjects(), skillNames]).then(([projects, names]) => {
    list.removeAttribute("aria-busy");
    if (!projects) { list.appendChild(el("p", "project-soon", "Projects couldn't load right now.")); return; }
    if (!projects.length) { list.appendChild(el("p", "project-soon", "Projects are coming soon.")); return; }
    projects.forEach((p, i) => list.appendChild(card(p, i, names)));

    // fade cards in as they scroll into view (instantly with reduced motion / calm mode)
    const cards = list.querySelectorAll(".reveal");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.classList.contains("calm");
    if ("IntersectionObserver" in window && !still) {
      const io = new IntersectionObserver((entries) => entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      }), { threshold: 0.1 });
      cards.forEach((c) => io.observe(c));
    } else {
      cards.forEach((c) => c.classList.add("in"));
    }

    // the cards didn't exist when the page loaded, so jump to #project-x now
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) { target.classList.add("in"); target.scrollIntoView(); }
    document.dispatchEvent(new Event("projectsrendered")); // lets the sidebar track the new cards
  });
})();
