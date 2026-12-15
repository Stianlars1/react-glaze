// A minimal indexed geometry and the generators react-glaze uses, ported line for line from three@0.185.1
// (BufferGeometry, BoxGeometry, PlaneGeometry, SphereGeometry; MIT, see THIRD-PARTY-NOTICES.md). Vertex data
// must match three's bit for bit: the parity harness compares rendered pixels exactly.
import { makeScale, normalMatrix, type Mat4 } from "./math.js";

export class Attribute {
  readonly array: Float32Array;
  constructor(
    values: ArrayLike<number>,
    readonly itemSize: number,
  ) {
    this.array = new Float32Array(values);
  }
  get count() {
    return this.array.length / this.itemSize;
  }
  getX(i: number) {
    return this.array[i * this.itemSize];
  }
  getY(i: number) {
    return this.array[i * this.itemSize + 1];
  }
  getZ(i: number) {
    return this.array[i * this.itemSize + 2];
  }
  setXYZ(i: number, x: number, y: number, z: number) {
    i *= this.itemSize;
    this.array[i] = x;
    this.array[i + 1] = y;
    this.array[i + 2] = z;
  }
}

interface Box {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

// three's arrayNeedsUint32 (65535 is the primitive restart index).
const needsUint32 = (array: number[]) => array.some((value) => value >= 65535);

export class Geometry {
  readonly attributes: Record<string, Attribute> = {};
  readonly index: { array: Uint16Array | Uint32Array; count: number };
  boundingBox: Box | null = null;
  private disposers = new Set<() => void>();
  constructor(
    indices: number[],
    attributes: Record<string, [ArrayLike<number>, number]>,
  ) {
    const array = needsUint32(indices) ? new Uint32Array(indices) : new Uint16Array(indices);
    this.index = { array, count: array.length };
    for (const [name, [values, size]] of Object.entries(attributes))
      this.attributes[name] = new Attribute(values, size);
  }
  getAttribute(name: string) {
    return this.attributes[name];
  }
  /** Called by the GL runner to release buffers when the geometry is disposed. */
  onDispose(release: () => void) {
    this.disposers.add(release);
    return () => this.disposers.delete(release);
  }
  /** three's EventDispatcher form, for "dispose" only. */
  addEventListener(type: "dispose", listener: () => void) {
    if (type === "dispose") this.disposers.add(listener);
  }
  dispose() {
    for (const release of [...this.disposers]) release();
    this.disposers.clear();
  }
  // BufferGeometry.applyMatrix4 (positions and normals; no tangents here).
  applyMatrix4(e: Mat4) {
    const position = this.attributes.position;
    for (let i = 0, l = position.count; i < l; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      position.setXYZ(
        i,
        (e[0] * x + e[4] * y + e[8] * z + e[12]) * w,
        (e[1] * x + e[5] * y + e[9] * z + e[13]) * w,
        (e[2] * x + e[6] * y + e[10] * z + e[14]) * w,
      );
    }
    const normal = this.attributes.normal;
    if (normal) {
      const m = normalMatrix(e);
      for (let i = 0, l = normal.count; i < l; i++) {
        const x0 = normal.getX(i), y0 = normal.getY(i), z0 = normal.getZ(i);
        let x = m[0] * x0 + m[3] * y0 + m[6] * z0,
          y = m[1] * x0 + m[4] * y0 + m[7] * z0,
          z = m[2] * x0 + m[5] * y0 + m[8] * z0;
        const s = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        x *= s;
        y *= s;
        z *= s;
        normal.setXYZ(i, x, y, z);
      }
    }
    if (this.boundingBox !== null) this.computeBoundingBox();
    return this;
  }
  scale(x: number, y: number, z: number) {
    return this.applyMatrix4(makeScale(x, y, z));
  }
  computeBoundingBox() {
    const p = this.attributes.position;
    const min = { x: Infinity, y: Infinity, z: Infinity },
      max = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (x < min.x) min.x = x;
      if (y < min.y) min.y = y;
      if (z < min.z) min.z = z;
      if (x > max.x) max.x = x;
      if (y > max.y) max.y = y;
      if (z > max.z) max.z = z;
    }
    this.boundingBox = { min, max };
  }
}

