
(() => {
  "use strict";

  if (window.__XBOX_VR__) {
    window.__XBOX_VR__.toggle();
    return;
  }

  const source = [...document.querySelectorAll("video")]
    .find(v => v.srcObject instanceof MediaStream &&
               v.readyState >= 2);

  if (!source) {
    alert("Could not find the active Xbox game stream.");
    return;
  }

  const stream = source.srcObject;

  const state = {
    active: false,
    beta: 0,
    gamma: 0,
    maxTilt: 22
  };

  const style = document.createElement("style");
  style.textContent = `
    #xbox-vr {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: none;
      background: black;
      color: white;
      font-family: Arial, sans-serif;
    }

    #xbox-vr.active {
      display: flex;
    }

    .xvr-eye {
      width: 50%;
      height: 100%;
      overflow: hidden;
      position: relative;
      background: black;
    }

    .xvr-eye video {
      position: absolute;
      width: 100%;
      height: 100%;
      object-fit: contain;
      transform-origin: center;
    }

    #xvr-exit {
      position: absolute;
      z-index: 10;
      top: max(15px, env(safe-area-inset-top));
      right: 15px;
      padding: 12px 18px;
      border: 0;
      border-radius: 30px;
      background: #635bff;
      color: white;
      font-weight: bold;
    }

    #xvr-status {
      position: absolute;
      z-index: 10;
      bottom: 12px;
      left: 50%;
      transform: translateX(-50%);
      font-size: 12px;
      pointer-events: none;
    }
  `;

  document.head.appendChild(style);

  const ui = document.createElement("div");
  ui.id = "xbox-vr";

  ui.innerHTML = `
    <div class="xvr-eye">
      <video autoplay muted playsinline></video>
    </div>
    <div class="xvr-eye">
      <video autoplay muted playsinline></video>
    </div>
    <button id="xvr-exit">EXIT VR ✕</button>
    <div id="xvr-status">VR READY</div>
  `;

  document.body.appendChild(ui);

  const eyes = [...ui.querySelectorAll("video")];
  const status = ui.querySelector("#xvr-status");

  eyes.forEach(video => {
    video.srcObject = stream;
    video.play().catch(console.error);
  });

  function update() {
    if (!state.active) return;

    const x = state.gamma / state.maxTilt;
    const y = state.beta / state.maxTilt;

    eyes[0].style.transform =
      `translate(${-x * 12}px, ${-y * 8}px) rotateY(${x * 2}deg)`;

    eyes[1].style.transform =
      `translate(${-x * 12}px, ${-y * 8}px) rotateY(${x * 2}deg)`;
  }

  function orientation(event) {
    if (event.beta == null || event.gamma == null) return;

    state.beta = Math.max(-22, Math.min(22, event.beta));
    state.gamma = Math.max(-22, Math.min(22, event.gamma));

    update();
  }

  async function enter() {
    if (state.active) return;

    state.active = true;
    ui.classList.add("active");

    if (typeof DeviceOrientationEvent?.requestPermission === "function") {
      try {
        const permission =
          await DeviceOrientationEvent.requestPermission();

        if (permission !== "granted") {
          status.textContent = "GYROSCOPE PERMISSION DENIED";
          return;
        }
      } catch (error) {
        status.textContent = "GYROSCOPE UNAVAILABLE";
      }
    }

    window.addEventListener("deviceorientation", orientation);
    status.textContent = "VR ACTIVE";
    update();
  }

  function exit() {
    state.active = false;

    window.removeEventListener("deviceorientation", orientation);

    ui.classList.remove("active");

    eyes.forEach(video => {
      video.pause();
      video.srcObject = null;
    });
  }

  ui.querySelector("#xvr-exit").addEventListener("click", exit);

  state.toggle = () => state.active ? exit() : enter();
  state.enter = enter;
  state.exit = exit;

  window.__XBOX_VR__ = state;

  enter();

  console.log("Xbox VR injector installed.");
})();
