import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type SceneMode = 'hero' | 'scanner' | 'anatomy';

interface MedicalScene3DProps {
  mode: SceneMode;
  reducedMotion?: boolean;
  className?: string;
  label?: string;
}

function createReportCardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 512, 640);

  // Header band
  ctx.fillStyle = '#102A43';
  ctx.fillRect(0, 0, 512, 92);

  ctx.fillStyle = '#A8E6B0';
  ctx.fillRect(36, 32, 32, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('MEDILENS LAB SUMMARY', 84, 56);

  // Sample rows
  const rows = [
    { name: 'Hemoglobin', val: '13.8 g/dL', color: '#16A34A', pct: 0.65 },
    { name: 'Fasting Glucose', val: '92 mg/dL', color: '#16A34A', pct: 0.52 },
    { name: 'LDL Cholesterol', val: '118 mg/dL', color: '#D97706', pct: 0.78 },
    { name: 'TSH', val: '2.4 mIU/L', color: '#16A34A', pct: 0.45 },
  ];

  rows.forEach((r, idx) => {
    const y = 148 + idx * 96;
    ctx.fillStyle = '#183247';
    ctx.font = '600 20px sans-serif';
    ctx.fillText(r.name, 36, y);

    ctx.fillStyle = '#102A43';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(r.val, 330, y);

    // Track
    ctx.fillStyle = '#E6EFF7';
    ctx.fillRect(36, y + 18, 440, 12);

    // Fill
    ctx.fillStyle = r.color;
    ctx.fillRect(36, y + 18, Math.round(440 * r.pct), 12);
  });

  // Heartbeat curve footer
  ctx.strokeStyle = '#163B59';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(36, 560);
  ctx.lineTo(140, 560);
  ctx.lineTo(165, 520);
  ctx.lineTo(190, 595);
  ctx.lineTo(220, 505);
  ctx.lineTo(245, 575);
  ctx.lineTo(270, 560);
  ctx.lineTo(476, 560);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function MedicalScene3D({
  mode,
  reducedMotion = false,
  className = '',
  label,
}: MedicalScene3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [prefersReduced, setPrefersReduced] = useState(reducedMotion);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReduced(reducedMotion || mq.matches);
    const handler = () => setPrefersReduced(reducedMotion || mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [reducedMotion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || prefersReduced) return;

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 420;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.4, mode === 'hero' ? 7.6 : 6.4);

    // Three-point clinical lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x102a43, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(5, 6, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa8e6b0, 1.1);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    // Materials
    const navyMat = new THREE.MeshPhysicalMaterial({
      color: 0x102a43,
      metalness: 0.45,
      roughness: 0.25,
      clearcoat: 0.6,
    });
    const deepNavyMat = new THREE.MeshStandardMaterial({
      color: 0x163b59,
      metalness: 0.3,
      roughness: 0.4,
    });
    const mintMat = new THREE.MeshPhysicalMaterial({
      color: 0xa8e6b0,
      metalness: 0.15,
      roughness: 0.2,
      emissive: 0x2d6a4f,
      emissiveIntensity: 0.25,
      clearcoat: 0.8,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f2fa,
      metalness: 0.05,
      roughness: 0.15,
      transparent: true,
      opacity: 0.68,
    });

    const disposables: Array<{ dispose: () => void }> = [
      navyMat,
      deepNavyMat,
      mintMat,
      glassMat,
      envTarget,
    ];

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Subtle pointer parallax
    let targetTiltX = 0;
    let targetTiltY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetTiltY = nx * 0.22;
      targetTiltX = -ny * 0.14;
    };
    container.addEventListener('pointermove', onPointerMove);

    // Floating medical data particles (InstancedMesh)
    const particleCount = 48;
    const particleGeo = new THREE.SphereGeometry(0.045, 10, 10);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xa8e6b0,
      emissive: 0x67c587,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    });
    disposables.push(particleGeo, particleMat);
    const particlesMesh = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
    const particleSeeds: Array<{ base: THREE.Vector3; speed: number; phase: number }> = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const radius = 2.0 + (i % 5) * 0.42;
      const y = ((i % 9) - 4) * 0.48;
      const base = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      particleSeeds.push({ base, speed: 0.5 + (i % 4) * 0.25, phase: i * 0.7 });
      dummy.position.copy(base);
      dummy.updateMatrix();
      particlesMesh.setMatrixAt(i, dummy.matrix);
    }
    particlesMesh.instanceMatrix.needsUpdate = true;
    particlesMesh.frustumCulled = false;
    rootGroup.add(particlesMesh);

    let dnaGroup: THREE.Group | null = null;
    let cardGroup: THREE.Group | null = null;
    let scanBar: THREE.Mesh | null = null;
    let ecgLine: THREE.Line | null = null;
    let pulseRing: THREE.Mesh | null = null;

    if (mode === 'hero') {
      // 1. 3D DNA Double Helix
      dnaGroup = new THREE.Group();
      dnaGroup.position.set(-1.15, 0, 0);
      dnaGroup.rotation.z = 0.18;

      const strand1Pts: THREE.Vector3[] = [];
      const strand2Pts: THREE.Vector3[] = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2.6;
        const y = (i / steps - 0.5) * 4.4;
        const r = 0.72;
        strand1Pts.push(new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r));
        strand2Pts.push(new THREE.Vector3(Math.cos(t + Math.PI) * r, y, Math.sin(t + Math.PI) * r));
      }

      const curve1 = new THREE.CatmullRomCurve3(strand1Pts);
      const curve2 = new THREE.CatmullRomCurve3(strand2Pts);
      const tubeGeo1 = new THREE.TubeGeometry(curve1, 64, 0.065, 10, false);
      const tubeGeo2 = new THREE.TubeGeometry(curve2, 64, 0.065, 10, false);
      disposables.push(tubeGeo1, tubeGeo2);
      dnaGroup.add(new THREE.Mesh(tubeGeo1, navyMat));
      dnaGroup.add(new THREE.Mesh(tubeGeo2, mintMat));

      const rungGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.38, 8);
      const nodeGeo = new THREE.SphereGeometry(0.085, 12, 12);
      disposables.push(rungGeo, nodeGeo);

      for (let i = 2; i < steps; i += 2) {
        const p1 = strand1Pts[i];
        const p2 = strand2Pts[i];
        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        const rung = new THREE.Mesh(rungGeo, i % 4 === 0 ? deepNavyMat : glassMat);
        rung.position.copy(mid);
        rung.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3().subVectors(p2, p1).normalize()
        );
        dnaGroup.add(rung);

        const n1 = new THREE.Mesh(nodeGeo, mintMat);
        n1.position.copy(p1);
        const n2 = new THREE.Mesh(nodeGeo, navyMat);
        n2.position.copy(p2);
        dnaGroup.add(n1, n2);
      }
      rootGroup.add(dnaGroup);

      // 2. Floating 3D Medical Report Card
      cardGroup = new THREE.Group();
      cardGroup.position.set(1.35, 0.15, 0.55);
      cardGroup.rotation.y = -0.32;

      const reportTex = createReportCardTexture();
      reportTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      disposables.push(reportTex);

      const frameGeo = new THREE.BoxGeometry(2.15, 2.7, 0.09);
      const faceGeo = new THREE.PlaneGeometry(1.98, 2.52);
      const faceMat = new THREE.MeshStandardMaterial({
        map: reportTex,
        roughness: 0.35,
        metalness: 0.05,
      });
      disposables.push(frameGeo, faceGeo, faceMat);

      const frameMesh = new THREE.Mesh(frameGeo, deepNavyMat);
      const faceMesh = new THREE.Mesh(faceGeo, faceMat);
      faceMesh.position.z = 0.05;
      cardGroup.add(frameMesh, faceMesh);

      // Healthcare cross emblem attached to card corner
      const crossGroup = new THREE.Group();
      crossGroup.position.set(0.85, 1.15, 0.14);
      const barH = new THREE.BoxGeometry(0.32, 0.1, 0.06);
      const barV = new THREE.BoxGeometry(0.1, 0.32, 0.06);
      disposables.push(barH, barV);
      crossGroup.add(new THREE.Mesh(barH, mintMat), new THREE.Mesh(barV, mintMat));
      cardGroup.add(crossGroup);

      rootGroup.add(cardGroup);

      // 3. Animated 3D Heartbeat ECG Waveform
      const ecgPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 80; i++) {
        const x = (i / 80 - 0.5) * 5.2;
        ecgPts.push(new THREE.Vector3(x, -2.05, 0.6));
      }
      const ecgGeo = new THREE.BufferGeometry().setFromPoints(ecgPts);
      const ecgMat = new THREE.LineBasicMaterial({ color: 0xa8e6b0 });
      disposables.push(ecgGeo, ecgMat);
      ecgLine = new THREE.Line(ecgGeo, ecgMat);
      rootGroup.add(ecgLine);
    } else if (mode === 'scanner') {
      // 3D Upload & Optical Scan Visual
      cardGroup = new THREE.Group();
      const reportTex = createReportCardTexture();
      disposables.push(reportTex);

      const docGeo = new THREE.BoxGeometry(2.2, 2.8, 0.08);
      const faceGeo = new THREE.PlaneGeometry(2.02, 2.62);
      const faceMat = new THREE.MeshStandardMaterial({ map: reportTex, roughness: 0.4 });
      const backDocGeo = new THREE.BoxGeometry(2.1, 2.7, 0.06);
      disposables.push(docGeo, faceGeo, faceMat, backDocGeo);

      const frontDoc = new THREE.Mesh(docGeo, deepNavyMat);
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.z = 0.045;
      const backDoc = new THREE.Mesh(backDocGeo, glassMat);
      backDoc.position.set(0.24, -0.14, -0.25);
      backDoc.rotation.z = -0.07;

      cardGroup.add(frontDoc, face, backDoc);

      const scanGeo = new THREE.BoxGeometry(2.55, 0.06, 0.24);
      const scanMat = new THREE.MeshStandardMaterial({
        color: 0xa8e6b0,
        emissive: 0xa8e6b0,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.85,
      });
      disposables.push(scanGeo, scanMat);
      scanBar = new THREE.Mesh(scanGeo, scanMat);
      scanBar.position.z = 0.14;
      cardGroup.add(scanBar);

      const ringGeo = new THREE.TorusGeometry(2.05, 0.03, 12, 64);
      disposables.push(ringGeo);
      pulseRing = new THREE.Mesh(ringGeo, mintMat);
      pulseRing.rotation.x = Math.PI / 2.4;
      rootGroup.add(pulseRing, cardGroup);
    } else {
      // 3D Human Anatomy Silhouette + Vital Pulse Core
      const anatomyGroup = new THREE.Group();

      const headGeo = new THREE.SphereGeometry(0.42, 24, 24);
      const neckGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.3, 16);
      const torsoPts = [
        new THREE.Vector2(0.01, -1.2),
        new THREE.Vector2(0.48, -1.1),
        new THREE.Vector2(0.42, -0.3),
        new THREE.Vector2(0.68, 0.55),
        new THREE.Vector2(0.54, 0.95),
        new THREE.Vector2(0.2, 1.05),
      ];
      const torsoGeo = new THREE.LatheGeometry(torsoPts, 28);
      const coreGeo = new THREE.OctahedronGeometry(0.22, 1);
      const orbitGeo = new THREE.TorusGeometry(1.45, 0.025, 12, 64);

      disposables.push(headGeo, neckGeo, torsoGeo, coreGeo, orbitGeo);

      const head = new THREE.Mesh(headGeo, glassMat);
      head.position.y = 1.55;
      const neck = new THREE.Mesh(neckGeo, glassMat);
      neck.position.y = 1.15;
      const torso = new THREE.Mesh(torsoGeo, glassMat);
      torso.scale.set(1.1, 1, 0.62);

      const heartCore = new THREE.Mesh(coreGeo, mintMat);
      heartCore.position.set(0.12, 0.45, 0.08);

      pulseRing = new THREE.Mesh(orbitGeo, navyMat);
      pulseRing.rotation.x = 1.2;

      const orbit2 = new THREE.Mesh(orbitGeo, mintMat);
      orbit2.rotation.x = -1.1;
      orbit2.rotation.y = 0.5;

      anatomyGroup.add(head, neck, torso, heartCore, pulseRing, orbit2);
      cardGroup = anatomyGroup;
      rootGroup.add(anatomyGroup);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, targetTiltY, 4, dt);
      rootGroup.rotation.x = THREE.MathUtils.damp(rootGroup.rotation.x, targetTiltX, 4, dt);

      if (dnaGroup) {
        dnaGroup.rotation.y = elapsed * 0.45;
        dnaGroup.position.y = Math.sin(elapsed * 1.1) * 0.1;
      }
      if (cardGroup) {
        if (mode === 'hero') {
          cardGroup.position.y = 0.15 + Math.sin(elapsed * 1.4) * 0.12;
          cardGroup.rotation.y = -0.32 + Math.sin(elapsed * 0.7) * 0.08;
        } else if (mode === 'scanner') {
          cardGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.25;
          if (scanBar) {
            scanBar.position.y = Math.sin(elapsed * 2.1) * 1.25;
          }
        } else {
          cardGroup.rotation.y = elapsed * 0.38;
        }
      }

      if (pulseRing) {
        pulseRing.rotation.z = elapsed * 0.5;
      }

      if (ecgLine) {
        const pos = ecgLine.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const phase = ((x + elapsed * 1.6) % 2.6 + 2.6) % 2.6;
          let yOffset = 0;
          if (phase > 1.0 && phase < 1.15) yOffset = 0.22;
          else if (phase >= 1.15 && phase < 1.25) yOffset = -0.32;
          else if (phase >= 1.25 && phase < 1.38) yOffset = 0.58;
          else if (phase >= 1.38 && phase < 1.5) yOffset = -0.18;
          pos.setY(i, -2.05 + yOffset);
        }
        pos.needsUpdate = true;
      }

      for (let i = 0; i < particleCount; i++) {
        const seed = particleSeeds[i];
        dummy.position.set(
          seed.base.x + Math.sin(elapsed * seed.speed + seed.phase) * 0.12,
          seed.base.y + Math.cos(elapsed * seed.speed + seed.phase) * 0.16,
          seed.base.z
        );
        const s = 0.75 + 0.35 * Math.sin(elapsed * 1.8 + seed.phase);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        particlesMesh.setMatrixAt(i, dummy.matrix);
      }
      particlesMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('pointermove', onPointerMove);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [mode, prefersReduced]);

  if (prefersReduced) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-2xl border border-[#D8E5F0] bg-gradient-to-br from-[#102A43] to-[#163B59] p-8 text-white ${className}`}
        aria-label={label || 'MediLens Clinical Visual'}
      >
        <svg viewBox="0 0 220 140" className="w-48 h-32 text-[#A8E6B0]" fill="none">
          <path
            d="M15 70 H60 L75 35 L95 108 L115 22 L135 90 L150 70 H205"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="115" cy="22" r="5" fill="#DDF5E2" />
        </svg>
        <p className="mt-3 text-sm font-medium text-[#DDF5E2]">
          {label || 'Clinical Biomarker Visualization (Reduced Motion Active)'}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full min-h-[300px] select-none ${className}`}
      aria-label={label || 'Interactive 3D medical visualization'}
    />
  );
}
