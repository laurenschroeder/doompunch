/**
 * WrongIdiotsCard
 * ===============
 * Recreates the "4 Reasons People NOT LIKE YOU Are WRONG IDIOTS!!!" image
 * entirely from Three.js primitives (no textures needed).
 *
 * Depth layers (z, back → front):
 *   -0.05  gradient background plane
 *    0.00  text lines (3D text sprites via canvas)
 *    0.04  angry orange blob (top-right)
 *    0.08  blue surprised blob (bottom-left)
 *    0.12  pink "4" circle badge
 *    0.16  eyeballs (wiggle independently)
 */

import {
  Object3D,
  Mesh,
  PlaneGeometry,
  CircleGeometry,
  SphereGeometry,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  Color,
  Vector3,
  ShapeGeometry,
  Shape,
  Path,
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  LineBasicMaterial,
  Group,
} from 'three';
import { registerCard, FlyingCardScene } from './index.js';

// ── Helpers ──────────────────────────────────────────────────────────────────

function canvasMat(
  w: number, h: number,
  draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void,
  transparent = false,
): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: tex, transparent, toneMapped: false, depthWrite: !transparent });
}

function plane(w: number, h: number, mat: MeshBasicMaterial): Mesh {
  return new Mesh(new PlaneGeometry(w, h), mat);
}

function circle(r: number, mat: MeshBasicMaterial, segs = 48): Mesh {
  return new Mesh(new CircleGeometry(r, segs), mat);
}

/** Build a blob shape from overlapping circles */
function blobGroup(
  circles: { x: number; y: number; r: number }[],
  color: string,
  z: number,
): Group {
  const g = new Group();
  g.position.z = z;
  const mat = new MeshBasicMaterial({ color: new Color(color), toneMapped: false });
  for (const c of circles) {
    const m = new Mesh(new CircleGeometry(c.r, 32), mat);
    m.position.set(c.x, c.y, 0);
    g.add(m);
  }
  return g;
}

