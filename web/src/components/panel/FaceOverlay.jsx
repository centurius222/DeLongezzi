import { useEffect, useRef } from 'preact/hooks';
import { isOverlayId, overlaySource } from '../../utils/faceOverlays.js';
import { dbg } from '../../utils/pageLog.js';

const VS = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';

// #220: the theme's face overlay over the picture's box (PanelStage), light only (utils/faceOverlays.js),
// drawn at half sharpness and about 30 frames a second. Off during a shot and while PROFILES is open (the
// owner: "stop it during shot and when shot stops then back on"), and while the panel is dead; the browser
// stops the frames itself while the page is hidden. No WebGL or a shader that fails: nothing shown.
export function FaceOverlay({ id, off, box }) {
  const ref = useRef(null);
  const live = isOverlayId(id) && !off;
  useEffect(() => {
    if (!live) return undefined;
    const cv = ref.current;
    const gl = cv?.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) {
      dbg('face overlay: no WebGL');
      return undefined;
    }
    const shader = (type, text) => {
      const o = gl.createShader(type);
      gl.shaderSource(o, text);
      gl.compileShader(o);
      return o;
    };
    const fs = shader(gl.FRAGMENT_SHADER, overlaySource(id));
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'a');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      dbg(`face overlay ${id}: ${(gl.getShaderInfoLog(fs) || 'does not link').trim().split('\n')[0]}`);
      return undefined;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.useProgram(prog);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const t0 = performance.now();
    let raf = 0;
    let last = 0;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      if (now - last < 33 || gl.isContextLost()) return;
      last = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(cv.clientWidth * dpr * 0.5));
      const h = Math.max(2, Math.round(cv.clientHeight * dpr * 0.5));
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, (now - t0) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // its graphics memory back at once
    };
  }, [id, live]);
  if (!live) return null;
  // a new canvas for each overlay: a context let go above can't draw again
  return (
    <canvas
      key={id}
      ref={ref}
      aria-hidden='true'
      style={{ ...box, position: 'absolute', pointerEvents: 'none', mixBlendMode: 'screen' }}
    />
  );
}
