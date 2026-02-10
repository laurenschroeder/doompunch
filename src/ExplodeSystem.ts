import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from "three";
import {
  createSystem,
  createComponent,
  Entity,
  Types,
} from "@iwsdk/core";
import * as Tone from "tone";

/* =======================
   COMPONENTS
======================= */
export const ExplodeSFX = createComponent("ExplodeSFX", {
  position: { type: Types.Vec3, default: [0, 0, 0] },
  force: { type: Types.Float32, default: 0.5 }, // force to scale effects
});

/* =======================
   SYSTEM
======================= */
export class ExplodeSystem extends createSystem(
  {
    explosion: { required: [ExplodeSFX] },
  },
  {
    poolSize: { type: Types.Int16, default: 30 },
  }
) {
  private pool: Entity[] = [];
  private velocities = new Map<Entity, Vector3>();
  private lifetimes = new Map<Entity, number>();

  // Tone.js synth for doom-metal hit
  private synth = new Tone.MembraneSynth({
    pitchDecay: 0.05,
    octaves: 2,
    oscillator: { type: "sine" },
    envelope: { attack: 0.01, decay: 0.4, sustain: 0.1, release: 0.5 },
  }).toDestination();

  init() {
    this.createPool();

    // Listen for explosion trigger
    this.queries.explosion.subscribe("qualify", (entity) => {
      const pos = entity.getVectorView(ExplodeSFX, "position");
      const force = entity.getValue(ExplodeSFX, "force") ?? 0.5;
      if (!pos) return;

      // play doom-metal punch sound
      this.playDoomHit(force);

      // spawn confetti burst scaled by force
      this.spawnConfettiBurst(new Vector3(pos[0], pos[1], pos[2]), Math.ceil(5 + force * 15));

      entity.removeComponent(ExplodeSFX);
    });
  }

  /* =======================
     POOL CREATION
  ======================= */
  private createPool() {
    const EMOJIS = ["💥", "🔥", "📱", "😵", "⬆️"];

    for (let i = 0; i < this.config.poolSize.peek(); i++) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, 128, 128);
      ctx.font = "96px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(EMOJIS[Math.floor(Math.random() * EMOJIS.length)], 64, 64);

      const texture = new CanvasTexture(canvas);
      const mesh = new Mesh(
        new PlaneGeometry(0.12, 0.12),
        new MeshBasicMaterial({ map: texture, transparent: true })
      );

      mesh.visible = false;
      this.world.scene.add(mesh);

      const entity = this.world.createTransformEntity(mesh);
      this.pool.push(entity);
    }
  }

  /* =======================
     CONFETTI BURST
  ======================= */
  private spawnConfettiBurst(origin: Vector3, count = 10) {
    for (let i = 0; i < count; i++) {
      const entity = this.pool.find((e) => !e.object3D?.visible);
      if (!entity || !entity.object3D) continue;

      const mesh = entity.object3D as Mesh;
      mesh.position.copy(origin);

      // random burst offset
      mesh.position.x += (Math.random() - 0.5) * 0.3;
      mesh.position.y += (Math.random() - 0.5) * 0.3;
      mesh.position.z += (Math.random() - 0.5) * 0.3;

      const velocity = new Vector3(
        (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * 0.3
      );
      this.velocities.set(entity, velocity);
      this.lifetimes.set(entity, 0);

      mesh.visible = true;
      (mesh.material as any).opacity = 1;
    }
  }

  /* =======================
     TONE.JS SOUND
  ======================= */
  private playDoomHit(force: number) {
    const now = Tone.now();

    // Clamp force 0–1
    force = Math.min(Math.max(force, 0), 1);

    // --- Pitch mapping: heavier punches = lower ---
    // Light punch (force=0) → C5 (~523Hz)
    // Heavy punch (force=1) → C2 (~65Hz)
    const highMidi = 72; // C5
    const lowMidi = 24;  // C2
    const midiPitch = highMidi - force * (highMidi - lowMidi);
    const freq = Tone.Frequency(midiPitch, "midi").toFrequency();

    // --- Volume & envelope ---
    const volume = -24 + force * 24; // louder for stronger
    const decay = 0.05 + force * 0.8;
    const sustain = 0.05 + force * 0.3;

    // --- Main punch synth ---
    this.synth.volume.value = volume;
    (this.synth.envelope as any).decay = decay;
    (this.synth.envelope as any).sustain = sustain;
    this.synth.triggerAttackRelease(freq, decay + sustain, now);

    // --- Metallic layer for “slam” ---
    const metal = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 3,
      oscillator: { type: "sine" },
      envelope: { attack: 0.005, decay: decay * 0.8, sustain: sustain * 0.5, release: 0.1 },
      volume: volume - 4,
    }).toDestination();

    metal.triggerAttackRelease(freq * 1.5, decay + sustain * 0.5, now);

    // --- Extra wub for really heavy punches ---
    if (force > 0.5) {
      const wub = new Tone.MonoSynth({
        oscillator: { type: "sawtooth" },
        envelope: { attack: 0.01, decay: 0.6, sustain: 0.15, release: 0.4 },
        volume: volume - 6,
      }).toDestination();

      const wobbleFreq = freq * (0.5 + Math.random() * 0.3); // lower than main
      wub.triggerAttackRelease(wobbleFreq, 0.6, now);
    }
  }



  /* =======================
     UPDATE
  ======================= */
  update(deltaTime: number) {
    const playerPos = this.world.camera.position;

    for (const entity of this.pool) {
      const mesh = entity.object3D as Mesh;
      if (!mesh?.visible) continue;

      const vel = this.velocities.get(entity) ?? new Vector3();
      mesh.position.addScaledVector(vel, deltaTime);

      const life = (this.lifetimes.get(entity) ?? 0) + deltaTime;
      this.lifetimes.set(entity, life);

      (mesh.material as any).opacity = Math.max(1 - life * 2, 0);

      // --- BILLBOARD ---
      mesh.lookAt(playerPos);

      if (life > 0.5) {
        mesh.visible = false;
        this.velocities.delete(entity);
        this.lifetimes.delete(entity);
      }
    }
  }

}
