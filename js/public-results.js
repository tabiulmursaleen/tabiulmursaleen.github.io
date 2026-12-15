import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import { db } from "./firebase-config.js";
import { number, yearNumber, renderResult, renderMeritList, getHighestComponentMarks } from "./result-renderer.js";

const form = document.getElementById("publicResultSearch");
const resultYearSelect = document.getElementById("publicResultYear");
const resultClassSelect = document.getElementById("publicResultClass");
const resultRollSelect = document.getElementById("publicResultRoll");
const status = document.getElementById("publicResultStatus");
const resultList = document.getElementById("publicResultList");
const meritForm = document.getElementById("meritSearch");
const meritStatus = document.getElementById("meritStatus");
const meritResults = document.getElementById("meritResults");
const resultTabs = [...document.querySelectorAll(".result-tab[data-panel]")];
const resultAccessGate = document.getElementById("resultAccessGate");
const resultAccessForm = document.getElementById("resultAccessForm");
const resultAccessPassword = document.getElementById("resultAccessPassword");
const resultAccessMessage = document.getElementById("resultAccessMessage");
const publicResultsProtected = document.getElementById("publicResultsProtected");
const RESULT_PAGE_PASSWORD = "136065";
const RESULT_UNLOCK_KEY = "publicResultsUnlocked";
let publishedResultsPromise;
let publishedStudentsPromise;
let resultsInitialized = false;

function activateResultTab(tabId, updateHash = true) {
  const selected = resultTabs.find((tab) => tab.id === tabId) || resultTabs[0];
  if (!selected) return;
  resultTabs.forEach((tab) => {
    const active = tab === selected;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(tab.dataset.panel);
    if (panel) panel.hidden = !active;
  });
  if (updateHash) history.replaceState(null, "", selected.dataset.hash || "#single");
}

resultTabs.forEach((tab) => tab.addEventListener("click", () => activateResultTab(tab.id)));
if (resultTabs.length) {
  const initialTab = location.hash === "#merit" ? "meritResultTab" : "singleResultTab";
  activateResultTab(initialTab, false);
  window.addEventListener("hashchange", () => activateResultTab(location.hash === "#merit" ? "meritResultTab" : "singleResultTab", false));
}

function loadPublishedResults() {
  if (!publishedResultsPromise) {
    publishedResultsPromise = getDocs(query(
      collection(db, "publicStudentResults"),
      where("published", "==", true)
    )).then((snapshot) => snapshot.docs.map((item) => item.data()));
  }
  return publishedResultsPromise;
}

function loadPublishedStudents() {
  if (!publishedStudentsPromise) {
    publishedStudentsPromise = getDocs(query(
      collection(db, "studentDirectory"),
      where("published", "==", true)
    )).then((snapshot) => snapshot.docs.map((item) => item.data()));
  }
  return publishedStudentsPromise;
}

function resultStudentKey(student) {
  return student.studentCode ? `code:${student.studentCode}` : `name:${String(student.studentName || student.name || "").trim().toLocaleLowerCase("bn-BD")}`;
}

if (meritForm) {
const yearSelect = document.getElementById("meritYear");
for (let year = new Date().getFullYear(); year >= 2020; year--) {
  const option = document.createElement("option");
  option.value = String(year);
  option.textContent = number(year);
  yearSelect.append(option);
}

meritForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  meritStatus.hidden = false;
  meritStatus.textContent = "মেধাতালিকা খোঁজা হচ্ছে...";
  meritResults.replaceChildren();
  try {
    const all = await loadPublishedResults();
    const matches = all.filter((result) => result.className === document.getElementById("meritClass").value
      && Number(result.year) === Number(yearSelect.value)
      && result.exam === document.getElementById("meritExam").value);
    if (!matches.length) {
      meritStatus.textContent = "নির্বাচিত শ্রেণি, সাল ও পরীক্ষার কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।";
      return;
    }
    meritStatus.hidden = true;
    renderMeritList(matches, meritResults);
  } catch (error) {
    console.error("মেধাতালিকা খোঁজার সমস্যা:", error);
    meritStatus.textContent = "মেধাতালিকা লোড করা যায়নি। Firestore access rules পরীক্ষা করুন।";
  }
});

}

window.addEventListener("afterprint", () => {
  document.body.classList.remove("print-single-result", "print-merit");
  document.querySelectorAll(".public-result-card").forEach((item) => item.classList.remove("print-target"));
  document.getElementById("singleResultPrintRoot")?.replaceChildren();
});

