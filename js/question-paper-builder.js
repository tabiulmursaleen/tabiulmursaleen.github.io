const byId = id => document.getElementById(id);
const letters = "কখগঘঙচছজঝঞটঠডঢণতথদধন";
const bn = n => String(n).replace(/[0-9]/g, d => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const sections = byId("sections");
let pageMap = [];
let pageCopyDestination = 0;
byId("institution").value = "তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ";

function renumberQuestions() {
  sections.querySelectorAll(".question-row").forEach((row, i) => {
    row.querySelector(".question-number").textContent = bn(i + 1) + "।";
  });
}
function grow(field) {
  if (!field.getClientRects().length) return;
  field.style.height = "0px";
  field.style.height = Math.max(34, field.scrollHeight + 2) + "px";
}
function addQuestion(section, focus = false) {
  const row = document.createElement("div");
  row.className = "question-row";
  row.innerHTML = '<div class="question-main"><span class="question-number"></span><textarea class="question-text" rows="1" aria-label="প্রশ্ন লিখুন" placeholder="প্রশ্ন লিখুন"></textarea><input class="mark" aria-label="প্রশ্নের পূর্ণমান" placeholder="মান" inputmode="decimal"><input type="checkbox" class="creative-check" hidden><button class="remove" type="button" aria-label="প্রশ্ন বাদ দিন">×</button></div><div class="creative-fields" hidden><textarea class="stimulus" rows="1" aria-label="উদ্দীপক" placeholder="উদ্দীপক লিখুন"></textarea><div class="subquestions"></div></div>';
  const questions = section.querySelector(".questions");
  row.querySelector(".mark").value = questions.lastElementChild?.querySelector(".mark")?.value || "";
  questions.append(row);
  const field = row.querySelector(".question-text");
  const subquestions = row.querySelector(".subquestions");
  const subHints = { "ক": "জ্ঞানমূলক", "খ": "অনুধাবনমূলক", "গ": "প্রয়োগমূলক", "ঘ": "উচ্চতর দক্ষতা" };
  for (const letter of "কখগঘ") {
    const sub = document.createElement("div");
    sub.className = "subquestion";
    sub.innerHTML = '<span></span><textarea rows="1" aria-label="উপপ্রশ্ন" placeholder="উপপ্রশ্ন লিখুন"></textarea><input class="sub-mark" aria-label="উপপ্রশ্নের মার্ক" placeholder="মান" inputmode="decimal">';
    sub.firstElementChild.textContent = letter + "।";
    sub.querySelector("textarea").placeholder = subHints[letter];
    sub.querySelector("textarea").setAttribute("aria-label", letter + " — " + subHints[letter]);
    subquestions.append(sub);
  }
  row.querySelectorAll("textarea").forEach(input => input.addEventListener("input", () => grow(input)));
  setCreativeMode(row, section.querySelector(".section-creative").checked);
  row.querySelector("button").addEventListener("click", () => { row.remove(); renumberQuestions(section); });
  renumberQuestions(section);
  if (focus) field.focus();
  return row;
}
function setCreativeMode(row, creative, copyMarks = true) {
  row.querySelector(".creative-check").checked = creative;
  row.querySelector(".creative-fields").hidden = !creative;
  row.querySelector(".question-text").hidden = creative;
  row.querySelector(".mark").hidden = creative;
  if (creative) row.querySelectorAll(".creative-fields textarea").forEach(grow);
  else grow(row.querySelector(".question-text"));
  if (!creative || !copyMarks) return;
  const rows = [...sections.querySelectorAll(".question-row")];
  const previous = rows.slice(0, rows.indexOf(row)).reverse().find(item => item.querySelector(".creative-check").checked);
  if (previous) {
    const marks = [...previous.querySelectorAll(".sub-mark")];
    row.querySelectorAll(".sub-mark").forEach((input, i) => { if (!input.value) input.value = marks[i].value; });
  }
}
function renumberSections() {
  [...sections.children].forEach((section, i) => {
    section.querySelector(".section-letter").value = letters[i] || bn(i + 1);
  });
  renumberQuestions();
}
function addSection(focus = false) {
  const section = document.createElement("section");
  section.className = "paper-section";
  section.innerHTML = '<div class="section-fields"><label class="creative-toggle"><input type="checkbox" class="section-creative"> সৃজনশীল</label><label class="letter-field"><input class="section-letter" aria-label="বিভাগ নং" placeholder="বিভাগ নং"></label><label class="name-field"><input class="section-name" aria-label="বিভাগের নাম" placeholder="বিভাগের নাম"></label><span class="marks-field"><input class="factor-one" aria-label="প্রতি প্রশ্নের মান" placeholder="১" inputmode="decimal"><span>×</span><input class="factor-two" aria-label="প্রশ্নের সংখ্যা" placeholder="২০" inputmode="decimal"><span>=</span><output class="factor-total">—</output><input type="hidden" class="section-marks"></span><button class="remove" type="button" aria-label="বিভাগ বাদ দিন">×</button></div><div class="questions"></div><button class="secondary add-question" type="button">+ নতুন প্রশ্ন</button>';
  sections.append(section);
  for (const input of section.querySelectorAll(".factor-one,.factor-two")) {
    input.addEventListener("input", () => updateSectionMarks(section));
  }
  section.querySelector(".section-letter").value = letters[sections.children.length - 1] || bn(sections.children.length);
  section.querySelector(".add-question").addEventListener("click", () => addQuestion(section, true));
  section.querySelector(".section-creative").addEventListener("change", event => {
    section.querySelectorAll(".question-row").forEach(row => setCreativeMode(row, event.target.checked));
  });
  section.querySelector(".section-fields button").addEventListener("click", () => { section.remove(); renumberSections(); });
  addQuestion(section);
  if (focus) section.querySelector(".section-name").focus();
  return section;
}
function numericValue(text) {
  const normalized = text.trim().replace(/[০-৯]/g, digit => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}
function updateSectionMarks(section) {
  const one = section.querySelector(".factor-one").value.trim();
  const two = section.querySelector(".factor-two").value.trim();
  const a = numericValue(one), b = numericValue(two);
  const total = Number.isFinite(a * b) ? bn(Number((a * b).toFixed(8))) : "";
  section.querySelector(".factor-total").textContent = total || "—";
  section.querySelector(".section-marks").value = one && two ? one + " × " + two + (total ? " = " + total : "") : "";
}
function restoreSectionMarks(section, value) {
  const match = String(value || "").match(/^\s*([০-৯0-9.]+)\s*[×xX*]\s*([০-৯0-9.]+)/);
  if (match) {
    section.querySelector(".factor-one").value = match[1];
    section.querySelector(".factor-two").value = match[2];
    updateSectionMarks(section);
  } else if (value) {
    section.querySelector(".section-marks").value = value;
    section.querySelector(".factor-total").textContent = value;
  }
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function buildPrintSheet() {
  const sheet = byId("printSheet");
  sheet.replaceChildren();
  const value = id => byId(id).value.trim();
  const header = element("header", "print-heading");
  header.append(element("h2", "", value("institution")));
  header.append(element("p", "", [value("exam"), value("year")].filter(Boolean).join(" · ")));
  header.append(element("p", "", [value("subject"), value("code") ? "(" + value("code") + ")" : ""].filter(Boolean).join(" ")));
  const timing = element("p", "print-timing");
  timing.append(element("span", "", value("duration") ? "সময়: " + value("duration") : ""), element("span", "", value("total") ? "পূর্ণমান: " + value("total") : ""));
  header.append(timing);
  const columns = element("div", "print-columns");
  columns.append(header);
  if (value("note")) columns.append(element("p", "print-note", "দ্রষ্টব্য: " + value("note")));
  let questionNumber = 0;
  const sourceRows = new Map([...sections.querySelectorAll(".question-row")].map((row, index) => [row, index]));
  for (const section of sections.children) {
    const rows = [...section.querySelectorAll(".question-row")].filter(row => {
      if (!row.querySelector(".creative-check").checked) return row.querySelector(".question-text").value.trim();
      return [...row.querySelectorAll(".creative-fields textarea")].some(field => field.value.trim());
    });
    if (!rows.length) continue;
    const heading = element("div", "print-section-title");
    const letter = section.querySelector(".section-letter").value.trim();
    const name = section.querySelector(".section-name").value.trim();
    heading.append(element("span", "", [letter ? letter + " বিভাগ" : "", name].filter(Boolean).join(" — ")));
    const sectionMarks = section.querySelector(".section-marks").value.trim();
    if (sectionMarks) heading.append(element("span", "", "(" + sectionMarks.replace(/^\((.*)\)$/, "$1") + ")"));
    columns.append(heading);
    rows.forEach(row => {
      const start = columns.children.length;
      const markSource = () => { columns.children[start].dataset.sourceIndex = String(sourceRows.get(row)); };
      const q = element("div", "print-question");
      const creative = row.querySelector(".creative-check").checked;
      const number = bn(++questionNumber) + "।";
      q.append(element("span", "", number), element("span", "qtext", row.querySelector(creative ? ".stimulus" : ".question-text").value.trim()));
      if (creative) {
        const hasStimulus = !!row.querySelector(".stimulus").value.trim();
        if (hasStimulus) {
          const instruction = element("div", "print-question print-creative-instruction");
          instruction.append(element("span", "", number), element("span", "qtext", "উদ্দীপকটি পড় ও নিচের প্রশ্নগুলোর উত্তর দাও।"));
          q.classList.add("print-stimulus");
          q.firstElementChild.textContent = "";
          q.firstElementChild.className = "q-indent";
          columns.append(instruction, q);
        }
        let firstSub = true;
        for (const sub of row.querySelectorAll(".subquestion")) {
          const text = sub.querySelector("textarea").value.trim();
          if (!text) continue;
          const item = element("div", "print-question");
          if (hasStimulus) item.dataset.creativeNumber = number;
          item.append(element("span", "", (!hasStimulus && firstSub ? number + " " : "") + sub.firstElementChild.textContent), element("span", "qtext", text));
          firstSub = false;
          const mark = sub.querySelector(".sub-mark").value.trim();
          if (mark) item.append(element("span", "qmark", mark));
          columns.append(item);
        }
        markSource();
        return;
      }
      const mark = row.querySelector(".mark").value.trim();
      if (mark) q.append(element("span", "qmark", mark));
      columns.append(q);
      markSource();
    });
  }
  sheet.append(columns);
}
function paginatePrintSheet(doc) {
  const sheet = doc.getElementById("printSheet");
  const source = sheet.querySelector(".print-columns");
  if (!source) return;
  const blocks = [...source.children];
  const pages = doc.createElement("div");
  pages.className = "paper-pages";
  sheet.replaceChildren(pages);
  const printColumns = [];
  const creativeIndents = new Map();
  let columnIndex = 0, column;
  function getColumn(index) {
    while (printColumns.length <= index) {
      const page = doc.createElement("div");
      page.className = "paper-page";
      for (let side = 0; side < 2; side++) {
        const col = doc.createElement("div");
        col.className = "paper-column";
        page.append(col);
        printColumns.push(col);
      }
      pages.append(page);
    }
    return printColumns[index];
  }
  function advance() {
    column = getColumn(++columnIndex);
  }
  const fits = () => column.scrollHeight <= column.clientHeight + 1;
  column = getColumn(0);
  for (let i = 0; i < blocks.length; i++) {
    const group = [blocks[i]];
    while ((blocks[i].classList.contains("print-section-title") || blocks[i].classList.contains("print-creative-instruction")) && blocks[i + 1]) {
      group.push(blocks[++i]);
      if (blocks[i].classList.contains("print-question") && !blocks[i].classList.contains("print-creative-instruction")) break;
    }
    column.append(...group);
    const instruction = group.find(node => node.classList.contains("print-creative-instruction"));
    const indent = group.find(node => node.classList.contains("print-stimulus"))?.querySelector(".q-indent");
    if (instruction && indent) {
      const numberWidth = instruction.firstElementChild.getBoundingClientRect().width;
      indent.style.width = numberWidth + "px";
      creativeIndents.set(instruction.firstElementChild.textContent, numberWidth);
    }
    for (const node of group) {
      const width = creativeIndents.get(node.dataset.creativeNumber);
      if (width !== undefined) node.style.paddingLeft = "calc(" + width + "px + 2mm)";
    }
    if (!fits()) {
      // Use the remaining lines in this column before continuing on the next.
      const question = group.find(node => node.classList.contains("print-question") && !node.classList.contains("print-creative-instruction"));
      const text = question?.querySelector(".qtext");
      const original = text?.textContent || "";
      let low = 1, high = original.length - 1, best = 0;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        text.textContent = original.slice(0, mid);
        if (fits()) { best = mid; low = mid + 1; } else high = mid - 1;
      }
      if (text) text.textContent = original;
      if (best > 0) {
        const space = original.lastIndexOf(" ", best);
        const cut = space > best / 2 ? space + 1 : best;
        const continuation = question.cloneNode(true);
        delete continuation.dataset.sourceIndex;
        const number = question.firstElementChild;
        if (number && !number.classList.contains("q-indent") && number !== text) {
          const spacer = continuation.firstElementChild;
          spacer.style.width = number.getBoundingClientRect().width + "px";
          spacer.className = "q-indent";
          spacer.textContent = "";
        }
        text.textContent = original.slice(0, cut).trimEnd();
        continuation.querySelector(".qtext").textContent = original.slice(cut).trimStart();
        question.querySelector(".qmark")?.remove();
        blocks.splice(i + 1, 0, continuation);
        advance();
      } else if (column.children.length > group.length) {
        group.forEach(node => node.remove());
        advance();
        column.append(...group);
      }
    }
  }
  return printColumns;
}
function printPageCapacity(count) {
  return Math.max(4, Math.ceil(count / 2) * 2);
}
function normalizedPageMap(count) {
  const available = new Set(Array.from({ length: printPageCapacity(count) }, (_, i) => i + 1));
  const result = Array(count).fill(0);
  for (let i = 0; i < count; i++) {
    if (available.has(pageMap[i])) {
      result[i] = pageMap[i];
      available.delete(pageMap[i]);
    }
  }
  for (let i = 0; i < count; i++) {
    if (!result[i]) {
      const next = available.values().next().value;
      result[i] = next;
      available.delete(next);
    }
  }
  return result;
}
function renderPageMapping() {
  const body = byId("pageMappingRows");
  body.replaceChildren();
  pageMap.forEach((destination, index) => {
    const row = document.createElement("tr");
    const source = document.createElement("td");
    source.textContent = "আসল পেজ " + bn(index + 1);
    if (pageMap.length === 1 && !pageCopyDestination) {
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "page-copy-button";
      copy.textContent = "কপি";
      copy.addEventListener("click", () => {
        pageCopyDestination = [2, 1, 3, 4].find(page => page !== pageMap[0]);
        renderPageMapping();
        scheduleDraft();
      });
      source.append(copy);
    }
    const cell = document.createElement("td");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "আসল পেজ " + bn(index + 1) + " কোথায় প্রিন্ট হবে");
    for (let page = 1; page <= printPageCapacity(pageMap.length); page++) {
      select.add(new Option("প্রিন্ট পেজ " + bn(page), String(page)));
    }
    select.value = String(destination);
    select.addEventListener("change", () => {
      const next = Number(select.value);
      const other = pageMap.indexOf(next);
      const previous = pageMap[index];
      if (pageMap.length === 1 && pageCopyDestination === next) pageCopyDestination = previous;
      if (other !== -1) pageMap[other] = previous;
      pageMap[index] = next;
      renderPageMapping();
      scheduleDraft();
    });
    cell.append(select);
    row.append(source, cell);
    body.append(row);
  });
  if (pageMap.length === 1 && pageCopyDestination) {
    const row = document.createElement("tr");
    const source = document.createElement("td");
    source.textContent = "আসল পেজ ১";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "page-copy-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "কপি বাদ দিন");
    remove.addEventListener("click", () => { pageCopyDestination = 0; renderPageMapping(); scheduleDraft(); });
    source.append(remove);
    const cell = document.createElement("td");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "কপির প্রিন্ট পেজ");
    for (let page = 1; page <= printPageCapacity(1); page++) {
      if (page !== pageMap[0]) select.add(new Option("প্রিন্ট পেজ " + bn(page), String(page)));
    }
    select.value = String(pageCopyDestination);
    select.addEventListener("change", () => { pageCopyDestination = Number(select.value); scheduleDraft(); });
    cell.append(select);
    row.append(source, cell);
    body.append(row);
  }
}
function refreshPageMapping() {
  buildPrintSheet();
  const columns = paginatePrintSheet(document);
  if (!columns?.length) return;
  let count = 1;
  columns.forEach((column, i) => { if (column.children.length) count = i + 1; });
  pageMap = normalizedPageMap(count);
  if (count !== 1) pageCopyDestination = 0;
  else if (pageCopyDestination === pageMap[0]) pageCopyDestination = pageMap[0] === 2 ? 1 : 2;
  renderPageMapping();
  sections.querySelectorAll(".source-page-marker").forEach(marker => marker.remove());
  const rows = [...sections.querySelectorAll(".question-row")];
  const seenQuestions = new Set();
  columns.forEach((column, index) => {
    let marked = false;
    for (const node of column.querySelectorAll("[data-source-index]")) {
      const sourceIndex = Number(node.dataset.sourceIndex);
      if (seenQuestions.has(sourceIndex)) continue;
      seenQuestions.add(sourceIndex);
      if (!marked && rows[sourceIndex]) {
        const marker = document.createElement("div");
        marker.className = "source-page-marker";
        marker.textContent = "আসল পেজ " + bn(index + 1);
        rows[sourceIndex].before(marker);
        marked = true;
      }
    }
  });
}
function applyPageMapping(columns) {
  if (!columns?.length) return;
  let count = 1;
  columns.forEach((column, i) => { if (column.children.length) count = i + 1; });
  const mapping = normalizedPageMap(count);
  const contents = columns.map(column => [...column.childNodes]);
  const copyDestination = count === 1 && pageCopyDestination !== mapping[0] ? pageCopyDestination : 0;
  const copy = copyDestination ? contents[0].map(node => node.cloneNode(true)) : [];
  const pages = columns[0].closest(".paper-pages");
  while (columns.length < Math.max(...mapping, copyDestination)) {
    const page = pages.ownerDocument.createElement("div");
    page.className = "paper-page";
    for (let side = 0; side < 2; side++) {
      const column = pages.ownerDocument.createElement("div");
      column.className = "paper-column";
      page.append(column);
      columns.push(column);
    }
    pages.append(page);
  }
  columns.forEach(column => column.replaceChildren());
  contents.forEach((nodes, index) => {
    if (index < count) columns[mapping[index] - 1].append(...nodes);
  });
  if (copyDestination) columns[copyDestination - 1].append(...copy);
}
byId("addSection").addEventListener("click", () => addSection(true));
byId("paperForm").addEventListener("submit", e => e.preventDefault());
byId("printPaper").addEventListener("click", () => {
  refreshPageMapping();
  buildPrintSheet();
  const printWindow = window.open("", "_blank");
  if (!printWindow) { window.print(); return; }
  const doc = printWindow.document;
  doc.documentElement.lang = "bn";
  doc.title = "প্রশ্নপত্র";
  const style = doc.createElement("link");
  style.rel = "stylesheet";
  style.href = new URL("css/question-paper-builder.css", document.baseURI).href;
  style.onload = async () => {
    await doc.fonts.load('12pt "Kalpurush"').catch(() => {});
    await doc.fonts.ready;
    applyPageMapping(paginatePrintSheet(doc));
    printWindow.focus();
    printWindow.print();
  };
  style.onerror = () => { printWindow.close(); window.print(); };
  doc.head.append(style);
  doc.body.append(doc.importNode(byId("printSheet"), true));
  printWindow.addEventListener("afterprint", () => printWindow.close(), { once: true });
});
window.addEventListener("beforeprint", () => {
  refreshPageMapping();
  buildPrintSheet();
  applyPageMapping(paginatePrintSheet(document));
});

