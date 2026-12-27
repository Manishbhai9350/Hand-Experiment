import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(SplitText);
if (typeof SplitText.register === "function") {
  SplitText.register(gsap);
}

export function UIAnimations() {

  const HudTitle = document.querySelector(".hud__title");

  console.log(HudTitle);

  console.log("SplitText:", SplitText, "gsap version:", gsap.version);

  const splitedText = new SplitText(HudTitle);
}
