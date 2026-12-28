import { compareMerit } from "./merit-ranking.js";

export const number = (value) => new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }).format(value || 0);
const bengaliDigits = (value) => String(value ?? "").replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
export const yearNumber = (value) => bengaliDigits(String(value ?? "0").replace(/[\s,٬]/g, ""));

function meritClassLabel(value) {
  const label = bengaliDigits(value || "").trim().replace(/শ্রেণী|শ্রেনী/g, "শ্রেণি");
  if (/শ্রেণির$/.test(label)) return label;
  if (/শ্রেণি$/.test(label)) return label.replace(/শ্রেণি$/, "শ্রেণির");
  return `${label} শ্রেণির`.trim();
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

function createResultStat(label, value) {
  const item = document.createElement("span");
  item.className = "result-stat";
  const title = document.createElement("small");
  title.textContent = label;
  const amount = document.createElement("strong");
  amount.textContent = value == null ? "—" : String(value);
  item.append(title, amount);
  return item;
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
  const institutionName=String(result.institution?.name || "").normalize("NFC");
  if(/গ(?:ড়|ড়)াডোবা|garadoba|goradoba/i.test(institutionName)) {
    watermark.style.setProperty("opacity",".02","important");
  }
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
  const studentIdentity = document.createElement("p");
  studentIdentity.className = "result-student-identity";
  const studentName = document.createElement("p");
  studentName.className = "result-student-name";
  studentName.textContent = bengaliDigits(result.studentName || "");
  const performance = document.createElement("div");
  performance.className = "result-performance";
  const displayFields = result.displayFields || {};
  const resultSubjects = result.subjects || [];
  const hasComponentScores = resultSubjects.some((subject) => Array.isArray(subject.components));
  const showHighestMarks = result.showHighestMarks === true || options.showHighestMarks === true;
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
    ["ক্লাস রোল", result.roll, displayFields.classRoll !== false],
    ["শ্রেণি", result.className, displayFields.className !== false],
    ["শাখা", result.branch, displayFields.branch !== false],
    ["ট্রেড", result.trade, displayFields.trade !== false],
    ["বিভাগ / ট্রেড", result.divisionTrade, displayFields.divisionTrade === true],
    ["বোর্ড রোল", result.boardRoll, displayFields.boardRoll !== false],
    ["আইডি", result.studentCode, displayFields.studentId !== false]
  ].filter(([, value, enabled]) => enabled && value != null && value !== "");
  identityParts.forEach(([label, value]) => {
    const item = document.createElement("span");
    item.className = "result-identity-chip";
    item.textContent = `${label}: ${bengaliDigits(value)}`;
    if (label === "ক্লাস রোল" || label === "শ্রেণি" || label === "বিভাগ / ট্রেড") studentIdentity.append(item);
    else metadata.append(item);
  });
  if (displayFields.meritRank !== false) {
    const rankSuffix = ({ 1: "ম", 2: "য়", 3: "য়", 4: "র্থ" })[rank] || "তম";
    performance.append(createResultStat("মেধাতালিকায় অবস্থান", `${number(rank)}${rankSuffix} স্থান`));
  }
  performance.append(createResultStat("শতকরা প্রাপ্ত নম্বর", `${number(result.percentage)}%`));
  performance.append(createResultStat("মোট প্রাপ্ত নম্বর", number(result.totalMarks)));
  performance.append(createResultStat("১ম স্থান অধিকারীর\nমোট প্রাপ্ত নম্বর", number(options.highestTotalMarks ?? result.totalMarks)));
  if (displayFields.failSubjectCount !== false) {
    performance.append(createResultStat("ফেল বিষয়", subjectsWithPassNumber.length ? number(failedSubjectCount) : "পাশ নম্বর দেওয়া নেই"));
  }
  if (displayFields.absentSubjectCount !== false) {
    performance.append(createResultStat("অনুপস্থিত বিষয়", number(absentSubjectCount)));
  }
  card.append(studentName, studentIdentity, performance, metadata);
  if (result.absent === true) {
    const absentBadge = document.createElement("p");
    absentBadge.className = "result-absent-badge";
    absentBadge.textContent = "অনুপস্থিত";
    card.append(absentBadge);
  }

  const table = document.createElement("table");
  table.className = `public-result-table${hasComponentScores ? ` component-score-table${showHighestMarks ? " component-score-table-maximum" : ""}` : ""}`;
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
      { key: "composition", label: "রচনামূলক" },
      { key: "objective", label: "নৈর্ব্যক্তিক" },
      { key: "practical", label: "ব্যবহারিক" }
    ].forEach((group) => {
      const groupHead = addCell(header, "th", group.label);
      groupHead.colSpan = showHighestMarks ? 4 : 3;
      groupHead.className = `score-group score-group-${group.key}`;
      ["পাশ", "প্রাপ্ত", ...(showHighestMarks ? ["সর্বোচ্চ"] : []), "পূর্ণমান"].forEach((label) => {
        const subHead = addCell(componentRow, "th", label);
        subHead.className = `score-subhead score-subhead-${group.key}`;
      });
    });
    const totalHead = addCell(header, "th", "মোট প্রাপ্ত");
    totalHead.rowSpan = 2;
    totalHead.className = "score-group-total";
  } else if (showPractical) {
    headers.push("বিষয়");
    if (hasTheory) headers.push("তাত্ত্বিক প্রাপ্ত নম্বর", "তাত্ত্বিক সর্বোচ্চ নম্বর");
    if (showTheoryPass) headers.push("তাত্ত্বিক পাশ নম্বর");
    headers.push("ব্যবহারিক প্রাপ্ত নম্বর", "ব্যবহারিক সর্বোচ্চ নম্বর");
    if (showPracticalPass) headers.push("ব্যবহারিক পাশ নম্বর");
    headers.push("মোট প্রাপ্ত নম্বর", "সর্বোচ্চ মোট নম্বর");
  } else {
    headers.push("বিষয়", "প্রাপ্ত নম্বর", "সর্বোচ্চ নম্বর");
    if (showTheoryPass) headers.push("তাত্ত্বিক পাশ নম্বর");
  }
  if (!hasComponentScores) headers.forEach((title) => addCell(header, "th", title));
  const tbody = table.createTBody();
  const componentScoreTotal = (subject) => (subject.components || []).reduce((sum, component) => sum + (Number(component.marks) || 0), 0);
  subjects.forEach((subject) => {
    const row = tbody.insertRow();
    const subjectAbsent = result.absent === true || subject.absent === true;
    addCell(row, "td", `${bengaliDigits(subject.name || "")}${subject.code ? ` (${bengaliDigits(subject.code)})` : ""}`);
    if (hasComponentScores) {
      const components = new Map((subject.components || []).map((component) => [component.key, component]));
      ["composition", "objective", "practical"].forEach((key) => {
        const component = components.get(key);
        addCell(row, "td", subject.passGroup || component?.passMarks == null ? "" : number(component.passMarks));
        if (!component) {
          addCell(row, "td", "");
          if (showHighestMarks) addCell(row, "td", "");
          addCell(row, "td", "");
        } else {
          addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(component.marks), component.marks, component.passMarks, subjectAbsent, Boolean(subject.passGroup && subject.groupPassed === false));
          const highest = options.highestMarks?.[`${subject.name || ""}|${subject.code || ""}|${key}`];
          if (showHighestMarks) addCell(row, "td", highest == null ? "" : number(highest));
          addCell(row, "td", number(component.fullMarks));
        }
      });
      addCell(row, "td", subjectAbsent ? "অনুপস্থিত" : number(componentScoreTotal(subject))).classList.add("score-total-mark");
    } else if (showPractical) {
      if (hasTheory) {
        const theoryActive = Number(subject.theoryFullMarks) > 0;
        if (!theoryActive) addCell(row, "td", "");
        else addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.theoryMarks), subject.theoryMarks, subject.theoryPassMarks ?? subject.passMarks, subjectAbsent);
        addCell(row, "td", theoryActive ? number(subject.theoryFullMarks) : "");
      }
      if (showTheoryPass) addCell(row, "td", subject.passGroup ? "" : Number(subject.theoryFullMarks) <= 0 || (subject.theoryPassMarks == null && subject.passMarks == null) ? "" : number(subject.theoryPassMarks ?? subject.passMarks));
      const practicalActive = Number(subject.practicalFullMarks) > 0;
      if (!practicalActive) addCell(row, "td", "");
      else addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.practicalMarks), subject.practicalMarks, subject.practicalPassMarks, subjectAbsent);
      addCell(row, "td", practicalActive ? number(subject.practicalFullMarks) : "");
      if (showPracticalPass) addCell(row, "td", !practicalActive || subject.practicalPassMarks == null || subject.practicalPassMarks === "" ? "" : number(subject.practicalPassMarks));
      const passMark = subject.theoryPassMarks ?? subject.passMarks;
      addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.marks), subject.marks, passMark, subjectAbsent);
      addCell(row, "td", number(subject.fullMarks));
    } else {
      addMarkCell(row, subjectAbsent ? "অনুপস্থিত" : number(subject.marks), subject.marks, subject.theoryPassMarks ?? subject.passMarks, subjectAbsent);
      addCell(row, "td", number(subject.fullMarks));
      if (showTheoryPass) addCell(row, "td", subject.passGroup ? "" : subject.theoryPassMarks == null && subject.passMarks == null ? "" : number(subject.theoryPassMarks ?? subject.passMarks));
    }
  });
  const sumMarks = (selector) => subjects.reduce((total, subject) => total + (Number(selector(subject)) || 0), 0);
  const scoreOrZero = (value, absent) => absent ? 0 : (Number(value) || 0);
  const totalRow = table.createTFoot().insertRow();
  totalRow.className = "result-total-row";
  addCell(totalRow, "td", "সর্বমোট নম্বর");
  if (hasComponentScores) {
    ["composition", "objective", "practical"].forEach((key) => {
      addCell(totalRow, "td", "");
      addCell(totalRow, "td", number(sumMarks((subject) => {
        const component = (subject.components || []).find((item) => item.key === key);
        return component ? scoreOrZero(component.marks, result.absent === true || subject.absent === true) : 0;
      })));
      if (showHighestMarks) addCell(totalRow, "td", "");
      addCell(totalRow, "td", "");
    });
    addCell(totalRow, "td", number(sumMarks((subject) => scoreOrZero(componentScoreTotal(subject), result.absent === true || subject.absent === true))));
  } else if (showPractical) {
    if (hasTheory) {
      addCell(totalRow, "td", number(sumMarks((subject) => scoreOrZero(subject.theoryMarks, result.absent === true || subject.absent === true))));
      addCell(totalRow, "td", number(sumMarks((subject) => subject.theoryFullMarks)));
    }
    if (showTheoryPass) addCell(totalRow, "td", "");
    addCell(totalRow, "td", number(sumMarks((subject) => scoreOrZero(subject.practicalMarks, result.absent === true || subject.absent === true))));
    addCell(totalRow, "td", number(sumMarks((subject) => subject.practicalFullMarks)));
    if (showPracticalPass) addCell(totalRow, "td", "");
    addCell(totalRow, "td", number(sumMarks((subject) => scoreOrZero(subject.marks, result.absent === true || subject.absent === true))));
    addCell(totalRow, "td", number(sumMarks((subject) => subject.fullMarks)));
  } else {
    addCell(totalRow, "td", number(sumMarks((subject) => scoreOrZero(subject.marks, result.absent === true || subject.absent === true))));
    addCell(totalRow, "td", number(sumMarks((subject) => subject.fullMarks)));
    if (showTheoryPass) addCell(totalRow, "td", "");
  }
  const tableWrap = document.createElement("div");
  tableWrap.className = "public-result-table-wrap";
  tableWrap.append(table);
  card.append(tableWrap);

  const combinedPassGroups = new Map();
  subjects.forEach((subject) => {
    if (subject.passGroup && !combinedPassGroups.has(subject.passGroup)) {
      const groupName = subject.passGroup === "bangla" ? "বাংলা ১ম ও ২য় পত্র" : subject.passGroup === "english" ? "ইংরেজি ১ম ও ২য় পত্র" : `${subject.name || "বিষয়"}`;
      combinedPassGroups.set(subject.passGroup, `${groupName} মিলে পাশ নম্বর ${number(subject.combinedPassMark)}`);
    }
  });
  if (combinedPassGroups.size) {
    const notes = document.createElement("ul");
    notes.className = "result-pass-notes";
    combinedPassGroups.forEach((label) => {
      const item = document.createElement("li");
      item.textContent = label;
      notes.append(item);
    });
    card.append(notes);
  }

  const signatures = document.createElement("div");
  signatures.className = "result-signatures";
  const parentSignature = document.createElement("div");
  parentSignature.textContent = "অভিভাবকের স্বাক্ষর";
  const classTeacherSignature = document.createElement("div");
  classTeacherSignature.textContent = "শ্রেণি শিক্ষকের স্বাক্ষর";
  if (result.classTeacherName) {
    const teacherName = document.createElement("small");
    teacherName.className = "result-class-teacher-name";
    teacherName.textContent = `(${result.classTeacherName})`;
    classTeacherSignature.append(teacherName);
  }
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

export function getHighestComponentMarks(results = []) {
  const highest = {};
  results.forEach((result) => (result.subjects || []).forEach((subject) => (subject.components || []).forEach((component) => {
    const key = `${subject.name || ""}|${subject.code || ""}|${component.key}`;
    const mark = Number(component.marks);
    if (Number.isFinite(mark)) highest[key] = Math.max(highest[key] ?? -Infinity, mark);
  })));
  return highest;
}

export function renderMeritList(records, target, options = {}) {
  const sorted = [...records].sort((a, b) => compareMerit(a, b)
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
  let previousStudent = null;
  sorted.forEach((student, index) => {
    if (!previousStudent || compareMerit(student, previousStudent) !== 0) rank = index + 1;
    previousStudent = student;
    const marks = Number(student.totalMarks || 0);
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



