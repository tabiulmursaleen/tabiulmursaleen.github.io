import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { auth } from "./firebase-config.js";
import { mountTradeGuideEditor } from "./trade-guide-editor.js";

const ADMIN_UID = "wWuBEmlsaofgjAaQi7bfblsX6L62";
const editor = mountTradeGuideEditor(document.getElementById("adminTradeGuideEditor"), {
  isAdmin: () => auth.currentUser?.uid === ADMIN_UID,
  getTeacher: () => null
});

onAuthStateChanged(auth, async (user) => {
  if (user?.uid === ADMIN_UID) await editor?.load();
});
