import * as THREE from 'three';
import { generateContinentDots, latLonToUnitVector } from './worldDots.js';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Computes upright quaternion bringing (lat, lon) to face +Z (camera).
 */
function quaternionForLatLon(lat, lon) {
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;
  const euler = new THREE.Euler(latRad, -lonRad, 0, 'XYZ');
  return new THREE.Quaternion().setFromEuler(euler);
}

function isWebGLAvailable() {
  try {
    if (window.location.search.includes('fallback=css')) return false;
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function createGlobeController({
  container,
  labelsLayer,
  tabs = [],
  onSelectTab,
  onWheelTab
}) {
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  let activeTabId = null;
  let hoveredTabId = null;
  let paused = false;
  let destroyed = false;

  // Use CSS fallback if WebGL is unavailable
  if (!isWebGLAvailable()) {
    return createCssFallbackGlobe({
      container,
      labelsLayer,
      tabs,
      onSelectTab,
      onWheelTab,
      reducedMotion
    });
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch {
    return createCssFallbackGlobe({
      container,
      labelsLayer,
      tabs,
      onSelectTab,
      onWheelTab,
      reducedMotion
    });
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'globe-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 3.65);

  // Main globe group (rotates for markers & continents)
  const globeGroup = new THREE.Group();
  scene.add(globeGroup);

  // Subtle tilt for cinematic framing when idle
  const initialQuat = quaternionForLatLon(22, 24);
  globeGroup.quaternion.copy(initialQuat);

  // 1. Inner dark navy sphere (blocks back-side bleed while keeping depth)
  const coreGeom = new THREE.SphereGeometry(0.985, 56, 56);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0x051029,
    transparent: true,
    opacity: 0.94
  });
  const coreMesh = new THREE.Mesh(coreGeom, coreMat);
  globeGroup.add(coreMesh);

  // 2. Very subtle latitude / longitude grid lines
  const gridGroup = createLatLonGrid(0.993);
  globeGroup.add(gridGroup);

  // 3. Dotted continents (Turquoise -> Green gradient, custom crisp circular shader)
  const { positions, colors } = generateContinentDots(17500);
  const dotGeom = new THREE.BufferGeometry();
  dotGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dotGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const dotMat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uTime: { value: 0 }
    },
    vertexShader: `
      attribute vec3 color;
      varying vec3 vColor;
      varying float vFacing;
      uniform float uPixelRatio;

      void main() {
        vColor = color;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * position);
        vec3 viewDir = normalize(cameraPosition - worldPos.xyz);
        vFacing = dot(worldNormal, viewDir);

        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;
        float size = (vFacing > 0.0 ? 5.2 : 3.0) * uPixelRatio;
        gl_PointSize = size * (3.2 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vFacing;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.14, d);
        float frontFade = smoothstep(-0.35, 0.45, vFacing);
        alpha *= mix(0.10, 0.96, frontFade);
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  });

  const continentPoints = new THREE.Points(dotGeom, dotMat);
  continentPoints.scale.setScalar(1.0);
  globeGroup.add(continentPoints);

  // 4. Delicate soft atmosphere halo (gentle Fresnel limb, never a thick ring)
  const atmosGeom = new THREE.SphereGeometry(1.065, 64, 64);
  const atmosMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColorA: { value: new THREE.Color('#19C3D3') },
      uColorB: { value: new THREE.Color('#46D07A') }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      void main() {
        // BackSide normal faces outward; dot with viewDir near limb is small negative
        float fresnel = clamp(1.0 + dot(vNormal, vViewDir), 0.0, 1.0);
        float glow = pow(fresnel, 4.2) * 0.26;
        vec3 col = mix(uColorA, uColorB, clamp(vNormal.y * 0.5 + 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col, glow);
      }
    `
  });
  const atmosMesh = new THREE.Mesh(atmosGeom, atmosMat);
  scene.add(atmosMesh);

  // 5. Orbital rings with animated satellite dots
  const orbitSystem = createOrbitalRings();
  scene.add(orbitSystem.group);

  // 6. Background starfield
  const starSystem = createStarfield();
  scene.add(starSystem.points);

  // 7. Tab markers on the globe surface + floating DOM labels
  const markerMap = new Map();
  const labelElements = new Map();

  tabs.forEach((tab) => {
    const { lat, lon } = tab.coordinates;
    const unit = latLonToUnitVector(lat, lon);
    const pos = new THREE.Vector3(unit.x, unit.y, unit.z).multiplyScalar(1.016);

    const markerGroup = new THREE.Group();
    markerGroup.position.copy(pos);
    markerGroup.lookAt(pos.clone().multiplyScalar(2));

    // Core glowing point
    const dotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x19c3d3 })
    );
    markerGroup.add(dotMesh);

    // Outer pulse ring
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.032, 0.044, 32),
      new THREE.MeshBasicMaterial({
        color: 0x46d07a,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide
      })
    );
    markerGroup.add(ringMesh);

    // Secondary soft pulse wave
    const waveMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.04, 0.052, 32),
      new THREE.MeshBasicMaterial({
        color: 0x19c3d3,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide
      })
    );
    markerGroup.add(waveMesh);

    globeGroup.add(markerGroup);
    markerMap.set(tab.id, {
      tab,
      localDir: new THREE.Vector3(unit.x, unit.y, unit.z),
      group: markerGroup,
      dotMesh,
      ringMesh,
      waveMesh
    });

    // Floating accessible label button
    const labelBtn = document.createElement('button');
    labelBtn.type = 'button';
    labelBtn.className = 'globe-marker-label';
    labelBtn.dataset.tabId = tab.id;
    labelBtn.setAttribute('aria-label', `انتقل إلى تبويب ${tab.name}`);
    labelBtn.innerHTML = `<span class="marker-dot-inline"></span><span class="marker-text">${tab.name}</span>`;
    labelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelectTab?.(tab.id);
    });
    labelsLayer.appendChild(labelBtn);
    labelElements.set(tab.id, labelBtn);
  });

  // Camera framing (desktop shifts globe slightly right so left glass panel doesn't cover it)
  let cameraTargetOffsetX = 0;
  function updateViewportSize() {
    if (destroyed) return;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isDesktop = window.innerWidth >= 900;

    camera.aspect = width / Math.max(1, height);
    camera.position.z = isDesktop ? 3.45 : 3.25;
    // Shift camera slightly left -> globe renders cleanly to the right of the glass panel
    cameraTargetOffsetX = isDesktop ? -0.46 : 0;
    camera.position.x = cameraTargetOffsetX;
    camera.lookAt(cameraTargetOffsetX, 0, 0);
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    dotMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  }

  updateViewportSize();
  window.addEventListener('resize', updateViewportSize);

  // Interaction state: target quaternion, drag, inertia, wheel debounce
  let targetQuat = initialQuat.clone();
  let isFocusing = false;
  let isDragging = false;
  let pointerStart = { x: 0, y: 0 };
  let lastPointer = { x: 0, y: 0 };
  let dragVelocity = { x: 0, y: 0 };
  let touchDirectionLocked = null; // 'horizontal' | 'vertical' | null

  const dom = renderer.domElement;

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    isDragging = true;
    isFocusing = false;
    touchDirectionLocked = null;
    pointerStart = { x: e.clientX, y: e.clientY };
    lastPointer = { x: e.clientX, y: e.clientY };
    dragVelocity = { x: 0, y: 0 };
  }

  function onPointerMove(e) {
    if (!isDragging) return;
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;

    // On touch devices, prioritize vertical scroll when finger moves vertically
    if (e.pointerType === 'touch' && touchDirectionLocked === null) {
      const totalDx = Math.abs(e.clientX - pointerStart.x);
      const totalDy = Math.abs(e.clientY - pointerStart.y);
      if (totalDx > 6 || totalDy > 6) {
        touchDirectionLocked = totalDy > totalDx * 1.1 ? 'vertical' : 'horizontal';
      }
    }

    if (touchDirectionLocked === 'vertical') {
      isDragging = false;
      return;
    }

    lastPointer = { x: e.clientX, y: e.clientY };
    const rotY = dx * 0.0055;
    const rotX = dy * 0.0045;

    applyWorldRotation(globeGroup.quaternion, rotX, rotY);
    dragVelocity = { x: rotX, y: rotY };
  }

  function onPointerUp() {
    isDragging = false;
    touchDirectionLocked = null;
  }

  dom.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  // Wheel over globe switches between tabs cinematically on desktop
  let lastWheelTime = 0;
  function onWheel(e) {
    if (window.innerWidth < 900) return; // keep normal scroll on mobile
    if (Math.abs(e.deltaY) < 8) return;
    e.preventDefault();
    const now = performance.now();
    if (now - lastWheelTime < 460) return;
    lastWheelTime = now;
    const dir = e.deltaY > 0 ? 1 : -1;
    onWheelTab?.(dir);
  }
  container.addEventListener('wheel', onWheel, { passive: false });

  // Focus helper
  function focusTab(tabId) {
    const entry = markerMap.get(tabId);
    if (!entry) return;
    const { lat, lon } = entry.tab.coordinates;
    targetQuat = quaternionForLatLon(lat, lon);
    isFocusing = true;
    dragVelocity = { x: 0, y: 0 };
  }

  function setActiveTab(tabId) {
    activeTabId = tabId;
    if (tabId) {
      focusTab(tabId);
    } else {
      isFocusing = false;
    }
  }

  function setHoveredTab(tabId) {
    hoveredTabId = tabId;
    if (tabId) {
      focusTab(tabId);
    } else if (activeTabId) {
      focusTab(activeTabId);
    } else {
      isFocusing = false;
    }
  }

  // Animation loop
  let rafId = null;
  let lastTime = performance.now();
  const tempVec = new THREE.Vector3();
  const tempNormal = new THREE.Vector3();
  const camVec = new THREE.Vector3();

  function animate(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(animate);
    if (paused || document.hidden) {
      lastTime = now;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const elapsed = now * 0.001;

    dotMat.uniforms.uTime.value = elapsed;

    // 1. Globe rotation: focus slerp vs drag inertia vs gentle idle spin
    const highlightId = hoveredTabId || activeTabId;

    if (!isDragging) {
      if (isFocusing && highlightId) {
        const speed = reducedMotion ? 1 : 1 - Math.exp(-5.2 * dt);
        globeGroup.quaternion.slerp(targetQuat, speed);
      } else {
        // Apply residual drag inertia
        if (Math.abs(dragVelocity.x) > 0.0001 || Math.abs(dragVelocity.y) > 0.0001) {
          applyWorldRotation(globeGroup.quaternion, dragVelocity.x, dragVelocity.y);
          dragVelocity.x *= 0.92;
          dragVelocity.y *= 0.92;
        } else if (!reducedMotion) {
          // Slow automatic rotation
          applyWorldRotation(globeGroup.quaternion, 0, dt * 0.14);
        }
      }
    }

    // 2. Orbiting rings & satellites
    if (!reducedMotion) {
      orbitSystem.update(dt, elapsed);
      starSystem.points.rotation.y += dt * 0.012;
    }

    // 3. Markers pulse & 2D label projection
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;

    markerMap.forEach((entry, id) => {
      const isHighlight = id === highlightId;

      if (isHighlight) {
        const pulse = reducedMotion ? 1.25 : 1 + 0.38 * Math.sin(elapsed * 4.5);
        entry.dotMesh.scale.setScalar(1.35);
        entry.dotMesh.material.color.setHex(0x46d07a);
        entry.ringMesh.scale.setScalar(pulse);
        entry.ringMesh.material.opacity = 0.95;

        const wavePhase = (elapsed * 1.4) % 1;
        entry.waveMesh.scale.setScalar(1 + wavePhase * 2.2);
        entry.waveMesh.material.opacity = reducedMotion ? 0 : (1 - wavePhase) * 0.65;
      } else {
        entry.dotMesh.scale.setScalar(0.95);
        entry.dotMesh.material.color.setHex(0x19c3d3);
        entry.ringMesh.scale.setScalar(1);
        entry.ringMesh.material.opacity = 0.45;
        entry.waveMesh.material.opacity = 0;
      }

      // Project 3D position to screen for label overlay
      entry.group.getWorldPosition(tempVec);
      tempNormal.copy(tempVec).normalize();
      camVec.copy(camera.position).sub(tempVec).normalize();
      const facing = tempNormal.dot(camVec);

      const labelEl = labelElements.get(id);
      if (labelEl) {
        tempVec.project(camera);
        const sx = (tempVec.x * 0.5 + 0.5) * width;
        const sy = (-tempVec.y * 0.5 + 0.5) * height;
        const visible = facing > 0.12 && tempVec.z < 1;

        labelEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        labelEl.classList.toggle('is-visible', visible);
        labelEl.classList.toggle('is-active', isHighlight);
      }
    });

    renderer.render(scene, camera);
  }

  rafId = requestAnimationFrame(animate);

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    if (!paused) {
      lastTime = performance.now();
    }
  }

  function destroy() {
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', updateViewportSize);
    dom.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    container.removeEventListener('wheel', onWheel);
    renderer.dispose();
    dom.remove();
    labelsLayer.innerHTML = '';
  }

  return {
    isFallback: false,
    setActiveTab,
    setHoveredTab,
    setPaused,
    destroy
  };
}

