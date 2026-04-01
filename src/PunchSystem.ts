import {
  Vector3, Raycaster, Vector2, Line,
  LineBasicMaterial,
  BufferGeometry,
  SphereGeometry,
  Mesh
} from "three";
import type { StatefulGamepad } from "@iwsdk/xr-input";
import { XRInputManager } from "@iwsdk/xr-input";
import { PanelSystem } from "./panel.js";
import { updateSceneText } from "./index.js";
import { Movement } from "./components/Movement.js";
import { ExplodeSFX } from "./ExplodeSystem.js";
import { createSystem, MeshBasicMaterial, TextureLoader, XRMesh, Transform, createComponent, XRPlane, Entity, Types, eq, ne, lt, le, gt, ge, isin, nin } from "@iwsdk/core";

export const RightHandIndicator = createComponent("RightHandIndicator", {});
export const LeftHandIndicator = createComponent("LeftHandIndicator", {});
export const PunchAnyHand = createComponent("PunchAnyHand", {});

export type PunchSide = "left" | "right" | "click";
export type PunchEvent = {
  side: PunchSide;
  force: number;
  time: number;
};

export class PunchSystem extends createSystem({
  rightSphere: { required: [RightHandIndicator] },
  leftSphere: { required: [LeftHandIndicator] },
  anyHand: { required: [PunchAnyHand, Movement], where: [gt(Movement, 'speed', 0)], },

}) {
  public onPunch?: (event: PunchEvent) => void;
  private DEBUG_PUNCH = false;
  private prevR = new Vector3();
  private prevL = new Vector3();
  private velR = 0;
  private velL = 0;
  private rightInitialized = false;
  private leftInitialized = false;
  private lastTime = performance.now();
  private debugLines: Line[] = [];
  private debugSpheres: Mesh[] = [];
  private readonly FORCE_THRESHOLD = 0.1;
  private readonly PUNCH_COOLDOWN_MS = 150;

  private rightLockedUntil = 0;
  private leftLockedUntil = 0;

  private inputManager = new XRInputManager({
    scene: this.world.scene,
    camera: this.world.camera,
  });

  private raycaster = new Raycaster();
  private pointer = new Vector2();

  init() {
    // XR input
    this.inputManager = new XRInputManager({
      scene: this.world.scene,
      camera: this.world.camera,
    });

    // Desktop / mobile pointer support
    window.addEventListener("pointerdown", (ev) => this.onPointerDown(ev));
  }

  update() {
    const now = performance.now();
    const dt = Math.max((now - this.lastTime) / 1000, 0.0001);
    this.lastTime = now;

    const rightHand = this.player.raySpaces.right?.position;
    const leftHand = this.player.raySpaces.left?.position;

    // Compute velocities
    if (rightHand) {
      if (!this.rightInitialized) {
        this.prevR.copy(rightHand);
        this.velR = 0;
        this.rightInitialized = true;
      } else {
        const d = new Vector3().subVectors(rightHand, this.prevR);
        this.velR = d.length() / dt;
        this.prevR.copy(rightHand);
      }
    }

    if (leftHand) {
      if (!this.leftInitialized) {
        this.prevL.copy(leftHand);
        this.velL = 0;
        this.leftInitialized = true;
      } else {
        const d = new Vector3().subVectors(leftHand, this.prevL);
        this.velL = d.length() / dt;
        this.prevL.copy(leftHand);
      }
    }
    const nowMs = performance.now();

    // ---- XR punches ----
    for (const entity of [...this.queries.rightSphere.entities, ...this.queries.leftSphere.entities, ...this.queries.anyHand.entities]) {
      const pos = entity.object3D?.position;
      if (!pos) continue;

      if (
        rightHand &&
        this.isColliding(entity, rightHand)
      ) {
        this.tryPunch(entity, "right", this.velR, nowMs);
      }

      if (
        leftHand &&
        this.isColliding(entity, leftHand)
      ) {
        this.tryPunch(entity, "left", this.velL, nowMs);
      }

    }
  }

  /* =========================
     POINTER / CLICK SUPPORT
  ========================= */
  private onPointerDown(ev: PointerEvent) {
    const rect = (this.world.renderer.domElement as HTMLElement).getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.world.camera);

    const clickableEntities = [
      ...this.queries.rightSphere.entities,
      ...this.queries.leftSphere.entities,
      ...this.queries.anyHand.entities,
    ];
    let closestEntity: Entity | null = null;
    let closestDistance = Infinity;

    for (const entity of clickableEntities) {
      const mesh = entity.object3D;
      if (!mesh) continue;
      const intersects = this.raycaster.intersectObject(mesh, true);
      if (intersects.length > 0) {
        const distance = intersects[0].distance; // distance from camera
        if (distance < closestDistance) {
          closestDistance = distance;
          closestEntity = entity;
        }
      }
    }

    if (closestEntity) {
      this.tryPunch(closestEntity, "click", 1, performance.now());
    }
  }

  private tryPunch(
    punchedObject: Entity,
    side: PunchSide,
    velocity: number,
    nowMs: number
  ) {
    const MAX_PUNCH_SPEED = 3; // m/s, adjust to your comfort
    let force = velocity / MAX_PUNCH_SPEED;
    force = Math.min(Math.max(force, 0.1), 1); // clamp 0.1 → 1
    //force = Math.min(Math.pow(velocity / MAX_PUNCH_SPEED, 1.5), 1); //exponential
    if (force < this.FORCE_THRESHOLD) return;

    const lockedUntil = side === "right" ? this.rightLockedUntil : this.leftLockedUntil;
    if (nowMs < lockedUntil) return;

    if (side === "right") this.rightLockedUntil = nowMs + this.PUNCH_COOLDOWN_MS;
    else this.leftLockedUntil = nowMs + this.PUNCH_COOLDOWN_MS;

    const pos = punchedObject?.object3D?.position.clone();
    if (!pos) return;
    punchedObject.addComponent(ExplodeSFX, {
      position: [pos.x, pos.y, pos.z], force: force
    });

    punchedObject.setValue(Movement, "speed", 0);

    this.onPunch?.({ side, force, time: performance.now() });

    console.log(`👊 ${side} punch | force ${force.toFixed(2)}`);
  }


  drawDebugLine(from: Vector3, to: Vector3, hit: boolean) {
    if (!this.DEBUG_PUNCH) return;

    const geometry = new BufferGeometry().setFromPoints([from, to]);
    const material = new LineBasicMaterial({
      color: hit ? 0x00ff00 : 0xff0000,
      transparent: true,
      opacity: 0.7,
    });

    const line = new Line(geometry, material);
    this.world.scene.add(line);
    this.debugLines.push(line);

    // Auto-clean
    setTimeout(() => {
      this.world.scene.remove(line);
      geometry.dispose();
      material.dispose();
    }, 100);
  }
  drawDebugSphere(pos: Vector3, radius: number, hit: boolean) {
    if (!this.DEBUG_PUNCH) return;

    const geometry = new SphereGeometry(radius, 12, 12);
    const material = new MeshBasicMaterial({
      color: hit ? 0x00ff00 : 0xff0000,
      wireframe: true,
      transparent: true,
      opacity: 0.5,
    });

    const sphere = new Mesh(geometry, material);
    sphere.position.copy(pos);
    this.world.scene.add(sphere);
    this.debugSpheres.push(sphere);

    setTimeout(() => {
      this.world.scene.remove(sphere);
      geometry.dispose();
      material.dispose();
    }, 100);
  }

  isColliding(entity: any, handPos: Vector3) {
    const SPHERE_RADIUS = 0.04;
    const HAND_RADIUS = 0.05;
    if (!entity?.object3D) return false;
    const dist = entity.object3D.position.distanceTo(handPos);
    return dist < SPHERE_RADIUS + HAND_RADIUS;
  }
  isCollidingSwept(
    entity: Entity,
    prevHand: Vector3,
    currHand: Vector3,
    velocity: number
  ) {
    if (!entity?.object3D) return false;

    const SPHERE_RADIUS = 0.04;
    const HAND_RADIUS = 0.05;
    const dynamicBoost = Math.min(velocity * 0.015, 0.05);
    const radius = SPHERE_RADIUS + HAND_RADIUS + dynamicBoost;

    const center = entity.object3D.position;

    const seg = new Vector3().subVectors(currHand, prevHand);
    const segLenSq = seg.lengthSq();
    if (segLenSq === 0) return false;

    const toCenter = new Vector3().subVectors(center, prevHand);
    const t = Math.max(0, Math.min(1, toCenter.dot(seg) / segLenSq));
    const closest = prevHand.clone().add(seg.clone().multiplyScalar(t));

    const dir = seg.clone().normalize();
    const toTarget = new Vector3().subVectors(center, prevHand).normalize();
    const directionalHit = dir.dot(toTarget) >= 0.4;

    const distanceHit = closest.distanceTo(center) < radius;
    const hit = directionalHit && distanceHit;

    // DEBUG
    this.drawDebugLine(prevHand, currHand, hit);
    this.drawDebugSphere(center, radius, hit);

    return hit;
  }

  updateSphere(entity: any, velocity: number) {
    if (!entity?.object3D) return;
    const mesh = entity.object3D as any;
    const force = Math.min(Math.max((velocity - 0.4) / 2.5, 0), 1);
    mesh.scale.setScalar(0.1 + force * 0.05);
  }
}
