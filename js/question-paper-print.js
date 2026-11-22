const mmToPx = 96 / 25.4;

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function waitForPrintFont(fontSize) {
  if (document.fonts?.load) {
    try {
      await Promise.race([
        document.fonts.load(`${fontSize}px "Kalpurush"`),
        new Promise((resolve) => setTimeout(resolve, 1500))
      ]);
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1500))
      ]);
    } catch { /* use the available fallback font */ }
  }
  await nextPaint();
}

function createMeasurePage(host, number, headerMarkup, showHeader) {
  const page = document.createElement("section");
  page.className = "qp-print-page";
  page.dataset.pageNumber = String(number);
  if (showHeader) page.insertAdjacentHTML("beforeend", headerMarkup);
  const body = document.createElement("div");
  body.className = "qp-print-page-body";
  page.append(body);
  host.replaceChildren(page);
  return { page, body };
}

function makePageMarkup(items, number, headerMarkup, pageHeaders) {
  const header = pageHeaders.has(number) ? headerMarkup : "";
  return `<section class="qp-print-page" data-page-number="${number}">${header}<div class="qp-print-page-body">${items.map((item) => `<div class="qp-print-flow-item">${item}</div>`).join("")}</div></section>`;
}

function applyPageCopies(pages, pageCopies) {
  const sourcePages = pages.map((items) => [...items]);
  pageCopies.forEach((rule) => {
    const [source, target] = rule.split("-").map(Number);
    if (!source || !target || !sourcePages[source - 1]) return;
    while (pages.length < target) pages.push([]);
    pages[target - 1] = [...sourcePages[source - 1]];
  });
}

function pageCountFor(pages, pageHeaders, pageCopies, pageMode) {
  const requestedPages = [
    pages.length,
    ...pageHeaders,
    ...pageCopies.map((rule) => Number(rule.split("-")[1]) || 1)
  ];
  return Math.max(pageMode === "double" ? 4 : 1, ...requestedPages);
}

function orderedPageNumbers(pageCount, pageMode) {
  if (pageMode !== "double") return Array.from({ length: pageCount }, (_, index) => index + 1);
  return [2, 3, 4, 1, ...Array.from({ length: Math.max(0, pageCount - 4) }, (_, index) => index + 5)];
}

function landscapeSheet(leftPage, rightPage) {
  return `<table class="qp-print-landscape-sheet"><tbody><tr><td class="qp-print-landscape-column">${leftPage}</td><td class="qp-print-landscape-column">${rightPage}</td></tr></tbody></table>`;
}

function buildDocumentMarkup(pages, pageCount, headerMarkup, pageHeaders, pageCopies, landscape, pageMode) {
  const order = orderedPageNumbers(pageCount, pageMode);
  if (!landscape) {
    return order.map((number) => makePageMarkup(pages[number - 1] || [], number, headerMarkup, pageHeaders)).join("");
  }
  const sheets = [];
  for (let page = 0; page < order.length; page += 2) {
    const leftNumber = order[page];
    const rightNumber = order[page + 1];
    const left = makePageMarkup(pages[leftNumber - 1] || [], leftNumber, headerMarkup, pageHeaders);
    const right = rightNumber
      ? makePageMarkup(pages[rightNumber - 1] || [], rightNumber, headerMarkup, pageHeaders)
      : "";
    sheets.push(landscapeSheet(left, right));
  }
  return sheets.join("");
}

async function paginate({ entries, headerMarkup, pageHeaders, landscape, fontSize }) {
  await waitForPrintFont(fontSize);
  const columnWidthMm = landscape ? 134.5 : 194;
  const pageHeightMm = landscape ? 194 : 281;
  const measure = document.createElement("div");
  measure.className = `qp-print-document qp-print-measure${landscape ? " is-landscape" : ""}`;
  measure.setAttribute("aria-hidden", "true");
  measure.style.width = `${columnWidthMm}mm`;
  measure.style.fontSize = `${fontSize}px`;
  document.body.append(measure);

  const pages = [[]];
  let pageNumber = 1;
  let current = createMeasurePage(measure, pageNumber, headerMarkup, pageHeaders.has(pageNumber));
  const usableHeight = pageHeightMm * mmToPx - 1.5 * mmToPx;

  entries.forEach((entry) => {
    const flowItem = document.createElement("div");
    flowItem.className = "qp-print-flow-item";
    flowItem.innerHTML = entry;
    current.body.append(flowItem);

    if (pages[pageNumber - 1].length && current.page.getBoundingClientRect().height > usableHeight) {
      flowItem.remove();
      pageNumber += 1;
      pages.push([]);
      current = createMeasurePage(measure, pageNumber, headerMarkup, pageHeaders.has(pageNumber));
      current.body.append(flowItem);
    }
    pages[pageNumber - 1].push(entry);
  });

  measure.remove();
  return pages;
}

