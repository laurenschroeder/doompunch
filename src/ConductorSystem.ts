import {
  AudioUtils,
  createComponent,
  createSystem,
  Pressed,
  Types,
  Vector3,
} from "@iwsdk/core";
import * as Tone from "tone";
import mainNotes from "./midi/pattern1.json";
import { updateSceneText } from "./index.js";

export const Robot = createComponent("Robot", {});

// ---- AUDIO ----
const song = new Tone.Player({
  url: "./audio/8bit.wav",
}).toDestination();
import { PunchSystem, RightHandIndicator, LeftHandIndicator } from "./PunchSystem.js";
import { PanelSystem } from "./panel.js";

// ---- MIDI TYPES ----
type MidiJSON = {
  header?: { tempos?: { bpm: number }[] };
  tracks: {
    notes: {
      name: string;
      time: number;
      duration: number;
      velocity?: number;
    }[];
  }[];
};

export class RobotSystem extends createSystem({
  robot: { required: [Robot] },
  robotClicked: { required: [Robot, Pressed] },
},
  { rightPunch: { type: Types.Float32, default: 0 }, leftPunch: { type: Types.Float32, default: 0 } }) {
  private lookAtTarget = new Vector3();
  private vec3 = new Vector3();

  // ---- RHYTHM STATE ----
  private currentBar = 0; // 0–7
  private phase: "demo" | "play" = "demo";
  private barLength = 0; // seconds
  private barNotes: number[][] = [];

  private timer?: number;

  // ---- SCORING ----
  private perfect = 0;
  private good = 0;
  private miss = 0;
  init() {
    this.prepareMidi(mainNotes as MidiJSON);

    this.config.rightPunch.subscribe((v) => updateSceneText(v.toString()));
    //  this.config.rightPunch.subscribe((v) => console.log(v));

    this.queries.robotClicked.subscribe("qualify", async (entity) => {
      await Tone.start();
      this.startLoop();
    });

    // ✅ Grab BubbleSystem from the world
    const bubbleSystem = this.world.getSystem(PunchSystem);
    if (bubbleSystem) {
      console.log("[RobotSystem] Found BubbleSystem, setting onPunch handler");
      bubbleSystem.onPunch = (event) => {
        console.log("[RobotSystem] onPunch fired:", event);
        this.queries.robot.entities.forEach((entity) => {
          AudioUtils.play(entity);
        });
        this.registerHit("perfect");
      };
    } else {
      console.warn("[RobotSystem] BubbleSystem not found!");
    }
  }

  // ---- MIDI PREP ----
  private prepareMidi(midi: MidiJSON) {
    const bpm = midi.header?.tempos?.[0]?.bpm ?? 120;
    const secondsPerBeat = 60 / bpm;
    this.barLength = secondsPerBeat * 8; // 4/4

    this.barNotes = Array.from({ length: 8 }, () => []);

    midi.tracks.forEach(track => {
      track.notes.forEach(note => {
        const bar = Math.floor(note.time / this.barLength);
        if (bar < 8) {
          this.barNotes[bar].push(note.time % this.barLength);
        }
      });
    });
  }

  // ---- MAIN LOOP ----
  private startLoop() {
    this.currentBar = 0;
    this.phase = "demo";
    this.playCurrentBar();
  }

  private playCurrentBar() {
    const offset = this.currentBar * this.barLength;

    // Stop previous audio cleanly
    song.stop();

    // Play only this bar
    song.start(Tone.now(), offset, this.barLength);

    // Schedule MIDI beat logs
    this.barNotes[this.currentBar].forEach((timeInBar) => {
      setTimeout(() => {
        console.log(
          `beat at ${timeInBar.toFixed(2)} bar ${this.currentBar + 1} ` +
          (this.phase === "demo"
            ? "game demonstrating"
            : "player play")
        );
      }, timeInBar * 1000);
    });

    // Advance after bar ends
    this.timer = window.setTimeout(() => {
      this.advancePhase();
    }, this.barLength * 1000);
  }
  private advancePhase() {
    // End of player phase → advance bar
    if (this.phase === "play") {
      this.currentBar++;

      // 🔁 LOOP BACK TO START
      if (this.currentBar >= 8) {
        this.currentBar = 0;
        this.phase = "demo";
        console.log("🔁 Looping back to bar 1");
      } else {
        this.phase = "demo";
      }
    }
    // Demo → Player
    else {
      this.phase = "play";
    }

    this.playCurrentBar();
  }
  // ---- LOOK AT PLAYER ----
  update() {
    this.queries.robot.entities.forEach((entity) => {
      this.player.head.getWorldPosition(this.lookAtTarget);
      const obj = entity.object3D!;
      obj.getWorldPosition(this.vec3);
      this.lookAtTarget.y = this.vec3.y;
      obj.lookAt(this.lookAtTarget);
    });
  }

  // ---- CALLED BY INPUT SYSTEM ----
  public registerHit(result: "perfect" | "good" | "miss") {
    if (result === "perfect") this.perfect++;
    if (result === "good") this.good++;
    if (result === "miss") this.miss++;

    console.log("Score:", {
      perfect: this.perfect,
      good: this.good,
      miss: this.miss,
    });
  }
}
