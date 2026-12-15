export const number = (value) => new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }).format(value || 0);
const bengaliDigits = (value) => String(value ?? "").replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
const combinedPassLabel = (subject) => `দুই পত্র মিলে ${number(subject.combinedPassMark)}`;
export const yearNumber = (value) => bengaliDigits(String(value ?? "0").replace(/[\s,٬]/g, ""));

function meritClassLabel(value) {
  const label = bengaliDigits(value || "").trim();
  if (/শ্রেণীর$/.test(label)) return label;
  if (/শ্রেণি$/.test(label)) return label.replace(/শ্রেণি$/, "শ্রেণীর");
  if (/শ্রেণী$/.test(label)) return label.replace(/শ্রেণী$/, "শ্রেণীর");
  if (/শ্রেণির$/.test(label)) return label.replace(/শ্রেণির$/, "শ্রেণীর");
  return `${label} শ্রেণীর`.trim();
}


function subjectUnitCount(subjects = []) {
  const groups = new Set(subjects.map((subject) => subject.passGroup).filter(Boolean));
  return Math.max(0, subjects.length - groups.size);
}

function addCell(row, tag, text) {
  const cell = document.createElement(tag);
  cell.textContent = text == null ? "—" : String(text);
  row.append(cell);
  return cell;
}

function addMarkCell(row, text, mark, passMark, absent = false, forceFail = false) {
  const cell = addCell(row, "td", text);
  if (!absent && (forceFail || (passMark != null && passMark !== "" && Number(mark) < Number(passMark)))) {
    cell.classList.add("score-cell-fail");
  }
  return cell;
}

function createInstitutionHeading(institutionInfo = {}, fallbackAddress = "") {
  const header = document.createElement("header");
  header.className = "result-institution-heading";
  const brand = document.createElement("div");
  brand.className = "result-institution-brand";
  const logo = document.createElement("img");
  logo.className = "result-institution-logo";
  logo.src = institutionInfo.logoUrl || "images/logo/logo-transparent.png";
  logo.alt = "";
  logo.setAttribute("aria-hidden", "true");
  const details = document.createElement("div");
  details.className = "result-institution-details";
  const name = document.createElement("h1");
  name.textContent = bengaliDigits(institutionInfo.name || "তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ");
  const address = document.createElement("p");
  address.textContent = institutionInfo.name
    ? [bengaliDigits(institutionInfo.address), institutionInfo.eiin ? `EIIN No. ${bengaliDigits(institutionInfo.eiin)}` : ""].filter(Boolean).join(" · ")
    : fallbackAddress;
  details.append(name, address);
  const balance = document.createElement("span");
  balance.className = "result-institution-logo-balance";
  brand.append(logo, details, balance);
  header.append(brand);
  return header;
}

function addFloralFrame(card) {
  const frame = document.createElement("div");
  frame.className = "result-floral-frame";
  frame.setAttribute("aria-hidden", "true");
  ["top", "right", "bottom", "left"].forEach((side) => {
    const edge = document.createElement("span");
    edge.className = `result-floral-edge ${side}`;
    frame.append(edge);
  });
  card.append(frame);
}

