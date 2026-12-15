// Matrix and colour math ported line for line from three@0.185.1 (MIT, see THIRD-PARTY-NOTICES.md).
// The operation order is kept so float64 results, and the float32 uniforms made from them, are identical.
export type Mat4 = number[];
export type Mat3 = number[];
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const identity4 = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply4(ae: Mat4, be: Mat4, te: Mat4 = new Array(16)) {
  const a11 = ae[0], a12 = ae[4], a13 = ae[8], a14 = ae[12];
  const a21 = ae[1], a22 = ae[5], a23 = ae[9], a24 = ae[13];
  const a31 = ae[2], a32 = ae[6], a33 = ae[10], a34 = ae[14];
  const a41 = ae[3], a42 = ae[7], a43 = ae[11], a44 = ae[15];
  const b11 = be[0], b12 = be[4], b13 = be[8], b14 = be[12];
  const b21 = be[1], b22 = be[5], b23 = be[9], b24 = be[13];
  const b31 = be[2], b32 = be[6], b33 = be[10], b34 = be[14];
  const b41 = be[3], b42 = be[7], b43 = be[11], b44 = be[15];
  te[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41;
  te[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
  te[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43;
  te[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
  te[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41;
  te[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
  te[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43;
  te[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
  te[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41;
  te[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
  te[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43;
  te[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
  te[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41;
  te[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
  te[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43;
  te[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
  return te;
}

// Quaternion.setFromEuler (order XYZ) followed by Matrix4.compose.
export function compose(position: Vec3, rotation: Vec3, scale: Vec3): Mat4 {
  const c1 = Math.cos(rotation.x / 2), c2 = Math.cos(rotation.y / 2), c3 = Math.cos(rotation.z / 2);
  const s1 = Math.sin(rotation.x / 2), s2 = Math.sin(rotation.y / 2), s3 = Math.sin(rotation.z / 2);
  const x = s1 * c2 * c3 + c1 * s2 * s3,
    y = c1 * s2 * c3 - s1 * c2 * s3,
    z = c1 * c2 * s3 + s1 * s2 * c3,
    w = c1 * c2 * c3 - s1 * s2 * s3;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const sx = scale.x, sy = scale.y, sz = scale.z;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    position.x, position.y, position.z, 1,
  ];
}

export function invert4(m: Mat4): Mat4 {
  const te = m.slice(),
    n11 = te[0], n21 = te[1], n31 = te[2], n41 = te[3],
    n12 = te[4], n22 = te[5], n32 = te[6], n42 = te[7],
    n13 = te[8], n23 = te[9], n33 = te[10], n43 = te[11],
    n14 = te[12], n24 = te[13], n34 = te[14], n44 = te[15],
    t1 = n11 * n22 - n21 * n12,
    t2 = n11 * n32 - n31 * n12,
    t3 = n11 * n42 - n41 * n12,
    t4 = n21 * n32 - n31 * n22,
    t5 = n21 * n42 - n41 * n22,
    t6 = n31 * n42 - n41 * n32,
    t7 = n13 * n24 - n23 * n14,
    t8 = n13 * n34 - n33 * n14,
    t9 = n13 * n44 - n43 * n14,
    t10 = n23 * n34 - n33 * n24,
    t11 = n23 * n44 - n43 * n24,
    t12 = n33 * n44 - n43 * n34;
  const det = t1 * t12 - t2 * t11 + t3 * t10 + t4 * t9 - t5 * t8 + t6 * t7;
  if (det === 0) return new Array(16).fill(0);
  const detInv = 1 / det;
  te[0] = (n22 * t12 - n32 * t11 + n42 * t10) * detInv;
  te[1] = (n31 * t11 - n21 * t12 - n41 * t10) * detInv;
  te[2] = (n24 * t6 - n34 * t5 + n44 * t4) * detInv;
  te[3] = (n33 * t5 - n23 * t6 - n43 * t4) * detInv;
  te[4] = (n32 * t9 - n12 * t12 - n42 * t8) * detInv;
  te[5] = (n11 * t12 - n31 * t9 + n41 * t8) * detInv;
  te[6] = (n34 * t3 - n14 * t6 - n44 * t2) * detInv;
  te[7] = (n13 * t6 - n33 * t3 + n43 * t2) * detInv;
  te[8] = (n12 * t11 - n22 * t9 + n42 * t7) * detInv;
  te[9] = (n21 * t9 - n11 * t11 - n41 * t7) * detInv;
  te[10] = (n14 * t5 - n24 * t3 + n44 * t1) * detInv;
  te[11] = (n23 * t3 - n13 * t5 - n43 * t1) * detInv;
  te[12] = (n22 * t8 - n12 * t10 - n32 * t7) * detInv;
  te[13] = (n11 * t10 - n21 * t8 + n31 * t7) * detInv;
  te[14] = (n24 * t2 - n14 * t4 - n34 * t1) * detInv;
  te[15] = (n13 * t4 - n23 * t2 + n33 * t1) * detInv;
  return te;
}

export const makeScale = (x: number, y: number, z: number): Mat4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];

// OrthographicCamera.updateProjectionMatrix (zoom 1, no view offset) + Matrix4.makeOrthographic (WebGL).
export function orthographic(left0: number, right0: number, top0: number, bottom0: number, near: number, far: number): Mat4 {
  const dx = (right0 - left0) / (2 * 1);
  const dy = (top0 - bottom0) / (2 * 1);
  const cx = (right0 + left0) / 2;
  const cy = (top0 + bottom0) / 2;
  const left = cx - dx, right = cx + dx, top = cy + dy, bottom = cy - dy;
  const x = 2 / (right - left);
  const y = 2 / (top - bottom);
  const a = -(right + left) / (right - left);
  const b = -(top + bottom) / (top - bottom);
  const c = -2 / (far - near);
  const d = -(far + near) / (far - near);
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, c, 0, a, b, d, 1];
}

// Matrix3.getNormalMatrix: setFromMatrix4, invert, transpose.
export function normalMatrix(me: Mat4): Mat3 {
  const n11 = me[0], n21 = me[1], n31 = me[2],
    n12 = me[4], n22 = me[5], n32 = me[6],
    n13 = me[8], n23 = me[9], n33 = me[10],
    t11 = n33 * n22 - n32 * n23,
    t12 = n32 * n13 - n33 * n12,
    t13 = n23 * n12 - n22 * n13,
    det = n11 * t11 + n21 * t12 + n31 * t13;
  if (det === 0) return new Array(9).fill(0);
  const detInv = 1 / det;
  const te = [
    t11 * detInv,
    (n31 * n23 - n33 * n21) * detInv,
    (n32 * n21 - n31 * n22) * detInv,
    t12 * detInv,
    (n33 * n11 - n31 * n13) * detInv,
    (n31 * n12 - n32 * n11) * detInv,
    t13 * detInv,
    (n21 * n13 - n23 * n11) * detInv,
    (n22 * n11 - n21 * n12) * detInv,
  ];
  let tmp = te[1];
  te[1] = te[3];
  te[3] = tmp;
  tmp = te[2];
  te[2] = te[6];
  te[6] = tmp;
  tmp = te[5];
  te[5] = te[7];
  te[7] = tmp;
  return te;
}

const srgbToLinear = (c: number) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));

// Color.set("#rrggbb"): sRGB hex to the linear working colour space.
export function linearColor(hex: string): [number, number, number] {
  const value = Math.floor(parseInt(hex.slice(1), 16));
  return [
    srgbToLinear(((value >> 16) & 255) / 255),
    srgbToLinear(((value >> 8) & 255) / 255),
    srgbToLinear((value & 255) / 255),
  ];
}