/** Canvas sprite that auto-scales to the plane */
function textSprite(
  text: string,
  opts: { fontSize?: number; bold?: boolean; italic?: boolean; color?: string; stroke?: string; underline?: boolean; align?: CanvasTextAlign },
  planeW: number, planeH: number,
): Mesh {
  const scale = 4;
  const W = Math.round(planeW * 512 * scale);
  const H = Math.round(planeH * 512 * scale);
  const mat = canvasMat(W, H, (ctx) => {
    const { fontSize = 80, bold = false, italic = false, color = '#111', stroke, underline = false, align = 'center' } = opts;
    // Cap font size so it never exceeds 70% of canvas height (prevents cutoff)
    const fs = Math.min(fontSize * scale, H * 0.70);
    const style = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${fs}px 'Nunito', 'Comic Sans MS', sans-serif`;
    ctx.font = style;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = fs * 0.12;
      ctx.strokeText(text, W / 2, H / 2);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, H / 2);

    if (underline) {
      const m = ctx.measureText(text);
      const tw = m.width;
      const lx = W / 2 - tw / 2;
      const ly = H / 2 + fs * 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = fs * 0.08;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + tw, ly);
      ctx.stroke();
    }
  }, true);
  return plane(planeW, planeH, mat);
}

// ── Eye component ────────────────────────────────────────────────────────────

interface EyeData { pupil: Mesh; whiteMesh: Mesh; userData: any }

function makeEye(whiteR: number, pupilR: number, whiteColor = '#fff', pupilColor = '#e0007a'): Group {
  const g = new Group();
  const wMat = new MeshBasicMaterial({ color: new Color(whiteColor), toneMapped: false });
  const pMat = new MeshBasicMaterial({ color: new Color(pupilColor), toneMapped: false });
  const w = new Mesh(new CircleGeometry(whiteR, 32), wMat);
  const p = new Mesh(new CircleGeometry(pupilR, 32), pMat);
  p.position.z = 0.001;
  g.add(w, p);
  g.userData.pupil = p;
  g.userData.whiteR = whiteR;
  g.userData.pupilR = pupilR;
  return g;
}

// ── Angry blob (orange, top-right) ──────────────────────────────────────────

function buildAngryBlob(): Group {
  const root = new Group();
  root.position.set(0.28, 0.25, 0.04);
  root.userData.bounceOffset = 0;
  root.userData.bounceSpeed = 1.7;

  // body
  const body = blobGroup([
    { x: 0, y: 0, r: 0.18 },
    { x: -0.08, y: 0.06, r: 0.13 },
    { x: 0.08, y: 0.06, r: 0.13 },
    { x: -0.11, y: -0.05, r: 0.1 },
    { x: 0.11, y: -0.05, r: 0.1 },
    { x: -0.04, y: 0.16, r: 0.09 },
    { x: 0.04, y: 0.14, r: 0.09 },
    // little arm/tail
    { x: -0.20, y: 0.20, r: 0.06 },
    { x: -0.27, y: 0.26, r: 0.05 },
    { x: -0.32, y: 0.30, r: 0.04 },
  ], '#f55f28', 0);
  root.add(body);

  // eyes (white + pupil)
  const eyeL = makeEye(0.065, 0.032);
  eyeL.position.set(-0.065, 0.025, 0.01);
  const eyeR = makeEye(0.065, 0.032);
  eyeR.position.set(0.065, 0.025, 0.01);
  root.add(eyeL, eyeR);
  root.userData.eyes = [eyeL, eyeR];

  // angry eyebrows (black)
  const browMat = new MeshBasicMaterial({ color: 0x111111, toneMapped: false });
  function makeBrow(flip: boolean): Mesh {
    const shape = new Shape();
    shape.moveTo(-0.07, 0);
    shape.lineTo(0.07, flip ? 0.04 : -0.04);
    shape.lineTo(0.07, flip ? 0.065 : -0.065);
    shape.lineTo(-0.07, 0.025);
    shape.closePath();
    return new Mesh(new ShapeGeometry(shape), browMat);
  }
  const browL = makeBrow(false);
  browL.position.set(-0.065, 0.105, 0.015);
  const browR = makeBrow(true);
  browR.position.set(0.065, 0.105, 0.015);
  root.add(browL, browR);

  // mouth (grin arc — white teeth visible)
  const mouthMat = new MeshBasicMaterial({ color: 0x111111, toneMapped: false });
  const mouthShape = new Shape();
  mouthShape.arc(0, 0, 0.09, Math.PI * 0.1, Math.PI * 0.9, false);
  mouthShape.lineTo(0.09 * Math.cos(Math.PI * 0.1), 0);
  const mouthMesh = new Mesh(new ShapeGeometry(mouthShape), mouthMat);
  mouthMesh.position.set(0, -0.07, 0.015);
  mouthMesh.rotation.z = Math.PI; // flip so arc faces up (grin)
  root.add(mouthMesh);

  return root;
}

// ── Surprised blob (blue/purple, bottom-left) ────────────────────────────────

function buildSurprisedBlob(): Group {
  const root = new Group();
  root.position.set(-0.27, -0.25, 0.08);
  root.userData.bounceOffset = 1.1;
  root.userData.bounceSpeed = 1.4;

  // body — blue/purple circle with gradient via canvas
  const bgMat = canvasMat(256, 256, (ctx, W, H) => {
    const grad = ctx.createRadialGradient(W / 2, H / 2 - 20, 10, W / 2, H / 2, W * 0.6);
    grad.addColorStop(0, '#00d4f5');
    grad.addColorStop(0.5, '#7b2dff');
    grad.addColorStop(1, '#4a0099');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
  });
  const bodyMesh = new Mesh(new CircleGeometry(0.22, 48), bgMat);
  root.add(bodyMesh);

  // eyes
  const eyeL = makeEye(0.075, 0.038);
  eyeL.position.set(-0.07, 0.04, 0.01);
  const eyeR = makeEye(0.05, 0.025);
  eyeR.position.set(0.07, 0.055, 0.01);
  root.add(eyeL, eyeR);
  root.userData.eyes = [eyeL, eyeR];

  // surprised 'O' mouth — small gradient circle
  const mouthMat = canvasMat(80, 80, (ctx, W, H) => {
    const g = ctx.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W / 2);
    g.addColorStop(0, '#ffd700');
    g.addColorStop(0.6, '#ff6a00');
    g.addColorStop(1, '#cc0000');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
  });
  const mouth = new Mesh(new CircleGeometry(0.055, 32), mouthMat);
  mouth.position.set(0, -0.07, 0.01);
  root.add(mouth);

  return root;
}

// ── Pink "4" badge (top-left) ─────────────────────────────────────────────────

function buildFourBadge(): Group {
  const root = new Group();
  root.position.set(-0.32, 0.27, 0.12);
  root.userData.bounceOffset = 0.6;
  root.userData.bounceSpeed = 2.1;

  const bgMat = new MeshBasicMaterial({ color: new Color('#e8007a'), toneMapped: false });
  const bg = new Mesh(new CircleGeometry(0.09, 48), bgMat);
  root.add(bg);

  const label = textSprite('4', { fontSize: 120, bold: true, color: '#111' }, 0.16, 0.16);
  label.position.z = 0.005;
  root.add(label);

  return root;
}

// ── Background gradient plane ─────────────────────────────────────────────────

function buildBackground(): Mesh {
  const mat = canvasMat(512, 512, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#8fc7ff');
    g.addColorStop(0.5, '#b899ff');
    g.addColorStop(1, '#d0a8ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  const m = plane(0.9, 0.9, mat);
  m.position.z = -0.05;
  return m;
}

// ── Text lines ───────────────────────────────────────────────────────────────

function buildTextLines(): Group {
  const g = new Group();
  g.position.set(-0.13, 0.05, 0.0);

  const reasons = textSprite('REASONS', { fontSize: 72, bold: true, color: '#111' }, 0.55, 0.12);
  reasons.position.set(0, 0.18, 0);
  g.add(reasons);

  const people = textSprite('PEOPLE', { fontSize: 72, bold: true, color: '#111' }, 0.55, 0.12);
  people.position.set(0, 0.06, 0);
  g.add(people);

  const notLike = textSprite('NOT LIKE', { fontSize: 72, bold: true, italic: true, color: '#e8000a', underline: true }, 0.55, 0.12);
  notLike.position.set(0, -0.06, 0);
  g.add(notLike);

  const youAre = textSprite('YOU ARE', { fontSize: 72, bold: true, italic: true, color: '#e8000a', underline: true }, 0.42, 0.12);
  youAre.position.set(-0.065, -0.18, 0);
  g.add(youAre);

  return g;
}

function buildWrongIdiots(): Group {
  const g = new Group();
  g.position.set(0.14, -0.15, 0.0);

  const wrong = textSprite('WRONG', { fontSize: 90, bold: true, italic: true, color: '#e8000a' }, 0.52, 0.14);
  wrong.position.set(0, 0.09, 0);
  g.add(wrong);

  const idiots = textSprite('IDIOTS!!!', { fontSize: 90, bold: true, italic: true, color: '#e8000a' }, 0.55, 0.14);
  idiots.position.set(0, -0.07, 0);
  g.add(idiots);

  return g;
}

// ── Animation helpers ─────────────────────────────────────────────────────────

function animateBounce(obj: Object3D, t: number): void {
  const offset = obj.userData.bounceOffset ?? 0;
  const speed = obj.userData.bounceSpeed ?? 1.5;
  const wave = Math.sin((t + offset) * speed * Math.PI * 2);
  obj.position.y += wave * 0.003;
  obj.rotation.z = wave * 0.04;
  const s = 1 + wave * 0.015;
  obj.scale.set(s, s, 1);
}

function animateEyes(blob: Group, t: number): void {
  const eyes: Group[] = blob.userData.eyes ?? [];
  eyes.forEach((eye, i) => {
    const p: Mesh = eye.userData.pupil;
    if (!p) return;
    const wR = eye.userData.whiteR ?? 0.065;
    const pR = eye.userData.pupilR ?? 0.032;
    const maxDrift = wR - pR - 0.005;
    const phaseX = t * 0.7 + i * 1.3;
    const phaseY = t * 0.9 + i * 0.7;
    p.position.x = Math.sin(phaseX * Math.PI * 2) * maxDrift * 0.6;
    p.position.y = Math.sin(phaseY * Math.PI * 2) * maxDrift * 0.4;
  });
}

// ── Card factory ──────────────────────────────────────────────────────────────

function createWrongIdiotsCard(): FlyingCardScene {
  return {
    create(): Object3D {
      const root = new Group();
      root.userData._t = 0; // internal timer

      root.add(buildBackground());
      root.add(buildTextLines());
      root.add(buildWrongIdiots());

      const angryBlob = buildAngryBlob();
      angryBlob.userData._isBlob = true;
      root.add(angryBlob);
      root.userData.angryBlob = angryBlob;

      const surprisedBlob = buildSurprisedBlob();
      surprisedBlob.userData._isBlob = true;
      root.add(surprisedBlob);
      root.userData.surprisedBlob = surprisedBlob;

      const badge = buildFourBadge();
      root.add(badge);
      root.userData.badge = badge;

      return root;
    },

    update(root: Object3D, deltaTime: number): void {
      root.userData._t = (root.userData._t ?? 0) + deltaTime;
      const t = root.userData._t as number;

      const angry: Group = root.userData.angryBlob;
      const surprised: Group = root.userData.surprisedBlob;
      const badge: Group = root.userData.badge;

      if (angry) {
        animateBounce(angry, t);
        animateEyes(angry, t);
      }
      if (surprised) {
        animateBounce(surprised, t);
        animateEyes(surprised, t);
      }
      if (badge) {
        animateBounce(badge, t);
      }
    },

    dispose(_root: Object3D): void {
      // Three.js geometry/material cleanup if needed
      // The entity system handles mesh removal; deep dispose is optional
    },
  };
}

// ── Register ──────────────────────────────────────────────────────────────────

registerCard('wrongIdiots', createWrongIdiotsCard);