import { useEffect, useRef } from 'react';
import { still } from './Mark.tsx';

/**
 * The house texture: a screen of ink squares on black. Slow green light moves through it and the
 * squares near the pointer brighten. Each square is woven, warp over weft. Teal by default.
 */
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAGMENT = `precision highp float;
uniform vec2 r;uniform float t;uniform vec2 q;uniform float s;uniform vec3 a;uniform vec3 b;
float h(vec2 v){vec3 w=fract(vec3(v.xyx)*.1031);w+=dot(w,w.yzx+33.33);return fract((w.x+w.y)*w.z);}
float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 v){return n(v)*.55+n(v*2.1+7.)*.3+n(v*4.3+3.)*.15;}
void main(){
 vec2 px=gl_FragCoord.xy;float k=r.x/r.y;float g=22.*s;
 vec2 cell=floor(px/g);vec2 v=(cell+.5)*g/r;vec2 w=vec2(v.x*k,v.y);
 float z=f(vec2(w.x*1.9+t*.06,w.y*1.9-t*.045));
 float d=distance(w,q*vec2(k,1.));
 float l=smoothstep(.34,.82,z)*.66+(h(cell)-.5)*.34+exp(-d*d*16.)*.45;
 vec3 o=mix(a*.055,a,clamp(l,0.,1.)*.86);
 o=mix(o,b,smoothstep(.74,1.2,l)*.62);
 // Each square is stitched its own way: plain, dotted, hatched or running stitch.
 float k2=floor(h(cell+3.7)*4.);vec2 d3=fract(px/(4.*s));
 float mk=k2==1.?step(d3.x,.3)*step(d3.y,.3):k2==2.?step(fract((px.x+px.y)/(5.*s)),.24):k2==3.?step(fract(px.y/(4.*s)),.26):0.;
 o=mix(o,o*1.6+a*.07,mk*.6);
 // The weave: threads three pixels wide pass over and under one another.
 vec2 th=floor(px/(3.*s));float over=mod(th.x+th.y,2.);vec2 in3=fract(px/(3.*s));
 float round3=over>.5?sin(in3.x*3.14159):sin(in3.y*3.14159);
 o*=.74+.38*round3+.07*(over-.5);
 // A band of light crosses now and then, catching whole squares.
 float pos=fract(t/9.)*2.6-.5;o*=1.+.22*step(abs(v.x+(1.-v.y)*.6-pos),.09)*step(.45,h(cell+9.1));
 vec2 e=fract(px/g);o*=0.9+0.1*step(.07,e.x)*step(.07,e.y);
 gl_FragColor=vec4(o,1.);}`;

const TONES = { teal: [[.05, .62, .5], [.62, .95, .42]], apple: [[.3, .56, .16], [.86, .98, .5]], blue: [[.1, .34, .86], [.5, .88, 1]], sea: [[.04, .42, .55], [.5, .9, .95]], deep: [[.07, .2, .6], [.45, .72, 1]] } as const;
export type Tone = keyof typeof TONES;
export function InkField({ tone = 'teal' }: { readonly tone?: Tone }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const gl = el?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!el || !gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const spot = { r: at('r'), t: at('t'), q: at('q'), s: at('s') };
    gl.uniform3fv(at('a'), TONES[tone][0]);
    gl.uniform3fv(at('b'), TONES[tone][1]);
    const pointer = [0.5, 0.5, 0.5, 0.5];
    const quiet = still();
    const scale = Math.min(devicePixelRatio, 1.5);
    let frame = 0;
    let seen = false;
    let last = 0;
    const paint = (ms: number) => {
      frame = 0;
      // 30 frames a second is enough for something this slow.
      if (!quiet && ms - last < 30) { if (seen) frame = requestAnimationFrame(paint); return; }
      last = ms;
      pointer[2] = pointer[2]! + (pointer[0]! - pointer[2]!) * 0.1;
      pointer[3] = pointer[3]! + (pointer[1]! - pointer[3]!) * 0.1;
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(spot.r, el.width, el.height);
      gl.uniform1f(spot.t, quiet ? 12 : ms / 1000);
      gl.uniform2f(spot.q, pointer[2]!, pointer[3]!); gl.uniform1f(spot.s, scale);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (seen && !quiet) frame = requestAnimationFrame(paint);
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const size = new ResizeObserver(() => {
      el.width = Math.max(1, Math.round(el.clientWidth * scale));
      el.height = Math.max(1, Math.round(el.clientHeight * scale));
      wake();
    });
    const view = new IntersectionObserver(([entry]) => { seen = !!entry?.isIntersecting; if (seen) wake(); });
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      pointer[0] = (e.clientX - box.left) / box.width;
      pointer[1] = 1 - (e.clientY - box.top) / box.height;
    };
    size.observe(el);
    view.observe(el);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect(); view.disconnect();
      window.removeEventListener('pointermove', move);
      gl.deleteProgram(program);
      // Browsers allow few live contexts. Give this one back once the canvas has really left the page.
      window.setTimeout(() => { if (!el.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); });
    };
  }, [tone]);
  return <canvas ref={canvas} className="ink-field" aria-hidden="true" />;
}
