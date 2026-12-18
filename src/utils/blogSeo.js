export const SITE_URL = "https://collegedrishti.com";
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const ORGANIZATION_LOGO = `${SITE_URL}/assets/logo-DghpCCbP.png`;

function decodeEntities(value = "") {
  return String(value)
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) =>
      String.fromCodePoint(parseInt(code, 16)),
    );
}

function plainText(html = "") {
  return decodeEntities(String(html).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
      character
    ],
  );
}

function getFaqSection(content = "") {
  const headingPattern = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let headingMatch;

  while ((headingMatch = headingPattern.exec(content))) {
    if (!/frequently\s+asked\s+questions|\bfaqs?\b/i.test(plainText(headingMatch[2]))) {
      continue;
    }

    const sectionStart = headingMatch.index;
    const sectionContentStart = headingPattern.lastIndex;
    const remainingContent = content.slice(sectionContentStart);
    const sectionHeadingPattern = /<h([1-2])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
    let nextSectionHeading;
    let sectionHeadingMatch;
    while ((sectionHeadingMatch = sectionHeadingPattern.exec(remainingContent))) {
      if (plainText(sectionHeadingMatch[2])) {
        nextSectionHeading = sectionHeadingMatch;
        break;
      }
    }
    const sectionEnd = nextSectionHeading
      ? sectionContentStart + nextSectionHeading.index
      : content.length;
    const sectionHtml = content.slice(sectionContentStart, sectionEnd);
    const questionPattern = /<h([3-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
    const headings = [...sectionHtml.matchAll(questionPattern)];
    const questions = [];

    headings.forEach((match, index) => {
      const question = plainText(match[2]).replace(/^\d+[.)]\s*/, "").trim();
      if (!question) return;

      const answerStart = match.index + match[0].length;
      const answerEnd = headings[index + 1]?.index ?? sectionHtml.length;
      const answerHtml = sectionHtml.slice(answerStart, answerEnd).trim();
      const answer = plainText(answerHtml);

      if (question && answer && (question.includes("?") || /^\d+[.)]\s*/.test(plainText(match[2])))) {
        questions.push({ question, answer, answerHtml });
      }
    });

    if (questions.length === 0) {
      const blocks = [...sectionHtml.matchAll(/<(p|li)\b[^>]*>[\s\S]*?<\/\1>/gi)];
      let pendingQuestion = "";

      const addQuestion = (question, answer) => {
        const cleanQuestion = question.replace(/^\s*(?:q\s*)?\d+[.)]\s*/i, "").trim();
        const cleanAnswer = answer.replace(/^\s*(?:ans(?:wer)?\.?\s*:?\s*)/i, "").trim();
        if (cleanQuestion && cleanAnswer) {
          questions.push({ question: cleanQuestion, answer: cleanAnswer, answerHtml: escapeHtml(cleanAnswer) });
        }
      };

      for (const block of blocks) {
        const innerHtml = block[0].replace(/^<(?:p|li)\b[^>]*>|<\/(?:p|li)>$/gi, "");
        const lineParts = innerHtml.split(/<br\s*\/?\s*>/i);
        const firstPart = plainText(lineParts[0]);
        if (!firstPart) continue;

        if (
          firstPart.includes("?") &&
          (block[1].toLowerCase() === "li" ||
            /<strong\b/i.test(lineParts[0]) ||
            /^\s*(?:q\s*)?\d+[.)]/i.test(firstPart))
        ) {
          const answerInBlock = plainText(lineParts.slice(1).join(" "));
          if (answerInBlock) {
            addQuestion(firstPart, answerInBlock);
            pendingQuestion = "";
          } else {
            pendingQuestion = firstPart;
          }
          continue;
        }

        if (pendingQuestion) {
          const answer = plainText(innerHtml);
          if (answer) {
            addQuestion(pendingQuestion, answer);
            pendingQuestion = "";
          }
        }
      }
    }

    return {
      start: sectionStart,
      end: sectionEnd,
      headingTag: `h${headingMatch[1]}`,
      heading: plainText(headingMatch[2]) || "Frequently Asked Questions",
      questions,
    };
  }

  return null;
}

export function prepareBlogContent(content = "") {
  const faqSection = getFaqSection(content);
  if (!faqSection || faqSection.questions.length === 0) {
    return { html: content, faqs: [] };
  }

  const { start, end, headingTag, heading, questions } = faqSection;
  const accordionHtml = `<section class="blog-faq" aria-label="${escapeHtml(heading)}">
    <${headingTag}>${escapeHtml(heading)}</${headingTag}>
    ${questions
      .map(
        ({ question, answerHtml }) => `<details class="blog-faq-item">
      <summary>${escapeHtml(question)}</summary>
      <div class="blog-faq-answer">${answerHtml}</div>
    </details>`,
      )
      .join("\n")}
  </section>`;

  return {
    html: `${content.slice(0, start)}${accordionHtml}${content.slice(end)}`,
    faqs: questions.map(({ question, answer }) => ({ question, answer })),
  };
}

function schemaDate(value) {
  if (!value) return undefined;
  const date = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return `${date}T00:00:00+05:30`;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(date)) {
    return `${date.replace(" ", "T")}${date.length === 16 ? ":00" : ""}+05:30`;
  }
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function buildBlogStructuredData(blog, canonical, faqs = []) {
  const title = plainText(blog.title);
  const description = plainText(blog.meta_dis) || title;
  const image = blog.image ? new URL(blog.image, SITE_URL).href : undefined;
  const published = schemaDate(blog.created_at || blog.datePublished);
  const modified = schemaDate(blog.updated_at || blog.dateModified || blog.created_at);
  const tags = Array.isArray(blog.tags)
    ? blog.tags.join(", ")
    : String(blog.tags || "").split(/\r?\n/).filter(Boolean).join(", ");
  const graph = [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: "College Drishti",
      url: `${SITE_URL}/`,
      logo: {
        "@type": "ImageObject",
        "@id": `${SITE_URL}/#logo`,
        url: ORGANIZATION_LOGO,
        contentUrl: ORGANIZATION_LOGO,
        width: 2560,
        height: 1440,
      },
      sameAs: [
        "https://www.facebook.com/collegedrishti",
        "https://www.instagram.com/collegedrishti",
        "https://www.linkedin.com/company/collegedrishti",
        "https://twitter.com/collegedrishti",
      ],
    },
    {
      "@type": "BlogPosting",
      "@id": `${canonical}#blogposting`,
      headline: title,
      description,
      ...(image ? { image: [image] } : {}),
      ...(published ? { datePublished: published } : {}),
      ...(modified ? { dateModified: modified } : {}),
      author: { "@id": ORGANIZATION_ID },
      publisher: { "@id": ORGANIZATION_ID },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      inLanguage: "en-IN",
      ...(tags ? { keywords: tags } : {}),
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonical}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
        { "@type": "ListItem", position: 3, name: title, item: canonical },
      ],
    },
  ];

  if (faqs.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonical}#faq`,
      mainEntity: faqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}
