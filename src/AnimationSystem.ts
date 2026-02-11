import { XRAnchor, Pressed, Interactable, DistanceGrabbable, OneHandGrabbable, createSystem, AssetManager, SRGBColorSpace, MeshBasicMaterial, Mesh, TwoHandsGrabbable } from "@iwsdk/core";
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AnimationMixer } from 'three';
import { XRInputManager } from "@iwsdk/xr-input";
import * as THREE from "three";
export class AnimationSystem extends createSystem({}, {}) {
  mixer: AnimationMixer | null = null;
  private startSqueeze = false;
  init() {
    //  const loader = new GLTFLoader();
    const gltf = AssetManager.getGLTF('demon');
    if (!gltf) {
      console.error("demon GLTF not found!");
      return;
    }
    // Add the GLTF scene to the world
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
      console.log(
        "Available animations:",
        gltf.animations.map(a => a.name)
      );
      const idleAnim = THREE.AnimationClip.findByName(
        gltf.animations,
        "idle" // <-- exact animation name
      );
      const magicAnim = THREE.AnimationClip.findByName(
        gltf.animations,
        "spell" // <-- exact animation name
      );
      if (magicAnim) {
        console.log("Found magic animation, playing it!");
        this.mixer.clipAction(magicAnim).play();
      }
      console.log("playing demon anim " + gltf.animations[0].name);

    }

    // scale / position
    gltf.scene.position.set(1, .5, -1);
    gltf.scene.scale.setScalar(0.02);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.3, 0.3),
      new THREE.MeshBasicMaterial({ color: "red" })
    );
    const wrapper = new THREE.Object3D();
    wrapper.add(gltf.scene);

    wrapper.position.set(0, 1.2, -0.5);
    wrapper.scale.setScalar(0.3);

    const entity = this.world.createTransformEntity(wrapper);

    entity
      .addComponent(Interactable)
      //.addComponent(OneHandGrabbable, {
      //   translate: true,
      //   rotate: true,

      // })
      .addComponent(TwoHandsGrabbable, {
        translate: true,
        rotate: true,
        scale: true,
      })
    // .addComponent(DistanceGrabbable, {
    //   translate: true,
    //   rotate: true,
    //   scale: true,
    // })
    // .addComponent(XRAnchor);
    return;

    if (this.startSqueeze) {
      entity.addComponent(XRAnchor);
    }
    const xrInput = new XRInputManager({
      scene: this.world.scene,
      camera: this.world.camera,
    });
    const pad = xrInput.gamepads.right;
    if (pad?.getButtonDown('xr-standard-squeeze')) {
      this.startSqueeze = true;
    }
    if (pad?.getButtonUp('xr-standard-squeeze')) {
      if (this.startSqueeze) {
        this.startSqueeze = false;
        console.log("SQUEEZE!");
        entity.addComponent(XRAnchor)
      }
    }
  };


  update(delta: number) {
    if (this.mixer) {
      this.mixer.update(delta);
    }
  }
}