function applyWorldRotation(quat, deltaX, deltaY) {
  const qY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deltaY);
  const qX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), deltaX);
  quat.premultiply(qY);
  quat.premultiply(qX);
  quat.normalize();
}

function createLatLonGrid(radius) {
  const vertices = [];
  const latLines = 8;
  const lonLines = 16;
  const segments = 64;

  // Parallels
  for (let i = 1; i < latLines; i++) {
    const phi = (i / latLines) * Math.PI - Math.PI / 2;
    const y = Math.sin(phi) * radius;
    const r = Math.cos(phi) * radius;
    for (let s = 0; s < segments; s++) {
      const a0 = (s / segments) * Math.PI * 2;
      const a1 = ((s + 1) / segments) * Math.PI * 2;
      vertices.push(
        Math.cos(a0) * r, y, Math.sin(a0) * r,
        Math.cos(a1) * r, y, Math.sin(a1) * r
      );
    }
  }

  // Meridians
  for (let j = 0; j < lonLines; j++) {
    const theta = (j / lonLines) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    for (let s = 0; s < segments; s++) {
      const p0 = (s / segments) * Math.PI - Math.PI / 2;
      const p1 = ((s + 1) / segments) * Math.PI - Math.PI / 2;
      vertices.push(
        cosT * Math.cos(p0) * radius, Math.sin(p0) * radius, sinT * Math.cos(p0) * radius,
        cosT * Math.cos(p1) * radius, Math.sin(p1) * radius, sinT * Math.cos(p1) * radius
      );
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x19c3d3,
    transparent: true,
    opacity: 0.08
  });
  return new THREE.LineSegments(geom, mat);
}

