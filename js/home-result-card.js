import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { db } from "./firebase-config.js";

const slider = document.querySelector(".hero-slider");
const card = slider?.querySelector(".hero-result-card");
if (slider && card) {
  onSnapshot(doc(db, "publicHomepageSettings", "btebResultCard"), (snapshot) => {
    const enabled = snapshot.exists() && snapshot.data().enabled === true;
    slider.classList.toggle("has-result-feature", enabled);
    card.hidden = !enabled;
  }, (error) => {
    console.error("হোম স্লাইডের ফলাফল কার্ড সেটিং পড়া যায়নি:", error);
    slider.classList.remove("has-result-feature");
    card.hidden = true;
  });
}
