import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, serverTimestamp, where } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { isAdminUser } from "./admin-auth.js";

const papers = collection(db, "questionPapers");

function waitForSignedInSession() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve, reject) => {
    let unsubscribe = () => {};
    unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      if (user) resolve(user);
      else reject(new Error("প্রশ্নপত্র ব্যবহারের আগে এডমিন অথবা শিক্ষক হিসাবে লগইন করুন।"));
    }, reject);
  });
}

async function getSessionIdentity() {
  const user = await waitForSignedInSession();
  if (await isAdminUser(user)) {
    return {
      kind: "admin",
      user,
      identity: {
        uid: user.uid,
        name: user.displayName || user.email || "অ্যাডমিন",
        email: user.email || ""
      }
    };
  }

  if (!user.isAnonymous) {
    throw new Error("এই বিভাগটি এডমিন অথবা শিক্ষক সেশন দিয়ে ব্যবহার করতে হবে।");
  }

  const sessionSnapshot = await getDoc(doc(db, "teacherSessions", user.uid));
  if (!sessionSnapshot.exists()) {
    throw new Error("প্রশ্নপত্র ব্যবহারের আগে শিক্ষক নাম ও জন্মতারিখ দিয়ে প্রবেশ করুন।");
  }
  const teacherId = sessionSnapshot.data().teacherId;
  if (!teacherId) {
    throw new Error("শিক্ষকের পরিচয় পাওয়া যায়নি। আবার লগইন করুন।");
  }

  let teacherName = teacherId;
  try {
    const directorySnapshot = await getDoc(doc(db, "publicTeacherDirectory", teacherId));
    if (directorySnapshot.exists()) {
      teacherName = directorySnapshot.data().name || teacherName;
    }
  } catch {
    // The teacher ID remains a stable fallback for ownership and display.
  }

  return {
    kind: "teacher",
    user,
    teacherId,
    teacherName,
    identity: {
      uid: user.uid,
      name: teacherName,
      email: ""
    }
  };
}

export async function savePaper(draft, id = "") {
  const session = await getSessionIdentity();
  const reference = id ? doc(papers, id) : doc(papers);
  const existing = id ? await getDoc(reference) : null;
  if (session.kind === "teacher" && existing?.exists()) {
    const existingData = existing.data();
    if (existingData.authorTeacherId !== session.teacherId) {
      throw new Error("এই প্রশ্নপত্র অন্য শিক্ষকের; এটি সম্পাদনা করা যাবে না।");
    }
  }
  const ownership = session.kind === "teacher" && !existing?.exists()
    ? {
        ownerUid: session.user.uid,
        authorName: session.teacherName,
        authorTeacherId: session.teacherId
      }
    : {};
  await setDoc(reference, {
    draft,
    ...ownership,
    ...(existing?.exists() ? {} : { createdAt: serverTimestamp(), createdBy: session.identity }),
    updatedBy: session.identity,
    updatedAt: serverTimestamp()
  }, { merge: true });
  return reference.id;
}

function normalizePaperForList(paper) {
  if (paper.draft && Array.isArray(paper.draft.sections)) return paper;
  if (!Array.isArray(paper.questions) && !Array.isArray(paper.sections)) return null;
  const meta = {
    institution: typeof paper.institution === "string" ? paper.institution : paper.institution?.name || "",
    exam: paper.exam || "", year: String(paper.year || ""), subject: paper.subject || "",
    code: paper.subjectCode || "", duration: paper.duration || "", total: String(paper.fullMarks || ""),
    note: ""
  };
  const sourceSections = Array.isArray(paper.sections) && paper.sections.length
    ? paper.sections : [{ questions: paper.questions || [] }];
  const sections = sourceSections.map((section, index) => {
    const questions = Array.isArray(section.questions) ? section.questions : index === 0 ? paper.questions || [] : [];
    return {
      letter: section.letter || "কখগঘ"[index] || String(index + 1),
      name: section.name || "", marks: section.marksText || "",
      creative: Boolean(section.creative || paper.creative),
      questions: questions.filter(q => q && typeof q === "object").map(q => ({
        text: q.text || "", mark: String(q.mark || q.marks || ""),
        creative: Boolean(q.stimulus || paper.creative), stimulus: q.stimulus || "",
        subquestions: (Array.isArray(q.branches) ? q.branches : []).map(branch => ({
          text: branch.text || "", mark: String(branch.marks || "")
        }))
      }))
    };
  });
  return { ...paper, draft: { meta, sections }, legacyFormat: true };
}

export async function listPapers() {
  const session = await getSessionIdentity();
  const source = session.kind === "teacher"
    ? query(papers, where("authorTeacherId", "==", session.teacherId))
    : papers;
  const snapshot = await getDocs(source);
  return snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
    .map(normalizePaperForList).filter(Boolean)
    .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
}

export async function deletePaper(id) {
  const session = await getSessionIdentity();
  if (!id) throw new Error("মুছে ফেলার জন্য প্রশ্নপত্র নির্বাচন করুন।");
  if (session.kind === "teacher") {
    const existing = await getDoc(doc(papers, id));
    if (!existing.exists()) throw new Error("প্রশ্নপত্রটি পাওয়া যায়নি।");
    const data = existing.data();
    if (data.authorTeacherId !== session.teacherId) {
      throw new Error("এই প্রশ্নপত্র অন্য শিক্ষকের; এটি মুছে ফেলা যাবে না।");
    }
  }
  await deleteDoc(doc(papers, id));
}