function createOrbitalRings() {
  const group = new THREE.Group();
  const orbits = [
    { radius: 1.24, tiltX: 0.42, tiltZ: -0.28, speed: 0.34, color: 0x19c3d3, count: 3 },
    { radius: 1.38, tiltX: -0.55, tiltZ: 0.36, speed: -0.24, color: 0x46d07a, count: 4 }
  ];

  const satellites = [];

  orbits.forEach((cfg) => {
    const ringGroup = new THREE.Group();
    ringGroup.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

    const pts = [];
    const segs = 128;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * cfg.radius, 0, Math.sin(a) * cfg.radius));
    }
    const lineGeom = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.16
    });
    ringGroup.add(new THREE.LineLoop(lineGeom, lineMat));

    for (let k = 0; k < cfg.count; k++) {
      const sat = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 10, 10),
        new THREE.MeshBasicMaterial({ color: cfg.color })
      );
      ringGroup.add(sat);
      satellites.push({
        mesh: sat,
        radius: cfg.radius,
        speed: cfg.speed,
        phase: (k / cfg.count) * Math.PI * 2
      });
    }

    group.add(ringGroup);
  });

  return {
    group,
    update(dt, elapsed) {
      satellites.forEach((s) => {
        const angle = s.phase + elapsed * s.speed;
        s.mesh.position.set(
          Math.cos(angle) * s.radius,
          0,
          Math.sin(angle) * s.radius
        );
      });
    }
  };
}

