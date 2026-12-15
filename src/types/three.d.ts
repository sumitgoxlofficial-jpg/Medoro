/**
 * Module declaration for `three/examples/jsm/environments/RoomEnvironment.js`
 * complementing `@types/three` (0.170.0).
 */
declare module "three/examples/jsm/environments/RoomEnvironment.js" {
  import type * as THREE from "three";
  export class RoomEnvironment extends THREE.Scene {
    constructor(renderer?: THREE.WebGLRenderer);
    dispose(): void;
  }
}
