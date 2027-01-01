import * as THREE from "three";
import SimulationShader from "./shaders/simulation.glsl";

export function GPGPUMouse({
  renderer = new THREE.WebGLRenderer(),
  onCompute,
}) {
  const OrthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1);

  OrthoCamera.position.z = 5;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("blue");
  scene.add(OrthoCamera);

  let CurrentMouse = {
    x: 0.5,
    y: 0.5,
  };
  let TargetMouse = {
    x: 0.51,
    y: 0.51,
  };
  let PrevMouse = {
    x: 0.49,
    y: 0.49,
  };

  const Sim_Width = 512;
  const Sim_Height = 512;

  let RTA = new THREE.RenderTarget(Sim_Width, Sim_Height, {
    type: THREE.FloatType,
  });
  let RTB = new THREE.RenderTarget(Sim_Width, Sim_Height, {
    type: THREE.FloatType,
  });

  const RenderMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMouse: { value: new THREE.Vector2(CurrentMouse.x, CurrentMouse.y) },
      uPrevMouse: { value: new THREE.Vector2(PrevMouse.x, PrevMouse.y) },
      uComputed: { value: null },
      uResolution: { value: [Sim_Width, Sim_Height] },
    },
    vertexShader: /* glsl */ `
    
    varying vec2 vUv;

    void main(){
    
        vUv = uv;
        
        gl_Position = vec4(position,1.0);
    
    }
    
    `,
    fragmentShader: SimulationShader,
  });

  const RenderPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    RenderMaterial,
  );

  scene.add(RenderPlane);

  let CurrentRT = "A";
  let InitialRendered = false;

  let UpdatedRT = RTA;

  const update = (dt) => {
    if (!InitialRendered) {
      renderer.setRenderTarget(RTA);
      renderer.render(scene, OrthoCamera);
      renderer.setRenderTarget(RTB);
      renderer.render(scene, OrthoCamera);
      renderer.setRenderTarget(null);

      InitialRendered = true;
    }

    PrevMouse.x = CurrentMouse.x;
    PrevMouse.y = CurrentMouse.y;

    CurrentMouse.x += (TargetMouse.x - CurrentMouse.x) * 0.1;
    CurrentMouse.y += (TargetMouse.y - CurrentMouse.y) * 0.1;

    RenderMaterial.uniforms.uMouse.value.set(CurrentMouse.x, CurrentMouse.y);
    RenderMaterial.uniforms.uPrevMouse.value.set(PrevMouse.x, PrevMouse.y);

    renderer.render(scene, OrthoCamera);

    renderer.setRenderTarget(CurrentRT == "A" ? RTA : RTB);
    renderer.render(scene, OrthoCamera);
    renderer.setRenderTarget(null);

    UpdatedRT = CurrentRT == "A" ? RTA : RTB;

    if (onCompute) {
      onCompute(UpdatedRT.texture);
      RenderMaterial.uniforms.uComputed.value = UpdatedRT.texture;
    }


    CurrentRT = CurrentRT == "A" ? "B" : "A";
  };

  const MouseMove = (e) => {
    const x = e.clientX / innerWidth;
    const y = e.clientY / innerHeight;

    TargetMouse.x = x;
    TargetMouse.y = 1 - y;
  };

  window.addEventListener("mousemove", MouseMove);

  return {
    scene,
    camera: OrthoCamera,
    RTA,
    RTB,
    update,
  };
}
