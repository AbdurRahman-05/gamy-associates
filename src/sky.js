// The sky behind the house, from clear morning to sunset, on its own small canvas.
const FS = `precision highp float;
uniform vec2 R; uniform float T, D, A, H, F, X;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
const mat2 M=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n2(p);p=M*p*2.03+7.1;a*=.5;}return s;}
float lo(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*n2(p);p=M*p*2.03+7.1;a*=.5;}return s;}
float ridge(float x,float s){return lo(vec2(x*s,s*3.7))*.7+lo(vec2(x*s*4.,s))*.22+n2(vec2(x*s*22.,1.))*.03;}
void main(){
  vec2 uv=gl_FragCoord.xy/R; float asp=R.x/R.y;
  float x=(uv.x-X)*asp*F, y=(uv.y-H)*F, az=x+A;            // angles from the horizon
  float sx=x-.17, sy=y-mix(.62,.034,D), sd=length(vec2(sx,sy));   // the sun, right of the house at dusk
  float e=clamp(y/.42,0.,1.);
  vec3 day=mix(mix(vec3(.93,.93,.89),vec3(.55,.76,.92),smoothstep(0.,.42,e)),vec3(.12,.36,.68),smoothstep(.25,1.15,e));
  vec3 dus=mix(vec3(1.,.55,.2),vec3(.98,.42,.27),smoothstep(0.,.2,e));
  dus=mix(dus,vec3(.76,.36,.42),smoothstep(.14,.42,e)); dus=mix(dus,vec3(.36,.29,.5),smoothstep(.36,.72,e)); dus=mix(dus,vec3(.12,.17,.36),smoothstep(.62,1.2,e));
  dus+=vec3(1.,.62,.22)*exp(-sd*7.)*.75+vec3(1.,.8,.45)*exp(-sd*26.)*.9;
  vec3 c=mix(day,dus,D);
  c+=vec3(1.,.93,.75)*smoothstep(.024,.019,sd)*D*1.2;
  if(y>-.01){
    // clouds lie on a flat layer, so they shrink and crowd toward the horizon
    float k=1./(max(y,0.)+.055); vec2 p=vec2(az*k*1.05,k*.62)*1.15+vec2(T*.012,3.);
    float d=fbm(p*vec2(1.,1.5)+.6*lo(p*.7)), cov=mix(.56,.5,D);
    float a=smoothstep(cov,cov+.2,d)*smoothstep(0.,.03,y);
    vec2 toSun=normalize(vec2(sx,.12)+1e-4); float self=lo((p+vec2(-toSun.x*.22,.2))*vec2(1.,1.5)+.6*lo(p*.7));
    float lit=clamp((d-self)*2.6+.62,0.,1.), thick=smoothstep(cov+.05,cov+.34,d);
    vec3 cd=mix(vec3(.66,.72,.8),vec3(1.,.995,.98),lit);
    float near=exp(-sd*3.4);
    vec3 cs=mix(mix(vec3(.3,.22,.36),vec3(.55,.28,.36),near),mix(vec3(.95,.46,.36),vec3(1.,.74,.38),near),clamp(lit*.8+(1.-thick)*.45,0.,1.));
    c=mix(c,mix(cd,cs,D),a*mix(.93,.88,D));
    // high thin cirrus catches the last light
    float ci=smoothstep(.45,.85,fbm(vec2(az*3.+y*5.,y*26.-az*2.)+T*.004))*smoothstep(.1,.3,y);
    c=mix(c,mix(vec3(1.),vec3(1.,.56,.46),D),ci*mix(.22,.4,D)*(1.-a));
  }
  // three ranges of low hills, hazier with distance, then a tree line
  vec3 haze=mix(vec3(.72,.8,.85),vec3(.86,.42,.3),D), dark=mix(vec3(.3,.42,.33),vec3(.12,.075,.1),D);
  for(int i=0;i<3;i++){float f=float(i),r=ridge(az+f*3.1,3.2+f*2.2)*(.105-.026*f)-.024-.006*f; c=mix(c,mix(haze,dark,.24+.26*f),smoothstep(-.0012,.0012,r-y));}
  float tr=-.012+.016*lo(vec2(az*34.,2.))+.008*n2(vec2(az*190.,5.)); c=mix(c,mix(mix(haze,dark,.86),vec3(.055,.04,.055),D),smoothstep(-.001,.001,tr-y));
  // open ground, met by the lawn in front
  float g=smoothstep(-.004,-.012,y); float q=-y; vec3 gr=mix(vec3(.62,.66,.46),vec3(.43,.5,.27),smoothstep(0.,.25,q))*(.92+.16*lo(vec2(az*20./(q+.1),2./(q+.02))));
  vec3 gd=mix(vec3(.22,.13,.12),vec3(.07,.055,.06),smoothstep(0.,.2,q)); c=mix(c,mix(gr,gd,D),g);
  c+=(h2(gl_FragCoord.xy)-.5)/170.;
  gl_FragColor=vec4(c,1.);
}`;
export function createSky(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl');
  const pr = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(pr, s);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
  const u = {}; for (const n of ['R', 'T', 'D', 'A', 'H', 'F', 'X']) u[n] = gl.getUniformLocation(pr, n);
  function resize() { const k = Math.min(1, 1100 / canvas.clientWidth); canvas.width = Math.max(1, canvas.clientWidth * k); canvas.height = Math.max(1, canvas.clientHeight * k); gl.viewport(0, 0, canvas.width, canvas.height); }
  resize();
  return { resize, render(t, dusk, az, horizon, centre) {
    gl.uniform2f(u.R, canvas.width, canvas.height); gl.uniform1f(u.T, t); gl.uniform1f(u.D, dusk); gl.uniform1f(u.A, az * Math.PI / 180); gl.uniform1f(u.H, horizon); gl.uniform1f(u.F, .4987); gl.uniform1f(u.X, centre);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  } };
}
