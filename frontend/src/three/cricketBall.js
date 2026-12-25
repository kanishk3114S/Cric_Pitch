// A procedural cricket ball: no model or texture downloads.
import {
  AmbientLight, CanvasTexture, CapsuleGeometry, DirectionalLight, Group, InstancedMesh, MathUtils, Matrix4,
  Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, PointLight,
  Quaternion, Scene, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const TEX_W = 2048;
const TEX_H = 1024;
const SEAM_ROWS = [-0.135, -0.088, -0.04, 0.04, 0.088, 0.135];
const STITCHES_PER_ROW = 92;
const FOV = 35;
const CAMERA_Z = 10;
const WORLD_H = 2 * CAMERA_Z * Math.tan(MathUtils.degToRad(FOV / 2));

function canvas(fill) {
  const c = document.createElement('canvas');
  c.width = TEX_W;
  c.height = TEX_H;
  const g = c.getContext('2d');
  g.fillStyle = fill;
  g.fillRect(0, 0, TEX_W, TEX_H);
  return [c, g];
}

function leatherTextures() {
  const [color, c] = canvas('#8f0f19');
  const [bump, b] = canvas('#808080');
  const [rough, r] = canvas('#5c5c5c');

  // One side polished, one side worn, the way a fielding team keeps it.
  r.fillStyle = '#a8a8a8';
  r.fillRect(0, TEX_H / 2, TEX_W, TEX_H / 2);

  for (let i = 0; i < 900; i++) {
    const x = Math.random() * TEX_W;
    const y = Math.random() * TEX_H;
    const s = 20 + Math.random() * 90;
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, Math.random() > 0.5 ? 'rgba(190,30,42,0.10)' : 'rgba(60,2,8,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 26000; i++) {
    const v = 95 + Math.random() * 66;
    b.fillStyle = `rgb(${v},${v},${v})`;
    b.fillRect(Math.random() * TEX_W, Math.random() * TEX_H, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  // Scuffs on the worn side
  c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * TEX_W;
    const y = TEX_H * (0.6 + Math.random() * 0.32);
    c.strokeStyle = `rgba(214,150,130,${0.06 + Math.random() * 0.16})`;
    c.lineWidth = 1 + Math.random() * 3;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 10 + Math.random() * 50, y + (Math.random() - 0.5) * 26);
    c.stroke();
  }
  // Quarter seams: the hidden join in each half
  for (const [x, y0, y1] of [[TEX_W * 0.25, 0, 0.44], [TEX_W * 0.75, 0, 0.44], [TEX_W * 0.02, 0.56, 1], [TEX_W * 0.52, 0.56, 1]]) {
    c.fillStyle = 'rgba(50,0,5,0.5)';
    c.fillRect(x, y0 * TEX_H, 3, (y1 - y0) * TEX_H);
    b.fillStyle = '#303030';
    b.fillRect(x, y0 * TEX_H, 4, (y1 - y0) * TEX_H);
  }
  // Main join
  c.fillStyle = 'rgba(40,0,4,0.85)';
  c.fillRect(0, TEX_H / 2 - 3, TEX_W, 6);
  b.fillStyle = '#000';
  b.fillRect(0, TEX_H / 2 - 4, TEX_W, 8);

  // Gold maker's stamp
  c.textAlign = 'center';
  c.fillStyle = '#e2b45c';
  for (const x of [TEX_W * 0.5, 0, TEX_W]) {
    c.save();
    c.translate(x, TEX_H * 0.32);
    c.scale(1.2, 1);
    c.font = '700 74px "Bebas Neue", Impact, sans-serif';
    c.fillText('CRICSCRIPT', 0, 0);
    c.font = '700 30px "Bebas Neue", Impact, sans-serif';
    c.fillText('EVERY BALL HAS A STORY', 0, 42);
    c.restore();
  }

  const map = new CanvasTexture(color);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return { map, bumpMap: new CanvasTexture(bump), roughnessMap: new CanvasTexture(rough) };
}

function buildBall() {
  const ball = new Group();
  const geometry = new SphereGeometry(1, 128, 160);
  const pos = geometry.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const band = MathUtils.smoothstep(0.2 - Math.abs(v.y), 0, 0.06);
    v.multiplyScalar(1 + band * 0.014);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const textures = leatherTextures();
  const leather = new MeshPhysicalMaterial({
    ...textures, bumpScale: 1.1, roughness: 1, clearcoat: 0.5, clearcoatRoughness: 0.28, envMapIntensity: 0.4,
  });
  ball.add(new Mesh(geometry, leather));

  const stitch = new CapsuleGeometry(0.0105, 0.04, 4, 8);
  const thread = new MeshStandardMaterial({ color: '#efe6d2', roughness: 0.75, envMapIntensity: 0.6 });
  const stitches = new InstancedMesh(stitch, thread, SEAM_ROWS.length * STITCHES_PER_ROW);
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const dir = new Vector3();
  let n = 0;
  SEAM_ROWS.forEach((lat, row) => {
    for (let i = 0; i < STITCHES_PER_ROW; i++) {
      const a = ((i + (row % 2) * 0.5) / STITCHES_PER_ROW) * Math.PI * 2;
      const cr = Math.cos(lat) * 1.016;
      const p = new Vector3(Math.cos(a) * cr, Math.sin(lat) * 1.016, Math.sin(a) * cr);
      dir.set(-Math.sin(a), lat > 0 ? 0.45 : -0.45, Math.cos(a)).normalize();
      q.setFromUnitVectors(up, dir);
      m.compose(p, q, new Vector3(1, 1, 1));
      stitches.setMatrixAt(n++, m);
    }
  });
  ball.add(stitches);

  const dispose = () => {
    [geometry, stitch, leather, thread, ...Object.values(textures)].forEach((x) => x.dispose());
    stitches.dispose();
  };
  return { ball, dispose };
}

/** How each delivery turns in the air: spin axis (world), revs, and sideways drift off the straight. */
const DELIVERY_MOTION = {
  seam: { axis: [-1, 0, 0], speed: 15, tilt: 0.12, drift: (s) => Math.max(0, s - 0.62) * 1.6 },
  swing: { axis: [-1, 0.25, 0], speed: 12, tilt: 0.45, drift: (s) => Math.sin(s * Math.PI) * -2.6 * s },
  spin: { axis: [0.35, 0.45, -1], speed: 17, tilt: 1.1, drift: (s) => (s < 0.62 ? s * -1.7 : -1.054 + (s - 0.62) * 5.5) },
};
const BOWL_SECONDS = 1.7;

/**
 * Mounts the ball in `host`.
 * `getLayout(width, height)` returns the resting centre and radius in CSS pixels.
 */
export function mountCricketBall(host, { getLayout, reducedMotion }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
  camera.position.z = CAMERA_Z;

  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  pmrem.dispose();
  room.dispose();

  const key = new DirectionalLight('#fff3df', 2.3);
  key.position.set(4, 6, 6);
  const rim = new DirectionalLight('#9cc4ff', 1.5);
  rim.position.set(-6, 2, -3);
  const torch = new PointLight('#fff1dc', 6, 0, 2);
  torch.position.set(0, 1, 4);
  scene.add(new AmbientLight('#ffffff', 0.12), key, rim, torch);

  const { ball, dispose: disposeBall } = buildBall();
  const restTilt = new Quaternion()
    .setFromAxisAngle(new Vector3(0, 0, 1), 1.12)
    .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.5));
  ball.quaternion.copy(restTilt);
  scene.add(ball);

  const seamNormal = new Vector3();
  const spin = new Vector3();
  const idle = new Vector3();
  const axis = new Vector3();
  const dq = new Quaternion();
  const torchTarget = new Vector3(0, 1, 4);

  let size = { w: 1, h: 1 };
  let rest = { x: 0, y: 0, r: 1 };
  let scroll = 0;
  let dragging = false;
  let bowl = null;
  let raf = 0;
  let last = null;
  let visible = true;
  let dirty = true;

  const layout = () => {
    size = { w: host.clientWidth || 1, h: host.clientHeight || 1 };
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    const unit = WORLD_H / size.h;
    const l = getLayout(size.w, size.h);
    rest = { x: (l.cx - size.w / 2) * unit, y: (size.h / 2 - l.cy) * unit, r: l.r * unit };
    dirty = true;
  };

  const place = () => {
    const x = rest.x - scroll * rest.r * 1.1;
    const y = rest.y - scroll * rest.r * 0.5;
    const s = rest.r * (1 + scroll * 0.35);
    ball.scale.setScalar(s);
    if (!bowl) {
      ball.position.set(x, y, 0);
      return;
    }
    const t = bowl.t;
    if (t < 0.24) {
      // Back to the bowler's hand
      const k = 1 - (1 - t / 0.24) ** 3;
      ball.position.set(x * (1 - k), y + k * (1.6 - y), -46 * k);
    } else {
      const f = (t - 0.24) / 0.76;
      const s2 = f ** 1.5;
      const pitch = 0.62;
      const height = s2 < pitch ? 1.6 - 4.6 * (s2 / pitch) ** 2 : -3 + (y + 3) * Math.sin(((s2 - pitch) / (1 - pitch)) * (Math.PI / 2));
      ball.position.set(x * s2 + bowl.motion.drift(s2) * (1 - s2) * 2.4, height, -46 * (1 - s2));
    }
  };

  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const dt = last === null ? 0.016 : Math.min((now - last) / 1000, 0.05);
    last = now;

    if (bowl) {
      bowl.t += dt / BOWL_SECONDS;
      if (bowl.t >= 1) {
        spin.multiplyScalar(0.35);
        bowl = null;
      }
    }
    if (!dragging && !bowl) {
      // Settle back into a slow turn around the seam
      seamNormal.set(0, 1, 0).applyQuaternion(ball.quaternion);
      idle.copy(seamNormal).multiplyScalar(reducedMotion ? 0 : 0.28);
      spin.lerp(idle, 1 - Math.exp(-dt * (reducedMotion ? 12 : 1.5)));
    }
    const speed = spin.length();
    if (speed > 0.002 && !dragging) {
      ball.quaternion.premultiply(dq.setFromAxisAngle(axis.copy(spin).divideScalar(speed), speed * dt));
      dirty = true;
    }
    if (torch.position.distanceToSquared(torchTarget) > 0.0004) {
      torch.position.lerp(torchTarget, 1 - Math.exp(-dt * 7));
      dirty = true;
    }
    if (dirty || bowl) {
      place();
      renderer.render(scene, camera);
      dirty = false;
    }
  };

  const setRunning = () => {
    cancelAnimationFrame(raf);
    last = null;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    setRunning();
  });
  io.observe(host);
  const ro = new ResizeObserver(() => {
    layout();
    // Resizing clears the canvas; repaint now so it never flashes empty.
    place();
    renderer.render(scene, camera);
  });
  ro.observe(host);
  document.addEventListener('visibilitychange', setRunning);
  layout();
  setRunning();

  return {
    /** Rotate directly while dragging; the last movement becomes the flick. */
    drag(dx, dy, dt) {
      dragging = true;
      const k = 1 / Math.max(rest.r / (WORLD_H / size.h), 1);
      axis.set(dy * k, dx * k, 0);
      const angle = axis.length();
      if (angle > 0) {
        ball.quaternion.premultiply(dq.setFromAxisAngle(axis.clone().normalize(), angle));
        spin.set(dy * k, dx * k, 0).divideScalar(Math.max(dt, 0.008)).clampLength(0, 22);
        dirty = true;
      }
    },
    release(idleMs) {
      dragging = false;
      if (idleMs > 80) spin.set(0, 0, 0);
    },
    bowl(name) {
      const motion = DELIVERY_MOTION[name];
      if (!motion || reducedMotion) return;
      ball.quaternion
        .setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2 - motion.tilt)
        .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -motion.tilt * 0.6));
      spin.set(...motion.axis).normalize().multiplyScalar(motion.speed);
      bowl = { t: 0, motion };
    },
    /** Pointer position inside the host, in pixels: the light follows it. */
    light(px, py) {
      const unit = WORLD_H / size.h;
      torchTarget.set((px - size.w / 2) * unit, (size.h / 2 - py) * unit, 3.4);
    },
    setScroll(p) {
      if (reducedMotion) return;
      const delta = p - scroll;
      scroll = p;
      ball.quaternion.premultiply(dq.setFromAxisAngle(axis.set(0, 0, 1), delta * 3.2));
      dirty = true;
    },
    destroy() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', setRunning);
      disposeBall();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
