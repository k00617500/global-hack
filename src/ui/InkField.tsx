import { useEffect, useRef } from 'react';
import { inkOf } from '../shop/catalog.ts';
import { still } from './Mark.tsx';

/**
 * The house texture: a moving sheet of ink. `flute` looks at it through ribbed glass, `pixel` through
 * a coarse halftone screen that the pointer lights up, `soft` with no glass at all.
 */
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAGMENT = `precision mediump float;
uniform vec2 r;uniform float t;uniform vec3 a,b,c;uniform float m;uniform vec2 q;uniform float s;
float h(vec2 v){return fract(sin(dot(v,vec2(41.3,289.1)))*45758.5);}
float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 v){return n(v)*.55+n(v*2.1+7.)*.3+n(v*4.3+3.)*.15;}
void main(){
 vec2 u=gl_FragCoord.xy/r;float k=r.x/r.y;vec2 w=vec2(u.x*k,u.y);vec3 o;
 if(m<.5){
  float count=max(7.,floor(k*11.));float x=u.x*count;float i=floor(x),e=fract(x);
  float mid=abs((i+.5)/count-.5)*2.;
  float bend=.34*pow(mid,1.7)+.05*sin(t*.5+i*.55);
  float y=u.y-.52+bend+(e-.5)*.05;
  float z=f(vec2(i*.31+t*.06,y*1.7-t*.09));
  float band=exp(-pow((y+(z-.5)*.34)/.17,2.));
  float low=exp(-pow((y+.33+(z-.5)*.2)/.25,2.));
  o=mix(a*.32,b,band*.92+low*.34);o=mix(o,c,pow(band,3.)*.82);
  o*=.72+.38*smoothstep(0.,.9,e);o+=c*.09*smoothstep(.93,1.,e);
 }else if(m<1.5){
  float g=16.*s;vec2 cell=floor(gl_FragCoord.xy/g);vec2 v=cell*g/r;
  float z=f(vec2(v.x*k*1.9+t*.07,v.y*1.9-t*.05));
  float d=distance(vec2(v.x*k,v.y),vec2(q.x*k,q.y));
  float l=smoothstep(.36,.8,z)*.62+(h(cell)-.5)*.11+exp(-d*d*16.)*.55;
  vec2 e=fract(gl_FragCoord.xy/g);float gap=step(.075,e.x)*step(.075,e.y);
  o=mix(a*.2,b,clamp(l,0.,1.)*.78);o=mix(o,c,smoothstep(.72,1.15,l)*.7);o*=mix(.42,1.,gap);
 }else{
  float z=f(w*1.15+vec2(t*.05,-t*.04));float y=f(w*.9-vec2(t*.03,t*.05)+z*1.6);
  o=mix(a*.5,b,smoothstep(.28,.66,y));o=mix(o,c,smoothstep(.55,.86,z*y*1.9));
 }
 o+=(h(gl_FragCoord.xy+fract(t))-.5)*.045;
 gl_FragColor=vec4(o,1.);}`;
const MODES = { flute: 0, pixel: 1, soft: 2 } as const;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function InkField({ ink = 'Teal', mode = 'flute' }: { readonly ink?: string; readonly mode?: keyof typeof MODES }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(inkOf(ink).flatMap(rgb));
  useEffect(() => { wanted.current = inkOf(ink).flatMap(rgb); canvas.current?.dispatchEvent(new Event('repaint')); }, [ink]);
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
    const spot = { r: at('r'), t: at('t'), a: at('a'), b: at('b'), c: at('c'), m: at('m'), q: at('q'), s: at('s') };
    const colour = [...wanted.current];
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
      wanted.current.forEach((v, i) => { colour[i] = quiet ? v : colour[i]! + (v - colour[i]!) * 0.07; });
      pointer[2] = pointer[2]! + (pointer[0]! - pointer[2]!) * 0.1;
      pointer[3] = pointer[3]! + (pointer[1]! - pointer[3]!) * 0.1;
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(spot.r, el.width, el.height);
      gl.uniform1f(spot.t, quiet ? 12 : ms / 1000);
      gl.uniform3fv(spot.a, colour.slice(0, 3)); gl.uniform3fv(spot.b, colour.slice(3, 6)); gl.uniform3fv(spot.c, colour.slice(6, 9));
      gl.uniform1f(spot.m, MODES[mode]); gl.uniform2f(spot.q, pointer[2]!, pointer[3]!); gl.uniform1f(spot.s, scale);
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
    el.addEventListener('repaint', wake);
    if (mode === 'pixel') window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect(); view.disconnect();
      el.removeEventListener('repaint', wake);
      window.removeEventListener('pointermove', move);
      gl.deleteProgram(program);
      // Browsers allow few live contexts. Give this one back once the canvas has really left the page.
      window.setTimeout(() => { if (!el.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); });
    };
  }, [mode]);
  const [deep, mid] = inkOf(ink);
  return <canvas ref={canvas} className="ink-field" aria-hidden="true" style={{ background: `linear-gradient(${deep}, ${mid}, ${deep})` }} />;
}
