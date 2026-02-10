import { Vector3, BoxGeometry, MeshStandardMaterial, Mesh } from "three";
import { createSystem, XRMesh, createComponent, XRPlane, Entity } from "@iwsdk/core";
import type { StatefulGamepad } from "@iwsdk/xr-input";
import { XRInputManager } from "@iwsdk/xr-input";
import { PanelSystem } from "./panel.js";
import { updateSceneText } from "./index.js";

export class MeshProcessSystem extends createSystem({
  meshEntities: { required: [XRMesh] },
}) {
  init() {
    this.queries.meshEntities.subscribe('qualify', (entity) => {
      const isBounded = entity.getValue(XRMesh, 'isBounded3D');
      const semanticLabel = entity.getValue(XRMesh, 'semanticLabel');
      if (isBounded) {
        this.handleBoundedObject(entity, semanticLabel); // Call as method with 'this'
      } else {
        this.handleGlobalMesh(entity); // Call as method with 'this'
      }
    });
  }

  handleBoundedObject(entity: Entity, semanticLabel: string | null) {
    const dimensions = entity.getVectorView(XRMesh, 'dimensions');
    const position = entity.object3D?.position;
    if (!dimensions || !position) return;

    switch (semanticLabel) {
      case 'floor':
        console.log(`Table detected: ${dimensions[0]}x${dimensions[2]}m`);
        break;
      case 'chair':
        console.log('Chair detected');
        break;
      case 'table':
        console.log('Table detected');
        const planePosition = entity.object3D?.position;
        const playerPosition = this.player.position; // Now 'this' works!

        if (planePosition) {
          const geometry = new BoxGeometry(1, 1, 1);
          const material = new MeshStandardMaterial({ color: 0x00ff00 });
          const mesh = new Mesh(geometry, material);
          mesh.position.set(planePosition.x, planePosition.y + 0.2, planePosition.z);
          const virtualObject = this.world.createTransformEntity(mesh); // Now 'this.world' works!
        }
        break;
    }
  }

  handleGlobalMesh(entity: Entity) {
    console.log('Room structure detected');
    // Could use for occlusion, physics, or environmental effects
  }
}