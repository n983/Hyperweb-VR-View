/* ============================================================
 * Hyperweb VR View — custom enhancement for Hyperweb (iOS Safari)
 * Gives any website a VR-style view:
 *   - Immersive: live page becomes a floating screen in a virtual
 *     room; look around with the gyroscope (or drag).
 *   - Stereo: side-by-side view for Cardboard-style headsets.
 * Public API: __hwVR.enterImmersive(), __hwVR.enterStereo(), __hwVR.exit()
 * ============================================================ */
(function () {
  "use strict";
  if (window.__hwVR) return;

  const Z = 2147483640;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const API = (window.__hwVR = { mode: null, gyro: false });

  /* ---------------- Styles ---------------- */
  const css = `
html.hwvr-immersive { height:100%; perspective:1400px; }
html.hwvr-immersive body {
  transform-origin:50% 40%;
  box-shadow:0 0 160px rgba(64,156,255,.4);
  border-radius:20px;
}
#hwvr-room { position:fixed; inset:0; z-index:0; pointer-events:none; display:none;
  background:radial-gradient(ellipse at 50% 130%, #16283f 0%, #05070c 70%); }
html.hwvr-immersive #hwvr-room { display:block; }
#hwvr-room::after { content:""; position:absolute; left:-100%; right:-100%; bottom:-45%; height:85%;
  background-image:linear-gradient(rgba(96,180,255,.25) 1px, transparent 1px),
                   linear-gradient(90deg, rgba(96,180,255,.25) 1px, transparent 1px);
  background-size:90px 90px; transform:perspective(600px) rotateX(60deg); transform-origin:50% 0; }

#hwvr-stereo { position:fixed; inset:0; z-index:${Z}; display:none; background:#000; }
#hwvr-stereo.on { display:block; }
#hwvr-stereo .eye { position:absolute; top:0; bottom:0; width:50.1%; overflow:hidden; }
#hwvr-stereo .eye.l { left:0; } #hwvr-stereo .eye.r { right:0; }
#hwvr-stereo .eye::after { content:""; position:absolute; inset:0; pointer-events:none;
  background:radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%); }
#hwvr-stereo .copy { position:absolute; top:0; left:0; transform-origin:0 0; }
#hwvr-stereo .eye.l .copy { transform:scale(.5) translateX(10px); }
#hwvr-stereo .eye.r .copy { transform:scale(.5) translateX(-10px); }

#hwvr-bar { position:fixed; z-index:${Z + 2}; right:12px; bottom:96px;
  display:flex; flex-direction:column; gap:8px; align-items:flex-end;
  font:14px -apple-system, system-ui, sans-serif; }
#hwvr-fab { width:52px; height:52px; border-radius:50%; border:none;
  background:linear-gradient(135deg,#2563eb,#7c3aed); color:#fff; font-weight:700;
  font-size:15px; box-shadow:0 6px 20px rgba(0,0,0,.4); cursor:pointer; }
#hwvr-menu { display:none; flex-direction:column; gap:6px; background:rgba(15,23,42,.92);
  color:#e2e8f0; padding:10px; border-radius:14px; }
#hwvr-menu.on { display:flex; }
#hwvr-menu button { text-align:left; border:none; background:rgba(255,255,255,.08);
  color:inherit; padding:8px 12px; border-radius:9px; font-size:14px; cursor:pointer; }
#hwvr-toast { position:fixed; z-index:${Z + 3}; top:24px; left:50%; transform:translateX(-50%);
  background:rgba(15,23,42,.92); color:#e2e8f0; padding:8px 16px; border-radius:999px;
  font:13px -apple-system, system-ui, sans-serif; opacity:0; transition:opacity .3s;
  pointer-events:none; }
#hwvr-toast.on { opacity:1; }`;

  const styleEl = document.createElement("style");
  styleEl.textContent = css;
  document.documentElement.appendChild(styleEl);

  /* ---------------- UI ---------------- */
  const room = document.createElement("div");
  room.id = "hwvr-room";

  const stereo = document.createElement("div");
  stereo.id = "hwvr-stereo";
  stereo.innerHTML =
    '<div class="eye l"><div class="copy"></div></div>' +
    '<div class="eye r"><div class="copy"></div></div>';

  const bar = document.createElement("div");
  bar.id = "hwvr-bar";
  bar.innerHTML =
    '<div id="hwvr-menu">' +
    '<button data-act="immersive">🌐 Immersive room</button>' +
    '<button data-act="stereo">👓 Stereo (VR headset)</button>' +
    '<button data-act="exit" hidden>✕ Exit VR</button>' +
    "</div>" +
    '<button id="hwvr-fab">VR</button>';

  const menu = bar.querySelector("#hwvr-menu");
  const exitBtn = menu.querySelector('[data-act="exit"]');

  const toastEl = document.createElement("div");
  toastEl.id = "hwvr-toast";
  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("on"), 2500);
  }

  // Append to <html>, not <body>: in immersive mode <body> is 3D-transformed,
  // which would drag "fixed" UI along with it.
  document.documentElement.appendChild(room);
  document.documentElement.appendChild(stereo);
  document.documentElement.appendChild(bar);
  document.documentElement.appendChild(toastEl);

  bar.addEventListener("click", (e) => {
    if (e.target.id === "hwvr-fab") { menu.classList.toggle("on"); return; }
    const act = e.target.dataset && e.target.dataset.act;
    if (!act) return;
    menu.classList.remove("on");
    if (act === "immersive") enterImmersive();
    else if (act === "stereo") enterStereo();
    else exit();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") exit(); });

  /* ---------------- Gyroscope + drag fallback ---------------- */
  let rotX = 0, rotY = 0, targetX = 0, targetY = 0;

  function applyTransform() {
    document.body.style.transform =
      "scale(.82) rotateX(" + rotX + "deg) rotateY(" + rotY + "deg)";
  }
  function onGyro(e) {
    if (API.mode !== "immersive") return;
    const beta = e.beta || 0, gamma = e.gamma || 0;
    // 45° beta ≈ comfortable phone-holding angle → neutral view
    targetX = clamp((45 - beta) * 0.45, -22, 22);
    targetY = clamp(-gamma * 0.55, -32, 32);
  }
  async function enableGyro() {
    if (API.gyro) return;
    try {
      if (typeof DeviceOrientationEvent !== "undefined" &&
          typeof DeviceOrientationEvent.requestPermission === "function") {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== "granted") { toast("Motion permission denied — drag to look around"); return; }
      }
      window.addEventListener("deviceorientation", onGyro, true);
      API.gyro = true;
    } catch (_) { /* no gyro support */ }
  }

  let dragging = false, lx = 0, ly = 0;
  document.addEventListener("pointerdown", (e) => {
    if (API.mode !== "immersive" || API.gyro) return;
    dragging = true; lx = e.clientX; ly = e.clientY;
  });
  document.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    targetY = clamp(targetY + (e.clientX - lx) * 0.15, -32, 32);
    targetX = clamp(targetX - (e.clientY - ly) * 0.15, -22, 22);
    lx = e.clientX; ly = e.clientY;
  });
  document.addEventListener("pointerup", () => { dragging = false; });

  // Smoothing loop
  (function loop() {
    if (API.mode === "immersive") {
      rotX += (targetX - rotX) * 0.15;
      rotY += (targetY - rotY) * 0.15;
      applyTransform();
    }
    requestAnimationFrame(loop);
  })();

  /* ---------------- Modes ---------------- */
  function enterImmersive() {
    exit(true);
    API.mode = "immersive";
    document.documentElement.classList.add("hwvr-immersive");
    exitBtn.hidden = false;
    enableGyro();
    toast(API.gyro ? "Move your device to look around" : "Drag to look around");
  }

  function enterStereo() {
    exit(true);
    API.mode = "stereo";
    const clone = document.body.cloneNode(true);
    // Remove our own UI from the clone, then namespace ids to avoid collisions
    clone.querySelectorAll('[id^="hwvr"]').forEach((el) => el.remove());
    clone.querySelectorAll("[id]").forEach((el) => { el.id = "hwvrc-" + el.id; });
    stereo.querySelectorAll(".copy").forEach((c) => {
      c.innerHTML = "";
      c.appendChild(clone.cloneNode(true));
    });
    stereo.classList.add("on");
    exitBtn.hidden = false;
    toast("Side-by-side view — pop your phone into a headset");
  }

  function exit(silent) {
    if (!API.mode) return;
    if (API.mode === "immersive") {
      document.documentElement.classList.remove("hwvr-immersive");
      document.body.style.transform = "";
    } else {
      stereo.classList.remove("on");
      stereo.querySelectorAll(".copy").forEach((c) => { c.innerHTML = ""; });
    }
    API.mode = null;
    rotX = rotY = targetX = targetY = 0;
    if (!silent) exitBtn.hidden = true;
  }

  API.enterImmersive = enterImmersive;
  API.enterStereo = enterStereo;
  API.exit = exit;
})();