function createStarfield() {
  const count = 420;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 10 + Math.random() * 14;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xe9f4ff,
    size: 0.055,
    transparent: true,
    opacity: 0.45,
    sizeAttenuation: true
  });
  return { points: new THREE.Points(geom, mat) };
}

/**
 * Pure CSS / DOM fallback globe when WebGL is disabled or unavailable.
 */
function createCssFallbackGlobe({
  container,
  labelsLayer,
  tabs,
  onSelectTab,
  onWheelTab
}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'css-globe-fallback';
  wrapper.setAttribute('aria-label', 'نموذج كرة أرضية تفاعلية بديل');

  const sphere = document.createElement('div');
  sphere.className = 'css-globe-sphere';
  sphere.innerHTML = `
    <div class="css-globe-dots"></div>
    <div class="css-globe-grid"></div>
    <div class="css-globe-orbit css-globe-orbit-1"><span></span></div>
    <div class="css-globe-orbit css-globe-orbit-2"><span></span></div>
  `;
  wrapper.appendChild(sphere);
  container.appendChild(wrapper);

  const labelButtons = new Map();
  tabs.forEach((tab, idx) => {
    const angle = (idx / tabs.length) * Math.PI * 2 - Math.PI / 2;
    const px = 50 + Math.cos(angle) * 36;
    const py = 50 + Math.sin(angle) * 32;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'globe-marker-label css-fallback-marker is-visible';
    btn.style.left = `${px}%`;
    btn.style.top = `${py}%`;
    btn.innerHTML = `<span class="marker-dot-inline"></span><span class="marker-text">${tab.name}</span>`;
    btn.addEventListener('click', () => onSelectTab?.(tab.id));
    labelsLayer.appendChild(btn);
    labelButtons.set(tab.id, btn);
  });

  function updateHighlight(id) {
    labelButtons.forEach((btn, key) => {
      btn.classList.toggle('is-active', key === id);
    });
  }

  function onWheel(e) {
    if (window.innerWidth < 900 || Math.abs(e.deltaY) < 8) return;
    e.preventDefault();
    onWheelTab?.(e.deltaY > 0 ? 1 : -1);
  }
  container.addEventListener('wheel', onWheel, { passive: false });

  return {
    isFallback: true,
    setActiveTab: updateHighlight,
    setHoveredTab: (id) => { if (id) updateHighlight(id); },
    setPaused: () => {},
    destroy() {
      container.removeEventListener('wheel', onWheel);
      wrapper.remove();
      labelsLayer.innerHTML = '';
    }
  };
}
