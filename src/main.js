import "./style.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { createHandMaterial } from "./material/hand.material";
import PostVertex from "./postprocessing/shaders/vertex.glsl";
import PostFragment from "./postprocessing/shaders/fragment.glsl";
import { Pane } from "tweakpane";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { HandScene } from "./scenes/hands";
import { GPGPUMouse } from "./mouse/mouse";

gsap.registerPlugin(SplitText);

const canvas = document.querySelector("canvas");
const pane = new Pane({});
pane.hidden = true;

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, canvas });
const initialDpr = Math.min(window.devicePixelRatio, 2);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(initialDpr);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

let CurrentScene = 0;

const scenes = [];

// ---------- Post-processing ----------
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uComputed: { value: null },
    uResolution: {
      value: new THREE.Vector2(
        window.innerWidth * initialDpr,
        window.innerHeight * initialDpr,
      ),
    },
    uCellSize: { value: 28.0 },
    uTime: { value: 0 },
    uAberration: { value: 0.0 },
    uGrain: { value: 0.15 },
    uVignette: { value: 0.9 },
  },
  vertexShader: PostVertex,
  fragmentShader: PostFragment,
};

const handScene = new HandScene({ pane, finalPass: FinalShader, renderer });
scenes.push(handScene);

const composer = new EffectComposer(renderer);
composer.setPixelRatio(initialDpr);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(
  new RenderPass(scenes[CurrentScene].scene, scenes[CurrentScene].camera),
);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.29,
  1.19,
  0,
);
composer.addPass(bloomPass);
bloomPass.highPassUniforms.smoothWidth.value = 0.1;

composer.addPass(new OutputPass());
composer.addPass(new SMAAPass(window.innerWidth, window.innerHeight));

const finalPass = new ShaderPass(FinalShader);
composer.addPass(finalPass);

// ---------- Post-processing controls ----------
const fx = pane.addFolder({ title: "Post Processing", expanded: false });
fx.addBinding(bloomPass, "strength", {
  label: "Bloom Strength",
  min: 0,
  max: 3,
  step: 0.01,
});
fx.addBinding(bloomPass, "radius", {
  label: "Bloom Radius",
  min: 0,
  max: 1.5,
  step: 0.01,
});
fx.addBinding(bloomPass, "threshold", {
  label: "Bloom Threshold",
  min: 0,
  max: 1,
  step: 0.01,
});
fx.addBinding(bloomPass.highPassUniforms.smoothWidth, "value", {
  label: "Bloom Softness",
  min: 0.01,
  max: 1,
  step: 0.01,
});
fx.addBinding(finalPass.uniforms.uCellSize, "value", {
  label: "Vector Cell Size",
  min: 10,
  max: 80,
  step: 1,
});
fx.addBinding(finalPass.uniforms.uAberration, "value", {
  label: "Aberration",
  min: 0,
  max: 0.02,
  step: 0.0001,
});
fx.addBinding(finalPass.uniforms.uGrain, "value", {
  label: "Grain",
  min: 0,
  max: 0.3,
  step: 0.001,
});
fx.addBinding(finalPass.uniforms.uVignette, "value", {
  label: "Vignette",
  min: 0,
  max: 1.5,
  step: 0.01,
});

// ---------- Resize ----------
window.addEventListener("resize", () => {
  const dpr = Math.min(window.devicePixelRatio, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;

  renderer.setSize(width, height);
  renderer.setPixelRatio(dpr);

  composer.setSize(width, height);
  composer.setPixelRatio(dpr);

  bloomPass.resolution.set(width, height);
  finalPass.uniforms.uResolution.value.set(width * dpr, height * dpr);
});

const timer = new THREE.Timer();

// handScene.AnimateIn({ bloomPass });

const OnCompute = (computed) => {
  finalPass.uniforms.uComputed.value = computed;
};

const MouseSim = GPGPUMouse({ renderer, onCompute: OnCompute });

// ---------- Loop ----------
function animate() {
  requestAnimationFrame(animate);

  timer.update();
  const delta = Math.min(timer.getDelta(), 0.05);
  const elapsed = timer.getElapsed();

  scenes.forEach((scene) => {
    if (scene.metadata.active) {
      scene.update(delta, elapsed);
    }
  });

  MouseSim.update(delta);

  finalPass.uniforms.uTime.value += delta;

  composer.render();
}
animate();
