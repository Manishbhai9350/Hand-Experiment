import * as THREE from "three";
import { BufferGeometryUtils } from "three/examples/jsm/Addons.js";

export function prepareExplodableGeometry(geometry) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = geo.attributes.position;
  const centers = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;

    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      centers[idx] = cx;
      centers[idx + 1] = cy;
      centers[idx + 2] = cz;
    }
  }

  geo.setAttribute("aCenter", new THREE.BufferAttribute(centers, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createDualLayerTriangleGeometry(sourceGeo) {
  const base = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const top = base.clone();

  const attachTriangleCenters = (geo, layerValue) => {
    const pos = geo.attributes.position;
    const centers = new Float32Array(pos.count * 3);
    const layers = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;

      for (let k = 0; k < 3; k++) {
        const idx = (i + k) * 3;
        centers[idx] = cx;
        centers[idx + 1] = cy;
        centers[idx + 2] = cz;
        layers[i + k] = layerValue;
      }
    }

    geo.setAttribute("aCenter", new THREE.BufferAttribute(centers, 3));
    geo.setAttribute("aLayer", new THREE.BufferAttribute(layers, 1));
    geo.computeVertexNormals();
  };

  attachTriangleCenters(base, 0.0);
  attachTriangleCenters(top, 1.0);

  // Ensure both geometries have identical attributes before merging
  const merged = BufferGeometryUtils.mergeGeometries([base, top], false);
  return merged || base;
}
