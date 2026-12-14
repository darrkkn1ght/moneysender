(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,730514,t=>{"use strict";var e=t.i(651523),a=t.i(391311),o=t.i(680319),r=t.i(63578),i=t.i(397093),n=t.i(974414),s=t.i(249354),b=t.i(62005),l=t.i(438064),p=t.i(681123),d=t.i(678586),c=t.i(277949),x=t.i(27403);let g=["#F59CBE","#F7C6D8","#E883A6","#D7A6E8","#F2DCA4","#FFFFFF","#C77DDB"],f=()=>!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;t.s(["BackBtn",0,function({onClick:t,dark:a,label:o="Back"}){return(0,e.jsx)("button",{type:"button",className:`tb-ib${a?" tb-dk":""}`,"aria-label":o,onClick:t,children:(0,e.jsx)(r.ChevronLeft,{size:20,strokeWidth:2,"aria-hidden":!0})})},"BagBtn",0,function({count:t,onClick:a,dark:o,pop:r}){return(0,e.jsxs)("button",{type:"button",className:`tb-ib${o?" tb-dk":""}`,"aria-label":`Bag, ${t} ${1===t?"item":"items"}`,onClick:a,"data-bag":"",children:[(0,e.jsx)(c.ShoppingBag,{size:20,strokeWidth:2,"aria-hidden":!0}),t>0&&(0,e.jsx)("span",{className:`tb-badge tb-num${r?" tb-pop":""}`,children:t>99?"99+":t},r??0)]})},"Busy",0,({label:t})=>(0,e.jsxs)(e.Fragment,{children:[(0,e.jsx)(b.LoaderCircle,{className:"tb-spin",size:20,strokeWidth:2,"aria-hidden":!0}),t]}),"DrawnCheck",0,()=>(0,e.jsx)("svg",{className:"tb-chk",width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":!0,children:(0,e.jsx)("path",{d:"M20 6 9 17l-5-5"})}),"Field",0,function({id:t,label:o,icon:r,error:s,valid:b,children:l,onFocusChange:p}){let[d,c]=(0,a.useState)(!1),x=(0,a.useRef)(null),g={id:t,"aria-invalid":!!s,...s?{"aria-describedby":`${t}-err`}:{},onFocus:()=>{c(!0),p?.(!0),setTimeout(()=>x.current?.scrollIntoView({block:"center",behavior:"smooth"}),320)},onBlur:()=>{c(!1),p?.(!1)}};return(0,e.jsxs)("div",{className:"tb-fw",ref:x,children:[(0,e.jsx)("label",{className:"tb-sr",htmlFor:t,children:o}),(0,e.jsxs)("div",{className:`tb-field${s?" tb-err":""}${b&&!s?" tb-valid":""}${d?" tb-focus":""}`,onClick:()=>document.getElementById(t)?.focus(),children:[(0,e.jsx)("span",{className:"tb-fi",children:r}),l(g),(0,e.jsx)("span",{className:"tb-okc",children:(0,e.jsx)(n.CircleCheck,{size:20,strokeWidth:2,"aria-hidden":!0})})]}),s&&(0,e.jsxs)("div",{className:"tb-msg",role:"alert",id:`${t}-err`,children:[(0,e.jsx)(i.CircleAlert,{size:16,strokeWidth:2,"aria-hidden":!0}),(0,e.jsx)("span",{children:s})]})]})},"OrdersBtn",0,function({onClick:t,dark:a}){return(0,e.jsx)("button",{type:"button",className:`tb-ib${a?" tb-dk":""}`,"aria-label":"My orders",onClick:t,children:(0,e.jsx)(p.Package,{size:20,strokeWidth:2,"aria-hidden":!0})})},"RefChip",0,function({orderRef:t}){let[r,i]=(0,a.useState)(!1);return(0,e.jsxs)("div",{className:`tb-refchip${r?" tb-copied":""}`,children:[(0,e.jsx)("small",{children:"Order"}),(0,e.jsx)("span",{className:"tb-num",children:t}),(0,e.jsx)("button",{type:"button","aria-label":r?"Copied":"Copy order reference",onClick:()=>{navigator.clipboard?.writeText(t).catch(()=>{}),i(!0)},children:r?(0,e.jsx)(o.Check,{size:16,strokeWidth:2,"aria-hidden":!0}):(0,e.jsx)(s.Copy,{size:16,strokeWidth:2,"aria-hidden":!0})})]})},"Seal",0,function({monogram:t,name:a,large:r,check:i}){return(0,e.jsxs)("div",{className:`tb-seal${r?" tb-lg":""}`,children:[(0,e.jsx)("div",{children:t?(0,e.jsx)("img",{src:t,alt:a}):null}),i&&(0,e.jsx)("span",{className:"tb-bdg",children:(0,e.jsx)(o.Check,{size:18,strokeWidth:2,"aria-hidden":!0})})]})},"ShadeDot",0,function({swatch:t}){let a=(0,x.readSwatch)(t);return a?(0,e.jsx)("i",{style:{background:(0,x.swatchFill)(a)}}):null},"ShadeDots",0,function({swatches:t,max:a=5,size:o}){let r=t.map(x.readSwatch).filter(t=>null!==t);return r.length?(0,e.jsxs)("span",{className:"tb-sd","aria-hidden":"true",children:[r.slice(0,a).map((t,a)=>(0,e.jsx)("i",{style:{background:(0,x.swatchFill)(t),...o?{width:o,height:o}:{}}},a)),r.length>a&&(0,e.jsxs)("em",{children:["+",r.length-a]})]}):null},"Sparkles",0,function({still:t=!1,width:o=375}){let[r]=(0,a.useState)(f),[i]=(0,a.useState)(()=>(function(t,e){let a=7,o=()=>t?(a=16807*a%0x7fffffff)/0x7fffffff:Math.random(),r=t?30:38,i=[];for(let a=0;a<r;a++){let r=6+o()*(e-20),n={x:r,s:6+12*o(),c:g[a%g.length],d:2.4+1.8*o(),dl:.8*o(),dx:(o()-.5)*90,dy:300+460*o(),r:(o()-.5)*260};if(t){let t=36+600*o(),a=r;for(;t>236&&t<640&&a>34&&a<e-45;)t=36+600*o(),a=6+o()*(e-20);n.x=a,n.y=t,n.o=.5+.5*o()}i.push(n)}return i})(t,o));return r?null:(0,e.jsx)("div",{className:"tb-fxl","aria-hidden":"true",children:i.map((a,o)=>(0,e.jsx)("i",{className:`tb-spk${t?" tb-frozen":""}`,style:{left:a.x,...t?{top:a.y,opacity:a.o}:{},"--s":`${a.s}px`,"--c":a.c,"--d":`${a.d}s`,"--dl":`${a.dl}s`,"--dx":`${a.dx}px`,"--dy":`${a.dy}px`,"--r":`${a.r}deg`},children:(0,e.jsx)("svg",{viewBox:"0 0 24 24",children:(0,e.jsx)("path",{d:"M12 0c.6 5.6 2.4 9.6 12 12-9.6 2.4-11.4 6.4-12 12-.6-5.6-2.4-9.6-12-12C9.6 9.6 11.4 5.6 12 0z"})})},o))})},"Stepper",0,function({q:t,max:a,onChange:o,onLimit:r,small:i,off:n}){let s=i?16:20;return(0,e.jsxs)("div",{className:`tb-step${i?" tb-sm":""}`,"aria-label":"Quantity",children:[(0,e.jsx)("button",{type:"button","aria-label":"One fewer","aria-disabled":n||t<=1,onClick:()=>!n&&t>1&&o(t-1),children:(0,e.jsx)(l.Minus,{size:s,strokeWidth:2,"aria-hidden":!0})}),(0,e.jsx)("output",{className:"tb-num","aria-live":"polite",children:n?0:t}),(0,e.jsx)("button",{type:"button","aria-label":"One more","aria-disabled":n||t>=a,onClick:()=>n?void 0:t>=a?r?.():o(t+1),children:(0,e.jsx)(d.Plus,{size:s,strokeWidth:2,"aria-hidden":!0})})]})},"Tile",0,function({src:t,alt:o,monogram:r,oos:i,mini:n,className:s,style:b,children:l,cap:p=!0}){let[d,c]=(0,a.useState)(null),x=t&&d!==t?t:null,g=["tb-tile",x?"":"tb-noimg",i?"tb-oos":"",n?"tb-mini":"",s??""].filter(Boolean).join(" ");return x?(0,e.jsxs)("div",{className:g,style:b,children:[(0,e.jsx)("img",{src:x,alt:o,loading:"lazy",decoding:"async",onError:()=>c(x)}),l]}):(0,e.jsxs)("div",{className:g,style:b,role:"img","aria-label":`${o}: photo coming soon`,children:[r?(0,e.jsx)("img",{src:r,alt:"",loading:"lazy",decoding:"async"}):null,l,p&&!n&&(0,e.jsx)("span",{className:"tb-cap",children:"Photo coming soon"})]})},"useReducedMotion",0,function(){let[t,e]=(0,a.useState)(!1);return(0,a.useEffect)(()=>{let t=window.matchMedia?.("(prefers-reduced-motion: reduce)");if(!t)return;e(t.matches);let a=()=>e(t.matches);return t.addEventListener?.("change",a),()=>t.removeEventListener?.("change",a)},[]),t},"useScrolled",0,function(t){let e=(0,a.useRef)(null),[o,r]=(0,a.useState)(!1);return(0,a.useEffect)(()=>{let a=e.current;if(!a)return;let o=()=>r(a.scrollTop>t);return o(),a.addEventListener("scroll",o,{passive:!0}),()=>a.removeEventListener("scroll",o)},[t]),[e,o]}])},561336,t=>{"use strict";var e=t.i(391311);let a=(0,e.createContext)(null);t.s(["Ctx",0,a,"pageClass",0,function(t,e,a=""){return["tb-pg",e||"none"===t?"tb-still":"back"===t?"tb-back":"fade"===t?"tb-fadein":"",a].filter(Boolean).join(" ")},"useStore",0,function(){let t=(0,e.useContext)(a);if(!t)throw Error("partner store: no context");return t}])},528723,t=>{"use strict";var e=t.i(651523),a=t.i(391311),o=t.i(465679),r=t.i(397093),i=t.i(974414),n=t.i(521407),s=t.i(653564),b=t.i(704717),l=t.i(681123),p=t.i(589129),d=t.i(143943),c=t.i(277949),x=t.i(687923),g=t.i(907019),f=t.i(507417),h=t.i(775054),v=t.i(696737),u=t.i(913773),m=t.i(730514),y=t.i(561336);let w={delivery:x.Truck,schedule:o.CalendarClock,returns:d.RotateCcw,large:c.ShoppingBag};function k({partner:t,brandName:o,orderRef:r,focusLarge:i}){let n=(0,v.policyOf)(o,{units:f.PC_LIMITS.units,total:(0,f.naira)(f.PC_LIMITS.totalKobo)}),s=(0,a.useRef)(null);return(0,a.useEffect)(()=>{if(!i)return;let t=setTimeout(()=>s.current?.scrollIntoView({block:"start",behavior:"smooth"}),320);return()=>clearTimeout(t)},[i]),(0,e.jsxs)(e.Fragment,{children:[(0,e.jsx)("h1",{className:"tb-title",children:n.title}),(0,e.jsx)("p",{className:"tb-sub",children:n.intro}),n.sections.map(a=>{let i=w[a.id]??l.Package;return(0,e.jsxs)("section",{className:"tb-pol",id:`tb-pol-${a.id}`,ref:"large"===a.id?s:void 0,children:[(0,e.jsxs)("h2",{children:[(0,e.jsx)(i,{size:20,strokeWidth:2,"aria-hidden":!0}),a.title]}),a.lead&&(0,e.jsx)("p",{className:"tb-lead",children:a.lead}),(0,e.jsx)("ul",{children:a.points.map(t=>(0,e.jsx)("li",{children:t},t))}),"returns"===a.id&&(0,e.jsxs)("a",{className:"tb-pollink",href:(0,v.supportMailto)(o,r),children:[(0,e.jsx)(b.MessageSquareText,{size:16,strokeWidth:2,"aria-hidden":!0}),"Email ",v.POLICY_SUPPORT_EMAIL]}),"large"===a.id&&(0,e.jsx)(F,{partner:t})]},a.id)})]})}function F({partner:t}){let[o,b]=(0,a.useState)(h.EMPTY_LEAD),[l,d]=(0,a.useState)({}),[x,f]=(0,a.useState)(!1),[v,y]=(0,a.useState)(null),[w,k]=(0,a.useState)(null),C=(t,e)=>{b(a=>({...a,[t]:e})),l[t]&&d(e=>({...e,[t]:void 0}))},E=async()=>{if(x)return;let{errors:e,clean:a}=(0,h.checkLead)(o);if(!a){(0,u.haptic)(20),d(e);return}(0,u.haptic)(),f(!0),k(null);let r=null;for(let e=0;e<2&&!r;e++)try{r=await fetch("/api/partner-store/large-order",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({p:t,...o})})}catch{0===e&&await new Promise(t=>setTimeout(t,900))}f(!1);let i=r?await r.json().catch(()=>({})):{};if(r?.ok&&i.ok&&i.ref){y({ref:i.ref}),b(h.EMPTY_LEAD);return}return r?i.off?k({tone:"info",text:"Large order requests open with the store."}):"invalid"===i.error&&i.errors?d(i.errors):"login"===i.error?k({tone:"info",text:h.LEAD_COPY.login}):"limit"===i.error?k({tone:"info",text:"Your requests are in. The team will call you soon."}):void k({tone:"advice",text:i.message??"Requests can't be sent right now. Try again in a little while."}):k({tone:"advice",text:"No connection. Check your internet and try again."})};return v?(0,e.jsxs)("div",{className:"tb-banner tb-info",style:{marginTop:14},role:"status",children:[(0,e.jsx)(i.CircleCheck,{size:16,strokeWidth:2,"aria-hidden":!0}),(0,e.jsx)("span",{children:h.LEAD_COPY.sent(v.ref)})]}):(0,e.jsxs)("div",{style:{marginTop:14},children:[(0,e.jsxs)("p",{className:"tb-sub",style:{margin:"0 0 10px"},children:[(0,e.jsxs)("b",{children:[h.LEAD_COPY.title,"."]})," ",h.LEAD_COPY.sub]}),(0,e.jsxs)("div",{className:"tb-fields",children:[(0,e.jsx)(m.Field,{id:"tb-l-name",label:"Full name",icon:(0,e.jsx)(g.User,{size:20,strokeWidth:2}),error:l.name,children:t=>(0,e.jsx)("input",{...t,autoComplete:"name",autoCapitalize:"words",maxLength:60,placeholder:"John Doe",value:o.name,onChange:t=>C("name",t.target.value)})}),(0,e.jsx)(m.Field,{id:"tb-l-phone",label:"Phone",icon:(0,e.jsx)(p.Phone,{size:20,strokeWidth:2}),error:l.phone,children:t=>(0,e.jsx)("input",{...t,type:"tel",inputMode:"tel",autoComplete:"tel",maxLength:20,placeholder:"0801 234 5678",value:o.phone,onChange:t=>C("phone",t.target.value)})}),(0,e.jsx)(m.Field,{id:"tb-l-what",label:"What you'd like",icon:(0,e.jsx)(c.ShoppingBag,{size:20,strokeWidth:2}),error:l.what,children:t=>(0,e.jsx)("input",{...t,maxLength:h.LEAD_LEN.what,placeholder:h.LEAD_COPY.whatPh,value:o.what,onChange:t=>C("what",t.target.value)})}),(0,e.jsx)(m.Field,{id:"tb-l-qty",label:"Quantity",icon:(0,e.jsx)(n.Hash,{size:20,strokeWidth:2}),error:l.qty,children:t=>(0,e.jsx)("input",{...t,inputMode:"numeric",maxLength:7,placeholder:h.LEAD_COPY.qtyPh,value:o.qty,onChange:t=>C("qty",t.target.value.replace(/[^\d,]/g,""))})}),(0,e.jsx)(m.Field,{id:"tb-l-area",label:"Delivery area",icon:(0,e.jsx)(s.MapPin,{size:20,strokeWidth:2}),error:l.area,children:t=>(0,e.jsx)("input",{...t,maxLength:h.LEAD_LEN.area,placeholder:h.LEAD_COPY.areaPh,value:o.area,onChange:t=>C("area",t.target.value)})}),(0,e.jsx)(j,{value:o.note,error:l.note,onChange:t=>C("note",t)})]}),w&&(0,e.jsxs)("div",{className:`tb-banner tb-${w.tone}`,style:{marginTop:12},role:"alert",children:[(0,e.jsx)(r.CircleAlert,{size:16,strokeWidth:2,"aria-hidden":!0}),(0,e.jsx)("span",{children:w.text})]}),(0,e.jsx)("button",{type:"button",className:`tb-btn tb-primary tb-full${x?" tb-busy":""}`,style:{marginTop:14},onClick:E,children:x?(0,e.jsx)(m.Busy,{label:h.LEAD_COPY.send}):h.LEAD_COPY.send})]})}function j({value:t,error:a,onChange:o}){return(0,e.jsxs)("div",{className:"tb-fw",children:[(0,e.jsx)("label",{className:"tb-sr",htmlFor:"tb-l-note",children:"Note"}),(0,e.jsxs)("div",{className:`tb-field tb-area${a?" tb-err":""}`,children:[(0,e.jsx)("span",{className:"tb-fi",children:(0,e.jsx)(b.MessageSquareText,{size:20,strokeWidth:2})}),(0,e.jsx)("textarea",{id:"tb-l-note",rows:3,maxLength:h.LEAD_LEN.note,placeholder:h.LEAD_COPY.notePh,value:t,onChange:t=>o(t.target.value),"aria-invalid":!!a})]}),a&&(0,e.jsxs)("div",{className:"tb-msg",role:"alert",children:[(0,e.jsx)(r.CircleAlert,{size:16,strokeWidth:2,"aria-hidden":!0}),(0,e.jsx)("span",{children:a})]})]})}t.s(["PoliciesScreen",0,function({at:t,orderRef:a}){let{partner:o,brand:r,back:i,still:n,dir:s,placed:b}=(0,y.useStore)();return(0,e.jsxs)("div",{className:(0,y.pageClass)(s,n),children:[(0,e.jsxs)("div",{className:"tb-hdr",children:[(0,e.jsx)(m.BackBtn,{onClick:i}),(0,e.jsx)("div",{className:"tb-mid",children:"Delivery & returns"}),(0,e.jsx)("span",{className:"tb-sp"})]}),(0,e.jsx)("div",{className:"tb-sc",children:(0,e.jsxs)("div",{className:"tb-wrap",style:{paddingTop:8},children:[(0,e.jsx)(k,{partner:o,brandName:r.name,orderRef:a??b?.ref??null,focusLarge:"large"===t}),(0,e.jsx)("div",{className:"tb-pad-end"})]})})]})},"PolicyBody",0,k,"PolicyLink",0,function({onClick:t,label:a="Delivery & returns"}){return(0,e.jsxs)("button",{type:"button",className:"tb-pollink",onClick:t,children:[(0,e.jsx)(x.Truck,{size:16,strokeWidth:2,"aria-hidden":!0}),a]})}])},51898,t=>{"use strict";var e=t.i(651523);let a=`
@font-face{font-family:"LL Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/inter/Inter-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:"LL Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/inter/Inter-latin-ext.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:"LL Inter Tight";font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/inter/InterTight-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:"LL Inter Tight";font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/inter/InterTight-latin-ext.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
`,o=`
.tbs{
  --vt-font-head:"LL Inter Tight","Inter Tight","LL Inter",Inter,system-ui,-apple-system,sans-serif;
  --vt-font-body:"LL Inter",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --vt-type-hero:700 38px/1.03 var(--vt-font-head);--vt-type-title:700 27px/1.12 var(--vt-font-head);--vt-type-lead:400 16px/1.5 var(--vt-font-body);
  --vt-type-sub:400 15px/1.45 var(--vt-font-body);--vt-type-input:500 17px/1 var(--vt-font-body);--vt-type-button:600 16px/1 var(--vt-font-body);
  --vt-type-msg:500 13.5px/1.4 var(--vt-font-body);
  --vt-gutter:18px;--vt-field-h:56px;--vt-btn-h:56px;--vt-btn-h-sm:40px;--vt-btn-h-text:44px;--vt-r-field:16px;--vt-r-panel:16px;--vt-ring:1.5px;
  --vt-ease:cubic-bezier(.2,.7,.2,1);--vt-ease-settle:cubic-bezier(.4,0,.2,1);
  --vt-on-image:rgba(0,0,0,.55);--vt-accent-lagos:#FFB98A;
  --tb-purple:#9C51B6;--tb-purple-deep:#7B3896;--tb-plum:#2A1630;
  --tb-blush-0:#FFFBFC;--tb-blush-1:#FFF4F7;--tb-blush-2:#FCE7EE;--tb-blush-3:#F6D3E0;--tb-rose:#E883A6;--tb-lilac:#EFE3F6;
  --tb-gold:#C49A52;--tb-gold-hi:#F2DCA4;--tb-gold-lo:#9C7638;
  --tb-gold-line:linear-gradient(90deg,rgba(196,154,82,0),#C49A52 18%,#F2DCA4 50%,#C49A52 82%,rgba(196,154,82,0));
  --tb-gold-ring:conic-gradient(from 210deg,#9C7638,#F2DCA4 18%,#C49A52 34%,#F7E7BE 52%,#A9813F 68%,#EDD29A 84%,#9C7638);
  --tb-stage:radial-gradient(120% 82% at 50% 42%,#2D1F27 0%,#170F14 50%,#0A0608 100%);
  --tb-aurora:linear-gradient(100deg,#F59CBE 0%,#D07AD0 48%,#9C51B6 100%);
  --tb-glow-focus:0 14px 34px -16px rgba(214,110,170,.6);
  --tb-blush-grad:linear-gradient(165deg,#FFF7FA 0%,#FCE6EE 52%,#F1E1F6 100%);
  --vt-bg:var(--tb-blush-1);--vt-sheet:#FFFFFF;--vt-raised:#FFFFFF;
  --vt-text:#1E1222;--vt-text-2:#4B3B50;--vt-text-3:#6D5D72;--vt-placeholder:rgba(30,18,34,.4);
  --vt-field:rgba(156,81,182,.06);--vt-field-focus:#FFFFFF;--vt-glass:rgba(30,18,34,.06);--vt-chip:rgba(30,18,34,.055);--vt-hairline:rgba(30,18,34,.09);
  --vt-solid:#1E1222;--vt-on-solid:#FFFFFF;--vt-error:#C42B3B;--vt-success:#15803D;--vt-advice:#A15C00;
  --vt-accent:var(--tb-purple);--vt-on-accent:#FFFFFF;--vt-dim:rgba(30,18,34,.46);
  --vt-safe-top:max(env(safe-area-inset-top),10px);--vt-safe-bottom:max(env(safe-area-inset-bottom),12px);
  position:relative;width:100%;height:100%;overflow:hidden;isolation:isolate;container-type:size;background:var(--vt-bg);color:var(--vt-text);
  font:400 16px/1.5 var(--vt-font-body);-webkit-font-smoothing:antialiased;color-scheme:light;text-align:left;user-select:none;-webkit-user-select:none;
}
/* (26 Oct 2026) Homecoming's own colours over the same store: paper and warm ink, the building's green for the accent,
   the murals' orange, teal and pink where TACHABeauty has its pinks and purples (lib/game/homecoming.ts HC_COLORS) */
.tbs.tb-p-homecoming{
  --tb-purple:#1f6e50;--tb-purple-deep:#164f3a;--tb-plum:#13100e;
  --tb-blush-0:#fffaf2;--tb-blush-1:#f5efe4;--tb-blush-2:#ebe3d5;--tb-blush-3:#d8ccb8;--tb-rose:#f26b3a;--tb-lilac:#e7f1ec;
  --tb-gold:#c9a227;--tb-gold-hi:#e8c766;--tb-gold-lo:#9c7a1c;
  --tb-gold-line:linear-gradient(90deg,rgba(242,107,58,0),#f26b3a 18%,#4fc1b5 50%,#f4a6b7 82%,rgba(244,166,183,0));
  --tb-stage:radial-gradient(120% 82% at 50% 42%,#24312b 0%,#13100e 55%,#0c0a09 100%);
  --tb-aurora:linear-gradient(100deg,#f26b3a 0%,#f4a6b7 48%,#4fc1b5 100%);
  --tb-glow-focus:0 14px 34px -16px rgba(31,110,80,.55);
  --tb-blush-grad:linear-gradient(165deg,#fffaf2 0%,#f5efe4 52%,#e7f1ec 100%);
  --vt-text:#17120f;--vt-text-2:#4b4038;--vt-text-3:#6b5f53;--vt-placeholder:rgba(23,18,15,.4);
  --vt-field:rgba(31,110,80,.06);--vt-glass:rgba(23,18,15,.06);--vt-chip:rgba(23,18,15,.055);--vt-hairline:rgba(23,18,15,.1);
  --vt-solid:#17120f;--vt-accent:#1f6e50;--vt-accent-lagos:#f26b3a;
}
.tbs.tb-p-homecoming :focus-visible{outline-color:#1f6e50}
.tbs.tb-lite{--vt-font-head:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--vt-font-body:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.tbs.tb-lite .tb-slide .tb-bb,.tbs.tb-lite .tb-pg,.tbs.tb-lite .tb-rise>*{animation:none!important}
.tbs *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.tbs button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit}
.tbs input{font:inherit;user-select:text;-webkit-user-select:text}
.tbs img{display:block;max-width:none}
.tbs a{color:inherit}
.tbs svg.tb-i{flex:none}
.tbs .tb-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.tbs :focus{outline:none}
.tbs :focus-visible{outline:2px solid var(--tb-purple);outline-offset:3px}
.tbs .tb-num{font-variant-numeric:tabular-nums}

/* pages */
.tbs .tb-pg{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--vt-bg);color:var(--vt-text);overflow:hidden;animation:tbPush .3s var(--vt-ease)}
.tbs .tb-pg.tb-back{animation-name:tbPushBack}
.tbs .tb-pg.tb-fadein{animation:tbFade .45s var(--vt-ease-settle)}
.tbs .tb-pg.tb-still{animation:none}
@keyframes tbPush{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes tbPushBack{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
@keyframes tbFade{from{opacity:0}to{opacity:1}}
.tbs .tb-pg.tb-blush{background:var(--tb-blush-grad)}
.tbs .tb-sc{flex:1;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;overscroll-behavior:contain;position:relative;-webkit-overflow-scrolling:touch}
.tbs .tb-sc::-webkit-scrollbar{display:none}
.tbs .tb-hdr{flex:none;height:calc(var(--vt-safe-top) + 52px);padding:var(--vt-safe-top) 8px 0;display:flex;align-items:center;gap:2px;position:relative;z-index:5;background:var(--vt-bg);transition:box-shadow .2s}
.tbs .tb-hdr.tb-edge{box-shadow:0 1px 0 var(--vt-hairline)}
.tbs .tb-pg.tb-blush .tb-hdr{background:transparent}
.tbs .tb-hdr.tb-float{position:absolute;left:0;right:0;top:0;background:none;transition:background .25s,box-shadow .25s}
.tbs .tb-hdr.tb-float .tb-ttl{opacity:0;transition:opacity .25s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tbs .tb-hdr.tb-float.tb-solid{background:var(--vt-bg);box-shadow:0 1px 0 var(--vt-hairline)}
.tbs .tb-hdr.tb-float.tb-solid .tb-ttl{opacity:1}
.tbs .tb-hdr.tb-float.tb-solid .tb-ib.tb-dk{background:var(--vt-glass);color:var(--vt-text)}
.tbs .tb-hdr.tb-float.tb-solid .tb-ib.tb-dk .tb-badge{box-shadow:0 0 0 2px var(--vt-bg)}
.tbs .tb-hdr .tb-mid{flex:1;display:flex;justify-content:center;align-items:center;min-width:0;font:700 17px/1 var(--vt-font-head);letter-spacing:-.01em}
.tbs .tb-hdr .tb-wm{height:24px;width:auto}
.tbs .tb-hdr .tb-sp{width:44px;flex:none}
.tbs .tb-ib{width:44px;height:44px;flex:none;border-radius:999px;display:grid;place-items:center;position:relative;transition:transform .2s var(--vt-ease),background .2s}
.tbs .tb-ib:active{transform:scale(.92)}
.tbs .tb-ib.tb-dk{background:rgba(0,0,0,.42);color:#fff}
.tbs .tb-ib .tb-badge{position:absolute;right:3px;top:4px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--tb-purple);color:#fff;font:700 11px/18px var(--vt-font-body);text-align:center;box-shadow:0 0 0 2px var(--vt-bg)}
.tbs .tb-ib.tb-dk .tb-badge{box-shadow:0 0 0 2px #120c10}
.tbs .tb-ib .tb-badge.tb-pop{animation:tbPop .45s var(--vt-ease)}
@keyframes tbPop{0%{transform:scale(.4)}60%{transform:scale(1.25)}100%{transform:scale(1)}}
.tbs .tb-wrap{padding:0 var(--vt-gutter)}
.tbs .tb-title{font:var(--vt-type-title);letter-spacing:-.024em;margin:0;color:var(--vt-text);text-wrap:balance}
.tbs .tb-hero-t{font:var(--vt-type-hero);letter-spacing:-.032em;margin:0;text-wrap:balance}
.tbs .tb-au{background:var(--tb-aurora);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-box-decoration-break:clone}
.tbs .tb-sub{font:var(--vt-type-sub);color:var(--vt-text-3);margin:8px 0 0}
.tbs .tb-lead{font:var(--vt-type-lead);color:var(--vt-text-2);margin:8px 0 0}
.tbs .tb-lbl{font:600 12px/1.2 var(--vt-font-body);color:var(--vt-text-3);margin:0 0 8px}
.tbs .tb-h3{font:700 19px/1.2 var(--vt-font-head);letter-spacing:-.015em;margin:0}
.tbs .tb-gold-line{height:1px;background:var(--tb-gold-line);border:0;margin:0}
.tbs .tb-foot{position:absolute;left:0;right:0;bottom:0;z-index:6;padding:12px 16px calc(var(--vt-safe-bottom) + 10px);background:var(--vt-bg)}
.tbs .tb-pg.tb-blush .tb-foot{background:#FBEEF4}
.tbs .tb-foot::before{content:"";position:absolute;left:0;right:0;top:-26px;height:26px;background:linear-gradient(to bottom,rgba(255,244,247,0),var(--vt-bg));pointer-events:none}
.tbs .tb-pg.tb-blush .tb-foot::before{background:linear-gradient(to bottom,rgba(251,238,244,0),#FBEEF4)}
.tbs .tb-pg.tb-night .tb-foot::before{background:linear-gradient(to bottom,rgba(0,0,0,0),#000)}
.tbs .tb-foot .tb-row{display:flex;gap:10px;align-items:center}
.tbs .tb-foot .tb-stack{display:flex;flex-direction:column;gap:6px}
.tbs .tb-pad-foot{height:calc(var(--vt-safe-bottom) + 100px)}
.tbs .tb-pad-end{height:calc(var(--vt-safe-bottom) + 24px)}

/* buttons */
.tbs .tb-btn{height:var(--vt-btn-h);border-radius:999px;font:var(--vt-type-button);display:flex;align-items:center;justify-content:center;gap:10px;padding:0 22px;transition:transform .2s var(--vt-ease),filter .2s,background .3s,opacity .2s;white-space:nowrap;position:relative;user-select:none;text-align:center}
.tbs .tb-btn:active{transform:scale(.97);filter:brightness(.88)}
.tbs .tb-btn.tb-full{width:100%}
.tbs .tb-btn.tb-grow{flex:1;min-width:0}
.tbs .tb-btn.tb-primary{background:var(--tb-purple);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}
.tbs .tb-btn.tb-soft{background:var(--vt-glass);color:var(--vt-text);box-shadow:inset 0 0 0 1px var(--vt-hairline)}
.tbs .tb-btn.tb-light{background:#F2F2F2;color:#0A0A0A}
.tbs .tb-btn.tb-accent{background:var(--vt-accent-lagos);color:#111}
.tbs .tb-btn.tb-text{height:var(--vt-btn-h-text);padding:0 12px;font:600 15px/1 var(--vt-font-body);color:var(--tb-purple-deep)}
.tbs .tb-pg.tb-night .tb-btn.tb-text{color:#fff}
.tbs .tb-btn.tb-text.tb-quiet{color:var(--vt-text-2)}
.tbs .tb-btn.tb-text.tb-danger{color:var(--vt-error)}
.tbs .tb-btn.tb-sm{height:var(--vt-btn-h-sm);padding:0 16px;font-size:14px}
.tbs .tb-btn.tb-inline{display:inline;height:auto;padding:0;font-size:inherit}
.tbs .tb-btn[aria-disabled="true"]{opacity:.4}
.tbs .tb-btn.tb-busy{pointer-events:none}
.tbs .tb-spin{animation:tbSpin .8s linear infinite}
@keyframes tbSpin{to{transform:rotate(360deg)}}
.tbs .tb-btn.tb-ok{background:var(--vt-success)!important;color:#fff}
.tbs .tb-btn.tb-ok .tb-chk path{stroke-dasharray:24;stroke-dashoffset:24;animation:tbDraw .4s var(--vt-ease) forwards}
@keyframes tbDraw{to{stroke-dashoffset:0}}
.tbs .tb-btn .tb-amt{font-variant-numeric:tabular-nums}

/* fields */
.tbs .tb-fields{display:flex;flex-direction:column;gap:10px}
.tbs .tb-fw{position:relative}
.tbs .tb-field{position:relative;height:var(--vt-field-h);border-radius:var(--vt-r-field);background:var(--vt-field);box-shadow:inset 0 0 0 1px var(--vt-hairline);display:flex;align-items:center;gap:12px;padding:0 16px;transition:background .2s,transform .2s var(--vt-ease),box-shadow .2s;cursor:text}
.tbs .tb-field::before{content:"";position:absolute;inset:-1.5px;border-radius:17.5px;padding:var(--vt-ring);background:var(--tb-aurora);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:0;transition:opacity .2s;pointer-events:none}
.tbs .tb-field .tb-fi{color:rgba(30,18,34,.42);transition:color .2s}
.tbs .tb-field input{flex:1;min-width:0;height:100%;border:0;background:none;outline:none;font:var(--vt-type-input);color:var(--vt-text);caret-color:var(--tb-purple);padding:0;margin:0;box-shadow:none;appearance:none;-webkit-appearance:none}
.tbs .tb-field input::placeholder{color:var(--vt-placeholder);opacity:1}
.tbs .tb-field.tb-focus{background:var(--vt-field-focus);transform:translateY(-1px);box-shadow:var(--tb-glow-focus)}
.tbs .tb-field.tb-focus::before{opacity:1}
.tbs .tb-field.tb-focus .tb-fi{color:var(--tb-purple)}
.tbs .tb-field.tb-err{box-shadow:inset 0 0 0 1px var(--vt-error)}
.tbs .tb-field.tb-err .tb-fi{color:var(--vt-error)}
.tbs .tb-field.tb-err.tb-focus{box-shadow:inset 0 0 0 1px var(--vt-error),var(--tb-glow-focus)}
.tbs .tb-field.tb-err.tb-focus::before{opacity:0}
.tbs .tb-field .tb-okc{color:var(--vt-success);display:none}
.tbs .tb-field.tb-valid .tb-okc{display:block;animation:tbFade .2s}
.tbs .tb-field.tb-pick{cursor:pointer;user-select:none;text-align:left;width:100%}
.tbs .tb-field.tb-pick .tb-val{flex:1;min-width:0;font:var(--vt-type-input);color:var(--vt-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tbs .tb-field.tb-pick .tb-val.tb-ph{color:var(--vt-placeholder)}
.tbs .tb-field .tb-fee{font:600 14px/1 var(--vt-font-body);color:var(--tb-purple-deep);background:var(--tb-lilac);padding:7px 10px;border-radius:999px;white-space:nowrap}
.tbs .tb-field .tb-chev{color:rgba(30,18,34,.42)}
.tbs .tb-msg{display:flex;gap:8px;align-items:flex-start;font:var(--vt-type-msg);margin:9px 2px 0;color:var(--vt-error);animation:tbMsgIn .2s var(--vt-ease)}
.tbs .tb-msg svg{margin-top:1px}
.tbs .tb-msg.tb-good{color:var(--vt-success)}
@keyframes tbMsgIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}

/* tags, panels */
.tbs .tb-tag{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;font:600 11.5px/1 var(--vt-font-body);white-space:nowrap;flex:none;font-style:normal}
.tbs .tb-tag.tb-onimg{background:var(--vt-on-image);color:#fff}
.tbs .tb-tag.tb-off{background:var(--tb-purple);color:#fff}
.tbs .tb-tag.tb-soon{background:var(--tb-lilac);color:#5B2471}
.tbs .tb-tag.tb-money{background:#FFF1D6;color:#7A4A00}
.tbs .tb-st-art .tb-tag.tb-soon{background:rgba(255,255,255,.92)}
.tbs .tb-panel{background:#fff;border-radius:var(--vt-r-panel);box-shadow:inset 0 0 0 1px var(--vt-hairline)}

/* product tiles */
.tbs .tb-tile{position:relative;border-radius:16px;overflow:hidden;background:var(--tb-stage);isolation:isolate}
.tbs .tb-tile::after{content:"";position:absolute;left:12%;right:12%;bottom:6%;height:22%;background:radial-gradient(closest-side,rgba(247,190,214,.2),rgba(247,190,214,0));z-index:-1}
.tbs .tb-tile>img{position:absolute;inset:6% 7%;width:86%;height:88%;object-fit:contain}
.tbs .tb-tile.tb-noimg{background:linear-gradient(155deg,#FDEBF1 0%,#F7D6E3 48%,#EEDCF5 100%)}
.tbs .tb-tile.tb-noimg::after{display:none}
.tbs .tb-tile.tb-noimg::before{content:"";position:absolute;inset:8px;border-radius:11px;box-shadow:inset 0 0 0 1px rgba(196,154,82,.55);pointer-events:none}
.tbs .tb-tile.tb-noimg>img{inset:22% 26% 30%;width:48%;height:48%}
.tbs .tb-tile.tb-noimg .tb-cap{position:absolute;left:0;right:0;bottom:12%;text-align:center;font:600 11px/1 var(--vt-font-body);color:rgba(123,56,150,.7);letter-spacing:.01em}
.tbs .tb-tile .tb-ttags{position:absolute;left:8px;top:8px;right:8px;display:flex;gap:5px;flex-wrap:wrap;z-index:2}
.tbs .tb-tile.tb-oos>img{opacity:.38;filter:saturate(.5)}
.tbs .tb-tile.tb-oos .tb-cap{display:none}
.tbs .tb-tile.tb-mini.tb-noimg>img{inset:20%;width:60%;height:60%}
.tbs .tb-tile.tb-mini.tb-noimg .tb-cap,.tbs .tb-tile.tb-mini.tb-noimg::before{display:none}
.tbs .tb-skel{background:linear-gradient(100deg,rgba(30,18,34,.05) 30%,rgba(30,18,34,.09) 50%,rgba(30,18,34,.05) 70%);background-size:300% 100%;animation:tbShim 1.4s linear infinite;border-radius:16px}
@keyframes tbShim{from{background-position:100% 0}to{background-position:0 0}}

/* HQ arrival */
.tbs .tb-hq-art{position:absolute;left:0;right:0;top:0;height:clamp(330px,54cqh,440px);overflow:hidden}
.tbs .tb-hq-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%;transform-origin:50% 40%;animation:tbKb 9s linear both}
.tbs .tb-hq-art img.tb-alt{opacity:0;object-position:50% 34%;transition:opacity .9s var(--vt-ease-settle)}
.tbs .tb-hq-art.tb-two img.tb-alt{opacity:1;animation:tbKb 9s linear both}
@keyframes tbKb{from{transform:scale(1.06)}to{transform:scale(1)}}
.tbs .tb-hq-art::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.34) 0,rgba(0,0,0,0) 120px),linear-gradient(0deg,#FFF4F7 0%,rgba(255,244,247,.9) 9%,rgba(255,244,247,0) 34%)}
.tbs .tb-hq-body{position:relative;z-index:1;margin-top:clamp(250px,43cqh,350px);display:flex;flex-direction:column;align-items:center;padding:0 16px calc(var(--vt-safe-bottom) + 16px)}
.tbs .tb-hq-body h1{margin:12px 0 0;text-align:center;font-size:29px}
.tbs .tb-hq-body .tb-lead{text-align:center;margin-top:6px;color:var(--vt-text-3)}
.tbs .tb-seal{width:84px;height:84px;border-radius:50%;padding:2px;background:var(--tb-gold-ring);flex:none;position:relative}
.tbs .tb-seal>div{width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 50% 35%,#fff,#FFF2F7 70%);display:grid;place-items:center}
.tbs .tb-seal img{width:62%;height:auto}
.tbs .tb-seal.tb-lg{width:112px;height:112px;padding:2.5px}
.tbs .tb-seal .tb-bdg{position:absolute;right:-2px;bottom:2px;width:32px;height:32px;border-radius:50%;background:var(--tb-purple);color:#fff;display:grid;place-items:center;box-shadow:0 0 0 3px #FFF4F7}
.tbs .tb-doors{display:flex;gap:11px;width:100%;margin-top:16px}
.tbs .tb-door{flex:1;min-width:0;text-align:left;display:flex;flex-direction:column;border-radius:84px 84px 18px 18px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);padding:6px 6px 0;transition:transform .2s var(--vt-ease)}
.tbs .tb-door:active{transform:scale(.97)}
.tbs .tb-door[aria-disabled="true"]{cursor:default}
.tbs .tb-door[aria-disabled="true"]:active{transform:none}
.tbs .tb-door .tb-arch{position:relative;height:128px;border-radius:78px 78px 12px 12px;overflow:hidden;background:#000}
.tbs .tb-door .tb-arch img{width:100%;height:100%;object-fit:cover}
.tbs .tb-door .tb-arch::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(242,220,164,.7)}
.tbs .tb-door .tb-dt{padding:10px 8px 12px}
.tbs .tb-door .tb-dt b{display:block;font:700 15.5px/1.2 var(--vt-font-head);letter-spacing:-.015em;white-space:normal}
.tbs .tb-door .tb-dt span{display:block;font:400 13px/1.35 var(--vt-font-body);color:var(--vt-text-3);margin-top:4px}
.tbs .tb-door .tb-dt .tb-tag{margin-top:9px}
.tbs .tb-door.tb-solo{border-radius:172px 172px 20px 20px}
.tbs .tb-door.tb-solo .tb-arch{height:174px;border-radius:166px 166px 14px 14px}
.tbs .tb-door.tb-solo .tb-dt{display:grid;grid-template-columns:auto auto;justify-content:center;align-items:center;column-gap:10px;text-align:center}
.tbs .tb-door.tb-solo .tb-dt b{grid-column:1;grid-row:1}
.tbs .tb-door.tb-solo .tb-dt span{grid-column:1/-1;grid-row:2}
.tbs .tb-door.tb-solo .tb-dt .tb-tag{margin:0;grid-column:2;grid-row:1}

/* shop home */
.tbs .tb-hero{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 16px 0;scrollbar-width:none}
.tbs .tb-hero::-webkit-scrollbar{display:none}
.tbs .tb-slide{flex:none;width:100%;height:206px;border-radius:22px;overflow:hidden;scroll-snap-align:center;position:relative;text-align:left;background:#F7D6E5;display:block}
.tbs .tb-slide .tb-bb{position:absolute;inset:0;background-position:40% 50%;background-size:auto 100%;background-repeat:no-repeat;animation:tbPan 14s ease-in-out infinite alternate}
@keyframes tbPan{from{background-position:24% 50%}to{background-position:58% 50%}}
.tbs .tb-slide::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(242,220,164,.55);pointer-events:none}
.tbs .tb-slide.tb-split{display:flex;background:var(--tb-blush-grad)}
.tbs .tb-slide.tb-split .tb-pic{width:47%;height:100%;flex:none;overflow:hidden}
.tbs .tb-slide.tb-split .tb-pic img{width:100%;height:100%;object-fit:cover}
.tbs .tb-slide.tb-split .tb-pic.tb-stagepic{background:var(--tb-stage);display:grid;place-items:center}
.tbs .tb-slide.tb-split .tb-pic.tb-stagepic img{width:92%;height:auto}
.tbs .tb-slide.tb-split .tb-tx{flex:1;padding:18px 16px 16px;display:flex;flex-direction:column;min-width:0}
.tbs .tb-slide.tb-split .tb-tx em{font-style:normal;font:600 13.5px/1.4 var(--vt-font-body);color:var(--tb-purple-deep)}
.tbs .tb-slide.tb-split .tb-tx b{font:700 21px/1.12 var(--vt-font-head);letter-spacing:-.02em;margin-top:2px;text-wrap:balance}
.tbs .tb-slide.tb-split .tb-tx span{font:400 13.5px/1.4 var(--vt-font-body);color:var(--vt-text-3);margin-top:6px}
.tbs .tb-slide.tb-split .tb-tx i{font-style:normal;margin-top:auto;display:inline-flex;align-items:center;gap:6px;font:600 14px/1 var(--vt-font-body);color:var(--tb-purple-deep)}
.tbs .tb-dots{display:flex;justify-content:center;gap:6px;margin:10px 0 0}
.tbs .tb-dots i{width:7px;height:7px;border-radius:999px;background:rgba(30,18,34,.16);transition:width .3s var(--vt-ease),background .3s}
.tbs .tb-dots i.tb-on{width:22px;background:var(--tb-purple)}
.tbs .tb-colls{display:flex;justify-content:space-between;padding:16px 16px 4px}
.tbs .tb-coll{width:76px;display:flex;flex-direction:column;align-items:center;gap:7px;transition:transform .2s var(--vt-ease)}
.tbs .tb-coll:active{transform:scale(.95)}
.tbs .tb-coll .tb-arch{width:76px;height:90px;border-radius:38px 38px 16px 16px;background:var(--tb-stage);position:relative;overflow:hidden}
.tbs .tb-coll .tb-arch img{position:absolute;inset:8% 8% 6%;width:84%;height:86%;object-fit:contain}
.tbs .tb-coll .tb-arch::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(242,220,164,.38);transition:box-shadow .2s}
.tbs .tb-coll.tb-on .tb-arch::after{box-shadow:inset 0 0 0 2px var(--tb-purple),inset 0 0 0 5px var(--tb-blush-1)}
.tbs .tb-coll span{font:600 12.5px/1.15 var(--vt-font-body);color:var(--vt-text-2);text-align:center;white-space:nowrap}
.tbs .tb-coll.tb-on span{color:var(--tb-purple-deep)}
.tbs .tb-sec{display:flex;align-items:baseline;justify-content:space-between;padding:22px 18px 12px}
.tbs .tb-sec small{font:500 13px/1 var(--vt-font-body);color:var(--vt-text-3)}
.tbs .tb-sec.tb-inrow{grid-column:1/-1;padding:6px 2px 0}
.tbs .tb-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px 11px;padding:0 16px}
.tbs .tb-card{display:flex;flex-direction:column;text-align:left;gap:0;transition:transform .25s var(--vt-ease);min-width:0}
.tbs .tb-card:active{transform:scale(.97)}
@media (hover:hover){.tbs .tb-card:not(.tb-oos):hover{transform:translateY(-3px)}}
.tbs .tb-card .tb-tile{height:178px}
.tbs .tb-card .tb-nm{font:600 14.5px/1.3 var(--vt-font-body);margin:10px 2px 0;color:var(--vt-text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.tbs .tb-card .tb-pr{display:flex;align-items:baseline;gap:7px;margin:5px 2px 0;font:700 15px/1.2 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-card .tb-pr s{font-weight:500;font-size:13px;color:var(--vt-text-3)}
.tbs .tb-card .tb-meta{display:flex;align-items:center;gap:8px;margin:8px 2px 0;min-height:14px}
.tbs .tb-sd{display:flex;gap:4px;align-items:center}
.tbs .tb-sd i{width:12px;height:12px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12);flex:none}
.tbs .tb-sd em{font:600 11px/1 var(--vt-font-body);font-style:normal;color:var(--vt-text-3);margin-left:2px}
.tbs .tb-stk{font:600 12px/1 var(--vt-font-body);display:inline-flex;align-items:center;gap:5px;color:var(--vt-text-3);white-space:nowrap}
.tbs .tb-stk::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.tbs .tb-stk.tb-in{color:var(--vt-success)}
.tbs .tb-stk.tb-low{color:var(--vt-advice)}
.tbs .tb-card.tb-oos{cursor:default}
.tbs .tb-card.tb-oos .tb-nm,.tbs .tb-card.tb-oos .tb-pr{opacity:.55}
.tbs .tb-card.tb-oos:active{transform:none}
.tbs .tb-oos-chip{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:2}
.tbs .tb-looks{display:flex;gap:10px;overflow-x:auto;padding:0 16px 4px;scrollbar-width:none;grid-column:1/-1;margin:2px -16px 0}
.tbs .tb-looks::-webkit-scrollbar{display:none}
.tbs .tb-lookc{flex:none;width:148px;text-align:left}
.tbs .tb-lookc .tb-pic{height:196px;border-radius:16px;overflow:hidden;position:relative}
.tbs .tb-lookc .tb-pic img{width:100%;height:100%;object-fit:cover}
.tbs .tb-lookc b{display:block;font:600 14px/1.3 var(--vt-font-body);margin:9px 2px 0}
.tbs .tb-lookc span{display:block;font:400 12.5px/1.3 var(--vt-font-body);color:var(--vt-text-3);margin:2px 2px 0}
.tbs .tb-signoff{display:flex;flex-direction:column;align-items:center;text-align:center;padding:34px 30px 0}
.tbs .tb-signoff hr{width:100%;margin-bottom:28px}
.tbs .tb-signoff img{width:150px;height:120px;object-fit:contain}
.tbs .tb-signoff p{font:600 15px/1.3 var(--vt-font-body);color:var(--tb-purple-deep);margin:14px 0 0}
.tbs .tb-signoff span{display:inline-flex;align-items:center;gap:6px;font:500 13px/1.3 var(--vt-font-body);color:var(--vt-text-3);margin-top:8px}
.tbs .tb-signoff svg{color:var(--tb-purple)}
.tbs .tb-empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:40px 30px}

/* product detail */
.tbs .tb-stage{position:relative;height:424px;flex:none;background:var(--tb-stage);overflow:hidden}
.tbs .tb-stage .tb-glow{position:absolute;left:8%;right:8%;bottom:56px;height:46%;-webkit-mask:radial-gradient(closest-side,#000 0%,rgba(0,0,0,.45) 55%,transparent 100%);mask:radial-gradient(closest-side,#000 0%,rgba(0,0,0,.45) 55%,transparent 100%);opacity:.32;transition:background-color .6s var(--vt-ease-settle)}
.tbs .tb-stage .tb-floor{position:absolute;left:18%;right:18%;bottom:64px;height:26px;background:radial-gradient(closest-side,rgba(0,0,0,.6),transparent)}
.tbs .tb-gal{position:absolute;left:0;right:0;top:calc(var(--vt-safe-top) + 26px);bottom:72px;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;transition:opacity .22s var(--vt-ease-settle),transform .5s var(--vt-ease)}
.tbs .tb-gal::-webkit-scrollbar{display:none}
.tbs .tb-gal.tb-fade{opacity:0;transform:scale(.985)}
.tbs .tb-gal>div{flex:none;width:100%;height:100%;scroll-snap-align:start;display:grid;place-items:center}
.tbs .tb-gal>div>img{width:84%;height:100%;object-fit:contain}
.tbs .tb-gal .tb-tile.tb-noimg{width:240px;height:262px;border-radius:22px}
.tbs .tb-stage .tb-gdots{position:absolute;left:0;right:0;bottom:48px;display:flex;justify-content:center;gap:6px}
.tbs .tb-stage .tb-gdots i{width:6px;height:6px;border-radius:999px;background:rgba(255,255,255,.3);transition:width .3s var(--vt-ease),background .3s}
.tbs .tb-stage .tb-gdots i.tb-on{width:18px;background:#fff}
.tbs .tb-stage .tb-stag{position:absolute;left:16px;bottom:42px;display:flex;gap:6px}
.tbs .tb-pdp{position:relative;margin-top:-28px;border-radius:28px 28px 0 0;background:var(--vt-bg);padding:22px var(--vt-gutter) 0;z-index:2}
.tbs .tb-pdp::before{content:"";position:absolute;left:50%;top:0;width:120px;height:1px;margin-left:-60px;background:var(--tb-gold-line)}
.tbs .tb-pdp .tb-nmrow{display:flex;align-items:flex-start;gap:10px;justify-content:space-between}
.tbs .tb-pdp .tb-pnm{font:700 25px/1.12 var(--vt-font-head);letter-spacing:-.022em;margin:0;text-wrap:balance}
.tbs .tb-pdp .tb-prow{display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap}
.tbs .tb-pdp .tb-price{font:700 21px/1 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-pdp .tb-price s{font:500 15px/1 var(--vt-font-body);color:var(--vt-text-3);margin-left:6px}
.tbs .tb-pdp .tb-prow .tb-stk{margin-left:0}
.tbs .tb-shd{margin-top:20px}
.tbs .tb-shd .tb-lbl b{color:var(--vt-text);font-weight:600}
.tbs .tb-sws{display:flex;gap:10px;overflow-x:auto;padding:4px 18px 6px;margin:0 -18px;scrollbar-width:none}
.tbs .tb-sws::-webkit-scrollbar{display:none}
.tbs .tb-sw{width:44px;height:44px;border-radius:50%;flex:none;position:relative;background:var(--c);box-shadow:inset 0 0 0 1px rgba(0,0,0,.1);transition:transform .2s var(--vt-ease)}
.tbs .tb-sw:active{transform:scale(.92)}
.tbs .tb-sw.tb-two{background:linear-gradient(180deg,var(--c) 0 50%,var(--c2) 50% 100%)}
.tbs .tb-sw.tb-clear{background:radial-gradient(circle at 34% 30%,#fff 0,#F4EFF2 40%,#DCD3D8 100%)}
.tbs .tb-sw.tb-on{box-shadow:inset 0 0 0 2px var(--tb-purple),inset 0 0 0 5px var(--vt-bg)}
.tbs .tb-sw .tb-ck{position:absolute;inset:0;display:none;place-items:center;color:var(--ck,#fff)}
.tbs .tb-sw.tb-on .tb-ck{display:grid}
.tbs .tb-sw.tb-na::after{content:"";position:absolute;left:50%;top:7px;bottom:7px;width:2px;margin-left:-1px;background:rgba(30,18,34,.55);transform:rotate(45deg);border-radius:2px}
.tbs .tb-sw.tb-na{opacity:.6}
.tbs .tb-plate{display:flex;gap:12px;align-items:center;margin-top:20px;padding:12px 14px;border-radius:16px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);position:relative;overflow:hidden}
.tbs .tb-plate::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:2px;border-radius:2px;background:linear-gradient(180deg,#F2DCA4,#C49A52)}
.tbs .tb-plate .tb-orb{width:40px;height:40px;border-radius:50%;background:var(--tb-lilac);color:var(--tb-purple-deep);display:grid;place-items:center;flex:none}
.tbs .tb-plate b{display:block;font:600 14.5px/1.3 var(--vt-font-body)}
.tbs .tb-plate span{display:block;font:400 13px/1.35 var(--vt-font-body);color:var(--vt-text-3);margin-top:2px}
.tbs .tb-desc{font:400 15px/1.55 var(--vt-font-body);color:var(--vt-text-2);margin:18px 0 0}
.tbs .tb-facts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.tbs .tb-fact{height:32px;padding:0 12px;border-radius:999px;background:var(--vt-chip);display:inline-flex;align-items:center;gap:6px;font:600 13px/1 var(--vt-font-body);color:var(--vt-text-2)}
.tbs .tb-fact svg{color:var(--tb-purple)}
.tbs .tb-lookstrip{display:flex;gap:8px;overflow-x:auto;margin:0 -18px;padding:0 18px;scrollbar-width:none}
.tbs .tb-lookstrip::-webkit-scrollbar{display:none}
.tbs .tb-lookstrip img{width:104px;height:138px;border-radius:14px;object-fit:cover;flex:none}
.tbs .tb-step{display:flex;align-items:center;height:56px;border-radius:999px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);flex:none}
.tbs .tb-step button{width:44px;height:56px;display:grid;place-items:center;color:var(--vt-text);transition:opacity .2s}
.tbs .tb-step button[aria-disabled="true"]{opacity:.3}
.tbs .tb-step output{min-width:24px;text-align:center;font:700 17px/1 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-step.tb-sm{height:38px}
.tbs .tb-step.tb-sm button{width:38px;height:38px}
.tbs .tb-step.tb-sm output{min-width:20px;font-size:15px}
.tbs .tb-capmsg{margin:0 0 10px;text-align:center;font:var(--vt-type-msg);color:var(--vt-advice);display:flex;justify-content:center;gap:6px;align-items:center;animation:tbMsgIn .2s var(--vt-ease)}
.tbs .tb-capmsg.tb-quiet{color:var(--vt-text-3)}
.tbs .tb-fly{position:absolute;z-index:80;width:64px;height:64px;border-radius:50%;background:var(--tb-stage);overflow:hidden;pointer-events:none;box-shadow:0 0 0 2px rgba(242,220,164,.8)}
.tbs .tb-fly img{width:100%;height:100%;object-fit:contain;padding:6px}

/* bag */
.tbs .tb-lines{display:flex;flex-direction:column;gap:10px}
.tbs .tb-line{display:flex;gap:12px;padding:10px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);transition:opacity .3s,transform .3s var(--vt-ease)}
.tbs .tb-line .tb-tile{width:80px;height:92px;flex:none;border-radius:12px}
.tbs .tb-line .tb-tile.tb-noimg>img{inset:24% 18% 30%;width:64%;height:46%}
.tbs .tb-line .tb-tile.tb-noimg .tb-cap{display:none}
.tbs .tb-line .tb-tile.tb-noimg::before{inset:5px;border-radius:8px}
.tbs .tb-line .tb-bd{flex:1;min-width:0;display:flex;flex-direction:column}
.tbs .tb-line .tb-t1{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
.tbs .tb-line .tb-t1 b{font:600 15px/1.25 var(--vt-font-body)}
.tbs .tb-line .tb-t1 .tb-amt{font:700 15px/1.25 var(--vt-font-body);font-variant-numeric:tabular-nums;white-space:nowrap}
.tbs .tb-shade{display:flex;align-items:center;gap:6px;font:500 13px/1.2 var(--vt-font-body);color:var(--vt-text-3);margin-top:4px}
.tbs .tb-shade i{width:11px;height:11px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12);flex:none}
.tbs .tb-shade.tb-was{color:var(--tb-purple-deep)}
.tbs .tb-shade.tb-was s{color:var(--vt-text-3)}
.tbs .tb-line .tb-t3{display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:8px}
.tbs .tb-line .tb-rm{display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 6px;font:600 13.5px/1 var(--vt-font-body);color:var(--vt-text-3)}
.tbs .tb-line.tb-bad{box-shadow:inset 0 0 0 1px var(--vt-error)}
.tbs .tb-line-wrap .tb-msg{margin:8px 4px 0}
.tbs .tb-gone{display:flex;align-items:center;gap:10px;height:52px;padding:0 6px 0 16px;border-radius:16px;background:var(--vt-chip);font:500 14px/1.2 var(--vt-font-body);color:var(--vt-text-2);animation:tbFade .25s}
.tbs .tb-gone span{flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.tbs .tb-sum{margin-top:16px;padding:6px 16px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline)}
.tbs .tb-sum .tb-r{display:flex;justify-content:space-between;gap:12px;padding:9px 0;font:500 14.5px/1.35 var(--vt-font-body);color:var(--vt-text-2)}
.tbs .tb-sum .tb-r b{font-weight:600;color:var(--vt-text);font-variant-numeric:tabular-nums;white-space:nowrap}
.tbs .tb-sum .tb-r.tb-disc b{color:var(--tb-purple-deep)}
.tbs .tb-sum .tb-r.tb-muted b{font-weight:500;color:var(--vt-text-3);white-space:normal;text-align:right}
.tbs .tb-sum .tb-r.tb-tot{border-top:1px solid var(--vt-hairline);margin-top:4px;padding-top:13px;padding-bottom:12px;font:700 16px/1.2 var(--vt-font-body);color:var(--vt-text);align-items:center}
.tbs .tb-sum .tb-r.tb-tot b{font:700 21px/1 var(--vt-font-body)}
.tbs .tb-sum .tb-r.tb-tot s{font:500 14px/1 var(--vt-font-body);color:var(--vt-text-3);margin-right:8px}
.tbs .tb-sum .tb-items{display:flex;flex-direction:column;gap:10px;padding:12px 0 10px;border-bottom:1px solid var(--vt-hairline);margin-bottom:4px}
.tbs .tb-sum .tb-it{display:flex;align-items:center;gap:10px}
.tbs .tb-sum .tb-it .tb-tile{width:42px;height:46px;border-radius:10px;flex:none}
.tbs .tb-sum .tb-it>span{flex:1;min-width:0;font:500 14px/1.3 var(--vt-font-body);color:var(--vt-text-2)}
.tbs .tb-sum .tb-it>span small{display:block;font-size:12.5px;color:var(--vt-text-3)}
.tbs .tb-sum .tb-it>b{font:600 14px/1 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-bagnote{display:flex;align-items:center;gap:7px;margin:0 2px 14px;font:500 14px/1.3 var(--vt-font-body);color:var(--vt-text-3)}
.tbs .tb-bagnote svg{color:var(--tb-purple)}
.tbs .tb-banner{display:flex;gap:10px;align-items:flex-start;padding:13px 14px;border-radius:16px;font:var(--vt-type-msg);animation:tbMsgIn .25s var(--vt-ease)}
.tbs .tb-banner svg{margin-top:1px;flex:none}
.tbs .tb-banner.tb-advice{background:#FFF3DC;color:#7A4600}
.tbs .tb-banner.tb-info{background:var(--tb-lilac);color:#5B2471}
.tbs .tb-banner.tb-err{background:#FDE7EA;color:#9E1D2E}
.tbs .tb-banner b,.tbs .tb-banner a{font-weight:700}

/* checkout */
.tbs .tb-qbar{flex:1;display:flex;gap:5px;padding:0 10px;align-items:center}
.tbs .tb-qbar i{flex:1;height:5px;border-radius:999px;background:rgba(30,18,34,.1);overflow:hidden;position:relative}
.tbs .tb-qbar i.tb-done{background:var(--tb-aurora)}
.tbs .tb-qbar i.tb-cur::after{content:"";position:absolute;inset:0;width:45%;border-radius:inherit;background:var(--tb-aurora);animation:tbBreathe 1.8s ease-in-out infinite}
@keyframes tbBreathe{0%,100%{opacity:.55}50%{opacity:1}}
.tbs .tb-qlbl{width:44px;font:600 12px/1 var(--vt-font-body);color:var(--vt-text-3);text-align:center}
.tbs .tb-rcpt{display:flex;align-items:center;gap:10px;margin-top:18px;padding:0 14px;height:48px;border-radius:14px;background:var(--vt-chip);font:500 14px/1.2 var(--vt-font-body);color:var(--vt-text-2)}
.tbs .tb-rcpt>svg{color:var(--tb-purple)}
.tbs .tb-rcpt span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tbs .tb-rcpt em{font-style:normal;display:inline-flex;align-items:center;gap:5px;color:var(--vt-success);font-weight:600;font-size:13px}
.tbs .tb-ndpa{display:flex;gap:8px;align-items:flex-start;font:400 13px/1.4 var(--vt-font-body);color:var(--vt-text-3);margin:14px 2px 0}
.tbs .tb-ndpa svg{margin-top:1px;color:var(--tb-purple)}
.tbs .tb-paynote{display:flex;gap:8px;align-items:center;justify-content:center;font:500 13px/1.35 var(--vt-font-body);color:var(--vt-text-3);margin:14px 0 0;text-align:center}
.tbs .tb-code{display:flex;gap:8px;justify-content:space-between;position:relative}
.tbs .tb-code i{width:48px;height:58px;border-radius:14px;background:var(--vt-field);box-shadow:inset 0 0 0 1px var(--vt-hairline);display:grid;place-items:center;font:700 24px/1 var(--vt-font-body);font-style:normal;color:var(--vt-text);font-variant-numeric:tabular-nums;position:relative;transition:background .2s,box-shadow .2s,transform .2s var(--vt-ease)}
.tbs .tb-code i.tb-cur{background:#fff;transform:translateY(-1px);box-shadow:var(--tb-glow-focus)}
.tbs .tb-code i.tb-cur::before{content:"";position:absolute;inset:-1.5px;border-radius:15.5px;padding:1.5px;background:var(--tb-aurora);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.tbs .tb-code i.tb-cur:empty::after{content:"";width:2px;height:26px;background:var(--tb-purple);animation:tbBlink 1s steps(1) infinite}
@keyframes tbBlink{50%{opacity:0}}
.tbs .tb-code.tb-err i{box-shadow:inset 0 0 0 1px var(--vt-error)}
.tbs .tb-code.tb-ok i{box-shadow:inset 0 0 0 1px var(--vt-success);background:#EAF7EF;color:#15652F}
.tbs .tb-codein{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;border:0;padding:0;background:none;color:transparent;caret-color:transparent}

/* the delivery area picker (inside the store: a panel, not a pop-up) */
.tbs .tb-dim{position:absolute;inset:0;z-index:40;background:var(--vt-dim);opacity:0;pointer-events:none;transition:opacity .42s var(--vt-ease)}
.tbs .tb-dim.tb-on{opacity:1;pointer-events:auto}
.tbs .tb-sheet{position:absolute;left:0;right:0;bottom:0;top:calc(var(--vt-safe-top) + 10px);z-index:41;background:var(--vt-sheet);border-radius:28px 28px 0 0;transform:translateY(102%);transition:transform .42s var(--vt-ease);display:flex;flex-direction:column;overflow:hidden;color:var(--vt-text);visibility:hidden}
.tbs .tb-sheet.tb-on{transform:none;visibility:visible}
.tbs .tb-grab{width:38px;height:5px;border-radius:3px;background:rgba(30,18,34,.18);margin:8px auto 0;flex:none}
.tbs .tb-shd-hd{display:flex;align-items:center;justify-content:space-between;padding:6px 8px 0 18px;flex:none}
.tbs .tb-shd-hd h2{font:700 22px/1.2 var(--vt-font-head);letter-spacing:-.02em;margin:0}
.tbs .tb-shd-sub{font:400 14px/1.4 var(--vt-font-body);color:var(--vt-text-3);margin:2px 18px 12px;flex:none}
.tbs .tb-shd-search{padding:0 16px 8px;flex:none}
.tbs .tb-shd-search .tb-field{height:48px;border-radius:14px}
.tbs .tb-shd-search .tb-field::before{border-radius:15.5px}
.tbs .tb-shd-list{flex:1;overflow-y:auto;scrollbar-width:none;padding-bottom:calc(var(--vt-safe-bottom) + 10px);overscroll-behavior:contain}
.tbs .tb-shd-list::-webkit-scrollbar{display:none}
.tbs .tb-zg{position:sticky;top:0;z-index:2;display:flex;align-items:baseline;justify-content:space-between;padding:14px 18px 8px;background:var(--vt-sheet)}
.tbs .tb-zg::after{content:"";position:absolute;left:18px;right:18px;bottom:0;height:1px;background:var(--tb-gold-line);opacity:.7}
.tbs .tb-zg b{font:700 17px/1 var(--vt-font-head);letter-spacing:-.01em;color:var(--tb-purple-deep)}
.tbs .tb-zg b small{font:500 13px/1 var(--vt-font-body);color:var(--vt-text-3);margin-left:6px}
.tbs .tb-zg span{font:500 12.5px/1 var(--vt-font-body);color:var(--vt-text-3)}
.tbs .tb-zr{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:0 18px;text-align:left;position:relative;transition:background .15s}
.tbs .tb-zr:active{background:var(--vt-chip)}
.tbs .tb-zr+.tb-zr::before{content:"";position:absolute;left:18px;right:18px;top:0;height:1px;background:var(--vt-hairline)}
.tbs .tb-zr span{flex:1;min-width:0;font:500 16px/1.25 var(--vt-font-body)}
.tbs .tb-zr mark{background:none;color:var(--tb-purple-deep);font-weight:700}
.tbs .tb-zr .tb-ck{color:var(--tb-purple);display:none}
.tbs .tb-zr.tb-on{background:rgba(156,81,182,.07)}
.tbs .tb-zr.tb-on .tb-ck{display:block}
.tbs .tb-nores{display:flex;flex-direction:column;align-items:center;text-align:center;padding:48px 32px}
.tbs .tb-nores .tb-orb{width:60px;height:60px;border-radius:50%;background:var(--tb-lilac);color:var(--tb-purple-deep);display:grid;place-items:center;margin-bottom:14px}
.tbs .tb-nores b{font:700 19px/1.25 var(--vt-font-head)}
.tbs .tb-nores span{font:400 14.5px/1.45 var(--vt-font-body);color:var(--vt-text-3);margin-top:6px}

/* payment states */
.tbs .tb-ps{display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 var(--vt-gutter)}
.tbs .tb-ps .tb-orbx{position:relative;width:132px;height:132px;display:grid;place-items:center;margin-top:28px}
.tbs .tb-ps .tb-orbx .tb-ring{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(196,154,82,0) 0deg,#C49A52 200deg,#F2DCA4 300deg,rgba(242,220,164,0) 360deg);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));animation:tbSpin 2.4s linear infinite}
.tbs .tb-ps .tb-orbx .tb-pulse{position:absolute;inset:10px;border-radius:50%;background:radial-gradient(circle,rgba(232,131,166,.28),rgba(232,131,166,0) 70%);animation:tbPulse 2.2s ease-in-out infinite}
@keyframes tbPulse{0%,100%{transform:scale(.9);opacity:.6}50%{transform:scale(1.08);opacity:1}}
.tbs .tb-ps .tb-orbx .tb-core{width:96px;height:96px;border-radius:50%;background:#fff;box-shadow:inset 0 0 0 1px rgba(196,154,82,.5);display:grid;place-items:center;color:var(--tb-purple);position:relative}
.tbs .tb-ps .tb-orbx .tb-core img{width:60%}
.tbs .tb-ps .tb-orbx.tb-rose .tb-core{background:#FDE9EF;color:#B03358;box-shadow:inset 0 0 0 1px rgba(176,51,88,.18)}
.tbs .tb-ps h1{margin:26px 0 0}
.tbs .tb-ps .tb-sub{max-width:300px;text-wrap:balance}
.tbs .tb-refchip{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 8px 0 16px;border-radius:999px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);margin-top:18px;font:600 15px/1 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-refchip small{font:500 13px/1 var(--vt-font-body);color:var(--vt-text-3)}
.tbs .tb-refchip button{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;color:var(--tb-purple);background:var(--tb-lilac)}
.tbs .tb-refchip.tb-copied button{background:var(--vt-success);color:#fff}
.tbs .tb-waitline{display:inline-flex;align-items:center;gap:8px;margin-top:16px;font:500 13.5px/1.3 var(--vt-font-body);color:var(--vt-text-3)}
.tbs .tb-waitline svg{animation:tbSpin .9s linear infinite;color:var(--tb-purple)}
.tbs .tb-ps .tb-sum{width:100%;text-align:left}
.tbs .tb-okcard{width:100%;margin-top:20px;padding:14px 16px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);text-align:left}
.tbs .tb-okcard .tb-thumbs{display:flex;gap:6px}
.tbs .tb-okcard .tb-thumbs .tb-tile{width:52px;height:56px;border-radius:12px}
.tbs .tb-okcard .tb-r{display:flex;justify-content:space-between;gap:12px;align-items:center;font:500 14.5px/1.3 var(--vt-font-body);color:var(--vt-text-2);padding-top:12px;margin-top:12px;border-top:1px solid var(--vt-hairline)}
.tbs .tb-okcard .tb-r.tb-first{margin:0;padding:0;border:0}
.tbs .tb-okcard .tb-r b{color:var(--vt-text);font-weight:700;font-variant-numeric:tabular-nums}
.tbs .tb-okcard .tb-r .tb-ar{display:inline-flex;align-items:center;gap:6px;color:var(--vt-text);font-weight:600}
.tbs .tb-okcard .tb-r .tb-ar svg{color:var(--tb-purple)}
.tbs .tb-fxl{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.tbs .tb-pg>.tb-sc,.tbs .tb-pg>.tb-hdr{z-index:1}
.tbs .tb-pg>.tb-foot{z-index:6}
.tbs .tb-spk{position:absolute;top:-30px;width:var(--s);height:var(--s);color:var(--c);animation:tbFall var(--d) cubic-bezier(.25,.6,.4,1) var(--dl) forwards;opacity:0}
.tbs .tb-spk svg{width:100%;height:100%;fill:currentColor;animation:tbTw 1.1s ease-in-out infinite alternate}
@keyframes tbFall{0%{opacity:0;transform:translate3d(0,0,0) rotate(0)}12%{opacity:1}80%{opacity:.9}100%{opacity:0;transform:translate3d(var(--dx),var(--dy),0) rotate(var(--r))}}
@keyframes tbTw{from{transform:scale(.7)}to{transform:scale(1.1)}}
.tbs .tb-spk.tb-frozen{animation:none}
.tbs .tb-spk.tb-frozen svg{animation:none}
.tbs .tb-halo{position:absolute;left:50%;top:150px;width:360px;height:360px;margin:-180px 0 0 -180px;border-radius:50%;background:radial-gradient(circle,rgba(246,170,200,.55),rgba(246,170,200,0) 62%);pointer-events:none;animation:tbHalo 2.4s var(--vt-ease) both}
@keyframes tbHalo{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
.tbs .tb-rise>*{animation:tbRise .9s var(--vt-ease) both}
.tbs .tb-rise>*:nth-child(2){animation-delay:.08s}.tbs .tb-rise>*:nth-child(3){animation-delay:.16s}.tbs .tb-rise>*:nth-child(4){animation-delay:.24s}.tbs .tb-rise>*:nth-child(5){animation-delay:.32s}.tbs .tb-rise>*:nth-child(6){animation-delay:.4s}
@keyframes tbRise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}

/* orders */
.tbs .tb-olist{display:flex;flex-direction:column;gap:10px}
.tbs .tb-orow{display:flex;gap:12px;align-items:center;padding:12px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 1px var(--vt-hairline);text-align:left;width:100%;transition:transform .2s var(--vt-ease)}
.tbs .tb-orow:active{transform:scale(.98)}
.tbs .tb-orow .tb-tile{width:52px;height:58px;border-radius:12px;flex:none}
.tbs .tb-orow .tb-bd{flex:1;min-width:0}
.tbs .tb-orow .tb-bd b{display:block;font:700 15px/1.2 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-orow .tb-bd span{display:block;font:400 13px/1.35 var(--vt-font-body);color:var(--vt-text-3);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tbs .tb-orow .tb-rt{display:flex;flex-direction:column;align-items:flex-end;gap:7px;flex:none}
.tbs .tb-orow .tb-rt b{font:700 15px/1 var(--vt-font-body);font-variant-numeric:tabular-nums}
.tbs .tb-st{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;font:600 11.5px/1 var(--vt-font-body);white-space:nowrap}
.tbs .tb-st.tb-s-confirmed{background:#F1E4F8;color:#6E2F86}
.tbs .tb-st.tb-s-processing,.tbs .tb-st.tb-s-confirming{background:#FFF1D6;color:#7A4A00}
.tbs .tb-st.tb-s-delivered{background:#DCF2E3;color:#15652F}
.tbs .tb-st.tb-s-refunddue{background:#FFE8D4;color:#8F4300}
.tbs .tb-st.tb-s-refunded,.tbs .tb-st.tb-s-cancelled{background:#ECEBEE;color:#4A4652}
.tbs .tb-st.tb-s-failed{background:#FDE2E7;color:#A3172B}
.tbs .tb-pin{padding:14px;border-radius:18px;background:linear-gradient(120deg,#F6E7F9,#FCE8EF);box-shadow:inset 0 0 0 1px rgba(156,81,182,.2);display:flex;gap:12px;align-items:center}
.tbs .tb-pin .tb-bd{flex:1;min-width:0}
.tbs .tb-pin .tb-bd b{display:block;font:700 15px/1.25 var(--vt-font-body)}
.tbs .tb-pin .tb-bd span{display:block;font:400 13px/1.35 var(--vt-font-body);color:var(--vt-text-3);margin-top:3px}
.tbs .tb-tl{list-style:none;margin:0;padding:0}
.tbs .tb-tl li{display:flex;gap:12px;position:relative;padding-bottom:18px}
.tbs .tb-tl li:last-child{padding-bottom:0}
.tbs .tb-tl li::before{content:"";position:absolute;left:11px;top:24px;bottom:-2px;width:2px;background:var(--vt-hairline)}
.tbs .tb-tl li.tb-done::before{background:linear-gradient(180deg,#C49A52,rgba(196,154,82,.3))}
.tbs .tb-tl li:last-child::before{display:none}
.tbs .tb-tl .tb-tdot{width:24px;height:24px;border-radius:50%;flex:none;display:grid;place-items:center;background:#fff;box-shadow:inset 0 0 0 1.5px var(--vt-hairline);color:var(--vt-text-3)}
.tbs .tb-tl li.tb-done .tb-tdot{background:var(--tb-purple);color:#fff;box-shadow:none}
.tbs .tb-tl li.tb-now .tb-tdot{box-shadow:inset 0 0 0 2px var(--tb-purple);color:var(--tb-purple)}
.tbs .tb-tl li.tb-stop .tb-tdot{background:#FDE2E7;color:#A3172B;box-shadow:none}
.tbs .tb-tl b{display:block;font:600 14.5px/1.3 var(--vt-font-body)}
.tbs .tb-tl span{display:block;font:400 13px/1.35 var(--vt-font-body);color:var(--vt-text-3);margin-top:2px}
.tbs .tb-kv{display:grid;grid-template-columns:auto 1fr;gap:9px 14px;font:400 14px/1.35 var(--vt-font-body);margin:0}
.tbs .tb-kv dt{color:var(--vt-text-3)}
.tbs .tb-kv dd{margin:0;text-align:right;color:var(--vt-text);font-weight:500;min-width:0;overflow-wrap:anywhere}
.tbs .tb-help{display:flex;gap:10px;align-items:flex-start;margin-top:16px;padding:14px;border-radius:16px;background:var(--vt-chip);font:400 13.5px/1.45 var(--vt-font-body);color:var(--vt-text-2)}
.tbs .tb-help svg{color:var(--tb-purple);margin-top:1px;flex:none}
/* Delivery & returns, and the large order form (17 Oct 2026) */
.tbs .tb-pol{margin-top:18px;padding:16px;border-radius:var(--vt-r-panel);background:var(--vt-sheet);box-shadow:inset 0 0 0 1px var(--vt-hairline)}
.tbs .tb-pol h2{display:flex;align-items:center;gap:8px;font:700 18px/1.2 var(--vt-font-head);letter-spacing:-.01em;margin:0;color:var(--vt-text)}
.tbs .tb-pol h2 svg{color:var(--tb-purple);flex:none}
.tbs .tb-pol .tb-lead{font:600 15px/1.4 var(--vt-font-body);color:var(--tb-purple-deep);margin:10px 0 0}
.tbs .tb-pol ul{margin:10px 0 0;padding:0;list-style:none;display:grid;gap:8px}
.tbs .tb-pol li{position:relative;padding-left:16px;font:400 14.5px/1.45 var(--vt-font-body);color:var(--vt-text-2)}
.tbs .tb-pol li::before{content:"";position:absolute;left:2px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--tb-gold)}
.tbs .tb-pol a{color:var(--tb-purple-deep);font-weight:600;text-decoration:underline}
.tbs .tb-pollink{display:inline-flex;align-items:center;gap:6px;margin-top:12px;padding:0;border:0;background:none;font:600 14px/1.3 var(--vt-font-body);color:var(--tb-purple-deep);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.tbs .tb-pollink svg{flex:none}
.tbs .tb-field.tb-area{height:auto;min-height:var(--vt-field-h);align-items:flex-start;padding-top:16px;padding-bottom:12px}
.tbs .tb-field textarea{flex:1;min-width:0;min-height:64px;border:0;background:none;outline:none;resize:none;font:500 16px/1.4 var(--vt-font-body);color:var(--vt-text);caret-color:var(--tb-purple);padding:0;margin:0}
.tbs .tb-field textarea::placeholder{color:var(--vt-placeholder);opacity:1}

/* the Beauty Studio (its own dark page) */
.tbs .tb-pg.tb-night{--vt-bg:#000;--vt-text:#fff;--vt-text-2:rgba(255,255,255,.74);--vt-text-3:rgba(255,255,255,.58);--vt-glass:rgba(255,255,255,.12);--vt-chip:rgba(255,255,255,.08);--vt-hairline:rgba(255,255,255,.1);--vt-error:#FF6B78;--vt-success:#5BE59A;--vt-advice:#FFB419;color-scheme:dark}
.tbs .tb-st-art{position:relative;height:440px;flex:none;overflow:hidden}
.tbs .tb-st-art img{width:100%;height:100%;object-fit:cover;object-position:50% 14%;animation:tbKb 9s linear both}
.tbs .tb-st-art::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.45) 0,rgba(0,0,0,0) 120px),linear-gradient(0deg,#000 0%,rgba(0,0,0,.82) 20%,rgba(0,0,0,0) 48%)}
.tbs .tb-st-art .tb-tag{position:absolute;left:18px;bottom:30px;z-index:2}
.tbs .tb-plan{display:flex;flex-direction:column;gap:10px;margin-top:20px}
.tbs .tb-plan .tb-pr{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;background:#141416;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.tbs .tb-plan .tb-pr .tb-orb{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(201,167,255,.14);color:#E9C9FF;flex:none}
.tbs .tb-plan .tb-pr .tb-bd{flex:1;min-width:0}
.tbs .tb-plan .tb-pr b{display:block;font:600 15px/1.25 var(--vt-font-body)}
.tbs .tb-plan .tb-pr .tb-sd{margin-top:7px;gap:5px}
.tbs .tb-plan .tb-pr .tb-sd i{width:16px;height:16px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.tbs .tb-calm{display:flex;gap:10px;align-items:flex-start;margin-top:16px;padding:14px;border-radius:16px;background:rgba(233,201,255,.1);color:#E9C9FF;font:500 13.5px/1.45 var(--vt-font-body)}
.tbs .tb-calm svg{margin-top:1px;flex:none}

/* still: a frozen frame (the dev preview's shots), and Reduce Motion */
.tbs.tb-frozen *,.tbs.tb-frozen *::before,.tbs.tb-frozen *::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important}
@media (prefers-reduced-motion:reduce){
  .tbs .tb-hq-art img,.tbs .tb-st-art img,.tbs .tb-slide .tb-bb{animation:none}
  .tbs .tb-spk,.tbs .tb-halo{display:none}
  .tbs .tb-pg,.tbs .tb-rise>*{animation:none}
}
`;t.s(["StoreSkin",0,function({fonts:t=!0}){return(0,e.jsx)("style",{children:(t?a:"")+o})}])},704717,775054,696737,t=>{"use strict";var e=t.i(780122);let a={name:"message-square-text",size:24,node:[["path",{d:"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",key:"18887p"}],["path",{d:"M7 11h10",key:"1twpyw"}],["path",{d:"M7 15h6",key:"d9of3u"}],["path",{d:"M7 7h8",key:"af5zfr"}]]};a.node;let o=(0,e.default)(a);t.s(["MessageSquareText",0,o],704717);var r=t.i(507417);let i={what:300,area:80,note:500},n=/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u,s={title:"Large order request",sub:"Tell us what you need. The team will call you on this number.",whatPh:"Like 30 lip glosses, mixed shades",qtyPh:"How many items in all",areaPh:"Like Lekki Phase 1",notePh:"Anything else, like when you need it (optional)",send:"Send request",sent:t=>`Request ${t} sent. The team will call you soon.`,login:"Log in to Vatar to send a request.",fields:{what:"Tell us what you'd like.",qty:"Enter how many items, like 50.",area:"Enter your delivery area.",long:"That's a bit long. Keep it shorter."}};t.s(["EMPTY_LEAD",0,{name:"",phone:"",what:"",qty:"",area:"",note:""},"LEAD_COPY",0,s,"LEAD_LEN",0,i,"checkLead",0,function(t){let e={},a=(0,r.oneLine)(t.name);a?(a.length<r.NAME_LEN.min||a.length>r.NAME_LEN.max||!n.test(a))&&(e.name=r.PC_COPY.fields.nameBad):e.name=r.PC_COPY.fields.nameEmpty;let o=(0,r.oneLine)(t.phone),b=o?(0,r.phoneE164)(o):null;o?b||(e.phone=r.PC_COPY.fields.phoneBad):e.phone=r.PC_COPY.fields.phoneEmpty;let l=(0,r.oneLine)(t.what);l.length<3?e.what=s.fields.what:l.length>i.what&&(e.what=s.fields.long);let p=(0,r.oneLine)(String(t.qty??"")).replace(/[,\s]/g,""),d=/^\d{1,6}$/.test(p)?Number(p):NaN;(!Number.isInteger(d)||d<1||d>1e5)&&(e.qty=s.fields.qty);let c=(0,r.oneLine)(t.area);c.length<2?e.area=s.fields.area:c.length>i.area&&(e.area=s.fields.long);let x=(0,r.oneLine)(t.note);return x.length>i.note&&(e.note=s.fields.long),{errors:e,clean:Object.keys(e).length?null:{name:a,phone:b,what:l,qty:d,area:c,note:x}}}],775054);let b="support@vatar.com";t.s(["POLICY_SUPPORT_EMAIL",0,b,"policyOf",0,function(t,e){return{title:"Delivery & returns",intro:`How your ${t} order reaches you, and what to do if something isn't right.`,sections:[{id:"delivery",title:"Delivery",lead:"Every order is delivered within 7 days of payment.",points:["We deliver to the areas listed at checkout. If your area isn't on the list, we can't deliver there yet.","The delivery fee depends on your area and is shown before you pay."]},{id:"schedule",title:"Delivery schedule",points:["Orders are packed and dispatched on business days (Monday to Friday, except public holidays).","Your order arrives within 7 days of payment.","We call you on the phone number you gave at checkout to arrange delivery, so keep it close.","See where your order is any time in My Orders."]},{id:"returns",title:"Returns",lead:"No returns. All sales are final.",points:["Item damaged or not what you ordered? Contact support within 48 hours of delivery with a photo of the item and your order number, and we'll make it right.",`Email ${b}, or in the game go to Phone → Support → Contact support.`]},{id:"large",title:"Large orders",lead:"Shopping for a salon, an event or the whole squad?",points:[`One order takes up to ${e.units} items and ${e.total}. For more, send a large order request below and the ${t} team will call you.`]}]}},"supportMailto",0,(t,e)=>`mailto:${b}?subject=${encodeURIComponent(`${t} order ${e??""}`.trim()+": damaged or wrong item")}`],696737)}]);