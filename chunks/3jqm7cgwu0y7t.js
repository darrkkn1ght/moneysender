(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,469532,e=>{"use strict";var r=e.i(651523),t=e.i(391311),i=e.i(613526),s=e.i(657591),a=e.i(246816),v=e.i(785204),n=e.i(28694),o=e.i(560590),u=e.i(296529),l=e.i(660948),f=e.i(559959);function c(){let e=(0,t.useRef)(null);return(0,s.useFrame)((r,t)=>{e.current&&(e.current.rotation.y+=.35*t)}),(0,r.jsx)("group",{ref:e,rotation:[0,-.9,0],children:(0,r.jsx)(f.Helicopter,{})})}function m(){return(0,r.jsxs)("group",{position:[0,-.27,0],rotation:[-Math.PI/2,0,0],children:[(0,r.jsxs)("mesh",{children:[(0,r.jsx)("circleGeometry",{args:[1.25,48]}),(0,r.jsx)("meshStandardMaterial",{color:"#2b313b",roughness:.9})]}),(0,r.jsxs)("mesh",{position:[0,0,.002],children:[(0,r.jsx)("ringGeometry",{args:[1.05,1.13,48]}),(0,r.jsx)("meshBasicMaterial",{color:"#f4f6f8"})]}),[-.26,.26].map(e=>(0,r.jsxs)("mesh",{position:[e,0,.002],children:[(0,r.jsx)("planeGeometry",{args:[.1,.62]}),(0,r.jsx)("meshBasicMaterial",{color:"#f4f6f8"})]},e)),(0,r.jsxs)("mesh",{position:[0,0,.002],children:[(0,r.jsx)("planeGeometry",{args:[.42,.1]}),(0,r.jsx)("meshBasicMaterial",{color:"#f4f6f8"})]})]})}e.s(["HeliPreview",0,function(){return(0,r.jsx)(u.CanvasGuard,{name:"heli-preview",children:(0,r.jsxs)(i.Canvas,{frameloop:"demand",dpr:(0,o.sceneDpr)(),gl:{alpha:!0,antialias:(0,o.sceneAA)()},camera:{position:[2.9,1.5,2.9],fov:34},onCreated:({camera:e})=>e.lookAt(0,.02,.25),children:[(0,r.jsx)(l.FpsCap,{fps:o.FPS}),(0,r.jsx)("ambientLight",{intensity:.7}),(0,r.jsx)("directionalLight",{position:[3,5,2],intensity:2.4}),(0,r.jsx)("directionalLight",{position:[-3,1.2,-3],intensity:1.6,color:"#ffb36b"}),(0,r.jsxs)(v.Environment,{resolution:64,frames:1,children:[(0,r.jsx)(n.Lightformer,{intensity:2.6,position:[0,4,-3],scale:[8,3,1]}),(0,r.jsx)(n.Lightformer,{intensity:1.6,position:[-4,1,3],scale:[4,2,1],color:"#ffe2a8"}),(0,r.jsx)(n.Lightformer,{intensity:1.2,position:[4,1,1],scale:[3,2,1],color:"#9cc8ff"})]}),(0,r.jsx)(m,{}),(0,r.jsx)(a.ContactShadows,{position:[0,-.265,0],opacity:.55,scale:3,blur:2.2,far:1,frames:o.LOW_POWER?1:1/0,resolution:o.LOW_POWER?256:512}),(0,r.jsx)(c,{})]})})}])},246816,e=>{"use strict";var r=e.i(506399),t=e.i(391311),i=e.i(208359),s=e.i(685536),a=e.i(657591);let v={uniforms:{tDiffuse:{value:null},h:{value:1/512}},vertexShader:`
      varying vec2 vUv;

      void main() {

        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

      }
  `,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float h;

    varying vec2 vUv;

    void main() {

    	vec4 sum = vec4( 0.0 );

    	sum += texture2D( tDiffuse, vec2( vUv.x - 4.0 * h, vUv.y ) ) * 0.051;
    	sum += texture2D( tDiffuse, vec2( vUv.x - 3.0 * h, vUv.y ) ) * 0.0918;
    	sum += texture2D( tDiffuse, vec2( vUv.x - 2.0 * h, vUv.y ) ) * 0.12245;
    	sum += texture2D( tDiffuse, vec2( vUv.x - 1.0 * h, vUv.y ) ) * 0.1531;
    	sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y ) ) * 0.1633;
    	sum += texture2D( tDiffuse, vec2( vUv.x + 1.0 * h, vUv.y ) ) * 0.1531;
    	sum += texture2D( tDiffuse, vec2( vUv.x + 2.0 * h, vUv.y ) ) * 0.12245;
    	sum += texture2D( tDiffuse, vec2( vUv.x + 3.0 * h, vUv.y ) ) * 0.0918;
    	sum += texture2D( tDiffuse, vec2( vUv.x + 4.0 * h, vUv.y ) ) * 0.051;

    	gl_FragColor = sum;

    }
  `},n={uniforms:{tDiffuse:{value:null},v:{value:1/512}},vertexShader:`
    varying vec2 vUv;

    void main() {

      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

    }
  `,fragmentShader:`

  uniform sampler2D tDiffuse;
  uniform float v;

  varying vec2 vUv;

  void main() {

    vec4 sum = vec4( 0.0 );

    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y - 4.0 * v ) ) * 0.051;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y - 3.0 * v ) ) * 0.0918;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y - 2.0 * v ) ) * 0.12245;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y - 1.0 * v ) ) * 0.1531;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y ) ) * 0.1633;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y + 1.0 * v ) ) * 0.1531;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y + 2.0 * v ) ) * 0.12245;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y + 3.0 * v ) ) * 0.0918;
    sum += texture2D( tDiffuse, vec2( vUv.x, vUv.y + 4.0 * v ) ) * 0.051;

    gl_FragColor = sum;

  }
  `},o=t.forwardRef(({scale:e=10,frames:o=1/0,opacity:u=1,width:l=1,height:f=1,blur:c=1,near:m=0,far:x=10,resolution:h=512,smooth:d=!0,color:p="#000000",depthWrite:g=!1,renderOrder:D,...U},y)=>{let j,M,b=t.useRef(null),C=(0,s.useThree)(e=>e.scene),w=(0,s.useThree)(e=>e.gl),S=t.useRef(null);l*=Array.isArray(e)?e[0]:e||1,f*=Array.isArray(e)?e[1]:e||1;let[T,R,P,L,A,G,W]=t.useMemo(()=>{let e=new i.WebGLRenderTarget(h,h),r=new i.WebGLRenderTarget(h,h);r.texture.generateMipmaps=e.texture.generateMipmaps=!1;let t=new i.PlaneGeometry(l,f).rotateX(Math.PI/2),s=new i.Mesh(t),a=new i.MeshDepthMaterial;a.depthTest=a.depthWrite=!1,a.onBeforeCompile=e=>{e.uniforms={...e.uniforms,ucolor:{value:new i.Color(p)}},e.fragmentShader=e.fragmentShader.replace("void main() {",`uniform vec3 ucolor;
           void main() {
          `),e.fragmentShader=e.fragmentShader.replace("vec4( vec3( 1.0 - fragCoordZ ), opacity );","vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );")};let o=new i.ShaderMaterial(v),u=new i.ShaderMaterial(n);return u.depthTest=o.depthTest=!1,[e,t,a,s,o,u,r]},[h,l,f,e,p]),B=e=>{L.visible=!0,L.material=A,A.uniforms.tDiffuse.value=T.texture,A.uniforms.h.value=e/256,w.setRenderTarget(W),w.render(L,S.current),L.material=G,G.uniforms.tDiffuse.value=W.texture,G.uniforms.v.value=e/256,w.setRenderTarget(T),w.render(L,S.current),L.visible=!1},E=0;return(0,a.useFrame)(()=>{S.current&&(o===1/0||E<o)&&(E++,j=C.background,M=C.overrideMaterial,b.current.visible=!1,C.background=null,C.overrideMaterial=P,w.setRenderTarget(T),w.render(C,S.current),B(c),d&&B(.4*c),w.setRenderTarget(null),b.current.visible=!0,C.overrideMaterial=M,C.background=j)}),t.useImperativeHandle(y,()=>b.current,[]),t.createElement("group",(0,r.default)({"rotation-x":Math.PI/2},U,{ref:b}),t.createElement("mesh",{renderOrder:D,geometry:R,scale:[1,-1,1],rotation:[-Math.PI/2,0,0]},t.createElement("meshBasicMaterial",{transparent:!0,map:T.texture,opacity:u,depthWrite:g})),t.createElement("orthographicCamera",{ref:S,args:[-l/2,l/2,f/2,-f/2,m,x]}))});e.s(["ContactShadows",0,o],246816)}]);