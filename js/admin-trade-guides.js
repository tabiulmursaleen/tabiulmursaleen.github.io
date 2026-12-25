import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { auth } from "./firebase-config.js";
import { mountTradeGuideEditor } from "./trade-guide-editor.js";

const ADMIN_UIDS = ["wWuBEmlsaofgjAaQi7bfblsX6L62", "DvIuZNfTssWu6y49I6ewApHroFg2"];
const editor = mountTradeGuideEditor(document.getElementById("adminTradeGuideEditor"), {
  isAdmin: () => ADMIN_UIDS.includes(auth.currentUser?.uid),
  getTeacher: () => null
});

onAuthStateChanged(auth, async (user) => {
  if (ADMIN_UIDS.includes(user?.uid)) await editor?.load();
});
