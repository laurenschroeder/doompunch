import { Vector3, BoxGeometry, Mesh, PlaneGeometry } from "three";
import { createSystem, MeshBasicMaterial, TextureLoader, XRMesh, Transform, createComponent, XRPlane, Entity, Types, eq, ne, lt, le, gt, ge, isin, nin } from "@iwsdk/core";
import type { StatefulGamepad } from "@iwsdk/xr-input";
import { XRInputManager } from "@iwsdk/xr-input";
import { PanelSystem } from "./panel.js";
import { updateSceneText } from "./index.js";
import { PunchSystem, PunchAnyHand } from "./PunchSystem.js";
import { any } from "three/tsl";

import { Movement } from "./components/Movement.js";
import { BlackCircle } from "./PlaneProcessSystem.js";
import { AnimationClip } from "./components/AnimationClip.js";
import { createRandomCard, registeredCardCount } from "./cards/index.js";
import type { FlyingCardScene } from "./cards/index.js";
import { wrapWithSocialFrame } from "./cards/SocialFrame.js";
// Side-effect imports — each file calls registerCard() on load.
// Add new card files here to make them available.
import "./cards/WrongIdiotsCard.js";

export class FlyingImageSystem extends createSystem(
  {
    active: { required: [Movement], where: [gt(Movement, 'speed', 0)], },
    inactive: { required: [Movement], where: [eq(Movement, 'speed', 0)], },
    anchors: { required: [BlackCircle] },
    demons: { required: [AnimationClip] },

  },
  {
    poolSize: { type: Types.Int16, default: 20 },
    useCards: { type: Types.Int8, default: 1 }, // 1 = card mode, 0 = reddit mode
  },
) {
  timeSinceLastSpawn: number = 0; // TypeScript now knows it exists
  defaultSpeed: number = 0.01; // TypeScript now knows it exists
  spawnTimeBetwen: number = 5.0; // seconds
  // spawn scaling / pop-out config
  startScale: number = 0.0002; // very small at spawn
  targetScale: number = 1; // normal display scale
  scaleDistance: number = 10; // how far along z to reach full size (world units)

  init() {
    this.timeSinceLastSpawn = 0;
    const loader = new TextureLoader();

    this.queries.inactive.subscribe("qualify", async (entity) => {
      if (entity.object3D) entity.object3D.visible = false;
    });

    this.queries.active.subscribe("qualify", async (entity) => {
      if (entity.object3D) entity.object3D.visible = true;
    });

    // Helper: spawn a single image + text
    const spawnImage = (imageUrl: string, title: string) => {
      loader.load(
        imageUrl,
        (texture) => {
          const imageGeo = new PlaneGeometry(0.8, 0.8);
          const imageMat = new MeshBasicMaterial({ map: texture, toneMapped: false });
          const imageMesh = new Mesh(imageGeo, imageMat);

          const framed = wrapWithSocialFrame(imageMesh, 0.8, title);

          const entity = this.world.createTransformEntity(framed)
            .addComponent(Movement, { speed: 0 })
            .addComponent(PunchAnyHand);

          // Position spawn: if a BlackCircle anchor is present, spawn near its center
          const anchorEntity = this.queries.anchors?.entities.values().next().value;
          // spawn near black circle
          if (anchorEntity?.object3D?.position && entity.object3D) {
            const anchorPos = anchorEntity.object3D.position.clone();
            const forward = new Vector3();
            this.world.camera.getWorldDirection(forward);

            const spawnPos = anchorPos.clone().add(forward.clone().multiplyScalar(-0.05)); // 5cm in front
            entity.object3D.position.copy(spawnPos);

            // tiny scale
            entity.object3D.scale.setScalar(0.01); // small enough to look tiny
            entity.object3D.userData.startScale = 0.01;
            entity.object3D.userData.targetScale = 1;

            // Z used to calculate scale progress
            entity.object3D.userData.spawnZ = spawnPos.z;
            entity.object3D.userData.scaleDistance = 0.2; // scale up over 0.2 world units
          }
          else if (entity.object3D) {
            // fallback - camera-relative random position
            entity.object3D.position.set((Math.random() - 0.5) * 0.5, 1 + Math.random() * 0.5, -2 - Math.random() * 1);
          }

          console.log(`[FlyingImageSystem] Spawned image + text`, entity);
        },
        undefined,
        (err) => {
          console.warn("Failed to load image, using fallback:", imageUrl, err);
          // fallback to local image
          const fallbackUrl = "./textures/beepchat2.png"; // your local fallback image path
          spawnImage(fallbackUrl, "Fallback image");
        }
      );
    };
    // ── Card mode ────────────────────────────────────────────────────────────
    if (this.config.useCards.peek() === 1) {
      const count = Math.min(this.config.poolSize.peek(), Math.max(registeredCardCount(), 1));
      for (let i = 0; i < count; i++) {
        const card = createRandomCard();
        if (!card) break;
        const root = card.create();
        const framed = wrapWithSocialFrame(root, 0.9);
        framed.userData._card = card as FlyingCardScene;
        framed.userData._cardRoot = root; // card.update() needs the card's own root
        framed.userData.startScale = this.startScale;
        framed.userData.targetScale = this.targetScale;
        framed.scale.setScalar(this.startScale);
        this.world.createTransformEntity(framed)
          .addComponent(Movement, { speed: 0 })
          .addComponent(PunchAnyHand);
      }
      return; // skip Reddit fetch below
    }

    //fatsquirrelhate
    //terriblefacebookmemes
    // Try fetch Reddit posts
    fetch("/reddit?url=" + encodeURIComponent("https://www.reddit.com/r/terriblefacebookmemes/new.json?limit=20"))
      .then(async (r) => {
        const text = await r.text();
        if (!text.trim().startsWith("{")) return null;
        try { return JSON.parse(text); } catch { return null; }
      })
      .then((data) => {
        let posts = [];
        if (data?.data?.children) {
          posts = data.data.children
            .map((c: any) => {
              const preview = c.data.preview;
              if (preview?.images?.[0]?.source?.url) {
                return {
                  imageUrl: preview.images[0].source.url.replace(/&amp;/g, "&"),
                  title: c.data.title ?? "Untitled",
                };
              }
              return null;
            })
            .filter(Boolean)
            .slice(0, this.config.poolSize.peek());
        }

        if (!posts.length) {
          console.warn("No valid Reddit images, using fallback");
          // spawn fallback for each pool slot
          for (let i = 0; i < this.config.poolSize.peek(); i++) {
            spawnImage("/fallback.png", "Fallback image");
          }
          return;
        }

        for (const post of posts) {
          spawnImage("/image?url=" + encodeURIComponent(post.imageUrl), post.title);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch Reddit posts, using fallback", err);
        for (let i = 0; i < this.config.poolSize.peek(); i++) {
          spawnImage("/fallback.png", "Fallback image");
        }
      });

    // spawn initial inactive entities
    for (const entity of this.queries.inactive.entities) this.spawnProjectile(entity);

    // Reposition pooled entities if a BlackCircle anchor appears
    if (this.queries.anchors) {
      this.queries.anchors.subscribe("qualify", (anchorEntity: any) => {
        const anchorPos = anchorEntity.object3D?.position;
        if (!anchorPos) return;
        const forward = new Vector3();
        this.world.camera.getWorldDirection(forward);
        const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();

        let i = 0;
        for (const e of this.queries.inactive.entities) {
          if (e.object3D) {
            const spawnPos = anchorPos.clone().add(forward.clone().multiplyScalar(-0.08)).add(right.clone().multiplyScalar(-0.15 + 0.15 * (i++)));
            e.object3D.position.copy(spawnPos);
            e.object3D.scale.setScalar(this.startScale);
            e.object3D.userData.spawnZ = spawnPos.z;
            e.object3D.userData.startScale = this.startScale;
            e.object3D.userData.targetScale = this.targetScale;
          }
        }

        i = 0;
        for (const e of this.queries.active.entities) {
          if (e.object3D) {
            const spawnPos = anchorPos.clone().add(forward.clone().multiplyScalar(-0.08)).add(right.clone().multiplyScalar(-0.15 + 0.15 * (i++)));
            e.object3D.position.copy(spawnPos);
            e.object3D.scale.setScalar(this.startScale);
            e.object3D.userData.spawnZ = spawnPos.z;
            e.object3D.userData.startScale = this.startScale;
            e.object3D.userData.targetScale = this.targetScale;
          }
        }
      });
    }
  }


  spawnProjectile(entity: Entity) {
    if (!entity) return;

    const pos = entity.getVectorView(Transform, 'position');

    const anchorEntity = this.queries.anchors?.entities.values().next().value;
    if (anchorEntity?.object3D?.position) {
      const anchorPos = anchorEntity.object3D.position.clone();
      const forward = new Vector3();
      this.world.camera.getWorldDirection(forward);
      const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();

      const lateral = (Math.random() - 0.5) * 0.3;
      const vertical = (Math.random() - 0.5) * 0.2;
      const spawnPos = anchorPos.clone()
        .add(forward.clone().multiplyScalar(-0.3))
        .add(right.clone().multiplyScalar(lateral));
      pos[0] = spawnPos.x;
      pos[1] = spawnPos.y + vertical;
      pos[2] = spawnPos.z;
    } else {
      pos[0] = (Math.random() - 0.5) * 0.5;
      pos[1] = 1 + Math.random() * 0.5;
      pos[2] = -2 - Math.random() * 1;
    }

    entity.setValue(Movement, 'speed', this.defaultSpeed);
  }


  update(deltaTime: number) {
    // Don't spawn until the demon exists (created by PhoneSystem after the phone is punched)
    if (this.queries.demons.entities.size === 0) {
      this.timeSinceLastSpawn = 0;
      return;
    }

    // spawn one projectile per 1 second
    this.timeSinceLastSpawn = (this.timeSinceLastSpawn || 0) + deltaTime;
    if (this.timeSinceLastSpawn > this.spawnTimeBetwen) {
      const entity = this.queries.inactive.entities.values().next().value;
      setTimeout(() => {
        if (entity) this.spawnProjectile(entity);
      }, 1300); // slight delay to ensure it’s fully initialized before activating
      this.queries.demons?.entities.forEach((demon: any) => {
        console.log("Setting demon animation to 'spell'");
        demon.setValue(AnimationClip, "key", "spell");
      });
      this.timeSinceLastSpawn = 0;
    }

    const playerPos = this.world.camera.position;

    // move active projectiles
    for (const entity of this.queries.active.entities) {
      if (!entity.object3D) continue;

      const obj = entity.object3D;
      const speed = entity.getValue(Movement, 'speed');
      if (!speed) continue;

      // --- Card animation (update card's own root, not the frame wrapper) ---
      const _card = obj.userData._card as FlyingCardScene | undefined;
      const _cardRoot = obj.userData._cardRoot as import("three").Object3D | undefined;
      if (_card && _cardRoot) _card.update(_cardRoot, deltaTime);

      // --- Billboarding ---
      obj.lookAt(playerPos); // always face the player

      // --- Move toward player ---
      const direction = new Vector3().subVectors(playerPos, obj.position).normalize();
      obj.position.addScaledVector(direction, speed);

      // --- Scale up quickly as it approaches ---
      if (obj.userData?.startScale != null) {
        const distToPlayer = obj.position.distanceTo(playerPos);
        const progress = 1 - Math.min(distToPlayer / this.scaleDistance, 1);
        const eased = Math.max(0, Math.min(1, progress * 2.5)); // quick ramp
        const newScale = obj.userData.startScale + (obj.userData.targetScale - obj.userData.startScale) * eased;
        obj.scale.setScalar(newScale);
      }

      // deactivate when very close
      if (obj.position.distanceTo(playerPos) < 0.01) {
        entity.setValue(Movement, 'speed', 0);
        // reset visual state for pooling
        obj.scale.setScalar(this.startScale);
        obj.userData.startScale = this.startScale;
        obj.userData.targetScale = this.targetScale;
      }
    }
  }



}
