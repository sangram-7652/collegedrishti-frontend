import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const apiBaseUrl = "https://api.collegedrishti.com/api";
const siteUrl = "https://collegedrishti.com";
const distDirectory = path.resolve("dist");
const templatePath = path.join(distDirectory, "index.html");
const collegeSearchTitle =
  "College Search – Find the Best Colleges & Universities | College Drishti";
const collegeSearchDescription =
  "Explore and compare colleges in India with College Drishti. Find colleges based on courses, fees, location, eligibility, and admission details.";

function escapeHtml(value = "") {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function plainText(value = "") {
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function metaTag(attribute, value, content) {
  return `<meta ${attribute}="${value}" content="${escapeHtml(content)}">`;
}

function formattedDate(value) {
  if (!value) return "";
  const date = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN");
}

function jsonLd(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

function withRootMarkup(templateHtml, markup) {
  const rootPattern = /<div id="root"><\/div>/i;
  if (!rootPattern.test(templateHtml)) {
    throw new Error("Could not find the React root in dist/index.html.");
  }
  return templateHtml.replace(rootPattern, `<div id="root">${markup}</div>`);
}

const [template, response] = await Promise.all([
  readFile(templatePath, "utf8"),
  fetch(`${apiBaseUrl}/blogs`),
]);

if (!response.ok) {
  throw new Error(
    `Could not fetch blogs for prerendering: HTTP ${response.status}`,
  );
}

const result = await response.json();
if (!result.success || !Array.isArray(result.data)) {
  throw new Error(
    "Blog API returned an invalid response; metadata pages were not generated.",
  );
}

const collegeSearchHtml = template
  .replace(/<title>.*?<\/title>/is, "")
  .replace(
    "</head>",
    `    <title>${escapeHtml(collegeSearchTitle)}</title>\n` +
      `    ${metaTag("name", "description", collegeSearchDescription)}\n` +
      `    <link rel="canonical" href="${siteUrl}/CollegeSearchPage">\n` +
      `    ${metaTag("property", "og:title", collegeSearchTitle)}\n` +
      `    ${metaTag("property", "og:description", collegeSearchDescription)}\n` +
      `    ${metaTag("property", "og:url", `${siteUrl}/CollegeSearchPage`)}\n` +
      `    ${metaTag("name", "twitter:title", collegeSearchTitle)}\n` +
      `    ${metaTag("name", "twitter:description", collegeSearchDescription)}\n` +
      "  </head>",
  );
const collegeSearchDirectory = path.join(distDirectory, "CollegeSearchPage");
await mkdir(collegeSearchDirectory, { recursive: true });
await writeFile(
  path.join(collegeSearchDirectory, "index.html"),
  collegeSearchHtml,
);

const blogListingHtml = result.data
  .filter((blog) => typeof blog.slug === "string" && blog.title)
  .slice(0, 9)
  .map((blog) => {
    const description = plainText(blog.meta_dis);
    const image = blog.image ? new URL(blog.image, siteUrl).href : "";
    return `<article class="blog-card">
      <a href="/blog/${encodeURIComponent(blog.slug)}">
        ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(blog.title)}" loading="lazy">` : ""}
        <h2>${escapeHtml(blog.title)}</h2>
        ${description ? `<p>${escapeHtml(description)}</p>` : ""}
        ${blog.created_at ? `<time datetime="${escapeHtml(String(blog.created_at).slice(0, 10))}">Published on ${escapeHtml(formattedDate(blog.created_at))}</time>` : ""}
      </a>
    </article>`;
  })
  .join("\n");
const listingCanonical = `${siteUrl}/blogs`;
const listingTags = [
  "<title>Latest Blogs &amp; Videos | College Drishti</title>",
  metaTag(
    "name",
    "description",
    "Explore the latest education, university, course, and career guides from College Drishti.",
  ),
  `<link rel="canonical" href="${listingCanonical}">`,
].join("\n    ");
const listingMarkup = `<main class="prerendered-blog-listing">
  <h1>Latest Blogs &amp; Videos</h1>
  <section aria-label="Latest blogs">${blogListingHtml}</section>
</main>
<style>
  .prerendered-blog-listing{max-width:1280px;margin:0 auto;padding:3rem 1rem;font-family:Arial,sans-serif;color:#102a43}
  .prerendered-blog-listing>h1{text-align:center;font-size:2rem;margin:0 0 2rem}
  .prerendered-blog-listing section{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:1.5rem}
  .blog-card{overflow:hidden;border:1px solid #e5e7eb;border-radius:12px;background:#fff}
  .blog-card a{display:block;height:100%;color:inherit;text-decoration:none;padding-bottom:1rem}
  .blog-card img{width:100%;height:220px;object-fit:cover}
  .blog-card h2,.blog-card p,.blog-card time{display:block;margin:1rem 1rem 0}
  .blog-card h2{font-size:1.25rem;line-height:1.4}
  .blog-card p{color:#475569;line-height:1.5}
  .blog-card time{font-size:.9rem;color:#64748b}
</style>`;
const listingHtml = withRootMarkup(
  template
    .replace(/<title>.*?<\/title>/is, "")
    .replace("</head>", `    ${listingTags}\n  </head>`),
  listingMarkup,
);
const listingDirectory = path.join(distDirectory, "blogs");
await mkdir(listingDirectory, { recursive: true });
await writeFile(path.join(listingDirectory, "index.html"), listingHtml);
const singularListingDirectory = path.join(distDirectory, "blog");
await mkdir(singularListingDirectory, { recursive: true });
await writeFile(path.join(singularListingDirectory, "index.html"), listingHtml);

for (const blog of result.data) {
  if (
    typeof blog.slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(blog.slug) ||
    !blog.title
  )
    continue;

  const title = String(blog.title);
  const description = plainText(blog.meta_dis) || title;
  const canonical = `${siteUrl}/blog/${encodeURIComponent(blog.slug)}`;
  const image = blog.image ? new URL(blog.image, siteUrl).href : "";
  const publishedDate = blog.created_at
    ? String(blog.created_at).slice(0, 10)
    : undefined;
  const author = {
    "@type": "Organization",
    name: "College Drishti",
    url: siteUrl,
  };
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: title,
    description,
    mainEntityOfPage: canonical,
    author,
    publisher: {
      "@type": "Organization",
      name: "College Drishti",
      url: siteUrl,
      logo: `${siteUrl}/logo.png`,
    },
    ...(publishedDate ? { datePublished: publishedDate } : {}),
    ...(image ? { image: [image] } : {}),
  };
  const tags = [
    `<title>${escapeHtml(title)} | College Drishti</title>`,
    metaTag("name", "description", description),
    metaTag(
      "name",
      "keywords",
      Array.isArray(blog.tags) ? blog.tags.join(", ") : blog.tags || "",
    ),
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    metaTag("property", "og:type", "article"),
    metaTag("property", "og:site_name", "College Drishti"),
    metaTag("property", "og:title", title),
    metaTag("property", "og:description", description),
    metaTag("property", "og:url", canonical),
    ...(image
      ? [
          metaTag("property", "og:image", image),
          metaTag("property", "og:image:alt", title),
        ]
      : []),
    metaTag("name", "twitter:card", "summary_large_image"),
    metaTag("name", "twitter:title", title),
    metaTag("name", "twitter:description", description),
    ...(image ? [metaTag("name", "twitter:image", image)] : []),
  ].join("\n    ");

  const articleMarkup = `<main class="prerendered-blog-article">
  <article>
    <header>
      <h1>${escapeHtml(title)}</h1>
      ${publishedDate ? `<p><time datetime="${escapeHtml(publishedDate)}">Published on ${escapeHtml(formattedDate(blog.created_at))}</time></p>` : ""}
      ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}">` : ""}
      ${blog.meta_dis ? `<div class="blog-description">${blog.meta_dis}</div>` : ""}
      ${blog.table_con ? `<nav aria-label="Table of contents"><h2>Table of Contents</h2>${blog.table_con}</nav>` : ""}
    </header>
    ${blog.content ? `<div class="blog-content">${blog.content}</div>` : ""}
  </article>
</main>`;
  const html = withRootMarkup(
    template
      .replace(/<title>.*?<\/title>/is, "")
      .replace(
        "</head>",
        `    ${tags}\n    <script type="application/ld+json">${jsonLd(structuredData)}</script>\n  </head>`,
      ),
    articleMarkup,
  );
  const outputDirectory = path.join(distDirectory, "blog", blog.slug);
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "index.html"), html);
}

console.log(
  `Prerendered the blog listing and ${result.data.length} blog pages.`,
);