if (form) form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const selectedYear = Number(resultYearSelect?.value || 0);
  const className = resultClassSelect?.value || "";
  const selectedStudentKey = resultRollSelect?.value || "";
  if (!selectedYear || !className || !selectedStudentKey) {
    status.textContent = "সাল, শ্রেণি ও শিক্ষার্থী নির্বাচন করুন।";
    status.hidden = false;
    return;
  }
  form.querySelector("button").disabled = true;
  status.hidden = false;
  status.textContent = "ফলাফল খোঁজা হচ্ছে...";
  resultList.replaceChildren();

  try {
    const allResults = await loadPublishedResults();
    const selectedByCode = selectedStudentKey.startsWith("code:");
    const selectedIdentity = selectedStudentKey.slice(selectedStudentKey.indexOf(":") + 1);
    const matches = allResults
      .filter((result) => (selectedByCode
        ? result.studentCode === selectedIdentity
        : String(result.studentName || "").trim().toLocaleLowerCase("bn-BD") === selectedIdentity)
        && result.className === className
        && Number(result.year) === selectedYear)
      .sort((a, b) => (b.year || 0) - (a.year || 0) || (a.exam || "").localeCompare(b.exam || "", "bn"));

    if (!matches.length) {
      status.textContent = "নির্বাচিত সাল, শ্রেণি ও রোলের কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।";
      return;
    }

    status.textContent = `${number(matches.length)}টি ফলাফল পাওয়া গেছে।`;
    matches.forEach((result) => {
      const cohort = allResults.filter((candidate) => candidate.className === result.className
        && Number(candidate.year) === Number(result.year)
        && candidate.exam === result.exam);
      const higherScores = cohort.filter((candidate) => Number(candidate.totalMarks || 0) > Number(result.totalMarks || 0)).length;
      const highestTotalMarks = Math.max(...cohort.map((candidate) => Number(candidate.totalMarks) || 0));
      resultList.append(renderResult(result, higherScores + 1, { highestMarks: getHighestComponentMarks(cohort), highestTotalMarks }));
    });
  } catch (error) {
    console.error("ফলাফল খোঁজার সমস্যা:", error);
    status.textContent = "ফলাফল খোঁজা যায়নি। Firestore access rules পরীক্ষা করুন।";
  } finally {
    form.querySelector("button").disabled = false;
  }
});

if (resultYearSelect && resultClassSelect && resultRollSelect) {
  const populateResultRolls = async () => {
    const year = Number(resultYearSelect.value || 0);
    const className = resultClassSelect.value;
    const canLoad = Boolean(year && className);
    resultRollSelect.replaceChildren(new Option(canLoad ? "শিক্ষার্থী বা রোল নির্বাচন করুন" : "আগে সাল ও শ্রেণি নির্বাচন করুন", ""));
    resultRollSelect.disabled = !canLoad;
    if (!canLoad) return;
    try {
      const [allResults, allStudents] = await Promise.all([loadPublishedResults(), loadPublishedStudents()]);
      const yearStudents = allStudents.filter((student) => {
        const studentYear = Number(student.academicYear || student.session || 0);
        return student.className === className && (!studentYear || studentYear === year);
      });
      const classResults = allResults.filter((result) => Number(result.year) === year && result.className === className);
      const studentsByKey = new Map();
      yearStudents.forEach((student) => {
        const normalized = { ...student, studentName: student.name || student.studentName || "" };
        studentsByKey.set(resultStudentKey(normalized), normalized);
      });
      classResults.forEach((result) => {
        const key = resultStudentKey(result);
        if (!key.endsWith(":")) studentsByKey.set(key, { ...studentsByKey.get(key), ...result });
      });
      [...studentsByKey.values()]
        .sort((a, b) => {
          const aHasRoll = a.roll != null && String(a.roll).trim() !== "";
          const bHasRoll = b.roll != null && String(b.roll).trim() !== "";
          if (aHasRoll !== bHasRoll) return aHasRoll ? -1 : 1;
          if (aHasRoll) {
            const rollOrder = Number(a.roll) - Number(b.roll);
            if (Number.isFinite(rollOrder) && rollOrder !== 0) return rollOrder;
          }
          return String(a.studentName || "").localeCompare(String(b.studentName || ""), "bn");
        })
        .forEach((student) => {
          const studentName = student.studentName || student.name || student.studentCode;
          const roll = student.roll != null && String(student.roll).trim() !== "" ? `${student.roll} · ` : "রোল নেই · ";
          const option = new Option(`${roll}${studentName}`, resultStudentKey(student));
          resultRollSelect.append(option);
        });
      if (!studentsByKey.size) resultRollSelect.replaceChildren(new Option("এই সাল ও শ্রেণির শিক্ষার্থী পাওয়া যায়নি", ""));
    } catch (error) {
      console.error("রোল তালিকা লোড হয়নি:", error);
      resultRollSelect.replaceChildren(new Option("রোল তালিকা লোড করা যায়নি", ""));
    }
  };
  resultYearSelect.addEventListener("change", populateResultRolls);
  resultClassSelect.addEventListener("change", populateResultRolls);
}

async function initializePublicResults() {
  if (resultsInitialized) return;
  resultsInitialized = true;
  try {
    const results = await loadPublishedResults();
    const years = [...new Set(results.map((result) => Number(result.year)).filter(Boolean))].sort((a, b) => b - a);
    years.forEach((year) => resultYearSelect.add(new Option(yearNumber(year), String(year))));
    if (!years.length) resultYearSelect.add(new Option("প্রকাশিত ফল নেই", ""));

    const examSelect = document.getElementById("meritExam");
    [...new Set(results.map((result) => result.exam).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "bn"))
      .forEach((exam) => examSelect.add(new Option(exam, exam)));
  } catch (error) {
    console.error("প্রকাশিত ফলাফলের তালিকা লোড হয়নি:", error);
    status.textContent = "ফলাফলের তথ্য লোড করা যায়নি। Firestore access rules পরীক্ষা করুন।";
    status.hidden = false;
  }
}

function unlockPublicResults() {
  resultAccessGate.hidden = true;
  publicResultsProtected.hidden = false;
  initializePublicResults();
}

resultAccessForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (resultAccessPassword.value.trim() !== RESULT_PAGE_PASSWORD) {
    resultAccessMessage.textContent = "পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।";
    resultAccessPassword.value = "";
    resultAccessPassword.focus();
    return;
  }
  sessionStorage.setItem(RESULT_UNLOCK_KEY, "true");
  unlockPublicResults();
});

if (resultAccessForm && sessionStorage.getItem(RESULT_UNLOCK_KEY) === "true") unlockPublicResults();

