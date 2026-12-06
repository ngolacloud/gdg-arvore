var G=null,Ft=0,ce=!1;function Ht(e){G=e}function Vt(e){let t=ce;ce=!0;try{return e()}finally{ce=t}}function Ce(e,t,n){if(!G||e.ignored)return;let s={id:++Ft,kind:t,name:n};e.inspect=s,G.onCreate?.(s)}var j=null,U=null,J=0,de=[],Re=!1,Kt=()=>!1;function pe(e,t,n,s){let r=s&&s.equals===!1?Kt:s&&s.equals||Object.is;return{value:e,fn:t,state:0,sources:null,observers:null,equals:r,effect:n,init:!1,disposed:!1,queued:!1,owned:null,cleanups:null,parent:U,errorHandlers:null,inspect:null,ignored:ce||!!(U&&U.ignored)}}function tt(e){U&&(U.owned||=[]).push(e)}function nt(e){return e.fn&&!e.effect&&ue(e),j&&((j.sources||=new Set).add(e),(e.observers||=new Set).add(j)),e.value}function Ee(e,t){if(e.equals(e.value,t))return e.value;if(e.value=t,e.inspect&&G?.onUpdate?.(e.inspect,t),e.observers)for(let n of e.observers)st(n,2);return J||ot(),e.value}function st(e,t){if(e.state<t){let n=e.state===0;if(e.state=t,n){if(e.effect)at(e);else if(e.observers)for(let s of e.observers)st(s,1)}}}function at(e){e.queued||(e.queued=!0,de.push(e))}function ue(e){if(e.state!==0){if(e.state===1&&e.sources){for(let t of e.sources)if(t.fn&&!t.effect&&ue(t),e.state===2)break}e.state===2&&Ut(e),e.state=0}}function Ut(e){rt(e,!1);let t=j,n=U;j=e,U=e;let s,r=!1,a;try{s=e.fn()}catch(i){r=!0,a=i}finally{j=t,U=n}if(r){if(e.owned){for(let i of e.owned)me(i);e.owned=null}if(!Bt(e,a))throw a;return}if(e.inspect&&G?.onRun?.(e.inspect),e.effect)typeof s=="function"&&(e.cleanups||=[]).push(s);else if((!e.init||!e.equals(e.value,s))&&(e.value=s,e.init=!0,e.inspect&&G?.onUpdate?.(e.inspect,s),e.observers))for(let i of e.observers)i.state<2&&(i.state=2)}function Bt(e,t){let n=e;for(;n;){let s=n.errorHandlers;if(s&&s.length)return K(()=>{for(let r of s)r(t)}),!0;n=n.parent}return!1}function rt(e,t){if(e.owned){for(let n of e.owned)me(n);e.owned=null}if(e.cleanups){for(let n of e.cleanups)n();e.cleanups=null}if(e.sources){for(let n of e.sources)n.observers&&n.observers.delete(e);e.sources=null}if(t&&(e.disposed=!0,e.observers)){for(let n of e.observers)n.sources&&n.sources.delete(e);e.observers=null}}function me(e){e.disposed||(e.inspect&&G?.onDispose?.(e.inspect),rt(e,!0))}var _t=1e6;function ot(){if(Re||J)return;Re=!0;let e,t=!1;try{let n=0;for(;n<de.length;n++){if(n>_t)throw new Error("dxjs: potential infinite update loop");let s=de[n];if(s.queued=!1,!s.disposed)try{ue(s)}catch(r){t||(t=!0,e=r)}}}finally{de.length=0,Re=!1}if(t)throw e}function y(e,t){let n=pe(e,null,!1,t);G&&(Ce(n,"signal",t?.name),n.inspect&&G.onUpdate?.(n.inspect,e));let s=((...r)=>{if(r.length===0)return nt(n);let a=r[0],i=typeof a=="function"?a(n.value):a;return Ee(n,i)});return s.set=r=>Ee(n,r),s.update=r=>Ee(n,r(n.value)),s.peek=()=>n.value,s}function B(e,t){let n=pe(void 0,e,!1,t);return n.state=2,tt(n),G&&Ce(n,"computed",t?.name),()=>nt(n)}function z(e,t){let n=pe(void 0,e,!0);return n.state=2,tt(n),G&&Ce(n,"effect",t),J?at(n):ue(n),()=>me(n)}function jt(e){if(J)return e();J++;try{return e()}finally{J--,ot()}}function K(e){let t=j;j=null;try{return e()}finally{j=t}}function S(e){U&&(U.cleanups||=[]).push(e)}function qt(e){U&&(U.errorHandlers||=[]).push(e)}function W(e){let t=pe(void 0,null,!1),n=j,s=U;j=null,U=t;try{return e(()=>me(t))}finally{j=n,U=s}}var Se=new Map;function Le(e){return{id:Symbol("dx-context"),defaultValue:e}}function fe(e,t,n){let s=Se.get(e.id);s||(s=[],Se.set(e.id,s)),s.push(t);try{return n()}finally{s.pop()}}function Ae(e){let t=Se.get(e.id);return t&&t.length?t[t.length-1]:e.defaultValue}var Gt={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},Wt=/[&<>"']/g;function Yt(e){return String(e).replace(Wt,t=>Gt[t])}var Qt=new Set(["href","src","action","formaction","xlink:href","poster","data","ping","background","cite","longdesc","usemap"]),Xt=/^(?:javascript|vbscript):/i,Jt=/^data:(?:image|audio|video|font)\//i,Zt=/[\u0000-\u0020]+/g;function be(e){return Qt.has(e.toLowerCase())}var en=new Set(["innerhtml","outerhtml","srcdoc"]);function Oe(e){return en.has(e.toLowerCase())}function xe(e){let t=e.replace(Zt,"").toLowerCase();return Xt.test(t)||t.startsWith("data:")&&!Jt.test(e.trim())?"":e}var De="__dxm_attr__",Ie="dxm",tn=1,nn=8;function o(e,...t){return{_dx:!0,strings:e,values:t}}function sn(e){return!!e&&typeof e=="object"&&e._dx===!0}var ct=Symbol.for("dxjs.Fragment");function an(e,t){return{_dxel:!0,type:e,props:t??{}}}function rn(e){return!!e&&typeof e=="object"&&e._dxel===!0}var on=new WeakMap,ln=new WeakMap,it=e=>!!e?.namespaceURI?.endsWith("svg")&&e.nodeName!=="foreignObject";function cn(e){let t=[],n=!1,s="";for(let r=0;r<e.length;r++){let a=e[r];for(let i=0;i<a.length;i++){let p=a[i];s?p===s&&(s=""):n?p==='"'||p==="'"?s=p:p===">"&&(n=!1):p==="<"&&(n=!0)}r<e.length-1&&t.push(n?"attr":"child")}return t}function dn(e,t=!1){let n=t?ln:on,s=n.get(e);if(s)return s;let r=cn(e),a="";for(let p=0;p<e.length;p++)a+=e[p],p<e.length-1&&(a+=r[p]==="child"?`<!--${Ie}-->`:De);let i=document.createElement("template");return i.innerHTML=t?`<svg>${a}</svg>`:a,t&&i.content.replaceChildren(...i.content.firstChild.childNodes),n.set(e,i),i}function Z(e){return typeof e=="function"?e():e}function pn(e,t,n,s){if(t==="ref"){e.removeAttribute(t),typeof n=="function"&&n(e);return}let r=t[0];if(r==="@"){let a=t.slice(1);if(e.removeAttribute(t),typeof n=="function"){let i=n;e.addEventListener(a,i),s.push(()=>e.removeEventListener(a,i))}return}if(r==="."){let a=t.slice(1);if(e.removeAttribute(t),Oe(a))return;s.push(z(()=>{e[a]=Z(n)}));return}if(r==="?"){let a=t.slice(1);e.removeAttribute(t),s.push(z(()=>{e.toggleAttribute(a,!!Z(n))}));return}if(/^on/i.test(t)){e.removeAttribute(t);return}s.push(z(()=>{let a=Z(n);if(a==null||a===!1)e.removeAttribute(t);else{let i=a===!0?"":String(a);e.setAttribute(t,be(t)?xe(i):i)}}))}function ge(e,t=!1){return e==null||e===!1||e===!0||e===""?{nodes:[],dispose:()=>{}}:sn(e)?mt(e,t):rn(e)?xn(e):{nodes:[document.createTextNode(String(e))],dispose:()=>{}}}var un={nodes:[],dispose:()=>{}};function mn(e){return e.replace(/[A-Z]/g,t=>"-"+t.toLowerCase())}var fn=new Set(["value","checked","selected","indeterminate"]);function bn(e,t,n,s){if(t!=="key"){if(t==="ref"){typeof n=="function"&&n(e);return}if(t.length>2&&t[0]==="o"&&t[1]==="n"){let r=t[2],a=r===":"?t.slice(3):r>="A"&&r<="Z"?t.slice(2).toLowerCase():"";if(a){if(typeof n=="function"){let i=n;e.addEventListener(a,i),s.push(()=>e.removeEventListener(a,i))}return}return}if(t==="className"&&(t="class"),t==="style"&&n!==null&&typeof n=="object"&&typeof n!="function"){let r=e.style;for(let a in n)r.setProperty(mn(a),String(n[a]));return}if(fn.has(t)){s.push(z(()=>{e[t]=Z(n)}));return}s.push(z(()=>{let r=Z(n);if(r==null||r===!1)e.removeAttribute(t);else{let a=r===!0?"":String(r);e.setAttribute(t,be(t)?xe(a):a)}}))}}function lt(e){let t=document.createDocumentFragment(),n=[],s=r=>{if(r==null||r===!1||r===!0||r==="")return;if(Array.isArray(r)){for(let i of r)s(i);return}if(typeof r=="function"||dt(r)){let i=document.createComment(Ie);t.appendChild(i),pt(i,r,n);return}let a=ge(r);for(let i of a.nodes)t.appendChild(i);n.push(a.dispose)};return s(e),{nodes:[...t.childNodes],dispose:()=>n.forEach(r=>r())}}function xn(e){let{type:t,props:n}=e;if(t===ct)return lt(n.children);if(typeof t=="function")return ge(t(n));if(typeof t!="string")return un;let s=document.createElement(t),r=[];for(let a in n)a!=="children"&&bn(s,a,n[a],r);if("children"in n){let a=lt(n.children);for(let i of a.nodes)s.appendChild(i);r.push(a.dispose)}return{nodes:[s],dispose:()=>r.forEach(a=>a())}}function R(e,t,n){return{_dxlist:!0,items:e,key:t,render:n}}function dt(e){return!!e&&typeof e=="object"&&e._dxlist===!0}function pt(e,t,n){let s=e.parentNode,r=document.createTextNode("");s.insertBefore(r,e),s.removeChild(e);let a=()=>r.parentNode??s,i=[],p=[],d=()=>{for(let l of p)l();p=[];for(let l of i)l.parentNode&&l.parentNode.removeChild(l);i=[]},c=l=>{let u=Array.isArray(l)?l:[l],m=a(),h=it(m);for(let T of u){let x=ge(T,h);for(let $ of x.nodes)m.insertBefore($,r);i.push(...x.nodes),p.push(x.dispose)}};if(dt(t)){let l=t,u=new Map,m=()=>{for(let[,T]of u){T.dispose();for(let x of T.nodes)x.parentNode&&x.parentNode.removeChild(x)}u.clear()},h=(T,x)=>W($=>{try{let b=mt(l.render(T,x),it(a()));return{nodes:b.nodes,dispose:()=>{b.dispose(),$()}}}catch(b){throw $(),b}});n.push(z(()=>{let T=typeof l.items=="function"?l.items():l.items,x=new Set,$=[];T.forEach((g,w)=>{let k=l.key(g,w);x.add(k);let M=u.get(k);M||(M=h(g,w),u.set(k,M)),$.push(M)});for(let[g,w]of u)if(!x.has(g)){w.dispose();for(let k of w.nodes)k.parentNode&&k.parentNode.removeChild(k);u.delete(g)}let b=a();for(let g of $)for(let w of g.nodes)b.insertBefore(w,r)})),n.push(m),S(m);return}n.push(z(()=>{let l=Z(t);d(),c(l)})),n.push(d)}function ut(e,t,n,s){if(e.nodeType===tn){let r=e;for(let a of[...r.attributes])if(a.value===De)pn(r,a.name,t[n.v++],s);else if(a.value.includes(De))throw new Error("dxjs: an interpolation must be the entire attribute value")}for(let r of[...e.childNodes])r.nodeType===nn&&r.data===Ie?pt(r,t[n.v++],s):ut(r,t,n,s)}function mt(e,t=!1){let n=dn(e.strings,t).content.cloneNode(!0),s=[];return ut(n,e.values,{v:0},s),{nodes:[...n.childNodes],dispose:()=>{for(let a of s)a()}}}function Pe(e,t){return W(n=>{let s=ge(e);for(let r of s.nodes)t.appendChild(r);return S(()=>{s.dispose();for(let r of s.nodes)r.parentNode&&r.parentNode.removeChild(r)}),n})}function ft(e){let t=e;if(typeof t.pending=="function"&&typeof t.data=="function"){let p=t.data,d=t.error,c=t.pending;return{data:()=>p(),error:()=>d(),pending:()=>c()}}let n=e,s=typeof n.loading=="function"?n.loading:typeof n.isLoading=="function"?n.isLoading:void 0,r=()=>n();return{data:r,error:()=>n.error(),pending:()=>(s?s():!1)&&r()===void 0}}function bt(e){return"Error: "+(e instanceof Error?e.message:String(e))}function gn(e){return e==null||Array.isArray(e)&&e.length===0}function xt(e,t){let n=ft(e),s=t.keepPrevious??!0,r=()=>{let a=n.error();if(a!==void 0)return t.error?t.error(a):bt(a);let i=n.pending(),p=n.data();return i&&(p===void 0||!s)?t.pending?t.pending():"":gn(p)?t.empty?t.empty():"":t.then(p)};return o`${()=>r()}`}var Es=xt;function Cs(e,t){let n=y(void 0),s=y(void 0),r=y(!0),a=typeof e=="function",i=0,p=()=>{let c=++i;K(()=>{r.set(!0),s.set(void 0)}),(a?e():e).then(u=>{c===i&&K(()=>{n.set(u),r.set(!1)})},u=>{c===i&&K(()=>{s.set(u),r.set(!1)})})};return a?z(()=>p()):p(),S(()=>{i++}),xt({data:()=>n(),error:()=>s(),pending:()=>r()&&n()===void 0},t)}function Ss(e,t){let n=ft(e),s=()=>{let a=n.data();return Array.isArray(a)?a:[]},r=()=>{let a=n.error();if(a!==void 0)return t.error?t.error(a):bt(a);let i=n.data(),p=n.pending();return p&&i===void 0?t.pending?t.pending():"":!p&&(i===void 0||Array.isArray(i)&&i.length===0)&&t.empty?t.empty():""};return o`${R(s,t.key,t.render)}${()=>r()}`}function Ls(e,t){let n=e;return o`${R(n,t.key,t.render)}${()=>n().length===0&&t.empty?t.empty():""}`}function vn(e){return e.replace(/-([a-z])/g,(t,n)=>n.toUpperCase())}function hn(e,t,n={}){let s=globalThis.customElements;if(!s||s.get(e))return;let r=n.attributes??[],a=n.shadow;class i extends HTMLElement{constructor(){super();this.sigs=new Map;this.dispose=null;for(let c of r)this.sigs.set(c,y(null))}static get observedAttributes(){return r}connectedCallback(){for(let u of r)this.sigs.get(u).set(this.getAttribute(u));let c={};for(let[u,m]of this.sigs)c[vn(u)]=()=>m();let l=a?this.attachShadow(typeof a=="object"?a:{mode:"open"}):this;this.dispose=se(t,l,c)}attributeChangedCallback(c,l,u){this.sigs.get(c)?.set(u)}disconnectedCallback(){this.dispose?.(),this.dispose=null}}s.define(e,i)}function yn(e){try{return decodeURIComponent(e)}catch{return e}}var Ne=Le(null);function $n(e){let t=[];for(let n of e.split("/"))n.startsWith(":")?t.push(n.slice(1)):n==="*"&&t.push("rest");return t}function Tn(e,t){let n=e.replace(/\/+$/,""),s=t.replace(/^\/+/,"");return s?(n===""?"":n)+"/"+s:n===""?"/":n}function gt(e,t,n){let s=[];for(let r of e){let a=Tn(t,r.path),i=[...n,r];r.children&&r.children.length?s.push(...gt(r.children,a,i)):s.push({chain:i,pattern:a,levelNames:i.map(p=>$n(p.path))})}return s}function kn(e){if(e==="/"||e==="")return{re:/^\/?$/,names:[]};let t=[],n="^";for(let s of e.split("/"))s!==""&&(n+="/",s.startsWith(":")?(t.push(s.slice(1)),n+="([^/]+)"):s==="*"?(t.push("rest"),n+="(.*)"):n+=s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));return n+="/?$",{re:new RegExp(n),names:t}}function wn(){let e=globalThis.location;return{pathname:e?.pathname??"/",search:e?.search??""}}function Mn(e,t={}){let n=gt(e,"",[]).map(m=>{let{re:h,names:T}=kn(m.pattern);return{...m,re:h,names:T}}),s=y([]);function r(m,h,T,x){let $={};return m.names.forEach((b,g)=>{$[b]=yn(h[g+1]??"")}),m.chain.map((b,g)=>{let w=y(void 0),k={path:T,params:$,query:x,data:()=>w()};if(b.loader){let O=b.loader(k);O&&typeof O.then=="function"?O.then(q=>w.set(q)).catch(()=>w.set(void 0)):w.set(O)}let M=m.levelNames[g]??[],A=b.path+"|"+M.map(O=>$[O]).join(",");return{route:b,ctx:k,key:A}})}let a=()=>{let{pathname:m,search:h}=wn(),T=new URLSearchParams(h);for(let x of n){let $=x.re.exec(m);if(!$)continue;let b=r(x,$,m,T),g=!1;for(let w of b){let k=w.route.guard;if(!k)continue;let M=k(w.ctx);if(M===!1){g=!0;break}if(typeof M=="string"){i(M,{replace:!0});return}}if(g)break;s.set(b);return}t.fallback&&m!==t.fallback?i(t.fallback,{replace:!0}):s.set([])};function i(m,h={}){let T=globalThis.history;T&&T[h.replace?"replaceState":"pushState"](null,"",m),a()}let p=()=>a(),d=globalThis.addEventListener?globalThis:void 0;d&&d.addEventListener("popstate",p),a();function c(m,h){let T=null,x,$=0,b=z(()=>{let g=s()[h],w=g?g.key:null;if(w===x)return;x=w;let k=++$;if(T&&(T(),T=null),!g)return;let M={matches:()=>s(),depth:h+1},A=O=>{k===$&&(T=fe(Ne,M,()=>se(O,m,g.ctx)))};g.route.component?A(g.route.component):g.route.load&&g.route.load().then(O=>A(O.default))});S(()=>{b(),T&&T()})}function l(m){return W(h=>(c(m,0),h))}return{current:()=>{let m=s(),h=m[m.length-1];return h?{route:h.route,ctx:h.ctx}:null},matches:()=>s(),navigate:i,outlet:l,dispose(){d&&d.removeEventListener("popstate",p)}}}function Rn(){let e=Ae(Ne);return o`<dx-outlet
    ref=${t=>{if(!e)return;let n=null,s,r=0,a=z(()=>{let i=e.matches()[e.depth],p=i?i.key:null;if(p===s)return;s=p;let d=++r;if(n&&(n(),n=null),!i)return;let c={matches:e.matches,depth:e.depth+1},l=u=>{d===r&&(n=fe(Ne,c,()=>se(u,t,i.ctx)))};i.route.component?l(i.route.component):i.route.load&&i.route.load().then(u=>l(u.default))});S(()=>{a(),n&&n()})}}
  ></dx-outlet>`}var ae=null;function js(e){return e}function vt(e){if(ae)ae.push(e);else{let t=e();typeof t=="function"&&S(t)}}function se(e,t,n){return W(s=>{let r=[],a=ae;ae=r;let i;try{i=e(n)}finally{ae=a}let p=Pe(i,t);S(p);for(let d of r){let c=d();typeof c=="function"&&S(c)}return s})}var En=["xs","sm","md","lg","xl","xxl"],re=e=>typeof e=="number"?En[Math.min(6,Math.max(1,e))-1]??"md":e??"md",D=e=>{let t=re(e);return t==="md"?"":`dx-sz-${t}`},f=e=>typeof e=="function"?e():e,Cn=0,L=e=>`${e}-${++Cn}`,v=(...e)=>e.filter(Boolean).join(" ");function oe(e){let t=v("dx-btn",e.variant&&e.variant!=="default"&&`is-${e.variant}`,D(e.size),e.block&&"is-block",!e.label&&"is-icon");return o`<button
    class=${t}
    type=${e.type??"button"}
    aria-label=${e.ariaLabel??!1}
    aria-busy=${()=>f(e.loading??!1)?"true":!1}
    ?disabled=${()=>f(e.disabled??!1)||f(e.loading??!1)}
    @click=${n=>e.onClick?.(n)}
  >${()=>f(e.loading??!1)?o`<span class="dx-spinner dx-btn-spin" aria-hidden="true"></span>`:e.icon?o`<span class="dx-btn-ico" aria-hidden="true">${()=>f(e.icon)}</span>`:""}${()=>f(e.label??"")}</button>`}function Zs(e){return o`<div class="dx-btn-group" role="group">${e}</div>`}function ea(e,t="mut"){return o`<span class=${`dx-badge is-${t}`}>${()=>f(e)}</span>`}function Sn(e){return o`<input
    class=${v("dx-input",D(e.size))}
    id=${e.id??!1}
    type=${e.type??"text"}
    placeholder=${e.placeholder??!1}
    aria-label=${e.ariaLabel??!1}
    aria-describedby=${e.ariaDescribedby??!1}
    aria-invalid=${()=>f(e.invalid??!1)?"true":!1}
    .value=${()=>f(e.value??"")}
    ?disabled=${()=>f(e.disabled??!1)}
    @input=${t=>e.onInput?.(t.target.value,t)}
    @blur=${t=>e.onBlur?.(t)}
  />`}function ta(e){return o`<textarea
    class=${v("dx-input dx-textarea",D(e.size))}
    id=${e.id??!1}
    rows=${e.rows??3}
    placeholder=${e.placeholder??!1}
    aria-label=${e.ariaLabel??!1}
    aria-invalid=${()=>f(e.invalid??!1)?"true":!1}
    .value=${()=>f(e.value??"")}
    ?disabled=${()=>f(e.disabled??!1)}
    @input=${t=>e.onInput?.(t.target.value,t)}
    @blur=${t=>e.onBlur?.(t)}
  ></textarea>`}function na(e){let t=e.id??L("dx-f"),n=L("dx-fh"),s=()=>!!f(e.error??!1)||f(e.invalid??!1),r=e.control?e.control({id:t,invalid:s,ariaDescribedby:n}):Sn({...e,id:t,invalid:s,ariaDescribedby:n});return o`<div class="dx-field">
    <label class="dx-field-label" for=${t}>${e.label}${e.required?o`<span class="dx-req" aria-hidden="true">*</span>`:""}</label>
    ${r}
    ${()=>{let a=f(e.error??!1);return a?o`<p class="dx-field-msg is-error" id=${n} role="alert">${a}</p>`:e.hint?o`<p class="dx-field-msg" id=${n}>${e.hint}</p>`:""}}
  </div>`}function sa(e){return o`<select
    class=${v("dx-select",D(e.size))}
    id=${e.id??!1}
    aria-label=${e.ariaLabel??!1}
    .value=${()=>f(e.value??"")}
    ?disabled=${()=>f(e.disabled??!1)}
    @change=${t=>e.onChange?.(t.target.value)}
  >${e.placeholder?o`<option value="" disabled>${e.placeholder}</option>`:""}${R(()=>f(e.options),t=>t.value,t=>o`<option value=${t.value} ?disabled=${t.disabled??!1}>${t.label}</option>`)}</select>`}function aa(e){let t=e.id??L("dx-sw");return o`<button
    class="dx-switch"
    role="switch"
    id=${t}
    type="button"
    aria-checked=${()=>f(e.checked)?"true":"false"}
    ?disabled=${()=>f(e.disabled??!1)}
    @click=${()=>e.onChange?.(!f(e.checked))}
  ><span class="dx-switch-track" aria-hidden="true"><span class="dx-switch-thumb"></span></span>${e.label?o`<span class="dx-switch-label">${e.label}</span>`:""}</button>`}function Y(e){let t=e.id??L("dx-cb");return o`<label class="dx-check" for=${t}>
    <input
      type="checkbox"
      id=${t}
      class="dx-check-input"
      aria-label=${e.ariaLabel??!1}
      .checked=${()=>f(e.checked)}
      ?disabled=${()=>f(e.disabled??!1)}
      @change=${n=>e.onChange?.(n.target.checked)}
    />
    <span class="dx-check-box" aria-hidden="true"></span>
    ${e.label?o`<span class="dx-check-label">${e.label}</span>`:""}
  </label>`}function ra(e){let t=e.name??L("dx-rg");return o`<div class="dx-radios" role="radiogroup" aria-label=${e.ariaLabel??!1}>${R(()=>f(e.options),n=>n.value,n=>{let s=L("dx-r");return o`<label class="dx-radio" for=${s}>
        <input
          type="radio"
          id=${s}
          name=${t}
          value=${n.value}
          class="dx-radio-input"
          .checked=${()=>f(e.value??"")===n.value}
          ?disabled=${n.disabled??!1}
          @change=${()=>e.onChange?.(n.value)}
        />
        <span class="dx-radio-dot" aria-hidden="true"></span><span class="dx-radio-label">${n.label}</span>
      </label>`})}</div>`}function oa(e){let t=y(""),n=()=>f(e.value??[]),s=e.separators??[","],r=()=>{let p=t().trim();if(p){if((e.unique??!0)&&n().includes(p)){t.set("");return}e.onChange?.([...n(),p]),t.set("")}},a=p=>{e.onChange?.(n().filter((d,c)=>c!==p))},i=p=>{p.key==="Enter"||s.includes(p.key)?(p.preventDefault(),r()):p.key==="Backspace"&&t()===""&&n().length>0&&a(n().length-1)};return o`<div class=${v("dx-tags",D(e.size))} role="group" aria-label=${e.ariaLabel??!1}>
    ${R(()=>n(),(p,d)=>`${d}:${p}`,(p,d)=>o`<span class="dx-tag">${p}<button
          class="dx-tag-x"
          type="button"
          aria-label=${`Remove ${p}`}
          ?disabled=${()=>f(e.disabled??!1)}
          @click=${()=>a(d)}
        >×</button></span>`)}
    <input
      class="dx-tags-input"
      type="text"
      placeholder=${e.placeholder??!1}
      aria-label=${e.ariaLabel??"Add a tag"}
      .value=${()=>t()}
      ?disabled=${()=>f(e.disabled??!1)}
      @input=${p=>t.set(p.target.value)}
      @keydown=${i}
      @blur=${()=>r()}
    />
  </div>`}var He=(e,t)=>e.value?e.value(t):t[e.key]??"",yt=e=>typeof e=="number"&&Number.isFinite(e),Ln=/^[=+\-@\t\r]/,ht=e=>{let t=String(e);return Ln.test(t)&&(t="'"+t),/[",\r\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};function An(e,t){let n=t.map(r=>ht(r.label)).join(","),s=e.map(r=>t.map(a=>ht(He(a,r))).join(",")).join(`\r
`);return s?`${n}\r
${s}`:n}var ve=e=>String(e).replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[t]);function On(e,t){let n=t.map(r=>`<th>${ve(r.label)}</th>`).join(""),s=e.map(r=>`<tr>${t.map(a=>{let i=He(a,r);return yt(i)?`<td style="mso-number-format:General">${ve(i)}</td>`:`<td>${ve(i)}</td>`}).join("")}</tr>`).join("");return`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"/><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Sheet1</x:Name></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1"><thead><tr>${n}</tr></thead><tbody>${s}</tbody></table></body></html>`}var Q=new TextEncoder;function Dn(e){let t="",n=e;do t=String.fromCharCode(65+n%26)+t,n=Math.floor(n/26)-1;while(n>=0);return t}function In(e,t){let n=(a,i,p)=>{let d=`${Dn(a)}${i}`;return yt(p)?`<c r="${d}"><v>${p}</v></c>`:`<c r="${d}" t="inlineStr"><is><t xml:space="preserve">${ve(p)}</t></is></c>`},s=`<row r="1">${t.map((a,i)=>n(i,1,a.label)).join("")}</row>`,r=e.map((a,i)=>`<row r="${i+2}">${t.map((p,d)=>n(d,i+2,He(p,a))).join("")}</row>`).join("");return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${s}${r}</sheetData></worksheet>`}var Pn=(()=>{let e=new Uint32Array(256);for(let t=0;t<256;t++){let n=t;for(let s=0;s<8;s++)n=n&1?3988292384^n>>>1:n>>>1;e[t]=n>>>0}return e})();function Nn(e){let t=4294967295;for(let n=0;n<e.length;n++)t=Pn[(t^e[n])&255]^t>>>8;return(t^4294967295)>>>0}function zn(e){let t=[],n=[],s=0,r=m=>new Uint8Array([m&255,m>>>8&255]),a=m=>new Uint8Array([m&255,m>>>8&255,m>>>16&255,m>>>24&255]),i=m=>{t.push(m),s+=m.length};for(let m of e){let h=Q.encode(m.name),T=Nn(m.data);n.push({name:m.name,data:m.data,crc:T,offset:s}),i(a(67324752)),i(r(20)),i(r(0)),i(r(0)),i(r(0)),i(r(0)),i(a(T)),i(a(m.data.length)),i(a(m.data.length)),i(r(h.length)),i(r(0)),i(h),i(m.data)}let p=s;for(let m of n){let h=Q.encode(m.name);i(a(33639248)),i(r(20)),i(r(20)),i(r(0)),i(r(0)),i(r(0)),i(r(0)),i(a(m.crc)),i(a(m.data.length)),i(a(m.data.length)),i(r(h.length)),i(r(0)),i(r(0)),i(r(0)),i(r(0)),i(a(0)),i(a(m.offset)),i(h)}let d=s-p;i(a(101010256)),i(r(0)),i(r(0)),i(r(n.length)),i(r(n.length)),i(a(d)),i(a(p)),i(r(0));let c=t.reduce((m,h)=>m+h.length,0),l=new Uint8Array(c),u=0;for(let m of t)l.set(m,u),u+=m.length;return l}var Fn=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,Hn=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,Vn=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,Kn=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;function Un(e,t){return zn([{name:"[Content_Types].xml",data:Q.encode(Fn)},{name:"_rels/.rels",data:Q.encode(Hn)},{name:"xl/workbook.xml",data:Q.encode(Vn)},{name:"xl/_rels/workbook.xml.rels",data:Q.encode(Kn)},{name:"xl/worksheets/sheet1.xml",data:Q.encode(In(e,t))}])}var ze={csv:"text/csv;charset=utf-8",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};function Fe(e,t,n){let s=globalThis.document,r=globalThis.URL;if(!s||!r)return;let a=new Blob([t],{type:n}),i=r.createObjectURL(a),p=s.createElement("a");p.href=i,p.download=e,s.body.appendChild(p),p.click(),p.remove(),r.revokeObjectURL(i)}function $t(e,t,n,s="export"){return n==="csv"?Fe(`${s}.csv`,An(e,t),ze.csv):n==="xls"?Fe(`${s}.xls`,On(e,t),ze.xls):Fe(`${s}.xlsx`,Un(e,t),ze.xlsx)}var Bn={csv:"CSV",xls:"Excel (.xls)",xlsx:"Excel (.xlsx)"};function Ke(e){let t=y(!1),n=e.formats??["csv","xls","xlsx"],s=r=>{$t(e.rows(),e.columns,r,e.filename??"export"),t.set(!1)};return o`<div
    class="dx-export"
    @focusout=${r=>{let a=r.currentTarget,i=r.relatedTarget;(!i||!a.contains(i))&&t.set(!1)}}
  >
    <button class="dx-btn dx-export-btn" type="button" aria-haspopup="menu" aria-expanded=${()=>t()?"true":"false"} @click=${()=>t.set(!t())}>
      <span class="dx-export-ico" aria-hidden="true">⤓</span>${e.label??"Export"}<span class="dx-s2-caret" aria-hidden="true">▾</span>
    </button>
    <div class="dx-export-menu" role="menu" ?hidden=${()=>!t()}>${n.map(r=>o`<button class="dx-export-item" role="menuitem" type="button" @click=${()=>s(r)}>${Bn[r]}</button>`)}</div>
  </div>`}var Ve=(e,t)=>e.value?e.value(t):t[e.key]??"",Tt=e=>{let t=e.align??(e.numeric?"right":null);return t?`dx-ta-${t}`:""};function fa(e){let t=e.columns.map(g=>({key:g.key,label:g.label,value:g.value})),n=e.exportable===!0?{}:e.exportable||null,s=y(null),r=y(!1),a=B(()=>{let g=s(),w=f(e.rows);if(!g)return w;let k=e.columns.find(A=>A.key===g);if(!k)return w;let M=r()?-1:1;return[...w].sort((A,O)=>{let q=Ve(k,A),_=Ve(k,O);return typeof q=="number"&&typeof _=="number"?(q-_)*M:String(q).localeCompare(String(_))*M})}),i=g=>{g.sortable&&(s()===g.key?r.set(!r()):(s.set(g.key),r.set(!1)))},p=y(new Set),d=g=>{p.set(g),e.onSelectionChange?.([...g])},c=(g,w)=>{let k=new Set(p());w?k.add(g):k.delete(g),d(k)},l=()=>f(e.rows).map(g=>e.rowKey(g)),u=()=>{let g=l();return g.length>0&&g.every(w=>p().has(w))},m=g=>{let w=new Set(p());for(let k of l())g?w.add(k):w.delete(k);d(w)},h=g=>{let w=v(g.sortable&&"is-sortable",g.numeric&&"dx-num",Tt(g)),k=()=>s()===g.key?r()?"\u25BC":"\u25B2":"",M=()=>g.sortable?s()===g.key?r()?"descending":"ascending":"none":!1,A=O=>{g.sortable&&(O.key==="Enter"||O.key===" ")&&(O.preventDefault(),i(g))};return o`<th
      class=${w}
      aria-sort=${M}
      tabindex=${g.sortable?"0":!1}
      @click=${()=>i(g)}
      @keydown=${A}
    >${g.label}<span class="dx-arrow" aria-hidden="true">${k}</span></th>`},T=g=>{let w=e.rowKey(g),k=e.onRow?M=>{(M.key==="Enter"||M.key===" ")&&(M.preventDefault(),e.onRow(g))}:void 0;return o`<tr
      class=${()=>v(e.selectable&&p().has(w)&&"is-selected",e.onRow&&"is-click")}
      tabindex=${e.onRow?"0":!1}
      @click=${e.onRow?()=>e.onRow(g):void 0}
      @keydown=${k}
    >${e.selectable?o`<td class="dx-tbl-sel" @click=${M=>M.stopPropagation()}>${Y({checked:()=>p().has(w),onChange:M=>c(w,M)})}</td>`:""}${R(e.columns,M=>M.key,M=>o`<td class=${v(M.numeric&&"dx-num",Tt(M))}>${M.render?M.render(g):String(Ve(M,g))}</td>`)}</tr>`},x=()=>e.columns.length+(e.selectable?1:0),$=()=>o`${Array.from({length:4},()=>o`<tr class="dx-tbl-skel" aria-hidden="true">${Array.from({length:x()},()=>o`<td><span class="dx-skel dx-skel-line"></span></td>`)}</tr>`)}`,b=()=>f(e.loading??!1);return o`<section class="dx-card">
    ${e.title||n||e.toolbar?o`<div class="dx-tbl-toolbar">
          ${e.title?o`<h2 class="dx-card-title">${e.title}</h2>`:""}
          <div class="dx-spacer"></div>
          ${e.toolbar??""}
          ${n?Ke({rows:()=>a(),columns:t,filename:n.filename,formats:n.formats}):""}
        </div>`:""}
    <div class="dx-tbl-wrap">
      <table class=${v("dx-tbl",e.density==="compact"&&"is-compact",e.striped&&"is-striped",e.stickyHeader&&"is-sticky")} aria-label=${e.title??"Data"}>
        <thead><tr>${e.selectable?o`<th class="dx-tbl-sel">${Y({checked:()=>u(),onChange:g=>m(g)})}</th>`:""}${R(e.columns,g=>g.key,h)}</tr></thead>
        <tbody>${()=>b()?$():""}${R(()=>b()?[]:a(),g=>e.rowKey(g),T)}</tbody>
      </table>
    </div>
  </section>`}var _n=e=>typeof e=="function"?e():e;function kt(e,t,n,s,r=4){if(s===0||t<=0)return{start:0,end:0};let a=Math.floor(e/t),i=Math.ceil(n/t),p=Math.max(0,a-r),d=Math.min(s,a+i+r);return{start:p,end:d}}var jn=0;function qn(e){let t=`dxv${jn++}`,n=y(0),s=e.overscan??4,r=()=>_n(e.rows),a=()=>kt(n(),e.rowHeight,e.height,r().length,s),i=()=>{let{start:p,end:d}=a(),c=r(),l=[];for(let u=p;u<d;u++)l.push({row:c[u],index:u});return l};return vt(()=>{let p=document.querySelector(`[data-dxv="${t}"]`);if(!p)return;let d=p.querySelector(".dx-vlist-sizer"),c=p.querySelector(".dx-vlist-win");p.style.height=`${e.height}px`,c.style.setProperty("--dxv-h",`${e.rowHeight}px`);let l=()=>{n.set(p.scrollTop)};p.addEventListener("scroll",l,{passive:!0});let u=z(()=>{d.style.height=`${r().length*e.rowHeight}px`,c.style.transform=`translateY(${a().start*e.rowHeight}px)`});S(()=>{p.removeEventListener("scroll",l),u()})}),o`<div class="dx-vlist" data-dxv=${t}>
    <div class="dx-vlist-sizer"></div>
    <div class="dx-vlist-win">${R(()=>i(),p=>e.key(p.row,p.index),p=>o`<div class="dx-vlist-row">${e.render(p.row,p.index)}</div>`)}</div>
  </div>`}function Gn(){return globalThis.document?.documentElement??null}function Ue(e){let t=Gn();t&&(e==="system"?t.removeAttribute("data-theme"):t.setAttribute("data-theme",e))}function Wn(e="system"){let t=y(e);return Ue(e),{theme:()=>t(),setTheme(n){t.set(n),Ue(n)},toggle(){let n=t()==="dark"?"light":"dark";t.set(n),Ue(n)}}}function Ma(e){return o`<div class=${`dx-alert is-${e.tone??"info"}`} role=${e.tone==="neg"?"alert":"status"}>
    ${e.icon?o`<span class="dx-alert-ico" aria-hidden="true">${e.icon}</span>`:""}
    <div class="dx-alert-body">
      ${e.title?o`<div class="dx-alert-title">${e.title}</div>`:""}
      ${e.body?o`<div class="dx-alert-text">${()=>f(e.body)}</div>`:""}
    </div>
    ${e.onDismiss?o`<button class="dx-alert-x" aria-label="Dismiss" @click=${()=>e.onDismiss()}>×</button>`:""}
  </div>`}function Ra(e){let t=e.title?L("dx-modal"):"",n=s=>{s.key==="Escape"&&e.onClose?.()};return o`<div
    class=${v("dx-modal-backdrop",e.size&&`is-${e.size}`)}
    ?hidden=${()=>!f(e.open)}
    @click=${s=>{s.target===s.currentTarget&&e.onClose?.()}}
    @keydown=${n}
  >
    <div class="dx-modal" role="dialog" aria-modal="true" aria-labelledby=${t||!1}>
      ${e.title?o`<div class="dx-modal-head"><h2 class="dx-modal-title" id=${t}>${e.title}</h2><button class="dx-modal-x" aria-label="Close" @click=${()=>e.onClose?.()}>×</button></div>`:""}
      <div class="dx-modal-body">${()=>f(e.body)}</div>
      ${e.footer?o`<div class="dx-modal-foot">${()=>f(e.footer)}</div>`:""}
    </div>
  </div>`}function Ea(e){let t=L("dx-tip");return o`<span class=${v("dx-tip-wrap",`is-${e.placement??"top"}`)} tabindex="0" aria-describedby=${t}>
    ${e.children}<span class="dx-tip" role="tooltip" id=${t}>${e.tip}</span>
  </span>`}function Ca(e={}){let t=e.kind??"line";if(t==="line"){let n=e.lines??3;return o`<div class="dx-skel-lines" aria-hidden="true">${Array.from({length:n},()=>o`<span class="dx-skel dx-skel-line"></span>`)}</div>`}return o`<span class=${`dx-skel dx-skel-${t}`} aria-hidden="true"></span>`}function Sa(e="Loading"){return o`<span class="dx-spinner" role="status" aria-label=${e}></span>`}function La(e){let t=e.max??100;return o`<div class="dx-progress-row">
    <progress class=${v("dx-progress",e.tone&&`is-${e.tone}`)} max=${t} value=${()=>f(e.value)}></progress>
    ${e.showValue?o`<span class="dx-progress-val">${()=>Math.round(f(e.value)/t*100)}%</span>`:""}
  </div>`}function Aa(e){let t=()=>Math.max(0,Math.min(1,f(e.value)))*100;return o`<div class=${v("dx-meter",e.tone&&`is-${e.tone}`)} role="progressbar" aria-label=${e.label??!1}>
    <svg class="dx-meter-svg" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
      <rect class="dx-meter-bg" x="0" y="0" width="100" height="6" rx="3"></rect>
      <rect class="dx-meter-fill" x="0" y="0" width=${()=>t()} height="6" rx="3"></rect>
    </svg>
  </div>`}function Oa(e={}){let t=()=>{let r=f(e.value);return typeof r=="number"?Math.max(0,Math.min(1,r)):void 0},n=()=>t()===void 0,s=()=>(t()??0)*100;return o`<div
    class=${()=>v("dx-topbar",e.tone&&`is-${e.tone}`,n()&&"is-indeterminate",f(e.done??!1)&&"is-done")}
    role="progressbar"
    aria-hidden=${()=>f(e.done??!1)?"true":"false"}
  >
    <svg class="dx-topbar-svg" viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden="true">
      <rect class="dx-topbar-fill" x="0" y="0" width=${()=>n()?100:s()} height="2"></rect>
    </svg>
  </div>`}function Da(e){return o`<div class="dx-empty">
    ${e.icon?o`<div class="dx-empty-ico" aria-hidden="true">${e.icon}</div>`:""}
    <div class="dx-empty-title">${e.title}</div>
    ${e.description?o`<p class="dx-empty-desc">${e.description}</p>`:""}
    ${e.action?oe({label:e.action.label,variant:"primary",onClick:e.action.onClick}):""}
  </div>`}function Fa(e){let t=n=>o`<button
      class=${()=>v("dx-tab",f(e.active)===n.id&&"is-active")}
      role="tab"
      type="button"
      aria-selected=${()=>f(e.active)===n.id?"true":"false"}
      ?disabled=${n.disabled??!1}
      @click=${()=>e.onSelect?.(n.id)}
    >${n.label}${n.count!==void 0?o`<span class="dx-tab-count">${()=>f(n.count)}</span>`:""}</button>`;return o`<div class="dx-tabs" role="tablist" aria-label=${e.ariaLabel??!1}>${R(()=>f(e.tabs),n=>n.id,t)}</div>`}function Ha(e){return o`<div class=${v("dx-seg",e.size==="md"&&"is-md")} role="tablist" aria-label=${e.ariaLabel??!1}>${R(()=>f(e.options),t=>t.value,t=>o`<button
        class=${()=>v("dx-seg-item",f(e.value)===t.value&&"is-active")}
        role="tab"
        type="button"
        aria-selected=${()=>f(e.value)===t.value?"true":"false"}
        @click=${()=>e.onChange?.(t.value)}
      >${t.label}</button>`)}</div>`}function Va(e){let t=e.length-1;return o`<nav class="dx-crumbs" aria-label="Breadcrumb"><ol>${e.map((n,s)=>o`<li>${s===t||!n.onClick?o`<span class="dx-crumb is-current" aria-current=${s===t?"page":!1}>${n.label}</span>`:o`<button class="dx-crumb dx-link-btn" @click=${()=>n.onClick()}>${n.label}</button>`}${s<t?o`<span class="dx-crumb-sep" aria-hidden="true">/</span>`:""}</li>`)}</ol></nav>`}function Ka(e){let t=s=>o`<button
      class=${()=>v("dx-pnav-item",f(e.active)===s.id&&"is-active")}
      type="button"
      aria-current=${()=>f(e.active)===s.id?"page":!1}
      @click=${()=>e.onSelect?.(s.id)}
    >
      ${s.icon?o`<span class="dx-pnav-ico" aria-hidden="true">${s.icon}</span>`:o`<span class="dx-dot" aria-hidden="true"></span>`}
      <span class="dx-pnav-label">${s.label}</span>
      ${s.badge!==void 0?o`<span class="dx-pnav-badge">${()=>f(s.badge)}</span>`:""}
    </button>`,n=s=>o`<div class="dx-pnav-group">${s.label?o`<div class="dx-pnav-grouplabel">${s.label}</div>`:""}${s.items.map(t)}</div>`;return o`<nav class="dx-pnav" aria-label=${e.ariaLabel??"Navigation"}>${()=>f(e.groups).map(n)}</nav>`}function Ua(e){let t=v("dx-avatar2",e.size&&e.size!=="md"&&`is-${e.size}`);return e.src?o`<img class=${t} src=${e.src} alt=${e.name??""} />`:o`<span class=${t} role="img" aria-label=${e.name??!1}>${e.initials??"?"}</span>`}function Ba(e){return e?o`<div class="dx-divider has-label" role="separator"><span>${e}</span></div>`:o`<hr class="dx-divider" />`}function Ya(e){let t=y(!1),n=y(""),s=()=>f(e.options),r=()=>{let l=f(e.value??(e.multiple?[]:""));return Array.isArray(l)?l:l?[l]:[]},a=l=>r().includes(l),i=()=>{let l=n().trim().toLowerCase();return l?s().filter(u=>u.label.toLowerCase().includes(l)):s()},p=l=>s().find(u=>u.value===l)?.label??l,d=l=>{if(e.multiple){let u=a(l)?r().filter(m=>m!==l):[...r(),l];e.onChange?.(u)}else e.onChange?.(l),t.set(!1),n.set("")},c=()=>{let l=r();return l.length===0?o`<span class="dx-s2-ph">${e.placeholder??"Select\u2026"}</span>`:e.multiple?o`<span class="dx-s2-chips">${l.map(u=>o`<span class="dx-s2-chip">${p(u)}<button class="dx-s2-chipx" aria-label=${`Remove ${p(u)}`} @click=${m=>{m.stopPropagation(),d(u)}}>×</button></span>`)}</span>`:p(l[0])};return o`<div
    class=${v("dx-s2",D(e.size),e.multiple&&"is-multi")}
    @focusout=${l=>{let u=l.currentTarget,m=l.relatedTarget;(!m||!u.contains(m))&&t.set(!1)}}
  >
    <button
      class="dx-s2-face"
      type="button"
      aria-haspopup="listbox"
      aria-expanded=${()=>t()?"true":"false"}
      aria-label=${e.ariaLabel??!1}
      @click=${()=>t.set(!t())}
    >${()=>c()}<span class="dx-s2-caret" aria-hidden="true">▾</span></button>
    <div class="dx-s2-pop" role="listbox" ?hidden=${()=>!t()}>
      <input
        class="dx-s2-search"
        type="search"
        placeholder=${e.searchPlaceholder??"Filter\u2026"}
        aria-label="Filter options"
        .value=${()=>n()}
        @input=${l=>n.set(l.target.value)}
      />
      <div class="dx-s2-list">${R(()=>i(),l=>l.value,l=>o`<button
            class=${()=>v("dx-s2-opt",a(l.value)&&"is-selected")}
            role="option"
            type="button"
            aria-selected=${()=>a(l.value)?"true":"false"}
            @click=${()=>d(l.value)}
          ><span class="dx-s2-check" aria-hidden="true">✓</span>${l.label}</button>`)}</div>
      ${()=>i().length===0?o`<div class="dx-s2-empty">No matches</div>`:""}
    </div>
  </div>`}var wt=["January","February","March","April","May","June","July","August","September","October","November","December"],Mt=["Su","Mo","Tu","We","Th","Fr","Sa"],he=e=>String(e).padStart(2,"0"),Rt=(e,t,n)=>`${e}-${he(t+1)}-${he(n)}`;function Qa(e){let t=e.monthNames??wt,n=e.weekdayNames??Mt,s=e.weekStart??0,r=n.slice(s).concat(n.slice(0,s)),a=y(!1),i=new Date,p=()=>{let $=f(e.value??""),b=/^(\d{4})-(\d{2})-(\d{2})$/.exec($);return b?{y:+b[1],m:+b[2]-1,d:+b[3]}:null},d=p(),c=y(d?.y??i.getFullYear()),l=y(d?.m??i.getMonth()),u=$=>{let b=l()+$,g=c();b<0?(b=11,g--):b>11&&(b=0,g++),l.set(b),c.set(g)},m=()=>{let $=c(),b=l(),g=(new Date($,b,1).getDay()-s+7)%7,w=new Date($,b+1,0).getDate(),k=[];for(let M=0;M<g;M++)k.push(null);for(let M=1;M<=w;M++)k.push(M);return k},h=$=>{let b=p();return!!b&&b.y===c()&&b.m===l()&&b.d===$},T=$=>i.getFullYear()===c()&&i.getMonth()===l()&&i.getDate()===$,x=()=>f(e.value??"")||(e.placeholder??"Pick a date");return o`<div
    class=${v("dx-dp",D(e.size))}
    @focusout=${$=>{let b=$.currentTarget,g=$.relatedTarget;(!g||!b.contains(g))&&a.set(!1)}}
  >
    <button
      class=${()=>v("dx-dp-face",!f(e.value??"")&&"is-empty")}
      type="button"
      aria-haspopup="dialog"
      aria-expanded=${()=>a()?"true":"false"}
      aria-label=${e.ariaLabel??!1}
      @click=${()=>a.set(!a())}
    ><span class="dx-dp-ico" aria-hidden="true">📅</span>${()=>x()}</button>
    <div class="dx-dp-pop" role="dialog" ?hidden=${()=>!a()}>
      <div class="dx-dp-head">
        <button class="dx-btn is-icon" type="button" aria-label="Previous month" @click=${()=>u(-1)}>‹</button>
        <span class="dx-dp-title">${()=>`${t[l()]} ${c()}`}</span>
        <button class="dx-btn is-icon" type="button" aria-label="Next month" @click=${()=>u(1)}>›</button>
      </div>
      <div class="dx-dp-grid dx-dp-dow">${r.map($=>o`<span class="dx-dp-wd">${$}</span>`)}</div>
      <div class="dx-dp-grid">${()=>m().map($=>$===null?o`<span class="dx-dp-cell is-empty"></span>`:o`<button
                class=${v("dx-dp-cell",h($)&&"is-selected",T($)&&"is-today")}
                type="button"
                aria-pressed=${h($)?"true":"false"}
                @click=${()=>{e.onChange?.(Rt(c(),l(),$)),a.set(!1)}}
              >${$}</button>`)}</div>
    </div>
  </div>`}function Xa(e){let t=e.monthNames??wt,n=e.weekdayNames??Mt,s=e.weekStart??0,r=n.slice(s).concat(n.slice(0,s)),a=y(!1),i=new Date,p=()=>f(e.start??""),d=()=>f(e.end??""),c=/^(\d{4})-(\d{2})-(\d{2})$/.exec(p()),l=y(c?+c[1]:i.getFullYear()),u=y(c?+c[2]-1:i.getMonth()),m=k=>{let M=u()+k,A=l();M<0?(M=11,A--):M>11&&(M=0,A++),u.set(M),l.set(A)},h=()=>{let k=l(),M=u(),A=(new Date(k,M,1).getDay()-s+7)%7,O=new Date(k,M+1,0).getDate(),q=[];for(let _=0;_<A;_++)q.push(null);for(let _=1;_<=O;_++)q.push(_);return q},T=k=>Rt(l(),u(),k),x=k=>T(k)===p(),$=k=>T(k)===d(),b=k=>{let M=p(),A=d(),O=T(k);return!!M&&!!A&&O>M&&O<A},g=k=>{let M=p(),A=d(),O=T(k);!M||M&&A?e.onChange?.(O,""):O>=M?(e.onChange?.(M,O),a.set(!1)):e.onChange?.(O,"")},w=()=>{let k=p(),M=d();return k?M?`${k} \u2192 ${M}`:`${k} \u2192 \u2026`:e.placeholder??"Pick a range"};return o`<div
    class=${v("dx-dr",D(e.size))}
    @focusout=${k=>{let M=k.currentTarget,A=k.relatedTarget;(!A||!M.contains(A))&&a.set(!1)}}
  >
    <button
      class=${()=>v("dx-dr-face",!p()&&"is-empty")}
      type="button"
      aria-haspopup="dialog"
      aria-expanded=${()=>a()?"true":"false"}
      aria-label=${e.ariaLabel??!1}
      @click=${()=>a.set(!a())}
    ><span class="dx-dr-ico" aria-hidden="true">📅</span>${()=>w()}</button>
    <div class="dx-dr-pop" role="dialog" ?hidden=${()=>!a()}>
      <div class="dx-dr-head">
        <button class="dx-btn is-icon" type="button" aria-label="Previous month" @click=${()=>m(-1)}>‹</button>
        <span class="dx-dr-title">${()=>`${t[u()]} ${l()}`}</span>
        <button class="dx-btn is-icon" type="button" aria-label="Next month" @click=${()=>m(1)}>›</button>
      </div>
      <div class="dx-dp-grid dx-dp-dow">${r.map(k=>o`<span class="dx-dp-wd">${k}</span>`)}</div>
      <div class="dx-dp-grid">${()=>h().map(k=>k===null?o`<span class="dx-dp-cell is-empty"></span>`:o`<button
                class=${v("dx-dp-cell",(x(k)||$(k))&&"is-selected",b(k)&&"is-in-range")}
                type="button"
                aria-pressed=${x(k)||$(k)?"true":"false"}
                @click=${()=>g(k)}
              >${k}</button>`)}</div>
    </div>
  </div>`}function Ja(e={}){let t=e.seconds??60,n=y(e.mode==="stopwatch"?0:t),s=y(!1),r,a=()=>{s.set(!1),r!==void 0&&clearInterval(r),r=void 0},i=()=>{e.mode==="stopwatch"?n.update(l=>l+1):(n.update(l=>Math.max(0,l-1)),n()<=0&&(a(),e.onComplete?.()))},p=()=>{s()||(e.mode!=="stopwatch"&&n()<=0&&n.set(t),s.set(!0),r=setInterval(i,1e3))},d=()=>{a(),n.set(e.mode==="stopwatch"?0:t)};e.running&&p(),S(a);let c=()=>{let l=n();return`${he(Math.floor(l/60))}:${he(l%60)}`};return o`<div class="dx-timer">
    <span class=${()=>v("dx-timer-face",s()&&"is-running",e.mode!=="stopwatch"&&n()<=0&&"is-done")} role="timer" aria-live="off">${()=>c()}</span>
    ${e.controls===!1?"":o`<div class="dx-timer-ctl">
          <button class="dx-btn is-icon" type="button" aria-label="Start" @click=${p}>▶</button>
          <button class="dx-btn is-icon" type="button" aria-label="Pause" @click=${a}>⏸</button>
          <button class="dx-btn is-icon" type="button" aria-label="Reset" @click=${d}>↺</button>
        </div>`}
  </div>`}function Et(e){let t=e.width??100,n=e.height??28,s=1.5,r=()=>{let d=f(e.data);if(d.length===0)return[];let c=Math.min(...d),u=Math.max(...d)-c||1,m=d.length>1?(t-s*2)/(d.length-1):0;return d.map((h,T)=>[s+T*m,n-s-(h-c)/u*(n-s*2)])},a=()=>r().map(([d,c])=>`${d.toFixed(1)},${c.toFixed(1)}`).join(" "),i=()=>{let d=r();if(d.length===0)return"";let c=d[0],l=d[d.length-1];return`${c[0].toFixed(1)},${n} ${a()} ${l[0].toFixed(1)},${n}`},p=()=>{let d=r();return d.length?d[d.length-1]:[0,0]};return o`<svg
    class=${v("dx-spark",e.tone&&`is-${e.tone}`)}
    viewBox=${`0 0 ${t} ${n}`}
    preserveAspectRatio="none"
    role="img"
    aria-label=${e.ariaLabel??!1}
  >${e.fill?o`<polyline class="dx-spark-fill" points=${()=>i()}></polyline>`:""}<polyline
      class="dx-spark-line"
      points=${()=>a()}
    ></polyline>${e.dot?o`<circle class="dx-spark-dot" r="2" cx=${()=>p()[0].toFixed(1)} cy=${()=>p()[1].toFixed(1)}></circle>`:""}</svg>`}var I=e=>e.toISOString().slice(0,10),N=(e,t,n)=>new Date(Date.UTC(e,t-1,n));function Ct(e){let t=e%19,n=Math.floor(e/100),s=e%100,r=Math.floor(n/4),a=n%4,i=Math.floor((n+8)/25),p=Math.floor((n-i+1)/3),d=(19*t+n-r-p+15)%30,c=Math.floor(s/4),l=s%4,u=(32+2*a+2*c-d-l)%7,m=Math.floor((t+11*d+22*u)/451),h=Math.floor((d+u-7*m+114)/31),T=(d+u-7*m+114)%31+1;return N(e,h,T)}var ee=(e,t)=>new Date(Ct(e).getTime()+t*864e5);function sr(e,t,n,s){let r=N(e,t,1),a=(n-r.getUTCDay()+7)%7;return N(e,t,1+a+(s-1)*7)}var ye={"pt-AO":e=>[{date:I(N(e,1,1)),name:"Ano Novo",type:"public"},{date:I(N(e,2,4)),name:"Dia do In\xEDcio da Luta Armada",type:"public"},{date:I(ee(e,-47)),name:"Ter\xE7a-feira de Carnaval",type:"public"},{date:I(N(e,3,8)),name:"Dia Internacional da Mulher",type:"public"},{date:I(N(e,3,23)),name:"Dia da Liberta\xE7\xE3o da \xC1frica Austral",type:"public"},{date:I(ee(e,-2)),name:"Sexta-feira Santa",type:"public"},{date:I(N(e,4,4)),name:"Dia da Paz e Reconcilia\xE7\xE3o Nacional",type:"public"},{date:I(N(e,5,1)),name:"Dia do Trabalhador",type:"public"},{date:I(N(e,9,17)),name:"Dia do Fundador da Na\xE7\xE3o e do Her\xF3i Nacional",type:"public"},{date:I(N(e,11,2)),name:"Dia dos Finados",type:"public"},{date:I(N(e,11,11)),name:"Dia da Independ\xEAncia Nacional",type:"public"},{date:I(N(e,12,25)),name:"Dia de Natal e da Fam\xEDlia",type:"public"}],en:e=>[{date:I(N(e,1,1)),name:"New Year's Day",type:"public"},{date:I(ee(e,-2)),name:"Good Friday",type:"public"},{date:I(ee(e,1)),name:"Easter Monday",type:"public"},{date:I(N(e,5,1)),name:"Labour Day",type:"public"},{date:I(N(e,12,25)),name:"Christmas Day",type:"public"},{date:I(N(e,12,26)),name:"Boxing Day",type:"public"}],"pt-PT":e=>[{date:I(N(e,1,1)),name:"Ano Novo",type:"public"},{date:I(ee(e,-47)),name:"Carnaval",type:"observance"},{date:I(ee(e,-2)),name:"Sexta-feira Santa",type:"public"},{date:I(Ct(e)),name:"P\xE1scoa",type:"public"},{date:I(N(e,4,25)),name:"Dia da Liberdade",type:"public"},{date:I(N(e,5,1)),name:"Dia do Trabalhador",type:"public"},{date:I(N(e,6,10)),name:"Dia de Portugal",type:"public"},{date:I(N(e,12,25)),name:"Natal",type:"public"}]};function ar(e,t){ye[e]=t}function Be(e,t){let n=e.split("-")[0],s=ye[e]??ye[n]??ye.en;return s?s(t):[]}function rr(e,t){let n=new Map;for(let s of t)for(let r of Be(e,s))n.has(r.date)||n.set(r.date,r);return n}var je=e=>String(e).padStart(2,"0"),_e=(e,t,n)=>`${e}-${je(t+1)}-${je(n)}`,Yn=(e,t,n)=>new Date(Date.UTC(e,t,n)).getUTCDay(),Qn=(e,t)=>new Date(Date.UTC(e,t+1,0)).getUTCDate();function Xn(e,t){let n=new Intl.DateTimeFormat(e,{weekday:"short",timeZone:"UTC"}),s=Array.from({length:7},(r,a)=>n.format(new Date(Date.UTC(1970,0,4+a))));return s.slice(t).concat(s.slice(0,t))}function pr(e){let t=e.locale??"pt-AO",n=e.weekStart??0,s=new Date,r=_e(s.getUTCFullYear(),s.getUTCMonth(),s.getUTCDate()),a=()=>{let b=f(e.value??""),g=/^(\d{4})-(\d{2})/.exec(b);return g?[+g[1],+g[2]-1]:[s.getUTCFullYear(),s.getUTCMonth()]},[i,p]=a(),d=y(i),c=y(p),l=b=>{let g=c()+b,w=d();g<0?(g=11,w--):g>11&&(g=0,w++),c.set(g),d.set(w),e.onMonthChange?.(`${w}-${je(g+1)}`)},u=()=>{if(!e.holidays)return new Map;let b=typeof e.holidays=="function"?e.holidays(d()):Be(t,d()),g=new Map;for(let w of b)g.set(w.date,w);return g},m=()=>{let b=new Map;for(let g of f(e.events??[]))(b.get(g.date)??b.set(g.date,[]).get(g.date)).push(g);return b},h=new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}),T=Xn(t,n),x=()=>{let b=d(),g=c(),w=(Yn(b,g,1)-n+7)%7,k=[];for(let M=0;M<w;M++)k.push(null);for(let M=1;M<=Qn(b,g);M++)k.push(M);return k},$=b=>{if(b===null)return o`<div class="dx-cal-cell is-empty"></div>`;let g=_e(d(),c(),b),w=u().get(g),k=m().get(g)??[];return o`<button
      class=${()=>v("dx-cal-cell",f(e.value??"")===g&&"is-selected",g===r&&"is-today",w&&"is-holiday")}
      type="button"
      aria-current=${g===r?"date":!1}
      aria-pressed=${()=>f(e.value??"")===g?"true":"false"}
      title=${w?w.name:!1}
      @click=${()=>e.onSelect?.(g)}
    >
      <span class="dx-cal-num">${String(b)}</span>
      ${w?o`<span class="dx-cal-holi" aria-hidden="true"></span>`:""}
      ${k.length?o`<span class="dx-cal-evs" aria-hidden="true">${k.slice(0,3).map(A=>o`<span class=${v("dx-cal-ev",A.tone&&`is-${A.tone}`)}></span>`)}</span>`:""}
    </button>`};return o`<div class=${v("dx-cal",D(e.size))}>
    <div class="dx-cal-head">
      <button class="dx-btn is-icon" type="button" aria-label="Previous month" @click=${()=>l(-1)}>‹</button>
      <span class="dx-cal-title">${()=>h.format(new Date(Date.UTC(d(),c(),1)))}</span>
      <button class="dx-btn is-icon" type="button" aria-label="Next month" @click=${()=>l(1)}>›</button>
    </div>
    <div class="dx-cal-grid dx-cal-dow">${T.map(b=>o`<span class="dx-cal-wd">${b}</span>`)}</div>
    <div class="dx-cal-grid">${R(()=>x(),(b,g)=>b===null?`e${g}`:_e(d(),c(),b),$)}</div>
  </div>`}var Jn=e=>e==="pos"?"\u25B2":e==="neg"?"\u25BC":"";function Zn(e){let t=e.tone??"mut",n=v("dx-metric",D(e.size),e.onClick&&"is-clickable"),s=o`<div class="dx-metric-main">
      <div class="dx-metric-label">${e.label}</div>
      <div class="dx-metric-value">${()=>f(e.value)}</div>
      ${e.delta?o`<div class=${`dx-metric-delta is-${t}`}><span class="dx-metric-arrow" aria-hidden="true">${Jn(e.tone)}</span>${()=>f(e.delta)}</div>`:""}
      ${e.hint?o`<div class="dx-metric-hint">${e.hint}</div>`:""}
    </div>${e.trend?o`<div class="dx-metric-trend">${Et({data:e.trend,tone:e.tone,fill:!0})}</div>`:""}`,r=o`${e.icon?o`<div class="dx-metric-icon" aria-hidden="true">${e.icon}</div>`:""}${s}`;return e.onClick?o`<button type="button" class=${n} @click=${e.onClick}>${r}</button>`:o`<div class=${n}>${r}</div>`}function xr(e){return o`<div class="dx-metrics">${R(e,t=>t.label,Zn)}</div>`}function $r(e){let t=y(!1),n=()=>v("dx-img",D(e.size),e.rounded&&"is-rounded",e.fit==="contain"&&"is-contain",e.ratio&&"has-ratio",t()&&"is-broken");return o`<figure class=${()=>n()} ref=${r=>{e.ratio&&r.style.setProperty("--dx-img-ratio",e.ratio)}}>
    <img
      class="dx-img-el"
      src=${e.src}
      alt=${e.alt}
      loading=${e.loading??"lazy"}
      decoding="async"
      @error=${()=>t.set(!0)}
    />
    <span class="dx-img-ph" aria-hidden="true"></span>
    ${e.caption?o`<figcaption class="dx-img-cap">${e.caption}</figcaption>`:""}
  </figure>`}function Tr(e){let t=v("dx-video",e.ratio&&"has-ratio");return o`<figure class=${t} ref=${s=>{e.ratio&&s.style.setProperty("--dx-img-ratio",e.ratio)}}>
    <video
      class="dx-video-el"
      src=${e.src}
      poster=${e.poster??!1}
      ?controls=${()=>e.controls??!0}
      ?autoplay=${()=>e.autoplay??!1}
      ?muted=${()=>e.muted??!1}
      ?loop=${()=>e.loop??!1}
    ></video>
    ${e.caption?o`<figcaption class="dx-video-cap">${e.caption}</figcaption>`:""}
  </figure>`}function kr(e){let t=y(0),n=y(!1),s=()=>f(e.slides).length,r=d=>{let c=s();c>0&&t.set((d%c+c)%c)},a=()=>r(t()+1),i=()=>r(t()-1);if(e.autoplayMs&&e.autoplayMs>0){let d=setInterval(()=>{n()||a()},e.autoplayMs);S(()=>clearInterval(d))}let p=d=>{d.key==="ArrowRight"?(a(),d.preventDefault()):d.key==="ArrowLeft"&&(i(),d.preventDefault())};return o`<div
    class="dx-carousel"
    role="region"
    aria-roledescription="carousel"
    aria-label=${e.ariaLabel??"Carousel"}
    tabindex="0"
    @keydown=${p}
    @pointerenter=${()=>n.set(!0)}
    @pointerleave=${()=>n.set(!1)}
  >
    <div class="dx-carousel-track">${R(()=>f(e.slides),(d,c)=>c,(d,c)=>o`<div
          class="dx-carousel-slide"
          role="group"
          aria-roledescription="slide"
          ?hidden=${()=>t()!==c}
        >${d}</div>`)}</div>
    ${e.showArrows===!1?"":o`<button class="dx-carousel-arrow is-prev" type="button" aria-label="Previous slide" @click=${i}>‹</button>
          <button class="dx-carousel-arrow is-next" type="button" aria-label="Next slide" @click=${a}>›</button>`}
    ${e.showDots===!1?"":o`<div class="dx-carousel-dots" role="tablist">${R(()=>f(e.slides),(d,c)=>c,(d,c)=>o`<button
              class=${()=>v("dx-carousel-dot",t()===c&&"is-active")}
              type="button"
              role="tab"
              aria-label=${`Slide ${c+1}`}
              aria-selected=${()=>t()===c?"true":"false"}
              @click=${()=>r(c)}
            ></button>`)}</div>`}
  </div>`}var qe=360,Ge=180;function We(e,t){return[e+180,90-t]}function Er(e){let t=e.width??360,n=e.height??180,s=e.graticule??!0,r=[];for(let i=-180;i<=180;i+=30)r.push(i);let a=[];for(let i=-90;i<=90;i+=30)a.push(i);return o`<svg
    class="dx-map"
    viewBox=${`0 0 ${qe} ${Ge}`}
    width=${t}
    height=${n}
    role="img"
    aria-label=${e.ariaLabel??!1}
  ><rect class="dx-map-ocean" x="0" y="0" width=${qe} height=${Ge}></rect>${s?o`<g class="dx-map-grid" aria-hidden="true">${r.map(i=>{let p=We(i,0)[0];return o`<line class="dx-map-line" x1=${p} y1="0" x2=${p} y2=${Ge}></line>`})}${a.map(i=>{let p=We(0,i)[1];return o`<line class="dx-map-line" x1="0" y1=${p} x2=${qe} y2=${p}></line>`})}</g>`:""}<g class="dx-map-markers">${R(()=>f(e.markers??[]),(i,p)=>i.label??p,i=>{let[p,d]=We(i.lon,i.lat);return o`<circle
        class=${v("dx-map-pin",i.tone&&`is-${i.tone}`)}
        r="3"
        cx=${p.toFixed(2)}
        cy=${d.toFixed(2)}
      >${i.label?o`<title>${i.label}</title>`:""}</circle>`})}</g></svg>`}var St="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";function es(e,t){return e>=t?"full":e>=t-.5?"half":"empty"}function Ar(e){let t=e.max??5,n=e.allowHalf??!1,s=n?.5:1,r=typeof e.onChange=="function",a=Array.from({length:t},(l,u)=>u+1),i=l=>{let u=Math.max(0,Math.min(t,l));e.onChange?.(u)},p=l=>()=>v("dx-star",`is-${es(f(e.value),l)}`);if(!r){let l=e.ariaLabel??`${f(e.value)} of ${t} stars`;return o`<span
      class=${v("dx-rating is-readonly",D(e.size))}
      role="img"
      aria-label=${l}
    >${a.map(u=>o`<span class=${p(u)} aria-hidden="true"><svg class="dx-star-svg" viewBox="0 0 24 24"><path d=${St}></path></svg></span>`)}</span>`}let d=l=>{let u=f(e.value);l.key==="ArrowRight"||l.key==="ArrowUp"?(l.preventDefault(),i(u+s)):(l.key==="ArrowLeft"||l.key==="ArrowDown")&&(l.preventDefault(),i(u-s))},c=L("dx-rate");return o`<span
    class=${v("dx-rating",D(e.size))}
    role="radiogroup"
    aria-label=${e.ariaLabel??!1}
    @keydown=${d}
  >${a.map(l=>o`<button
      class=${p(l)}
      type="button"
      role="radio"
      name=${c}
      aria-label=${`${l} ${l===1?"star":"stars"}`}
      aria-checked=${()=>f(e.value)>=l?"true":"false"}
      tabindex=${()=>Math.ceil(f(e.value)||1)===l?"0":"-1"}
      @click=${u=>{let h=u.currentTarget.getBoundingClientRect(),T=n&&h.width>0&&u.clientX-h.left<h.width/2;i(T?l-.5:l)}}
    ><svg class="dx-star-svg" viewBox="0 0 24 24" aria-hidden="true"><path d=${St}></path></svg></button>`)}</span>`}var ie=864e5,At=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],H=e=>{let[t,n,s]=e.split("-").map(Number);return Math.round(Date.UTC(t??1970,(n??1)-1,s??1)/ie)},Ye=e=>{let t=new Date(Math.round(e)*ie);return`${At[t.getUTCMonth()]} ${t.getUTCDate()}`};function ts(e,t,n,s){let r=H(e),a=H(t)-r||1,i=H(n),p=H(s),d=(i-r)/a*100,c=(p-i)/a*100;return{x:Math.max(0,d),width:Math.max(0,c)}}function ns(e,t,n){let s=H(e),r=H(t)-s||1,a=(H(n)-s)/r*100;return a<0||a>100?null:a}var X=16;function ss(e,t,n){if(t&&n)return[t,n];if(e.length===0)return[t??"1970-01-01",n??"1970-01-02"];let s=e[0].start,r=e[0].end;for(let a of e)H(a.start)<H(s)&&(s=a.start),H(a.end)>H(r)&&(r=a.end);return[t??s,n??r]}function Lt(e,t){let n=H(e),s=H(t)-n||1,r=Math.min(s,10),a=[];for(let i=0;i<=r;i++)a.push({pos:i/r*100,label:Ye(n+s*i/r)});return a}function as(e,t){let n=H(e),s=H(t),r=s-n||1,a=[],i=new Date(n*ie),p=i.getUTCFullYear(),d=i.getUTCMonth();for(let c=0;c<240;c++){let l=Math.round(Date.UTC(p,d,1)/ie),u=Math.round(Date.UTC(p,d+1,1)/ie),m=Math.max(l,n),h=Math.min(u,s);if(m<h&&a.push({label:`${At[d]} '${String(p).slice(2)}`,x:(m-n)/r*100,w:(h-m)/r*100}),u>=s)break;d++,d>11&&(d=0,p++)}return a}function Pr(e){let t=()=>ss(f(e.tasks),e.start,e.end),n=()=>e.today?ns(...t(),e.today):null,s=p=>{let[d,c]=t(),l=ts(d,c,p.start,p.end),u=p.progress!=null?Math.max(0,Math.min(100,p.progress)):null,m=n(),h=`${Ye(H(p.start))} \u2013 ${Ye(H(p.end))}${u!=null?` \xB7 ${u}%`:""}`;return o`<div class="dx-gantt-row" role="row">
      <div class="dx-gantt-name" role="rowheader" title=${p.label}>
        <span class="dx-gantt-name-main">${p.label}</span>
        <span class="dx-gantt-name-sub">${p.assignee?o`<span class="dx-gantt-who">${p.assignee}</span>`:""}${h}</span>
      </div>
      <div class="dx-gantt-cell" role="gridcell">
        <svg class="dx-gantt-track" viewBox=${`0 0 100 ${X}`} preserveAspectRatio="none" role="img" aria-label=${`${p.label}: ${p.start} to ${p.end}`}>
          ${m!=null?o`<line class="dx-gantt-today" x1=${m} y1="0" x2=${m} y2=${X}></line>`:""}
          <rect class=${v("dx-gantt-bar",p.tone&&`is-${p.tone}`)} x=${l.x} y="3" width=${l.width} height=${X-6} rx="2"></rect>
          ${u!=null?o`<rect class="dx-gantt-prog" x=${l.x} y="3" width=${l.width*u/100} height=${X-6} rx="2"></rect>`:""}
        </svg>
      </div>
    </div>`},r=()=>{let p=as(...t()),d=c=>l=>{let u=l.style;u.setProperty("--dx-band-x",`${c.x}%`),u.setProperty("--dx-band-w",`${c.w}%`)};return o`<div class="dx-gantt-months">${p.map(c=>o`<span class="dx-gantt-month" ref=${d(c)}>${c.label}</span>`)}</div>`},a=()=>{let p=Lt(...t()),d=n();return o`<svg class="dx-gantt-axis" viewBox=${`0 0 100 ${X}`} preserveAspectRatio="none" aria-hidden="true">${p.map(c=>o`<line class="dx-gantt-tick" x1=${c.pos} y1="0" x2=${c.pos} y2=${X}></line>`)}${d!=null?o`<line class="dx-gantt-today" x1=${d} y1="0" x2=${d} y2=${X}></line>`:""}</svg>`},i=()=>{let p=Lt(...t());return o`<div class="dx-gantt-labels">${p.map(d=>o`<span class="dx-gantt-lbl">${d.label}</span>`)}</div>`};return o`<div class="dx-gantt" role="grid" aria-label=${e.ariaLabel??"Timeline"}>
    <div class="dx-gantt-head" role="row">
      <div class="dx-gantt-name dx-gantt-corner" role="columnheader">Task</div>
      <div class="dx-gantt-cell dx-gantt-scale" role="columnheader">${()=>r()}${()=>a()}${()=>i()}</div>
    </div>
    ${R(()=>f(e.tasks),p=>p.id,s)}
  </div>`}var Qe=e=>{let[t,n]=e.split(":").map(Number);return(t??0)*60+(n??0)};function rs(e,t,n,s){let r=(t-e)*60||1,a=e*60,i=Qe(n)-a,p=Qe(s)-a;return{top:i/r*100,height:(p-i)/r*100}}var os=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],is=e=>e<10?`0${e}`:`${e}`;function Hr(e){let t=e.startHour??7,n=e.endHour??19,s=e.dayLabels??os,r=e.weekStart===1?[1,2,3,4,5,6,0]:[0,1,2,3,4,5,6],a=[];for(let l=t;l<=n;l++)a.push(l);let i=l=>{let u=rs(t,n,l.start,l.end),m=h=>{let T=h.style;T.setProperty("--dx-ev-top",`${u.top}%`),T.setProperty("--dx-ev-height",`${u.height}%`)};return o`<button
      class=${v("dx-plan-ev",l.tone&&`is-${l.tone}`)}
      ref=${m}
      @click=${()=>e.onSelect?.(l.id)}
    >
      <span class="dx-plan-ev-time">${l.start}–${l.end}</span>
      <span class="dx-plan-ev-title">${l.title}</span>
    </button>`},p=()=>{if(e.now==null)return null;let l=(n-t)*60||1;return(Qe(e.now)-t*60)/l*100},d=l=>{let u=p();return l!==e.todayDay||u==null||u<0||u>100?"":o`<div class="dx-plan-now" ref=${h=>h.style.setProperty("--dx-now-top",`${u}%`)} aria-hidden="true"><span class="dx-plan-now-dot"></span></div>`},c=l=>o`<div class=${v("dx-plan-col",l===e.todayDay&&"is-today")} role="gridcell" data-day=${l}>
      ${a.map(()=>o`<div class="dx-plan-slot" aria-hidden="true"></div>`)}
      ${d(l)}
      ${R(()=>f(e.events).filter(u=>u.day===l),u=>u.id,i)}
    </div>`;return o`<div class="dx-plan" role="grid" aria-label="Weekly agenda">
    <div class="dx-plan-head" role="row">
      <div class="dx-plan-gutter-head" role="columnheader"></div>
      ${r.map(l=>o`<div class=${v("dx-plan-col-head",l===e.todayDay&&"is-today")} role="columnheader"><span class="dx-plan-col-day">${s[l]}</span>${e.dayDates?.[l]?o`<span class="dx-plan-col-date">${e.dayDates[l]}</span>`:""}</div>`)}
    </div>
    <div class="dx-plan-body">
      <div class="dx-plan-gutter">
        ${a.map(l=>o`<div class="dx-plan-hour">${is(l)}:00</div>`)}
      </div>
      ${r.map(c)}
    </div>
  </div>`}function _r(e,t,n){if(t.length===0)return!0;let s=new Map;for(let r of t)(s.get(r.field)??s.set(r.field,[]).get(r.field)).push(r.value.toLowerCase());for(let[r,a]of s){let i=String(n(e,r)??"").toLowerCase();if(!a.some(p=>i.includes(p)))return!1}return!0}function jr(e){let t=y(""),n=y([]),s=y([]),r=y([]),a=y("none"),i=y(!1),p=null,d=()=>e.onChange?.({facets:n(),filters:s(),groupBy:r()}),c=x=>{let $=t().trim();$&&(n.set([...n(),{field:x.key,label:x.label,value:$}]),t.set(""),i.set(!1),d())},l=x=>{n.set(n().filter(($,b)=>b!==x)),d()},u=(x,$)=>{x.set(x().includes($)?x().filter(b=>b!==$):[...x(),$]),d()},m=x=>{x.key==="Enter"?(x.preventDefault(),t().trim()&&c(e.fields[0])):x.key==="Backspace"&&t()===""&&n().length?l(n().length-1):x.key==="Escape"&&(i.set(!1),a.set("none"))};if(e.hotkey!==!1){let x=globalThis.document;if(x){let $=b=>{(b.ctrlKey||b.metaKey)&&(b.key==="k"||b.key==="K")&&(b.preventDefault(),p?.focus())};x.addEventListener("keydown",$),S(()=>x.removeEventListener("keydown",$))}}let h=(x,$)=>o`<span class="dx-sf-facet"><span class="dx-sf-facet-field">${x.label}</span>${x.value}<button class="dx-sf-facet-x" type="button" aria-label=${`Remove ${x.label}: ${x.value}`} @click=${()=>l($)}>×</button></span>`,T=(x,$,b,g)=>o`
    <div class="dx-sf-menu">
      <button class="dx-sf-mbtn" type="button" aria-haspopup="menu" aria-expanded=${()=>a()===x?"true":"false"} @click=${()=>a.set(a()===x?"none":x)}>${$}<span class="dx-s2-caret" aria-hidden="true">▾</span></button>
      <div class="dx-sf-mlist" role="menu" ?hidden=${()=>a()!==x}>${b.map(w=>o`<button class=${()=>v("dx-sf-mitem",g().includes(w.id)&&"is-on")} role="menuitemcheckbox" type="button" aria-checked=${()=>g().includes(w.id)?"true":"false"} @click=${()=>u(g,w.id)}><span class="dx-sf-check" aria-hidden="true">✓</span>${w.label}</button>`)}</div>
    </div>`;return o`<div
    class="dx-sf"
    @focusout=${x=>{let $=x.currentTarget,b=x.relatedTarget;(!b||!$.contains(b))&&(i.set(!1),a.set("none"))}}
  >
    <div class="dx-sf-box">
      <span class="dx-sf-ico" aria-hidden="true">⌕</span>
      ${R(()=>n(),(x,$)=>`${x.field}:${x.value}:${$}`,h)}
      <input
        class="dx-sf-input"
        type="text"
        role="combobox"
        aria-expanded=${()=>i()?"true":"false"}
        aria-label="Search"
        placeholder=${e.placeholder??"Search\u2026"}
        .value=${()=>t()}
        ref=${x=>p=x}
        @input=${x=>{t.set(x.target.value),i.set(t().length>0)}}
        @focus=${()=>i.set(t().length>0)}
        @keydown=${m}
      />
      <kbd class="dx-sf-kbd" aria-hidden="true">⌘K</kbd>
    </div>
    ${e.filters?.length?T("filters","Filters",e.filters,s):""}
    ${e.groupBy?.length?T("groupby","Group By",e.groupBy,r):""}
    <div class="dx-sf-suggest" role="listbox" ?hidden=${()=>!i()}>${()=>t().trim()?e.fields.map(x=>o`<button class="dx-sf-sugg" role="option" type="button" @click=${()=>c(x)}>Search <b>${x.label}</b> for “<span class="dx-sf-q">${()=>t()}</span>”</button>`):""}</div>
  </div>`}function Qr(){let e=y([]),t=new Map,n=d=>{let c=t.get(d);c!==void 0&&(clearTimeout(c),t.delete(d))},s=d=>{n(d),e.set(e().filter(c=>c.id!==d))},r=d=>{let c=d.id??L("dx-toast"),l={dismissible:!0,...d,id:c};e.set([...e(),l]);let u=d.duration??4e3;return u>0&&t.set(c,setTimeout(()=>s(c),u)),c},a=()=>{for(let d of t.keys())clearTimeout(t.get(d));t.clear(),e.set([])},i=d=>o`<div class=${v("dx-toast",`is-${d.tone??"info"}`)} role=${d.tone==="neg"?"alert":"status"}>
      <div class="dx-toast-body">
        ${d.title?o`<div class="dx-toast-title">${d.title}</div>`:""}
        <div class="dx-toast-msg">${d.message}</div>
      </div>
      ${d.dismissible!==!1?o`<button class="dx-toast-x" type="button" aria-label="Dismiss" @click=${()=>s(d.id)}>×</button>`:""}
    </div>`;return{host:(d={})=>(S(a),o`<div
      class=${v("dx-toaster",`is-${d.placement??"top"}`,`is-${d.align??"end"}`)}
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >${R(()=>e(),c=>c.id,i)}</div>`),push:r,dismiss:s,clear:a}}function Xr(e){let t=e.title?L("dx-drawer"):"";return o`<div
    class=${()=>v("dx-drawer-root",`is-${e.side??"right"}`,f(e.open)&&"is-open")}
    ?hidden=${()=>!f(e.open)}
    @keydown=${s=>{s.key==="Escape"&&e.onClose?.()}}
  >
    <div class="dx-drawer-backdrop" @click=${()=>e.onClose?.()}></div>
    <aside
      class=${v("dx-drawer",`is-${e.size??"md"}`)}
      role="dialog"
      aria-modal="true"
      aria-labelledby=${t||!1}
    >
      ${e.title?o`<header class="dx-drawer-head"><h2 class="dx-drawer-title" id=${t}>${e.title}</h2><button class="dx-drawer-x" type="button" aria-label="Close" @click=${()=>e.onClose?.()}>×</button></header>`:""}
      <div class="dx-drawer-body">${()=>f(e.body)}</div>
      ${e.footer?o`<footer class="dx-drawer-foot">${()=>f(e.footer)}</footer>`:""}
    </aside>
  </div>`}function Jr(e){let t=y(!1),n=y(-1),s=L("dx-menu"),r=()=>f(e.items).filter(l=>!l.disabled),a=()=>{t.set(!1),n.set(-1)},i=l=>{l.disabled||(l.onSelect?.(),a())},p=l=>{let u=r();if(u.length===0)return;let m=n(),h=m<0?l>0?0:u.length-1:(m+l+u.length)%u.length;n.set(h)},d=l=>{if(l.key==="Escape")a();else if(l.key==="ArrowDown")l.preventDefault(),t()||t.set(!0),p(1);else if(l.key==="ArrowUp")l.preventDefault(),t()||t.set(!0),p(-1);else if((l.key==="Enter"||l.key===" ")&&t()&&n()>=0){l.preventDefault();let u=r()[n()];u&&i(u)}},c=(l,u)=>{let m=()=>r().indexOf(l),h=o`<button
      class=${()=>v("dx-menu-item",l.danger&&"is-danger",!l.disabled&&n()===m()&&"is-active")}
      type="button"
      role="menuitem"
      ?disabled=${l.disabled??!1}
      @click=${()=>i(l)}
      @mouseenter=${()=>!l.disabled&&n.set(m())}
    >${l.icon?o`<span class="dx-menu-ico" aria-hidden="true">${l.icon}</span>`:""}<span class="dx-menu-label">${l.label}</span></button>`;return l.separator?o`<div class="dx-menu-sep" role="separator"></div>${h}`:h};return o`<div
    class="dx-dd"
    @keydown=${d}
    @focusout=${l=>{let u=l.currentTarget,m=l.relatedTarget;(!m||!u.contains(m))&&a()}}
  >
    <button
      class="dx-dd-trigger"
      type="button"
      aria-haspopup="menu"
      aria-expanded=${()=>t()?"true":"false"}
      aria-controls=${s}
      aria-label=${e.ariaLabel??!1}
      @click=${()=>t()?a():t.set(!0)}
    >${()=>f(e.label)}<span class="dx-dd-caret" aria-hidden="true">▾</span></button>
    <div class=${v("dx-menu",`is-${e.align??"start"}`)} id=${s} role="menu" ?hidden=${()=>!t()}>${R(()=>f(e.items),l=>l.label,c)}</div>
  </div>`}function so(e){let t=y(new Set(e.defaultOpen??[])),n=a=>t().has(a),s=a=>{if(a.disabled)return;let i=new Set(t());i.has(a.id)?i.delete(a.id):(e.multiple||i.clear(),i.add(a.id)),t.set(i),e.onToggle?.([...i])};return o`<div class="dx-acc">${R(()=>f(e.items),a=>a.id,a=>{let i=L("dx-acc-h"),p=L("dx-acc-p");return o`<div class=${()=>v("dx-acc-item",n(a.id)&&"is-open")}>
      <h3 class="dx-acc-head">
        <button
          class="dx-acc-trigger"
          id=${i}
          type="button"
          aria-expanded=${()=>n(a.id)?"true":"false"}
          aria-controls=${p}
          ?disabled=${a.disabled??!1}
          @click=${()=>s(a)}
        ><span class="dx-acc-title">${a.title}</span><span class="dx-acc-chev" aria-hidden="true">▾</span></button>
      </h3>
      <div class="dx-acc-panel" id=${p} role="region" aria-labelledby=${i} ?hidden=${()=>!n(a.id)}>
        <div class="dx-acc-body">${()=>f(a.body)}</div>
      </div>
    </div>`})}</div>`}function ao(e){let t=()=>{let s=f(e.active),r=f(e.steps);if(typeof s=="number")return s;let a=r.findIndex(i=>i.id===s);return a<0?0:a},n=(s,r)=>{let a=()=>{let p=t();return r<p?"done":r===p?"current":"todo"},i=!!e.onStep;return o`<li
      class=${()=>v("dx-step",`is-${a()}`,i&&"is-clickable")}
      aria-current=${()=>a()==="current"?"step":!1}
    >
      <button
        class="dx-step-btn"
        type="button"
        ?disabled=${!i}
        @click=${()=>e.onStep?.(s.id,r)}
      >
        <span class="dx-step-marker" aria-hidden="true">${()=>a()==="done"?"\u2713":String(r+1)}</span>
        <span class="dx-step-text">
          <span class="dx-step-label">${s.label}</span>
          ${s.description?o`<span class="dx-step-desc">${s.description}</span>`:""}
        </span>
      </button>
    </li>`};return o`<ol class=${v("dx-stepper",`is-${e.orientation??"horizontal"}`)}>${R(()=>f(e.steps),s=>s.id,n)}</ol>`}function ro(e){return o`<ul class="dx-tl" role="list">${R(()=>f(e),(n,s)=>String(s),n=>o`<li class=${v("dx-tl-item",`is-${n.tone??"mut"}`)}>
      <span class="dx-tl-dot" aria-hidden="true">${n.icon??""}</span>
      <div class="dx-tl-content">
        <div class="dx-tl-head">
          <span class="dx-tl-title">${n.title}</span>
          ${n.time?o`<span class="dx-tl-time">${n.time}</span>`:""}
        </div>
        ${n.body?o`<div class="dx-tl-body">${()=>f(n.body)}</div>`:""}
      </div>
    </li>`)}</ul>`}function po(e){let t=()=>f(e.columns),n=y(null),s=e.draggable!==!1,r=l=>t().find(u=>u.id===l),a=l=>r(l)?.cards??[],i=(l,u)=>{let m=t(),h=m.findIndex(T=>T.id===l);return h<0?void 0:m[h+u]},p=(l,u,m,h)=>{u!==m&&e.onMove?.({card:l,from:u,to:m,index:h})},d=(l,u)=>{let m=()=>i(l,-1),h=()=>i(l,1);return o`<li
      class="dx-kb-card"
      draggable=${s?"true":!1}
      @dragstart=${s?()=>n.set(u.id):void 0}
      @dragend=${s?()=>n.set(null):void 0}
    >
      <div class="dx-kb-card-head">
        <span class="dx-kb-card-title">${u.title}</span>
      </div>
      ${u.meta?o`<div class="dx-kb-card-meta">${u.meta}</div>`:""}
      ${u.body?o`<div class="dx-kb-card-body">${()=>f(u.body)}</div>`:""}
      ${u.tags&&u.tags.length?o`<div class="dx-kb-card-tags">${u.tags.map(T=>o`<span class="dx-kb-tag">${T}</span>`)}</div>`:""}
      <div class="dx-kb-card-move">
        <button
          class="dx-kb-move"
          type="button"
          aria-label=${()=>m()?`Move card to ${m().title}`:"No previous column"}
          ?disabled=${()=>!m()}
          @click=${()=>{let T=m();T&&p(u.id,l,T.id,T.cards.length)}}
        >◀</button>
        <button
          class="dx-kb-move"
          type="button"
          aria-label=${()=>h()?`Move card to ${h().title}`:"No next column"}
          ?disabled=${()=>!h()}
          @click=${()=>{let T=h();T&&p(u.id,l,T.id,T.cards.length)}}
        >▶</button>
      </div>
    </li>`},c=l=>o`<section
      class=${v("dx-kb-col",l.accent&&`is-${l.accent}`)}
      aria-label=${l.title}
      @dragover=${s?u=>{n()&&u.preventDefault()}:void 0}
      @drop=${s?u=>{let m=n();if(!m)return;u.preventDefault();let h=t().find(T=>T.cards.some(x=>x.id===m));h&&p(m,h.id,l.id,a(l.id).length),n.set(null)}:void 0}
    >
      <header class="dx-kb-col-head">
        <span class="dx-kb-col-title">${l.title}</span>
        <span class="dx-kb-col-count">${()=>a(l.id).length}</span>
      </header>
      <ul class="dx-kb-list">${R(()=>a(l.id),u=>u.id,u=>d(l.id,u))}</ul>
    </section>`;return o`<div class="dx-kb" role="group" aria-label=${e.ariaLabel??"Board"}>${R(()=>t(),l=>l.id,c)}</div>`}var Ot={home:()=>o`<path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />`,monitor:()=>o`<rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" />`,activity:()=>o`<path d="M22 12h-4l-3 9L9 3l-3 9H2" />`,"bar-chart":()=>o`<path d="M12 20V10M18 20V4M6 20v-4" />`,radar:()=>o`<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.4" />`,topology:()=>o`<circle cx="18" cy="5" r="2.6" /><circle cx="6" cy="12" r="2.6" /><circle cx="18" cy="19" r="2.6" /><path d="m8.4 10.8 7.2-4.1M8.4 13.2l7.2 4.1" />`,terminal:()=>o`<path d="m4 17 6-6-6-6M12 19h8" />`,shield:()=>o`<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />`,users:()=>o`<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />`,box:()=>o`<path d="M21 8v8a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.73l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" />`,key:()=>o`<circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.3-9.3M17 5l3 3M15 7l2 2" />`,"file-text":()=>o`<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />`,lock:()=>o`<rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />`,bell:()=>o`<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />`,book:()=>o`<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />`,moon:()=>o`<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />`,sun:()=>o`<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />`,"panel-left":()=>o`<rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18" />`,search:()=>o`<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />`,download:()=>o`<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />`,upload:()=>o`<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />`,"chevron-right":()=>o`<path d="m9 18 6-6-6-6" />`,"chevron-down":()=>o`<path d="m6 9 6 6 6-6" />`,check:()=>o`<path d="M20 6 9 17l-5-5" />`,x:()=>o`<path d="M18 6 6 18M6 6l12 12" />`,plus:()=>o`<path d="M12 5v14M5 12h14" />`,trash:()=>o`<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />`,sliders:()=>o`<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />`,grip:()=>o`<circle cx="9" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="15" cy="18" r="1" />`,calendar:()=>o`<rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />`,clock:()=>o`<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" />`,folder:()=>o`<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z" />`,alert:()=>o`<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3zM12 9v4M12 17h.01" />`,info:()=>o`<circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" />`,refresh:()=>o`<path d="M21 3v6h-6M3 12a9 9 0 0 1 15-6.7L21 8M3 21v-6h6M21 12a9 9 0 0 1-15 6.7L3 16" />`,filter:()=>o`<path d="M22 3H2l8 9.5V19l4 2v-8.5z" />`,more:()=>o`<circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" />`,tasks:()=>o`<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" /><path d="m9 13 2 2 4-4" />`};function C(e,t={}){let n=t.size??20;return o`<svg
    class=${v("dx-icon",t.class)}
    width=${n}
    height=${n}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    role=${t.title?"img":!1}
    aria-label=${t.title??!1}
    aria-hidden=${t.title?!1:"true"}
  >${Ot[e]()}</svg>`}var bo=Object.keys(Ot);function ls(e){if(e<1024)return`${e} B`;let t=["KB","MB","GB","TB"],n=e/1024,s=0;for(;n>=1024&&s<t.length-1;)n/=1024,s++;return`${n>=10?Math.round(n):Math.round(n*10)/10} ${t[s]}`}function $o(e){let t=y(!1),n=a=>{if(!a||e.disabled)return;let i=Array.from(a);e.maxSize!=null&&(i=i.filter(p=>p.size<=e.maxSize)),i.length&&e.onFiles?.(i)},s=a=>{switch(a.status){case"done":return C("check",{class:"dx-up-ok"});case"error":return C("alert",{class:"dx-up-err"});default:return""}},r=a=>{let i=()=>Math.max(0,Math.min(1,a.progress??0))*100,p=a.status==="uploading";return o`<li class=${v("dx-up-item",a.status&&`is-${a.status}`)}>
      <span class="dx-up-file-ico" aria-hidden="true">${C("file-text",{size:16})}</span>
      <div class="dx-up-file">
        <div class="dx-up-file-head">
          <span class="dx-up-name" title=${a.name}>${a.name}</span>
          <span class="dx-up-size">${ls(a.size)}</span>
        </div>
        ${p?o`<svg class="dx-up-bar" viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true"><rect class="dx-up-bar-fill" x="0" y="0" width=${()=>i()} height="3" rx="1.5"></rect></svg>`:""}
        ${a.status==="error"&&a.error?o`<span class="dx-up-msg">${a.error}</span>`:""}
      </div>
      <span class="dx-up-status" aria-hidden="true">${s(a)}</span>
      ${e.onRemove?o`<button class="dx-up-x" type="button" aria-label=${`Remove ${a.name}`} @click=${()=>e.onRemove(a.id)}>${C("x",{size:15})}</button>`:""}
    </li>`};return o`<div class="dx-up">
    <label
      class=${()=>v("dx-up-zone",t()&&"is-drag",e.disabled&&"is-disabled")}
      @dragover=${a=>{e.disabled||(a.preventDefault(),t.set(!0))}}
      @dragleave=${()=>t.set(!1)}
      @drop=${a=>{a.preventDefault(),t.set(!1),n(a.dataTransfer?.files)}}
    >
      <span class="dx-up-zone-ico" aria-hidden="true">${C("upload",{size:24})}</span>
      <span class="dx-up-prompt"><strong>Click to upload</strong> or drag and drop</span>
      ${e.hint?o`<span class="dx-up-hint">${e.hint}</span>`:""}
      <input
        class="dx-up-input"
        type="file"
        accept=${e.accept??!1}
        ?multiple=${e.multiple??!1}
        ?disabled=${e.disabled??!1}
        @change=${a=>{let i=a.target;n(i.files),i.value=""}}
      />
    </label>
    ${()=>f(e.items??[]).length?o`<ul class="dx-up-list">${R(()=>f(e.items??[]),i=>i.id,r)}</ul>`:""}
  </div>`}var cs={high:"neg",med:"warn",low:"mut"};function Eo(e){let t=()=>{let r=e.groups?f(e.groups):null;return r?r.flatMap(a=>a.tasks):f(e.tasks??[])},n=r=>{let a=()=>Math.max(0,Math.min(1,r.progress??0))*100;return o`<li class=${v("dx-tp-task",r.done&&"is-done")}>
      <span class="dx-tp-check" @click=${i=>i.stopPropagation()}>${Y({checked:()=>!!r.done,onChange:i=>e.onToggle?.(r.id,i),ariaLabel:r.title})}</span>
      <button
        class="dx-tp-main"
        type="button"
        ?disabled=${!e.onSelect}
        @click=${()=>e.onSelect?.(r.id)}
      >
        <span class="dx-tp-title">${r.title}</span>
        ${r.assignee||r.due?o`<span class="dx-tp-meta">${r.assignee?o`<span class="dx-tp-assignee">${r.assignee}</span>`:""}${r.due?o`<span class="dx-tp-due">${C("clock",{size:12})}${r.due}</span>`:""}</span>`:""}
        ${r.progress!=null&&!r.done?o`<svg class="dx-tp-bar" viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true"><rect class="dx-tp-bar-fill" x="0" y="0" width=${()=>a()} height="3" rx="1.5"></rect></svg>`:""}
      </button>
      ${r.priority?o`<span class=${v("dx-tp-pri",`is-${cs[r.priority]}`)} aria-label=${`Priority: ${r.priority}`}>${r.priority}</span>`:""}
    </li>`},s=r=>o`<div class="dx-tp-group">
      <div class="dx-tp-grouphead"><span class="dx-tp-grouplabel">${r.label}</span><span class="dx-tp-groupcount">${r.tasks.length}</span></div>
      <ul class="dx-tp-list">${R(()=>r.tasks,a=>a.id,n)}</ul>
    </div>`;return o`<aside class="dx-tp" aria-label=${e.title??"Tasks"}>
    <header class="dx-tp-head">
      <span class="dx-tp-ico" aria-hidden="true">${C("tasks",{size:16})}</span>
      <h2 class="dx-tp-htitle">${e.title??"Tasks"}</h2>
      <span class="dx-tp-count">${()=>t().length}</span>
      ${e.action?o`<button class="dx-tp-action" type="button" aria-label=${e.action.label} @click=${()=>e.action.onClick()}>${C(e.action.icon??"plus",{size:16})}</button>`:""}
    </header>
    <div class="dx-tp-body">
      ${()=>(e.groups?f(e.groups):null)?o`${R(()=>f(e.groups),i=>i.label,s)}`:f(e.tasks??[]).length?o`<ul class="dx-tp-list">${R(()=>f(e.tasks??[]),i=>i.id,n)}</ul>`:o`<div class="dx-tp-empty">No tasks.</div>`}
    </div>
    ${e.footer?o`<footer class="dx-tp-foot">${()=>f(e.footer)}</footer>`:""}
  </aside>`}function Do(e){let t=y(""),n=y(0),s=L("dx-cmd-list"),r=(b,g)=>g?`${b.label} ${b.keywords?.join(" ")??""} ${b.hint??""}`.toLowerCase().includes(g):!0,a=()=>{let b=t().trim().toLowerCase();return f(e.groups).map(g=>({heading:g.heading,items:g.items.filter(w=>r(w,b))})).filter(g=>g.items.length>0)},i=()=>a().flatMap(b=>b.items),p=b=>`${s}-opt-${b.id}`,d=()=>{let b=i()[n()];return b?p(b):""},c=()=>{t.set(""),n.set(0),e.onClose?.()},l=b=>{b.onRun(),c()},u=b=>{let w=i().length;w!==0&&n.set(((n()+b)%w+w)%w)},m=()=>{let b=i()[n()];b&&l(b)},h=b=>{b.key==="Escape"?(b.preventDefault(),c()):b.key==="ArrowDown"?(b.preventDefault(),u(1)):b.key==="ArrowUp"?(b.preventDefault(),u(-1)):b.key==="Enter"&&(b.preventDefault(),m())},T=(b,g)=>o`<button
      class=${()=>v("dx-cmd-item",n()===g&&"is-active")}
      type="button"
      role="option"
      id=${p(b)}
      aria-selected=${()=>n()===g?"true":"false"}
      @click=${()=>l(b)}
      @mousemove=${()=>n()!==g&&n.set(g)}
    >${b.icon?o`<span class="dx-cmd-ico" aria-hidden="true">${C(b.icon,{size:18})}</span>`:""}<span
        class="dx-cmd-text"
      ><span class="dx-cmd-label">${b.label}</span>${b.hint?o`<span class="dx-cmd-hint">${b.hint}</span>`:""}</span>${b.shortcut?o`<kbd class="dx-kbd dx-cmd-kbd">${b.shortcut}</kbd>`:""}</button>`,x=(b,g)=>o`<div class="dx-cmd-group" role="group" aria-label=${b.heading??!1}>${b.heading?o`<div class="dx-cmd-head" aria-hidden="true">${b.heading}</div>`:""}${b.items.map((w,k)=>T(w,g+k))}</div>`,$=()=>{let b=a();if(b.length===0)return o`<div class="dx-cmd-empty">${e.emptyText??"No results found."}</div>`;let g=0;return b.map(w=>{let k=x(w,g);return g+=w.items.length,k})};return o`<div
    class=${()=>v("dx-cmd-root",f(e.open)&&"is-open")}
    ?hidden=${()=>!f(e.open)}
    @keydown=${h}
  >
    <div class="dx-cmd-backdrop" @click=${()=>c()}></div>
    <div class="dx-cmd" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="dx-cmd-search">
        ${C("search",{class:"dx-cmd-search-ico",size:18})}
        <input
          class="dx-cmd-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls=${s}
          aria-autocomplete="list"
          aria-activedescendant=${()=>d()||!1}
          placeholder=${e.placeholder??"Type a command or search\u2026"}
          aria-label=${e.placeholder??"Type a command or search"}
          .value=${()=>t()}
          @input=${b=>{t.set(b.target.value),n.set(0)}}
        />
      </div>
      <div class="dx-cmd-list" id=${s} role="listbox" aria-label="Commands">${$}</div>
    </div>
  </div>`}var Xe=e=>!!(e.children&&e.children.length>0);function Ho(e){let t=y(new Set(e.defaultExpanded??[])),n=c=>t().has(c),s=c=>{let l=new Set(t()),u=!l.has(c.id);u?l.add(c.id):l.delete(c.id),t.set(l),e.onToggle?.(c.id,u)},r=c=>{c.disabled||(e.onSelect?.(c.id),Xe(c)&&s(c))},a=c=>{let l=f(e.selected??"");if(l)return c.id===l;let u=f(e.nodes)?.[0];return!!u&&u.id===c.id},i=c=>l=>{l.style.setProperty("--dx-tree-depth",String(c))},p=c=>l=>{let u=l.key;if(u!=="Enter"&&u!==" "&&u!=="ArrowRight"&&u!=="ArrowLeft"||(l.preventDefault(),l.stopPropagation(),c.disabled))return;let m=Xe(c);u==="Enter"||u===" "?r(c):(u==="ArrowRight"&&m&&!n(c.id)||u==="ArrowLeft"&&m&&n(c.id))&&s(c)},d=(c,l)=>{let u=Xe(c),m=()=>n(c.id),h=u?o`<span
          class=${()=>v("dx-tree-chevron",m()&&"is-open")}
          aria-hidden="true"
          @click=${x=>{x.stopPropagation(),c.disabled||s(c)}}
          >${C("chevron-right",{size:16})}</span
        >`:c.icon?"":o`<span class="dx-tree-dot" aria-hidden="true"></span>`,T=c.icon?o`<span class="dx-tree-ico" aria-hidden="true">${C(c.icon,{size:16})}</span>`:"";return o`<div
      class="dx-tree-item"
      role="treeitem"
      aria-level=${l+1}
      aria-selected=${()=>f(e.selected??"")===c.id?"true":"false"}
      aria-expanded=${u?()=>m()?"true":"false":!1}
      aria-disabled=${c.disabled?"true":!1}
      tabindex=${()=>a(c)?0:-1}
      @click=${x=>{x.stopPropagation(),r(c)}}
      @keydown=${p(c)}
    >
      <div
        class=${()=>v("dx-tree-row",f(e.selected??"")===c.id&&"is-selected",c.disabled&&"is-disabled")}
        ref=${i(l)}
      >
        ${h}${T}<span class="dx-tree-label">${c.label}</span>
      </div>
      ${u?o`<div class="dx-tree-group" role="group" ?hidden=${()=>!m()}>${R(()=>c.children??[],x=>x.id,x=>d(x,l+1))}</div>`:""}
    </div>`};return o`<div class="dx-tree" role="tree">${R(()=>f(e.nodes),c=>c.id,c=>d(c,0))}</div>`}var Je=(e,t)=>e>t?[]:Array.from({length:t-e+1},(n,s)=>e+s);function ds(e,t,n,s){let r=Je(1,Math.min(s,e)),a=Je(Math.max(e-s+1,s+1),e),i=Math.max(Math.min(t-n,e-s-n*2-1),s+2),p=Math.min(Math.max(t+n,s+n*2+2),a.length>0?a[0]-2:e-1);return[...r,...i>s+2?["start-ellipsis"]:s+1<e-s?[s+1]:[],...Je(i,p),...p<e-s-1?["end-ellipsis"]:e-s>s?[e-s]:[],...a]}function _o(e){let t=Math.max(0,e.siblingCount??1),n=e.showEdges??!0?1:0,s=()=>{let l=f(e.pageCount);if(l!=null)return Math.max(1,Math.floor(l));let u=f(e.total??0),m=f(e.pageSize??0);return u>0&&m>0?Math.max(1,Math.ceil(u/m)):1},r=()=>{let l=s()-1;return Math.min(Math.max(0,Math.floor(f(e.page??0))),l)},a=l=>{let u=Math.min(Math.max(0,l),s()-1);u!==r()&&e.onPage?.(u)},i=()=>ds(s(),r()+1,t,n),p=()=>{let l=f(e.total??0),u=f(e.pageSize??0);if(l<=0||u<=0)return"";let m=r()*u+1,h=Math.min(l,(r()+1)*u);return`${m}\u2013${h} of ${l}`},d=e.pageSizes??[],c=l=>typeof l=="number"?o`<button
          class=${()=>v("dx-pg-btn","dx-pg-page",l-1===r()&&"is-current")}
          type="button"
          aria-label=${`Page ${l}`}
          aria-current=${()=>l-1===r()?"page":!1}
          @click=${()=>a(l-1)}
        >${l}</button>`:o`<span class="dx-pg-gap" aria-hidden="true">…</span>`;return o`<nav class=${v("dx-pg",D(e.size))} aria-label=${e.ariaLabel??"Pagination"}>
    ${()=>e.labelRange&&p()?o`<span class="dx-pg-range" aria-live="polite">${p()}</span>`:""}
    <div class="dx-pg-pages">
      <button
        class="dx-pg-btn dx-pg-nav dx-pg-prev"
        type="button"
        aria-label="Previous page"
        ?disabled=${()=>r()<=0}
        @click=${()=>a(r()-1)}
      >${C("chevron-right")}</button>
      ${R(()=>i(),(l,u)=>typeof l=="number"?`p${l}`:`${l}-${u}`,l=>c(l))}
      <button
        class="dx-pg-btn dx-pg-nav dx-pg-next"
        type="button"
        aria-label="Next page"
        ?disabled=${()=>r()>=s()-1}
        @click=${()=>a(r()+1)}
      >${C("chevron-right")}</button>
    </div>
    ${d.length>0?o`<label class="dx-pg-size">
          <span class="dx-pg-size-label">Rows</span>
          <select
            class="dx-pg-select"
            aria-label="Rows per page"
            @change=${l=>e.onPageSize?.(Number(l.target.value))}
          >${R(()=>d,l=>String(l),l=>o`<option value=${String(l)} .selected=${()=>f(e.pageSize??d[0])===l}>${String(l)}</option>`)}</select>
        </label>`:""}
  </nav>`}var Ze=(e,t)=>{let n=e.currentTarget,s=e.relatedTarget;(!s||!n.contains(s))&&t()};function Xo(e){let t=y(!1),n=L("dx-pop"),s=()=>{t.set(!1)};return o`<div
    class="dx-pop"
    @keydown=${r=>{r.key==="Escape"&&s()}}
    @focusout=${r=>Ze(r,s)}
  >
    <button
      class="dx-pop-trigger"
      type="button"
      aria-haspopup="dialog"
      aria-expanded=${()=>t()?"true":"false"}
      aria-controls=${n}
      aria-label=${e.ariaLabel??!1}
      @click=${()=>t()?s():t.set(!0)}
    >${e.trigger}</button>
    <div
      class=${v("dx-pop-panel",`is-${e.placement??"bottom"}`,`is-align-${e.align??"start"}`)}
      id=${n}
      role="dialog"
      aria-label=${e.ariaLabel??!1}
      ?hidden=${()=>!t()}
    >${()=>f(e.content??"")}</div>
  </div>`}function Jo(e){let t=y(!1),n=L("dx-pop"),s=L("dx-pop-t"),r=e.tone??"neg",a=()=>{t.set(!1)},i=()=>{e.onConfirm(),a()},p=()=>{e.onCancel?.(),a()},d=r==="neg"?"danger":"primary";return o`<div
    class="dx-pop"
    @keydown=${c=>{c.key==="Escape"&&p()}}
    @focusout=${c=>Ze(c,a)}
  >
    <button
      class="dx-pop-trigger"
      type="button"
      aria-haspopup="dialog"
      aria-expanded=${()=>t()?"true":"false"}
      aria-controls=${n}
      @click=${()=>t()?a():t.set(!0)}
    >${e.trigger}</button>
    <div
      class=${v("dx-pop-panel","dx-popconfirm",`is-${r}`,"is-bottom","is-align-start")}
      id=${n}
      role="dialog"
      aria-labelledby=${s}
      ?hidden=${()=>!t()}
    >
      <div class="dx-popconfirm-head">
        <span class="dx-popconfirm-ico" aria-hidden="true">${C("alert",{size:18})}</span>
        <p class="dx-popconfirm-title" id=${s}>${e.title}</p>
      </div>
      ${e.message?o`<p class="dx-popconfirm-msg">${e.message}</p>`:""}
      <div class="dx-popconfirm-actions">
        ${oe({label:e.cancelLabel??"Cancel",variant:"subtle",size:"sm",onClick:()=>p()})}
        ${oe({label:e.confirmLabel??"Confirm",variant:d,size:"sm",onClick:()=>i()})}
      </div>
    </div>
  </div>`}function Zo(e){let t=y(!1),n=y(-1),s=L("dx-cm"),r=null,a=()=>e.items.filter(m=>!m.disabled),i=()=>{t.set(!1),n.set(-1)},p=m=>{m.disabled||(m.onSelect(),i())},d=m=>{let h=a();if(h.length===0)return;let T=n(),x=T<0?m>0?0:h.length-1:(T+m+h.length)%h.length;n.set(x)},c=m=>{m.preventDefault(),r&&(r.style.setProperty("--dx-cm-x",`${m.clientX}px`),r.style.setProperty("--dx-cm-y",`${m.clientY}px`)),n.set(-1),t.set(!0),r?.focus()},l=m=>{if(m.key==="Escape")i();else if(m.key==="ArrowDown")m.preventDefault(),d(1);else if(m.key==="ArrowUp")m.preventDefault(),d(-1);else if((m.key==="Enter"||m.key===" ")&&t()&&n()>=0){m.preventDefault();let h=a()[n()];h&&p(h)}};S(()=>{r=null});let u=(m,h)=>{let T=()=>a().indexOf(m),x=o`<button
      class=${()=>v("dx-cm-item",m.danger&&"is-danger",!m.disabled&&n()===T()&&"is-active")}
      type="button"
      role="menuitem"
      ?disabled=${m.disabled??!1}
      @click=${()=>p(m)}
      @mouseenter=${()=>!m.disabled&&n.set(T())}
    >${m.icon?o`<span class="dx-cm-ico" aria-hidden="true">${C(m.icon,{size:16})}</span>`:""}<span class="dx-cm-label">${m.label}</span></button>`;return m.separator?o`<div class="dx-cm-sep" role="separator"></div>${x}`:x};return o`<div
    class="dx-cm-root"
    @contextmenu=${c}
    @keydown=${l}
    @focusout=${m=>Ze(m,i)}
  >
    <div class="dx-cm-slot">${e.children}</div>
    <div
      class="dx-cm"
      id=${s}
      role="menu"
      tabindex="-1"
      aria-label=${e.ariaLabel??!1}
      ref=${m=>r=m}
      ?hidden=${()=>!t()}
    >${R(()=>e.items,(m,h)=>`${h}:${m.label}`,u)}</div>
  </div>`}function ri(e){let t=e.min??0,n=e.max??100,s=n-t||1,r=d=>Math.min(100,Math.max(0,(d-t)/s*100)),a=()=>{let d=f(e.value);return typeof d=="number"?d:t},i=d=>{let c=d.style;S(z(()=>{c.setProperty("--dx-slider-pct",`${r(a())}%`)}))},p=d=>o`<span class="dx-sld-tick" ref=${l=>l.style.setProperty("--dx-tick-pct",`${r(d)}%`)}><span class="dx-sld-tick-mark"></span><span class="dx-sld-tick-label">${d}</span></span>`;return o`<div class=${v("dx-sld",D(e.size))} ref=${i}>
    <input
      class="dx-sld-input"
      type="range"
      min=${t}
      max=${n}
      step=${e.step??1}
      aria-label=${e.ariaLabel??!1}
      .value=${()=>String(a())}
      ?disabled=${()=>f(e.disabled??!1)}
      @input=${d=>e.onInput?.(Number(d.target.value))}
      @change=${d=>e.onChange?.(Number(d.target.value))}
    />
    ${e.marks&&e.marks.length>0?o`<div class="dx-sld-ticks" aria-hidden="true">${R(()=>e.marks??[],d=>d,d=>p(d))}</div>`:""}
  </div>`}function oi(e){let t=e.step??1,n=()=>{let d=f(e.value);return typeof d=="number"?d:e.min??0},s=d=>{let c=d;return e.min!=null&&(c=Math.max(e.min,c)),e.max!=null&&(c=Math.min(e.max,c)),c},r=()=>e.min!=null&&n()<=e.min,a=()=>e.max!=null&&n()>=e.max,i=d=>{if(f(e.disabled??!1))return;let c=s(n()+d);c!==n()&&e.onChange?.(c)},p=d=>{let c=d.target.value;if(c==="")return;let l=Number(c);Number.isNaN(l)||e.onChange?.(s(l))};return o`<div class=${v("dx-num",D(e.size))} role="group" aria-label=${e.ariaLabel??!1}>
    <button
      class="dx-num-btn dx-num-dec"
      type="button"
      aria-label="Decrease"
      ?disabled=${()=>f(e.disabled??!1)||r()}
      @click=${()=>i(-t)}
    >−</button>
    <input
      class="dx-num-input"
      type="number"
      inputmode="numeric"
      min=${e.min??!1}
      max=${e.max??!1}
      step=${t}
      aria-label=${e.ariaLabel??!1}
      .value=${()=>String(n())}
      ?disabled=${()=>f(e.disabled??!1)}
      @change=${p}
    />
    <button
      class="dx-num-btn dx-num-inc"
      type="button"
      aria-label="Increase"
      ?disabled=${()=>f(e.disabled??!1)||a()}
      @click=${()=>i(t)}
    >${C("plus",{size:16})}</button>
  </div>`}function ps(e){let t=Math.max(1,Math.floor(e)),n=[];for(let s=0;s<1440;s+=t){let r=Math.floor(s/60),a=s%60;n.push(`${String(r).padStart(2,"0")}:${String(a).padStart(2,"0")}`)}return n}function Dt(e,t){let[n,s]=e.split(":");if(!t)return`${n}:${s}`;let r=Number(n),a=r<12?"AM":"PM";return`${r%12===0?12:r%12}:${s} ${a}`}function ui(e){let t=y(!1),n=y(-1),s=ps(e.step??15),r=L("dx-tmp"),a=e.hour12??!1,i=()=>f(e.value??""),p=()=>s.indexOf(i()),d=()=>{let x=i();return x?Dt(x,a):e.placeholder??"Select time"},c=()=>{t.set(!1),n.set(-1)},l=()=>{t.set(!0);let x=p();n.set(x>=0?x:0)},u=x=>{e.onChange?.(x),c()},m=x=>{if(s.length===0)return;let $=n(),b=$<0?x>0?0:s.length-1:($+x+s.length)%s.length;n.set(b)},h=x=>{if(x.key==="Escape")c();else if(x.key==="ArrowDown")x.preventDefault(),t()?m(1):l();else if(x.key==="ArrowUp")x.preventDefault(),t()?m(-1):l();else if((x.key==="Enter"||x.key===" ")&&t()&&n()>=0){x.preventDefault();let $=s[n()];$&&u($)}},T=(x,$)=>o`<button
      class=${()=>v("dx-tmp-opt",n()===$&&"is-active",i()===x&&"is-selected")}
      type="button"
      role="option"
      aria-selected=${()=>i()===x?"true":"false"}
      @click=${()=>u(x)}
      @mouseenter=${()=>n.set($)}
    >${()=>Dt(x,a)}</button>`;return o`<div
    class=${v("dx-tmp",D(e.size))}
    @keydown=${h}
    @focusout=${x=>{let $=x.currentTarget,b=x.relatedTarget;(!b||!$.contains(b))&&c()}}
  >
    <button
      class="dx-tmp-face"
      type="button"
      aria-haspopup="listbox"
      aria-expanded=${()=>t()?"true":"false"}
      aria-controls=${r}
      aria-label=${e.ariaLabel??!1}
      ?disabled=${()=>f(e.disabled??!1)}
      @click=${()=>t()?c():l()}
    ><span class="dx-tmp-ico" aria-hidden="true">${C("clock",{size:16})}</span><span
      class=${()=>v("dx-tmp-val",!i()&&"is-placeholder")}
    >${()=>d()}</span><span class="dx-tmp-caret" aria-hidden="true">▾</span></button>
    <div
      class="dx-tmp-pop"
      id=${r}
      role="listbox"
      aria-label=${e.ariaLabel??"Time"}
      ?hidden=${()=>!t()}
    >${R(()=>s,x=>x,T)}</div>
  </div>`}function xi(e){let t=e.columns??1,n=v("dx-dl",`is-cols-${t}`,e.layout==="stacked"?"is-stacked":"is-inline",e.bordered&&"is-bordered");return o`<dl class=${n}>${R(()=>f(e.items??[]),(s,r)=>`${r}:${s.term}`,s=>o`<div class=${v("dx-dl-item",s.span&&"is-span")}>
        <dt class="dx-dl-term">${s.term}</dt>
        <dd class="dx-dl-value">${()=>f(s.value??"")}</dd>
      </div>`)}</dl>`}var It=e=>e===void 0?"":`dx-gap-${re(e)}`;function Ti(e){let t=v("dx-stack",e.direction==="row"?"is-row":"is-col",It(e.gap),e.align&&`is-align-${e.align}`,e.justify&&`is-justify-${e.justify}`,e.wrap&&"is-wrap");return o`<div class=${t}>${e.children}</div>`}function ki(e){let t=e.minCol!==void 0,n=s=>{let r=s;t?r.style.setProperty("--dx-grid-min",`${e.minCol}px`):r.style.setProperty("--dx-grid-cols",String(e.cols??2))};return o`<div class=${v("dx-grid",t&&"is-auto",It(e.gap))} ref=${n}>${e.children}</div>`}function wi(e){return o`<div class=${v("dx-space",`dx-gap-${re(e)}`)} aria-hidden="true"></div>`}function Mi(e){let t=e.direction==="vertical",n=b=>Math.min(1,Math.max(0,b)),s=y(n(e.initial??.5)),r=null,a=null,i=null,p=.02,d=()=>{r?.style.setProperty("--dx-split",String(s()))},c=b=>{s.set(n(b)),d()},l=b=>{r=b,d()},u=b=>{a=b},m=b=>{if(!r)return;let g=r.getBoundingClientRect(),w=t?g.height:g.width;if(w<=0)return;let M=(t?b.clientY-g.top:b.clientX-g.left)/w;if(e.min!==void 0){let A=e.min/w;M=Math.min(1-A,Math.max(A,M))}c(M)},h=b=>{let g=b.currentTarget;i=b.pointerId,g.setPointerCapture?.(b.pointerId),b.preventDefault()},T=b=>{i!==null&&m(b)},x=b=>{let g=b.currentTarget;i!==null&&g.releasePointerCapture?.(i),i=null},$=b=>{let g=t?"ArrowUp":"ArrowLeft",w=t?"ArrowDown":"ArrowRight";b.key===g?(b.preventDefault(),c(s()-p)):b.key===w?(b.preventDefault(),c(s()+p)):b.key==="Home"?(b.preventDefault(),c(0)):b.key==="End"&&(b.preventDefault(),c(1))};return S(()=>{a&&i!==null&&a.releasePointerCapture?.(i),i=null}),o`<div class=${v("dx-split",t?"is-vertical":"is-horizontal")} ref=${l}>
    <div class="dx-split-pane is-start">${e.start}</div>
    <div
      class="dx-split-sep"
      role="separator"
      tabindex="0"
      aria-orientation=${t?"horizontal":"vertical"}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow=${()=>String(Math.round(s()*100))}
      ref=${u}
      @pointerdown=${h}
      @pointermove=${T}
      @pointerup=${x}
      @keydown=${$}
    ><span class="dx-split-grip" aria-hidden="true">${C("grip",{size:16})}</span></div>
    <div class="dx-split-pane is-end">${e.end}</div>
  </div>`}function Li(e){let t=e.title?L("dx-sheet"):"";return o`<div
    class=${()=>v("dx-sheet-root",f(e.open)&&"is-open")}
    ?hidden=${()=>!f(e.open)}
    @keydown=${s=>{s.key==="Escape"&&e.onClose?.()}}
  >
    <div class="dx-sheet-backdrop" @click=${()=>e.onClose?.()}></div>
    <section
      class="dx-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby=${t||!1}
    >
      <div class="dx-sheet-grab" aria-hidden="true"></div>
      ${e.title?o`<header class="dx-sheet-head"><h2 class="dx-sheet-title" id=${t}>${e.title}</h2><button class="dx-sheet-x" type="button" aria-label="Close" @click=${()=>e.onClose?.()}>${C("x",{size:18})}</button></header>`:""}
      <div class="dx-sheet-body">${()=>f(e.body)}</div>
      ${e.footer?o`<footer class="dx-sheet-foot">${()=>f(e.footer)}</footer>`:""}
    </section>
  </div>`}function Ai(e){let t=e.title?L("dx-as"):"",n=a=>{a.key==="Escape"&&e.onClose?.()},s=a=>{a.disabled||(a.onSelect?.(),e.onClose?.())},r=a=>o`<button
      class=${v("dx-as-item",a.danger&&"is-danger")}
      type="button"
      role="menuitem"
      ?disabled=${a.disabled??!1}
      @click=${()=>s(a)}
    >${a.icon?o`<span class="dx-as-ico" aria-hidden="true">${C(a.icon,{size:20})}</span>`:""}<span class="dx-as-label">${a.label}</span></button>`;return o`<div
    class=${()=>v("dx-as-root",f(e.open)&&"is-open")}
    ?hidden=${()=>!f(e.open)}
    @keydown=${n}
  >
    <div class="dx-as-backdrop" @click=${()=>e.onClose?.()}></div>
    <div class="dx-as-dock" role="menu" aria-label=${e.title??"Actions"}>
      <div class="dx-as-grab" aria-hidden="true"></div>
      <div class="dx-as-sheet">
        ${e.title?o`<div class="dx-as-title" id=${t} role="presentation">${e.title}</div>`:""}
        ${R(()=>f(e.actions),(a,i)=>`${i}:${a.label}`,r)}
      </div>
      <button class="dx-as-cancel" type="button" @click=${()=>e.onClose?.()}>${e.cancelLabel??"Cancel"}</button>
    </div>
  </div>`}function zi(e){return o`<nav
    class="dx-tabbar"
    role="tablist"
    aria-label=${e.ariaLabel??!1}
  >${R(()=>f(e.items),t=>t.id,t=>{let n=()=>f(e.active)===t.id;return o`<button
        class=${()=>v("dx-tabbar-item",n()&&"is-active")}
        type="button"
        role="tab"
        aria-selected=${()=>n()?"true":"false"}
        @click=${()=>e.onSelect?.(t.id)}
      ><span class="dx-tabbar-ico" aria-hidden="true">${C(t.icon)}${t.badge!=null?o`<span class="dx-tabbar-badge">${()=>f(t.badge)}</span>`:""}</span><span class="dx-tabbar-label">${t.label}</span></button>`})}</nav>`}function Fi(e){let t=y(!1),n=e.actions??[],s=n.length>0,r=()=>{t.set(!1)};S(r);let a=()=>{s?t.set(!t()):e.onClick?.()},i=c=>{c.onClick?.(),r()},p=c=>{c.key==="Escape"&&r()},d=c=>o`<button
      class="dx-fab-action"
      type="button"
      role="menuitem"
      aria-label=${c.label}
      @click=${()=>i(c)}
    ><span class="dx-fab-action-label" aria-hidden="true">${c.label}</span><span class="dx-fab-action-ico" aria-hidden="true">${C(c.icon,{size:18})}</span></button>`;return o`<div
    class=${v("dx-fab-root",`is-${e.position??"br"}`)}
    @keydown=${p}
    @focusout=${c=>{let l=c.currentTarget,u=c.relatedTarget;(!u||!l.contains(u))&&r()}}
  >${s?o`<div class="dx-fab-dial" role="menu" aria-label=${e.label} ?hidden=${()=>!t()}>${n.map(d)}</div>`:""}<button
      class=${()=>v("dx-fab",e.tone&&`is-${e.tone}`,s&&t()&&"is-open")}
      type="button"
      aria-label=${e.label}
      aria-haspopup=${s?"menu":!1}
      aria-expanded=${s?()=>t()?"true":"false":!1}
      @click=${a}
    >${()=>C(e.icon??"plus",{size:24})}</button></div>`}function _i(e){let t=y(!1),n=null,s=null,r=!1,a=0,i=0,p=()=>s&&(s.getBoundingClientRect().width||s.offsetWidth)||0,d=x=>n?.style.setProperty("--dx-swipe",`${x}px`),c=(x,$)=>Math.min(0,Math.max(-$,x)),l=x=>{t.set(x),d(x?-p():0)},u=x=>{x.onSelect(),l(!1)},m=x=>{x.button!=null&&x.button>0||(r=!0,a=x.clientX,i=t()?-p():0,x.currentTarget.setPointerCapture?.(x.pointerId))},h=x=>{r&&d(c(i+(x.clientX-a),p()))},T=x=>{if(!r)return;r=!1,x.currentTarget.releasePointerCapture?.(x.pointerId);let $=p(),b=c(i+(x.clientX-a),$);l($>0&&-b>$/2)};return o`<div
    class=${()=>v("dx-swipe",t()&&"is-open")}
    role="group"
    aria-label=${e.ariaLabel??!1}
  >
    <div class="dx-swipe-actions" ref=${x=>s=x}>
      ${e.actions.map(x=>o`<button
          class=${v("dx-swipe-action",x.tone&&`is-${x.tone}`)}
          type="button"
          @click=${()=>u(x)}
        >${x.icon?o`<span class="dx-swipe-ico" aria-hidden="true">${C(x.icon)}</span>`:""}<span class="dx-swipe-label">${x.label}</span></button>`)}
    </div>
    <div
      class="dx-swipe-surface"
      ref=${x=>n=x}
      @pointerdown=${m}
      @pointermove=${h}
      @pointerup=${T}
      @pointercancel=${T}
    >${e.children}</div>
  </div>`}var us=72;function ji(e){let t=y(!1),n=()=>f(e.refreshing??!1)||t(),s=null,r=null,a=!1,i=0,p=m=>s?.style.setProperty("--dx-pull",`${m}px`),d=async()=>{if(!n()){t.set(!0);try{await e.onRefresh()}finally{t.set(!1),p(0)}}},c=m=>{!r||r.scrollTop>0||n()||(a=!0,i=m.clientY,r.setPointerCapture?.(m.pointerId))},l=m=>{if(!a)return;let h=m.clientY-i;p(h<=0?0:Math.min(h*.5,120))},u=m=>{if(!a)return;a=!1,r?.releasePointerCapture?.(m.pointerId),m.clientY-i>us?d():p(0)};return o`<div
    class=${()=>v("dx-ptr",n()&&"is-busy")}
    ref=${m=>s=m}
    role="region"
    aria-label=${e.ariaLabel??e.label??!1}
    aria-busy=${()=>n()?"true":!1}
  >
    <div class="dx-ptr-indicator" role="status" aria-live="polite">
      <button
        class="dx-ptr-btn"
        type="button"
        aria-label=${e.label??"Refresh"}
        ?disabled=${()=>n()}
        @click=${()=>{d()}}
      ><span class="dx-ptr-spin" aria-hidden="true">${C("refresh")}</span><span class="dx-ptr-label">${()=>n()?"Refreshing\u2026":e.label??"Pull to refresh"}</span></button>
    </div>
    <div
      class="dx-ptr-content"
      ref=${m=>r=m}
      @pointerdown=${c}
      @pointermove=${l}
      @pointerup=${u}
      @pointercancel=${u}
    >${()=>f(e.children)}</div>
  </div>`}function ms(e,t){let n=e.findIndex(s=>s.value===t);return n<0?0:n}function qi(e){let t=L("dx-wheel"),n=null,s=()=>f(e.options),r=()=>ms(s(),f(e.value??"")),a=d=>n?.style.setProperty("--dx-wheel-i",String(d)),i=d=>{let c=s();d<0||d>=c.length||(a(d),e.onChange?.(c[d].value))},p=d=>{d.key==="ArrowDown"?(d.preventDefault(),i(r()+1)):d.key==="ArrowUp"?(d.preventDefault(),i(r()-1)):d.key==="Home"?(d.preventDefault(),i(0)):d.key==="End"&&(d.preventDefault(),i(s().length-1))};return o`<div
    class="dx-wheel"
    role="listbox"
    tabindex="0"
    ref=${d=>d.style.setProperty("--dx-wheel-visible",String(e.visibleCount??5))}
    aria-label=${e.ariaLabel??!1}
    aria-activedescendant=${()=>`${t}-${r()}`}
    @keydown=${p}
  >
    <div class="dx-wheel-viewport">
      <div class="dx-wheel-selection" aria-hidden="true"></div>
      <div
        class="dx-wheel-track"
        ref=${d=>{n=d,S(z(()=>a(r())))}}
      >${R(()=>s(),d=>d.value,(d,c)=>o`<div
          class=${()=>v("dx-wheel-opt",r()===c&&"is-selected")}
          id=${`${t}-${c}`}
          role="option"
          aria-selected=${()=>r()===c?"true":"false"}
          @click=${()=>i(c)}
        >${d.label}</div>`)}</div>
      <div class="dx-wheel-fade dx-wheel-fade-top" aria-hidden="true"></div>
      <div class="dx-wheel-fade dx-wheel-fade-bottom" aria-hidden="true"></div>
    </div>
  </div>`}function Zi(e){let t=y(!1),n=a=>o`<button
      class=${a.active?"dx-nav-item is-active":"dx-nav-item"}
      aria-current=${a.active?"page":!1}
      @click=${()=>{a.onSelect?.(),t.set(!1)}}
    >
      <span class="dx-dot" aria-hidden="true"></span>${a.label}
    </button>`,s=e.user?o`<div class="dx-user"><span class="dx-avatar">${e.user.initials}</span>${e.user.name}</div>`:"",r=e.search?o`<div class="dx-search"><input
        placeholder=${e.search.placeholder??"Search\u2026"}
        aria-label=${e.search.placeholder??"Search"}
        type="search"
        @input=${a=>e.search.onInput?.(a.target.value)}
      /></div>`:e.topbar?o`${()=>f(e.topbar)}`:o`<div class="dx-search"></div>`;return o`<div class=${()=>v("dx-shell",t()&&"is-nav-open")}>
    <div class="dx-nav-backdrop" @click=${()=>t.set(!1)}></div>
    <aside class="dx-side">
      <div class="dx-brand">${e.brand}</div>
      <nav class="dx-nav" aria-label="Primary">${()=>f(e.nav).map(n)}</nav>
    </aside>
    <div class="dx-main">
      <header class="dx-top">
        <button
          class="dx-burger"
          type="button"
          aria-label="Toggle navigation"
          aria-expanded=${()=>t()?"true":"false"}
          @click=${()=>t.set(!t())}
        >☰</button>
        ${r}${s}
      </header>
      <main class="dx-content">${()=>f(e.content)}</main>
    </div>
  </div>`}function fs(e){let t=`dx-stat-delta is-${e.tone??"mut"}`;return o`<div class="dx-stat">
    <div class="dx-stat-label">${e.label}</div>
    <div class="dx-stat-value">${()=>f(e.value)}</div>
    ${e.delta?o`<div class=${t}>${()=>f(e.delta)}</div>`:""}
  </div>`}function el(e){return o`<div class="dx-stats">${R(e,t=>t.label,fs)}</div>`}function tl(e){let t=e.title?L("dx-card"):"";return o`<section class="dx-card" aria-labelledby=${t||!1}>
    ${e.title?o`<div class="dx-card-head"><h2 class="dx-card-title" id=${t}>${e.title}</h2></div>`:""}
    <div class="dx-card-body">${()=>f(e.body)}</div>
  </section>`}function nl(e,t="mut"){return o`<span class=${`dx-pill is-${t}`}>${e}</span>`}var $e=(e,t)=>e.value?e.value(t):t[e.key]??"",Pt=e=>{let t=e.align??(e.numeric?"right":null);return t?`dx-ta-${t}`:""};function sl(e){let t=y(""),n=y(null),s=y(!1),r=y(0),a=e.pageSize??10,i=y(new Set),p=e.debounce??150,d=E=>{t.set(E),r.set(0)},c,l=E=>{if(p<=0){d(E);return}c&&clearTimeout(c),c=setTimeout(()=>d(E),p)},u=B(()=>{let E=t().trim().toLowerCase(),P=f(e.rows);return E?P.filter(V=>e.columns.some(F=>String($e(F,V)).toLowerCase().includes(E))):P}),m=B(()=>{let E=n(),P=u();if(!E)return P;let V=e.columns.find(te=>te.key===E);if(!V)return P;let F=s()?-1:1;return[...P].sort((te,ne)=>{let we=$e(V,te),Me=$e(V,ne);return typeof we=="number"&&typeof Me=="number"?(we-Me)*F:String(we).localeCompare(String(Me))*F})}),h=B(()=>m().length),T=B(()=>Math.max(1,Math.ceil(h()/a))),x=B(()=>{let E=Math.min(r(),T()-1);return m().slice(E*a,E*a+a)}),$=E=>{E.sortable&&(n()===E.key?s.set(!s()):(n.set(E.key),s.set(!1)),r.set(0))},b=E=>{let P=v(E.sortable&&"is-sortable",Pt(E)),V=()=>n()===E.key?s()?"\u25BC":"\u25B2":"",F=()=>E.sortable?n()===E.key?s()?"descending":"ascending":"none":!1,te=ne=>{E.sortable&&(ne.key==="Enter"||ne.key===" ")&&(ne.preventDefault(),$(E))};return o`<th
      class=${P}
      aria-sort=${F}
      tabindex=${E.sortable?"0":!1}
      @click=${()=>$(E)}
      @keydown=${te}
    >${E.label}<span class="dx-arrow" aria-hidden="true">${V}</span></th>`},g=E=>{i.set(E),e.onSelectionChange?.([...E])},w=(E,P)=>{let V=new Set(i());P?V.add(E):V.delete(E),g(V)},k=()=>x().map(E=>e.rowKey(E)),M=()=>{let E=k();return E.length>0&&E.every(P=>i().has(P))},A=E=>{let P=new Set(i());for(let V of k())E?P.add(V):P.delete(V);g(P)},O=(E,P)=>o`<td class=${v(E.numeric&&"dx-num",Pt(E))}>${E.render?E.render(P):String($e(E,P))}</td>`,q=E=>{let P=e.rowKey(E),V=e.onRow?F=>{(F.key==="Enter"||F.key===" ")&&(F.preventDefault(),e.onRow(E))}:void 0;return o`<tr
      class=${()=>v(e.selectable&&i().has(P)&&"is-selected",e.onRow&&"is-click")}
      tabindex=${e.onRow?"0":!1}
      @click=${e.onRow?()=>e.onRow(E):void 0}
      @keydown=${V}
    >${e.selectable?o`<td class="dx-tbl-sel" @click=${F=>F.stopPropagation()}>${Y({checked:()=>i().has(P),onChange:F=>w(P,F)})}</td>`:""}${R(e.columns,F=>F.key,F=>O(F,E))}</tr>`},_=()=>e.columns.length+(e.selectable?1:0),Nt=()=>{let E=Math.min(a,5);return o`${Array.from({length:E},()=>o`<tr class="dx-tbl-skel" aria-hidden="true">${Array.from({length:_()},()=>o`<td><span class="dx-skel dx-skel-line"></span></td>`)}</tr>`)}`},ke=()=>f(e.loading??!1),et=()=>h()===0?0:Math.min(r(),T()-1)*a+1,zt=()=>Math.min(et()+a-1,h());return o`<section class="dx-card">
    ${e.title?o`<div class="dx-card-head"><h2 class="dx-card-title">${e.title}</h2></div>`:""}
    <div class="dx-tbl-toolbar">
      ${e.search===!1?"":o`<div class="dx-tbl-search"><input
            placeholder="Search…"
            aria-label=${e.title?`Search ${e.title}`:"Search records"}
            type="search"
            @input=${E=>l(E.target.value)}
          /></div>`}
      <div class="dx-spacer"></div>
      ${e.toolbar??""}
      ${e.exportable?Ke({rows:()=>m(),columns:e.columns.map(E=>({key:E.key,label:E.label,value:E.value})),filename:(e.exportable===!0?void 0:e.exportable.filename)??(e.title?e.title.toLowerCase().replace(/\s+/g,"-"):"export"),formats:e.exportable===!0?void 0:e.exportable.formats}):""}
    </div>
    <div class="dx-tbl-wrap">
      <table class=${v("dx-tbl",e.density==="compact"&&"is-compact",e.striped&&"is-striped",e.stickyHeader&&"is-sticky")} aria-label=${e.title??"Data table"}>
        <thead><tr>${e.selectable?o`<th class="dx-tbl-sel">${Y({checked:()=>M(),onChange:E=>A(E)})}</th>`:""}${R(e.columns,E=>E.key,b)}</tr></thead>
        <tbody>${()=>ke()?Nt():""}${R(()=>ke()?[]:x(),E=>e.rowKey(E),q)}</tbody>
      </table>
    </div>
    ${()=>!ke()&&h()===0?o`<div class="dx-tbl-empty" role="status">No records match your filter.</div>`:""}
    <div class="dx-tbl-foot">
      <span aria-live="polite">Showing ${et} – ${zt} of ${h}</span>
      <div class="dx-spacer"></div>
      <button class="dx-btn" aria-label="Previous page" ?disabled=${()=>r()<=0} @click=${()=>r.set(Math.max(0,r()-1))}>‹ Prev</button>
      <span>Page ${()=>Math.min(r(),T()-1)+1} / ${T}</span>
      <button class="dx-btn" aria-label="Next page" ?disabled=${()=>r()>=T()-1} @click=${()=>r.set(Math.min(T()-1,r()+1))}>Next ›</button>
    </div>
  </section>`}function le(e){return typeof e=="string"?e:JSON.stringify(e,(t,n)=>n&&typeof n=="object"&&!Array.isArray(n)?{o:Object.keys(n).sort().map(s=>[s,n[s]])}:n)}var Te=()=>typeof Date<"u"?Date.now():0;function Ul(){let e=new Map,t=(a,i,p,d)=>{let c=e.get(a);return c?(c.fetcher=i,c.staleTime=p):(c={key:a,data:y(d),error:y(void 0),isFetching:y(!1),hasData:y(d!==void 0),fetcher:i,promise:null,updatedAt:d!==void 0?Te():0,observers:0,staleTime:p},e.set(a,c)),c},n=a=>{if(a.promise)return a.promise;K(()=>a.isFetching.set(!0));let i=a.fetcher().then(p=>{K(()=>{a.data.set(p),a.hasData.set(!0),a.error.set(void 0),a.updatedAt=Te()})},p=>{K(()=>a.error.set(p))}).finally(()=>{a.promise=null,K(()=>a.isFetching.set(!1))});return a.promise=i,i},s=a=>a.updatedAt===0||Te()-a.updatedAt>=a.staleTime;return{async invalidate(a){let i=le(a),p=[];for(let d of e.values())bs(d.key,i)&&(d.updatedAt=0,d.observers>0&&p.push(n(d)));await Promise.all(p)},async prefetch(a,i,p={}){let d=t(le(a),i,p.staleTime??0,p.initialData);s(d)&&await n(d)},getData(a){let i=e.get(le(a));return i?K(()=>i.data()):void 0},setData(a,i){let p=le(a),d=e.get(p);d&&K(()=>{d.data.set(i),d.hasData.set(!0),d.updatedAt=Te()})},clear(){e.clear()},_query(a,i,p={}){let d=t(le(a),i,p.staleTime??0,p.initialData);d.observers++,S(()=>{d.observers--}),s(d)&&n(d);let c=(()=>d.data());return c.data=()=>d.data(),c.error=()=>d.error(),c.isFetching=()=>d.isFetching(),c.isLoading=()=>d.isFetching()&&!d.hasData(),c.refetch=()=>(d.updatedAt=0,n(d)),c}}}function bs(e,t){if(t.endsWith("]")){let n=t.slice(0,-1);return e===t||e.startsWith(n+",")||e===n+"]"}return e===t}function Bl(e,t,n,s){return e._query(t,n,s)}function ql(e){let t=e.initial,n=y({...t}),s=y({}),r=B(()=>e.validate?e.validate(n()):{}),a=B(()=>Object.keys(r()).length===0),i=B(()=>{let c=n();return Object.keys(t).some(l=>!Object.is(c[l],t[l]))}),p=(c,l)=>{n.update(u=>({...u,[c]:l}))},d=c=>{s.update(l=>l[c]?l:{...l,[c]:!0})};return{values:n,value:c=>()=>n()[c],setValue:p,errors:r,error:c=>()=>r()[c],touched:c=>()=>!!s()[c],dirty:i,isValid:a,field:c=>({value:()=>n()[c],onInput:l=>p(c,l.target.value),onBlur:()=>d(c)}),handleSubmit:c=>l=>{l?.preventDefault?.(),s.set(Object.keys(t).reduce((u,m)=>(u[m]=!0,u),{})),K(()=>a())&&c(K(()=>n()))},reset:()=>{n.set({...t}),s.set({})}}}function Gl(e){return t=>{let n=e.safeParse(t);if(n.success||!n.error)return{};let s={};for(let r of n.error.issues){let a=r.path[0];a!==void 0&&s[a]===void 0&&(s[a]=r.message)}return s}}export{ct as Fragment,Rn as Outlet,us as PULL_THRESHOLD,so as accordion,Ai as actionSheet,Ma as alert,Zi as appShell,Ss as asyncList,xt as asyncView,Ua as avatar,Cs as awaitBlock,ea as badge,ts as barGeom,jt as batch,Li as bottomSheet,Va as breadcrumb,ps as buildSlots,oe as button,Zs as buttonGroup,pr as calendar,tl as card,kr as carousel,Y as checkbox,Dn as colLetter,Do as commandPalette,js as component,B as computed,Zo as contextMenu,Le as createContext,ql as createForm,Ul as createQueryClient,W as createRoot,Mn as createRouter,Wn as createThemeController,Qr as createToaster,sl as dataTable,Qa as datePicker,Xa as dateRangePicker,hn as defineElement,xi as descriptionList,Ba as divider,Fe as download,Xr as drawer,Jr as dropdown,ee as easterPlus,Ct as easterSunday,z as effect,Da as emptyState,Yt as escape,rs as eventGeom,Ke as exportMenu,$t as exportTable,Fi as fab,na as field,$o as fileUpload,ls as formatBytes,Pr as gantt,ki as grid,rr as holidayIndex,Be as holidaysFor,o as html,C as icon,bo as iconNames,$r as image,Ae as inject,Sn as input,Oe as isUnsafeProp,be as isUrlAttr,an as jsxElement,po as kanban,le as keyOf,R as list,_r as matchFacets,Aa as meter,Zn as metric,xr as metricGrid,Ra as modal,se as mount,Ka as navPanel,sr as nthWeekday,oi as numberInput,S as onCleanup,qt as onError,vt as onMount,_o as pagination,qi as pickerWheel,nl as pill,Hr as planner,Jo as popconfirm,Xo as popover,La as progress,We as project,fe as provide,ji as pullToRefresh,Bl as query,ra as radioGroup,ar as registerHolidays,Pe as render,re as resolveSize,xe as sanitizeUrl,jr as searchFilter,Ya as searchableSelect,Ha as segmented,sa as select,Ht as setInspector,y as signal,D as sizeClass,Ca as skeleton,ri as slider,wi as space,Et as sparkline,Sa as spinner,Mi as splitter,Ti as stack,Ar as starRating,fs as statCard,el as statGrid,ao as stepper,Ls as streamList,Es as suspense,_i as swipeActions,aa as switchToggle,zi as tabBar,fa as tableList,Fa as tabs,oa as tagsInput,Eo as taskPanel,ta as textarea,ui as timePicker,ro as timeline,Ja as timer,ft as toAsyncSource,An as toCsv,On as toXls,Un as toXlsx,Ea as tooltip,Oa as topProgress,Ho as tree,K as untrack,Tr as video,qn as virtualList,kt as visibleRange,ms as wheelIndexOf,Vt as withoutInspector,Er as worldMap,Gl as zodValidate};
