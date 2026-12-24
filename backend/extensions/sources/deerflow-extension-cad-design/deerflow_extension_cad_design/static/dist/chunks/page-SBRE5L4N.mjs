var Nb=Object.freeze({triangles:1e6,vertices:1e6,primitives:2e4,nodes:2e4,jsonBytes:4194304,depth:64,edgeTriangles:6e5}),xu=15e3,tc=Object.freeze(["invalid-file","truncated","non-finite","external-buffer","unsupported-extension","unsupported-primitive","out-of-bounds","index-out-of-range","node-cycle","too-deep","too-many-triangles","too-many-vertices","too-many-parts","empty","timeout","worker-failed"]),Ii=class extends Error{constructor(e){super(e),this.name="ModelError",this.code=tc.includes(e)?e:"worker-failed"}};function vu(n,e,t,{timeoutMs:i=xu,workerFactory:s=()=>new Worker(new URL("./model-worker.mjs",import.meta.url),{type:"module"})}={}){return t.aborted?Promise.reject(yu(t)):new Promise((r,o)=>{let l,h,c=!1,u=(a,m)=>{c||(c=!0,clearTimeout(h),t.removeEventListener("abort",g),l&&(l.onmessage=l.onerror=l.onmessageerror=null,l.terminate()),a?o(a):r(m))},g=()=>u(yu(t));try{l=s(),t.addEventListener("abort",g,{once:!0}),h=setTimeout(()=>u(new Ii("timeout")),i),l.onmessage=({data:m})=>{m&&Object.hasOwn(m,"result")?u(null,m.result):u(new Ii(tc.includes(m?.error)?m.error:"worker-failed"))},l.onerror=m=>{m.preventDefault?.(),u(new Ii("worker-failed"))},l.onmessageerror=()=>u(new Ii("worker-failed"));let a=n.slice(0);l.postMessage({bytes:a,kind:e},[a])}catch{u(new Ii("worker-failed"))}})}function yu(n){return n.reason instanceof Error&&n.reason.name==="AbortError"?n.reason:new DOMException("Preview cancelled","AbortError")}var mo="/mnt/user-data/outputs/design",po=["#4C78A8","#F58518","#54A24B","#E45756","#72B7B2","#B279A2","#EECA3B","#9D755D","#FF9DA6","#BAB0AC"];var Em=/^v([1-9][0-9]{0,5})$/,Tm=/^[A-Za-z0-9_-]{1,40}$/,Rm=/^(?!\.\.?$)[^/\\\u0000-\u001f\u007f]{1,255}$/,kn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),Kn=n=>typeof n=="number"&&Number.isFinite(n)?n:null,nc=n=>Array.isArray(n)&&n.length===3&&n.every(Number.isFinite)?n.slice():null,rn=n=>typeof n=="string"?n.replace(/\s+/g," ").trim().slice(0,300):"",bu=(n,e=20)=>(Array.isArray(n)?n:[]).map(rn).filter(Boolean).slice(0,e);function ic(n){return typeof n=="string"&&/^\/mnt\/user-data\/outputs(\/[A-Za-z0-9_.-]+)+$/.test(n)&&!n.split("/").some(e=>e==="."||e==="..")?n:mo}function go(n){let e=new Set;for(let t of Array.isArray(n)?n:[]){if(t?.kind!=="directory"||typeof t.name!="string")continue;let i=Em.exec(t.name);i&&Number(i[1])<=1e5&&e.add(Number(i[1]))}return[...e].sort((t,i)=>t-i)}function ts(n){let e=new Map;for(let t of Array.isArray(n)?n:[])t?.kind==="file"&&Rm.test(t.name??"")&&e.set(t.name,t);return e}var sc=(n,e)=>(Array.isArray(n)?n:[]).some(t=>t?.kind==="directory"&&t.name===e),_o=n=>`${n.path}\0${n.size??""}\0${n.modified_at??""}`;function Su(n){try{let e=JSON.parse(new TextDecoder().decode(n));return kn(e)?e:null}catch{return null}}function Mu(n,e){let t=[],i=s=>e.has(`${s}.stl`)?`${s}.stl`:null;if(kn(n?.bodies)){for(let[s,r]of Object.entries(n.bodies)){if(t.length===64)break;if(!Tm.test(s)||!kn(r))continue;let o=rn(r.error);t.push({name:s,color:po[t.length%po.length],file:o?null:i(s),error:o||null,size:nc(r.size_mm),volume:Kn(r.volume_mm3),mass:Kn(r.solid_mass_g_pla),triangles:Kn(r.triangles),watertight:r.watertight===!0,shells:Kn(r.shells)})}return t}for(let s of[...e.keys()].sort()){if(t.length===64)break;let r=/^([A-Za-z0-9_-]{1,40})\.stl$/.exec(s);r&&t.push({name:r[1],color:po[t.length%po.length],file:s,error:null,size:null,volume:null,mass:null,triangles:null,watertight:null,shells:null})}return t}var wu=n=>Array.isArray(n)&&n.length===2?n.map(rn).join(" / "):"?";function rc(n){if(!kn(n))return null;let e=kn(n.assembled)?(Array.isArray(n.assembled.clashes)?n.assembled.clashes:[]).filter(kn).slice(0,20).map(t=>({pair:wu(t.pair),volume:Kn(t.overlap_mm3),where:rn(t.where)})):[];return{seconds:Kn(n.seconds),warnings:bu(n.warnings),echo:Array.isArray(n.echo)?n.echo.length:0,clashes:e}}function Au(n){if(!kn(n))return null;let e=[],t=0;for(let i of Array.isArray(n.results)?n.results:[])if(kn(i)){for(let s of Array.isArray(i.clashes)?i.clashes:[])if(kn(s)){if(e.length===20){t+=1;continue}e.push({pose:rn(i.pose),state:rn(i.state),pair:wu(s.pair),volume:Kn(s.overlap_mm3),where:rn(s.where)})}}return{states:Kn(n.states),clashes:Kn(n.clashes),clearance:Kn(n.clearance_mm),findings:e,more:t}}function Eu(n){if(!kn(n))return null;let e=Array.isArray(n.problems)?n.problems:[],t=kn(n.slicer)?n.slicer:{};return{layout:nc(n.layout_mm),bed:nc(n.bed_mm),problems:bu(e),more:Math.max(0,e.length-20),slicer:{error:rn(t.error)||null,skipped:rn(t.skipped)||null,filament:rn(t.filament_g)||null,time:rn(t.time)||null,settings:rn(t.settings)||null}}}function Tu(n){return[...n.keys()].filter(e=>/\.png$/i.test(e)).sort((e,t)=>{let i=s=>s.startsWith("shaded")?0:1;return i(e)-i(t)||e.localeCompare(t)})}var Cm=3,Pm=8*1024*1024,Im=/^shaded[^/]*\.png$/i,Lm=(n,e=Cm)=>Array.isArray(n)&&e>0?n.slice(-e).reverse():[];function Dm(n){let e=[...n.keys()].filter(i=>i!=="shaded.png"&&Im.test(i)).sort();return(n.has("shaded.png")?["shaded.png",...e]:e).find(i=>{let s=n.get(i)?.size;return!(typeof s=="number"&&s>Pm)})??null}async function Ru(n,e=mo){for(let t of Lm(go(await n(e)))){let i=ts(await n(`${e}/v${t}/views`)),s=Dm(i);if(s)return{n:t,entry:i.get(s)}}return null}var oc=(n,e)=>`${n}${n.includes("?")?"&":"?"}t=${encodeURIComponent(e?.modified_at??"")}`;var Pu=["image/png","image/jpeg","image/webp","image/gif"],Nm={"image/png":".png","image/jpeg":".jpg","image/webp":".webp","image/gif":".gif"},Um=/\.(png|jpe?g|webp|gif|heic|heif|avif|bmp|tiff?)$/i;function Om(n,e,t=2048){let i=Math.min(1,t/Math.max(n,e,1));return{width:Math.max(1,Math.round(n*i)),height:Math.max(1,Math.round(e*i))}}function Fm(n,e,t){return!Pu.includes(n.type)||n.size>4194304||Math.max(e,t)>2048}function Cu(n,e){let t=Nm[e]??".jpg";return`${String(n??"").split(/[/\\]/).pop().replace(/[\u0000-\u001f\u007f]/g,"").replace(/\s+/g," ").replace(Um,"").replace(/^[\s.]+|[\s.]+$/g,"").slice(0,100)||"image"}${t}`}function Iu(n,e){let t=o=>`${o.name}\0${o.size}\0${o.lastModified}`,i=new Set(n.map(t)),s=[],r=0;for(let o of e){if(!String(o?.type??"").startsWith("image/")||i.has(t(o))||n.length+s.length>=4){r++;continue}i.add(t(o)),s.push(o)}return{files:s,refused:r}}async function Lu(n,e){let t=null;try{t=await e.decode(n)}catch{t=null}let i=()=>new File([n],Cu(n.name,n.type),{type:n.type,lastModified:n.lastModified});if(!t){if(Pu.includes(n.type)&&n.size<=4194304)return i();throw new Error("unreadable image")}try{if(!Fm(n,t.width,t.height))return i();let{width:s,height:r}=Om(t.width,t.height),o=await e.encode(t,s,r);return new File([o],Cu(n.name,"image/jpeg"),{type:"image/jpeg",lastModified:n.lastModified})}finally{t.close?.()}}var Uu="/solidcraft/",Bm="allow-scripts allow-downloads",ur="model.json";var Du="deerflow-solidcraft";var km=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);async function zm(n,e){let t;try{t=await n(`${Uu}build.json`,{signal:e,credentials:"omit",cache:"no-store"})}catch{return"absent"}if(t.status>=500)return"absent";if(!t.ok)return"stale";try{let{version:i}=await t.json();return typeof i=="string"?"served":"stale"}catch{return"stale"}}function Nu(n){if(typeof n!="string"||n.length>33554432)return null;try{let e=JSON.parse(n);return/^solidcraft\/\d+$/.test(e?.format)?{text:n,name:typeof e.name=="string"&&e.name?e.name:"design"}:null}catch{return null}}var Ou=n=>n===null?"edited.json":`edited-v${n}.json`;function ac(n){if(!km(n)||typeof n.document_id!="string"||!Number.isFinite(n.revision))throw new Error("the editor sent no revision");return`${n.document_id}:${n.revision}`}function Vm(n,e=window){let t=new Map,i=0,s=({source:r,data:o})=>{if(r!==n.contentWindow||o?.type!==Du)return;let l=t.get(o.id);l&&(t.delete(o.id),e.clearTimeout(l.timer),"error"in o?l.reject(new Error(String(o.error).slice(0,300))):l.resolve(o.result))};return e.addEventListener("message",s),{request(r,o={},l=6e4){return new Promise((h,c)=>{let u=++i,g=()=>{if(e.document?.hidden){a.timer=e.setTimeout(g,l);return}t.delete(u),c(new Error("the editor did not answer"))},a={resolve:h,reject:c,timer:e.setTimeout(g,l)};t.set(u,a),n.contentWindow.postMessage({type:Du,id:u,method:r,params:o},"*")})},dispose(){e.removeEventListener("message",s);for(let{reject:r,timer:o}of t.values())e.clearTimeout(o),r(new Error("closed"));t.clear()}}}function Gm({ask:n,read:e,onChange:t=()=>{}}){let i=null,s=null,r=null,o=null,l=null,h=null,c=null,u=()=>s!==null&&r!==s,g=async()=>{r=ac(await n("document.revision"))},a=()=>s!==null&&o!==null&&o!==i&&o!==h?.version&&(l?o>l.over:!u());async function m(f){let p=Nu(await e(f));if(!p)throw new Error(`no readable ${ur}`);if(l?.text===p.text){i=f,l=null;return}await g(),f===o&&(l=null,!u()&&(await n("document.import",p),await g(),s=r,i=f))}async function x(){for(;a();){let f=o;try{await m(f),h=null}catch(p){h={version:f,reason:String(p?.message??p)}}}}function S(){return c||(c=x().finally(()=>{c=null,t()}),t()),c}return{get state(){return{ready:s!==null,opening:c!==null&&a()?o:null,from:i,shown:o,edited:u(),sent:l!==null,behind:u()&&!l&&i!==o,failed:h?.version===o?h:null}},async start(){r=ac(await n("document.revision",{},61e4)),s=r,await S()},async show(f){f!==o&&(o=f,h=null,c&&await c,await S())},async open({drop:f=!1}={}){for(;c;)await c;h=null;try{f&&(await g(),s=r,i=null)}catch(p){h={version:o,reason:String(p?.message??p)},t();return}await S()},async poll(){if(s===null||c)return;let f=r;await g(),r!==f&&t()},async take({behind:f=!1}={}){if(s===null)return null;for(;c;)await c;let p=await n("document.export");if(r=ac(p),!u()||i!==o&&!f)return null;let M=Nu(p.text);if(!M)throw new Error("the editor sent no design");return{text:M.text,from:i,mark:r,revision:p.revision}},async keep(f,p){s=f.mark,l={text:f.text,over:p},t(),await n("document.saved",{revision:f.revision}).catch(()=>{})},async ended(){for(;c;)await c;l&&(l=null,s="",t())}}}var zn=(n,e,t)=>{let i=document.createElement(n);return e&&(i.className=e),t!==void 0&&(i.textContent=t),i},Ss=(n,e,t)=>{let i=zn("button",t,n);return i.type="button",i.addEventListener("click",e),i};function Fu(n,{text:e,read:t,onSave:i,onChange:s,full:r=!0,onFull:o=()=>{},signal:l,get:h=(...c)=>fetch(...c)}){let c=e.editor,u="idle",g="",a=null,m=null,x=null,S=!1,f=0,p=r,M=zn("div","toolbar"),L=zn("span","status");L.setAttribute("role","status");let E=Ss(e.retry,()=>{u==="ready"?m.open():K()}),P=Ss("",()=>{window.confirm(c.confirmDrop(m.state.from))&&m.open({drop:!0})}),C=Ss(c.save,()=>{p=!1,B(),i()},"primary");C.title=c.saveHelp;let _=Ss("",()=>{r=p=!p,o(r),B()});M.append(L,zn("span","grow"),E,P,C,_);let w=zn("div","editor");n.replaceChildren(M,w);let X=()=>p&&w.firstChild?.tagName==="IFRAME",O=()=>({...m?.state??{ready:!1,edited:!1},full:X()});function B(){if(l.aborted)return;let I=O(),q=u==="ready";L.textContent=u==="loading"?c.starting:u==="stopped"?c.stopped(g):q?I.failed?c.notOpened(I.failed.version,I.failed.reason):I.opening!==null?c.opening(I.opening):I.behind?c.behind(I.from,I.shown):I.sent?c.sent:I.edited?c.edited(I.from):c.clean(I.from):"",L.classList.toggle("error",u==="stopped"||!!I.failed),E.hidden=!(u==="stopped"||q&&I.failed),P.hidden=!(q&&I.behind&&I.shown!==null),P.hidden||(P.textContent=c.drop(I.shown)),n.classList.toggle("full",I.full),_.hidden=w.firstChild?.tagName!=="IFRAME",_.className=I.full?"leave":"",_.textContent=I.full?c.leaveFull:c.full,_.title=_.textContent,C.hidden=!q,C.disabled=S||!I.edited||I.opening!==null,s()}function Z(...I){let q=zn("div","pad note");q.append(...I),w.replaceChildren(q)}async function K(){if(u==="loading"||u==="ready")return;u="loading",B();let I=await zm(h,l);if(l.aborted)return;if(I!=="served"){u="missing";let{title:F,help:re,command:G}=c.notServed[I];Z(zn("strong","",F),zn("p","",re),zn("pre","",G),Ss(e.retry,()=>K())),B();return}a?.dispose();let q=zn("iframe");q.title=c.title,q.setAttribute("sandbox",Bm),q.referrerPolicy="no-referrer",q.src=`${Uu}?embed=editor`;let se=new Promise(F=>q.addEventListener("load",F,{once:!0}));if(w.replaceChildren(q),B(),await se,!l.aborted){a=Vm(q),m=Gm({ask:a.request,read:t,onChange:B}),m.show(x);try{await m.start()}catch(F){u="stopped",g=String(F?.message??F),B();return}l.aborted||(u="ready",f||=setInterval(()=>{document.hidden||m.poll().catch(()=>{})},1500),B())}}return l.addEventListener("abort",()=>{clearInterval(f),a?.dispose(),n.classList.remove("full"),n.replaceChildren()},{once:!0}),B(),{get state(){return O()},show(I){if(p=r,u!=="idle"){B();return}I?Z(zn("p","",c.size),Ss(c.load,()=>K())):K()},version(I){x=I,m?.show(I)},setRunning(I){S=I,B()},take:async I=>u==="ready"?m.take(I):null,keep:(I,q)=>m.keep(I,q),ended:async()=>m?.ended()}}var Hm=["model_name","mode","reasoning_effort","subagent_model_name"],Wm=/^[A-Za-z0-9._-]{1,64}$/;function Bu(n){let e=String(n),t=`d.${e}`;if(e.length<=62&&Wm.test(t))return t;let i=2166136261,s=2654435769;for(let o=0;o<e.length;o++)i=Math.imul(i^e.charCodeAt(o),16777619)>>>0,s=Math.imul(s^e.charCodeAt(e.length-1-o),16777619)>>>0;let r=o=>o.toString(16).padStart(8,"0");return`h.${r(i)}${r(s)}`}function xo(n){if(n===null||typeof n!="object"||Array.isArray(n))return null;let e={};for(let t of Hm){let i=n[t];typeof i=="string"&&i&&(e[t]=i)}return n.subagent_enabled!==!0&&delete e.subagent_model_name,Object.keys(e).length?e:null}function ku(n){return n!==null&&typeof n=="object"&&!Array.isArray(n)?n:void 0}function zu(n){return n===null||typeof n!="object"?!1:n.mode==="flash"||n.thinking_enabled===!1}var Xm=16.5;function yo(n){let e=(r,o)=>Number.isInteger(r)&&r>0?r:o,t=e(n?.max_steps,1e5),i=Math.min(e(n?.min_steps,20),t),s=Math.min(Math.max(e(n?.default_steps,1e3),i),t);return{min:i,max:t,default:s}}function vo(n,e){let t=String(n??"").trim();if(!/^\d{1,6}$/.test(t))return null;let i=Number(t);return i>=e.min&&i<=e.max?i:null}function lc(n){return Math.max(1,Math.floor(n/Xm))}var fr=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),jn=n=>Number.isSafeInteger(n)&&n>0;function dr(n){return jn(n?.seq)?`s${n.seq}`:`i${n?.id??""}`}function Vu(n){return fr(n)&&n.role==="tool"&&n.tool_name==="ask_clarification"}function bo(){return{rows:[],hasMore:!1,before:null,source:null}}function Gu(n){let e=n?.has_more===!0&&jn(n.next_before_seq);return{messages:Array.isArray(n?.messages)?n.messages.filter(t=>fr(t)&&(t.role==="user"||t.role==="assistant"||t.role==="tool")):[],has_more:e,next_before_seq:e?n.next_before_seq:null,source:n?.source==="feed"?"feed":"checkpoint"}}function cc(n){let e=null;for(let t of n)jn(t?.seq)&&(e=t.seq);return e}function Hu(n,e){let t=Array.isArray(n)?n.filter(fr):[],i=Array.isArray(e)?e.filter(fr):[],s=new Set(t.map(dr)),r=t.length?dr(t[0]):null,o=i.filter(f=>jn(f.seq)),l=i.filter(f=>!jn(f.seq)),h=new Map;for(let f of t)jn(f.seq)&&h.set(f.seq,f);for(let f of o)h.set(f.seq,f);let c=[...h.keys()].sort((f,p)=>f-p).map(f=>h.get(f)),u=new Set(c.map(f=>f.id).filter(Boolean)),g=t.filter(f=>!jn(f.seq));if(!c.length&&!g.length)g=l.map((f,p)=>typeof f.id=="string"&&f.id?f:{...f,id:`checkpoint-${p}`});else if(!c.length){let f=new Set(g.map(p=>p.id));for(let p of l)typeof p.id!="string"||!p.id||f.has(p.id)||(f.add(p.id),g.push(p))}g=g.filter(f=>!f.id||!u.has(f.id));let a=[...g,...c],m=0,x=0,S=!1;for(let f of a){let p=dr(f);p===r&&(S=!0),!s.has(p)&&(m+=1,r!==null&&!S&&(x+=1))}return{rows:a,added:m,prepended:x}}function Wu(n,e,t){return n?.has_more!==!0||!jn(n.next_before_seq)?!1:e===null?t===0:n.next_before_seq>e+1}function hc(n,e,t,i){let s=new Set,r=new Set,o=0,l=!1;for(let c of Array.isArray(i)?i:[]){if(!fr(c))continue;typeof c.id=="string"&&c.id&&s.add(c.id);let u=!!n?.id&&c.run_id===n.id;if(c.role==="user"&&(jn(c.seq)||(o+=1),u&&(l=!0)),u)for(let g of Array.isArray(c.tool_calls)?c.tool_calls:[])typeof g?.id=="string"&&g.id&&r.add(g.id)}let h=l||Number.isInteger(n?.usersBefore)&&o>n.usersBefore;return{prompt:n?.prompt&&!h?n.prompt:null,assistant:(e??[]).filter(c=>!s.has(c.id)),calls:(t??[]).filter(c=>!s.has(c.message)&&!(c.id&&r.has(c.id)))}}function Xu(n,e,t,i,s){let r=hc(n,t,i,s);if(!r.prompt&&!r.assistant.length&&!r.calls.length)return!1;if(r.prompt)return!0;let o=Array.isArray(e)?e:[],l=o[o.length-1];return!(typeof l=="string"&&l&&(Array.isArray(s)?s:[]).some(h=>h?.id===l))}var $u=n=>(Array.isArray(n)?n:[]).filter(e=>e?.role==="user"&&!jn(e.seq)).length;var wo="cad-design.trace/1",As={markdown:{ext:"md",type:"text/markdown;charset=utf-8"},openai:{ext:"openai.jsonl",type:"application/x-ndjson;charset=utf-8"},sharegpt:{ext:"sharegpt.jsonl",type:"application/x-ndjson;charset=utf-8"}},Gt=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),on=n=>Array.isArray(n)?n:[],ut=n=>typeof n=="string"?n:"",ws=(...n)=>n.filter(Boolean).join(`

`);function vn(n){return typeof n=="string"?n:on(n).map(e=>typeof e=="string"?e:e?.type==="text"?ut(e.text):e?.type==="image_url"?"[image]":"").join(`
`)}function Ju(n){let e=vn(n);if(e.startsWith("{"))try{let t=JSON.parse(e);if(Gt(t)&&Gt(t.deerflow_tool_meta)&&typeof t.content=="string")return{text:t.content,status:ut(t.deerflow_tool_meta.status)||null}}catch{}return{text:e,status:null}}function Li(n,e=""){let t=String(n??""),i=0;for(let o of t.matchAll(/`+/g))i=Math.max(i,o[0].length);let s="`".repeat(Math.max(3,i+1)),r=t===""||t.endsWith(`
`)?"":`
`;return`${s}${e}
${t}${r}${s}
`}function $m(n,e="design"){return String(n??"").normalize("NFKD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,60).replace(/-+$/,"")||e}function Ku(n,e,t=new Date){let{ext:i}=As[n]??As.markdown;return e.length===1?`${$m(e[0]?.title)}-log.${i}`:`cad-design-logs-${Number.isNaN(t.getTime())?"export":t.toISOString().slice(0,10)}.${i}`}var Ao=n=>on(n?.segments).filter(e=>Gt(e)&&Array.isArray(e.messages)),dc=n=>n.messages.filter(Gt),di=n=>Number.isInteger(n.trainable_from)&&n.trainable_from>=0?n.trainable_from:0,fc=(n,e)=>Array.isArray(e?.tools)?e.tools:on(n?.tools),pc=n=>Number.isInteger(n.context_from)&&n.context_from>=0&&n.context_from<=di(n)?n.context_from:di(n),ju=n=>new Set(on(n.durable_context).filter(Number.isInteger)),Qu=n=>Gt(n?.ending)?on(n.ending.messages).filter(Gt):[],qm=/^v([1-9][0-9]{0,5}): (\d+)\/(\d+) bodies rendered/gm;function Ym(n){let e=new Set,t=Ao(n).flatMap((i,s)=>dc(i).slice(s?pc(i):di(i)));for(let i of[...t,...Qu(n)])if(i.role==="tool")for(let s of Ju(i.content).text.matchAll(qm))Number(s[2])>0&&e.add(Number(s[1]));return{versions:[...e].sort((i,s)=>i-s)}}var Zm=new Set(["length","max_tokens"]);function Jm(n){let e=on(n?.calls).filter(t=>Gt(t)&&t.ok===!0);return ut(e[e.length-1]?.finish_reason)}function Eo(n){let e=Gt(n?.run)?n.run:{},t=Gt(e.requested)?e.requested:{},i=Gt(e.tokens)?e.tokens:{},s=r=>typeof r=="number"&&Number.isFinite(r)?r:0;return{run_id:ut(e.run_id),started_at:ut(e.started_at)||null,ended_at:ut(e.ended_at)||null,status:ut(e.status)||null,stop_reason:ut(e.stop_reason)||null,cut_off:Zm.has(Jm(n)),error:ut(n?.ending?.error)||null,requested:{model_name:ut(t.model_name)||null,mode:ut(t.mode)||null,reasoning_effort:ut(t.reasoning_effort)||null},effective_model:ut(e.effective_model)||null,provider_models:on(e.provider_models).filter(r=>typeof r=="string"),calls:s(e.calls),attempts:s(e.attempts),tool_calls:s(e.tool_calls),tokens:{input:s(i.input),output:s(i.output)},model_seconds:s(e.model_seconds),tool_seconds:s(e.tool_seconds),truncated:e.truncated===!0,versions:Ym(n).versions}}function ed(n,e,t,i){let s=Eo(n),r=Gt(n?.design)?n.design:{};return JSON.stringify({schema:wo,design_id:ut(r.id),design_title:ut(r.title),run_id:s.run_id,segment:e,segments:t,...i===void 0?{}:{trainable_from:i},requested:s.requested,effective_model:s.effective_model,provider_models:s.provider_models,status:s.status,stop_reason:s.stop_reason,finished:cd(s),started_at:s.started_at,ended_at:s.ended_at,versions:s.versions,truncated:s.truncated})}function Km(n,e){let{reasoning_content:t,weight:i,...s}=n;return{...s,...e?{reasoning_content:ut(t)}:{},weight:i===0?0:1}}function td(n,{reasoning:e=!0}={}){let t=Ao(n);return t.map((i,s)=>{let r=ut(i.system),o=r?[{role:"system",content:r}]:[];for(let l of dc(i))o.push(l.role==="assistant"?Km(l,e):l);return{messages:o,tools:JSON.stringify(fc(n,i)),metadata:ed(n,s,t.length,di(i)+(r?1:0))}})}function mc(n){let e=Gt(n?.function)?n.function:{},t=e.arguments;if(typeof t=="string")try{t=JSON.parse(t)}catch{}return{name:ut(e.name),arguments:t??{}}}var So=n=>n.from==="human"||n.from==="observation"?"user":"model";function ns(n,e){let t=n[n.length-1];if(!t){e.from==="human"&&n.push(e);return}if(So(e)!==So(t)){n.push(e);return}if(So(e)==="user"){if(e.from==="observation"&&t.from==="human")return;t.value=ws(t.value,e.value);return}if(n.pop(),t.from==="gpt"){ns(n,{...e,text:ws(t.text,e.text),reasoning:ws(t.reasoning,e.reasoning)});return}(t.text||t.reasoning)&&ns(n,{from:"gpt",text:t.text,reasoning:t.reasoning}),ns(n,e)}var qu=n=>{let e=ws(...n);return e?`<think>
${e}
</think>

`:""},jm="Earlier in this conversation:",Qm="Since then:";function Yu(n){let e=[];for(let t of n)if(t.role==="user")e.push(`User: ${vn(t.content)}`);else if(t.role==="tool")e.push(`Tool result${t.name?` (${ut(t.name)})`:""}: ${vn(t.content)}`);else if(t.role==="assistant"){let i=vn(t.content);i&&e.push(`Assistant: ${i}`);for(let s of on(t.tool_calls).filter(Gt)){let{name:r,arguments:o}=mc(s);e.push(`Assistant called ${r}: ${typeof o=="string"?o:JSON.stringify(o)}`)}}return e.join(`

`)}function eg(n,e){let t=[];return e.forEach((i,s)=>{let r=t[t.length-1],o=ju(i),l=g=>i.messages.filter((a,m)=>m>=g&&Gt(a)&&!o.has(m)),h=[...o].sort((g,a)=>g-a).map(g=>i.messages[g]).filter(Gt).map(g=>vn(g.content));if(r&&i.continues===!0){r.messages.push(...l(pc(i))),r.system=ut(i.system),r.durable=h;return}let c=l(0),u=[...o].filter(g=>g<di(i)).length;t.push({index:s,messages:c,from:Math.min(di(i)-u,c.length),system:ut(i.system),durable:h,tools:fc(n,i)})}),t}function nd(n,{reasoning:e=!0}={}){let t=Ao(n),i=ut(n?.run?.run_id),s=ut(n?.design?.id),r=[];for(let o of eg(n,t)){let{index:l,messages:h,from:c}=o,u=-1;for(let M=c-1;M>=0;M--)if(h[M].role==="user"){u=M;break}let g=u<0?[]:h.slice(u+1,c),a=g.some(M=>M.role==="assistant"),m=[o.system,...o.durable];for(let M of h)M.role==="system"&&m.push(vn(M.content));let x=Yu(h.slice(0,Math.max(u,0)).filter(M=>M.role!=="system"));x&&m.push(`${jm}

${x}`);let S=[],f=h.slice(Math.max(u,0));a&&(ns(S,{from:"human",value:ws(vn(h[u].content),`${Qm}

${Yu(g.filter(M=>M.role!=="system"))}`)}),f=h.slice(c));let p=new Set;for(f.forEach((M,L)=>{let E=a||Math.max(u,0)+L>=c;if(M.role!=="system"){if(M.role==="assistant"&&E&&M.weight===0){p=new Set;return}if(M.role==="user")ns(S,{from:"human",value:vn(M.content)});else if(M.role==="tool"){if(!p.has(ut(M.tool_call_id)))return;ns(S,{from:"observation",value:vn(M.content)})}else if(M.role==="assistant"){let P=on(M.tool_calls).filter(Gt);p=new Set(P.map(_=>ut(_.id)));let C=P.map(mc);ns(S,{from:C.length?"function_call":"gpt",text:vn(M.content),reasoning:e?ut(M.reasoning_content):"",calls:C})}}});S.length&&So(S[S.length-1])==="user";)S.pop();S.length<2||r.push({id:`${s}/${i}/${l}`,conversations:S.map(M=>M.from==="gpt"?{from:"gpt",value:qu([M.reasoning])+M.text}:M.from==="function_call"?{from:"function_call",value:qu([M.reasoning,M.text])+JSON.stringify(M.calls.length===1?M.calls[0]:M.calls)}:{from:M.from,value:M.value}),system:ws(...m),tools:JSON.stringify(o.tools),metadata:ed(n,l,t.length)})}return r}var Mo=n=>String(n??"").replace(/\\/g,"\\\\").replace(/\|/g,"\\|").replace(/\s+/g," ").trim(),id=n=>String(n??"").replace(/\s+/g," ").trim(),uc=n=>`\`${String(n??"").replace(/`/g,"")}\``,Ms=(n,e,t)=>`${n} ${n===1?e:t}`,sd=n=>`| | |
|---|---|
${n.map(([e,t])=>`| ${Mo(e)} | ${Mo(t)} |`).join(`
`)}

`;function rd({designs:n,runs:e,exportedAt:t}){return`# CAD design logs

Exported ${t} \xB7 ${Ms(n,"design","designs")} \xB7 ${Ms(e,"run","runs")} \xB7 detailed logs (${wo}).

`}function od(n,e){let t=[...new Set(e.flatMap(r=>r.provider_models))],i=e.flatMap(r=>r.versions),s=e.reduce((r,o)=>({input:r.input+o.tokens.input,output:r.output+o.tokens.output}),{input:0,output:0});return`## ${id(n?.title)||"Untitled design"}

${sd([["Design",n?.id??""],["Runs",e.length],["Answered by",t.join(", ")||"unknown"],["Tokens",`${s.input} in \xB7 ${s.output} out`],["Versions",i.length?i.map(r=>`v${r}`).join(", "):"none"]])}`}function Zu(n,e,t){if(n.role==="user")return`**User**

${Li(vn(n.content),"text")}
`;if(n.role==="system")return`**System note**

${Li(vn(n.content),"text")}
`;if(n.role==="tool"){let{text:o,status:l}=Ju(n.content),h=l&&l!=="success"?` (${Mo(l)})`:"";return`**Tool result** ${uc(n.name||"tool")}${h}

${Li(o,"text")}
`}if(n.role!=="assistant")return"";let i="**Assistant**";n.weight===0&&(i+=t?" (earlier context)":" (not a training target)"),i+=`

`;let s=ut(n.reasoning_content);e&&s&&(i+=`<details><summary>Reasoning</summary>

${Li(s,"text")}
</details>

`);let r=vn(n.content);r&&(i+=`${Li(r,"markdown")}
`);for(let o of on(n.tool_calls).filter(Gt)){let{name:l,arguments:h}=mc(o),c=typeof h=="string"?h:JSON.stringify(h,null,2);i+=`**Tool call** ${uc(l)} ${uc(o.id??"")}

${Li(c,"json")}
`}return i}function tg(n,e){if(e.length<=n.length)return null;let t=0;for(;t<n.length&&n[t]===e[t];)t+=1;let i=n.length-t;if(e.slice(e.length-i)===n.slice(t))return e.slice(t,e.length-i).trim();let s=n.split(`

`),r=[],o=0;for(let l of e.split(`

`))o<s.length&&l===s[o]?o+=1:r.push(l);return o===s.length?r.join(`

`).trim():null}function ad(n,{reasoning:e=!0,index:t=1}={}){let i=Eo(n),s=Ao(n),r=fc(n,s[0]).map(u=>ut(u?.function?.name)||ut(u?.name)).filter(Boolean),o=[i.requested.model_name??"default model",i.requested.mode,i.requested.reasoning_effort&&`effort ${i.requested.reasoning_effort}`].filter(Boolean).join(" \xB7 "),l=`### Run ${t}${i.started_at?` \xB7 ${id(i.started_at)}`:""}

${sd([["Run",i.run_id],["Asked for",o],["Configured model",i.effective_model??"unknown"],["Answered by",i.provider_models.join(", ")||"unknown"],["Status",`${i.status??"unknown"}${i.stop_reason?` (stopped by the host: ${i.stop_reason})`:""}${i.cut_off?" (last answer cut off at the output limit)":""}`],["Calls",`${Ms(i.calls,"model call","model calls")} (${Ms(i.attempts,"attempt","attempts")}) \xB7 ${Ms(i.tool_calls,"tool call","tool calls")}`],["Tokens",`${i.tokens.input} in \xB7 ${i.tokens.output} out`],["Time",`${i.model_seconds} s model \xB7 ${i.tool_seconds} s tools`],["Versions",i.versions.length?i.versions.map(u=>`v${u}`).join(", "):"none"],["Tools",r.join(", ")]])}`;i.truncated&&(l+=`> This run's log is incomplete: it reached the detailed log's size limit, or the log was switched off during the run.

`);let h=null;s.forEach((u,g)=>{let a=dc(u),m=ju(u),x=di(u);if(g===0){for(let p=Math.min(x,a.length)-1;p>=0;p--)if(a[p].role==="user"&&!m.has(p)){x=p;break}}else x=pc(u),u.continues!==!0&&(l+=`> The context changed here (compaction or a new reminder); the model went on from ${Ms(di(u),"earlier message","earlier messages")} of context.

`);let S=ut(u.system),f=h&&u.continues===!0&&S!==h?tg(h,S):null;f!==null?l+=`<details><summary>System prompt, added</summary>

${Li(f,"text")}
</details>

`:S&&S!==h&&(l+=`<details><summary>System prompt</summary>

${Li(S,"text")}
</details>

`),h=S,a.slice(x).forEach((p,M)=>{m.has(x+M)||(l+=Zu(p,e,x+M<di(u)))})});let c=Qu(n);if(c.length||i.error){let u=/^CancelledError\b/.test(i.error??"")?"was stopped":i.error?`failed (${Mo(i.error)})`:"did not answer";l+=`> The run's next model call ${u}${c.length?"; it had been sent these results:":"."}

`;for(let g of c)l+=Zu(g,e,!0)}return l}var fi=n=>Number.isInteger(n?.runs)&&n.runs>0;function gc(n,e){let t=on(n).filter(fi),i=t.filter(s=>e.has(s.id));return{exportable:t.length,count:i.length,all:t.length>0&&i.length===t.length,some:i.length>0&&i.length<t.length,bytes:i.reduce((s,r)=>s+(Number.isFinite(r.bytes)?r.bytes:0),0)}}function ld(n){let e=new Set;for(let t of on(n).filter(fi))for(let i of on(t.provider_models))typeof i=="string"&&i&&e.add(i);return[...e].sort((t,i)=>t.localeCompare(i))}var cd=n=>n.status==="success"&&!n.stop_reason&&!n.cut_off&&!n.truncated,_c=(n,e)=>{let t=on(n);return t.length>0&&t.every(i=>i===e)},hd=n=>on(n?.calls).some(e=>Gt(e)&&e.complete===!1)?"capped":"unanswered";function ud(n,{model:e="",finished:t=!1,versions:i=!1}={}){return e&&!_c(n.provider_models,e)||t&&!cd(n)?!1:!i||n.versions.length>0}async function To(n,e,t,i=()=>!1){let s=new Array(n.length),r=0,o=null,l=async()=>{for(;r<n.length&&!o&&!i();){let h=r++;try{s[h]=await t(n[h],h)}catch(c){o??={error:c}}}};if(await Promise.all(Array.from({length:Math.min(Math.max(1,e),n.length)},l)),o)throw o.error;return s}var dd=n=>`${JSON.stringify(n)}
`;var pr="/mnt/user-data/outputs",ng=4,ig=200,fd=4,Ro=30,xc=/^v([1-9][0-9]{0,5})$/,sg=/^\/mnt\/user-data\/(outputs(?:\/[^/]+)*)\/v([1-9][0-9]{0,5})\/report\.json$/,rg=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);function Qn(n){let e=typeof n=="string"?Date.parse(n):Number.NaN;return Number.isFinite(e)?e:null}function md(n,e){return n?.kind!=="prompt"||n.stopped||n.state?.error?!1:(e??0)<=(n.newestBefore??0)}var pd=2e3,og=/\s*Send a message to continue\.$/,ag=/^The run stopped at its step limit(?: \(recursion_limit=(\d{1,10})\))? before finishing\.\s*/;function gd({status:n,error:e=null,stopReason:t=null,made:i=!1},s){if(n==="interrupted")return[s.interrupted];if(n!=="error")return[];let r=t==="recursion_capped",o=r?s.capped:s.error,l=typeof e=="string"?e.trim():"";if(r){l=l.replace(og,"");let c=ag.exec(l);c&&(c[1]&&(o=s.cappedAt(Number(c[1]))),l=l.slice(c[0].length))}let h=[o];return l&&h.push(l.length>pd?`${l.slice(0,pd)}...`:l),r&&h.push(i?s.kept:s.continue),h}function _d({newestEntries:n=null,startedAt:e,running:t=!1}={}){if(t)return null;let i=Qn(e);if(i===null)return null;let s=ts(n??[]),r=s.get("model.scad")??s.get("model.py")??s.get("model.json")??s.get("report.json");if(!r)return"none";let o=Qn(r.modified_at);return o===null?null:o>=i?"made":"none"}function xd(n,e){let t=Qn(e);return t===null?[]:(Array.isArray(n)?n:[]).filter(i=>i?.kind==="file"&&typeof i.path=="string"&&i.path.startsWith(`${pr}/`)&&(Qn(i.modified_at)??-1/0)>=t).sort((i,s)=>i.path<s.path?-1:i.path>s.path?1:0)}function yd(n,e=mo){let t=new Map;for(let i of Array.isArray(n)?n:[]){let s=sg.exec(i?.path??"");if(!s||`/mnt/user-data/${s[1]}`===e)continue;let r=Number(s[2]);r>(t.get(s[1])??0)&&t.set(s[1],r)}return[...t].sort(([i],[s])=>i<s?-1:i>s?1:0).map(([i,s])=>({folder:i,n:s}))}function lg(n,e,{keep:t=null,since:i=null}={}){let s=Qn(i);return r=>{if(r?.kind!=="directory"||typeof r.path!="string")return!1;let o=r.path.lastIndexOf("/");if(r.path.slice(0,o)!==n)return!1;let l=xc.exec(r.path.slice(o+1));if(!l)return!1;let h=Number(l[1]);if(h===e||h===t)return!1;let c=Qn(r.modified_at);return s===null||c===null||c<s}}function cg(n){return n?.kind==="directory"&&typeof n.name=="string"&&n.name.startsWith(".")&&n.path===`${pr}/${n.name}`}function vd({folder:n,newest:e,shown:t=null,startedAt:i}){let s=lg(n,e,{keep:t,since:i});return r=>cg(r)||s(r)}function bd(n,e,t){let i=Array.isArray(n)?n:[];if(!i.length)return null;let s=new Set(Array.isArray(t)?t:[]),r=new Set;for(let o of i){let l=typeof o?.path=="string"?o.path:"";if(!l.startsWith(`${e}/`))return null;let[h,c,...u]=l.slice(e.length+1).split("/"),g=xc.exec(h);if(!g||!s.has(Number(g[1]))||c===void 0||u.length&&xc.test(c))return null;r.add(Number(g[1]))}return[...r].sort((o,l)=>o-l)}function hg(n){let e=/\((\d{3})\)/.exec(String(n?.message??""));return e?Number(e[1]):null}function Sd(n){let e=hg(n);return e===409?"accountChanged":e===null||e===408||e===429||e>=500?"retry":e>=400?"gone":"retry"}async function Md(n,{root:e=pr,skip:t=()=>!1,depth:i=ng,limit:s=ig}={}){let r=[],o=!1,l=[e];for(let h=0;h<i&&l.length&&!o;h++){let c=[];for(let u=0;u<l.length&&!o;u+=fd){let g=l.slice(u,u+fd),a=await Promise.all(g.map(m=>n(m)));g.forEach((m,x)=>{for(let S of Array.isArray(a[x])?a[x]:[]){if(o)return;if(!(!rg(S)||typeof S.name!="string"||S.name.includes("/")||S.path!==`${m}/${S.name}`||t(S))){if(r.length>=s){o=!0;return}r.push(S),S.kind==="directory"&&c.push(S.path)}}})}l=c}return{entries:r,truncated:o||l.length>0}}function wd(n){return n?"rendering":"stopped"}function Ad(n,{selected:e=null,follow:t=!0}={}){if(!n.length)return null;let i=n[n.length-1];return t||e===null||!n.includes(e)?i:e}function Rd(){return{messages:new Map,calls:new Map,results:new Map,ended:!1,error:null}}var ug=["command","path","image_path","filepaths","description","question"],Ed=200,Vn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);function dg(n){return typeof n=="string"?n:Array.isArray(n)?n.map(e=>typeof e=="string"?e:e?.type==="text"&&typeof e.text=="string"?e.text:"").join(""):""}function yc(n){let e=n.type??n.role;return e==="AIMessageChunk"||e==="ai"||e==="AIMessage"?"assistant":e==="tool"||e==="ToolMessage"||e==="ToolMessageChunk"?"tool":e==="human"||e==="HumanMessage"||e==="user"?"user":null}function fg(n,e){let t=n.messages.get(e);return t||(t={id:e,text:""},n.messages.set(e,t)),t}function Cd(n,e,t){let i=`${e}:${t}`,s=n.calls.get(i);return s||(s={key:i,message:e,id:null,name:null,args:"",full:null},n.calls.set(i,s)),s}function Pd(n,e){typeof e.tool_call_id=="string"&&e.tool_call_id&&n.results.set(e.tool_call_id,{name:typeof e.name=="string"?e.name:null})}function pg(n,e){let t=yc(e);if(t==="tool")return Pd(n,e);if(t!=="assistant")return;let i=typeof e.id=="string"?e.id:"_",s=fg(n,i);s.text+=dg(e.content);let r=Array.isArray(e.tool_call_chunks)?e.tool_call_chunks:[];for(let o of r){if(!Vn(o))continue;let l=Cd(n,i,Number.isInteger(o.index)?o.index:0);typeof o.id=="string"&&o.id&&(l.id=o.id),typeof o.name=="string"&&o.name&&(l.name=o.name),typeof o.args=="string"&&(l.args+=o.args)}}function Td(n,e){let t=yc(e);if(t==="tool")return Pd(n,e);if(t!=="assistant"||!Array.isArray(e.tool_calls))return;let i=typeof e.id=="string"?e.id:"_";e.tool_calls.forEach((s,r)=>{if(!Vn(s))return;let o=Cd(n,i,r);typeof s.id=="string"&&(o.id=s.id),typeof s.name=="string"&&(o.name=s.name),Vn(s.args)&&(o.full=s.args)})}function mg(n){let e=0;return n.forEach((t,i)=>{Vn(t)&&yc(t)==="user"&&(e=i+1)}),n.slice(e)}function Id(n,{event:e,data:t}={}){if(e==="end")n.ended=!0;else if(e==="error")n.error=Vn(t)&&typeof t.message=="string"?t.message:typeof t=="string"?t:"error",n.ended=!0;else if(e==="messages")Array.isArray(t)&&Vn(t[0])&&pg(n,t[0]);else if(e==="messages/partial"||e==="messages/complete"){if(Array.isArray(t))for(let i of t)Vn(i)&&Td(n,i)}else if(e==="values"&&Vn(t)&&Array.isArray(t.messages))for(let i of mg(t.messages))Vn(i)&&Td(n,i);return n}function vc(n){return[...n.messages.values()].filter(e=>e.text)}function gg(n){return typeof n=="string"?n.trim().split(/\r?\n/)[0].trim():Array.isArray(n)?n.filter(e=>typeof e=="string"&&e.trim()).slice(0,5).join(", "):""}function _g(n){if(!Vn(n))return"";let e=[...ug,...Object.keys(n)];for(let t of e){let i=gg(n[t]);if(i)return i.length>Ed?`${i.slice(0,Ed)}...`:i}return""}function xg(n){if(n.full)return n.full;try{let e=JSON.parse(n.args);return Vn(e)?e:null}catch{return null}}function Co(n){let e=[];for(let t of n.calls.values())t.name&&e.push({message:t.message,id:t.id,name:t.name,summary:_g(xg(t)),done:!!t.id&&n.results.has(t.id)});return e}function Ld(n){return(Array.isArray(n)?n:[]).some(e=>e?.name==="ask_clarification"&&e.done===!0)}var Dd=`
:host,*{box-sizing:border-box}
.app{height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;font:14px/1.45 system-ui,sans-serif;color:var(--foreground);background:var(--background)}
[hidden]{display:none!important}
button,select,input,textarea{font:inherit;color:inherit}
button{background:var(--background);border:1px solid var(--border);border-radius:6px;min-height:32px;padding:4px 10px;cursor:pointer}
button:hover:not(:disabled){background:var(--accent)}
button:disabled{opacity:.5;cursor:default}
button.primary{background:var(--primary);color:var(--primary-foreground);border-color:var(--primary)}
button.primary:hover:not(:disabled){background:color-mix(in oklch,var(--primary) 85%,var(--background))}
button[aria-pressed=true],button[aria-selected=true]{background:var(--accent);border-color:var(--ring)}
:focus-visible{outline:2px solid var(--ring);outline-offset:-2px}
select,input[type=text],textarea{background:var(--background);border:1px solid var(--border);border-radius:6px;padding:4px 8px}
a{color:var(--primary)}
.bar{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--border);min-height:52px;flex-wrap:wrap}
.bar h1{font-size:16px;font-weight:600;margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.grow{flex:1}
.muted{color:var(--muted-foreground)}
.error{color:var(--destructive)}
.pad{padding:12px}
.notice{padding:6px 12px;border-bottom:1px solid var(--border);background:color-mix(in oklch,var(--destructive) 10%,var(--background));overflow-wrap:anywhere}
.notice.info{background:color-mix(in oklch,var(--accent) 60%,var(--background))}
/* a failed run's reason, as the host wrote it, and what to do next */
.notice .line{margin:4px 0 0;white-space:pre-wrap;max-height:8rem;overflow:auto}
.banner{display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.banner p{margin:0}
.banner pre{margin:0;max-width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--background);overflow-x:auto;font:12px/1.5 ui-monospace,monospace}
/* the preview pane's word on a run that made no version: above the panels, so phones see it */
.outcome{flex:none;display:flex;flex-direction:column;gap:4px;max-height:14rem;overflow:auto}
.outcome p{margin:0}
.outcome ul{margin:0;padding-left:18px}
.outcome li{overflow-wrap:anywhere}
.outcome.added{background:color-mix(in oklch,var(--accent) 60%,var(--background))}
/* list */
.list{flex:1;overflow:auto;padding:16px;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));align-content:start;margin:0;list-style:none}
.card{border:1px solid var(--border);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;min-width:0}
.card .open{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:2px;min-width:0;border-radius:6px}
.card .open:focus-visible{outline:2px solid var(--ring)}
.card .name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.card .meta{font-size:12px;color:var(--muted-foreground)}
.lang{--lang:#3B82C4;align-self:flex-start;font-size:11px;font-weight:600;line-height:18px;padding:0 7px;border-radius:999px;border:1px solid var(--lang);background:color-mix(in oklch,var(--lang) 22%,var(--background));color:var(--foreground);white-space:nowrap}
.lang.openscad{--lang:#D9A400}
.lang.cadquery{--lang:#3B82C4}
.lang.solidcraft{--lang:#2E9E6B}
.bar .lang{align-self:center}
.picker{display:flex;align-items:stretch;gap:8px;padding:8px 12px;border-bottom:1px solid var(--border);flex-wrap:wrap}
.picker .choice{display:flex;flex-direction:column;align-items:flex-start;gap:4px;text-align:left;max-width:340px;padding:8px 10px}
.picker .choice .help{font-size:12px;color:var(--muted-foreground);white-space:normal}
.picker .label{align-self:center}
.steps{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted-foreground)}
.steps input{width:7em}
.picker .steps{flex-wrap:wrap;max-width:340px}
.picker .steps .help{flex-basis:100%}
.steps input[aria-invalid=true]{border-color:var(--destructive,#c00)}
.card .actions{display:flex;gap:6px;flex-wrap:wrap}
/* The list thumbnail shows the top-left quarter of the newest shaded render:
   cadkit.py _shaded draws iso, front, right and top on a 2x2 grid of a
   1320x990 figure, so each quarter is 4:3 and the image at twice the box's
   width puts the iso view in it. cadkit is hash-pinned, so a layout change
   comes with a review of this. */
.card .thumb{display:block;position:relative;aspect-ratio:4/3;overflow:hidden;margin-bottom:6px;border:1px solid var(--border);border-radius:6px;background:var(--muted)}
.card .thumb img{display:block;width:200%;max-width:none;height:auto;background:#fff}
.card .thumb.none{display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted-foreground)}
.empty{padding:32px 16px;text-align:center;color:var(--muted-foreground)}
/* the Library: a tick box per card and the export bar above the list */
.card.off .open{cursor:default}
.card.off .thumb{opacity:.6}
.card .pick{display:flex;align-items:center;gap:6px;min-width:0}
.card .pick input{flex:none;width:16px;height:16px;margin:0}
.card .stats{overflow-wrap:anywhere}
.card .meta.error{color:var(--destructive)}
.list>.section{grid-column:1/-1;margin-top:8px}
.list>.section h2{margin:0;font-size:14px}
.list>.section p{margin:2px 0 0;font-size:12px}
.library-bar{display:flex;flex-direction:column;gap:6px;padding:8px 16px;border-bottom:1px solid var(--border)}
.library-bar p{margin:0;font-size:12px}
.library-bar .row{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}
.library-bar .status{overflow-wrap:anywhere}
.library-bar .status.error{color:var(--destructive)}
.tick{display:inline-flex;align-items:center;gap:6px;min-height:32px}
.tick input{margin:0;width:16px;height:16px}
.field{display:inline-flex;align-items:center;gap:6px}
/* design */
.design{flex:1;min-height:0;display:flex;flex-direction:column}
.split{flex:1;min-height:0;display:grid;grid-template-columns:minmax(240px,var(--left,38%)) 6px minmax(0,1fr)}
.chat{min-width:0;min-height:0;display:flex;flex-direction:column;border-right:1px solid var(--border)}
.messages{position:relative;flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.messages>.earlier{align-self:center;font-size:12px}
.messages>.history,.messages>.live{display:flex;flex-direction:column;gap:10px}
.messages>.history:empty,.messages>.live:empty{display:none}
.msg{max-width:100%;overflow-wrap:anywhere}
.msg .who{font-size:12px;color:var(--muted-foreground);margin-bottom:2px}
.msg .text{white-space:pre-wrap}
.msg .cut{font-size:12px}
.msg.user .text{background:var(--accent);border-radius:10px;padding:6px 10px;display:inline-block}
.msg.tool summary{font-size:12px;color:var(--muted-foreground);cursor:pointer}
.msg.tool pre{margin:4px 0 0;padding:6px 8px;border:1px solid var(--border);border-radius:6px;max-height:16rem;overflow:auto;white-space:pre-wrap;font:12px/1.45 ui-monospace,monospace}
.chip{display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;border:1px solid var(--border);border-radius:999px;padding:1px 8px;margin:4px 4px 0 0;color:var(--muted-foreground)}
.chip.done{border-color:var(--ring)}
.working{font-size:12px;color:var(--muted-foreground)}
.composer{border-top:1px solid var(--border);padding:8px;display:flex;flex-direction:column;gap:6px}
.composer .viewing{font-size:12px}
.composer textarea{width:100%;min-height:64px;max-height:40vh;resize:vertical}
.composer .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.composer .run-controls{display:flex;align-items:center;min-width:0;flex:0 1 auto}
.attachments{display:flex;flex-wrap:wrap;gap:6px;list-style:none;margin:0;padding:0}
.attachment{display:flex;align-items:center;gap:6px;max-width:100%;border:1px solid var(--border);border-radius:6px;padding:2px 4px;font-size:12px}
.attachment img{width:32px;height:32px;object-fit:cover;border-radius:4px}
.attachment .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:16em}
.divider{cursor:col-resize;background:transparent;border:0;border-radius:0;padding:0;min-height:0}
.divider:hover,.divider:focus-visible{background:var(--border)}
.work{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column}
.tabs{display:flex;gap:8px;padding:6px 8px;border-bottom:1px solid var(--border);flex-wrap:wrap;align-items:center}
.tablist{display:flex;gap:4px;flex-wrap:wrap}
.version{display:flex;gap:6px;align-items:center}
.phone-tabs button{position:relative}
.dot{position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:50%;background:var(--primary)}
.panel{flex:1;min-height:0;display:none;flex-direction:column;overflow:auto}
.work[data-tab=preview] .panel.preview,.work[data-tab=views] .panel.views,.work[data-tab=checks] .panel.checks,.work[data-tab=code] .panel.code,.work[data-tab=files] .panel.files,.work[data-tab=edit] .panel.edit{display:flex}
/* The editor answers only while the browser draws it, so it is hidden by opacity (and inert, page.js), never by display or visibility. */
.work.editing:not([data-tab=edit]) .panel.edit{display:flex;position:absolute;inset:0;opacity:0;pointer-events:none}
.panel.edit{overflow:hidden}
.panel.edit .status{overflow-wrap:anywhere;min-width:0}
.panel.edit .editor{flex:1;min-height:0;display:flex;flex-direction:column;overflow:auto}
/* The whole window, over the app's own bars and sidebar. */
.work[data-tab=edit] .panel.edit.full{position:fixed;inset:0;z-index:50;background:var(--background);padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.panel.edit iframe{flex:1;width:100%;min-height:0;border:0}
.panel.edit .note{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.panel.edit .note p{margin:0}
.panel.edit .note pre{margin:0;max-width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;overflow-x:auto;font:12px/1.5 ui-monospace,monospace}
.panel.preview{overflow:hidden}
.toolbar{display:flex;gap:6px;padding:6px 8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--border)}
.stage{flex:1;min-height:0;display:flex}
.viewport{position:relative;flex:1;min-width:0;min-height:160px;overflow:hidden}
.viewport canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.overlay{position:absolute;left:8px;top:8px;max-width:calc(100% - 16px);padding:4px 8px;border:1px solid var(--border);border-radius:6px;background:color-mix(in oklch,var(--background) 88%,transparent);overflow-wrap:anywhere;pointer-events:none}
.overlay.error{border-color:var(--destructive)}
.placeholder{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted-foreground);padding:24px;text-align:center}
.bodies{list-style:none;margin:0;padding:8px;width:min(15rem,40%);overflow:auto;border-left:1px solid var(--border);display:flex;flex-direction:column;gap:8px}
.body label{display:flex;align-items:center;gap:6px;min-width:0}
.body .name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.body .meta{display:block;font-size:12px;color:var(--muted-foreground);padding-left:22px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.body .meta.error{color:var(--destructive)}
.swatch{width:12px;height:12px;border-radius:3px;flex:none;border:1px solid var(--border)}
.info{padding:6px 10px;border-top:1px solid var(--border);font-variant-numeric:tabular-nums;display:flex;gap:12px;flex-wrap:wrap}
.gallery{display:grid;gap:12px;padding:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))}
.gallery figure{margin:0;display:flex;flex-direction:column;gap:4px}
.gallery img{width:100%;height:auto;border:1px solid var(--border);border-radius:6px;background:#fff}
.gallery figcaption{font-size:12px;color:var(--muted-foreground)}
.check{padding:8px 12px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
.check h3{font-size:14px;margin:0 0 4px}
.check p{margin:4px 0}
.check ul{margin:4px 0;padding-left:18px}
.source{flex:1;margin:0;padding:10px 12px;overflow:auto;white-space:pre;font:12px/1.5 ui-monospace,monospace;tab-size:4}
.file-list{list-style:none;margin:0;padding:8px 12px;display:flex;flex-direction:column;gap:6px}
.file-list li{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;overflow-wrap:anywhere}
.phone-tabs{display:none}
/* phone: one pane at a time */
.app.narrow .split{display:flex;flex-direction:column}
.app.narrow .divider{display:none}
.app.narrow .phone-tabs{display:flex;gap:4px;padding:6px 8px;border-bottom:1px solid var(--border)}
.app.narrow .phone-tabs button{flex:1;min-height:44px}
.app.narrow .chat{border-right:0;flex:1}
.app.narrow .work{flex:1}
.app.narrow[data-phone=prompt] .work,.app.narrow:not([data-phone=prompt]) .chat{display:none}
.app.narrow .split{position:relative}
.app.narrow[data-phone=prompt] .work.editing{display:flex;position:absolute;inset:0;opacity:0;pointer-events:none}
.app.narrow .stage{flex-direction:column}
.app.narrow .bodies{width:auto;max-height:30%;border-left:0;border-top:1px solid var(--border)}
.app.narrow button{min-height:40px}
.app.narrow .tick{min-height:40px}
/* One row above the editor: the status gives way to the buttons, and the way back shows as a cross. */
.app.narrow .panel.edit .toolbar{padding:4px 6px}
.app.narrow .panel.edit .status{flex:1 1 0;min-width:5rem;font-size:12px}
.app.narrow .panel.edit .grow{display:none}
.app.narrow .panel.edit .leave{flex:none;width:40px;padding:0;font-size:0}
.app.narrow .panel.edit .leave::before{content:"\u2715";font-size:16px}
@media (pointer:coarse){button{min-height:44px}}
`;var Nd=["make sandbox-enable MODE=container"],yg={loop_capped:"The host stopped it: it kept repeating the same tool calls.",token_capped:"The host stopped it: it used up its token budget.",recursion_capped:"The host stopped it: it reached its step limit.",model_length_capped:"The host stopped it: the model's answer reached the model's output length limit.",spend_capped:"The host stopped it: it reached a spending cap.",safety_capped:"The host stopped it: the model's provider ended the answer for safety reasons.",deviation_stopped:"The host stopped it: the work drifted away from what was asked.",subagent_limit_capped:"The host stopped it: it started more subagents than allowed.",orphan_recovered:"The Gateway restarted during the run, which ended it."},vg="The host stopped it before it finished.",Ud={loop_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u4E00\u76F4\u91CD\u590D\u540C\u6837\u7684\u5DE5\u5177\u8C03\u7528\u3002",token_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u7528\u5B8C\u4E86 token \u9884\u7B97\u3002",recursion_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\u3002",model_length_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u6A21\u578B\u7684\u56DE\u7B54\u8FBE\u5230\u4E86\u6A21\u578B\u7684\u8F93\u51FA\u957F\u5EA6\u4E0A\u9650\u3002",spend_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u8FBE\u5230\u4E86\u82B1\u8D39\u4E0A\u9650\u3002",safety_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u6A21\u578B\u63D0\u4F9B\u65B9\u51FA\u4E8E\u5B89\u5168\u539F\u56E0\u7EC8\u6B62\u4E86\u56DE\u7B54\u3002",deviation_stopped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5DE5\u4F5C\u504F\u79BB\u4E86\u8BF7\u6C42\u3002",subagent_limit_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u542F\u52A8\u7684\u5B50\u4EE3\u7406\u8D85\u8FC7\u4E86\u4E0A\u9650\u3002",orphan_recovered:"\u8FD0\u884C\u671F\u95F4 Gateway \u91CD\u542F\uFF0C\u8FD0\u884C\u56E0\u6B64\u7ED3\u675F\u3002"},bg="\u4E3B\u673A\u5728\u5B83\u5B8C\u6210\u4E4B\u524D\u505C\u6B62\u4E86\u5B83\u3002";function Od(n,e){return typeof e=="string"&&Object.hasOwn(n,e)?n[e]:n===Ud?bg:vg}var Po=n=>n===1?"1 matching run has":`${n} matching runs have`,bc={designs:"Designs",newDesign:"New design",pickLanguage:"Write the new design in",languages:{openscad:"OpenSCAD",cadquery:"CadQuery",solidcraft:"SolidCraft"},languageHelp:{openscad:"OpenSCAD with BOSL2: renders fast and makes meshes.",cadquery:"CadQuery: true fillets and an editable STEP; renders slower.",solidcraft:"SolidCraft: exact solids and STEP, and you can change the design by hand in the browser."},languageOf:n=>`Written in ${n}`,untitled:"Untitled design",trash:"Trash",library:"Library",libraryNote:"Designs whose Detailed log is on record every model call of their runs in full. Tick designs and export their logs, for example to fine-tune a smaller model on a larger one's runs. The file is built in this browser.",emptyLibrary:"No designs yet.",selectAll:"Select all",selection:(n,e)=>n?`${n} selected \xB7 \u2248 ${e} of logs`:"None selected",logStats:(n,e,t)=>`${n===1?"1 run":`${n} runs`} \xB7 ${e}${t?` \xB7 ${t}`:""}`,noLog:"No detailed log",logOnNoRuns:"Detailed log on \xB7 no run recorded yet",logFull:"Log full: new calls are counted but not stored. Clear logs, those in the Trash too, to record again.",trashLogs:"Logs of designs in the Trash",trashLogsNote:"These logs still count toward your log space until you clear them or delete the design forever.",clearLog:"Clear log",format:"Format",formats:{markdown:"Markdown (.md)",openai:"OpenAI chat JSONL",sharegpt:"ShareGPT JSONL (LLaMA-Factory)"},includeReasoning:"Include reasoning",redactSecrets:"Redact secrets",onlyVersions:"Only runs that made a version",onlyFinished:"Only finished runs",answeredBy:"Answered by",anyModel:"Any model",exportLogs:"Export",cancel:"Cancel",listingRuns:"Listing the logged runs\u2026",exporting:(n,e)=>`Exporting run ${n} of ${e}\u2026`,exported:(n,e,t=0,i=0)=>`Download started: ${n} (${e===1?"1 run":`${e} runs`}).${t?` ${Po(t)} no call stored in full (the detailed log was full) and ${t===1?"adds":"add"} no line.`:""}${i?` ${Po(i)} no model answer to train on and ${i===1?"adds":"add"} no line.`:""}`,exportEmpty:"No run matched the options; nothing was exported.",exportUnstored:(n,e=0)=>{let t=[n&&`${Po(n)} no call stored in full, because the detailed log was full`,e&&`${Po(e)} no model answer to train on`].filter(Boolean),i=n+e;return`Nothing was exported: ${t.length===1?"the ":""}${t.join("; ")}. Markdown still lists ${i===1?"it":"them"}.`},exportCancelled:"Export cancelled.",clearLogs:"Clear logs",confirmClear:(n,e)=>`Delete the detailed log${e?` of \u201C${e}\u201D`:`s of ${n} designs`} for good? Every logged run goes; Detailed log stays on or off as it is.`,clearing:"Clearing the logs\u2026",cleared:n=>n===1?"Log cleared.":`Logs of ${n} designs cleared.`,detailed:"Detailed log",detailedHelp:"Record every model call of this design's runs in full (prompts, reasoning, tool calls and results), for export from the Library.",flashHint:"Flash records no reasoning; pick Reasoning or Pro",logFullHint:"The detailed log is full: new calls are not recorded. Clear logs in the Library to record again.",showEarlier:"Show earlier messages",loadingEarlier:"Loading earlier messages\u2026",retry:"Retry",shortened:"Shortened here.",backToDesigns:"Designs",rename:"Rename",renamePrompt:"Design name",delete:"Delete",restore:"Restore",purge:"Delete forever",confirmPurge:n=>`Delete \u201C${n}\u201D and all its versions for good?`,emptyList:"No designs yet. Start one and describe the part you need.",emptyTrash:"The trash is empty.",noRender:"No render yet",loading:"Loading\u2026",conversation:"Conversation",promptPlaceholder:"Describe the part, or the change you want\u2026",send:"Send",steps:"Step limit",stepsHelp:n=>`About ${n} model turns per message. Double Plus Ultracode has no limit.`,stepsInvalid:(n,e)=>`The step limit is a whole number from ${n} to ${e}.`,attach:"Attach image",attachHelp:n=>`Attach a sketch or photo, up to ${n} per message. You can also paste or drop one here.`,attachments:"Attached images",attached:n=>`\u{1F4CE} ${n}`,removeAttachment:n=>`Remove ${n}`,attachedOnly:"Design from the attached image.",uploading:"Uploading\u2026",stop:"Stop",you:"You",assistant:"Assistant",asks:"The assistant asks",toolResult:n=>`${n||"tool"} result`,working:"Working\u2026",noMessages:n=>`Describe a part to start. The model writes it in ${n}, renders and checks each version in this design's container, and the preview shows the newest one.`,resize:"Resize panes",tabs:{prompt:"Prompt",preview:"Preview",edit:"Edit",views:"Views",checks:"Checks",code:"Code",files:"Files"},version:"Version",versionLabel:(n,e)=>e?`v${n} (newest)`:`v${n}`,viewingOlder:n=>`You are looking at v${n}; your next message tells the model so.`,fit:"Fit",top:"Top",front:"Front",iso:"Iso",viewLabel:n=>`${n} view`,viewport:"3D preview. Drag to rotate, scroll to zoom; arrow keys rotate.",bodies:"Bodies",showBody:n=>`Show ${n}`,noVersion:"No version yet. Each render the model makes appears here as the next version.",loadingVersion:n=>`Loading v${n}\u2026`,rendering:n=>`v${n} has no report.json yet: cadkit is still rendering it, or the render stopped. Showing the STL files it holds.`,renderStopped:n=>`v${n} has no report.json: its render stopped before it finished (an error, or the command's time limit). Showing the STL files it holds; ask the model to render again.`,size:(n,e,t)=>`${n} \xD7 ${e} \xD7 ${t} mm`,volume:n=>`${n} mm\xB3`,mass:n=>`\u2248 ${n} g PLA`,open:"not a closed solid",bodyFailed:n=>`did not render: ${n}`,bodyUnreadable:"could not be shown",noStl:"no STL file",summary:(n,e,t)=>`v${n} \xB7 ${e===1?"1 body":`${e} bodies`}${t===null?"":` \xB7 rendered in ${t} s`}`,noViews:"No view images for this version. The model writes them with cadkit views.",noChecks:"No checks yet: they belong to a version.",viewAlt:n=>`Rendered view ${n}`,checks:{render:"Render",collisions:"Collisions",print:"Print",seconds:n=>`Rendered in ${n} s.`,warnings:n=>`${n} warnings`,echo:n=>`${n} echo lines in report.json.`,asModelled:"Overlaps as modelled",noOverlap:"No overlap between the bodies as modelled.",clash:(n,e,t)=>`${n}: ${e} mm\xB3${t?` at ${t}`:""}`,states:(n,e,t)=>`${n} states checked, ${e==="1"?"1 overlap":`${e} overlaps`}${t===null?"":`, clearance ${t} mm`}.`,stateClash:(n,e,t,i)=>`${n} [${e}]: ${t} ${i} mm\xB3`,more:n=>`\u2026 ${n} more in the file.`,notRun:n=>`Not run for this version (cadkit ${n}).`,unreadable:n=>`${n} could not be read (missing, malformed or over the size limit); open it from Files.`,layout:(n,e)=>`Layout ${n} mm on a ${e} mm bed.`,noProblems:"No print problems: prints without supports on this layout.",problems:"Problems",slicer:"Slicer",sliced:(n,e,t)=>`${n??"?"} g, ${e??"?"}${t?` (${t})`:""}`},editor:{title:"SolidCraft editor",orDraw:"Or draw it yourself in the Edit tab.",size:"The editor downloads about 110 MB each time it opens. One finger turns the view and two zoom it; drawing is easier on a larger screen.",load:"Open the editor",full:"Full window",leaveFull:"Exit full window",starting:"Starting the editor: it downloads about 110 MB\u2026",stopped:n=>`The editor did not start: ${n}.`,notServed:{absent:{title:"The SolidCraft editor is not running.",help:"The assistant can still work on this design. To change it by hand, run this on the host, then try again:",command:"make solidcraft"},stale:{title:"DeerFlow was updated, but its web server was not restarted.",help:"It does not know the editor yet. Start DeerFlow again on the host the way you usually do, for example with this, then try again:",command:"make up"}},opening:n=>`Opening v${n}\u2026`,notOpened:(n,e)=>`v${n} could not be opened here: ${e}`,clean:n=>n===null?"An empty design":`v${n}`,edited:n=>n===null?"Your drawing is not saved":`v${n} with unsaved changes`,sent:"On its way to being the next version",behind:(n,e)=>`${n===null?"Your drawing is not saved":`v${n} with unsaved changes`}; the other tabs show ${e===null?"no version":`v${e}`}`,drop:n=>`Open v${n} instead`,confirmDrop:n=>`Drop your unsaved ${n===null?"drawing":`changes to v${n}`} for good?`,save:"Save as next version",saveHelp:"The design's container renders and checks your changes as the next version. Changes you do not save go with your next message.",saveMessage:"I changed the design by hand in the Edit tab. Make it the next version as it is and tell me what the checks say; change nothing else.",goesAlong:"Your changes in the Edit tab go with your next message.",staysBehind:n=>`The Edit tab holds ${n===null?"an unsaved drawing":`unsaved changes to v${n}`}, which your next message does not carry.`,confirmLeave:"Leave without saving your changes in the Edit tab?"},noCode:n=>`This version has no ${n}.`,codeTooLarge:n=>`${n} is too large to show here; download it from Files.`,noFiles:"No files yet.",download:n=>`Download ${n}`,noNewVersion:"The model answered without making a new version, so the preview did not change.",waitingForAnswer:"The assistant asked a question; answer it below.",lastRun:{none:(n,e)=>`The last run made no new version: nothing was rendered into ${n}, so ${e===null?"there is nothing to preview":`the preview still shows v${e}`}, whatever its answer says.`,added:n=>`The last run made no new version; it added these files to ${n.map(e=>`v${e}`).join(", ")}:`,stopped:n=>Od(yg,n),stray:(n,e)=>`It rendered into ${n}/v${e}, which this page does not show.`,wrote:"Files it wrote under /mnt/user-data/outputs:",more:n=>`\u2026 and ${n} more.`,wroteNothing:"It wrote no file under /mnt/user-data/outputs; its commands are under \u201Cbash result\u201D in the conversation.",partial:"Only part of /mnt/user-data/outputs was searched.",unlisted:"The files under /mnt/user-data/outputs could not be listed."},container:{title:"The Designs page needs the CAD container.",body:"Each design runs OpenSCAD, the checks and the slicer in its own sandbox container, and this DeerFlow does not run sandbox containers. On the host, run:",commands:Nd,after:"then restart the Gateway. The CAD image builds itself on that start, in the background."},errors:{busy:"A run is active on this design. Wait for it or stop it.",action:"The request failed. Try again.",attach:"The images could not be attached. Try again.",edits:"Your changes in the Edit tab could not be sent, so nothing was. Try again.",attachRefused:n=>`Only images can be attached, up to ${n} per message.`,unreadable:n=>`${n} could not be read as an image.`,webgl:"This browser could not start the 3D preview.",stream:"Lost the live stream; the result appears when the run ends.",history:"Some messages could not be loaded. Nothing shown was lost.",export:"The export failed. Try again.",clear:"Some logs could not be cleared. Try again.",list:"The design's files could not be listed.",noFiles:"This DeerFlow version cannot show a design's files. Update DeerFlow to see the versions.",accountChanged:"Another account signed in on this browser, so this page no longer follows the run. Reload the page."},runEnded:{error:"The run failed.",interrupted:"The run was stopped.",capped:"The run reached its step limit before it finished.",cappedAt:n=>`The run reached its step limit (${n} steps) before it finished.`,kept:"What it rendered so far is kept. Send a message to continue where it stopped.",continue:"Send a message to continue where it stopped."}},Sg={...bc,designs:"\u8BBE\u8BA1",newDesign:"\u65B0\u5EFA\u8BBE\u8BA1",pickLanguage:"\u65B0\u8BBE\u8BA1\u4F7F\u7528\u7684\u8BED\u8A00",languageHelp:{openscad:"OpenSCAD \u4E0E BOSL2\uFF1A\u6E32\u67D3\u5FEB\uFF0C\u751F\u6210\u7F51\u683C\u3002",cadquery:"CadQuery\uFF1A\u771F\u6B63\u7684\u5706\u89D2\u548C\u53EF\u7F16\u8F91\u7684 STEP\uFF1B\u6E32\u67D3\u8F83\u6162\u3002",solidcraft:"SolidCraft\uFF1A\u7CBE\u786E\u5B9E\u4F53\u548C STEP\uFF0C\u5E76\u53EF\u5728\u6D4F\u89C8\u5668\u4E2D\u624B\u52A8\u4FEE\u6539\u8BBE\u8BA1\u3002"},languageOf:n=>`\u4F7F\u7528 ${n} \u7F16\u5199`,untitled:"\u672A\u547D\u540D\u8BBE\u8BA1",trash:"\u56DE\u6536\u7AD9",library:"\u8D44\u6599\u5E93",libraryNote:"\u5F00\u542F\u4E86\u201C\u8BE6\u7EC6\u65E5\u5FD7\u201D\u7684\u8BBE\u8BA1\u4F1A\u5B8C\u6574\u8BB0\u5F55\u5176\u8FD0\u884C\u4E2D\u7684\u6BCF\u6B21\u6A21\u578B\u8C03\u7528\u3002\u52FE\u9009\u8BBE\u8BA1\u5E76\u5BFC\u51FA\u65E5\u5FD7\uFF0C\u4F8B\u5982\u7528\u8F83\u5927\u6A21\u578B\u7684\u8FD0\u884C\u6765\u5FAE\u8C03\u8F83\u5C0F\u7684\u6A21\u578B\u3002\u6587\u4EF6\u5728\u6B64\u6D4F\u89C8\u5668\u4E2D\u751F\u6210\u3002",emptyLibrary:"\u8FD8\u6CA1\u6709\u8BBE\u8BA1\u3002",selectAll:"\u5168\u9009",selection:(n,e)=>n?`\u5DF2\u9009 ${n} \u4E2A \xB7 \u65E5\u5FD7\u7EA6 ${e}`:"\u672A\u9009\u62E9",logStats:(n,e,t)=>`${n} \u6B21\u8FD0\u884C \xB7 ${e}${t?` \xB7 ${t}`:""}`,noLog:"\u6CA1\u6709\u8BE6\u7EC6\u65E5\u5FD7",logOnNoRuns:"\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u5F00\u542F \xB7 \u5C1A\u65E0\u8FD0\u884C\u8BB0\u5F55",logFull:"\u65E5\u5FD7\u5DF2\u6EE1\uFF1A\u65B0\u7684\u8C03\u7528\u53EA\u8BA1\u6570\u3001\u4E0D\u4FDD\u5B58\u3002\u6E05\u9664\u65E5\u5FD7\uFF08\u5305\u62EC\u56DE\u6536\u7AD9\u4E2D\u7684\uFF09\u540E\u53EF\u7EE7\u7EED\u8BB0\u5F55\u3002",trashLogs:"\u56DE\u6536\u7AD9\u4E2D\u8BBE\u8BA1\u7684\u65E5\u5FD7",trashLogsNote:"\u5728\u6E05\u9664\u65E5\u5FD7\u6216\u6C38\u4E45\u5220\u9664\u8BBE\u8BA1\u4E4B\u524D\uFF0C\u8FD9\u4E9B\u65E5\u5FD7\u4ECD\u5360\u7528\u4F60\u7684\u65E5\u5FD7\u7A7A\u95F4\u3002",clearLog:"\u6E05\u9664\u65E5\u5FD7",format:"\u683C\u5F0F",formats:{markdown:"Markdown (.md)",openai:"OpenAI \u5BF9\u8BDD JSONL",sharegpt:"ShareGPT JSONL\uFF08LLaMA-Factory\uFF09"},includeReasoning:"\u5305\u542B\u63A8\u7406\u8FC7\u7A0B",redactSecrets:"\u9690\u53BB\u5BC6\u94A5",onlyVersions:"\u4EC5\u751F\u6210\u4E86\u7248\u672C\u7684\u8FD0\u884C",onlyFinished:"\u4EC5\u5DF2\u5B8C\u6210\u7684\u8FD0\u884C",answeredBy:"\u56DE\u7B54\u6A21\u578B",anyModel:"\u4EFB\u610F\u6A21\u578B",exportLogs:"\u5BFC\u51FA",cancel:"\u53D6\u6D88",listingRuns:"\u6B63\u5728\u5217\u51FA\u8BB0\u5F55\u7684\u8FD0\u884C\u2026",exporting:(n,e)=>`\u6B63\u5728\u5BFC\u51FA\u7B2C ${n} / ${e} \u6B21\u8FD0\u884C\u2026`,exported:(n,e,t=0,i=0)=>`\u5DF2\u5F00\u59CB\u4E0B\u8F7D\uFF1A${n}\uFF08${e} \u6B21\u8FD0\u884C\uFF09\u3002${t?`\u53E6\u6709 ${t} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u56E0\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\u3001\u6CA1\u6709\u5B8C\u6574\u4FDD\u5B58\u7684\u8C03\u7528\uFF0C\u672A\u751F\u6210\u4EFB\u4F55\u884C\u3002`:""}${i?`\u53E6\u6709 ${i} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u6CA1\u6709\u53EF\u7528\u4E8E\u8BAD\u7EC3\u7684\u6A21\u578B\u56DE\u7B54\uFF0C\u672A\u751F\u6210\u4EFB\u4F55\u884C\u3002`:""}`,exportEmpty:"\u6CA1\u6709\u7B26\u5408\u9009\u9879\u7684\u8FD0\u884C\uFF0C\u672A\u5BFC\u51FA\u4EFB\u4F55\u5185\u5BB9\u3002",exportUnstored:(n,e=0)=>`\u672A\u5BFC\u51FA\u4EFB\u4F55\u5185\u5BB9\uFF1A${[n&&`${n} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u56E0\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\uFF0C\u6CA1\u6709\u5B8C\u6574\u4FDD\u5B58\u7684\u8C03\u7528`,e&&`${e} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u6CA1\u6709\u53EF\u7528\u4E8E\u8BAD\u7EC3\u7684\u6A21\u578B\u56DE\u7B54`].filter(Boolean).join("\uFF1B")}\u3002Markdown \u4ECD\u4F1A\u5217\u51FA\u5B83\u4EEC\u3002`,exportCancelled:"\u5BFC\u51FA\u5DF2\u53D6\u6D88\u3002",clearLogs:"\u6E05\u9664\u65E5\u5FD7",confirmClear:(n,e)=>`\u8981\u5F7B\u5E95\u5220\u9664${e?`\u201C${e}\u201D`:` ${n} \u4E2A\u8BBE\u8BA1`}\u7684\u8BE6\u7EC6\u65E5\u5FD7\u5417\uFF1F\u6240\u6709\u8BB0\u5F55\u7684\u8FD0\u884C\u90FD\u4F1A\u88AB\u5220\u9664\uFF1B\u201C\u8BE6\u7EC6\u65E5\u5FD7\u201D\u5F00\u5173\u4FDD\u6301\u539F\u6837\u3002`,clearing:"\u6B63\u5728\u6E05\u9664\u65E5\u5FD7\u2026",cleared:n=>n===1?"\u65E5\u5FD7\u5DF2\u6E05\u9664\u3002":`\u5DF2\u6E05\u9664 ${n} \u4E2A\u8BBE\u8BA1\u7684\u65E5\u5FD7\u3002`,detailed:"\u8BE6\u7EC6\u65E5\u5FD7",detailedHelp:"\u5B8C\u6574\u8BB0\u5F55\u6B64\u8BBE\u8BA1\u8FD0\u884C\u4E2D\u7684\u6BCF\u6B21\u6A21\u578B\u8C03\u7528\uFF08\u63D0\u793A\u3001\u63A8\u7406\u3001\u5DE5\u5177\u8C03\u7528\u548C\u7ED3\u679C\uFF09\uFF0C\u4EE5\u4FBF\u5728\u8D44\u6599\u5E93\u4E2D\u5BFC\u51FA\u3002",flashHint:"\u95EA\u901F\u6A21\u5F0F\u4E0D\u8BB0\u5F55\u63A8\u7406\u8FC7\u7A0B\uFF1B\u8BF7\u9009\u62E9\u601D\u8003\u6216 Pro",logFullHint:"\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\uFF1A\u65B0\u7684\u8C03\u7528\u4E0D\u4F1A\u88AB\u8BB0\u5F55\u3002\u5728\u8D44\u6599\u5E93\u4E2D\u6E05\u9664\u65E5\u5FD7\u540E\u53EF\u7EE7\u7EED\u8BB0\u5F55\u3002",showEarlier:"\u663E\u793A\u66F4\u65E9\u7684\u6D88\u606F",loadingEarlier:"\u6B63\u5728\u52A0\u8F7D\u66F4\u65E9\u7684\u6D88\u606F\u2026",retry:"\u91CD\u8BD5",shortened:"\u6B64\u5904\u5DF2\u622A\u65AD\u3002",backToDesigns:"\u8BBE\u8BA1",rename:"\u91CD\u547D\u540D",renamePrompt:"\u8BBE\u8BA1\u540D\u79F0",delete:"\u5220\u9664",restore:"\u6062\u590D",purge:"\u6C38\u4E45\u5220\u9664",confirmPurge:n=>`\u6C38\u4E45\u5220\u9664\u201C${n}\u201D\u53CA\u5176\u6240\u6709\u7248\u672C\uFF1F`,emptyList:"\u8FD8\u6CA1\u6709\u8BBE\u8BA1\u3002\u65B0\u5EFA\u4E00\u4E2A\uFF0C\u63CF\u8FF0\u4F60\u9700\u8981\u7684\u96F6\u4EF6\u3002",emptyTrash:"\u56DE\u6536\u7AD9\u662F\u7A7A\u7684\u3002",noRender:"\u8FD8\u6CA1\u6709\u6E32\u67D3",loading:"\u52A0\u8F7D\u4E2D\u2026",conversation:"\u5BF9\u8BDD",promptPlaceholder:"\u63CF\u8FF0\u96F6\u4EF6\uFF0C\u6216\u4F60\u60F3\u505A\u7684\u4FEE\u6539\u2026",send:"\u53D1\u9001",steps:"\u6B65\u6570\u4E0A\u9650",stepsHelp:n=>`\u6BCF\u6761\u6D88\u606F\u7EA6 ${n} \u8F6E\u6A21\u578B\u8C03\u7528\u3002Double Plus Ultracode \u6CA1\u6709\u4E0A\u9650\u3002`,stepsInvalid:(n,e)=>`\u6B65\u6570\u4E0A\u9650\u987B\u4E3A ${n} \u5230 ${e} \u4E4B\u95F4\u7684\u6574\u6570\u3002`,attach:"\u9644\u52A0\u56FE\u7247",attachHelp:n=>`\u9644\u52A0\u8349\u56FE\u6216\u7167\u7247\uFF0C\u6BCF\u6761\u6D88\u606F\u6700\u591A ${n} \u5F20\u3002\u4E5F\u53EF\u4EE5\u7C98\u8D34\u6216\u62D6\u653E\u5230\u8FD9\u91CC\u3002`,attachments:"\u5DF2\u9644\u52A0\u7684\u56FE\u7247",attached:n=>`\u{1F4CE} ${n}`,removeAttachment:n=>`\u79FB\u9664 ${n}`,attachedOnly:"\u6839\u636E\u9644\u52A0\u7684\u56FE\u7247\u8BBE\u8BA1\u3002",uploading:"\u4E0A\u4F20\u4E2D\u2026",stop:"\u505C\u6B62",you:"\u4F60",assistant:"\u52A9\u624B",asks:"\u52A9\u624B\u63D0\u95EE",toolResult:n=>`${n||"\u5DE5\u5177"} \u7ED3\u679C`,working:"\u5904\u7406\u4E2D\u2026",noMessages:n=>`\u63CF\u8FF0\u4E00\u4E2A\u96F6\u4EF6\u5373\u53EF\u5F00\u59CB\u3002\u6A21\u578B\u7528 ${n} \u7F16\u5199\uFF0C\u5728\u6B64\u8BBE\u8BA1\u7684\u5BB9\u5668\u4E2D\u6E32\u67D3\u5E76\u68C0\u67E5\u6BCF\u4E2A\u7248\u672C\uFF0C\u9884\u89C8\u663E\u793A\u6700\u65B0\u7248\u672C\u3002`,resize:"\u8C03\u6574\u7A97\u683C\u5927\u5C0F",tabs:{prompt:"\u5BF9\u8BDD",preview:"\u9884\u89C8",edit:"\u7F16\u8F91",views:"\u89C6\u56FE",checks:"\u68C0\u67E5",code:"\u4EE3\u7801",files:"\u6587\u4EF6"},version:"\u7248\u672C",versionLabel:(n,e)=>e?`v${n}\uFF08\u6700\u65B0\uFF09`:`v${n}`,viewingOlder:n=>`\u4F60\u6B63\u5728\u67E5\u770B v${n}\uFF1B\u4F60\u7684\u4E0B\u4E00\u6761\u6D88\u606F\u4F1A\u544A\u8BC9\u6A21\u578B\u3002`,fit:"\u9002\u5E94",top:"\u4FEF\u89C6",front:"\u524D\u89C6",iso:"\u7B49\u8F74",viewLabel:n=>`${n}\u89C6\u56FE`,viewport:"3D \u9884\u89C8\u3002\u62D6\u52A8\u65CB\u8F6C\uFF0C\u6EDA\u8F6E\u7F29\u653E\uFF1B\u65B9\u5411\u952E\u65CB\u8F6C\u3002",bodies:"\u90E8\u4EF6",showBody:n=>`\u663E\u793A ${n}`,noVersion:"\u8FD8\u6CA1\u6709\u7248\u672C\u3002\u6A21\u578B\u7684\u6BCF\u6B21\u6E32\u67D3\u90FD\u4F1A\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\u663E\u793A\u5728\u8FD9\u91CC\u3002",loadingVersion:n=>`\u6B63\u5728\u52A0\u8F7D v${n}\u2026`,rendering:n=>`v${n} \u8FD8\u6CA1\u6709 report.json\uFF1Acadkit \u4ECD\u5728\u6E32\u67D3\uFF0C\u6216\u6E32\u67D3\u5DF2\u4E2D\u6B62\u3002\u663E\u793A\u5176\u4E2D\u5DF2\u6709\u7684 STL \u6587\u4EF6\u3002`,renderStopped:n=>`v${n} \u6CA1\u6709 report.json\uFF1A\u6E32\u67D3\u5728\u5B8C\u6210\u524D\u5C31\u505C\u6B62\u4E86\uFF08\u51FA\u9519\uFF0C\u6216\u547D\u4EE4\u8D85\u65F6\uFF09\u3002\u663E\u793A\u5176\u4E2D\u5DF2\u6709\u7684 STL \u6587\u4EF6\uFF1B\u8BF7\u8BA9\u6A21\u578B\u91CD\u65B0\u6E32\u67D3\u3002`,mass:n=>`\u2248 ${n} g PLA`,open:"\u4E0D\u662F\u5C01\u95ED\u5B9E\u4F53",bodyFailed:n=>`\u672A\u80FD\u6E32\u67D3\uFF1A${n}`,bodyUnreadable:"\u65E0\u6CD5\u663E\u793A",noStl:"\u6CA1\u6709 STL \u6587\u4EF6",summary:(n,e,t)=>`v${n} \xB7 ${e} \u4E2A\u90E8\u4EF6${t===null?"":` \xB7 \u6E32\u67D3\u7528\u65F6 ${t} \u79D2`}`,noViews:"\u6B64\u7248\u672C\u6CA1\u6709\u89C6\u56FE\u56FE\u7247\u3002\u6A21\u578B\u7528 cadkit views \u751F\u6210\u3002",noChecks:"\u8FD8\u6CA1\u6709\u68C0\u67E5\u7ED3\u679C\uFF1A\u68C0\u67E5\u5C5E\u4E8E\u67D0\u4E2A\u7248\u672C\u3002",viewAlt:n=>`\u6E32\u67D3\u89C6\u56FE ${n}`,checks:{...bc.checks,render:"\u6E32\u67D3",collisions:"\u78B0\u649E",print:"\u6253\u5370",seconds:n=>`\u6E32\u67D3\u7528\u65F6 ${n} \u79D2\u3002`,warnings:n=>`${n} \u8B66\u544A`,echo:n=>`report.json \u4E2D\u6709 ${n} \u884C echo \u8F93\u51FA\u3002`,asModelled:"\u5EFA\u6A21\u72B6\u6001\u4E0B\u7684\u91CD\u53E0",noOverlap:"\u5EFA\u6A21\u72B6\u6001\u4E0B\u5404\u90E8\u4EF6\u4E4B\u95F4\u6CA1\u6709\u91CD\u53E0\u3002",states:(n,e,t)=>`\u68C0\u67E5\u4E86 ${n} \u4E2A\u72B6\u6001\uFF0C${e} \u5904\u91CD\u53E0${t===null?"":`\uFF0C\u95F4\u9699 ${t} mm`}\u3002`,more:n=>`\u2026 \u6587\u4EF6\u4E2D\u8FD8\u6709 ${n} \u6761\u3002`,notRun:n=>`\u6B64\u7248\u672C\u672A\u8FD0\u884C\uFF08cadkit ${n}\uFF09\u3002`,unreadable:n=>`\u65E0\u6CD5\u8BFB\u53D6 ${n}\uFF08\u7F3A\u5931\u3001\u683C\u5F0F\u9519\u8BEF\u6216\u8D85\u8FC7\u5927\u5C0F\u9650\u5236\uFF09\uFF1B\u8BF7\u4ECE\u201C\u6587\u4EF6\u201D\u4E2D\u6253\u5F00\u3002`,layout:(n,e)=>`\u5E03\u5C40 ${n} mm\uFF0C\u6253\u5370\u5E8A ${e} mm\u3002`,noProblems:"\u6CA1\u6709\u6253\u5370\u95EE\u9898\uFF1A\u6B64\u5E03\u5C40\u65E0\u9700\u652F\u6491\u5373\u53EF\u6253\u5370\u3002",problems:"\u95EE\u9898",slicer:"\u5207\u7247"},editor:{title:"SolidCraft \u7F16\u8F91\u5668",orDraw:"\u4E5F\u53EF\u4EE5\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u81EA\u5DF1\u7ED8\u5236\u3002",size:"\u7F16\u8F91\u5668\u6BCF\u6B21\u6253\u5F00\u90FD\u4F1A\u4E0B\u8F7D\u7EA6 110 MB\u3002\u5355\u6307\u65CB\u8F6C\u89C6\u56FE\uFF0C\u53CC\u6307\u7F29\u653E\uFF1B\u5728\u8F83\u5927\u7684\u5C4F\u5E55\u4E0A\u7ED8\u5236\u66F4\u65B9\u4FBF\u3002",load:"\u6253\u5F00\u7F16\u8F91\u5668",full:"\u94FA\u6EE1\u7A97\u53E3",leaveFull:"\u9000\u51FA\u94FA\u6EE1\u7A97\u53E3",starting:"\u6B63\u5728\u542F\u52A8\u7F16\u8F91\u5668\uFF1A\u9700\u8981\u4E0B\u8F7D\u7EA6 110 MB\u2026\u2026",stopped:n=>`\u7F16\u8F91\u5668\u672A\u80FD\u542F\u52A8\uFF1A${n}\u3002`,notServed:{absent:{title:"SolidCraft \u7F16\u8F91\u5668\u6CA1\u6709\u8FD0\u884C\u3002",help:"\u52A9\u624B\u4ECD\u53EF\u5904\u7406\u6B64\u8BBE\u8BA1\u3002\u82E5\u8981\u624B\u52A8\u4FEE\u6539\uFF0C\u8BF7\u5728\u4E3B\u673A\u4E0A\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF0C\u7136\u540E\u91CD\u8BD5\uFF1A",command:"make solidcraft"},stale:{title:"DeerFlow \u5DF2\u66F4\u65B0\uFF0C\u4F46\u5176 Web \u670D\u52A1\u5668\u5C1A\u672A\u91CD\u542F\u3002",help:"\u5B83\u8FD8\u4E0D\u8BA4\u8BC6\u7F16\u8F91\u5668\u3002\u8BF7\u5728\u4E3B\u673A\u4E0A\u6309\u5E73\u65F6\u7684\u65B9\u5F0F\u91CD\u65B0\u542F\u52A8 DeerFlow\uFF0C\u4F8B\u5982\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF0C\u7136\u540E\u91CD\u8BD5\uFF1A",command:"make up"}},opening:n=>`\u6B63\u5728\u6253\u5F00 v${n}\u2026\u2026`,notOpened:(n,e)=>`\u65E0\u6CD5\u5728\u6B64\u6253\u5F00 v${n}\uFF1A${e}`,clean:n=>n===null?"\u7A7A\u767D\u8BBE\u8BA1":`v${n}`,edited:n=>n===null?"\u7ED8\u5236\u5185\u5BB9\u5C1A\u672A\u4FDD\u5B58":`v${n}\uFF0C\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539`,sent:"\u6B63\u5728\u6210\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C",behind:(n,e)=>`${n===null?"\u7ED8\u5236\u5185\u5BB9\u5C1A\u672A\u4FDD\u5B58":`v${n}\uFF0C\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539`}\uFF1B\u5176\u4ED6\u6807\u7B7E\u663E\u793A${e===null?"\u5C1A\u65E0\u7248\u672C":` v${e}`}`,drop:n=>`\u6539\u4E3A\u6253\u5F00 v${n}`,confirmDrop:n=>`\u6C38\u4E45\u653E\u5F03${n===null?"\u672A\u4FDD\u5B58\u7684\u7ED8\u5236\u5185\u5BB9":`\u5BF9 v${n} \u7684\u672A\u4FDD\u5B58\u66F4\u6539`}\uFF1F`,save:"\u4FDD\u5B58\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C",saveHelp:"\u8BBE\u8BA1\u7684\u5BB9\u5668\u4F1A\u6E32\u67D3\u5E76\u68C0\u67E5\u4F60\u7684\u66F4\u6539\uFF0C\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\u3002\u672A\u4FDD\u5B58\u7684\u66F4\u6539\u4F1A\u968F\u4E0B\u4E00\u6761\u6D88\u606F\u4E00\u8D77\u53D1\u9001\u3002",saveMessage:"\u6211\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u624B\u52A8\u4FEE\u6539\u4E86\u8BBE\u8BA1\u3002\u8BF7\u6309\u539F\u6837\u628A\u5B83\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\uFF0C\u5E76\u544A\u8BC9\u6211\u68C0\u67E5\u7ED3\u679C\uFF1B\u4E0D\u8981\u6539\u52A8\u5176\u4ED6\u5185\u5BB9\u3002",goesAlong:"\u4F60\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\u4F1A\u968F\u4E0B\u4E00\u6761\u6D88\u606F\u4E00\u8D77\u53D1\u9001\u3002",staysBehind:n=>`\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u6709${n===null?"\u672A\u4FDD\u5B58\u7684\u7ED8\u5236\u5185\u5BB9":`\u5BF9 v${n} \u7684\u672A\u4FDD\u5B58\u66F4\u6539`}\uFF0C\u4E0B\u4E00\u6761\u6D88\u606F\u4E0D\u4F1A\u5305\u542B\u5B83\u3002`,confirmLeave:"\u79BB\u5F00\u800C\u4E0D\u4FDD\u5B58\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\uFF1F"},noCode:n=>`\u6B64\u7248\u672C\u6CA1\u6709 ${n}\u3002`,codeTooLarge:n=>`${n} \u592A\u5927\uFF0C\u65E0\u6CD5\u5728\u6B64\u663E\u793A\uFF1B\u8BF7\u4ECE\u201C\u6587\u4EF6\u201D\u4E0B\u8F7D\u3002`,noFiles:"\u8FD8\u6CA1\u6709\u6587\u4EF6\u3002",download:n=>`\u4E0B\u8F7D ${n}`,noNewVersion:"\u6A21\u578B\u8FD9\u6B21\u56DE\u7B54\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF0C\u6240\u4EE5\u9884\u89C8\u6CA1\u6709\u53D8\u5316\u3002",waitingForAnswer:"\u52A9\u624B\u63D0\u4E86\u4E00\u4E2A\u95EE\u9898\uFF0C\u8BF7\u5728\u4E0B\u65B9\u56DE\u7B54\u3002",lastRun:{none:(n,e)=>`\u4E0A\u6B21\u8FD0\u884C\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF1A\u6CA1\u6709\u4EFB\u4F55\u6E32\u67D3\u7ED3\u679C\u5199\u5165 ${n}\uFF0C\u6240\u4EE5\u65E0\u8BBA\u56DE\u7B54\u600E\u4E48\u8BF4\uFF0C${e===null?"\u90FD\u6CA1\u6709\u53EF\u9884\u89C8\u7684\u5185\u5BB9":`\u9884\u89C8\u4ECD\u662F v${e}`}\u3002`,added:n=>`\u4E0A\u6B21\u8FD0\u884C\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF1B\u5B83\u5411 ${n.map(e=>`v${e}`).join("\u3001")} \u6DFB\u52A0\u4E86\u8FD9\u4E9B\u6587\u4EF6\uFF1A`,stopped:n=>Od(Ud,n),stray:(n,e)=>`\u5B83\u6E32\u67D3\u5230\u4E86 ${n}/v${e}\uFF0C\u6B64\u9875\u9762\u4E0D\u663E\u793A\u8BE5\u6587\u4EF6\u5939\u3002`,wrote:"\u5B83\u5728 /mnt/user-data/outputs \u4E0B\u5199\u5165\u7684\u6587\u4EF6\uFF1A",more:n=>`\u2026 \u8FD8\u6709 ${n} \u4E2A\u3002`,wroteNothing:"\u5B83\u6CA1\u6709\u5728 /mnt/user-data/outputs \u4E0B\u5199\u5165\u4EFB\u4F55\u6587\u4EF6\uFF1B\u5B83\u8FD0\u884C\u7684\u547D\u4EE4\u5728\u5BF9\u8BDD\u4E2D\u7684\u201Cbash \u7ED3\u679C\u201D\u91CC\u3002",partial:"\u53EA\u641C\u7D22\u4E86 /mnt/user-data/outputs \u7684\u4E00\u90E8\u5206\u3002",unlisted:"\u65E0\u6CD5\u5217\u51FA /mnt/user-data/outputs \u4E0B\u7684\u6587\u4EF6\u3002"},container:{title:"\u8BBE\u8BA1\u9875\u9762\u9700\u8981 CAD \u5BB9\u5668\u3002",body:"\u6BCF\u4E2A\u8BBE\u8BA1\u5728\u81EA\u5DF1\u7684\u6C99\u7BB1\u5BB9\u5668\u4E2D\u8FD0\u884C OpenSCAD\u3001\u68C0\u67E5\u548C\u5207\u7247\uFF0C\u800C\u6B64 DeerFlow \u6CA1\u6709\u8FD0\u884C\u6C99\u7BB1\u5BB9\u5668\u3002\u8BF7\u5728\u4E3B\u673A\u4E0A\u8FD0\u884C\uFF1A",commands:Nd,after:"\u7136\u540E\u91CD\u542F Gateway\u3002CAD \u955C\u50CF\u4F1A\u5728\u542F\u52A8\u65F6\u4E8E\u540E\u53F0\u81EA\u52A8\u6784\u5EFA\u3002"},errors:{busy:"\u6B64\u8BBE\u8BA1\u6709\u6B63\u5728\u8FDB\u884C\u7684\u8FD0\u884C\u3002\u8BF7\u7B49\u5F85\u6216\u505C\u6B62\u5B83\u3002",action:"\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",attach:"\u65E0\u6CD5\u9644\u52A0\u56FE\u7247\uFF0C\u8BF7\u91CD\u8BD5\u3002",edits:"\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\u65E0\u6CD5\u53D1\u9001\uFF0C\u56E0\u6B64\u4EC0\u4E48\u90FD\u6CA1\u6709\u53D1\u9001\u3002\u8BF7\u91CD\u8BD5\u3002",attachRefused:n=>`\u53EA\u80FD\u9644\u52A0\u56FE\u7247\uFF0C\u6BCF\u6761\u6D88\u606F\u6700\u591A ${n} \u5F20\u3002`,unreadable:n=>`\u65E0\u6CD5\u5C06 ${n} \u8BFB\u53D6\u4E3A\u56FE\u7247\u3002`,webgl:"\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u542F\u52A8 3D \u9884\u89C8\u3002",stream:"\u5B9E\u65F6\u6D41\u5DF2\u65AD\u5F00\uFF1B\u8FD0\u884C\u7ED3\u675F\u540E\u4F1A\u663E\u793A\u7ED3\u679C\u3002",history:"\u90E8\u5206\u6D88\u606F\u65E0\u6CD5\u52A0\u8F7D\u3002\u5DF2\u663E\u793A\u7684\u5185\u5BB9\u6CA1\u6709\u4E22\u5931\u3002",export:"\u5BFC\u51FA\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",clear:"\u90E8\u5206\u65E5\u5FD7\u65E0\u6CD5\u6E05\u9664\uFF0C\u8BF7\u91CD\u8BD5\u3002",list:"\u65E0\u6CD5\u5217\u51FA\u6B64\u8BBE\u8BA1\u7684\u6587\u4EF6\u3002",noFiles:"\u6B64 DeerFlow \u7248\u672C\u65E0\u6CD5\u663E\u793A\u8BBE\u8BA1\u7684\u6587\u4EF6\u3002\u8BF7\u66F4\u65B0 DeerFlow \u4EE5\u67E5\u770B\u7248\u672C\u3002",accountChanged:"\u6B64\u6D4F\u89C8\u5668\u4E0A\u767B\u5F55\u4E86\u53E6\u4E00\u4E2A\u8D26\u53F7\uFF0C\u6B64\u9875\u9762\u4E0D\u518D\u8DDF\u8E2A\u8FD9\u6B21\u8FD0\u884C\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u9875\u9762\u3002"},runEnded:{error:"\u8FD0\u884C\u5931\u8D25\u3002",interrupted:"\u8FD0\u884C\u5DF2\u505C\u6B62\u3002",capped:"\u8FD0\u884C\u5728\u5B8C\u6210\u4E4B\u524D\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\u3002",cappedAt:n=>`\u8FD0\u884C\u5728\u5B8C\u6210\u4E4B\u524D\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\uFF08${n} \u6B65\uFF09\u3002`,kept:"\u5B83\u5230\u76EE\u524D\u4E3A\u6B62\u6E32\u67D3\u7684\u5185\u5BB9\u90FD\u5DF2\u4FDD\u7559\u3002\u53D1\u9001\u4E00\u6761\u6D88\u606F\uFF0C\u8BA9\u5B83\u4ECE\u505C\u4E0B\u7684\u5730\u65B9\u7EE7\u7EED\u3002",continue:"\u53D1\u9001\u4E00\u6761\u6D88\u606F\uFF0C\u8BA9\u5B83\u4ECE\u505C\u4E0B\u7684\u5730\u65B9\u7EE7\u7EED\u3002"}};function Fd(n){return/^zh\b/i.test(n??"")?Sg:bc}var Wi={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Xi={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},ff=0,Jc=1,pf=2;var Xr=1,mf=2,Js=3,$i=0,un=1,Dn=2,hs=0,Ks=1,Kc=2,jc=3,Qc=4,gf=5;var us=100,_f=101,xf=102,yf=103,vf=104,bf=200,Sf=201,Mf=202,wf=203,eh=204,th=205,Af=206,Ef=207,Tf=208,Rf=209,Cf=210,Pf=211,If=212,Lf=213,Df=214,ta=0,na=1,ia=2,zs=3,sa=4,ra=5,oa=6,aa=7,nh=0,Nf=1,Uf=2,ii=0,ih=1,sh=2,rh=3,oh=4,ah=5,lh=6,ch=7;var hh=300,ds=301,js=302,Ua=303,Oa=304,la=1e3,ti=1001,ca=1002,Wt=1003,Of=1004;var $r=1005;var hn=1006,Fa=1007;var wi=1008;var gn=1009,uh=1010,dh=1011,Qs=1012,Ba=1013,$n=1014,qn=1015,Yn=1016,ka=1017,za=1018,fs=1020,fh=35902,ph=35899,mh=1021,gh=1022,Zn=1023,vi=1026,Ai=1027,_h=1028,Va=1029,qi=1030,Ga=1031;var Ha=1033,qr=33776,Yr=33777,Zr=33778,Jr=33779,Wa=35840,Xa=35841,$a=35842,qa=35843,Ya=36196,Za=37492,Ja=37496,Ka=37488,ja=37489,Kr=37490,Qa=37491,el=37808,tl=37809,nl=37810,il=37811,sl=37812,rl=37813,ol=37814,al=37815,ll=37816,cl=37817,hl=37818,ul=37819,dl=37820,fl=37821,pl=36492,ml=36494,gl=36495,_l=36283,xl=36284,jr=36285,yl=36286;var Mr=2300,ha=2301,Qo=2302,Hc=2303,Wc=2400,Xc=2401,$c=2402;var Ff=3200;var vl=0,Bf=1,Ei="",an="srgb",wr="srgb-linear",Ar="linear",dt="srgb";var ea=7680;var kf=519,zf=512,Vf=513,Gf=514,xh=515,Hf=516,Wf=517,yh=518,vh=519,Xf=35044;var bh="300 es",In=2e3,Vs=2001;function Mg(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function wg(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}function Er(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function $f(){let n=Er("canvas");return n.style.display="block",n}var Bd={},Gs=null;function Sh(...n){let e="THREE."+n.shift();Gs?Gs("log",e,...n):console.log(e,...n)}function qf(n){let e=n[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=n[1];t&&t.isStackTrace?n[0]+=" "+t.getLocation():n[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return n}function ke(...n){n=qf(n);let e="THREE."+n.shift();if(Gs)Gs("warn",e,...n);else{let t=n[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...n)}}function Xe(...n){n=qf(n);let e="THREE."+n.shift();if(Gs)Gs("error",e,...n);else{let t=n[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...n)}}function vr(...n){let e=n.join(" ");e in Bd||(Bd[e]=!0,ke(...n))}function Yf(n,e,t){return new Promise(function(i,s){function r(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:i()}}setTimeout(r,t)})}var Zf={[ta]:ta,[ia]:oa,[sa]:sa,[zs]:ra,[na]:na,[oa]:ia,[aa]:aa,[ra]:zs},Xn=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){let i=this._listeners;return i===void 0?!1:i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){let i=this._listeners;if(i===void 0)return;let s=i[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let i=t[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},Jt=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],kd=1234567,br=Math.PI/180,Hs=180/Math.PI;function er(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(Jt[n&255]+Jt[n>>8&255]+Jt[n>>16&255]+Jt[n>>24&255]+"-"+Jt[e&255]+Jt[e>>8&255]+"-"+Jt[e>>16&15|64]+Jt[e>>24&255]+"-"+Jt[t&63|128]+Jt[t>>8&255]+"-"+Jt[t>>16&255]+Jt[t>>24&255]+Jt[i&255]+Jt[i>>8&255]+Jt[i>>16&255]+Jt[i>>24&255]).toLowerCase()}function tt(n,e,t){return Math.max(e,Math.min(t,n))}function Mh(n,e){return(n%e+e)%e}function Ag(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Eg(n,e,t){return n!==e?(t-n)/(e-n):0}function Sr(n,e,t){return(1-t)*n+t*e}function Tg(n,e,t,i){return Sr(n,e,1-Math.exp(-t*i))}function Rg(n,e=1){return e-Math.abs(Mh(n,e*2)-e)}function Cg(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function Pg(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function Ig(n,e){return n+Math.floor(Math.random()*(e-n+1))}function Lg(n,e){return n+Math.random()*(e-n)}function Dg(n){return n*(.5-Math.random())}function Ng(n){n!==void 0&&(kd=n);let e=kd+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function Ug(n){return n*br}function Og(n){return n*Hs}function Fg(n){return n>0&&Number.isInteger(n)&&2**Math.round(Math.log2(n))===n}function Bg(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function wh(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function kg(n,e,t,i,s){let r=Math.cos,o=Math.sin,l=r(t/2),h=o(t/2),c=r((e+i)/2),u=o((e+i)/2),g=r((e-i)/2),a=o((e-i)/2),m=r((i-e)/2),x=o((i-e)/2);switch(s){case"XYX":n.set(l*u,h*g,h*a,l*c);break;case"YZY":n.set(h*a,l*u,h*g,l*c);break;case"ZXZ":n.set(h*g,h*a,l*u,l*c);break;case"XZX":n.set(l*u,h*x,h*m,l*c);break;case"YXY":n.set(h*m,l*u,h*x,l*c);break;case"ZYZ":n.set(h*x,h*m,l*u,l*c);break;default:ke("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Ah(n){switch(n.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function Jf(n,e){if(e.constructor===Float32Array)return n;let t=Ah(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(n/t,-1)}function Kf(n,e){if(e.constructor===Float32Array)return n;let t=Ah(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(n*t)}var Eh={DEG2RAD:br,RAD2DEG:Hs,generateUUID:er,clamp:tt,euclideanModulo:Mh,mapLinear:Ag,inverseLerp:Eg,lerp:Sr,damp:Tg,pingpong:Rg,smoothstep:Cg,smootherstep:Pg,randInt:Ig,randFloat:Lg,randFloatSpread:Dg,seededRandom:Ng,degToRad:Ug,radToDeg:Og,isPowerOfTwo:Fg,ceilPowerOfTwo:Bg,floorPowerOfTwo:wh,setQuaternionFromProperEuler:kg,normalize:Kf,denormalize:Jf},$e=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=tt(this.x,e.x,t.x),this.y=tt(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=tt(this.x,e,t),this.y=tt(this.y,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(tt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(tt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},wn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,l){let h=i[s+0],c=i[s+1],u=i[s+2],g=i[s+3],a=r[o+0],m=r[o+1],x=r[o+2],S=r[o+3];if(g!==S||h!==a||c!==m||u!==x){let f=h*a+c*m+u*x+g*S;f<0&&(a=-a,m=-m,x=-x,S=-S,f=-f);let p=1-l;if(f<.9995){let M=Math.acos(f),L=Math.sin(M);p=Math.sin(p*M)/L,l=Math.sin(l*M)/L,h=h*p+a*l,c=c*p+m*l,u=u*p+x*l,g=g*p+S*l}else{h=h*p+a*l,c=c*p+m*l,u=u*p+x*l,g=g*p+S*l;let M=1/Math.sqrt(h*h+c*c+u*u+g*g);h*=M,c*=M,u*=M,g*=M}}e[t]=h,e[t+1]=c,e[t+2]=u,e[t+3]=g}static multiplyQuaternionsFlat(e,t,i,s,r,o){let l=i[s],h=i[s+1],c=i[s+2],u=i[s+3],g=r[o],a=r[o+1],m=r[o+2],x=r[o+3];return e[t]=l*x+u*g+h*m-c*a,e[t+1]=h*x+u*a+c*g-l*m,e[t+2]=c*x+u*m+l*a-h*g,e[t+3]=u*x-l*g-h*a-c*m,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,l=Math.cos,h=Math.sin,c=l(i/2),u=l(s/2),g=l(r/2),a=h(i/2),m=h(s/2),x=h(r/2);switch(o){case"XYZ":this._x=a*u*g+c*m*x,this._y=c*m*g-a*u*x,this._z=c*u*x+a*m*g,this._w=c*u*g-a*m*x;break;case"YXZ":this._x=a*u*g+c*m*x,this._y=c*m*g-a*u*x,this._z=c*u*x-a*m*g,this._w=c*u*g+a*m*x;break;case"ZXY":this._x=a*u*g-c*m*x,this._y=c*m*g+a*u*x,this._z=c*u*x+a*m*g,this._w=c*u*g-a*m*x;break;case"ZYX":this._x=a*u*g-c*m*x,this._y=c*m*g+a*u*x,this._z=c*u*x-a*m*g,this._w=c*u*g+a*m*x;break;case"YZX":this._x=a*u*g+c*m*x,this._y=c*m*g+a*u*x,this._z=c*u*x-a*m*g,this._w=c*u*g-a*m*x;break;case"XZY":this._x=a*u*g-c*m*x,this._y=c*m*g-a*u*x,this._z=c*u*x+a*m*g,this._w=c*u*g+a*m*x;break;default:ke("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],l=t[5],h=t[9],c=t[2],u=t[6],g=t[10],a=i+l+g;if(a>0){let m=.5/Math.sqrt(a+1);this._w=.25/m,this._x=(u-h)*m,this._y=(r-c)*m,this._z=(o-s)*m}else if(i>l&&i>g){let m=2*Math.sqrt(1+i-l-g);this._w=(u-h)/m,this._x=.25*m,this._y=(s+o)/m,this._z=(r+c)/m}else if(l>g){let m=2*Math.sqrt(1+l-i-g);this._w=(r-c)/m,this._x=(s+o)/m,this._y=.25*m,this._z=(h+u)/m}else{let m=2*Math.sqrt(1+g-i-l);this._w=(o-s)/m,this._x=(r+c)/m,this._y=(h+u)/m,this._z=.25*m}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<1e-8?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(tt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,l=t._x,h=t._y,c=t._z,u=t._w;return this._x=i*u+o*l+s*c-r*h,this._y=s*u+o*h+r*l-i*c,this._z=r*u+o*c+i*h-s*l,this._w=o*u-i*l-s*h-r*c,this._onChangeCallback(),this}slerp(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,l=this.dot(e);l<0&&(i=-i,s=-s,r=-r,o=-o,l=-l);let h=1-t;if(l<.9995){let c=Math.acos(l),u=Math.sin(c);h=Math.sin(h*c)/u,t=Math.sin(t*c)/u,this._x=this._x*h+i*t,this._y=this._y*h+s*t,this._z=this._z*h+r*t,this._w=this._w*h+o*t,this._onChangeCallback()}else this._x=this._x*h+i*t,this._y=this._y*h+s*t,this._z=this._z*h+r*t,this._w=this._w*h+o*t,this.normalize();return this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),r=Math.sqrt(i);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},V=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,i=0){this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(zd.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(zd.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,l=e.z,h=e.w,c=2*(o*s-l*i),u=2*(l*t-r*s),g=2*(r*i-o*t);return this.x=t+h*c+o*g-l*u,this.y=i+h*u+l*c-r*g,this.z=s+h*g+r*u-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=tt(this.x,e.x,t.x),this.y=tt(this.y,e.y,t.y),this.z=tt(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=tt(this.x,e,t),this.y=tt(this.y,e,t),this.z=tt(this.z,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(tt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,l=t.y,h=t.z;return this.x=s*h-r*l,this.y=r*o-i*h,this.z=i*l-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return Sc.copy(this).projectOnVector(e),this.sub(Sc)}reflect(e){return this.sub(Sc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(tt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,i=Math.sqrt(1-t*t);return this.x=i*Math.cos(e),this.y=t,this.z=i*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Sc=new V,zd=new wn,Ye=class{static{this.prototype.isMatrix3=!0}constructor(e,t,i,s,r,o,l,h,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,l,h,c)}set(e,t,i,s,r,o,l,h,c){let u=this.elements;return u[0]=e,u[1]=s,u[2]=l,u[3]=t,u[4]=r,u[5]=h,u[6]=i,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],l=i[3],h=i[6],c=i[1],u=i[4],g=i[7],a=i[2],m=i[5],x=i[8],S=s[0],f=s[3],p=s[6],M=s[1],L=s[4],E=s[7],P=s[2],C=s[5],_=s[8];return r[0]=o*S+l*M+h*P,r[3]=o*f+l*L+h*C,r[6]=o*p+l*E+h*_,r[1]=c*S+u*M+g*P,r[4]=c*f+u*L+g*C,r[7]=c*p+u*E+g*_,r[2]=a*S+m*M+x*P,r[5]=a*f+m*L+x*C,r[8]=a*p+m*E+x*_,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],u=e[8];return t*o*u-t*l*c-i*r*u+i*l*h+s*r*c-s*o*h}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],u=e[8],g=u*o-l*c,a=l*h-u*r,m=c*r-o*h,x=t*g+i*a+s*m;if(x===0)return this.set(0,0,0,0,0,0,0,0,0);let S=1/x;return e[0]=g*S,e[1]=(s*c-u*i)*S,e[2]=(l*i-s*o)*S,e[3]=a*S,e[4]=(u*t-s*h)*S,e[5]=(s*r-l*t)*S,e[6]=m*S,e[7]=(i*h-c*t)*S,e[8]=(o*t-i*r)*S,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,l){let h=Math.cos(r),c=Math.sin(r);return this.set(i*h,i*c,-i*(h*o+c*l)+o+e,-s*c,s*h,-s*(-c*o+h*l)+l+t,0,0,1),this}scale(e,t){return vr("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(Mc.makeScale(e,t)),this}rotate(e){return vr("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(Mc.makeRotation(-e)),this}translate(e,t){return vr("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(Mc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},Mc=new Ye,Vd=new Ye().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Gd=new Ye().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function zg(){let n={enabled:!0,workingColorSpace:wr,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===dt&&(s.r=yi(s.r),s.g=yi(s.g),s.b=yi(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===dt&&(s.r=ks(s.r),s.g=ks(s.g),s.b=ks(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===Ei?Ar:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[o].fromXYZ).multiply(this.spaces[r].toXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],i=[.3127,.329];return n.define({[wr]:{primaries:e,whitePoint:i,transfer:Ar,toXYZ:Vd,fromXYZ:Gd,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:an},outputColorSpaceConfig:{drawingBufferColorSpace:an}},[an]:{primaries:e,whitePoint:i,transfer:dt,toXYZ:Vd,fromXYZ:Gd,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:an}}}),n}var st=zg();function yi(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function ks(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Es,ua=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let i;if(e instanceof HTMLCanvasElement)i=e;else{Es===void 0&&(Es=Er("canvas")),Es.width=e.width,Es.height=e.height;let s=Es.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),i=Es}return i.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Er("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=yi(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(yi(t[i]/255)*255):t[i]=yi(t[i]);return{data:t,width:e.width,height:e.height}}else return ke("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},Vg=0,Ws=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:Vg++}),this.uuid=er(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width||0,t.height||0,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,l=s.length;o<l;o++)s[o].isDataTexture?r.push(wc(s[o].image)):r.push(wc(s[o]))}else r=wc(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function wc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?ua.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(ke("Texture: Unable to serialize Texture."),{})}var Gg=0,Ac=new V,pn=class n extends Xn{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=ti,s=ti,r=hn,o=wi,l=Zn,h=gn,c=n.DEFAULT_ANISOTROPY,u=Ei){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Gg++}),this.uuid=er(),this.name="",this.source=new Ws(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=l,this.internalFormat=null,this.type=h,this.offset=new $e(0,0),this.repeat=new $e(1,1),this.center=new $e(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Ye,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Ac).x}get height(){return this.source.getSize(Ac).y}get depth(){return this.source.getSize(Ac).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let i=e[t];if(i===void 0){ke(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){ke(`Texture.setValues(): property '${t}' does not exist.`);continue}s&&i&&s.isVector2&&i.isVector2||s&&i&&s.isVector3&&i.isVector3||s&&i&&s.isMatrix3&&i.isMatrix3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==hh)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case la:e.x=e.x-Math.floor(e.x);break;case ti:e.x=e.x<0?0:1;break;case ca:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case la:e.y=e.y-Math.floor(e.y);break;case ti:e.y=e.y<0?0:1;break;case ca:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};pn.DEFAULT_IMAGE=null;pn.DEFAULT_MAPPING=hh;pn.DEFAULT_ANISOTROPY=1;var wt=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,i=0,s=1){this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,h=e.elements,c=h[0],u=h[4],g=h[8],a=h[1],m=h[5],x=h[9],S=h[2],f=h[6],p=h[10];if(Math.abs(u-a)<.01&&Math.abs(g-S)<.01&&Math.abs(x-f)<.01){if(Math.abs(u+a)<.1&&Math.abs(g+S)<.1&&Math.abs(x+f)<.1&&Math.abs(c+m+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let L=(c+1)/2,E=(m+1)/2,P=(p+1)/2,C=(u+a)/4,_=(g+S)/4,w=(x+f)/4;return L>E&&L>P?L<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(L),s=C/i,r=_/i):E>P?E<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(E),i=C/s,r=w/s):P<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(P),i=_/r,s=w/r),this.set(i,s,r,t),this}let M=Math.sqrt((f-x)*(f-x)+(g-S)*(g-S)+(a-u)*(a-u));return Math.abs(M)<.001&&(M=1),this.x=(f-x)/M,this.y=(g-S)/M,this.z=(a-u)/M,this.w=Math.acos((c+m+p-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=tt(this.x,e.x,t.x),this.y=tt(this.y,e.y,t.y),this.z=tt(this.z,e.z,t.z),this.w=tt(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=tt(this.x,e,t),this.y=tt(this.y,e,t),this.z=tt(this.z,e,t),this.w=tt(this.w,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(tt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},da=class extends Xn{constructor(e=1,t=1,i={}){super(),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:hn,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},i),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=i.depth,this.scissor=new wt(0,0,e,t),this.scissorTest=!1,this.viewport=new wt(0,0,e,t),this.textures=[];let s=i.count;for(let r=0;r<s;r++)this.textures[r]=new pn({width:e,height:t,depth:i.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(i),this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveColorBuffer=i.resolveColorBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.storeMultisampledColorBuffer=i.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=i.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=i.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=i.depthTexture,this.samples=i.samples,this.multiview=i.multiview,this.useArrayDepthTexture=i.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:hn,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let i=0;i<this.textures.length;i++)this.textures[i].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,i=1){if(this.width!==e||this.height!==t||this.depth!==i){this.width=e,this.height=t,this.depth=i;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=i,this.textures[s].isData3DTexture!==!0&&(this.textures[s].isArrayTexture=this.textures[s].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,i=e.textures.length;t<i;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let s=Object.assign({},e.textures[t].image);this.textures[t].source=new Ws(s)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},An=class extends da{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Tr=class extends pn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Wt,this.minFilter=Wt,this.wrapR=ti,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var fa=class extends pn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Wt,this.minFilter=Wt,this.wrapR=ti,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var Mt=class n{static{this.prototype.isMatrix4=!0}constructor(e,t,i,s,r,o,l,h,c,u,g,a,m,x,S,f){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,l,h,c,u,g,a,m,x,S,f)}set(e,t,i,s,r,o,l,h,c,u,g,a,m,x,S,f){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=s,p[1]=r,p[5]=o,p[9]=l,p[13]=h,p[2]=c,p[6]=u,p[10]=g,p[14]=a,p[3]=m,p[7]=x,p[11]=S,p[15]=f,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),i.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this)}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,i=e.elements,s=1/Ts.setFromMatrixColumn(e,0).length(),r=1/Ts.setFromMatrixColumn(e,1).length(),o=1/Ts.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),l=Math.sin(i),h=Math.cos(s),c=Math.sin(s),u=Math.cos(r),g=Math.sin(r);if(e.order==="XYZ"){let a=o*u,m=o*g,x=l*u,S=l*g;t[0]=h*u,t[4]=-h*g,t[8]=c,t[1]=m+x*c,t[5]=a-S*c,t[9]=-l*h,t[2]=S-a*c,t[6]=x+m*c,t[10]=o*h}else if(e.order==="YXZ"){let a=h*u,m=h*g,x=c*u,S=c*g;t[0]=a+S*l,t[4]=x*l-m,t[8]=o*c,t[1]=o*g,t[5]=o*u,t[9]=-l,t[2]=m*l-x,t[6]=S+a*l,t[10]=o*h}else if(e.order==="ZXY"){let a=h*u,m=h*g,x=c*u,S=c*g;t[0]=a-S*l,t[4]=-o*g,t[8]=x+m*l,t[1]=m+x*l,t[5]=o*u,t[9]=S-a*l,t[2]=-o*c,t[6]=l,t[10]=o*h}else if(e.order==="ZYX"){let a=o*u,m=o*g,x=l*u,S=l*g;t[0]=h*u,t[4]=x*c-m,t[8]=a*c+S,t[1]=h*g,t[5]=S*c+a,t[9]=m*c-x,t[2]=-c,t[6]=l*h,t[10]=o*h}else if(e.order==="YZX"){let a=o*h,m=o*c,x=l*h,S=l*c;t[0]=h*u,t[4]=S-a*g,t[8]=x*g+m,t[1]=g,t[5]=o*u,t[9]=-l*u,t[2]=-c*u,t[6]=m*g+x,t[10]=a-S*g}else if(e.order==="XZY"){let a=o*h,m=o*c,x=l*h,S=l*c;t[0]=h*u,t[4]=-g,t[8]=c*u,t[1]=a*g+S,t[5]=o*u,t[9]=m*g-x,t[2]=x*g-m,t[6]=l*u,t[10]=S*g+a}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(Hg,e,Wg)}lookAt(e,t,i){let s=this.elements;return bn.subVectors(e,t),bn.lengthSq()===0&&(bn.z=1),bn.normalize(),Di.crossVectors(i,bn),Di.lengthSq()===0&&(Math.abs(i.z)===1?bn.x+=1e-4:bn.z+=1e-4,bn.normalize(),Di.crossVectors(i,bn)),Di.normalize(),Io.crossVectors(bn,Di),s[0]=Di.x,s[4]=Io.x,s[8]=bn.x,s[1]=Di.y,s[5]=Io.y,s[9]=bn.y,s[2]=Di.z,s[6]=Io.z,s[10]=bn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],l=i[4],h=i[8],c=i[12],u=i[1],g=i[5],a=i[9],m=i[13],x=i[2],S=i[6],f=i[10],p=i[14],M=i[3],L=i[7],E=i[11],P=i[15],C=s[0],_=s[4],w=s[8],X=s[12],O=s[1],B=s[5],Z=s[9],K=s[13],I=s[2],q=s[6],se=s[10],F=s[14],re=s[3],G=s[7],ae=s[11],ne=s[15];return r[0]=o*C+l*O+h*I+c*re,r[4]=o*_+l*B+h*q+c*G,r[8]=o*w+l*Z+h*se+c*ae,r[12]=o*X+l*K+h*F+c*ne,r[1]=u*C+g*O+a*I+m*re,r[5]=u*_+g*B+a*q+m*G,r[9]=u*w+g*Z+a*se+m*ae,r[13]=u*X+g*K+a*F+m*ne,r[2]=x*C+S*O+f*I+p*re,r[6]=x*_+S*B+f*q+p*G,r[10]=x*w+S*Z+f*se+p*ae,r[14]=x*X+S*K+f*F+p*ne,r[3]=M*C+L*O+E*I+P*re,r[7]=M*_+L*B+E*q+P*G,r[11]=M*w+L*Z+E*se+P*ae,r[15]=M*X+L*K+E*F+P*ne,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],l=e[5],h=e[9],c=e[13],u=e[2],g=e[6],a=e[10],m=e[14],x=e[3],S=e[7],f=e[11],p=e[15],M=h*m-c*a,L=l*m-c*g,E=l*a-h*g,P=o*m-c*u,C=o*a-h*u,_=o*g-l*u;return t*(S*M-f*L+p*E)-i*(x*M-f*P+p*C)+s*(x*L-S*P+p*_)-r*(x*E-S*C+f*_)}determinantAffine(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[1],o=e[5],l=e[9],h=e[2],c=e[6],u=e[10];return t*(o*u-l*c)-i*(r*u-l*h)+s*(r*c-o*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],u=e[8],g=e[9],a=e[10],m=e[11],x=e[12],S=e[13],f=e[14],p=e[15],M=t*l-i*o,L=t*h-s*o,E=t*c-r*o,P=i*h-s*l,C=i*c-r*l,_=s*c-r*h,w=u*S-g*x,X=u*f-a*x,O=u*p-m*x,B=g*f-a*S,Z=g*p-m*S,K=a*p-m*f,I=M*K-L*Z+E*B+P*O-C*X+_*w;if(I===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let q=1/I;return e[0]=(l*K-h*Z+c*B)*q,e[1]=(s*Z-i*K-r*B)*q,e[2]=(S*_-f*C+p*P)*q,e[3]=(a*C-g*_-m*P)*q,e[4]=(h*O-o*K-c*X)*q,e[5]=(t*K-s*O+r*X)*q,e[6]=(f*E-x*_-p*L)*q,e[7]=(u*_-a*E+m*L)*q,e[8]=(o*Z-l*O+c*w)*q,e[9]=(i*O-t*Z-r*w)*q,e[10]=(x*C-S*E+p*M)*q,e[11]=(g*E-u*C-m*M)*q,e[12]=(l*X-o*B-h*w)*q,e[13]=(t*B-i*X+s*w)*q,e[14]=(S*L-x*P-f*M)*q,e[15]=(u*P-g*L+a*M)*q,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,l=e.y,h=e.z,c=r*o,u=r*l;return this.set(c*o+i,c*l-s*h,c*h+s*l,0,c*l+s*h,u*l+i,u*h-s*o,0,c*h-s*l,u*h+s*o,r*h*h+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,l=t._z,h=t._w,c=r+r,u=o+o,g=l+l,a=r*c,m=r*u,x=r*g,S=o*u,f=o*g,p=l*g,M=h*c,L=h*u,E=h*g,P=i.x,C=i.y,_=i.z;return s[0]=(1-(S+p))*P,s[1]=(m+E)*P,s[2]=(x-L)*P,s[3]=0,s[4]=(m-E)*C,s[5]=(1-(a+p))*C,s[6]=(f+M)*C,s[7]=0,s[8]=(x+L)*_,s[9]=(f-M)*_,s[10]=(1-(a+S))*_,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements;e.x=s[12],e.y=s[13],e.z=s[14];let r=this.determinantAffine();if(r===0)return i.set(1,1,1),t.identity(),this;let o=Ts.set(s[0],s[1],s[2]).length(),l=Ts.set(s[4],s[5],s[6]).length(),h=Ts.set(s[8],s[9],s[10]).length();r<0&&(o=-o),Gn.copy(this);let c=1/o,u=1/l,g=1/h;return Gn.elements[0]*=c,Gn.elements[1]*=c,Gn.elements[2]*=c,Gn.elements[4]*=u,Gn.elements[5]*=u,Gn.elements[6]*=u,Gn.elements[8]*=g,Gn.elements[9]*=g,Gn.elements[10]*=g,t.setFromRotationMatrix(Gn),i.x=o,i.y=l,i.z=h,this}makePerspective(e,t,i,s,r,o,l=In,h=!1){let c=this.elements,u=2*r/(t-e),g=2*r/(i-s),a=(t+e)/(t-e),m=(i+s)/(i-s),x,S;if(h)x=r/(o-r),S=o*r/(o-r);else if(l===In)x=-(o+r)/(o-r),S=-2*o*r/(o-r);else if(l===Vs)x=-o/(o-r),S=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+l);return c[0]=u,c[4]=0,c[8]=a,c[12]=0,c[1]=0,c[5]=g,c[9]=m,c[13]=0,c[2]=0,c[6]=0,c[10]=x,c[14]=S,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,i,s,r,o,l=In,h=!1){let c=this.elements,u=2/(t-e),g=2/(i-s),a=-(t+e)/(t-e),m=-(i+s)/(i-s),x,S;if(h)x=1/(o-r),S=o/(o-r);else if(l===In)x=-2/(o-r),S=-(o+r)/(o-r);else if(l===Vs)x=-1/(o-r),S=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+l);return c[0]=u,c[4]=0,c[8]=0,c[12]=a,c[1]=0,c[5]=g,c[9]=0,c[13]=m,c[2]=0,c[6]=0,c[10]=x,c[14]=S,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Ts=new V,Gn=new Mt,Hg=new V(0,0,0),Wg=new V(1,1,1),Di=new V,Io=new V,bn=new V,Hd=new Mt,Wd=new wn,bi=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],l=s[8],h=s[1],c=s[5],u=s[9],g=s[2],a=s[6],m=s[10];switch(t){case"XYZ":this._y=Math.asin(tt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-u,m),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(a,c),this._z=0);break;case"YXZ":this._x=Math.asin(-tt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(l,m),this._z=Math.atan2(h,c)):(this._y=Math.atan2(-g,r),this._z=0);break;case"ZXY":this._x=Math.asin(tt(a,-1,1)),Math.abs(a)<.9999999?(this._y=Math.atan2(-g,m),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(h,r));break;case"ZYX":this._y=Math.asin(-tt(g,-1,1)),Math.abs(g)<.9999999?(this._x=Math.atan2(a,m),this._z=Math.atan2(h,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(tt(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-g,r)):(this._x=0,this._y=Math.atan2(l,m));break;case"XZY":this._z=Math.asin(-tt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(a,c),this._y=Math.atan2(l,r)):(this._x=Math.atan2(-u,m),this._y=0);break;default:ke("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Hd.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Hd,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Wd.setFromEuler(this),this.setFromQuaternion(Wd,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};bi.DEFAULT_ORDER="XYZ";var Rr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},Xg=0,Xd=new V,Rs=new wn,pi=new Mt,Lo=new V,mr=new V,$g=new V,qg=new wn,$d=new V(1,0,0),qd=new V(0,1,0),Yd=new V(0,0,1),Zd={type:"added"},Yg={type:"removed"},Cs={type:"childadded",child:null},Ec={type:"childremoved",child:null},Dt=class n extends Xn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Xg++}),this.uuid=er(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new V,t=new bi,i=new wn,s=new V(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Mt},normalMatrix:{value:new Ye}}),this.matrix=new Mt,this.matrixWorld=new Mt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Rr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Rs.setFromAxisAngle(e,t),this.quaternion.multiply(Rs),this}rotateOnWorldAxis(e,t){return Rs.setFromAxisAngle(e,t),this.quaternion.premultiply(Rs),this}rotateX(e){return this.rotateOnAxis($d,e)}rotateY(e){return this.rotateOnAxis(qd,e)}rotateZ(e){return this.rotateOnAxis(Yd,e)}translateOnAxis(e,t){return Xd.copy(e).applyQuaternion(this.quaternion),this.position.add(Xd.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis($d,e)}translateY(e){return this.translateOnAxis(qd,e)}translateZ(e){return this.translateOnAxis(Yd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(pi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Lo.copy(e):Lo.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),mr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?pi.lookAt(mr,Lo,this.up):pi.lookAt(Lo,mr,this.up),this.quaternion.setFromRotationMatrix(pi),s&&(pi.extractRotation(s.matrixWorld),Rs.setFromRotationMatrix(pi),this.quaternion.premultiply(Rs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(Xe("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(Zd),Cs.child=e,this.dispatchEvent(Cs),Cs.child=null):Xe("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Yg),Ec.child=e,this.dispatchEvent(Ec),Ec.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),pi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),pi.multiply(e.parent.matrixWorld)),e.applyMatrix4(pi),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(Zd),Cs.child=e,this.dispatchEvent(Cs),Cs.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(mr,e,$g),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(mr,qg,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,i=e.y,s=e.z,r=this.matrix.elements;r[12]+=t-r[0]*t-r[4]*i-r[8]*s,r[13]+=i-r[1]*t-r[5]*i-r[9]*s,r[14]+=s-r[2]*t-r[6]*i-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].updateMatrixWorld(e)}updateWorldMatrix(e,t,i=!1){let s=this.parent;if(e===!0&&s!==null&&s.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||i)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,i=!0),t===!0){let r=this.children;for(let o=0,l=r.length;o<l;o++)r[o].updateWorldMatrix(!1,!0,i)}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(l=>({...l,boundingBox:l.boundingBox?l.boundingBox.toJSON():void 0,boundingSphere:l.boundingSphere?l.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(l=>({...l})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(e),s.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(l,h){return l[h.uuid]===void 0&&(l[h.uuid]=h.toJSON(e)),h.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let l=this.geometry.parameters;if(l!==void 0&&l.shapes!==void 0){let h=l.shapes;if(Array.isArray(h))for(let c=0,u=h.length;c<u;c++){let g=h[c];r(e.shapes,g)}else r(e.shapes,h)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let l=[];for(let h=0,c=this.material.length;h<c;h++)l.push(r(e.materials,this.material[h]));s.material=l}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let l=0;l<this.children.length;l++)s.children.push(this.children[l].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let l=0;l<this.animations.length;l++){let h=this.animations[l];s.animations.push(r(e.animations,h))}}if(t){let l=o(e.geometries),h=o(e.materials),c=o(e.textures),u=o(e.images),g=o(e.shapes),a=o(e.skeletons),m=o(e.animations),x=o(e.nodes);l.length>0&&(i.geometries=l),h.length>0&&(i.materials=h),c.length>0&&(i.textures=c),u.length>0&&(i.images=u),g.length>0&&(i.shapes=g),a.length>0&&(i.skeletons=a),m.length>0&&(i.animations=m),x.length>0&&(i.nodes=x)}return i.object=s,i;function o(l){let h=[];for(let c in l){let u=l[c];delete u.metadata,h.push(u)}return h}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};Dt.DEFAULT_UP=new V(0,1,0);Dt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Dt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var as=class extends Dt{constructor(){super(),this.isGroup=!0,this.type="Group"}},Zg={type:"move"},Xs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new as,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new as,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new V,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new V),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new as,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new V,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new V,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,l=this._targetRay,h=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let S of e.hand.values()){let f=t.getJointPose(S,i),p=this._getHandJoint(c,S);f!==null&&(p.matrix.fromArray(f.transform.matrix),p.matrix.decompose(p.position,p.quaternion,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=f.radius),p.visible=f!==null}let u=c.joints["index-finger-tip"],g=c.joints["thumb-tip"],a=u.position.distanceTo(g.position),m=.02,x=.005;c.inputState.pinching&&a>m+x?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&a<=m-x&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else h!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(h.matrix.fromArray(r.transform.matrix),h.matrix.decompose(h.position,h.quaternion,h.scale),h.matrixWorldNeedsUpdate=!0,r.linearVelocity?(h.hasLinearVelocity=!0,h.linearVelocity.copy(r.linearVelocity)):h.hasLinearVelocity=!1,r.angularVelocity?(h.hasAngularVelocity=!0,h.angularVelocity.copy(r.angularVelocity)):h.hasAngularVelocity=!1,h.eventsEnabled&&h.dispatchEvent({type:"gripUpdated",data:e,target:this})));l!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(l.matrix.fromArray(s.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,s.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(s.linearVelocity)):l.hasLinearVelocity=!1,s.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(s.angularVelocity)):l.hasAngularVelocity=!1,this.dispatchEvent(Zg)))}return l!==null&&(l.visible=s!==null),h!==null&&(h.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new as;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},jf={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Ni={h:0,s:0,l:0},Do={h:0,s:0,l:0};function Tc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var nt=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=an){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,st.colorSpaceToWorking(this,t),this}setRGB(e,t,i,s=st.workingColorSpace){return this.r=e,this.g=t,this.b=i,st.colorSpaceToWorking(this,s),this}setHSL(e,t,i,s=st.workingColorSpace){if(e=Mh(e,1),t=tt(t,0,1),i=tt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Tc(o,r,e+1/3),this.g=Tc(o,r,e),this.b=Tc(o,r,e-1/3)}return st.colorSpaceToWorking(this,s),this}setStyle(e,t=an){function i(r){r!==void 0&&parseFloat(r)<1&&ke("Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],l=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,t);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:ke("Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);ke("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=an){let i=jf[e.toLowerCase()];return i!==void 0?this.setHex(i,t):ke("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=yi(e.r),this.g=yi(e.g),this.b=yi(e.b),this}copyLinearToSRGB(e){return this.r=ks(e.r),this.g=ks(e.g),this.b=ks(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=an){return st.workingToColorSpace(Kt.copy(this),e),Math.round(tt(Kt.r*255,0,255))*65536+Math.round(tt(Kt.g*255,0,255))*256+Math.round(tt(Kt.b*255,0,255))}getHexString(e=an){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=st.workingColorSpace){st.workingToColorSpace(Kt.copy(this),t);let i=Kt.r,s=Kt.g,r=Kt.b,o=Math.max(i,s,r),l=Math.min(i,s,r),h,c,u=(l+o)/2;if(l===o)h=0,c=0;else{let g=o-l;switch(c=u<=.5?g/(o+l):g/(2-o-l),o){case i:h=(s-r)/g+(s<r?6:0);break;case s:h=(r-i)/g+2;break;case r:h=(i-s)/g+4;break}h/=6}return e.h=h,e.s=c,e.l=u,e}getRGB(e,t=st.workingColorSpace){return st.workingToColorSpace(Kt.copy(this),t),e.r=Kt.r,e.g=Kt.g,e.b=Kt.b,e}getStyle(e=an){st.workingToColorSpace(Kt.copy(this),e);let t=Kt.r,i=Kt.g,s=Kt.b;return e!==an?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Ni),this.setHSL(Ni.h+e,Ni.s+t,Ni.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Ni),e.getHSL(Do);let i=Sr(Ni.h,Do.h,t),s=Sr(Ni.s,Do.s,t),r=Sr(Ni.l,Do.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Kt=new nt;nt.NAMES=jf;var Cr=class extends Dt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new bi,this.environmentIntensity=1,this.environmentRotation=new bi,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background!==null?e.background.clone():null,this.environment=e.environment!==null?e.environment.clone():null,this.fog=e.fog!==null?e.fog.clone():null,this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial!==null?e.overrideMaterial.clone():null,this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},Hn=new V,mi=new V,Rc=new V,gi=new V,Ps=new V,Is=new V,Jd=new V,Cc=new V,Pc=new V,Ic=new V,Lc=new wt,Dc=new wt,Nc=new wt,Bi=class n{constructor(e=new V,t=new V,i=new V){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),Hn.subVectors(e,t),s.cross(Hn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){Hn.subVectors(s,t),mi.subVectors(i,t),Rc.subVectors(e,t);let o=Hn.dot(Hn),l=Hn.dot(mi),h=Hn.dot(Rc),c=mi.dot(mi),u=mi.dot(Rc),g=o*c-l*l;if(g===0)return r.set(0,0,0),null;let a=1/g,m=(c*h-l*u)*a,x=(o*u-l*h)*a;return r.set(1-m-x,x,m)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,gi)===null?!1:gi.x>=0&&gi.y>=0&&gi.x+gi.y<=1}static getInterpolation(e,t,i,s,r,o,l,h){return this.getBarycoord(e,t,i,s,gi)===null?(h.x=0,h.y=0,"z"in h&&(h.z=0),"w"in h&&(h.w=0),null):(h.setScalar(0),h.addScaledVector(r,gi.x),h.addScaledVector(o,gi.y),h.addScaledVector(l,gi.z),h)}static getInterpolatedAttribute(e,t,i,s,r,o){return Lc.setScalar(0),Dc.setScalar(0),Nc.setScalar(0),Lc.fromBufferAttribute(e,t),Dc.fromBufferAttribute(e,i),Nc.fromBufferAttribute(e,s),o.setScalar(0),o.addScaledVector(Lc,r.x),o.addScaledVector(Dc,r.y),o.addScaledVector(Nc,r.z),o}static isFrontFacing(e,t,i,s){return Hn.subVectors(i,t),mi.subVectors(e,t),Hn.cross(mi).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Hn.subVectors(this.c,this.b),mi.subVectors(this.a,this.b),Hn.cross(mi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,l;Ps.subVectors(s,i),Is.subVectors(r,i),Cc.subVectors(e,i);let h=Ps.dot(Cc),c=Is.dot(Cc);if(h<=0&&c<=0)return t.copy(i);Pc.subVectors(e,s);let u=Ps.dot(Pc),g=Is.dot(Pc);if(u>=0&&g<=u)return t.copy(s);let a=h*g-u*c;if(a<=0&&h>=0&&u<=0&&h-u>0)return o=h/(h-u),t.copy(i).addScaledVector(Ps,o);Ic.subVectors(e,r);let m=Ps.dot(Ic),x=Is.dot(Ic);if(x>=0&&m<=x)return t.copy(r);let S=m*c-h*x;if(S<=0&&c>=0&&x<=0)return l=c/(c-x),t.copy(i).addScaledVector(Is,l);let f=u*x-m*g;if(f<=0&&g-u>=0&&m-x>=0)return Jd.subVectors(r,s),l=(g-u)/(g-u+(m-x)),t.copy(s).addScaledVector(Jd,l);let p=1/(f+S+a);return o=S*p,l=a*p,t.copy(i).addScaledVector(Ps,o).addScaledVector(Is,l)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},ki=class{constructor(e=new V(1/0,1/0,1/0),t=new V(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(Wn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(Wn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=Wn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let o=0,l=r.count;o<l;o++)e.isMesh===!0?e.getVertexPosition(o,Wn):Wn.fromBufferAttribute(r,o),Wn.applyMatrix4(e.matrixWorld),this.expandByPoint(Wn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),No.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),No.copy(i.boundingBox)),No.applyMatrix4(e.matrixWorld),this.union(No)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,Wn),Wn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(gr),Uo.subVectors(this.max,gr),Ls.subVectors(e.a,gr),Ds.subVectors(e.b,gr),Ns.subVectors(e.c,gr),Ui.subVectors(Ds,Ls),Oi.subVectors(Ns,Ds),is.subVectors(Ls,Ns);let t=[0,-Ui.z,Ui.y,0,-Oi.z,Oi.y,0,-is.z,is.y,Ui.z,0,-Ui.x,Oi.z,0,-Oi.x,is.z,0,-is.x,-Ui.y,Ui.x,0,-Oi.y,Oi.x,0,-is.y,is.x,0];return!Uc(t,Ls,Ds,Ns,Uo)||(t=[1,0,0,0,1,0,0,0,1],!Uc(t,Ls,Ds,Ns,Uo))?!1:(Oo.crossVectors(Ui,Oi),t=[Oo.x,Oo.y,Oo.z],Uc(t,Ls,Ds,Ns,Uo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Wn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Wn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(_i[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),_i[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),_i[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),_i[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),_i[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),_i[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),_i[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),_i[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(_i),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},_i=[new V,new V,new V,new V,new V,new V,new V,new V],Wn=new V,No=new ki,Ls=new V,Ds=new V,Ns=new V,Ui=new V,Oi=new V,is=new V,gr=new V,Uo=new V,Oo=new V,ss=new V;function Uc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){ss.fromArray(n,r);let l=s.x*Math.abs(ss.x)+s.y*Math.abs(ss.y)+s.z*Math.abs(ss.z),h=e.dot(ss),c=t.dot(ss),u=i.dot(ss);if(Math.max(-Math.max(h,c,u),Math.min(h,c,u))>l)return!1}return!0}var Lt=new V,Fo=new $e,Jg=0,cn=class extends Xn{constructor(e,t,i=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:Jg++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Xf,this.updateRanges=[],this.gpuType=qn,this.version=0,this._normalizationScale=e!==void 0?Ah(e):void 0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Fo.fromBufferAttribute(this,t),Fo.applyMatrix3(e),this.setXY(t,Fo.x,Fo.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.applyMatrix3(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.applyMatrix4(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.applyNormalMatrix(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.transformDirection(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=this._denormalize(i)),i}setComponent(e,t,i){return this.normalized&&(i=this._normalize(i)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),s=this._normalize(s)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),s=this._normalize(s),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(e){let t=this._normalizationScale;return t!==void 0?Math.max(e/t,-1):Jf(e,this.array)}_normalize(e){let t=this._normalizationScale;return t!==void 0?Math.round(e*t):Kf(e,this.array)}};var Pr=class extends cn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Ir=class extends cn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var fn=class extends cn{constructor(e,t,i){super(new Float32Array(e),t,i)}},Kg=new ki,_r=new V,Oc=new V,ls=class{constructor(e=new V,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):Kg.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;_r.subVectors(e,this.center);let t=_r.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(_r,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Oc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(_r.copy(e.center).add(Oc)),this.expandByPoint(_r.copy(e.center).sub(Oc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},jg=0,Pn=new Mt,Fc=new Dt,Us=new V,Sn=new ki,xr=new ki,Ht=new V,mn=class n extends Xn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:jg++}),this.uuid=er(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Mg(e)?Ir:Pr)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new Ye().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return Pn.makeRotationFromQuaternion(e),this.applyMatrix4(Pn),this}rotateX(e){return Pn.makeRotationX(e),this.applyMatrix4(Pn),this}rotateY(e){return Pn.makeRotationY(e),this.applyMatrix4(Pn),this}rotateZ(e){return Pn.makeRotationZ(e),this.applyMatrix4(Pn),this}translate(e,t,i){return Pn.makeTranslation(e,t,i),this.applyMatrix4(Pn),this}scale(e,t,i){return Pn.makeScale(e,t,i),this.applyMatrix4(Pn),this}lookAt(e){return Fc.lookAt(e),Fc.updateMatrix(),this.applyMatrix4(Fc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Us).negate(),this.translate(Us.x,Us.y,Us.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let i=[];for(let s=0,r=e.length;s<r;s++){let o=e[s];i.push(o.x,o.y,o.z||0)}this.setAttribute("position",new fn(i,3))}else{let i=Math.min(e.length,t.count);for(let s=0;s<i;s++){let r=e[s];t.setXYZ(s,r.x,r.y,r.z||0)}e.length>t.count&&ke("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ki);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){Xe("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new V(-1/0,-1/0,-1/0),new V(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];Sn.setFromBufferAttribute(r),this.morphTargetsRelative?(Ht.addVectors(this.boundingBox.min,Sn.min),this.boundingBox.expandByPoint(Ht),Ht.addVectors(this.boundingBox.max,Sn.max),this.boundingBox.expandByPoint(Ht)):(this.boundingBox.expandByPoint(Sn.min),this.boundingBox.expandByPoint(Sn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&Xe('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new ls);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){Xe("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new V,1/0);return}if(e){let i=this.boundingSphere.center;if(Sn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let l=t[r];xr.setFromBufferAttribute(l),this.morphTargetsRelative?(Ht.addVectors(Sn.min,xr.min),Sn.expandByPoint(Ht),Ht.addVectors(Sn.max,xr.max),Sn.expandByPoint(Ht)):(Sn.expandByPoint(xr.min),Sn.expandByPoint(xr.max))}Sn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)Ht.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(Ht));if(t)for(let r=0,o=t.length;r<o;r++){let l=t[r],h=this.morphTargetsRelative;for(let c=0,u=l.count;c<u;c++)Ht.fromBufferAttribute(l,c),h&&(Us.fromBufferAttribute(e,c),Ht.add(Us)),s=Math.max(s,i.distanceToSquared(Ht))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&Xe('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){Xe("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=t.position,s=t.normal,r=t.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==i.count)&&(o=new cn(new Float32Array(4*i.count),4),this.setAttribute("tangent",o));let l=[],h=[],c=new Uint8Array(i.count);for(let X=0;X<i.count;X++)l[X]=new V,h[X]=new V;let u=new V,g=new V,a=new V,m=new $e,x=new $e,S=new $e,f=new V,p=new V;function M(X,O,B){c[X]=c[O]=c[B]=1,u.fromBufferAttribute(i,X),g.fromBufferAttribute(i,O),a.fromBufferAttribute(i,B),m.fromBufferAttribute(r,X),x.fromBufferAttribute(r,O),S.fromBufferAttribute(r,B),g.sub(u),a.sub(u),x.sub(m),S.sub(m);let Z=1/(x.x*S.y-S.x*x.y);isFinite(Z)&&(f.copy(g).multiplyScalar(S.y).addScaledVector(a,-x.y).multiplyScalar(Z),p.copy(a).multiplyScalar(x.x).addScaledVector(g,-S.x).multiplyScalar(Z),l[X].add(f),l[O].add(f),l[B].add(f),h[X].add(p),h[O].add(p),h[B].add(p))}let L=this.groups;L.length===0&&(L=[{start:0,count:e.count}]);for(let X=0,O=L.length;X<O;++X){let B=L[X],Z=B.start,K=B.count;for(let I=Z,q=Z+K;I<q;I+=3)M(e.getX(I+0),e.getX(I+1),e.getX(I+2))}let E=new V,P=new V,C=new V,_=new V;function w(X){C.fromBufferAttribute(s,X),_.copy(C);let O=l[X];E.copy(O),E.sub(C.multiplyScalar(C.dot(O))).normalize(),P.crossVectors(_,O);let Z=P.dot(h[X])<0?-1:1;o.setXYZW(X,E.x,E.y,E.z,Z)}for(let X=0,O=i.count;X<O;++X)c[X]&&w(X);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0||i.count!==t.count)i=new cn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let a=0,m=i.count;a<m;a++)i.setXYZ(a,0,0,0);let s=new V,r=new V,o=new V,l=new V,h=new V,c=new V,u=new V,g=new V;if(e)for(let a=0,m=e.count;a<m;a+=3){let x=e.getX(a+0),S=e.getX(a+1),f=e.getX(a+2);s.fromBufferAttribute(t,x),r.fromBufferAttribute(t,S),o.fromBufferAttribute(t,f),u.subVectors(o,r),g.subVectors(s,r),u.cross(g),l.fromBufferAttribute(i,x),h.fromBufferAttribute(i,S),c.fromBufferAttribute(i,f),l.add(u),h.add(u),c.add(u),i.setXYZ(x,l.x,l.y,l.z),i.setXYZ(S,h.x,h.y,h.z),i.setXYZ(f,c.x,c.y,c.z)}else for(let a=0,m=t.count;a<m;a+=3)s.fromBufferAttribute(t,a+0),r.fromBufferAttribute(t,a+1),o.fromBufferAttribute(t,a+2),u.subVectors(o,r),g.subVectors(s,r),u.cross(g),i.setXYZ(a+0,u.x,u.y,u.z),i.setXYZ(a+1,u.x,u.y,u.z),i.setXYZ(a+2,u.x,u.y,u.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)Ht.fromBufferAttribute(e,t),Ht.normalize(),e.setXYZ(t,Ht.x,Ht.y,Ht.z)}toNonIndexed(){function e(l,h){let c=l.array,u=l.itemSize,g=l.normalized,a=new c.constructor(h.length*u),m=0,x=0;for(let S=0,f=h.length;S<f;S++){l.isInterleavedBufferAttribute?m=h[S]*l.data.stride+l.offset:m=h[S]*u;for(let p=0;p<u;p++)a[x++]=c[m++]}return new cn(a,u,g)}if(this.index===null)return ke("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let l in s){let h=s[l],c=e(h,i);t.setAttribute(l,c)}let r=this.morphAttributes;for(let l in r){let h=[],c=r[l];for(let u=0,g=c.length;u<g;u++){let a=c[u],m=e(a,i);h.push(m)}t.morphAttributes[l]=h}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let l=0,h=o.length;l<h;l++){let c=o[l];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let h=this.parameters;for(let c in h)h[c]!==void 0&&(e[c]=h[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let h in i){let c=i[h];e.data.attributes[h]=c.toJSON(e.data)}let s={},r=!1;for(let h in this.morphAttributes){let c=this.morphAttributes[h],u=[];for(let g=0,a=c.length;g<a;g++){let m=c[g];u.push(m.toJSON(e.data))}u.length>0&&(s[h]=u,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let l=this.boundingSphere;return l!==null&&(e.data.boundingSphere=l.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone());let s=e.attributes;for(let c in s){let u=s[c];this.setAttribute(c,u.clone(t))}let r=e.morphAttributes;for(let c in r){let u=[],g=r[c];for(let a=0,m=g.length;a<m;a++)u.push(g[a].clone(t));this.morphAttributes[c]=u}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,u=o.length;c<u;c++){let g=o[c];this.addGroup(g.start,g.count,g.materialIndex)}let l=e.boundingBox;l!==null&&(this.boundingBox=l.clone());let h=e.boundingSphere;return h!==null&&(this.boundingSphere=h.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}};var Bc=new V,Qg=new V,e_=new Ye,Mn=class{constructor(e=new V(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Bc.subVectors(i,t).cross(Qg.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,i=!0){let s=e.delta(Bc),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let o=-(e.start.dot(this.normal)+this.constant)/r;return i===!0&&(o<0||o>1)?null:t.copy(e.start).addScaledVector(s,o)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||e_.getNormalMatrix(e),s=this.coplanarPoint(Bc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},t_=0,Si=class extends Xn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:t_++}),this.uuid=er(),this.name="",this.type="Material",this.blending=Ks,this.side=$i,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=eh,this.blendDst=th,this.blendEquation=us,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new nt(0,0,0),this.blendAlpha=0,this.depthFunc=zs,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=kf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ea,this.stencilZFail=ea,this.stencilZPass=ea,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){ke(`Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){ke(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector2&&i&&i.isVector2||s&&s.isEuler&&i&&i.isEuler||s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,i.blending=this.blending,i.side=this.side,i.shadowSide=this.shadowSide,i.vertexColors=this.vertexColors,i.opacity=this.opacity,i.transparent=this.transparent,i.blendSrc=this.blendSrc,i.blendDst=this.blendDst,i.blendEquation=this.blendEquation,i.blendSrcAlpha=this.blendSrcAlpha,i.blendDstAlpha=this.blendDstAlpha,i.blendEquationAlpha=this.blendEquationAlpha,i.blendColor=this.blendColor.getHex(),i.blendAlpha=this.blendAlpha,i.depthFunc=this.depthFunc,i.depthTest=this.depthTest,i.depthWrite=this.depthWrite,i.colorWrite=this.colorWrite,i.clipIntersection=this.clipIntersection,i.clipShadows=this.clipShadows,i.stencilWriteMask=this.stencilWriteMask,i.stencilFunc=this.stencilFunc,i.stencilRef=this.stencilRef,i.stencilFuncMask=this.stencilFuncMask,i.stencilFail=this.stencilFail,i.stencilZFail=this.stencilZFail,i.stencilZPass=this.stencilZPass,i.stencilWrite=this.stencilWrite,i.polygonOffset=this.polygonOffset,i.polygonOffsetFactor=this.polygonOffsetFactor,i.polygonOffsetUnits=this.polygonOffsetUnits,i.dithering=this.dithering,i.alphaTest=this.alphaTest,i.alphaHash=this.alphaHash,i.alphaToCoverage=this.alphaToCoverage,i.premultipliedAlpha=this.premultipliedAlpha,i.forceSinglePass=this.forceSinglePass,i.allowOverride=this.allowOverride,i.visible=this.visible,i.toneMapped=this.toneMapped,i.name=this.name,this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(i.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(i.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(i.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(i.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(i.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(i.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(i.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(i.clippingPlanes=this.clippingPlanes.map(r=>r.toJSON())),this.rotation!==void 0&&(i.rotation=this.rotation),this.depthPacking!==void 0&&(i.depthPacking=this.depthPacking),this.linewidth!==void 0&&(i.linewidth=this.linewidth),this.linecap!==void 0&&(i.linecap=this.linecap),this.linejoin!==void 0&&(i.linejoin=this.linejoin),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.wireframe!==void 0&&(i.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(i.flatShading=this.flatShading),this.fog!==void 0&&(i.fog=this.fog),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let l in r){let h=r[l];delete h.metadata,o.push(h)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new nt().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(i=>new Mn().fromJSON(i))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let i=e.normalScale;Array.isArray(i)===!1&&(i=[i,i]),this.normalScale=new $e().fromArray(i)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new $e().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var xi=new V,kc=new V,Bo=new V,ko=new V,cs=class{constructor(e=new V,t=new V(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,xi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=xi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(xi.copy(this.origin).addScaledVector(this.direction,t),xi.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){kc.copy(e).add(t).multiplyScalar(.5),Bo.copy(t).sub(e).normalize(),ko.copy(this.origin).sub(kc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Bo),l=ko.dot(this.direction),h=-ko.dot(Bo),c=ko.lengthSq(),u=Math.abs(1-o*o),g,a,m,x;if(u>0)if(g=o*h-l,a=o*l-h,x=r*u,g>=0)if(a>=-x)if(a<=x){let S=1/u;g*=S,a*=S,m=g*(g+o*a+2*l)+a*(o*g+a+2*h)+c}else a=r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;else a=-r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;else a<=-x?(g=Math.max(0,-(-o*r+l)),a=g>0?-r:Math.min(Math.max(-r,-h),r),m=-g*g+a*(a+2*h)+c):a<=x?(g=0,a=Math.min(Math.max(-r,-h),r),m=a*(a+2*h)+c):(g=Math.max(0,-(o*r+l)),a=g>0?r:Math.min(Math.max(-r,-h),r),m=-g*g+a*(a+2*h)+c);else a=o>0?-r:r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,g),s&&s.copy(kc).addScaledVector(Bo,a),m}intersectSphere(e,t){if(e.radius<0)return null;xi.subVectors(e.center,this.origin);let i=xi.dot(this.direction),s=xi.dot(xi)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),l=i-o,h=i+o;return h<0?null:l<0?this.at(h,t):this.at(l,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,l,h,c=1/this.direction.x,u=1/this.direction.y,g=1/this.direction.z,a=this.origin;return c>=0?(i=(e.min.x-a.x)*c,s=(e.max.x-a.x)*c):(i=(e.max.x-a.x)*c,s=(e.min.x-a.x)*c),u>=0?(r=(e.min.y-a.y)*u,o=(e.max.y-a.y)*u):(r=(e.max.y-a.y)*u,o=(e.min.y-a.y)*u),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),g>=0?(l=(e.min.z-a.z)*g,h=(e.max.z-a.z)*g):(l=(e.max.z-a.z)*g,h=(e.min.z-a.z)*g),i>h||l>s)||((l>i||i!==i)&&(i=l),(h<s||s!==s)&&(s=h),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,xi)!==null}intersectTriangle(e,t,i,s,r){let o=this.origin,l=this.direction,h=l.x,c=l.y,u=l.z,g=e.x-o.x,a=e.y-o.y,m=e.z-o.z,x=t.x-o.x,S=t.y-o.y,f=t.z-o.z,p=i.x-o.x,M=i.y-o.y,L=i.z-o.z,E=Math.abs(h),P=Math.abs(c),C=Math.abs(u),_,w,X,O,B,Z,K,I,q,se,F,re;if(E>=P&&E>=C?(X=h,Z=g,q=x,re=p,h>=0?(_=c,w=u,O=a,B=m,K=S,I=f,se=M,F=L):(_=u,w=c,O=m,B=a,K=f,I=S,se=L,F=M)):P>=C?(X=c,Z=a,q=S,re=M,c>=0?(_=u,w=h,O=m,B=g,K=f,I=x,se=L,F=p):(_=h,w=u,O=g,B=m,K=x,I=f,se=p,F=L)):(X=u,Z=m,q=f,re=L,u>=0?(_=h,w=c,O=g,B=a,K=x,I=S,se=p,F=M):(_=c,w=h,O=a,B=g,K=S,I=x,se=M,F=p)),X===0)return null;let G=_/X,ae=w/X,ne=1/X,Pe=O-G*Z,Oe=B-ae*Z,te=K-G*q,Se=I-ae*q,Te=se-G*re,Ne=F-ae*re,Me=Te*Se-Ne*te,He=Pe*Ne-Oe*Te,gt=te*Oe-Se*Pe;if(s){if(Me<0||He<0||gt<0)return null}else if((Me<0||He<0||gt<0)&&(Me>0||He>0||gt>0))return null;let Be=Me+He+gt;if(Be===0)return null;let at=ne*(Me*Z+He*q+gt*re);return(Be>0?at<0:at>0)?null:this.at(at/Be,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},pa=class extends Si{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new nt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new bi,this.combine=nh,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},Kd=new Mt,rs=new cs,zo=new ls,jd=new V,Vo=new V,Go=new V,Ho=new V,zc=new V,Wo=new V,Qd=new V,Xo=new V,Ln=class extends Dt{constructor(e=new mn,t=new pa){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let l=this.morphTargetInfluences;if(r&&l){Wo.set(0,0,0);for(let h=0,c=r.length;h<c;h++){let u=l[h],g=r[h];u!==0&&(zc.fromBufferAttribute(g,e),o?Wo.addScaledVector(zc,u):Wo.addScaledVector(zc.sub(t),u))}t.add(Wo)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),zo.copy(i.boundingSphere),zo.applyMatrix4(r),rs.copy(e.ray).recast(e.near),!(zo.containsPoint(rs.origin)===!1&&(rs.intersectSphere(zo,jd)===null||rs.origin.distanceToSquared(jd)>(e.far-e.near)**2))&&(Kd.copy(r).invert(),rs.copy(e.ray).applyMatrix4(Kd),!(i.boundingBox!==null&&rs.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,rs)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,l=r.index,h=r.attributes.position,c=r.attributes.uv,u=r.attributes.uv1,g=r.attributes.normal,a=r.groups,m=r.drawRange;if(l!==null)if(Array.isArray(o))for(let x=0,S=a.length;x<S;x++){let f=a[x],p=o[f.materialIndex],M=Math.max(f.start,m.start),L=Math.min(l.count,Math.min(f.start+f.count,m.start+m.count));for(let E=M,P=L;E<P;E+=3){let C=l.getX(E),_=l.getX(E+1),w=l.getX(E+2);s=$o(this,p,e,i,c,u,g,C,_,w),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=f.materialIndex,t.push(s))}}else{let x=Math.max(0,m.start),S=Math.min(l.count,m.start+m.count);for(let f=x,p=S;f<p;f+=3){let M=l.getX(f),L=l.getX(f+1),E=l.getX(f+2);s=$o(this,o,e,i,c,u,g,M,L,E),s&&(s.faceIndex=Math.floor(f/3),t.push(s))}}else if(h!==void 0)if(Array.isArray(o))for(let x=0,S=a.length;x<S;x++){let f=a[x],p=o[f.materialIndex],M=Math.max(f.start,m.start),L=Math.min(h.count,Math.min(f.start+f.count,m.start+m.count));for(let E=M,P=L;E<P;E+=3){let C=E,_=E+1,w=E+2;s=$o(this,p,e,i,c,u,g,C,_,w),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=f.materialIndex,t.push(s))}}else{let x=Math.max(0,m.start),S=Math.min(h.count,m.start+m.count);for(let f=x,p=S;f<p;f+=3){let M=f,L=f+1,E=f+2;s=$o(this,o,e,i,c,u,g,M,L,E),s&&(s.faceIndex=Math.floor(f/3),t.push(s))}}}};function n_(n,e,t,i,s,r,o,l){let h;if(e.side===un?h=i.intersectTriangle(o,r,s,!0,l):h=i.intersectTriangle(s,r,o,e.side===$i,l),h===null)return null;Xo.copy(l),Xo.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Xo);return c<t.near||c>t.far?null:{distance:c,point:Xo.clone(),object:n}}function $o(n,e,t,i,s,r,o,l,h,c){n.getVertexPosition(l,Vo),n.getVertexPosition(h,Go),n.getVertexPosition(c,Ho);let u=n_(n,e,t,i,Vo,Go,Ho,Qd);if(u){let g=new V;Bi.getBarycoord(Qd,Vo,Go,Ho,g),s&&(u.uv=Bi.getInterpolatedAttribute(s,l,h,c,g,new $e)),r&&(u.uv1=Bi.getInterpolatedAttribute(r,l,h,c,g,new $e)),o&&(u.normal=Bi.getInterpolatedAttribute(o,l,h,c,g,new V),u.normal.dot(i.direction)>0&&u.normal.multiplyScalar(-1));let a={a:l,b:h,c,normal:new V,materialIndex:0};Bi.getNormal(Vo,Go,Ho,a.normal),u.face=a,u.barycoord=g}return u}var ma=class extends pn{constructor(e=null,t=1,i=1,s,r,o,l,h,c=Wt,u=Wt,g,a){super(null,o,l,h,c,u,s,r,g,a),this.isDataTexture=!0,this.image={data:e,width:t,height:i},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var os=new ls,i_=new $e(.5,.5),qo=new V,zi=class{constructor(e=new Mn,t=new Mn,i=new Mn,s=new Mn,r=new Mn,o=new Mn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let l=this.planes;return l[0].copy(e),l[1].copy(t),l[2].copy(i),l[3].copy(s),l[4].copy(r),l[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=In,i=!1){let s=this.planes,r=e.elements,o=r[0],l=r[1],h=r[2],c=r[3],u=r[4],g=r[5],a=r[6],m=r[7],x=r[8],S=r[9],f=r[10],p=r[11],M=r[12],L=r[13],E=r[14],P=r[15];if(s[0].setComponents(c-o,m-u,p-x,P-M).normalize(),s[1].setComponents(c+o,m+u,p+x,P+M).normalize(),s[2].setComponents(c+l,m+g,p+S,P+L).normalize(),s[3].setComponents(c-l,m-g,p-S,P-L).normalize(),i)s[4].setComponents(h,a,f,E).normalize(),s[5].setComponents(c-h,m-a,p-f,P-E).normalize();else if(s[4].setComponents(c-h,m-a,p-f,P-E).normalize(),t===In)s[5].setComponents(c+h,m+a,p+f,P+E).normalize();else if(t===Vs)s[5].setComponents(h,a,f,E).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),os.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),os.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(os)}intersectsSprite(e){os.center.set(0,0,0);let t=i_.distanceTo(e.center);return os.radius=.7071067811865476+t,os.applyMatrix4(e.matrixWorld),this.intersectsSphere(os)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(qo.x=s.normal.x>0?e.max.x:e.min.x,qo.y=s.normal.y>0?e.max.y:e.min.y,qo.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(qo)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},ef=new Mt,ga=class n{constructor(){this.coordinateSystem=In,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,i=this._frustums;for(let s=0;s<t.length;s++){let r=t[s];ef.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),i[s]===void 0&&(i[s]=new zi),i[s].setFromProjectionMatrix(ef,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,i=e._frustums;for(let s=0;s<e._count;s++)t[s]===void 0&&(t[s]=new zi),t[s].copy(i[s]);return this._count=e._count,this}clone(){return new n().copy(this)}};var $s=class extends Si{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new nt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},_a=new V,xa=new V,tf=new Mt,yr=new cs,Yo=new ls,Vc=new V,nf=new V,ya=class extends Dt{constructor(e=new mn,t=new $s){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)_a.fromBufferAttribute(t,s-1),xa.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=_a.distanceTo(xa);e.setAttribute("lineDistance",new fn(i,1))}else ke("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Yo.copy(i.boundingSphere),Yo.applyMatrix4(s),Yo.radius+=r,e.ray.intersectsSphere(Yo)===!1)return;tf.copy(s).invert(),yr.copy(e.ray).applyMatrix4(tf);let l=r/((this.scale.x+this.scale.y+this.scale.z)/3),h=l*l,c=this.isLineSegments?2:1,u=i.index,a=i.attributes.position;if(u!==null){let m=Math.max(0,o.start),x=Math.min(u.count,o.start+o.count);for(let S=m,f=x-1;S<f;S+=c){let p=u.getX(S),M=u.getX(S+1),L=Zo(this,e,yr,h,p,M,S);L&&t.push(L)}if(this.isLineLoop){let S=u.getX(x-1),f=u.getX(m),p=Zo(this,e,yr,h,S,f,x-1);p&&t.push(p)}}else{let m=Math.max(0,o.start),x=Math.min(a.count,o.start+o.count);for(let S=m,f=x-1;S<f;S+=c){let p=Zo(this,e,yr,h,S,S+1,S);p&&t.push(p)}if(this.isLineLoop){let S=Zo(this,e,yr,h,x-1,m,x-1);S&&t.push(S)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}};function Zo(n,e,t,i,s,r,o){let l=n.geometry.attributes.position;if(_a.fromBufferAttribute(l,s),xa.fromBufferAttribute(l,r),t.distanceSqToSegment(_a,xa,Vc,nf)>i)return;Vc.applyMatrix4(n.matrixWorld);let c=e.ray.origin.distanceTo(Vc);if(!(c<e.near||c>e.far))return{distance:c,point:nf.clone().applyMatrix4(n.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:n}}var sf=new V,rf=new V,Lr=class extends ya{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[];for(let s=0,r=t.count;s<r;s+=2)sf.fromBufferAttribute(t,s),rf.fromBufferAttribute(t,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+sf.distanceTo(rf);e.setAttribute("lineDistance",new fn(i,1))}else ke("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Dr=class extends pn{constructor(e=[],t=ds,i,s,r,o,l,h,c,u){super(e,t,i,s,r,o,l,h,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}};var Mi=class extends pn{constructor(e,t,i=$n,s,r,o,l=Wt,h=Wt,c,u=vi,g=1){if(u!==vi&&u!==Ai)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let a={width:e,height:t,depth:g};super(a,s,r,o,l,h,u,i,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new Ws(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},Nr=class extends Mi{constructor(e,t=$n,i=ds,s,r,o=Wt,l=Wt,h,c=vi){let u={width:e,height:e,depth:1},g=[u,u,u,u,u,u];super(e,e,t,i,s,r,o,l,h,c),this.image=g,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},Ur=class extends pn{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},qs=class n extends mn{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let l=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let h=[],c=[],u=[],g=[],a=0,m=0;x("z","y","x",-1,-1,i,t,e,o,r,0),x("z","y","x",1,-1,i,t,-e,o,r,1),x("x","z","y",1,1,e,i,t,s,o,2),x("x","z","y",1,-1,e,i,-t,s,o,3),x("x","y","z",1,-1,e,t,i,s,r,4),x("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(h),this.setAttribute("position",new fn(c,3)),this.setAttribute("normal",new fn(u,3)),this.setAttribute("uv",new fn(g,2));function x(S,f,p,M,L,E,P,C,_,w,X){let O=E/_,B=P/w,Z=E/2,K=P/2,I=C/2,q=_+1,se=w+1,F=0,re=0,G=new V;for(let ae=0;ae<se;ae++){let ne=ae*B-K;for(let Pe=0;Pe<q;Pe++){let Oe=Pe*O-Z;G[S]=Oe*M,G[f]=ne*L,G[p]=I,c.push(G.x,G.y,G.z),G[S]=0,G[f]=0,G[p]=C>0?1:-1,u.push(G.x,G.y,G.z),g.push(Pe/_),g.push(1-ae/w),F+=1}}for(let ae=0;ae<w;ae++)for(let ne=0;ne<_;ne++){let Pe=a+ne+q*ae,Oe=a+ne+q*(ae+1),te=a+(ne+1)+q*(ae+1),Se=a+(ne+1)+q*ae;h.push(Pe,Oe,Se),h.push(Oe,te,Se),re+=6}l.addGroup(m,re,X),m+=re,a+=F}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var Or=class n extends mn{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,l=Math.floor(i),h=Math.floor(s),c=l+1,u=h+1,g=e/l,a=t/h,m=[],x=[],S=[],f=[];for(let p=0;p<u;p++){let M=p*a-o;for(let L=0;L<c;L++){let E=L*g-r;x.push(E,-M,0),S.push(0,0,1),f.push(L/l),f.push(1-p/h)}}for(let p=0;p<h;p++)for(let M=0;M<l;M++){let L=M+c*p,E=M+c*(p+1),P=M+1+c*(p+1),C=M+1+c*p;m.push(L,E,C),m.push(E,P,C)}this.setIndex(m),this.setAttribute("position",new fn(x,3)),this.setAttribute("normal",new fn(S,3)),this.setAttribute("uv",new fn(f,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}};function ps(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];if(of(s))s.isRenderTargetTexture?(ke("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone();else if(Array.isArray(s))if(of(s[0])){let r=[];for(let o=0,l=s.length;o<l;o++)r[o]=s[o].clone();e[t][i]=r}else e[t][i]=s.slice();else e[t][i]=s}}return e}function jt(n){let e={};for(let t=0;t<n.length;t++){let i=ps(n[t]);for(let s in i)e[s]=i[s]}return e}function of(n){return n&&(n.isColor||n.isMatrix3||n.isMatrix4||n.isVector2||n.isVector3||n.isVector4||n.isTexture||n.isQuaternion)}function s_(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Th(n){let e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:st.workingColorSpace}var Qf={clone:ps,merge:jt},r_=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,o_=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,ni=class extends Si{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=r_,this.fragmentShader=o_,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=ps(e.uniforms),this.uniformsGroups=s_(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let i in e.uniforms){let s=e.uniforms[i];switch(this.uniforms[i]={},s.type){case"t":this.uniforms[i].value=t[s.value]||null;break;case"c":this.uniforms[i].value=new nt().setHex(s.value);break;case"v2":this.uniforms[i].value=new $e().fromArray(s.value);break;case"v3":this.uniforms[i].value=new V().fromArray(s.value);break;case"v4":this.uniforms[i].value=new wt().fromArray(s.value);break;case"m3":this.uniforms[i].value=new Ye().fromArray(s.value);break;case"m4":this.uniforms[i].value=new Mt().fromArray(s.value);break;default:this.uniforms[i].value=s.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let i in e.extensions)this.extensions[i]=e.extensions[i];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},va=class extends ni{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Fr=class extends Si{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new nt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new nt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=vl,this.normalScale=new $e(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new bi,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}};var ba=class extends Si{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Ff,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Sa=class extends Si{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function Os(n,e){return!n||n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Jo(n){return n!==void 0&&n.inTangents!==void 0&&n.outTangents!==void 0}var Vi=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let l=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===l)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let l=t[1];e<l&&(i=2,r=l);for(let h=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===h)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let l=i+o>>>1;e<t[l]?o=l:i=l+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Ma=class extends Vi{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Wc,endingEnd:Wc}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,l=s[r],h=s[o];if(l===void 0)switch(this.getSettings_().endingStart){case Xc:r=e,l=2*t-i;break;case $c:r=s.length-2,l=t+s[r]-s[r+1];break;default:r=e,l=i}if(h===void 0)switch(this.getSettings_().endingEnd){case Xc:o=e,h=2*i-t;break;case $c:o=1,h=i+s[1]-s[0];break;default:o=e-1,h=t}let c=(i-t)*.5,u=this.valueSize;this._weightPrev=c/(t-l),this._weightNext=c/(h-i),this._offsetPrev=r*u,this._offsetNext=o*u}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,u=this._offsetPrev,g=this._offsetNext,a=this._weightPrev,m=this._weightNext,x=(i-t)/(s-t),S=x*x,f=S*x,p=-a*f+2*a*S-a*x,M=(1+a)*f+(-1.5-2*a)*S+(-.5+a)*x+1,L=(-1-m)*f+(1.5+m)*S+.5*x,E=m*f-m*S;for(let P=0;P!==l;++P)r[P]=p*o[u+P]+M*o[c+P]+L*o[h+P]+E*o[g+P];return r}},wa=class extends Vi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,u=(i-t)/(s-t),g=1-u;for(let a=0;a!==l;++a)r[a]=o[c+a]*g+o[h+a]*u;return r}},Aa=class extends Vi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Ea=class extends Vi{interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,u=this.inTangents,g=this.outTangents;if(!u||!g){let x=(i-t)/(s-t),S=1-x;for(let f=0;f!==l;++f)r[f]=o[c+f]*S+o[h+f]*x;return r}let a=l*2,m=e-1;for(let x=0;x!==l;++x){let S=o[c+x],f=o[h+x],p=m*a+x*2,M=g[p],L=g[p+1],E=e*a+x*2,P=u[E],C=u[E+1],_=l_(i,t,M,P,s);r[x]=ep(_,S,L,C,f)}return r}};function ep(n,e,t,i,s){let r=1-n;return r*r*r*e+3*r*r*n*t+3*r*n*n*i+n*n*n*s}function a_(n,e,t,i,s){let r=1-n;return 3*r*r*(t-e)+6*r*n*(i-t)+3*n*n*(s-i)}function l_(n,e,t,i,s){let r=(n-e)/(s-e);for(let o=0;o<8;o++){let l=ep(r,e,t,i,s)-n;if(Math.abs(l)<1e-10)break;let h=a_(r,e,t,i,s);if(Math.abs(h)<1e-10)break;r=Math.max(0,Math.min(1,r-l/h))}return r}var En=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Os(t,this.TimeBufferType),this.values=Os(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Os(e.times,Array),values:Os(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s),Jo(e.settings)&&(i.settings={inTangents:Os(e.settings.inTangents,Array),outTangents:Os(e.settings.outTangents,Array)})}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Aa(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new wa(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Ma(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Ea(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case Mr:t=this.InterpolantFactoryMethodDiscrete;break;case ha:t=this.InterpolantFactoryMethodLinear;break;case Qo:t=this.InterpolantFactoryMethodSmooth;break;case Hc:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return ke("KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Mr;case this.InterpolantFactoryMethodLinear:return ha;case this.InterpolantFactoryMethodSmooth:return Qo;case this.InterpolantFactoryMethodBezier:return Hc}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e;Jo(this.settings)&&(af(this.settings.inTangents,e),af(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e;Jo(this.settings)&&(lf(this.settings.inTangents,e),lf(this.settings.outTangents,e))}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let l=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*l,o*l)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(Xe("KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(Xe("KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let l=0;l!==r;l++){let h=i[l];if(typeof h=="number"&&isNaN(h)){Xe("KeyframeTrack: Time is not a valid number.",this,l,h),e=!1;break}if(o!==null&&o>h){Xe("KeyframeTrack: Out of order keys.",this,l,h,o),e=!1;break}o=h}if(s!==void 0&&wg(s))for(let l=0,h=s.length;l!==h;++l){let c=s[l];if(isNaN(c)){Xe("KeyframeTrack: Value is not a valid number.",this,l,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===Qo,r=e.length-1,o=1;for(let l=1;l<r;++l){let h=!1,c=e[l],u=e[l+1];if(c!==u&&(l!==1||c!==e[0]))if(s)h=!0;else{let g=l*i,a=g-i,m=g+i;for(let x=0;x!==i;++x){let S=t[g+x];if(S!==t[a+x]||S!==t[m+x]){h=!0;break}}}if(h){if(l!==o){e[o]=e[l];let g=l*i,a=o*i;for(let m=0;m!==i;++m)t[a+m]=t[g+m]}++o}}if(r>0){e[o]=e[r];for(let l=r*i,h=o*i,c=0;c!==i;++c)t[h+c]=t[l+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,Jo(this.settings)&&(s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),s}};function af(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]+=e}function lf(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]*=e}En.prototype.ValueTypeName="";En.prototype.TimeBufferType=Float32Array;En.prototype.ValueBufferType=Float32Array;En.prototype.DefaultInterpolation=ha;var Gi=class extends En{constructor(e,t,i){super(e,t,i)}};Gi.prototype.ValueTypeName="bool";Gi.prototype.ValueBufferType=Array;Gi.prototype.DefaultInterpolation=Mr;Gi.prototype.InterpolantFactoryMethodLinear=void 0;Gi.prototype.InterpolantFactoryMethodSmooth=void 0;var Ta=class extends En{constructor(e,t,i,s){super(e,t,i,s)}};Ta.prototype.ValueTypeName="color";var Ra=class extends En{constructor(e,t,i,s){super(e,t,i,s)}};Ra.prototype.ValueTypeName="number";var Ca=class extends Vi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=(i-t)/(s-t),c=e*l;for(let u=c+l;c!==u;c+=4)wn.slerpFlat(r,0,o,c-l,o,c,h);return r}},Br=class extends En{constructor(e,t,i,s){super(e,t,i,s)}InterpolantFactoryMethodLinear(e){return new Ca(this.times,this.values,this.getValueSize(),e)}};Br.prototype.ValueTypeName="quaternion";Br.prototype.InterpolantFactoryMethodSmooth=void 0;var Hi=class extends En{constructor(e,t,i){super(e,t,i)}};Hi.prototype.ValueTypeName="string";Hi.prototype.ValueBufferType=Array;Hi.prototype.DefaultInterpolation=Mr;Hi.prototype.InterpolantFactoryMethodLinear=void 0;Hi.prototype.InterpolantFactoryMethodSmooth=void 0;var Pa=class extends En{constructor(e,t,i,s){super(e,t,i,s)}};Pa.prototype.ValueTypeName="vector";var Ia=class{constructor(e,t,i){let s=this,r=!1,o=0,l=0,h,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this._abortController=null,this.itemStart=function(u){l++,r===!1&&s.onStart!==void 0&&s.onStart(u,o,l),r=!0},this.itemEnd=function(u){o++,s.onProgress!==void 0&&s.onProgress(u,o,l),o===l&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(u){s.onError!==void 0&&s.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),h?h(u):u},this.setURLModifier=function(u){return h=u,this},this.addHandler=function(u,g){return c.push(u,g),this},this.removeHandler=function(u){let g=c.indexOf(u);return g!==-1&&c.splice(g,2),this},this.getHandler=function(u){for(let g=0,a=c.length;g<a;g+=2){let m=c[g],x=c[g+1];if(m.global&&(m.lastIndex=0),m.test(u))return x}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},tp=new Ia,La=class{constructor(e){this.manager=e!==void 0?e:tp,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};La.DEFAULT_MATERIAL_NAME="__DEFAULT";var kr=class extends Dt{static registerNode(e){this.prototype._lightNode=e}constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new nt(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},zr=class extends kr{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Dt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new nt(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},Gc=new Mt,cf=new V,hf=new V,Da=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new $e(512,512),this.mapType=gn,this.map=null,this.mapPass=null,this.matrix=new Mt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new zi,this._frameExtents=new $e(1,1),this._viewportCount=1,this._viewports=[new wt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;cf.setFromMatrixPosition(e.matrixWorld),t.position.copy(cf),hf.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(hf),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,i,s){Gc.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),i.setFromProjectionMatrix(Gc,e.coordinateSystem,e.reversedDepth);let r=this._frameExtents,o=s?s.z/r.x:1,l=s?s.w/r.y:1,h=s?s.x/r.x:0,c=s?s.y/r.y:0;e.coordinateSystem===Vs||e.reversedDepth?t.set(.5*o,0,0,.5*o+h,0,.5*l,0,.5*l+c,0,0,1,0,0,0,0,1):t.set(.5*o,0,0,.5*o+h,0,.5*l,0,.5*l+c,0,0,.5,.5,0,0,0,1),t.multiply(Gc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.mapType=e.mapType,this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.mapType=this.mapType,e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},Ko=new V,jo=new wn,ei=new V,Vr=class extends Dt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Mt,this.projectionMatrix=new Mt,this.projectionMatrixInverse=new Mt,this.coordinateSystem=In,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(Ko,jo,ei),ei.x===1&&ei.y===1&&ei.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(Ko,jo,ei.set(1,1,1)).invert()}updateWorldMatrix(e,t,i=!1){super.updateWorldMatrix(e,t,i),this.matrixWorld.decompose(Ko,jo,ei),ei.x===1&&ei.y===1&&ei.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(Ko,jo,ei.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},Fi=new V,uf=new $e,df=new $e,ln=class extends Vr{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Hs*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(br*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Hs*2*Math.atan(Math.tan(br*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,i){Fi.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Fi.x,Fi.y).multiplyScalar(-e/Fi.z),Fi.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(Fi.x,Fi.y).multiplyScalar(-e/Fi.z)}getViewSize(e,t){return this.getViewBounds(e,uf,df),t.subVectors(df,uf)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(br*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let h=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/h,t-=o.offsetY*i/c,s*=o.width/h,i*=o.height/c}let l=this.filmOffset;l!==0&&(r+=e*l/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}};var Gr=class extends Vr{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,l=s+t,h=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,l-=u*this.view.offsetY,h=l-u*this.view.height}this.projectionMatrix.makeOrthographic(r,o,l,h,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},qc=class extends Da{constructor(){super(new Gr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Hr=class extends kr{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Dt.DEFAULT_UP),this.updateMatrix(),this.target=new Dt,this.shadow=new qc}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}};var Fs=-90,Bs=1,Ys=class extends Dt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new ln(Fs,Bs,e,t);s.layers=this.layers,this.add(s);let r=new ln(Fs,Bs,e,t);r.layers=this.layers,this.add(r);let o=new ln(Fs,Bs,e,t);o.layers=this.layers,this.add(o);let l=new ln(Fs,Bs,e,t);l.layers=this.layers,this.add(l);let h=new ln(Fs,Bs,e,t);h.layers=this.layers,this.add(h);let c=new ln(Fs,Bs,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,l,h]=t;for(let c of t)this.remove(c);if(e===In)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),l.up.set(0,1,0),l.lookAt(0,0,1),h.up.set(0,1,0),h.lookAt(0,0,-1);else if(e===Vs)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),l.up.set(0,-1,0),l.lookAt(0,0,1),h.up.set(0,-1,0),h.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,l,h,c,u]=this.children,g=e.getRenderTarget(),a=e.getActiveCubeFace(),m=e.getActiveMipmapLevel(),x=e.xr.enabled;e.xr.enabled=!1;let S=i.texture.mipmapsAutoUpdate;i.texture.mipmapsAutoUpdate=!1;let f=!1;e.isWebGLRenderer===!0?f=e.state.buffers.depth.getReversed():f=e.reversedDepthBuffer,e.setRenderTarget(i,0,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,r),e.setRenderTarget(i,1,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(i,2,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(i,3,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,h),e.setRenderTarget(i,4,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),i.texture.mipmapsAutoUpdate=S,e.setRenderTarget(i,5,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,u),e.setRenderTarget(g,a,m),e.xr.enabled=x,i.texture.needsPMREMUpdate=!0}},Na=class extends ln{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}};var Rh="\\[\\]\\.:\\/",c_=new RegExp("["+Rh+"]","g"),Ch="[^"+Rh+"]",h_="[^"+Rh.replace("\\.","")+"]",u_=/((?:WC+[\/:])*)/.source.replace("WC",Ch),d_=/(WCOD+)?/.source.replace("WCOD",h_),f_=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Ch),p_=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Ch),m_=new RegExp("^"+u_+d_+f_+p_+"$"),g_=["material","materials","bones","map"],Yc=class{constructor(e,t,i){let s=i||St.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},St=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(c_,"")}static parseTrackName(e){let t=m_.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);g_.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let l=r[o];if(l.name===t||l.uuid===t)return l;let h=i(l.children);if(h)return h}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){ke("PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){Xe("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){Xe("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){Xe("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===c){c=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){Xe("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){Xe("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){Xe("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){Xe("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;Xe("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let l=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?l=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(l=this.Versioning.MatrixWorldNeedsUpdate);let h=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){Xe("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){Xe("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}h=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(h=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(h=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[h],this.setValue=this.SetterByBindingTypeAndVersioning[h][l]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};St.Composite=Yc;St.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};St.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};St.prototype.GetterByBindingType=[St.prototype._getValue_direct,St.prototype._getValue_array,St.prototype._getValue_arrayElement,St.prototype._getValue_toArray];St.prototype.SetterByBindingTypeAndVersioning=[[St.prototype._setValue_direct,St.prototype._setValue_direct_setNeedsUpdate,St.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[St.prototype._setValue_array,St.prototype._setValue_array_setNeedsUpdate,St.prototype._setValue_array_setMatrixWorldNeedsUpdate],[St.prototype._setValue_arrayElement,St.prototype._setValue_arrayElement_setNeedsUpdate,St.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[St.prototype._setValue_fromArray,St.prototype._setValue_fromArray_setNeedsUpdate,St.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var Zb=new Float32Array(1);var Zs=class{constructor(e=1,t=0,i=0){this.radius=e,this.phi=t,this.theta=i}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=tt(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(tt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};var Zc=class{static{this.prototype.isMatrix2=!0}constructor(e,t,i,s){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,i,s)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let i=0;i<4;i++)this.elements[i]=e[i+t];return this}set(e,t,i,s){let r=this.elements;return r[0]=e,r[2]=t,r[1]=i,r[3]=s,this}};var Wr=class extends Xn{constructor(e,t=null){super(),this.object=e,this.domElement=t,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(e){this.domElement!==null&&this.disconnect(),this.domElement=e}disconnect(){}dispose(){}update(){}};function Ph(n,e,t,i){let s=__(i);switch(t){case mh:return n*e;case _h:return n*e/s.components*s.byteLength;case Va:return n*e/s.components*s.byteLength;case qi:return n*e*2/s.components*s.byteLength;case Ga:return n*e*2/s.components*s.byteLength;case gh:return n*e*3/s.components*s.byteLength;case Zn:return n*e*4/s.components*s.byteLength;case Ha:return n*e*4/s.components*s.byteLength;case qr:case Yr:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Zr:case Jr:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Xa:case qa:return Math.max(n,16)*Math.max(e,8)/4;case Wa:case $a:return Math.max(n,8)*Math.max(e,8)/2;case Ya:case Za:case Ka:case ja:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Ja:case Kr:case Qa:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case el:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case tl:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case nl:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case il:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case sl:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case rl:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case ol:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case al:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case ll:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case cl:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case hl:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case ul:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case dl:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case fl:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case pl:case ml:case gl:return Math.ceil(n/4)*Math.ceil(e/4)*16;case _l:case xl:return Math.ceil(n/4)*Math.ceil(e/4)*8;case jr:case yl:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function __(n){switch(n){case gn:case uh:return{byteLength:1,components:1};case Qs:case dh:case Yn:return{byteLength:2,components:1};case ka:case za:return{byteLength:2,components:4};case $n:case Ba:case qn:return{byteLength:4,components:1};case fh:case ph:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${n}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"187"}}));typeof window<"u"&&(window.__THREE__?ke("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="187");function Mp(){let n=null,e=!1,t=null,i=null;function s(r,o){i=n.requestAnimationFrame(s),t(r,o)}return{start:function(){e!==!0&&t!==null&&n!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n!==null&&n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function y_(n){let e=new WeakMap;function t(l,h){let c=l.array,u=l.usage,g=c.byteLength,a=n.createBuffer();n.bindBuffer(h,a),n.bufferData(h,c,u),l.onUploadCallback();let m;if(c instanceof Float32Array)m=n.FLOAT;else if(typeof Float16Array<"u"&&c instanceof Float16Array)m=n.HALF_FLOAT;else if(c instanceof Uint16Array)l.isFloat16BufferAttribute?m=n.HALF_FLOAT:m=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)m=n.SHORT;else if(c instanceof Uint32Array)m=n.UNSIGNED_INT;else if(c instanceof Int32Array)m=n.INT;else if(c instanceof Int8Array)m=n.BYTE;else if(c instanceof Uint8Array)m=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)m=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:a,type:m,bytesPerElement:c.BYTES_PER_ELEMENT,version:l.version,size:g}}function i(l,h,c){let u=h.array,g=h.updateRanges;if(n.bindBuffer(c,l),g.length===0)n.bufferSubData(c,0,u);else{g.sort((m,x)=>m.start-x.start);let a=0;for(let m=1;m<g.length;m++){let x=g[a],S=g[m];S.start<=x.start+x.count+1?x.count=Math.max(x.count,S.start+S.count-x.start):(++a,g[a]=S)}g.length=a+1;for(let m=0,x=g.length;m<x;m++){let S=g[m];n.bufferSubData(c,S.start*u.BYTES_PER_ELEMENT,u,S.start,S.count)}h.clearUpdateRanges()}h.onUploadCallback()}function s(l){return l.isInterleavedBufferAttribute&&(l=l.data),e.get(l)}function r(l){l.isInterleavedBufferAttribute&&(l=l.data);let h=e.get(l);h&&(n.deleteBuffer(h.buffer),e.delete(l))}function o(l,h){if(l.isInterleavedBufferAttribute&&(l=l.data),l.isGLBufferAttribute){let u=e.get(l);(!u||u.version<l.version)&&e.set(l,{buffer:l.buffer,type:l.type,bytesPerElement:l.elementSize,version:l.version});return}let c=e.get(l);if(c===void 0)e.set(l,t(l,h));else if(c.version<l.version){if(c.size!==l.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,l,h),c.version=l.version}}return{get:s,remove:r,update:o}}var v_=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,b_=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,S_=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,M_=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,w_=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,A_=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,E_=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,T_=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,R_=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,C_=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,P_=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,I_=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,L_=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,D_=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,N_=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,U_=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,O_=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,F_=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,B_=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,k_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,z_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,V_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,G_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,H_=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,W_=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,X_=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,$_=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,q_=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Y_=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Z_="gl_FragColor = linearToOutputTexel( gl_FragColor );",J_=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,K_=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,j_=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,Q_=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,e0=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,t0=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,n0=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,i0=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,s0=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,r0=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,o0=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,a0=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,l0=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,c0=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,h0=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,u0=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,d0=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,f0=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,p0=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,m0=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,g0=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,_0=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,x0=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,y0=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,v0=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,b0=`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,S0=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,M0=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,w0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,A0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,E0=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,T0=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,R0=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,C0=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,P0=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,I0=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,L0=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,D0=`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,N0=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,U0=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,O0=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,F0=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,B0=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,k0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,z0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,V0=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,G0=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,H0=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,W0=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,X0=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,$0=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,q0=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Y0=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,Z0=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,J0=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,K0=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,j0=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Q0=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,ex=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,tx=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,nx=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,ix=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,sx=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,rx=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,ox=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,ax=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,lx=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,cx=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,hx=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,ux=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,dx=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,fx=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,px=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,mx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,gx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,_x=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,xx=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,yx=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,vx=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,bx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Sx=`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Mx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,wx=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ax=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Ex=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Tx=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,Rx=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,Cx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Px=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ix=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Lx=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Dx=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Nx=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Ux=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Ox=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Fx=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,Bx=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,kx=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,zx=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,Vx=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Gx=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Hx=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,Wx=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Xx=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,$x=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,qx=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Yx=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Zx=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Jx=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Kx=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,jx=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Qe={alphahash_fragment:v_,alphahash_pars_fragment:b_,alphamap_fragment:S_,alphamap_pars_fragment:M_,alphatest_fragment:w_,alphatest_pars_fragment:A_,aomap_fragment:E_,aomap_pars_fragment:T_,batching_pars_vertex:R_,batching_vertex:C_,begin_vertex:P_,beginnormal_vertex:I_,bsdfs:L_,iridescence_fragment:D_,bumpmap_pars_fragment:N_,clipping_planes_fragment:U_,clipping_planes_pars_fragment:O_,clipping_planes_pars_vertex:F_,clipping_planes_vertex:B_,color_fragment:k_,color_pars_fragment:z_,color_pars_vertex:V_,color_vertex:G_,common:H_,defaultnormal_vertex:W_,displacementmap_pars_vertex:X_,displacementmap_vertex:$_,emissivemap_fragment:q_,emissivemap_pars_fragment:Y_,colorspace_fragment:Z_,colorspace_pars_fragment:J_,envmap_fragment:K_,envmap_common_pars_fragment:j_,envmap_pars_fragment:Q_,envmap_pars_vertex:e0,envmap_physical_pars_fragment:u0,envmap_vertex:t0,fog_vertex:n0,fog_pars_vertex:i0,fog_fragment:s0,fog_pars_fragment:r0,gradientmap_pars_fragment:o0,lightmap_pars_fragment:a0,lights_lambert_fragment:l0,lights_lambert_pars_fragment:c0,lights_pars_begin:h0,lights_toon_fragment:d0,lights_toon_pars_fragment:f0,lights_phong_fragment:p0,lights_phong_pars_fragment:m0,lights_physical_fragment:g0,lights_physical_pars_fragment:_0,lights_fragment_begin:x0,lights_fragment_maps:y0,lights_fragment_end:v0,lightprobes_pars_fragment:b0,logdepthbuf_fragment:S0,logdepthbuf_pars_fragment:M0,logdepthbuf_pars_vertex:w0,logdepthbuf_vertex:A0,map_fragment:E0,map_pars_fragment:T0,map_particle_fragment:R0,map_particle_pars_fragment:C0,metalnessmap_fragment:P0,metalnessmap_pars_fragment:I0,morphinstance_vertex:L0,morphcolor_vertex:D0,morphnormal_vertex:N0,morphtarget_pars_vertex:U0,morphtarget_vertex:O0,normal_fragment_begin:F0,normal_fragment_maps:B0,normal_pars_fragment:k0,normal_pars_vertex:z0,normal_vertex:V0,normalmap_pars_fragment:G0,clearcoat_normal_fragment_begin:H0,clearcoat_normal_fragment_maps:W0,clearcoat_pars_fragment:X0,iridescence_pars_fragment:$0,opaque_fragment:q0,packing:Y0,premultiplied_alpha_fragment:Z0,project_vertex:J0,dithering_fragment:K0,dithering_pars_fragment:j0,roughnessmap_fragment:Q0,roughnessmap_pars_fragment:ex,shadowmap_pars_fragment:tx,shadowmap_pars_vertex:nx,shadowmap_vertex:ix,shadowmask_pars_fragment:sx,skinbase_vertex:rx,skinning_pars_vertex:ox,skinning_vertex:ax,skinnormal_vertex:lx,specularmap_fragment:cx,specularmap_pars_fragment:hx,tonemapping_fragment:ux,tonemapping_pars_fragment:dx,transmission_fragment:fx,transmission_pars_fragment:px,uv_pars_fragment:mx,uv_pars_vertex:gx,uv_vertex:_x,worldpos_vertex:xx,background_vert:yx,background_frag:vx,backgroundCube_vert:bx,backgroundCube_frag:Sx,cube_vert:Mx,cube_frag:wx,depth_vert:Ax,depth_frag:Ex,distance_vert:Tx,distance_frag:Rx,equirect_vert:Cx,equirect_frag:Px,linedashed_vert:Ix,linedashed_frag:Lx,meshbasic_vert:Dx,meshbasic_frag:Nx,meshlambert_vert:Ux,meshlambert_frag:Ox,meshmatcap_vert:Fx,meshmatcap_frag:Bx,meshnormal_vert:kx,meshnormal_frag:zx,meshphong_vert:Vx,meshphong_frag:Gx,meshphysical_vert:Hx,meshphysical_frag:Wx,meshtoon_vert:Xx,meshtoon_frag:$x,points_vert:qx,points_frag:Yx,shadow_vert:Zx,shadow_frag:Jx,sprite_vert:Kx,sprite_frag:jx},Ee={common:{diffuse:{value:new nt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Ye},alphaMap:{value:null},alphaMapTransform:{value:new Ye},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Ye}},envmap:{envMap:{value:null},envMapRotation:{value:new Ye},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Ye}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Ye}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Ye},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Ye},normalScale:{value:new $e(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Ye},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Ye}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Ye}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Ye}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new nt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new nt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Ye},alphaTest:{value:0},uvTransform:{value:new Ye}},sprite:{diffuse:{value:new nt(16777215)},opacity:{value:1},center:{value:new $e(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Ye},alphaMap:{value:null},alphaMapTransform:{value:new Ye},alphaTest:{value:0}}},ri={basic:{uniforms:jt([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.fog]),vertexShader:Qe.meshbasic_vert,fragmentShader:Qe.meshbasic_frag},lambert:{uniforms:jt([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new nt(0)},envMapIntensity:{value:1}}]),vertexShader:Qe.meshlambert_vert,fragmentShader:Qe.meshlambert_frag},phong:{uniforms:jt([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new nt(0)},specular:{value:new nt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:Qe.meshphong_vert,fragmentShader:Qe.meshphong_frag},standard:{uniforms:jt([Ee.common,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.roughnessmap,Ee.metalnessmap,Ee.fog,Ee.lights,{emissive:{value:new nt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Qe.meshphysical_vert,fragmentShader:Qe.meshphysical_frag},toon:{uniforms:jt([Ee.common,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.gradientmap,Ee.fog,Ee.lights,{emissive:{value:new nt(0)}}]),vertexShader:Qe.meshtoon_vert,fragmentShader:Qe.meshtoon_frag},matcap:{uniforms:jt([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,{matcap:{value:null}}]),vertexShader:Qe.meshmatcap_vert,fragmentShader:Qe.meshmatcap_frag},points:{uniforms:jt([Ee.points,Ee.fog]),vertexShader:Qe.points_vert,fragmentShader:Qe.points_frag},dashed:{uniforms:jt([Ee.common,Ee.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Qe.linedashed_vert,fragmentShader:Qe.linedashed_frag},depth:{uniforms:jt([Ee.common,Ee.displacementmap]),vertexShader:Qe.depth_vert,fragmentShader:Qe.depth_frag},normal:{uniforms:jt([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,{opacity:{value:1}}]),vertexShader:Qe.meshnormal_vert,fragmentShader:Qe.meshnormal_frag},sprite:{uniforms:jt([Ee.sprite,Ee.fog]),vertexShader:Qe.sprite_vert,fragmentShader:Qe.sprite_frag},background:{uniforms:{uvTransform:{value:new Ye},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Qe.background_vert,fragmentShader:Qe.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Ye}},vertexShader:Qe.backgroundCube_vert,fragmentShader:Qe.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Qe.cube_vert,fragmentShader:Qe.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Qe.equirect_vert,fragmentShader:Qe.equirect_frag},distance:{uniforms:jt([Ee.common,Ee.displacementmap,{referencePosition:{value:new V},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Qe.distance_vert,fragmentShader:Qe.distance_frag},shadow:{uniforms:jt([Ee.lights,Ee.fog,{color:{value:new nt(0)},opacity:{value:1}}]),vertexShader:Qe.shadow_vert,fragmentShader:Qe.shadow_frag}};ri.physical={uniforms:jt([ri.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Ye},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Ye},clearcoatNormalScale:{value:new $e(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Ye},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new Ye},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Ye},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Ye},sheen:{value:0},sheenColor:{value:new nt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Ye},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Ye},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Ye},transmissionSamplerSize:{value:new $e},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Ye},attenuationDistance:{value:0},attenuationColor:{value:new nt(0)},specularColor:{value:new nt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Ye},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Ye},anisotropyVector:{value:new $e},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Ye}}]),vertexShader:Qe.meshphysical_vert,fragmentShader:Qe.meshphysical_frag};var bl={r:0,b:0,g:0},Qx=new Mt,wp=new Ye;wp.set(-1,0,0,0,1,0,0,0,1);function ey(n,e,t,i,s,r){let o=new nt(0),l=s===!0?0:1,h,c,u=null,g=0,a=null;function m(M){let L=M.isScene===!0?M.background:null;if(L&&L.isTexture){let E=M.backgroundBlurriness>0;L=e.get(L,E)}return L}function x(M){let L=!1,E=m(M);E===null?f(o,l):E&&E.isColor&&(f(E,1),L=!0);let P=n.xr.getEnvironmentBlendMode();P==="additive"?t.buffers.color.setClear(0,0,0,1,r):P==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,r),(n.autoClear||L)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function S(M,L){let E=m(L);E&&E.isCubeTexture?(c===void 0&&(c=new Ln(new qs(1,1,1),new ni({name:"BackgroundCubeMaterial",uniforms:ps(ri.backgroundCube.uniforms),vertexShader:ri.backgroundCube.vertexShader,fragmentShader:ri.backgroundCube.fragmentShader,side:un,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(P,C,_){this.matrixWorld.copyPosition(_.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),i.update(c)),c.material.uniforms.envMap.value=E,c.material.uniforms.backgroundBlurriness.value=L.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=L.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(Qx.makeRotationFromEuler(L.backgroundRotation)).transpose(),E.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(wp),c.material.toneMapped=st.getTransfer(E.colorSpace)!==dt,(u!==E||g!==E.version||a!==n.toneMapping)&&(c.material.needsUpdate=!0,u=E,g=E.version,a=n.toneMapping),c.layers.enableAll(),M.unshift(c,c.geometry,c.material,0,0,null)):E&&E.isTexture&&(h===void 0&&(h=new Ln(new Or(2,2),new ni({name:"BackgroundMaterial",uniforms:ps(ri.background.uniforms),vertexShader:ri.background.vertexShader,fragmentShader:ri.background.fragmentShader,side:$i,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),h.geometry.deleteAttribute("normal"),Object.defineProperty(h.material,"map",{get:function(){return this.uniforms.t2D.value}}),i.update(h)),h.material.uniforms.t2D.value=E,h.material.uniforms.backgroundIntensity.value=L.backgroundIntensity,h.material.toneMapped=st.getTransfer(E.colorSpace)!==dt,E.matrixAutoUpdate===!0&&E.updateMatrix(),h.material.uniforms.uvTransform.value.copy(E.matrix),(u!==E||g!==E.version||a!==n.toneMapping)&&(h.material.needsUpdate=!0,u=E,g=E.version,a=n.toneMapping),h.layers.enableAll(),M.unshift(h,h.geometry,h.material,0,0,null))}function f(M,L){M.getRGB(bl,Th(n)),t.buffers.color.setClear(bl.r,bl.g,bl.b,L,r)}function p(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),h!==void 0&&(h.geometry.dispose(),h.material.dispose(),h=void 0)}return{getClearColor:function(){return o},setClearColor:function(M,L=1){o.set(M),l=L,f(o,l)},getClearAlpha:function(){return l},setClearAlpha:function(M){l=M,f(o,l)},render:x,addToRenderList:S,dispose:p}}function ty(n,e){let t=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=a(null),r=s,o=!1;function l(B,Z,K,I,q){let se=!1,F=g(B,I,K,Z);r!==F&&(r=F,c(r.object)),se=m(B,I,K,q),se&&x(B,I,K,q),q!==null&&e.update(q,n.ELEMENT_ARRAY_BUFFER),(se||o)&&(o=!1,E(B,Z,K,I),q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get(q).buffer))}function h(){return n.createVertexArray()}function c(B){return n.bindVertexArray(B)}function u(B){return n.deleteVertexArray(B)}function g(B,Z,K,I){let q=I.wireframe===!0,se=i[Z.id];se===void 0&&(se={},i[Z.id]=se);let F=B.isInstancedMesh===!0?B.id:0,re=se[F];re===void 0&&(re={},se[F]=re);let G=re[K.id];G===void 0&&(G={},re[K.id]=G);let ae=G[q];return ae===void 0&&(ae=a(h()),G[q]=ae),ae}function a(B){let Z=[],K=[],I=[];for(let q=0;q<t;q++)Z[q]=0,K[q]=0,I[q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:Z,enabledAttributes:K,attributeDivisors:I,object:B,attributes:{},index:null}}function m(B,Z,K,I){let q=r.attributes,se=Z.attributes,F=0,re=K.getAttributes();for(let G in re)if(re[G].location>=0){let ne=q[G],Pe=se[G];if(Pe===void 0&&(G==="instanceMatrix"&&B.instanceMatrix&&(Pe=B.instanceMatrix),G==="instanceColor"&&B.instanceColor&&(Pe=B.instanceColor)),ne===void 0||ne.attribute!==Pe||Pe&&ne.data!==Pe.data)return!0;F++}return r.attributesNum!==F||r.index!==I}function x(B,Z,K,I){let q={},se=Z.attributes,F=0,re=K.getAttributes();for(let G in re)if(re[G].location>=0){let ne=se[G];ne===void 0&&(G==="instanceMatrix"&&B.instanceMatrix&&(ne=B.instanceMatrix),G==="instanceColor"&&B.instanceColor&&(ne=B.instanceColor));let Pe={};Pe.attribute=ne,ne&&ne.data&&(Pe.data=ne.data),q[G]=Pe,F++}r.attributes=q,r.attributesNum=F,r.index=I}function S(){let B=r.newAttributes;for(let Z=0,K=B.length;Z<K;Z++)B[Z]=0}function f(B){p(B,0)}function p(B,Z){let K=r.newAttributes,I=r.enabledAttributes,q=r.attributeDivisors;K[B]=1,I[B]===0&&(n.enableVertexAttribArray(B),I[B]=1),q[B]!==Z&&(n.vertexAttribDivisor(B,Z),q[B]=Z)}function M(){let B=r.newAttributes,Z=r.enabledAttributes;for(let K=0,I=Z.length;K<I;K++)Z[K]!==B[K]&&(n.disableVertexAttribArray(K),Z[K]=0)}function L(B,Z,K,I,q,se,F){F===!0?n.vertexAttribIPointer(B,Z,K,q,se):n.vertexAttribPointer(B,Z,K,I,q,se)}function E(B,Z,K,I){S();let q=I.attributes,se=K.getAttributes(),F=Z.defaultAttributeValues;for(let re in se){let G=se[re];if(G.location>=0){let ae=q[re];if(ae===void 0&&(re==="instanceMatrix"&&B.instanceMatrix&&(ae=B.instanceMatrix),re==="instanceColor"&&B.instanceColor&&(ae=B.instanceColor)),ae!==void 0){let ne=ae.normalized,Pe=ae.itemSize,Oe=e.get(ae);if(Oe===void 0)continue;let te=Oe.buffer,Se=Oe.type,Te=Oe.bytesPerElement,Ne=Se===n.INT||Se===n.UNSIGNED_INT||ae.gpuType===Ba;if(ae.isInterleavedBufferAttribute){let Me=ae.data,He=Me.isInterleavedBuffer===!0?Me.stride:Me.itemSize,gt=ae.offset;if(Me.isInstancedInterleavedBuffer||Me.isInstancedBufferAttribute){for(let Be=0;Be<G.locationSize;Be++)p(G.location+Be,Me.meshPerAttribute);B.isInstancedMesh!==!0&&I._maxInstanceCount===void 0&&(I._maxInstanceCount=Me.meshPerAttribute*Me.count)}else for(let Be=0;Be<G.locationSize;Be++)f(G.location+Be);n.bindBuffer(n.ARRAY_BUFFER,te);for(let Be=0;Be<G.locationSize;Be++)L(G.location+Be,Pe/G.locationSize,Se,ne,He*Te,(gt+Pe/G.locationSize*Be)*Te,Ne)}else{if(ae.isInstancedBufferAttribute){for(let Me=0;Me<G.locationSize;Me++)p(G.location+Me,ae.meshPerAttribute);B.isInstancedMesh!==!0&&I._maxInstanceCount===void 0&&(I._maxInstanceCount=ae.meshPerAttribute*ae.count)}else for(let Me=0;Me<G.locationSize;Me++)f(G.location+Me);n.bindBuffer(n.ARRAY_BUFFER,te);for(let Me=0;Me<G.locationSize;Me++)L(G.location+Me,Pe/G.locationSize,Se,ne,Pe*Te,Pe/G.locationSize*Me*Te,Ne)}}else if(F!==void 0){let ne=F[re];if(ne!==void 0)switch(ne.length){case 2:n.vertexAttrib2fv(G.location,ne);break;case 3:n.vertexAttrib3fv(G.location,ne);break;case 4:n.vertexAttrib4fv(G.location,ne);break;default:n.vertexAttrib1fv(G.location,ne)}}}}M()}function P(){X();for(let B in i){let Z=i[B];for(let K in Z){let I=Z[K];for(let q in I){let se=I[q];for(let F in se)u(se[F].object),delete se[F];delete I[q]}}delete i[B]}}function C(B){if(i[B.id]===void 0)return;let Z=i[B.id];for(let K in Z){let I=Z[K];for(let q in I){let se=I[q];for(let F in se)u(se[F].object),delete se[F];delete I[q]}}delete i[B.id]}function _(B){for(let Z in i){let K=i[Z];for(let I in K){let q=K[I];if(q[B.id]===void 0)continue;let se=q[B.id];for(let F in se)u(se[F].object),delete se[F];delete q[B.id]}}}function w(B){for(let Z in i){let K=i[Z],I=B.isInstancedMesh===!0?B.id:0,q=K[I];if(q!==void 0){for(let se in q){let F=q[se];for(let re in F)u(F[re].object),delete F[re];delete q[se]}delete K[I],Object.keys(K).length===0&&delete i[Z]}}}function X(){O(),o=!0,r!==s&&(r=s,c(r.object))}function O(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:l,reset:X,resetDefaultState:O,dispose:P,releaseStatesOfGeometry:C,releaseStatesOfObject:w,releaseStatesOfProgram:_,initAttributes:S,enableAttribute:f,disableUnusedAttributes:M}}function ny(n,e,t){let i;function s(h){i=h}function r(h,c){n.drawArrays(i,h,c),t.update(c,i,1)}function o(h,c,u){u!==0&&(n.drawArraysInstanced(i,h,c,u),t.update(c,i,u))}function l(h,c,u){if(u===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,h,0,c,0,u);let a=0;for(let m=0;m<u;m++)a+=c[m];t.update(a,i,1)}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=l}function iy(n,e,t,i){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){let _=e.get("EXT_texture_filter_anisotropic");s=n.getParameter(_.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(_){return!(_!==Zn&&i.convert(_)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function l(_){let w=_===Yn&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(_!==gn&&_!==qn&&!w&&i.convert(_)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE))}function h(_){if(_==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";_="mediump"}return _==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",u=h(c);u!==c&&(ke("WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let g=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),a=t.logarithmicDepthBuffer===!0&&g===!1;t.reversedDepthBuffer===!0&&g===!1&&ke("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),t.logarithmicDepthBuffer===!0&&g===!0&&ke("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let m=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),x=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),S=n.getParameter(n.MAX_TEXTURE_SIZE),f=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),p=n.getParameter(n.MAX_VERTEX_ATTRIBS),M=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),L=n.getParameter(n.MAX_VARYING_VECTORS),E=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),P=n.getParameter(n.MAX_SAMPLES),C=n.getParameter(n.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:h,textureFormatReadable:o,textureTypeReadable:l,precision:c,logarithmicDepthBuffer:a,reversedDepthBuffer:g,maxTextures:m,maxVertexTextures:x,maxTextureSize:S,maxCubemapSize:f,maxAttributes:p,maxVertexUniforms:M,maxVaryings:L,maxFragmentUniforms:E,maxSamples:P,samples:C}}function sy(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Mn,l=new Ye,h={value:null,needsUpdate:!1};this.uniform=h,this.numPlanes=0,this.numIntersection=0,this.init=function(g,a){let m=g.length!==0||a||i!==0||s;return s=a,i=g.length,m},this.beginShadows=function(){r=!0,u(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(g,a){t=u(g,a,0)},this.setState=function(g,a,m){let x=g.clippingPlanes,S=g.clipIntersection,f=g.clipShadows,p=n.get(g);if(!s||x===null||x.length===0||r&&!f)r?u(null):c();else{let M=r?0:i,L=M*4,E=p.clippingState||null;h.value=E,E=u(x,a,L,m);for(let P=0;P!==L;++P)E[P]=t[P];p.clippingState=E,this.numIntersection=S?this.numPlanes:0,this.numPlanes+=M}};function c(){h.value!==t&&(h.value=t,h.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function u(g,a,m,x){let S=g!==null?g.length:0,f=null;if(S!==0){if(f=h.value,x!==!0||f===null){let p=m+S*4,M=a.matrixWorldInverse;l.getNormalMatrix(M),(f===null||f.length<p)&&(f=new Float32Array(p));for(let L=0,E=m;L!==S;++L,E+=4)o.copy(g[L]).applyMatrix4(M,l),o.normal.toArray(f,E),f[E+3]=o.constant}h.value=f,h.needsUpdate=!0}return e.numPlanes=S,e.numIntersection=0,f}}var to=class extends An{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];this.texture=new Dr(s),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new qs(5,5,5),r=new ni({name:"CubemapFromEquirect",uniforms:ps(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:un,blending:hs});r.uniforms.tEquirect.value=t;let o=new Ln(s,r),l=t.minFilter;return t.minFilter===wi&&(t.minFilter=hn),new Ys(1,10,this).update(e,o),t.minFilter=l,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,i=!0,s=!0){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},np=256,ry=3,oy=20,Ap=256,Ep=16,ay=3,ly=new V,cy=new nt,Ml=class n{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new Ys(1,10,null),this._boxMesh=new Ln(new qs(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,i=.1,s=100,r={}){let{size:o=256,position:l=ly}=r,h=this._renderer;this._setSize(o);let c=this._allocateTarget(),u=this._getSourceTarget(!0);t>0&&(u.texture.mipmapsAutoUpdate=!1);let g=h.autoClear,a=h.autoClearColor,m=h.autoClearDepth,x=h.autoClearStencil,S=e.background;h.autoClear=!0,h.autoClearColor=!0,h.autoClearDepth=!0,h.autoClearStencil=!0,S===null&&(e.background=h.getClearColor(cy));let f=new Ys(i,s,u);return f.position.copy(l),f.update(h,e),h.autoClear=g,h.autoClearColor=a,h.autoClearDepth=m,h.autoClearStencil=x,e.background=S,t>0&&(u.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=rp(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=sp(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(np,wh(e))}_fromTexture(e,t){e.mapping===ds||e.mapping===js?this._setSize(e.image.length===0?np:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let i=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(i),i}_allocateTarget(){let e=this._cubeSize,t=ip(e,!1,!1),i=Math.log2(e)-ry;for(let s=0;s<=i;s++)t.texture.mipmaps.push({width:e>>s,height:e>>s});return t.texture.name="PMREM",t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,i=this._sourceTarget;return(i===null||i.width!==t||e&&i.depthBuffer===!1)&&(i!==null&&i.dispose(),this._sourceTarget=ip(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,i){let s=this._boxMesh,r=this._cubeCamera;s.material=i,r.renderTarget=e,r.activeMipmapLevel=t;let o=e.width>>t;e.viewport.set(0,0,o,o),r.update(this._renderer,s),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===ds||e.mapping===js?(this._cubemapMaterial===null&&(this._cubemapMaterial=rp()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=sp()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(e){this._ggxMaterial===null&&(this._ggxMaterial=hy(),this._integrationMaterial=uy());let t=this._cubeSize,i=e.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(t/Ep);for(let o=0;o<=i;o++){let l=n.lodToRoughness(o,i);if(o>i-ay)r.roughness.value=l,this._renderCube(e,o,this._integrationMaterial);else{let h=l>0?Math.log2(t)+.5*Math.log2(6/(Ap*Math.pow(l,4)))+.5:0;s.roughness.value=l,s.lodBias.value=h,this._renderCube(e,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=dy());let i=this._blurMaterial,s=i.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._renderCube(e,0,i),s.envMap.value=e.texture,this._renderCube(r,0,i)}};function ip(n,e,t){return new to(n,{minFilter:wi,generateMipmaps:e,type:Yn,colorSpace:wr,depthBuffer:t})}function no(n,e,t){return new ni({name:n,uniforms:e,vertexShader:Qe.cube_vert,fragmentShader:t,side:un,blending:hs,depthTest:!1,depthWrite:!1})}function hy(){return no("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${Ap}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function uy(){return no("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Ep}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function dy(){return no("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${oy}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function sp(){return no("PMREMEquirectangularToCubemap",{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function rp(){return no("PMREMCubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function fy(n){let e=new WeakMap,t=new WeakMap,i=null;function s(a,m=!1){return a==null?null:m?o(a):r(a)}function r(a){if(a&&a.isTexture){let m=a.mapping;if(m===Ua||m===Oa)if(e.has(a)){let x=e.get(a).texture;return l(x,a.mapping)}else{let x=a.image;if(x&&x.height>0){let S=new to(x.height);return S.fromEquirectangularTexture(n,a),e.set(a,S),a.addEventListener("dispose",c),l(S.texture,a.mapping)}else return null}}return a}function o(a){if(a&&a.isTexture&&a.isPMREMTexture!==!0){let m=a.mapping,x=m===Ua||m===Oa,S=m===ds||m===js;if(x||S){let f=t.get(a),p=f!==void 0?f.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==p)return i===null&&(i=new Ml(n)),f=x?i.fromEquirectangular(a,f):i.fromCubemap(a,f),f.texture.pmremVersion=a.pmremVersion,t.set(a,f),f.texture;if(f!==void 0)return f.texture;{let M=a.image;return x&&M&&M.height>0||S&&M&&h(M)?(i===null&&(i=new Ml(n)),f=x?i.fromEquirectangular(a):i.fromCubemap(a),f.texture.pmremVersion=a.pmremVersion,t.set(a,f),a.addEventListener("dispose",u),f.texture):null}}}return a}function l(a,m){return m===Ua?a.mapping=ds:m===Oa&&(a.mapping=js),a}function h(a){let m=0,x=6;for(let S=0;S<x;S++)a[S]!==void 0&&m++;return m===x}function c(a){let m=a.target;m.removeEventListener("dispose",c);let x=e.get(m);x!==void 0&&(e.delete(m),x.dispose())}function u(a){let m=a.target;m.removeEventListener("dispose",u);let x=t.get(m);x!==void 0&&(t.delete(m),x.dispose())}function g(){e=new WeakMap,t=new WeakMap,i!==null&&(i.dispose(),i=null)}return{get:s,dispose:g}}function py(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s=n.getExtension(i);return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(i){let s=t(i);return s===null&&vr("WebGLRenderer: "+i+" extension not supported."),s}}}function my(n,e,t,i){let s={},r=new WeakMap,o=new FinalizationRegistry(x=>delete s[x]);function l(x){h(x.target)}function h(x){x.index!==null&&e.remove(x.index);for(let f in x.attributes)e.remove(x.attributes[f]);x.removeEventListener("dispose",l),delete s[x.id],o.unregister(x);let S=r.get(x);S&&(e.remove(S),r.delete(x)),i.releaseStatesOfGeometry(x),x.isInstancedBufferGeometry===!0&&delete x._maxInstanceCount,t.memory.geometries--}function c(x,S){return s[S.id]!==void 0||(S.addEventListener("dispose",l),s[S.id]=new WeakRef(S),o.register(S,S.id,S),t.memory.geometries++),S}function u(x){let S=x.attributes;for(let f in S)e.update(S[f],n.ARRAY_BUFFER)}function g(x){let S=x.index,f=x.attributes.position,p=0;if(f===void 0)return;let M=S!==null?S.array.length:f.array.length/3-1,L=f.count>=65535?Ir:Pr,E=new L(Math.ceil(M/3)*6,1),P=E.array;if(S!==null){let _=S.array;p=S.version;for(let w=0,X=0;w<M;w+=3){let O=_[w+0],B=_[w+1],Z=_[w+2];P[X++]=O,P[X++]=B,P[X++]=B,P[X++]=Z,P[X++]=Z,P[X++]=O}}else{p=f.version;for(let _=0,w=0;_<M;_+=3){let X=_+0,O=_+1,B=_+2;P[w++]=X,P[w++]=O,P[w++]=O,P[w++]=B,P[w++]=B,P[w++]=X}}E.version=p;let C=r.get(x);C&&e.remove(C),r.set(x,E)}function a(x){let S=r.get(x);if(S){let f=x.index;f!==null&&S.version<f.version&&g(x)}else g(x);return r.get(x)}function m(){for(let x in s){let S=s[x].deref();S!==void 0&&h(S)}}return{get:c,update:u,getWireframeAttribute:a,dispose:m}}function gy(n,e,t){let i;function s(g){i=g}let r,o;function l(g){r=g.type,o=g.bytesPerElement}function h(g,a){n.drawElements(i,a,r,g*o),t.update(a,i,1)}function c(g,a,m){m!==0&&(n.drawElementsInstanced(i,a,r,g*o,m),t.update(a,i,m))}function u(g,a,m){if(m===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,a,0,r,g,0,m);let S=0;for(let f=0;f<m;f++)S+=a[f];t.update(S,i,1)}this.setMode=s,this.setIndex=l,this.render=h,this.renderInstances=c,this.renderMultiDraw=u}function _y(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,l){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=l*(r/3);break;case n.LINES:t.lines+=l*(r/2);break;case n.LINE_STRIP:t.lines+=l*(r-1);break;case n.LINE_LOOP:t.lines+=l*r;break;case n.POINTS:t.points+=l*r;break;default:Xe("WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function xy(n,e,t){let i=new WeakMap,s=new wt;function r(o,l,h){let c=o.morphTargetInfluences,u=l.morphAttributes.position||l.morphAttributes.normal||l.morphAttributes.color,g=u!==void 0?u.length:0,a=i.get(l);if(a===void 0||a.count!==g){let X=function(){_.dispose(),i.delete(l),l.removeEventListener("dispose",X)};a!==void 0&&a.texture.dispose();let m=l.morphAttributes.position!==void 0,x=l.morphAttributes.normal!==void 0,S=l.morphAttributes.color!==void 0,f=l.morphAttributes.position||[],p=l.morphAttributes.normal||[],M=l.morphAttributes.color||[],L=0;m===!0&&(L=1),x===!0&&(L=2),S===!0&&(L=3);let E=l.attributes.position.count*L,P=1;E>e.maxTextureSize&&(P=Math.ceil(E/e.maxTextureSize),E=e.maxTextureSize);let C=new Float32Array(E*P*4*g),_=new Tr(C,E,P,g);_.type=qn,_.needsUpdate=!0;let w=L*4;for(let O=0;O<g;O++){let B=f[O],Z=p[O],K=M[O],I=E*P*4*O;for(let q=0;q<B.count;q++){let se=q*w;m===!0&&(s.fromBufferAttribute(B,q),C[I+se+0]=s.x,C[I+se+1]=s.y,C[I+se+2]=s.z,C[I+se+3]=0),x===!0&&(s.fromBufferAttribute(Z,q),C[I+se+4]=s.x,C[I+se+5]=s.y,C[I+se+6]=s.z,C[I+se+7]=0),S===!0&&(s.fromBufferAttribute(K,q),C[I+se+8]=s.x,C[I+se+9]=s.y,C[I+se+10]=s.z,C[I+se+11]=K.itemSize===4?s.w:1)}}a={count:g,texture:_,size:new $e(E,P)},i.set(l,a),l.addEventListener("dispose",X)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)h.getUniforms().setValue(n,"morphTexture",o.morphTexture,t);else{let m=0;for(let S=0;S<c.length;S++)m+=c[S];let x=l.morphTargetsRelative?1:1-m;h.getUniforms().setValue(n,"morphTargetBaseInfluence",x),h.getUniforms().setValue(n,"morphTargetInfluences",c)}h.getUniforms().setValue(n,"morphTargetsTexture",a.texture,t),h.getUniforms().setValue(n,"morphTargetsTextureSize",a.size)}return{update:r}}function yy(n,e,t,i,s){let r=new WeakMap;function o(c){let u=s.render.frame,g=c.geometry,a=e.get(c,g);if(r.get(a)!==u&&(e.update(a),r.set(a,u)),c.isInstancedMesh&&(c.hasEventListener("dispose",h)===!1&&c.addEventListener("dispose",h),r.get(c)!==u&&(t.update(c.instanceMatrix,n.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,n.ARRAY_BUFFER),r.set(c,u))),c.isSkinnedMesh){let m=c.skeleton;r.get(m)!==u&&(m.update(),r.set(m,u))}return a}function l(){r=new WeakMap}function h(c){let u=c.target;u.removeEventListener("dispose",h),i.releaseStatesOfObject(u),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:o,dispose:l}}var vy={[ih]:"LINEAR_TONE_MAPPING",[sh]:"REINHARD_TONE_MAPPING",[rh]:"CINEON_TONE_MAPPING",[oh]:"ACES_FILMIC_TONE_MAPPING",[lh]:"AGX_TONE_MAPPING",[ch]:"NEUTRAL_TONE_MAPPING",[ah]:"CUSTOM_TONE_MAPPING"};function by(n,e,t,i,s,r){let o=new An(e,t,{type:n,depthBuffer:s,stencilBuffer:r,samples:i?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),l=null,h=null,c=null,u=new mn;u.setAttribute("position",new fn([-1,3,0,-1,-1,0,3,-1,0],3)),u.setAttribute("uv",new fn([0,2,0,0,2,0],2));let g=new va({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),a=new Ln(u,g),m=new Gr(-1,1,1,-1,0,1),x=null,S=null,f=!1,p,M=null,L=[],E=!1;this.setSize=function(P,C){o.setSize(P,C),l!==null&&l.setSize(P,C),h!==null&&h.setSize(P,C);for(let _=0;_<L.length;_++){let w=L[_];w.setSize&&w.setSize(P,C)}},this.setEffects=function(P){L=P,E=L.length>0&&L[0].isRenderPass===!0;let C=o.width,_=o.height;L.length>0&&l===null&&(l=new An(C,_,{type:Yn,depthBuffer:!1,stencilBuffer:!1}),h=new An(C,_,{type:Yn,depthBuffer:!1,stencilBuffer:!1}));let w=s===!0&&L.some(X=>X.needsDepthTexture===!0);w!==(o.depthTexture!==null)&&(w===!0&&c===null&&(c=new Mi(C,_),r===!0&&(c.format=Ai,c.type=fs)),o.dispose(),o.depthTexture=w?c:null,o.resolveDepthBuffer=w,o.storeMultisampledDepthBuffer=w);for(let X=0;X<L.length;X++){let O=L[X];O.setSize&&O.setSize(C,_),w&&O.needsDepthTexture===!0&&O.setDepthTexture&&O.setDepthTexture(c)}},this.begin=function(P,C){if(f||P.toneMapping===ii&&L.length===0)return!1;if(M=C,C!==null){let _=C.width,w=C.height;(o.width!==_||o.height!==w)&&this.setSize(_,w)}return E===!1&&P.setRenderTarget(o),p=P.toneMapping,P.toneMapping=ii,!0},this.hasRenderPass=function(){return E},this.end=function(P,C){P.toneMapping=p,f=!0;let _=o,w=l;for(let X=0;X<L.length;X++){let O=L[X];O.enabled!==!1&&(O.render(P,w,_,C),O.needsSwap!==!1&&(_=w,w=w===l?h:l))}if(x!==P.outputColorSpace||S!==P.toneMapping){x=P.outputColorSpace,S=P.toneMapping,g.defines={},st.getTransfer(x)===dt&&(g.defines.SRGB_TRANSFER="");let X=vy[S];X&&(g.defines[X]=""),g.needsUpdate=!0}g.uniforms.tDiffuse.value=_.texture,P.setRenderTarget(M),P.render(a,m),M=null,f=!1},this.isCompositing=function(){return f},this.dispose=function(){o.dispose(),l!==null&&l.dispose(),h!==null&&h.dispose(),u.dispose(),g.dispose()}}var Tp=new pn,Rp=new Mi(1,1),Cp=new Nr(1),Pp=new Tr,Ip=new fa,Lp=new Dr,op=[],ap=[],lp=new Float32Array(16),cp=new Float32Array(9),hp=new Float32Array(4);function nr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=op[s];if(r===void 0&&(r=new Float32Array(s),op[s]=r),e!==0){i.toArray(r,0);for(let o=1,l=0;o!==e;++o)l+=t,n[o].toArray(r,l)}return r}function Ft(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Bt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Al(n,e){let t=ap[e];t===void 0&&(t=new Int32Array(e),ap[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function Sy(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function My(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;n.uniform2fv(this.addr,e),Bt(t,e)}}function wy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Ft(t,e))return;n.uniform3fv(this.addr,e),Bt(t,e)}}function Ay(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;n.uniform4fv(this.addr,e),Bt(t,e)}}function Ey(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ft(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Bt(t,e)}else{if(Ft(t,i))return;hp.set(i),n.uniformMatrix2fv(this.addr,!1,hp),Bt(t,i)}}function Ty(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ft(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Bt(t,e)}else{if(Ft(t,i))return;cp.set(i),n.uniformMatrix3fv(this.addr,!1,cp),Bt(t,i)}}function Ry(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ft(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Bt(t,e)}else{if(Ft(t,i))return;lp.set(i),n.uniformMatrix4fv(this.addr,!1,lp),Bt(t,i)}}function Cy(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function Py(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;n.uniform2iv(this.addr,e),Bt(t,e)}}function Iy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ft(t,e))return;n.uniform3iv(this.addr,e),Bt(t,e)}}function Ly(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;n.uniform4iv(this.addr,e),Bt(t,e)}}function Dy(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function Ny(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;n.uniform2uiv(this.addr,e),Bt(t,e)}}function Uy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ft(t,e))return;n.uniform3uiv(this.addr,e),Bt(t,e)}}function Oy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;n.uniform4uiv(this.addr,e),Bt(t,e)}}function El(n){return n.version===0&&(n.compareFunction=vh,n.needsUpdate=!0),n}function Fy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_2D_SHADOW?r=El(Rp):r=Tp,t.setTexture2D(e||r,s)}function By(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Ip,s)}function ky(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_CUBE_SHADOW?r=El(Cp):r=Lp,t.setTextureCube(e||r,s)}function zy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Pp,s)}function Vy(n){switch(n){case 5126:return Sy;case 35664:return My;case 35665:return wy;case 35666:return Ay;case 35674:return Ey;case 35675:return Ty;case 35676:return Ry;case 5124:case 35670:return Cy;case 35667:case 35671:return Py;case 35668:case 35672:return Iy;case 35669:case 35673:return Ly;case 5125:return Dy;case 36294:return Ny;case 36295:return Uy;case 36296:return Oy;case 35678:case 36198:case 36298:case 36306:case 35682:return Fy;case 35679:case 36299:case 36307:return By;case 35680:case 36300:case 36308:case 36293:return ky;case 36289:case 36303:case 36311:case 36292:return zy}}function Gy(n,e){n.uniform1fv(this.addr,e)}function Hy(n,e){let t=nr(e,this.size,2);n.uniform2fv(this.addr,t)}function Wy(n,e){let t=nr(e,this.size,3);n.uniform3fv(this.addr,t)}function Xy(n,e){let t=nr(e,this.size,4);n.uniform4fv(this.addr,t)}function $y(n,e){let t=nr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function qy(n,e){let t=nr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function Yy(n,e){let t=nr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function Zy(n,e){n.uniform1iv(this.addr,e)}function Jy(n,e){n.uniform2iv(this.addr,e)}function Ky(n,e){n.uniform3iv(this.addr,e)}function jy(n,e){n.uniform4iv(this.addr,e)}function Qy(n,e){n.uniform1uiv(this.addr,e)}function ev(n,e){n.uniform2uiv(this.addr,e)}function tv(n,e){n.uniform3uiv(this.addr,e)}function nv(n,e){n.uniform4uiv(this.addr,e)}function iv(n,e,t){let i=this.cache,s=e.length,r=Al(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),Bt(i,r));let o;this.type===n.SAMPLER_2D_SHADOW?o=El(Rp):o=Tp;for(let l=0;l!==s;++l)t.setTexture2D(e[l]||o,r[l])}function sv(n,e,t){let i=this.cache,s=e.length,r=Al(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),Bt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Ip,r[o])}function rv(n,e,t){let i=this.cache,s=e.length,r=Al(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),Bt(i,r));let o;this.type===n.SAMPLER_CUBE_SHADOW?o=El(Cp):o=Lp;for(let l=0;l!==s;++l)t.setTextureCube(e[l]||o,r[l])}function ov(n,e,t){let i=this.cache,s=e.length,r=Al(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),Bt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Pp,r[o])}function av(n){switch(n){case 5126:return Gy;case 35664:return Hy;case 35665:return Wy;case 35666:return Xy;case 35674:return $y;case 35675:return qy;case 35676:return Yy;case 5124:case 35670:return Zy;case 35667:case 35671:return Jy;case 35668:case 35672:return Ky;case 35669:case 35673:return jy;case 5125:return Qy;case 36294:return ev;case 36295:return tv;case 36296:return nv;case 35678:case 36198:case 36298:case 36306:case 35682:return iv;case 35679:case 36299:case 36307:return sv;case 35680:case 36300:case 36308:case 36293:return rv;case 36289:case 36303:case 36311:case 36292:return ov}}var Dh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=Vy(t.type)}},Nh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=av(t.type)}},Uh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let l=s[r];l.setValue(e,t[l.id],i)}}},Ih=/(\w+)(\])?(\[|\.)?/g;function up(n,e){n.seq.push(e),n.map[e.id]=e}function lv(n,e,t){let i=n.name,s=i.length;for(Ih.lastIndex=0;;){let r=Ih.exec(i),o=Ih.lastIndex,l=r[1],h=r[2]==="]",c=r[3];if(h&&(l=l|0),c===void 0||c==="["&&o+2===s){up(t,c===void 0?new Dh(l,n,e):new Nh(l,n,e));break}else{let g=t.map[l];g===void 0&&(g=new Uh(l),up(t,g)),t=g}}}var tr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let o=0;o<i;++o){let l=e.getActiveUniform(t,o),h=e.getUniformLocation(t,l.name);lv(l,h,this)}let s=[],r=[];for(let o of this.seq)o.type===e.SAMPLER_2D_SHADOW||o.type===e.SAMPLER_CUBE_SHADOW||o.type===e.SAMPLER_2D_ARRAY_SHADOW?s.push(o):r.push(o);s.length>0&&(this.seq=s.concat(r))}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let l=t[r],h=i[l.id];h.needsUpdate!==!1&&l.setValue(e,h.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function dp(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var cv=37297,hv=0;function uv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let l=o+1;i.push(`${l===e?">":" "} ${l}: ${t[o]}`)}return i.join(`
`)}var fp=new Ye;function dv(n){st._getMatrix(fp,st.workingColorSpace,n);let e=`mat3( ${fp.elements.map(t=>t.toFixed(4))} )`;switch(st.getTransfer(n)){case Ar:return[e,"LinearTransferOETF"];case dt:return[e,"sRGBTransferOETF"];default:return ke("WebGLProgram: Unsupported color space: ",n),[e,"LinearTransferOETF"]}}function pp(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),r=(n.getShaderInfoLog(e)||"").trim();if(i&&r==="")return"";let o=/ERROR: 0:(\d+)/.exec(r);if(o){let l=parseInt(o[1]);return t.toUpperCase()+`

`+r+`

`+uv(n.getShaderSource(e),l)}else return r}function fv(n,e){let t=dv(e);return[`vec4 ${n}( vec4 value ) {`,`	return ${t[1]}( vec4( ${t[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var pv={[ih]:"Linear",[sh]:"Reinhard",[rh]:"Cineon",[oh]:"ACESFilmic",[lh]:"AgX",[ch]:"Neutral",[ah]:"Custom"};function mv(n,e){let t=pv[e];return t===void 0?(ke("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+n+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Sl=new V;function gv(){st.getLuminanceCoefficients(Sl);let n=Sl.x.toFixed(4),e=Sl.y.toFixed(4),t=Sl.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${n}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function _v(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(eo).join(`
`)}function xv(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function yv(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,l=1;r.type===n.FLOAT_MAT2&&(l=2),r.type===n.FLOAT_MAT3&&(l=3),r.type===n.FLOAT_MAT4&&(l=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:l}}return t}function eo(n){return n!==""}function mp(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,e.numLightProbeGrids)}function gp(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var vv=/^[ \t]*#include +<([\w\d./]+)>/gm;function Oh(n){return n.replace(vv,bv)}function bv(n,e){let t=Qe[e];if(t===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">");return Oh(t)}var Sv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function _p(n){return n.replace(Sv,Mv)}function Mv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function xp(n){let e=`precision ${n.precision} float;
	precision ${n.precision} int;
	precision ${n.precision} sampler2D;
	precision ${n.precision} samplerCube;
	precision ${n.precision} sampler3D;
	precision ${n.precision} sampler2DArray;
	precision ${n.precision} sampler2DShadow;
	precision ${n.precision} samplerCubeShadow;
	precision ${n.precision} sampler2DArrayShadow;
	precision ${n.precision} isampler2D;
	precision ${n.precision} isampler3D;
	precision ${n.precision} isamplerCube;
	precision ${n.precision} isampler2DArray;
	precision ${n.precision} usampler2D;
	precision ${n.precision} usampler3D;
	precision ${n.precision} usamplerCube;
	precision ${n.precision} usampler2DArray;
	`;return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}var wv={[Xr]:"SHADOWMAP_TYPE_PCF",[Js]:"SHADOWMAP_TYPE_VSM"};function Av(n){return wv[n.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var Ev={[js]:"ENVMAP_MODE_REFRACTION"};function Tv(n){return n.envMap===!1?"ENVMAP_MODE_REFLECTION":Ev[n.envMapMode]||"ENVMAP_MODE_REFLECTION"}var Rv={[nh]:"ENVMAP_BLENDING_MULTIPLY",[Nf]:"ENVMAP_BLENDING_MIX",[Uf]:"ENVMAP_BLENDING_ADD"};function Cv(n){return n.envMap===!1?"ENVMAP_BLENDING_NONE":Rv[n.combine]||"ENVMAP_BLENDING_NONE"}function Pv(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,l=t.fragmentShader,h=Av(t),c=t.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",u=Tv(t),g=Cv(t),a=_v(t),m=xv(r),x=s.createProgram(),S,f,p=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(S=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m].filter(eo).join(`
`),S.length>0&&(S+=`
`),f=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m].filter(eo).join(`
`),f.length>0&&(f+=`
`)):(S=[xp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+t.diffuseRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+h:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(eo).join(`
`),f=[xp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+u:"",t.envMap?"#define "+g:"",t.envMapPMREM?"#define ENVMAP_MAX_LOD "+t.envMapMaxLod+".0":"",t.envMapPMREM?"#define ENVMAP_SIZE "+t.envMapSize+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+h:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==ii?"#define TONE_MAPPING":"",t.toneMapping!==ii?Qe.tonemapping_pars_fragment:"",t.toneMapping!==ii?mv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",Qe.colorspace_pars_fragment,fv("linearToOutputTexel",t.outputColorSpace),gv(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(eo).join(`
`)),o=Oh(o),o=mp(o,t),o=gp(o,t),l=Oh(l),l=mp(l,t),l=gp(l,t),o=_p(o),l=_p(l),t.isRawShaderMaterial!==!0&&(p=`#version 300 es
`,S=[a,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+S,f=["#define varying in",t.glslVersion===bh?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===bh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+f);let M=p+S+o,L=p+f+l,E=dp(s,s.VERTEX_SHADER,M),P=dp(s,s.FRAGMENT_SHADER,L);s.attachShader(x,E),s.attachShader(x,P),t.index0AttributeName!==void 0?s.bindAttribLocation(x,0,t.index0AttributeName):t.hasPositionAttribute===!0&&s.bindAttribLocation(x,0,"position"),s.linkProgram(x);function C(O){if(n.debug.checkShaderErrors){let B=s.getProgramInfoLog(x)||"",Z=s.getShaderInfoLog(E)||"",K=s.getShaderInfoLog(P)||"",I=B.trim(),q=Z.trim(),se=K.trim(),F=!0,re=!0;if(s.getProgramParameter(x,s.LINK_STATUS)===!1)if(F=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,x,E,P);else{let G=pp(s,E,"vertex"),ae=pp(s,P,"fragment");Xe("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(x,s.VALIDATE_STATUS)+`

Material Name: `+O.name+`
Material Type: `+O.type+`

Program Info Log: `+I+`
`+G+`
`+ae)}else I!==""?ke("WebGLProgram: Program Info Log:",I):(q===""||se==="")&&(re=!1);re&&(O.diagnostics={runnable:F,programLog:I,vertexShader:{log:q,prefix:S},fragmentShader:{log:se,prefix:f}})}s.deleteShader(E),s.deleteShader(P),_=new tr(s,x),w=yv(s,x)}let _;this.getUniforms=function(){return _===void 0&&C(this),_};let w;this.getAttributes=function(){return w===void 0&&C(this),w};let X=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return X===!1&&(X=s.getProgramParameter(x,cv)),X},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(x),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=hv++,this.cacheKey=e,this.usedTimes=1,this.program=x,this.vertexShader=E,this.fragmentShader=P,this}var Iv=0,Fh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,i){let s=this._getShaderCacheForMaterial(e);return s.has(t)===!1&&(s.add(t),t.usedTimes++),s.has(i)===!1&&(s.add(i),i.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Bh(e),t.set(e,i)),i}},Bh=class{constructor(e){this.id=Iv++,this.code=e,this.usedTimes=0}};function Lv(n){return n===qi||n===Kr||n===jr}function Dv(n,e,t,i,s,r){let o=new Rr,l=new Fh,h=new Set,c=[],u=new Map,g=i.logarithmicDepthBuffer,a={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function m(_){return h.add(_),_===0?"uv":`uv${_}`}function x(_,w,X,O,B,Z){let K=O.fog,I=B.geometry,q=_.isMeshStandardMaterial||_.isMeshLambertMaterial||_.isMeshPhongMaterial?O.environment:null,se=_.isMeshStandardMaterial||_.isMeshLambertMaterial&&!_.envMap||_.isMeshPhongMaterial&&!_.envMap,F=e.get(_.envMap||q,se),re=a[_.type],G=i.precision;_.precision!==null&&(G=i.getMaxPrecision(_.precision),G!==_.precision&&ke("WebGLProgram.getParameters:",_.precision,"not supported, using",G,"instead."));let ae=I.morphAttributes.position||I.morphAttributes.normal||I.morphAttributes.color,ne=ae!==void 0?ae.length:0,Pe=0;I.morphAttributes.position!==void 0&&(Pe=1),I.morphAttributes.normal!==void 0&&(Pe=2),I.morphAttributes.color!==void 0&&(Pe=3);let Oe,te,Se,Te;if(re){let we=ri[re];Oe=we.vertexShader,te=we.fragmentShader}else{Oe=_.vertexShader,te=_.fragmentShader;let we=l.getVertexShaderStage(_),rt=l.getFragmentShaderStage(_);l.update(_,we,rt),Se=we.id,Te=rt.id}let Ne=n.getRenderTarget(),Me=n.state.buffers.depth.getReversed(),He=B.isInstancedMesh===!0,gt=B.isBatchedMesh===!0,Be=!!_.map,at=!!_.matcap,ot=!!F,je=ot&&F.isPMREMTexture===!0,Ct=!!_.aoMap,Et=!!_.lightMap,zt=!!_.bumpMap&&_.wireframe===!1,_t=!!_.normalMap,Nt=!!_.displacementMap,Pt=!!_.emissiveMap,Yt=!!_.metalnessMap,en=!!_.roughnessMap,Xt=_.anisotropy>0,k=_.clearcoat>0,tn=_.diffuseRoughness>0,pt=_.dispersion>0,mt=_.retroreflectivity>0,de=_.iridescence>0,vt=_.sheen>0,Fe=_.transmission>0,We=Xt&&!!_.anisotropyMap,A=k&&!!_.clearcoatMap,y=k&&!!_.clearcoatNormalMap,H=k&&!!_.clearcoatRoughnessMap,ce=tn&&!!_.diffuseRoughnessMap,Q=de&&!!_.iridescenceMap,fe=de&&!!_.iridescenceThicknessMap,ye=vt&&!!_.sheenColorMap,ie=vt&&!!_.sheenRoughnessMap,ee=!!_.specularMap,ge=!!_.specularColorMap,R=!!_.specularIntensityMap,oe=Fe&&!!_.transmissionMap,j=Fe&&!!_.thicknessMap,pe=!!_.gradientMap,ue=!!_.alphaMap,me=_.alphaTest>0,Ce=!!_.alphaHash,qe=!!_.extensions,he=ii;_.toneMapped&&(Ne===null||Ne.isXRRenderTarget===!0)&&(he=n.toneMapping);let Ue=je?F.isCompressedCubeTexture?F.image[0].mipmaps:F.mipmaps:null,ze={shaderID:re,shaderType:_.type,shaderName:_.name,vertexShader:Oe,fragmentShader:te,defines:_.defines,customVertexShaderID:Se,customFragmentShaderID:Te,isRawShaderMaterial:_.isRawShaderMaterial===!0,glslVersion:_.glslVersion,precision:G,batching:gt,batchingColor:gt&&B._colorsTexture!==null,instancing:He,instancingColor:He&&B.instanceColor!==null,instancingMorph:He&&B.morphTexture!==null,outputColorSpace:Ne===null?n.outputColorSpace:Ne.isXRRenderTarget===!0?Ne.texture.colorSpace:st.workingColorSpace,alphaToCoverage:!!_.alphaToCoverage,map:Be,matcap:at,envMap:ot,envMapMode:ot&&F.mapping,envMapPMREM:je,envMapMaxLod:je?Ue.length-1:null,envMapSize:je?Ue[0].width:null,aoMap:Ct,lightMap:Et,bumpMap:zt,normalMap:_t,displacementMap:Nt,emissiveMap:Pt,normalMapObjectSpace:_t&&_.normalMapType===Bf,normalMapTangentSpace:_t&&_.normalMapType===vl,packedNormalMap:_t&&_.normalMapType===vl&&Lv(_.normalMap.format),metalnessMap:Yt,roughnessMap:en,anisotropy:Xt,anisotropyMap:We,clearcoat:k,clearcoatMap:A,clearcoatNormalMap:y,clearcoatRoughnessMap:H,diffuseRoughness:tn,diffuseRoughnessMap:ce,dispersion:pt,retroreflection:mt,iridescence:de,iridescenceMap:Q,iridescenceThicknessMap:fe,sheen:vt,sheenColorMap:ye,sheenRoughnessMap:ie,specularMap:ee,specularColorMap:ge,specularIntensityMap:R,transmission:Fe,transmissionMap:oe,thicknessMap:j,gradientMap:pe,opaque:_.transparent===!1&&_.blending===Ks&&_.alphaToCoverage===!1,alphaMap:ue,alphaTest:me,alphaHash:Ce,combine:_.combine,mapUv:Be&&m(_.map.channel),aoMapUv:Ct&&m(_.aoMap.channel),lightMapUv:Et&&m(_.lightMap.channel),bumpMapUv:zt&&m(_.bumpMap.channel),normalMapUv:_t&&m(_.normalMap.channel),displacementMapUv:Nt&&m(_.displacementMap.channel),emissiveMapUv:Pt&&m(_.emissiveMap.channel),metalnessMapUv:Yt&&m(_.metalnessMap.channel),roughnessMapUv:en&&m(_.roughnessMap.channel),anisotropyMapUv:We&&m(_.anisotropyMap.channel),clearcoatMapUv:A&&m(_.clearcoatMap.channel),clearcoatNormalMapUv:y&&m(_.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:H&&m(_.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:ce&&m(_.diffuseRoughnessMap.channel),iridescenceMapUv:Q&&m(_.iridescenceMap.channel),iridescenceThicknessMapUv:fe&&m(_.iridescenceThicknessMap.channel),sheenColorMapUv:ye&&m(_.sheenColorMap.channel),sheenRoughnessMapUv:ie&&m(_.sheenRoughnessMap.channel),specularMapUv:ee&&m(_.specularMap.channel),specularColorMapUv:ge&&m(_.specularColorMap.channel),specularIntensityMapUv:R&&m(_.specularIntensityMap.channel),transmissionMapUv:oe&&m(_.transmissionMap.channel),thicknessMapUv:j&&m(_.thicknessMap.channel),alphaMapUv:ue&&m(_.alphaMap.channel),vertexTangents:!!I.attributes.tangent&&(_t||Xt),vertexNormals:!!I.attributes.normal,vertexColors:_.vertexColors,vertexAlphas:_.vertexColors===!0&&!!I.attributes.color&&I.attributes.color.itemSize===4,pointsUvs:B.isPoints===!0&&!!I.attributes.uv&&(Be||ue),fog:!!K,useFog:_.fog===!0,fogExp2:!!K&&K.isFogExp2,flatShading:_.wireframe===!1&&(_.flatShading===!0||I.attributes.normal===void 0&&_t===!1&&(_.isMeshLambertMaterial||_.isMeshPhongMaterial||_.isMeshStandardMaterial||_.isMeshPhysicalMaterial)),sizeAttenuation:_.sizeAttenuation===!0,logarithmicDepthBuffer:g,reversedDepthBuffer:Me,skinning:B.isSkinnedMesh===!0,hasPositionAttribute:I.attributes.position!==void 0,morphTargets:I.morphAttributes.position!==void 0,morphNormals:I.morphAttributes.normal!==void 0,morphColors:I.morphAttributes.color!==void 0,morphTargetsCount:ne,morphTextureStride:Pe,numSunLights:w.sun.length,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numSunLightShadows:w.sunShadowMap.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numLightProbeGrids:Z.filter(we=>we.texture!==null).length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:_.dithering,shadowMapEnabled:n.shadowMap.enabled&&X.length>0,shadowMapType:n.shadowMap.type,toneMapping:he,decodeVideoTexture:Be&&_.map.isVideoTexture===!0&&st.getTransfer(_.map.colorSpace)===dt,decodeVideoTextureEmissive:Pt&&_.emissiveMap.isVideoTexture===!0&&st.getTransfer(_.emissiveMap.colorSpace)===dt,premultipliedAlpha:_.premultipliedAlpha,doubleSided:_.side===Dn,flipSided:_.side===un,useDepthPacking:_.depthPacking>=0,depthPacking:_.depthPacking||0,index0AttributeName:_.index0AttributeName,extensionClipCullDistance:qe&&_.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(qe&&_.extensions.multiDraw===!0||gt)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:_.customProgramCacheKey()};return ze.vertexUv1s=h.has(1),ze.vertexUv2s=h.has(2),ze.vertexUv3s=h.has(3),h.clear(),ze}function S(_){let w=[];if(_.shaderID?w.push(_.shaderID):(w.push(_.customVertexShaderID),w.push(_.customFragmentShaderID)),_.defines!==void 0)for(let X in _.defines)w.push(X),w.push(_.defines[X]);return _.isRawShaderMaterial===!1&&(f(w,_),p(w,_),w.push(n.outputColorSpace)),w.push(_.customProgramCacheKey),w.join()}function f(_,w){_.push(w.precision),_.push(w.outputColorSpace),_.push(w.envMapMode),_.push(w.envMapPMREM),_.push(w.envMapMaxLod),_.push(w.envMapSize),_.push(w.mapUv),_.push(w.alphaMapUv),_.push(w.lightMapUv),_.push(w.aoMapUv),_.push(w.bumpMapUv),_.push(w.normalMapUv),_.push(w.displacementMapUv),_.push(w.emissiveMapUv),_.push(w.metalnessMapUv),_.push(w.roughnessMapUv),_.push(w.anisotropyMapUv),_.push(w.clearcoatMapUv),_.push(w.clearcoatNormalMapUv),_.push(w.clearcoatRoughnessMapUv),_.push(w.diffuseRoughnessMapUv),_.push(w.iridescenceMapUv),_.push(w.iridescenceThicknessMapUv),_.push(w.sheenColorMapUv),_.push(w.sheenRoughnessMapUv),_.push(w.specularMapUv),_.push(w.specularColorMapUv),_.push(w.specularIntensityMapUv),_.push(w.transmissionMapUv),_.push(w.thicknessMapUv),_.push(w.combine),_.push(w.fogExp2),_.push(w.sizeAttenuation),_.push(w.morphTargetsCount),_.push(w.numSunLights),_.push(w.numDirLights),_.push(w.numPointLights),_.push(w.numSpotLights),_.push(w.numSpotLightMaps),_.push(w.numHemiLights),_.push(w.numRectAreaLights),_.push(w.numSunLightShadows),_.push(w.numDirLightShadows),_.push(w.numPointLightShadows),_.push(w.numSpotLightShadows),_.push(w.numSpotLightShadowsWithMaps),_.push(w.numLightProbes),_.push(w.numLightProbeGrids),_.push(w.shadowMapType),_.push(w.toneMapping),_.push(w.numClippingPlanes),_.push(w.numClipIntersection),_.push(w.depthPacking)}function p(_,w){o.disableAll(),w.instancing&&o.enable(0),w.instancingColor&&o.enable(1),w.instancingMorph&&o.enable(2),w.matcap&&o.enable(3),w.envMap&&o.enable(4),w.normalMapObjectSpace&&o.enable(5),w.normalMapTangentSpace&&o.enable(6),w.clearcoat&&o.enable(7),w.iridescence&&o.enable(8),w.alphaTest&&o.enable(9),w.vertexColors&&o.enable(10),w.vertexAlphas&&o.enable(11),w.vertexUv1s&&o.enable(12),w.vertexUv2s&&o.enable(13),w.vertexUv3s&&o.enable(14),w.vertexTangents&&o.enable(15),w.anisotropy&&o.enable(16),w.alphaHash&&o.enable(17),w.batching&&o.enable(18),w.dispersion&&o.enable(19),w.retroreflection&&o.enable(24),w.diffuseRoughness&&o.enable(25),w.batchingColor&&o.enable(20),w.gradientMap&&o.enable(21),w.packedNormalMap&&o.enable(22),w.vertexNormals&&o.enable(23),_.push(o.mask),o.disableAll(),w.fog&&o.enable(0),w.useFog&&o.enable(1),w.flatShading&&o.enable(2),w.logarithmicDepthBuffer&&o.enable(3),w.reversedDepthBuffer&&o.enable(4),w.skinning&&o.enable(5),w.morphTargets&&o.enable(6),w.morphNormals&&o.enable(7),w.morphColors&&o.enable(8),w.premultipliedAlpha&&o.enable(9),w.shadowMapEnabled&&o.enable(10),w.doubleSided&&o.enable(11),w.flipSided&&o.enable(12),w.useDepthPacking&&o.enable(13),w.dithering&&o.enable(14),w.transmission&&o.enable(15),w.sheen&&o.enable(16),w.opaque&&o.enable(17),w.pointsUvs&&o.enable(18),w.decodeVideoTexture&&o.enable(19),w.decodeVideoTextureEmissive&&o.enable(20),w.alphaToCoverage&&o.enable(21),w.numLightProbeGrids>0&&o.enable(22),w.hasPositionAttribute&&o.enable(23),_.push(o.mask)}function M(_){let w=a[_.type],X;if(w){let O=ri[w];X=Qf.clone(O.uniforms)}else X=_.uniforms;return X}function L(_,w){let X=u.get(w);return X!==void 0?++X.usedTimes:(X=new Pv(n,w,_,s),c.push(X),u.set(w,X)),X}function E(_){if(--_.usedTimes===0){let w=c.indexOf(_);c[w]=c[c.length-1],c.pop(),u.delete(_.cacheKey),_.destroy()}}function P(_){l.remove(_)}function C(){l.dispose()}return{getParameters:x,getProgramCacheKey:S,getUniforms:M,acquireProgram:L,releaseProgram:E,releaseShaderCache:P,programs:c,dispose:C}}function Nv(){let n=new WeakMap;function e(o){return n.has(o)}function t(o){let l=n.get(o);return l===void 0&&(l={},n.set(o,l)),l}function i(o){n.delete(o)}function s(o,l,h){n.get(o)[l]=h}function r(){n=new WeakMap}return{has:e,get:t,remove:i,update:s,dispose:r}}function Uv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.materialVariant!==e.materialVariant?n.materialVariant-e.materialVariant:n.z!==e.z?n.z-e.z:n.id-e.id}function yp(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function vp(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(a){let m=0;return a.isInstancedMesh&&(m+=2),a.isSkinnedMesh&&(m+=1),m}function l(a,m,x,S,f,p){let M=n[e];return M===void 0?(M={id:a.id,object:a,geometry:m,material:x,materialVariant:o(a),groupOrder:S,renderOrder:a.renderOrder,z:f,group:p},n[e]=M):(M.id=a.id,M.object=a,M.geometry=m,M.material=x,M.materialVariant=o(a),M.groupOrder=S,M.renderOrder=a.renderOrder,M.z=f,M.group=p),e++,M}function h(a,m,x,S,f,p,M){M.reversedDepth===!0&&(f=-f);let L=l(a,m,x,S,f,p);x.transmission>0?i.push(L):x.transparent===!0?s.push(L):t.push(L)}function c(a,m,x,S,f,p){let M=l(a,m,x,S,f,p);x.transmission>0?i.unshift(M):x.transparent===!0?s.unshift(M):t.unshift(M)}function u(a,m){t.length>1&&t.sort(a||Uv),i.length>1&&i.sort(m||yp),s.length>1&&s.sort(m||yp)}function g(){for(let a=e,m=n.length;a<m;a++){let x=n[a];if(x.id===null)break;x.id=null,x.object=null,x.geometry=null,x.material=null,x.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:h,unshift:c,finish:g,sort:u}}function Ov(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new vp,n.set(i,[o])):s>=r.length?(o=new vp,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Fv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new V,color:new nt};break;case"SpotLight":t={position:new V,direction:new V,color:new nt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new V,color:new nt,distance:0,decay:0};break;case"HemisphereLight":t={direction:new V,skyColor:new nt,groundColor:new nt};break;case"RectAreaLight":t={color:new nt,position:new V,halfWidth:new V,halfHeight:new V};break}return n[e.id]=t,t}}}function Bv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new $e};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new $e};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new $e,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var kv=0;function zv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Vv(n){let e=new Fv,t=Bv(),i={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new V);let s=new V,r=new Mt,o=new Mt;function l(c){let u=0,g=0,a=0;for(let Z=0;Z<9;Z++)i.probe[Z].set(0,0,0);let m=0,x=0,S=0,f=0,p=0,M=0,L=0,E=0,P=0,C=0,_=0,w=0,X=0,O=0;c.sort(zv);for(let Z=0,K=c.length;Z<K;Z++){let I=c[Z],q=I.color,se=I.intensity,F=I.distance,re=null;if(I.shadow&&I.shadow.map&&(I.shadow.map.texture.format===qi?re=I.shadow.map.texture:re=I.shadow.map.depthTexture||I.shadow.map.texture),I.isAmbientLight)u+=q.r*se,g+=q.g*se,a+=q.b*se;else if(I.isLightProbe){for(let G=0;G<9;G++)i.probe[G].addScaledVector(I.sh.coefficients[G],se);O++}else if(I.isSunLight){let G=e.get(I);if(G.color.copy(I.color).multiplyScalar(I.intensity),I.castShadow){let ae=I.shadow,ne=t.get(I);ne.shadowIntensity=ae.intensity,ne.shadowBias=ae.bias,ne.shadowNormalBias=ae.normalBias,ne.shadowRadius=ae.radius,ne.shadowMapSize.copy(ae.mapSize).multiply(ae.getFrameExtents()),i.sunShadow[x]=ne,i.sunShadowMap[x]=re;let Pe=ae.getViewportCount();for(let Oe=0;Oe<Pe;Oe++)i.sunShadowMatrix[S+Oe]=ae.getMatrix(Oe),i.sunShadowCascade[S+Oe]=ae._cascadeData[Oe];S+=Pe,x++}i.sun[m]=G,m++}else if(I.isDirectionalLight){let G=e.get(I);if(G.color.copy(I.color).multiplyScalar(I.intensity),I.castShadow){let ae=I.shadow,ne=t.get(I);ne.shadowIntensity=ae.intensity,ne.shadowBias=ae.bias,ne.shadowNormalBias=ae.normalBias,ne.shadowRadius=ae.radius,ne.shadowMapSize=ae.mapSize,i.directionalShadow[f]=ne,i.directionalShadowMap[f]=re,i.directionalShadowMatrix[f]=I.shadow.matrix,P++}i.directional[f]=G,f++}else if(I.isSpotLight){let G=e.get(I);G.position.setFromMatrixPosition(I.matrixWorld),G.color.copy(q).multiplyScalar(se),G.distance=F,G.coneCos=Math.cos(I.angle),G.penumbraCos=Math.cos(I.angle*(1-I.penumbra)),G.decay=I.decay,i.spot[M]=G;let ae=I.shadow;if(I.map&&(i.spotLightMap[w]=I.map,w++,ae.updateMatrices(I),I.castShadow&&X++),i.spotLightMatrix[M]=ae.matrix,I.castShadow){let ne=t.get(I);ne.shadowIntensity=ae.intensity,ne.shadowBias=ae.bias,ne.shadowNormalBias=ae.normalBias,ne.shadowRadius=ae.radius,ne.shadowMapSize=ae.mapSize,i.spotShadow[M]=ne,i.spotShadowMap[M]=re,_++}M++}else if(I.isRectAreaLight){let G=e.get(I);G.color.copy(q).multiplyScalar(se),G.halfWidth.set(I.width*.5,0,0),G.halfHeight.set(0,I.height*.5,0),i.rectArea[L]=G,L++}else if(I.isPointLight){let G=e.get(I);if(G.color.copy(I.color).multiplyScalar(I.intensity),G.distance=I.distance,G.decay=I.decay,I.castShadow){let ae=I.shadow,ne=t.get(I);ne.shadowIntensity=ae.intensity,ne.shadowBias=ae.bias,ne.shadowNormalBias=ae.normalBias,ne.shadowRadius=ae.radius,ne.shadowMapSize=ae.mapSize,ne.shadowCameraNear=ae.camera.near,ne.shadowCameraFar=ae.camera.far,i.pointShadow[p]=ne,i.pointShadowMap[p]=re,i.pointShadowMatrix[p]=I.shadow.matrix,C++}i.point[p]=G,p++}else if(I.isHemisphereLight){let G=e.get(I);G.skyColor.copy(I.color).multiplyScalar(se),G.groundColor.copy(I.groundColor).multiplyScalar(se),i.hemi[E]=G,E++}}L>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=Ee.LTC_FLOAT_1,i.rectAreaLTC2=Ee.LTC_FLOAT_2):(i.rectAreaLTC1=Ee.LTC_HALF_1,i.rectAreaLTC2=Ee.LTC_HALF_2)),i.ambient[0]=u,i.ambient[1]=g,i.ambient[2]=a;let B=i.hash;(B.sunLength!==m||B.directionalLength!==f||B.pointLength!==p||B.spotLength!==M||B.rectAreaLength!==L||B.hemiLength!==E||B.numSunShadows!==x||B.numDirectionalShadows!==P||B.numPointShadows!==C||B.numSpotShadows!==_||B.numSpotMaps!==w||B.numLightProbes!==O)&&(i.sun.length=m,i.directional.length=f,i.spot.length=M,i.rectArea.length=L,i.point.length=p,i.hemi.length=E,i.sunShadow.length=x,i.sunShadowMap.length=x,i.sunShadowMatrix.length=S,i.sunShadowCascade.length=S,i.directionalShadow.length=P,i.directionalShadowMap.length=P,i.directionalShadowMatrix.length=P,i.pointShadow.length=C,i.pointShadowMap.length=C,i.pointShadowMatrix.length=C,i.spotShadow.length=_,i.spotShadowMap.length=_,i.spotLightMatrix.length=_+w-X,i.spotLightMap.length=w,i.numSpotLightShadowsWithMaps=X,i.numLightProbes=O,B.sunLength=m,B.directionalLength=f,B.pointLength=p,B.spotLength=M,B.rectAreaLength=L,B.hemiLength=E,B.numSunShadows=x,B.numDirectionalShadows=P,B.numPointShadows=C,B.numSpotShadows=_,B.numSpotMaps=w,B.numLightProbes=O,i.version=kv++)}function h(c,u){let g=0,a=0,m=0,x=0,S=0,f=0,p=u.matrixWorldInverse;for(let M=0,L=c.length;M<L;M++){let E=c[M];if(E.isSunLight){let P=i.sun[g];P.direction.setFromMatrixPosition(E.matrixWorld),P.direction.transformDirection(p),g++}else if(E.isDirectionalLight){let P=i.directional[a];P.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),P.direction.sub(s),P.direction.transformDirection(p),a++}else if(E.isSpotLight){let P=i.spot[x];P.position.setFromMatrixPosition(E.matrixWorld),P.position.applyMatrix4(p),P.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),P.direction.sub(s),P.direction.transformDirection(p),x++}else if(E.isRectAreaLight){let P=i.rectArea[S];P.position.setFromMatrixPosition(E.matrixWorld),P.position.applyMatrix4(p),o.identity(),r.copy(E.matrixWorld),r.premultiply(p),o.extractRotation(r),P.halfWidth.set(E.width*.5,0,0),P.halfHeight.set(0,E.height*.5,0),P.halfWidth.applyMatrix4(o),P.halfHeight.applyMatrix4(o),S++}else if(E.isPointLight){let P=i.point[m];P.position.setFromMatrixPosition(E.matrixWorld),P.position.applyMatrix4(p),m++}else if(E.isHemisphereLight){let P=i.hemi[f];P.direction.setFromMatrixPosition(E.matrixWorld),P.direction.transformDirection(p),f++}}}return{setup:l,setupView:h,state:i}}function bp(n){let e=new Vv(n),t=[],i=[],s=[];function r(g){u.camera=g,t.length=0,i.length=0,s.length=0}function o(g){g.isLightProbeGrid?s.push(g):t.push(g)}function l(g){i.push(g)}function h(){e.setup(t),s.sort((g,a)=>g.priority-a.priority||g.id-a.id)}function c(g){e.setupView(t,g)}let u={lightsArray:t,shadowsArray:i,lightProbeGridArray:s,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:u,setupLights:h,setupLightsView:c,pushLight:o,pushShadow:l}}function Gv(n){let e=new WeakMap;function t(s,r=0){let o=e.get(s),l;return o===void 0?(l=new bp(n),e.set(s,[l])):r>=o.length?(l=new bp(n),o.push(l)):l=o[r],l}function i(){e=new WeakMap}return{get:t,dispose:i}}var Hv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Wv=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,Xv=[new V(1,0,0),new V(-1,0,0),new V(0,1,0),new V(0,-1,0),new V(0,0,1),new V(0,0,-1)],$v=[new V(0,-1,0),new V(0,-1,0),new V(0,0,1),new V(0,0,-1),new V(0,-1,0),new V(0,-1,0)],Sp=new Mt,Qr=new V,Lh=new V;function qv(n,e,t){let i=new zi,s=new $e,r=new $e,o=new wt,l=new ba,h=new Sa,c={},u=t.maxTextureSize,g={[$i]:un,[un]:$i,[Dn]:Dn},a=new ni({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new $e},radius:{value:4}},vertexShader:Hv,fragmentShader:Wv}),m=a.clone();m.defines.HORIZONTAL_PASS=1;let x=new mn;x.setAttribute("position",new cn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let S=new Ln(x,a),f=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Xr;let p=this.type;this.render=function(C,_,w){if(f.enabled===!1||f.autoUpdate===!1&&f.needsUpdate===!1||C.length===0)return;this.type===mf&&(ke("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=Xr);let X=n.getRenderTarget(),O=n.getActiveCubeFace(),B=n.getActiveMipmapLevel(),Z=n.state;Z.setBlending(hs),Z.buffers.depth.getReversed()===!0?Z.buffers.color.setClear(0,0,0,0):Z.buffers.color.setClear(1,1,1,1),Z.buffers.depth.setTest(!0),Z.setScissorTest(!1);let K=p!==this.type;K&&_.traverse(function(I){I.material&&(Array.isArray(I.material)?I.material.forEach(q=>q.needsUpdate=!0):I.material.needsUpdate=!0)});for(let I=0,q=C.length;I<q;I++){let se=C[I],F=se.shadow;if(F===void 0){ke("WebGLShadowMap:",se,"has no shadow.");continue}if(F.autoUpdate===!1&&F.needsUpdate===!1)continue;s.copy(F.mapSize);let re=F.getFrameExtents();s.multiply(re),r.copy(F.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(r.x=Math.floor(u/re.x),s.x=r.x*re.x,F.mapSize.x=r.x),s.y>u&&(r.y=Math.floor(u/re.y),s.y=r.y*re.y,F.mapSize.y=r.y));let G=n.state.buffers.depth.getReversed();if(F.camera._reversedDepth=G,F.map===null||K===!0){if(F.map!==null&&(F.map.depthTexture!==null&&(F.map.depthTexture.dispose(),F.map.depthTexture=null),F.map.dispose()),this.type===Js){if(se.isPointLight){ke("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}F.map=new An(s.x,s.y,{format:qi,type:Yn,minFilter:hn,magFilter:hn,generateMipmaps:!1}),F.map.texture.name=se.name+".shadowMap",F.map.depthTexture=new Mi(s.x,s.y,qn),F.map.depthTexture.name=se.name+".shadowMapDepth",F.map.depthTexture.format=vi,F.map.depthTexture.compareFunction=null,F.map.depthTexture.minFilter=Wt,F.map.depthTexture.magFilter=Wt}else se.isPointLight?(F.map=new to(s.x),F.map.depthTexture=new Nr(s.x,$n)):(F.map=new An(s.x,s.y),F.map.depthTexture=new Mi(s.x,s.y,$n)),F.map.depthTexture.name=se.name+".shadowMap",F.map.depthTexture.format=vi,this.type===Xr?(F.map.depthTexture.compareFunction=G?yh:xh,F.map.depthTexture.minFilter=hn,F.map.depthTexture.magFilter=hn):(F.map.depthTexture.compareFunction=null,F.map.depthTexture.minFilter=Wt,F.map.depthTexture.magFilter=Wt);F.camera.updateProjectionMatrix()}F.map.isWebGLCubeRenderTarget!==!0&&(F.map.width!==s.x||F.map.height!==s.y)&&F.map.setSize(s.x,s.y);let ae=F.map.isWebGLCubeRenderTarget?6:F.getViewportCount();se.isPointLight!==!0&&F.updateMatrices(se,w);let ne=(F.camera.layers.mask&4294967294)!==0?F.camera.layers:w.layers;for(let Pe=0;Pe<ae;Pe++){let Oe=F.getCamera(Pe);if(se.isPointLight){let te=F.camera,Se=F.matrix,Te=se.distance||te.far;Te!==te.far&&(te.far=Te,te.updateProjectionMatrix()),Qr.setFromMatrixPosition(se.matrixWorld),te.position.copy(Qr),Lh.copy(te.position),Lh.add(Xv[Pe]),te.up.copy($v[Pe]),te.lookAt(Lh),te.updateMatrixWorld(),Se.makeTranslation(-Qr.x,-Qr.y,-Qr.z),Sp.multiplyMatrices(te.projectionMatrix,te.matrixWorldInverse),F._frustum.setFromProjectionMatrix(Sp,te.coordinateSystem,te.reversedDepth)}if(F.map.isWebGLCubeRenderTarget)n.setRenderTarget(F.map,Pe),n.clear();else{Pe===0&&(n.setRenderTarget(F.map),n.clear());let te=F.getViewport(Pe);o.set(r.x*te.x,r.y*te.y,r.x*te.z,r.y*te.w),Z.viewport(o)}i=F.getFrustum(Pe),E(_,w,Oe,se,ne,this.type)}F.isPointLightShadow!==!0&&this.type===Js&&M(F,w),F.needsUpdate=!1}p=this.type,f.needsUpdate=!1,n.setRenderTarget(X,O,B)};function M(C,_){let w=e.update(S);a.defines.VSM_SAMPLES!==C.blurSamples&&(a.defines.VSM_SAMPLES=C.blurSamples,m.defines.VSM_SAMPLES=C.blurSamples,a.needsUpdate=!0,m.needsUpdate=!0),C.mapPass===null?C.mapPass=new An(s.x,s.y,{format:qi,type:Yn}):(C.mapPass.width!==C.map.width||C.mapPass.height!==C.map.height)&&C.mapPass.setSize(C.map.width,C.map.height),a.uniforms.shadow_pass.value=C.map.depthTexture,a.uniforms.resolution.value.set(C.map.width,C.map.height),a.uniforms.radius.value=C.radius,n.setRenderTarget(C.mapPass),n.clear(),n.renderBufferDirect(_,null,w,a,S,null),m.uniforms.shadow_pass.value=C.mapPass.texture,m.uniforms.resolution.value.set(C.map.width,C.map.height),m.uniforms.radius.value=C.radius,n.setRenderTarget(C.map),n.clear(),n.renderBufferDirect(_,null,w,m,S,null)}function L(C,_,w,X){let O=null,B=w.isPointLight===!0?C.customDistanceMaterial:C.customDepthMaterial;if(B!==void 0)O=B;else if(O=w.isPointLight===!0?h:l,n.localClippingEnabled&&_.clipShadows===!0&&Array.isArray(_.clippingPlanes)&&_.clippingPlanes.length!==0||_.displacementMap&&_.displacementScale!==0||_.alphaMap&&_.alphaTest>0||_.map&&_.alphaTest>0||_.alphaToCoverage===!0){let Z=O.uuid,K=_.uuid,I=c[Z];I===void 0&&(I={},c[Z]=I);let q=I[K];q===void 0&&(q=O.clone(),I[K]=q,_.addEventListener("dispose",P)),O=q}if(O.visible=_.visible,O.wireframe=_.wireframe,X===Js?O.side=_.shadowSide!==null?_.shadowSide:_.side:O.side=_.shadowSide!==null?_.shadowSide:g[_.side],O.alphaMap=_.alphaMap,O.alphaTest=_.alphaToCoverage===!0?.5:_.alphaTest,O.map=_.map,O.clipShadows=_.clipShadows,O.clippingPlanes=_.clippingPlanes,O.clipIntersection=_.clipIntersection,O.displacementMap=_.displacementMap,O.displacementScale=_.displacementScale,O.displacementBias=_.displacementBias,O.wireframeLinewidth=_.wireframeLinewidth,O.linewidth=_.linewidth,w.isPointLight===!0&&O.isMeshDistanceMaterial===!0){let Z=n.properties.get(O);Z.light=w}return O}function E(C,_,w,X,O,B){if(C.visible===!1)return;if(C.layers.test(O)&&(C.isMesh||C.isLine||C.isPoints)&&(C.castShadow||C.receiveShadow&&B===Js)&&(!C.frustumCulled||C.intersectsFrustum(i))){C.modelViewMatrix.multiplyMatrices(w.matrixWorldInverse,C.matrixWorld);let I=e.update(C),q=C.material;if(Array.isArray(q)){let se=I.groups;for(let F=0,re=se.length;F<re;F++){let G=se[F],ae=q[G.materialIndex];if(ae&&ae.visible){let ne=L(C,ae,X,B);C.onBeforeShadow(n,C,_,w,I,ne,G),n.renderBufferDirect(w,null,I,ne,C,G),C.onAfterShadow(n,C,_,w,I,ne,G)}}}else if(q.visible){let se=L(C,q,X,B);C.onBeforeShadow(n,C,_,w,I,se,null),n.renderBufferDirect(w,null,I,se,C,null),C.onAfterShadow(n,C,_,w,I,se,null)}}let K=C.children;for(let I=0,q=K.length;I<q;I++)E(K[I],_,w,X,O,B)}function P(C){C.target.removeEventListener("dispose",P);for(let w in c){let X=c[w],O=C.target.uuid;O in X&&(X[O].dispose(),delete X[O])}}}function Yv(n,e){function t(){let R=!1,oe=new wt,j=null,pe=new wt(0,0,0,0);return{setMask:function(ue){j!==ue&&!R&&(n.colorMask(ue,ue,ue,ue),j=ue)},setLocked:function(ue){R=ue},setClear:function(ue,me,Ce,qe,he){he===!0&&(ue*=qe,me*=qe,Ce*=qe),oe.set(ue,me,Ce,qe),pe.equals(oe)===!1&&(n.clearColor(ue,me,Ce,qe),pe.copy(oe))},reset:function(){R=!1,j=null,pe.set(-1,0,0,0)}}}function i(){let R=!1,oe=!1,j=null,pe=null,ue=null;return{setReversed:function(me){if(oe!==me){let Ce=e.get("EXT_clip_control");me?Ce.clipControlEXT(Ce.LOWER_LEFT_EXT,Ce.ZERO_TO_ONE_EXT):Ce.clipControlEXT(Ce.LOWER_LEFT_EXT,Ce.NEGATIVE_ONE_TO_ONE_EXT),oe=me;let qe=ue;ue=null,this.setClear(qe)}},getReversed:function(){return oe},setTest:function(me){me?Me(n.DEPTH_TEST):He(n.DEPTH_TEST)},setMask:function(me){j!==me&&!R&&(n.depthMask(me),j=me)},setFunc:function(me){if(oe&&(me=Zf[me]),pe!==me){switch(me){case ta:n.depthFunc(n.NEVER);break;case na:n.depthFunc(n.ALWAYS);break;case ia:n.depthFunc(n.LESS);break;case zs:n.depthFunc(n.LEQUAL);break;case sa:n.depthFunc(n.EQUAL);break;case ra:n.depthFunc(n.GEQUAL);break;case oa:n.depthFunc(n.GREATER);break;case aa:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}pe=me}},setLocked:function(me){R=me},setClear:function(me){ue!==me&&(ue=me,oe&&(me=1-me),n.clearDepth(me))},reset:function(){R=!1,j=null,pe=null,ue=null,oe=!1}}}function s(){let R=!1,oe=null,j=null,pe=null,ue=null,me=null,Ce=null,qe=null,he=null;return{setTest:function(Ue){R||(Ue?Me(n.STENCIL_TEST):He(n.STENCIL_TEST))},setMask:function(Ue){oe!==Ue&&!R&&(n.stencilMask(Ue),oe=Ue)},setFunc:function(Ue,ze,we){(j!==Ue||pe!==ze||ue!==we)&&(n.stencilFunc(Ue,ze,we),j=Ue,pe=ze,ue=we)},setOp:function(Ue,ze,we){(me!==Ue||Ce!==ze||qe!==we)&&(n.stencilOp(Ue,ze,we),me=Ue,Ce=ze,qe=we)},setLocked:function(Ue){R=Ue},setClear:function(Ue){he!==Ue&&(n.clearStencil(Ue),he=Ue)},reset:function(){R=!1,oe=null,j=null,pe=null,ue=null,me=null,Ce=null,qe=null,he=null}}}let r=new t,o=new i,l=new s,h={},c=new WeakMap,u={},g={},a={},m=new WeakMap,x=[],S=null,f=!1,p=null,M=null,L=null,E=null,P=null,C=null,_=null,w=new nt(0,0,0),X=0,O=!1,B=null,Z=null,K=null,I=null,q=null,se=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),F=!1,re=0,G=n.getParameter(n.VERSION);G.indexOf("WebGL")!==-1?(re=parseFloat(/^WebGL (\d)/.exec(G)[1]),F=re>=1):G.indexOf("OpenGL ES")!==-1&&(re=parseFloat(/^OpenGL ES (\d)/.exec(G)[1]),F=re>=2);let ae=null,ne={},Pe=n.getParameter(n.SCISSOR_BOX),Oe=n.getParameter(n.VIEWPORT),te=new wt().fromArray(Pe),Se=new wt().fromArray(Oe);function Te(R,oe,j,pe){let ue=new Uint8Array(4),me=n.createTexture();n.bindTexture(R,me),n.texParameteri(R,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(R,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Ce=0;Ce<j;Ce++)R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY?n.texImage3D(oe,0,n.RGBA,1,1,pe,0,n.RGBA,n.UNSIGNED_BYTE,ue):n.texImage2D(oe+Ce,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,ue);return me}let Ne={};Ne[n.TEXTURE_2D]=Te(n.TEXTURE_2D,n.TEXTURE_2D,1),Ne[n.TEXTURE_CUBE_MAP]=Te(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),Ne[n.TEXTURE_2D_ARRAY]=Te(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Ne[n.TEXTURE_3D]=Te(n.TEXTURE_3D,n.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),l.setClear(0),Me(n.DEPTH_TEST),o.setFunc(zs),zt(!1),_t(Jc),Me(n.CULL_FACE),Ct(hs);function Me(R){u[R]!==!0&&(n.enable(R),u[R]=!0)}function He(R){u[R]!==!1&&(n.disable(R),u[R]=!1)}function gt(R,oe){return a[R]!==oe?(n.bindFramebuffer(R,oe),a[R]=oe,R===n.DRAW_FRAMEBUFFER&&(a[n.FRAMEBUFFER]=oe),R===n.FRAMEBUFFER&&(a[n.DRAW_FRAMEBUFFER]=oe),!0):!1}function Be(R,oe){let j=x,pe=!1;if(R){j=m.get(oe),j===void 0&&(j=[],m.set(oe,j));let ue=R.textures;if(j.length!==ue.length||j[0]!==n.COLOR_ATTACHMENT0){for(let me=0,Ce=ue.length;me<Ce;me++)j[me]=n.COLOR_ATTACHMENT0+me;j.length=ue.length,pe=!0}}else j[0]!==n.BACK&&(j[0]=n.BACK,pe=!0);pe&&n.drawBuffers(j)}function at(R){return S!==R?(n.useProgram(R),S=R,!0):!1}let ot={[us]:n.FUNC_ADD,[_f]:n.FUNC_SUBTRACT,[xf]:n.FUNC_REVERSE_SUBTRACT};ot[yf]=n.MIN,ot[vf]=n.MAX;let je={[bf]:n.ZERO,[Sf]:n.ONE,[Mf]:n.SRC_COLOR,[eh]:n.SRC_ALPHA,[Cf]:n.SRC_ALPHA_SATURATE,[Tf]:n.DST_COLOR,[Af]:n.DST_ALPHA,[wf]:n.ONE_MINUS_SRC_COLOR,[th]:n.ONE_MINUS_SRC_ALPHA,[Rf]:n.ONE_MINUS_DST_COLOR,[Ef]:n.ONE_MINUS_DST_ALPHA,[Pf]:n.CONSTANT_COLOR,[If]:n.ONE_MINUS_CONSTANT_COLOR,[Lf]:n.CONSTANT_ALPHA,[Df]:n.ONE_MINUS_CONSTANT_ALPHA};function Ct(R,oe,j,pe,ue,me,Ce,qe,he,Ue){if(R===hs){f===!0&&(He(n.BLEND),f=!1);return}if(f===!1&&(Me(n.BLEND),f=!0),R!==gf){if(R!==p||Ue!==O){if((M!==us||P!==us)&&(n.blendEquation(n.FUNC_ADD),M=us,P=us),Ue)switch(R){case Ks:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Kc:n.blendFunc(n.ONE,n.ONE);break;case jc:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Qc:n.blendFuncSeparate(n.DST_COLOR,n.ONE_MINUS_SRC_ALPHA,n.ZERO,n.ONE);break;default:Xe("WebGLState: Invalid blending: ",R);break}else switch(R){case Ks:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Kc:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE,n.ONE,n.ONE);break;case jc:Xe("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Qc:Xe("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:Xe("WebGLState: Invalid blending: ",R);break}L=null,E=null,C=null,_=null,w.set(0,0,0),X=0,p=R,O=Ue}return}ue=ue||oe,me=me||j,Ce=Ce||pe,(oe!==M||ue!==P)&&(n.blendEquationSeparate(ot[oe],ot[ue]),M=oe,P=ue),(j!==L||pe!==E||me!==C||Ce!==_)&&(n.blendFuncSeparate(je[j],je[pe],je[me],je[Ce]),L=j,E=pe,C=me,_=Ce),(qe.equals(w)===!1||he!==X)&&(n.blendColor(qe.r,qe.g,qe.b,he),w.copy(qe),X=he),p=R,O=!1}function Et(R,oe){R.side===Dn?He(n.CULL_FACE):Me(n.CULL_FACE);let j=R.side===un;oe&&(j=!j),zt(j),R.blending===Ks&&R.transparent===!1?Ct(hs):Ct(R.blending,R.blendEquation,R.blendSrc,R.blendDst,R.blendEquationAlpha,R.blendSrcAlpha,R.blendDstAlpha,R.blendColor,R.blendAlpha,R.premultipliedAlpha),o.setFunc(R.depthFunc),o.setTest(R.depthTest),o.setMask(R.depthWrite),r.setMask(R.colorWrite);let pe=R.stencilWrite;l.setTest(pe),pe&&(l.setMask(R.stencilWriteMask),l.setFunc(R.stencilFunc,R.stencilRef,R.stencilFuncMask),l.setOp(R.stencilFail,R.stencilZFail,R.stencilZPass)),Pt(R.polygonOffset,R.polygonOffsetFactor,R.polygonOffsetUnits),R.alphaToCoverage===!0?Me(n.SAMPLE_ALPHA_TO_COVERAGE):He(n.SAMPLE_ALPHA_TO_COVERAGE)}function zt(R){B!==R&&(R?n.frontFace(n.CW):n.frontFace(n.CCW),B=R)}function _t(R){R!==ff?(Me(n.CULL_FACE),R!==Z&&(R===Jc?n.cullFace(n.BACK):R===pf?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):He(n.CULL_FACE),Z=R}function Nt(R){R!==K&&(F&&n.lineWidth(R),K=R)}function Pt(R,oe,j){R?(Me(n.POLYGON_OFFSET_FILL),(I!==oe||q!==j)&&(I=oe,q=j,o.getReversed()&&(oe=-oe,j=-j),n.polygonOffset(oe,j))):He(n.POLYGON_OFFSET_FILL)}function Yt(R){R?Me(n.SCISSOR_TEST):He(n.SCISSOR_TEST)}function en(R){R===void 0&&(R=n.TEXTURE0+se-1),ae!==R&&(n.activeTexture(R),ae=R)}function Xt(R,oe,j){j===void 0&&(ae===null?j=n.TEXTURE0+se-1:j=ae);let pe=ne[j];pe===void 0&&(pe={type:void 0,texture:void 0},ne[j]=pe),(pe.type!==R||pe.texture!==oe)&&(ae!==j&&(n.activeTexture(j),ae=j),n.bindTexture(R,oe||Ne[R]),pe.type=R,pe.texture=oe)}function k(){let R=ne[ae];R!==void 0&&R.type!==void 0&&(n.bindTexture(R.type,null),R.type=void 0,R.texture=void 0)}function tn(){try{n.compressedTexImage2D(...arguments)}catch(R){Xe("WebGLState:",R)}}function pt(){try{n.compressedTexImage3D(...arguments)}catch(R){Xe("WebGLState:",R)}}function mt(){try{n.texSubImage2D(...arguments)}catch(R){Xe("WebGLState:",R)}}function de(){try{n.texSubImage3D(...arguments)}catch(R){Xe("WebGLState:",R)}}function vt(){try{n.compressedTexSubImage2D(...arguments)}catch(R){Xe("WebGLState:",R)}}function Fe(){try{n.compressedTexSubImage3D(...arguments)}catch(R){Xe("WebGLState:",R)}}function We(){try{n.texStorage2D(...arguments)}catch(R){Xe("WebGLState:",R)}}function A(){try{n.texStorage3D(...arguments)}catch(R){Xe("WebGLState:",R)}}function y(){try{n.texImage2D(...arguments)}catch(R){Xe("WebGLState:",R)}}function H(){try{n.texImage3D(...arguments)}catch(R){Xe("WebGLState:",R)}}function ce(R){return g[R]!==void 0?g[R]:n.getParameter(R)}function Q(R,oe){g[R]!==oe&&(n.pixelStorei(R,oe),g[R]=oe)}function fe(R){te.equals(R)===!1&&(n.scissor(R.x,R.y,R.z,R.w),te.copy(R))}function ye(R){Se.equals(R)===!1&&(n.viewport(R.x,R.y,R.z,R.w),Se.copy(R))}function ie(R,oe){let j=c.get(oe);j===void 0&&(j=new WeakMap,c.set(oe,j));let pe=j.get(R);pe===void 0&&(pe=n.getUniformBlockIndex(oe,R.name),n.uniformBlockBinding(oe,pe,pe),j.set(R,pe))}function ee(R,oe,j){let ue=c.get(oe).get(R);h[ue]!==j&&(n.bindBufferBase(n.UNIFORM_BUFFER,ue,j),h[ue]=j)}function ge(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),o.setReversed(!1),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),n.pixelStorei(n.PACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,n.BROWSER_DEFAULT_WEBGL),n.pixelStorei(n.PACK_ROW_LENGTH,0),n.pixelStorei(n.PACK_SKIP_PIXELS,0),n.pixelStorei(n.PACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_ROW_LENGTH,0),n.pixelStorei(n.UNPACK_IMAGE_HEIGHT,0),n.pixelStorei(n.UNPACK_SKIP_PIXELS,0),n.pixelStorei(n.UNPACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_SKIP_IMAGES,0),u={},g={},ae=null,ne={},a={},h={},m=new WeakMap,x=[],S=null,f=!1,p=null,M=null,L=null,E=null,P=null,C=null,_=null,w=new nt(0,0,0),X=0,O=!1,B=null,Z=null,K=null,I=null,q=null,te.set(0,0,n.canvas.width,n.canvas.height),Se.set(0,0,n.canvas.width,n.canvas.height),r.reset(),o.reset(),l.reset()}return{buffers:{color:r,depth:o,stencil:l},enable:Me,disable:He,bindFramebuffer:gt,drawBuffers:Be,useProgram:at,setBlending:Ct,setMaterial:Et,setFlipSided:zt,setCullFace:_t,setLineWidth:Nt,setPolygonOffset:Pt,setScissorTest:Yt,activeTexture:en,bindTexture:Xt,unbindTexture:k,compressedTexImage2D:tn,compressedTexImage3D:pt,texImage2D:y,texImage3D:H,pixelStorei:Q,getParameter:ce,updateUBOMapping:ie,uniformBlockBinding:ee,texStorage2D:We,texStorage3D:A,texSubImage2D:mt,texSubImage3D:de,compressedTexSubImage2D:vt,compressedTexSubImage3D:Fe,scissor:fe,viewport:ye,reset:ge}}function Zv(n,e,t,i,s,r,o){let l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,h=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new $e,u=new WeakMap,g=new Set,a,m=new WeakMap,x=new Set,S=new FinalizationRegistry(A=>x.delete(A)),f=!1;try{f=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function p(A,y){return f?new OffscreenCanvas(A,y):Er("canvas")}function M(A,y,H){let ce=1,Q=We(A);if((Q.width>H||Q.height>H)&&(ce=H/Math.max(Q.width,Q.height)),ce<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){let fe=Math.floor(ce*Q.width),ye=Math.floor(ce*Q.height);a===void 0&&(a=p(fe,ye));let ie=y?p(fe,ye):a;return ie.width=fe,ie.height=ye,ie.getContext("2d").drawImage(A,0,0,fe,ye),ke("WebGLRenderer: Texture has been resized from ("+Q.width+"x"+Q.height+") to ("+fe+"x"+ye+")."),ie}else return"data"in A&&ke("WebGLRenderer: Image in DataTexture is too big ("+Q.width+"x"+Q.height+")."),A;return A}function L(A){return A.generateMipmaps}function E(A){n.generateMipmap(A)}function P(A){return A.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?n.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?n.TEXTURE_2D_ARRAY:n.TEXTURE_2D}function C(A,y,H,ce,Q,fe=!1){if(A!==null){if(n[A]!==void 0)return n[A];ke("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let ye;ce&&(ye=e.get("EXT_texture_norm16"),ye||ke("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let ie=y;if(y===n.RED&&(H===n.FLOAT&&(ie=n.R32F),H===n.HALF_FLOAT&&(ie=n.R16F),H===n.UNSIGNED_BYTE&&(ie=n.R8),H===n.UNSIGNED_SHORT&&ye&&(ie=ye.R16_EXT),H===n.SHORT&&ye&&(ie=ye.R16_SNORM_EXT)),y===n.RED_INTEGER&&(H===n.UNSIGNED_BYTE&&(ie=n.R8UI),H===n.UNSIGNED_SHORT&&(ie=n.R16UI),H===n.UNSIGNED_INT&&(ie=n.R32UI),H===n.BYTE&&(ie=n.R8I),H===n.SHORT&&(ie=n.R16I),H===n.INT&&(ie=n.R32I)),y===n.RG&&(H===n.FLOAT&&(ie=n.RG32F),H===n.HALF_FLOAT&&(ie=n.RG16F),H===n.UNSIGNED_BYTE&&(ie=n.RG8),H===n.UNSIGNED_SHORT&&ye&&(ie=ye.RG16_EXT),H===n.SHORT&&ye&&(ie=ye.RG16_SNORM_EXT)),y===n.RG_INTEGER&&(H===n.UNSIGNED_BYTE&&(ie=n.RG8UI),H===n.UNSIGNED_SHORT&&(ie=n.RG16UI),H===n.UNSIGNED_INT&&(ie=n.RG32UI),H===n.BYTE&&(ie=n.RG8I),H===n.SHORT&&(ie=n.RG16I),H===n.INT&&(ie=n.RG32I)),y===n.RGB_INTEGER&&(H===n.UNSIGNED_BYTE&&(ie=n.RGB8UI),H===n.UNSIGNED_SHORT&&(ie=n.RGB16UI),H===n.UNSIGNED_INT&&(ie=n.RGB32UI),H===n.BYTE&&(ie=n.RGB8I),H===n.SHORT&&(ie=n.RGB16I),H===n.INT&&(ie=n.RGB32I)),y===n.RGBA_INTEGER&&(H===n.UNSIGNED_BYTE&&(ie=n.RGBA8UI),H===n.UNSIGNED_SHORT&&(ie=n.RGBA16UI),H===n.UNSIGNED_INT&&(ie=n.RGBA32UI),H===n.BYTE&&(ie=n.RGBA8I),H===n.SHORT&&(ie=n.RGBA16I),H===n.INT&&(ie=n.RGBA32I)),y===n.RGB&&(H===n.UNSIGNED_SHORT&&ye&&(ie=ye.RGB16_EXT),H===n.SHORT&&ye&&(ie=ye.RGB16_SNORM_EXT),H===n.UNSIGNED_INT_5_9_9_9_REV&&(ie=n.RGB9_E5),H===n.UNSIGNED_INT_10F_11F_11F_REV&&(ie=n.R11F_G11F_B10F)),y===n.RGBA){let ee=fe?Ar:st.getTransfer(Q);H===n.FLOAT&&(ie=n.RGBA32F),H===n.HALF_FLOAT&&(ie=n.RGBA16F),H===n.UNSIGNED_BYTE&&(ie=ee===dt?n.SRGB8_ALPHA8:n.RGBA8),H===n.UNSIGNED_SHORT&&ye&&(ie=ye.RGBA16_EXT),H===n.SHORT&&ye&&(ie=ye.RGBA16_SNORM_EXT),H===n.UNSIGNED_SHORT_4_4_4_4&&(ie=n.RGBA4),H===n.UNSIGNED_SHORT_5_5_5_1&&(ie=n.RGB5_A1)}return(ie===n.R16F||ie===n.R32F||ie===n.RG16F||ie===n.RG32F||ie===n.RGBA16F||ie===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ie}function _(A,y){let H;return A?y===null||y===$n||y===fs?H=n.DEPTH24_STENCIL8:y===qn?H=n.DEPTH32F_STENCIL8:y===Qs&&(H=n.DEPTH24_STENCIL8,ke("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):y===null||y===$n||y===fs?H=n.DEPTH_COMPONENT24:y===qn?H=n.DEPTH_COMPONENT32F:y===Qs&&(H=n.DEPTH_COMPONENT16),H}function w(A,y){return L(A)===!0||A.isFramebufferTexture&&A.minFilter!==Wt&&A.minFilter!==hn?Math.log2(Math.max(y.width,y.height))+1:A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?y.mipmaps.length:1}function X(A){let y=new WeakRef(A);i.get(A).__ref=y,x.add(y),S.register(A,y,y)}function O(A){let y=i.get(A).__ref;y!==void 0&&(x.delete(y),S.unregister(y))}function B(A){K(A.target)}function Z(A){I(A.target)}function K(A){A.removeEventListener("dispose",B),O(A),se(A),A.isVideoTexture&&u.delete(A),A.isHTMLTexture&&g.delete(A)}function I(A){A.removeEventListener("dispose",Z),O(A),re(A)}function q(){for(let A of x){let y=A.deref();y!==void 0&&(y.isRenderTarget===!0?I(y):K(y))}x.clear(),g.clear()}function se(A){let y=i.get(A);if(y.__webglInit===void 0)return;let H=A.source,ce=m.get(H);if(ce){let Q=ce[y.__cacheKey];Q.usedTimes--,Q.usedTimes===0&&F(A),Object.keys(ce).length===0&&m.delete(H)}i.remove(A)}function F(A){let y=i.get(A);n.deleteTexture(y.__webglTexture);let H=A.source,ce=m.get(H);delete ce[y.__cacheKey],o.memory.textures--}function re(A){let y=i.get(A);y.__depthDisposeCallback&&y.__depthDisposeCallback();let H=A.depthTexture;if(H&&H.renderTarget===A&&K(H),A.isWebGLCubeRenderTarget)for(let Q=0;Q<6;Q++){if(Array.isArray(y.__webglFramebuffer[Q]))for(let fe=0;fe<y.__webglFramebuffer[Q].length;fe++)n.deleteFramebuffer(y.__webglFramebuffer[Q][fe]);else n.deleteFramebuffer(y.__webglFramebuffer[Q]);y.__webglDepthbuffer&&n.deleteRenderbuffer(y.__webglDepthbuffer[Q])}else{if(Array.isArray(y.__webglFramebuffer))for(let Q=0;Q<y.__webglFramebuffer.length;Q++)n.deleteFramebuffer(y.__webglFramebuffer[Q]);else n.deleteFramebuffer(y.__webglFramebuffer);if(y.__webglDepthbuffer&&n.deleteRenderbuffer(y.__webglDepthbuffer),y.__webglMultisampledFramebuffer&&n.deleteFramebuffer(y.__webglMultisampledFramebuffer),y.__webglColorRenderbuffer)for(let Q=0;Q<y.__webglColorRenderbuffer.length;Q++)y.__webglColorRenderbuffer[Q]&&n.deleteRenderbuffer(y.__webglColorRenderbuffer[Q]);y.__webglDepthRenderbuffer&&n.deleteRenderbuffer(y.__webglDepthRenderbuffer)}let ce=A.textures;for(let Q=0,fe=ce.length;Q<fe;Q++){let ye=i.get(ce[Q]);ye.__webglTexture&&(n.deleteTexture(ye.__webglTexture),o.memory.textures--),i.remove(ce[Q])}i.remove(A)}let G=0;function ae(){G=0}function ne(){return G}function Pe(A){G=A}function Oe(){let A=G;return A>=s.maxTextures&&ke("WebGLTextures: Trying to use "+(A+1)+" texture units while this GPU supports only "+s.maxTextures),G+=1,A}function te(A){let y=[];return y.push(A.wrapS),y.push(A.wrapT),y.push(A.wrapR||0),y.push(A.magFilter),y.push(A.minFilter),y.push(A.anisotropy),y.push(A.internalFormat),y.push(A.format),y.push(A.type),y.push(A.generateMipmaps),y.push(A.mipmapsAutoUpdate),y.push(A.premultiplyAlpha),y.push(A.flipY),y.push(A.unpackAlignment),y.push(A.colorSpace),y.join()}function Se(A,y){let H=i.get(A);if(A.isVideoTexture&&vt(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&H.__version!==A.version){let ce=A.image;if(ce===null)ke("WebGLRenderer: Texture marked for update but no image data found.");else if(ce.complete===!1)ke("WebGLRenderer: Texture marked for update but image is incomplete");else{Et(H,A,y);return}}else A.isExternalTexture&&(H.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(n.TEXTURE_2D,H.__webglTexture,n.TEXTURE0+y)}function Te(A,y){let H=i.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&H.__version!==A.version){Et(H,A,y);return}else A.isExternalTexture&&(H.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(n.TEXTURE_2D_ARRAY,H.__webglTexture,n.TEXTURE0+y)}function Ne(A,y){let H=i.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&H.__version!==A.version){Et(H,A,y);return}t.bindTexture(n.TEXTURE_3D,H.__webglTexture,n.TEXTURE0+y)}function Me(A,y){let H=i.get(A);if(A.version>0&&H.__version!==A.version){zt(H,A,y);return}t.bindTexture(n.TEXTURE_CUBE_MAP,H.__webglTexture,n.TEXTURE0+y)}let He={[la]:n.REPEAT,[ti]:n.CLAMP_TO_EDGE,[ca]:n.MIRRORED_REPEAT},gt={[Wt]:n.NEAREST,[Of]:n.NEAREST_MIPMAP_NEAREST,[$r]:n.NEAREST_MIPMAP_LINEAR,[hn]:n.LINEAR,[Fa]:n.LINEAR_MIPMAP_NEAREST,[wi]:n.LINEAR_MIPMAP_LINEAR},Be={[zf]:n.NEVER,[vh]:n.ALWAYS,[Vf]:n.LESS,[xh]:n.LEQUAL,[Gf]:n.EQUAL,[yh]:n.GEQUAL,[Hf]:n.GREATER,[Wf]:n.NOTEQUAL};function at(A,y){if(y.type===qn&&e.has("OES_texture_float_linear")===!1&&(y.magFilter===hn||y.magFilter===Fa||y.magFilter===$r||y.magFilter===wi||y.minFilter===hn||y.minFilter===Fa||y.minFilter===$r||y.minFilter===wi)&&ke("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(A,n.TEXTURE_WRAP_S,He[y.wrapS]),n.texParameteri(A,n.TEXTURE_WRAP_T,He[y.wrapT]),(A===n.TEXTURE_3D||A===n.TEXTURE_2D_ARRAY)&&n.texParameteri(A,n.TEXTURE_WRAP_R,He[y.wrapR]),n.texParameteri(A,n.TEXTURE_MAG_FILTER,gt[y.magFilter]),n.texParameteri(A,n.TEXTURE_MIN_FILTER,gt[y.minFilter]),y.compareFunction&&(n.texParameteri(A,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(A,n.TEXTURE_COMPARE_FUNC,Be[y.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(y.magFilter===Wt||y.minFilter!==$r&&y.minFilter!==wi||y.type===qn&&e.has("OES_texture_float_linear")===!1)return;if(y.anisotropy>1||i.get(y).__currentAnisotropy){let H=e.get("EXT_texture_filter_anisotropic");n.texParameterf(A,H.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(y.anisotropy,s.getMaxAnisotropy())),i.get(y).__currentAnisotropy=y.anisotropy}}}function ot(A,y){let H=!1;A.__webglInit===void 0&&(A.__webglInit=!0,y.addEventListener("dispose",B),X(y));let ce=y.source,Q=m.get(ce);Q===void 0&&(Q={},m.set(ce,Q));let fe=te(y);if(fe!==A.__cacheKey){Q[fe]===void 0&&(Q[fe]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,H=!0),Q[fe].usedTimes++;let ye=Q[A.__cacheKey];ye!==void 0&&(Q[A.__cacheKey].usedTimes--,ye.usedTimes===0&&F(y)),A.__cacheKey=fe,A.__webglTexture=Q[fe].texture}return H}function je(A,y,H){return Math.floor(Math.floor(A/H)/y)}function Ct(A,y,H,ce){let fe=A.updateRanges;if(fe.length===0)t.texSubImage2D(n.TEXTURE_2D,0,0,0,y.width,y.height,H,ce,y.data);else{fe.sort((R,oe)=>R.start-oe.start);let ye=0;for(let R=1;R<fe.length;R++){let oe=fe[ye],j=fe[R],pe=oe.start+oe.count,ue=je(j.start,y.width,4),me=je(oe.start,y.width,4);j.start<=pe+1&&ue===me&&je(j.start+j.count-1,y.width,4)===ue?oe.count=Math.max(oe.count,j.start+j.count-oe.start):(++ye,fe[ye]=j)}fe.length=ye+1;let ie=t.getParameter(n.UNPACK_ROW_LENGTH),ee=t.getParameter(n.UNPACK_SKIP_PIXELS),ge=t.getParameter(n.UNPACK_SKIP_ROWS);t.pixelStorei(n.UNPACK_ROW_LENGTH,y.width);for(let R=0,oe=fe.length;R<oe;R++){let j=fe[R],pe=Math.floor(j.start/4),ue=Math.ceil(j.count/4),me=pe%y.width,Ce=Math.floor(pe/y.width),qe=ue,he=1;t.pixelStorei(n.UNPACK_SKIP_PIXELS,me),t.pixelStorei(n.UNPACK_SKIP_ROWS,Ce),t.texSubImage2D(n.TEXTURE_2D,0,me,Ce,qe,he,H,ce,y.data)}A.clearUpdateRanges(),t.pixelStorei(n.UNPACK_ROW_LENGTH,ie),t.pixelStorei(n.UNPACK_SKIP_PIXELS,ee),t.pixelStorei(n.UNPACK_SKIP_ROWS,ge)}}function Et(A,y,H){let ce=n.TEXTURE_2D;(y.isDataArrayTexture||y.isCompressedArrayTexture)&&(ce=n.TEXTURE_2D_ARRAY),y.isData3DTexture&&(ce=n.TEXTURE_3D);let Q=ot(A,y),fe=y.source;t.bindTexture(ce,A.__webglTexture,n.TEXTURE0+H);let ye=i.get(fe);if(fe.version!==ye.__version||Q===!0){if(t.activeTexture(n.TEXTURE0+H),(typeof ImageBitmap<"u"&&y.image instanceof ImageBitmap)===!1){let he=st.getPrimaries(st.workingColorSpace),Ue=y.colorSpace===Ei?null:st.getPrimaries(y.colorSpace),ze=y.colorSpace===Ei||he===Ue?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,y.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,y.premultiplyAlpha),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ze)}t.pixelStorei(n.UNPACK_ALIGNMENT,y.unpackAlignment);let ee=M(y.image,!1,s.maxTextureSize);ee=Fe(y,ee);let ge=r.convert(y.format,y.colorSpace),R=r.convert(y.type),oe=C(y.internalFormat,ge,R,y.normalized,y.colorSpace,y.isVideoTexture);at(ce,y);let j,pe=y.mipmaps,ue=y.isVideoTexture!==!0,me=ye.__version===void 0||Q===!0,Ce=fe.dataReady,qe=w(y,ee);if(y.isDepthTexture)oe=_(y.format===Ai,y.type),me&&(ue?t.texStorage2D(n.TEXTURE_2D,1,oe,ee.width,ee.height):t.texImage2D(n.TEXTURE_2D,0,oe,ee.width,ee.height,0,ge,R,null));else if(y.isDataTexture)if(pe.length>0){ue&&me&&t.texStorage2D(n.TEXTURE_2D,qe,oe,pe[0].width,pe[0].height);for(let he=0,Ue=pe.length;he<Ue;he++)j=pe[he],ue?Ce&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,j.width,j.height,ge,R,j.data):t.texImage2D(n.TEXTURE_2D,he,oe,j.width,j.height,0,ge,R,j.data);y.generateMipmaps=!1}else ue?(me&&t.texStorage2D(n.TEXTURE_2D,qe,oe,ee.width,ee.height),Ce&&Ct(y,ee,ge,R)):t.texImage2D(n.TEXTURE_2D,0,oe,ee.width,ee.height,0,ge,R,ee.data);else if(y.isCompressedTexture)if(y.isCompressedArrayTexture){ue&&me&&t.texStorage3D(n.TEXTURE_2D_ARRAY,qe,oe,pe[0].width,pe[0].height,ee.depth);for(let he=0,Ue=pe.length;he<Ue;he++)if(j=pe[he],y.format!==Zn)if(ge!==null)if(ue){if(Ce)if(y.layerUpdates.size>0){let ze=Ph(j.width,j.height,y.format,y.type);for(let we of y.layerUpdates){let rt=j.data.subarray(we*ze/j.data.BYTES_PER_ELEMENT,(we+1)*ze/j.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,we,j.width,j.height,1,ge,rt)}}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,0,j.width,j.height,ee.depth,ge,j.data)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,he,oe,j.width,j.height,ee.depth,0,j.data,0,0);else ke("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else ue?Ce&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,0,j.width,j.height,ee.depth,ge,R,j.data):t.texImage3D(n.TEXTURE_2D_ARRAY,he,oe,j.width,j.height,ee.depth,0,ge,R,j.data);y.layerUpdates.size>0&&y.clearLayerUpdates()}else{ue&&me&&t.texStorage2D(n.TEXTURE_2D,qe,oe,pe[0].width,pe[0].height);for(let he=0,Ue=pe.length;he<Ue;he++)j=pe[he],y.format!==Zn?ge!==null?ue?Ce&&t.compressedTexSubImage2D(n.TEXTURE_2D,he,0,0,j.width,j.height,ge,j.data):t.compressedTexImage2D(n.TEXTURE_2D,he,oe,j.width,j.height,0,j.data):ke("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ue?Ce&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,j.width,j.height,ge,R,j.data):t.texImage2D(n.TEXTURE_2D,he,oe,j.width,j.height,0,ge,R,j.data)}else if(y.isDataArrayTexture)if(ue){if(me&&t.texStorage3D(n.TEXTURE_2D_ARRAY,qe,oe,ee.width,ee.height,ee.depth),Ce)if(y.layerUpdates.size>0){let he=Ph(ee.width,ee.height,y.format,y.type);for(let Ue of y.layerUpdates){let ze=ee.data.subarray(Ue*he/ee.data.BYTES_PER_ELEMENT,(Ue+1)*he/ee.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,Ue,ee.width,ee.height,1,ge,R,ze)}y.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ee.width,ee.height,ee.depth,ge,R,ee.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,oe,ee.width,ee.height,ee.depth,0,ge,R,ee.data);else if(y.isData3DTexture)ue?(me&&t.texStorage3D(n.TEXTURE_3D,qe,oe,ee.width,ee.height,ee.depth),Ce&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ee.width,ee.height,ee.depth,ge,R,ee.data)):t.texImage3D(n.TEXTURE_3D,0,oe,ee.width,ee.height,ee.depth,0,ge,R,ee.data);else if(y.isFramebufferTexture){if(me)if(ue)t.texStorage2D(n.TEXTURE_2D,qe,oe,ee.width,ee.height);else{let he=ee.width,Ue=ee.height;for(let ze=0;ze<qe;ze++)t.texImage2D(n.TEXTURE_2D,ze,oe,he,Ue,0,ge,R,null),he>>=1,Ue>>=1}}else if(y.isHTMLTexture){if("texElementImage2D"in n){let he=n.canvas;if(he.hasAttribute("layoutsubtree")||he.setAttribute("layoutsubtree","true"),ee.parentNode!==he){he.appendChild(ee),g.add(y),he.onpaint=Ue=>{let ze=Ue.changedElements;for(let we of g)ze.includes(we.image)&&(we.needsUpdate=!0)},he.requestPaint();return}if(n.texElementImage2D.length===3)n.texElementImage2D(n.TEXTURE_2D,n.RGBA8,ee);else{let ze=n.RGBA,we=n.RGBA,rt=n.UNSIGNED_BYTE;n.texElementImage2D(n.TEXTURE_2D,0,ze,we,rt,ee)}n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}}else if(pe.length>0){if(ue&&me){let he=We(pe[0]);t.texStorage2D(n.TEXTURE_2D,qe,oe,he.width,he.height)}for(let he=0,Ue=pe.length;he<Ue;he++)j=pe[he],ue?Ce&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,ge,R,j):t.texImage2D(n.TEXTURE_2D,he,oe,ge,R,j);y.generateMipmaps=!1}else if(ue){if(me){let he=We(ee);t.texStorage2D(n.TEXTURE_2D,qe,oe,he.width,he.height)}Ce&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,ge,R,ee)}else t.texImage2D(n.TEXTURE_2D,0,oe,ge,R,ee);L(y)&&y.mipmapsAutoUpdate===!0&&E(ce),ye.__version=fe.version,y.onUpdate&&y.onUpdate(y)}A.__version=y.version}function zt(A,y,H){if(y.image.length!==6)return;let ce=ot(A,y),Q=y.source;t.bindTexture(n.TEXTURE_CUBE_MAP,A.__webglTexture,n.TEXTURE0+H);let fe=i.get(Q);if(Q.version!==fe.__version||ce===!0){t.activeTexture(n.TEXTURE0+H);let ye=st.getPrimaries(st.workingColorSpace),ie=y.colorSpace===Ei?null:st.getPrimaries(y.colorSpace),ee=y.colorSpace===Ei||ye===ie?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,y.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,y.premultiplyAlpha),t.pixelStorei(n.UNPACK_ALIGNMENT,y.unpackAlignment),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ee);let ge=y.isCompressedTexture||y.image[0].isCompressedTexture,R=y.image[0]&&y.image[0].isDataTexture,oe=[];for(let we=0;we<6;we++)!ge&&!R?oe[we]=M(y.image[we],!0,s.maxCubemapSize):oe[we]=R?y.image[we].image:y.image[we],oe[we]=Fe(y,oe[we]);let j=oe[0],pe=r.convert(y.format,y.colorSpace),ue=r.convert(y.type),me=C(y.internalFormat,pe,ue,y.normalized,y.colorSpace),Ce=y.isVideoTexture!==!0,qe=fe.__version===void 0||ce===!0,he=Q.dataReady,Ue=w(y,j);at(n.TEXTURE_CUBE_MAP,y);let ze;if(y.isDepthTexture){if(me=_(y.format===Ai,y.type),qe)if(Ce)t.texStorage2D(n.TEXTURE_CUBE_MAP,1,me,j.width,j.height);else for(let we=0;we<6;we++)t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,0,me,j.width,j.height,0,pe,ue,null)}else if(ge){Ce&&qe&&t.texStorage2D(n.TEXTURE_CUBE_MAP,Ue,me,j.width,j.height);for(let we=0;we<6;we++){ze=oe[we].mipmaps;for(let rt=0;rt<ze.length;rt++){let Tt=ze[rt];y.format!==Zn?pe!==null?Ce?he&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt,0,0,Tt.width,Tt.height,pe,Tt.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt,me,Tt.width,Tt.height,0,Tt.data):ke("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ce?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt,0,0,Tt.width,Tt.height,pe,ue,Tt.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt,me,Tt.width,Tt.height,0,pe,ue,Tt.data)}}}else{if(ze=y.mipmaps,Ce&&qe){ze.length>0&&Ue++;let we=We(oe[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,Ue,me,we.width,we.height)}for(let we=0;we<6;we++)if(R){Ce?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,0,0,0,oe[we].width,oe[we].height,pe,ue,oe[we].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,0,me,oe[we].width,oe[we].height,0,pe,ue,oe[we].data);for(let rt=0;rt<ze.length;rt++){let xn=ze[rt].image[we].image;Ce?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt+1,0,0,xn.width,xn.height,pe,ue,xn.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt+1,me,xn.width,xn.height,0,pe,ue,xn.data)}}else{Ce?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,0,0,0,pe,ue,oe[we]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,0,me,pe,ue,oe[we]);for(let rt=0;rt<ze.length;rt++){let Tt=ze[rt];Ce?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt+1,0,0,pe,ue,Tt.image[we]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+we,rt+1,me,pe,ue,Tt.image[we])}}}L(y)&&y.mipmapsAutoUpdate===!0&&E(n.TEXTURE_CUBE_MAP),fe.__version=Q.version,y.onUpdate&&y.onUpdate(y)}A.__version=y.version}function _t(A,y,H,ce,Q,fe){let ye=r.convert(H.format,H.colorSpace),ie=r.convert(H.type),ee=C(H.internalFormat,ye,ie,H.normalized,H.colorSpace),ge=i.get(y),R=i.get(H);if(R.__renderTarget=y,!ge.__hasExternalTextures){let oe=Math.max(1,y.width>>fe),j=Math.max(1,y.height>>fe);Q===n.TEXTURE_3D||Q===n.TEXTURE_2D_ARRAY?t.texImage3D(Q,fe,ee,oe,j,y.depth,0,ye,ie,null):t.texImage2D(Q,fe,ee,oe,j,0,ye,ie,null)}t.bindFramebuffer(n.FRAMEBUFFER,A),de(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ce,Q,R.__webglTexture,0,mt(y)):(Q===n.TEXTURE_2D||Q>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&Q<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ce,Q,R.__webglTexture,fe),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Nt(A,y,H){if(n.bindRenderbuffer(n.RENDERBUFFER,A),y.depthBuffer){let ce=y.depthTexture,Q=ce&&ce.isDepthTexture?ce.type:null,fe=_(y.stencilBuffer,Q),ye=y.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;de(y)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,mt(y),fe,y.width,y.height):H?n.renderbufferStorageMultisample(n.RENDERBUFFER,mt(y),fe,y.width,y.height):n.renderbufferStorage(n.RENDERBUFFER,fe,y.width,y.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,ye,n.RENDERBUFFER,A)}else{let ce=y.textures;for(let Q=0;Q<ce.length;Q++){let fe=ce[Q],ye=r.convert(fe.format,fe.colorSpace),ie=r.convert(fe.type),ee=C(fe.internalFormat,ye,ie,fe.normalized,fe.colorSpace);de(y)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,mt(y),ee,y.width,y.height):H?n.renderbufferStorageMultisample(n.RENDERBUFFER,mt(y),ee,y.width,y.height):n.renderbufferStorage(n.RENDERBUFFER,ee,y.width,y.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Pt(A,y,H){let ce=y.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(n.FRAMEBUFFER,A),!(y.depthTexture&&y.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let Q=i.get(y.depthTexture);Q.__renderTarget=y;let fe=ce?y.depthTexture.image[0]:y.depthTexture.image;(!Q.__webglTexture||fe.width!==y.width||fe.height!==y.height)&&(fe.width=y.width,fe.height=y.height,y.depthTexture.needsUpdate=!0),ce?Me(y.depthTexture,0):Se(y.depthTexture,0);let ye=Q.__webglTexture,ie=mt(y),ee=ce?n.TEXTURE_CUBE_MAP_POSITIVE_X+H:n.TEXTURE_2D,ge=y.depthTexture.format===Ai?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;if(y.depthTexture.format===vi)de(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ge,ee,ye,0,ie):n.framebufferTexture2D(n.FRAMEBUFFER,ge,ee,ye,0);else if(y.depthTexture.format===Ai)de(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ge,ee,ye,0,ie):n.framebufferTexture2D(n.FRAMEBUFFER,ge,ee,ye,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Yt(A){let y=i.get(A),H=A.isWebGLCubeRenderTarget===!0;if(y.__boundDepthTexture!==A.depthTexture){let ce=A.depthTexture;if(y.__depthDisposeCallback&&y.__depthDisposeCallback(),ce){let Q=()=>{delete y.__boundDepthTexture,delete y.__depthDisposeCallback,ce.removeEventListener("dispose",Q)};ce.addEventListener("dispose",Q),y.__depthDisposeCallback=Q}y.__boundDepthTexture=ce}if(A.depthTexture&&!y.__autoAllocateDepthBuffer)if(H)for(let ce=0;ce<6;ce++)Pt(y.__webglFramebuffer[ce],A,ce);else A.texture.mipmaps.length>0?Pt(y.__webglFramebuffer[0],A,0):Pt(y.__webglFramebuffer,A,0);else if(H){y.__webglDepthbuffer=[];for(let ce=0;ce<6;ce++)if(t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer[ce]),y.__webglDepthbuffer[ce]===void 0)y.__webglDepthbuffer[ce]=n.createRenderbuffer(),Nt(y.__webglDepthbuffer[ce],A,!1);else{let Q=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,fe=y.__webglDepthbuffer[ce];n.bindRenderbuffer(n.RENDERBUFFER,fe),n.framebufferRenderbuffer(n.FRAMEBUFFER,Q,n.RENDERBUFFER,fe)}}else if(A.texture.mipmaps.length>0?t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer[0]):t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer),y.__webglDepthbuffer===void 0)y.__webglDepthbuffer=n.createRenderbuffer(),Nt(y.__webglDepthbuffer,A,!1);else{let Q=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,fe=y.__webglDepthbuffer;n.bindRenderbuffer(n.RENDERBUFFER,fe),n.framebufferRenderbuffer(n.FRAMEBUFFER,Q,n.RENDERBUFFER,fe)}t.bindFramebuffer(n.FRAMEBUFFER,null)}function en(A,y,H){let ce=i.get(A);y!==void 0&&_t(ce.__webglFramebuffer,A,A.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),H!==void 0&&Yt(A)}function Xt(A){let y=A.texture,H=i.get(A),ce=i.get(y);A.addEventListener("dispose",Z),X(A);let Q=A.textures,fe=A.isWebGLCubeRenderTarget===!0,ye=Q.length>1;if(ye||(ce.__webglTexture===void 0&&(ce.__webglTexture=n.createTexture()),ce.__version=y.version,o.memory.textures++),fe){H.__webglFramebuffer=[];for(let ie=0;ie<6;ie++)if(y.mipmaps.length>0){H.__webglFramebuffer[ie]=[];for(let ee=0;ee<y.mipmaps.length;ee++)H.__webglFramebuffer[ie][ee]=n.createFramebuffer()}else H.__webglFramebuffer[ie]=n.createFramebuffer()}else{if(y.mipmaps.length>0){H.__webglFramebuffer=[];for(let ie=0;ie<y.mipmaps.length;ie++)H.__webglFramebuffer[ie]=n.createFramebuffer()}else H.__webglFramebuffer=n.createFramebuffer();if(ye)for(let ie=0,ee=Q.length;ie<ee;ie++){let ge=i.get(Q[ie]);ge.__webglTexture===void 0&&(ge.__webglTexture=n.createTexture(),o.memory.textures++)}if(A.samples>0&&de(A)===!1){H.__webglMultisampledFramebuffer=n.createFramebuffer(),H.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,H.__webglMultisampledFramebuffer);for(let ie=0;ie<Q.length;ie++){let ee=Q[ie];H.__webglColorRenderbuffer[ie]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,H.__webglColorRenderbuffer[ie]);let ge=r.convert(ee.format,ee.colorSpace),R=r.convert(ee.type),oe=C(ee.internalFormat,ge,R,ee.normalized,ee.colorSpace,A.isXRRenderTarget===!0),j=mt(A);n.renderbufferStorageMultisample(n.RENDERBUFFER,j,oe,A.width,A.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ie,n.RENDERBUFFER,H.__webglColorRenderbuffer[ie])}n.bindRenderbuffer(n.RENDERBUFFER,null),A.depthBuffer&&(H.__webglDepthRenderbuffer=n.createRenderbuffer(),Nt(H.__webglDepthRenderbuffer,A,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(fe){t.bindTexture(n.TEXTURE_CUBE_MAP,ce.__webglTexture),at(n.TEXTURE_CUBE_MAP,y);for(let ie=0;ie<6;ie++)if(y.mipmaps.length>0)for(let ee=0;ee<y.mipmaps.length;ee++)_t(H.__webglFramebuffer[ie][ee],A,y,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+ie,ee);else _t(H.__webglFramebuffer[ie],A,y,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+ie,0);L(y)?E(n.TEXTURE_CUBE_MAP):y.mipmaps.length>0&&n.texParameteri(n.TEXTURE_CUBE_MAP,n.TEXTURE_MAX_LEVEL,y.mipmaps.length-1),t.unbindTexture()}else if(ye){for(let ie=0,ee=Q.length;ie<ee;ie++){let ge=Q[ie],R=i.get(ge),oe=n.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(oe=A.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(oe,R.__webglTexture),at(oe,ge),_t(H.__webglFramebuffer,A,ge,n.COLOR_ATTACHMENT0+ie,oe,0),L(ge)&&E(oe)}t.unbindTexture()}else{let ie=n.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(ie=A.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(ie,ce.__webglTexture),at(ie,y),y.mipmaps.length>0)for(let ee=0;ee<y.mipmaps.length;ee++)_t(H.__webglFramebuffer[ee],A,y,n.COLOR_ATTACHMENT0,ie,ee);else _t(H.__webglFramebuffer,A,y,n.COLOR_ATTACHMENT0,ie,0);L(y)?E(ie):y.mipmaps.length>0&&n.texParameteri(ie,n.TEXTURE_MAX_LEVEL,y.mipmaps.length-1),t.unbindTexture()}A.depthBuffer&&Yt(A)}function k(A){let y=A.textures;for(let H=0,ce=y.length;H<ce;H++){let Q=y[H];if(L(Q)&&Q.mipmapsAutoUpdate===!0){let fe=P(A),ye=i.get(Q).__webglTexture;t.bindTexture(fe,ye),E(fe),t.unbindTexture()}}}let tn=[];function pt(A){if(A.samples>0){if(de(A)===!1){let y=A.textures,H=A.width,ce=A.height,Q=n.COLOR_BUFFER_BIT,fe=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ye=i.get(A),ie=y.length>1;if(ie)for(let ge=0;ge<y.length;ge++)t.bindFramebuffer(n.FRAMEBUFFER,ye.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ge,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,ye.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ge,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,ye.__webglMultisampledFramebuffer),A.texture.mipmaps.length>0?t.bindFramebuffer(n.DRAW_FRAMEBUFFER,ye.__webglFramebuffer[0]):t.bindFramebuffer(n.DRAW_FRAMEBUFFER,ye.__webglFramebuffer);for(let ge=0;ge<y.length;ge++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(Q|=n.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(Q|=n.STENCIL_BUFFER_BIT)),ie){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,ye.__webglColorRenderbuffer[ge]);let R=i.get(y[ge]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,R,0)}n.blitFramebuffer(0,0,H,ce,0,0,H,ce,Q,n.NEAREST),h===!0&&(tn.length=0,tn.push(n.COLOR_ATTACHMENT0+ge),A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&tn.push(fe),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,tn))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),ie)for(let ge=0;ge<y.length;ge++){t.bindFramebuffer(n.FRAMEBUFFER,ye.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ge,n.RENDERBUFFER,ye.__webglColorRenderbuffer[ge]);let R=i.get(y[ge]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,ye.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ge,n.TEXTURE_2D,R,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,ye.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&h){let y=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[y])}}}function mt(A){return Math.min(s.maxSamples,A.samples)}function de(A){let y=i.get(A);return A.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&y.__useRenderToTexture!==!1}function vt(A){let y=o.render.frame;u.get(A)!==y&&(u.set(A,y),A.update())}function Fe(A,y){let H=A.colorSpace,ce=A.format,Q=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||H!==wr&&H!==Ei&&(st.getTransfer(H)===dt?(ce!==Zn||Q!==gn)&&ke("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):Xe("WebGLTextures: Unsupported texture color space:",H)),y}function We(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(c.width=A.naturalWidth||A.width,c.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(c.width=A.displayWidth,c.height=A.displayHeight):(c.width=A.width,c.height=A.height),c}this.allocateTextureUnit=Oe,this.resetTextureUnits=ae,this.getTextureUnits=ne,this.setTextureUnits=Pe,this.setTexture2D=Se,this.setTexture2DArray=Te,this.setTexture3D=Ne,this.setTextureCube=Me,this.rebindTextures=en,this.setupRenderTarget=Xt,this.updateRenderTargetMipmap=k,this.updateMultisampleRenderTarget=pt,this.setupDepthRenderbuffer=Yt,this.setupFrameBufferTexture=_t,this.useMultisampledRTT=de,this.dispose=q}function Jv(n,e){function t(i,s=Ei){let r,o=st.getTransfer(s);if(i===gn)return n.UNSIGNED_BYTE;if(i===ka)return n.UNSIGNED_SHORT_4_4_4_4;if(i===za)return n.UNSIGNED_SHORT_5_5_5_1;if(i===fh)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===ph)return n.UNSIGNED_INT_10F_11F_11F_REV;if(i===uh)return n.BYTE;if(i===dh)return n.SHORT;if(i===Qs)return n.UNSIGNED_SHORT;if(i===Ba)return n.INT;if(i===$n)return n.UNSIGNED_INT;if(i===qn)return n.FLOAT;if(i===Yn)return n.HALF_FLOAT;if(i===mh)return n.ALPHA;if(i===gh)return n.RGB;if(i===Zn)return n.RGBA;if(i===vi)return n.DEPTH_COMPONENT;if(i===Ai)return n.DEPTH_STENCIL;if(i===_h)return n.RED;if(i===Va)return n.RED_INTEGER;if(i===qi)return n.RG;if(i===Ga)return n.RG_INTEGER;if(i===Ha)return n.RGBA_INTEGER;if(i===qr||i===Yr||i===Zr||i===Jr)if(o===dt)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===qr)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===Yr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===Zr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===Jr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===qr)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===Yr)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===Zr)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===Jr)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===Wa||i===Xa||i===$a||i===qa)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===Wa)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===Xa)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===$a)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===qa)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===Ya||i===Za||i===Ja||i===Ka||i===ja||i===Kr||i===Qa)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(i===Ya||i===Za)return o===dt?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===Ja)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(i===Ka)return r.COMPRESSED_R11_EAC;if(i===ja)return r.COMPRESSED_SIGNED_R11_EAC;if(i===Kr)return r.COMPRESSED_RG11_EAC;if(i===Qa)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(i===el||i===tl||i===nl||i===il||i===sl||i===rl||i===ol||i===al||i===ll||i===cl||i===hl||i===ul||i===dl||i===fl)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(i===el)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===tl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===nl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===il)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===sl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===rl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===ol)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===al)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===ll)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===cl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===hl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===ul)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===dl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===fl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===pl||i===ml||i===gl)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(i===pl)return o===dt?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===ml)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===gl)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===_l||i===xl||i===jr||i===yl)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(i===_l)return r.COMPRESSED_RED_RGTC1_EXT;if(i===xl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===jr)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===yl)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===fs?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:t}}var Kv=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,jv=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,kh=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let i=new Ur(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=i}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,i=new ni({vertexShader:Kv,fragmentShader:jv,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Ln(new Or(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},zh=class extends Xn{constructor(e,t){super();let i=this,s=null,r=1,o=null,l="local-floor",h=1,c=null,u=null,g=null,a=null,m=null,x=null,S=typeof XRWebGLBinding<"u",f=new kh,p={},M=t.getContextAttributes(),L=null,E=null,P=[],C=[],_=new $e,w=null,X=null,O=new ln;O.viewport=new wt;let B=new ln;B.viewport=new wt;let Z=[O,B],K=new Na,I=null,q=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(te){let Se=P[te];return Se===void 0&&(Se=new Xs,P[te]=Se),Se.getTargetRaySpace()},this.getControllerGrip=function(te){let Se=P[te];return Se===void 0&&(Se=new Xs,P[te]=Se),Se.getGripSpace()},this.getHand=function(te){let Se=P[te];return Se===void 0&&(Se=new Xs,P[te]=Se),Se.getHandSpace()};function se(te){let Se=C.indexOf(te.inputSource);if(Se===-1)return;let Te=P[Se];Te!==void 0&&(Te.update(te.inputSource,te.frame,c||o),Te.dispatchEvent({type:te.type,data:te.inputSource}))}function F(){s.removeEventListener("select",se),s.removeEventListener("selectstart",se),s.removeEventListener("selectend",se),s.removeEventListener("squeeze",se),s.removeEventListener("squeezestart",se),s.removeEventListener("squeezeend",se),s.removeEventListener("end",F),s.removeEventListener("inputsourceschange",re);for(let te=0;te<P.length;te++){let Se=C[te];Se!==null&&(C[te]=null,P[te].disconnect(Se))}I=null,q=null,f.reset();for(let te in p)delete p[te];if(e.setRenderTarget(L),m=null,a=null,g=null,s=null,E=null,Oe.stop(),i.isPresenting=!1,e.setPixelRatio(w),e.setSize(_.width,_.height,!1),X!==null){let te=X.camera;te.fov=X.fov,te.zoom=X.zoom,te.updateProjectionMatrix(),X=null}i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(te){r=te,i.isPresenting===!0&&ke("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(te){l=te,i.isPresenting===!0&&ke("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(te){c=te},this.getBaseLayer=function(){return a!==null?a:m},this.getBinding=function(){return g===null&&S&&(g=new XRWebGLBinding(s,t)),g},this.getFrame=function(){return x},this.getSession=function(){return s},this.setSession=async function(te){if(s=te,s!==null){if(L=e.getRenderTarget(),s.addEventListener("select",se),s.addEventListener("selectstart",se),s.addEventListener("selectend",se),s.addEventListener("squeeze",se),s.addEventListener("squeezestart",se),s.addEventListener("squeezeend",se),s.addEventListener("end",F),s.addEventListener("inputsourceschange",re),M.xrCompatible!==!0&&await t.makeXRCompatible(),w=e.getPixelRatio(),e.getSize(_),S&&"createProjectionLayer"in XRWebGLBinding.prototype){let Te=null,Ne=null,Me=null;M.depth&&(Me=M.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,Te=M.stencil?Ai:vi,Ne=M.stencil?fs:$n);let He={colorFormat:t.RGBA8,depthFormat:Me,scaleFactor:r};g=this.getBinding(),a=g.createProjectionLayer(He),s.updateRenderState({layers:[a]}),e.setPixelRatio(1),e.setSize(a.textureWidth,a.textureHeight,!1),E=new An(a.textureWidth,a.textureHeight,{format:Zn,type:gn,depthTexture:new Mi(a.textureWidth,a.textureHeight,Ne,void 0,void 0,void 0,void 0,void 0,void 0,Te),stencilBuffer:M.stencil,colorSpace:e.outputColorSpace,samples:M.antialias?4:0,resolveDepthBuffer:a.ignoreDepthValues===!1,resolveStencilBuffer:a.ignoreDepthValues===!1,storeMultisampledDepthBuffer:a.ignoreDepthValues===!1,storeMultisampledStencilBuffer:a.ignoreDepthValues===!1})}else{let Te={antialias:M.antialias,alpha:!0,depth:M.depth,stencil:M.stencil,framebufferScaleFactor:r};m=new XRWebGLLayer(s,t,Te),s.updateRenderState({baseLayer:m}),e.setPixelRatio(1),e.setSize(m.framebufferWidth,m.framebufferHeight,!1),E=new An(m.framebufferWidth,m.framebufferHeight,{format:Zn,type:gn,colorSpace:e.outputColorSpace,stencilBuffer:M.stencil,resolveDepthBuffer:m.ignoreDepthValues===!1,resolveStencilBuffer:m.ignoreDepthValues===!1,storeMultisampledDepthBuffer:m.ignoreDepthValues===!1,storeMultisampledStencilBuffer:m.ignoreDepthValues===!1})}E.isXRRenderTarget=!0,this.setFoveation(h),c=null,o=await s.requestReferenceSpace(l),Oe.setContext(s),Oe.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return f.getDepthTexture()};function re(te){for(let Se=0;Se<te.removed.length;Se++){let Te=te.removed[Se],Ne=C.indexOf(Te);Ne>=0&&(C[Ne]=null,P[Ne].disconnect(Te))}for(let Se=0;Se<te.added.length;Se++){let Te=te.added[Se],Ne=C.indexOf(Te);if(Ne===-1){for(let He=0;He<P.length;He++)if(He>=C.length){C.push(Te),Ne=He;break}else if(C[He]===null){C[He]=Te,Ne=He;break}if(Ne===-1)break}let Me=P[Ne];Me&&Me.connect(Te)}}function G(te,Se){Se===null?te.matrixWorld.copy(te.matrix):te.matrixWorld.multiplyMatrices(Se.matrixWorld,te.matrix),te.matrixWorldInverse.copy(te.matrixWorld).invert()}this.updateCamera=function(te){if(s===null)return;let Se=te.near,Te=te.far;f.texture!==null&&(f.depthNear>0&&(Se=f.depthNear),f.depthFar>0&&(Te=f.depthFar)),K.near=B.near=O.near=Se,K.far=B.far=O.far=Te,(I!==K.near||q!==K.far)&&(s.updateRenderState({depthNear:K.near,depthFar:K.far}),I=K.near,q=K.far),K.layers.mask=te.layers.mask|6,O.layers.mask=K.layers.mask&-5,B.layers.mask=K.layers.mask&-3;let Ne=te.parent,Me=K.cameras;G(K,Ne);for(let He=0;He<Me.length;He++)G(Me[He],Ne);K.projectionMatrix.copy(O.projectionMatrix),K.projectionMatrixInverse.copy(O.projectionMatrixInverse),X===null&&te.isPerspectiveCamera&&(X={camera:te,fov:te.fov,zoom:te.zoom}),ae(te,K,Ne)};function ae(te,Se,Te){Te===null?te.matrix.copy(Se.matrixWorld):(te.matrix.copy(Te.matrixWorld),te.matrix.invert(),te.matrix.multiply(Se.matrixWorld)),te.matrix.decompose(te.position,te.quaternion,te.scale),te.updateMatrixWorld(!0),te.projectionMatrix.copy(Se.projectionMatrix),te.projectionMatrixInverse.copy(Se.projectionMatrixInverse),te.isPerspectiveCamera&&(te.fov=Hs*2*Math.atan(1/te.projectionMatrix.elements[5]),te.zoom=1)}this.getCamera=function(){return K},this.getFoveation=function(){if(!(a===null&&m===null))return h},this.setFoveation=function(te){h=te,a!==null&&(a.fixedFoveation=te),m!==null&&m.fixedFoveation!==void 0&&(m.fixedFoveation=te)},this.hasDepthSensing=function(){return f.texture!==null},this.getDepthSensingMesh=function(){return f.getMesh(K)},this.getCameraTexture=function(te){return p[te]};let ne=null;function Pe(te,Se){if(u=Se.getViewerPose(c||o),x=Se,u!==null){let Te=u.views;m!==null&&(e.setRenderTargetFramebuffer(E,m.framebuffer),e.setRenderTarget(E));let Ne=!1;Te.length!==K.cameras.length&&(K.cameras.length=0,Ne=!0);for(let Be=0;Be<Te.length;Be++){let at=Te[Be],ot=null;if(m!==null)ot=m.getViewport(at);else{let Ct=g.getViewSubImage(a,at);ot=Ct.viewport,Be===0&&(e.setRenderTargetTextures(E,Ct.colorTexture,Ct.depthStencilTexture),e.setRenderTarget(E))}let je=Z[Be];je===void 0&&(je=new ln,je.layers.enable(Be),je.viewport=new wt,Z[Be]=je),je.matrix.fromArray(at.transform.matrix),je.matrix.decompose(je.position,je.quaternion,je.scale),je.projectionMatrix.fromArray(at.projectionMatrix),je.projectionMatrixInverse.copy(je.projectionMatrix).invert(),je.viewport.set(ot.x,ot.y,ot.width,ot.height),Be===0&&(K.matrix.copy(je.matrix),K.matrix.decompose(K.position,K.quaternion,K.scale)),Ne===!0&&K.cameras.push(je)}let Me=s.enabledFeatures;if(Me&&Me.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&S){g=i.getBinding();let Be=g.getDepthInformation(Te[0]);Be&&Be.isValid&&Be.texture&&f.init(Be,s.renderState)}if(Me&&Me.includes("camera-access")&&S){e.state.unbindTexture(),g=i.getBinding();for(let Be=0;Be<Te.length;Be++){let at=Te[Be].camera;if(at){let ot=p[at];ot||(ot=new Ur,p[at]=ot);let je=g.getCameraImage(at);ot.sourceTexture=je}}}}for(let Te=0;Te<P.length;Te++){let Ne=C[Te],Me=P[Te];Ne!==null&&Me!==void 0&&Me.update(Ne,Se,c||o)}ne&&ne(te,Se),Se.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:Se}),x=null}let Oe=new Mp;Oe.setAnimationLoop(Pe),this.setAnimationLoop=function(te){ne=te},this.dispose=function(){}}},Qv=new Mt,Dp=new Ye;Dp.set(-1,0,0,0,1,0,0,0,1);function eb(n,e){function t(f,p){f.matrixAutoUpdate===!0&&f.updateMatrix(),p.value.copy(f.matrix)}function i(f,p){p.color.getRGB(f.fogColor.value,Th(n)),p.isFog?(f.fogNear.value=p.near,f.fogFar.value=p.far):p.isFogExp2&&(f.fogDensity.value=p.density)}function s(f,p,M,L,E){p.isNodeMaterial?p.uniformsNeedUpdate=!1:p.isMeshBasicMaterial?r(f,p):p.isMeshLambertMaterial?(r(f,p),p.envMap&&(f.envMapIntensity.value=p.envMapIntensity)):p.isMeshToonMaterial?(r(f,p),g(f,p)):p.isMeshPhongMaterial?(r(f,p),u(f,p),p.envMap&&(f.envMapIntensity.value=p.envMapIntensity)):p.isMeshStandardMaterial?(r(f,p),a(f,p),p.isMeshPhysicalMaterial&&m(f,p,E)):p.isMeshMatcapMaterial?(r(f,p),x(f,p)):p.isMeshDepthMaterial?r(f,p):p.isMeshDistanceMaterial?(r(f,p),S(f,p)):p.isMeshNormalMaterial?r(f,p):p.isLineBasicMaterial?(o(f,p),p.isLineDashedMaterial&&l(f,p)):p.isPointsMaterial?h(f,p,M,L):p.isSpriteMaterial?c(f,p):p.isShadowMaterial?(f.color.value.copy(p.color),f.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(f,p){f.opacity.value=p.opacity,p.color&&f.diffuse.value.copy(p.color),p.emissive&&f.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(f.map.value=p.map,t(p.map,f.mapTransform)),p.alphaMap&&(f.alphaMap.value=p.alphaMap,t(p.alphaMap,f.alphaMapTransform)),p.bumpMap&&(f.bumpMap.value=p.bumpMap,t(p.bumpMap,f.bumpMapTransform),f.bumpScale.value=p.bumpScale,p.side===un&&(f.bumpScale.value*=-1)),p.normalMap&&(f.normalMap.value=p.normalMap,t(p.normalMap,f.normalMapTransform),f.normalScale.value.copy(p.normalScale),p.side===un&&f.normalScale.value.negate()),p.displacementMap&&(f.displacementMap.value=p.displacementMap,t(p.displacementMap,f.displacementMapTransform),f.displacementScale.value=p.displacementScale,f.displacementBias.value=p.displacementBias),p.emissiveMap&&(f.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,f.emissiveMapTransform)),p.specularMap&&(f.specularMap.value=p.specularMap,t(p.specularMap,f.specularMapTransform)),p.alphaTest>0&&(f.alphaTest.value=p.alphaTest);let M=e.get(p),L=M.envMap,E=M.envMapRotation;L&&(f.envMap.value=L,f.envMapRotation.value.setFromMatrix4(Qv.makeRotationFromEuler(E)).transpose(),L.isCubeTexture&&L.isRenderTargetTexture===!1&&f.envMapRotation.value.premultiply(Dp),f.reflectivity.value=p.reflectivity,f.ior.value=p.ior,f.refractionRatio.value=p.refractionRatio),p.lightMap&&(f.lightMap.value=p.lightMap,f.lightMapIntensity.value=p.lightMapIntensity,t(p.lightMap,f.lightMapTransform)),p.aoMap&&(f.aoMap.value=p.aoMap,f.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,f.aoMapTransform))}function o(f,p){f.diffuse.value.copy(p.color),f.opacity.value=p.opacity,p.map&&(f.map.value=p.map,t(p.map,f.mapTransform))}function l(f,p){f.dashSize.value=p.dashSize,f.totalSize.value=p.dashSize+p.gapSize,f.scale.value=p.scale}function h(f,p,M,L){f.diffuse.value.copy(p.color),f.opacity.value=p.opacity,f.size.value=p.size*M,f.scale.value=L*.5,p.map&&(f.map.value=p.map,t(p.map,f.uvTransform)),p.alphaMap&&(f.alphaMap.value=p.alphaMap,t(p.alphaMap,f.alphaMapTransform)),p.alphaTest>0&&(f.alphaTest.value=p.alphaTest)}function c(f,p){f.diffuse.value.copy(p.color),f.opacity.value=p.opacity,f.rotation.value=p.rotation,p.map&&(f.map.value=p.map,t(p.map,f.mapTransform)),p.alphaMap&&(f.alphaMap.value=p.alphaMap,t(p.alphaMap,f.alphaMapTransform)),p.alphaTest>0&&(f.alphaTest.value=p.alphaTest)}function u(f,p){f.specular.value.copy(p.specular),f.shininess.value=Math.max(p.shininess,1e-4)}function g(f,p){p.gradientMap&&(f.gradientMap.value=p.gradientMap)}function a(f,p){f.metalness.value=p.metalness,p.metalnessMap&&(f.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,f.metalnessMapTransform)),f.roughness.value=p.roughness,p.roughnessMap&&(f.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,f.roughnessMapTransform)),p.envMap&&(f.envMapIntensity.value=p.envMapIntensity)}function m(f,p,M){f.ior.value=p.ior,p.diffuseRoughness>0&&(f.diffuseRoughness.value=p.diffuseRoughness,p.diffuseRoughnessMap&&(f.diffuseRoughnessMap.value=p.diffuseRoughnessMap,t(p.diffuseRoughnessMap,f.diffuseRoughnessMapTransform))),p.sheen>0&&(f.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),f.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(f.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,f.sheenColorMapTransform)),p.sheenRoughnessMap&&(f.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,f.sheenRoughnessMapTransform))),p.clearcoat>0&&(f.clearcoat.value=p.clearcoat,f.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(f.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,f.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(f.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,f.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(f.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,f.clearcoatNormalMapTransform),f.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===un&&f.clearcoatNormalScale.value.negate())),p.dispersion>0&&(f.dispersion.value=p.dispersion),p.retroreflectivity>0&&(f.retroreflectivity.value=p.retroreflectivity),p.iridescence>0&&(f.iridescence.value=p.iridescence,f.iridescenceIOR.value=p.iridescenceIOR,f.iridescenceThicknessMinimum.value=p.iridescenceThicknessMinimum,f.iridescenceThicknessMaximum.value=p.iridescenceThicknessMaximum,p.iridescenceMap&&(f.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,f.iridescenceMapTransform)),p.iridescenceThicknessMap&&(f.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,f.iridescenceThicknessMapTransform))),p.transmission>0&&(f.transmission.value=p.transmission,f.transmissionSamplerMap.value=M.texture,f.transmissionSamplerSize.value.set(M.width,M.height),p.transmissionMap&&(f.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,f.transmissionMapTransform)),f.thickness.value=p.thickness,p.thicknessMap&&(f.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,f.thicknessMapTransform)),f.attenuationDistance.value=p.attenuationDistance,f.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(f.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(f.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,f.anisotropyMapTransform))),f.specularIntensity.value=p.specularIntensity,f.specularColor.value.copy(p.specularColor),p.specularColorMap&&(f.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,f.specularColorMapTransform)),p.specularIntensityMap&&(f.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,f.specularIntensityMapTransform))}function x(f,p){p.matcap&&(f.matcap.value=p.matcap)}function S(f,p){let M=e.get(p).light;f.referencePosition.value.setFromMatrixPosition(M.matrixWorld),f.nearDistance.value=M.shadow.camera.near,f.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function tb(n,e,t,i){let s={},r={};function o(M,L){let E=L.program;i.uniformBlockBinding(M,E,s[M.id])}function l(M,L){let E=s[M.id];E===void 0&&(x(M),E=h(M),s[M.id]=E,M.addEventListener("dispose",f));let P=L.program;i.updateUBOMapping(M,P);let C=e.render.frame;r[M.id]!==C&&(c(M),r[M.id]=C)}function h(M){let L=n.createBuffer(),E=M.__size,P=M.usage;return n.bindBuffer(n.UNIFORM_BUFFER,L),n.bufferData(n.UNIFORM_BUFFER,E,P),n.bindBuffer(n.UNIFORM_BUFFER,null),L}function c(M){let L=s[M.id],E=M.uniforms,P=M.__cache;n.bindBuffer(n.UNIFORM_BUFFER,L);for(let C=0,_=E.length;C<_;C++){let w=E[C];if(Array.isArray(w))for(let X=0,O=w.length;X<O;X++)u(w[X],C,X,P);else u(w,C,0,P)}n.bindBuffer(n.UNIFORM_BUFFER,null)}function u(M,L,E,P){if(a(M,L,E,P)===!0){let C=M.__offset,_=M.value;if(Array.isArray(_)){let w=0;for(let X=0;X<_.length;X++){let O=_[X],B=S(O,!0);g(O,M.__data,w),w+=B.storage/Float32Array.BYTES_PER_ELEMENT}}else g(_,M.__data,0);n.bufferSubData(n.UNIFORM_BUFFER,C,M.__data)}}function g(M,L,E){typeof M=="number"||typeof M=="boolean"?L[E]=M:M.isMatrix3?(L[E]=M.elements[0],L[E+1]=M.elements[1],L[E+2]=M.elements[2],L[E+3]=0,L[E+4]=M.elements[3],L[E+5]=M.elements[4],L[E+6]=M.elements[5],L[E+7]=0,L[E+8]=M.elements[6],L[E+9]=M.elements[7],L[E+10]=M.elements[8],L[E+11]=0):ArrayBuffer.isView(M)?L.set(M.subarray(0,L.length-E),E):M.toArray(L,E)}function a(M,L,E,P){let C=M.value,_=L+"_"+E;if(Array.isArray(C)){P[_]===void 0&&(P[_]=[]);let w=P[_],X=!1;for(let O=0;O<C.length;O++)m(C[O],w,O)===!0&&(X=!0);return X}return m(C,P,_)}function m(M,L,E){if(L[E]===void 0)return typeof M=="number"||typeof M=="boolean"?L[E]=M:ArrayBuffer.isView(M)?L[E]=M.slice():L[E]=M.clone(),!0;{let P=L[E];if(typeof M=="number"||typeof M=="boolean"){if(P!==M)return L[E]=M,!0}else{if(ArrayBuffer.isView(M))return!0;if(P.equals(M)===!1)return P.copy(M),!0}}return!1}function x(M){let L=M.uniforms,E=0,P=16;for(let _=0,w=L.length;_<w;_++){let X=Array.isArray(L[_])?L[_]:[L[_]];for(let O=0,B=X.length;O<B;O++){let Z=X[O],K=Array.isArray(Z.value)?Z.value:[Z.value],I=Array.isArray(L[_])||Array.isArray(Z.value),q=E;for(let F=0,re=K.length;F<re;F++){let G=K[F],ae=S(G,I),ne=E%P,Pe=ne%ae.boundary,Oe=ne+Pe;E+=Pe,Oe!==0&&P-Oe<ae.storage&&(E+=P-Oe),F===0&&(q=E),E+=ae.storage}let se=Z.type==="int"?Int32Array:Z.type==="uint"?Uint32Array:Float32Array;Z.__data=new se((E-q)/Float32Array.BYTES_PER_ELEMENT),Z.__offset=q}}let C=E%P;return C>0&&(E+=P-C),M.__size=E,M.__cache={},this}function S(M,L){let E={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(E.boundary=4,E.storage=4):M.isVector2?(E.boundary=8,E.storage=8):M.isVector3||M.isColor?(E.boundary=16,E.storage=12):M.isVector4?(E.boundary=16,E.storage=16):M.isMatrix3?(E.boundary=16,E.storage=48):M.isMatrix4?(E.boundary=16,E.storage=64):M.isTexture?ke("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(M)?(E.boundary=16,E.storage=M.byteLength):ke("WebGLRenderer: Unsupported uniform value type.",M),L===!0&&(E.boundary=16,E.storage=Math.ceil(E.storage/16)*16),E}function f(M){let L=M.target;L.removeEventListener("dispose",f),n.deleteBuffer(s[L.id]),delete s[L.id],delete r[L.id]}function p(){for(let M in s)n.deleteBuffer(s[M]);s={},r={}}return{bind:o,update:l,dispose:p}}var nb=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),si=null;function ib(){return si===null&&(si=new ma(nb,16,16,qi,Yn),si.name="DFG_LUT",si.minFilter=hn,si.magFilter=hn,si.wrapS=ti,si.wrapT=ti,si.generateMipmaps=!1,si.needsUpdate=!0),si}var wl=class{constructor(e={}){let{canvas:t=$f(),context:i=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:l=!1,premultipliedAlpha:h=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:g=!1,reversedDepthBuffer:a=!1,outputBufferType:m=gn}=e;this.isWebGLRenderer=!0;let x;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");x=i.getContextAttributes().alpha}else x=o;let S=m,f=new Set([Ha,Ga,Va]),p=new Set([gn,$n,Qs,fs,ka,za]),M=new Uint32Array(4),L=new Int32Array(4),E={textures:[],min:[],max:[],resolution:[]},P=null,C=null,_=[],w=[],X=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=ii,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let O=this,B=!1,Z=null,K=null,I=null,q=null;this._outputColorSpace=an;let se=0,F=0,re=null,G=-1,ae=null,ne=new wt,Pe=new wt,Oe=null,te=new nt(0),Se=0,Te=t.width,Ne=t.height,Me=1,He=null,gt=null,Be=new wt(0,0,Te,Ne),at=new wt(0,0,Te,Ne),ot=!1,je=new zi,Ct=new ga,Et=!1,zt=!1,_t=new Mt,Nt=new V,Pt=new wt,Yt={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},en=!1;function Xt(){return re===null?Me:1}let k=i;function tn(b,N){return t.getContext(b,N)}let pt,mt,de,vt,Fe,We,A,y,H,ce,Q,fe,ye,ie,ee,ge,R,oe,j,pe,ue,me,Ce;try{let b={alpha:!0,depth:s,stencil:r,antialias:l,premultipliedAlpha:h,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:g};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"187"}`),t.addEventListener("webglcontextlost",Ue,!1),t.addEventListener("webglcontextrestored",ze,!1),t.addEventListener("webglcontextcreationerror",we,!1),k===null){let N="webgl2";if(k=tn(N,b),k===null)throw tn(N)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}qe()}catch(b){throw t.removeEventListener("webglcontextlost",Ue,!1),t.removeEventListener("webglcontextrestored",ze,!1),t.removeEventListener("webglcontextcreationerror",we,!1),Xe("WebGLRenderer: "+b.message),b}function qe(){pt=new py(k),pt.init(),ue=new Jv(k,pt),mt=new iy(k,pt,e,ue),de=new Yv(k,pt),mt.reversedDepthBuffer&&a&&de.buffers.depth.setReversed(!0),K=k.createFramebuffer(),I=k.createFramebuffer(),q=k.createFramebuffer(),vt=new _y(k),Fe=new Nv,We=new Zv(k,pt,de,Fe,mt,ue,vt),A=new fy(O),y=new y_(k),me=new ty(k,y),H=new my(k,y,vt,me),ce=new yy(k,H,y,me,vt),oe=new xy(k,mt,We),ee=new sy(Fe),Q=new Dv(O,A,pt,mt,me,ee),fe=new eb(O,Fe),ye=new Ov,ie=new Gv(pt),R=new ey(O,A,de,ce,x,h),ge=new qv(O,ce,mt),Ce=new tb(k,vt,mt,de),j=new ny(k,pt,vt),pe=new gy(k,pt,vt),vt.programs=Q.programs,O.capabilities=mt,O.extensions=pt,O.properties=Fe,O.renderLists=ye,O.shadowMap=ge,O.state=de,O.info=vt}S!==gn&&(X=new by(S,t.width,t.height,l,s,r));let he=new zh(O,k);this.xr=he,this.getContext=function(){return k},this.getContextAttributes=function(){return k.getContextAttributes()},this.forceContextLoss=function(){let b=pt.get("WEBGL_lose_context");b&&b.loseContext()},this.forceContextRestore=function(){let b=pt.get("WEBGL_lose_context");b&&b.restoreContext()},this.getPixelRatio=function(){return Me},this.setPixelRatio=function(b){b!==void 0&&(Me=b,this.setSize(Te,Ne,!1))},this.getSize=function(b){return b.set(Te,Ne)},this.setSize=function(b,N,J=!0){if(he.isPresenting){ke("WebGLRenderer: Can't change size while VR device is presenting.");return}Te=b,Ne=N,t.width=Math.floor(b*Me),t.height=Math.floor(N*Me),J===!0&&(t.style.width=b+"px",t.style.height=N+"px"),X!==null&&X.setSize(t.width,t.height),this.setViewport(0,0,b,N)},this.getDrawingBufferSize=function(b){return b.set(Te*Me,Ne*Me).floor()},this.setDrawingBufferSize=function(b,N,J){Te=b,Ne=N,Me=J,t.width=Math.floor(b*J),t.height=Math.floor(N*J),this.setViewport(0,0,b,N)},this.setEffects=function(b){if(S===gn){Xe("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(b){for(let N=0;N<b.length;N++)if(b[N].isOutputPass===!0){ke("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}X.setEffects(b||[])},this.getCurrentViewport=function(b){return b.copy(ne)},this.getViewport=function(b){return b.copy(Be)},this.setViewport=function(b,N,J,z){b.isVector4?Be.set(b.x,b.y,b.z,b.w):Be.set(b,N,J,z),de.viewport(ne.copy(Be).multiplyScalar(Xt()).round())},this.getScissor=function(b){return b.copy(at)},this.setScissor=function(b,N,J,z){b.isVector4?at.set(b.x,b.y,b.z,b.w):at.set(b,N,J,z),de.scissor(Pe.copy(at).multiplyScalar(Xt()).round())},this.getScissorTest=function(){return ot},this.setScissorTest=function(b){de.setScissorTest(ot=b)},this.setOpaqueSort=function(b){He=b},this.setTransparentSort=function(b){gt=b},this.getClearColor=function(b){return b.copy(R.getClearColor())},this.setClearColor=function(){R.setClearColor(...arguments)},this.getClearAlpha=function(){return R.getClearAlpha()},this.setClearAlpha=function(){R.setClearAlpha(...arguments)},this.clear=function(b=!0,N=!0,J=!0){let z=0;if(b){let W=!1;if(re!==null){let ve=re.texture.format;W=f.has(ve)}if(W){let ve=re.texture.type,Re=p.has(ve),_e=R.getClearColor(),Ae=R.getClearAlpha(),De=_e.r,Ge=_e.g,Je=_e.b;Re?(M[0]=De,M[1]=Ge,M[2]=Je,M[3]=Ae,k.clearBufferuiv(k.COLOR,0,M)):(L[0]=De,L[1]=Ge,L[2]=Je,L[3]=Ae,k.clearBufferiv(k.COLOR,0,L))}else z|=k.COLOR_BUFFER_BIT}N&&(z|=k.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),J&&(z|=k.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),z!==0&&k.clear(z)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(b){b.setRenderer(this),Z=b},this.dispose=function(){t.removeEventListener("webglcontextlost",Ue,!1),t.removeEventListener("webglcontextrestored",ze,!1),t.removeEventListener("webglcontextcreationerror",we,!1),R.dispose(),ye.dispose(),ie.dispose(),We.dispose(),Fe.dispose(),A.dispose(),ce.dispose(),H.dispose(),me.dispose(),Ce.dispose(),Q.dispose(),he.dispose(),he.removeEventListener("sessionstart",Ri),he.removeEventListener("sessionend",dn),Zt.stop()};function Ue(b){b.preventDefault(),Sh("WebGLRenderer: Context Lost."),B=!0}function ze(){Sh("WebGLRenderer: Context Restored."),B=!1;let b=vt.autoReset,N=ge.enabled,J=ge.autoUpdate,z=ge.needsUpdate,W=ge.type;qe(),vt.autoReset=b,ge.enabled=N,ge.autoUpdate=J,ge.needsUpdate=z,ge.type=W}function we(b){Xe("WebGLRenderer: A WebGL context could not be created. Reason: ",b.statusMessage)}function rt(b){let N=b.target;N.removeEventListener("dispose",rt),Tt(N)}function Tt(b){xn(b),Fe.remove(b)}function xn(b){let N=Fe.get(b).programs;N!==void 0&&(N.forEach(function(J){Q.releaseProgram(J)}),b.isShaderMaterial&&Q.releaseShaderCache(b))}this.renderBufferDirect=function(b,N,J,z,W,ve){N===null&&(N=Yt);let Re=W.isMesh&&W.matrixWorld.determinantAffine()<0,_e=li(b,N,J,z,W);de.setMaterial(z,Re);let Ae=J.index,De=1;if(z.wireframe===!0){if(Ae=H.getWireframeAttribute(J),Ae===void 0)return;De=2}let Ge=J.drawRange,Je=J.attributes.position,Ie=Ge.start*De,Ze=(Ge.start+Ge.count)*De;ve!==null&&(Ie=Math.max(Ie,ve.start*De),Ze=Math.min(Ze,(ve.start+ve.count)*De)),Ae!==null?(Ie=Math.max(Ie,0),Ze=Math.min(Ze,Ae.count)):Je!=null&&(Ie=Math.max(Ie,0),Ze=Math.min(Ze,Je.count));let bt=Ze-Ie;if(bt<0||bt===1/0)return;me.setup(W,z,_e,J,Ae);let ht,lt=j;if(Ae!==null&&(ht=y.get(Ae),lt=pe,lt.setIndex(ht)),W.isMesh)z.wireframe===!0?(de.setLineWidth(z.wireframeLinewidth*Xt()),lt.setMode(k.LINES)):lt.setMode(k.TRIANGLES);else if(W.isLine){let Ke=z.linewidth;Ke===void 0&&(Ke=1),de.setLineWidth(Ke*Xt()),W.isLineSegments?lt.setMode(k.LINES):W.isLineLoop?lt.setMode(k.LINE_LOOP):lt.setMode(k.LINE_STRIP)}else W.isPoints?lt.setMode(k.POINTS):W.isSprite&&lt.setMode(k.TRIANGLES);if(W.isBatchedMesh)if(pt.get("WEBGL_multi_draw"))lt.renderMultiDraw(W._multiDrawStarts,W._multiDrawCounts,W._multiDrawCount);else{let Ke=W._multiDrawStarts,Le=W._multiDrawCounts,Ut=W._multiDrawCount,Ve=Ae?y.get(Ae).bytesPerElement:1,$t=Fe.get(z).currentProgram.getUniforms();for(let ft=0;ft<Ut;ft++)$t.setValue(k,"_gl_DrawID",ft),lt.render(Ke[ft]/Ve,Le[ft])}else if(W.isInstancedMesh)lt.renderInstances(Ie,bt,W.count);else if(J.isInstancedBufferGeometry){let Ke=J._maxInstanceCount!==void 0?J._maxInstanceCount:1/0,Le=Math.min(J.instanceCount,Ke);lt.renderInstances(Ie,bt,Le)}else lt.render(Ie,bt)};function Yi(b,N,J,z){Z!==null&&b.isNodeMaterial&&Z.setObject(z,b),Et===!0&&ee.setState(b,J,!1),b.transparent===!0&&b.side===Dn&&b.forceSinglePass===!1?(b.side=un,b.needsUpdate=!0,xt(b,N,z),b.side=$i,b.needsUpdate=!0,xt(b,N,z),b.side=Dn):xt(b,N,z)}this.compile=function(b,N,J=null){J===null&&(J=b),Z!==null&&Z.renderStart(b,N,J),C=ie.get(J),C.init(N),w.push(C),J.traverseVisible(function(W){W.isLight&&W.layers.test(N.layers)&&(C.pushLight(W),W.castShadow&&C.pushShadow(W))}),b!==J&&b.traverseVisible(function(W){W.isLight&&W.layers.test(N.layers)&&(C.pushLight(W),W.castShadow&&C.pushShadow(W))}),C.setupLights(),Z!==null&&Z.updateLights(C.state.lightsArray),zt=this.localClippingEnabled,Et=ee.init(this.clippingPlanes,zt),Et===!0&&ee.setGlobalState(this.clippingPlanes,N),Z!==null&&ge.render(C.state.shadowsArray,J,N);let z=new Set;return b.traverse(function(W){if(!(W.isMesh||W.isPoints||W.isLine||W.isSprite))return;let ve=W.material;if(ve)if(Array.isArray(ve))for(let Re=0;Re<ve.length;Re++){let _e=ve[Re];Yi(_e,J,N,W),z.add(_e)}else Yi(ve,J,N,W),z.add(ve)}),C=w.pop(),Z!==null&&Z.renderEnd(),z},this.compileAsync=function(b,N,J=null){let z=this.compile(b,N,J);return new Promise(W=>{function ve(){if(z.forEach(function(Re){let Ae=Fe.get(Re).currentProgram;(Ae===void 0||Ae.isReady())&&z.delete(Re)}),z.size===0){W(b);return}setTimeout(ve,10)}pt.get("KHR_parallel_shader_compile")!==null?ve():setTimeout(ve,10)})};let Ti=null;function Tn(b){Ti&&Ti(b)}function Ri(){Zt.stop()}function dn(){Zt.start()}let Zt=new Mp;Zt.setAnimationLoop(Tn),typeof self<"u"&&Zt.setContext(self),this.setAnimationLoop=function(b){Ti=b,he.setAnimationLoop(b),b===null?Zt.stop():Zt.start()},he.addEventListener("sessionstart",Ri),he.addEventListener("sessionend",dn),this.render=function(b,N){if(N!==void 0&&N.isCamera!==!0){Xe("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(B===!0)return;Z!==null&&Z.renderStart(b,N);let J=he.enabled===!0&&he.isPresenting===!0,z=X!==null&&(re===null||J)&&X.begin(O,re);if(b.matrixWorldAutoUpdate===!0&&b.updateMatrixWorld(),N.parent===null&&N.matrixWorldAutoUpdate===!0&&N.updateMatrixWorld(),he.enabled===!0&&he.isPresenting===!0&&(X===null||X.isCompositing()===!1)&&(he.cameraAutoUpdate===!0&&he.updateCamera(N),N=he.getCamera()),b.isScene===!0&&b.onBeforeRender(O,b,N,re),C=ie.get(b,w.length),C.init(N),C.state.textureUnits=We.getTextureUnits(),w.push(C),_t.multiplyMatrices(N.projectionMatrix,N.matrixWorldInverse),N.isArrayCamera?Ct.setFromArrayCamera(N):je.setFromProjectionMatrix(_t,In,N.reversedDepth),zt=this.localClippingEnabled,Et=ee.init(this.clippingPlanes,zt),P=ye.get(b,_.length),P.init(),_.push(P),this.info.render.frame++,he.enabled===!0&&he.isPresenting===!0){let Re=O.xr.getDepthSensingMesh();Re!==null&&Zi(Re,N,-1/0,O.sortObjects)}Zi(b,N,0,O.sortObjects),P.finish(),Z!==null&&Z.updateLights(C.state.lightsArray),O.sortObjects===!0&&P.sort(He,gt),en=he.enabled===!1||he.isPresenting===!1||he.hasDepthSensing()===!1,en&&R.addToRenderList(P,b),this.info.autoReset===!0&&this.info.reset(),Et===!0&&ee.beginShadows();let W=C.state.shadowsArray;if(ge.render(W,b,N),Et===!0&&ee.endShadows(),(z&&X.hasRenderPass())===!1){let Re=P.opaque,_e=P.transmissive;if(C.setupLights(),N.isArrayCamera){let Ae=N.cameras;if(_e.length>0)for(let De=0,Ge=Ae.length;De<Ge;De++){let Je=Ae[De];Rn(Re,_e,b,Je)}en&&R.render(b);for(let De=0,Ge=Ae.length;De<Ge;De++){let Je=Ae[De];ms(P,b,Je,Je.viewport)}}else _e.length>0&&Rn(Re,_e,b,N),en&&R.render(b),ms(P,b,N)}re!==null&&F===0&&(We.updateMultisampleRenderTarget(re),We.updateRenderTargetMipmap(re)),z&&X.end(O),b.isScene===!0&&b.onAfterRender(O,b,N),me.resetDefaultState(),G=-1,ae=null,w.pop(),w.length>0?(C=w[w.length-1],We.setTextureUnits(C.state.textureUnits),Et===!0&&ee.setGlobalState(O.clippingPlanes,C.state.camera)):C=null,_.pop(),_.length>0?P=_[_.length-1]:P=null,Z!==null&&Z.renderEnd()};function Zi(b,N,J,z){if(b.visible===!1)return;if(b.layers.test(N.layers)){if(b.isGroup)J=b.renderOrder;else if(b.isLOD)b.autoUpdate===!0&&b.update(N);else if(b.isLight)C.pushLight(b),b.castShadow&&C.pushShadow(b);else if(b.isSprite){let Re=N.isArrayCamera?Ct:je;if(!b.frustumCulled||b.intersectsFrustum(Re)){z&&Pt.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_t);let _e=ce.update(b),Ae=b.material;Ae.visible&&P.push(b,_e,Ae,J,Pt.z,null,N)}}else if(b.isMesh||b.isLine||b.isPoints){let Re=N.isArrayCamera?Ct:je;if(!b.frustumCulled||b.intersectsFrustum(Re)){let _e=ce.update(b),Ae=b.material;if(z&&(b.boundingSphere!==void 0?(b.boundingSphere===null&&b.computeBoundingSphere(),Pt.copy(b.boundingSphere.center)):(_e.boundingSphere===null&&_e.computeBoundingSphere(),Pt.copy(_e.boundingSphere.center)),Pt.applyMatrix4(b.matrixWorld).applyMatrix4(_t)),Array.isArray(Ae)){let De=_e.groups;for(let Ge=0,Je=De.length;Ge<Je;Ge++){let Ie=De[Ge],Ze=Ae[Ie.materialIndex];Ze&&Ze.visible&&P.push(b,_e,Ze,J,Pt.z,Ie,N)}}else Ae.visible&&P.push(b,_e,Ae,J,Pt.z,null,N)}}}let ve=b.children;for(let Re=0,_e=ve.length;Re<_e;Re++)Zi(ve[Re],N,J,z)}function ms(b,N,J,z){let{opaque:W,transmissive:ve,transparent:Re}=b;C.setupLightsView(J),Et===!0&&ee.setGlobalState(O.clippingPlanes,J),z&&de.viewport(ne.copy(z)),W.length>0&&ai(W,N,J),ve.length>0&&ai(ve,N,J),Re.length>0&&ai(Re,N,J),de.buffers.depth.setTest(!0),de.buffers.depth.setMask(!0),de.buffers.color.setMask(!0),de.setPolygonOffset(!1)}function Rn(b,N,J,z){if((J.isScene===!0?J.overrideMaterial:null)!==null)return;if(C.state.transmissionRenderTarget[z.id]===void 0){let Ie=pt.has("EXT_color_buffer_half_float")||pt.has("EXT_color_buffer_float");C.state.transmissionRenderTarget[z.id]=new An(1,1,{generateMipmaps:!0,type:Ie?Yn:gn,minFilter:wi,samples:Math.max(4,mt.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:st.workingColorSpace})}let ve=C.state.transmissionRenderTarget[z.id],Re=z.viewport||ne;ve.setSize(Re.z*O.transmissionResolutionScale,Re.w*O.transmissionResolutionScale);let _e=O.getRenderTarget(),Ae=O.getActiveCubeFace(),De=O.getActiveMipmapLevel();O.setRenderTarget(ve),O.getClearColor(te),Se=O.getClearAlpha(),Se<1&&O.setClearColor(16777215,.5),O.clear(),en&&R.render(J);let Ge=O.toneMapping;O.toneMapping=ii;let Je=z.viewport;if(z.viewport!==void 0&&(z.viewport=void 0),C.setupLightsView(z),Et===!0&&ee.setGlobalState(O.clippingPlanes,z),ai(b,J,z),We.updateMultisampleRenderTarget(ve),We.updateRenderTargetMipmap(ve),pt.has("WEBGL_multisampled_render_to_texture")===!1){let Ie=!1;for(let Ze=0,bt=N.length;Ze<bt;Ze++){let ht=N[Ze],{object:lt,geometry:Ke,material:Le,group:Ut}=ht;if(Le.side===Dn&&lt.layers.test(z.layers)){let Ve=Le.side;Le.side=un,Le.needsUpdate=!0,Ci(lt,J,z,Ke,Le,Ut),Le.side=Ve,Le.needsUpdate=!0,Ie=!0}}Ie===!0&&(We.updateMultisampleRenderTarget(ve),We.updateRenderTargetMipmap(ve))}O.setRenderTarget(_e,Ae,De),O.setClearColor(te,Se),Je!==void 0&&(z.viewport=Je),O.toneMapping=Ge}function ai(b,N,J){let z=N.isScene===!0?N.overrideMaterial:null;for(let W=0,ve=b.length;W<ve;W++){let Re=b[W],{object:_e,geometry:Ae,group:De}=Re,Ge=Re.material;Ge.allowOverride===!0&&z!==null&&(Ge=z),_e.layers.test(J.layers)&&Ci(_e,N,J,Ae,Ge,De)}}function Ci(b,N,J,z,W,ve){Z!==null&&W.isNodeMaterial&&Z.setObject(b,W),b.onBeforeRender(O,N,J,z,W,ve),b.modelViewMatrix.multiplyMatrices(J.matrixWorldInverse,b.matrixWorld),b.normalMatrix.getNormalMatrix(b.modelViewMatrix),W.onBeforeRender(O,N,J,z,b,ve),W.transparent===!0&&W.side===Dn&&W.forceSinglePass===!1?(W.side=un,W.needsUpdate=!0,O.renderBufferDirect(J,N,z,W,b,ve),W.side=$i,W.needsUpdate=!0,O.renderBufferDirect(J,N,z,W,b,ve),W.side=Dn):O.renderBufferDirect(J,N,z,W,b,ve),b.onAfterRender(O,N,J,z,W,ve)}function sr(b){let N=0;for(let J of b)J.texture!==null&&N++;return N}function xt(b,N,J){N.isScene!==!0&&(N=Yt);let z=Fe.get(b),W=C.state.lights,ve=C.state.shadowsArray,Re=W.state.version,_e=Q.getParameters(b,W.state,ve,N,J,C.state.lightProbeGridArray),Ae=Q.getProgramCacheKey(_e),De=z.programs;z.environment=b.isMeshStandardMaterial||b.isMeshLambertMaterial||b.isMeshPhongMaterial?N.environment:null,z.fog=N.fog;let Ge=b.isMeshStandardMaterial||b.isMeshLambertMaterial&&!b.envMap||b.isMeshPhongMaterial&&!b.envMap;z.envMap=A.get(b.envMap||z.environment,Ge),z.envMapRotation=z.environment!==null&&b.envMap===null?N.environmentRotation:b.envMapRotation,De===void 0&&(b.addEventListener("dispose",rt),De=new Map,z.programs=De,z.programVariants=new Map);let Je=De.get(Ae);if(Je!==void 0){if(z.currentProgram===Je&&z.lightsStateVersion===Re)return _s(b,_e),Je}else _e.uniforms=Q.getUniforms(b),Z!==null&&b.isNodeMaterial&&Z.build(b,J,_e),b.onBeforeCompile(_e,O),Je=Q.acquireProgram(_e,Ae),De.set(Ae,Je),z.uniforms=_e.uniforms;let Ie=z.uniforms;return(!b.isShaderMaterial&&!b.isRawShaderMaterial||b.clipping===!0)&&(Ie.clippingPlanes=ee.uniform),_s(b,_e),z.needsLights=or(b),z.lightsStateVersion=Re,z.needsLights&&(Ie.ambientLightColor.value=W.state.ambient,Ie.lightProbe.value=W.state.probe,Ie.sunLights.value=W.state.sun,Ie.sunLightShadows.value=W.state.sunShadow,Ie.directionalLights.value=W.state.directional,Ie.directionalLightShadows.value=W.state.directionalShadow,Ie.spotLights.value=W.state.spot,Ie.spotLightShadows.value=W.state.spotShadow,Ie.rectAreaLights.value=W.state.rectArea,Ie.ltc_1.value=W.state.rectAreaLTC1,Ie.ltc_2.value=W.state.rectAreaLTC2,Ie.pointLights.value=W.state.point,Ie.pointLightShadows.value=W.state.pointShadow,Ie.hemisphereLights.value=W.state.hemi,Ie.sunShadowMatrix.value=W.state.sunShadowMatrix,Ie.sunShadowCascade.value=W.state.sunShadowCascade,Ie.directionalShadowMatrix.value=W.state.directionalShadowMatrix,Ie.spotLightMatrix.value=W.state.spotLightMatrix,Ie.spotLightMap.value=W.state.spotLightMap,Ie.pointShadowMatrix.value=W.state.pointShadowMatrix),z.numLightProbeGrids=sr(C.state.lightProbeGridArray),z.currentProgram=Je,z.uniformsList=null,Je}function Pi(b,N,J,z,W){let ve=Fe.get(b),Re=ve.currentProgram.id+","+z+","+W,_e=ve.programVariants.get(Re);return _e===void 0?(_e=xt(b,N,J),ve.programVariants.set(Re,_e)):(ve.currentProgram=_e,ve.uniformsList=null,ve.outputColorSpace=z,ve.toneMapping=W),_e}function gs(b){if(b.uniformsList===null){let N=b.currentProgram.getUniforms();b.uniformsList=tr.seqWithValue(N.seq,b.uniforms)}return b.uniformsList}function _s(b,N){let J=Fe.get(b);J.outputColorSpace=N.outputColorSpace,J.batching=N.batching,J.batchingColor=N.batchingColor,J.instancing=N.instancing,J.instancingColor=N.instancingColor,J.instancingMorph=N.instancingMorph,J.skinning=N.skinning,J.morphTargets=N.morphTargets,J.morphNormals=N.morphNormals,J.morphColors=N.morphColors,J.morphTargetsCount=N.morphTargetsCount,J.numClippingPlanes=N.numClippingPlanes,J.numIntersection=N.numClipIntersection,J.vertexAlphas=N.vertexAlphas,J.vertexTangents=N.vertexTangents,J.toneMapping=N.toneMapping}function li(b,N,J,z,W){N.isScene!==!0&&(N=Yt),We.resetTextureUnits();let ve=N.fog,Re=z.isMeshStandardMaterial||z.isMeshLambertMaterial||z.isMeshPhongMaterial?N.environment:null,_e=re===null?O.outputColorSpace:re.isXRRenderTarget===!0?re.texture.colorSpace:st.workingColorSpace,Ae=z.isMeshStandardMaterial||z.isMeshLambertMaterial&&!z.envMap||z.isMeshPhongMaterial&&!z.envMap,De=A.get(z.envMap||Re,Ae),Ge=z.vertexColors===!0&&!!J.attributes.color&&J.attributes.color.itemSize===4,Je=!!J.attributes.tangent&&(!!z.normalMap||z.anisotropy>0),Ie=!!J.morphAttributes.position,Ze=!!J.morphAttributes.normal,bt=!!J.morphAttributes.color,ht=ii;z.toneMapped&&(re===null||re.isXRRenderTarget===!0)&&(ht=O.toneMapping);let lt=J.morphAttributes.position||J.morphAttributes.normal||J.morphAttributes.color,Ke=lt!==void 0?lt.length:0,Le=Fe.get(z),Ut=C.state.lights;if(Et===!0&&(zt===!0||b!==ae)){let yt=b===ae&&z.id===G;ee.setState(z,b,yt)}let Ve=!1,$t=!1;z.version===Le.__version?Le.needsLights&&Le.lightsStateVersion!==Ut.state.version||W.isBatchedMesh&&Le.batching===!1||!W.isBatchedMesh&&Le.batching===!0||W.isBatchedMesh&&Le.batchingColor===!0&&W._colorsTexture===null||W.isBatchedMesh&&Le.batchingColor===!1&&W._colorsTexture!==null||W.isInstancedMesh&&Le.instancing===!1||!W.isInstancedMesh&&Le.instancing===!0||W.isSkinnedMesh&&Le.skinning===!1||!W.isSkinnedMesh&&Le.skinning===!0||W.isInstancedMesh&&Le.instancingColor===!0&&W.instanceColor===null||W.isInstancedMesh&&Le.instancingColor===!1&&W.instanceColor!==null||W.isInstancedMesh&&Le.instancingMorph===!0&&W.morphTexture===null||W.isInstancedMesh&&Le.instancingMorph===!1&&W.morphTexture!==null||Le.envMap!==De||z.fog===!0&&Le.fog!==ve||Le.numClippingPlanes!==void 0&&(Le.numClippingPlanes!==ee.numPlanes||Le.numIntersection!==ee.numIntersection)||Le.vertexAlphas!==Ge||Le.vertexTangents!==Je||Le.morphTargets!==Ie||Le.morphNormals!==Ze||Le.morphColors!==bt||Le.morphTargetsCount!==Ke||Le.numLightProbeGrids!==sr(C.state.lightProbeGridArray)?Ve=!0:(Le.outputColorSpace!==_e||Le.toneMapping!==ht)&&($t=!0):(Ve=!0,Le.__version=z.version);let ft=Le.currentProgram;(Ve===!0||$t===!0)&&(ft=$t===!0?Pi(z,N,W,_e,ht):xt(z,N,W),Z&&z.isNodeMaterial&&Z.onUpdateProgram(z,ft,Le));let Ji=!1,qt=!1,Nn=!1,et=ft.getUniforms(),Ot=Le.uniforms;if(de.useProgram(ft.program)&&(Ji=!0,qt=!0,Nn=!0),z.id!==G&&(G=z.id,qt=!0),Ji||ae!==b){de.buffers.depth.getReversed()&&b.reversedDepth!==!0&&(b._reversedDepth=!0,b.updateProjectionMatrix()),et.setValue(k,"projectionMatrix",b.projectionMatrix),et.setValue(k,"viewMatrix",b.matrixWorldInverse);let It=et.map.cameraPosition;It!==void 0&&It.setValue(k,Nt.setFromMatrixPosition(b.matrixWorld)),mt.logarithmicDepthBuffer&&et.setValue(k,"logDepthBufFC",2/(Math.log(b.far+1)/Math.LN2)),(z.isMeshPhongMaterial||z.isMeshToonMaterial||z.isMeshLambertMaterial||z.isMeshBasicMaterial||z.isMeshStandardMaterial||z.isShaderMaterial)&&et.setValue(k,"isOrthographic",b.isOrthographicCamera===!0),ae!==b&&(ae=b,qt=!0,Nn=!0)}if(Le.needsLights&&(Ut.state.sunShadowMap.length>0&&et.setValue(k,"sunShadowMap",Ut.state.sunShadowMap,We),Ut.state.directionalShadowMap.length>0&&et.setValue(k,"directionalShadowMap",Ut.state.directionalShadowMap,We),Ut.state.spotShadowMap.length>0&&et.setValue(k,"spotShadowMap",Ut.state.spotShadowMap,We),Ut.state.pointShadowMap.length>0&&et.setValue(k,"pointShadowMap",Ut.state.pointShadowMap,We)),W.isSkinnedMesh){et.setOptional(k,W,"bindMatrix"),et.setOptional(k,W,"bindMatrixInverse");let yt=W.skeleton;yt&&(yt.boneTexture===null&&yt.computeBoneTexture(),et.setValue(k,"boneTexture",yt.boneTexture,We))}W.isBatchedMesh&&(et.setOptional(k,W,"batchingTexture"),et.setValue(k,"batchingTexture",W._matricesTexture,We),et.setOptional(k,W,"batchingIdTexture"),et.setValue(k,"batchingIdTexture",W._indirectTexture,We),et.setOptional(k,W,"batchingColorTexture"),W._colorsTexture!==null&&et.setValue(k,"batchingColorTexture",W._colorsTexture,We));let nn=J.morphAttributes;if((nn.position!==void 0||nn.normal!==void 0||nn.color!==void 0)&&oe.update(W,J,ft),(qt||Le.receiveShadow!==W.receiveShadow)&&(Le.receiveShadow=W.receiveShadow,et.setValue(k,"receiveShadow",W.receiveShadow)),(z.isMeshStandardMaterial||z.isMeshLambertMaterial||z.isMeshPhongMaterial)&&z.envMap===null&&N.environment!==null&&(Ot.envMapIntensity.value=N.environmentIntensity),Ot.dfgLUT!==void 0&&(Ot.dfgLUT.value=ib()),qt){if(et.setValue(k,"toneMappingExposure",O.toneMappingExposure),Le.needsLights&&rr(Ot,Nn),ve&&z.fog===!0&&fe.refreshFogUniforms(Ot,ve),fe.refreshMaterialUniforms(Ot,z,Me,Ne,C.state.transmissionRenderTarget[b.id]),Le.needsLights&&Le.numLightProbeGrids>0){let yt=E,It=0;for(let Un of C.state.lightProbeGridArray)Un.texture!==null&&(yt.textures[It]=Un.texture,yt.min[It]=Un.boundingBox.min,yt.max[It]=Un.boundingBox.max,yt.resolution[It]=Un.resolution,It++);for(let Un in yt)yt[Un].length=It;Ot.probesSH.value=yt.textures,Ot.probesMin.value=yt.min,Ot.probesMax.value=yt.max,Ot.probesResolution.value=yt.resolution}tr.upload(k,gs(Le),Ot,We)}if(z.isShaderMaterial&&z.uniformsNeedUpdate===!0&&(tr.upload(k,gs(Le),Ot,We),z.uniformsNeedUpdate=!1),z.isSpriteMaterial&&et.setValue(k,"center",W.center),et.setValue(k,"modelViewMatrix",W.modelViewMatrix),et.setValue(k,"normalMatrix",W.normalMatrix),et.setValue(k,"modelMatrix",W.matrixWorld),z.uniformsGroups!==void 0){let yt=z.uniformsGroups;for(let It=0,Un=yt.length;It<Un;It++){let ci=yt[It];Ce.update(ci,ft),Ce.bind(ci,ft)}}return ft}function rr(b,N){b.ambientLightColor.needsUpdate=N,b.lightProbe.needsUpdate=N,b.sunLights.needsUpdate=N,b.sunLightShadows.needsUpdate=N,b.directionalLights.needsUpdate=N,b.directionalLightShadows.needsUpdate=N,b.pointLights.needsUpdate=N,b.pointLightShadows.needsUpdate=N,b.spotLights.needsUpdate=N,b.spotLightShadows.needsUpdate=N,b.rectAreaLights.needsUpdate=N,b.hemisphereLights.needsUpdate=N}function or(b){return b.isMeshLambertMaterial||b.isMeshToonMaterial||b.isMeshPhongMaterial||b.isMeshStandardMaterial||b.isShadowMaterial||b.isShaderMaterial&&b.lights===!0}this.getActiveCubeFace=function(){return se},this.getActiveMipmapLevel=function(){return F},this.getRenderTarget=function(){return re},this.setRenderTargetTextures=function(b,N,J){let z=Fe.get(b);z.__autoAllocateDepthBuffer=b.resolveDepthBuffer===!1,z.__autoAllocateDepthBuffer===!1&&(z.__useRenderToTexture=!1),Fe.get(b.texture).__webglTexture=N,Fe.get(b.depthTexture).__webglTexture=z.__autoAllocateDepthBuffer?void 0:J,z.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(b,N){let J=Fe.get(b);J.__webglFramebuffer=N,J.__useDefaultFramebuffer=N===void 0},this.setRenderTarget=function(b,N=0,J=0){re=b,se=N,F=J;let z=null,W=!1,ve=!1;if(b){let _e=Fe.get(b);if(_e.__useDefaultFramebuffer!==void 0){de.bindFramebuffer(k.FRAMEBUFFER,_e.__webglFramebuffer),ne.copy(b.viewport),Pe.copy(b.scissor),Oe=b.scissorTest,de.viewport(ne),de.scissor(Pe),de.setScissorTest(Oe),G=-1;return}else if(_e.__webglFramebuffer===void 0)We.setupRenderTarget(b);else if(_e.__hasExternalTextures)We.rebindTextures(b,Fe.get(b.texture).__webglTexture,Fe.get(b.depthTexture).__webglTexture);else if(b.depthBuffer){let Ge=b.depthTexture;if(_e.__boundDepthTexture!==Ge){if(Ge!==null&&Fe.has(Ge)&&(b.width!==Ge.image.width||b.height!==Ge.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");We.setupDepthRenderbuffer(b)}}let Ae=b.texture;(Ae.isData3DTexture||Ae.isDataArrayTexture||Ae.isCompressedArrayTexture)&&(ve=!0);let De=Fe.get(b).__webglFramebuffer;b.isWebGLCubeRenderTarget?(Array.isArray(De[N])?z=De[N][J]:z=De[N],W=!0):b.samples>0&&We.useMultisampledRTT(b)===!1?z=Fe.get(b).__webglMultisampledFramebuffer:Array.isArray(De)?z=De[J]:z=De,ne.copy(b.viewport),Pe.copy(b.scissor),Oe=b.scissorTest}else ne.copy(Be).multiplyScalar(Me).floor(),Pe.copy(at).multiplyScalar(Me).floor(),Oe=ot;if(J!==0&&(z=K),de.bindFramebuffer(k.FRAMEBUFFER,z)&&de.drawBuffers(b,z),de.viewport(ne),de.scissor(Pe),de.setScissorTest(Oe),W){let _e=Fe.get(b.texture);k.framebufferTexture2D(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_CUBE_MAP_POSITIVE_X+N,_e.__webglTexture,J)}else if(ve){let _e=N;for(let Ae=0;Ae<b.textures.length;Ae++){let De=Fe.get(b.textures[Ae]);k.framebufferTextureLayer(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0+Ae,De.__webglTexture,J,_e)}}else if(b!==null&&J!==0){let _e=Fe.get(b.texture);k.framebufferTexture2D(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_2D,_e.__webglTexture,J)}G=-1};function Vt(b){let N=Fe.get(b);return(N.__readFormat!==b.format||N.__readType!==b.type)&&(N.__readFormat=b.format,N.__readType=b.type,N.__formatReadable=mt.textureFormatReadable(b.format),N.__typeReadable=mt.textureTypeReadable(b.type)),N}this.readRenderTargetPixels=function(b,N,J,z,W,ve,Re,_e=0){if(!(b&&b.isWebGLRenderTarget)){Xe("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ae=Fe.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&Re!==void 0&&(Ae=Ae[Re],Array.isArray(Ae)&&(Ae=Ae[0])),Ae){de.bindFramebuffer(k.FRAMEBUFFER,Ae);try{let De=b.textures[_e],Ge=De.format,Je=De.type;b.textures.length>1&&k.readBuffer(k.COLOR_ATTACHMENT0+_e);let Ie=Vt(De);if(Ie.__formatReadable===!1){Xe("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(Ie.__typeReadable===!1){Xe("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}N>=0&&N<=b.width-z&&J>=0&&J<=b.height-W&&k.readPixels(N,J,z,W,ue.convert(Ge),ue.convert(Je),ve)}finally{let De=re!==null?Fe.get(re).__webglFramebuffer:null;de.bindFramebuffer(k.FRAMEBUFFER,De)}}},this.readRenderTargetPixelsAsync=async function(b,N,J,z,W,ve,Re,_e=0){if(!(b&&b.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ae=Fe.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&Re!==void 0&&(Ae=Ae[Re],Array.isArray(Ae)&&(Ae=Ae[0])),Ae)if(N>=0&&N<=b.width-z&&J>=0&&J<=b.height-W){de.bindFramebuffer(k.FRAMEBUFFER,Ae);let De=b.textures[_e],Ge=De.format,Je=De.type;b.textures.length>1&&k.readBuffer(k.COLOR_ATTACHMENT0+_e);let Ie=Vt(De);if(Ie.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(Ie.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let Ze=k.createBuffer();k.bindBuffer(k.PIXEL_PACK_BUFFER,Ze),k.bufferData(k.PIXEL_PACK_BUFFER,ve.byteLength,k.STREAM_READ),k.readPixels(N,J,z,W,ue.convert(Ge),ue.convert(Je),0),k.bindBuffer(k.PIXEL_PACK_BUFFER,null);let bt=re!==null?Fe.get(re).__webglFramebuffer:null;de.bindFramebuffer(k.FRAMEBUFFER,bt);let ht=k.fenceSync(k.SYNC_GPU_COMMANDS_COMPLETE,0);return k.flush(),await Yf(k,ht,4),k.bindBuffer(k.PIXEL_PACK_BUFFER,Ze),k.getBufferSubData(k.PIXEL_PACK_BUFFER,0,ve),k.bindBuffer(k.PIXEL_PACK_BUFFER,null),k.deleteBuffer(Ze),k.deleteSync(ht),ve}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(b,N=null,J=0){let z=Math.pow(2,-J),W=Math.floor(b.image.width*z),ve=Math.floor(b.image.height*z),Re=N!==null?N.x:0,_e=N!==null?N.y:0;We.setTexture2D(b,0),k.copyTexSubImage2D(k.TEXTURE_2D,J,0,0,Re,_e,W,ve),de.unbindTexture()},this.copyTextureToTexture=function(b,N,J=null,z=null,W=0,ve=0){let Re,_e,Ae,De,Ge,Je,Ie,Ze,bt,ht=b.isCompressedTexture?b.mipmaps[ve]:b.image;if(J!==null)Re=J.max.x-J.min.x,_e=J.max.y-J.min.y,Ae=J.isBox3?J.max.z-J.min.z:1,De=J.min.x,Ge=J.min.y,Je=J.isBox3?J.min.z:0;else{let et=Math.pow(2,-W);Re=Math.floor(ht.width*et),_e=Math.floor(ht.height*et),b.isDataArrayTexture?Ae=ht.depth:b.isData3DTexture?Ae=Math.floor(ht.depth*et):Ae=1,De=0,Ge=0,Je=0}z!==null?(Ie=z.x,Ze=z.y,bt=z.z):(Ie=0,Ze=0,bt=0);let lt=ue.convert(N.format),Ke=ue.convert(N.type),Le;N.isData3DTexture?(We.setTexture3D(N,0),Le=k.TEXTURE_3D):N.isDataArrayTexture||N.isCompressedArrayTexture?(We.setTexture2DArray(N,0),Le=k.TEXTURE_2D_ARRAY):(We.setTexture2D(N,0),Le=k.TEXTURE_2D),de.activeTexture(k.TEXTURE0),de.pixelStorei(k.UNPACK_FLIP_Y_WEBGL,N.flipY),de.pixelStorei(k.UNPACK_PREMULTIPLY_ALPHA_WEBGL,N.premultiplyAlpha),de.pixelStorei(k.UNPACK_ALIGNMENT,N.unpackAlignment);let Ut=de.getParameter(k.UNPACK_ROW_LENGTH),Ve=de.getParameter(k.UNPACK_IMAGE_HEIGHT),$t=de.getParameter(k.UNPACK_SKIP_PIXELS),ft=de.getParameter(k.UNPACK_SKIP_ROWS),Ji=de.getParameter(k.UNPACK_SKIP_IMAGES);de.pixelStorei(k.UNPACK_ROW_LENGTH,ht.width),de.pixelStorei(k.UNPACK_IMAGE_HEIGHT,ht.height),de.pixelStorei(k.UNPACK_SKIP_PIXELS,De),de.pixelStorei(k.UNPACK_SKIP_ROWS,Ge),de.pixelStorei(k.UNPACK_SKIP_IMAGES,Je);let qt=b.isDataArrayTexture||b.isData3DTexture,Nn=N.isDataArrayTexture||N.isData3DTexture;if(b.isDepthTexture){let et=Fe.get(b),Ot=Fe.get(N),nn=Fe.get(et.__renderTarget),yt=Fe.get(Ot.__renderTarget);de.bindFramebuffer(k.READ_FRAMEBUFFER,nn.__webglFramebuffer),de.bindFramebuffer(k.DRAW_FRAMEBUFFER,yt.__webglFramebuffer);for(let It=0;It<Ae;It++)qt&&(k.framebufferTextureLayer(k.READ_FRAMEBUFFER,k.COLOR_ATTACHMENT0,Fe.get(b).__webglTexture,W,Je+It),k.framebufferTextureLayer(k.DRAW_FRAMEBUFFER,k.COLOR_ATTACHMENT0,Fe.get(N).__webglTexture,ve,bt+It)),k.blitFramebuffer(De,Ge,De+Re,Ge+_e,Ie,Ze,Ie+Re,Ze+_e,k.DEPTH_BUFFER_BIT,k.NEAREST);de.bindFramebuffer(k.READ_FRAMEBUFFER,null),de.bindFramebuffer(k.DRAW_FRAMEBUFFER,null)}else if(W!==0||b.isRenderTargetTexture||Fe.has(b)){let et=Fe.get(b),Ot=Fe.get(N);de.bindFramebuffer(k.READ_FRAMEBUFFER,I),de.bindFramebuffer(k.DRAW_FRAMEBUFFER,q);for(let nn=0;nn<Ae;nn++)qt?k.framebufferTextureLayer(k.READ_FRAMEBUFFER,k.COLOR_ATTACHMENT0,et.__webglTexture,W,Je+nn):k.framebufferTexture2D(k.READ_FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_2D,et.__webglTexture,W),Nn?k.framebufferTextureLayer(k.DRAW_FRAMEBUFFER,k.COLOR_ATTACHMENT0,Ot.__webglTexture,ve,bt+nn):k.framebufferTexture2D(k.DRAW_FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_2D,Ot.__webglTexture,ve),W!==0?k.blitFramebuffer(De,Ge,De+Re,Ge+_e,Ie,Ze,Ie+Re,Ze+_e,k.COLOR_BUFFER_BIT,k.NEAREST):Nn?k.copyTexSubImage3D(Le,ve,Ie,Ze,bt+nn,De,Ge,Re,_e):k.copyTexSubImage2D(Le,ve,Ie,Ze,De,Ge,Re,_e);de.bindFramebuffer(k.READ_FRAMEBUFFER,null),de.bindFramebuffer(k.DRAW_FRAMEBUFFER,null)}else Nn?b.isDataTexture||b.isData3DTexture?k.texSubImage3D(Le,ve,Ie,Ze,bt,Re,_e,Ae,lt,Ke,ht.data):N.isCompressedArrayTexture?k.compressedTexSubImage3D(Le,ve,Ie,Ze,bt,Re,_e,Ae,lt,ht.data):k.texSubImage3D(Le,ve,Ie,Ze,bt,Re,_e,Ae,lt,Ke,ht):b.isDataTexture?k.texSubImage2D(k.TEXTURE_2D,ve,Ie,Ze,Re,_e,lt,Ke,ht.data):b.isCompressedTexture?k.compressedTexSubImage2D(k.TEXTURE_2D,ve,Ie,Ze,ht.width,ht.height,lt,ht.data):k.texSubImage2D(k.TEXTURE_2D,ve,Ie,Ze,Re,_e,lt,Ke,ht);de.pixelStorei(k.UNPACK_ROW_LENGTH,Ut),de.pixelStorei(k.UNPACK_IMAGE_HEIGHT,Ve),de.pixelStorei(k.UNPACK_SKIP_PIXELS,$t),de.pixelStorei(k.UNPACK_SKIP_ROWS,ft),de.pixelStorei(k.UNPACK_SKIP_IMAGES,Ji),ve===0&&N.generateMipmaps===!0&&N.mipmapsAutoUpdate===!0&&k.generateMipmap(Le),de.unbindTexture()},this.initRenderTarget=function(b){Fe.get(b).__webglFramebuffer===void 0&&We.setupRenderTarget(b)},this.initTexture=function(b){b.isCubeTexture?We.setTextureCube(b,0):b.isData3DTexture?We.setTexture3D(b,0):b.isDataArrayTexture||b.isCompressedArrayTexture?We.setTexture2DArray(b,0):We.setTexture2D(b,0),de.unbindTexture()},this.resetState=function(){se=0,F=0,re=null,de.reset(),me.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return In}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=st._getDrawingBufferColorSpace(e),t.unpackColorSpace=st._getUnpackColorSpace()}};var Np={type:"change"},Gh={type:"start"},Op={type:"end"},Tl=new cs,Up=new Mn,sb=Math.cos(70*Eh.DEG2RAD),kt=new V,_n=2*Math.PI,ct={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},Vh=1e-6,Rl=class extends Wr{constructor(e,t=null){super(e,t),this.state=ct.NONE,this.target=new V,this.cursor=new V,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Wi.ROTATE,MIDDLE:Wi.DOLLY,RIGHT:Wi.PAN},this.touches={ONE:Xi.ROTATE,TWO:Xi.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle="auto",this._domElementKeyEvents=null,this._lastPosition=new V,this._lastQuaternion=new wn,this._lastTargetPosition=new V,this._quat=new wn().setFromUnitVectors(e.up,new V(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new Zs,this._sphericalDelta=new Zs,this._scale=1,this._panOffset=new V,this._rotateStart=new $e,this._rotateEnd=new $e,this._rotateDelta=new $e,this._panStart=new $e,this._panEnd=new $e,this._panDelta=new $e,this._dollyStart=new $e,this._dollyEnd=new $e,this._dollyDelta=new $e,this._dollyDirection=new V,this._mouse=new $e,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=ob.bind(this),this._onPointerDown=rb.bind(this),this._onPointerUp=ab.bind(this),this._onContextMenu=pb.bind(this),this._onMouseWheel=hb.bind(this),this._onKeyDown=ub.bind(this),this._onTouchStart=db.bind(this),this._onTouchMove=fb.bind(this),this._onMouseDown=lb.bind(this),this._onMouseMove=cb.bind(this),this._interceptControlDown=mb.bind(this),this._interceptControlUp=gb.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e==="grab"?this.domElement.style.cursor="grab":this.domElement.style.cursor="auto"}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.ownerDocument.addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.state=ct.NONE,this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.ownerDocument.removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{capture:!0}),this._controlActive=!1,this._pointers.length=0,this._pointerPositions={},this.domElement.style.touchAction="",this.domElement.style.cursor="auto"}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(Np),this.update(),this.state=ct.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;kt.copy(t).sub(this.target),kt.applyQuaternion(this._quat),this._spherical.setFromVector3(kt),this.autoRotate&&this.state===ct.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let i=this.minAzimuthAngle,s=this.maxAzimuthAngle;isFinite(i)&&isFinite(s)&&(i<-Math.PI?i+=_n:i>Math.PI&&(i-=_n),s<-Math.PI?s+=_n:s>Math.PI&&(s-=_n),i<=s?this._spherical.theta=Math.max(i,Math.min(s,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(i+s)/2?Math.max(i,this._spherical.theta):Math.min(s,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let o=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=o!=this._spherical.radius}if(kt.setFromSpherical(this._spherical),kt.applyQuaternion(this._quatInverse),t.copy(this.target).add(kt),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let o=null;if(this.object.isPerspectiveCamera){let l=kt.length();o=this._clampDistance(l*this._scale);let h=l-o;this.object.position.addScaledVector(this._dollyDirection,h),this.object.updateMatrixWorld(),r=!!h}else if(this.object.isOrthographicCamera){let l=new V(this._mouse.x,this._mouse.y,0);l.unproject(this.object);let h=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=h!==this.object.zoom;let c=new V(this._mouse.x,this._mouse.y,0);c.unproject(this.object),this.object.position.sub(c).add(l),this.object.updateMatrixWorld(),o=kt.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;o!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(o).add(this.object.position):(Tl.origin.copy(this.object.position),Tl.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Tl.direction))<sb?this.object.lookAt(this.target):(Up.setFromNormalAndCoplanarPoint(this.object.up,this.target),Tl.intersectPlane(Up,this.target))))}else if(this.object.isOrthographicCamera){let o=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),o!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>Vh||8*(1-this._lastQuaternion.dot(this.object.quaternion))>Vh||this._lastTargetPosition.distanceToSquared(this.target)>Vh?(this.dispatchEvent(Np),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e!==null?_n/60*this.autoRotateSpeed*e:_n/60/60*this.autoRotateSpeed}_getZoomScale(e){let t=Math.abs(e*.01);return Math.pow(.95,this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){kt.setFromMatrixColumn(t,0),kt.multiplyScalar(-e),this._panOffset.add(kt)}_panUp(e,t){this.screenSpacePanning===!0?kt.setFromMatrixColumn(t,1):(kt.setFromMatrixColumn(t,0),kt.crossVectors(this.object.up,kt)),kt.multiplyScalar(e),this._panOffset.add(kt)}_pan(e,t){let i=this.domElement;if(this.object.isPerspectiveCamera){let s=this.object.position;kt.copy(s).sub(this.target);let r=kt.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*r/i.clientHeight,this.object.matrix),this._panUp(2*t*r/i.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/i.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/i.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let i=this.domElement.getBoundingClientRect(),s=e-i.left,r=t-i.top,o=i.width,l=i.height;this._mouse.x=s/o*2-1,this._mouse.y=-(r/l)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientY),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(_n*this._rotateDelta.x/t.clientHeight),this._rotateUp(_n*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.zoomToCursor&&(this._performCursorZoom=!0,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(_n*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-_n*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(_n*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-_n*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0;break}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._rotateStart.set(i,s)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panStart.set(i,s)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),i=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(i*i+s*s);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let i=this._getSecondPointerPosition(e),s=.5*(e.pageX+i.x),r=.5*(e.pageY+i.y);this._rotateEnd.set(s,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(_n*this._rotateDelta.x/t.clientHeight),this._rotateUp(_n*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panEnd.set(i,s)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),i=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(i*i+s*s);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let o=(e.pageX+t.x)*.5,l=(e.pageY+t.y)*.5;this._updateZoomParameters(o,l)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new $e,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,i={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:i.deltaY*=16;break;case 2:i.deltaY*=100;break}return e.ctrlKey&&!this._controlActive&&(i.deltaY*=10),i}};function rb(n){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(n.pointerId),this.domElement.ownerDocument.addEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(n)&&(this._addPointer(n),n.pointerType==="touch"?this._onTouchStart(n):this._onMouseDown(n),this._cursorStyle==="grab"&&(this.domElement.style.cursor="grabbing")))}function ob(n){this.enabled!==!1&&(n.pointerType==="touch"?this._onTouchMove(n):this._onMouseMove(n))}function ab(n){switch(this._removePointer(n),this._pointers.length){case 0:this.domElement.releasePointerCapture(n.pointerId),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(Op),this.state=ct.NONE,this._cursorStyle==="grab"&&(this.domElement.style.cursor="grab");break;case 1:let e=this._pointers[0],t=this._pointerPositions[e];this._onTouchStart({pointerId:e,pageX:t.x,pageY:t.y});break}}function lb(n){let e;switch(n.button){case 0:e=this.mouseButtons.LEFT;break;case 1:e=this.mouseButtons.MIDDLE;break;case 2:e=this.mouseButtons.RIGHT;break;default:e=-1}switch(e){case Wi.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(n),this.state=ct.DOLLY;break;case Wi.ROTATE:if(n.ctrlKey||n.metaKey||n.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(n),this.state=ct.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(n),this.state=ct.ROTATE}break;case Wi.PAN:if(n.ctrlKey||n.metaKey||n.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(n),this.state=ct.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(n),this.state=ct.PAN}break;default:this.state=ct.NONE}this.state!==ct.NONE&&this.dispatchEvent(Gh)}function cb(n){switch(this.state){case ct.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(n);break;case ct.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(n);break;case ct.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(n);break}}function hb(n){this.enabled===!1||this.enableZoom===!1||this.state!==ct.NONE||(n.preventDefault(),this.dispatchEvent(Gh),this._handleMouseWheel(this._customWheelEvent(n)),this.dispatchEvent(Op))}function ub(n){this.enabled!==!1&&this._handleKeyDown(n)}function db(n){switch(this._trackPointer(n),this._pointers.length){case 1:switch(this.touches.ONE){case Xi.ROTATE:if(this.enableRotate===!1){this.state=ct.NONE;break}this._handleTouchStartRotate(n),this.state=ct.TOUCH_ROTATE;break;case Xi.PAN:if(this.enablePan===!1){this.state=ct.NONE;break}this._handleTouchStartPan(n),this.state=ct.TOUCH_PAN;break;default:this.state=ct.NONE}break;case 2:switch(this.touches.TWO){case Xi.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(n),this.state=ct.TOUCH_DOLLY_PAN;break;case Xi.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(n),this.state=ct.TOUCH_DOLLY_ROTATE;break;default:this.state=ct.NONE}break;default:this.state=ct.NONE}this.state!==ct.NONE&&this.dispatchEvent(Gh)}function fb(n){switch(this._trackPointer(n),this.state){case ct.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(n),this.update();break;case ct.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(n),this.update();break;case ct.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(n),this.update();break;case ct.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(n),this.update();break;default:this.state=ct.NONE}}function pb(n){this.enabled!==!1&&n.preventDefault()}function mb(n){n.key==="Control"&&(this._controlActive=!0,this.domElement.ownerDocument.addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function gb(n){n.key==="Control"&&(this._controlActive=!1,this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}var io={iso:[1,1,1],front:[0,0,1],top:[0,1,1e-4]},Hh=(n,e)=>{let t=document.createElement(n);return e&&(t.className=e),t};function _b(n){let e=new mn;return e.setAttribute("position",new cn(n.positions,3)),e.setAttribute("normal",new cn(n.normals,3)),n.indices&&e.setIndex(new cn(n.indices,1)),e}function xb(n){let e=new mn;return n.edges&&e.setAttribute("position",new cn(n.edges,3)),e}function Fp(n,{label:e,onLost:t}){n.tabIndex=0,n.setAttribute("aria-label",e);let i=Hh("span");i.style.display="none",n.append(i);let s=new $s({transparent:!0,opacity:.7}),r=new Map,o=new Cr;o.add(new zr(16777215,9079434,2));let l=new ln(30,1,.1,1e3),h=new Hr(16777215,1.4),c=new Dt;c.position.set(0,0,-1),h.position.set(.25,.5,0),h.target=c,l.add(h,c),o.add(l);let u=null,g=null,a=null,m=0,x=!1,S=!1,f=null,p=Hh("canvas");p.width=p.height=1;let M=p.getContext("2d",{willReadFrequently:!0}),L=(F,re)=>(i.style.color=`var(${F}, ${re})`,M?(M.clearRect(0,0,1,1),M.fillStyle=re,M.fillStyle=getComputedStyle(i).color,M.fillRect(0,0,1,1),[...M.getImageData(0,0,1,1).data.slice(0,3)]):[128,128,128]),E=()=>{let[F,re,G]=L("--foreground","#202020");s.color.setRGB(F/255,re/255,G/255,an),P()},P=()=>{m||x||!u||(m=requestAnimationFrame(()=>{m=0,!x&&u&&u.render(o,l)}))},C=()=>{let F=new V(1/0,1/0,1/0),re=new V(-1/0,-1/0,-1/0);for(let G of r.values())!G.model||!G.group.visible||(F.min(new V(...G.model.box.min)),re.max(new V(...G.model.box.max)));return Number.isFinite(F.x)?{min:F,max:re}:null},_=F=>{let re=C();if(!re||!g)return;f=re;let G=re.min.clone().add(re.max).multiplyScalar(.5),ae=Math.max(re.max.distanceTo(re.min)/2,.001);l.near=ae/100,l.far=ae*1e3,g.minDistance=ae*.05,g.maxDistance=ae*200;let ne=F?new V(...F).normalize():l.position.clone().sub(g.target).normalize();(!Number.isFinite(ne.x)||ne.lengthSq()===0)&&ne.set(...io.iso).normalize();let Pe=l.fov*Math.PI/180,Oe=2*Math.atan(Math.tan(Pe/2)*l.aspect),te=ae/Math.sin(Math.min(Pe,Oe)/2)*1.05;l.position.copy(G).addScaledVector(ne,te),g.target.copy(G),l.updateProjectionMatrix(),g.update(),P()},w=F=>{F.preventDefault(),t?.()},X=()=>{let F=n.clientWidth,re=n.clientHeight;!F||!re||!u||(u.setSize(F,re,!1),l.aspect=F/re,l.updateProjectionMatrix(),g.keyRotateSpeed=re/36,!S&&f&&_(),P())},O=()=>{let F=C();return F?f?!(f.min.x<=F.min.x&&f.min.y<=F.min.y&&f.min.z<=F.min.z&&F.max.x<=f.max.x&&F.max.y<=f.max.y&&F.max.z<=f.max.z):!0:!1},B=!1,Z=()=>{if(!(u||x||B)){a=Hh("canvas"),n.prepend(a);try{u=new wl({canvas:a,antialias:!0,alpha:!0,powerPreference:"low-power"})}catch{B=!0,a.remove(),a=null,t?.();return}u.setClearColor(0,0),u.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),a.addEventListener("webglcontextlost",w),g=new Rl(l,a),g.enableDamping=!1,g.autoRotate=!1,g.screenSpacePanning=!0,g.listenToKeyEvents(n),g.addEventListener("change",P),g.addEventListener("start",()=>{S=!0}),E(),X(),I.observe(n)}},K=F=>{o.remove(F.group),F.mesh.geometry.dispose(),F.edges.geometry.dispose(),F.material.dispose()},I=new ResizeObserver(X),q=new MutationObserver(E);q.observe(document.documentElement,{attributes:!0,attributeFilter:["class","style","data-theme"]});let se=window.matchMedia("(prefers-color-scheme: dark)");return se.addEventListener("change",E),{setBody(F,re,{color:G="#8a8a8a",visible:ae=!0}={}){Z();let ne=r.get(F);if(!ne){let Oe=new Fr({roughness:.65,metalness:.05,side:Dn,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1}),te=new Ln(new mn,Oe),Se=new Lr(new mn,s),Te=new Dt;Te.add(te,Se),o.add(Te),ne={group:Te,mesh:te,edges:Se,material:Oe,model:null},r.set(F,ne)}ne.material.color.set(G);let Pe=[ne.mesh.geometry,ne.edges.geometry];ne.mesh.geometry=_b(re),ne.edges.geometry=xb(re);for(let Oe of Pe)Oe.dispose();ne.model=re,ne.group.visible=ae,(!S||O())&&_(),P()},setVisible(F,re){let G=r.get(F);G&&(G.group.visible=re,P())},keep(F){let re=new Set(F);for(let[G,ae]of r)re.has(G)||(K(ae),r.delete(G));P()},fit:F=>_(F),reset(){S=!1,f=null;for(let F of r.values())K(F);r.clear(),P()},resize:X,dispose(){if(!x){x=!0,m&&cancelAnimationFrame(m),I.disconnect(),q.disconnect(),se.removeEventListener("change",E),g&&(g.stopListenToKeyEvents(),g.dispose());for(let F of r.values())K(F);r.clear(),s.dispose(),u&&(a.removeEventListener("webglcontextlost",w),u.renderLists.dispose(),u.dispose(),u.forceContextLoss(),a.width=a.height=0,a.remove()),u=null,p.width=p.height=0,i.remove()}}}}var Wh=38,vb=2e3,bb=400,Sb=768,Mb=48,Xh=new Set(["pending","running"]),Qt=/^[A-Za-z0-9_-]{1,128}$/,wb=["preview","edit","views","checks","code","files"],Ab=3,Eb="200px",Tb=100,Rb=10,Cb=600,Pb=3,Ib=1500,$h=3,Lb=6e4,oi=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),U=(n,e,t)=>{let i=document.createElement(n);return e&&(i.className=e),t!==void 0&&(i.textContent=t),i},At=(n,e,t)=>{let i=U("button",t,n);return i.type="button",i.addEventListener("click",e),i},zp={openscad:"model.scad",cadquery:"model.py",solidcraft:ur},Vp=Object.keys(zp),ir=n=>Vp.includes(n?.language)?n.language:"openscad",Db=n=>zp[ir(n)],Pl={get(n){try{return window.localStorage.getItem(`cad-design:${n}`)}catch{return null}},set(n,e){try{window.localStorage.setItem(`cad-design:${n}`,e)}catch{}}},qh=(n,e,t)=>{for(n.set(e,t);n.size>Mb;)n.delete(n.keys().next().value);return t};function WA(n,e){let t=Fd(e.locale),{signal:i}=e,s=e.threadFiles??null,r=e.threadUploads??null,o=new Intl.NumberFormat(e.locale,{maximumFractionDigits:2}),l=new Intl.DateTimeFormat(e.locale,{dateStyle:"medium",timeStyle:"short"}),h=d=>{let v=new Date(d);return Number.isNaN(v.getTime())?"":l.format(v)},c=d=>d===null?"?":o.format(d),u=d=>d.map(c).join(" \xD7 "),g=d=>typeof d!="number"?"":d<1024?`${d} B`:d<1024*1024?`${o.format(d/1024)} KiB`:`${o.format(d/1024/1024)} MiB`,a={view:"designs",container:!0,design:null,folder:ic(null),versions:[],selected:null,follow:!0,loaded:null,hidden:new Set,history:bo(),loadingOlder:!1,stick:!1,run:null,finished:null,detailed:!1,steps:yo(null),attachments:[],uploading:!1,logFull:!1,library:{designs:[],trash:[],selected:new Set,job:null},tab:"preview",phone:"preview",narrow:!1,note:null,lastRun:null,outcome:null,resuming:!1},m=null,x=null,S=!1,f=null,p=0,M=new Map,L=new Map,E=new Map,P=null,C=new Set,_=(d,v)=>{let T=setTimeout(()=>{C.delete(T),d()},v);return C.add(T),T},w=d=>{clearTimeout(d),C.delete(d)},X=U("style");X.textContent=Dd;let O=U("div","app");n.replaceChildren(X,O);let B=U("div","design"),Z=U("header","bar"),K=U("h1","",t.designs),I=(d,v)=>{let T=At(v,()=>Un(a.view===d?"designs":d));return T.setAttribute("aria-pressed","false"),T},q=I("library",t.library),se=I("trash",t.trash),F=At(t.newDesign,()=>te(G.hidden),"primary"),re=d=>{let v=ir(d),T=t.languages[v],D=U("span",`lang ${v}`,T);return D.title=t.languageOf(T),D},G=U("div","picker");G.id="cad-language-picker",G.hidden=!0,G.setAttribute("role","group"),G.setAttribute("aria-label",t.pickLanguage),F.setAttribute("aria-expanded","false"),F.setAttribute("aria-controls",G.id);let ae=Vp.map(d=>{let v=At("",()=>Yp(d),"choice");return v.dataset.language=d,v.append(re({language:d}),U("span","help",t.languageHelp[d])),v}),ne=U("input");ne.type="number",ne.inputMode="numeric",ne.step="1",ne.id="cad-new-steps";let Pe=U("span","help"),Oe=U("label","steps");Oe.htmlFor=ne.id,Oe.append(U("span","",t.steps),ne,Pe),ne.addEventListener("input",()=>Se(!1)),G.append(U("span","label muted",t.pickLanguage),...ae,Oe,At(t.cancel,()=>te(!1))),G.addEventListener("keydown",d=>{d.key==="Escape"&&(te(!1),F.focus())});function te(d){G.hidden=!d,F.setAttribute("aria-expanded",String(d)),d&&(Se(!0),ae[0].focus())}function Se(d){let v=a.steps;ne.min=String(v.min),ne.max=String(v.max),d&&(ne.value=String(v.default));let T=vo(ne.value,v);ne.setAttribute("aria-invalid",String(T===null)),Pe.textContent=T===null?t.stepsInvalid(v.min,v.max):t.stepsHelp(lc(T))}Z.append(K,U("span","grow"),q,se,F);let Te=U("div"),Ne=U("div","notice");Ne.hidden=!0,Ne.setAttribute("role","status");let Me=(d,v)=>{let T=U("label","tick"),D=U("input");return D.type="checkbox",D.checked=v,T.append(D,U("span","",d)),{node:T,input:D}},He=U("div","library-bar");He.hidden=!0;let gt=Me(t.selectAll,!1),Be=U("span","muted"),at=U("label","field"),ot=U("select");ot.setAttribute("aria-label",t.format);for(let d of Object.keys(As))ot.append(new Option(t.formats[d],d));at.append(U("span","muted",t.format),ot);let je=Me(t.includeReasoning,!0),Ct=Me(t.redactSecrets,!0),Et=Me(t.onlyVersions,!1),zt=Me(t.onlyFinished,!1),_t=U("label","field"),Nt=U("select");Nt.setAttribute("aria-label",t.answeredBy),Nt.append(new Option(t.anyModel,"")),_t.append(U("span","muted",t.answeredBy),Nt);let Pt=At(t.exportLogs,()=>Wp(),"primary"),Yt=At(t.cancel,()=>{a.library.job&&(a.library.job.cancelled=!0)});Yt.hidden=!0;let en=At(t.clearLogs,()=>Xp()),Xt=U("span","muted status");Xt.setAttribute("role","status");let k=U("div","row");k.append(gt.node,Be,U("span","grow"),at,Pt,Yt,en);let tn=U("div","row");tn.append(_t,je.node,Ct.node,Et.node,zt.node,Xt),He.append(U("p","muted",t.libraryNote),k,tn);let pt=new Map,mt=new Set;gt.input.addEventListener("change",()=>{let{all:d}=gc(a.library.designs,a.library.selected);a.library.selected=new Set(d?[]:a.library.designs.filter(fi).map(v=>v.id)),hi()});let de=U("ul","list");B.append(Z,G,Te,Ne,He,de);let vt=U("div","design");vt.hidden=!0;let Fe=U("header","bar"),We=At(`\u2190 ${t.backToDesigns}`,()=>{(!x?.state.edited||window.confirm(t.editor.confirmLeave))&&Kp()});window.addEventListener("beforeunload",d=>{x?.state.edited&&d.preventDefault()},{signal:i});let A=U("h1"),y=U("span","lang"),H=At(t.rename,()=>Kh(a.design,A)),ce=At(t.detailed,()=>Jp());ce.setAttribute("aria-pressed","false"),ce.title=t.detailedHelp;let Q=U("input");Q.type="number",Q.inputMode="numeric",Q.step="1",Q.id="cad-design-steps";let fe=U("label","steps");fe.htmlFor=Q.id,fe.append(U("span","",t.steps),Q),Q.addEventListener("change",()=>xm()),Q.addEventListener("keydown",d=>{d.key==="Enter"&&Q.blur()});let ye=U("span","muted");ye.setAttribute("role","status");let ie=U("span","usage"),ee=null;try{ee=e.threadUsage?.mount(ie)??null}catch{ee=null}ie.hidden=!ee,Fe.append(We,A,y,H,U("span","grow"),fe,ce,ye,ie);let ge=U("div"),R=U("div","notice");R.hidden=!0,R.setAttribute("role","status");let oe=U("nav","phone-tabs");oe.setAttribute("role","tablist");let j={};for(let d of["prompt","preview"]){let v=At(t.tabs[d],()=>et(d));v.setAttribute("role","tab"),j[d]=v,oe.append(v)}let pe=U("span","dot");pe.hidden=!0,j.preview.append(pe);let ue=U("div","split"),me=U("section","chat");me.setAttribute("aria-label",t.conversation);let Ce=U("div","messages");Ce.setAttribute("role","log"),Ce.setAttribute("aria-live","polite");let qe=At(t.showEarlier,()=>lr({older:!0}),"earlier");qe.hidden=!0;let he=U("div","history"),Ue=U("div","live");Ce.append(qe,he,Ue);let ze=U("div","notice");ze.hidden=!0,ze.setAttribute("role","status");let we=At(t.retry,()=>{ze.hidden=!0,lr({older:we.dataset.older==="true"})});ze.append(U("span","",t.errors.history)," ",we);let rt=U("form","composer"),Tt=U("div","muted viewing");Tt.hidden=!0;let xn=U("div","muted viewing");xn.hidden=!0;let Yi=U("div","muted viewing");Yi.hidden=!0;let Ti=U("div","viewing error");Ti.hidden=!0;let Tn=U("textarea");Tn.placeholder=t.promptPlaceholder,Tn.setAttribute("aria-label",t.promptPlaceholder),Tn.maxLength=8e3;let Ri=U("div","run-controls");Ri.hidden=!0;let dn=null,Zt=null,Zi=At(t.stop,()=>ym());Zi.hidden=!0;let ms=U("button","primary",t.send);ms.type="submit";let Rn=U("input");Rn.type="file",Rn.accept="image/*",Rn.multiple=!0,Rn.hidden=!0,Rn.addEventListener("change",()=>{let d=[...Rn.files??[]];Rn.value="",ql(d)});let ai=At(t.attach,()=>Rn.click());ai.title=t.attachHelp(4),ai.hidden=!r;let Ci=U("ul","attachments");Ci.setAttribute("aria-label",t.attachments),Ci.hidden=!0;let sr=U("div","row");sr.append(Ri,ai,Rn,U("span","grow"),Zi,ms),rt.append(Tt,Yi,xn,Ti,Ci,Tn,sr),Tn.addEventListener("paste",d=>{let v=[...d.clipboardData?.files??[]];!r||!v.some(T=>T.type.startsWith("image/"))||(d.preventDefault(),ql(v))}),rt.addEventListener("dragover",d=>{r&&d.dataTransfer?.types?.includes("Files")&&d.preventDefault()}),rt.addEventListener("drop",d=>{let v=[...d.dataTransfer?.files??[]];!r||!v.length||(d.preventDefault(),ql(v))}),me.append(ze,Ce,rt);let xt=U("button","divider");xt.type="button",xt.setAttribute("role","separator"),xt.setAttribute("aria-orientation","vertical"),xt.setAttribute("aria-label",t.resize),xt.setAttribute("aria-valuemin","20"),xt.setAttribute("aria-valuemax","75");let Pi=U("section","work");Pi.dataset.tab="preview";let gs=U("div","tabs"),_s=U("label","version"),li=U("select");li.setAttribute("aria-label",t.version),_s.append(U("span","muted",t.version),li),li.addEventListener("change",()=>{let d=Number(li.value);a.versions.includes(d)&&(a.follow=d===ft(),a.selected=d,Vl(),nu(d))});let rr=U("div","tablist");rr.setAttribute("role","tablist");let or={};for(let d of wb){let v=At(t.tabs[d],()=>Nn(d));v.setAttribute("role","tab"),or[d]=v,rr.append(v)}gs.append(_s,rr);let Vt=U("div","notice outcome");Vt.hidden=!0,Vt.setAttribute("role","status");let b=U("div","panel preview"),N=U("div","toolbar"),J=(d,v)=>{let T=At(d,()=>m?.fit(v));return T.setAttribute("aria-label",t.viewLabel(d)),T};N.append(At(t.fit,()=>m?.fit()),J(t.top,io.top),J(t.front,io.front),J(t.iso,io.iso));let z=U("div","stage"),W=U("div","viewport"),ve=U("div","placeholder",t.noVersion),Re=U("div","overlay");Re.hidden=!0,Re.setAttribute("role","status"),W.append(ve,Re);let _e=U("ul","bodies");_e.setAttribute("aria-label",t.bodies),z.append(W,_e);let Ae=U("div","info");b.append(N,z,Ae);let De=U("div","panel edit"),Ge=U("div","panel views"),Je=U("div","panel checks"),Ie=U("div","panel code"),Ze=U("pre","source");Ze.tabIndex=0,Ze.setAttribute("aria-label",t.tabs.code),Ie.append(Ze);let bt=U("div","panel files");Pi.append(gs,Vt,b,De,Ge,Je,Ie,bt),ue.append(me,xt,Pi),vt.append(Fe,ge,R,oe,ue),O.append(B,vt);let ht=Number(Pl.get("left")),lt=ht>=20&&ht<=75?ht:Wh;lt!==Wh&&ue.style.setProperty("--left",`${lt}%`),xt.setAttribute("aria-valuenow",String(Math.round(lt)));let Ke=(d,v,T="error")=>{let D=(Array.isArray(v)?v:[v]).filter(Y=>typeof Y=="string"&&Y);d.hidden=!D.length,d.className=T==="info"?"notice info":"notice",d.textContent=D[0]??"";for(let Y of D.slice(1))d.append(U("p","line",Y))},Le=d=>/\(409\)/.test(String(d?.message??"")),Ut=d=>{let v=Sd(d);return v==="retry"?null:{notice:v==="gone"?null:t.errors[v]}},Ve=async(d,v)=>{let T=await e.callBackend(d,v);if(i.aborted)throw new DOMException("closed","AbortError");return T},$t=(d,v)=>{i.aborted||Ke(d,Le(v)?t.errors.busy:t.errors.action)},ft=()=>a.versions[a.versions.length-1]??0;function Ji(){if(Te.replaceChildren(),ge.replaceChildren(),a.container)return;let d=U("div","notice info banner");d.setAttribute("role","status");let v=U("pre");v.textContent=t.container.commands.join(`
`),d.append(U("strong","",t.container.title),U("p","",t.container.body),v,U("p","",t.container.after)),(a.design?ge:Te).append(d)}function qt(d,v=!1){!d&&S&&(d=t.errors.webgl,v=!0),Re.hidden=!d,Re.textContent=d??"",Re.classList.toggle("error",v)}function Nn(d){a.tab=d,Pi.dataset.tab=d;for(let[v,T]of Object.entries(or))T.setAttribute("aria-selected",String(v===d));De.inert=d!=="edit",d==="preview"&&m?.resize(),d==="code"&&lu(),d==="edit"&&x?.show(a.narrow),Dl()}function et(d){a.phone=d,O.dataset.phone=d;for(let[v,T]of Object.entries(j))T.setAttribute("aria-selected",String(v===d));Pi.inert=d==="prompt",d==="preview"&&(pe.hidden=!0,a.tab==="preview"&&m?.resize())}Nn("preview"),et("preview");function Ot(){if(m)return m;if(S)return null;try{m=Fp(W,{label:t.viewport,onLost:()=>{S=!0,qt(t.errors.webgl,!0),ao()}})}catch{return S=!0,qt(t.errors.webgl,!0),null}return m}let nn=d=>{let v=Math.min(75,Math.max(20,d));ue.style.setProperty("--left",`${v}%`),xt.setAttribute("aria-valuenow",String(Math.round(v))),Pl.set("left",String(Math.round(v))),m?.resize()};xt.addEventListener("pointerdown",d=>{d.preventDefault(),xt.setPointerCapture(d.pointerId);let v=D=>{let Y=ue.getBoundingClientRect();Y.width>0&&nn((D.clientX-Y.left)/Y.width*100)},T=()=>{xt.removeEventListener("pointermove",v),xt.removeEventListener("pointerup",T),xt.removeEventListener("pointercancel",T)};xt.addEventListener("pointermove",v),xt.addEventListener("pointerup",T),xt.addEventListener("pointercancel",T)}),xt.addEventListener("keydown",d=>{let v=Number(xt.getAttribute("aria-valuenow"))||Wh;if(d.key==="ArrowLeft")nn(v-2);else if(d.key==="ArrowRight")nn(v+2);else return;d.preventDefault()});let yt=new ResizeObserver(()=>{let d=O.clientWidth>0&&O.clientWidth<=Sb;d!==a.narrow&&(a.narrow=d,O.classList.toggle("narrow",d),et(d?a.phone:"preview"),m?.resize())});yt.observe(O);let It=()=>{let d;try{d=dn?.runContext()}catch{return{}}return d&&typeof d=="object"&&!Array.isArray(d)?{context:d}:{}};function Un(d){a.library.job&&d!=="library"&&(a.library.job.cancelled=!0),a.view=d,q.setAttribute("aria-pressed",String(d==="library")),se.setAttribute("aria-pressed",String(d==="trash")),K.textContent=d==="library"?t.library:t.designs,ci()}async function ci(){let d=$p(),v=a.view;Ke(Ne,null),He.hidden=v!=="library",de.replaceChildren(U("li","empty",t.loading));let T;try{T=v==="library"?await Ve("library",{}):await Ve("list_designs",{trash:v==="trash"})}catch(le){if(d!==P)return;ro(),de.replaceChildren(),$t(Ne,le),v==="library"&&Zh(d,[]);return}if(d!==P)return;if(v==="library"){Zh(d,T?.designs,T?.trash);return}a.container=T?.container!==!1,a.steps=yo(T),G.hidden||Se(!1),Ji();let D=T?.designs,Y=v==="trash";if(de.replaceChildren(),!Array.isArray(D)||!D.length){de.append(U("li","empty",Y?t.emptyTrash:t.emptyList));return}for(let le of D){if(!le||!Qt.test(le.id??""))continue;let $=U("li","card"),xe=U("span","name",le.title||t.untitled),be=h(le.deleted_at??le.updated_at),it=U("span","meta",be),Rt=s&&Qt.test(le.thread_id??"")?U("span","thumb"):null;Rt?.setAttribute("aria-hidden","true");let sn=[Rt,xe,re(le),it].filter(Boolean),Jn=U("div","actions");if(Y)$.append(...sn),Jn.append(At(t.restore,()=>Il("restore_design",le)),At(t.purge,()=>{window.confirm(t.confirmPurge(le.title||t.untitled))&&Il("purge_design",le)}));else{let Cn=U("button","open");Cn.type="button",Cn.append(...sn),Cn.addEventListener("click",()=>Qh(le.id)),$.append(Cn),Jn.append(At(t.rename,()=>Kh(le,xe)),At(t.delete,()=>Il("delete_design",le)))}$.append(Jn),de.append($),Rt&&Yh(d,Rt,it,be,le)}}function Yh(d,v,T,D,Y){let le=E.get(Y.id);le&&le.stamp===Y.updated_at?Jh(v,T,D,Y,le.value):d.watch(v,async()=>{let $;try{$=await qp(Y,d.signal)}catch{return}d===P&&Jh(v,T,D,Y,$)})}function Zh(d,v,T=[]){a.library.designs=(Array.isArray(v)?v:[]).filter($=>oi($)&&Qt.test($.id??"")),a.library.trash=(Array.isArray(T)?T:[]).filter($=>oi($)&&Qt.test($.id??""));let D=new Set(a.library.designs.filter(fi).map($=>$.id));a.library.selected=new Set([...a.library.selected].filter($=>D.has($)));let Y=Nt.value,le=ld(a.library.designs);Nt.replaceChildren(new Option(t.anyModel,""),...le.map($=>new Option($,$))),Nt.value=le.includes(Y)?Y:"",pt.clear(),mt.clear(),de.replaceChildren(),a.library.designs.length||de.append(U("li","empty",t.emptyLibrary));for(let $ of a.library.designs){let xe=fi($),be=U("li",xe?"card":"card off"),it=U("label","open"),Rt=U("input");Rt.type="checkbox",Rt.disabled=!xe,Rt.checked=a.library.selected.has($.id),Rt.addEventListener("change",()=>{Rt.checked?a.library.selected.add($.id):a.library.selected.delete($.id),hi()}),pt.set($.id,Rt);let sn=s&&Qt.test($.thread_id??"")?U("span","thumb"):null;sn?.setAttribute("aria-hidden","true");let Jn=U("span","pick");Jn.append(Rt,U("span","name",$.title||t.untitled)),it.append(...[sn,Jn].filter(Boolean));let Cn=h($.last_at??$.updated_at),Qi=U("span","meta",Cn),Ql=Array.isArray($.provider_models)?$.provider_models.filter(Fn=>typeof Fn=="string"):[],fo=U("span",xe?"meta stats":"meta stats muted",xe?t.logStats($.runs,g($.bytes)||"0 B",Ql.join(", ")):$.detailed===!0?t.logOnNoRuns:t.noLog);be.append(it,re($),Qi,fo),$.full===!0&&be.append(U("span","meta stats error",t.logFull)),de.append(be),sn&&Yh(d,sn,Qi,Cn,$)}if(a.library.trash.length){let $=U("li","section");$.append(U("h2","",t.trashLogs),U("p","muted",t.trashLogsNote)),de.append($)}for(let $ of a.library.trash){let xe=U("li","card off trashed"),be=At(t.clearLog,()=>Gp($));mt.add(be);let it=U("div","actions");it.append(be),xe.append(U("span","name",$.title||t.untitled),U("span","meta stats",t.logStats($.runs,g($.bytes)||"0 B","")),it),de.append(xe)}hi()}async function Gp(d){if(a.library.job||!window.confirm(t.confirmClear(1,d.title||t.untitled)))return;let v={cancelled:!1,clearing:!0};a.library.job=v,hi(),On(t.clearing);let T=!1;try{await Ve("clear_trace",{design_id:d.id})}catch{T=!0}finally{a.library.job===v&&(a.library.job=null)}i.aborted||(On(T?t.errors.clear:t.cleared(1),T),a.view==="library"?ci():hi())}function hi(){let d=gc(a.library.designs,a.library.selected),v=!!a.library.job;gt.input.checked=d.all,gt.input.indeterminate=d.some,gt.input.disabled=v||!d.exportable,Be.textContent=t.selection(d.count,g(d.bytes));for(let[T,D]of pt){D.checked=a.library.selected.has(T);let Y=a.library.designs.find(le=>le.id===T);D.disabled=v||!fi(Y)}Pt.disabled=v||!d.count,en.disabled=v||!d.count;for(let T of mt)T.disabled=v;Yt.hidden=!v||a.library.job.clearing===!0;for(let T of[ot,Nt,je.input,Ct.input,Et.input,zt.input])T.disabled=v}let On=(d,v=!1)=>{Xt.textContent=d??"",Xt.classList.toggle("error",v)},so=new Set;function Hp(d,v){let T=URL.createObjectURL(d);so.add(T);let D=U("a");D.href=T,D.download=v,D.hidden=!0,O.append(D),D.click(),D.remove(),_(()=>{URL.revokeObjectURL(T),so.delete(T)},Lb)}async function Wp(){if(a.library.job)return;let d=a.library.designs.filter(xe=>a.library.selected.has(xe.id)&&fi(xe));if(!d.length)return;let v=Object.hasOwn(As,ot.value)?ot.value:"markdown",T=je.input.checked,D=Ct.input.checked,Y={model:Nt.value,finished:zt.input.checked,versions:Et.input.checked},le={cancelled:!1};a.library.job=le;let $=()=>le.cancelled||i.aborted;hi(),On(t.listingRuns);try{let xe=await To(d,$h,async Fn=>{let Bn=await Ve("trace_runs",{design_id:Fn.id});return(Array.isArray(Bn?.runs)?Bn.runs:[]).filter(yn=>oi(yn)&&Qt.test(yn.run_id??"")&&(!Y.model||_c(yn.provider_models,Y.model)))},$);if($())return;let be=d.flatMap((Fn,Bn)=>xe[Bn].map((yn,bs)=>({design:Fn,run:yn,index:bs+1}))),it=0,Rt={capped:0,unanswered:0};On(t.exporting(0,be.length));let sn=await To(be,$h,async({design:Fn,run:Bn,index:yn})=>{let bs;try{bs=await Ve("export_run",{design_id:Fn.id,run_id:Bn.run_id,redact:D})}catch(_u){if(!/\(404\)/.test(String(_u?.message??"")))throw _u}it+=1,$()||On(t.exporting(it,be.length));let es=bs?.record;if(!oi(es)||es.schema!==wo)return null;let gu=Eo(es);if(!ud(gu,Y))return null;let ec=v==="markdown"?[ad(es,{reasoning:T,index:yn})]:(v==="openai"?td(es,{reasoning:T}):nd(es,{reasoning:T})).map(dd);return ec.length||(Rt[hd(es)]+=1),ec.length?{summary:gu,parts:ec}:null},$);if($())return;let Jn=[],Cn=[],Qi=0;for(let Fn of d){let Bn=sn.filter((yn,bs)=>yn&&be[bs].design===Fn);if(Bn.length){Jn.push(Fn),Qi+=Bn.length,v==="markdown"&&Cn.push(od(Fn,Bn.map(yn=>yn.summary)));for(let yn of Bn)Cn.push(...yn.parts)}}if(!Qi){On(Rt.capped||Rt.unanswered?t.exportUnstored(Rt.capped,Rt.unanswered):t.exportEmpty);return}let Ql=v==="markdown"?[rd({designs:Jn.length,runs:Qi,exportedAt:new Date().toISOString()}),...Cn]:Cn,fo=Ku(v,Jn,new Date);Hp(new Blob(Ql,{type:As[v].type}),fo),On(t.exported(fo,Qi,Rt.capped,Rt.unanswered))}catch{i.aborted||On(t.errors.export,!0)}finally{le.cancelled&&!i.aborted&&On(t.exportCancelled),a.library.job===le&&(a.library.job=null),i.aborted||hi()}}async function Xp(){if(a.library.job)return;let d=a.library.designs.filter(Y=>a.library.selected.has(Y.id)&&fi(Y));if(!d.length)return;let v=d.length===1?d[0].title||t.untitled:null;if(!window.confirm(t.confirmClear(d.length,v)))return;let T={cancelled:!1,clearing:!0};a.library.job=T,hi(),On(t.clearing);let D=!1;try{await To(d,$h,Y=>Ve("clear_trace",{design_id:Y.id}),()=>i.aborted)}catch{D=!0}finally{a.library.job===T&&(a.library.job=null)}i.aborted||(On(D?t.errors.clear:t.cleared(d.length),D),a.view==="library"?ci():hi())}function ro(){P&&(P.controller.abort(),P.observer?.disconnect(),P=null)}function $p(){ro();let d=new AbortController,v=[],T=new WeakMap,D=0,Y={controller:d,signal:AbortSignal.any([i,d.signal]),observer:null},le=()=>{for(;P===Y&&D<Ab&&v.length;){let xe=v.shift();D+=1,xe().finally(()=>{D-=1,le()})}},$=xe=>{let be=T.get(xe);be&&(T.delete(xe),v.push(be),le())};return typeof IntersectionObserver=="function"&&(Y.observer=new IntersectionObserver(xe=>{for(let be of xe)be.isIntersecting&&(Y.observer.unobserve(be.target),$(be.target))},{root:de,rootMargin:Eb})),Y.watch=(xe,be)=>{T.set(xe,be),Y.observer?Y.observer.observe(xe):$(xe)},P=Y,Y}async function qp(d,v){let T=await Ru(async D=>{try{return await s.list(d.thread_id,D,{signal:v})}catch(Y){if(Y?.status===404)return null;throw Y}});return v.aborted||E.set(d.id,{stamp:d.updated_at,value:T}),T}function Jh(d,v,T,D,Y){if(!Y){d.classList.add("none"),d.textContent=t.noRender;return}let le;try{le=s.url(D.thread_id,Y.entry.path)}catch{return}let $=U("img");$.alt="",$.decoding="async",$.addEventListener("error",()=>$.remove(),{once:!0}),$.src=oc(le,Y.entry),d.replaceChildren($);let xe=t.versionLabel(Y.n,!1);v.textContent=T?`${xe} \xB7 ${T}`:xe}async function Il(d,v){try{await Ve(d,{design_id:v.id})}catch(T){$t(Ne,T);return}ci()}function Kh(d,v){if(!d||v.querySelector("input"))return;let T=v.textContent,D=U("input");D.type="text",D.value=d.title||"",D.maxLength=200,D.setAttribute("aria-label",t.renamePrompt),v.replaceChildren(D),D.focus(),D.select();let Y=!1,le=async $=>{if(Y)return;Y=!0;let xe=D.value.trim();if(v.textContent=$&&xe?xe:T,!(!$||!xe||xe===d.title))try{let{design:be}=await Ve("rename_design",{design_id:d.id,title:xe});d.title=be?.title??xe,v.textContent=d.title}catch(be){v.textContent=T,$t(a.design?R:Ne,be)}};D.addEventListener("keydown",$=>{$.key==="Enter"?le(!0):$.key==="Escape"&&le(!1)}),D.addEventListener("blur",()=>le(!0))}async function Yp(d){let v=vo(ne.value,a.steps);if(v===null){Se(!1),ne.focus();return}let T=[F,...ae,ne];for(let D of T)D.disabled=!0;try{let{design:D}=await Ve("create_design",{...Zt?{choice:Zt}:{},language:d,...v===a.steps.default?{}:{steps:v}});te(!1),D?.id&&await Qh(D.id)}catch(D){$t(Ne,D)}finally{for(let D of T)D.disabled=!1}}function Zp(d,v){jh();try{dn=e.composerControls?.mount(Ri,{storageKey:Bu(d.id),initial:ku(v),onChange:T=>{a.design===d&&(Zt=xo(T)??Zt,oo())}})??null}catch{dn=null}Ri.hidden=!dn}function jh(){if(dn){let d=null;try{d=dn.runContext()}catch{d=null}Zt=xo(d)??Zt;try{dn.dispose()}catch{}}dn=null,Ri.hidden=!0}async function Jp(){let d=a.design;if(d){ce.disabled=!0;try{let v=await Ve("set_detailed",{design_id:d.id,on:!a.detailed});a.design===d&&(a.detailed=v?.detailed===!0)}catch(v){a.design===d&&$t(R,v)}finally{a.design===d&&(ce.disabled=!1,oo())}}}function oo(){ce.setAttribute("aria-pressed",String(a.detailed));let d=null;try{d=dn?.runContext()??null}catch{d=null}let v=a.detailed&&zu(d);xn.hidden=!v,xn.textContent=v?t.flashHint:"";let T=a.detailed&&a.logFull;Ti.hidden=!T,Ti.textContent=T?t.logFullHint:""}let Ll=new Map;async function Qh(d){Ke(Ne,null);let v;try{v=await Ve("get_design",{design_id:d})}catch(D){$t(Ne,D);return}if(!Qt.test(v?.design?.id??"")){Ke(Ne,t.errors.action);return}ro(),B.hidden=!0,vt.hidden=!1,Ke(R,null),f?.abort(),f=new AbortController,a.design=v.design,a.steps=yo(v),Yl(),Zl(),Zp(a.design,v.choice),a.detailed=v.detailed===!0,a.logFull=v.log_full===!0,ce.disabled=!1,a.folder=ic(v.folder),a.container=v.container!==!1,a.versions=[],a.selected=null,a.follow=!0,a.loaded=null,a.hidden=new Set,a.note=null,a.lastRun=Am(v.last_run),a.resuming=Qt.test(a.design.run_id??""),Kl(),a.history=Ll.get(a.design.id)??bo(),a.finished=null,a.loadingOlder=!1,a.stick=!0,ze.hidden=!0,hu(),M.clear(),L.clear(),A.textContent=a.design.title||t.untitled;let T=ir(a.design);y.className=`lang ${T}`,y.textContent=t.languages[T],y.title=t.languageOf(t.languages[T]),ee?.setThread(Qt.test(a.design.thread_id??"")?a.design.thread_id:null),m?.reset(),jp(a.design),qt(null),Ji(),zl(),Vl(),Gl(),ji(),oo(),ui(),lr(),kl().catch(()=>{}),vm()}function Kp(){fu(),w(co),jh(),f?.abort(),f=null,p+=1,a.design&&(E.delete(a.design.id),qh(Ll,a.design.id,a.history)),a.design=null,x=null,Yl(),a.lastRun=null,a.resuming=!1,Kl(),a.history=bo(),a.finished=null,hu(),a.loaded=null,ee?.setThread(null),M.clear(),L.clear(),vt.hidden=!0,B.hidden=!1,m?.dispose(),m=null,S=!1,qt(null),ci()}function jp(d){x=null;let v=ir(d)==="solidcraft"&&s&&r;or.edit.hidden=!v,Pi.classList.toggle("editing",!!v),a.tab==="edit"&&Nn("preview"),v&&(x=Fu(De,{text:t,signal:xs(),read:Qp,onSave:()=>(a.narrow&&et("prompt"),em()),onChange:Dl,full:Pl.get("editor-size")!=="split",onFull:T=>Pl.set("editor-size",T?"full":"split")})),Dl()}async function Qp(d){let v=a.loaded?.n===d?a.loaded.top.get(ur):null;if(!v)throw new Error(t.noCode(ur));let T=await s.read(a.design.thread_id,v.path,{signal:xs(),maxBytes:33554432});return new TextDecoder().decode(T)}function Dl(){let d=x?.state;Yi.hidden=!d?.edited,Yi.textContent=d?.edited?d.behind?t.editor.staysBehind(d.from):t.editor.goesAlong:"";let v=a.tab==="edit"&&!!d?.full;for(let T of[Fe,ge,R,oe,me,xt,gs,Vt])T.inert=v}async function eu(d,v){if(!x?.state.ready)return null;a.uploading=!0,ji();try{let T=await x.take(v);if(!T)return null;let[D]=await r.put(d.thread_id,[new File([T.text],Ou(T.from),{type:"application/json"})]),{filename:Y,size:le}=D??{};if(typeof Y!="string"||!Number.isInteger(le))throw new Error("upload");let $=T.from===null?{}:{version:T.from};return{taken:T,edited:{filename:Y,size:le,...$}}}finally{a.uploading=!1,ji()}}async function em(){let d=a.design;if(a.run||a.uploading||!d)return;a.note=null;let v=ft(),T;try{T=await eu(d,{behind:!0})}catch{a.design===d&&Ke(R,t.errors.edits);return}if(!T||a.design!==d)return;let D=t.editor.saveMessage;await du({design_id:d.id,text:D,edited:T.edited,...It()},D)&&x?.keep(T.taken,v)}let xs=()=>AbortSignal.any([i,f.signal]);async function Ki(d){try{return await s.list(a.design.thread_id,d,{signal:xs()})}catch(v){if(v?.status===404)return null;throw v}}function Nl(d,v){try{return s.url(a.design.thread_id,d.path,v)}catch{return null}}function Ul(d){if(!d)return Promise.resolve(void 0);if(typeof d.size=="number"&&d.size>1048576)return Promise.resolve(null);let v=_o(d),T=L.get(v);if(T)return T;let D=s.read(a.design.thread_id,d.path,{signal:xs(),maxBytes:1048576}).then(Su).catch(()=>(L.delete(v),null));return qh(L,v,D)}function tm(d){let v=_o(d),T=M.get(v);if(T)return T;let D=xs(),Y=s.read(a.design.thread_id,d.path,{signal:D}).then(le=>vu(le,"stl",D));return Y.catch(()=>M.delete(v)),qh(M,v,Y)}let Ol=null,Fl=0,ar=null,Bl=!1,tu=(d=bb)=>{w(Fl),Fl=_(()=>kl().catch(()=>{}),d)};function kl(){return ar?(Bl=!0,ar):(ar=(async()=>{do Bl=!1,await nm();while(Bl&&a.design&&!i.aborted)})().finally(()=>{ar=null}),ar)}async function nm(){let d=a.design;if(!d||!Qt.test(d.thread_id??""))return;if(ee?.refresh(),!s){Ke(R,t.errors.noFiles,"info");return}let v;try{v=await Ki(a.folder)}catch{a.design===d&&!i.aborted&&Ke(R,t.errors.list);return}if(a.design!==d)return;let T=ft();a.versions=go(v??[]),ft()>T&&a.narrow&&a.phone!=="preview"&&(pe.hidden=!1);let D=a.run??Ol;D&&!D.jumped&&ft()>D.newestBefore&&(D.jumped=!0,a.follow=!0);let Y=Ad(a.versions,{selected:a.selected,follow:a.follow});zl(Y),Vl(),ao(),await nu(Y)}async function nu(d){let v=++p,T=a.design;if(a.selected=d,zl(d),a.outcome&&uo(),d===null){a.loaded=null,m?.keep([]),Gl();return}let D=`${a.folder}/v${d}`;a.loaded?.n!==d&&qt(t.loadingVersion(d));let Y,le=[],$=[];try{Y=await Ki(D)??[],sc(Y,"views")&&(le=await Ki(`${D}/views`)??[]),sc(Y,"print")&&($=await Ki(`${D}/print`)??[])}catch{v===p&&!i.aborted&&(qt(null),Ke(R,t.errors.list));return}if(v!==p||a.design!==T)return;let xe=ts(Y),be=ts($),[it,Rt,sn]=await Promise.all([Ul(xe.get("report.json")),Ul(xe.get("check.json")),Ul(be.get("print.json")??xe.get("print.json"))]);v!==p||a.design!==T||(a.loaded={n:d,base:D,top:xe,viewFiles:ts(le),printFiles:be,report:it,check:Rt,print:sn,bodies:Mu(it,xe),failed:new Set},Gl(),await im(v))}async function im(d){let v=a.loaded,T=v.bodies.filter(D=>D.file);m?.keep(T.map(D=>D.name));for(let D of T){let Y;try{Y=await tm(v.top.get(D.file))}catch{if(d!==p||i.aborted)return;v.failed.add(D.name),m?.keep(T.filter($=>!v.failed.has($.name)).map($=>$.name)),ru();continue}if(d!==p)return;let le=Ot();if(le)try{le.setBody(D.name,Y,{color:D.color,visible:!a.hidden.has(D.name)})}catch{S=!0}}d===p&&(qt(null),ao())}function zl(d=a.selected){let v=ft();li.replaceChildren(...[...a.versions].reverse().map(T=>new Option(t.versionLabel(T,T===v),String(T)))),li.value=d===null?"":String(d),li.disabled=a.versions.length<2,_s.hidden=!a.versions.length}function Vl(){let d=a.selected!==null&&a.selected<ft()&&!a.follow;Tt.hidden=!d,Tt.textContent=d?t.viewingOlder(a.selected):""}function ao(){ve.hidden=a.versions.length>0||S}function iu(d){return wd(!!a.run||a.resuming)==="rendering"?t.rendering(d):t.renderStopped(d)}function su(){!a.loaded||a.loaded.report!==void 0||(ou(),au())}function Gl(){ru(),ou(),sm(),au(),rm(),a.tab==="code"&&lu(),x?.version(a.loaded?.n??null),ao(),a.loaded||qt(null)}function ru(){_e.replaceChildren();let d=a.loaded;if(_e.hidden=!d?.bodies.length,!!d)for(let v of d.bodies){let T=U("li","body"),D=U("label"),Y=U("input");Y.type="checkbox",Y.checked=!a.hidden.has(v.name),Y.disabled=!v.file,Y.setAttribute("aria-label",t.showBody(v.name)),Y.addEventListener("change",()=>{Y.checked?a.hidden.delete(v.name):a.hidden.add(v.name),m?.setVisible(v.name,Y.checked)});let le=U("span","swatch");le.style.background=v.color,D.append(Y,le,U("span","name",v.name)),T.append(D);let $=[];v.size&&$.push(t.size(...v.size.map(c))),v.volume!==null&&$.push(t.volume(c(v.volume))),v.mass!==null&&$.push(t.mass(c(v.mass))),$.length&&T.append(U("span","meta",$.join(" \xB7 "))),v.watertight===!1&&!v.error&&T.append(U("span","meta error",t.open)),v.error?T.append(U("span","meta error",t.bodyFailed(v.error))):v.file?d.failed.has(v.name)&&T.append(U("span","meta error",t.bodyUnreadable)):T.append(U("span","meta error",t.noStl)),_e.append(T)}}function ou(){Ae.replaceChildren();let d=a.loaded;if(!d)return;let v=rc(d.report);Ae.append(U("span","",t.summary(d.n,d.bodies.length,v?.seconds??null))),d.report===void 0&&Ae.append(U("span","muted",iu(d.n)))}function sm(){Ge.replaceChildren();let d=a.loaded,v=d?Tu(d.viewFiles):[];if(!v.length){Ge.append(U("p","muted pad",t.noViews));return}let T=U("div","gallery");for(let D of v){let Y=d.viewFiles.get(D),le=Nl(Y);if(!le)continue;let $=oc(le,Y),xe=U("figure"),be=U("a");be.href=$,be.target="_blank",be.rel="noopener noreferrer";let it=U("img");it.src=$,it.alt=t.viewAlt(D),it.loading="lazy",it.decoding="async",be.append(it),xe.append(be,U("figcaption","",D)),T.append(xe)}Ge.append(T.childElementCount?T:U("p","muted pad",t.noViews))}function Hl(d){let v=U("section","check");return v.append(U("h3","",d)),Je.append(v),v}let lo=d=>{let v=U("ul");for(let T of d)v.append(U("li","",T));return v};function au(){Je.replaceChildren();let d=a.loaded;if(!d){Je.append(U("p","muted pad",t.noChecks));return}let v=t.checks,T=Hl(v.render),D=rc(d.report);d.report===void 0?T.append(U("p","muted",iu(d.n))):D?(D.seconds!==null&&T.append(U("p","",v.seconds(c(D.seconds)))),d.bodies.length>1&&T.append(D.clashes.length?U("p","error",v.asModelled):U("p","",v.noOverlap)),D.clashes.length&&T.append(lo(D.clashes.map(be=>v.clash(be.pair,c(be.volume),be.where)))),D.warnings.length&&(T.append(U("p","",v.warnings(t.languages[ir(a.design)]))),T.append(lo(D.warnings))),D.echo&&T.append(U("p","muted",v.echo(D.echo)))):T.append(U("p","error",v.unreadable("report.json")));let Y=Hl(v.collisions),le=Au(d.check);d.check===void 0?Y.append(U("p","muted",v.notRun("check"))):le?(Y.append(U("p",le.clashes?"error":"",v.states(c(le.states),c(le.clashes),le.clearance))),le.findings.length&&Y.append(lo(le.findings.map(be=>v.stateClash(be.pose,be.state,be.pair,c(be.volume))))),le.more&&Y.append(U("p","muted",v.more(le.more)))):Y.append(U("p","error",v.unreadable("check.json")));let $=Hl(v.print),xe=Eu(d.print);if(d.print===void 0)$.append(U("p","muted",v.notRun("print")));else if(!xe)$.append(U("p","error",v.unreadable("print.json")));else{xe.layout&&xe.bed&&$.append(U("p","",v.layout(u(xe.layout),u(xe.bed)))),xe.problems.length?($.append(U("p","error",v.problems)),$.append(lo(xe.problems)),xe.more&&$.append(U("p","muted",v.more(xe.more)))):$.append(U("p","",v.noProblems));let be=xe.slicer;$.append(U("p",be.error?"error":"",`${v.slicer}: ${be.error??be.skipped??v.sliced(be.filament,be.time,be.settings)}`))}}let ys=null;async function lu(){let d=a.loaded,v=Db(a.design),T=d?.top.get(v);if(!T){ys=null,Ze.textContent=d?t.noCode(v):"";return}if(typeof T.size=="number"&&T.size>524288){ys=null,Ze.textContent=t.codeTooLarge(v);return}let D=_o(T);if(ys===D)return;ys=D,Ze.textContent=t.loading;let Y;try{let le=await s.read(a.design.thread_id,T.path,{signal:xs(),maxBytes:524288});Y=new TextDecoder().decode(le)}catch{Y=null}ys===D&&(Y===null&&(ys=null),Ze.textContent=Y??t.codeTooLarge(v))}function rm(){bt.replaceChildren();let d=a.loaded,v=d?[["",d.top],["views/",d.viewFiles],["print/",d.printFiles]].filter(([,D])=>D.size):[];if(!v.length){bt.append(U("p","muted pad",t.noFiles));return}let T=U("ul","file-list");for(let[D,Y]of v)for(let le of[...Y.keys()].sort()){let $=Y.get(le),xe=Nl($,{download:!0});if(!xe)continue;let be=U("li"),it=U("a","",`${D}${le}`);it.href=xe,it.download=le,it.setAttribute("aria-label",t.download(`${D}${le}`)),be.append(it,U("span","muted",g($.size))),T.append(be)}bt.append(T.childElementCount?T:U("p","muted pad",t.noFiles))}let Wl=new Map,co=0;async function Xl(d,v){let T={design_id:d.id,limit:Tb};return v!==null&&(T.before_seq=v),Gu(await Ve("messages",T))}async function lr({older:d=!1,quiet:v=!1}={}){let T=a.design;if(!T||d&&(a.loadingOlder||!a.history.hasMore))return!1;let D=`${T.id}:${d?"older":"newest"}`,Y=(Wl.get(D)??0)+1;Wl.set(D,Y);let le=()=>a.design===T&&Wl.get(D)===Y;d&&(a.loadingOlder=!0,ui());try{let $=[];if(d)$.push(await Xl(T,a.history.before));else{let xe=a.history.source==="feed"?cc(a.history.rows):null,be=await Xl(T,null);$.push(be);let it=be.messages.length;for(;le()&&$.length<Rb&&Wu(be,xe,it);)be=await Xl(T,be.next_before_seq),$.push(be),it+=be.messages.length}return le()?(om($,d),ze.hidden=!0,!0):!1}catch{return!le()||i.aborted||v||(we.dataset.older=String(d),ze.hidden=!1),!1}finally{d&&a.design===T&&(a.loadingOlder=!1,ui())}}function om(d,v){let T=a.history.source==="feed",D=a.history.rows;for(let xe of d)D=Hu(D,xe.messages).rows;let Y=d[d.length-1],le=cc(D)!==null,$={...a.history,rows:D,source:le?"feed":"checkpoint"};v||le&&!T?($.hasMore=Y.source==="feed"&&Y.has_more,$.before=$.hasMore?Y.next_before_seq:null):le||($.hasMore=!1,$.before=null),a.history=$,cm(),ui()}function am(){w(co),co=_(()=>lr({quiet:!0}),Cb)}let lm=d=>hc(d,vc(d.state),Co(d.state),a.history.rows);function cm(){let d=a.finished;d&&(Xu(d,[...d.state.messages.keys()],vc(d.state),Co(d.state),a.history.rows)||(a.finished=null))}let cr=0;function hm(){cr||(cr=requestAnimationFrame(()=>{cr=0,ui()}))}let cu=(d,v)=>v?`${d}: ${v}`:String(d);function $l(d,v,T=[],{model:D="",cut:Y=!1}={}){let le=U("div",`msg ${d}`),$=d==="user"?t.you:t.assistant;le.append(U("div","who",D?`${$} \xB7 ${D}`:$)),v&&le.append(U("div","text",v)),Y&&le.append(U("div","muted cut",t.shortened));for(let xe of T)le.append(U("span","chip",xe));return le}function um(d){if(Vu(d)){let T=String(d.text??"");if(!T.trim())return null;let D=U("div","msg assistant question");return D.append(U("div","who",t.asks)),D.append(U("div","text",T)),d.truncated===!0&&D.append(U("div","muted cut",t.shortened)),D}if(d.role==="tool"){let T=String(d.text??"");if(!T.trim())return null;let D=U("details","msg tool");return D.append(U("summary","",t.toolResult(String(d.tool_name??""))),U("pre","",T)),D}let v=(Array.isArray(d.tool_calls)?d.tool_calls:[]).map(T=>cu(String(T?.name??""),String(T?.summary??"")));if(d.role==="user"&&Array.isArray(d.files))for(let T of d.files)typeof T=="string"&&T&&v.push(t.attached(T));return!d.text&&!v.length?null:$l(d.role,String(d.text??""),v,{model:d.role==="assistant"&&typeof d.model=="string"?d.model:"",cut:d.truncated===!0})}let vs=new Map,hr=[];function hu(){he.replaceChildren(),vs.clear(),hr=[]}function dm(){let d=a.history.rows,v=d.map(dr);if(v.length===hr.length&&v.every((Y,le)=>Y===hr[le]))return;let T=new Set(v);for(let Y of hr)T.has(Y)||(vs.get(Y)?.remove(),vs.delete(Y));let D=null;for(let Y=d.length-1;Y>=0;Y--){let le=v[Y];if(vs.has(le)){D=vs.get(le)??D;continue}let $=um(d[Y]);vs.set(le,$),$&&(he.insertBefore($,D),D=$)}hr=v}function fm(){for(let d of he.children)if(d.offsetTop+d.offsetHeight>Ce.scrollTop)return d;return null}function pm(){let d=[],v=a.run??a.finished;if(v){let T=lm(v);T.prompt&&d.push($l("user",T.prompt));for(let D of T.assistant)d.push($l("assistant",D.text));for(let D of T.calls)d.push(U("span",D.done?"chip done":"chip",cu(D.name,D.summary)));a.run&&d.push(U("div","working",t.working))}a.note&&d.push(U("div","working note",a.note)),!he.childElementCount&&!d.length&&d.push(U("p","muted",[t.noMessages(t.languages[ir(a.design)]),x?t.editor.orDraw:""].join(" "))),Ue.replaceChildren(...d)}function ui(){let d=a.stick||Ce.scrollHeight-Ce.scrollTop-Ce.clientHeight<40;a.stick=!1;let v=d?null:fm(),T=v?.offsetTop??0;qe.hidden=!a.history.hasMore,qe.disabled=a.loadingOlder,qe.textContent=a.loadingOlder?t.loadingEarlier:t.showEarlier,Ce.setAttribute("aria-busy",String(!!a.run||a.loadingOlder)),dm(),pm(),d?Ce.scrollTop=Ce.scrollHeight:v?.isConnected&&(Ce.scrollTop+=v.offsetTop-T)}rt.addEventListener("submit",d=>{d.preventDefault(),uu()}),Tn.addEventListener("keydown",d=>{d.key==="Enter"&&!d.shiftKey&&!d.isComposing&&(d.preventDefault(),uu())});async function uu(){let d=Tn.value.trim(),v=a.attachments;if(!d&&!v.length||a.run||a.uploading||!a.design)return;let T=d||t.attachedOnly,D=a.design;a.note=null;let Y=await _m(D,v);if(!Y||a.design!==D)return;let le=a.selected!==null?{viewing:a.selected,newest:ft()}:{},$=It(),xe=Y.map(sn=>sn.filename),be=ft(),it;try{it=await eu(D)}catch{a.design===D&&Ke(R,t.errors.edits);return}if(a.design!==D)return;await du({design_id:D.id,text:T,...le,...$,...Y.length?{files:Y}:{},...it?{edited:it.edited}:{}},xe.length?`${T}

${xe.map(sn=>t.attached(sn)).join("  ")}`:T)&&(it&&x?.keep(it.taken,be),Tn.value="",Yl(),Zt=xo($.context)??Zt)}let mm={decode:d=>createImageBitmap(d,{imageOrientation:"from-image"}),async encode(d,v,T){let D=typeof OffscreenCanvas=="function"?new OffscreenCanvas(v,T):Object.assign(document.createElement("canvas"),{width:v,height:T}),Y=D.getContext("2d");return Y.fillStyle="#fff",Y.fillRect(0,0,v,T),Y.drawImage(d,0,0,v,T),D.convertToBlob?D.convertToBlob({type:"image/jpeg",quality:.85}):new Promise((le,$)=>D.toBlob(xe=>xe?le(xe):$(new Error("encode")),"image/jpeg",.85))}};async function ql(d){if(!r||!a.design)return;let v=a.design,{files:T,refused:D}=Iu(a.attachments.map(Y=>Y.source),d);Ke(R,D?t.errors.attachRefused(4):null);for(let Y of T){let le;try{le=await Lu(Y,mm)}catch{a.design===v&&Ke(R,t.errors.unreadable(Y.name));continue}if(i.aborted||a.design!==v)return;if(a.attachments.length>=4)break;a.attachments.push({source:Y,file:le,url:URL.createObjectURL(le),stored:null})}ho()}function gm(d){URL.revokeObjectURL(d.url),a.attachments=a.attachments.filter(v=>v!==d),ho(),Tn.focus()}function Yl(){for(let d of a.attachments)URL.revokeObjectURL(d.url);a.attachments=[],ho()}function ho(){Ci.replaceChildren(...a.attachments.map(d=>{let v=U("li","attachment"),T=U("img");T.src=d.url,T.alt="";let D=At("\xD7",()=>gm(d),"icon");return D.setAttribute("aria-label",t.removeAttachment(d.file.name)),D.disabled=a.uploading||!!a.run,v.append(T,U("span","name",d.file.name),U("span","muted",g(d.file.size)),D),v})),Ci.hidden=!a.attachments.length,ai.disabled=a.uploading||!!a.run||a.attachments.length>=4}async function _m(d,v){let T=v.filter(D=>!D.stored);if(T.length){if(!r||!Qt.test(d.thread_id??""))return Ke(R,t.errors.attach),null;a.uploading=!0,ji();try{let D=await r.put(d.thread_id,T.map(Y=>Y.file));if(!Array.isArray(D)||D.length!==T.length)throw new Error("upload");T.forEach((Y,le)=>{let{filename:$,size:xe}=D[le]??{};if(typeof $!="string"||!Number.isInteger(xe))throw new Error("upload");Y.stored={filename:$,size:xe}})}catch{return!i.aborted&&a.design===d&&Ke(R,t.errors.attach),null}finally{a.uploading=!1,ji()}}return v.map(D=>D.stored)}function Zl(){let d=a.steps,v=Number.isInteger(a.design?.steps)?a.design.steps:d.default;Q.min=String(d.min),Q.max=String(d.max),Q.value=String(v),Q.removeAttribute("aria-invalid"),fe.title=t.stepsHelp(lc(v))}async function xm(){let d=a.design;if(!d)return;let v=vo(Q.value,a.steps);if(v===null){Q.setAttribute("aria-invalid","true"),Ke(R,t.stepsInvalid(a.steps.min,a.steps.max));return}let T=Number.isInteger(d.steps)?d.steps:a.steps.default;if(v===T){Zl();return}Q.disabled=!0;try{let D=await Ve("set_steps",{design_id:d.id,steps:v===a.steps.default?null:v});if(a.design!==d)return;D?.design&&(a.design={...d,steps:D.design.steps}),Ke(R,null)}catch(D){a.design===d&&$t(R,D)}finally{Q.disabled=!1,a.design===d&&Zl()}}function ji(){let d=!!a.run;ms.disabled=d||a.uploading||!a.design,Zi.hidden=!d,Tn.disabled=d||a.uploading,ye.textContent=a.uploading?t.uploading:d?t.working:"",x?.setRunning(d||a.uploading),ho(),su()}async function du(d,v){if(a.run)return!1;Ke(R,null);let T;try{T=await Ve("prompt",d)}catch(D){return $t(R,D),!1}return!Qt.test(T?.run_id??"")||!Qt.test(T?.thread_id??"")?(Ke(R,t.errors.action),!1):(a.stick=!0,pu(T.run_id,T.thread_id,"prompt",v),!0)}function fu(){a.run&&(a.run.controller.abort(),a.run=null)}async function ym(){let d=a.run;if(d){d.stopped=!0;try{await Ve("cancel",{design_id:a.design.id,run_id:d.id})}catch(v){$t(R,v)}}}async function vm(){let d=a.design,v=d?.run_id;if(!d||a.run)return;if(!v||!Qt.test(v)){let le=a.lastRun;if(!le)return;let $=null,xe=null;try{$=await Ve("run_status",{design_id:d.id,run_id:le.id})}catch(be){xe=i.aborted?null:Ut(be)?.notice}if(a.design!==d||a.run)return;if(xe){Ke(R,xe);return}if(oi($)&&Xh.has($.status))return;jl({id:le.id,startedAt:oi($)?$.started_at:null,stopReason:oi($)?$.stop_reason:null}).catch(()=>{});return}let T=null,D=!1,Y=null;try{T=await Ve("run_status",{design_id:d.id,run_id:v})}catch(le){let $=i.aborted?{notice:null}:Ut(le);D=!$,Y=$?.notice??null}if(a.design===d&&(a.resuming=!1,!a.run)){if(D||T&&Xh.has(T.status)){pu(v,d.thread_id,"resume");return}su(),Y&&Ke(R,Y),oi(T)&&jl({id:v,startedAt:T.started_at,stopReason:T.stop_reason}).catch(()=>{})}}async function pu(d,v,T,D=null){let Y=new AbortController,le=()=>Y.abort();i.addEventListener("abort",le,{once:!0});let $={id:d,kind:T,prompt:D,designId:a.design.id,controller:Y,state:Rd(),usersBefore:$u(a.history.rows),newestBefore:ft(),results:0,streamed:!1,stopped:!1,startedAt:null,stopReason:null,lostNotice:null,ended:null};if(a.run=$,a.finished=null,Kl(),ji(),ui(),e.joinRunStream)try{for await(let xe of e.joinRunStream(v,d,{signal:Y.signal}))if($.streamed=!0,Id($.state,xe),bm($),$.state.ended)break}catch{if(Y.signal.aborted)return;$.streamed&&Ke(R,t.errors.stream,"info")}Y.signal.aborted||(await Sm($),!Y.signal.aborted&&(i.removeEventListener("abort",le),await wm($)))}function bm(d){if(a.run!==d)return;hm();let v=d.state.results.size;v!==d.results&&(d.results=v,tu(),am())}async function Sm(d){for(;!d.controller.signal.aborted;){let v=null;try{v=await Ve("run_status",{design_id:d.designId,run_id:d.id})}catch(T){if(i.aborted)return;let D=Ut(T);if(D){d.lostNotice=D.notice;return}}if(oi(v)&&(Mm(d,v),!Xh.has(v.status))){let T=v.log_full;typeof T=="boolean"&&a.design?.id===d.designId&&(a.logFull=T,oo()),d.ended={status:v.status,error:v.error,stopReason:v.stop_reason},(v.status==="error"||v.status==="interrupted")&&(d.state.error=v.status);return}(!d.streamed||!d.state.ended)&&tu(0),await new Promise(T=>_(T,vb))}}function Mm(d,v){Qn(v.started_at)!==null&&(d.startedAt=v.started_at,a.design?.id===d.designId&&(a.lastRun={id:d.id,started_at:v.started_at})),d.stopReason=rn(v.stop_reason)||null}async function wm(d){if(a.run!==d)return;a.run=null,a.finished=d,d.controller.abort(),w(Fl),w(co),ji(),ui();let v=mu(d,0);Ol=d;try{await kl()}catch{}finally{Ol=null}if(a.design?.id===d.designId&&x?.ended(),a.design?.id!==d.designId){await v;return}if(d.lostNotice){Ke(R,d.lostNotice),ui(),await v;return}let T=d.ended?gd({...d.ended,made:ft()>(d.newestBefore??0)},t.runEnded):[];T.length?Ke(R,T):d.state.error&&Ke(R,d.state.error==="error"?t.runEnded.error:String(d.state.error)),!d.state.error&&Ld(Co(d.state))?a.note=t.waitingForAnswer:md(d,ft())&&(a.note=t.noNewVersion),ui(),jl({id:d.id,startedAt:d.startedAt,stopReason:d.stopReason}).catch(()=>{}),await v}let Jl=0;function Am(d){return oi(d)&&Qt.test(d.id??"")&&Qn(d.started_at)!==null?{id:d.id,started_at:d.started_at}:null}function Kl(){Jl+=1,a.outcome=null,uo()}async function jl(d){let v=++Jl;a.outcome=null,uo();let T=a.design,D=d.startedAt??(a.lastRun?.id===d.id?a.lastRun.started_at:null);if(!T||!s||a.run||!Qt.test(T.thread_id??"")||Qn(D)===null)return;let Y=()=>v===Jl&&a.design===T&&!a.run&&!i.aborted,le=[],$=null,xe=null;try{le=go(await Ki(a.folder)??[]),$=le.length?le[le.length-1]:null,$!==null&&(xe=await Ki(`${a.folder}/v${$}`)??[])}catch{return}if(!Y()||_d({newestEntries:xe,startedAt:D})!=="none")return;let be={newest:$,stopReason:rn(d.stopReason)||null,files:[],strays:[],added:null,truncated:!1,failed:!1};try{let it=await Md(Ki,{skip:vd({folder:a.folder,newest:$,shown:a.selected,startedAt:D})});be.files=xd(it.entries,D),be.strays=yd(be.files,a.folder),be.truncated=it.truncated,!be.truncated&&!be.strays.length&&(be.added=bd(be.files,a.folder,le))}catch{be.failed=!0}Y()&&(a.outcome=be,uo(),a.narrow&&a.phone!=="preview"&&(pe.hidden=!1))}function uo(){let d=a.outcome;if(Vt.replaceChildren(),Vt.hidden=!d,!d)return;let v=t.lastRun;Vt.className=d.added?"notice outcome added":"notice outcome";let T=a.selected??d.newest;Vt.append(U("strong","",d.added?v.added(d.added):v.none(a.folder,T))),d.stopReason&&Vt.append(U("p","",v.stopped(d.stopReason)));for(let D of d.strays)Vt.append(U("p","",v.stray(D.folder,D.n)));if(d.failed){Vt.append(U("p","",v.unlisted));return}if(!d.files.length)Vt.append(U("p","",v.wroteNothing));else{d.added||Vt.append(U("p","",v.wrote));let D=U("ul");for(let Y of d.files.slice(0,Ro)){let le=Y.path.slice(pr.length+1),$=U("li"),xe=Nl(Y,{download:!0});if(xe){let be=U("a","",le);be.href=xe,be.download=Y.name,be.setAttribute("aria-label",t.download(le)),$.append(be)}else $.append(le);typeof Y.size=="number"&&$.append(" ",U("span","muted",g(Y.size))),D.append($)}d.files.length>Ro&&D.append(U("li","muted",v.more(d.files.length-Ro))),Vt.append(D)}d.truncated&&Vt.append(U("p","muted",v.partial))}async function mu(d,v){!await lr()||a.finished!==d||v+1>=Pb||(await new Promise(D=>_(D,Ib)),a.finished===d&&a.design?.id===d.designId&&await mu(d,v+1))}return ci(),function(){fu(),ro(),E.clear(),f?.abort(),a.library.job&&(a.library.job.cancelled=!0);for(let v of C)clearTimeout(v);C.clear();for(let v of so)URL.revokeObjectURL(v);so.clear();for(let v of a.attachments)URL.revokeObjectURL(v.url);a.attachments=[],cr&&cancelAnimationFrame(cr),yt.disconnect(),m?.dispose(),m=null;try{dn?.dispose()}catch{}dn=null,Ll.clear(),ee?.dispose(),ee=null,M.clear(),L.clear(),n.replaceChildren()}}export{WA as mountPage};
/*! Bundled license information:

three/build/three.core.js:
three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2026 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
