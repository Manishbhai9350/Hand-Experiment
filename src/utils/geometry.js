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
  assignBigCenters(base, { macroScale: 10, plane: "xy" });
  assignBigCenters(top, { macroScale: 10, plane: "xy" });

  // Ensure both geometries have identical attributes before merging
  const merged = BufferGeometryUtils.mergeGeometries([base, top], false);
  return merged || base;
}

/**
 * Splits a 2D plane into straight-edged triangular cells and returns
 * a discrete cell coordinate in the same 2D units.
 */
export function getTriCell2D(x, y) {
  const rX = x + y * 0.57735027; // 1 / sqrt(3)
  const rY = y * 1.15470054;     // 2 / sqrt(3)

  const iX = Math.floor(rX);
  const iY = Math.floor(rY);
  const fX = rX - iX;
  const fY = rY - iY;

  // Straight diagonal split inside each lattice cell
  const cellX = fX + fY > 1.0 ? iX + 1 : iX;
  const cellY = fX + fY > 1.0 ? iY + 1 : iY;

  // Unskew back to 2D coordinates
  return {
    x: cellX - cellY * 0.5,
    y: cellY * 0.8660254, // sqrt(3) / 2
  };
}

/**
 * Populates an `aBigCenter` BufferAttribute on a non-indexed triangle geometry
 * so every small triangle in a macro-triangle shares the exact same 3D center.
 *
 * @param {THREE.BufferGeometry} geometry - Overlay geometry with `position` and `aCenter`
 * @param {object} options
 * @param {number} [options.macroScale=12] - Higher = smaller/more macro triangles; lower = bigger
 * @param {"xy"|"xz"|"yz"} [options.plane="xy"] - Projection plane matching your hand's orientation
 */
export function assignBigCenters(
  geometry,
  { macroScale = 12, plane = "xy" } = {}
) {
  const posAttr = geometry.getAttribute("position");
  const centerAttr = geometry.getAttribute("aCenter");
  const layerAttr = geometry.getAttribute("aLayer"); // optional

  if (!posAttr || !centerAttr) {
    console.warn("assignBigCenters requires `position` and `aCenter` attributes.");
    return geometry;
  }

  const vertexCount = posAttr.count;
  const triCount = Math.floor(vertexCount / 3);

  // Map: cellKey -> { sum: THREE.Vector3, count: number, triIndices: number[] }
  const buckets = new Map();
  const triCellKeys = new Array(triCount);

  for (let t = 0; t < triCount; t++) {
    const v0 = t * 3;
    const cx = centerAttr.getX(v0);
    const cy = centerAttr.getY(v0);
    const cz = centerAttr.getZ(v0);

    // If aLayer exists and this triangle isn't on the overlay layer, keep its own aCenter
    if (layerAttr && layerAttr.getX(v0) <= 0.5) {
      triCellKeys[t] = null;
      continue;
    }

    let u = cx;
    let v = cy;
    if (plane === "xz") {
      u = cx;
      v = cz;
    } else if (plane === "yz") {
      u = cy;
      v = cz;
    }

    const cell = getTriCell2D(u * macroScale, v * macroScale);
    const key = `${Math.round(cell.x * 1000)}_${Math.round(cell.y * 1000)}`;
    triCellKeys[t] = key;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        sum: new THREE.Vector3(),
        count: 0,
        triIndices: [],
      };
      buckets.set(key, bucket);
    }

    bucket.sum.x += cx;
    bucket.sum.y += cy;
    bucket.sum.z += cz;
    bucket.count += 1;
    bucket.triIndices.push(t);
  }

  // Compute centroid per macro-triangle
  const bucketCenters = new Map();
  for (const [key, bucket] of buckets.entries()) {
    const avg = bucket.sum.clone().divideScalar(Math.max(bucket.count, 1));
    bucketCenters.set(key, avg);
  }

  // Write `aBigCenter` for all 3 vertices of every triangle
  const bigCenterArray = new Float32Array(vertexCount * 3);

  for (let t = 0; t < triCount; t++) {
    const v0 = t * 3;
    const key = triCellKeys[t];
    const bigCenter = key
      ? bucketCenters.get(key)
      : new THREE.Vector3(
          centerAttr.getX(v0),
          centerAttr.getY(v0),
          centerAttr.getZ(v0)
        );

    for (let k = 0; k < 3; k++) {
      const idx = (v0 + k) * 3;
      bigCenterArray[idx] = bigCenter.x;
      bigCenterArray[idx + 1] = bigCenter.y;
      bigCenterArray[idx + 2] = bigCenter.z;
    }
  }

  geometry.setAttribute("aBigCenter", new THREE.BufferAttribute(bigCenterArray, 3));
  return geometry;
}