function wordStyles(landscape, fontSize) {
  return `
    @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 8mm; mso-page-orientation: ${landscape ? "landscape" : "portrait"}; }
    html, body { margin: 0; padding: 0; }
    body { font-family: "Kalpurush", Arial, sans-serif; color: #111; font-size: ${fontSize}px; line-height: 1.35; }
    .qp-print-page { display:block; box-sizing:border-box; break-after:page; page-break-after:always; }
    .qp-print-page:last-child { break-after:auto; page-break-after:auto; }
    .qp-print-header { text-align:center; margin:0 0 6px; }
    .qp-print-header h1 { margin:0; font-size:${landscape ? "1.22em" : "1.9em"}; line-height:1.2; }
    .qp-print-header h2 { margin:3px 0; font-size:${landscape ? "1.05em" : "1.25em"}; }
    .qp-print-header h3 { margin:2px 0; font-size:${landscape ? "1em" : "1.15em"}; }
    .qp-print-meta { display:flex; justify-content:space-between; margin:5px 0 8px; padding:0 6mm; font-weight:700; }
    .qp-print-general-instructions { margin-bottom:8mm; }
    .qp-print-instruction-block { margin:5px 0 7px; text-align:center; }
    .qp-print-instruction-block p { display:flex; justify-content:center; align-items:baseline; gap:7px; margin:2px 0; text-align:center; white-space:nowrap; font-weight:600; }
    .qp-print-division-instruction p { gap:5px; }
    .qp-print-instruction-block h4 { margin:3px 0; text-align:center; }
    .qp-print-question { break-inside:avoid; margin:0 0 7px 5mm; text-align:left; }
    .qp-print-question-main { display:grid; grid-template-columns:auto minmax(0,1fr); gap:5px; white-space:pre-wrap; }
    .qp-print-branch { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:5px; margin:2px 0 0 22px; }
    .qp-print-flow-item { break-inside:avoid; }
    .qp-print-landscape-sheet { display:table; width:100%; table-layout:fixed; border-collapse:collapse; break-after:page; page-break-after:always; }
    .qp-print-landscape-sheet:last-child { break-after:auto; page-break-after:auto; }
    .qp-print-landscape-column { display:table-cell; box-sizing:border-box; width:50%; padding:0 3mm; vertical-align:top; }
    .qp-print-landscape-column + .qp-print-landscape-column { border-left:.4px solid #aab6c3; }
    .qp-print-landscape-column .qp-print-page { break-after:auto; page-break-after:auto; }
  `;
}

function saveWordDocument(markup, { english, heading, subject, year, landscape, fontSize }) {
  const content = `<div id="questionPaperWordRoot" class="qp-print-document${landscape ? " is-landscape" : ""}">${markup}</div>`;
  const html = `<!doctype html><html lang="${english ? "en" : "bn"}"><head><meta charset="utf-8"><title>${heading} · ${subject}</title><style>${wordStyles(landscape, fontSize)}</style></head><body>${content}</body></html>`;
  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Question-Paper-${year}.doc`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function printQuestionPaper(options) {
  const {
    entries,
    headerMarkup,
    pageHeaders: headerValues,
    pageCopies,
    pageMode = "single",
    fontSize,
    downloadWord,
    english,
    heading,
    subject,
    year
  } = options;
  const landscape = true;
  const pageHeaders = new Set(headerValues);
  const pages = await paginate({ entries, headerMarkup, pageHeaders, landscape, fontSize });
  applyPageCopies(pages, pageCopies);
  const pageCount = pageCountFor(pages, pageHeaders, pageCopies, pageMode);
  const markup = buildDocumentMarkup(pages, pageCount, headerMarkup, pageHeaders, pageCopies, landscape, pageMode);

  if (downloadWord) {
    saveWordDocument(markup, { english, heading, subject, year, landscape, fontSize });
    return;
  }

  let root = document.getElementById("questionPaperPrintRoot");
  if (!root) {
    root = document.createElement("div");
    root.id = "questionPaperPrintRoot";
    document.body.append(root);
  }
  root.className = `qp-print-document${landscape ? " is-landscape" : ""}`;
  root.style.setProperty("--qp-print-font", `${fontSize}px`);
  root.innerHTML = markup;
  await nextPaint();
  document.getElementById("qpLandscapePageRule")?.remove();
  const pageRule = document.createElement("style");
  pageRule.id = "qpLandscapePageRule";
  pageRule.textContent = "@page { size: landscape; margin: 8mm; }";
  document.head.append(pageRule);
  document.body.classList.add("question-paper-printing");
  window.print();
}

window.addEventListener("afterprint", () => {
  document.body.classList.remove("question-paper-printing");
  document.getElementById("qpLandscapePageRule")?.remove();
});
