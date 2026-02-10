import { Vector3, PlaneGeometry, MeshStandardMaterial, Mesh, SphereGeometry } from "three";
import { createSystem, XRPlane, Entity, createComponent, XRAnchor, OneHandGrabbable } from "@iwsdk/core";
export const BlackCircle = createComponent('BlackCircle', {});

export class PlaneProcessSystem extends createSystem({
  planeEntities: { required: [XRPlane] },
}) {
  private blackCircleCreated = false; // track if we've already added one
  init() {
    this.queries.planeEntities.subscribe("qualify", (entity) => {
      console.log("Plane entity qualified:", entity);

      const plane = entity.getValue(XRPlane, "_plane") as XRPlane;
      if (!plane) return;

      // Detect floor
      if (plane.orientation === "horizontal") {
        const floorInfo = this.detectFloor(plane, entity);
        if (floorInfo) {
          console.log(`Floor detected at y=${floorInfo.position.y}`);
          // this.createGrassLawn(floorInfo.position, floorInfo.width, floorInfo.depth);
        }
      }

      // Detect wall
      if (plane.orientation === "vertical") {
        if (this.blackCircleCreated) return; // skip if already created
        const wallPos = this.detectWallInFront(plane, entity);
        if (wallPos) {
          this.blackCircleCreated = true;
          console.log(`Wall detected at`, wallPos);
          this.createBlackCircle(wallPos);
        }
      }
    });
  }

  /* =========================
     FLOOR DETECTION LOGIC
  ========================= */
  private detectFloor(plane: XRPlane, entity: Entity) {
    const planePosition = entity.object3D?.position;
    const playerPosition = this.player.position;

    if (!planePosition) return null;

    const verticalDistance = playerPosition.y - planePosition.y;
    const horizontalDistance = Math.hypot(
      playerPosition.x - planePosition.x,
      playerPosition.z - planePosition.z
    );

    const isFloor =
      verticalDistance > 0 &&
      verticalDistance < 2.0 &&
      horizontalDistance < 5.0;

    if (!isFloor) return null;

    // Calculate bounding box from plane polygon
    const polygon = plane.polygon;
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;

    if (polygon && polygon.length > 0) {
      polygon.forEach((point: DOMPointReadOnly) => {
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minZ = Math.min(minZ, point.z);
        maxZ = Math.max(maxZ, point.z);
      });
    } else {
      minX = -2;
      maxX = 2;
      minZ = -2;
      maxZ = 2;
    }

    const width = maxX - minX;
    const depth = maxZ - minZ;
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;

    return {
      position: new Vector3(
        planePosition.x + centerX,
        planePosition.y,
        planePosition.z + centerZ
      ),
      width,
      depth,
    };
  }

  private createGrassLawn(position: Vector3, width: number, depth: number) {
    const grassGeometry = new PlaneGeometry(width, depth);
    const grassMaterial = new MeshStandardMaterial({
      color: 0x4a7c2c,
      roughness: 0.8,
      metalness: 0.1,
    });
    const grassMesh = new Mesh(grassGeometry, grassMaterial);
    grassMesh.position.copy(position);
    grassMesh.position.y += 0.01; // slightly above floor
    grassMesh.rotation.x = -Math.PI / 2; // flat
    this.world.createTransformEntity(grassMesh);
  }

  /* =========================
     WALL DETECTION LOGIC
  ========================= */
  private detectWallInFront(plane: XRPlane, entity: Entity) {
    const planePosition = entity.object3D?.position;
    const playerPosition = this.player.position;
    if (!planePosition) return null;

    // Vector from player to plane
    const toPlane = new Vector3().subVectors(planePosition, playerPosition);

    // --- Vertical check: ignore floors or ceilings ---
    const verticalDiff = Math.abs(toPlane.y);
    const MAX_VERTICAL_DIFF = 2; // only consider walls roughly at player height
    if (verticalDiff > MAX_VERTICAL_DIFF) return null;

    // Only planes roughly in front of camera
    const cameraDir = new Vector3();
    this.world.camera.getWorldDirection(cameraDir);
    const dot = cameraDir.dot(toPlane.normalize());
    if (dot < 0.8) return null;

    return planePosition.clone();
  }

  private createBlackCircle(position: Vector3, radius = 0.9) {
    const circleGeo = new SphereGeometry(radius, 32, 32);
    const circleMat = new MeshStandardMaterial({ color: 0x000000 });
    const circleMesh = new Mesh(circleGeo, circleMat);

    // Offset slightly off the wall
    const normal = new Vector3().subVectors(position, this.player.position).normalize();
    const offset = normal.multiplyScalar(0.05 + radius * 0.1);
    circleMesh.position.copy(position).add(offset);

    this.world.createTransformEntity(circleMesh).addComponent(BlackCircle)
      .addComponent(XRAnchor).addComponent(OneHandGrabbable);
    console.log("[PlaneProcessSystem] Created BlackCircle anchor at", circleMesh.position);
  }
}
