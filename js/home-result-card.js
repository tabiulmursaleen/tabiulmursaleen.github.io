import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { db } from "./firebase-config.js";

const slider = document.querySelector(".hero-slider");
const card = slider?.querySelector(".hero-result-card");
const frame = card?.querySelector("iframe[data-src]");
const frameArea = card?.querySelector(".hero-result-frame-area");
if (frameArea) {
  const fitPortal = () => {
    const width = frameArea.getBoundingClientRect().width;
    if (width > 0) frameArea.style.setProperty("--portal-scale", String(Math.min(1, width / 570)));
  };
  new ResizeObserver(fitPortal).observe(frameArea);
  fitPortal();
}
if (slider && card) {
  onSnapshot(doc(db, "publicHomepageSettings", "btebResultCard"), (snapshot) => {
    const enabled = snapshot.exists() && snapshot.data().enabled === true;
    slider.classList.toggle("has-result-feature", enabled);
    card.hidden = !enabled;
    if (enabled && frame && !frame.hasAttribute("src")) frame.src = frame.dataset.src;
    if (!enabled && frame) frame.removeAttribute("src");
  }, (error) => {
    console.error("হোম স্লাইডের ফলাফল কার্ড সেটিং পড়া যায়নি:", error);
    slider.classList.remove("has-result-feature");
    card.hidden = true;
    frame?.removeAttribute("src");
  });
}
