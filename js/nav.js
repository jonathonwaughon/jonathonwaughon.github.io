/* =========================================================
   SITE NAVIGATION: the sidebar on every page is built from this.

   Top-level items are PAGES; their children are sections on that page.

   Links are written relative to the site root, so the same list
   works from any page:
     "#about"           a section on the homepage
     "resume/"          another page
     "resume/#skills"   a section on another page

   Any item can have `children`, nested as deep as you like.
   `childrenFrom: "projects"` fills the children in from
   content/projects.json instead (one subtab per project).
   ========================================================= */
window.SITE_NAV = [
  {
    label: "Home", href: "#home",
    children: [
      {
        label: "About", href: "#about",
        children: [
          { label: "Background", href: "#background" },
        ],
      },
      { label: "Contact", href: "#contact" },
    ],
  },
  { label: "Projects", href: "projects/", childrenFrom: "projects" },
  {
    label: "Resume", href: "resume/",
    children: [
      { label: "Education", href: "resume/#education" },
      { label: "Skills", href: "resume/#skills" },
      { label: "Experience", href: "resume/#experience" },
      { label: "Leadership", href: "resume/#projects" },
    ],
  },
  { label: "Reviews", href: "reviews/" },
];

/* ---------- projects (content/projects.json) ----------
   Shared by the sidebar and the projects page, so the file is fetched once. */
(() => {
  let promise = null;
  // resolves to the list of projects, or null if the file couldn't load
  window.loadProjects = () => {
    if (!promise) {
      const url = (document.body.dataset.root || "") + "content/projects.json";
      promise = fetch(url, { cache: "no-cache" })
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then((d) => (Array.isArray(d.projects) ? d.projects : []))
        .catch((err) => {
          console.warn("Couldn't load " + url + " (opening the page from disk? use a local server)", err);
          return null;
        });
    }
    return promise;
  };
  // the card's id on the projects page, e.g. "project-portfolio" (from "id", else "title", else its number)
  window.projectAnchor = (p, i) => {
    const slug = String(p.id || p.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return "project-" + (slug || i + 1);
  };
  // the name shown in the sidebar
  window.projectLabel = (p, i) => (p.title && p.title.trim()) || "Project " + (i + 1);
  // a project with an "id" has its own page at projects/<id>/ (that folder must exist; see README)
  window.projectId = (p) => String(p.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  // where the sidebar subtab points, relative to the site root
  window.projectHref = (p, i) => {
    const id = window.projectId(p);
    return id ? "projects/" + id + "/" : "projects/#" + window.projectAnchor(p, i);
  };
})();
