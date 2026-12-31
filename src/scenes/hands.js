import * as THREE from "three";
import { PerspectiveCamera } from "three";
import { Scene } from "three";
import { GLTFLoader } from "three/examples/jsm/Addons.js";
import { createHandMaterial } from "../material/hand.material";
import gsap from "gsap";

export function HandScene({ pane, finalPass, renderer }) {
  const MetaData = {
    active: true,
    id: "hand",
  };

  // ---------- Scene ----------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111111);

  // ---------- Camera ----------
  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    100,
  );
  camera.position.set(3, 0, 0);

  // ---------- Lights ----------
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const dirLight = new THREE.DirectionalLight(0xffffff, 2);
  dirLight.position.set(3, 5, 4);
  scene.add(dirLight);

  const loader = new GLTFLoader();

  // ---------- Tunables ----------
  const INTRO = {
    start: 0.3,
    revealDuration: 3.4,
    revealEase: "power3.out",
    unfoldOverlap: 0.5,
    unfoldDuration: 2.2,
    unfoldEase: "power2.inOut",
    fingerStagger: 0.14,
    fingerOrder: ["index", "middle", "ring", "pinky", "thumb"],
  };
  const IDLE = { curl: 0.03, float: 0.004, speed: 0.7 };

  // ---------- Model & Animation ----------
  let hand = null;
  let mixer = null;
  let revealAction = null;
  let fingerActions = [];
  const handBase = new THREE.Vector3();
  let handSize = 1;

  const state = { introDone: false, idleWeight: { value: 0 } };
  const camUp = new THREE.Vector3();

  const handMaterial = createHandMaterial({}, pane);

  function splitByFinger(clip) {
    const groups = {};
    clip.tracks.forEach((track) => {
      const m = track.name
        .toLowerCase()
        .match(/thumb|index|middle|ring|pinky|pinkie|little/);
      let key = m ? m[0] : "other";
      if (key === "pinkie" || key === "little") key = "pinky";
      (groups[key] ||= []).push(track);
    });
    return groups;
  }

  let AnimateIn = null;

  loader.load(
    "/models/hand.glb",
    (gltf) => {
      hand = gltf.scene;

      hand.traverse((child) => {
        if (child.isMesh) {
          child.material = handMaterial;
        }
        if (child.isSkinnedMesh) child.frustumCulled = false;
      });

      scene.add(hand);

      // ---------- Copy GLB camera ----------
      const glbCamera = gltf.cameras?.[0];
      if (glbCamera) {
        camera.position.copy(glbCamera.position);
        camera.quaternion.copy(glbCamera.quaternion);
        if (glbCamera.isPerspectiveCamera) {
          camera.fov = glbCamera.fov;
          camera.near = glbCamera.near;
          camera.far = glbCamera.far;
          camera.updateProjectionMatrix();
        }
      }

      // ---------- Measure the hand ----------
      hand.updateMatrixWorld(true);
      const box = new THREE.Box3();
      hand.traverse((c) => {
        if (c.isMesh) {
          c.geometry.computeBoundingBox();
          box.union(c.geometry.boundingBox.clone().applyMatrix4(c.matrixWorld));
        }
      });
      handSize = box.getSize(new THREE.Vector3()).length() || 1;
      handBase.copy(hand.position);

      // ---------- Clips ----------
      mixer = new THREE.AnimationMixer(hand);

      const revealClip = THREE.AnimationClip.findByName(
        gltf.animations,
        "hand_reveal",
      );
      const unfoldClip = THREE.AnimationClip.findByName(
        gltf.animations,
        "hand_unfold",
      );

      if (!revealClip || !unfoldClip) {
        console.warn(
          "Missing clip. Found:",
          gltf.animations.map((c) => c.name),
        );
        return;
      }

      const makeAction = (clip) => {
        const a = mixer.clipAction(clip);
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
        a.play();
        a.paused = true;
        a.time = 0;
        return a;
      };

      revealAction = makeAction(revealClip);

      const groups = splitByFinger(unfoldClip);
      const presentFingers = INTRO.fingerOrder.filter((k) => groups[k]);

      const parts = Object.entries(groups).map(([name, tracks]) => {
        const clip = new THREE.AnimationClip(
          `unfold_${name}`,
          unfoldClip.duration,
          tracks,
        );
        return {
          name,
          action: makeAction(clip),
          duration: unfoldClip.duration,
        };
      });
      fingerActions = parts.filter((p) => presentFingers.includes(p.name));

      mixer.update(0);

      // ---------- Cinematic state: start dark ----------
      const u = handMaterial.uniforms;
      const rest = {
        fresnel: u.uFresnelIntensity.value,
        gradStart: u.uGradientStart.value,
        fov: camera.fov,
      };

      u.uFresnelIntensity.value = 0;
      u.uGradientStart.value = 0.98;

      camera.updateProjectionMatrix();

      // ---------- Intro timeline ----------
      const T0 = INTRO.start;
      const unfoldStart = T0 + INTRO.revealDuration * INTRO.unfoldOverlap;

      const tl = gsap.timeline({
        onComplete: () => {},
      });

      const scrub = (part, dur, ease, at) => {
        const p = { t: 0 };
        tl.to(
          p,
          {
            t: 1,
            duration: dur,
            ease,
            onUpdate: () => {
              part.action.time = p.t * part.duration;
            },
          },
          at,
        );
      };

      scrub(
        { action: revealAction, duration: revealClip.duration },
        INTRO.revealDuration,
        INTRO.revealEase,
        T0,
      );

      let unfoldEnd = unfoldStart;
      parts.forEach((part) => {
        const idx = presentFingers.indexOf(part.name);
        const isFinger = idx !== -1;
        const delay = isFinger ? idx * INTRO.fingerStagger : 0;
        const dur = INTRO.unfoldDuration * (1 + (isFinger ? idx : 0) * 0.06);
        scrub(part, dur, INTRO.unfoldEase, unfoldStart + delay);
        unfoldEnd = Math.max(unfoldEnd, unfoldStart + delay + dur);
      });

      const total = unfoldEnd + 0.8;

      AnimateIn = ({bloomPass}) => {
        bloomPass.strength = rest.bloom * 0.3;
        renderer.toneMappingExposure = 0;

        const tl = gsap.timeline();

        tl.to(
          renderer,
          {
            toneMappingExposure: 1,
            duration: 2.0,
            ease: "power2.out",
          },
          0.1,
        );
        tl.to(
          bloomPass,
          {
            strength: rest.bloom * 0.6,
            duration: unfoldStart,
            ease: "power1.inOut",
          },
          0,
        );
        tl.to(
          bloomPass,
          {
            strength: rest.bloom * 1.55,
            duration: unfoldEnd - unfoldStart,
            ease: "power2.in",
          },
          unfoldStart,
        );
        tl.to(
          bloomPass,
          { strength: rest.bloom, duration: 1.8, ease: "power3.out" },
          unfoldEnd,
        );
        tl.to(
          finalPass.uniforms.uVignette,
          { value: rest.vignette, duration: total, ease: "power2.inOut" },
          0.3,
        );
        tl.to(
          finalPass.uniforms.uGrain,
          { value: rest.grain, duration: total, ease: "power1.out" },
          0.3,
        );
        tl.to(
          camera,
          {
            fov: rest.fov,
            duration: total,
            ease: "power2.inOut",
            onUpdate: () => camera.updateProjectionMatrix(),
          },
          0,
        );
        tl.to(
          u.uFresnelIntensity,
          {
            value: rest.fresnel,
            duration: INTRO.revealDuration * 0.7,
            ease: "power2.out",
          },
          T0 + 0.2,
        );
        tl.to(
          fu.uAberration,
          { value: rest.aberration, duration: 1.8, ease: "power2.inOut" },
          T0 + 0.6,
        );
        tl.to(
          u.uGradientStart,
          {
            value: rest.gradStart,
            duration: (unfoldEnd - unfoldStart) * 0.9,
            ease: "power2.inOut",
          },
          unfoldStart + 0.2,
        );

        tl.to(
          state.idleWeight,
          { value: 1, duration: 2.0, ease: "power2.inOut" },
          unfoldEnd - 0.4,
        );
        tl.add(() => {
          state.introDone = true;
        }, unfoldEnd);
      };
    },
    undefined,
    (error) => console.error("Error loading model:", error),
  );

  // ---------- Idle ----------
  function updateHand(elapsed) {
    if (!hand) return;

    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const w = state.idleWeight.value * 0.01;
    const offset = Math.sin(elapsed * IDLE.speed) * handSize * IDLE.float * w;
    hand.position.copy(handBase).addScaledVector(camUp, offset);

    if (state.introDone) {
      fingerActions.forEach((f, i) => {
        const breath =
          0.5 + 0.5 * Math.sin(elapsed * IDLE.speed * 1.3 + i * 0.9);
        f.action.time = f.duration * (1 - IDLE.curl * breath * w);
      });
    }
  }

  const update = (delta, elapsed) => {
    updateHand(elapsed);
    if (mixer) mixer.update(delta);

    handMaterial.uniforms.uTime.value = elapsed;
  };

  return {
    AnimateIn,
    camera,
    scene,
    metadata: MetaData,
    updateHand,
    update,
  };
}
