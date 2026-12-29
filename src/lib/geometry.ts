import type { Vector3D, Face, RoomShape } from '@/types';

/**
 * Returns a closed rectangular room: 10m × 8m × 4m.
 * 8 vertices, 12 triangular faces, CCW wound for outward normals.
 *
 * Vertex layout:
 *   Bottom (y=0): v0(0,0,0) v1(10,0,0) v2(10,0,8) v3(0,0,8)
 *   Top    (y=4): v4(0,4,0) v5(10,4,0) v6(10,4,8) v7(0,4,8)
 */
export function getDefaultRoom(): RoomShape {
  const vertices: Vector3D[] = [
    // Bottom ring (y = 0)
    { x: 0,  y: 0, z: 0 }, // 0
    { x: 10, y: 0, z: 0 }, // 1
    { x: 10, y: 0, z: 8 }, // 2
    { x: 0,  y: 0, z: 8 }, // 3
    // Top ring (y = 4)
    { x: 0,  y: 4, z: 0 }, // 4
    { x: 10, y: 4, z: 0 }, // 5
    { x: 10, y: 4, z: 8 }, // 6
    { x: 0,  y: 4, z: 8 }, // 7
  ];

  // All faces wound CCW for outward normals (verified by cross product)
  const faces: Face[] = [
    // Bottom (normal −Y)
    { a: 0, b: 1, c: 3 },
    { a: 1, b: 2, c: 3 },
    // Top (normal +Y)
    { a: 4, b: 7, c: 5 },
    { a: 5, b: 7, c: 6 },
    // Front z=0 (normal −Z)
    { a: 0, b: 4, c: 1 },
    { a: 1, b: 4, c: 5 },
    // Back z=8 (normal +Z)
    { a: 3, b: 2, c: 7 },
    { a: 2, b: 6, c: 7 },
    // Left x=0 (normal −X)
    { a: 0, b: 3, c: 4 },
    { a: 3, b: 7, c: 4 },
    // Right x=10 (normal +X)
    { a: 1, b: 5, c: 2 },
    { a: 2, b: 5, c: 6 },
  ];

  return { vertices, faces };
}
