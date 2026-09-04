import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { ShotTelemetry, TracerThemeConfig } from '../../types/golf';
import { Camera, Eye, Maximize2, Minimize2, Compass, Sparkles, RefreshCw } from 'lucide-react';

export type CameraPreset = 'broadcast' | 'teebox' | 'side' | 'green' | 'top';

interface Fairway3DTracerProps {
  shot: ShotTelemetry;
  theme: TracerThemeConfig;
  progress: number; // 0.0 to 1.0 (playback scrubber)
  isPlaying: boolean;
  onScrub?: (progress: number) => void;
  secondaryShot?: ShotTelemetry | null;
  secondaryTheme?: TracerThemeConfig | null;
}

export const Fairway3DTracer: React.FC<Fairway3DTracerProps> = ({
  shot,
  theme,
  progress,
  isPlaying,
  secondaryShot,
  secondaryTheme,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [cameraMode, setCameraMode] = useState<CameraPreset>('broadcast');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showWireframe, setShowWireframe] = useState(false);

  // Three.js internal refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const ballMeshRef = useRef<THREE.Mesh | null>(null);
  const ballGlowRef = useRef<THREE.PointLight | null>(null);
  const ribbonMeshRef = useRef<THREE.Mesh | null>(null);
  const secondaryRibbonMeshRef = useRef<THREE.Mesh | null>(null);
  const apexMarkerGroupRef = useRef<THREE.Group | null>(null);
  const landingMarkerGroupRef = useRef<THREE.Group | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  // User Orbit interaction state
  const isDraggingRef = useRef(false);
  const prevMousePosRef = useRef({ x: 0, y: 0 });
  const cameraAngleRef = useRef({ theta: 0, phi: 0.25, radius: 45 });

  // Convert Shot coordinates (yards x, feet y, yards z) into Three.js 3D units
  // Let 1 unit = 1 yard. Therefore, height (feet) = y / 3.0 units.
  const convertPoint = useCallback((pt: { x: number; y: number; z: number }): THREE.Vector3 => {
    return new THREE.Vector3(pt.x, pt.y / 3.0, pt.z);
  }, []);

  // Setup Three.js scene
  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight || 450;

    // 1. Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a101d);
    scene.fog = new THREE.FogExp2(0x0a101d, 0.0018);
    sceneRef.current = scene;

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(52, width / height, 0.5, 800);
    camera.position.set(0, 4.5, -12);
    camera.lookAt(0, 8, 40);
    cameraRef.current = camera;

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    // 4. Lighting
    const ambientLight = new THREE.AmbientLight(0xdcfce7, 0.65);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfffae0, 1.4);
    sunLight.position.set(60, 120, 80);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 400;
    sunLight.shadow.camera.left = -100;
    sunLight.shadow.camera.right = 100;
    sunLight.shadow.camera.top = 200;
    sunLight.shadow.camera.bottom = -50;
    scene.add(sunLight);

    const stadiumHemi = new THREE.HemisphereLight(0x38bdf8, 0x064e3b, 0.5);
    scene.add(stadiumHemi);

    // 5. Environment & Fairway Geometry
    // Main ground plane
    const groundGeo = new THREE.PlaneGeometry(300, 500, 32, 32);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x062814,
      roughness: 0.85,
      metalness: 0.1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, 200);
    ground.receiveShadow = true;
    scene.add(ground);

    // Fairway striped center corridor (mown pattern)
    const fairwayWidth = 44;
    const fairwayLength = 420;
    const stripeCount = 42;
    const stripeLen = fairwayLength / stripeCount;

    for (let i = 0; i < stripeCount; i++) {
      const isAlt = i % 2 === 0;
      const stripeGeo = new THREE.PlaneGeometry(fairwayWidth, stripeLen);
      const stripeMat = new THREE.MeshStandardMaterial({
        color: isAlt ? 0x0e4e24 : 0x093d1b,
        roughness: 0.7,
      });
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.04, 15 + i * stripeLen + stripeLen / 2);
      stripe.receiveShadow = true;
      scene.add(stripe);
    }

    // Tee Box Turf Pad
    const teePadGeo = new THREE.BoxGeometry(10, 0.2, 8);
    const teePadMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.9 });
    const teePad = new THREE.Mesh(teePadGeo, teePadMat);
    teePad.position.set(0, 0.1, 0);
    scene.add(teePad);

    // Distance Arches & Yardage Signs (50, 100, 150, 200, 250, 300, 350)
    const distanceMarkers = [50, 100, 150, 200, 250, 300, 350];
    distanceMarkers.forEach((dist) => {
      // Yardage line across fairway
      const lineGeo = new THREE.PlaneGeometry(fairwayWidth + 12, 0.6);
      const lineMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.35,
      });
      const lineMesh = new THREE.Mesh(lineGeo, lineMat);
      lineMesh.rotation.x = -Math.PI / 2;
      lineMesh.position.set(0, 0.08, dist);
      scene.add(lineMesh);

      // Distance Sign Marker Boards on sides
      [-fairwayWidth / 2 - 4, fairwayWidth / 2 + 4].forEach((xPos) => {
        const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.5);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8 });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(xPos, 1.25, dist);
        scene.add(pole);

        const signGeo = new THREE.BoxGeometry(2.8, 1.4, 0.2);
        const signMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(xPos, 2.2, dist);
        scene.add(sign);
      });
    });

    // Target Greens at 100y, 150y, 200y, 250y, 300y
    [100, 150, 200, 250, 300].forEach((greenDist, idx) => {
      // Green oval
      const greenRadius = 10;
      const greenGeo = new THREE.CircleGeometry(greenRadius, 32);
      const greenMat = new THREE.MeshStandardMaterial({
        color: 0x15803d,
        roughness: 0.45,
      });
      const green = new THREE.Mesh(greenGeo, greenMat);
      green.rotation.x = -Math.PI / 2;
      green.position.set(0, 0.06, greenDist);
      scene.add(green);

      // Concentric target ring
      const ringGeo = new THREE.RingGeometry(4, 4.4, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.07, greenDist);
      scene.add(ring);

      // Flagstick
      const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 4.5);
      const pinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(0, 2.25, greenDist);
      scene.add(pin);

      // Flag pennant
      const flagGeo = new THREE.BufferGeometry();
      const flagVertices = new Float32Array([
        0, 4.5, greenDist,
        1.5, 3.9, greenDist,
        0, 3.3, greenDist,
      ]);
      flagGeo.setAttribute('position', new THREE.BufferAttribute(flagVertices, 3));
      const flagMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0xef4444 : 0xf59e0b,
        side: THREE.DoubleSide,
      });
      const flag = new THREE.Mesh(flagGeo, flagMat);
      scene.add(flag);
    });

    // 6. Glowing Golf Ball
    const ballGeo = new THREE.SphereGeometry(0.35, 24, 24);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdcfce7,
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.1,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    ballMesh.position.set(0, 0.35, 0);
    scene.add(ballMesh);
    ballMeshRef.current = ballMesh;

    // Ball Point Light Glow
    const ballGlow = new THREE.PointLight(theme.threeColor, 2.2, 12);
    ballGlow.position.set(0, 0.35, 0);
    scene.add(ballGlow);
    ballGlowRef.current = ballGlow;

    // 7. Apex Marker Group (Vertical Line + Floating Flag)
    const apexGroup = new THREE.Group();
    const apexLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 20, 0),
    ]);
    const apexLineMat = new THREE.LineDashedMaterial({
      color: 0xfef08a,
      dashSize: 0.8,
      gapSize: 0.4,
      transparent: true,
      opacity: 0.8,
    });
    const apexLine = new THREE.Line(apexLineGeo, apexLineMat);
    apexLine.computeLineDistances();
    apexGroup.add(apexLine);

    const apexDiamondGeo = new THREE.OctahedronGeometry(0.9);
    const apexDiamondMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const apexDiamond = new THREE.Mesh(apexDiamondGeo, apexDiamondMat);
    apexDiamond.position.set(0, 20, 0);
    apexGroup.add(apexDiamond);
    scene.add(apexGroup);
    apexMarkerGroupRef.current = apexGroup;

    // 8. Landing Marker Group (Pulse Target Ring)
    const landingGroup = new THREE.Group();
    const landingRingGeo = new THREE.RingGeometry(1.5, 2.0, 32);
    const landingRingMat = new THREE.MeshBasicMaterial({
      color: theme.threeColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const landingRing = new THREE.Mesh(landingRingGeo, landingRingMat);
    landingRing.rotation.x = -Math.PI / 2;
    landingRing.position.set(0, 0.12, 0);
    landingGroup.add(landingRing);
    scene.add(landingGroup);
    landingMarkerGroupRef.current = landingGroup;

    // Handle Window / Container Resize
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight || 450;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerRef.current);

    // Animation Loop
    const animate = () => {
      animFrameIdRef.current = requestAnimationFrame(animate);
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        // Rotate apex diamond for visual polish
        if (apexMarkerGroupRef.current) {
          apexDiamond.rotation.y += 0.02;
        }
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };
    animate();

    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      resizeObserver.disconnect();

      // Dispose all scene objects (meshes, lines, geometries, materials)
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry) obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else if (obj.material) {
            obj.material.dispose();
          }
        } else if (obj instanceof THREE.Line) {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material && typeof (obj.material as THREE.Material).dispose === 'function') {
            (obj.material as THREE.Material).dispose();
          }
        }
      });

      // Clear all refs
      ballMeshRef.current = null;
      ballGlowRef.current = null;
      ribbonMeshRef.current = null;
      secondaryRibbonMeshRef.current = null;
      apexMarkerGroupRef.current = null;
      landingMarkerGroupRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;

      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Update Ribbon Mesh & Ball Position when shot / progress / theme changes
  useEffect(() => {
    if (!sceneRef.current || !shot.trajectoryPoints || shot.trajectoryPoints.length < 2) return;

    const scene = sceneRef.current;
    const points = shot.trajectoryPoints;

    // Calculate current index based on progress (0.0 to 1.0)
    const targetIdx = Math.max(1, Math.min(points.length - 1, Math.floor(progress * (points.length - 1))));
    const activeSubPoints = points.slice(0, targetIdx + 1);

    // 1. Build 3D Curve for Laser Ribbon
    const curvePoints = activeSubPoints.map((pt) => convertPoint(pt));
    
    // Remove old ribbon mesh if exists
    if (ribbonMeshRef.current) {
      scene.remove(ribbonMeshRef.current);
      ribbonMeshRef.current.geometry.dispose();
      if (Array.isArray(ribbonMeshRef.current.material)) {
        ribbonMeshRef.current.material.forEach((m) => m.dispose());
      } else {
        ribbonMeshRef.current.material.dispose();
      }
    }

    if (curvePoints.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(8, curvePoints.length * 2), 0.22, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: theme.threeColor,
        emissive: theme.threeColor,
        emissiveIntensity: 1.8,
        roughness: 0.15,
        wireframe: showWireframe,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tubeMesh);
      ribbonMeshRef.current = tubeMesh;
    }

    // 2. Update Ball Position
    const currentPt = points[targetIdx];
    const ballPos = convertPoint(currentPt);

    if (ballMeshRef.current) {
      ballMeshRef.current.position.copy(ballPos);
      ballMeshRef.current.visible = true;
    }
    if (ballGlowRef.current) {
      ballGlowRef.current.position.copy(ballPos);
      ballGlowRef.current.color.setHex(theme.threeColor);
    }

    // 3. Update Apex Marker
    // Find maximum height point in full trajectory
    let maxPt = points[0];
    points.forEach((p) => {
      if (p.y > maxPt.y) maxPt = p;
    });

    if (apexMarkerGroupRef.current) {
      const apexPos = convertPoint(maxPt);
      apexMarkerGroupRef.current.position.set(apexPos.x, 0, apexPos.z);
      // Adjust apex line height
      const lineMesh = apexMarkerGroupRef.current.children[0] as THREE.Line;
      if (lineMesh) {
        lineMesh.geometry.setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, apexPos.y, 0),
        ]);
        lineMesh.computeLineDistances();
      }
      const diamondMesh = apexMarkerGroupRef.current.children[1] as THREE.Mesh;
      if (diamondMesh) {
        diamondMesh.position.set(0, apexPos.y, 0);
      }
    }

    // 4. Update Landing Marker (Touchdown point before ground roll)
    if (landingMarkerGroupRef.current) {
      const carryPoint = points.find((p) => p.y <= 0.1 && p.z > 20) || points[points.length - 1];
      const landingPos = convertPoint(carryPoint);
      landingMarkerGroupRef.current.position.set(landingPos.x, 0, landingPos.z);
    }

    // 5. Update Camera Dynamic Position based on Camera Mode
    if (cameraRef.current) {
      const camera = cameraRef.current;
      switch (cameraMode) {
        case 'broadcast': {
          // Broadcast Follow Cam: Position behind and slightly above the ball, smoothly tracking
          const lookAtPos = new THREE.Vector3(ballPos.x * 0.8, Math.max(4, ballPos.y + 2), ballPos.z + 25);
          const camY = Math.max(6.0, ballPos.y * 0.55 + 5.5);
          const camZ = Math.max(-14, ballPos.z - 22);
          const camX = ballPos.x * 0.6;
          camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.15);
          camera.lookAt(lookAtPos);
          break;
        }
        case 'teebox': {
          // Classic behind golfer down the fairway
          camera.position.set(0, 5, -12);
          camera.lookAt(ballPos.x * 0.5, Math.max(4, ballPos.y), Math.max(60, ballPos.z + 30));
          break;
        }
        case 'side': {
          // Elevation profile view from right side of fairway
          const midZ = shot.carryDistance * 0.5;
          camera.position.set(70, Math.max(20, shot.apexHeight / 3.0 + 8), midZ);
          camera.lookAt(0, shot.apexHeight / 6.0, midZ);
          break;
        }
        case 'green': {
          // Looking back from the landing target green towards tee
          const targetZ = Math.max(80, shot.carryDistance + 25);
          camera.position.set(10, 8, targetZ);
          camera.lookAt(ballPos.x, ballPos.y, ballPos.z);
          break;
        }
        case 'top': {
          // Bird's-eye radar overhead
          camera.position.set(0, 160, shot.carryDistance * 0.5);
          camera.lookAt(0, 0, shot.carryDistance * 0.5);
          break;
        }
      }
    }
  }, [shot, progress, theme, showWireframe, cameraMode, convertPoint]);

  // Secondary shot comparison ribbon
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    if (secondaryRibbonMeshRef.current) {
      scene.remove(secondaryRibbonMeshRef.current);
      secondaryRibbonMeshRef.current.geometry.dispose();
      if (Array.isArray(secondaryRibbonMeshRef.current.material)) {
        secondaryRibbonMeshRef.current.material.forEach((m) => m.dispose());
      } else {
        secondaryRibbonMeshRef.current.material.dispose();
      }
      secondaryRibbonMeshRef.current = null;
    }

    if (secondaryShot && secondaryShot.trajectoryPoints && secondaryShot.trajectoryPoints.length >= 2) {
      const secPts = secondaryShot.trajectoryPoints.slice(
        0,
        Math.max(2, Math.floor(progress * secondaryShot.trajectoryPoints.length))
      );
      const curvePts = secPts.map((pt) => convertPoint(pt));
      if (curvePts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(curvePts);
        const tubeGeo = new THREE.TubeGeometry(curve, curvePts.length * 2, 0.18, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: secondaryTheme ? secondaryTheme.threeColor : 0xec4899,
          emissive: secondaryTheme ? secondaryTheme.threeColor : 0xec4899,
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.85,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        scene.add(tubeMesh);
        secondaryRibbonMeshRef.current = tubeMesh;
      }
    }
  }, [secondaryShot, secondaryTheme, progress, convertPoint]);

  // Mouse Drag for Orbit View
  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    prevMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !cameraRef.current) return;
    const deltaX = e.clientX - prevMousePosRef.current.x;
    const deltaY = e.clientY - prevMousePosRef.current.y;
    prevMousePosRef.current = { x: e.clientX, y: e.clientY };

    // Update orbit angles
    cameraAngleRef.current.theta -= deltaX * 0.008;
    cameraAngleRef.current.phi = Math.max(0.05, Math.min(Math.PI / 2 - 0.05, cameraAngleRef.current.phi + deltaY * 0.008));

    const { theta, phi, radius } = cameraAngleRef.current;
    const activePt = shot.trajectoryPoints[Math.floor(progress * (shot.trajectoryPoints.length - 1))] || shot.trajectoryPoints[0];
    const center = convertPoint(activePt);

    const x = center.x + radius * Math.sin(phi) * Math.sin(theta);
    const y = center.y + radius * Math.cos(phi);
    const z = center.z + radius * Math.sin(phi) * Math.cos(theta);

    cameraRef.current.position.set(x, y, z);
    cameraRef.current.lookAt(center);
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const currentPt = shot.trajectoryPoints[Math.floor(progress * (shot.trajectoryPoints.length - 1))] || shot.trajectoryPoints[0];

  return (
    <div
      ref={containerRef}
      id="fairway-3d-tracer-container"
      className={`relative w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl transition-all duration-300 ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen' : 'h-[460px] md:h-[520px]'
      }`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <canvas ref={canvasRef} className="w-full h-full cursor-grab active:cursor-grabbing block" />

      {/* Broadcast Top-Left HUD Badge */}
      <div className="absolute top-4 left-4 z-10 pointer-events-none flex flex-col gap-2">
        <div className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-slate-700/60 shadow-lg">
          <span className="relative flex h-2.5 w-2.5">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${theme.tailwindBg} opacity-75`}></span>
            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${theme.tailwindBg}`}></span>
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            3D Pro Flight Tracer
          </span>
          <span className="text-xs font-mono text-slate-400 border-l border-slate-700 pl-2">
            {shot.club.name}
          </span>
        </div>

        {/* Real-time Dynamic Live HUD readouts */}
        <div className="bg-slate-900/85 backdrop-blur-md rounded-xl p-3 border border-slate-800/80 shadow-xl flex items-center gap-4 text-xs font-mono">
          <div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Distance</div>
            <div className="text-base font-bold text-white tracking-tight">
              {currentPt.z.toFixed(0)} <span className="text-[11px] text-slate-400 font-normal">yds</span>
            </div>
          </div>
          <div className="w-px h-7 bg-slate-800" />
          <div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Height</div>
            <div className={`text-base font-bold ${theme.tailwindText} tracking-tight`}>
              {currentPt.y.toFixed(0)} <span className="text-[11px] text-slate-400 font-normal">ft</span>
            </div>
          </div>
          <div className="w-px h-7 bg-slate-800" />
          <div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Ball Speed</div>
            <div className="text-base font-bold text-slate-100 tracking-tight">
              {currentPt.speed.toFixed(0)} <span className="text-[11px] text-slate-400 font-normal">mph</span>
            </div>
          </div>
        </div>
      </div>

      {/* Broadcast Top-Right Controls */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        {/* Camera Preset Selector Buttons */}
        <div className="bg-slate-900/90 backdrop-blur-md rounded-xl p-1 border border-slate-800 shadow-xl flex items-center gap-1">
          <button
            id="camera-preset-broadcast"
            onClick={() => setCameraMode('broadcast')}
            title="Broadcast Dynamic Follow Cam"
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              cameraMode === 'broadcast'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            Follow
          </button>
          <button
            id="camera-preset-teebox"
            onClick={() => setCameraMode('teebox')}
            title="Tee Box Perspective"
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              cameraMode === 'teebox'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            Tee
          </button>
          <button
            id="camera-preset-side"
            onClick={() => setCameraMode('side')}
            title="Side Elevation View"
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              cameraMode === 'side'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            Side
          </button>
          <button
            id="camera-preset-green"
            onClick={() => setCameraMode('green')}
            title="Green Look-back View"
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              cameraMode === 'green'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            Green
          </button>
          <button
            id="camera-preset-top"
            onClick={() => setCameraMode('top')}
            title="Top-Down Radar View"
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              cameraMode === 'top'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            Top
          </button>
        </div>

        {/* Fullscreen Toggle */}
        <button
          id="toggle-fullscreen-3d"
          onClick={() => setIsFullscreen(!isFullscreen)}
          className="p-2 bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl border border-slate-800 transition-colors shadow-lg"
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Bottom Center 3D Overlay Badges */}
      <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-3">
          <div className="bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300">
            <span className="text-slate-500">APEX:</span> <span className="font-bold text-amber-400">{shot.apexHeight} ft</span>
          </div>
          <div className="bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300">
            <span className="text-slate-500">CARRY:</span> <span className="font-bold text-emerald-400">{shot.carryDistance} yds</span>
          </div>
          <div className="bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300">
            <span className="text-slate-500">TOTAL:</span> <span className="font-bold text-white">{shot.totalDistance} yds</span>
          </div>
          <div className="bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300">
            <span className="text-slate-500">OFFLINE:</span>{' '}
            <span className={`font-bold ${shot.lateralDeviation > 0 ? 'text-amber-400' : shot.lateralDeviation < 0 ? 'text-blue-400' : 'text-emerald-400'}`}>
              {shot.lateralDeviation > 0
                ? `${shot.lateralDeviation} yds R`
                : shot.lateralDeviation < 0
                ? `${Math.abs(shot.lateralDeviation)} yds L`
                : 'Center'}
            </span>
          </div>
        </div>

        {/* Orbit Drag Tip */}
        <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-400 bg-slate-900/70 backdrop-blur-md px-2.5 py-1 rounded-md border border-slate-800/60">
          <Eye className="w-3.5 h-3.5 text-slate-400" />
          <span>Click & Drag to rotate 3D camera</span>
        </div>
      </div>
    </div>
  );
};
