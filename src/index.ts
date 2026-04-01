import {
  AssetManifest,
  AssetType,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  SessionMode,
  SRGBColorSpace,
  AssetManager,
  SceneUnderstandingSystem,
  XRPlane,
  XRMesh,
  XRAnchor,
  PanelUI,
  PanelDocument,
  DirectionalLight,
  World,
  AnimationMixer,
  OneHandGrabbable,
  DistanceGrabbable,
  Interactable,
} from "@iwsdk/core";
import { PanelSystem } from "./panel.js";
import { RobotSystem } from "./ConductorSystem.js";
import {
  PlaneProcessSystem
} from "./PlaneProcessSystem.js";
import {
  MeshProcessSystem
} from "./MeshProcessSystem.js";
import { FlyingImageSystem } from "./FlyingImageSystem.js";
import { Movement } from "./components/Movement.js";
import { PunchSystem, RightHandIndicator, LeftHandIndicator } from "./PunchSystem.js";
import type { StatefulGamepad } from "@iwsdk/xr-input";
import { XRInputManager } from '@iwsdk/xr-input';
import * as THREE from "three";
import { ExplodeSFX, ExplodeSystem } from "./ExplodeSystem.js";
import { AnimationSystem } from "./AnimationSystem.js";
import { AnimationClip } from "./components/AnimationClip.js";
import { PhoneSystem, PhoneTag } from "./PhoneSystem.js";

const assets: AssetManifest = {
  demon: {
    url: '/gltf/demonCow.glb',
    type: AssetType.GLTF,
    priority: 'critical',
  },
  demon2: {
    url: '/gltf/demonCow2.glb',
    type: AssetType.GLTF,
    priority: 'critical',
  },
  demonSkin: {
    url: "./textures/Demon.001.png",
    type: AssetType.Texture, // Images for materials (JPG, PNG, WebP)
    priority: "critical",
  },
  chimeSound: {
    url: "./audio/chime.mp3",
    type: AssetType.Audio,
    priority: "background",
  },
  webxr: {
    url: "./textures/webxr.png",
    type: AssetType.Texture, // Images for materials (JPG, PNG, WebP)
    priority: "critical",
  },
  beepchat1: {
    url: "./textures/beepchat1.png",
    type: AssetType.Texture, // Images for materials (JPG, PNG, WebP)
    priority: "critical",
  },
  beepchat2: {
    url: "./textures/beepchat2.png",
    type: AssetType.Texture, // Images for materials (JPG, PNG, WebP)
    priority: "critical",
  },
  beepchat3: {
    url: "./textures/beepchat3.png",
    type: AssetType.Texture, // Images for materials (JPG, PNG, WebP)
    priority: "critical",
  },
  beepchat4: {
    url: "./textures/beepchat4.png",
    type: AssetType.Texture, // Images for materials (JPG, PNG, WebP)
    priority: "critical",
  },
};

// Global text mesh
let globalTextMesh: THREE.Mesh | null = null;
let globalTextTexture: THREE.CanvasTexture | null = null;

export function updateSceneText(text: string) {
  if (!globalTextMesh || !globalTextTexture) return;

  const canvas = globalTextTexture.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'white';
  ctx.font = '48px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 64);

  globalTextTexture.needsUpdate = true;
}

