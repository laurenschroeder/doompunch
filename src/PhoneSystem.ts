import { createSystem, createComponent } from "@iwsdk/core";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AnimationClip } from "./components/AnimationClip.js";

export const PhoneTag = createComponent("PhoneTag", {});

type Phase = 'idle' | 'spawning' | 'floating' | 'done';

export class PhoneSystem extends createSystem({
  demons: { required: [AnimationClip] },
}) {
  private phase: Phase = 'idle';
  private elapsed = 0;

  private phoneWrapper: THREE.Object3D | null = null;
  private phoneMeshRef: THREE.Mesh | null = null;
  private arrowGroup: THREE.Group | null = null;
  private arrowBobTime = 0;
  private summonGroup: THREE.Group | null = null;
  private summonParticleGeo: THREE.BufferGeometry | null = null;
  private summonParticleAngles!: Float32Array;
  private summonParticleRadii!: Float32Array;
  private summonParticleSpeeds!: Float32Array;
  private lastPunchMs = 0;

  private readonly PHONE_POS = new THREE.Vector3(.3, 1, -0);
  private readonly DEMON_TARGET = new THREE.Vector3(0, 0.5, -3);
  private readonly PHONE_FLOAT_TARGET = new THREE.Vector3(0, 1.5, -3);
  private readonly SPAWN_DURATION = 2.0;   // seconds demon grows from phone → target
  private readonly FLOAT_DURATION = 2.0;   // seconds phone floats + grows
  private readonly HIT_RADIUS = 0.12;      // XR hand collision radius for phone

  // Doom canvas animation
  private doomCanvas!: HTMLCanvasElement;
  private doomCtx!: CanvasRenderingContext2D;
  private doomTexture!: THREE.CanvasTexture;
  private doomFrame = 0;
  private doomImg: HTMLImageElement | null = null;

  // Desktop click detection
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  init() {
    this.createDoomTexture();
    this.createPhone();
    window.addEventListener('pointerdown', (ev) => this.onPointerDown(ev));
  }

  // ─── Doom canvas ──────────────────────────────────────────────────────────

  private createDoomTexture() {
    this.doomCanvas = document.createElement('canvas');
    this.doomCanvas.width = 256;
    this.doomCanvas.height = 256;
    this.doomCtx = this.doomCanvas.getContext('2d')!;
    this.doomTexture = new THREE.CanvasTexture(this.doomCanvas);
    this.doomTexture.colorSpace = THREE.SRGBColorSpace;

    this.doomImg = new Image();
    this.doomImg.src = '/textures/doomCover.webp';
    this.doomImg.onload = () => this.renderDoomFrame();
    this.renderDoomFrame(); // initial dark frame before image loads
  }

  private renderDoomFrame() {
    const ctx = this.doomCtx;
    const w = this.doomCanvas.width;
    const h = this.doomCanvas.height;

    if (this.doomImg?.complete && this.doomImg.naturalWidth > 0) {
      ctx.drawImage(this.doomImg, 0, 0, w, h);
      // CRT scanlines
      for (let y = 0; y < h; y += 2) {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(0, y, w, 1);
      }
      // Subtle red flicker every ~2 seconds
      if (Math.floor(this.doomFrame / 60) % 3 === 0 && this.doomFrame % 60 < 4) {
        ctx.fillStyle = 'rgba(255,0,0,0.12)';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      // Fallback before image loads
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#cc0000';
      ctx.font = 'bold 52px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DOOM', w / 2, h / 2 - 16);
      ctx.fillStyle = '#555';
      ctx.font = '15px monospace';
      ctx.fillText('[ punch to play ]', w / 2, h / 2 + 22);
    }
    this.doomTexture.needsUpdate = true;
  }

  // ─── Phone mesh ───────────────────────────────────────────────────────────

  private createPhone() {
    const W = 0.09, H = 0.17, D = 0.012;
    const frontZ = D / 2 + 0.0002;

    // Body — rounded corners, dark titanium
    const bodyGeo = new RoundedBoxGeometry(W, H, D, 4, 0.009);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.35, metalness: 0.85 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    this.phoneMeshRef = body; // used for raycast hit

    // Screen area (inset ~6 mm on sides, leaves bezel at top/bottom)
    const screenGeo = new THREE.PlaneGeometry(W - 0.014, H - 0.038);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.doomTexture });
    const screenPlane = new THREE.Mesh(screenGeo, screenMat);
    screenPlane.position.set(0, 0.006, frontZ); // slight offset up — leaves chin at bottom

    // Home button (small circle at bottom chin)
    const btnGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.001, 24);
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: 0.4, metalness: 0.6 });
    const homeBtn = new THREE.Mesh(btnGeo, btnMat);
    homeBtn.rotation.x = Math.PI / 2;
    homeBtn.position.set(0, -(H / 2 - 0.013), frontZ);

    // Speaker bar (top, above screen)
    const speakerGeo = new THREE.BoxGeometry(0.024, 0.003, 0.001);
    const speakerMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9, metalness: 0.1 });
    const speaker = new THREE.Mesh(speakerGeo, speakerMat);
    speaker.position.set(0, H / 2 - 0.012, frontZ);

    // Front camera dot
    const camGeo = new THREE.SphereGeometry(0.003, 8, 8);
    const camMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.5, metalness: 0.3 });
    const cam = new THREE.Mesh(camGeo, camMat);
    cam.position.set(0.02, H / 2 - 0.018, frontZ);

    // Right side button (power / lock)
    const sideBtnGeo = new THREE.BoxGeometry(0.002, 0.022, D * 0.6);
    const sideBtnMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.3, metalness: 0.9 });
    const sideBtn = new THREE.Mesh(sideBtnGeo, sideBtnMat);
    sideBtn.position.set(W / 2 + 0.001, 0.02, 0);

    // Left volume buttons (two stacked)
    for (const oy of [0.03, 0.0]) {
      const volGeo = new THREE.BoxGeometry(0.002, 0.016, D * 0.6);
      const vol = new THREE.Mesh(volGeo, sideBtnMat);
      vol.position.set(-(W / 2 + 0.001), oy, 0);
      body.add(vol); // parented to body so they follow it
    }

    this.phoneWrapper = new THREE.Object3D();
    this.phoneWrapper.add(body, screenPlane, homeBtn, speaker, cam, sideBtn);
    this.phoneWrapper.position.copy(this.PHONE_POS);
    this.world.scene.add(this.phoneWrapper);

    this.createArrow();
  }

  // ─── Punch-me arrow ───────────────────────────────────────────────────────

  private createArrow() {
    // Flat 3D arrow that billboards toward the camera.
    // Built in local XY plane: shaft points up, cone tip points down.
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xffcc00, emissive: 0xffaa00, emissiveIntensity: 0.8,
      roughness: 0.3, metalness: 0.1,
    });

    // Cone head — default tip is +Y; rotate 180° so tip is -Y (points at phone)
    const headGeo = new THREE.ConeGeometry(0.016, 0.032, 8);
    const head = new THREE.Mesh(headGeo, arrowMat);
    head.rotation.z = Math.PI; // flip tip to point -Y

    // Shaft above the head
    const shaftGeo = new THREE.BoxGeometry(0.007, 0.052, 0.007);
    const shaft = new THREE.Mesh(shaftGeo, arrowMat);
    shaft.position.y = 0.048; // sits above cone base

    this.arrowGroup = new THREE.Group();
    this.arrowGroup.add(head, shaft);

    // Position: above-left of the phone, slightly in front
    this.arrowGroup.position.set(
      this.PHONE_POS.x,
      this.PHONE_POS.y + 0.155,
      this.PHONE_POS.z + 0.03,
    );

    this.world.scene.add(this.arrowGroup);
  }

  // ─── Punch detection ──────────────────────────────────────────────────────

  private onPointerDown(ev: PointerEvent) {
    if (this.phase !== 'idle') return;
    const canvas = this.world.renderer.domElement as HTMLElement;
    const rect = canvas.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.world.camera);
    if (this.phoneMeshRef) {
      const hits = this.raycaster.intersectObject(this.phoneMeshRef, true);
      if (hits.length > 0) this.triggerSequence();
    }
  }

  private triggerSequence() {
    if (this.phase !== 'idle') return;
    const now = performance.now();
    if (now - this.lastPunchMs < 300) return;
    this.lastPunchMs = now;
    console.log('[PhoneSystem] Punched — starting demon sequence.');
    this.phase = 'spawning';
    this.elapsed = 0;
    // Hide the punch-me arrow once triggered
    if (this.arrowGroup) this.arrowGroup.visible = false;
    this.spawnSummonEffect();
  }

  // ─── Summoning effect ─────────────────────────────────────────────────────

  private spawnSummonEffect() {
    const group = new THREE.Group();

    // Central hellfire orb
    const orbGeo = new THREE.SphereGeometry(0.04, 16, 16);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xff3300, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    group.add(new THREE.Mesh(orbGeo, orbMat));

    // Outer glow halo
    const haloGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x660000, transparent: true, opacity: 0.25,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
    });
    group.add(new THREE.Mesh(haloGeo, haloMat));

    // Pentagram star (5-pointed, drawn as LineLoop visiting every-other vertex)
    const starVerts: THREE.Vector3[] = [];
    const starOrder = [0, 2, 4, 1, 3];
    for (const i of starOrder) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      starVerts.push(new THREE.Vector3(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0));
    }
    const starGeo = new THREE.BufferGeometry().setFromPoints(starVerts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xff2200, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    group.add(new THREE.LineLoop(starGeo, lineMat));

    // Outer circle around the star
    const circleVerts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      circleVerts.push(new THREE.Vector3(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0));
    }
    const circleGeo = new THREE.BufferGeometry().setFromPoints(circleVerts);
    group.add(new THREE.LineLoop(circleGeo, lineMat.clone()));

    // Ember particles orbiting the orb
    const N = 60;
    const positions = new Float32Array(N * 3);
    this.summonParticleAngles = new Float32Array(N);
    this.summonParticleRadii = new Float32Array(N);
    this.summonParticleSpeeds = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.summonParticleAngles[i] = Math.random() * Math.PI * 2;
      this.summonParticleRadii[i] = 0.04 + Math.random() * 0.18;
      this.summonParticleSpeeds[i] = (0.8 + Math.random() * 1.4) * (Math.random() < 0.5 ? 1 : -1);
      const a = this.summonParticleAngles[i];
      const r = this.summonParticleRadii[i];
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.1;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    this.summonParticleGeo = new THREE.BufferGeometry();
    this.summonParticleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xff6600, size: 0.006, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    group.add(new THREE.Points(this.summonParticleGeo, particleMat));

    group.position.copy(this.PHONE_POS);
    group.scale.setScalar(0.4);
    this.world.scene.add(group);
    this.summonGroup = group;
  }

  // ─── Per-frame update ─────────────────────────────────────────────────────

  update(delta: number) {
    // Animate the doom screen while waiting
    if (this.phase === 'idle') {
      this.doomFrame++;
      if (this.doomFrame % 6 === 0) this.renderDoomFrame();

      // Billboard + bob the punch-me arrow
      if (this.arrowGroup) {
        this.arrowBobTime += delta;
        const bob = Math.sin(this.arrowBobTime * 4) * 0.008;
        this.arrowGroup.position.set(
          this.PHONE_POS.x,
          this.PHONE_POS.y + 0.155 + bob,
          this.PHONE_POS.z + 0.03,
        );
        this.arrowGroup.quaternion.copy(this.world.camera.quaternion);
      }

      // XR hand proximity check
      const now = performance.now();
      if (now - this.lastPunchMs > 300 && this.phoneWrapper) {
        const phonePos = this.phoneWrapper.getWorldPosition(new THREE.Vector3());
        const right = this.player.raySpaces.right?.position;
        const left = this.player.raySpaces.left?.position;
        if (
          (right && right.distanceTo(phonePos) < this.HIT_RADIUS) ||
          (left && left.distanceTo(phonePos) < this.HIT_RADIUS)
        ) {
          this.triggerSequence();
        }
      }
    }

    // Phase: summoning effect travels phone → demon target
    if (this.phase === 'spawning') {
      this.elapsed += delta;
      const t = Math.min(this.elapsed / this.SPAWN_DURATION, 1);
      const e = smoothstep(t);

      if (this.summonGroup) {
        // Travel from phone to demon target
        this.summonGroup.position.lerpVectors(this.PHONE_POS, this.DEMON_TARGET, e);
        // Grow as it approaches
        this.summonGroup.scale.setScalar(THREE.MathUtils.lerp(0.4, 1.8, e));
        // Spin the whole group on Z so pentagram whirls
        this.summonGroup.rotation.z += delta * (2.5 + e * 3);

        // Orbit particles around the orb
        if (this.summonParticleGeo) {
          const pos = this.summonParticleGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < this.summonParticleAngles.length; i++) {
            this.summonParticleAngles[i] += delta * this.summonParticleSpeeds[i];
            const a = this.summonParticleAngles[i];
            const r = this.summonParticleRadii[i];
            pos.setXYZ(i, Math.cos(a) * r, Math.sin(a * 0.7) * r * 0.4, Math.sin(a) * r);
          }
          pos.needsUpdate = true;
        }
      }

      if (t >= 1) {
        // Remove summon effect; hand demon off to AnimationSystem
        if (this.summonGroup) {
          this.world.scene.remove(this.summonGroup);
          this.summonGroup = null;
          this.summonParticleGeo = null;
        }
        // AnimationSystem (and FlyingImageSystem) will manage this entity from here
        this.world.createEntity()
          .addComponent(AnimationClip, { position: [0, 0.5, -3], key: 'idle', gltfkey: 'demon' });

        this.phase = 'floating';
        this.elapsed = 0;
      }
    }

    // Phase: phone floats above demon, grows, spins
    if (this.phase === 'floating') {
      this.elapsed += delta;
      const t = Math.min(this.elapsed / this.FLOAT_DURATION, 1);
      const e = smoothstep(t);

      if (this.phoneWrapper) {
        this.phoneWrapper.position.lerpVectors(this.PHONE_POS, this.PHONE_FLOAT_TARGET, e);
        this.phoneWrapper.scale.setScalar(THREE.MathUtils.lerp(1, 4, e));
      }

      if (t >= 1) {
        this.phase = 'done';
        this.startFlyingPhase();
      }
    }
    if (this.phoneWrapper) {

      this.phoneWrapper.rotation.y += delta * 0.7; // slow Y-axis spin
    }
  }

  // ─── Flying images phase ──────────────────────────────────────────────────

  private startFlyingPhase() {
    // Trigger the spell animation on the demon, which FlyingImageSystem already reacts to
    for (const entity of this.queries.demons.entities) {
      entity.setValue(AnimationClip, 'key', 'spell');
    }
    console.log('[PhoneSystem] Flying phase started!');
  }
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}
