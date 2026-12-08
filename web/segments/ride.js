// motion-sheet: inline
// motion: move.arrive, move.drift, move.pop, move.arc, move.decay, cam.orbit-crane, cam.punch, trans.flash, time.cue
/* motion sheet · ride (3D 工程师兼剪辑) · curve family: style-grammar §6b, hype row · beat: 129.82 BPM, 13.865 f / beat, bar = 55.46 f, beat 0 = f0
| moment | element | frames (start / length) | id | ease | stagger / settle | departure and reason |
|---|---|---|---|---|---|---|
| open push | camera S1 | 0 / 28 | move.arrive, cam.orbit-crane | T3.EZ.snap | then orbits −34° → +30° over f28–221 on T3.EZ.sine (move.drift) | opens already moving: the first kick lands at the end of a dolly |
| kick dip | bike body + rider | every beat / 8 | move.decay | T3.EZ.expoOut | drops 3.5 cm on the kick, recovers in 8 f | the hit is the drop, not the rise: a beat reads as weight |
| pump | rider body (bottom-pivoted) | kick / 3, off-beat / 4 | move.pop | T3.EZ.expoOut down, T3.EZ.back up | slams flat (sy 0.6) on the kick, pops tall (sy 1.08) on the off-beat, holds each | the client's reference: a plush that sinks and springs on the beat; Live2D physics adds the jelly |
| jumps | rider body | 7 jumps, take off on an off-beat, land on a kick | move.arc | power2.out / power2.in (a parabola) | stretches rising, lands into the kick's slam | "有时候甚至跳起来"; the S3 leap lands on the S4 cut, the last one is still airborne at the end |
| off-beat tilt | rider head (ParamAngleZ), handlebar | every off-beat / 6 | move.arrive | T3.EZ.snap | alternates L/R per beat | — |
| coast | rider looks around | 55 / 55 | move.drift | T3.EZ.sine | AngleX −22 → +22 | bar 1 is the quiet bar of the cue (inst energy 0.34) |
| cut S2 | camera medium close | 222 / 10 | cam.punch | T3.EZ.p4out | tongue out from f222 | hard cut on the bar-4 downbeat |
| cut S3 | camera wide tracking | 333 / 111 | cam.orbit-crane | T3.EZ.sine | speed up props ×1.7, sweat drop on | hard cut on the bar-6 downbeat |
| cut S4 | camera low hero | 444 / 138 | move.arrive, cam.punch | T3.EZ.snap | hops on beats 36–40 grow; wheelie on beat 40 (f555) | hard cut on the bar-8 downbeat |
| end | cream veil | 566 / 16 | trans.flash | T3.EZ.p3in | flat veil from f580 | the film ends on the wheelie's apex |
| air | trees, posts, clouds, road dashes | 0 / 582 | move.drift | linear travel (speed) | never stops: world scrolls ≥ 5 m/s | the bike never stops, the world never parks |
Probes: ride.cam.open, ride.kick, ride.squash, ride.tilt, ride.coast, ride.punch2, ride.hop, ride.end
*/
/* ride.js — 「达里奥」坐在自行车上，车自己骑，跟着 BGM 跳。
 * Three.js r187 builds the bike & world from primitives; the Live2D model is drawn by pixi-live2d-display into an
 * offscreen WebGL canvas and used as a CanvasTexture on a camera-facing plane on the seat.
 * Purity: every Live2D parameter is a function of the frame; Cubism physics is replayed from frame 0 with a fixed
 * 1/30 s step whenever the requested frame is not the next one, so scrubbing and sequential render give the same frame.
 */
