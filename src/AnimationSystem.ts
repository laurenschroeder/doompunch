import {
  createSystem,
  AssetManager,
  Interactable,
  InstancedMesh,
  Mesh, eq,
  Types, Entity,
  TwoHandsGrabbable,
  OneHandGrabbable,
} from "@iwsdk/core";
import * as THREE from "three";
import { AnimationMixer } from "three";
import { AnimationClip } from "./components/AnimationClip.js";

export class AnimationSystem extends createSystem({
  animated: { required: [AnimationClip] },
  idle: { required: [AnimationClip], where: [eq(AnimationClip, 'key', 'idle')], },
  spell: { required: [AnimationClip], where: [eq(AnimationClip, 'key', 'spell')], },

}, {}) {

  // Track one mixer per wrapper (the ECS-tracked Object3D)
  private mixers = new Map<Entity, AnimationMixer>();
  private wrapperMap = new Map<Entity, Entity>();
  init() {
    this.queries.spell.subscribe("disqualify", (animEntity) => {
      console.log("Unsubscribed from spell query");
    });
    this.queries.spell.subscribe("qualify", (animEntity) => {
      console.log("Spell animation triggered!");

      const wrapperEntity = this.wrapperMap.get(animEntity);
      if (!wrapperEntity) {
        console.warn("No wrapper entity found for this AnimationClip!");
        return;
      }

      const mixer = this.mixers.get(wrapperEntity);
      if (!mixer) { console.warn("No mixer found for wrapper entity"); return; }

      const gltfName = animEntity.getValue(AnimationClip, "gltfkey");
      const gltf = AssetManager.getGLTF(gltfName || "");
      if (!gltf) { console.warn(`GLTF '${gltfName}' not found`); return; }

      // Get idle and spell clips
      const idleClip = THREE.AnimationClip.findByName(gltf.animations, "idle");
      const spellClip = THREE.AnimationClip.findByName(gltf.animations, "spell");
      if (!idleClip || !spellClip) { console.warn("Idle or spell animation not found"); return; }

      // Get or create actions
      const idleAction = mixer.clipAction(idleClip);
      idleAction.reset();
      idleAction.setLoop(THREE.LoopRepeat, Infinity);
      idleAction.play(); // ensure idle is playing first

      const spellAction = mixer.clipAction(spellClip);
      spellAction.reset();
      spellAction.setLoop(THREE.LoopOnce, 1);
      spellAction.clampWhenFinished = true;
      spellAction.play(); // start spell so crossfade works

      // Crossfade from idle → spell
      idleAction.crossFadeTo(spellAction, 0.2, false);

      // After spell duration, crossfade back to idle
      setTimeout(() => {
        animEntity.setValue(AnimationClip, "key", "idle");

        // Reuse the same idleAction
        idleAction.reset();
        idleAction.setLoop(THREE.LoopRepeat, Infinity);
        spellAction.crossFadeTo(idleAction, 0.3, false);
      }, 2100); // adjust to spell duration
    });


    this.queries.animated.subscribe("qualify", (entity) => {

      const animName = entity.getValue(AnimationClip, "key");
      const gltfName = entity.getValue(AnimationClip, "gltfkey");
      if (!gltfName) {
        console.error("Animation entity missing GLTF key");
        return;
      }
      const gltf = AssetManager.getGLTF(gltfName);
      if (!gltf) {
        console.error(`GLTF '${gltfName}' not found`);
        return;
      }



      // 🔥 Clone the GLTF per spawn

      const clonedScene = gltf.scene;
      // Wrap it in a container that ECS will track
      // const mesh = new Mesh(sharedGeometry, material);
      //  const inst = new InstancedMesh(sharedGeometry, material, 1);
      const wrapper = new THREE.Object3D();

      wrapper.add(clonedScene);

      // Random position per demon
      const randomX = Math.random() * 2 - 1;
      const randomZ = Math.random() * 2 - 2;

      // Create ECS entity with the wrapper
      const entityObj = this.world.createTransformEntity(wrapper)
        .addComponent(Interactable)
        .addComponent(OneHandGrabbable, {
          translate: true,
          rotate: true,
        });

      // Set position/scale **after entity creation** so ECS doesn’t overwrite
      console.log('pos', entity.getVectorView(AnimationClip, "position")![0], entity.getVectorView(AnimationClip, "position")![1], entity.getVectorView(AnimationClip, "position")![2]);

      wrapper.position.set(entity.getVectorView(AnimationClip, "position")![0], entity.getVectorView(AnimationClip, "position")![1], entity.getVectorView(AnimationClip, "position")![2]);
      wrapper.scale.setScalar(0.03);

      // Create an AnimationMixer for this demon

      const mixer = new AnimationMixer(clonedScene);

      // Play the requested animation
      if (animName) {
        const clip = THREE.AnimationClip.findByName(gltf.animations, animName);
        if (clip) {
          mixer.clipAction(clip).play();
          console.log(`Playing '${animName}' at (${randomX.toFixed(2)}, 0.5, ${randomZ.toFixed(2)})`);
        } else {
          console.warn("Animation not found:", animName);
        }
      }

      // Store mixer keyed by wrapper so update() can tick it
      this.wrapperMap.set(entity, entityObj);
      this.mixers.set(entityObj, mixer);
    });

    // Optional cleanup
    this.queries.animated.subscribe("disqualify", (entity) => {
      // If needed, stop mixer and remove from map
    });
  }

  update(delta: number) {
    for (const mixer of this.mixers.values()) {
      mixer.update(delta);
    }
  }
}
