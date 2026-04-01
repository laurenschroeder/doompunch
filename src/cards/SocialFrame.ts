import * as THREE from 'three';

// ── Frame dimensions (world units) ───────────────────────────────────────────
export const FRAME_W = 0.75;
const HEADER_H = 0.12;
const CONTENT_H = 0.72;
const REACT_H   = 0.07;
const ACTION_H  = 0.09;
export const FRAME_H = HEADER_H + CONTENT_H + REACT_H + ACTION_H; // 1.0

// ── Canvas constants ──────────────────────────────────────────────────────────
// One canvas covers the full frame. Content area is left transparent so the
// content Object3D (sitting behind the UI plane) shows through.
const CW = 1024;
const CH = Math.round(CW * FRAME_H / FRAME_W); // ≈ 1365

// Pixel boundaries of each row (y=0 at top)
const HDR_PX  = Math.round(CW * HEADER_H  / FRAME_W); // ≈ 164
const CNT_PX  = Math.round(CW * CONTENT_H / FRAME_W); // ≈ 983
const RCT_PX  = Math.round(CW * REACT_H   / FRAME_W); // ≈ 96
// ACTION fills whatever remains to FRAME_H

// ── Fake social content tables ────────────────────────────────────────────────
const USERNAMES = [
  'Wrong Idiots Fan Page 🔥',
  'Suspicious Content Daily',
  'Meme Archive Official',
  'Not A Bot Account',
  'Your Facebook Mom 👵',
  'Local Man Discovers Truth',
];
const TIMES = ['2h', '5h', '1d', '3d', 'Just now', '23m'];
const REACTION_SETS = [
  ['👍','❤️','😂'], ['👍','🎉','😮'], ['👍','❤️','😢'], ['👍','🔥','😂'],
];

function drawFrameCanvas(title?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width  = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d')!;

  // ── White rounded card background ────────────────────────────────────────
  const radius = 28;
  ctx.beginPath();
  ctx.roundRect(1, 1, CW - 2, CH - 2, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#d0d0d0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // ── Clear the content area so content Object3D shows through ─────────────
  ctx.clearRect(0, HDR_PX, CW, CNT_PX);

  // ── Header ────────────────────────────────────────────────────────────────
  {
    const hH = HDR_PX;
    const avR = hH * 0.32;
    const avX = 18 + avR;
    const avY = hH * 0.46;
    const username = USERNAMES[Math.floor(Math.random() * USERNAMES.length)];
    const hue    = Math.floor(Math.random() * 360);

    // Avatar circle + initial
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${hue},65%,50%)`;
    ctx.fill();
    ctx.font = `bold ${avR * 0.9}px sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(username[0] ?? '?', avX, avY);

    // Name
    const tx = avX + avR + 12;
    ctx.textAlign = 'left';
    ctx.font = `bold ${hH * 0.24}px sans-serif`;
    ctx.fillStyle = '#050505';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(username, tx, avY - 2);

    // Timestamp
    ctx.font = `${hH * 0.19}px sans-serif`;
    ctx.fillStyle = '#65676b';
    const t = TIMES[Math.floor(Math.random() * TIMES.length)];
    ctx.fillText(`${t} · 🌐`, tx, avY + hH * 0.22);

    // Title / caption line
    if (title) {
      ctx.font = `${hH * 0.20}px sans-serif`;
      ctx.fillStyle = '#1c1e21';
      // Truncate long titles
      const maxW = CW - tx - 40;
      let t2 = title;
      ctx.textBaseline = 'middle';
      while (ctx.measureText(t2).width > maxW && t2.length > 6) t2 = t2.slice(0, -4) + '…';
      ctx.fillText(t2, tx, avY + hH * 0.47);
    }

    // ··· button
    ctx.font = `bold ${hH * 0.32}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#65676b';
    ctx.fillText('···', CW - 14, avY);
  }

  // ── Reaction count bar ────────────────────────────────────────────────────
  {
    const ry  = HDR_PX + CNT_PX;
    const rH  = RCT_PX;
    const mid = ry + rH / 2;
    const emojis = REACTION_SETS[Math.floor(Math.random() * REACTION_SETS.length)];
    const likes    = Math.floor(Math.random() * 2400) + 12;
    const comments = Math.floor(Math.random() * 200) + 3;

    ctx.font = `${rH * 0.54}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    let ex = 14;
    for (const e of emojis) {
      ctx.fillText(e, ex, mid);
      ex += rH * 0.52;
    }
    ctx.font = `${rH * 0.42}px sans-serif`;
    ctx.fillStyle = '#65676b';
    ctx.fillText(` ${likes.toLocaleString()}`, ex, mid);

    ctx.textAlign = 'right';
    ctx.fillText(`${comments} comments`, CW - 14, mid);
  }

  // ── Divider between reactions and actions ─────────────────────────────────
  const divY = HDR_PX + CNT_PX + RCT_PX;
  ctx.fillStyle = '#e4e6eb';
  ctx.fillRect(14, divY, CW - 28, 1);

  // ── Action buttons (Like / Comment / Share) ───────────────────────────────
  {
    const ay  = divY + 1;
    const aH  = CH - ay;
    const mid = ay + aH / 2;
    const btns = ['👍  Like', '💬  Comment', '↗️  Share'];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.min(aH * 0.38, 36)}px sans-serif`;
    ctx.fillStyle = '#65676b';
    for (let i = 0; i < btns.length; i++) {
      ctx.fillText(btns[i], (CW / 3) * (i + 0.5), mid);
    }

    // Vertical separators between buttons
    ctx.fillStyle = '#e4e6eb';
    for (let i = 1; i < btns.length; i++) {
      ctx.fillRect((CW / 3) * i, ay + aH * 0.2, 1, aH * 0.6);
    }
  }

  return canvas;
}

/**
 * Wraps any content Object3D in a Facebook-style social post frame.
 *
 * @param content        The 3D scene to display in the content area.
 * @param contentNativeSize  The approximate width of content in world units
 *                           (used to scale it to fit the content area).
 * @param title          Optional post title / caption shown in the header.
 */
export function wrapWithSocialFrame(
  content: THREE.Object3D,
  contentNativeSize = 0.9,
  title?: string,
): THREE.Group {
  const frame = new THREE.Group();

  // Scale and position content to fill the content area
  const scale = CONTENT_H / contentNativeSize;
  content.scale.setScalar(scale);
  // Content center Y: frame goes from -FRAME_H/2 to +FRAME_H/2
  content.position.set(0, FRAME_H / 2 - HEADER_H - CONTENT_H / 2, 0);
  frame.add(content);

  // UI overlay — drawn in front of content (z = 0.25).
  // The content area is transparent so the content shows through.
  const canvas = drawFrameCanvas(title);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, toneMapped: false, depthWrite: false,
  });
  const uiPlane = new THREE.Mesh(new THREE.PlaneGeometry(FRAME_W, FRAME_H), mat);
  uiPlane.position.z = 0.25; // in front of all content
  uiPlane.renderOrder = 1;
  frame.add(uiPlane);

  return frame;
}