export function sphereGeometry(radius: number, widthSegments: number, heightSegments: number) {
  const phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI;
  widthSegments = Math.max(3, Math.floor(widthSegments));
  heightSegments = Math.max(2, Math.floor(heightSegments));
  const thetaEnd = Math.min(thetaStart + thetaLength, Math.PI);
  let index = 0;
  const grid: number[][] = [];
  const indices: number[] = [], vertices: number[] = [], normals: number[] = [], uvs: number[] = [];
  for (let iy = 0; iy <= heightSegments; iy++) {
    const verticesRow: number[] = [];
    const v = iy / heightSegments;
    const theta = thetaStart + v * thetaLength;
    const y = radius * Math.cos(theta);
    const ringRadius = Math.sqrt(radius * radius - y * y);
    let uOffset = 0;
    if (iy === 0 && thetaStart === 0) uOffset = 0.5 / widthSegments;
    else if (iy === heightSegments && thetaEnd === Math.PI) uOffset = -0.5 / widthSegments;
    for (let ix = 0; ix <= widthSegments; ix++) {
      const u = ix / widthSegments;
      const phi = phiStart + u * phiLength;
      const vx = -ringRadius * Math.cos(phi), vy = y, vz = ringRadius * Math.sin(phi);
      vertices.push(vx, vy, vz);
      const s = 1 / (Math.sqrt(vx * vx + vy * vy + vz * vz) || 1);
      normals.push(vx * s, vy * s, vz * s);
      uvs.push(u + uOffset, 1 - v);
      verticesRow.push(index++);
    }
    grid.push(verticesRow);
  }
  for (let iy = 0; iy < heightSegments; iy++)
    for (let ix = 0; ix < widthSegments; ix++) {
      const a = grid[iy][ix + 1], b = grid[iy][ix], c = grid[iy + 1][ix], d = grid[iy + 1][ix + 1];
      if (iy !== 0 || thetaStart > 0) indices.push(a, b, d);
      if (iy !== heightSegments - 1 || thetaEnd < Math.PI) indices.push(b, c, d);
    }
  return new Geometry(indices, { position: [vertices, 3], normal: [normals, 3], uv: [uvs, 2] });
}

type Axis = "x" | "y" | "z";
export function boxGeometry(width: number, height: number, depth: number) {
  const indices: number[] = [], vertices: number[] = [], normals: number[] = [], uvs: number[] = [];
  let numberOfVertices = 0;
  const buildPlane = (
    u: Axis, v: Axis, w: Axis, udir: number, vdir: number,
    width: number, height: number, depth: number, gridX: number, gridY: number,
  ) => {
    const segmentWidth = width / gridX, segmentHeight = height / gridY;
    const widthHalf = width / 2, heightHalf = height / 2, depthHalf = depth / 2;
    const gridX1 = gridX + 1, gridY1 = gridY + 1;
    let vertexCounter = 0;
    const vector = { x: 0, y: 0, z: 0 };
    for (let iy = 0; iy < gridY1; iy++) {
      const y = iy * segmentHeight - heightHalf;
      for (let ix = 0; ix < gridX1; ix++) {
        const x = ix * segmentWidth - widthHalf;
        vector[u] = x * udir;
        vector[v] = y * vdir;
        vector[w] = depthHalf;
        vertices.push(vector.x, vector.y, vector.z);
        vector[u] = 0;
        vector[v] = 0;
        vector[w] = depth > 0 ? 1 : -1;
        normals.push(vector.x, vector.y, vector.z);
        uvs.push(ix / gridX);
        uvs.push(1 - iy / gridY);
        vertexCounter += 1;
      }
    }
    for (let iy = 0; iy < gridY; iy++)
      for (let ix = 0; ix < gridX; ix++) {
        const a = numberOfVertices + ix + gridX1 * iy;
        const b = numberOfVertices + ix + gridX1 * (iy + 1);
        const c = numberOfVertices + (ix + 1) + gridX1 * (iy + 1);
        const d = numberOfVertices + (ix + 1) + gridX1 * iy;
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    numberOfVertices += vertexCounter;
  };
  buildPlane("z", "y", "x", -1, -1, depth, height, width, 1, 1);
  buildPlane("z", "y", "x", 1, -1, depth, height, -width, 1, 1);
  buildPlane("x", "z", "y", 1, 1, width, depth, height, 1, 1);
  buildPlane("x", "z", "y", 1, -1, width, depth, -height, 1, 1);
  buildPlane("x", "y", "z", 1, -1, width, height, depth, 1, 1);
  buildPlane("x", "y", "z", -1, -1, width, height, -depth, 1, 1);
  return new Geometry(indices, { position: [vertices, 3], normal: [normals, 3], uv: [uvs, 2] });
}

export function planeGeometry(width: number, height: number) {
  const widthHalf = width / 2, heightHalf = height / 2;
  const gridX = 1, gridY = 1, gridX1 = 2, gridY1 = 2;
  const segmentWidth = width / gridX, segmentHeight = height / gridY;
  const indices: number[] = [], vertices: number[] = [], normals: number[] = [], uvs: number[] = [];
  for (let iy = 0; iy < gridY1; iy++) {
    const y = iy * segmentHeight - heightHalf;
    for (let ix = 0; ix < gridX1; ix++) {
      const x = ix * segmentWidth - widthHalf;
      vertices.push(x, -y, 0);
      normals.push(0, 0, 1);
      uvs.push(ix / gridX);
      uvs.push(1 - iy / gridY);
    }
  }
  for (let iy = 0; iy < gridY; iy++)
    for (let ix = 0; ix < gridX; ix++) {
      const a = ix + gridX1 * iy, b = ix + gridX1 * (iy + 1);
      const c = ix + 1 + gridX1 * (iy + 1), d = ix + 1 + gridX1 * iy;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  return new Geometry(indices, { position: [vertices, 3], normal: [normals, 3], uv: [uvs, 2] });
}
