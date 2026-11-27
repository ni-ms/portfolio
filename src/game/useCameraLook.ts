import { useEffect, useRef } from 'react';
import { MathUtils } from 'three';

// Pointer capture lets a drag continue outside the canvas while the touch pad
// and jump button keep their own independent pointers.
export function useCameraLook(canvas: HTMLCanvasElement, playing: boolean) {
  const look = useRef({ yaw: 0, pitch: 0, left: false, right: false });
  useEffect(() => {
    if (!playing) return;
    const view = look.current;
    let finger: number | null = null;
    let x = 0, y = 0;
    const previousTouchAction = canvas.style.touchAction;
    canvas.style.touchAction = 'none';
    const down = (event: PointerEvent) => {
      if (finger !== null || event.button !== 0) return;
      finger = event.pointerId;
      x = event.clientX;
      y = event.clientY;
      canvas.setPointerCapture(finger);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== finger) return;
      view.yaw -= (event.clientX - x) * 0.005;
      view.pitch = MathUtils.clamp(view.pitch - (event.clientY - y) * 0.004, -0.85, 0.85);
      x = event.clientX;
      y = event.clientY;
    };
    const up = (event: PointerEvent) => {
      if (finger === event.pointerId) finger = null;
    };
    const key = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches('input,textarea,select')))) return;
      if (event.code === 'KeyQ') view.left = event.type === 'keydown';
      if (event.code === 'KeyE') view.right = event.type === 'keydown';
    };
    const stop = () => { view.left = false; view.right = false; finger = null; };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('lostpointercapture', up);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      view.yaw = 0;
      view.pitch = 0;
      canvas.style.touchAction = previousTouchAction;
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('lostpointercapture', up);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', stop);
    };
  }, [canvas, playing]);
  return look;
}
