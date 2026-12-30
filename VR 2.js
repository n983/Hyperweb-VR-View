
(() => {
  "use strict";

  // Prevent duplicate installations
  if (window.__MOBILE_VR__) {
    window.__MOBILE_VR__.toggle();
    return;
  }

  const VR = {
    active: false,
    beta: 0,
    gamma: 0,
    maxTilt: 22,
    eyeSeparation: 7,
    nodes: [],
    originalVisibility: "",
    orientationHandler: null
  };

  const ID = "mobile-vr-system";

  const clamp = (v, min, max) =>
    Math.max(min, Math.min(max, v));

  // Main interface
  const style = document.createElement("style");
  style.id = ID + "-css";

  style.textContent = `
    #mobile-vr-ui {
      position: fixed !important;
      inset: 0 !important;
      z-index: 2147483646 !important;
      display: none;
      background: #050505;
      overflow: hidden;
      font-family: Arial, sans-serif;
      color: white;
      touch-action: pan-y;
    }

    #mobile-vr-ui.vr-active {
      display: flex;
    }

    .mobile-vr-eye {
      position: relative;
      flex: 1;
      width: 50%;
      height: 100%;
      overflow: auto;
      overscroll-behavior: contain;
      background: #fff;
      perspective: 900px;
      scrollbar-width: none;
    }

    .mobile-vr-eye::-webkit-scrollbar {
      display: none;
    }

    .mobile-vr-content {
      position: relative;
      min-height: 100%;
      width: 100%;
      transform-style: preserve-3d;
      transform-origin: center center;
    }

    #mobile-vr-divider {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      width: 2px;
      background: black;
      z-index: 100;
      pointer-events: none;
    }

    #mobile-vr-exit {
      position: absolute;
      top: max(12px, env(safe-area-inset-top));
      right: 12px;
      z-index: 999;
      border: 0;
      border-radius: 30px;
      background: #222;
      color: white;
      padding: 12px 18px;
      font-size: 14px;
      cursor: pointer;
    }

    #mobile-vr-start {
      position: fixed;
      bottom: 24px;
      right: 20px;
      z-index: 2147483645;
      padding: 14px 20px;
      background: #635bff;
      color: white;
      border: 0;
      border-radius: 40px;
      font-size: 15px;
      font-weight: bold;
      box-shadow: 0 4px 20px #0005;
      cursor: pointer;
    }

    #mobile-vr-status {
      position: absolute;
      bottom: 12px;
      left: 50%;
      transform: translateX(-50%);
      color: white;
      font-size: 11px;
      z-index: 999;
      pointer-events: none;
    }

    @media (orientation: portrait) {
      #mobile-vr-ui.vr-active {
        flex-direction: row;
      }
    }
  `;

  document.head.appendChild(style);

  const ui = document.createElement("div");
  ui.id = "mobile-vr-ui";

  ui.innerHTML = `
    <div class="mobile-vr-eye" id="mobile-vr-left">
      <div class="mobile-vr-content"></div>
    </div>

    <div class="mobile-vr-eye" id="mobile-vr-right">
      <div class="mobile-vr-content"></div>
    </div>

    <div id="mobile-vr-divider"></div>
    <button id="mobile-vr-exit">EXIT VR ✕</button>
    <div id="mobile-vr-status">VR READY</div>
  `;

  document.body.appendChild(ui);

  const left = ui.querySelector("#mobile-vr-left");
  const right = ui.querySelector("#mobile-vr-right");

  const leftContent = left.firstElementChild;
  const rightContent = right.firstElementChild;

  const status = ui.querySelector("#mobile-vr-status");

  // Activation button
  const start = document.createElement("button");
  start.id = "mobile-vr-start";
  start.textContent = "🥽 Enter VR";
  document.body.appendChild(start);

  // Assign temporary identifiers to original nodes
  function prepareOriginal() {
    VR.nodes = [];

    const all = document.body.querySelectorAll("*");

    all.forEach((node, index) => {
      if (node.closest("#mobile-vr-ui") ||
          node.id === "mobile-vr-start") return;

      node.setAttribute("data-mobile-vr-index", index);
      VR.nodes[index] = node;
    });
  }

  // Clone webpage content into each eye
  function createViews() {
    prepareOriginal();

    leftContent.replaceChildren();
    rightContent.replaceChildren();

    const source = [...document.body.children].filter(el =>
      el !== ui && el !== start && el !== style
    );

    source.forEach(el => {
      leftContent.appendChild(el.cloneNode(true));
      rightContent.appendChild(el.cloneNode(true));
    });

    // Copy live form values into the visual copies
    [leftContent, rightContent].forEach(root => {
      const originals = document.querySelectorAll(
        "[data-mobile-vr-index]"
      );

      root.querySelectorAll("[data-mobile-vr-index]").forEach(copy => {
        const index = Number(copy.dataset.mobileVrIndex);
        const original = VR.nodes[index];

        if (!original) return;

        if ("value" in original && "value" in copy) {
          copy.value = original.value;
        }

        if ("checked" in original && "checked" in copy) {
          copy.checked = original.checked;
        }

        if (original.selectedIndex !== undefined &&
            copy.selectedIndex !== undefined) {
          copy.selectedIndex = original.selectedIndex;
        }
      });
    });
  }

  // Forward interactions to the original page
  function forwardInteraction(event) {
    const copy = event.target.closest("[data-mobile-vr-index]");
    if (!copy) return;

    const index = Number(copy.dataset.mobileVrIndex);
    const original = VR.nodes[index];

    if (!original) return;

    if (event.type === "click") {
      event.preventDefault();
      event.stopPropagation();

      original.click();
    }

    if (event.type === "input" || event.type === "change") {
      if ("value" in original && "value" in copy) {
        original.value = copy.value;
      }

      if ("checked" in original && "checked" in copy) {
        original.checked = copy.checked;
      }

      original.dispatchEvent(new Event(event.type, {
        bubbles: true
      }));
    }
  }

  [leftContent, rightContent].forEach(root => {
    ["click", "input", "change"].forEach(type => {
      root.addEventListener(type, forwardInteraction, true);
    });
  });

  // Synchronize vertical scrolling
  let syncing = false;

  function syncScroll(source, target) {
    source.addEventListener("scroll", () => {
      if (syncing) return;

      syncing = true;
      target.scrollTop = source.scrollTop;
      syncing = false;
    }, { passive: true });
  }

  syncScroll(left, right);
  syncScroll(right, left);

  // Gyroscope orientation
  function onOrientation(event) {
    if (event.beta == null || event.gamma == null) return;

    VR.beta = clamp(event.beta, -VR.maxTilt, VR.maxTilt);
    VR.gamma = clamp(event.gamma, -VR.maxTilt, VR.maxTilt);

    updateView();
  }

  function updateView() {
    if (!VR.active) return;

    const x = VR.gamma / VR.maxTilt;
    const y = VR.beta / VR.maxTilt;

    const separation = VR.eyeSeparation;

    leftContent.style.transform = `
      translate3d(
        ${-separation - x * 12}px,
        ${-y * 10}px,
        0
      )
      rotateY(${x * 2}deg)
      rotateX(${-y * 2}deg)
    `;

    rightContent.style.transform = `
      translate3d(
        ${separation - x * 12}px,
        ${-y * 10}px,
        0
      )
      rotateY(${x * 2}deg)
      rotateX(${-y * 2}deg)
    `;
  }

  // Enable orientation access
  async function enableGyroscope() {
    try {
      if (typeof DeviceOrientationEvent === "undefined") {
        status.textContent = "Orientation sensors unavailable";
        return;
      }

      if (typeof DeviceOrientationEvent.requestPermission ===
          "function") {
        const permission =
          await DeviceOrientationEvent.requestPermission();

        if (permission !== "granted") {
          status.textContent = "Sensor permission denied";
          return;
        }
      }

      window.addEventListener(
        "deviceorientation",
        VR.orientationHandler,
        true
      );

      status.textContent = "GYROSCOPE ACTIVE";
    } catch (error) {
      status.textContent = "Gyroscope unavailable";
      console.warn("Mobile VR:", error);
    }
  }

  // Start VR
  async function enterVR() {
    if (VR.active) return;

    VR.active = true;

    createViews();

    // Hide the original page visually, keeping its DOM alive
    VR.originalVisibility = document.documentElement.style.visibility;
    document.documentElement.style.visibility = "hidden";

    // Keep VR interface visible
    ui.style.visibility = "visible";
    start.style.display = "none";
    ui.classList.add("vr-active");

    left.scrollTop = 0;
    right.scrollTop = 0;

    await enableGyroscope();
    updateView();
  }

  // Exit VR and restore original page
  function exitVR() {
    VR.active = false;

    window.removeEventListener(
      "deviceorientation",
      VR.orientationHandler,
      true
    );

    ui.classList.remove("vr-active");
    ui.style.display = "none";
    start.style.display = "block";

    document.documentElement.style.visibility =
      VR.originalVisibility;

    document.querySelectorAll("[data-mobile-vr-index]")
      .forEach(node => {
        node.removeAttribute("data-mobile-vr-index");
      });

    leftContent.replaceChildren();
    rightContent.replaceChildren();
  }

  VR.orientationHandler = onOrientation;

  start.addEventListener("click", enterVR);

  ui.querySelector("#mobile-vr-exit")
    .addEventListener("click", exitVR);

  VR.toggle = () => VR.active ? exitVR() : enterVR();
  VR.enter = enterVR;
  VR.exit = exitVR;

  window.__MOBILE_VR__ = VR;

  console.log("Mobile VR injector installed.");

})();