World.create(document.getElementById("scene-container") as HTMLDivElement, {
  assets,
  xr: {
    sessionMode: SessionMode.ImmersiveAR,
    offer: "always",
    features: {
      handTracking: true,
      anchors: true,
      hitTest: true,
      planeDetection: true,
      meshDetection: true,
      layers: true,
    },
  },
  features: {
    locomotion: false,
    grabbing: true,
    physics: true,
    sceneUnderstanding: true,
  },
  //level: "./glxf/Composition.glxf",
}).then((world) => {
  const { camera } = world;
  camera.position.set(0, 1, 0.5);

  const webxrLogoTexture = AssetManager.getTexture("webxr")!;
  webxrLogoTexture.colorSpace = SRGBColorSpace;

  // Create simple text plane
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.font = '48px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('TEXTTT!', 256, 64);

  globalTextTexture = new THREE.CanvasTexture(canvas);
  const textMaterial = new THREE.MeshBasicMaterial({
    map: globalTextTexture,
    transparent: true
  });
  globalTextMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.125),
    textMaterial
  );
  globalTextMesh.position.set(0, 1.5, -0.5);
  //world.scene.add(globalTextMesh);

  const sphereGeometry = new SphereGeometry(0.4);
  const sphereMaterial = new MeshStandardMaterial({ color: 'pink' });
  const sphereLMaterial = new MeshStandardMaterial({ color: 'green' });

  const sphereR = new Mesh(sphereGeometry, sphereMaterial);
  // const sphereREntity = world.createTransformEntity(sphereR);
  // sphereREntity.addComponent(RightHandIndicator);
  // sphereR.position.set(0.2, 1, -0.5);
  // sphereR.scale.setScalar(0.2);

  const sphereL = new Mesh(sphereGeometry, sphereLMaterial);
  // const sphereLEntity = world.createTransformEntity(sphereL);
  // sphereLEntity.addComponent(LeftHandIndicator);
  // sphereL.position.set(-0.2, 1, -0.5);
  // sphereL.scale.setScalar(0.2);


  const webxrTexture = AssetManager.getTexture('beepchat1');
  if (!webxrTexture) {
    console.error("WebXR texture not found!");
    return;
  }

  // Set proper color space for the texture
  webxrTexture.colorSpace = SRGBColorSpace;

  // Create a material using the texture
  const logoMaterial = new MeshBasicMaterial({
    map: webxrTexture,
    transparent: true, // PNG with transparency
  });

  // Create a plane to display the WebXR logo
  const logoGeometry = new PlaneGeometry(1, 1);
  const logoPlane = new Mesh(logoGeometry, logoMaterial);
  logoPlane.position.set(0.164266, 1.537616, -1.223055);
  logoPlane.rotation.set(0, 0, 0);
  logoPlane.scale.setScalar(0.3);

  // Create transform entity
  // const logoEntity = world.createTransformEntity(logoPlane);


  // const sun = new DirectionalLight(0xffffff, 0.5);
  // sun.position.set(10, 10, 5);
  // world.scene.add(sun);
  // const demonTexture = AssetManager.getTexture('demonSkin');
  // if (!demonTexture) {
  //   console.error("Demon texture not found!");
  //   return;
  // }
  // demonTexture.flipY = false;
  // demonTexture.colorSpace = SRGBColorSpace;

  // const demonMaterial = new MeshBasicMaterial({
  //   map: demonTexture,
  //   alphaTest: 0.5, // optional
  // });
  // const demonGltf = AssetManager.getGLTF('demon');
  // if (!demonGltf) {
  //   console.error("Frog GLTF not found!");
  //   return;
  // }

  // demonGltf.scene.traverse((child) => {
  //   if ((child as THREE.Mesh).isMesh) {
  //     const mesh = child as THREE.Mesh;
  //     console.log("Applying demon material to mesh:", mesh.name);
  //     mesh.material = demonMaterial;
  //     mesh.material.needsUpdate = true;
  //   }
  // });
  //  demonGltf.scene.position.set(0, 0, -3);
  // demonGltf.scene.scale.setScalar(0.01);
  // const mixer = new AnimationMixer(demonGltf.scene);

  // if (demonGltf.animations.length > 0) {
  //   const action = mixer.clipAction(demonGltf.animations[0]);
  //   console.log("Playing demon animation:", demonGltf.animations[0].name);
  //   action.play();

  // const demonEntity = world.createTransformEntity(demonGltf.scene);


  //const anim = demonEntity.addComponent(GltfAnim);
  // (anim as any).mixer = mixer;
  // (anim as any).action = action;

  // } else {
  //   console.warn("No animations found in demon GLTF");
  // }

  // // Create a transform entity from the mesh

  //world.enablePerformanceMonitoring = true; // Shows system timing
  world
    .registerComponent(XRPlane)
    .registerComponent(XRMesh)
    .registerComponent(XRAnchor)
    .registerComponent(RightHandIndicator)
    .registerComponent(LeftHandIndicator)
    .registerComponent(Movement)
    .registerComponent(ExplodeSFX)
    .registerComponent(OneHandGrabbable)
    .registerComponent(Interactable)
    .registerComponent(DistanceGrabbable)
    .registerComponent(AnimationClip)
    .registerComponent(PhoneTag)

    // .registerComponent(PanelUI)
    // .registerComponent(PanelDocument)
    .registerSystem(AnimationSystem)
    .registerSystem(PhoneSystem)
    // .registerComponent(GltfAnim)
    .registerSystem(PanelSystem)
    .registerSystem(PunchSystem)
    // .registerSystem(RobotSystem)
    //.registerSystem(PlaneProcessSystem)
    .registerSystem(FlyingImageSystem)
    .registerSystem(ExplodeSystem)

    //.registerSystem(MeshProcessSystem)

    .registerSystem(SceneUnderstandingSystem, {
      configData: {
        showWireFrame: true, // Show/hide wireframe visualization for detected planes and meshes
      },
    })


  // Demon is now spawned by PhoneSystem after the phone is punched
  // world.createEntity()
  //   .addComponent(AnimationClip, { position: [0, .5, -3], key: "idle", gltfkey: "demon" });

  // world.createEntity()
  //   .addComponent(AnimationClip, { position: [.5, .5, -1], key: "idle", gltfkey: "demon2" });


});
