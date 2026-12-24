import * as THREE from "three";

export function setupBackdrop(scene) {
  const backdropDistance = 200;
  // Add backdrop walls `backdropDistance` units away from the origin
  const backdropGeometry = new THREE.PlaneGeometry(400, 200);
  const backdropMaterial = new THREE.MeshBasicMaterial({
    color: 0x200808,
    side: THREE.DoubleSide,
  });
  const backdropLeft = new THREE.Mesh(backdropGeometry, backdropMaterial);
  backdropLeft.position.set(-backdropDistance, 100, 0);
  backdropLeft.rotateY(Math.PI / 2);
  scene.add(backdropLeft);

  const backdropRight = new THREE.Mesh(backdropGeometry, backdropMaterial);
  backdropRight.position.set(backdropDistance, 100, 0);
  backdropRight.rotateY(Math.PI / 2);
  scene.add(backdropRight);

  const backdropFront = new THREE.Mesh(backdropGeometry, backdropMaterial);
  backdropFront.position.set(0, 100, -backdropDistance);
  scene.add(backdropFront);

  const backdropBack = new THREE.Mesh(backdropGeometry, backdropMaterial);
  backdropBack.position.set(0, 100, backdropDistance);
  scene.add(backdropBack);

  const backdropTop = new THREE.Mesh(backdropGeometry, backdropMaterial);
  backdropTop.position.set(0, 200, 0);
  backdropTop.rotateX(Math.PI / 2);
  backdropTop.scale.set(3, 6, 1);
  scene.add(backdropTop);
}
