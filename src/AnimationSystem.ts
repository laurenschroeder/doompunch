import { XRAnchor, Interactable, DistanceGrabbable, OneHandGrabbable, createSystem, AssetManager, SRGBColorSpace, MeshBasicMaterial, Mesh } from "@iwsdk/core";
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AnimationMixer } from 'three';
import { World } from "@iwsdk/core";

export class AnimationSystem extends createSystem({}, {}) {
  mixer: AnimationMixer | null = null;

  init() {
    //  const loader = new GLTFLoader();
    const gltf = AssetManager.getGLTF('demon');
    if (!gltf) {
      console.error("demon GLTF not found!");
      return;
    }
    // Add the GLTF scene to the world
    const entity = this.world.createTransformEntity(gltf.scene);
    const demonTexture = AssetManager.getTexture('demonSkin');

    if (!demonTexture) {
      console.error("Demon texture not found!");
      return;
    }
    demonTexture.flipY = false;
    demonTexture.colorSpace = SRGBColorSpace;

    const demonMaterial = new MeshBasicMaterial({
      map: demonTexture,
      alphaTest: 0.5, // optional
    });

    gltf.scene.traverse((child) => {
      if ((child as Mesh).isMesh) {
        const mesh = child as Mesh;
        mesh.material = demonMaterial;
        mesh.material.needsUpdate = true;
      }
    });

    // create mixer and play the first animation
    this.mixer = new AnimationMixer(gltf.scene);
    if (gltf.animations.length > 0) {
      this.mixer.clipAction(gltf.animations[0]).play();
    }

    // scale / position
    gltf.scene.position.set(1, 0, -1);
    gltf.scene.scale.setScalar(0.02);
    entity
      //.addComponent(XRAnchor)
      .addComponent(Interactable) // Makes it interactive
      .addComponent(OneHandGrabbable, {
        // Makes it grabbable with one hand
        translate: true, // Can move it around
        rotate: true, // Can rotate it
      })
      .addComponent(DistanceGrabbable, {
        translate: true,
        rotate: true,
        scale: true, // Can also resize it
      });
  };


  update(delta: number) {
    if (this.mixer) {
      this.mixer.update(delta);
    }
  }
}