export function renderResult(result, rank, options = {}) {
  const card = document.createElement("article");
  card.className = "public-result-card student-result-card";
  const watermark = document.createElement("img");
  watermark.className = "result-print-watermark";
  watermark.src = result.institution?.name ? (result.institution.logoUrl || "") : "images/logo/logo-transparent.png";
  watermark.hidden = !watermark.src;
  watermark.alt = "";
  watermark.setAttribute("aria-hidden", "true");
  card.append(watermark);
  addFloralFrame(card);
  const institutionInfo = result.institution || {};
  const institution = createInstitutionHeading(institutionInfo, `টেঙ্গুরী, কেন্দুয়া, নেত্রকোণা · ${bengaliDigits("EIIN No. 136065")}`);
  card.append(institution);
  const heading = document.createElement("h2");
  heading.textContent = `${bengaliDigits(result.exam || "পরীক্ষা")} পরীক্ষার ফলাফল — ${yearNumber(result.year)}`;
  card.append(heading);

  const metadata = document.createElement("p");
  metadata.className = "public-result-meta";
  const studentName = document.createElement("p");
  studentName.className = "result-student-name";
  studentName.textContent = bengaliDigits(result.studentName || "");
  const displayFields = result.displayFields || {};
  const resultSubjects = result.subjects || [];
  const hasComponentScores = resultSubjects.some((subject) => Array.isArray(subject.components));
  const passNumberFor = (subject, component) => component === "theory"
    ? (subject.theoryPassMarks ?? subject.passMarks)
    : subject.practicalPassMarks;
  const hasPassForSubject = (subject) => Array.isArray(subject.components)
    ? subject.components.some((component) => component.passMarks != null && component.passMarks !== "")
    : ((Number(subject.theoryFullMarks) > 0) && passNumberFor(subject, "theory") != null && passNumberFor(subject, "theory") !== "")
      || ((Number(subject.practicalFullMarks) > 0) && passNumberFor(subject, "practical") != null && passNumberFor(subject, "practical") !== "");
  const subjectsWithPassNumber = resultSubjects.filter((subject) => subject.passGroup || hasPassForSubject(subject));
  const failedSubjectCount = result.absent === true ? 0 : (() => {
    const groups = new Set();
    return resultSubjects.reduce((count, subject) => {
      if (subject.absent === true) return count;
      if (subject.passGroup) {
        if (groups.has(subject.passGroup)) return count;
        groups.add(subject.passGroup);
        return count + (subject.groupPassed === false ? 1 : 0);
      }
      if (Array.isArray(subject.components)) return count + (subject.components.some((component) => component.passMarks != null && component.passMarks !== "" && Number(component.marks || 0) < Number(component.passMarks)) ? 1 : 0);
      const theoryPass = passNumberFor(subject, "theory");
      const practicalPass = passNumberFor(subject, "practical");
      const theoryFailed = Number(subject.theoryFullMarks) > 0 && theoryPass != null && theoryPass !== "" && Number(subject.theoryMarks || 0) < Number(theoryPass);
      const practicalFailed = Number(subject.practicalFullMarks) > 0 && practicalPass != null && practicalPass !== "" && Number(subject.practicalMarks || 0) < Number(practicalPass);
      return count + (theoryFailed || practicalFailed ? 1 : 0);
    }, 0);
  })();
  const absentSubjectCount = result.absent === true
    ? resultSubjects.length
    : resultSubjects.filter((subject) => subject.absent === true).length;
  const identityParts = [
    ["আইডি", result.studentCode, displayFields.studentId !== false],
    ["বোর্ড রোল", result.boardRoll, displayFields.boardRoll !== false],
    ["ক্লাস রোল", result.roll, displayFields.classRoll !== false],
    ["শাখা", result.branch, displayFields.branch !== false],
    ["শ্রেণি", result.className, displayFields.className !== false],
    ["ট্রেড", result.trade, displayFields.trade !== false],
    ["বিভাগ / ট্রেড", result.divisionTrade, displayFields.divisionTrade === true]
  ].filter(([, value, enabled]) => enabled && value != null && value !== "");
  identityParts.forEach(([label, value]) => {
    const item = document.createElement("span");
    item.textContent = `${label}: ${bengaliDigits(value)}`;
    metadata.append(item);
  });
  if (displayFields.failSubjectCount !== false) {
    const item = document.createElement("span");
    item.textContent = `ফেল বিষয়: ${subjectsWithPassNumber.length ? number(failedSubjectCount) : "পাশ নম্বর দেওয়া নেই"}`;
    metadata.append(item);
  }
  if (displayFields.passedSubjectCount === true) {
    const item = document.createElement("span");
    item.textContent = `কৃতকার্য বিষয়: ${number(result.passedSubjectCount != null ? result.passedSubjectCount : Math.max(0, subjectUnitCount(resultSubjects) - failedSubjectCount - absentSubjectCount))}`;
    metadata.append(item);
  }
  if (displayFields.absentSubjectCount !== false) {
    const item = document.createElement("span");
    item.textContent = `অনুপস্থিত বিষয়: ${number(absentSubjectCount)}`;
    metadata.append(item);
  }
  card.append(studentName, metadata);
  if (result.absent === true) {
    const absentBadge = document.createElement("p");
    absentBadge.className = "result-absent-badge";
    absentBadge.textContent = "অনুপস্থিত";
    card.append(absentBadge);
  }

  if (displayFields.meritRank !== false) {
    const rankBadge = document.createElement("p");
    rankBadge.className = "result-merit-rank";
    const rankSuffix = ({ 1: "ম", 2: "য়", 3: "য়", 4: "র্থ" })[rank] || "তম";
    rankBadge.textContent = `🏅 মেধাতালিকায় ${number(rank)}${rankSuffix} স্থান`;
    card.append(rankBadge);
  }

  const table = document.createElement("table");
  table.className = "public-result-table";
  const thead = table.createTHead();
  const header = thead.insertRow();
  const subjects = result.subjects || [];
  const hasTheory = subjects.some((subject) => Number(subject.theoryFullMarks) > 0);
  const hasPractical = subjects.some((subject) => Number(subject.practicalFullMarks) > 0);
  const showPractical = result.showPractical === true && hasPractical;
  const showTheoryPass = hasTheory && subjects.some((subject) => (subject.theoryPassMarks ?? subject.passMarks) != null && (subject.theoryPassMarks ?? subject.passMarks) !== "");
  const showPracticalPass = showPractical && subjects.some((subject) => subject.practicalPassMarks != null && subject.practicalPassMarks !== "");
  const headers = [];
  if (hasComponentScores) {
    const subjectHead = addCell(header, "th", "বিষয়");
    subjectHead.rowSpan = 2;
    const componentRow = thead.insertRow();
    [
      { key: "objective", label: "নৈর্ব্যক্তিক" },
      { key: "composition", label: "রচনা" },
      { key: "practical", label: "ব্যবহারিক" }
    ].forEach((group) => {
      const groupHead = addCell(header, "th", group.label);
      groupHead.colSpan = 3;
      groupHead.className = `score-group score-group-${group.key}`;
      ["পাশ", "প্রাপ্ত", "পূর্ণমান"].forEach((label) => {
        const subHead = addCell(componentRow, "th", label);
        subHead.className = `score-subhead score-subhead-${group.key}`;
      });
    });
  } else if (showPractical) {
    headers.push("বিষয়");
    if (hasTheory) headers.push("তাত্ত্বিক পূর্ণমান", "তাত্ত্বিক নম্বর");
    if (showTheoryPass) headers.push("তাত্ত্বিক পাশ নম্বর");
    headers.push("ব্যবহারিক পূর্ণমান", "ব্যবহারিক নম্বর");
    if (showPracticalPass) headers.push("ব্যবহারিক পাশ নম্বর");
    headers.push("মোট পূর্ণমান", "মোট নম্বর");
  } else {
    headers.push("বিষয়", "পূর্ণমান", "প্রাপ্ত নম্বর");
    if (showTheoryPass) headers.push("তাত্ত্বিক পাশ নম্বর");
  }
  if (!hasComponentScores) headers.forEach((title) => addCell(header, "th", title));
  const tbody = table.createTBody();
  subjects.forEach((subject) => {
    const row = tbody.insertRow();
    const subjectAbsent = result.absent === true || subject.absent === true;
    addCell(row, "td", `${bengaliDigits(subject.name || "")}${subject.code ? ` (${bengaliDigits(subject.code)})` : ""}`);
    if (hasComponentScores) {
      const components = new Map((subject.components || []).map((component) => [component.key, component]));
      ["objective", "composition", "practical"].forEach((key) => {
        const component = components.get(key);
        const groupPassDisplayKey = subject.components?.[0]?.key || subject.groupPassDisplayKey;
        const groupPassText = subject.passGroup && groupPassDisplayKey === key ? combinedPassLabel(subject) : "";
        addCell(row, "td", groupPassText || (component?.passMarks == null ? "" : number(component.passMarks)));
        if (!component) addCell(row, "td", "");
        else addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(component.marks), component.marks, component.passMarks, subjectAbsent, Boolean(subject.passGroup && subject.groupPassed === false));
        addCell(row, "td", component ? number(component.fullMarks) : "");
      });
    } else if (showPractical) {
      if (hasTheory) {
        const theoryActive = Number(subject.theoryFullMarks) > 0;
        addCell(row, "td", theoryActive ? number(subject.theoryFullMarks) : "");
        if (!theoryActive) addCell(row, "td", "");
        else addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.theoryMarks), subject.theoryMarks, subject.theoryPassMarks ?? subject.passMarks, subjectAbsent);
      }
      if (showTheoryPass) addCell(row, "td", subject.passGroup ? combinedPassLabel(subject) : Number(subject.theoryFullMarks) <= 0 || (subject.theoryPassMarks == null && subject.passMarks == null) ? "" : number(subject.theoryPassMarks ?? subject.passMarks));
      const practicalActive = Number(subject.practicalFullMarks) > 0;
      addCell(row, "td", practicalActive ? number(subject.practicalFullMarks) : "");
      if (!practicalActive) addCell(row, "td", "");
      else addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.practicalMarks), subject.practicalMarks, subject.practicalPassMarks, subjectAbsent);
      if (showPracticalPass) addCell(row, "td", !practicalActive || subject.practicalPassMarks == null || subject.practicalPassMarks === "" ? "" : number(subject.practicalPassMarks));
      addCell(row, "td", number(subject.fullMarks));
      const passMark = subject.theoryPassMarks ?? subject.passMarks;
      addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.marks), subject.marks, passMark, subjectAbsent);
    } else {
      addCell(row, "td", number(subject.fullMarks));
      addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.marks), subject.marks, subject.theoryPassMarks ?? subject.passMarks, subjectAbsent);
      if (showTheoryPass) addCell(row, "td", subject.passGroup ? combinedPassLabel(subject) : subject.theoryPassMarks == null && subject.passMarks == null ? "" : number(subject.theoryPassMarks ?? subject.passMarks));
    }
  });
  const tableWrap = document.createElement("div");
  tableWrap.className = "public-result-table-wrap";
  tableWrap.append(table);
  card.append(tableWrap);

  const total = document.createElement("p");
  total.className = "public-result-total";
  total.textContent = `মোট: ${number(result.totalMarks)} / ${number(result.fullMarks)} · শতকরা: ${number(result.percentage)}%`;
  card.append(total);
  const signatures = document.createElement("div");
  signatures.className = "result-signatures";
  const parentSignature = document.createElement("div");
  parentSignature.textContent = "অভিভাবকের স্বাক্ষর";
  const classTeacherSignature = document.createElement("div");
  classTeacherSignature.textContent = "শ্রেণি শিক্ষকের স্বাক্ষর";
  const principalSignature = document.createElement("div");
  principalSignature.textContent = "প্রতিষ্ঠান প্রধানের স্বাক্ষর ও সিল";
  signatures.append(parentSignature, classTeacherSignature, principalSignature);
  card.append(signatures);
  const printButton = document.createElement("button");
  printButton.type = "button";
  printButton.className = "result-print-button";
  printButton.textContent = "ফলাফল প্রিন্ট করুন";
  printButton.addEventListener("click", () => {
    if (options.onPrint) return options.onPrint(card);
    document.querySelectorAll(".public-result-card").forEach((item) => item.classList.remove("print-target"));
    let printRoot = document.getElementById("singleResultPrintRoot");
    if (!printRoot) {
      printRoot = document.createElement("div");
      printRoot.id = "singleResultPrintRoot";
      printRoot.setAttribute("aria-hidden", "true");
      document.body.append(printRoot);
    }
    const printCard = card.cloneNode(true);
    printCard.classList.add("print-target");
    printCard.querySelector(".result-print-button")?.remove();
    printRoot.replaceChildren(printCard);
    document.body.classList.add("print-single-result");
    window.print();
  });
  card.append(printButton);
  return card;
}

