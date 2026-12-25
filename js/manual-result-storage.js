import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { auth, db } from "./firebase-config.js";

const exams = collection(db, "manualResultExams");

export function watchResultSession(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function listManualExams() {
  if (!auth.currentUser) throw new Error("সংরক্ষিত পরীক্ষা দেখতে আগে এডমিনে লগইন করুন।");
  const snapshot = await getDocs(exams);
  return snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
    .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
}

export async function saveManualExam(id, form, records) {
  if (!auth.currentUser) throw new Error("সার্ভারে সংরক্ষণ করতে আগে এডমিনে লগইন করুন।");
  const reference = id ? doc(exams, id) : doc(exams);
  const existing = id ? await getDoc(reference) : null;
  const creator = {
    uid: auth.currentUser.uid,
    name: auth.currentUser.displayName || auth.currentUser.email || "অ্যাডমিন",
    email: auth.currentUser.email || ""
  };
  const totals = records.map(({ studentName, roll, totalMarks, fullMarks, percentage, passedSubjectCount }) =>
    ({ studentName, roll, totalMarks, fullMarks, percentage, passedSubjectCount }));
  await setDoc(reference, {
    form,
    totals,
    ...(existing?.exists() ? {} : { createdAt: serverTimestamp(), createdBy: creator }),
    updatedBy: creator,
    updatedAt: serverTimestamp()
  });
  return reference.id;
}

export async function deleteManualExam(id) {
  if (!auth.currentUser) throw new Error("পরীক্ষা মুছতে আগে এডমিনে লগইন করুন।");
  await deleteDoc(doc(exams, id));
}