(function () {
  'use strict';
  const FPS = 30, BEAT = 60 / 129.82 * FPS, BAR = BEAT * 4;
  const S2 = 222, S3 = 333, S4 = 444, END = 582;
  const EZ = (f, f0, d, n) => T3.EZ.at(f, f0, d, n);
  const L2 = PIXI.live2d;
  const LW = 1400;                                   // Live2D offscreen canvas (square)

  // ---------------- deterministic RNG for set dressing (init only)
  let seed = 20261207;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  // ---------------- beat helpers (pure)
  const beatIdx = (f) => Math.floor(f / BEAT + 1e-6);
  const beatF = (b) => b * BEAT;
  const sinceBeat = (f) => f - beatF(beatIdx(f));

  // kick dip: snaps down on the beat, recovers (move.decay)
  const kick = (f) => { const p = sinceBeat(f); return { y: -1 + EZ(p, 0, 8, 'expoOut') }; };
  // squash: elastic recovery (move.pop)
  const squash = (f) => { const p = sinceBeat(f); const k = EZ(p, 0, 12, 'elastic'); return { s: 1 - 0.08 * (1 - k) }; };
  // off-beat head tilt alternating (move.arrive)
  const tilt = (f) => {
    const b = beatIdx(f - BEAT / 2), p = f - (beatF(b) + BEAT / 2);
    const side = (b % 2 === 0) ? 1 : -1, prev = -side;
    const k = EZ(p, 0, 6, 'snap');
    return { r: prev + (side - prev) * k };
  };
  // bar 1 coast look-around (move.drift)
  const coast = (f) => ({ x: f < BAR ? -1 : f > 2 * BAR ? 1 : -1 + 2 * EZ(f, BAR, BAR, 'sine') });
  // S2 punch-in (cam.punch)
  const punch2 = (f) => ({ s: 1.14 - 0.14 * EZ(f, S2, 10, 'p4out') });
  // finale hops (beats 36..40), last one is the wheelie
  const HOP_B = [36, 37, 38, 39];
  const hop = (f) => {
    let y = 0;
    for (let i = 0; i < HOP_B.length; i++) {
      const f0 = beatF(HOP_B[i]), up = EZ(f, f0, 5, 'expoOut'), dn = EZ(f, f0 + 5, BEAT - 6, 'p3in');
      y += (0.10 + 0.05 * i) * (up - dn);
    }
    return { y };
  };
  // ---- rider pump (after the client's reference): slams flat on every kick, pops tall on the off-beat, holds each
  //      pose; transitions take 3–4 f. s = 0 tall … 1 flat. Quiet bar 1 pumps at 45 %.
  const pump = (f) => {
    const p = sinceBeat(f);
    const s = EZ(p, 0, 3, 'expoOut') - EZ(p, BEAT / 2, 4, 'back');
    const amt = (f >= BAR && f < 2 * BAR) ? 0.45 : 1;
    return { s: s * amt };
  };
  // ---- jumps: take off on the off-beat pop, land on a kick (the landing is that kick's slam). [takeoff beat, land beat, height m]
  const JUMPS = [[5.5, 7, 0.45], [12.5, 15, 0.75], [19.5, 21, 0.35], [25.5, 27, 0.42], [29.5, 32, 0.9], [34.5, 36, 0.4], [39.5, 42.5, 1.05]];
  const jump = (f) => {
    for (const [b0, b1, h] of JUMPS) {
      const f0 = beatF(b0), f1 = beatF(b1), half = (f1 - f0) / 2;
      if (f >= f0 && f < f1) {
        const y = h * (EZ(f, f0, half, 'power2.out') - EZ(f, f0 + half, half, 'power2.in'));   // power2 = a true parabola
        return { y, air: 1, rising: f < f0 + half ? 1 : 0, k: (f - f0) / (f1 - f0) };
      }
    }
    return { y: 0, air: 0, rising: 0, k: 0 };
  };
  // body scale from pump + jump: flat = sy 0.6 / sx 1.24, tall = sy 1.08 / sx 0.95; in the air it stretches
  const body = (f) => {
    const j = jump(f);
    let sy;
    if (j.air) sy = j.rising ? 1.16 - 0.08 * EZ(j.k, 0.3, 0.2, 'sine') : 1.04 + 0.08 * EZ(j.k, 0.75, 0.25, 'p3in');
    else sy = 1.08 - 0.48 * pump(f).s;
    return { sy, sx: 1 + (1 - sy) * 0.6, y: j.y };
  };
  const WHEELIE = beatF(40);
  const wheelie = (f) => ({ r: 24 * EZ(f, WHEELIE - 2, 9, 'back'), y: 0.16 * EZ(f, WHEELIE - 2, 9, 'expoOut') });
  const endVeil = (f) => ({ o: EZ(f, 566, 14, 'p3in') });
  // S1 opening push (move.arrive) — distance multiplier
  const camOpen = (f) => ({ s: 1.7 - 0.7 * EZ(f, -6, 34, 'snap') });

  T3.motionProbe('ride.cam.open', 0, 60, camOpen, { kind: 'camera', seg: 'ride' });
  T3.motionProbe('ride.kick', 0, 56, kick, { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.squash', 0, 56, squash, { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.pump', 0, 56, (f) => ({ s: body(f).sy }), { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.jump', 160, 230, (f) => ({ y: -200 * body(f).y, s: body(f).sy }), { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.tilt', 0, 56, tilt, { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.coast', 40, 125, coast, { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.punch2', S2 - 4, S2 + 30, punch2, { kind: 'camera', seg: 'ride' });
  T3.motionProbe('ride.hop', 490, 582, (f) => ({ y: hop(f).y + wheelie(f).y, r: wheelie(f).r }), { kind: 'other', seg: 'ride' });
  T3.motionProbe('ride.end', 550, 582, endVeil, { kind: 'transition', seg: 'ride' });

  // ---------------- speed & distance (pure, piecewise linear speed → closed-form distance)
  const V0 = 5.2, V3 = 9.0;
  function dist(f) {
    const t = f / FPS, ta = S3 / FPS, tb = (S3 + 24) / FPS, tc = S4 / FPS, td = (S4 + 30) / FPS;
    // speed: V0, ramps to V3 over S3..S3+24, back to V0*1.25 over S4..S4+30
    const V4 = V0 * 1.25;
    const seg = (t0, t1, v0, v1, tt) => { const u = Math.min(Math.max(tt, t0), t1) - t0; const L = t1 - t0; return v0 * u + (v1 - v0) * u * u / (2 * L); };
    let d = V0 * Math.min(t, ta);
    if (t > ta) d += seg(ta, tb, V0, V3, t);
    if (t > tb) d += V3 * (Math.min(t, tc) - tb);
    if (t > tc) d += seg(tc, td, V3, V4, t);
    if (t > td) d += V4 * (t - td);
    return d;
  }

  // ---------------- Live2D loading (held until ready)
  let l2 = null;
  function xhrJSON(url) {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'text';
      x.onload = () => { try { res(JSON.parse(x.responseText)); } catch (e) { rej(e); } };
      x.onerror = () => rej(new Error('xhr ' + url)); x.send();
    });
  }
  T3.hold((async () => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = LW;
    const renderer = new PIXI.Renderer({ view: canvas, width: LW, height: LW, backgroundAlpha: 0, antialias: true, preserveDrawingBuffer: true });
    const physJson = await xhrJSON('assets/model/model.physics3.json');
    const model = await L2.Live2DModel.from('assets/model/model.model3.json', { autoInteract: false, autoUpdate: false });
    const stage = new PIXI.Container(); stage.addChild(model);
    const im = model.internalModel;
    const s = (LW * 0.96) / Math.max(im.originalWidth, im.originalHeight);
    model.scale.set(s);
    model.x = (LW - im.originalWidth * s) / 2; model.y = (LW - im.originalHeight * s) / 2;
    l2 = { canvas, renderer, model, stage, core: im.coreModel, physJson, phys: null, simF: -1 };
    // find the character's alpha bounds once (default pose)
    renderer.render(stage);
    const gl = renderer.gl, px = new Uint8Array(LW * LW * 4);
    gl.readPixels(0, 0, LW, LW, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let minY = LW, maxY = 0, minX = LW, maxX = 0;
    for (let y = 0; y < LW; y += 2) for (let x = 0; x < LW; x += 2) if (px[(y * LW + x) * 4 + 3] > 40) { if (y < minY) minY = y; if (y > maxY) maxY = y; if (x < minX) minX = x; if (x > maxX) maxX = x; }
    // readPixels rows are bottom-up: y=0 is the canvas bottom
    l2.bounds = { bottom: minY / LW, top: maxY / LW, left: minX / LW, right: maxX / LW };
  })());

  // ---------------- Live2D parameters as a function of the frame
  const vocal = (f) => { const a = window.AUDIO_ENV && window.AUDIO_ENV.vocal; if (!a) return 0; const i = Math.max(0, Math.min(a.length - 1, Math.round(f))); return a[i]; };
  function camYawRel(f) { return shotCam(f).yawDeg; }   // degrees, camera azimuth relative to bike heading
  function physInputs(f) {
    const k = kick(f).y, tl = tilt(f).r, rel = camYawRel(f);
    const bd = body(f);
    let ax = -rel * 0.6, ay = 4 * k + 16 * (bd.sy - 0.84), az = 7 * tl;
    if (f < S2) ax += 20 * coast(f).x * EZ(f, BAR - 8, 16, 'sine') * (1 - EZ(f, 2 * BAR, 16, 'sine'));
    if (f >= S4) { ay += 10 * hop(f).y / 0.25; az += wheelie(f).r * 0.4; }
    const br = 0.5 + 0.5 * Math.sin(f / FPS * 2 * Math.PI / (BEAT * 2 / FPS));
    return { ParamAngleX: ax, ParamAngleY: ay, ParamAngleZ: az, ParamBreath: br };
  }
  function setParams(core, o) { for (const id in o) core.setParameterValueById(id, o[id]); }
  function blink(f) {   // blinks at fixed frames, 4 f each
    const B = [40, 150, 205, 300, 372, 430, 497, 548];
    for (const b of B) { const p = f - b; if (p >= 0 && p < 5) return [1, 0.4, 0, 0.4, 1][p]; }
    return 1;
  }
  function live2dAt(f) {
    const { core } = l2;
    f = Math.round(f);
    if (!l2.phys || f < l2.simF || l2.simF < 0) { l2.phys = L2.CubismPhysics.create(l2.physJson); l2.simF = -1; }
    for (let g = l2.simF + 1; g <= f; g++) { setParams(core, physInputs(g)); l2.phys.evaluate(core, 1 / FPS); }
    l2.simF = f;
    setParams(core, physInputs(f));
    const v = vocal(f), eo = blink(f);
    const tongue = (f >= S2 && f < S3) ? 1 : (f >= WHEELIE - 2 ? EZ(f, WHEELIE - 2, 4, 'snap') : 0);
    const sweat = (f >= S3 && f < S4) ? 1 : 0;
    const flat = Math.max(0, Math.min(1, (1.08 - body(f).sy) / 0.48));        // 1 when slammed flat
    const happy = Math.max(f >= S4 ? 0.6 : 0.2, 0.9 * flat);                  // squints when squashed
    setParams(core, {
      ParamEyeLOpen: eo, ParamEyeROpen: eo, ParamEyeLSmile: happy, ParamEyeRSmile: happy,
      ParamEyeBallX: Math.max(-1, Math.min(1, camYawRel(f) / 40)), ParamEyeBallY: 0.1,
      ParamMouthOpenY: tongue ? 0.9 : Math.min(1, v * 1.15), ParamMouthForm: 0.6,
      ParamBrowLY: sweat ? -0.4 : 0.3, ParamBrowRY: sweat ? -0.4 : 0.3,
      Param10: tongue, Param9: sweat,
    });
    core.update();
    l2.renderer.render(l2.stage);
  }

  // ---------------- camera per shot (pure). Bike at origin heading +Z.
  function shotCam(f) {
    let yaw, pitch, distM, ty, fov = 34, roll = 0;
    if (f < S2) {                                       // S1: low front 3/4, opening push, slow orbit
      yaw = -34 + 64 * EZ(f, 28, S2 - 28, 'sine'); pitch = 7; distM = 4.4 * camOpen(f).s; ty = 1.05;
    } else if (f < S3) {                                // S2: medium close, near front, punch
      yaw = 16 - 12 * EZ(f, S2, S3 - S2, 'sine'); pitch = 5; distM = 2.9 * punch2(f).s; ty = 1.42; fov = 32; roll = -3;
    } else if (f < S4) {                                // S3: wide, high, side-front tracking
      yaw = 62 - 16 * EZ(f, S3, S4 - S3, 'sine'); pitch = 17; distM = 6.6 - 0.8 * EZ(f, S3, S4 - S3, 'sine'); ty = 0.9; fov = 38;
    } else {                                            // S4: low hero front, pushes in to the wheelie
      yaw = -40 + 10 * EZ(f, S4, END - S4, 'sine'); pitch = 1; distM = (4.2 - 1.1 * EZ(f, S4, 110, 'sine')) * (1.12 - 0.12 * EZ(f, S4, 14, 'snap')); ty = 1.0; fov = 36;
    }
    const jy = jump(f).y;                               // follow the rider up on a jump, and pull back so it stays in frame
    ty += 0.62 * jy; distM += 1.0 * jy;
    return { yawDeg: yaw, pitch, distM, ty, fov, roll };
  }

  // ---------------- three.js world
  let R, scene, cam, bike, wheels = [], crank, bars, riderPlane, riderTex, riderShadow, groups = {}, veil, sky;
  const C = {
    skyTop: 0x6fc3f0, skyLow: 0xfff0d2, grass: 0x8fcf6c, grass2: 0x76bd5d, road: 0x646a86, line: 0xfff3d4,
    frame: 0x1fae9f, cream: 0xfff3df, tire: 0x2a2730, chrome: 0xd8dde6, seat: 0x5a3b33,
    tree: [0x3f9f69, 0x57b879, 0x2f8a5c], trunk: 0x8a5a3c, cloud: 0xffffff, post: 0xfff6e6, hill: [0x9ad48a, 0x7fc77a, 0xb6dd8f],
  };

  function toonGrad() {
    const d = new Uint8Array([90, 175, 255]);
    const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
  }
  let GRAD;
  const toon = (c, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap: GRAD }, o));

  function tube(a, b, r, mat) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 14), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    m.castShadow = true; return m;
  }

  function buildWheel(mat) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.038, 12, 48), toon(C.tire)); tire.rotation.y = Math.PI / 2; tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.014, 8, 48), toon(C.chrome)); rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 16), toon(C.chrome)); hub.rotation.z = Math.PI / 2;
    g.add(tire, rim, hub);
    const spin = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2;
      const s = tube([0, 0, 0], [0, Math.sin(a) * 0.3, Math.cos(a) * 0.3], 0.004, toon(C.chrome)); s.castShadow = false; spin.add(s);
    }
    // a coloured hub-cap disc so the spin reads
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24, 1), toon(0xff7a3d)); cap.rotation.z = Math.PI / 2; spin.add(cap);
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.024, 12), toon(C.cream)); dot.rotation.z = Math.PI / 2; dot.position.set(0, 0.06, 0); spin.add(dot);
    g.add(spin); g.userData.spin = spin;
    return g;
  }

  function buildBike() {
    const b = new THREE.Group(), fm = toon(C.frame), cr = toon(C.chrome);
    const R_ = [0, 0.34, -0.53], F_ = [0, 0.34, 0.53], BB = [0, 0.30, -0.04], ST = [0, 0.80, -0.22], HT = [0, 0.84, 0.39], HB = [0, 0.62, 0.45];
    b.add(tube(BB, ST, 0.026, fm), tube(BB, HB, 0.03, fm), tube([0, 0.74, -0.2], HT, 0.024, fm), tube(HB, HT, 0.034, fm));
    for (const x of [-0.06, 0.06]) {
      b.add(tube([x, BB[1], BB[2]], [x, R_[1], R_[2]], 0.016, fm), tube([x, 0.74, -0.2], [x, R_[1], R_[2]], 0.015, fm));
    }
    // fender arcs
    for (const [z, sgn] of [[R_[2], 1], [F_[2], -1]]) {
      const fe = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.03, 8, 30, Math.PI * 0.62), toon(C.cream));
      fe.rotation.y = Math.PI / 2; fe.position.set(0, 0.34, z); fe.rotation.x = sgn > 0 ? Math.PI * 0.30 : Math.PI * 0.08; fe.scale.set(1, 1, 1.6); fe.castShadow = true; b.add(fe);
    }
    // seat
    const seat = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), toon(C.seat)); seat.scale.set(0.9, 0.35, 1.2); seat.position.set(0, 0.86, -0.25); seat.castShadow = true; seat.visible = false; b.add(seat);
    b.add(tube(ST, [0, 0.86, -0.25], 0.017, cr));
    // steering assembly (rotates on the handlebar wiggle)
    bars = new THREE.Group(); bars.position.set(0, 0.62, 0.45);
    const local = (p) => [p[0], p[1] - 0.62, p[2] - 0.45];
    for (const x of [-0.06, 0.06]) bars.add(tube(local([x, 0.64, 0.45]), local([x, F_[1], F_[2]]), 0.016, fm));
    bars.add(tube(local(HT), local([0, 1.0, 0.36]), 0.02, cr));
    const hb = new THREE.Group();
    hb.add(tube(local([-0.34, 1.07, 0.30]), local([-0.12, 1.0, 0.36]), 0.016, cr), tube(local([-0.12, 1.0, 0.36]), local([0.12, 1.0, 0.36]), 0.016, cr), tube(local([0.12, 1.0, 0.36]), local([0.34, 1.07, 0.30]), 0.016, cr));
    for (const x of [-0.34, 0.34]) { const gr = tube(local([x * 0.86, 1.06, 0.31]), local([x * 1.12, 1.08, 0.29]), 0.026, toon(0xff7a3d)); hb.add(gr); }
    // basket
    const bk = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.17, 0.2), toon(0xe9b46a)); bk.position.set(...local([0, 0.70, 0.66])); bk.castShadow = true; hb.add(bk);
    const bkIn = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.2), toon(0xb27c3e)); bkIn.position.set(...local([0, 0.79, 0.66])); bkIn.scale.set(0.85, 1, 0.85); hb.add(bkIn);
    // lamp
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 10), toon(0xfff0a0, { emissive: 0x554400 })); lamp.position.set(...local([0, 0.93, 0.50])); hb.add(lamp);
    // bell
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), cr); bell.position.set(...local([0.2, 1.04, 0.35])); hb.add(bell);
    bars.add(hb);
    const fw = buildWheel(); fw.position.set(...local(F_)); bars.add(fw); wheels.push(fw);
    b.add(bars);
    const rw = buildWheel(); rw.position.set(...R_); b.add(rw); wheels.push(rw);
    // crank + pedals
    crank = new THREE.Group(); crank.position.set(...BB);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 24), cr); ring.rotation.z = Math.PI / 2; ring.position.x = 0.07; crank.add(ring);
    for (const s of [1, -1]) {
      const arm = new THREE.Group(); arm.rotation.x = s > 0 ? 0 : Math.PI;
      arm.add(tube([0.09 * s, 0, 0], [0.09 * s, -0.16, 0], 0.012, cr));
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.06), toon(C.tire)); ped.position.set(0.14 * s, -0.16, 0); arm.add(ped);
      crank.add(arm);
    }
    b.add(crank);
    // chain (two lines)
    b.add(tube([0.07, 0.40, -0.04], [0.07, 0.38, -0.53], 0.006, toon(0x555566)), tube([0.07, 0.20, -0.04], [0.07, 0.30, -0.53], 0.006, toon(0x555566)));
    return b;
  }

  function buildTree(x, z) {
    const g = new THREE.Group(), h = 1.2 + rnd() * 1.4, col = C.tree[Math.floor(rnd() * 3)];
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, h * 0.5, 8), toon(C.trunk)); tr.position.y = h * 0.25; tr.castShadow = true; g.add(tr);
    if (rnd() < 0.5) {
      for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.75 - i * 0.18, 0.9, 10), toon(col)); c.position.y = h * 0.45 + i * 0.45; c.castShadow = true; g.add(c); }
    } else {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75 + rnd() * 0.3, 1), toon(col, { flatShading: true })); s.position.y = h * 0.5 + 0.55; s.castShadow = true; g.add(s);
    }
    g.position.set(x, 0, z); g.rotation.y = rnd() * 6.28; const sc = 0.9 + rnd() * 0.6; g.scale.setScalar(sc);
    return g;
  }

  const WRAP = 90, ZBACK = -70;     // props live in z ∈ [ZBACK, ZBACK+WRAP)
  function scroller(name, items, speedMul) { groups[name] = { items, speedMul }; items.forEach((m) => { m.userData.z0 = m.position.z; scene.add(m); }); }

  function init(layer) {
    GRAD = toonGrad();
    R = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    R.setPixelRatio(T3.RS); R.setSize(1920, 1080, false);
    R.domElement.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px';
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    layer.appendChild(R.domElement);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(C.skyLow, 26, 70);
    cam = new THREE.PerspectiveCamera(34, 1920 / 1080, 0.05, 200);

    // sky dome with vertical gradient
    const sg = new THREE.SphereGeometry(120, 32, 16), cols = [], top = new THREE.Color(C.skyTop), low = new THREE.Color(C.skyLow);
    for (let i = 0; i < sg.attributes.position.count; i++) { const y = sg.attributes.position.getY(i) / 120; const k = Math.min(1, Math.max(0, (y + 0.02) / 0.5)); const c = low.clone().lerp(top, Math.pow(k, 0.8)); cols.push(c.r, c.g, c.b); }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })); scene.add(sky);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(6, 40), new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false })); sun.position.set(-40, 34, -95); sun.lookAt(0, 0, 0); scene.add(sun);

    scene.add(new THREE.HemisphereLight(0xdff2ff, 0x7aa860, 1.35));
    const dl = new THREE.DirectionalLight(0xfff1d6, 2.2); dl.position.set(-5, 9, 6); dl.castShadow = true;
    dl.shadow.mapSize.set(2048, 2048); Object.assign(dl.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 30 }); dl.shadow.bias = -0.0008; dl.shadow.radius = 4;
    scene.add(dl, dl.target);

    // ground & road
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), toon(C.grass)); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 400), toon(C.road)); road.rotation.x = -Math.PI / 2; road.position.y = 0.005; road.receiveShadow = true; scene.add(road);
    for (const x of [-1.72, 1.72]) { const kerb = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 400), toon(C.cream)); kerb.rotation.x = -Math.PI / 2; kerb.position.set(x, 0.006, 0); kerb.receiveShadow = true; scene.add(kerb); }
    // dashes
    const dashes = [];
    for (let i = 0; i < 30; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.2), toon(C.line)); d.rotation.x = -Math.PI / 2; d.position.set(0, 0.008, ZBACK + i * 3); d.receiveShadow = true; dashes.push(d); }
    scroller('dash', dashes, 1);
    // grass stripes for speed read
    const stripes = [];
    for (let i = 0; i < 18; i++) for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.4), toon(C.grass2)); st.rotation.x = -Math.PI / 2; st.position.set(s * 6.6, 0.003, ZBACK + i * 5); st.receiveShadow = true; stripes.push(st); }
    scroller('stripe', stripes, 1);
    // fence posts
    const posts = [];
    for (let i = 0; i < 45; i++) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.55, 0.09), toon(C.post)); p.position.set(s * 2.35, 0.275, ZBACK + i * 2); p.castShadow = true; posts.push(p); }
    const rails = [];
    scroller('post', posts, 1);
    // trees
    const trees = [];
    for (let i = 0; i < 34; i++) { const s = rnd() < 0.5 ? -1 : 1; trees.push(buildTree(s * (3.6 + rnd() * 9), ZBACK + rnd() * WRAP)); }
    scroller('tree', trees, 1);
    // flowers (small dots)
    const flowers = [];
    const fcol = [0xff8fa3, 0xffe066, 0xffffff, 0xff9a52];
    for (let i = 0; i < 80; i++) { const s = rnd() < 0.5 ? -1 : 1; const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon(fcol[i % 4])); fl.position.set(s * (2.7 + rnd() * 6), 0.07, ZBACK + rnd() * WRAP); flowers.push(fl); }
    scroller('flower', flowers, 1);
    // far hills (slow) and clouds (slower)
    const hills = [];
    for (let i = 0; i < 10; i++) { const s = i % 2 ? -1 : 1; const h = new THREE.Mesh(new THREE.SphereGeometry(8 + rnd() * 8, 20, 12), toon(C.hill[i % 3])); h.scale.y = 0.45; h.position.set(s * (24 + rnd() * 14), -1, ZBACK + i * 9); hills.push(h); }
    scroller('hill', hills, 0.25);
    const clouds = [];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      for (let j = 0; j < 4; j++) { const p = new THREE.Mesh(new THREE.SphereGeometry(1.2 + rnd(), 14, 10), new THREE.MeshToonMaterial({ color: C.cloud, gradientMap: GRAD, fog: false })); p.position.set(j * 1.4 - 2, rnd() * 0.6, rnd() * 0.8); g.add(p); }
      g.position.set((rnd() - 0.5) * 60, 12 + rnd() * 8, ZBACK + i * 10); g.scale.set(1, 0.6, 1); clouds.push(g);
    }
    scroller('cloud', clouds, 0.08);

    // bike + rider
    bike = new THREE.Group(); scene.add(bike);
    const frameG = buildBike(); bike.add(frameG); bike.userData.frame = frameG;
    riderTex = new THREE.CanvasTexture(l2.canvas); riderTex.colorSpace = THREE.SRGBColorSpace; riderTex.premultiplyAlpha = true;
    riderTex.minFilter = THREE.LinearMipmapLinearFilter; riderTex.anisotropy = 4;
    const SZ = 1.36;
    const rm = new THREE.MeshBasicMaterial({ map: riderTex, transparent: true, premultipliedAlpha: true, depthWrite: true, alphaTest: 0.03, side: THREE.DoubleSide });
    riderPlane = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ), rm);
    riderPlane.castShadow = true;
    riderPlane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: riderTex, alphaTest: 0.5 });
    const bnd = l2.bounds;
    const pivot = new THREE.Group(); pivot.position.set(0, 0.84, -0.16);      // seat contact point
    // plane positioned so the character's bottom edge sits on the pivot (+ sink 8 cm into the seat)
    riderPlane.position.y = SZ * (0.5 - bnd.bottom) - 0.08;
    riderPlane.position.x = SZ * (0.5 - (bnd.left + bnd.right) / 2);
    const bodyG = new THREE.Group();                                         // origin = the character's bottom: squash/stretch & jumps
    bodyG.add(riderPlane); pivot.add(bodyG); frameG.add(pivot); bike.userData.pivot = pivot; bike.userData.body = bodyG;
    // contact shadow under the bike
    const sc = document.createElement('canvas'); sc.width = sc.height = 128; const sx = sc.getContext('2d');
    const gr = sx.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(30,40,60,0.55)'); gr.addColorStop(1, 'rgba(30,40,60,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
    riderShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    riderShadow.rotation.x = -Math.PI / 2; riderShadow.position.y = 0.012; scene.add(riderShadow);

    // speed lines (S3)
    const sl = [];
    const slm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, fog: false });
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 2.6 + rnd() * 2), slm); const a = rnd() * 6.28, r = 1.2 + rnd() * 2.2; m.position.set(Math.cos(a) * r, 1 + Math.sin(a) * r * 0.7, ZBACK + rnd() * WRAP); sl.push(m); }
    scroller('speed', sl, 2.4); groups.speed.mat = slm;

    veil = document.createElement('div');
    veil.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;background:#fff6e6;opacity:0;pointer-events:none';
    layer.appendChild(veil);
  }

  function render(t) {
    const f = t * FPS;
    const d = dist(f);
    // world scroll: props move toward -Z by distance travelled
    for (const name in groups) {
      const g = groups[name], off = d * g.speedMul;
      for (const m of g.items) { const z = ((m.userData.z0 - ZBACK - off) % WRAP + WRAP) % WRAP + ZBACK; m.position.z = z; }
      if (name === 'speed') { const on = f >= S3 && f < S4 ? 1 : 0; g.mat.opacity = 0.7 * on; g.items.forEach((m) => (m.visible = !!on)); }
    }
    // wheels & crank
    const ang = d / 0.335;
    wheels.forEach((w) => (w.userData.spin.rotation.x = ang));
    crank.rotation.x = ang * 0.45;
    // bike bounce on the kick, hops and wheelie
    const k = kick(f).y;                     // −1 → 0
    const hp = f >= S4 ? hop(f).y : 0, wh = wheelie(f);
    const frame = bike.userData.frame;
    const th = -THREE.MathUtils.degToRad(wh.r);            // wheelie pivots on the rear tyre contact (z = -0.53)
    frame.rotation.x = th;
    frame.position.y = 0.05 * k + hp + wh.y * 0.3 - 0.53 * Math.sin(th);
    frame.position.z = -0.53 + 0.53 * Math.cos(th);
    frame.rotation.z = THREE.MathUtils.degToRad(1.8 * tilt(f).r);           // lean on the off-beat
    bike.position.x = 0.12 * Math.sin(d * 0.35);                             // gentle weave
    bike.rotation.y = 0.05 * Math.cos(d * 0.35);
    bars.rotation.y = THREE.MathUtils.degToRad(5 * tilt(f).r);
    riderShadow.position.set(bike.position.x, 0.012, 0);
    riderShadow.scale.setScalar(1 - 0.5 * (hp + wh.y));

    // camera
    const c = shotCam(f);
    const yaw = THREE.MathUtils.degToRad(c.yawDeg), pit = THREE.MathUtils.degToRad(c.pitch);
    const target = new THREE.Vector3(bike.position.x * 0.6, c.ty, 0.05);
    cam.position.set(target.x + Math.sin(yaw) * Math.cos(pit) * c.distM, target.y + Math.sin(pit) * c.distM, target.z + Math.cos(yaw) * Math.cos(pit) * c.distM);
    cam.fov = c.fov; cam.updateProjectionMatrix();
    cam.up.set(Math.sin(THREE.MathUtils.degToRad(c.roll)), 1, 0).normalize();
    cam.lookAt(target);
    // tiny camera shake on bar downbeats in S2/S4 (fx-free: a 4 f decay)
    const bp = f - Math.floor(f / BAR + 1e-6) * BAR;
    if (f >= S2 && f < S3 || f >= S4) cam.position.y += 0.025 * (1 - EZ(bp, 0, 5, 'expoOut'));

    // rider: billboard yaw toward camera, squash
    const pivot = bike.userData.pivot;
    const camLocal = frame.worldToLocal(cam.position.clone());
    pivot.rotation.y = Math.atan2(camLocal.x, camLocal.z);
    const bd = body(f), bg = bike.userData.body;
    bg.scale.set(bd.sx, bd.sy, 1);
    bg.position.y = bd.y;
    // Live2D frame
    live2dAt(f);
    riderTex.needsUpdate = true;

    R.render(scene, cam);
    veil.style.opacity = endVeil(f).o.toFixed(3);
  }

  T3.register({ id: 'ride', start: 0, end: 19.4, z: 10, init, render: (t) => render(t) });
})();
