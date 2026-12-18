function normalizeLabel(value = "") {
  return String(value)
    .replace(/\u00a0/g, " ")
    .replace(/^\s*\d+(?:\.\d+)*[.)]?\s*/, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .trim()
    .replace(/\s+/g, "-");
}

function decodeFragment(value) {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

export function connectTableOfContents(tocSelector, contentSelector) {
  const toc = document.querySelector(tocSelector);
  const content = document.querySelector(contentSelector);
  if (!toc || !content) return;

  const headings = [...content.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  const targets = new Map();
  const usedIds = new Set();

  headings.forEach((heading, index) => {
    const label = heading.textContent || "";
    const normalizedLabel = normalizeLabel(label);
    const baseId = normalizedLabel || `section-${index + 1}`;
    let id = baseId;
    let suffix = 2;

    while (usedIds.has(id)) id = `${baseId}-${suffix++}`;
    usedIds.add(id);
    heading.id = id;
    heading.style.scrollMarginTop = "110px";

    if (normalizedLabel) {
      if (!targets.has(normalizedLabel)) targets.set(normalizedLabel, id);
      targets.set(normalizeLabel(id), id);
    }
  });

  const makeLink = (link, label) => {
    const href = link.getAttribute("href") || "";
    const fragment = href.includes("#") ? href.slice(href.lastIndexOf("#") + 1) : "";
    const fragmentLabel = normalizeLabel(decodeFragment(fragment));
    const linkLabel = normalizeLabel(label || link.textContent || "");
    const targetId = targets.get(fragmentLabel) || targets.get(linkLabel);

    if (!targetId) return false;

    link.setAttribute("href", `#${encodeURIComponent(targetId)}`);
    link.style.pointerEvents = "auto";
    link.style.cursor = "pointer";
    return true;
  };

  toc.querySelectorAll("a").forEach((link) => makeLink(link));

  // Some CMS table-of-contents entries arrive as plain list text or paragraphs.
  // Turn matching entries into real anchors so they work with mouse and keyboard.
  toc.querySelectorAll("li, p, h3, h4").forEach((entry) => {
    if (entry.querySelector("a")) return;

    const label = entry.textContent || "";
    const targetId = targets.get(normalizeLabel(label));
    if (!targetId) return;

    const link = document.createElement("a");
    link.setAttribute("href", `#${encodeURIComponent(targetId)}`);
    link.style.pointerEvents = "auto";
    link.style.cursor = "pointer";
    while (entry.firstChild) link.appendChild(entry.firstChild);
    entry.appendChild(link);
  });
}