export function renderMeritList(records, target, options = {}) {
  const sorted = [...records].sort((a, b) => Number(b.totalMarks || 0) - Number(a.totalMarks || 0)
    || Number(b.percentage || 0) - Number(a.percentage || 0)
    || String(a.studentName || "").localeCompare(String(b.studentName || ""), "bn"));
  const section = document.createElement("section");
  section.className = "public-result-card merit-list-card";
  const watermark = document.createElement("img");
  watermark.className = "merit-print-watermark";
  watermark.src = sorted[0]?.institution?.name ? (sorted[0].institution.logoUrl || "") : "images/logo/logo-transparent.png";
  watermark.hidden = !watermark.src;
  watermark.alt = "";
  watermark.setAttribute("aria-hidden", "true");
  section.append(watermark);
  const institutionInfo = sorted[0]?.institution || {};
  const institution = createInstitutionHeading(institutionInfo, `টেঙ্গুরী, কেন্দুয়া, নেত্রকোণা · ${bengaliDigits("EIIN No. 136065")}`);
  institution.classList.add("merit-institution-heading");
  section.append(institution);
  const title = document.createElement("h2");
  title.textContent = `${meritClassLabel(sorted[0].className)} চূড়ান্ত মেধাতালিকা । ${bengaliDigits(sorted[0].exam)} ${yearNumber(sorted[0].year)}`;
  section.append(title);
  const passStatusFor = (student) => {
    const subjects = student.subjects || [];
    if (student.absent === true) return false;
    if (student.passedSubjectCount != null && student.passedSubjectCount !== "" && Number.isFinite(Number(student.passedSubjectCount))) {
      return subjectUnitCount(subjects) > 0 && Number(student.passedSubjectCount) === subjectUnitCount(subjects);
    }
    if (!subjects.length) return null;
    let hasPassCriteria = false;
    for (const subject of subjects) {
      if (subject.absent === true) return false;
      if (Array.isArray(subject.components)) {
        if (!subject.components.length) return null;
        for (const component of subject.components) {
          if (component.passMarks == null || component.passMarks === "") return null;
          hasPassCriteria = true;
          if (Number(component.marks || 0) < Number(component.passMarks)) return false;
        }
      } else {
        const parts = [];
        if (Number(subject.theoryFullMarks) > 0) parts.push({ marks: subject.theoryMarks, pass: subject.theoryPassMarks ?? subject.passMarks });
        if (Number(subject.practicalFullMarks) > 0) parts.push({ marks: subject.practicalMarks, pass: subject.practicalPassMarks });
        if (!parts.length) parts.push({ marks: subject.marks, pass: subject.theoryPassMarks ?? subject.passMarks });
        for (const part of parts) {
          if (part.pass == null || part.pass === "") return null;
          hasPassCriteria = true;
          if (Number(part.marks || 0) < Number(part.pass)) return false;
        }
      }
    }
    return hasPassCriteria ? true : null;
  };
  const passStatuses = sorted.map(passStatusFor);
  const passRate = document.createElement("p");
  passRate.className = "merit-pass-rate";
  if (passStatuses.every((status) => status !== null)) {
    const passedStudents = passStatuses.filter(Boolean).length;
    const rate = sorted.length ? Math.round((passedStudents / sorted.length) * 10000) / 100 : 0;
    passRate.textContent = `শ্রেণিভিত্তিক পাশের হার: ${number(rate)}% (${number(passedStudents)} / ${number(sorted.length)} জন)`;
  } else {
    passRate.textContent = "শ্রেণিভিত্তিক পাশের হার: পাশ নম্বরের তথ্য অসম্পূর্ণ";
  }
  section.append(passRate);
  const table = document.createElement("table");
  table.className = "merit-table";
  const display = sorted[0].meritDisplayFields || {};
  const columns = [
    { key: "rank", label: "মেধাক্রম" },
    { key: "name", label: "শিক্ষার্থীর নাম" },
    { key: "studentId", label: "শিক্ষার্থী আইডি" },
    { key: "boardRoll", label: "বোর্ড রোল" },
    { key: "classRoll", label: "ক্লাস রোল" },
    { key: "trade", label: "বিভাগ / ট্রেড" },
    { key: "marks", label: "প্রাপ্ত নম্বর" },
    { key: "percentage", label: "শতকরা" },
    { key: "passedSubjectCount", label: "কৃতকার্য বিষয়" },
    { key: "failSubjectCount", label: "ফেল বিষয় সংখ্যা" },
    { key: "absentSubjectCount", label: "অনুপস্থিত বিষয় সংখ্যা" }
  ].filter((column) => column.key === "passedSubjectCount"
    ? display.passedSubjectCount === true
    : display[column.key] !== false);
  const head = table.createTHead().insertRow();
  columns.forEach((column) => {
    const cell = addCell(head, "th", column.label);
    cell.dataset.column = column.key;
  });
  const body = table.createTBody();
  let rank = 0;
  let previousMarks = null;
  sorted.forEach((student, index) => {
    const marks = Number(student.totalMarks || 0);
    if (marks !== previousMarks) rank = index + 1;
    previousMarks = marks;
    const row = body.insertRow();
    const subjects = student.subjects || [];
    const hasPassMarks = subjects.some((subject) => subject.passGroup ||
      (subject.components || []).some((component) => component.passMarks != null && component.passMarks !== "") ||
      (Number(subject.theoryFullMarks) > 0 && (subject.theoryPassMarks ?? subject.passMarks) != null && (subject.theoryPassMarks ?? subject.passMarks) !== "") ||
      (Number(subject.practicalFullMarks) > 0 && subject.practicalPassMarks != null && subject.practicalPassMarks !== ""));
    const countedGroups = new Set();
    const failedSubjectCount = student.absent === true ? 0 : subjects.reduce((count, subject) => {
      if (subject.absent === true) return count;
      if (subject.passGroup) {
        if (countedGroups.has(subject.passGroup)) return count;
        countedGroups.add(subject.passGroup);
        return count + (subject.groupPassed === false ? 1 : 0);
      }
      if (Array.isArray(subject.components)) return count + (subject.components.some((component) => component.passMarks != null && component.passMarks !== "" && Number(component.marks || 0) < Number(component.passMarks)) ? 1 : 0);
      const theoryPass = subject.theoryPassMarks ?? subject.passMarks;
      const practicalPass = subject.practicalPassMarks;
      const theoryFailed = Number(subject.theoryFullMarks) > 0 && theoryPass != null && theoryPass !== "" && Number(subject.theoryMarks || 0) < Number(theoryPass);
      const practicalFailed = Number(subject.practicalFullMarks) > 0 && practicalPass != null && practicalPass !== "" && Number(subject.practicalMarks || 0) < Number(practicalPass);
      return count + (theoryFailed || practicalFailed ? 1 : 0);
    }, 0);
    const absentSubjectCount = student.absent === true
      ? subjects.length
      : subjects.filter((subject) => subject.absent === true).length;
    const passedSubjectCount = Number.isFinite(Number(student.passedSubjectCount))
      ? Number(student.passedSubjectCount)
      : Math.max(0, subjectUnitCount(subjects) - failedSubjectCount - absentSubjectCount);
    const values = {
      rank: number(rank),
      name: bengaliDigits(student.studentName || "—"),
      studentId: bengaliDigits(student.studentCode || "—"),
      boardRoll: bengaliDigits(student.boardRoll || "—"),
      classRoll: bengaliDigits(student.roll || "—"),
      trade: bengaliDigits(student.divisionTrade || student.trade || student.branch || "—"),
      marks: `${number(marks)} / ${number(student.fullMarks)}`,
      percentage: `${number(student.percentage)}%`,
      passedSubjectCount: number(passedSubjectCount),
      failSubjectCount: hasPassMarks ? number(failedSubjectCount) : "পাশ নম্বর দেওয়া নেই",
      absentSubjectCount: number(absentSubjectCount)
    };
    columns.forEach((column) => {
      const cell = addCell(row, "td", values[column.key]);
      cell.dataset.column = column.key;
    });
  });
  section.append(table);
  const printButton = document.createElement("button");
  printButton.type = "button";
  printButton.className = "merit-print-button";
  printButton.textContent = "মেধাতালিকা প্রিন্ট করুন";
  printButton.addEventListener("click", () => {
    if (options.onPrint) return options.onPrint(section);
    document.body.classList.add("print-merit");
    window.print();
  });
  section.append(printButton);
  target?.replaceChildren(section);
}

// Reuse the exact public result and merit-list layouts on the marksheet page.
window.TMNResultRenderer = { renderResult, renderMeritList };