const draftKey = "question-paper-builder-draft-v1";
const metaFields = ["institution", "exam", "year", "subject", "code", "duration", "total", "note"];
let draftTimer;
function saveDraft() {
  clearTimeout(draftTimer);
  try {
    const draft = {
      meta: Object.fromEntries(metaFields.map(id => [id, byId(id).value])),
      pageMap,
      pageCopyDestination,
      sections: [...sections.children].map(section => ({
        letter: section.querySelector(".section-letter").value,
        name: section.querySelector(".section-name").value,
        marks: section.querySelector(".section-marks").value,
        factors: [section.querySelector(".factor-one").value, section.querySelector(".factor-two").value],
        creative: section.querySelector(".section-creative").checked,
        questions: [...section.querySelectorAll(".question-row")].map(row => ({
          text: row.querySelector(".question-text").value,
          mark: row.querySelector(".mark").value,
          creative: row.querySelector(".creative-check").checked,
          stimulus: row.querySelector(".stimulus").value,
          subquestions: [...row.querySelectorAll(".subquestion")].map(sub => ({
            text: sub.querySelector("textarea").value,
            mark: sub.querySelector(".sub-mark").value
          }))
        }))
      }))
    };
    localStorage.setItem(draftKey, JSON.stringify(draft));
  } catch {
    // Browser storage may be unavailable.
  }
}
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { refreshPageMapping(); saveDraft(); }, 400);
}
function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
    if (!draft || !Array.isArray(draft.sections)) return false;
    if (Array.isArray(draft.pageMap)) pageMap = draft.pageMap;
    pageCopyDestination = Number(draft.pageCopyDestination) || 0;
    for (const id of metaFields) if (typeof draft.meta?.[id] === "string") byId(id).value = draft.meta[id];
    sections.replaceChildren();
    for (const data of draft.sections) {
      const section = addSection();
      section.querySelector(".section-letter").value = data.letter || "";
      section.querySelector(".section-name").value = data.name || "";
      restoreSectionMarks(section, data.marks);
      if (Array.isArray(data.factors)) {
        section.querySelector(".factor-one").value = data.factors[0] || "";
        section.querySelector(".factor-two").value = data.factors[1] || "";
        updateSectionMarks(section);
      }
      const creative = typeof data.creative === "boolean" ? data.creative : (data.questions || []).some(question => question.creative);
      section.querySelector(".section-creative").checked = creative;
      section.querySelector(".questions").replaceChildren();
      for (const question of Array.isArray(data.questions) ? data.questions : []) {
        const row = addQuestion(section);
        const field = row.querySelector(".question-text");
        field.value = question.text || "";
        row.querySelector(".mark").value = question.mark || "";
        row.querySelector(".stimulus").value = question.stimulus || "";
        row.querySelectorAll(".subquestion").forEach((sub, i) => {
          sub.querySelector("textarea").value = question.subquestions?.[i]?.text || "";
          sub.querySelector(".sub-mark").value = question.subquestions?.[i]?.mark || "";
        });
        setCreativeMode(row, creative, false);
        grow(field);
      }
    }
    return true;
  } catch { return false; }
}
if (!restoreDraft()) addSection();
refreshPageMapping();
function resizeVisibleQuestions() {
  sections.querySelectorAll("textarea").forEach(grow);
}
let previousFormWidth = 0;
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(entries => {
    const width = entries[0].contentRect.width;
    if (width !== previousFormWidth) {
      previousFormWidth = width;
      requestAnimationFrame(resizeVisibleQuestions);
    }
  }).observe(byId("paperForm"));
} else {
  window.addEventListener("resize", resizeVisibleQuestions);
}
document.fonts?.ready.then(() => { resizeVisibleQuestions(); refreshPageMapping(); });
byId("paperForm").addEventListener("input", scheduleDraft);
byId("paperForm").addEventListener("click", event => {
  if (event.target.closest("button")) scheduleDraft();
});
window.addEventListener("pagehide", saveDraft);
