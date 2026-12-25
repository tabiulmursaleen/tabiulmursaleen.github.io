import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";

export const PRIMARY_ADMIN_UID = "wWuBEmlsaofgjAaQi7bfblsX6L62";
export const SAMIUL_ADMIN_UID = "DvIuZNfTssWu6y49I6ewApHroFg2";

export function isPrimaryAdmin(user = auth.currentUser) {
  return Boolean(user && user.uid === PRIMARY_ADMIN_UID);
}

export async function isAdminUser(user = auth.currentUser) {
  if (!user) return false;
  if (isPrimaryAdmin(user)) return true;
  if (user.uid === SAMIUL_ADMIN_UID) return true;
  try {
    const snapshot = await getDoc(doc(db, "adminUsers", user.uid));
    return snapshot.exists() && snapshot.data().active === true;
  } catch (error) {
    console.error("অ্যাডমিন অনুমতি যাচাই করা যায়নি:", error);
    return false;
  }
}
