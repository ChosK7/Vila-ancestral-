import * as THREE from 'three';

export interface CameraAngle {
  theta: number;
  phi: number;
  radius: number;
}

export interface CameraControlsContext {
  cameraRef: { current: THREE.PerspectiveCamera | null };
  camAngleRef: { current: CameraAngle };
  camTargetRef: { current: THREE.Vector3 };
}

export interface CameraControls {
  updateCameraPosition: () => void;
  clampCameraTarget: () => void;
  panCamera: (dx: number, dy: number, speed: number) => void;
}

export function createCameraControls(
  context: CameraControlsContext
): CameraControls {
  function updateCameraPosition(): void {
    if (!context.cameraRef.current) return;
    const { theta, phi, radius } = context.camAngleRef.current;
    const target = context.camTargetRef.current;

    const x = target.x + radius * Math.sin(phi) * Math.sin(theta);
    const y = target.y + radius * Math.cos(phi);
    const z = target.z + radius * Math.sin(phi) * Math.cos(theta);

    context.cameraRef.current.position.set(x, y, z);
    context.cameraRef.current.lookAt(target);
  }

  // Desloca o alvo da câmera pelo mapa (pan), travado nos limites do
  // terreno para o jogador não se perder fora da vila.
  function clampCameraTarget(): void {
    context.camTargetRef.current.x = Math.max(-20, Math.min(20, context.camTargetRef.current.x));
    context.camTargetRef.current.z = Math.max(-20, Math.min(20, context.camTargetRef.current.z));
  }

  function panCamera(dx: number, dy: number, speed: number): void {
    const angle = context.camAngleRef.current.theta;
    context.camTargetRef.current.x -= (Math.cos(angle) * dx - Math.sin(angle) * dy) * speed;
    context.camTargetRef.current.z -= (Math.sin(angle) * dx + Math.cos(angle) * dy) * speed;
    clampCameraTarget();
  }
  return { updateCameraPosition, clampCameraTarget, panCamera };
}

export function rotateCameraBy(
  angle: CameraAngle,
  dx: number,
  dy: number
): void {
  angle.theta -= dx * 0.007;
  angle.phi = Math.max(0.2, Math.min(Math.PI / 2.6, angle.phi - dy * 0.007));
}

export function zoomCameraBy(
  angle: CameraAngle,
  delta: number,
  speed: number
): void {
  angle.radius = Math.max(5, Math.min(24, angle.radius + delta * speed));
}
