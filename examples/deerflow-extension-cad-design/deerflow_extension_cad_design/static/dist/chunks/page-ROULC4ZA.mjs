var kb=Object.freeze({triangles:1e6,vertices:1e6,primitives:2e4,nodes:2e4,jsonBytes:4194304,depth:64,edgeTriangles:6e5}),bu=15e3,sc=Object.freeze(["invalid-file","truncated","non-finite","external-buffer","unsupported-extension","unsupported-primitive","out-of-bounds","index-out-of-range","node-cycle","too-deep","too-many-triangles","too-many-vertices","too-many-parts","empty","timeout","worker-failed"]),Ii=class extends Error{constructor(e){super(e),this.name="ModelError",this.code=sc.includes(e)?e:"worker-failed"}};function Mu(n,e,t,{timeoutMs:i=bu,workerFactory:s=()=>new Worker(new URL("./model-worker.mjs",import.meta.url),{type:"module"})}={}){return t.aborted?Promise.reject(Su(t)):new Promise((r,o)=>{let l,h,c=!1,u=(a,m)=>{c||(c=!0,clearTimeout(h),t.removeEventListener("abort",g),l&&(l.onmessage=l.onerror=l.onmessageerror=null,l.terminate()),a?o(a):r(m))},g=()=>u(Su(t));try{l=s(),t.addEventListener("abort",g,{once:!0}),h=setTimeout(()=>u(new Ii("timeout")),i),l.onmessage=({data:m})=>{m&&Object.hasOwn(m,"result")?u(null,m.result):u(new Ii(sc.includes(m?.error)?m.error:"worker-failed"))},l.onerror=m=>{m.preventDefault?.(),u(new Ii("worker-failed"))},l.onmessageerror=()=>u(new Ii("worker-failed"));let a=n.slice(0);l.postMessage({bytes:a,kind:e},[a])}catch{u(new Ii("worker-failed"))}})}function Su(n){return n.reason instanceof Error&&n.reason.name==="AbortError"?n.reason:new DOMException("Preview cancelled","AbortError")}var _o="/mnt/user-data/outputs/design",go=["#4C78A8","#F58518","#54A24B","#E45756","#72B7B2","#B279A2","#EECA3B","#9D755D","#FF9DA6","#BAB0AC"];var Im=/^v([1-9][0-9]{0,5})$/,Lm=/^[A-Za-z0-9_-]{1,40}$/,Dm=/^(?!\.\.?$)[^/\\\u0000-\u001f\u007f]{1,255}$/,Vn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),Qn=n=>typeof n=="number"&&Number.isFinite(n)?n:null,rc=n=>Array.isArray(n)&&n.length===3&&n.every(Number.isFinite)?n.slice():null,on=n=>typeof n=="string"?n.replace(/\s+/g," ").trim().slice(0,300):"",wu=(n,e=20)=>(Array.isArray(n)?n:[]).map(on).filter(Boolean).slice(0,e);function oc(n){return typeof n=="string"&&/^\/mnt\/user-data\/outputs(\/[A-Za-z0-9_.-]+)+$/.test(n)&&!n.split("/").some(e=>e==="."||e==="..")?n:_o}function xo(n){let e=new Set;for(let t of Array.isArray(n)?n:[]){if(t?.kind!=="directory"||typeof t.name!="string")continue;let i=Im.exec(t.name);i&&Number(i[1])<=1e5&&e.add(Number(i[1]))}return[...e].sort((t,i)=>t-i)}function ts(n){let e=new Map;for(let t of Array.isArray(n)?n:[])t?.kind==="file"&&Dm.test(t.name??"")&&e.set(t.name,t);return e}var ac=(n,e)=>(Array.isArray(n)?n:[]).some(t=>t?.kind==="directory"&&t.name===e),yo=n=>`${n.path}\0${n.size??""}\0${n.modified_at??""}`;function Au(n){try{let e=JSON.parse(new TextDecoder().decode(n));return Vn(e)?e:null}catch{return null}}function Eu(n,e){let t=[],i=s=>e.has(`${s}.stl`)?`${s}.stl`:null;if(Vn(n?.bodies)){for(let[s,r]of Object.entries(n.bodies)){if(t.length===64)break;if(!Lm.test(s)||!Vn(r))continue;let o=on(r.error);t.push({name:s,color:go[t.length%go.length],file:o?null:i(s),error:o||null,size:rc(r.size_mm),volume:Qn(r.volume_mm3),mass:Qn(r.solid_mass_g_pla),triangles:Qn(r.triangles),watertight:r.watertight===!0,shells:Qn(r.shells)})}return t}for(let s of[...e.keys()].sort()){if(t.length===64)break;let r=/^([A-Za-z0-9_-]{1,40})\.stl$/.exec(s);r&&t.push({name:r[1],color:go[t.length%go.length],file:s,error:null,size:null,volume:null,mass:null,triangles:null,watertight:null,shells:null})}return t}var Tu=n=>Array.isArray(n)&&n.length===2?n.map(on).join(" / "):"?";function lc(n){if(!Vn(n))return null;let e=Vn(n.assembled)?(Array.isArray(n.assembled.clashes)?n.assembled.clashes:[]).filter(Vn).slice(0,20).map(t=>({pair:Tu(t.pair),volume:Qn(t.overlap_mm3),where:on(t.where)})):[];return{seconds:Qn(n.seconds),warnings:wu(n.warnings),echo:Array.isArray(n.echo)?n.echo.length:0,clashes:e}}function Ru(n){if(!Vn(n))return null;let e=[],t=0;for(let i of Array.isArray(n.results)?n.results:[])if(Vn(i)){for(let s of Array.isArray(i.clashes)?i.clashes:[])if(Vn(s)){if(e.length===20){t+=1;continue}e.push({pose:on(i.pose),state:on(i.state),pair:Tu(s.pair),volume:Qn(s.overlap_mm3),where:on(s.where)})}}return{states:Qn(n.states),clashes:Qn(n.clashes),clearance:Qn(n.clearance_mm),findings:e,more:t}}function Cu(n){if(!Vn(n))return null;let e=Array.isArray(n.problems)?n.problems:[],t=Vn(n.slicer)?n.slicer:{};return{layout:rc(n.layout_mm),bed:rc(n.bed_mm),problems:wu(e),more:Math.max(0,e.length-20),slicer:{error:on(t.error)||null,skipped:on(t.skipped)||null,filament:on(t.filament_g)||null,time:on(t.time)||null,settings:on(t.settings)||null}}}function Pu(n){return[...n.keys()].filter(e=>/\.png$/i.test(e)).sort((e,t)=>{let i=s=>s.startsWith("shaded")?0:1;return i(e)-i(t)||e.localeCompare(t)})}var Nm=3,Um=8*1024*1024,Om=/^shaded[^/]*\.png$/i,Fm=(n,e=Nm)=>Array.isArray(n)&&e>0?n.slice(-e).reverse():[];function Bm(n){let e=[...n.keys()].filter(i=>i!=="shaded.png"&&Om.test(i)).sort();return(n.has("shaded.png")?["shaded.png",...e]:e).find(i=>{let s=n.get(i)?.size;return!(typeof s=="number"&&s>Um)})??null}async function Iu(n,e=_o){for(let t of Fm(xo(await n(e)))){let i=ts(await n(`${e}/v${t}/views`)),s=Bm(i);if(s)return{n:t,entry:i.get(s)}}return null}var cc=(n,e)=>`${n}${n.includes("?")?"&":"?"}t=${encodeURIComponent(e?.modified_at??"")}`;var Du=["image/png","image/jpeg","image/webp","image/gif"],km={"image/png":".png","image/jpeg":".jpg","image/webp":".webp","image/gif":".gif"},zm=/\.(png|jpe?g|webp|gif|heic|heif|avif|bmp|tiff?)$/i;function Vm(n,e,t=2048){let i=Math.min(1,t/Math.max(n,e,1));return{width:Math.max(1,Math.round(n*i)),height:Math.max(1,Math.round(e*i))}}function Gm(n,e,t){return!Du.includes(n.type)||n.size>4194304||Math.max(e,t)>2048}function Lu(n,e){let t=km[e]??".jpg";return`${String(n??"").split(/[/\\]/).pop().replace(/[\u0000-\u001f\u007f]/g,"").replace(/\s+/g," ").replace(zm,"").replace(/^[\s.]+|[\s.]+$/g,"").slice(0,100)||"image"}${t}`}function Nu(n,e){let t=o=>`${o.name}\0${o.size}\0${o.lastModified}`,i=new Set(n.map(t)),s=[],r=0;for(let o of e){if(!String(o?.type??"").startsWith("image/")||i.has(t(o))||n.length+s.length>=4){r++;continue}i.add(t(o)),s.push(o)}return{files:s,refused:r}}async function Uu(n,e){let t=null;try{t=await e.decode(n)}catch{t=null}let i=()=>new File([n],Lu(n.name,n.type),{type:n.type,lastModified:n.lastModified});if(!t){if(Du.includes(n.type)&&n.size<=4194304)return i();throw new Error("unreadable image")}try{if(!Gm(n,t.width,t.height))return i();let{width:s,height:r}=Vm(t.width,t.height),o=await e.encode(t,s,r);return new File([o],Lu(n.name,"image/jpeg"),{type:"image/jpeg",lastModified:n.lastModified})}finally{t.close?.()}}var Bu="/solidcraft/",Hm="allow-scripts allow-downloads",dr="model.json";var Ou="deerflow-solidcraft";var Wm=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);async function Xm(n,e){let t;try{t=await n(`${Bu}build.json`,{signal:e,credentials:"omit",cache:"no-store"})}catch{return"absent"}if(t.status>=500)return"absent";if(!t.ok)return"stale";try{let{version:i}=await t.json();return typeof i=="string"?"served":"stale"}catch{return"stale"}}function Fu(n){if(typeof n!="string"||n.length>33554432)return null;try{let e=JSON.parse(n);return/^solidcraft\/\d+$/.test(e?.format)?{text:n,name:typeof e.name=="string"&&e.name?e.name:"design"}:null}catch{return null}}var ku=n=>n===null?"edited.json":`edited-v${n}.json`;function hc(n){if(!Wm(n)||typeof n.document_id!="string"||!Number.isFinite(n.revision))throw new Error("the editor sent no revision");return`${n.document_id}:${n.revision}`}function $m(n,e=window){let t=new Map,i=0,s=({source:r,data:o})=>{if(r!==n.contentWindow||o?.type!==Ou)return;let l=t.get(o.id);l&&(t.delete(o.id),e.clearTimeout(l.timer),"error"in o?l.reject(new Error(String(o.error).slice(0,300))):l.resolve(o.result))};return e.addEventListener("message",s),{request(r,o={},l=6e4){return new Promise((h,c)=>{let u=++i,g=()=>{if(e.document?.hidden){a.timer=e.setTimeout(g,l);return}t.delete(u),c(new Error("the editor did not answer"))},a={resolve:h,reject:c,timer:e.setTimeout(g,l)};t.set(u,a),n.contentWindow.postMessage({type:Ou,id:u,method:r,params:o},"*")})},dispose(){e.removeEventListener("message",s);for(let{reject:r,timer:o}of t.values())e.clearTimeout(o),r(new Error("closed"));t.clear()}}}function qm({ask:n,read:e,onChange:t=()=>{}}){let i=null,s=null,r=null,o=null,l=null,h=null,c=null,u=()=>s!==null&&r!==s,g=async()=>{r=hc(await n("document.revision"))},a=()=>s!==null&&o!==null&&o!==i&&o!==h?.version&&(l?o>l.over:!u());async function m(f){let p=Fu(await e(f));if(!p)throw new Error(`no readable ${dr}`);if(l?.text===p.text){i=f,l=null;return}await g(),f===o&&(l=null,!u()&&(await n("document.import",p),await g(),s=r,i=f))}async function x(){for(;a();){let f=o;try{await m(f),h=null}catch(p){h={version:f,reason:String(p?.message??p)}}}}function S(){return c||(c=x().finally(()=>{c=null,t()}),t()),c}return{get state(){return{ready:s!==null,opening:c!==null&&a()?o:null,from:i,shown:o,edited:u(),sent:l!==null,behind:u()&&!l&&i!==o,failed:h?.version===o?h:null}},async start(){r=hc(await n("document.revision",{},61e4)),s=r,await S()},async show(f){f!==o&&(o=f,h=null,c&&await c,await S())},async open({drop:f=!1}={}){for(;c;)await c;h=null;try{f&&(await g(),s=r,i=null)}catch(p){h={version:o,reason:String(p?.message??p)},t();return}await S()},async poll(){if(s===null||c)return;let f=r;await g(),r!==f&&t()},async take({behind:f=!1}={}){if(s===null)return null;for(;c;)await c;let p=await n("document.export");if(r=hc(p),!u()||i!==o&&!f)return null;let M=Fu(p.text);if(!M)throw new Error("the editor sent no design");return{text:M.text,from:i,mark:r,revision:p.revision}},async keep(f,p){s=f.mark,l={text:f.text,over:p},t(),await n("document.saved",{revision:f.revision}).catch(()=>{})},async ended(){for(;c;)await c;l&&(l=null,s="",t())}}}var Gn=(n,e,t)=>{let i=document.createElement(n);return e&&(i.className=e),t!==void 0&&(i.textContent=t),i},Ss=(n,e,t)=>{let i=Gn("button",t,n);return i.type="button",i.addEventListener("click",e),i};function zu(n,{text:e,read:t,onSave:i,onChange:s,full:r=!0,onFull:o=()=>{},signal:l,get:h=(...c)=>fetch(...c)}){let c=e.editor,u="idle",g="",a=null,m=null,x=null,S=!1,f=0,p=r,M=Gn("div","toolbar"),I=Gn("span","status");I.setAttribute("role","status");let E=Ss(e.retry,()=>{u==="ready"?m.open():K()}),C=Ss("",()=>{window.confirm(c.confirmDrop(m.state.from))&&m.open({drop:!0})}),R=Ss(c.save,()=>{p=!1,B(),i()},"primary");R.title=c.saveHelp;let _=Ss("",()=>{r=p=!p,o(r),B()});M.append(I,Gn("span","grow"),E,C,R,_);let w=Gn("div","editor");n.replaceChildren(M,w);let $=()=>p&&w.firstChild?.tagName==="IFRAME",O=()=>({...m?.state??{ready:!1,edited:!1},full:$()});function B(){if(l.aborted)return;let P=O(),q=u==="ready";I.textContent=u==="loading"?c.starting:u==="stopped"?c.stopped(g):q?P.failed?c.notOpened(P.failed.version,P.failed.reason):P.opening!==null?c.opening(P.opening):P.behind?c.behind(P.from,P.shown):P.sent?c.sent:P.edited?c.edited(P.from):c.clean(P.from):"",I.classList.toggle("error",u==="stopped"||!!P.failed),E.hidden=!(u==="stopped"||q&&P.failed),C.hidden=!(q&&P.behind&&P.shown!==null),C.hidden||(C.textContent=c.drop(P.shown)),n.classList.toggle("full",P.full),_.hidden=w.firstChild?.tagName!=="IFRAME",_.className=P.full?"leave":"",_.textContent=P.full?c.leaveFull:c.full,_.title=_.textContent,R.hidden=!q,R.disabled=S||!P.edited||P.opening!==null,s()}function Z(...P){let q=Gn("div","pad note");q.append(...P),w.replaceChildren(q)}async function K(){if(u==="loading"||u==="ready")return;u="loading",B();let P=await Xm(h,l);if(l.aborted)return;if(P!=="served"){u="missing";let{title:F,help:ie,command:H}=c.notServed[P];Z(Gn("strong","",F),Gn("p","",ie),Gn("pre","",H),Ss(e.retry,()=>K())),B();return}a?.dispose();let q=Gn("iframe");q.title=c.title,q.setAttribute("sandbox",Hm),q.referrerPolicy="no-referrer",q.src=`${Bu}?embed=editor`;let te=new Promise(F=>q.addEventListener("load",F,{once:!0}));if(w.replaceChildren(q),B(),await te,!l.aborted){a=$m(q),m=qm({ask:a.request,read:t,onChange:B}),m.show(x);try{await m.start()}catch(F){u="stopped",g=String(F?.message??F),B();return}l.aborted||(u="ready",f||=setInterval(()=>{document.hidden||m.poll().catch(()=>{})},1500),B())}}return l.addEventListener("abort",()=>{clearInterval(f),a?.dispose(),n.classList.remove("full"),n.replaceChildren()},{once:!0}),B(),{get state(){return O()},show(P){if(p=r,u!=="idle"){B();return}P?Z(Gn("p","",c.size),Ss(c.load,()=>K())):K()},version(P){x=P,m?.show(P)},setRunning(P){S=P,B()},take:async P=>u==="ready"?m.take(P):null,keep:(P,q)=>m.keep(P,q),ended:async()=>m?.ended()}}var Ym=["model_name","mode","reasoning_effort","subagent_model_name"],Zm=/^[A-Za-z0-9._-]{1,64}$/;function Vu(n){let e=String(n),t=`d.${e}`;if(e.length<=62&&Zm.test(t))return t;let i=2166136261,s=2654435769;for(let o=0;o<e.length;o++)i=Math.imul(i^e.charCodeAt(o),16777619)>>>0,s=Math.imul(s^e.charCodeAt(e.length-1-o),16777619)>>>0;let r=o=>o.toString(16).padStart(8,"0");return`h.${r(i)}${r(s)}`}function vo(n){if(n===null||typeof n!="object"||Array.isArray(n))return null;let e={};for(let t of Ym){let i=n[t];typeof i=="string"&&i&&(e[t]=i)}return n.subagent_enabled!==!0&&delete e.subagent_model_name,Object.keys(e).length?e:null}function Gu(n){return n!==null&&typeof n=="object"&&!Array.isArray(n)?n:void 0}function Hu(n){return n===null||typeof n!="object"?!1:n.mode==="flash"||n.thinking_enabled===!1}var Jm=17.5;function bo(n){let e=(r,o)=>Number.isInteger(r)&&r>0?r:o,t=e(n?.max_steps,1e5),i=Math.min(e(n?.min_steps,20),t),s=Math.min(Math.max(e(n?.default_steps,1e3),i),t);return{min:i,max:t,default:s}}function So(n,e){let t=String(n??"").trim();if(!/^\d{1,6}$/.test(t))return null;let i=Number(t);return i>=e.min&&i<=e.max?i:null}function uc(n){return Math.max(1,Math.floor(n/Jm))}var pr=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),ei=n=>Number.isSafeInteger(n)&&n>0;function fr(n){return ei(n?.seq)?`s${n.seq}`:`i${n?.id??""}`}function Wu(n){return pr(n)&&n.role==="tool"&&n.tool_name==="ask_clarification"}function Mo(){return{rows:[],hasMore:!1,before:null,source:null}}function Xu(n){let e=n?.has_more===!0&&ei(n.next_before_seq);return{messages:Array.isArray(n?.messages)?n.messages.filter(t=>pr(t)&&(t.role==="user"||t.role==="assistant"||t.role==="tool")):[],has_more:e,next_before_seq:e?n.next_before_seq:null,source:n?.source==="feed"?"feed":"checkpoint"}}function dc(n){let e=null;for(let t of n)ei(t?.seq)&&(e=t.seq);return e}function $u(n,e){let t=Array.isArray(n)?n.filter(pr):[],i=Array.isArray(e)?e.filter(pr):[],s=new Set(t.map(fr)),r=t.length?fr(t[0]):null,o=i.filter(f=>ei(f.seq)),l=i.filter(f=>!ei(f.seq)),h=new Map;for(let f of t)ei(f.seq)&&h.set(f.seq,f);for(let f of o)h.set(f.seq,f);let c=[...h.keys()].sort((f,p)=>f-p).map(f=>h.get(f)),u=new Set(c.map(f=>f.id).filter(Boolean)),g=t.filter(f=>!ei(f.seq));if(!c.length&&!g.length)g=l.map((f,p)=>typeof f.id=="string"&&f.id?f:{...f,id:`checkpoint-${p}`});else if(!c.length){let f=new Set(g.map(p=>p.id));for(let p of l)typeof p.id!="string"||!p.id||f.has(p.id)||(f.add(p.id),g.push(p))}g=g.filter(f=>!f.id||!u.has(f.id));let a=[...g,...c],m=0,x=0,S=!1;for(let f of a){let p=fr(f);p===r&&(S=!0),!s.has(p)&&(m+=1,r!==null&&!S&&(x+=1))}return{rows:a,added:m,prepended:x}}function qu(n,e,t){return n?.has_more!==!0||!ei(n.next_before_seq)?!1:e===null?t===0:n.next_before_seq>e+1}function fc(n,e,t,i){let s=new Set,r=new Set,o=0,l=!1;for(let c of Array.isArray(i)?i:[]){if(!pr(c))continue;typeof c.id=="string"&&c.id&&s.add(c.id);let u=!!n?.id&&c.run_id===n.id;if(c.role==="user"&&(ei(c.seq)||(o+=1),u&&(l=!0)),u)for(let g of Array.isArray(c.tool_calls)?c.tool_calls:[])typeof g?.id=="string"&&g.id&&r.add(g.id)}let h=l||Number.isInteger(n?.usersBefore)&&o>n.usersBefore;return{prompt:n?.prompt&&!h?n.prompt:null,assistant:(e??[]).filter(c=>!s.has(c.id)),calls:(t??[]).filter(c=>!s.has(c.message)&&!(c.id&&r.has(c.id)))}}function Yu(n,e,t,i,s){let r=fc(n,t,i,s);if(!r.prompt&&!r.assistant.length&&!r.calls.length)return!1;if(r.prompt)return!0;let o=Array.isArray(e)?e:[],l=o[o.length-1];return!(typeof l=="string"&&l&&(Array.isArray(s)?s:[]).some(h=>h?.id===l))}var Zu=n=>(Array.isArray(n)?n:[]).filter(e=>e?.role==="user"&&!ei(e.seq)).length;var Eo="cad-design.trace/1",As={markdown:{ext:"md",type:"text/markdown;charset=utf-8"},openai:{ext:"openai.jsonl",type:"application/x-ndjson;charset=utf-8"},sharegpt:{ext:"sharegpt.jsonl",type:"application/x-ndjson;charset=utf-8"}},Xt=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),zt=n=>Array.isArray(n)?n:[],lt=n=>typeof n=="string"?n:"",ws=(...n)=>n.filter(Boolean).join(`

`);function wn(n){return typeof n=="string"?n:zt(n).map(e=>typeof e=="string"?e:e?.type==="text"?lt(e.text):e?.type==="image_url"?"[image]":"").join(`
`)}function ed(n){let e=wn(n);if(e.startsWith("{"))try{let t=JSON.parse(e);if(Xt(t)&&Xt(t.deerflow_tool_meta)&&typeof t.content=="string")return{text:t.content,status:lt(t.deerflow_tool_meta.status)||null}}catch{}return{text:e,status:null}}function Li(n,e=""){let t=String(n??""),i=0;for(let o of t.matchAll(/`+/g))i=Math.max(i,o[0].length);let s="`".repeat(Math.max(3,i+1)),r=t===""||t.endsWith(`
`)?"":`
`;return`${s}${e}
${t}${r}${s}
`}function Km(n,e="design"){return String(n??"").normalize("NFKD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,60).replace(/-+$/,"")||e}function td(n,e,t=new Date){let{ext:i}=As[n]??As.markdown;return e.length===1?`${Km(e[0]?.title)}-log.${i}`:`cad-design-logs-${Number.isNaN(t.getTime())?"export":t.toISOString().slice(0,10)}.${i}`}var To=n=>zt(n?.segments).filter(e=>Xt(e)&&Array.isArray(e.messages)),mc=n=>n.messages.filter(Xt),pi=n=>Number.isInteger(n.trainable_from)&&n.trainable_from>=0?n.trainable_from:0,gc=(n,e)=>Array.isArray(e?.tools)?e.tools:zt(n?.tools),_c=n=>Number.isInteger(n.context_from)&&n.context_from>=0&&n.context_from<=pi(n)?n.context_from:pi(n),nd=n=>new Set(zt(n.durable_context).filter(Number.isInteger)),id=n=>Xt(n?.ending)?zt(n.ending.messages).filter(Xt):[],jm=/^v([1-9][0-9]{0,5}): (\d+)\/(\d+) bodies rendered/gm;function Qm(n){let e=new Set,t=To(n).flatMap((i,s)=>mc(i).slice(s?_c(i):pi(i)));for(let i of[...t,...id(n)])if(i.role==="tool")for(let s of ed(i.content).text.matchAll(jm))Number(s[2])>0&&e.add(Number(s[1]));return{versions:[...e].sort((i,s)=>i-s)}}var eg=new Set(["length","max_tokens"]);function tg(n){let e=zt(n?.calls).filter(t=>Xt(t)&&t.ok===!0);return lt(e[e.length-1]?.finish_reason)}function Ro(n){let e=Xt(n?.run)?n.run:{},t=Xt(e.requested)?e.requested:{},i=Xt(e.tokens)?e.tokens:{},s=r=>typeof r=="number"&&Number.isFinite(r)?r:0;return{run_id:lt(e.run_id),started_at:lt(e.started_at)||null,ended_at:lt(e.ended_at)||null,status:lt(e.status)||null,stop_reason:lt(e.stop_reason)||null,cut_off:eg.has(tg(n)),error:lt(n?.ending?.error)||null,requested:{model_name:lt(t.model_name)||null,mode:lt(t.mode)||null,reasoning_effort:lt(t.reasoning_effort)||null},effective_model:lt(e.effective_model)||null,provider_models:zt(e.provider_models).filter(r=>typeof r=="string"),variant:lt(e.variant)||null,variant_reason:lt(e.variant_reason)||null,family:lt(e.family)||null,family_key:lt(e.family_key)||null,small_window:typeof e.small_window=="boolean"?e.small_window:null,calls:s(e.calls),attempts:s(e.attempts),tool_calls:s(e.tool_calls),tokens:{input:s(i.input),output:s(i.output)},model_seconds:s(e.model_seconds),tool_seconds:s(e.tool_seconds),truncated:e.truncated===!0,versions:Qm(n).versions}}function sd(n,e,t,i){let s=Ro(n),r=Xt(n?.design)?n.design:{};return JSON.stringify({schema:Eo,design_id:lt(r.id),design_title:lt(r.title),run_id:s.run_id,segment:e,segments:t,...i===void 0?{}:{trainable_from:i},requested:s.requested,effective_model:s.effective_model,provider_models:s.provider_models,variant:s.variant,variant_reason:s.variant_reason,family:s.family,family_key:s.family_key,small_window:s.small_window,status:s.status,stop_reason:s.stop_reason,finished:pd(s),started_at:s.started_at,ended_at:s.ended_at,versions:s.versions,truncated:s.truncated})}function ng(n,e){let{reasoning_content:t,weight:i,...s}=n;return{...s,...e?{reasoning_content:lt(t)}:{},weight:i===0?0:1}}function rd(n,{reasoning:e=!0}={}){let t=To(n);return t.map((i,s)=>{let r=lt(i.system),o=r?[{role:"system",content:r}]:[];for(let l of mc(i))o.push(l.role==="assistant"?ng(l,e):l);return{messages:o,tools:JSON.stringify(gc(n,i)),metadata:sd(n,s,t.length,pi(i)+(r?1:0))}})}function xc(n){let e=Xt(n?.function)?n.function:{},t=e.arguments;if(typeof t=="string")try{t=JSON.parse(t)}catch{}return{name:lt(e.name),arguments:t??{}}}var wo=n=>n.from==="human"||n.from==="observation"?"user":"model";function ns(n,e){let t=n[n.length-1];if(!t){e.from==="human"&&n.push(e);return}if(wo(e)!==wo(t)){n.push(e);return}if(wo(e)==="user"){if(e.from==="observation"&&t.from==="human")return;t.value=ws(t.value,e.value);return}if(n.pop(),t.from==="gpt"){ns(n,{...e,text:ws(t.text,e.text),reasoning:ws(t.reasoning,e.reasoning)});return}(t.text||t.reasoning)&&ns(n,{from:"gpt",text:t.text,reasoning:t.reasoning}),ns(n,e)}var Ju=n=>{let e=ws(...n);return e?`<think>
${e}
</think>

`:""},ig="Earlier in this conversation:",sg="Since then:";function Ku(n){let e=[];for(let t of n)if(t.role==="user")e.push(`User: ${wn(t.content)}`);else if(t.role==="tool")e.push(`Tool result${t.name?` (${lt(t.name)})`:""}: ${wn(t.content)}`);else if(t.role==="assistant"){let i=wn(t.content);i&&e.push(`Assistant: ${i}`);for(let s of zt(t.tool_calls).filter(Xt)){let{name:r,arguments:o}=xc(s);e.push(`Assistant called ${r}: ${typeof o=="string"?o:JSON.stringify(o)}`)}}return e.join(`

`)}function rg(n,e){let t=[];return e.forEach((i,s)=>{let r=t[t.length-1],o=nd(i),l=g=>i.messages.filter((a,m)=>m>=g&&Xt(a)&&!o.has(m)),h=[...o].sort((g,a)=>g-a).map(g=>i.messages[g]).filter(Xt).map(g=>wn(g.content));if(r&&i.continues===!0){r.messages.push(...l(_c(i))),r.system=lt(i.system),r.durable=h;return}let c=l(0),u=[...o].filter(g=>g<pi(i)).length;t.push({index:s,messages:c,from:Math.min(pi(i)-u,c.length),system:lt(i.system),durable:h,tools:gc(n,i)})}),t}function od(n,{reasoning:e=!0}={}){let t=To(n),i=lt(n?.run?.run_id),s=lt(n?.design?.id),r=[];for(let o of rg(n,t)){let{index:l,messages:h,from:c}=o,u=-1;for(let M=c-1;M>=0;M--)if(h[M].role==="user"){u=M;break}let g=u<0?[]:h.slice(u+1,c),a=g.some(M=>M.role==="assistant"),m=[o.system,...o.durable];for(let M of h)M.role==="system"&&m.push(wn(M.content));let x=Ku(h.slice(0,Math.max(u,0)).filter(M=>M.role!=="system"));x&&m.push(`${ig}

${x}`);let S=[],f=h.slice(Math.max(u,0));a&&(ns(S,{from:"human",value:ws(wn(h[u].content),`${sg}

${Ku(g.filter(M=>M.role!=="system"))}`)}),f=h.slice(c));let p=new Set;for(f.forEach((M,I)=>{let E=a||Math.max(u,0)+I>=c;if(M.role!=="system"){if(M.role==="assistant"&&E&&M.weight===0){p=new Set;return}if(M.role==="user")ns(S,{from:"human",value:wn(M.content)});else if(M.role==="tool"){if(!p.has(lt(M.tool_call_id)))return;ns(S,{from:"observation",value:wn(M.content)})}else if(M.role==="assistant"){let C=zt(M.tool_calls).filter(Xt);p=new Set(C.map(_=>lt(_.id)));let R=C.map(xc);ns(S,{from:R.length?"function_call":"gpt",text:wn(M.content),reasoning:e?lt(M.reasoning_content):"",calls:R})}}});S.length&&wo(S[S.length-1])==="user";)S.pop();S.length<2||r.push({id:`${s}/${i}/${l}`,conversations:S.map(M=>M.from==="gpt"?{from:"gpt",value:Ju([M.reasoning])+M.text}:M.from==="function_call"?{from:"function_call",value:Ju([M.reasoning,M.text])+JSON.stringify(M.calls.length===1?M.calls[0]:M.calls)}:{from:M.from,value:M.value}),system:ws(...m),tools:JSON.stringify(o.tools),metadata:sd(n,l,t.length)})}return r}var Ao=n=>String(n??"").replace(/\\/g,"\\\\").replace(/\|/g,"\\|").replace(/\s+/g," ").trim(),ad=n=>String(n??"").replace(/\s+/g," ").trim(),pc=n=>`\`${String(n??"").replace(/`/g,"")}\``,Ms=(n,e,t)=>`${n} ${n===1?e:t}`,ld=n=>`| | |
|---|---|
${n.map(([e,t])=>`| ${Ao(e)} | ${Ao(t)} |`).join(`
`)}

`;function cd({designs:n,runs:e,exportedAt:t}){return`# CAD design logs

Exported ${t} \xB7 ${Ms(n,"design","designs")} \xB7 ${Ms(e,"run","runs")} \xB7 detailed logs (${Eo}).

`}var ju=(n,e)=>[...new Set(n.map(t=>t[e]).filter(Boolean))].join(", ");function hd(n,e){let t=[...new Set(e.flatMap(r=>r.provider_models))],i=e.flatMap(r=>r.versions),s=e.reduce((r,o)=>({input:r.input+o.tokens.input,output:r.output+o.tokens.output}),{input:0,output:0});return`## ${ad(n?.title)||"Untitled design"}

${ld([["Design",n?.id??""],["Runs",e.length],["Answered by",t.join(", ")||"unknown"],["Variant",ju(e,"variant")||"not recorded"],["Family",ju(e,"family")||"none"],["Tokens",`${s.input} in \xB7 ${s.output} out`],["Versions",i.length?i.map(r=>`v${r}`).join(", "):"none"]])}`}function Qu(n,e,t){if(n.role==="user")return`**User**

${Li(wn(n.content),"text")}
`;if(n.role==="system")return`**System note**

${Li(wn(n.content),"text")}
`;if(n.role==="tool"){let{text:o,status:l}=ed(n.content),h=l&&l!=="success"?` (${Ao(l)})`:"";return`**Tool result** ${pc(n.name||"tool")}${h}

${Li(o,"text")}
`}if(n.role!=="assistant")return"";let i="**Assistant**";n.weight===0&&(i+=t?" (earlier context)":" (not a training target)"),i+=`

`;let s=lt(n.reasoning_content);e&&s&&(i+=`<details><summary>Reasoning</summary>

${Li(s,"text")}
</details>

`);let r=wn(n.content);r&&(i+=`${Li(r,"markdown")}
`);for(let o of zt(n.tool_calls).filter(Xt)){let{name:l,arguments:h}=xc(o),c=typeof h=="string"?h:JSON.stringify(h,null,2);i+=`**Tool call** ${pc(l)} ${pc(o.id??"")}

${Li(c,"json")}
`}return i}function og(n,e){if(e.length<=n.length)return null;let t=0;for(;t<n.length&&n[t]===e[t];)t+=1;let i=n.length-t;if(e.slice(e.length-i)===n.slice(t))return e.slice(t,e.length-i).trim();let s=n.split(`

`),r=[],o=0;for(let l of e.split(`

`))o<s.length&&l===s[o]?o+=1:r.push(l);return o===s.length?r.join(`

`).trim():null}function ud(n,{reasoning:e=!0,index:t=1}={}){let i=Ro(n),s=To(n),r=gc(n,s[0]).map(u=>lt(u?.function?.name)||lt(u?.name)).filter(Boolean),o=[i.requested.model_name??"default model",i.requested.mode,i.requested.reasoning_effort&&`effort ${i.requested.reasoning_effort}`].filter(Boolean).join(" \xB7 "),l=`### Run ${t}${i.started_at?` \xB7 ${ad(i.started_at)}`:""}

${ld([["Run",i.run_id],["Asked for",o],["Configured model",i.effective_model??"unknown"],["Answered by",i.provider_models.join(", ")||"unknown"],["Variant",i.variant?`${i.variant}${i.variant_reason?` (${i.variant_reason})`:""}`:"not recorded"],["Family",`${i.family??"none"}${i.family_key?` (${i.family_key})`:""}`],["Status",`${i.status??"unknown"}${i.stop_reason?` (stopped by the host: ${i.stop_reason})`:""}${i.cut_off?" (last answer cut off at the output limit)":""}`],["Calls",`${Ms(i.calls,"model call","model calls")} (${Ms(i.attempts,"attempt","attempts")}) \xB7 ${Ms(i.tool_calls,"tool call","tool calls")}`],["Tokens",`${i.tokens.input} in \xB7 ${i.tokens.output} out`],["Time",`${i.model_seconds} s model \xB7 ${i.tool_seconds} s tools`],["Versions",i.versions.length?i.versions.map(u=>`v${u}`).join(", "):"none"],["Tools",r.join(", ")]])}`;i.truncated&&(l+=`> This run's log is incomplete: it reached the detailed log's size limit, or the log was switched off during the run.

`);let h=null;s.forEach((u,g)=>{let a=mc(u),m=nd(u),x=pi(u);if(g===0){for(let p=Math.min(x,a.length)-1;p>=0;p--)if(a[p].role==="user"&&!m.has(p)){x=p;break}}else x=_c(u),u.continues!==!0&&(l+=`> The context changed here (compaction or a new reminder); the model went on from ${Ms(pi(u),"earlier message","earlier messages")} of context.

`);let S=lt(u.system),f=h&&u.continues===!0&&S!==h?og(h,S):null;f!==null?l+=`<details><summary>System prompt, added</summary>

${Li(f,"text")}
</details>

`:S&&S!==h&&(l+=`<details><summary>System prompt</summary>

${Li(S,"text")}
</details>

`),h=S,a.slice(x).forEach((p,M)=>{m.has(x+M)||(l+=Qu(p,e,x+M<pi(u)))})});let c=id(n);if(c.length||i.error){let u=/^CancelledError\b/.test(i.error??"")?"was stopped":i.error?`failed (${Ao(i.error)})`:"did not answer";l+=`> The run's next model call ${u}${c.length?"; it had been sent these results:":"."}

`;for(let g of c)l+=Qu(g,e,!0)}return l}var ti=n=>Number.isInteger(n?.runs)&&n.runs>0;function yc(n,e){let t=zt(n).filter(ti),i=t.filter(s=>e.has(s.id));return{exportable:t.length,count:i.length,all:t.length>0&&i.length===t.length,some:i.length>0&&i.length<t.length,bytes:i.reduce((s,r)=>s+(Number.isFinite(r.bytes)?r.bytes:0),0)}}function dd(n){let e=new Set;for(let t of zt(n).filter(ti))for(let i of zt(t.provider_models))typeof i=="string"&&i&&e.add(i);return[...e].sort((t,i)=>t.localeCompare(i))}function fd(n){let e=t=>[...new Set(zt(n).filter(ti).flatMap(i=>zt(i[t])).filter(i=>typeof i=="string"&&i))].sort((i,s)=>i.localeCompare(s));return{variants:e("variants"),families:e("families")}}var Co=(n,e)=>!e||[...zt(n?.variants),...zt(n?.families),n?.variant,n?.family].includes(e),pd=n=>n.status==="success"&&!n.stop_reason&&!n.cut_off&&!n.truncated,vc=(n,e)=>{let t=zt(n);return t.length>0&&t.every(i=>i===e)},md=n=>zt(n?.calls).some(e=>Xt(e)&&e.complete===!1)?"capped":"unanswered";function gd(n,{model:e="",told:t="",finished:i=!1,versions:s=!1}={}){return!Co(n,t)||e&&!vc(n.provider_models,e)||i&&!pd(n)?!1:!s||n.versions.length>0}async function Po(n,e,t,i=()=>!1){let s=new Array(n.length),r=0,o=null,l=async()=>{for(;r<n.length&&!o&&!i();){let h=r++;try{s[h]=await t(n[h],h)}catch(c){o??={error:c}}}};if(await Promise.all(Array.from({length:Math.min(Math.max(1,e),n.length)},l)),o)throw o.error;return s}var _d=n=>`${JSON.stringify(n)}
`;var mr="/mnt/user-data/outputs",ag=4,lg=200,xd=4,Io=30,bc=/^v([1-9][0-9]{0,5})$/,cg=/^\/mnt\/user-data\/(outputs(?:\/[^/]+)*)\/v([1-9][0-9]{0,5})\/report\.json$/,hg=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);function ni(n){let e=typeof n=="string"?Date.parse(n):Number.NaN;return Number.isFinite(e)?e:null}function vd(n,e){return n?.kind!=="prompt"||n.stopped||n.state?.error?!1:(e??0)<=(n.newestBefore??0)}var yd=2e3,ug=/\s*Send a message to continue\.$/,dg=/^The run stopped at its step limit(?: \(recursion_limit=(\d{1,10})\))? before finishing\.\s*/;function bd({status:n,error:e=null,stopReason:t=null,made:i=!1},s){if(n==="interrupted")return[s.interrupted];if(n!=="error")return[];let r=t==="recursion_capped",o=r?s.capped:s.error,l=typeof e=="string"?e.trim():"";if(r){l=l.replace(ug,"");let c=dg.exec(l);c&&(c[1]&&(o=s.cappedAt(Number(c[1]))),l=l.slice(c[0].length))}let h=[o];return l&&h.push(l.length>yd?`${l.slice(0,yd)}...`:l),r&&h.push(i?s.kept:s.continue),h}function Sd({newestEntries:n=null,startedAt:e,running:t=!1}={}){if(t)return null;let i=ni(e);if(i===null)return null;let s=ts(n??[]),r=s.get("model.scad")??s.get("model.py")??s.get("model.json")??s.get("report.json");if(!r)return"none";let o=ni(r.modified_at);return o===null?null:o>=i?"made":"none"}function Md(n,e){let t=ni(e);return t===null?[]:(Array.isArray(n)?n:[]).filter(i=>i?.kind==="file"&&typeof i.path=="string"&&i.path.startsWith(`${mr}/`)&&(ni(i.modified_at)??-1/0)>=t).sort((i,s)=>i.path<s.path?-1:i.path>s.path?1:0)}function wd(n,e=_o){let t=new Map;for(let i of Array.isArray(n)?n:[]){let s=cg.exec(i?.path??"");if(!s||`/mnt/user-data/${s[1]}`===e)continue;let r=Number(s[2]);r>(t.get(s[1])??0)&&t.set(s[1],r)}return[...t].sort(([i],[s])=>i<s?-1:i>s?1:0).map(([i,s])=>({folder:i,n:s}))}function fg(n,e,{keep:t=null,since:i=null}={}){let s=ni(i);return r=>{if(r?.kind!=="directory"||typeof r.path!="string")return!1;let o=r.path.lastIndexOf("/");if(r.path.slice(0,o)!==n)return!1;let l=bc.exec(r.path.slice(o+1));if(!l)return!1;let h=Number(l[1]);if(h===e||h===t)return!1;let c=ni(r.modified_at);return s===null||c===null||c<s}}function pg(n){return n?.kind==="directory"&&typeof n.name=="string"&&n.name.startsWith(".")&&n.path===`${mr}/${n.name}`}function Ad({folder:n,newest:e,shown:t=null,startedAt:i}){let s=fg(n,e,{keep:t,since:i});return r=>pg(r)||s(r)}function Ed(n,e,t){let i=Array.isArray(n)?n:[];if(!i.length)return null;let s=new Set(Array.isArray(t)?t:[]),r=new Set;for(let o of i){let l=typeof o?.path=="string"?o.path:"";if(!l.startsWith(`${e}/`))return null;let[h,c,...u]=l.slice(e.length+1).split("/"),g=bc.exec(h);if(!g||!s.has(Number(g[1]))||c===void 0||u.length&&bc.test(c))return null;r.add(Number(g[1]))}return[...r].sort((o,l)=>o-l)}function mg(n){let e=/\((\d{3})\)/.exec(String(n?.message??""));return e?Number(e[1]):null}function Td(n){let e=mg(n);return e===409?"accountChanged":e===null||e===408||e===429||e>=500?"retry":e>=400?"gone":"retry"}async function Rd(n,{root:e=mr,skip:t=()=>!1,depth:i=ag,limit:s=lg}={}){let r=[],o=!1,l=[e];for(let h=0;h<i&&l.length&&!o;h++){let c=[];for(let u=0;u<l.length&&!o;u+=xd){let g=l.slice(u,u+xd),a=await Promise.all(g.map(m=>n(m)));g.forEach((m,x)=>{for(let S of Array.isArray(a[x])?a[x]:[]){if(o)return;if(!(!hg(S)||typeof S.name!="string"||S.name.includes("/")||S.path!==`${m}/${S.name}`||t(S))){if(r.length>=s){o=!0;return}r.push(S),S.kind==="directory"&&c.push(S.path)}}})}l=c}return{entries:r,truncated:o||l.length>0}}function Cd(n){return n?"rendering":"stopped"}function Pd(n,{selected:e=null,follow:t=!0}={}){if(!n.length)return null;let i=n[n.length-1];return t||e===null||!n.includes(e)?i:e}function Dd(){return{messages:new Map,calls:new Map,results:new Map,ended:!1,error:null}}var gg=["command","path","image_path","filepaths","description","question"],Id=200,Hn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);function _g(n){return typeof n=="string"?n:Array.isArray(n)?n.map(e=>typeof e=="string"?e:e?.type==="text"&&typeof e.text=="string"?e.text:"").join(""):""}function Sc(n){let e=n.type??n.role;return e==="AIMessageChunk"||e==="ai"||e==="AIMessage"?"assistant":e==="tool"||e==="ToolMessage"||e==="ToolMessageChunk"?"tool":e==="human"||e==="HumanMessage"||e==="user"?"user":null}function xg(n,e){let t=n.messages.get(e);return t||(t={id:e,text:""},n.messages.set(e,t)),t}function Nd(n,e,t){let i=`${e}:${t}`,s=n.calls.get(i);return s||(s={key:i,message:e,id:null,name:null,args:"",full:null},n.calls.set(i,s)),s}function Ud(n,e){typeof e.tool_call_id=="string"&&e.tool_call_id&&n.results.set(e.tool_call_id,{name:typeof e.name=="string"?e.name:null})}function yg(n,e){let t=Sc(e);if(t==="tool")return Ud(n,e);if(t!=="assistant")return;let i=typeof e.id=="string"?e.id:"_",s=xg(n,i);s.text+=_g(e.content);let r=Array.isArray(e.tool_call_chunks)?e.tool_call_chunks:[];for(let o of r){if(!Hn(o))continue;let l=Nd(n,i,Number.isInteger(o.index)?o.index:0);typeof o.id=="string"&&o.id&&(l.id=o.id),typeof o.name=="string"&&o.name&&(l.name=o.name),typeof o.args=="string"&&(l.args+=o.args)}}function Ld(n,e){let t=Sc(e);if(t==="tool")return Ud(n,e);if(t!=="assistant"||!Array.isArray(e.tool_calls))return;let i=typeof e.id=="string"?e.id:"_";e.tool_calls.forEach((s,r)=>{if(!Hn(s))return;let o=Nd(n,i,r);typeof s.id=="string"&&(o.id=s.id),typeof s.name=="string"&&(o.name=s.name),Hn(s.args)&&(o.full=s.args)})}function vg(n){let e=0;return n.forEach((t,i)=>{Hn(t)&&Sc(t)==="user"&&(e=i+1)}),n.slice(e)}function Od(n,{event:e,data:t}={}){if(e==="end")n.ended=!0;else if(e==="error")n.error=Hn(t)&&typeof t.message=="string"?t.message:typeof t=="string"?t:"error",n.ended=!0;else if(e==="messages")Array.isArray(t)&&Hn(t[0])&&yg(n,t[0]);else if(e==="messages/partial"||e==="messages/complete"){if(Array.isArray(t))for(let i of t)Hn(i)&&Ld(n,i)}else if(e==="values"&&Hn(t)&&Array.isArray(t.messages))for(let i of vg(t.messages))Hn(i)&&Ld(n,i);return n}function Mc(n){return[...n.messages.values()].filter(e=>e.text)}function bg(n){return typeof n=="string"?n.trim().split(/\r?\n/)[0].trim():Array.isArray(n)?n.filter(e=>typeof e=="string"&&e.trim()).slice(0,5).join(", "):""}function Sg(n){if(!Hn(n))return"";let e=[...gg,...Object.keys(n)];for(let t of e){let i=bg(n[t]);if(i)return i.length>Id?`${i.slice(0,Id)}...`:i}return""}function Mg(n){if(n.full)return n.full;try{let e=JSON.parse(n.args);return Hn(e)?e:null}catch{return null}}function Lo(n){let e=[];for(let t of n.calls.values())t.name&&e.push({message:t.message,id:t.id,name:t.name,summary:Sg(Mg(t)),done:!!t.id&&n.results.has(t.id)});return e}function Fd(n){return(Array.isArray(n)?n:[]).some(e=>e?.name==="ask_clarification"&&e.done===!0)}var Bd=`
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
`;var kd=["make sandbox-enable MODE=container"],wg={loop_capped:"The host stopped it: it kept repeating the same tool calls.",token_capped:"The host stopped it: it used up its token budget.",recursion_capped:"The host stopped it: it reached its step limit.",model_length_capped:"The host stopped it: the model's answer reached the model's output length limit.",spend_capped:"The host stopped it: it reached a spending cap.",safety_capped:"The host stopped it: the model's provider ended the answer for safety reasons.",deviation_stopped:"The host stopped it: the work drifted away from what was asked.",subagent_limit_capped:"The host stopped it: it started more subagents than allowed.",orphan_recovered:"The Gateway restarted during the run, which ended it."},Ag="The host stopped it before it finished.",zd={loop_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u4E00\u76F4\u91CD\u590D\u540C\u6837\u7684\u5DE5\u5177\u8C03\u7528\u3002",token_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u7528\u5B8C\u4E86 token \u9884\u7B97\u3002",recursion_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\u3002",model_length_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u6A21\u578B\u7684\u56DE\u7B54\u8FBE\u5230\u4E86\u6A21\u578B\u7684\u8F93\u51FA\u957F\u5EA6\u4E0A\u9650\u3002",spend_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u8FBE\u5230\u4E86\u82B1\u8D39\u4E0A\u9650\u3002",safety_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u6A21\u578B\u63D0\u4F9B\u65B9\u51FA\u4E8E\u5B89\u5168\u539F\u56E0\u7EC8\u6B62\u4E86\u56DE\u7B54\u3002",deviation_stopped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5DE5\u4F5C\u504F\u79BB\u4E86\u8BF7\u6C42\u3002",subagent_limit_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u542F\u52A8\u7684\u5B50\u4EE3\u7406\u8D85\u8FC7\u4E86\u4E0A\u9650\u3002",orphan_recovered:"\u8FD0\u884C\u671F\u95F4 Gateway \u91CD\u542F\uFF0C\u8FD0\u884C\u56E0\u6B64\u7ED3\u675F\u3002"},Eg="\u4E3B\u673A\u5728\u5B83\u5B8C\u6210\u4E4B\u524D\u505C\u6B62\u4E86\u5B83\u3002";function Vd(n,e){return typeof e=="string"&&Object.hasOwn(n,e)?n[e]:n===zd?Eg:Ag}var Do=n=>n===1?"1 matching run has":`${n} matching runs have`,wc={designs:"Designs",newDesign:"New design",pickLanguage:"Write the new design in",languages:{openscad:"OpenSCAD",cadquery:"CadQuery",solidcraft:"SolidCraft"},languageHelp:{openscad:"OpenSCAD with BOSL2: renders fast and makes meshes.",cadquery:"CadQuery: true fillets and an editable STEP; renders slower.",solidcraft:"SolidCraft: exact solids and STEP, and you can change the design by hand in the browser."},languageOf:n=>`Written in ${n}`,untitled:"Untitled design",trash:"Trash",library:"Library",libraryNote:"Designs whose Detailed log is on record every model call of their runs in full. Tick designs and export their logs, for example to fine-tune a smaller model on a larger one's runs. The file is built in this browser.",emptyLibrary:"No designs yet.",selectAll:"Select all",selection:(n,e)=>n?`${n} selected \xB7 \u2248 ${e} of logs`:"None selected",logStats:(n,e,t,i,s)=>[n===1?"1 run":`${n} runs`,e,t,i&&`variant: ${i}`,s&&`family: ${s}`].filter(Boolean).join(" \xB7 "),noLog:"No detailed log",logOnNoRuns:"Detailed log on \xB7 no run recorded yet",logFull:"Log full: new calls are counted but not stored. Clear logs, those in the Trash too, to record again.",trashLogs:"Logs of designs in the Trash",trashLogsNote:"These logs still count toward your log space until you clear them or delete the design forever.",clearLog:"Clear log",format:"Format",formats:{markdown:"Markdown (.md)",openai:"OpenAI chat JSONL",sharegpt:"ShareGPT JSONL (LLaMA-Factory)"},includeReasoning:"Include reasoning",redactSecrets:"Redact secrets",onlyVersions:"Only runs that made a version",onlyFinished:"Only finished runs",answeredBy:"Answered by",anyModel:"Any model",toldAs:"Variant or family",anyTold:"Any",told:{variants:"Variant",families:"Family"},exportLogs:"Export",cancel:"Cancel",listingRuns:"Listing the logged runs\u2026",exporting:(n,e)=>`Exporting run ${n} of ${e}\u2026`,exported:(n,e,t=0,i=0)=>`Download started: ${n} (${e===1?"1 run":`${e} runs`}).${t?` ${Do(t)} no call stored in full (the detailed log was full) and ${t===1?"adds":"add"} no line.`:""}${i?` ${Do(i)} no model answer to train on and ${i===1?"adds":"add"} no line.`:""}`,exportEmpty:"No run matched the options; nothing was exported.",exportUnstored:(n,e=0)=>{let t=[n&&`${Do(n)} no call stored in full, because the detailed log was full`,e&&`${Do(e)} no model answer to train on`].filter(Boolean),i=n+e;return`Nothing was exported: ${t.length===1?"the ":""}${t.join("; ")}. Markdown still lists ${i===1?"it":"them"}.`},exportCancelled:"Export cancelled.",clearLogs:"Clear logs",confirmClear:(n,e)=>`Delete the detailed log${e?` of \u201C${e}\u201D`:`s of ${n} designs`} for good? Every logged run goes; Detailed log stays on or off as it is.`,clearing:"Clearing the logs\u2026",cleared:n=>n===1?"Log cleared.":`Logs of ${n} designs cleared.`,detailed:"Detailed log",detailedHelp:"Record every model call of this design's runs in full (prompts, reasoning, tool calls and results), for export from the Library.",flashHint:"Flash records no reasoning; pick Reasoning or Pro",logFullHint:"The detailed log is full: new calls are not recorded. Clear logs in the Library to record again.",showEarlier:"Show earlier messages",loadingEarlier:"Loading earlier messages\u2026",retry:"Retry",shortened:"Shortened here.",backToDesigns:"Designs",rename:"Rename",renamePrompt:"Design name",delete:"Delete",restore:"Restore",purge:"Delete forever",confirmPurge:n=>`Delete \u201C${n}\u201D and all its versions for good?`,emptyList:"No designs yet. Start one and describe the part you need.",emptyTrash:"The trash is empty.",noRender:"No render yet",loading:"Loading\u2026",conversation:"Conversation",promptPlaceholder:"Describe the part, or the change you want\u2026",send:"Send",steps:"Step limit",stepsHelp:n=>`About ${n} model turns per message. Double Plus Ultracode has no limit.`,stepsInvalid:(n,e)=>`The step limit is a whole number from ${n} to ${e}.`,attach:"Attach image",attachHelp:n=>`Attach a sketch or photo, up to ${n} per message. You can also paste or drop one here.`,attachments:"Attached images",attached:n=>`\u{1F4CE} ${n}`,removeAttachment:n=>`Remove ${n}`,attachedOnly:"Design from the attached image.",uploading:"Uploading\u2026",stop:"Stop",you:"You",assistant:"Assistant",asks:"The assistant asks",toolResult:n=>`${n||"tool"} result`,working:"Working\u2026",noMessages:n=>`Describe a part to start. The model writes it in ${n}, renders and checks each version in this design's container, and the preview shows the newest one.`,resize:"Resize panes",tabs:{prompt:"Prompt",preview:"Preview",edit:"Edit",views:"Views",checks:"Checks",code:"Code",files:"Files"},version:"Version",versionLabel:(n,e)=>e?`v${n} (newest)`:`v${n}`,viewingOlder:n=>`You are looking at v${n}; your next message tells the model so.`,fit:"Fit",top:"Top",front:"Front",iso:"Iso",viewLabel:n=>`${n} view`,viewport:"3D preview. Drag to rotate, scroll to zoom; arrow keys rotate.",bodies:"Bodies",showBody:n=>`Show ${n}`,noVersion:"No version yet. Each render the model makes appears here as the next version.",loadingVersion:n=>`Loading v${n}\u2026`,rendering:n=>`v${n} has no report.json yet: cadkit is still rendering it, or the render stopped. Showing the STL files it holds.`,renderStopped:n=>`v${n} has no report.json: its render stopped before it finished (an error, or the command's time limit). Showing the STL files it holds; ask the model to render again.`,size:(n,e,t)=>`${n} \xD7 ${e} \xD7 ${t} mm`,volume:n=>`${n} mm\xB3`,mass:n=>`\u2248 ${n} g PLA`,open:"not a closed solid",bodyFailed:n=>`did not render: ${n}`,bodyUnreadable:"could not be shown",noStl:"no STL file",summary:(n,e,t)=>`v${n} \xB7 ${e===1?"1 body":`${e} bodies`}${t===null?"":` \xB7 rendered in ${t} s`}`,noViews:"No view images for this version. The model writes them with cadkit views.",noChecks:"No checks yet: they belong to a version.",viewAlt:n=>`Rendered view ${n}`,checks:{render:"Render",collisions:"Collisions",print:"Print",seconds:n=>`Rendered in ${n} s.`,warnings:n=>`${n} warnings`,echo:n=>`${n} echo lines in report.json.`,asModelled:"Overlaps as modelled",noOverlap:"No overlap between the bodies as modelled.",clash:(n,e,t)=>`${n}: ${e} mm\xB3${t?` at ${t}`:""}`,states:(n,e,t)=>`${n} states checked, ${e==="1"?"1 overlap":`${e} overlaps`}${t===null?"":`, clearance ${t} mm`}.`,stateClash:(n,e,t,i)=>`${n} [${e}]: ${t} ${i} mm\xB3`,more:n=>`\u2026 ${n} more in the file.`,notRun:n=>`Not run for this version (cadkit ${n}).`,unreadable:n=>`${n} could not be read (missing, malformed or over the size limit); open it from Files.`,layout:(n,e)=>`Layout ${n} mm on a ${e} mm bed.`,noProblems:"No print problems: prints without supports on this layout.",problems:"Problems",slicer:"Slicer",sliced:(n,e,t)=>`${n??"?"} g, ${e??"?"}${t?` (${t})`:""}`},editor:{title:"SolidCraft editor",orDraw:"Or draw it yourself in the Edit tab.",size:"The editor downloads about 110 MB each time it opens. One finger turns the view and two zoom it; drawing is easier on a larger screen.",load:"Open the editor",full:"Full window",leaveFull:"Exit full window",starting:"Starting the editor: it downloads about 110 MB\u2026",stopped:n=>`The editor did not start: ${n}.`,notServed:{absent:{title:"The SolidCraft editor is not running.",help:"The assistant can still work on this design. To change it by hand, run this on the host, then try again:",command:"make solidcraft"},stale:{title:"DeerFlow was updated, but its web server was not restarted.",help:"It does not know the editor yet. Start DeerFlow again on the host the way you usually do, for example with this, then try again:",command:"make up"}},opening:n=>`Opening v${n}\u2026`,notOpened:(n,e)=>`v${n} could not be opened here: ${e}`,clean:n=>n===null?"An empty design":`v${n}`,edited:n=>n===null?"Your drawing is not saved":`v${n} with unsaved changes`,sent:"On its way to being the next version",behind:(n,e)=>`${n===null?"Your drawing is not saved":`v${n} with unsaved changes`}; the other tabs show ${e===null?"no version":`v${e}`}`,drop:n=>`Open v${n} instead`,confirmDrop:n=>`Drop your unsaved ${n===null?"drawing":`changes to v${n}`} for good?`,save:"Save as next version",saveHelp:"The design's container renders and checks your changes as the next version. Changes you do not save go with your next message.",saveMessage:"I changed the design by hand in the Edit tab. Make it the next version as it is and tell me what the checks say; change nothing else.",goesAlong:"Your changes in the Edit tab go with your next message.",staysBehind:n=>`The Edit tab holds ${n===null?"an unsaved drawing":`unsaved changes to v${n}`}, which your next message does not carry.`,confirmLeave:"Leave without saving your changes in the Edit tab?"},noCode:n=>`This version has no ${n}.`,codeTooLarge:n=>`${n} is too large to show here; download it from Files.`,noFiles:"No files yet.",download:n=>`Download ${n}`,noNewVersion:"The model answered without making a new version, so the preview did not change.",waitingForAnswer:"The assistant asked a question; answer it below.",lastRun:{none:(n,e)=>`The last run made no new version: nothing was rendered into ${n}, so ${e===null?"there is nothing to preview":`the preview still shows v${e}`}, whatever its answer says.`,added:n=>`The last run made no new version; it added these files to ${n.map(e=>`v${e}`).join(", ")}:`,stopped:n=>Vd(wg,n),stray:(n,e)=>`It rendered into ${n}/v${e}, which this page does not show.`,wrote:"Files it wrote under /mnt/user-data/outputs:",more:n=>`\u2026 and ${n} more.`,wroteNothing:"It wrote no file under /mnt/user-data/outputs; its commands are under \u201Cbash result\u201D in the conversation.",partial:"Only part of /mnt/user-data/outputs was searched.",unlisted:"The files under /mnt/user-data/outputs could not be listed."},container:{title:"The Designs page needs the CAD container.",body:"Each design runs OpenSCAD, the checks and the slicer in its own sandbox container, and this DeerFlow does not run sandbox containers. On the host, run:",commands:kd,after:"then restart the Gateway. The CAD image builds itself on that start, in the background."},errors:{busy:"A run is active on this design. Wait for it or stop it.",action:"The request failed. Try again.",attach:"The images could not be attached. Try again.",edits:"Your changes in the Edit tab could not be sent, so nothing was. Try again.",attachRefused:n=>`Only images can be attached, up to ${n} per message.`,unreadable:n=>`${n} could not be read as an image.`,webgl:"This browser could not start the 3D preview.",stream:"Lost the live stream; the result appears when the run ends.",history:"Some messages could not be loaded. Nothing shown was lost.",export:"The export failed. Try again.",clear:"Some logs could not be cleared. Try again.",list:"The design's files could not be listed.",noFiles:"This DeerFlow version cannot show a design's files. Update DeerFlow to see the versions.",accountChanged:"Another account signed in on this browser, so this page no longer follows the run. Reload the page."},runEnded:{error:"The run failed.",interrupted:"The run was stopped.",capped:"The run reached its step limit before it finished.",cappedAt:n=>`The run reached its step limit (${n} steps) before it finished.`,kept:"What it rendered so far is kept. Send a message to continue where it stopped.",continue:"Send a message to continue where it stopped."}},Tg={...wc,designs:"\u8BBE\u8BA1",newDesign:"\u65B0\u5EFA\u8BBE\u8BA1",pickLanguage:"\u65B0\u8BBE\u8BA1\u4F7F\u7528\u7684\u8BED\u8A00",languageHelp:{openscad:"OpenSCAD \u4E0E BOSL2\uFF1A\u6E32\u67D3\u5FEB\uFF0C\u751F\u6210\u7F51\u683C\u3002",cadquery:"CadQuery\uFF1A\u771F\u6B63\u7684\u5706\u89D2\u548C\u53EF\u7F16\u8F91\u7684 STEP\uFF1B\u6E32\u67D3\u8F83\u6162\u3002",solidcraft:"SolidCraft\uFF1A\u7CBE\u786E\u5B9E\u4F53\u548C STEP\uFF0C\u5E76\u53EF\u5728\u6D4F\u89C8\u5668\u4E2D\u624B\u52A8\u4FEE\u6539\u8BBE\u8BA1\u3002"},languageOf:n=>`\u4F7F\u7528 ${n} \u7F16\u5199`,untitled:"\u672A\u547D\u540D\u8BBE\u8BA1",trash:"\u56DE\u6536\u7AD9",library:"\u8D44\u6599\u5E93",libraryNote:"\u5F00\u542F\u4E86\u201C\u8BE6\u7EC6\u65E5\u5FD7\u201D\u7684\u8BBE\u8BA1\u4F1A\u5B8C\u6574\u8BB0\u5F55\u5176\u8FD0\u884C\u4E2D\u7684\u6BCF\u6B21\u6A21\u578B\u8C03\u7528\u3002\u52FE\u9009\u8BBE\u8BA1\u5E76\u5BFC\u51FA\u65E5\u5FD7\uFF0C\u4F8B\u5982\u7528\u8F83\u5927\u6A21\u578B\u7684\u8FD0\u884C\u6765\u5FAE\u8C03\u8F83\u5C0F\u7684\u6A21\u578B\u3002\u6587\u4EF6\u5728\u6B64\u6D4F\u89C8\u5668\u4E2D\u751F\u6210\u3002",emptyLibrary:"\u8FD8\u6CA1\u6709\u8BBE\u8BA1\u3002",selectAll:"\u5168\u9009",selection:(n,e)=>n?`\u5DF2\u9009 ${n} \u4E2A \xB7 \u65E5\u5FD7\u7EA6 ${e}`:"\u672A\u9009\u62E9",logStats:(n,e,t,i,s)=>[`${n} \u6B21\u8FD0\u884C`,e,t,i&&`\u53D8\u4F53\uFF1A${i}`,s&&`\u7CFB\u5217\uFF1A${s}`].filter(Boolean).join(" \xB7 "),noLog:"\u6CA1\u6709\u8BE6\u7EC6\u65E5\u5FD7",logOnNoRuns:"\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u5F00\u542F \xB7 \u5C1A\u65E0\u8FD0\u884C\u8BB0\u5F55",logFull:"\u65E5\u5FD7\u5DF2\u6EE1\uFF1A\u65B0\u7684\u8C03\u7528\u53EA\u8BA1\u6570\u3001\u4E0D\u4FDD\u5B58\u3002\u6E05\u9664\u65E5\u5FD7\uFF08\u5305\u62EC\u56DE\u6536\u7AD9\u4E2D\u7684\uFF09\u540E\u53EF\u7EE7\u7EED\u8BB0\u5F55\u3002",trashLogs:"\u56DE\u6536\u7AD9\u4E2D\u8BBE\u8BA1\u7684\u65E5\u5FD7",trashLogsNote:"\u5728\u6E05\u9664\u65E5\u5FD7\u6216\u6C38\u4E45\u5220\u9664\u8BBE\u8BA1\u4E4B\u524D\uFF0C\u8FD9\u4E9B\u65E5\u5FD7\u4ECD\u5360\u7528\u4F60\u7684\u65E5\u5FD7\u7A7A\u95F4\u3002",clearLog:"\u6E05\u9664\u65E5\u5FD7",format:"\u683C\u5F0F",formats:{markdown:"Markdown (.md)",openai:"OpenAI \u5BF9\u8BDD JSONL",sharegpt:"ShareGPT JSONL\uFF08LLaMA-Factory\uFF09"},includeReasoning:"\u5305\u542B\u63A8\u7406\u8FC7\u7A0B",redactSecrets:"\u9690\u53BB\u5BC6\u94A5",onlyVersions:"\u4EC5\u751F\u6210\u4E86\u7248\u672C\u7684\u8FD0\u884C",onlyFinished:"\u4EC5\u5DF2\u5B8C\u6210\u7684\u8FD0\u884C",answeredBy:"\u56DE\u7B54\u6A21\u578B",anyModel:"\u4EFB\u610F\u6A21\u578B",toldAs:"\u53D8\u4F53\u6216\u7CFB\u5217",anyTold:"\u4EFB\u610F",told:{variants:"\u53D8\u4F53",families:"\u7CFB\u5217"},exportLogs:"\u5BFC\u51FA",cancel:"\u53D6\u6D88",listingRuns:"\u6B63\u5728\u5217\u51FA\u8BB0\u5F55\u7684\u8FD0\u884C\u2026",exporting:(n,e)=>`\u6B63\u5728\u5BFC\u51FA\u7B2C ${n} / ${e} \u6B21\u8FD0\u884C\u2026`,exported:(n,e,t=0,i=0)=>`\u5DF2\u5F00\u59CB\u4E0B\u8F7D\uFF1A${n}\uFF08${e} \u6B21\u8FD0\u884C\uFF09\u3002${t?`\u53E6\u6709 ${t} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u56E0\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\u3001\u6CA1\u6709\u5B8C\u6574\u4FDD\u5B58\u7684\u8C03\u7528\uFF0C\u672A\u751F\u6210\u4EFB\u4F55\u884C\u3002`:""}${i?`\u53E6\u6709 ${i} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u6CA1\u6709\u53EF\u7528\u4E8E\u8BAD\u7EC3\u7684\u6A21\u578B\u56DE\u7B54\uFF0C\u672A\u751F\u6210\u4EFB\u4F55\u884C\u3002`:""}`,exportEmpty:"\u6CA1\u6709\u7B26\u5408\u9009\u9879\u7684\u8FD0\u884C\uFF0C\u672A\u5BFC\u51FA\u4EFB\u4F55\u5185\u5BB9\u3002",exportUnstored:(n,e=0)=>`\u672A\u5BFC\u51FA\u4EFB\u4F55\u5185\u5BB9\uFF1A${[n&&`${n} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u56E0\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\uFF0C\u6CA1\u6709\u5B8C\u6574\u4FDD\u5B58\u7684\u8C03\u7528`,e&&`${e} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u6CA1\u6709\u53EF\u7528\u4E8E\u8BAD\u7EC3\u7684\u6A21\u578B\u56DE\u7B54`].filter(Boolean).join("\uFF1B")}\u3002Markdown \u4ECD\u4F1A\u5217\u51FA\u5B83\u4EEC\u3002`,exportCancelled:"\u5BFC\u51FA\u5DF2\u53D6\u6D88\u3002",clearLogs:"\u6E05\u9664\u65E5\u5FD7",confirmClear:(n,e)=>`\u8981\u5F7B\u5E95\u5220\u9664${e?`\u201C${e}\u201D`:` ${n} \u4E2A\u8BBE\u8BA1`}\u7684\u8BE6\u7EC6\u65E5\u5FD7\u5417\uFF1F\u6240\u6709\u8BB0\u5F55\u7684\u8FD0\u884C\u90FD\u4F1A\u88AB\u5220\u9664\uFF1B\u201C\u8BE6\u7EC6\u65E5\u5FD7\u201D\u5F00\u5173\u4FDD\u6301\u539F\u6837\u3002`,clearing:"\u6B63\u5728\u6E05\u9664\u65E5\u5FD7\u2026",cleared:n=>n===1?"\u65E5\u5FD7\u5DF2\u6E05\u9664\u3002":`\u5DF2\u6E05\u9664 ${n} \u4E2A\u8BBE\u8BA1\u7684\u65E5\u5FD7\u3002`,detailed:"\u8BE6\u7EC6\u65E5\u5FD7",detailedHelp:"\u5B8C\u6574\u8BB0\u5F55\u6B64\u8BBE\u8BA1\u8FD0\u884C\u4E2D\u7684\u6BCF\u6B21\u6A21\u578B\u8C03\u7528\uFF08\u63D0\u793A\u3001\u63A8\u7406\u3001\u5DE5\u5177\u8C03\u7528\u548C\u7ED3\u679C\uFF09\uFF0C\u4EE5\u4FBF\u5728\u8D44\u6599\u5E93\u4E2D\u5BFC\u51FA\u3002",flashHint:"\u95EA\u901F\u6A21\u5F0F\u4E0D\u8BB0\u5F55\u63A8\u7406\u8FC7\u7A0B\uFF1B\u8BF7\u9009\u62E9\u601D\u8003\u6216 Pro",logFullHint:"\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\uFF1A\u65B0\u7684\u8C03\u7528\u4E0D\u4F1A\u88AB\u8BB0\u5F55\u3002\u5728\u8D44\u6599\u5E93\u4E2D\u6E05\u9664\u65E5\u5FD7\u540E\u53EF\u7EE7\u7EED\u8BB0\u5F55\u3002",showEarlier:"\u663E\u793A\u66F4\u65E9\u7684\u6D88\u606F",loadingEarlier:"\u6B63\u5728\u52A0\u8F7D\u66F4\u65E9\u7684\u6D88\u606F\u2026",retry:"\u91CD\u8BD5",shortened:"\u6B64\u5904\u5DF2\u622A\u65AD\u3002",backToDesigns:"\u8BBE\u8BA1",rename:"\u91CD\u547D\u540D",renamePrompt:"\u8BBE\u8BA1\u540D\u79F0",delete:"\u5220\u9664",restore:"\u6062\u590D",purge:"\u6C38\u4E45\u5220\u9664",confirmPurge:n=>`\u6C38\u4E45\u5220\u9664\u201C${n}\u201D\u53CA\u5176\u6240\u6709\u7248\u672C\uFF1F`,emptyList:"\u8FD8\u6CA1\u6709\u8BBE\u8BA1\u3002\u65B0\u5EFA\u4E00\u4E2A\uFF0C\u63CF\u8FF0\u4F60\u9700\u8981\u7684\u96F6\u4EF6\u3002",emptyTrash:"\u56DE\u6536\u7AD9\u662F\u7A7A\u7684\u3002",noRender:"\u8FD8\u6CA1\u6709\u6E32\u67D3",loading:"\u52A0\u8F7D\u4E2D\u2026",conversation:"\u5BF9\u8BDD",promptPlaceholder:"\u63CF\u8FF0\u96F6\u4EF6\uFF0C\u6216\u4F60\u60F3\u505A\u7684\u4FEE\u6539\u2026",send:"\u53D1\u9001",steps:"\u6B65\u6570\u4E0A\u9650",stepsHelp:n=>`\u6BCF\u6761\u6D88\u606F\u7EA6 ${n} \u8F6E\u6A21\u578B\u8C03\u7528\u3002Double Plus Ultracode \u6CA1\u6709\u4E0A\u9650\u3002`,stepsInvalid:(n,e)=>`\u6B65\u6570\u4E0A\u9650\u987B\u4E3A ${n} \u5230 ${e} \u4E4B\u95F4\u7684\u6574\u6570\u3002`,attach:"\u9644\u52A0\u56FE\u7247",attachHelp:n=>`\u9644\u52A0\u8349\u56FE\u6216\u7167\u7247\uFF0C\u6BCF\u6761\u6D88\u606F\u6700\u591A ${n} \u5F20\u3002\u4E5F\u53EF\u4EE5\u7C98\u8D34\u6216\u62D6\u653E\u5230\u8FD9\u91CC\u3002`,attachments:"\u5DF2\u9644\u52A0\u7684\u56FE\u7247",attached:n=>`\u{1F4CE} ${n}`,removeAttachment:n=>`\u79FB\u9664 ${n}`,attachedOnly:"\u6839\u636E\u9644\u52A0\u7684\u56FE\u7247\u8BBE\u8BA1\u3002",uploading:"\u4E0A\u4F20\u4E2D\u2026",stop:"\u505C\u6B62",you:"\u4F60",assistant:"\u52A9\u624B",asks:"\u52A9\u624B\u63D0\u95EE",toolResult:n=>`${n||"\u5DE5\u5177"} \u7ED3\u679C`,working:"\u5904\u7406\u4E2D\u2026",noMessages:n=>`\u63CF\u8FF0\u4E00\u4E2A\u96F6\u4EF6\u5373\u53EF\u5F00\u59CB\u3002\u6A21\u578B\u7528 ${n} \u7F16\u5199\uFF0C\u5728\u6B64\u8BBE\u8BA1\u7684\u5BB9\u5668\u4E2D\u6E32\u67D3\u5E76\u68C0\u67E5\u6BCF\u4E2A\u7248\u672C\uFF0C\u9884\u89C8\u663E\u793A\u6700\u65B0\u7248\u672C\u3002`,resize:"\u8C03\u6574\u7A97\u683C\u5927\u5C0F",tabs:{prompt:"\u5BF9\u8BDD",preview:"\u9884\u89C8",edit:"\u7F16\u8F91",views:"\u89C6\u56FE",checks:"\u68C0\u67E5",code:"\u4EE3\u7801",files:"\u6587\u4EF6"},version:"\u7248\u672C",versionLabel:(n,e)=>e?`v${n}\uFF08\u6700\u65B0\uFF09`:`v${n}`,viewingOlder:n=>`\u4F60\u6B63\u5728\u67E5\u770B v${n}\uFF1B\u4F60\u7684\u4E0B\u4E00\u6761\u6D88\u606F\u4F1A\u544A\u8BC9\u6A21\u578B\u3002`,fit:"\u9002\u5E94",top:"\u4FEF\u89C6",front:"\u524D\u89C6",iso:"\u7B49\u8F74",viewLabel:n=>`${n}\u89C6\u56FE`,viewport:"3D \u9884\u89C8\u3002\u62D6\u52A8\u65CB\u8F6C\uFF0C\u6EDA\u8F6E\u7F29\u653E\uFF1B\u65B9\u5411\u952E\u65CB\u8F6C\u3002",bodies:"\u90E8\u4EF6",showBody:n=>`\u663E\u793A ${n}`,noVersion:"\u8FD8\u6CA1\u6709\u7248\u672C\u3002\u6A21\u578B\u7684\u6BCF\u6B21\u6E32\u67D3\u90FD\u4F1A\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\u663E\u793A\u5728\u8FD9\u91CC\u3002",loadingVersion:n=>`\u6B63\u5728\u52A0\u8F7D v${n}\u2026`,rendering:n=>`v${n} \u8FD8\u6CA1\u6709 report.json\uFF1Acadkit \u4ECD\u5728\u6E32\u67D3\uFF0C\u6216\u6E32\u67D3\u5DF2\u4E2D\u6B62\u3002\u663E\u793A\u5176\u4E2D\u5DF2\u6709\u7684 STL \u6587\u4EF6\u3002`,renderStopped:n=>`v${n} \u6CA1\u6709 report.json\uFF1A\u6E32\u67D3\u5728\u5B8C\u6210\u524D\u5C31\u505C\u6B62\u4E86\uFF08\u51FA\u9519\uFF0C\u6216\u547D\u4EE4\u8D85\u65F6\uFF09\u3002\u663E\u793A\u5176\u4E2D\u5DF2\u6709\u7684 STL \u6587\u4EF6\uFF1B\u8BF7\u8BA9\u6A21\u578B\u91CD\u65B0\u6E32\u67D3\u3002`,mass:n=>`\u2248 ${n} g PLA`,open:"\u4E0D\u662F\u5C01\u95ED\u5B9E\u4F53",bodyFailed:n=>`\u672A\u80FD\u6E32\u67D3\uFF1A${n}`,bodyUnreadable:"\u65E0\u6CD5\u663E\u793A",noStl:"\u6CA1\u6709 STL \u6587\u4EF6",summary:(n,e,t)=>`v${n} \xB7 ${e} \u4E2A\u90E8\u4EF6${t===null?"":` \xB7 \u6E32\u67D3\u7528\u65F6 ${t} \u79D2`}`,noViews:"\u6B64\u7248\u672C\u6CA1\u6709\u89C6\u56FE\u56FE\u7247\u3002\u6A21\u578B\u7528 cadkit views \u751F\u6210\u3002",noChecks:"\u8FD8\u6CA1\u6709\u68C0\u67E5\u7ED3\u679C\uFF1A\u68C0\u67E5\u5C5E\u4E8E\u67D0\u4E2A\u7248\u672C\u3002",viewAlt:n=>`\u6E32\u67D3\u89C6\u56FE ${n}`,checks:{...wc.checks,render:"\u6E32\u67D3",collisions:"\u78B0\u649E",print:"\u6253\u5370",seconds:n=>`\u6E32\u67D3\u7528\u65F6 ${n} \u79D2\u3002`,warnings:n=>`${n} \u8B66\u544A`,echo:n=>`report.json \u4E2D\u6709 ${n} \u884C echo \u8F93\u51FA\u3002`,asModelled:"\u5EFA\u6A21\u72B6\u6001\u4E0B\u7684\u91CD\u53E0",noOverlap:"\u5EFA\u6A21\u72B6\u6001\u4E0B\u5404\u90E8\u4EF6\u4E4B\u95F4\u6CA1\u6709\u91CD\u53E0\u3002",states:(n,e,t)=>`\u68C0\u67E5\u4E86 ${n} \u4E2A\u72B6\u6001\uFF0C${e} \u5904\u91CD\u53E0${t===null?"":`\uFF0C\u95F4\u9699 ${t} mm`}\u3002`,more:n=>`\u2026 \u6587\u4EF6\u4E2D\u8FD8\u6709 ${n} \u6761\u3002`,notRun:n=>`\u6B64\u7248\u672C\u672A\u8FD0\u884C\uFF08cadkit ${n}\uFF09\u3002`,unreadable:n=>`\u65E0\u6CD5\u8BFB\u53D6 ${n}\uFF08\u7F3A\u5931\u3001\u683C\u5F0F\u9519\u8BEF\u6216\u8D85\u8FC7\u5927\u5C0F\u9650\u5236\uFF09\uFF1B\u8BF7\u4ECE\u201C\u6587\u4EF6\u201D\u4E2D\u6253\u5F00\u3002`,layout:(n,e)=>`\u5E03\u5C40 ${n} mm\uFF0C\u6253\u5370\u5E8A ${e} mm\u3002`,noProblems:"\u6CA1\u6709\u6253\u5370\u95EE\u9898\uFF1A\u6B64\u5E03\u5C40\u65E0\u9700\u652F\u6491\u5373\u53EF\u6253\u5370\u3002",problems:"\u95EE\u9898",slicer:"\u5207\u7247"},editor:{title:"SolidCraft \u7F16\u8F91\u5668",orDraw:"\u4E5F\u53EF\u4EE5\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u81EA\u5DF1\u7ED8\u5236\u3002",size:"\u7F16\u8F91\u5668\u6BCF\u6B21\u6253\u5F00\u90FD\u4F1A\u4E0B\u8F7D\u7EA6 110 MB\u3002\u5355\u6307\u65CB\u8F6C\u89C6\u56FE\uFF0C\u53CC\u6307\u7F29\u653E\uFF1B\u5728\u8F83\u5927\u7684\u5C4F\u5E55\u4E0A\u7ED8\u5236\u66F4\u65B9\u4FBF\u3002",load:"\u6253\u5F00\u7F16\u8F91\u5668",full:"\u94FA\u6EE1\u7A97\u53E3",leaveFull:"\u9000\u51FA\u94FA\u6EE1\u7A97\u53E3",starting:"\u6B63\u5728\u542F\u52A8\u7F16\u8F91\u5668\uFF1A\u9700\u8981\u4E0B\u8F7D\u7EA6 110 MB\u2026\u2026",stopped:n=>`\u7F16\u8F91\u5668\u672A\u80FD\u542F\u52A8\uFF1A${n}\u3002`,notServed:{absent:{title:"SolidCraft \u7F16\u8F91\u5668\u6CA1\u6709\u8FD0\u884C\u3002",help:"\u52A9\u624B\u4ECD\u53EF\u5904\u7406\u6B64\u8BBE\u8BA1\u3002\u82E5\u8981\u624B\u52A8\u4FEE\u6539\uFF0C\u8BF7\u5728\u4E3B\u673A\u4E0A\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF0C\u7136\u540E\u91CD\u8BD5\uFF1A",command:"make solidcraft"},stale:{title:"DeerFlow \u5DF2\u66F4\u65B0\uFF0C\u4F46\u5176 Web \u670D\u52A1\u5668\u5C1A\u672A\u91CD\u542F\u3002",help:"\u5B83\u8FD8\u4E0D\u8BA4\u8BC6\u7F16\u8F91\u5668\u3002\u8BF7\u5728\u4E3B\u673A\u4E0A\u6309\u5E73\u65F6\u7684\u65B9\u5F0F\u91CD\u65B0\u542F\u52A8 DeerFlow\uFF0C\u4F8B\u5982\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF0C\u7136\u540E\u91CD\u8BD5\uFF1A",command:"make up"}},opening:n=>`\u6B63\u5728\u6253\u5F00 v${n}\u2026\u2026`,notOpened:(n,e)=>`\u65E0\u6CD5\u5728\u6B64\u6253\u5F00 v${n}\uFF1A${e}`,clean:n=>n===null?"\u7A7A\u767D\u8BBE\u8BA1":`v${n}`,edited:n=>n===null?"\u7ED8\u5236\u5185\u5BB9\u5C1A\u672A\u4FDD\u5B58":`v${n}\uFF0C\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539`,sent:"\u6B63\u5728\u6210\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C",behind:(n,e)=>`${n===null?"\u7ED8\u5236\u5185\u5BB9\u5C1A\u672A\u4FDD\u5B58":`v${n}\uFF0C\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539`}\uFF1B\u5176\u4ED6\u6807\u7B7E\u663E\u793A${e===null?"\u5C1A\u65E0\u7248\u672C":` v${e}`}`,drop:n=>`\u6539\u4E3A\u6253\u5F00 v${n}`,confirmDrop:n=>`\u6C38\u4E45\u653E\u5F03${n===null?"\u672A\u4FDD\u5B58\u7684\u7ED8\u5236\u5185\u5BB9":`\u5BF9 v${n} \u7684\u672A\u4FDD\u5B58\u66F4\u6539`}\uFF1F`,save:"\u4FDD\u5B58\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C",saveHelp:"\u8BBE\u8BA1\u7684\u5BB9\u5668\u4F1A\u6E32\u67D3\u5E76\u68C0\u67E5\u4F60\u7684\u66F4\u6539\uFF0C\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\u3002\u672A\u4FDD\u5B58\u7684\u66F4\u6539\u4F1A\u968F\u4E0B\u4E00\u6761\u6D88\u606F\u4E00\u8D77\u53D1\u9001\u3002",saveMessage:"\u6211\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u624B\u52A8\u4FEE\u6539\u4E86\u8BBE\u8BA1\u3002\u8BF7\u6309\u539F\u6837\u628A\u5B83\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\uFF0C\u5E76\u544A\u8BC9\u6211\u68C0\u67E5\u7ED3\u679C\uFF1B\u4E0D\u8981\u6539\u52A8\u5176\u4ED6\u5185\u5BB9\u3002",goesAlong:"\u4F60\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\u4F1A\u968F\u4E0B\u4E00\u6761\u6D88\u606F\u4E00\u8D77\u53D1\u9001\u3002",staysBehind:n=>`\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u6709${n===null?"\u672A\u4FDD\u5B58\u7684\u7ED8\u5236\u5185\u5BB9":`\u5BF9 v${n} \u7684\u672A\u4FDD\u5B58\u66F4\u6539`}\uFF0C\u4E0B\u4E00\u6761\u6D88\u606F\u4E0D\u4F1A\u5305\u542B\u5B83\u3002`,confirmLeave:"\u79BB\u5F00\u800C\u4E0D\u4FDD\u5B58\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\uFF1F"},noCode:n=>`\u6B64\u7248\u672C\u6CA1\u6709 ${n}\u3002`,codeTooLarge:n=>`${n} \u592A\u5927\uFF0C\u65E0\u6CD5\u5728\u6B64\u663E\u793A\uFF1B\u8BF7\u4ECE\u201C\u6587\u4EF6\u201D\u4E0B\u8F7D\u3002`,noFiles:"\u8FD8\u6CA1\u6709\u6587\u4EF6\u3002",download:n=>`\u4E0B\u8F7D ${n}`,noNewVersion:"\u6A21\u578B\u8FD9\u6B21\u56DE\u7B54\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF0C\u6240\u4EE5\u9884\u89C8\u6CA1\u6709\u53D8\u5316\u3002",waitingForAnswer:"\u52A9\u624B\u63D0\u4E86\u4E00\u4E2A\u95EE\u9898\uFF0C\u8BF7\u5728\u4E0B\u65B9\u56DE\u7B54\u3002",lastRun:{none:(n,e)=>`\u4E0A\u6B21\u8FD0\u884C\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF1A\u6CA1\u6709\u4EFB\u4F55\u6E32\u67D3\u7ED3\u679C\u5199\u5165 ${n}\uFF0C\u6240\u4EE5\u65E0\u8BBA\u56DE\u7B54\u600E\u4E48\u8BF4\uFF0C${e===null?"\u90FD\u6CA1\u6709\u53EF\u9884\u89C8\u7684\u5185\u5BB9":`\u9884\u89C8\u4ECD\u662F v${e}`}\u3002`,added:n=>`\u4E0A\u6B21\u8FD0\u884C\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF1B\u5B83\u5411 ${n.map(e=>`v${e}`).join("\u3001")} \u6DFB\u52A0\u4E86\u8FD9\u4E9B\u6587\u4EF6\uFF1A`,stopped:n=>Vd(zd,n),stray:(n,e)=>`\u5B83\u6E32\u67D3\u5230\u4E86 ${n}/v${e}\uFF0C\u6B64\u9875\u9762\u4E0D\u663E\u793A\u8BE5\u6587\u4EF6\u5939\u3002`,wrote:"\u5B83\u5728 /mnt/user-data/outputs \u4E0B\u5199\u5165\u7684\u6587\u4EF6\uFF1A",more:n=>`\u2026 \u8FD8\u6709 ${n} \u4E2A\u3002`,wroteNothing:"\u5B83\u6CA1\u6709\u5728 /mnt/user-data/outputs \u4E0B\u5199\u5165\u4EFB\u4F55\u6587\u4EF6\uFF1B\u5B83\u8FD0\u884C\u7684\u547D\u4EE4\u5728\u5BF9\u8BDD\u4E2D\u7684\u201Cbash \u7ED3\u679C\u201D\u91CC\u3002",partial:"\u53EA\u641C\u7D22\u4E86 /mnt/user-data/outputs \u7684\u4E00\u90E8\u5206\u3002",unlisted:"\u65E0\u6CD5\u5217\u51FA /mnt/user-data/outputs \u4E0B\u7684\u6587\u4EF6\u3002"},container:{title:"\u8BBE\u8BA1\u9875\u9762\u9700\u8981 CAD \u5BB9\u5668\u3002",body:"\u6BCF\u4E2A\u8BBE\u8BA1\u5728\u81EA\u5DF1\u7684\u6C99\u7BB1\u5BB9\u5668\u4E2D\u8FD0\u884C OpenSCAD\u3001\u68C0\u67E5\u548C\u5207\u7247\uFF0C\u800C\u6B64 DeerFlow \u6CA1\u6709\u8FD0\u884C\u6C99\u7BB1\u5BB9\u5668\u3002\u8BF7\u5728\u4E3B\u673A\u4E0A\u8FD0\u884C\uFF1A",commands:kd,after:"\u7136\u540E\u91CD\u542F Gateway\u3002CAD \u955C\u50CF\u4F1A\u5728\u542F\u52A8\u65F6\u4E8E\u540E\u53F0\u81EA\u52A8\u6784\u5EFA\u3002"},errors:{busy:"\u6B64\u8BBE\u8BA1\u6709\u6B63\u5728\u8FDB\u884C\u7684\u8FD0\u884C\u3002\u8BF7\u7B49\u5F85\u6216\u505C\u6B62\u5B83\u3002",action:"\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",attach:"\u65E0\u6CD5\u9644\u52A0\u56FE\u7247\uFF0C\u8BF7\u91CD\u8BD5\u3002",edits:"\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\u65E0\u6CD5\u53D1\u9001\uFF0C\u56E0\u6B64\u4EC0\u4E48\u90FD\u6CA1\u6709\u53D1\u9001\u3002\u8BF7\u91CD\u8BD5\u3002",attachRefused:n=>`\u53EA\u80FD\u9644\u52A0\u56FE\u7247\uFF0C\u6BCF\u6761\u6D88\u606F\u6700\u591A ${n} \u5F20\u3002`,unreadable:n=>`\u65E0\u6CD5\u5C06 ${n} \u8BFB\u53D6\u4E3A\u56FE\u7247\u3002`,webgl:"\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u542F\u52A8 3D \u9884\u89C8\u3002",stream:"\u5B9E\u65F6\u6D41\u5DF2\u65AD\u5F00\uFF1B\u8FD0\u884C\u7ED3\u675F\u540E\u4F1A\u663E\u793A\u7ED3\u679C\u3002",history:"\u90E8\u5206\u6D88\u606F\u65E0\u6CD5\u52A0\u8F7D\u3002\u5DF2\u663E\u793A\u7684\u5185\u5BB9\u6CA1\u6709\u4E22\u5931\u3002",export:"\u5BFC\u51FA\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",clear:"\u90E8\u5206\u65E5\u5FD7\u65E0\u6CD5\u6E05\u9664\uFF0C\u8BF7\u91CD\u8BD5\u3002",list:"\u65E0\u6CD5\u5217\u51FA\u6B64\u8BBE\u8BA1\u7684\u6587\u4EF6\u3002",noFiles:"\u6B64 DeerFlow \u7248\u672C\u65E0\u6CD5\u663E\u793A\u8BBE\u8BA1\u7684\u6587\u4EF6\u3002\u8BF7\u66F4\u65B0 DeerFlow \u4EE5\u67E5\u770B\u7248\u672C\u3002",accountChanged:"\u6B64\u6D4F\u89C8\u5668\u4E0A\u767B\u5F55\u4E86\u53E6\u4E00\u4E2A\u8D26\u53F7\uFF0C\u6B64\u9875\u9762\u4E0D\u518D\u8DDF\u8E2A\u8FD9\u6B21\u8FD0\u884C\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u9875\u9762\u3002"},runEnded:{error:"\u8FD0\u884C\u5931\u8D25\u3002",interrupted:"\u8FD0\u884C\u5DF2\u505C\u6B62\u3002",capped:"\u8FD0\u884C\u5728\u5B8C\u6210\u4E4B\u524D\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\u3002",cappedAt:n=>`\u8FD0\u884C\u5728\u5B8C\u6210\u4E4B\u524D\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\uFF08${n} \u6B65\uFF09\u3002`,kept:"\u5B83\u5230\u76EE\u524D\u4E3A\u6B62\u6E32\u67D3\u7684\u5185\u5BB9\u90FD\u5DF2\u4FDD\u7559\u3002\u53D1\u9001\u4E00\u6761\u6D88\u606F\uFF0C\u8BA9\u5B83\u4ECE\u505C\u4E0B\u7684\u5730\u65B9\u7EE7\u7EED\u3002",continue:"\u53D1\u9001\u4E00\u6761\u6D88\u606F\uFF0C\u8BA9\u5B83\u4ECE\u505C\u4E0B\u7684\u5730\u65B9\u7EE7\u7EED\u3002"}};function Gd(n){return/^zh\b/i.test(n??"")?Tg:wc}var Wi={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Xi={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},xf=0,Qc=1,yf=2;var $r=1,vf=2,Js=3,$i=0,un=1,On=2,hs=0,Ks=1,eh=2,th=3,nh=4,bf=5;var us=100,Sf=101,Mf=102,wf=103,Af=104,Ef=200,Tf=201,Rf=202,Cf=203,ih=204,sh=205,Pf=206,If=207,Lf=208,Df=209,Nf=210,Uf=211,Of=212,Ff=213,Bf=214,sa=0,ra=1,oa=2,zs=3,aa=4,la=5,ca=6,ha=7,rh=0,kf=1,zf=2,oi=0,oh=1,ah=2,lh=3,ch=4,hh=5,uh=6,dh=7;var fh=300,ds=301,js=302,Ba=303,ka=304,ua=1e3,si=1001,da=1002,qt=1003,Vf=1004;var qr=1005;var hn=1006,za=1007;var Ai=1008;var xn=1009,ph=1010,mh=1011,Qs=1012,Va=1013,Yn=1014,Zn=1015,Jn=1016,Ga=1017,Ha=1018,fs=1020,gh=35902,_h=35899,xh=1021,yh=1022,Kn=1023,bi=1026,Ei=1027,vh=1028,Wa=1029,qi=1030,Xa=1031;var $a=1033,Yr=33776,Zr=33777,Jr=33778,Kr=33779,qa=35840,Ya=35841,Za=35842,Ja=35843,Ka=36196,ja=37492,Qa=37496,el=37488,tl=37489,jr=37490,nl=37491,il=37808,sl=37809,rl=37810,ol=37811,al=37812,ll=37813,cl=37814,hl=37815,ul=37816,dl=37817,fl=37818,pl=37819,ml=37820,gl=37821,_l=36492,xl=36494,yl=36495,vl=36283,bl=36284,Qr=36285,Sl=36286;var wr=2300,fa=2301,na=2302,$c=2303,qc=2400,Yc=2401,Zc=2402;var Gf=3200;var Ml=0,Hf=1,Ti="",an="srgb",Ar="srgb-linear",Er="linear",ft="srgb";var ia=7680;var Wf=519,Xf=512,$f=513,qf=514,bh=515,Yf=516,Zf=517,Sh=518,Mh=519,Jf=35044;var wh="300 es",Nn=2e3,Vs=2001;function Rg(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Cg(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}function Tr(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function Kf(){let n=Tr("canvas");return n.style.display="block",n}var Hd={},Gs=null;function Ah(...n){let e="THREE."+n.shift();Gs?Gs("log",e,...n):console.log(e,...n)}function jf(n){let e=n[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=n[1];t&&t.isStackTrace?n[0]+=" "+t.getLocation():n[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return n}function ke(...n){n=jf(n);let e="THREE."+n.shift();if(Gs)Gs("warn",e,...n);else{let t=n[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...n)}}function We(...n){n=jf(n);let e="THREE."+n.shift();if(Gs)Gs("error",e,...n);else{let t=n[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...n)}}function br(...n){let e=n.join(" ");e in Hd||(Hd[e]=!0,ke(...n))}function Qf(n,e,t){return new Promise(function(i,s){function r(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:i()}}setTimeout(r,t)})}var ep={[sa]:sa,[oa]:ca,[aa]:aa,[zs]:la,[ra]:ra,[ca]:oa,[ha]:ha,[la]:zs},qn=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){let i=this._listeners;return i===void 0?!1:i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){let i=this._listeners;if(i===void 0)return;let s=i[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let i=t[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},jt=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Wd=1234567,Sr=Math.PI/180,Hs=180/Math.PI;function er(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(jt[n&255]+jt[n>>8&255]+jt[n>>16&255]+jt[n>>24&255]+"-"+jt[e&255]+jt[e>>8&255]+"-"+jt[e>>16&15|64]+jt[e>>24&255]+"-"+jt[t&63|128]+jt[t>>8&255]+"-"+jt[t>>16&255]+jt[t>>24&255]+jt[i&255]+jt[i>>8&255]+jt[i>>16&255]+jt[i>>24&255]).toLowerCase()}function nt(n,e,t){return Math.max(e,Math.min(t,n))}function Eh(n,e){return(n%e+e)%e}function Pg(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Ig(n,e,t){return n!==e?(t-n)/(e-n):0}function Mr(n,e,t){return(1-t)*n+t*e}function Lg(n,e,t,i){return Mr(n,e,1-Math.exp(-t*i))}function Dg(n,e=1){return e-Math.abs(Eh(n,e*2)-e)}function Ng(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function Ug(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function Og(n,e){return n+Math.floor(Math.random()*(e-n+1))}function Fg(n,e){return n+Math.random()*(e-n)}function Bg(n){return n*(.5-Math.random())}function kg(n){n!==void 0&&(Wd=n);let e=Wd+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function zg(n){return n*Sr}function Vg(n){return n*Hs}function Gg(n){return n>0&&Number.isInteger(n)&&2**Math.round(Math.log2(n))===n}function Hg(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function Th(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function Wg(n,e,t,i,s){let r=Math.cos,o=Math.sin,l=r(t/2),h=o(t/2),c=r((e+i)/2),u=o((e+i)/2),g=r((e-i)/2),a=o((e-i)/2),m=r((i-e)/2),x=o((i-e)/2);switch(s){case"XYX":n.set(l*u,h*g,h*a,l*c);break;case"YZY":n.set(h*a,l*u,h*g,l*c);break;case"ZXZ":n.set(h*g,h*a,l*u,l*c);break;case"XZX":n.set(l*u,h*x,h*m,l*c);break;case"YXY":n.set(h*m,l*u,h*x,l*c);break;case"ZYZ":n.set(h*x,h*m,l*u,l*c);break;default:ke("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Rh(n){switch(n.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function tp(n,e){if(e.constructor===Float32Array)return n;let t=Rh(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(n/t,-1)}function np(n,e){if(e.constructor===Float32Array)return n;let t=Rh(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(n*t)}var Ch={DEG2RAD:Sr,RAD2DEG:Hs,generateUUID:er,clamp:nt,euclideanModulo:Eh,mapLinear:Pg,inverseLerp:Ig,lerp:Mr,damp:Lg,pingpong:Dg,smoothstep:Ng,smootherstep:Ug,randInt:Og,randFloat:Fg,randFloatSpread:Bg,seededRandom:kg,degToRad:zg,radToDeg:Vg,isPowerOfTwo:Gg,ceilPowerOfTwo:Hg,floorPowerOfTwo:Th,setQuaternionFromProperEuler:Wg,normalize:np,denormalize:tp},Xe=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=nt(this.x,e.x,t.x),this.y=nt(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=nt(this.x,e,t),this.y=nt(this.y,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(nt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(nt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Rn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,l){let h=i[s+0],c=i[s+1],u=i[s+2],g=i[s+3],a=r[o+0],m=r[o+1],x=r[o+2],S=r[o+3];if(g!==S||h!==a||c!==m||u!==x){let f=h*a+c*m+u*x+g*S;f<0&&(a=-a,m=-m,x=-x,S=-S,f=-f);let p=1-l;if(f<.9995){let M=Math.acos(f),I=Math.sin(M);p=Math.sin(p*M)/I,l=Math.sin(l*M)/I,h=h*p+a*l,c=c*p+m*l,u=u*p+x*l,g=g*p+S*l}else{h=h*p+a*l,c=c*p+m*l,u=u*p+x*l,g=g*p+S*l;let M=1/Math.sqrt(h*h+c*c+u*u+g*g);h*=M,c*=M,u*=M,g*=M}}e[t]=h,e[t+1]=c,e[t+2]=u,e[t+3]=g}static multiplyQuaternionsFlat(e,t,i,s,r,o){let l=i[s],h=i[s+1],c=i[s+2],u=i[s+3],g=r[o],a=r[o+1],m=r[o+2],x=r[o+3];return e[t]=l*x+u*g+h*m-c*a,e[t+1]=h*x+u*a+c*g-l*m,e[t+2]=c*x+u*m+l*a-h*g,e[t+3]=u*x-l*g-h*a-c*m,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,l=Math.cos,h=Math.sin,c=l(i/2),u=l(s/2),g=l(r/2),a=h(i/2),m=h(s/2),x=h(r/2);switch(o){case"XYZ":this._x=a*u*g+c*m*x,this._y=c*m*g-a*u*x,this._z=c*u*x+a*m*g,this._w=c*u*g-a*m*x;break;case"YXZ":this._x=a*u*g+c*m*x,this._y=c*m*g-a*u*x,this._z=c*u*x-a*m*g,this._w=c*u*g+a*m*x;break;case"ZXY":this._x=a*u*g-c*m*x,this._y=c*m*g+a*u*x,this._z=c*u*x+a*m*g,this._w=c*u*g-a*m*x;break;case"ZYX":this._x=a*u*g-c*m*x,this._y=c*m*g+a*u*x,this._z=c*u*x-a*m*g,this._w=c*u*g+a*m*x;break;case"YZX":this._x=a*u*g+c*m*x,this._y=c*m*g+a*u*x,this._z=c*u*x-a*m*g,this._w=c*u*g-a*m*x;break;case"XZY":this._x=a*u*g-c*m*x,this._y=c*m*g-a*u*x,this._z=c*u*x+a*m*g,this._w=c*u*g+a*m*x;break;default:ke("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],l=t[5],h=t[9],c=t[2],u=t[6],g=t[10],a=i+l+g;if(a>0){let m=.5/Math.sqrt(a+1);this._w=.25/m,this._x=(u-h)*m,this._y=(r-c)*m,this._z=(o-s)*m}else if(i>l&&i>g){let m=2*Math.sqrt(1+i-l-g);this._w=(u-h)/m,this._x=.25*m,this._y=(s+o)/m,this._z=(r+c)/m}else if(l>g){let m=2*Math.sqrt(1+l-i-g);this._w=(r-c)/m,this._x=(s+o)/m,this._y=.25*m,this._z=(h+u)/m}else{let m=2*Math.sqrt(1+g-i-l);this._w=(o-s)/m,this._x=(r+c)/m,this._y=(h+u)/m,this._z=.25*m}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<1e-8?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(nt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,l=t._x,h=t._y,c=t._z,u=t._w;return this._x=i*u+o*l+s*c-r*h,this._y=s*u+o*h+r*l-i*c,this._z=r*u+o*c+i*h-s*l,this._w=o*u-i*l-s*h-r*c,this._onChangeCallback(),this}slerp(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,l=this.dot(e);l<0&&(i=-i,s=-s,r=-r,o=-o,l=-l);let h=1-t;if(l<.9995){let c=Math.acos(l),u=Math.sin(c);h=Math.sin(h*c)/u,t=Math.sin(t*c)/u,this._x=this._x*h+i*t,this._y=this._y*h+s*t,this._z=this._z*h+r*t,this._w=this._w*h+o*t,this._onChangeCallback()}else this._x=this._x*h+i*t,this._y=this._y*h+s*t,this._z=this._z*h+r*t,this._w=this._w*h+o*t,this.normalize();return this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),r=Math.sqrt(i);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},V=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,i=0){this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Xd.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Xd.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,l=e.z,h=e.w,c=2*(o*s-l*i),u=2*(l*t-r*s),g=2*(r*i-o*t);return this.x=t+h*c+o*g-l*u,this.y=i+h*u+l*c-r*g,this.z=s+h*g+r*u-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=nt(this.x,e.x,t.x),this.y=nt(this.y,e.y,t.y),this.z=nt(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=nt(this.x,e,t),this.y=nt(this.y,e,t),this.z=nt(this.z,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(nt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,l=t.y,h=t.z;return this.x=s*h-r*l,this.y=r*o-i*h,this.z=i*l-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return Ac.copy(this).projectOnVector(e),this.sub(Ac)}reflect(e){return this.sub(Ac.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(nt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,i=Math.sqrt(1-t*t);return this.x=i*Math.cos(e),this.y=t,this.z=i*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Ac=new V,Xd=new Rn,$e=class{static{this.prototype.isMatrix3=!0}constructor(e,t,i,s,r,o,l,h,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,l,h,c)}set(e,t,i,s,r,o,l,h,c){let u=this.elements;return u[0]=e,u[1]=s,u[2]=l,u[3]=t,u[4]=r,u[5]=h,u[6]=i,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],l=i[3],h=i[6],c=i[1],u=i[4],g=i[7],a=i[2],m=i[5],x=i[8],S=s[0],f=s[3],p=s[6],M=s[1],I=s[4],E=s[7],C=s[2],R=s[5],_=s[8];return r[0]=o*S+l*M+h*C,r[3]=o*f+l*I+h*R,r[6]=o*p+l*E+h*_,r[1]=c*S+u*M+g*C,r[4]=c*f+u*I+g*R,r[7]=c*p+u*E+g*_,r[2]=a*S+m*M+x*C,r[5]=a*f+m*I+x*R,r[8]=a*p+m*E+x*_,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],u=e[8];return t*o*u-t*l*c-i*r*u+i*l*h+s*r*c-s*o*h}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],u=e[8],g=u*o-l*c,a=l*h-u*r,m=c*r-o*h,x=t*g+i*a+s*m;if(x===0)return this.set(0,0,0,0,0,0,0,0,0);let S=1/x;return e[0]=g*S,e[1]=(s*c-u*i)*S,e[2]=(l*i-s*o)*S,e[3]=a*S,e[4]=(u*t-s*h)*S,e[5]=(s*r-l*t)*S,e[6]=m*S,e[7]=(i*h-c*t)*S,e[8]=(o*t-i*r)*S,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,l){let h=Math.cos(r),c=Math.sin(r);return this.set(i*h,i*c,-i*(h*o+c*l)+o+e,-s*c,s*h,-s*(-c*o+h*l)+l+t,0,0,1),this}scale(e,t){return br("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(Ec.makeScale(e,t)),this}rotate(e){return br("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(Ec.makeRotation(-e)),this}translate(e,t){return br("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(Ec.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},Ec=new $e,$d=new $e().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),qd=new $e().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Xg(){let n={enabled:!0,workingColorSpace:Ar,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===ft&&(s.r=vi(s.r),s.g=vi(s.g),s.b=vi(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===ft&&(s.r=ks(s.r),s.g=ks(s.g),s.b=ks(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===Ti?Er:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[o].fromXYZ).multiply(this.spaces[r].toXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],i=[.3127,.329];return n.define({[Ar]:{primaries:e,whitePoint:i,transfer:Er,toXYZ:$d,fromXYZ:qd,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:an},outputColorSpaceConfig:{drawingBufferColorSpace:an}},[an]:{primaries:e,whitePoint:i,transfer:ft,toXYZ:$d,fromXYZ:qd,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:an}}}),n}var st=Xg();function vi(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function ks(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Es,pa=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let i;if(e instanceof HTMLCanvasElement)i=e;else{Es===void 0&&(Es=Tr("canvas")),Es.width=e.width,Es.height=e.height;let s=Es.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),i=Es}return i.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Tr("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=vi(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(vi(t[i]/255)*255):t[i]=vi(t[i]);return{data:t,width:e.width,height:e.height}}else return ke("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},$g=0,Ws=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:$g++}),this.uuid=er(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width||0,t.height||0,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,l=s.length;o<l;o++)s[o].isDataTexture?r.push(Tc(s[o].image)):r.push(Tc(s[o]))}else r=Tc(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function Tc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?pa.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(ke("Texture: Unable to serialize Texture."),{})}var qg=0,Rc=new V,gn=class n extends qn{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=si,s=si,r=hn,o=Ai,l=Kn,h=xn,c=n.DEFAULT_ANISOTROPY,u=Ti){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:qg++}),this.uuid=er(),this.name="",this.source=new Ws(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=l,this.internalFormat=null,this.type=h,this.offset=new Xe(0,0),this.repeat=new Xe(1,1),this.center=new Xe(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new $e,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Rc).x}get height(){return this.source.getSize(Rc).y}get depth(){return this.source.getSize(Rc).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let i=e[t];if(i===void 0){ke(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){ke(`Texture.setValues(): property '${t}' does not exist.`);continue}s&&i&&s.isVector2&&i.isVector2||s&&i&&s.isVector3&&i.isVector3||s&&i&&s.isMatrix3&&i.isMatrix3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==fh)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case ua:e.x=e.x-Math.floor(e.x);break;case si:e.x=e.x<0?0:1;break;case da:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case ua:e.y=e.y-Math.floor(e.y);break;case si:e.y=e.y<0?0:1;break;case da:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};gn.DEFAULT_IMAGE=null;gn.DEFAULT_MAPPING=fh;gn.DEFAULT_ANISOTROPY=1;var St=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,i=0,s=1){this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,h=e.elements,c=h[0],u=h[4],g=h[8],a=h[1],m=h[5],x=h[9],S=h[2],f=h[6],p=h[10];if(Math.abs(u-a)<.01&&Math.abs(g-S)<.01&&Math.abs(x-f)<.01){if(Math.abs(u+a)<.1&&Math.abs(g+S)<.1&&Math.abs(x+f)<.1&&Math.abs(c+m+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let I=(c+1)/2,E=(m+1)/2,C=(p+1)/2,R=(u+a)/4,_=(g+S)/4,w=(x+f)/4;return I>E&&I>C?I<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(I),s=R/i,r=_/i):E>C?E<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(E),i=R/s,r=w/s):C<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(C),i=_/r,s=w/r),this.set(i,s,r,t),this}let M=Math.sqrt((f-x)*(f-x)+(g-S)*(g-S)+(a-u)*(a-u));return Math.abs(M)<.001&&(M=1),this.x=(f-x)/M,this.y=(g-S)/M,this.z=(a-u)/M,this.w=Math.acos((c+m+p-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=nt(this.x,e.x,t.x),this.y=nt(this.y,e.y,t.y),this.z=nt(this.z,e.z,t.z),this.w=nt(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=nt(this.x,e,t),this.y=nt(this.y,e,t),this.z=nt(this.z,e,t),this.w=nt(this.w,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(nt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},ma=class extends qn{constructor(e=1,t=1,i={}){super(),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:hn,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},i),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=i.depth,this.scissor=new St(0,0,e,t),this.scissorTest=!1,this.viewport=new St(0,0,e,t),this.textures=[];let s=i.count;for(let r=0;r<s;r++)this.textures[r]=new gn({width:e,height:t,depth:i.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(i),this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveColorBuffer=i.resolveColorBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.storeMultisampledColorBuffer=i.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=i.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=i.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=i.depthTexture,this.samples=i.samples,this.multiview=i.multiview,this.useArrayDepthTexture=i.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:hn,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let i=0;i<this.textures.length;i++)this.textures[i].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,i=1){if(this.width!==e||this.height!==t||this.depth!==i){this.width=e,this.height=t,this.depth=i;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=i,this.textures[s].isData3DTexture!==!0&&(this.textures[s].isArrayTexture=this.textures[s].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,i=e.textures.length;t<i;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let s=Object.assign({},e.textures[t].image);this.textures[t].source=new Ws(s)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},Cn=class extends ma{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Rr=class extends gn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=qt,this.minFilter=qt,this.wrapR=si,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var ga=class extends gn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=qt,this.minFilter=qt,this.wrapR=si,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var bt=class n{static{this.prototype.isMatrix4=!0}constructor(e,t,i,s,r,o,l,h,c,u,g,a,m,x,S,f){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,l,h,c,u,g,a,m,x,S,f)}set(e,t,i,s,r,o,l,h,c,u,g,a,m,x,S,f){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=s,p[1]=r,p[5]=o,p[9]=l,p[13]=h,p[2]=c,p[6]=u,p[10]=g,p[14]=a,p[3]=m,p[7]=x,p[11]=S,p[15]=f,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),i.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this)}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,i=e.elements,s=1/Ts.setFromMatrixColumn(e,0).length(),r=1/Ts.setFromMatrixColumn(e,1).length(),o=1/Ts.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),l=Math.sin(i),h=Math.cos(s),c=Math.sin(s),u=Math.cos(r),g=Math.sin(r);if(e.order==="XYZ"){let a=o*u,m=o*g,x=l*u,S=l*g;t[0]=h*u,t[4]=-h*g,t[8]=c,t[1]=m+x*c,t[5]=a-S*c,t[9]=-l*h,t[2]=S-a*c,t[6]=x+m*c,t[10]=o*h}else if(e.order==="YXZ"){let a=h*u,m=h*g,x=c*u,S=c*g;t[0]=a+S*l,t[4]=x*l-m,t[8]=o*c,t[1]=o*g,t[5]=o*u,t[9]=-l,t[2]=m*l-x,t[6]=S+a*l,t[10]=o*h}else if(e.order==="ZXY"){let a=h*u,m=h*g,x=c*u,S=c*g;t[0]=a-S*l,t[4]=-o*g,t[8]=x+m*l,t[1]=m+x*l,t[5]=o*u,t[9]=S-a*l,t[2]=-o*c,t[6]=l,t[10]=o*h}else if(e.order==="ZYX"){let a=o*u,m=o*g,x=l*u,S=l*g;t[0]=h*u,t[4]=x*c-m,t[8]=a*c+S,t[1]=h*g,t[5]=S*c+a,t[9]=m*c-x,t[2]=-c,t[6]=l*h,t[10]=o*h}else if(e.order==="YZX"){let a=o*h,m=o*c,x=l*h,S=l*c;t[0]=h*u,t[4]=S-a*g,t[8]=x*g+m,t[1]=g,t[5]=o*u,t[9]=-l*u,t[2]=-c*u,t[6]=m*g+x,t[10]=a-S*g}else if(e.order==="XZY"){let a=o*h,m=o*c,x=l*h,S=l*c;t[0]=h*u,t[4]=-g,t[8]=c*u,t[1]=a*g+S,t[5]=o*u,t[9]=m*g-x,t[2]=x*g-m,t[6]=l*u,t[10]=S*g+a}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(Yg,e,Zg)}lookAt(e,t,i){let s=this.elements;return An.subVectors(e,t),An.lengthSq()===0&&(An.z=1),An.normalize(),Di.crossVectors(i,An),Di.lengthSq()===0&&(Math.abs(i.z)===1?An.x+=1e-4:An.z+=1e-4,An.normalize(),Di.crossVectors(i,An)),Di.normalize(),No.crossVectors(An,Di),s[0]=Di.x,s[4]=No.x,s[8]=An.x,s[1]=Di.y,s[5]=No.y,s[9]=An.y,s[2]=Di.z,s[6]=No.z,s[10]=An.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],l=i[4],h=i[8],c=i[12],u=i[1],g=i[5],a=i[9],m=i[13],x=i[2],S=i[6],f=i[10],p=i[14],M=i[3],I=i[7],E=i[11],C=i[15],R=s[0],_=s[4],w=s[8],$=s[12],O=s[1],B=s[5],Z=s[9],K=s[13],P=s[2],q=s[6],te=s[10],F=s[14],ie=s[3],H=s[7],re=s[11],ee=s[15];return r[0]=o*R+l*O+h*P+c*ie,r[4]=o*_+l*B+h*q+c*H,r[8]=o*w+l*Z+h*te+c*re,r[12]=o*$+l*K+h*F+c*ee,r[1]=u*R+g*O+a*P+m*ie,r[5]=u*_+g*B+a*q+m*H,r[9]=u*w+g*Z+a*te+m*re,r[13]=u*$+g*K+a*F+m*ee,r[2]=x*R+S*O+f*P+p*ie,r[6]=x*_+S*B+f*q+p*H,r[10]=x*w+S*Z+f*te+p*re,r[14]=x*$+S*K+f*F+p*ee,r[3]=M*R+I*O+E*P+C*ie,r[7]=M*_+I*B+E*q+C*H,r[11]=M*w+I*Z+E*te+C*re,r[15]=M*$+I*K+E*F+C*ee,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],l=e[5],h=e[9],c=e[13],u=e[2],g=e[6],a=e[10],m=e[14],x=e[3],S=e[7],f=e[11],p=e[15],M=h*m-c*a,I=l*m-c*g,E=l*a-h*g,C=o*m-c*u,R=o*a-h*u,_=o*g-l*u;return t*(S*M-f*I+p*E)-i*(x*M-f*C+p*R)+s*(x*I-S*C+p*_)-r*(x*E-S*R+f*_)}determinantAffine(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[1],o=e[5],l=e[9],h=e[2],c=e[6],u=e[10];return t*(o*u-l*c)-i*(r*u-l*h)+s*(r*c-o*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],u=e[8],g=e[9],a=e[10],m=e[11],x=e[12],S=e[13],f=e[14],p=e[15],M=t*l-i*o,I=t*h-s*o,E=t*c-r*o,C=i*h-s*l,R=i*c-r*l,_=s*c-r*h,w=u*S-g*x,$=u*f-a*x,O=u*p-m*x,B=g*f-a*S,Z=g*p-m*S,K=a*p-m*f,P=M*K-I*Z+E*B+C*O-R*$+_*w;if(P===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let q=1/P;return e[0]=(l*K-h*Z+c*B)*q,e[1]=(s*Z-i*K-r*B)*q,e[2]=(S*_-f*R+p*C)*q,e[3]=(a*R-g*_-m*C)*q,e[4]=(h*O-o*K-c*$)*q,e[5]=(t*K-s*O+r*$)*q,e[6]=(f*E-x*_-p*I)*q,e[7]=(u*_-a*E+m*I)*q,e[8]=(o*Z-l*O+c*w)*q,e[9]=(i*O-t*Z-r*w)*q,e[10]=(x*R-S*E+p*M)*q,e[11]=(g*E-u*R-m*M)*q,e[12]=(l*$-o*B-h*w)*q,e[13]=(t*B-i*$+s*w)*q,e[14]=(S*I-x*C-f*M)*q,e[15]=(u*C-g*I+a*M)*q,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,l=e.y,h=e.z,c=r*o,u=r*l;return this.set(c*o+i,c*l-s*h,c*h+s*l,0,c*l+s*h,u*l+i,u*h-s*o,0,c*h-s*l,u*h+s*o,r*h*h+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,l=t._z,h=t._w,c=r+r,u=o+o,g=l+l,a=r*c,m=r*u,x=r*g,S=o*u,f=o*g,p=l*g,M=h*c,I=h*u,E=h*g,C=i.x,R=i.y,_=i.z;return s[0]=(1-(S+p))*C,s[1]=(m+E)*C,s[2]=(x-I)*C,s[3]=0,s[4]=(m-E)*R,s[5]=(1-(a+p))*R,s[6]=(f+M)*R,s[7]=0,s[8]=(x+I)*_,s[9]=(f-M)*_,s[10]=(1-(a+S))*_,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements;e.x=s[12],e.y=s[13],e.z=s[14];let r=this.determinantAffine();if(r===0)return i.set(1,1,1),t.identity(),this;let o=Ts.set(s[0],s[1],s[2]).length(),l=Ts.set(s[4],s[5],s[6]).length(),h=Ts.set(s[8],s[9],s[10]).length();r<0&&(o=-o),Wn.copy(this);let c=1/o,u=1/l,g=1/h;return Wn.elements[0]*=c,Wn.elements[1]*=c,Wn.elements[2]*=c,Wn.elements[4]*=u,Wn.elements[5]*=u,Wn.elements[6]*=u,Wn.elements[8]*=g,Wn.elements[9]*=g,Wn.elements[10]*=g,t.setFromRotationMatrix(Wn),i.x=o,i.y=l,i.z=h,this}makePerspective(e,t,i,s,r,o,l=Nn,h=!1){let c=this.elements,u=2*r/(t-e),g=2*r/(i-s),a=(t+e)/(t-e),m=(i+s)/(i-s),x,S;if(h)x=r/(o-r),S=o*r/(o-r);else if(l===Nn)x=-(o+r)/(o-r),S=-2*o*r/(o-r);else if(l===Vs)x=-o/(o-r),S=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+l);return c[0]=u,c[4]=0,c[8]=a,c[12]=0,c[1]=0,c[5]=g,c[9]=m,c[13]=0,c[2]=0,c[6]=0,c[10]=x,c[14]=S,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,i,s,r,o,l=Nn,h=!1){let c=this.elements,u=2/(t-e),g=2/(i-s),a=-(t+e)/(t-e),m=-(i+s)/(i-s),x,S;if(h)x=1/(o-r),S=o/(o-r);else if(l===Nn)x=-2/(o-r),S=-(o+r)/(o-r);else if(l===Vs)x=-1/(o-r),S=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+l);return c[0]=u,c[4]=0,c[8]=0,c[12]=a,c[1]=0,c[5]=g,c[9]=0,c[13]=m,c[2]=0,c[6]=0,c[10]=x,c[14]=S,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Ts=new V,Wn=new bt,Yg=new V(0,0,0),Zg=new V(1,1,1),Di=new V,No=new V,An=new V,Yd=new bt,Zd=new Rn,Si=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],l=s[8],h=s[1],c=s[5],u=s[9],g=s[2],a=s[6],m=s[10];switch(t){case"XYZ":this._y=Math.asin(nt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-u,m),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(a,c),this._z=0);break;case"YXZ":this._x=Math.asin(-nt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(l,m),this._z=Math.atan2(h,c)):(this._y=Math.atan2(-g,r),this._z=0);break;case"ZXY":this._x=Math.asin(nt(a,-1,1)),Math.abs(a)<.9999999?(this._y=Math.atan2(-g,m),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(h,r));break;case"ZYX":this._y=Math.asin(-nt(g,-1,1)),Math.abs(g)<.9999999?(this._x=Math.atan2(a,m),this._z=Math.atan2(h,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(nt(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-g,r)):(this._x=0,this._y=Math.atan2(l,m));break;case"XZY":this._z=Math.asin(-nt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(a,c),this._y=Math.atan2(l,r)):(this._x=Math.atan2(-u,m),this._y=0);break;default:ke("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Yd.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Yd,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Zd.setFromEuler(this),this.setFromQuaternion(Zd,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Si.DEFAULT_ORDER="XYZ";var Cr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},Jg=0,Jd=new V,Rs=new Rn,mi=new bt,Uo=new V,gr=new V,Kg=new V,jg=new Rn,Kd=new V(1,0,0),jd=new V(0,1,0),Qd=new V(0,0,1),ef={type:"added"},Qg={type:"removed"},Cs={type:"childadded",child:null},Cc={type:"childremoved",child:null},Ft=class n extends qn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Jg++}),this.uuid=er(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new V,t=new Si,i=new Rn,s=new V(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new bt},normalMatrix:{value:new $e}}),this.matrix=new bt,this.matrixWorld=new bt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Cr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Rs.setFromAxisAngle(e,t),this.quaternion.multiply(Rs),this}rotateOnWorldAxis(e,t){return Rs.setFromAxisAngle(e,t),this.quaternion.premultiply(Rs),this}rotateX(e){return this.rotateOnAxis(Kd,e)}rotateY(e){return this.rotateOnAxis(jd,e)}rotateZ(e){return this.rotateOnAxis(Qd,e)}translateOnAxis(e,t){return Jd.copy(e).applyQuaternion(this.quaternion),this.position.add(Jd.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Kd,e)}translateY(e){return this.translateOnAxis(jd,e)}translateZ(e){return this.translateOnAxis(Qd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(mi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Uo.copy(e):Uo.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),gr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?mi.lookAt(gr,Uo,this.up):mi.lookAt(Uo,gr,this.up),this.quaternion.setFromRotationMatrix(mi),s&&(mi.extractRotation(s.matrixWorld),Rs.setFromRotationMatrix(mi),this.quaternion.premultiply(Rs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(We("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(ef),Cs.child=e,this.dispatchEvent(Cs),Cs.child=null):We("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Qg),Cc.child=e,this.dispatchEvent(Cc),Cc.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),mi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),mi.multiply(e.parent.matrixWorld)),e.applyMatrix4(mi),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(ef),Cs.child=e,this.dispatchEvent(Cs),Cs.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(gr,e,Kg),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(gr,jg,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,i=e.y,s=e.z,r=this.matrix.elements;r[12]+=t-r[0]*t-r[4]*i-r[8]*s,r[13]+=i-r[1]*t-r[5]*i-r[9]*s,r[14]+=s-r[2]*t-r[6]*i-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].updateMatrixWorld(e)}updateWorldMatrix(e,t,i=!1){let s=this.parent;if(e===!0&&s!==null&&s.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||i)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,i=!0),t===!0){let r=this.children;for(let o=0,l=r.length;o<l;o++)r[o].updateWorldMatrix(!1,!0,i)}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(l=>({...l,boundingBox:l.boundingBox?l.boundingBox.toJSON():void 0,boundingSphere:l.boundingSphere?l.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(l=>({...l})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(e),s.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(l,h){return l[h.uuid]===void 0&&(l[h.uuid]=h.toJSON(e)),h.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let l=this.geometry.parameters;if(l!==void 0&&l.shapes!==void 0){let h=l.shapes;if(Array.isArray(h))for(let c=0,u=h.length;c<u;c++){let g=h[c];r(e.shapes,g)}else r(e.shapes,h)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let l=[];for(let h=0,c=this.material.length;h<c;h++)l.push(r(e.materials,this.material[h]));s.material=l}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let l=0;l<this.children.length;l++)s.children.push(this.children[l].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let l=0;l<this.animations.length;l++){let h=this.animations[l];s.animations.push(r(e.animations,h))}}if(t){let l=o(e.geometries),h=o(e.materials),c=o(e.textures),u=o(e.images),g=o(e.shapes),a=o(e.skeletons),m=o(e.animations),x=o(e.nodes);l.length>0&&(i.geometries=l),h.length>0&&(i.materials=h),c.length>0&&(i.textures=c),u.length>0&&(i.images=u),g.length>0&&(i.shapes=g),a.length>0&&(i.skeletons=a),m.length>0&&(i.animations=m),x.length>0&&(i.nodes=x)}return i.object=s,i;function o(l){let h=[];for(let c in l){let u=l[c];delete u.metadata,h.push(u)}return h}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};Ft.DEFAULT_UP=new V(0,1,0);Ft.DEFAULT_MATRIX_AUTO_UPDATE=!0;Ft.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var as=class extends Ft{constructor(){super(),this.isGroup=!0,this.type="Group"}},e_={type:"move"},Xs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new as,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new as,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new V,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new V),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new as,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new V,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new V,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,l=this._targetRay,h=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let S of e.hand.values()){let f=t.getJointPose(S,i),p=this._getHandJoint(c,S);f!==null&&(p.matrix.fromArray(f.transform.matrix),p.matrix.decompose(p.position,p.quaternion,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=f.radius),p.visible=f!==null}let u=c.joints["index-finger-tip"],g=c.joints["thumb-tip"],a=u.position.distanceTo(g.position),m=.02,x=.005;c.inputState.pinching&&a>m+x?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&a<=m-x&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else h!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(h.matrix.fromArray(r.transform.matrix),h.matrix.decompose(h.position,h.quaternion,h.scale),h.matrixWorldNeedsUpdate=!0,r.linearVelocity?(h.hasLinearVelocity=!0,h.linearVelocity.copy(r.linearVelocity)):h.hasLinearVelocity=!1,r.angularVelocity?(h.hasAngularVelocity=!0,h.angularVelocity.copy(r.angularVelocity)):h.hasAngularVelocity=!1,h.eventsEnabled&&h.dispatchEvent({type:"gripUpdated",data:e,target:this})));l!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(l.matrix.fromArray(s.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,s.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(s.linearVelocity)):l.hasLinearVelocity=!1,s.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(s.angularVelocity)):l.hasAngularVelocity=!1,this.dispatchEvent(e_)))}return l!==null&&(l.visible=s!==null),h!==null&&(h.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new as;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},ip={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Ni={h:0,s:0,l:0},Oo={h:0,s:0,l:0};function Pc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var it=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=an){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,st.colorSpaceToWorking(this,t),this}setRGB(e,t,i,s=st.workingColorSpace){return this.r=e,this.g=t,this.b=i,st.colorSpaceToWorking(this,s),this}setHSL(e,t,i,s=st.workingColorSpace){if(e=Eh(e,1),t=nt(t,0,1),i=nt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Pc(o,r,e+1/3),this.g=Pc(o,r,e),this.b=Pc(o,r,e-1/3)}return st.colorSpaceToWorking(this,s),this}setStyle(e,t=an){function i(r){r!==void 0&&parseFloat(r)<1&&ke("Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],l=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,t);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:ke("Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);ke("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=an){let i=ip[e.toLowerCase()];return i!==void 0?this.setHex(i,t):ke("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=vi(e.r),this.g=vi(e.g),this.b=vi(e.b),this}copyLinearToSRGB(e){return this.r=ks(e.r),this.g=ks(e.g),this.b=ks(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=an){return st.workingToColorSpace(Qt.copy(this),e),Math.round(nt(Qt.r*255,0,255))*65536+Math.round(nt(Qt.g*255,0,255))*256+Math.round(nt(Qt.b*255,0,255))}getHexString(e=an){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=st.workingColorSpace){st.workingToColorSpace(Qt.copy(this),t);let i=Qt.r,s=Qt.g,r=Qt.b,o=Math.max(i,s,r),l=Math.min(i,s,r),h,c,u=(l+o)/2;if(l===o)h=0,c=0;else{let g=o-l;switch(c=u<=.5?g/(o+l):g/(2-o-l),o){case i:h=(s-r)/g+(s<r?6:0);break;case s:h=(r-i)/g+2;break;case r:h=(i-s)/g+4;break}h/=6}return e.h=h,e.s=c,e.l=u,e}getRGB(e,t=st.workingColorSpace){return st.workingToColorSpace(Qt.copy(this),t),e.r=Qt.r,e.g=Qt.g,e.b=Qt.b,e}getStyle(e=an){st.workingToColorSpace(Qt.copy(this),e);let t=Qt.r,i=Qt.g,s=Qt.b;return e!==an?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Ni),this.setHSL(Ni.h+e,Ni.s+t,Ni.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Ni),e.getHSL(Oo);let i=Mr(Ni.h,Oo.h,t),s=Mr(Ni.s,Oo.s,t),r=Mr(Ni.l,Oo.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Qt=new it;it.NAMES=ip;var Pr=class extends Ft{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Si,this.environmentIntensity=1,this.environmentRotation=new Si,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background!==null?e.background.clone():null,this.environment=e.environment!==null?e.environment.clone():null,this.fog=e.fog!==null?e.fog.clone():null,this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial!==null?e.overrideMaterial.clone():null,this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},Xn=new V,gi=new V,Ic=new V,_i=new V,Ps=new V,Is=new V,tf=new V,Lc=new V,Dc=new V,Nc=new V,Uc=new St,Oc=new St,Fc=new St,Bi=class n{constructor(e=new V,t=new V,i=new V){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),Xn.subVectors(e,t),s.cross(Xn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){Xn.subVectors(s,t),gi.subVectors(i,t),Ic.subVectors(e,t);let o=Xn.dot(Xn),l=Xn.dot(gi),h=Xn.dot(Ic),c=gi.dot(gi),u=gi.dot(Ic),g=o*c-l*l;if(g===0)return r.set(0,0,0),null;let a=1/g,m=(c*h-l*u)*a,x=(o*u-l*h)*a;return r.set(1-m-x,x,m)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,_i)===null?!1:_i.x>=0&&_i.y>=0&&_i.x+_i.y<=1}static getInterpolation(e,t,i,s,r,o,l,h){return this.getBarycoord(e,t,i,s,_i)===null?(h.x=0,h.y=0,"z"in h&&(h.z=0),"w"in h&&(h.w=0),null):(h.setScalar(0),h.addScaledVector(r,_i.x),h.addScaledVector(o,_i.y),h.addScaledVector(l,_i.z),h)}static getInterpolatedAttribute(e,t,i,s,r,o){return Uc.setScalar(0),Oc.setScalar(0),Fc.setScalar(0),Uc.fromBufferAttribute(e,t),Oc.fromBufferAttribute(e,i),Fc.fromBufferAttribute(e,s),o.setScalar(0),o.addScaledVector(Uc,r.x),o.addScaledVector(Oc,r.y),o.addScaledVector(Fc,r.z),o}static isFrontFacing(e,t,i,s){return Xn.subVectors(i,t),gi.subVectors(e,t),Xn.cross(gi).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Xn.subVectors(this.c,this.b),gi.subVectors(this.a,this.b),Xn.cross(gi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,l;Ps.subVectors(s,i),Is.subVectors(r,i),Lc.subVectors(e,i);let h=Ps.dot(Lc),c=Is.dot(Lc);if(h<=0&&c<=0)return t.copy(i);Dc.subVectors(e,s);let u=Ps.dot(Dc),g=Is.dot(Dc);if(u>=0&&g<=u)return t.copy(s);let a=h*g-u*c;if(a<=0&&h>=0&&u<=0&&h-u>0)return o=h/(h-u),t.copy(i).addScaledVector(Ps,o);Nc.subVectors(e,r);let m=Ps.dot(Nc),x=Is.dot(Nc);if(x>=0&&m<=x)return t.copy(r);let S=m*c-h*x;if(S<=0&&c>=0&&x<=0)return l=c/(c-x),t.copy(i).addScaledVector(Is,l);let f=u*x-m*g;if(f<=0&&g-u>=0&&m-x>=0)return tf.subVectors(r,s),l=(g-u)/(g-u+(m-x)),t.copy(s).addScaledVector(tf,l);let p=1/(f+S+a);return o=S*p,l=a*p,t.copy(i).addScaledVector(Ps,o).addScaledVector(Is,l)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},ki=class{constructor(e=new V(1/0,1/0,1/0),t=new V(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint($n.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint($n.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=$n.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let o=0,l=r.count;o<l;o++)e.isMesh===!0?e.getVertexPosition(o,$n):$n.fromBufferAttribute(r,o),$n.applyMatrix4(e.matrixWorld),this.expandByPoint($n);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Fo.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Fo.copy(i.boundingBox)),Fo.applyMatrix4(e.matrixWorld),this.union(Fo)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,$n),$n.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(_r),Bo.subVectors(this.max,_r),Ls.subVectors(e.a,_r),Ds.subVectors(e.b,_r),Ns.subVectors(e.c,_r),Ui.subVectors(Ds,Ls),Oi.subVectors(Ns,Ds),is.subVectors(Ls,Ns);let t=[0,-Ui.z,Ui.y,0,-Oi.z,Oi.y,0,-is.z,is.y,Ui.z,0,-Ui.x,Oi.z,0,-Oi.x,is.z,0,-is.x,-Ui.y,Ui.x,0,-Oi.y,Oi.x,0,-is.y,is.x,0];return!Bc(t,Ls,Ds,Ns,Bo)||(t=[1,0,0,0,1,0,0,0,1],!Bc(t,Ls,Ds,Ns,Bo))?!1:(ko.crossVectors(Ui,Oi),t=[ko.x,ko.y,ko.z],Bc(t,Ls,Ds,Ns,Bo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,$n).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize($n).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(xi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),xi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),xi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),xi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),xi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),xi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),xi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),xi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(xi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},xi=[new V,new V,new V,new V,new V,new V,new V,new V],$n=new V,Fo=new ki,Ls=new V,Ds=new V,Ns=new V,Ui=new V,Oi=new V,is=new V,_r=new V,Bo=new V,ko=new V,ss=new V;function Bc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){ss.fromArray(n,r);let l=s.x*Math.abs(ss.x)+s.y*Math.abs(ss.y)+s.z*Math.abs(ss.z),h=e.dot(ss),c=t.dot(ss),u=i.dot(ss);if(Math.max(-Math.max(h,c,u),Math.min(h,c,u))>l)return!1}return!0}var Ot=new V,zo=new Xe,t_=0,cn=class extends qn{constructor(e,t,i=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:t_++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Jf,this.updateRanges=[],this.gpuType=Zn,this.version=0,this._normalizationScale=e!==void 0?Rh(e):void 0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)zo.fromBufferAttribute(this,t),zo.applyMatrix3(e),this.setXY(t,zo.x,zo.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Ot.fromBufferAttribute(this,t),Ot.applyMatrix3(e),this.setXYZ(t,Ot.x,Ot.y,Ot.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Ot.fromBufferAttribute(this,t),Ot.applyMatrix4(e),this.setXYZ(t,Ot.x,Ot.y,Ot.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Ot.fromBufferAttribute(this,t),Ot.applyNormalMatrix(e),this.setXYZ(t,Ot.x,Ot.y,Ot.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Ot.fromBufferAttribute(this,t),Ot.transformDirection(e),this.setXYZ(t,Ot.x,Ot.y,Ot.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=this._denormalize(i)),i}setComponent(e,t,i){return this.normalized&&(i=this._normalize(i)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),s=this._normalize(s)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),s=this._normalize(s),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(e){let t=this._normalizationScale;return t!==void 0?Math.max(e/t,-1):tp(e,this.array)}_normalize(e){let t=this._normalizationScale;return t!==void 0?Math.round(e*t):np(e,this.array)}};var Ir=class extends cn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Lr=class extends cn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var mn=class extends cn{constructor(e,t,i){super(new Float32Array(e),t,i)}},n_=new ki,xr=new V,kc=new V,ls=class{constructor(e=new V,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):n_.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;xr.subVectors(e,this.center);let t=xr.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(xr,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(kc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(xr.copy(e.center).add(kc)),this.expandByPoint(xr.copy(e.center).sub(kc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},i_=0,Dn=new bt,zc=new Ft,Us=new V,En=new ki,yr=new ki,$t=new V,_n=class n extends qn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:i_++}),this.uuid=er(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Rg(e)?Lr:Ir)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new $e().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return Dn.makeRotationFromQuaternion(e),this.applyMatrix4(Dn),this}rotateX(e){return Dn.makeRotationX(e),this.applyMatrix4(Dn),this}rotateY(e){return Dn.makeRotationY(e),this.applyMatrix4(Dn),this}rotateZ(e){return Dn.makeRotationZ(e),this.applyMatrix4(Dn),this}translate(e,t,i){return Dn.makeTranslation(e,t,i),this.applyMatrix4(Dn),this}scale(e,t,i){return Dn.makeScale(e,t,i),this.applyMatrix4(Dn),this}lookAt(e){return zc.lookAt(e),zc.updateMatrix(),this.applyMatrix4(zc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Us).negate(),this.translate(Us.x,Us.y,Us.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let i=[];for(let s=0,r=e.length;s<r;s++){let o=e[s];i.push(o.x,o.y,o.z||0)}this.setAttribute("position",new mn(i,3))}else{let i=Math.min(e.length,t.count);for(let s=0;s<i;s++){let r=e[s];t.setXYZ(s,r.x,r.y,r.z||0)}e.length>t.count&&ke("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ki);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){We("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new V(-1/0,-1/0,-1/0),new V(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];En.setFromBufferAttribute(r),this.morphTargetsRelative?($t.addVectors(this.boundingBox.min,En.min),this.boundingBox.expandByPoint($t),$t.addVectors(this.boundingBox.max,En.max),this.boundingBox.expandByPoint($t)):(this.boundingBox.expandByPoint(En.min),this.boundingBox.expandByPoint(En.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&We('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new ls);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){We("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new V,1/0);return}if(e){let i=this.boundingSphere.center;if(En.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let l=t[r];yr.setFromBufferAttribute(l),this.morphTargetsRelative?($t.addVectors(En.min,yr.min),En.expandByPoint($t),$t.addVectors(En.max,yr.max),En.expandByPoint($t)):(En.expandByPoint(yr.min),En.expandByPoint(yr.max))}En.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)$t.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared($t));if(t)for(let r=0,o=t.length;r<o;r++){let l=t[r],h=this.morphTargetsRelative;for(let c=0,u=l.count;c<u;c++)$t.fromBufferAttribute(l,c),h&&(Us.fromBufferAttribute(e,c),$t.add(Us)),s=Math.max(s,i.distanceToSquared($t))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&We('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){We("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=t.position,s=t.normal,r=t.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==i.count)&&(o=new cn(new Float32Array(4*i.count),4),this.setAttribute("tangent",o));let l=[],h=[],c=new Uint8Array(i.count);for(let $=0;$<i.count;$++)l[$]=new V,h[$]=new V;let u=new V,g=new V,a=new V,m=new Xe,x=new Xe,S=new Xe,f=new V,p=new V;function M($,O,B){c[$]=c[O]=c[B]=1,u.fromBufferAttribute(i,$),g.fromBufferAttribute(i,O),a.fromBufferAttribute(i,B),m.fromBufferAttribute(r,$),x.fromBufferAttribute(r,O),S.fromBufferAttribute(r,B),g.sub(u),a.sub(u),x.sub(m),S.sub(m);let Z=1/(x.x*S.y-S.x*x.y);isFinite(Z)&&(f.copy(g).multiplyScalar(S.y).addScaledVector(a,-x.y).multiplyScalar(Z),p.copy(a).multiplyScalar(x.x).addScaledVector(g,-S.x).multiplyScalar(Z),l[$].add(f),l[O].add(f),l[B].add(f),h[$].add(p),h[O].add(p),h[B].add(p))}let I=this.groups;I.length===0&&(I=[{start:0,count:e.count}]);for(let $=0,O=I.length;$<O;++$){let B=I[$],Z=B.start,K=B.count;for(let P=Z,q=Z+K;P<q;P+=3)M(e.getX(P+0),e.getX(P+1),e.getX(P+2))}let E=new V,C=new V,R=new V,_=new V;function w($){R.fromBufferAttribute(s,$),_.copy(R);let O=l[$];E.copy(O),E.sub(R.multiplyScalar(R.dot(O))).normalize(),C.crossVectors(_,O);let Z=C.dot(h[$])<0?-1:1;o.setXYZW($,E.x,E.y,E.z,Z)}for(let $=0,O=i.count;$<O;++$)c[$]&&w($);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0||i.count!==t.count)i=new cn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let a=0,m=i.count;a<m;a++)i.setXYZ(a,0,0,0);let s=new V,r=new V,o=new V,l=new V,h=new V,c=new V,u=new V,g=new V;if(e)for(let a=0,m=e.count;a<m;a+=3){let x=e.getX(a+0),S=e.getX(a+1),f=e.getX(a+2);s.fromBufferAttribute(t,x),r.fromBufferAttribute(t,S),o.fromBufferAttribute(t,f),u.subVectors(o,r),g.subVectors(s,r),u.cross(g),l.fromBufferAttribute(i,x),h.fromBufferAttribute(i,S),c.fromBufferAttribute(i,f),l.add(u),h.add(u),c.add(u),i.setXYZ(x,l.x,l.y,l.z),i.setXYZ(S,h.x,h.y,h.z),i.setXYZ(f,c.x,c.y,c.z)}else for(let a=0,m=t.count;a<m;a+=3)s.fromBufferAttribute(t,a+0),r.fromBufferAttribute(t,a+1),o.fromBufferAttribute(t,a+2),u.subVectors(o,r),g.subVectors(s,r),u.cross(g),i.setXYZ(a+0,u.x,u.y,u.z),i.setXYZ(a+1,u.x,u.y,u.z),i.setXYZ(a+2,u.x,u.y,u.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)$t.fromBufferAttribute(e,t),$t.normalize(),e.setXYZ(t,$t.x,$t.y,$t.z)}toNonIndexed(){function e(l,h){let c=l.array,u=l.itemSize,g=l.normalized,a=new c.constructor(h.length*u),m=0,x=0;for(let S=0,f=h.length;S<f;S++){l.isInterleavedBufferAttribute?m=h[S]*l.data.stride+l.offset:m=h[S]*u;for(let p=0;p<u;p++)a[x++]=c[m++]}return new cn(a,u,g)}if(this.index===null)return ke("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let l in s){let h=s[l],c=e(h,i);t.setAttribute(l,c)}let r=this.morphAttributes;for(let l in r){let h=[],c=r[l];for(let u=0,g=c.length;u<g;u++){let a=c[u],m=e(a,i);h.push(m)}t.morphAttributes[l]=h}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let l=0,h=o.length;l<h;l++){let c=o[l];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let h=this.parameters;for(let c in h)h[c]!==void 0&&(e[c]=h[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let h in i){let c=i[h];e.data.attributes[h]=c.toJSON(e.data)}let s={},r=!1;for(let h in this.morphAttributes){let c=this.morphAttributes[h],u=[];for(let g=0,a=c.length;g<a;g++){let m=c[g];u.push(m.toJSON(e.data))}u.length>0&&(s[h]=u,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let l=this.boundingSphere;return l!==null&&(e.data.boundingSphere=l.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone());let s=e.attributes;for(let c in s){let u=s[c];this.setAttribute(c,u.clone(t))}let r=e.morphAttributes;for(let c in r){let u=[],g=r[c];for(let a=0,m=g.length;a<m;a++)u.push(g[a].clone(t));this.morphAttributes[c]=u}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,u=o.length;c<u;c++){let g=o[c];this.addGroup(g.start,g.count,g.materialIndex)}let l=e.boundingBox;l!==null&&(this.boundingBox=l.clone());let h=e.boundingSphere;return h!==null&&(this.boundingSphere=h.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}};var Vc=new V,s_=new V,r_=new $e,Tn=class{constructor(e=new V(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Vc.subVectors(i,t).cross(s_.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,i=!0){let s=e.delta(Vc),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let o=-(e.start.dot(this.normal)+this.constant)/r;return i===!0&&(o<0||o>1)?null:t.copy(e.start).addScaledVector(s,o)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||r_.getNormalMatrix(e),s=this.coplanarPoint(Vc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},o_=0,Mi=class extends qn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:o_++}),this.uuid=er(),this.name="",this.type="Material",this.blending=Ks,this.side=$i,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=ih,this.blendDst=sh,this.blendEquation=us,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new it(0,0,0),this.blendAlpha=0,this.depthFunc=zs,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Wf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ia,this.stencilZFail=ia,this.stencilZPass=ia,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){ke(`Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){ke(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector2&&i&&i.isVector2||s&&s.isEuler&&i&&i.isEuler||s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,i.blending=this.blending,i.side=this.side,i.shadowSide=this.shadowSide,i.vertexColors=this.vertexColors,i.opacity=this.opacity,i.transparent=this.transparent,i.blendSrc=this.blendSrc,i.blendDst=this.blendDst,i.blendEquation=this.blendEquation,i.blendSrcAlpha=this.blendSrcAlpha,i.blendDstAlpha=this.blendDstAlpha,i.blendEquationAlpha=this.blendEquationAlpha,i.blendColor=this.blendColor.getHex(),i.blendAlpha=this.blendAlpha,i.depthFunc=this.depthFunc,i.depthTest=this.depthTest,i.depthWrite=this.depthWrite,i.colorWrite=this.colorWrite,i.clipIntersection=this.clipIntersection,i.clipShadows=this.clipShadows,i.stencilWriteMask=this.stencilWriteMask,i.stencilFunc=this.stencilFunc,i.stencilRef=this.stencilRef,i.stencilFuncMask=this.stencilFuncMask,i.stencilFail=this.stencilFail,i.stencilZFail=this.stencilZFail,i.stencilZPass=this.stencilZPass,i.stencilWrite=this.stencilWrite,i.polygonOffset=this.polygonOffset,i.polygonOffsetFactor=this.polygonOffsetFactor,i.polygonOffsetUnits=this.polygonOffsetUnits,i.dithering=this.dithering,i.alphaTest=this.alphaTest,i.alphaHash=this.alphaHash,i.alphaToCoverage=this.alphaToCoverage,i.premultipliedAlpha=this.premultipliedAlpha,i.forceSinglePass=this.forceSinglePass,i.allowOverride=this.allowOverride,i.visible=this.visible,i.toneMapped=this.toneMapped,i.name=this.name,this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(i.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(i.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(i.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(i.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(i.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(i.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(i.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(i.clippingPlanes=this.clippingPlanes.map(r=>r.toJSON())),this.rotation!==void 0&&(i.rotation=this.rotation),this.depthPacking!==void 0&&(i.depthPacking=this.depthPacking),this.linewidth!==void 0&&(i.linewidth=this.linewidth),this.linecap!==void 0&&(i.linecap=this.linecap),this.linejoin!==void 0&&(i.linejoin=this.linejoin),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.wireframe!==void 0&&(i.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(i.flatShading=this.flatShading),this.fog!==void 0&&(i.fog=this.fog),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let l in r){let h=r[l];delete h.metadata,o.push(h)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new it().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(i=>new Tn().fromJSON(i))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let i=e.normalScale;Array.isArray(i)===!1&&(i=[i,i]),this.normalScale=new Xe().fromArray(i)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new Xe().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var yi=new V,Gc=new V,Vo=new V,Go=new V,cs=class{constructor(e=new V,t=new V(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,yi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=yi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(yi.copy(this.origin).addScaledVector(this.direction,t),yi.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){Gc.copy(e).add(t).multiplyScalar(.5),Vo.copy(t).sub(e).normalize(),Go.copy(this.origin).sub(Gc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Vo),l=Go.dot(this.direction),h=-Go.dot(Vo),c=Go.lengthSq(),u=Math.abs(1-o*o),g,a,m,x;if(u>0)if(g=o*h-l,a=o*l-h,x=r*u,g>=0)if(a>=-x)if(a<=x){let S=1/u;g*=S,a*=S,m=g*(g+o*a+2*l)+a*(o*g+a+2*h)+c}else a=r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;else a=-r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;else a<=-x?(g=Math.max(0,-(-o*r+l)),a=g>0?-r:Math.min(Math.max(-r,-h),r),m=-g*g+a*(a+2*h)+c):a<=x?(g=0,a=Math.min(Math.max(-r,-h),r),m=a*(a+2*h)+c):(g=Math.max(0,-(o*r+l)),a=g>0?r:Math.min(Math.max(-r,-h),r),m=-g*g+a*(a+2*h)+c);else a=o>0?-r:r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,g),s&&s.copy(Gc).addScaledVector(Vo,a),m}intersectSphere(e,t){if(e.radius<0)return null;yi.subVectors(e.center,this.origin);let i=yi.dot(this.direction),s=yi.dot(yi)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),l=i-o,h=i+o;return h<0?null:l<0?this.at(h,t):this.at(l,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,l,h,c=1/this.direction.x,u=1/this.direction.y,g=1/this.direction.z,a=this.origin;return c>=0?(i=(e.min.x-a.x)*c,s=(e.max.x-a.x)*c):(i=(e.max.x-a.x)*c,s=(e.min.x-a.x)*c),u>=0?(r=(e.min.y-a.y)*u,o=(e.max.y-a.y)*u):(r=(e.max.y-a.y)*u,o=(e.min.y-a.y)*u),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),g>=0?(l=(e.min.z-a.z)*g,h=(e.max.z-a.z)*g):(l=(e.max.z-a.z)*g,h=(e.min.z-a.z)*g),i>h||l>s)||((l>i||i!==i)&&(i=l),(h<s||s!==s)&&(s=h),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,yi)!==null}intersectTriangle(e,t,i,s,r){let o=this.origin,l=this.direction,h=l.x,c=l.y,u=l.z,g=e.x-o.x,a=e.y-o.y,m=e.z-o.z,x=t.x-o.x,S=t.y-o.y,f=t.z-o.z,p=i.x-o.x,M=i.y-o.y,I=i.z-o.z,E=Math.abs(h),C=Math.abs(c),R=Math.abs(u),_,w,$,O,B,Z,K,P,q,te,F,ie;if(E>=C&&E>=R?($=h,Z=g,q=x,ie=p,h>=0?(_=c,w=u,O=a,B=m,K=S,P=f,te=M,F=I):(_=u,w=c,O=m,B=a,K=f,P=S,te=I,F=M)):C>=R?($=c,Z=a,q=S,ie=M,c>=0?(_=u,w=h,O=m,B=g,K=f,P=x,te=I,F=p):(_=h,w=u,O=g,B=m,K=x,P=f,te=p,F=I)):($=u,Z=m,q=f,ie=I,u>=0?(_=h,w=c,O=g,B=a,K=x,P=S,te=p,F=M):(_=c,w=h,O=a,B=g,K=S,P=x,te=M,F=p)),$===0)return null;let H=_/$,re=w/$,ee=1/$,Re=O-H*Z,Fe=B-re*Z,j=K-H*q,ve=P-re*q,Te=te-H*ie,Ne=F-re*ie,we=Te*ve-Ne*j,Ge=Re*Ne-Fe*Te,gt=j*Fe-ve*Re;if(s){if(we<0||Ge<0||gt<0)return null}else if((we<0||Ge<0||gt<0)&&(we>0||Ge>0||gt>0))return null;let Be=we+Ge+gt;if(Be===0)return null;let ht=ee*(we*Z+Ge*q+gt*ie);return(Be>0?ht<0:ht>0)?null:this.at(ht/Be,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},_a=class extends Mi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new it(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Si,this.combine=rh,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},nf=new bt,rs=new cs,Ho=new ls,sf=new V,Wo=new V,Xo=new V,$o=new V,Hc=new V,qo=new V,rf=new V,Yo=new V,Un=class extends Ft{constructor(e=new _n,t=new _a){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let l=this.morphTargetInfluences;if(r&&l){qo.set(0,0,0);for(let h=0,c=r.length;h<c;h++){let u=l[h],g=r[h];u!==0&&(Hc.fromBufferAttribute(g,e),o?qo.addScaledVector(Hc,u):qo.addScaledVector(Hc.sub(t),u))}t.add(qo)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Ho.copy(i.boundingSphere),Ho.applyMatrix4(r),rs.copy(e.ray).recast(e.near),!(Ho.containsPoint(rs.origin)===!1&&(rs.intersectSphere(Ho,sf)===null||rs.origin.distanceToSquared(sf)>(e.far-e.near)**2))&&(nf.copy(r).invert(),rs.copy(e.ray).applyMatrix4(nf),!(i.boundingBox!==null&&rs.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,rs)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,l=r.index,h=r.attributes.position,c=r.attributes.uv,u=r.attributes.uv1,g=r.attributes.normal,a=r.groups,m=r.drawRange;if(l!==null)if(Array.isArray(o))for(let x=0,S=a.length;x<S;x++){let f=a[x],p=o[f.materialIndex],M=Math.max(f.start,m.start),I=Math.min(l.count,Math.min(f.start+f.count,m.start+m.count));for(let E=M,C=I;E<C;E+=3){let R=l.getX(E),_=l.getX(E+1),w=l.getX(E+2);s=Zo(this,p,e,i,c,u,g,R,_,w),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=f.materialIndex,t.push(s))}}else{let x=Math.max(0,m.start),S=Math.min(l.count,m.start+m.count);for(let f=x,p=S;f<p;f+=3){let M=l.getX(f),I=l.getX(f+1),E=l.getX(f+2);s=Zo(this,o,e,i,c,u,g,M,I,E),s&&(s.faceIndex=Math.floor(f/3),t.push(s))}}else if(h!==void 0)if(Array.isArray(o))for(let x=0,S=a.length;x<S;x++){let f=a[x],p=o[f.materialIndex],M=Math.max(f.start,m.start),I=Math.min(h.count,Math.min(f.start+f.count,m.start+m.count));for(let E=M,C=I;E<C;E+=3){let R=E,_=E+1,w=E+2;s=Zo(this,p,e,i,c,u,g,R,_,w),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=f.materialIndex,t.push(s))}}else{let x=Math.max(0,m.start),S=Math.min(h.count,m.start+m.count);for(let f=x,p=S;f<p;f+=3){let M=f,I=f+1,E=f+2;s=Zo(this,o,e,i,c,u,g,M,I,E),s&&(s.faceIndex=Math.floor(f/3),t.push(s))}}}};function a_(n,e,t,i,s,r,o,l){let h;if(e.side===un?h=i.intersectTriangle(o,r,s,!0,l):h=i.intersectTriangle(s,r,o,e.side===$i,l),h===null)return null;Yo.copy(l),Yo.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Yo);return c<t.near||c>t.far?null:{distance:c,point:Yo.clone(),object:n}}function Zo(n,e,t,i,s,r,o,l,h,c){n.getVertexPosition(l,Wo),n.getVertexPosition(h,Xo),n.getVertexPosition(c,$o);let u=a_(n,e,t,i,Wo,Xo,$o,rf);if(u){let g=new V;Bi.getBarycoord(rf,Wo,Xo,$o,g),s&&(u.uv=Bi.getInterpolatedAttribute(s,l,h,c,g,new Xe)),r&&(u.uv1=Bi.getInterpolatedAttribute(r,l,h,c,g,new Xe)),o&&(u.normal=Bi.getInterpolatedAttribute(o,l,h,c,g,new V),u.normal.dot(i.direction)>0&&u.normal.multiplyScalar(-1));let a={a:l,b:h,c,normal:new V,materialIndex:0};Bi.getNormal(Wo,Xo,$o,a.normal),u.face=a,u.barycoord=g}return u}var xa=class extends gn{constructor(e=null,t=1,i=1,s,r,o,l,h,c=qt,u=qt,g,a){super(null,o,l,h,c,u,s,r,g,a),this.isDataTexture=!0,this.image={data:e,width:t,height:i},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var os=new ls,l_=new Xe(.5,.5),Jo=new V,zi=class{constructor(e=new Tn,t=new Tn,i=new Tn,s=new Tn,r=new Tn,o=new Tn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let l=this.planes;return l[0].copy(e),l[1].copy(t),l[2].copy(i),l[3].copy(s),l[4].copy(r),l[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Nn,i=!1){let s=this.planes,r=e.elements,o=r[0],l=r[1],h=r[2],c=r[3],u=r[4],g=r[5],a=r[6],m=r[7],x=r[8],S=r[9],f=r[10],p=r[11],M=r[12],I=r[13],E=r[14],C=r[15];if(s[0].setComponents(c-o,m-u,p-x,C-M).normalize(),s[1].setComponents(c+o,m+u,p+x,C+M).normalize(),s[2].setComponents(c+l,m+g,p+S,C+I).normalize(),s[3].setComponents(c-l,m-g,p-S,C-I).normalize(),i)s[4].setComponents(h,a,f,E).normalize(),s[5].setComponents(c-h,m-a,p-f,C-E).normalize();else if(s[4].setComponents(c-h,m-a,p-f,C-E).normalize(),t===Nn)s[5].setComponents(c+h,m+a,p+f,C+E).normalize();else if(t===Vs)s[5].setComponents(h,a,f,E).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),os.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),os.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(os)}intersectsSprite(e){os.center.set(0,0,0);let t=l_.distanceTo(e.center);return os.radius=.7071067811865476+t,os.applyMatrix4(e.matrixWorld),this.intersectsSphere(os)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(Jo.x=s.normal.x>0?e.max.x:e.min.x,Jo.y=s.normal.y>0?e.max.y:e.min.y,Jo.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(Jo)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},of=new bt,ya=class n{constructor(){this.coordinateSystem=Nn,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,i=this._frustums;for(let s=0;s<t.length;s++){let r=t[s];of.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),i[s]===void 0&&(i[s]=new zi),i[s].setFromProjectionMatrix(of,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,i=e._frustums;for(let s=0;s<e._count;s++)t[s]===void 0&&(t[s]=new zi),t[s].copy(i[s]);return this._count=e._count,this}clone(){return new n().copy(this)}};var $s=class extends Mi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new it(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},va=new V,ba=new V,af=new bt,vr=new cs,Ko=new ls,Wc=new V,lf=new V,Sa=class extends Ft{constructor(e=new _n,t=new $s){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)va.fromBufferAttribute(t,s-1),ba.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=va.distanceTo(ba);e.setAttribute("lineDistance",new mn(i,1))}else ke("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Ko.copy(i.boundingSphere),Ko.applyMatrix4(s),Ko.radius+=r,e.ray.intersectsSphere(Ko)===!1)return;af.copy(s).invert(),vr.copy(e.ray).applyMatrix4(af);let l=r/((this.scale.x+this.scale.y+this.scale.z)/3),h=l*l,c=this.isLineSegments?2:1,u=i.index,a=i.attributes.position;if(u!==null){let m=Math.max(0,o.start),x=Math.min(u.count,o.start+o.count);for(let S=m,f=x-1;S<f;S+=c){let p=u.getX(S),M=u.getX(S+1),I=jo(this,e,vr,h,p,M,S);I&&t.push(I)}if(this.isLineLoop){let S=u.getX(x-1),f=u.getX(m),p=jo(this,e,vr,h,S,f,x-1);p&&t.push(p)}}else{let m=Math.max(0,o.start),x=Math.min(a.count,o.start+o.count);for(let S=m,f=x-1;S<f;S+=c){let p=jo(this,e,vr,h,S,S+1,S);p&&t.push(p)}if(this.isLineLoop){let S=jo(this,e,vr,h,x-1,m,x-1);S&&t.push(S)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}};function jo(n,e,t,i,s,r,o){let l=n.geometry.attributes.position;if(va.fromBufferAttribute(l,s),ba.fromBufferAttribute(l,r),t.distanceSqToSegment(va,ba,Wc,lf)>i)return;Wc.applyMatrix4(n.matrixWorld);let c=e.ray.origin.distanceTo(Wc);if(!(c<e.near||c>e.far))return{distance:c,point:lf.clone().applyMatrix4(n.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:n}}var cf=new V,hf=new V,Dr=class extends Sa{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[];for(let s=0,r=t.count;s<r;s+=2)cf.fromBufferAttribute(t,s),hf.fromBufferAttribute(t,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+cf.distanceTo(hf);e.setAttribute("lineDistance",new mn(i,1))}else ke("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Nr=class extends gn{constructor(e=[],t=ds,i,s,r,o,l,h,c,u){super(e,t,i,s,r,o,l,h,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}};var wi=class extends gn{constructor(e,t,i=Yn,s,r,o,l=qt,h=qt,c,u=bi,g=1){if(u!==bi&&u!==Ei)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let a={width:e,height:t,depth:g};super(a,s,r,o,l,h,u,i,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new Ws(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},Ur=class extends wi{constructor(e,t=Yn,i=ds,s,r,o=qt,l=qt,h,c=bi){let u={width:e,height:e,depth:1},g=[u,u,u,u,u,u];super(e,e,t,i,s,r,o,l,h,c),this.image=g,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},Or=class extends gn{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},qs=class n extends _n{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let l=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let h=[],c=[],u=[],g=[],a=0,m=0;x("z","y","x",-1,-1,i,t,e,o,r,0),x("z","y","x",1,-1,i,t,-e,o,r,1),x("x","z","y",1,1,e,i,t,s,o,2),x("x","z","y",1,-1,e,i,-t,s,o,3),x("x","y","z",1,-1,e,t,i,s,r,4),x("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(h),this.setAttribute("position",new mn(c,3)),this.setAttribute("normal",new mn(u,3)),this.setAttribute("uv",new mn(g,2));function x(S,f,p,M,I,E,C,R,_,w,$){let O=E/_,B=C/w,Z=E/2,K=C/2,P=R/2,q=_+1,te=w+1,F=0,ie=0,H=new V;for(let re=0;re<te;re++){let ee=re*B-K;for(let Re=0;Re<q;Re++){let Fe=Re*O-Z;H[S]=Fe*M,H[f]=ee*I,H[p]=P,c.push(H.x,H.y,H.z),H[S]=0,H[f]=0,H[p]=R>0?1:-1,u.push(H.x,H.y,H.z),g.push(Re/_),g.push(1-re/w),F+=1}}for(let re=0;re<w;re++)for(let ee=0;ee<_;ee++){let Re=a+ee+q*re,Fe=a+ee+q*(re+1),j=a+(ee+1)+q*(re+1),ve=a+(ee+1)+q*re;h.push(Re,Fe,ve),h.push(Fe,j,ve),ie+=6}l.addGroup(m,ie,$),m+=ie,a+=F}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var Fr=class n extends _n{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,l=Math.floor(i),h=Math.floor(s),c=l+1,u=h+1,g=e/l,a=t/h,m=[],x=[],S=[],f=[];for(let p=0;p<u;p++){let M=p*a-o;for(let I=0;I<c;I++){let E=I*g-r;x.push(E,-M,0),S.push(0,0,1),f.push(I/l),f.push(1-p/h)}}for(let p=0;p<h;p++)for(let M=0;M<l;M++){let I=M+c*p,E=M+c*(p+1),C=M+1+c*(p+1),R=M+1+c*p;m.push(I,E,R),m.push(E,C,R)}this.setIndex(m),this.setAttribute("position",new mn(x,3)),this.setAttribute("normal",new mn(S,3)),this.setAttribute("uv",new mn(f,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}};function ps(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];if(uf(s))s.isRenderTargetTexture?(ke("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone();else if(Array.isArray(s))if(uf(s[0])){let r=[];for(let o=0,l=s.length;o<l;o++)r[o]=s[o].clone();e[t][i]=r}else e[t][i]=s.slice();else e[t][i]=s}}return e}function en(n){let e={};for(let t=0;t<n.length;t++){let i=ps(n[t]);for(let s in i)e[s]=i[s]}return e}function uf(n){return n&&(n.isColor||n.isMatrix3||n.isMatrix4||n.isVector2||n.isVector3||n.isVector4||n.isTexture||n.isQuaternion)}function c_(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Ph(n){let e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:st.workingColorSpace}var sp={clone:ps,merge:en},h_=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,u_=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,ri=class extends Mi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=h_,this.fragmentShader=u_,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=ps(e.uniforms),this.uniformsGroups=c_(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let i in e.uniforms){let s=e.uniforms[i];switch(this.uniforms[i]={},s.type){case"t":this.uniforms[i].value=t[s.value]||null;break;case"c":this.uniforms[i].value=new it().setHex(s.value);break;case"v2":this.uniforms[i].value=new Xe().fromArray(s.value);break;case"v3":this.uniforms[i].value=new V().fromArray(s.value);break;case"v4":this.uniforms[i].value=new St().fromArray(s.value);break;case"m3":this.uniforms[i].value=new $e().fromArray(s.value);break;case"m4":this.uniforms[i].value=new bt().fromArray(s.value);break;default:this.uniforms[i].value=s.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let i in e.extensions)this.extensions[i]=e.extensions[i];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},Ma=class extends ri{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Br=class extends Mi{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new it(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new it(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Ml,this.normalScale=new Xe(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Si,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}};var wa=class extends Mi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Gf,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Aa=class extends Mi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function Os(n,e){return!n||n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Qo(n){return n!==void 0&&n.inTangents!==void 0&&n.outTangents!==void 0}var Vi=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let l=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===l)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let l=t[1];e<l&&(i=2,r=l);for(let h=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===h)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let l=i+o>>>1;e<t[l]?o=l:i=l+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Ea=class extends Vi{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:qc,endingEnd:qc}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,l=s[r],h=s[o];if(l===void 0)switch(this.getSettings_().endingStart){case Yc:r=e,l=2*t-i;break;case Zc:r=s.length-2,l=t+s[r]-s[r+1];break;default:r=e,l=i}if(h===void 0)switch(this.getSettings_().endingEnd){case Yc:o=e,h=2*i-t;break;case Zc:o=1,h=i+s[1]-s[0];break;default:o=e-1,h=t}let c=(i-t)*.5,u=this.valueSize;this._weightPrev=c/(t-l),this._weightNext=c/(h-i),this._offsetPrev=r*u,this._offsetNext=o*u}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,u=this._offsetPrev,g=this._offsetNext,a=this._weightPrev,m=this._weightNext,x=(i-t)/(s-t),S=x*x,f=S*x,p=-a*f+2*a*S-a*x,M=(1+a)*f+(-1.5-2*a)*S+(-.5+a)*x+1,I=(-1-m)*f+(1.5+m)*S+.5*x,E=m*f-m*S;for(let C=0;C!==l;++C)r[C]=p*o[u+C]+M*o[c+C]+I*o[h+C]+E*o[g+C];return r}},Ta=class extends Vi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,u=(i-t)/(s-t),g=1-u;for(let a=0;a!==l;++a)r[a]=o[c+a]*g+o[h+a]*u;return r}},Ra=class extends Vi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Ca=class extends Vi{interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,u=this.inTangents,g=this.outTangents;if(!u||!g){let x=(i-t)/(s-t),S=1-x;for(let f=0;f!==l;++f)r[f]=o[c+f]*S+o[h+f]*x;return r}let a=l*2,m=e-1;for(let x=0;x!==l;++x){let S=o[c+x],f=o[h+x],p=m*a+x*2,M=g[p],I=g[p+1],E=e*a+x*2,C=u[E],R=u[E+1],_=f_(i,t,M,C,s);r[x]=rp(_,S,I,R,f)}return r}};function rp(n,e,t,i,s){let r=1-n;return r*r*r*e+3*r*r*n*t+3*r*n*n*i+n*n*n*s}function d_(n,e,t,i,s){let r=1-n;return 3*r*r*(t-e)+6*r*n*(i-t)+3*n*n*(s-i)}function f_(n,e,t,i,s){let r=(n-e)/(s-e);for(let o=0;o<8;o++){let l=rp(r,e,t,i,s)-n;if(Math.abs(l)<1e-10)break;let h=d_(r,e,t,i,s);if(Math.abs(h)<1e-10)break;r=Math.max(0,Math.min(1,r-l/h))}return r}var Pn=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Os(t,this.TimeBufferType),this.values=Os(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Os(e.times,Array),values:Os(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s),Qo(e.settings)&&(i.settings={inTangents:Os(e.settings.inTangents,Array),outTangents:Os(e.settings.outTangents,Array)})}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Ra(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Ta(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Ea(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Ca(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case wr:t=this.InterpolantFactoryMethodDiscrete;break;case fa:t=this.InterpolantFactoryMethodLinear;break;case na:t=this.InterpolantFactoryMethodSmooth;break;case $c:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return ke("KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return wr;case this.InterpolantFactoryMethodLinear:return fa;case this.InterpolantFactoryMethodSmooth:return na;case this.InterpolantFactoryMethodBezier:return $c}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e;Qo(this.settings)&&(df(this.settings.inTangents,e),df(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e;Qo(this.settings)&&(ff(this.settings.inTangents,e),ff(this.settings.outTangents,e))}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let l=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*l,o*l)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(We("KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(We("KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let l=0;l!==r;l++){let h=i[l];if(typeof h=="number"&&isNaN(h)){We("KeyframeTrack: Time is not a valid number.",this,l,h),e=!1;break}if(o!==null&&o>h){We("KeyframeTrack: Out of order keys.",this,l,h,o),e=!1;break}o=h}if(s!==void 0&&Cg(s))for(let l=0,h=s.length;l!==h;++l){let c=s[l];if(isNaN(c)){We("KeyframeTrack: Value is not a valid number.",this,l,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===na,r=e.length-1,o=1;for(let l=1;l<r;++l){let h=!1,c=e[l],u=e[l+1];if(c!==u&&(l!==1||c!==e[0]))if(s)h=!0;else{let g=l*i,a=g-i,m=g+i;for(let x=0;x!==i;++x){let S=t[g+x];if(S!==t[a+x]||S!==t[m+x]){h=!0;break}}}if(h){if(l!==o){e[o]=e[l];let g=l*i,a=o*i;for(let m=0;m!==i;++m)t[a+m]=t[g+m]}++o}}if(r>0){e[o]=e[r];for(let l=r*i,h=o*i,c=0;c!==i;++c)t[h+c]=t[l+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,Qo(this.settings)&&(s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),s}};function df(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]+=e}function ff(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]*=e}Pn.prototype.ValueTypeName="";Pn.prototype.TimeBufferType=Float32Array;Pn.prototype.ValueBufferType=Float32Array;Pn.prototype.DefaultInterpolation=fa;var Gi=class extends Pn{constructor(e,t,i){super(e,t,i)}};Gi.prototype.ValueTypeName="bool";Gi.prototype.ValueBufferType=Array;Gi.prototype.DefaultInterpolation=wr;Gi.prototype.InterpolantFactoryMethodLinear=void 0;Gi.prototype.InterpolantFactoryMethodSmooth=void 0;var Pa=class extends Pn{constructor(e,t,i,s){super(e,t,i,s)}};Pa.prototype.ValueTypeName="color";var Ia=class extends Pn{constructor(e,t,i,s){super(e,t,i,s)}};Ia.prototype.ValueTypeName="number";var La=class extends Vi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=(i-t)/(s-t),c=e*l;for(let u=c+l;c!==u;c+=4)Rn.slerpFlat(r,0,o,c-l,o,c,h);return r}},kr=class extends Pn{constructor(e,t,i,s){super(e,t,i,s)}InterpolantFactoryMethodLinear(e){return new La(this.times,this.values,this.getValueSize(),e)}};kr.prototype.ValueTypeName="quaternion";kr.prototype.InterpolantFactoryMethodSmooth=void 0;var Hi=class extends Pn{constructor(e,t,i){super(e,t,i)}};Hi.prototype.ValueTypeName="string";Hi.prototype.ValueBufferType=Array;Hi.prototype.DefaultInterpolation=wr;Hi.prototype.InterpolantFactoryMethodLinear=void 0;Hi.prototype.InterpolantFactoryMethodSmooth=void 0;var Da=class extends Pn{constructor(e,t,i,s){super(e,t,i,s)}};Da.prototype.ValueTypeName="vector";var Na=class{constructor(e,t,i){let s=this,r=!1,o=0,l=0,h,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this._abortController=null,this.itemStart=function(u){l++,r===!1&&s.onStart!==void 0&&s.onStart(u,o,l),r=!0},this.itemEnd=function(u){o++,s.onProgress!==void 0&&s.onProgress(u,o,l),o===l&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(u){s.onError!==void 0&&s.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),h?h(u):u},this.setURLModifier=function(u){return h=u,this},this.addHandler=function(u,g){return c.push(u,g),this},this.removeHandler=function(u){let g=c.indexOf(u);return g!==-1&&c.splice(g,2),this},this.getHandler=function(u){for(let g=0,a=c.length;g<a;g+=2){let m=c[g],x=c[g+1];if(m.global&&(m.lastIndex=0),m.test(u))return x}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},op=new Na,Ua=class{constructor(e){this.manager=e!==void 0?e:op,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};Ua.DEFAULT_MATERIAL_NAME="__DEFAULT";var zr=class extends Ft{static registerNode(e){this.prototype._lightNode=e}constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new it(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},Vr=class extends zr{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Ft.DEFAULT_UP),this.updateMatrix(),this.groundColor=new it(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},Xc=new bt,pf=new V,mf=new V,Oa=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Xe(512,512),this.mapType=xn,this.map=null,this.mapPass=null,this.matrix=new bt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new zi,this._frameExtents=new Xe(1,1),this._viewportCount=1,this._viewports=[new St(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;pf.setFromMatrixPosition(e.matrixWorld),t.position.copy(pf),mf.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(mf),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,i,s){Xc.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),i.setFromProjectionMatrix(Xc,e.coordinateSystem,e.reversedDepth);let r=this._frameExtents,o=s?s.z/r.x:1,l=s?s.w/r.y:1,h=s?s.x/r.x:0,c=s?s.y/r.y:0;e.coordinateSystem===Vs||e.reversedDepth?t.set(.5*o,0,0,.5*o+h,0,.5*l,0,.5*l+c,0,0,1,0,0,0,0,1):t.set(.5*o,0,0,.5*o+h,0,.5*l,0,.5*l+c,0,0,.5,.5,0,0,0,1),t.multiply(Xc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.mapType=e.mapType,this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.mapType=this.mapType,e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},ea=new V,ta=new Rn,ii=new V,Gr=class extends Ft{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new bt,this.projectionMatrix=new bt,this.projectionMatrixInverse=new bt,this.coordinateSystem=Nn,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(ea,ta,ii),ii.x===1&&ii.y===1&&ii.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ea,ta,ii.set(1,1,1)).invert()}updateWorldMatrix(e,t,i=!1){super.updateWorldMatrix(e,t,i),this.matrixWorld.decompose(ea,ta,ii),ii.x===1&&ii.y===1&&ii.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(ea,ta,ii.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},Fi=new V,gf=new Xe,_f=new Xe,ln=class extends Gr{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Hs*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Sr*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Hs*2*Math.atan(Math.tan(Sr*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,i){Fi.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Fi.x,Fi.y).multiplyScalar(-e/Fi.z),Fi.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(Fi.x,Fi.y).multiplyScalar(-e/Fi.z)}getViewSize(e,t){return this.getViewBounds(e,gf,_f),t.subVectors(_f,gf)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Sr*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let h=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/h,t-=o.offsetY*i/c,s*=o.width/h,i*=o.height/c}let l=this.filmOffset;l!==0&&(r+=e*l/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}};var Hr=class extends Gr{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,l=s+t,h=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,l-=u*this.view.offsetY,h=l-u*this.view.height}this.projectionMatrix.makeOrthographic(r,o,l,h,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Jc=class extends Oa{constructor(){super(new Hr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Wr=class extends zr{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Ft.DEFAULT_UP),this.updateMatrix(),this.target=new Ft,this.shadow=new Jc}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}};var Fs=-90,Bs=1,Ys=class extends Ft{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new ln(Fs,Bs,e,t);s.layers=this.layers,this.add(s);let r=new ln(Fs,Bs,e,t);r.layers=this.layers,this.add(r);let o=new ln(Fs,Bs,e,t);o.layers=this.layers,this.add(o);let l=new ln(Fs,Bs,e,t);l.layers=this.layers,this.add(l);let h=new ln(Fs,Bs,e,t);h.layers=this.layers,this.add(h);let c=new ln(Fs,Bs,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,l,h]=t;for(let c of t)this.remove(c);if(e===Nn)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),l.up.set(0,1,0),l.lookAt(0,0,1),h.up.set(0,1,0),h.lookAt(0,0,-1);else if(e===Vs)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),l.up.set(0,-1,0),l.lookAt(0,0,1),h.up.set(0,-1,0),h.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,l,h,c,u]=this.children,g=e.getRenderTarget(),a=e.getActiveCubeFace(),m=e.getActiveMipmapLevel(),x=e.xr.enabled;e.xr.enabled=!1;let S=i.texture.mipmapsAutoUpdate;i.texture.mipmapsAutoUpdate=!1;let f=!1;e.isWebGLRenderer===!0?f=e.state.buffers.depth.getReversed():f=e.reversedDepthBuffer,e.setRenderTarget(i,0,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,r),e.setRenderTarget(i,1,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(i,2,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(i,3,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,h),e.setRenderTarget(i,4,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),i.texture.mipmapsAutoUpdate=S,e.setRenderTarget(i,5,s),f&&e.autoClear===!1&&e.clearDepth(),e.render(t,u),e.setRenderTarget(g,a,m),e.xr.enabled=x,i.texture.needsPMREMUpdate=!0}},Fa=class extends ln{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}};var Ih="\\[\\]\\.:\\/",p_=new RegExp("["+Ih+"]","g"),Lh="[^"+Ih+"]",m_="[^"+Ih.replace("\\.","")+"]",g_=/((?:WC+[\/:])*)/.source.replace("WC",Lh),__=/(WCOD+)?/.source.replace("WCOD",m_),x_=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Lh),y_=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Lh),v_=new RegExp("^"+g_+__+x_+y_+"$"),b_=["material","materials","bones","map"],Kc=class{constructor(e,t,i){let s=i||vt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},vt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(p_,"")}static parseTrackName(e){let t=v_.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);b_.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let l=r[o];if(l.name===t||l.uuid===t)return l;let h=i(l.children);if(h)return h}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){ke("PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){We("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){We("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){We("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===c){c=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){We("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){We("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){We("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){We("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;We("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let l=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?l=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(l=this.Versioning.MatrixWorldNeedsUpdate);let h=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){We("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){We("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}h=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(h=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(h=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[h],this.setValue=this.SetterByBindingTypeAndVersioning[h][l]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};vt.Composite=Kc;vt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};vt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};vt.prototype.GetterByBindingType=[vt.prototype._getValue_direct,vt.prototype._getValue_array,vt.prototype._getValue_arrayElement,vt.prototype._getValue_toArray];vt.prototype.SetterByBindingTypeAndVersioning=[[vt.prototype._setValue_direct,vt.prototype._setValue_direct_setNeedsUpdate,vt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[vt.prototype._setValue_array,vt.prototype._setValue_array_setNeedsUpdate,vt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[vt.prototype._setValue_arrayElement,vt.prototype._setValue_arrayElement_setNeedsUpdate,vt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[vt.prototype._setValue_fromArray,vt.prototype._setValue_fromArray_setNeedsUpdate,vt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var eS=new Float32Array(1);var Zs=class{constructor(e=1,t=0,i=0){this.radius=e,this.phi=t,this.theta=i}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=nt(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(nt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};var jc=class{static{this.prototype.isMatrix2=!0}constructor(e,t,i,s){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,i,s)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let i=0;i<4;i++)this.elements[i]=e[i+t];return this}set(e,t,i,s){let r=this.elements;return r[0]=e,r[2]=t,r[1]=i,r[3]=s,this}};var Xr=class extends qn{constructor(e,t=null){super(),this.object=e,this.domElement=t,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(e){this.domElement!==null&&this.disconnect(),this.domElement=e}disconnect(){}dispose(){}update(){}};function Dh(n,e,t,i){let s=S_(i);switch(t){case xh:return n*e;case vh:return n*e/s.components*s.byteLength;case Wa:return n*e/s.components*s.byteLength;case qi:return n*e*2/s.components*s.byteLength;case Xa:return n*e*2/s.components*s.byteLength;case yh:return n*e*3/s.components*s.byteLength;case Kn:return n*e*4/s.components*s.byteLength;case $a:return n*e*4/s.components*s.byteLength;case Yr:case Zr:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Jr:case Kr:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Ya:case Ja:return Math.max(n,16)*Math.max(e,8)/4;case qa:case Za:return Math.max(n,8)*Math.max(e,8)/2;case Ka:case ja:case el:case tl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Qa:case jr:case nl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case il:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case sl:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case rl:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case ol:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case al:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case ll:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case cl:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case hl:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case ul:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case dl:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case fl:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case pl:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case ml:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case gl:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case _l:case xl:case yl:return Math.ceil(n/4)*Math.ceil(e/4)*16;case vl:case bl:return Math.ceil(n/4)*Math.ceil(e/4)*8;case Qr:case Sl:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function S_(n){switch(n){case xn:case ph:return{byteLength:1,components:1};case Qs:case mh:case Jn:return{byteLength:2,components:1};case Ga:case Ha:return{byteLength:2,components:4};case Yn:case Va:case Zn:return{byteLength:4,components:1};case gh:case _h:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${n}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"187"}}));typeof window<"u"&&(window.__THREE__?ke("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="187");function Rp(){let n=null,e=!1,t=null,i=null;function s(r,o){i=n.requestAnimationFrame(s),t(r,o)}return{start:function(){e!==!0&&t!==null&&n!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n!==null&&n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function w_(n){let e=new WeakMap;function t(l,h){let c=l.array,u=l.usage,g=c.byteLength,a=n.createBuffer();n.bindBuffer(h,a),n.bufferData(h,c,u),l.onUploadCallback();let m;if(c instanceof Float32Array)m=n.FLOAT;else if(typeof Float16Array<"u"&&c instanceof Float16Array)m=n.HALF_FLOAT;else if(c instanceof Uint16Array)l.isFloat16BufferAttribute?m=n.HALF_FLOAT:m=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)m=n.SHORT;else if(c instanceof Uint32Array)m=n.UNSIGNED_INT;else if(c instanceof Int32Array)m=n.INT;else if(c instanceof Int8Array)m=n.BYTE;else if(c instanceof Uint8Array)m=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)m=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:a,type:m,bytesPerElement:c.BYTES_PER_ELEMENT,version:l.version,size:g}}function i(l,h,c){let u=h.array,g=h.updateRanges;if(n.bindBuffer(c,l),g.length===0)n.bufferSubData(c,0,u);else{g.sort((m,x)=>m.start-x.start);let a=0;for(let m=1;m<g.length;m++){let x=g[a],S=g[m];S.start<=x.start+x.count+1?x.count=Math.max(x.count,S.start+S.count-x.start):(++a,g[a]=S)}g.length=a+1;for(let m=0,x=g.length;m<x;m++){let S=g[m];n.bufferSubData(c,S.start*u.BYTES_PER_ELEMENT,u,S.start,S.count)}h.clearUpdateRanges()}h.onUploadCallback()}function s(l){return l.isInterleavedBufferAttribute&&(l=l.data),e.get(l)}function r(l){l.isInterleavedBufferAttribute&&(l=l.data);let h=e.get(l);h&&(n.deleteBuffer(h.buffer),e.delete(l))}function o(l,h){if(l.isInterleavedBufferAttribute&&(l=l.data),l.isGLBufferAttribute){let u=e.get(l);(!u||u.version<l.version)&&e.set(l,{buffer:l.buffer,type:l.type,bytesPerElement:l.elementSize,version:l.version});return}let c=e.get(l);if(c===void 0)e.set(l,t(l,h));else if(c.version<l.version){if(c.size!==l.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,l,h),c.version=l.version}}return{get:s,remove:r,update:o}}var A_=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,E_=`#ifdef USE_ALPHAHASH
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
#endif`,T_=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,R_=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,C_=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,P_=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,I_=`#ifdef USE_AOMAP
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
#endif`,L_=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,D_=`#ifdef USE_BATCHING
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
#endif`,N_=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,U_=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,O_=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,F_=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,B_=`#ifdef USE_IRIDESCENCE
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
#endif`,k_=`#ifdef USE_BUMPMAP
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
#endif`,z_=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,V_=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,G_=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,H_=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,W_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,X_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,$_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,q_=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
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
#endif`,Y_=`#define PI 3.141592653589793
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
} // validated`,Z_=`vec3 transformedNormal = objectNormal;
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
#endif`,J_=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,K_=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,j_=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Q_=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,e0="gl_FragColor = linearToOutputTexel( gl_FragColor );",t0=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,n0=`#ifdef USE_ENVMAP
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
#endif`,i0=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,s0=`#ifdef USE_ENVMAP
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
#endif`,r0=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,o0=`#ifdef USE_ENVMAP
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
#endif`,a0=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,l0=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,c0=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,h0=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,u0=`#ifdef USE_GRADIENTMAP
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
}`,d0=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,f0=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,p0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,m0=`uniform bool receiveShadow;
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
#include <lightprobes_pars_fragment>`,g0=`#ifdef USE_ENVMAP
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
#endif`,_0=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,x0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,y0=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,v0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,b0=`PhysicalMaterial material;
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
#endif`,S0=`uniform sampler2D dfgLUT;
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
}`,M0=`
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
#endif`,w0=`#if defined( RE_IndirectDiffuse )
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
#endif`,A0=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,E0=`#if NUM_LIGHT_PROBE_GRIDS > 0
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
#endif`,T0=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,R0=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,C0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,P0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,I0=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,L0=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,D0=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,N0=`#if defined( USE_POINTS_UV )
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
#endif`,U0=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,O0=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,F0=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,B0=`#if defined( USE_MORPHCOLORS )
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
#endif`,k0=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,z0=`#ifdef USE_MORPHTARGETS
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
#endif`,V0=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,G0=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,H0=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,W0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,X0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,$0=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,q0=`#ifdef USE_NORMALMAP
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
#endif`,Y0=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Z0=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,J0=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,K0=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,j0=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Q0=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,ex=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,tx=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,nx=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,ix=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,sx=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,rx=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,ox=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,ax=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,lx=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,cx=`float getShadowMask() {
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
}`,hx=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,ux=`#ifdef USE_SKINNING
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
#endif`,dx=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,fx=`#ifdef USE_SKINNING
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
#endif`,px=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,mx=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,gx=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,_x=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,xx=`#ifdef USE_TRANSMISSION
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
#endif`,yx=`#ifdef USE_TRANSMISSION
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
#endif`,vx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,bx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Sx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Mx=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,wx=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Ax=`uniform sampler2D t2D;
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
}`,Ex=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Tx=`uniform float backgroundBlurriness;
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
}`,Rx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Cx=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Px=`#include <common>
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
}`,Ix=`#if DEPTH_PACKING == 3200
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
}`,Lx=`#define DISTANCE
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
}`,Dx=`#define DISTANCE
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
}`,Nx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Ux=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ox=`uniform float scale;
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
}`,Fx=`uniform vec3 diffuse;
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
}`,Bx=`#include <common>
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
}`,kx=`uniform vec3 diffuse;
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
}`,zx=`#define LAMBERT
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
}`,Vx=`#define LAMBERT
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
}`,Gx=`#define MATCAP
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
}`,Hx=`#define MATCAP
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
}`,Wx=`#define NORMAL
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
}`,Xx=`#define NORMAL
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
}`,$x=`#define PHONG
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
}`,qx=`#define PHONG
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
}`,Yx=`#define STANDARD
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
}`,Zx=`#define STANDARD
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
}`,Jx=`#define TOON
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
}`,Kx=`#define TOON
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
}`,jx=`uniform float size;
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
}`,Qx=`uniform vec3 diffuse;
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
}`,ey=`#include <common>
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
}`,ty=`uniform vec3 color;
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
}`,ny=`uniform float rotation;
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
}`,iy=`uniform vec3 diffuse;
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
}`,et={alphahash_fragment:A_,alphahash_pars_fragment:E_,alphamap_fragment:T_,alphamap_pars_fragment:R_,alphatest_fragment:C_,alphatest_pars_fragment:P_,aomap_fragment:I_,aomap_pars_fragment:L_,batching_pars_vertex:D_,batching_vertex:N_,begin_vertex:U_,beginnormal_vertex:O_,bsdfs:F_,iridescence_fragment:B_,bumpmap_pars_fragment:k_,clipping_planes_fragment:z_,clipping_planes_pars_fragment:V_,clipping_planes_pars_vertex:G_,clipping_planes_vertex:H_,color_fragment:W_,color_pars_fragment:X_,color_pars_vertex:$_,color_vertex:q_,common:Y_,defaultnormal_vertex:Z_,displacementmap_pars_vertex:J_,displacementmap_vertex:K_,emissivemap_fragment:j_,emissivemap_pars_fragment:Q_,colorspace_fragment:e0,colorspace_pars_fragment:t0,envmap_fragment:n0,envmap_common_pars_fragment:i0,envmap_pars_fragment:s0,envmap_pars_vertex:r0,envmap_physical_pars_fragment:g0,envmap_vertex:o0,fog_vertex:a0,fog_pars_vertex:l0,fog_fragment:c0,fog_pars_fragment:h0,gradientmap_pars_fragment:u0,lightmap_pars_fragment:d0,lights_lambert_fragment:f0,lights_lambert_pars_fragment:p0,lights_pars_begin:m0,lights_toon_fragment:_0,lights_toon_pars_fragment:x0,lights_phong_fragment:y0,lights_phong_pars_fragment:v0,lights_physical_fragment:b0,lights_physical_pars_fragment:S0,lights_fragment_begin:M0,lights_fragment_maps:w0,lights_fragment_end:A0,lightprobes_pars_fragment:E0,logdepthbuf_fragment:T0,logdepthbuf_pars_fragment:R0,logdepthbuf_pars_vertex:C0,logdepthbuf_vertex:P0,map_fragment:I0,map_pars_fragment:L0,map_particle_fragment:D0,map_particle_pars_fragment:N0,metalnessmap_fragment:U0,metalnessmap_pars_fragment:O0,morphinstance_vertex:F0,morphcolor_vertex:B0,morphnormal_vertex:k0,morphtarget_pars_vertex:z0,morphtarget_vertex:V0,normal_fragment_begin:G0,normal_fragment_maps:H0,normal_pars_fragment:W0,normal_pars_vertex:X0,normal_vertex:$0,normalmap_pars_fragment:q0,clearcoat_normal_fragment_begin:Y0,clearcoat_normal_fragment_maps:Z0,clearcoat_pars_fragment:J0,iridescence_pars_fragment:K0,opaque_fragment:j0,packing:Q0,premultiplied_alpha_fragment:ex,project_vertex:tx,dithering_fragment:nx,dithering_pars_fragment:ix,roughnessmap_fragment:sx,roughnessmap_pars_fragment:rx,shadowmap_pars_fragment:ox,shadowmap_pars_vertex:ax,shadowmap_vertex:lx,shadowmask_pars_fragment:cx,skinbase_vertex:hx,skinning_pars_vertex:ux,skinning_vertex:dx,skinnormal_vertex:fx,specularmap_fragment:px,specularmap_pars_fragment:mx,tonemapping_fragment:gx,tonemapping_pars_fragment:_x,transmission_fragment:xx,transmission_pars_fragment:yx,uv_pars_fragment:vx,uv_pars_vertex:bx,uv_vertex:Sx,worldpos_vertex:Mx,background_vert:wx,background_frag:Ax,backgroundCube_vert:Ex,backgroundCube_frag:Tx,cube_vert:Rx,cube_frag:Cx,depth_vert:Px,depth_frag:Ix,distance_vert:Lx,distance_frag:Dx,equirect_vert:Nx,equirect_frag:Ux,linedashed_vert:Ox,linedashed_frag:Fx,meshbasic_vert:Bx,meshbasic_frag:kx,meshlambert_vert:zx,meshlambert_frag:Vx,meshmatcap_vert:Gx,meshmatcap_frag:Hx,meshnormal_vert:Wx,meshnormal_frag:Xx,meshphong_vert:$x,meshphong_frag:qx,meshphysical_vert:Yx,meshphysical_frag:Zx,meshtoon_vert:Jx,meshtoon_frag:Kx,points_vert:jx,points_frag:Qx,shadow_vert:ey,shadow_frag:ty,sprite_vert:ny,sprite_frag:iy},Ee={common:{diffuse:{value:new it(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new $e},alphaMap:{value:null},alphaMapTransform:{value:new $e},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new $e}},envmap:{envMap:{value:null},envMapRotation:{value:new $e},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new $e}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new $e}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new $e},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new $e},normalScale:{value:new Xe(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new $e},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new $e}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new $e}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new $e}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new it(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new it(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new $e},alphaTest:{value:0},uvTransform:{value:new $e}},sprite:{diffuse:{value:new it(16777215)},opacity:{value:1},center:{value:new Xe(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new $e},alphaMap:{value:null},alphaMapTransform:{value:new $e},alphaTest:{value:0}}},li={basic:{uniforms:en([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.fog]),vertexShader:et.meshbasic_vert,fragmentShader:et.meshbasic_frag},lambert:{uniforms:en([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new it(0)},envMapIntensity:{value:1}}]),vertexShader:et.meshlambert_vert,fragmentShader:et.meshlambert_frag},phong:{uniforms:en([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new it(0)},specular:{value:new it(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:et.meshphong_vert,fragmentShader:et.meshphong_frag},standard:{uniforms:en([Ee.common,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.roughnessmap,Ee.metalnessmap,Ee.fog,Ee.lights,{emissive:{value:new it(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag},toon:{uniforms:en([Ee.common,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.gradientmap,Ee.fog,Ee.lights,{emissive:{value:new it(0)}}]),vertexShader:et.meshtoon_vert,fragmentShader:et.meshtoon_frag},matcap:{uniforms:en([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,{matcap:{value:null}}]),vertexShader:et.meshmatcap_vert,fragmentShader:et.meshmatcap_frag},points:{uniforms:en([Ee.points,Ee.fog]),vertexShader:et.points_vert,fragmentShader:et.points_frag},dashed:{uniforms:en([Ee.common,Ee.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:et.linedashed_vert,fragmentShader:et.linedashed_frag},depth:{uniforms:en([Ee.common,Ee.displacementmap]),vertexShader:et.depth_vert,fragmentShader:et.depth_frag},normal:{uniforms:en([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,{opacity:{value:1}}]),vertexShader:et.meshnormal_vert,fragmentShader:et.meshnormal_frag},sprite:{uniforms:en([Ee.sprite,Ee.fog]),vertexShader:et.sprite_vert,fragmentShader:et.sprite_frag},background:{uniforms:{uvTransform:{value:new $e},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:et.background_vert,fragmentShader:et.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new $e}},vertexShader:et.backgroundCube_vert,fragmentShader:et.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:et.cube_vert,fragmentShader:et.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:et.equirect_vert,fragmentShader:et.equirect_frag},distance:{uniforms:en([Ee.common,Ee.displacementmap,{referencePosition:{value:new V},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:et.distance_vert,fragmentShader:et.distance_frag},shadow:{uniforms:en([Ee.lights,Ee.fog,{color:{value:new it(0)},opacity:{value:1}}]),vertexShader:et.shadow_vert,fragmentShader:et.shadow_frag}};li.physical={uniforms:en([li.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new $e},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new $e},clearcoatNormalScale:{value:new Xe(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new $e},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new $e},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new $e},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new $e},sheen:{value:0},sheenColor:{value:new it(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new $e},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new $e},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new $e},transmissionSamplerSize:{value:new Xe},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new $e},attenuationDistance:{value:0},attenuationColor:{value:new it(0)},specularColor:{value:new it(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new $e},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new $e},anisotropyVector:{value:new Xe},anisotropyMap:{value:null},anisotropyMapTransform:{value:new $e}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag};var wl={r:0,b:0,g:0},sy=new bt,Cp=new $e;Cp.set(-1,0,0,0,1,0,0,0,1);function ry(n,e,t,i,s,r){let o=new it(0),l=s===!0?0:1,h,c,u=null,g=0,a=null;function m(M){let I=M.isScene===!0?M.background:null;if(I&&I.isTexture){let E=M.backgroundBlurriness>0;I=e.get(I,E)}return I}function x(M){let I=!1,E=m(M);E===null?f(o,l):E&&E.isColor&&(f(E,1),I=!0);let C=n.xr.getEnvironmentBlendMode();C==="additive"?t.buffers.color.setClear(0,0,0,1,r):C==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,r),(n.autoClear||I)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function S(M,I){let E=m(I);E&&E.isCubeTexture?(c===void 0&&(c=new Un(new qs(1,1,1),new ri({name:"BackgroundCubeMaterial",uniforms:ps(li.backgroundCube.uniforms),vertexShader:li.backgroundCube.vertexShader,fragmentShader:li.backgroundCube.fragmentShader,side:un,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(C,R,_){this.matrixWorld.copyPosition(_.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),i.update(c)),c.material.uniforms.envMap.value=E,c.material.uniforms.backgroundBlurriness.value=I.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=I.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(sy.makeRotationFromEuler(I.backgroundRotation)).transpose(),E.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(Cp),c.material.toneMapped=st.getTransfer(E.colorSpace)!==ft,(u!==E||g!==E.version||a!==n.toneMapping)&&(c.material.needsUpdate=!0,u=E,g=E.version,a=n.toneMapping),c.layers.enableAll(),M.unshift(c,c.geometry,c.material,0,0,null)):E&&E.isTexture&&(h===void 0&&(h=new Un(new Fr(2,2),new ri({name:"BackgroundMaterial",uniforms:ps(li.background.uniforms),vertexShader:li.background.vertexShader,fragmentShader:li.background.fragmentShader,side:$i,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),h.geometry.deleteAttribute("normal"),Object.defineProperty(h.material,"map",{get:function(){return this.uniforms.t2D.value}}),i.update(h)),h.material.uniforms.t2D.value=E,h.material.uniforms.backgroundIntensity.value=I.backgroundIntensity,h.material.toneMapped=st.getTransfer(E.colorSpace)!==ft,E.matrixAutoUpdate===!0&&E.updateMatrix(),h.material.uniforms.uvTransform.value.copy(E.matrix),(u!==E||g!==E.version||a!==n.toneMapping)&&(h.material.needsUpdate=!0,u=E,g=E.version,a=n.toneMapping),h.layers.enableAll(),M.unshift(h,h.geometry,h.material,0,0,null))}function f(M,I){M.getRGB(wl,Ph(n)),t.buffers.color.setClear(wl.r,wl.g,wl.b,I,r)}function p(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),h!==void 0&&(h.geometry.dispose(),h.material.dispose(),h=void 0)}return{getClearColor:function(){return o},setClearColor:function(M,I=1){o.set(M),l=I,f(o,l)},getClearAlpha:function(){return l},setClearAlpha:function(M){l=M,f(o,l)},render:x,addToRenderList:S,dispose:p}}function oy(n,e){let t=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=a(null),r=s,o=!1;function l(B,Z,K,P,q){let te=!1,F=g(B,P,K,Z);r!==F&&(r=F,c(r.object)),te=m(B,P,K,q),te&&x(B,P,K,q),q!==null&&e.update(q,n.ELEMENT_ARRAY_BUFFER),(te||o)&&(o=!1,E(B,Z,K,P),q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get(q).buffer))}function h(){return n.createVertexArray()}function c(B){return n.bindVertexArray(B)}function u(B){return n.deleteVertexArray(B)}function g(B,Z,K,P){let q=P.wireframe===!0,te=i[Z.id];te===void 0&&(te={},i[Z.id]=te);let F=B.isInstancedMesh===!0?B.id:0,ie=te[F];ie===void 0&&(ie={},te[F]=ie);let H=ie[K.id];H===void 0&&(H={},ie[K.id]=H);let re=H[q];return re===void 0&&(re=a(h()),H[q]=re),re}function a(B){let Z=[],K=[],P=[];for(let q=0;q<t;q++)Z[q]=0,K[q]=0,P[q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:Z,enabledAttributes:K,attributeDivisors:P,object:B,attributes:{},index:null}}function m(B,Z,K,P){let q=r.attributes,te=Z.attributes,F=0,ie=K.getAttributes();for(let H in ie)if(ie[H].location>=0){let ee=q[H],Re=te[H];if(Re===void 0&&(H==="instanceMatrix"&&B.instanceMatrix&&(Re=B.instanceMatrix),H==="instanceColor"&&B.instanceColor&&(Re=B.instanceColor)),ee===void 0||ee.attribute!==Re||Re&&ee.data!==Re.data)return!0;F++}return r.attributesNum!==F||r.index!==P}function x(B,Z,K,P){let q={},te=Z.attributes,F=0,ie=K.getAttributes();for(let H in ie)if(ie[H].location>=0){let ee=te[H];ee===void 0&&(H==="instanceMatrix"&&B.instanceMatrix&&(ee=B.instanceMatrix),H==="instanceColor"&&B.instanceColor&&(ee=B.instanceColor));let Re={};Re.attribute=ee,ee&&ee.data&&(Re.data=ee.data),q[H]=Re,F++}r.attributes=q,r.attributesNum=F,r.index=P}function S(){let B=r.newAttributes;for(let Z=0,K=B.length;Z<K;Z++)B[Z]=0}function f(B){p(B,0)}function p(B,Z){let K=r.newAttributes,P=r.enabledAttributes,q=r.attributeDivisors;K[B]=1,P[B]===0&&(n.enableVertexAttribArray(B),P[B]=1),q[B]!==Z&&(n.vertexAttribDivisor(B,Z),q[B]=Z)}function M(){let B=r.newAttributes,Z=r.enabledAttributes;for(let K=0,P=Z.length;K<P;K++)Z[K]!==B[K]&&(n.disableVertexAttribArray(K),Z[K]=0)}function I(B,Z,K,P,q,te,F){F===!0?n.vertexAttribIPointer(B,Z,K,q,te):n.vertexAttribPointer(B,Z,K,P,q,te)}function E(B,Z,K,P){S();let q=P.attributes,te=K.getAttributes(),F=Z.defaultAttributeValues;for(let ie in te){let H=te[ie];if(H.location>=0){let re=q[ie];if(re===void 0&&(ie==="instanceMatrix"&&B.instanceMatrix&&(re=B.instanceMatrix),ie==="instanceColor"&&B.instanceColor&&(re=B.instanceColor)),re!==void 0){let ee=re.normalized,Re=re.itemSize,Fe=e.get(re);if(Fe===void 0)continue;let j=Fe.buffer,ve=Fe.type,Te=Fe.bytesPerElement,Ne=ve===n.INT||ve===n.UNSIGNED_INT||re.gpuType===Va;if(re.isInterleavedBufferAttribute){let we=re.data,Ge=we.isInterleavedBuffer===!0?we.stride:we.itemSize,gt=re.offset;if(we.isInstancedInterleavedBuffer||we.isInstancedBufferAttribute){for(let Be=0;Be<H.locationSize;Be++)p(H.location+Be,we.meshPerAttribute);B.isInstancedMesh!==!0&&P._maxInstanceCount===void 0&&(P._maxInstanceCount=we.meshPerAttribute*we.count)}else for(let Be=0;Be<H.locationSize;Be++)f(H.location+Be);n.bindBuffer(n.ARRAY_BUFFER,j);for(let Be=0;Be<H.locationSize;Be++)I(H.location+Be,Re/H.locationSize,ve,ee,Ge*Te,(gt+Re/H.locationSize*Be)*Te,Ne)}else{if(re.isInstancedBufferAttribute){for(let we=0;we<H.locationSize;we++)p(H.location+we,re.meshPerAttribute);B.isInstancedMesh!==!0&&P._maxInstanceCount===void 0&&(P._maxInstanceCount=re.meshPerAttribute*re.count)}else for(let we=0;we<H.locationSize;we++)f(H.location+we);n.bindBuffer(n.ARRAY_BUFFER,j);for(let we=0;we<H.locationSize;we++)I(H.location+we,Re/H.locationSize,ve,ee,Re*Te,Re/H.locationSize*we*Te,Ne)}}else if(F!==void 0){let ee=F[ie];if(ee!==void 0)switch(ee.length){case 2:n.vertexAttrib2fv(H.location,ee);break;case 3:n.vertexAttrib3fv(H.location,ee);break;case 4:n.vertexAttrib4fv(H.location,ee);break;default:n.vertexAttrib1fv(H.location,ee)}}}}M()}function C(){$();for(let B in i){let Z=i[B];for(let K in Z){let P=Z[K];for(let q in P){let te=P[q];for(let F in te)u(te[F].object),delete te[F];delete P[q]}}delete i[B]}}function R(B){if(i[B.id]===void 0)return;let Z=i[B.id];for(let K in Z){let P=Z[K];for(let q in P){let te=P[q];for(let F in te)u(te[F].object),delete te[F];delete P[q]}}delete i[B.id]}function _(B){for(let Z in i){let K=i[Z];for(let P in K){let q=K[P];if(q[B.id]===void 0)continue;let te=q[B.id];for(let F in te)u(te[F].object),delete te[F];delete q[B.id]}}}function w(B){for(let Z in i){let K=i[Z],P=B.isInstancedMesh===!0?B.id:0,q=K[P];if(q!==void 0){for(let te in q){let F=q[te];for(let ie in F)u(F[ie].object),delete F[ie];delete q[te]}delete K[P],Object.keys(K).length===0&&delete i[Z]}}}function $(){O(),o=!0,r!==s&&(r=s,c(r.object))}function O(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:l,reset:$,resetDefaultState:O,dispose:C,releaseStatesOfGeometry:R,releaseStatesOfObject:w,releaseStatesOfProgram:_,initAttributes:S,enableAttribute:f,disableUnusedAttributes:M}}function ay(n,e,t){let i;function s(h){i=h}function r(h,c){n.drawArrays(i,h,c),t.update(c,i,1)}function o(h,c,u){u!==0&&(n.drawArraysInstanced(i,h,c,u),t.update(c,i,u))}function l(h,c,u){if(u===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,h,0,c,0,u);let a=0;for(let m=0;m<u;m++)a+=c[m];t.update(a,i,1)}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=l}function ly(n,e,t,i){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){let _=e.get("EXT_texture_filter_anisotropic");s=n.getParameter(_.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(_){return!(_!==Kn&&i.convert(_)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function l(_){let w=_===Jn&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(_!==xn&&_!==Zn&&!w&&i.convert(_)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE))}function h(_){if(_==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";_="mediump"}return _==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",u=h(c);u!==c&&(ke("WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let g=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),a=t.logarithmicDepthBuffer===!0&&g===!1;t.reversedDepthBuffer===!0&&g===!1&&ke("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),t.logarithmicDepthBuffer===!0&&g===!0&&ke("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let m=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),x=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),S=n.getParameter(n.MAX_TEXTURE_SIZE),f=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),p=n.getParameter(n.MAX_VERTEX_ATTRIBS),M=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),I=n.getParameter(n.MAX_VARYING_VECTORS),E=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),C=n.getParameter(n.MAX_SAMPLES),R=n.getParameter(n.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:h,textureFormatReadable:o,textureTypeReadable:l,precision:c,logarithmicDepthBuffer:a,reversedDepthBuffer:g,maxTextures:m,maxVertexTextures:x,maxTextureSize:S,maxCubemapSize:f,maxAttributes:p,maxVertexUniforms:M,maxVaryings:I,maxFragmentUniforms:E,maxSamples:C,samples:R}}function cy(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Tn,l=new $e,h={value:null,needsUpdate:!1};this.uniform=h,this.numPlanes=0,this.numIntersection=0,this.init=function(g,a){let m=g.length!==0||a||i!==0||s;return s=a,i=g.length,m},this.beginShadows=function(){r=!0,u(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(g,a){t=u(g,a,0)},this.setState=function(g,a,m){let x=g.clippingPlanes,S=g.clipIntersection,f=g.clipShadows,p=n.get(g);if(!s||x===null||x.length===0||r&&!f)r?u(null):c();else{let M=r?0:i,I=M*4,E=p.clippingState||null;h.value=E,E=u(x,a,I,m);for(let C=0;C!==I;++C)E[C]=t[C];p.clippingState=E,this.numIntersection=S?this.numPlanes:0,this.numPlanes+=M}};function c(){h.value!==t&&(h.value=t,h.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function u(g,a,m,x){let S=g!==null?g.length:0,f=null;if(S!==0){if(f=h.value,x!==!0||f===null){let p=m+S*4,M=a.matrixWorldInverse;l.getNormalMatrix(M),(f===null||f.length<p)&&(f=new Float32Array(p));for(let I=0,E=m;I!==S;++I,E+=4)o.copy(g[I]).applyMatrix4(M,l),o.normal.toArray(f,E),f[E+3]=o.constant}h.value=f,h.needsUpdate=!0}return e.numPlanes=S,e.numIntersection=0,f}}var no=class extends Cn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];this.texture=new Nr(s),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new qs(5,5,5),r=new ri({name:"CubemapFromEquirect",uniforms:ps(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:un,blending:hs});r.uniforms.tEquirect.value=t;let o=new Un(s,r),l=t.minFilter;return t.minFilter===Ai&&(t.minFilter=hn),new Ys(1,10,this).update(e,o),t.minFilter=l,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,i=!0,s=!0){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},ap=256,hy=3,uy=20,Pp=256,Ip=16,dy=3,fy=new V,py=new it,El=class n{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new Ys(1,10,null),this._boxMesh=new Un(new qs(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,i=.1,s=100,r={}){let{size:o=256,position:l=fy}=r,h=this._renderer;this._setSize(o);let c=this._allocateTarget(),u=this._getSourceTarget(!0);t>0&&(u.texture.mipmapsAutoUpdate=!1);let g=h.autoClear,a=h.autoClearColor,m=h.autoClearDepth,x=h.autoClearStencil,S=e.background;h.autoClear=!0,h.autoClearColor=!0,h.autoClearDepth=!0,h.autoClearStencil=!0,S===null&&(e.background=h.getClearColor(py));let f=new Ys(i,s,u);return f.position.copy(l),f.update(h,e),h.autoClear=g,h.autoClearColor=a,h.autoClearDepth=m,h.autoClearStencil=x,e.background=S,t>0&&(u.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=hp(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=cp(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(ap,Th(e))}_fromTexture(e,t){e.mapping===ds||e.mapping===js?this._setSize(e.image.length===0?ap:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let i=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(i),i}_allocateTarget(){let e=this._cubeSize,t=lp(e,!1,!1),i=Math.log2(e)-hy;for(let s=0;s<=i;s++)t.texture.mipmaps.push({width:e>>s,height:e>>s});return t.texture.name="PMREM",t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,i=this._sourceTarget;return(i===null||i.width!==t||e&&i.depthBuffer===!1)&&(i!==null&&i.dispose(),this._sourceTarget=lp(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,i){let s=this._boxMesh,r=this._cubeCamera;s.material=i,r.renderTarget=e,r.activeMipmapLevel=t;let o=e.width>>t;e.viewport.set(0,0,o,o),r.update(this._renderer,s),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===ds||e.mapping===js?(this._cubemapMaterial===null&&(this._cubemapMaterial=hp()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=cp()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(e){this._ggxMaterial===null&&(this._ggxMaterial=my(),this._integrationMaterial=gy());let t=this._cubeSize,i=e.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(t/Ip);for(let o=0;o<=i;o++){let l=n.lodToRoughness(o,i);if(o>i-dy)r.roughness.value=l,this._renderCube(e,o,this._integrationMaterial);else{let h=l>0?Math.log2(t)+.5*Math.log2(6/(Pp*Math.pow(l,4)))+.5:0;s.roughness.value=l,s.lodBias.value=h,this._renderCube(e,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=_y());let i=this._blurMaterial,s=i.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._renderCube(e,0,i),s.envMap.value=e.texture,this._renderCube(r,0,i)}};function lp(n,e,t){return new no(n,{minFilter:Ai,generateMipmaps:e,type:Jn,colorSpace:Ar,depthBuffer:t})}function io(n,e,t){return new ri({name:n,uniforms:e,vertexShader:et.cube_vert,fragmentShader:t,side:un,blending:hs,depthTest:!1,depthWrite:!1})}function my(){return io("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${Pp}u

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
	`)}function gy(){return io("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Ip}},`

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
	`)}function _y(){return io("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${uy}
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
	`)}function cp(){return io("PMREMEquirectangularToCubemap",{envMap:{value:null}},`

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
	`)}function hp(){return io("PMREMCubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function xy(n){let e=new WeakMap,t=new WeakMap,i=null;function s(a,m=!1){return a==null?null:m?o(a):r(a)}function r(a){if(a&&a.isTexture){let m=a.mapping;if(m===Ba||m===ka)if(e.has(a)){let x=e.get(a).texture;return l(x,a.mapping)}else{let x=a.image;if(x&&x.height>0){let S=new no(x.height);return S.fromEquirectangularTexture(n,a),e.set(a,S),a.addEventListener("dispose",c),l(S.texture,a.mapping)}else return null}}return a}function o(a){if(a&&a.isTexture&&a.isPMREMTexture!==!0){let m=a.mapping,x=m===Ba||m===ka,S=m===ds||m===js;if(x||S){let f=t.get(a),p=f!==void 0?f.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==p)return i===null&&(i=new El(n)),f=x?i.fromEquirectangular(a,f):i.fromCubemap(a,f),f.texture.pmremVersion=a.pmremVersion,t.set(a,f),f.texture;if(f!==void 0)return f.texture;{let M=a.image;return x&&M&&M.height>0||S&&M&&h(M)?(i===null&&(i=new El(n)),f=x?i.fromEquirectangular(a):i.fromCubemap(a),f.texture.pmremVersion=a.pmremVersion,t.set(a,f),a.addEventListener("dispose",u),f.texture):null}}}return a}function l(a,m){return m===Ba?a.mapping=ds:m===ka&&(a.mapping=js),a}function h(a){let m=0,x=6;for(let S=0;S<x;S++)a[S]!==void 0&&m++;return m===x}function c(a){let m=a.target;m.removeEventListener("dispose",c);let x=e.get(m);x!==void 0&&(e.delete(m),x.dispose())}function u(a){let m=a.target;m.removeEventListener("dispose",u);let x=t.get(m);x!==void 0&&(t.delete(m),x.dispose())}function g(){e=new WeakMap,t=new WeakMap,i!==null&&(i.dispose(),i=null)}return{get:s,dispose:g}}function yy(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s=n.getExtension(i);return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(i){let s=t(i);return s===null&&br("WebGLRenderer: "+i+" extension not supported."),s}}}function vy(n,e,t,i){let s={},r=new WeakMap,o=new FinalizationRegistry(x=>delete s[x]);function l(x){h(x.target)}function h(x){x.index!==null&&e.remove(x.index);for(let f in x.attributes)e.remove(x.attributes[f]);x.removeEventListener("dispose",l),delete s[x.id],o.unregister(x);let S=r.get(x);S&&(e.remove(S),r.delete(x)),i.releaseStatesOfGeometry(x),x.isInstancedBufferGeometry===!0&&delete x._maxInstanceCount,t.memory.geometries--}function c(x,S){return s[S.id]!==void 0||(S.addEventListener("dispose",l),s[S.id]=new WeakRef(S),o.register(S,S.id,S),t.memory.geometries++),S}function u(x){let S=x.attributes;for(let f in S)e.update(S[f],n.ARRAY_BUFFER)}function g(x){let S=x.index,f=x.attributes.position,p=0;if(f===void 0)return;let M=S!==null?S.array.length:f.array.length/3-1,I=f.count>=65535?Lr:Ir,E=new I(Math.ceil(M/3)*6,1),C=E.array;if(S!==null){let _=S.array;p=S.version;for(let w=0,$=0;w<M;w+=3){let O=_[w+0],B=_[w+1],Z=_[w+2];C[$++]=O,C[$++]=B,C[$++]=B,C[$++]=Z,C[$++]=Z,C[$++]=O}}else{p=f.version;for(let _=0,w=0;_<M;_+=3){let $=_+0,O=_+1,B=_+2;C[w++]=$,C[w++]=O,C[w++]=O,C[w++]=B,C[w++]=B,C[w++]=$}}E.version=p;let R=r.get(x);R&&e.remove(R),r.set(x,E)}function a(x){let S=r.get(x);if(S){let f=x.index;f!==null&&S.version<f.version&&g(x)}else g(x);return r.get(x)}function m(){for(let x in s){let S=s[x].deref();S!==void 0&&h(S)}}return{get:c,update:u,getWireframeAttribute:a,dispose:m}}function by(n,e,t){let i;function s(g){i=g}let r,o;function l(g){r=g.type,o=g.bytesPerElement}function h(g,a){n.drawElements(i,a,r,g*o),t.update(a,i,1)}function c(g,a,m){m!==0&&(n.drawElementsInstanced(i,a,r,g*o,m),t.update(a,i,m))}function u(g,a,m){if(m===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,a,0,r,g,0,m);let S=0;for(let f=0;f<m;f++)S+=a[f];t.update(S,i,1)}this.setMode=s,this.setIndex=l,this.render=h,this.renderInstances=c,this.renderMultiDraw=u}function Sy(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,l){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=l*(r/3);break;case n.LINES:t.lines+=l*(r/2);break;case n.LINE_STRIP:t.lines+=l*(r-1);break;case n.LINE_LOOP:t.lines+=l*r;break;case n.POINTS:t.points+=l*r;break;default:We("WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function My(n,e,t){let i=new WeakMap,s=new St;function r(o,l,h){let c=o.morphTargetInfluences,u=l.morphAttributes.position||l.morphAttributes.normal||l.morphAttributes.color,g=u!==void 0?u.length:0,a=i.get(l);if(a===void 0||a.count!==g){let $=function(){_.dispose(),i.delete(l),l.removeEventListener("dispose",$)};a!==void 0&&a.texture.dispose();let m=l.morphAttributes.position!==void 0,x=l.morphAttributes.normal!==void 0,S=l.morphAttributes.color!==void 0,f=l.morphAttributes.position||[],p=l.morphAttributes.normal||[],M=l.morphAttributes.color||[],I=0;m===!0&&(I=1),x===!0&&(I=2),S===!0&&(I=3);let E=l.attributes.position.count*I,C=1;E>e.maxTextureSize&&(C=Math.ceil(E/e.maxTextureSize),E=e.maxTextureSize);let R=new Float32Array(E*C*4*g),_=new Rr(R,E,C,g);_.type=Zn,_.needsUpdate=!0;let w=I*4;for(let O=0;O<g;O++){let B=f[O],Z=p[O],K=M[O],P=E*C*4*O;for(let q=0;q<B.count;q++){let te=q*w;m===!0&&(s.fromBufferAttribute(B,q),R[P+te+0]=s.x,R[P+te+1]=s.y,R[P+te+2]=s.z,R[P+te+3]=0),x===!0&&(s.fromBufferAttribute(Z,q),R[P+te+4]=s.x,R[P+te+5]=s.y,R[P+te+6]=s.z,R[P+te+7]=0),S===!0&&(s.fromBufferAttribute(K,q),R[P+te+8]=s.x,R[P+te+9]=s.y,R[P+te+10]=s.z,R[P+te+11]=K.itemSize===4?s.w:1)}}a={count:g,texture:_,size:new Xe(E,C)},i.set(l,a),l.addEventListener("dispose",$)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)h.getUniforms().setValue(n,"morphTexture",o.morphTexture,t);else{let m=0;for(let S=0;S<c.length;S++)m+=c[S];let x=l.morphTargetsRelative?1:1-m;h.getUniforms().setValue(n,"morphTargetBaseInfluence",x),h.getUniforms().setValue(n,"morphTargetInfluences",c)}h.getUniforms().setValue(n,"morphTargetsTexture",a.texture,t),h.getUniforms().setValue(n,"morphTargetsTextureSize",a.size)}return{update:r}}function wy(n,e,t,i,s){let r=new WeakMap;function o(c){let u=s.render.frame,g=c.geometry,a=e.get(c,g);if(r.get(a)!==u&&(e.update(a),r.set(a,u)),c.isInstancedMesh&&(c.hasEventListener("dispose",h)===!1&&c.addEventListener("dispose",h),r.get(c)!==u&&(t.update(c.instanceMatrix,n.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,n.ARRAY_BUFFER),r.set(c,u))),c.isSkinnedMesh){let m=c.skeleton;r.get(m)!==u&&(m.update(),r.set(m,u))}return a}function l(){r=new WeakMap}function h(c){let u=c.target;u.removeEventListener("dispose",h),i.releaseStatesOfObject(u),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:o,dispose:l}}var Ay={[oh]:"LINEAR_TONE_MAPPING",[ah]:"REINHARD_TONE_MAPPING",[lh]:"CINEON_TONE_MAPPING",[ch]:"ACES_FILMIC_TONE_MAPPING",[uh]:"AGX_TONE_MAPPING",[dh]:"NEUTRAL_TONE_MAPPING",[hh]:"CUSTOM_TONE_MAPPING"};function Ey(n,e,t,i,s,r){let o=new Cn(e,t,{type:n,depthBuffer:s,stencilBuffer:r,samples:i?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),l=null,h=null,c=null,u=new _n;u.setAttribute("position",new mn([-1,3,0,-1,-1,0,3,-1,0],3)),u.setAttribute("uv",new mn([0,2,0,0,2,0],2));let g=new Ma({uniforms:{tDiffuse:{value:null}},vertexShader:`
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
			}`,depthTest:!1,depthWrite:!1}),a=new Un(u,g),m=new Hr(-1,1,1,-1,0,1),x=null,S=null,f=!1,p,M=null,I=[],E=!1;this.setSize=function(C,R){o.setSize(C,R),l!==null&&l.setSize(C,R),h!==null&&h.setSize(C,R);for(let _=0;_<I.length;_++){let w=I[_];w.setSize&&w.setSize(C,R)}},this.setEffects=function(C){I=C,E=I.length>0&&I[0].isRenderPass===!0;let R=o.width,_=o.height;I.length>0&&l===null&&(l=new Cn(R,_,{type:Jn,depthBuffer:!1,stencilBuffer:!1}),h=new Cn(R,_,{type:Jn,depthBuffer:!1,stencilBuffer:!1}));let w=s===!0&&I.some($=>$.needsDepthTexture===!0);w!==(o.depthTexture!==null)&&(w===!0&&c===null&&(c=new wi(R,_),r===!0&&(c.format=Ei,c.type=fs)),o.dispose(),o.depthTexture=w?c:null,o.resolveDepthBuffer=w,o.storeMultisampledDepthBuffer=w);for(let $=0;$<I.length;$++){let O=I[$];O.setSize&&O.setSize(R,_),w&&O.needsDepthTexture===!0&&O.setDepthTexture&&O.setDepthTexture(c)}},this.begin=function(C,R){if(f||C.toneMapping===oi&&I.length===0)return!1;if(M=R,R!==null){let _=R.width,w=R.height;(o.width!==_||o.height!==w)&&this.setSize(_,w)}return E===!1&&C.setRenderTarget(o),p=C.toneMapping,C.toneMapping=oi,!0},this.hasRenderPass=function(){return E},this.end=function(C,R){C.toneMapping=p,f=!0;let _=o,w=l;for(let $=0;$<I.length;$++){let O=I[$];O.enabled!==!1&&(O.render(C,w,_,R),O.needsSwap!==!1&&(_=w,w=w===l?h:l))}if(x!==C.outputColorSpace||S!==C.toneMapping){x=C.outputColorSpace,S=C.toneMapping,g.defines={},st.getTransfer(x)===ft&&(g.defines.SRGB_TRANSFER="");let $=Ay[S];$&&(g.defines[$]=""),g.needsUpdate=!0}g.uniforms.tDiffuse.value=_.texture,C.setRenderTarget(M),C.render(a,m),M=null,f=!1},this.isCompositing=function(){return f},this.dispose=function(){o.dispose(),l!==null&&l.dispose(),h!==null&&h.dispose(),u.dispose(),g.dispose()}}var Lp=new gn,Dp=new wi(1,1),Np=new Ur(1),Up=new Rr,Op=new ga,Fp=new Nr,up=[],dp=[],fp=new Float32Array(16),pp=new Float32Array(9),mp=new Float32Array(4);function nr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=up[s];if(r===void 0&&(r=new Float32Array(s),up[s]=r),e!==0){i.toArray(r,0);for(let o=1,l=0;o!==e;++o)l+=t,n[o].toArray(r,l)}return r}function Vt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Gt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Rl(n,e){let t=dp[e];t===void 0&&(t=new Int32Array(e),dp[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function Ty(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function Ry(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2fv(this.addr,e),Gt(t,e)}}function Cy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Vt(t,e))return;n.uniform3fv(this.addr,e),Gt(t,e)}}function Py(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4fv(this.addr,e),Gt(t,e)}}function Iy(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;mp.set(i),n.uniformMatrix2fv(this.addr,!1,mp),Gt(t,i)}}function Ly(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;pp.set(i),n.uniformMatrix3fv(this.addr,!1,pp),Gt(t,i)}}function Dy(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;fp.set(i),n.uniformMatrix4fv(this.addr,!1,fp),Gt(t,i)}}function Ny(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function Uy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2iv(this.addr,e),Gt(t,e)}}function Oy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Vt(t,e))return;n.uniform3iv(this.addr,e),Gt(t,e)}}function Fy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4iv(this.addr,e),Gt(t,e)}}function By(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function ky(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2uiv(this.addr,e),Gt(t,e)}}function zy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Vt(t,e))return;n.uniform3uiv(this.addr,e),Gt(t,e)}}function Vy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4uiv(this.addr,e),Gt(t,e)}}function Cl(n){return n.version===0&&(n.compareFunction=Mh,n.needsUpdate=!0),n}function Gy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_2D_SHADOW?r=Cl(Dp):r=Lp,t.setTexture2D(e||r,s)}function Hy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Op,s)}function Wy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_CUBE_SHADOW?r=Cl(Np):r=Fp,t.setTextureCube(e||r,s)}function Xy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Up,s)}function $y(n){switch(n){case 5126:return Ty;case 35664:return Ry;case 35665:return Cy;case 35666:return Py;case 35674:return Iy;case 35675:return Ly;case 35676:return Dy;case 5124:case 35670:return Ny;case 35667:case 35671:return Uy;case 35668:case 35672:return Oy;case 35669:case 35673:return Fy;case 5125:return By;case 36294:return ky;case 36295:return zy;case 36296:return Vy;case 35678:case 36198:case 36298:case 36306:case 35682:return Gy;case 35679:case 36299:case 36307:return Hy;case 35680:case 36300:case 36308:case 36293:return Wy;case 36289:case 36303:case 36311:case 36292:return Xy}}function qy(n,e){n.uniform1fv(this.addr,e)}function Yy(n,e){let t=nr(e,this.size,2);n.uniform2fv(this.addr,t)}function Zy(n,e){let t=nr(e,this.size,3);n.uniform3fv(this.addr,t)}function Jy(n,e){let t=nr(e,this.size,4);n.uniform4fv(this.addr,t)}function Ky(n,e){let t=nr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function jy(n,e){let t=nr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function Qy(n,e){let t=nr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function ev(n,e){n.uniform1iv(this.addr,e)}function tv(n,e){n.uniform2iv(this.addr,e)}function nv(n,e){n.uniform3iv(this.addr,e)}function iv(n,e){n.uniform4iv(this.addr,e)}function sv(n,e){n.uniform1uiv(this.addr,e)}function rv(n,e){n.uniform2uiv(this.addr,e)}function ov(n,e){n.uniform3uiv(this.addr,e)}function av(n,e){n.uniform4uiv(this.addr,e)}function lv(n,e,t){let i=this.cache,s=e.length,r=Rl(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));let o;this.type===n.SAMPLER_2D_SHADOW?o=Cl(Dp):o=Lp;for(let l=0;l!==s;++l)t.setTexture2D(e[l]||o,r[l])}function cv(n,e,t){let i=this.cache,s=e.length,r=Rl(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Op,r[o])}function hv(n,e,t){let i=this.cache,s=e.length,r=Rl(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));let o;this.type===n.SAMPLER_CUBE_SHADOW?o=Cl(Np):o=Fp;for(let l=0;l!==s;++l)t.setTextureCube(e[l]||o,r[l])}function uv(n,e,t){let i=this.cache,s=e.length,r=Rl(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Up,r[o])}function dv(n){switch(n){case 5126:return qy;case 35664:return Yy;case 35665:return Zy;case 35666:return Jy;case 35674:return Ky;case 35675:return jy;case 35676:return Qy;case 5124:case 35670:return ev;case 35667:case 35671:return tv;case 35668:case 35672:return nv;case 35669:case 35673:return iv;case 5125:return sv;case 36294:return rv;case 36295:return ov;case 36296:return av;case 35678:case 36198:case 36298:case 36306:case 35682:return lv;case 35679:case 36299:case 36307:return cv;case 35680:case 36300:case 36308:case 36293:return hv;case 36289:case 36303:case 36311:case 36292:return uv}}var Oh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=$y(t.type)}},Fh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=dv(t.type)}},Bh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let l=s[r];l.setValue(e,t[l.id],i)}}},Nh=/(\w+)(\])?(\[|\.)?/g;function gp(n,e){n.seq.push(e),n.map[e.id]=e}function fv(n,e,t){let i=n.name,s=i.length;for(Nh.lastIndex=0;;){let r=Nh.exec(i),o=Nh.lastIndex,l=r[1],h=r[2]==="]",c=r[3];if(h&&(l=l|0),c===void 0||c==="["&&o+2===s){gp(t,c===void 0?new Oh(l,n,e):new Fh(l,n,e));break}else{let g=t.map[l];g===void 0&&(g=new Bh(l),gp(t,g)),t=g}}}var tr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let o=0;o<i;++o){let l=e.getActiveUniform(t,o),h=e.getUniformLocation(t,l.name);fv(l,h,this)}let s=[],r=[];for(let o of this.seq)o.type===e.SAMPLER_2D_SHADOW||o.type===e.SAMPLER_CUBE_SHADOW||o.type===e.SAMPLER_2D_ARRAY_SHADOW?s.push(o):r.push(o);s.length>0&&(this.seq=s.concat(r))}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let l=t[r],h=i[l.id];h.needsUpdate!==!1&&l.setValue(e,h.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function _p(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var pv=37297,mv=0;function gv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let l=o+1;i.push(`${l===e?">":" "} ${l}: ${t[o]}`)}return i.join(`
`)}var xp=new $e;function _v(n){st._getMatrix(xp,st.workingColorSpace,n);let e=`mat3( ${xp.elements.map(t=>t.toFixed(4))} )`;switch(st.getTransfer(n)){case Er:return[e,"LinearTransferOETF"];case ft:return[e,"sRGBTransferOETF"];default:return ke("WebGLProgram: Unsupported color space: ",n),[e,"LinearTransferOETF"]}}function yp(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),r=(n.getShaderInfoLog(e)||"").trim();if(i&&r==="")return"";let o=/ERROR: 0:(\d+)/.exec(r);if(o){let l=parseInt(o[1]);return t.toUpperCase()+`

`+r+`

`+gv(n.getShaderSource(e),l)}else return r}function xv(n,e){let t=_v(e);return[`vec4 ${n}( vec4 value ) {`,`	return ${t[1]}( vec4( ${t[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var yv={[oh]:"Linear",[ah]:"Reinhard",[lh]:"Cineon",[ch]:"ACESFilmic",[uh]:"AgX",[dh]:"Neutral",[hh]:"Custom"};function vv(n,e){let t=yv[e];return t===void 0?(ke("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+n+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Al=new V;function bv(){st.getLuminanceCoefficients(Al);let n=Al.x.toFixed(4),e=Al.y.toFixed(4),t=Al.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${n}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function Sv(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(to).join(`
`)}function Mv(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function wv(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,l=1;r.type===n.FLOAT_MAT2&&(l=2),r.type===n.FLOAT_MAT3&&(l=3),r.type===n.FLOAT_MAT4&&(l=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:l}}return t}function to(n){return n!==""}function vp(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,e.numLightProbeGrids)}function bp(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Av=/^[ \t]*#include +<([\w\d./]+)>/gm;function kh(n){return n.replace(Av,Ev)}function Ev(n,e){let t=et[e];if(t===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">");return kh(t)}var Tv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Sp(n){return n.replace(Tv,Rv)}function Rv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Mp(n){let e=`precision ${n.precision} float;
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
#define LOW_PRECISION`),e}var Cv={[$r]:"SHADOWMAP_TYPE_PCF",[Js]:"SHADOWMAP_TYPE_VSM"};function Pv(n){return Cv[n.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var Iv={[js]:"ENVMAP_MODE_REFRACTION"};function Lv(n){return n.envMap===!1?"ENVMAP_MODE_REFLECTION":Iv[n.envMapMode]||"ENVMAP_MODE_REFLECTION"}var Dv={[rh]:"ENVMAP_BLENDING_MULTIPLY",[kf]:"ENVMAP_BLENDING_MIX",[zf]:"ENVMAP_BLENDING_ADD"};function Nv(n){return n.envMap===!1?"ENVMAP_BLENDING_NONE":Dv[n.combine]||"ENVMAP_BLENDING_NONE"}function Uv(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,l=t.fragmentShader,h=Pv(t),c=t.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",u=Lv(t),g=Nv(t),a=Sv(t),m=Mv(r),x=s.createProgram(),S,f,p=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(S=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m].filter(to).join(`
`),S.length>0&&(S+=`
`),f=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m].filter(to).join(`
`),f.length>0&&(f+=`
`)):(S=[Mp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+t.diffuseRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+h:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(to).join(`
`),f=[Mp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+u:"",t.envMap?"#define "+g:"",t.envMapPMREM?"#define ENVMAP_MAX_LOD "+t.envMapMaxLod+".0":"",t.envMapPMREM?"#define ENVMAP_SIZE "+t.envMapSize+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+h:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==oi?"#define TONE_MAPPING":"",t.toneMapping!==oi?et.tonemapping_pars_fragment:"",t.toneMapping!==oi?vv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",et.colorspace_pars_fragment,xv("linearToOutputTexel",t.outputColorSpace),bv(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(to).join(`
`)),o=kh(o),o=vp(o,t),o=bp(o,t),l=kh(l),l=vp(l,t),l=bp(l,t),o=Sp(o),l=Sp(l),t.isRawShaderMaterial!==!0&&(p=`#version 300 es
`,S=[a,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+S,f=["#define varying in",t.glslVersion===wh?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===wh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+f);let M=p+S+o,I=p+f+l,E=_p(s,s.VERTEX_SHADER,M),C=_p(s,s.FRAGMENT_SHADER,I);s.attachShader(x,E),s.attachShader(x,C),t.index0AttributeName!==void 0?s.bindAttribLocation(x,0,t.index0AttributeName):t.hasPositionAttribute===!0&&s.bindAttribLocation(x,0,"position"),s.linkProgram(x);function R(O){if(n.debug.checkShaderErrors){let B=s.getProgramInfoLog(x)||"",Z=s.getShaderInfoLog(E)||"",K=s.getShaderInfoLog(C)||"",P=B.trim(),q=Z.trim(),te=K.trim(),F=!0,ie=!0;if(s.getProgramParameter(x,s.LINK_STATUS)===!1)if(F=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,x,E,C);else{let H=yp(s,E,"vertex"),re=yp(s,C,"fragment");We("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(x,s.VALIDATE_STATUS)+`

Material Name: `+O.name+`
Material Type: `+O.type+`

Program Info Log: `+P+`
`+H+`
`+re)}else P!==""?ke("WebGLProgram: Program Info Log:",P):(q===""||te==="")&&(ie=!1);ie&&(O.diagnostics={runnable:F,programLog:P,vertexShader:{log:q,prefix:S},fragmentShader:{log:te,prefix:f}})}s.deleteShader(E),s.deleteShader(C),_=new tr(s,x),w=wv(s,x)}let _;this.getUniforms=function(){return _===void 0&&R(this),_};let w;this.getAttributes=function(){return w===void 0&&R(this),w};let $=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return $===!1&&($=s.getProgramParameter(x,pv)),$},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(x),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=mv++,this.cacheKey=e,this.usedTimes=1,this.program=x,this.vertexShader=E,this.fragmentShader=C,this}var Ov=0,zh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,i){let s=this._getShaderCacheForMaterial(e);return s.has(t)===!1&&(s.add(t),t.usedTimes++),s.has(i)===!1&&(s.add(i),i.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Vh(e),t.set(e,i)),i}},Vh=class{constructor(e){this.id=Ov++,this.code=e,this.usedTimes=0}};function Fv(n){return n===qi||n===jr||n===Qr}function Bv(n,e,t,i,s,r){let o=new Cr,l=new zh,h=new Set,c=[],u=new Map,g=i.logarithmicDepthBuffer,a={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function m(_){return h.add(_),_===0?"uv":`uv${_}`}function x(_,w,$,O,B,Z){let K=O.fog,P=B.geometry,q=_.isMeshStandardMaterial||_.isMeshLambertMaterial||_.isMeshPhongMaterial?O.environment:null,te=_.isMeshStandardMaterial||_.isMeshLambertMaterial&&!_.envMap||_.isMeshPhongMaterial&&!_.envMap,F=e.get(_.envMap||q,te),ie=a[_.type],H=i.precision;_.precision!==null&&(H=i.getMaxPrecision(_.precision),H!==_.precision&&ke("WebGLProgram.getParameters:",_.precision,"not supported, using",H,"instead."));let re=P.morphAttributes.position||P.morphAttributes.normal||P.morphAttributes.color,ee=re!==void 0?re.length:0,Re=0;P.morphAttributes.position!==void 0&&(Re=1),P.morphAttributes.normal!==void 0&&(Re=2),P.morphAttributes.color!==void 0&&(Re=3);let Fe,j,ve,Te;if(ie){let Ae=li[ie];Fe=Ae.vertexShader,j=Ae.fragmentShader}else{Fe=_.vertexShader,j=_.fragmentShader;let Ae=l.getVertexShaderStage(_),tt=l.getFragmentShaderStage(_);l.update(_,Ae,tt),ve=Ae.id,Te=tt.id}let Ne=n.getRenderTarget(),we=n.state.buffers.depth.getReversed(),Ge=B.isInstancedMesh===!0,gt=B.isBatchedMesh===!0,Be=!!_.map,ht=!!_.matcap,ot=!!F,Ke=ot&&F.isPMREMTexture===!0,It=!!_.aoMap,wt=!!_.lightMap,Wt=!!_.bumpMap&&_.wireframe===!1,_t=!!_.normalMap,Bt=!!_.displacementMap,Lt=!!_.emissiveMap,At=!!_.metalnessMap,nn=!!_.roughnessMap,Jt=_.anisotropy>0,k=_.clearcoat>0,Yt=_.diffuseRoughness>0,pt=_.dispersion>0,mt=_.retroreflectivity>0,be=_.iridescence>0,Et=_.sheen>0,De=_.transmission>0,ze=Jt&&!!_.anisotropyMap,A=k&&!!_.clearcoatMap,y=k&&!!_.clearcoatNormalMap,G=k&&!!_.clearcoatRoughnessMap,ue=Yt&&!!_.diffuseRoughnessMap,ce=be&&!!_.iridescenceMap,fe=be&&!!_.iridescenceThicknessMap,de=Et&&!!_.sheenColorMap,Q=Et&&!!_.sheenRoughnessMap,ne=!!_.specularMap,_e=!!_.specularColorMap,L=!!_.specularIntensityMap,se=De&&!!_.transmissionMap,W=De&&!!_.thicknessMap,ge=!!_.gradientMap,pe=!!_.alphaMap,me=_.alphaTest>0,Ue=!!_.alphaHash,qe=!!_.extensions,he=oi;_.toneMapped&&(Ne===null||Ne.isXRRenderTarget===!0)&&(he=n.toneMapping);let Oe=Ke?F.isCompressedCubeTexture?F.image[0].mipmaps:F.mipmaps:null,He={shaderID:ie,shaderType:_.type,shaderName:_.name,vertexShader:Fe,fragmentShader:j,defines:_.defines,customVertexShaderID:ve,customFragmentShaderID:Te,isRawShaderMaterial:_.isRawShaderMaterial===!0,glslVersion:_.glslVersion,precision:H,batching:gt,batchingColor:gt&&B._colorsTexture!==null,instancing:Ge,instancingColor:Ge&&B.instanceColor!==null,instancingMorph:Ge&&B.morphTexture!==null,outputColorSpace:Ne===null?n.outputColorSpace:Ne.isXRRenderTarget===!0?Ne.texture.colorSpace:st.workingColorSpace,alphaToCoverage:!!_.alphaToCoverage,map:Be,matcap:ht,envMap:ot,envMapMode:ot&&F.mapping,envMapPMREM:Ke,envMapMaxLod:Ke?Oe.length-1:null,envMapSize:Ke?Oe[0].width:null,aoMap:It,lightMap:wt,bumpMap:Wt,normalMap:_t,displacementMap:Bt,emissiveMap:Lt,normalMapObjectSpace:_t&&_.normalMapType===Hf,normalMapTangentSpace:_t&&_.normalMapType===Ml,packedNormalMap:_t&&_.normalMapType===Ml&&Fv(_.normalMap.format),metalnessMap:At,roughnessMap:nn,anisotropy:Jt,anisotropyMap:ze,clearcoat:k,clearcoatMap:A,clearcoatNormalMap:y,clearcoatRoughnessMap:G,diffuseRoughness:Yt,diffuseRoughnessMap:ue,dispersion:pt,retroreflection:mt,iridescence:be,iridescenceMap:ce,iridescenceThicknessMap:fe,sheen:Et,sheenColorMap:de,sheenRoughnessMap:Q,specularMap:ne,specularColorMap:_e,specularIntensityMap:L,transmission:De,transmissionMap:se,thicknessMap:W,gradientMap:ge,opaque:_.transparent===!1&&_.blending===Ks&&_.alphaToCoverage===!1,alphaMap:pe,alphaTest:me,alphaHash:Ue,combine:_.combine,mapUv:Be&&m(_.map.channel),aoMapUv:It&&m(_.aoMap.channel),lightMapUv:wt&&m(_.lightMap.channel),bumpMapUv:Wt&&m(_.bumpMap.channel),normalMapUv:_t&&m(_.normalMap.channel),displacementMapUv:Bt&&m(_.displacementMap.channel),emissiveMapUv:Lt&&m(_.emissiveMap.channel),metalnessMapUv:At&&m(_.metalnessMap.channel),roughnessMapUv:nn&&m(_.roughnessMap.channel),anisotropyMapUv:ze&&m(_.anisotropyMap.channel),clearcoatMapUv:A&&m(_.clearcoatMap.channel),clearcoatNormalMapUv:y&&m(_.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:G&&m(_.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:ue&&m(_.diffuseRoughnessMap.channel),iridescenceMapUv:ce&&m(_.iridescenceMap.channel),iridescenceThicknessMapUv:fe&&m(_.iridescenceThicknessMap.channel),sheenColorMapUv:de&&m(_.sheenColorMap.channel),sheenRoughnessMapUv:Q&&m(_.sheenRoughnessMap.channel),specularMapUv:ne&&m(_.specularMap.channel),specularColorMapUv:_e&&m(_.specularColorMap.channel),specularIntensityMapUv:L&&m(_.specularIntensityMap.channel),transmissionMapUv:se&&m(_.transmissionMap.channel),thicknessMapUv:W&&m(_.thicknessMap.channel),alphaMapUv:pe&&m(_.alphaMap.channel),vertexTangents:!!P.attributes.tangent&&(_t||Jt),vertexNormals:!!P.attributes.normal,vertexColors:_.vertexColors,vertexAlphas:_.vertexColors===!0&&!!P.attributes.color&&P.attributes.color.itemSize===4,pointsUvs:B.isPoints===!0&&!!P.attributes.uv&&(Be||pe),fog:!!K,useFog:_.fog===!0,fogExp2:!!K&&K.isFogExp2,flatShading:_.wireframe===!1&&(_.flatShading===!0||P.attributes.normal===void 0&&_t===!1&&(_.isMeshLambertMaterial||_.isMeshPhongMaterial||_.isMeshStandardMaterial||_.isMeshPhysicalMaterial)),sizeAttenuation:_.sizeAttenuation===!0,logarithmicDepthBuffer:g,reversedDepthBuffer:we,skinning:B.isSkinnedMesh===!0,hasPositionAttribute:P.attributes.position!==void 0,morphTargets:P.morphAttributes.position!==void 0,morphNormals:P.morphAttributes.normal!==void 0,morphColors:P.morphAttributes.color!==void 0,morphTargetsCount:ee,morphTextureStride:Re,numSunLights:w.sun.length,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numSunLightShadows:w.sunShadowMap.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numLightProbeGrids:Z.filter(Ae=>Ae.texture!==null).length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:_.dithering,shadowMapEnabled:n.shadowMap.enabled&&$.length>0,shadowMapType:n.shadowMap.type,toneMapping:he,decodeVideoTexture:Be&&_.map.isVideoTexture===!0&&st.getTransfer(_.map.colorSpace)===ft,decodeVideoTextureEmissive:Lt&&_.emissiveMap.isVideoTexture===!0&&st.getTransfer(_.emissiveMap.colorSpace)===ft,premultipliedAlpha:_.premultipliedAlpha,doubleSided:_.side===On,flipSided:_.side===un,useDepthPacking:_.depthPacking>=0,depthPacking:_.depthPacking||0,index0AttributeName:_.index0AttributeName,extensionClipCullDistance:qe&&_.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(qe&&_.extensions.multiDraw===!0||gt)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:_.customProgramCacheKey()};return He.vertexUv1s=h.has(1),He.vertexUv2s=h.has(2),He.vertexUv3s=h.has(3),h.clear(),He}function S(_){let w=[];if(_.shaderID?w.push(_.shaderID):(w.push(_.customVertexShaderID),w.push(_.customFragmentShaderID)),_.defines!==void 0)for(let $ in _.defines)w.push($),w.push(_.defines[$]);return _.isRawShaderMaterial===!1&&(f(w,_),p(w,_),w.push(n.outputColorSpace)),w.push(_.customProgramCacheKey),w.join()}function f(_,w){_.push(w.precision),_.push(w.outputColorSpace),_.push(w.envMapMode),_.push(w.envMapPMREM),_.push(w.envMapMaxLod),_.push(w.envMapSize),_.push(w.mapUv),_.push(w.alphaMapUv),_.push(w.lightMapUv),_.push(w.aoMapUv),_.push(w.bumpMapUv),_.push(w.normalMapUv),_.push(w.displacementMapUv),_.push(w.emissiveMapUv),_.push(w.metalnessMapUv),_.push(w.roughnessMapUv),_.push(w.anisotropyMapUv),_.push(w.clearcoatMapUv),_.push(w.clearcoatNormalMapUv),_.push(w.clearcoatRoughnessMapUv),_.push(w.diffuseRoughnessMapUv),_.push(w.iridescenceMapUv),_.push(w.iridescenceThicknessMapUv),_.push(w.sheenColorMapUv),_.push(w.sheenRoughnessMapUv),_.push(w.specularMapUv),_.push(w.specularColorMapUv),_.push(w.specularIntensityMapUv),_.push(w.transmissionMapUv),_.push(w.thicknessMapUv),_.push(w.combine),_.push(w.fogExp2),_.push(w.sizeAttenuation),_.push(w.morphTargetsCount),_.push(w.numSunLights),_.push(w.numDirLights),_.push(w.numPointLights),_.push(w.numSpotLights),_.push(w.numSpotLightMaps),_.push(w.numHemiLights),_.push(w.numRectAreaLights),_.push(w.numSunLightShadows),_.push(w.numDirLightShadows),_.push(w.numPointLightShadows),_.push(w.numSpotLightShadows),_.push(w.numSpotLightShadowsWithMaps),_.push(w.numLightProbes),_.push(w.numLightProbeGrids),_.push(w.shadowMapType),_.push(w.toneMapping),_.push(w.numClippingPlanes),_.push(w.numClipIntersection),_.push(w.depthPacking)}function p(_,w){o.disableAll(),w.instancing&&o.enable(0),w.instancingColor&&o.enable(1),w.instancingMorph&&o.enable(2),w.matcap&&o.enable(3),w.envMap&&o.enable(4),w.normalMapObjectSpace&&o.enable(5),w.normalMapTangentSpace&&o.enable(6),w.clearcoat&&o.enable(7),w.iridescence&&o.enable(8),w.alphaTest&&o.enable(9),w.vertexColors&&o.enable(10),w.vertexAlphas&&o.enable(11),w.vertexUv1s&&o.enable(12),w.vertexUv2s&&o.enable(13),w.vertexUv3s&&o.enable(14),w.vertexTangents&&o.enable(15),w.anisotropy&&o.enable(16),w.alphaHash&&o.enable(17),w.batching&&o.enable(18),w.dispersion&&o.enable(19),w.retroreflection&&o.enable(24),w.diffuseRoughness&&o.enable(25),w.batchingColor&&o.enable(20),w.gradientMap&&o.enable(21),w.packedNormalMap&&o.enable(22),w.vertexNormals&&o.enable(23),_.push(o.mask),o.disableAll(),w.fog&&o.enable(0),w.useFog&&o.enable(1),w.flatShading&&o.enable(2),w.logarithmicDepthBuffer&&o.enable(3),w.reversedDepthBuffer&&o.enable(4),w.skinning&&o.enable(5),w.morphTargets&&o.enable(6),w.morphNormals&&o.enable(7),w.morphColors&&o.enable(8),w.premultipliedAlpha&&o.enable(9),w.shadowMapEnabled&&o.enable(10),w.doubleSided&&o.enable(11),w.flipSided&&o.enable(12),w.useDepthPacking&&o.enable(13),w.dithering&&o.enable(14),w.transmission&&o.enable(15),w.sheen&&o.enable(16),w.opaque&&o.enable(17),w.pointsUvs&&o.enable(18),w.decodeVideoTexture&&o.enable(19),w.decodeVideoTextureEmissive&&o.enable(20),w.alphaToCoverage&&o.enable(21),w.numLightProbeGrids>0&&o.enable(22),w.hasPositionAttribute&&o.enable(23),_.push(o.mask)}function M(_){let w=a[_.type],$;if(w){let O=li[w];$=sp.clone(O.uniforms)}else $=_.uniforms;return $}function I(_,w){let $=u.get(w);return $!==void 0?++$.usedTimes:($=new Uv(n,w,_,s),c.push($),u.set(w,$)),$}function E(_){if(--_.usedTimes===0){let w=c.indexOf(_);c[w]=c[c.length-1],c.pop(),u.delete(_.cacheKey),_.destroy()}}function C(_){l.remove(_)}function R(){l.dispose()}return{getParameters:x,getProgramCacheKey:S,getUniforms:M,acquireProgram:I,releaseProgram:E,releaseShaderCache:C,programs:c,dispose:R}}function kv(){let n=new WeakMap;function e(o){return n.has(o)}function t(o){let l=n.get(o);return l===void 0&&(l={},n.set(o,l)),l}function i(o){n.delete(o)}function s(o,l,h){n.get(o)[l]=h}function r(){n=new WeakMap}return{has:e,get:t,remove:i,update:s,dispose:r}}function zv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.materialVariant!==e.materialVariant?n.materialVariant-e.materialVariant:n.z!==e.z?n.z-e.z:n.id-e.id}function wp(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Ap(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(a){let m=0;return a.isInstancedMesh&&(m+=2),a.isSkinnedMesh&&(m+=1),m}function l(a,m,x,S,f,p){let M=n[e];return M===void 0?(M={id:a.id,object:a,geometry:m,material:x,materialVariant:o(a),groupOrder:S,renderOrder:a.renderOrder,z:f,group:p},n[e]=M):(M.id=a.id,M.object=a,M.geometry=m,M.material=x,M.materialVariant=o(a),M.groupOrder=S,M.renderOrder=a.renderOrder,M.z=f,M.group=p),e++,M}function h(a,m,x,S,f,p,M){M.reversedDepth===!0&&(f=-f);let I=l(a,m,x,S,f,p);x.transmission>0?i.push(I):x.transparent===!0?s.push(I):t.push(I)}function c(a,m,x,S,f,p){let M=l(a,m,x,S,f,p);x.transmission>0?i.unshift(M):x.transparent===!0?s.unshift(M):t.unshift(M)}function u(a,m){t.length>1&&t.sort(a||zv),i.length>1&&i.sort(m||wp),s.length>1&&s.sort(m||wp)}function g(){for(let a=e,m=n.length;a<m;a++){let x=n[a];if(x.id===null)break;x.id=null,x.object=null,x.geometry=null,x.material=null,x.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:h,unshift:c,finish:g,sort:u}}function Vv(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Ap,n.set(i,[o])):s>=r.length?(o=new Ap,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Gv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new V,color:new it};break;case"SpotLight":t={position:new V,direction:new V,color:new it,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new V,color:new it,distance:0,decay:0};break;case"HemisphereLight":t={direction:new V,skyColor:new it,groundColor:new it};break;case"RectAreaLight":t={color:new it,position:new V,halfWidth:new V,halfHeight:new V};break}return n[e.id]=t,t}}}function Hv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Xe};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Xe};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Xe,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var Wv=0;function Xv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function $v(n){let e=new Gv,t=Hv(),i={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new V);let s=new V,r=new bt,o=new bt;function l(c){let u=0,g=0,a=0;for(let Z=0;Z<9;Z++)i.probe[Z].set(0,0,0);let m=0,x=0,S=0,f=0,p=0,M=0,I=0,E=0,C=0,R=0,_=0,w=0,$=0,O=0;c.sort(Xv);for(let Z=0,K=c.length;Z<K;Z++){let P=c[Z],q=P.color,te=P.intensity,F=P.distance,ie=null;if(P.shadow&&P.shadow.map&&(P.shadow.map.texture.format===qi?ie=P.shadow.map.texture:ie=P.shadow.map.depthTexture||P.shadow.map.texture),P.isAmbientLight)u+=q.r*te,g+=q.g*te,a+=q.b*te;else if(P.isLightProbe){for(let H=0;H<9;H++)i.probe[H].addScaledVector(P.sh.coefficients[H],te);O++}else if(P.isSunLight){let H=e.get(P);if(H.color.copy(P.color).multiplyScalar(P.intensity),P.castShadow){let re=P.shadow,ee=t.get(P);ee.shadowIntensity=re.intensity,ee.shadowBias=re.bias,ee.shadowNormalBias=re.normalBias,ee.shadowRadius=re.radius,ee.shadowMapSize.copy(re.mapSize).multiply(re.getFrameExtents()),i.sunShadow[x]=ee,i.sunShadowMap[x]=ie;let Re=re.getViewportCount();for(let Fe=0;Fe<Re;Fe++)i.sunShadowMatrix[S+Fe]=re.getMatrix(Fe),i.sunShadowCascade[S+Fe]=re._cascadeData[Fe];S+=Re,x++}i.sun[m]=H,m++}else if(P.isDirectionalLight){let H=e.get(P);if(H.color.copy(P.color).multiplyScalar(P.intensity),P.castShadow){let re=P.shadow,ee=t.get(P);ee.shadowIntensity=re.intensity,ee.shadowBias=re.bias,ee.shadowNormalBias=re.normalBias,ee.shadowRadius=re.radius,ee.shadowMapSize=re.mapSize,i.directionalShadow[f]=ee,i.directionalShadowMap[f]=ie,i.directionalShadowMatrix[f]=P.shadow.matrix,C++}i.directional[f]=H,f++}else if(P.isSpotLight){let H=e.get(P);H.position.setFromMatrixPosition(P.matrixWorld),H.color.copy(q).multiplyScalar(te),H.distance=F,H.coneCos=Math.cos(P.angle),H.penumbraCos=Math.cos(P.angle*(1-P.penumbra)),H.decay=P.decay,i.spot[M]=H;let re=P.shadow;if(P.map&&(i.spotLightMap[w]=P.map,w++,re.updateMatrices(P),P.castShadow&&$++),i.spotLightMatrix[M]=re.matrix,P.castShadow){let ee=t.get(P);ee.shadowIntensity=re.intensity,ee.shadowBias=re.bias,ee.shadowNormalBias=re.normalBias,ee.shadowRadius=re.radius,ee.shadowMapSize=re.mapSize,i.spotShadow[M]=ee,i.spotShadowMap[M]=ie,_++}M++}else if(P.isRectAreaLight){let H=e.get(P);H.color.copy(q).multiplyScalar(te),H.halfWidth.set(P.width*.5,0,0),H.halfHeight.set(0,P.height*.5,0),i.rectArea[I]=H,I++}else if(P.isPointLight){let H=e.get(P);if(H.color.copy(P.color).multiplyScalar(P.intensity),H.distance=P.distance,H.decay=P.decay,P.castShadow){let re=P.shadow,ee=t.get(P);ee.shadowIntensity=re.intensity,ee.shadowBias=re.bias,ee.shadowNormalBias=re.normalBias,ee.shadowRadius=re.radius,ee.shadowMapSize=re.mapSize,ee.shadowCameraNear=re.camera.near,ee.shadowCameraFar=re.camera.far,i.pointShadow[p]=ee,i.pointShadowMap[p]=ie,i.pointShadowMatrix[p]=P.shadow.matrix,R++}i.point[p]=H,p++}else if(P.isHemisphereLight){let H=e.get(P);H.skyColor.copy(P.color).multiplyScalar(te),H.groundColor.copy(P.groundColor).multiplyScalar(te),i.hemi[E]=H,E++}}I>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=Ee.LTC_FLOAT_1,i.rectAreaLTC2=Ee.LTC_FLOAT_2):(i.rectAreaLTC1=Ee.LTC_HALF_1,i.rectAreaLTC2=Ee.LTC_HALF_2)),i.ambient[0]=u,i.ambient[1]=g,i.ambient[2]=a;let B=i.hash;(B.sunLength!==m||B.directionalLength!==f||B.pointLength!==p||B.spotLength!==M||B.rectAreaLength!==I||B.hemiLength!==E||B.numSunShadows!==x||B.numDirectionalShadows!==C||B.numPointShadows!==R||B.numSpotShadows!==_||B.numSpotMaps!==w||B.numLightProbes!==O)&&(i.sun.length=m,i.directional.length=f,i.spot.length=M,i.rectArea.length=I,i.point.length=p,i.hemi.length=E,i.sunShadow.length=x,i.sunShadowMap.length=x,i.sunShadowMatrix.length=S,i.sunShadowCascade.length=S,i.directionalShadow.length=C,i.directionalShadowMap.length=C,i.directionalShadowMatrix.length=C,i.pointShadow.length=R,i.pointShadowMap.length=R,i.pointShadowMatrix.length=R,i.spotShadow.length=_,i.spotShadowMap.length=_,i.spotLightMatrix.length=_+w-$,i.spotLightMap.length=w,i.numSpotLightShadowsWithMaps=$,i.numLightProbes=O,B.sunLength=m,B.directionalLength=f,B.pointLength=p,B.spotLength=M,B.rectAreaLength=I,B.hemiLength=E,B.numSunShadows=x,B.numDirectionalShadows=C,B.numPointShadows=R,B.numSpotShadows=_,B.numSpotMaps=w,B.numLightProbes=O,i.version=Wv++)}function h(c,u){let g=0,a=0,m=0,x=0,S=0,f=0,p=u.matrixWorldInverse;for(let M=0,I=c.length;M<I;M++){let E=c[M];if(E.isSunLight){let C=i.sun[g];C.direction.setFromMatrixPosition(E.matrixWorld),C.direction.transformDirection(p),g++}else if(E.isDirectionalLight){let C=i.directional[a];C.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),C.direction.sub(s),C.direction.transformDirection(p),a++}else if(E.isSpotLight){let C=i.spot[x];C.position.setFromMatrixPosition(E.matrixWorld),C.position.applyMatrix4(p),C.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),C.direction.sub(s),C.direction.transformDirection(p),x++}else if(E.isRectAreaLight){let C=i.rectArea[S];C.position.setFromMatrixPosition(E.matrixWorld),C.position.applyMatrix4(p),o.identity(),r.copy(E.matrixWorld),r.premultiply(p),o.extractRotation(r),C.halfWidth.set(E.width*.5,0,0),C.halfHeight.set(0,E.height*.5,0),C.halfWidth.applyMatrix4(o),C.halfHeight.applyMatrix4(o),S++}else if(E.isPointLight){let C=i.point[m];C.position.setFromMatrixPosition(E.matrixWorld),C.position.applyMatrix4(p),m++}else if(E.isHemisphereLight){let C=i.hemi[f];C.direction.setFromMatrixPosition(E.matrixWorld),C.direction.transformDirection(p),f++}}}return{setup:l,setupView:h,state:i}}function Ep(n){let e=new $v(n),t=[],i=[],s=[];function r(g){u.camera=g,t.length=0,i.length=0,s.length=0}function o(g){g.isLightProbeGrid?s.push(g):t.push(g)}function l(g){i.push(g)}function h(){e.setup(t),s.sort((g,a)=>g.priority-a.priority||g.id-a.id)}function c(g){e.setupView(t,g)}let u={lightsArray:t,shadowsArray:i,lightProbeGridArray:s,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:u,setupLights:h,setupLightsView:c,pushLight:o,pushShadow:l}}function qv(n){let e=new WeakMap;function t(s,r=0){let o=e.get(s),l;return o===void 0?(l=new Ep(n),e.set(s,[l])):r>=o.length?(l=new Ep(n),o.push(l)):l=o[r],l}function i(){e=new WeakMap}return{get:t,dispose:i}}var Yv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Zv=`uniform sampler2D shadow_pass;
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
}`,Jv=[new V(1,0,0),new V(-1,0,0),new V(0,1,0),new V(0,-1,0),new V(0,0,1),new V(0,0,-1)],Kv=[new V(0,-1,0),new V(0,-1,0),new V(0,0,1),new V(0,0,-1),new V(0,-1,0),new V(0,-1,0)],Tp=new bt,eo=new V,Uh=new V;function jv(n,e,t){let i=new zi,s=new Xe,r=new Xe,o=new St,l=new wa,h=new Aa,c={},u=t.maxTextureSize,g={[$i]:un,[un]:$i,[On]:On},a=new ri({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Xe},radius:{value:4}},vertexShader:Yv,fragmentShader:Zv}),m=a.clone();m.defines.HORIZONTAL_PASS=1;let x=new _n;x.setAttribute("position",new cn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let S=new Un(x,a),f=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=$r;let p=this.type;this.render=function(R,_,w){if(f.enabled===!1||f.autoUpdate===!1&&f.needsUpdate===!1||R.length===0)return;this.type===vf&&(ke("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=$r);let $=n.getRenderTarget(),O=n.getActiveCubeFace(),B=n.getActiveMipmapLevel(),Z=n.state;Z.setBlending(hs),Z.buffers.depth.getReversed()===!0?Z.buffers.color.setClear(0,0,0,0):Z.buffers.color.setClear(1,1,1,1),Z.buffers.depth.setTest(!0),Z.setScissorTest(!1);let K=p!==this.type;K&&_.traverse(function(P){P.material&&(Array.isArray(P.material)?P.material.forEach(q=>q.needsUpdate=!0):P.material.needsUpdate=!0)});for(let P=0,q=R.length;P<q;P++){let te=R[P],F=te.shadow;if(F===void 0){ke("WebGLShadowMap:",te,"has no shadow.");continue}if(F.autoUpdate===!1&&F.needsUpdate===!1)continue;s.copy(F.mapSize);let ie=F.getFrameExtents();s.multiply(ie),r.copy(F.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(r.x=Math.floor(u/ie.x),s.x=r.x*ie.x,F.mapSize.x=r.x),s.y>u&&(r.y=Math.floor(u/ie.y),s.y=r.y*ie.y,F.mapSize.y=r.y));let H=n.state.buffers.depth.getReversed();if(F.camera._reversedDepth=H,F.map===null||K===!0){if(F.map!==null&&(F.map.depthTexture!==null&&(F.map.depthTexture.dispose(),F.map.depthTexture=null),F.map.dispose()),this.type===Js){if(te.isPointLight){ke("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}F.map=new Cn(s.x,s.y,{format:qi,type:Jn,minFilter:hn,magFilter:hn,generateMipmaps:!1}),F.map.texture.name=te.name+".shadowMap",F.map.depthTexture=new wi(s.x,s.y,Zn),F.map.depthTexture.name=te.name+".shadowMapDepth",F.map.depthTexture.format=bi,F.map.depthTexture.compareFunction=null,F.map.depthTexture.minFilter=qt,F.map.depthTexture.magFilter=qt}else te.isPointLight?(F.map=new no(s.x),F.map.depthTexture=new Ur(s.x,Yn)):(F.map=new Cn(s.x,s.y),F.map.depthTexture=new wi(s.x,s.y,Yn)),F.map.depthTexture.name=te.name+".shadowMap",F.map.depthTexture.format=bi,this.type===$r?(F.map.depthTexture.compareFunction=H?Sh:bh,F.map.depthTexture.minFilter=hn,F.map.depthTexture.magFilter=hn):(F.map.depthTexture.compareFunction=null,F.map.depthTexture.minFilter=qt,F.map.depthTexture.magFilter=qt);F.camera.updateProjectionMatrix()}F.map.isWebGLCubeRenderTarget!==!0&&(F.map.width!==s.x||F.map.height!==s.y)&&F.map.setSize(s.x,s.y);let re=F.map.isWebGLCubeRenderTarget?6:F.getViewportCount();te.isPointLight!==!0&&F.updateMatrices(te,w);let ee=(F.camera.layers.mask&4294967294)!==0?F.camera.layers:w.layers;for(let Re=0;Re<re;Re++){let Fe=F.getCamera(Re);if(te.isPointLight){let j=F.camera,ve=F.matrix,Te=te.distance||j.far;Te!==j.far&&(j.far=Te,j.updateProjectionMatrix()),eo.setFromMatrixPosition(te.matrixWorld),j.position.copy(eo),Uh.copy(j.position),Uh.add(Jv[Re]),j.up.copy(Kv[Re]),j.lookAt(Uh),j.updateMatrixWorld(),ve.makeTranslation(-eo.x,-eo.y,-eo.z),Tp.multiplyMatrices(j.projectionMatrix,j.matrixWorldInverse),F._frustum.setFromProjectionMatrix(Tp,j.coordinateSystem,j.reversedDepth)}if(F.map.isWebGLCubeRenderTarget)n.setRenderTarget(F.map,Re),n.clear();else{Re===0&&(n.setRenderTarget(F.map),n.clear());let j=F.getViewport(Re);o.set(r.x*j.x,r.y*j.y,r.x*j.z,r.y*j.w),Z.viewport(o)}i=F.getFrustum(Re),E(_,w,Fe,te,ee,this.type)}F.isPointLightShadow!==!0&&this.type===Js&&M(F,w),F.needsUpdate=!1}p=this.type,f.needsUpdate=!1,n.setRenderTarget($,O,B)};function M(R,_){let w=e.update(S);a.defines.VSM_SAMPLES!==R.blurSamples&&(a.defines.VSM_SAMPLES=R.blurSamples,m.defines.VSM_SAMPLES=R.blurSamples,a.needsUpdate=!0,m.needsUpdate=!0),R.mapPass===null?R.mapPass=new Cn(s.x,s.y,{format:qi,type:Jn}):(R.mapPass.width!==R.map.width||R.mapPass.height!==R.map.height)&&R.mapPass.setSize(R.map.width,R.map.height),a.uniforms.shadow_pass.value=R.map.depthTexture,a.uniforms.resolution.value.set(R.map.width,R.map.height),a.uniforms.radius.value=R.radius,n.setRenderTarget(R.mapPass),n.clear(),n.renderBufferDirect(_,null,w,a,S,null),m.uniforms.shadow_pass.value=R.mapPass.texture,m.uniforms.resolution.value.set(R.map.width,R.map.height),m.uniforms.radius.value=R.radius,n.setRenderTarget(R.map),n.clear(),n.renderBufferDirect(_,null,w,m,S,null)}function I(R,_,w,$){let O=null,B=w.isPointLight===!0?R.customDistanceMaterial:R.customDepthMaterial;if(B!==void 0)O=B;else if(O=w.isPointLight===!0?h:l,n.localClippingEnabled&&_.clipShadows===!0&&Array.isArray(_.clippingPlanes)&&_.clippingPlanes.length!==0||_.displacementMap&&_.displacementScale!==0||_.alphaMap&&_.alphaTest>0||_.map&&_.alphaTest>0||_.alphaToCoverage===!0){let Z=O.uuid,K=_.uuid,P=c[Z];P===void 0&&(P={},c[Z]=P);let q=P[K];q===void 0&&(q=O.clone(),P[K]=q,_.addEventListener("dispose",C)),O=q}if(O.visible=_.visible,O.wireframe=_.wireframe,$===Js?O.side=_.shadowSide!==null?_.shadowSide:_.side:O.side=_.shadowSide!==null?_.shadowSide:g[_.side],O.alphaMap=_.alphaMap,O.alphaTest=_.alphaToCoverage===!0?.5:_.alphaTest,O.map=_.map,O.clipShadows=_.clipShadows,O.clippingPlanes=_.clippingPlanes,O.clipIntersection=_.clipIntersection,O.displacementMap=_.displacementMap,O.displacementScale=_.displacementScale,O.displacementBias=_.displacementBias,O.wireframeLinewidth=_.wireframeLinewidth,O.linewidth=_.linewidth,w.isPointLight===!0&&O.isMeshDistanceMaterial===!0){let Z=n.properties.get(O);Z.light=w}return O}function E(R,_,w,$,O,B){if(R.visible===!1)return;if(R.layers.test(O)&&(R.isMesh||R.isLine||R.isPoints)&&(R.castShadow||R.receiveShadow&&B===Js)&&(!R.frustumCulled||R.intersectsFrustum(i))){R.modelViewMatrix.multiplyMatrices(w.matrixWorldInverse,R.matrixWorld);let P=e.update(R),q=R.material;if(Array.isArray(q)){let te=P.groups;for(let F=0,ie=te.length;F<ie;F++){let H=te[F],re=q[H.materialIndex];if(re&&re.visible){let ee=I(R,re,$,B);R.onBeforeShadow(n,R,_,w,P,ee,H),n.renderBufferDirect(w,null,P,ee,R,H),R.onAfterShadow(n,R,_,w,P,ee,H)}}}else if(q.visible){let te=I(R,q,$,B);R.onBeforeShadow(n,R,_,w,P,te,null),n.renderBufferDirect(w,null,P,te,R,null),R.onAfterShadow(n,R,_,w,P,te,null)}}let K=R.children;for(let P=0,q=K.length;P<q;P++)E(K[P],_,w,$,O,B)}function C(R){R.target.removeEventListener("dispose",C);for(let w in c){let $=c[w],O=R.target.uuid;O in $&&($[O].dispose(),delete $[O])}}}function Qv(n,e){function t(){let L=!1,se=new St,W=null,ge=new St(0,0,0,0);return{setMask:function(pe){W!==pe&&!L&&(n.colorMask(pe,pe,pe,pe),W=pe)},setLocked:function(pe){L=pe},setClear:function(pe,me,Ue,qe,he){he===!0&&(pe*=qe,me*=qe,Ue*=qe),se.set(pe,me,Ue,qe),ge.equals(se)===!1&&(n.clearColor(pe,me,Ue,qe),ge.copy(se))},reset:function(){L=!1,W=null,ge.set(-1,0,0,0)}}}function i(){let L=!1,se=!1,W=null,ge=null,pe=null;return{setReversed:function(me){if(se!==me){let Ue=e.get("EXT_clip_control");me?Ue.clipControlEXT(Ue.LOWER_LEFT_EXT,Ue.ZERO_TO_ONE_EXT):Ue.clipControlEXT(Ue.LOWER_LEFT_EXT,Ue.NEGATIVE_ONE_TO_ONE_EXT),se=me;let qe=pe;pe=null,this.setClear(qe)}},getReversed:function(){return se},setTest:function(me){me?we(n.DEPTH_TEST):Ge(n.DEPTH_TEST)},setMask:function(me){W!==me&&!L&&(n.depthMask(me),W=me)},setFunc:function(me){if(se&&(me=ep[me]),ge!==me){switch(me){case sa:n.depthFunc(n.NEVER);break;case ra:n.depthFunc(n.ALWAYS);break;case oa:n.depthFunc(n.LESS);break;case zs:n.depthFunc(n.LEQUAL);break;case aa:n.depthFunc(n.EQUAL);break;case la:n.depthFunc(n.GEQUAL);break;case ca:n.depthFunc(n.GREATER);break;case ha:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ge=me}},setLocked:function(me){L=me},setClear:function(me){pe!==me&&(pe=me,se&&(me=1-me),n.clearDepth(me))},reset:function(){L=!1,W=null,ge=null,pe=null,se=!1}}}function s(){let L=!1,se=null,W=null,ge=null,pe=null,me=null,Ue=null,qe=null,he=null;return{setTest:function(Oe){L||(Oe?we(n.STENCIL_TEST):Ge(n.STENCIL_TEST))},setMask:function(Oe){se!==Oe&&!L&&(n.stencilMask(Oe),se=Oe)},setFunc:function(Oe,He,Ae){(W!==Oe||ge!==He||pe!==Ae)&&(n.stencilFunc(Oe,He,Ae),W=Oe,ge=He,pe=Ae)},setOp:function(Oe,He,Ae){(me!==Oe||Ue!==He||qe!==Ae)&&(n.stencilOp(Oe,He,Ae),me=Oe,Ue=He,qe=Ae)},setLocked:function(Oe){L=Oe},setClear:function(Oe){he!==Oe&&(n.clearStencil(Oe),he=Oe)},reset:function(){L=!1,se=null,W=null,ge=null,pe=null,me=null,Ue=null,qe=null,he=null}}}let r=new t,o=new i,l=new s,h={},c=new WeakMap,u={},g={},a={},m=new WeakMap,x=[],S=null,f=!1,p=null,M=null,I=null,E=null,C=null,R=null,_=null,w=new it(0,0,0),$=0,O=!1,B=null,Z=null,K=null,P=null,q=null,te=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),F=!1,ie=0,H=n.getParameter(n.VERSION);H.indexOf("WebGL")!==-1?(ie=parseFloat(/^WebGL (\d)/.exec(H)[1]),F=ie>=1):H.indexOf("OpenGL ES")!==-1&&(ie=parseFloat(/^OpenGL ES (\d)/.exec(H)[1]),F=ie>=2);let re=null,ee={},Re=n.getParameter(n.SCISSOR_BOX),Fe=n.getParameter(n.VIEWPORT),j=new St().fromArray(Re),ve=new St().fromArray(Fe);function Te(L,se,W,ge){let pe=new Uint8Array(4),me=n.createTexture();n.bindTexture(L,me),n.texParameteri(L,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(L,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Ue=0;Ue<W;Ue++)L===n.TEXTURE_3D||L===n.TEXTURE_2D_ARRAY?n.texImage3D(se,0,n.RGBA,1,1,ge,0,n.RGBA,n.UNSIGNED_BYTE,pe):n.texImage2D(se+Ue,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,pe);return me}let Ne={};Ne[n.TEXTURE_2D]=Te(n.TEXTURE_2D,n.TEXTURE_2D,1),Ne[n.TEXTURE_CUBE_MAP]=Te(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),Ne[n.TEXTURE_2D_ARRAY]=Te(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Ne[n.TEXTURE_3D]=Te(n.TEXTURE_3D,n.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),l.setClear(0),we(n.DEPTH_TEST),o.setFunc(zs),Wt(!1),_t(Qc),we(n.CULL_FACE),It(hs);function we(L){u[L]!==!0&&(n.enable(L),u[L]=!0)}function Ge(L){u[L]!==!1&&(n.disable(L),u[L]=!1)}function gt(L,se){return a[L]!==se?(n.bindFramebuffer(L,se),a[L]=se,L===n.DRAW_FRAMEBUFFER&&(a[n.FRAMEBUFFER]=se),L===n.FRAMEBUFFER&&(a[n.DRAW_FRAMEBUFFER]=se),!0):!1}function Be(L,se){let W=x,ge=!1;if(L){W=m.get(se),W===void 0&&(W=[],m.set(se,W));let pe=L.textures;if(W.length!==pe.length||W[0]!==n.COLOR_ATTACHMENT0){for(let me=0,Ue=pe.length;me<Ue;me++)W[me]=n.COLOR_ATTACHMENT0+me;W.length=pe.length,ge=!0}}else W[0]!==n.BACK&&(W[0]=n.BACK,ge=!0);ge&&n.drawBuffers(W)}function ht(L){return S!==L?(n.useProgram(L),S=L,!0):!1}let ot={[us]:n.FUNC_ADD,[Sf]:n.FUNC_SUBTRACT,[Mf]:n.FUNC_REVERSE_SUBTRACT};ot[wf]=n.MIN,ot[Af]=n.MAX;let Ke={[Ef]:n.ZERO,[Tf]:n.ONE,[Rf]:n.SRC_COLOR,[ih]:n.SRC_ALPHA,[Nf]:n.SRC_ALPHA_SATURATE,[Lf]:n.DST_COLOR,[Pf]:n.DST_ALPHA,[Cf]:n.ONE_MINUS_SRC_COLOR,[sh]:n.ONE_MINUS_SRC_ALPHA,[Df]:n.ONE_MINUS_DST_COLOR,[If]:n.ONE_MINUS_DST_ALPHA,[Uf]:n.CONSTANT_COLOR,[Of]:n.ONE_MINUS_CONSTANT_COLOR,[Ff]:n.CONSTANT_ALPHA,[Bf]:n.ONE_MINUS_CONSTANT_ALPHA};function It(L,se,W,ge,pe,me,Ue,qe,he,Oe){if(L===hs){f===!0&&(Ge(n.BLEND),f=!1);return}if(f===!1&&(we(n.BLEND),f=!0),L!==bf){if(L!==p||Oe!==O){if((M!==us||C!==us)&&(n.blendEquation(n.FUNC_ADD),M=us,C=us),Oe)switch(L){case Ks:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case eh:n.blendFunc(n.ONE,n.ONE);break;case th:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case nh:n.blendFuncSeparate(n.DST_COLOR,n.ONE_MINUS_SRC_ALPHA,n.ZERO,n.ONE);break;default:We("WebGLState: Invalid blending: ",L);break}else switch(L){case Ks:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case eh:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE,n.ONE,n.ONE);break;case th:We("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case nh:We("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:We("WebGLState: Invalid blending: ",L);break}I=null,E=null,R=null,_=null,w.set(0,0,0),$=0,p=L,O=Oe}return}pe=pe||se,me=me||W,Ue=Ue||ge,(se!==M||pe!==C)&&(n.blendEquationSeparate(ot[se],ot[pe]),M=se,C=pe),(W!==I||ge!==E||me!==R||Ue!==_)&&(n.blendFuncSeparate(Ke[W],Ke[ge],Ke[me],Ke[Ue]),I=W,E=ge,R=me,_=Ue),(qe.equals(w)===!1||he!==$)&&(n.blendColor(qe.r,qe.g,qe.b,he),w.copy(qe),$=he),p=L,O=!1}function wt(L,se){L.side===On?Ge(n.CULL_FACE):we(n.CULL_FACE);let W=L.side===un;se&&(W=!W),Wt(W),L.blending===Ks&&L.transparent===!1?It(hs):It(L.blending,L.blendEquation,L.blendSrc,L.blendDst,L.blendEquationAlpha,L.blendSrcAlpha,L.blendDstAlpha,L.blendColor,L.blendAlpha,L.premultipliedAlpha),o.setFunc(L.depthFunc),o.setTest(L.depthTest),o.setMask(L.depthWrite),r.setMask(L.colorWrite);let ge=L.stencilWrite;l.setTest(ge),ge&&(l.setMask(L.stencilWriteMask),l.setFunc(L.stencilFunc,L.stencilRef,L.stencilFuncMask),l.setOp(L.stencilFail,L.stencilZFail,L.stencilZPass)),Lt(L.polygonOffset,L.polygonOffsetFactor,L.polygonOffsetUnits),L.alphaToCoverage===!0?we(n.SAMPLE_ALPHA_TO_COVERAGE):Ge(n.SAMPLE_ALPHA_TO_COVERAGE)}function Wt(L){B!==L&&(L?n.frontFace(n.CW):n.frontFace(n.CCW),B=L)}function _t(L){L!==xf?(we(n.CULL_FACE),L!==Z&&(L===Qc?n.cullFace(n.BACK):L===yf?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Ge(n.CULL_FACE),Z=L}function Bt(L){L!==K&&(F&&n.lineWidth(L),K=L)}function Lt(L,se,W){L?(we(n.POLYGON_OFFSET_FILL),(P!==se||q!==W)&&(P=se,q=W,o.getReversed()&&(se=-se,W=-W),n.polygonOffset(se,W))):Ge(n.POLYGON_OFFSET_FILL)}function At(L){L?we(n.SCISSOR_TEST):Ge(n.SCISSOR_TEST)}function nn(L){L===void 0&&(L=n.TEXTURE0+te-1),re!==L&&(n.activeTexture(L),re=L)}function Jt(L,se,W){W===void 0&&(re===null?W=n.TEXTURE0+te-1:W=re);let ge=ee[W];ge===void 0&&(ge={type:void 0,texture:void 0},ee[W]=ge),(ge.type!==L||ge.texture!==se)&&(re!==W&&(n.activeTexture(W),re=W),n.bindTexture(L,se||Ne[L]),ge.type=L,ge.texture=se)}function k(){let L=ee[re];L!==void 0&&L.type!==void 0&&(n.bindTexture(L.type,null),L.type=void 0,L.texture=void 0)}function Yt(){try{n.compressedTexImage2D(...arguments)}catch(L){We("WebGLState:",L)}}function pt(){try{n.compressedTexImage3D(...arguments)}catch(L){We("WebGLState:",L)}}function mt(){try{n.texSubImage2D(...arguments)}catch(L){We("WebGLState:",L)}}function be(){try{n.texSubImage3D(...arguments)}catch(L){We("WebGLState:",L)}}function Et(){try{n.compressedTexSubImage2D(...arguments)}catch(L){We("WebGLState:",L)}}function De(){try{n.compressedTexSubImage3D(...arguments)}catch(L){We("WebGLState:",L)}}function ze(){try{n.texStorage2D(...arguments)}catch(L){We("WebGLState:",L)}}function A(){try{n.texStorage3D(...arguments)}catch(L){We("WebGLState:",L)}}function y(){try{n.texImage2D(...arguments)}catch(L){We("WebGLState:",L)}}function G(){try{n.texImage3D(...arguments)}catch(L){We("WebGLState:",L)}}function ue(L){return g[L]!==void 0?g[L]:n.getParameter(L)}function ce(L,se){g[L]!==se&&(n.pixelStorei(L,se),g[L]=se)}function fe(L){j.equals(L)===!1&&(n.scissor(L.x,L.y,L.z,L.w),j.copy(L))}function de(L){ve.equals(L)===!1&&(n.viewport(L.x,L.y,L.z,L.w),ve.copy(L))}function Q(L,se){let W=c.get(se);W===void 0&&(W=new WeakMap,c.set(se,W));let ge=W.get(L);ge===void 0&&(ge=n.getUniformBlockIndex(se,L.name),n.uniformBlockBinding(se,ge,ge),W.set(L,ge))}function ne(L,se,W){let pe=c.get(se).get(L);h[pe]!==W&&(n.bindBufferBase(n.UNIFORM_BUFFER,pe,W),h[pe]=W)}function _e(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),o.setReversed(!1),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),n.pixelStorei(n.PACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,n.BROWSER_DEFAULT_WEBGL),n.pixelStorei(n.PACK_ROW_LENGTH,0),n.pixelStorei(n.PACK_SKIP_PIXELS,0),n.pixelStorei(n.PACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_ROW_LENGTH,0),n.pixelStorei(n.UNPACK_IMAGE_HEIGHT,0),n.pixelStorei(n.UNPACK_SKIP_PIXELS,0),n.pixelStorei(n.UNPACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_SKIP_IMAGES,0),u={},g={},re=null,ee={},a={},h={},m=new WeakMap,x=[],S=null,f=!1,p=null,M=null,I=null,E=null,C=null,R=null,_=null,w=new it(0,0,0),$=0,O=!1,B=null,Z=null,K=null,P=null,q=null,j.set(0,0,n.canvas.width,n.canvas.height),ve.set(0,0,n.canvas.width,n.canvas.height),r.reset(),o.reset(),l.reset()}return{buffers:{color:r,depth:o,stencil:l},enable:we,disable:Ge,bindFramebuffer:gt,drawBuffers:Be,useProgram:ht,setBlending:It,setMaterial:wt,setFlipSided:Wt,setCullFace:_t,setLineWidth:Bt,setPolygonOffset:Lt,setScissorTest:At,activeTexture:nn,bindTexture:Jt,unbindTexture:k,compressedTexImage2D:Yt,compressedTexImage3D:pt,texImage2D:y,texImage3D:G,pixelStorei:ce,getParameter:ue,updateUBOMapping:Q,uniformBlockBinding:ne,texStorage2D:ze,texStorage3D:A,texSubImage2D:mt,texSubImage3D:be,compressedTexSubImage2D:Et,compressedTexSubImage3D:De,scissor:fe,viewport:de,reset:_e}}function eb(n,e,t,i,s,r,o){let l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,h=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new Xe,u=new WeakMap,g=new Set,a,m=new WeakMap,x=new Set,S=new FinalizationRegistry(A=>x.delete(A)),f=!1;try{f=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function p(A,y){return f?new OffscreenCanvas(A,y):Tr("canvas")}function M(A,y,G){let ue=1,ce=ze(A);if((ce.width>G||ce.height>G)&&(ue=G/Math.max(ce.width,ce.height)),ue<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){let fe=Math.floor(ue*ce.width),de=Math.floor(ue*ce.height);a===void 0&&(a=p(fe,de));let Q=y?p(fe,de):a;return Q.width=fe,Q.height=de,Q.getContext("2d").drawImage(A,0,0,fe,de),ke("WebGLRenderer: Texture has been resized from ("+ce.width+"x"+ce.height+") to ("+fe+"x"+de+")."),Q}else return"data"in A&&ke("WebGLRenderer: Image in DataTexture is too big ("+ce.width+"x"+ce.height+")."),A;return A}function I(A){return A.generateMipmaps}function E(A){n.generateMipmap(A)}function C(A){return A.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?n.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?n.TEXTURE_2D_ARRAY:n.TEXTURE_2D}function R(A,y,G,ue,ce,fe=!1){if(A!==null){if(n[A]!==void 0)return n[A];ke("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let de;ue&&(de=e.get("EXT_texture_norm16"),de||ke("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let Q=y;if(y===n.RED&&(G===n.FLOAT&&(Q=n.R32F),G===n.HALF_FLOAT&&(Q=n.R16F),G===n.UNSIGNED_BYTE&&(Q=n.R8),G===n.UNSIGNED_SHORT&&de&&(Q=de.R16_EXT),G===n.SHORT&&de&&(Q=de.R16_SNORM_EXT)),y===n.RED_INTEGER&&(G===n.UNSIGNED_BYTE&&(Q=n.R8UI),G===n.UNSIGNED_SHORT&&(Q=n.R16UI),G===n.UNSIGNED_INT&&(Q=n.R32UI),G===n.BYTE&&(Q=n.R8I),G===n.SHORT&&(Q=n.R16I),G===n.INT&&(Q=n.R32I)),y===n.RG&&(G===n.FLOAT&&(Q=n.RG32F),G===n.HALF_FLOAT&&(Q=n.RG16F),G===n.UNSIGNED_BYTE&&(Q=n.RG8),G===n.UNSIGNED_SHORT&&de&&(Q=de.RG16_EXT),G===n.SHORT&&de&&(Q=de.RG16_SNORM_EXT)),y===n.RG_INTEGER&&(G===n.UNSIGNED_BYTE&&(Q=n.RG8UI),G===n.UNSIGNED_SHORT&&(Q=n.RG16UI),G===n.UNSIGNED_INT&&(Q=n.RG32UI),G===n.BYTE&&(Q=n.RG8I),G===n.SHORT&&(Q=n.RG16I),G===n.INT&&(Q=n.RG32I)),y===n.RGB_INTEGER&&(G===n.UNSIGNED_BYTE&&(Q=n.RGB8UI),G===n.UNSIGNED_SHORT&&(Q=n.RGB16UI),G===n.UNSIGNED_INT&&(Q=n.RGB32UI),G===n.BYTE&&(Q=n.RGB8I),G===n.SHORT&&(Q=n.RGB16I),G===n.INT&&(Q=n.RGB32I)),y===n.RGBA_INTEGER&&(G===n.UNSIGNED_BYTE&&(Q=n.RGBA8UI),G===n.UNSIGNED_SHORT&&(Q=n.RGBA16UI),G===n.UNSIGNED_INT&&(Q=n.RGBA32UI),G===n.BYTE&&(Q=n.RGBA8I),G===n.SHORT&&(Q=n.RGBA16I),G===n.INT&&(Q=n.RGBA32I)),y===n.RGB&&(G===n.UNSIGNED_SHORT&&de&&(Q=de.RGB16_EXT),G===n.SHORT&&de&&(Q=de.RGB16_SNORM_EXT),G===n.UNSIGNED_INT_5_9_9_9_REV&&(Q=n.RGB9_E5),G===n.UNSIGNED_INT_10F_11F_11F_REV&&(Q=n.R11F_G11F_B10F)),y===n.RGBA){let ne=fe?Er:st.getTransfer(ce);G===n.FLOAT&&(Q=n.RGBA32F),G===n.HALF_FLOAT&&(Q=n.RGBA16F),G===n.UNSIGNED_BYTE&&(Q=ne===ft?n.SRGB8_ALPHA8:n.RGBA8),G===n.UNSIGNED_SHORT&&de&&(Q=de.RGBA16_EXT),G===n.SHORT&&de&&(Q=de.RGBA16_SNORM_EXT),G===n.UNSIGNED_SHORT_4_4_4_4&&(Q=n.RGBA4),G===n.UNSIGNED_SHORT_5_5_5_1&&(Q=n.RGB5_A1)}return(Q===n.R16F||Q===n.R32F||Q===n.RG16F||Q===n.RG32F||Q===n.RGBA16F||Q===n.RGBA32F)&&e.get("EXT_color_buffer_float"),Q}function _(A,y){let G;return A?y===null||y===Yn||y===fs?G=n.DEPTH24_STENCIL8:y===Zn?G=n.DEPTH32F_STENCIL8:y===Qs&&(G=n.DEPTH24_STENCIL8,ke("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):y===null||y===Yn||y===fs?G=n.DEPTH_COMPONENT24:y===Zn?G=n.DEPTH_COMPONENT32F:y===Qs&&(G=n.DEPTH_COMPONENT16),G}function w(A,y){return I(A)===!0||A.isFramebufferTexture&&A.minFilter!==qt&&A.minFilter!==hn?Math.log2(Math.max(y.width,y.height))+1:A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?y.mipmaps.length:1}function $(A){let y=new WeakRef(A);i.get(A).__ref=y,x.add(y),S.register(A,y,y)}function O(A){let y=i.get(A).__ref;y!==void 0&&(x.delete(y),S.unregister(y))}function B(A){K(A.target)}function Z(A){P(A.target)}function K(A){A.removeEventListener("dispose",B),O(A),te(A),A.isVideoTexture&&u.delete(A),A.isHTMLTexture&&g.delete(A)}function P(A){A.removeEventListener("dispose",Z),O(A),ie(A)}function q(){for(let A of x){let y=A.deref();y!==void 0&&(y.isRenderTarget===!0?P(y):K(y))}x.clear(),g.clear()}function te(A){let y=i.get(A);if(y.__webglInit===void 0)return;let G=A.source,ue=m.get(G);if(ue){let ce=ue[y.__cacheKey];ce.usedTimes--,ce.usedTimes===0&&F(A),Object.keys(ue).length===0&&m.delete(G)}i.remove(A)}function F(A){let y=i.get(A);n.deleteTexture(y.__webglTexture);let G=A.source,ue=m.get(G);delete ue[y.__cacheKey],o.memory.textures--}function ie(A){let y=i.get(A);y.__depthDisposeCallback&&y.__depthDisposeCallback();let G=A.depthTexture;if(G&&G.renderTarget===A&&K(G),A.isWebGLCubeRenderTarget)for(let ce=0;ce<6;ce++){if(Array.isArray(y.__webglFramebuffer[ce]))for(let fe=0;fe<y.__webglFramebuffer[ce].length;fe++)n.deleteFramebuffer(y.__webglFramebuffer[ce][fe]);else n.deleteFramebuffer(y.__webglFramebuffer[ce]);y.__webglDepthbuffer&&n.deleteRenderbuffer(y.__webglDepthbuffer[ce])}else{if(Array.isArray(y.__webglFramebuffer))for(let ce=0;ce<y.__webglFramebuffer.length;ce++)n.deleteFramebuffer(y.__webglFramebuffer[ce]);else n.deleteFramebuffer(y.__webglFramebuffer);if(y.__webglDepthbuffer&&n.deleteRenderbuffer(y.__webglDepthbuffer),y.__webglMultisampledFramebuffer&&n.deleteFramebuffer(y.__webglMultisampledFramebuffer),y.__webglColorRenderbuffer)for(let ce=0;ce<y.__webglColorRenderbuffer.length;ce++)y.__webglColorRenderbuffer[ce]&&n.deleteRenderbuffer(y.__webglColorRenderbuffer[ce]);y.__webglDepthRenderbuffer&&n.deleteRenderbuffer(y.__webglDepthRenderbuffer)}let ue=A.textures;for(let ce=0,fe=ue.length;ce<fe;ce++){let de=i.get(ue[ce]);de.__webglTexture&&(n.deleteTexture(de.__webglTexture),o.memory.textures--),i.remove(ue[ce])}i.remove(A)}let H=0;function re(){H=0}function ee(){return H}function Re(A){H=A}function Fe(){let A=H;return A>=s.maxTextures&&ke("WebGLTextures: Trying to use "+(A+1)+" texture units while this GPU supports only "+s.maxTextures),H+=1,A}function j(A){let y=[];return y.push(A.wrapS),y.push(A.wrapT),y.push(A.wrapR||0),y.push(A.magFilter),y.push(A.minFilter),y.push(A.anisotropy),y.push(A.internalFormat),y.push(A.format),y.push(A.type),y.push(A.generateMipmaps),y.push(A.mipmapsAutoUpdate),y.push(A.premultiplyAlpha),y.push(A.flipY),y.push(A.unpackAlignment),y.push(A.colorSpace),y.join()}function ve(A,y){let G=i.get(A);if(A.isVideoTexture&&Et(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&G.__version!==A.version){let ue=A.image;if(ue===null)ke("WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)ke("WebGLRenderer: Texture marked for update but image is incomplete");else{wt(G,A,y);return}}else A.isExternalTexture&&(G.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(n.TEXTURE_2D,G.__webglTexture,n.TEXTURE0+y)}function Te(A,y){let G=i.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&G.__version!==A.version){wt(G,A,y);return}else A.isExternalTexture&&(G.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(n.TEXTURE_2D_ARRAY,G.__webglTexture,n.TEXTURE0+y)}function Ne(A,y){let G=i.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&G.__version!==A.version){wt(G,A,y);return}t.bindTexture(n.TEXTURE_3D,G.__webglTexture,n.TEXTURE0+y)}function we(A,y){let G=i.get(A);if(A.version>0&&G.__version!==A.version){Wt(G,A,y);return}t.bindTexture(n.TEXTURE_CUBE_MAP,G.__webglTexture,n.TEXTURE0+y)}let Ge={[ua]:n.REPEAT,[si]:n.CLAMP_TO_EDGE,[da]:n.MIRRORED_REPEAT},gt={[qt]:n.NEAREST,[Vf]:n.NEAREST_MIPMAP_NEAREST,[qr]:n.NEAREST_MIPMAP_LINEAR,[hn]:n.LINEAR,[za]:n.LINEAR_MIPMAP_NEAREST,[Ai]:n.LINEAR_MIPMAP_LINEAR},Be={[Xf]:n.NEVER,[Mh]:n.ALWAYS,[$f]:n.LESS,[bh]:n.LEQUAL,[qf]:n.EQUAL,[Sh]:n.GEQUAL,[Yf]:n.GREATER,[Zf]:n.NOTEQUAL};function ht(A,y){if(y.type===Zn&&e.has("OES_texture_float_linear")===!1&&(y.magFilter===hn||y.magFilter===za||y.magFilter===qr||y.magFilter===Ai||y.minFilter===hn||y.minFilter===za||y.minFilter===qr||y.minFilter===Ai)&&ke("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(A,n.TEXTURE_WRAP_S,Ge[y.wrapS]),n.texParameteri(A,n.TEXTURE_WRAP_T,Ge[y.wrapT]),(A===n.TEXTURE_3D||A===n.TEXTURE_2D_ARRAY)&&n.texParameteri(A,n.TEXTURE_WRAP_R,Ge[y.wrapR]),n.texParameteri(A,n.TEXTURE_MAG_FILTER,gt[y.magFilter]),n.texParameteri(A,n.TEXTURE_MIN_FILTER,gt[y.minFilter]),y.compareFunction&&(n.texParameteri(A,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(A,n.TEXTURE_COMPARE_FUNC,Be[y.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(y.magFilter===qt||y.minFilter!==qr&&y.minFilter!==Ai||y.type===Zn&&e.has("OES_texture_float_linear")===!1)return;if(y.anisotropy>1||i.get(y).__currentAnisotropy){let G=e.get("EXT_texture_filter_anisotropic");n.texParameterf(A,G.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(y.anisotropy,s.getMaxAnisotropy())),i.get(y).__currentAnisotropy=y.anisotropy}}}function ot(A,y){let G=!1;A.__webglInit===void 0&&(A.__webglInit=!0,y.addEventListener("dispose",B),$(y));let ue=y.source,ce=m.get(ue);ce===void 0&&(ce={},m.set(ue,ce));let fe=j(y);if(fe!==A.__cacheKey){ce[fe]===void 0&&(ce[fe]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,G=!0),ce[fe].usedTimes++;let de=ce[A.__cacheKey];de!==void 0&&(ce[A.__cacheKey].usedTimes--,de.usedTimes===0&&F(y)),A.__cacheKey=fe,A.__webglTexture=ce[fe].texture}return G}function Ke(A,y,G){return Math.floor(Math.floor(A/G)/y)}function It(A,y,G,ue){let fe=A.updateRanges;if(fe.length===0)t.texSubImage2D(n.TEXTURE_2D,0,0,0,y.width,y.height,G,ue,y.data);else{fe.sort((L,se)=>L.start-se.start);let de=0;for(let L=1;L<fe.length;L++){let se=fe[de],W=fe[L],ge=se.start+se.count,pe=Ke(W.start,y.width,4),me=Ke(se.start,y.width,4);W.start<=ge+1&&pe===me&&Ke(W.start+W.count-1,y.width,4)===pe?se.count=Math.max(se.count,W.start+W.count-se.start):(++de,fe[de]=W)}fe.length=de+1;let Q=t.getParameter(n.UNPACK_ROW_LENGTH),ne=t.getParameter(n.UNPACK_SKIP_PIXELS),_e=t.getParameter(n.UNPACK_SKIP_ROWS);t.pixelStorei(n.UNPACK_ROW_LENGTH,y.width);for(let L=0,se=fe.length;L<se;L++){let W=fe[L],ge=Math.floor(W.start/4),pe=Math.ceil(W.count/4),me=ge%y.width,Ue=Math.floor(ge/y.width),qe=pe,he=1;t.pixelStorei(n.UNPACK_SKIP_PIXELS,me),t.pixelStorei(n.UNPACK_SKIP_ROWS,Ue),t.texSubImage2D(n.TEXTURE_2D,0,me,Ue,qe,he,G,ue,y.data)}A.clearUpdateRanges(),t.pixelStorei(n.UNPACK_ROW_LENGTH,Q),t.pixelStorei(n.UNPACK_SKIP_PIXELS,ne),t.pixelStorei(n.UNPACK_SKIP_ROWS,_e)}}function wt(A,y,G){let ue=n.TEXTURE_2D;(y.isDataArrayTexture||y.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),y.isData3DTexture&&(ue=n.TEXTURE_3D);let ce=ot(A,y),fe=y.source;t.bindTexture(ue,A.__webglTexture,n.TEXTURE0+G);let de=i.get(fe);if(fe.version!==de.__version||ce===!0){if(t.activeTexture(n.TEXTURE0+G),(typeof ImageBitmap<"u"&&y.image instanceof ImageBitmap)===!1){let he=st.getPrimaries(st.workingColorSpace),Oe=y.colorSpace===Ti?null:st.getPrimaries(y.colorSpace),He=y.colorSpace===Ti||he===Oe?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,y.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,y.premultiplyAlpha),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,He)}t.pixelStorei(n.UNPACK_ALIGNMENT,y.unpackAlignment);let ne=M(y.image,!1,s.maxTextureSize);ne=De(y,ne);let _e=r.convert(y.format,y.colorSpace),L=r.convert(y.type),se=R(y.internalFormat,_e,L,y.normalized,y.colorSpace,y.isVideoTexture);ht(ue,y);let W,ge=y.mipmaps,pe=y.isVideoTexture!==!0,me=de.__version===void 0||ce===!0,Ue=fe.dataReady,qe=w(y,ne);if(y.isDepthTexture)se=_(y.format===Ei,y.type),me&&(pe?t.texStorage2D(n.TEXTURE_2D,1,se,ne.width,ne.height):t.texImage2D(n.TEXTURE_2D,0,se,ne.width,ne.height,0,_e,L,null));else if(y.isDataTexture)if(ge.length>0){pe&&me&&t.texStorage2D(n.TEXTURE_2D,qe,se,ge[0].width,ge[0].height);for(let he=0,Oe=ge.length;he<Oe;he++)W=ge[he],pe?Ue&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,W.width,W.height,_e,L,W.data):t.texImage2D(n.TEXTURE_2D,he,se,W.width,W.height,0,_e,L,W.data);y.generateMipmaps=!1}else pe?(me&&t.texStorage2D(n.TEXTURE_2D,qe,se,ne.width,ne.height),Ue&&It(y,ne,_e,L)):t.texImage2D(n.TEXTURE_2D,0,se,ne.width,ne.height,0,_e,L,ne.data);else if(y.isCompressedTexture)if(y.isCompressedArrayTexture){pe&&me&&t.texStorage3D(n.TEXTURE_2D_ARRAY,qe,se,ge[0].width,ge[0].height,ne.depth);for(let he=0,Oe=ge.length;he<Oe;he++)if(W=ge[he],y.format!==Kn)if(_e!==null)if(pe){if(Ue)if(y.layerUpdates.size>0){let He=Dh(W.width,W.height,y.format,y.type);for(let Ae of y.layerUpdates){let tt=W.data.subarray(Ae*He/W.data.BYTES_PER_ELEMENT,(Ae+1)*He/W.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,Ae,W.width,W.height,1,_e,tt)}}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,0,W.width,W.height,ne.depth,_e,W.data)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,he,se,W.width,W.height,ne.depth,0,W.data,0,0);else ke("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else pe?Ue&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,0,W.width,W.height,ne.depth,_e,L,W.data):t.texImage3D(n.TEXTURE_2D_ARRAY,he,se,W.width,W.height,ne.depth,0,_e,L,W.data);y.layerUpdates.size>0&&y.clearLayerUpdates()}else{pe&&me&&t.texStorage2D(n.TEXTURE_2D,qe,se,ge[0].width,ge[0].height);for(let he=0,Oe=ge.length;he<Oe;he++)W=ge[he],y.format!==Kn?_e!==null?pe?Ue&&t.compressedTexSubImage2D(n.TEXTURE_2D,he,0,0,W.width,W.height,_e,W.data):t.compressedTexImage2D(n.TEXTURE_2D,he,se,W.width,W.height,0,W.data):ke("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):pe?Ue&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,W.width,W.height,_e,L,W.data):t.texImage2D(n.TEXTURE_2D,he,se,W.width,W.height,0,_e,L,W.data)}else if(y.isDataArrayTexture)if(pe){if(me&&t.texStorage3D(n.TEXTURE_2D_ARRAY,qe,se,ne.width,ne.height,ne.depth),Ue)if(y.layerUpdates.size>0){let he=Dh(ne.width,ne.height,y.format,y.type);for(let Oe of y.layerUpdates){let He=ne.data.subarray(Oe*he/ne.data.BYTES_PER_ELEMENT,(Oe+1)*he/ne.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,Oe,ne.width,ne.height,1,_e,L,He)}y.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ne.width,ne.height,ne.depth,_e,L,ne.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,se,ne.width,ne.height,ne.depth,0,_e,L,ne.data);else if(y.isData3DTexture)pe?(me&&t.texStorage3D(n.TEXTURE_3D,qe,se,ne.width,ne.height,ne.depth),Ue&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ne.width,ne.height,ne.depth,_e,L,ne.data)):t.texImage3D(n.TEXTURE_3D,0,se,ne.width,ne.height,ne.depth,0,_e,L,ne.data);else if(y.isFramebufferTexture){if(me)if(pe)t.texStorage2D(n.TEXTURE_2D,qe,se,ne.width,ne.height);else{let he=ne.width,Oe=ne.height;for(let He=0;He<qe;He++)t.texImage2D(n.TEXTURE_2D,He,se,he,Oe,0,_e,L,null),he>>=1,Oe>>=1}}else if(y.isHTMLTexture){if("texElementImage2D"in n){let he=n.canvas;if(he.hasAttribute("layoutsubtree")||he.setAttribute("layoutsubtree","true"),ne.parentNode!==he){he.appendChild(ne),g.add(y),he.onpaint=Oe=>{let He=Oe.changedElements;for(let Ae of g)He.includes(Ae.image)&&(Ae.needsUpdate=!0)},he.requestPaint();return}if(n.texElementImage2D.length===3)n.texElementImage2D(n.TEXTURE_2D,n.RGBA8,ne);else{let He=n.RGBA,Ae=n.RGBA,tt=n.UNSIGNED_BYTE;n.texElementImage2D(n.TEXTURE_2D,0,He,Ae,tt,ne)}n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}}else if(ge.length>0){if(pe&&me){let he=ze(ge[0]);t.texStorage2D(n.TEXTURE_2D,qe,se,he.width,he.height)}for(let he=0,Oe=ge.length;he<Oe;he++)W=ge[he],pe?Ue&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,_e,L,W):t.texImage2D(n.TEXTURE_2D,he,se,_e,L,W);y.generateMipmaps=!1}else if(pe){if(me){let he=ze(ne);t.texStorage2D(n.TEXTURE_2D,qe,se,he.width,he.height)}Ue&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,_e,L,ne)}else t.texImage2D(n.TEXTURE_2D,0,se,_e,L,ne);I(y)&&y.mipmapsAutoUpdate===!0&&E(ue),de.__version=fe.version,y.onUpdate&&y.onUpdate(y)}A.__version=y.version}function Wt(A,y,G){if(y.image.length!==6)return;let ue=ot(A,y),ce=y.source;t.bindTexture(n.TEXTURE_CUBE_MAP,A.__webglTexture,n.TEXTURE0+G);let fe=i.get(ce);if(ce.version!==fe.__version||ue===!0){t.activeTexture(n.TEXTURE0+G);let de=st.getPrimaries(st.workingColorSpace),Q=y.colorSpace===Ti?null:st.getPrimaries(y.colorSpace),ne=y.colorSpace===Ti||de===Q?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,y.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,y.premultiplyAlpha),t.pixelStorei(n.UNPACK_ALIGNMENT,y.unpackAlignment),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ne);let _e=y.isCompressedTexture||y.image[0].isCompressedTexture,L=y.image[0]&&y.image[0].isDataTexture,se=[];for(let Ae=0;Ae<6;Ae++)!_e&&!L?se[Ae]=M(y.image[Ae],!0,s.maxCubemapSize):se[Ae]=L?y.image[Ae].image:y.image[Ae],se[Ae]=De(y,se[Ae]);let W=se[0],ge=r.convert(y.format,y.colorSpace),pe=r.convert(y.type),me=R(y.internalFormat,ge,pe,y.normalized,y.colorSpace),Ue=y.isVideoTexture!==!0,qe=fe.__version===void 0||ue===!0,he=ce.dataReady,Oe=w(y,W);ht(n.TEXTURE_CUBE_MAP,y);let He;if(y.isDepthTexture){if(me=_(y.format===Ei,y.type),qe)if(Ue)t.texStorage2D(n.TEXTURE_CUBE_MAP,1,me,W.width,W.height);else for(let Ae=0;Ae<6;Ae++)t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,0,me,W.width,W.height,0,ge,pe,null)}else if(_e){Ue&&qe&&t.texStorage2D(n.TEXTURE_CUBE_MAP,Oe,me,W.width,W.height);for(let Ae=0;Ae<6;Ae++){He=se[Ae].mipmaps;for(let tt=0;tt<He.length;tt++){let Ct=He[tt];y.format!==Kn?ge!==null?Ue?he&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt,0,0,Ct.width,Ct.height,ge,Ct.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt,me,Ct.width,Ct.height,0,Ct.data):ke("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt,0,0,Ct.width,Ct.height,ge,pe,Ct.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt,me,Ct.width,Ct.height,0,ge,pe,Ct.data)}}}else{if(He=y.mipmaps,Ue&&qe){He.length>0&&Oe++;let Ae=ze(se[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,Oe,me,Ae.width,Ae.height)}for(let Ae=0;Ae<6;Ae++)if(L){Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,0,0,0,se[Ae].width,se[Ae].height,ge,pe,se[Ae].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,0,me,se[Ae].width,se[Ae].height,0,ge,pe,se[Ae].data);for(let tt=0;tt<He.length;tt++){let dn=He[tt].image[Ae].image;Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt+1,0,0,dn.width,dn.height,ge,pe,dn.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt+1,me,dn.width,dn.height,0,ge,pe,dn.data)}}else{Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,0,0,0,ge,pe,se[Ae]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,0,me,ge,pe,se[Ae]);for(let tt=0;tt<He.length;tt++){let Ct=He[tt];Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt+1,0,0,ge,pe,Ct.image[Ae]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ae,tt+1,me,ge,pe,Ct.image[Ae])}}}I(y)&&y.mipmapsAutoUpdate===!0&&E(n.TEXTURE_CUBE_MAP),fe.__version=ce.version,y.onUpdate&&y.onUpdate(y)}A.__version=y.version}function _t(A,y,G,ue,ce,fe){let de=r.convert(G.format,G.colorSpace),Q=r.convert(G.type),ne=R(G.internalFormat,de,Q,G.normalized,G.colorSpace),_e=i.get(y),L=i.get(G);if(L.__renderTarget=y,!_e.__hasExternalTextures){let se=Math.max(1,y.width>>fe),W=Math.max(1,y.height>>fe);ce===n.TEXTURE_3D||ce===n.TEXTURE_2D_ARRAY?t.texImage3D(ce,fe,ne,se,W,y.depth,0,de,Q,null):t.texImage2D(ce,fe,ne,se,W,0,de,Q,null)}t.bindFramebuffer(n.FRAMEBUFFER,A),be(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,ce,L.__webglTexture,0,mt(y)):(ce===n.TEXTURE_2D||ce>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&ce<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,ce,L.__webglTexture,fe),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Bt(A,y,G){if(n.bindRenderbuffer(n.RENDERBUFFER,A),y.depthBuffer){let ue=y.depthTexture,ce=ue&&ue.isDepthTexture?ue.type:null,fe=_(y.stencilBuffer,ce),de=y.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;be(y)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,mt(y),fe,y.width,y.height):G?n.renderbufferStorageMultisample(n.RENDERBUFFER,mt(y),fe,y.width,y.height):n.renderbufferStorage(n.RENDERBUFFER,fe,y.width,y.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,de,n.RENDERBUFFER,A)}else{let ue=y.textures;for(let ce=0;ce<ue.length;ce++){let fe=ue[ce],de=r.convert(fe.format,fe.colorSpace),Q=r.convert(fe.type),ne=R(fe.internalFormat,de,Q,fe.normalized,fe.colorSpace);be(y)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,mt(y),ne,y.width,y.height):G?n.renderbufferStorageMultisample(n.RENDERBUFFER,mt(y),ne,y.width,y.height):n.renderbufferStorage(n.RENDERBUFFER,ne,y.width,y.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Lt(A,y,G){let ue=y.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(n.FRAMEBUFFER,A),!(y.depthTexture&&y.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let ce=i.get(y.depthTexture);ce.__renderTarget=y;let fe=ue?y.depthTexture.image[0]:y.depthTexture.image;(!ce.__webglTexture||fe.width!==y.width||fe.height!==y.height)&&(fe.width=y.width,fe.height=y.height,y.depthTexture.needsUpdate=!0),ue?we(y.depthTexture,0):ve(y.depthTexture,0);let de=ce.__webglTexture,Q=mt(y),ne=ue?n.TEXTURE_CUBE_MAP_POSITIVE_X+G:n.TEXTURE_2D,_e=y.depthTexture.format===Ei?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;if(y.depthTexture.format===bi)be(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,_e,ne,de,0,Q):n.framebufferTexture2D(n.FRAMEBUFFER,_e,ne,de,0);else if(y.depthTexture.format===Ei)be(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,_e,ne,de,0,Q):n.framebufferTexture2D(n.FRAMEBUFFER,_e,ne,de,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function At(A){let y=i.get(A),G=A.isWebGLCubeRenderTarget===!0;if(y.__boundDepthTexture!==A.depthTexture){let ue=A.depthTexture;if(y.__depthDisposeCallback&&y.__depthDisposeCallback(),ue){let ce=()=>{delete y.__boundDepthTexture,delete y.__depthDisposeCallback,ue.removeEventListener("dispose",ce)};ue.addEventListener("dispose",ce),y.__depthDisposeCallback=ce}y.__boundDepthTexture=ue}if(A.depthTexture&&!y.__autoAllocateDepthBuffer)if(G)for(let ue=0;ue<6;ue++)Lt(y.__webglFramebuffer[ue],A,ue);else A.texture.mipmaps.length>0?Lt(y.__webglFramebuffer[0],A,0):Lt(y.__webglFramebuffer,A,0);else if(G){y.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)if(t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer[ue]),y.__webglDepthbuffer[ue]===void 0)y.__webglDepthbuffer[ue]=n.createRenderbuffer(),Bt(y.__webglDepthbuffer[ue],A,!1);else{let ce=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,fe=y.__webglDepthbuffer[ue];n.bindRenderbuffer(n.RENDERBUFFER,fe),n.framebufferRenderbuffer(n.FRAMEBUFFER,ce,n.RENDERBUFFER,fe)}}else if(A.texture.mipmaps.length>0?t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer[0]):t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer),y.__webglDepthbuffer===void 0)y.__webglDepthbuffer=n.createRenderbuffer(),Bt(y.__webglDepthbuffer,A,!1);else{let ce=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,fe=y.__webglDepthbuffer;n.bindRenderbuffer(n.RENDERBUFFER,fe),n.framebufferRenderbuffer(n.FRAMEBUFFER,ce,n.RENDERBUFFER,fe)}t.bindFramebuffer(n.FRAMEBUFFER,null)}function nn(A,y,G){let ue=i.get(A);y!==void 0&&_t(ue.__webglFramebuffer,A,A.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),G!==void 0&&At(A)}function Jt(A){let y=A.texture,G=i.get(A),ue=i.get(y);A.addEventListener("dispose",Z),$(A);let ce=A.textures,fe=A.isWebGLCubeRenderTarget===!0,de=ce.length>1;if(de||(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=y.version,o.memory.textures++),fe){G.__webglFramebuffer=[];for(let Q=0;Q<6;Q++)if(y.mipmaps.length>0){G.__webglFramebuffer[Q]=[];for(let ne=0;ne<y.mipmaps.length;ne++)G.__webglFramebuffer[Q][ne]=n.createFramebuffer()}else G.__webglFramebuffer[Q]=n.createFramebuffer()}else{if(y.mipmaps.length>0){G.__webglFramebuffer=[];for(let Q=0;Q<y.mipmaps.length;Q++)G.__webglFramebuffer[Q]=n.createFramebuffer()}else G.__webglFramebuffer=n.createFramebuffer();if(de)for(let Q=0,ne=ce.length;Q<ne;Q++){let _e=i.get(ce[Q]);_e.__webglTexture===void 0&&(_e.__webglTexture=n.createTexture(),o.memory.textures++)}if(A.samples>0&&be(A)===!1){G.__webglMultisampledFramebuffer=n.createFramebuffer(),G.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,G.__webglMultisampledFramebuffer);for(let Q=0;Q<ce.length;Q++){let ne=ce[Q];G.__webglColorRenderbuffer[Q]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,G.__webglColorRenderbuffer[Q]);let _e=r.convert(ne.format,ne.colorSpace),L=r.convert(ne.type),se=R(ne.internalFormat,_e,L,ne.normalized,ne.colorSpace,A.isXRRenderTarget===!0),W=mt(A);n.renderbufferStorageMultisample(n.RENDERBUFFER,W,se,A.width,A.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Q,n.RENDERBUFFER,G.__webglColorRenderbuffer[Q])}n.bindRenderbuffer(n.RENDERBUFFER,null),A.depthBuffer&&(G.__webglDepthRenderbuffer=n.createRenderbuffer(),Bt(G.__webglDepthRenderbuffer,A,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(fe){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),ht(n.TEXTURE_CUBE_MAP,y);for(let Q=0;Q<6;Q++)if(y.mipmaps.length>0)for(let ne=0;ne<y.mipmaps.length;ne++)_t(G.__webglFramebuffer[Q][ne],A,y,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Q,ne);else _t(G.__webglFramebuffer[Q],A,y,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Q,0);I(y)?E(n.TEXTURE_CUBE_MAP):y.mipmaps.length>0&&n.texParameteri(n.TEXTURE_CUBE_MAP,n.TEXTURE_MAX_LEVEL,y.mipmaps.length-1),t.unbindTexture()}else if(de){for(let Q=0,ne=ce.length;Q<ne;Q++){let _e=ce[Q],L=i.get(_e),se=n.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(se=A.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(se,L.__webglTexture),ht(se,_e),_t(G.__webglFramebuffer,A,_e,n.COLOR_ATTACHMENT0+Q,se,0),I(_e)&&E(se)}t.unbindTexture()}else{let Q=n.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(Q=A.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(Q,ue.__webglTexture),ht(Q,y),y.mipmaps.length>0)for(let ne=0;ne<y.mipmaps.length;ne++)_t(G.__webglFramebuffer[ne],A,y,n.COLOR_ATTACHMENT0,Q,ne);else _t(G.__webglFramebuffer,A,y,n.COLOR_ATTACHMENT0,Q,0);I(y)?E(Q):y.mipmaps.length>0&&n.texParameteri(Q,n.TEXTURE_MAX_LEVEL,y.mipmaps.length-1),t.unbindTexture()}A.depthBuffer&&At(A)}function k(A){let y=A.textures;for(let G=0,ue=y.length;G<ue;G++){let ce=y[G];if(I(ce)&&ce.mipmapsAutoUpdate===!0){let fe=C(A),de=i.get(ce).__webglTexture;t.bindTexture(fe,de),E(fe),t.unbindTexture()}}}let Yt=[];function pt(A){if(A.samples>0){if(be(A)===!1){let y=A.textures,G=A.width,ue=A.height,ce=n.COLOR_BUFFER_BIT,fe=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,de=i.get(A),Q=y.length>1;if(Q)for(let _e=0;_e<y.length;_e++)t.bindFramebuffer(n.FRAMEBUFFER,de.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+_e,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,de.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+_e,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,de.__webglMultisampledFramebuffer),A.texture.mipmaps.length>0?t.bindFramebuffer(n.DRAW_FRAMEBUFFER,de.__webglFramebuffer[0]):t.bindFramebuffer(n.DRAW_FRAMEBUFFER,de.__webglFramebuffer);for(let _e=0;_e<y.length;_e++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(ce|=n.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(ce|=n.STENCIL_BUFFER_BIT)),Q){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,de.__webglColorRenderbuffer[_e]);let L=i.get(y[_e]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,L,0)}n.blitFramebuffer(0,0,G,ue,0,0,G,ue,ce,n.NEAREST),h===!0&&(Yt.length=0,Yt.push(n.COLOR_ATTACHMENT0+_e),A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&Yt.push(fe),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,Yt))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Q)for(let _e=0;_e<y.length;_e++){t.bindFramebuffer(n.FRAMEBUFFER,de.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+_e,n.RENDERBUFFER,de.__webglColorRenderbuffer[_e]);let L=i.get(y[_e]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,de.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+_e,n.TEXTURE_2D,L,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,de.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&h){let y=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[y])}}}function mt(A){return Math.min(s.maxSamples,A.samples)}function be(A){let y=i.get(A);return A.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&y.__useRenderToTexture!==!1}function Et(A){let y=o.render.frame;u.get(A)!==y&&(u.set(A,y),A.update())}function De(A,y){let G=A.colorSpace,ue=A.format,ce=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||G!==Ar&&G!==Ti&&(st.getTransfer(G)===ft?(ue!==Kn||ce!==xn)&&ke("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):We("WebGLTextures: Unsupported texture color space:",G)),y}function ze(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(c.width=A.naturalWidth||A.width,c.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(c.width=A.displayWidth,c.height=A.displayHeight):(c.width=A.width,c.height=A.height),c}this.allocateTextureUnit=Fe,this.resetTextureUnits=re,this.getTextureUnits=ee,this.setTextureUnits=Re,this.setTexture2D=ve,this.setTexture2DArray=Te,this.setTexture3D=Ne,this.setTextureCube=we,this.rebindTextures=nn,this.setupRenderTarget=Jt,this.updateRenderTargetMipmap=k,this.updateMultisampleRenderTarget=pt,this.setupDepthRenderbuffer=At,this.setupFrameBufferTexture=_t,this.useMultisampledRTT=be,this.dispose=q}function tb(n,e){function t(i,s=Ti){let r,o=st.getTransfer(s);if(i===xn)return n.UNSIGNED_BYTE;if(i===Ga)return n.UNSIGNED_SHORT_4_4_4_4;if(i===Ha)return n.UNSIGNED_SHORT_5_5_5_1;if(i===gh)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===_h)return n.UNSIGNED_INT_10F_11F_11F_REV;if(i===ph)return n.BYTE;if(i===mh)return n.SHORT;if(i===Qs)return n.UNSIGNED_SHORT;if(i===Va)return n.INT;if(i===Yn)return n.UNSIGNED_INT;if(i===Zn)return n.FLOAT;if(i===Jn)return n.HALF_FLOAT;if(i===xh)return n.ALPHA;if(i===yh)return n.RGB;if(i===Kn)return n.RGBA;if(i===bi)return n.DEPTH_COMPONENT;if(i===Ei)return n.DEPTH_STENCIL;if(i===vh)return n.RED;if(i===Wa)return n.RED_INTEGER;if(i===qi)return n.RG;if(i===Xa)return n.RG_INTEGER;if(i===$a)return n.RGBA_INTEGER;if(i===Yr||i===Zr||i===Jr||i===Kr)if(o===ft)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===Yr)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===Zr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===Jr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===Kr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===Yr)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===Zr)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===Jr)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===Kr)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===qa||i===Ya||i===Za||i===Ja)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===qa)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===Ya)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===Za)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===Ja)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===Ka||i===ja||i===Qa||i===el||i===tl||i===jr||i===nl)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(i===Ka||i===ja)return o===ft?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===Qa)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(i===el)return r.COMPRESSED_R11_EAC;if(i===tl)return r.COMPRESSED_SIGNED_R11_EAC;if(i===jr)return r.COMPRESSED_RG11_EAC;if(i===nl)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(i===il||i===sl||i===rl||i===ol||i===al||i===ll||i===cl||i===hl||i===ul||i===dl||i===fl||i===pl||i===ml||i===gl)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(i===il)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===sl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===rl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===ol)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===al)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===ll)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===cl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===hl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===ul)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===dl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===fl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===pl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===ml)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===gl)return o===ft?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===_l||i===xl||i===yl)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(i===_l)return o===ft?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===xl)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===yl)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===vl||i===bl||i===Qr||i===Sl)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(i===vl)return r.COMPRESSED_RED_RGTC1_EXT;if(i===bl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===Qr)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===Sl)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===fs?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:t}}var nb=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,ib=`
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

}`,Gh=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let i=new Or(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=i}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,i=new ri({vertexShader:nb,fragmentShader:ib,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Un(new Fr(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},Hh=class extends qn{constructor(e,t){super();let i=this,s=null,r=1,o=null,l="local-floor",h=1,c=null,u=null,g=null,a=null,m=null,x=null,S=typeof XRWebGLBinding<"u",f=new Gh,p={},M=t.getContextAttributes(),I=null,E=null,C=[],R=[],_=new Xe,w=null,$=null,O=new ln;O.viewport=new St;let B=new ln;B.viewport=new St;let Z=[O,B],K=new Fa,P=null,q=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(j){let ve=C[j];return ve===void 0&&(ve=new Xs,C[j]=ve),ve.getTargetRaySpace()},this.getControllerGrip=function(j){let ve=C[j];return ve===void 0&&(ve=new Xs,C[j]=ve),ve.getGripSpace()},this.getHand=function(j){let ve=C[j];return ve===void 0&&(ve=new Xs,C[j]=ve),ve.getHandSpace()};function te(j){let ve=R.indexOf(j.inputSource);if(ve===-1)return;let Te=C[ve];Te!==void 0&&(Te.update(j.inputSource,j.frame,c||o),Te.dispatchEvent({type:j.type,data:j.inputSource}))}function F(){s.removeEventListener("select",te),s.removeEventListener("selectstart",te),s.removeEventListener("selectend",te),s.removeEventListener("squeeze",te),s.removeEventListener("squeezestart",te),s.removeEventListener("squeezeend",te),s.removeEventListener("end",F),s.removeEventListener("inputsourceschange",ie);for(let j=0;j<C.length;j++){let ve=R[j];ve!==null&&(R[j]=null,C[j].disconnect(ve))}P=null,q=null,f.reset();for(let j in p)delete p[j];if(e.setRenderTarget(I),m=null,a=null,g=null,s=null,E=null,Fe.stop(),i.isPresenting=!1,e.setPixelRatio(w),e.setSize(_.width,_.height,!1),$!==null){let j=$.camera;j.fov=$.fov,j.zoom=$.zoom,j.updateProjectionMatrix(),$=null}i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(j){r=j,i.isPresenting===!0&&ke("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(j){l=j,i.isPresenting===!0&&ke("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(j){c=j},this.getBaseLayer=function(){return a!==null?a:m},this.getBinding=function(){return g===null&&S&&(g=new XRWebGLBinding(s,t)),g},this.getFrame=function(){return x},this.getSession=function(){return s},this.setSession=async function(j){if(s=j,s!==null){if(I=e.getRenderTarget(),s.addEventListener("select",te),s.addEventListener("selectstart",te),s.addEventListener("selectend",te),s.addEventListener("squeeze",te),s.addEventListener("squeezestart",te),s.addEventListener("squeezeend",te),s.addEventListener("end",F),s.addEventListener("inputsourceschange",ie),M.xrCompatible!==!0&&await t.makeXRCompatible(),w=e.getPixelRatio(),e.getSize(_),S&&"createProjectionLayer"in XRWebGLBinding.prototype){let Te=null,Ne=null,we=null;M.depth&&(we=M.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,Te=M.stencil?Ei:bi,Ne=M.stencil?fs:Yn);let Ge={colorFormat:t.RGBA8,depthFormat:we,scaleFactor:r};g=this.getBinding(),a=g.createProjectionLayer(Ge),s.updateRenderState({layers:[a]}),e.setPixelRatio(1),e.setSize(a.textureWidth,a.textureHeight,!1),E=new Cn(a.textureWidth,a.textureHeight,{format:Kn,type:xn,depthTexture:new wi(a.textureWidth,a.textureHeight,Ne,void 0,void 0,void 0,void 0,void 0,void 0,Te),stencilBuffer:M.stencil,colorSpace:e.outputColorSpace,samples:M.antialias?4:0,resolveDepthBuffer:a.ignoreDepthValues===!1,resolveStencilBuffer:a.ignoreDepthValues===!1,storeMultisampledDepthBuffer:a.ignoreDepthValues===!1,storeMultisampledStencilBuffer:a.ignoreDepthValues===!1})}else{let Te={antialias:M.antialias,alpha:!0,depth:M.depth,stencil:M.stencil,framebufferScaleFactor:r};m=new XRWebGLLayer(s,t,Te),s.updateRenderState({baseLayer:m}),e.setPixelRatio(1),e.setSize(m.framebufferWidth,m.framebufferHeight,!1),E=new Cn(m.framebufferWidth,m.framebufferHeight,{format:Kn,type:xn,colorSpace:e.outputColorSpace,stencilBuffer:M.stencil,resolveDepthBuffer:m.ignoreDepthValues===!1,resolveStencilBuffer:m.ignoreDepthValues===!1,storeMultisampledDepthBuffer:m.ignoreDepthValues===!1,storeMultisampledStencilBuffer:m.ignoreDepthValues===!1})}E.isXRRenderTarget=!0,this.setFoveation(h),c=null,o=await s.requestReferenceSpace(l),Fe.setContext(s),Fe.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return f.getDepthTexture()};function ie(j){for(let ve=0;ve<j.removed.length;ve++){let Te=j.removed[ve],Ne=R.indexOf(Te);Ne>=0&&(R[Ne]=null,C[Ne].disconnect(Te))}for(let ve=0;ve<j.added.length;ve++){let Te=j.added[ve],Ne=R.indexOf(Te);if(Ne===-1){for(let Ge=0;Ge<C.length;Ge++)if(Ge>=R.length){R.push(Te),Ne=Ge;break}else if(R[Ge]===null){R[Ge]=Te,Ne=Ge;break}if(Ne===-1)break}let we=C[Ne];we&&we.connect(Te)}}function H(j,ve){ve===null?j.matrixWorld.copy(j.matrix):j.matrixWorld.multiplyMatrices(ve.matrixWorld,j.matrix),j.matrixWorldInverse.copy(j.matrixWorld).invert()}this.updateCamera=function(j){if(s===null)return;let ve=j.near,Te=j.far;f.texture!==null&&(f.depthNear>0&&(ve=f.depthNear),f.depthFar>0&&(Te=f.depthFar)),K.near=B.near=O.near=ve,K.far=B.far=O.far=Te,(P!==K.near||q!==K.far)&&(s.updateRenderState({depthNear:K.near,depthFar:K.far}),P=K.near,q=K.far),K.layers.mask=j.layers.mask|6,O.layers.mask=K.layers.mask&-5,B.layers.mask=K.layers.mask&-3;let Ne=j.parent,we=K.cameras;H(K,Ne);for(let Ge=0;Ge<we.length;Ge++)H(we[Ge],Ne);K.projectionMatrix.copy(O.projectionMatrix),K.projectionMatrixInverse.copy(O.projectionMatrixInverse),$===null&&j.isPerspectiveCamera&&($={camera:j,fov:j.fov,zoom:j.zoom}),re(j,K,Ne)};function re(j,ve,Te){Te===null?j.matrix.copy(ve.matrixWorld):(j.matrix.copy(Te.matrixWorld),j.matrix.invert(),j.matrix.multiply(ve.matrixWorld)),j.matrix.decompose(j.position,j.quaternion,j.scale),j.updateMatrixWorld(!0),j.projectionMatrix.copy(ve.projectionMatrix),j.projectionMatrixInverse.copy(ve.projectionMatrixInverse),j.isPerspectiveCamera&&(j.fov=Hs*2*Math.atan(1/j.projectionMatrix.elements[5]),j.zoom=1)}this.getCamera=function(){return K},this.getFoveation=function(){if(!(a===null&&m===null))return h},this.setFoveation=function(j){h=j,a!==null&&(a.fixedFoveation=j),m!==null&&m.fixedFoveation!==void 0&&(m.fixedFoveation=j)},this.hasDepthSensing=function(){return f.texture!==null},this.getDepthSensingMesh=function(){return f.getMesh(K)},this.getCameraTexture=function(j){return p[j]};let ee=null;function Re(j,ve){if(u=ve.getViewerPose(c||o),x=ve,u!==null){let Te=u.views;m!==null&&(e.setRenderTargetFramebuffer(E,m.framebuffer),e.setRenderTarget(E));let Ne=!1;Te.length!==K.cameras.length&&(K.cameras.length=0,Ne=!0);for(let Be=0;Be<Te.length;Be++){let ht=Te[Be],ot=null;if(m!==null)ot=m.getViewport(ht);else{let It=g.getViewSubImage(a,ht);ot=It.viewport,Be===0&&(e.setRenderTargetTextures(E,It.colorTexture,It.depthStencilTexture),e.setRenderTarget(E))}let Ke=Z[Be];Ke===void 0&&(Ke=new ln,Ke.layers.enable(Be),Ke.viewport=new St,Z[Be]=Ke),Ke.matrix.fromArray(ht.transform.matrix),Ke.matrix.decompose(Ke.position,Ke.quaternion,Ke.scale),Ke.projectionMatrix.fromArray(ht.projectionMatrix),Ke.projectionMatrixInverse.copy(Ke.projectionMatrix).invert(),Ke.viewport.set(ot.x,ot.y,ot.width,ot.height),Be===0&&(K.matrix.copy(Ke.matrix),K.matrix.decompose(K.position,K.quaternion,K.scale)),Ne===!0&&K.cameras.push(Ke)}let we=s.enabledFeatures;if(we&&we.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&S){g=i.getBinding();let Be=g.getDepthInformation(Te[0]);Be&&Be.isValid&&Be.texture&&f.init(Be,s.renderState)}if(we&&we.includes("camera-access")&&S){e.state.unbindTexture(),g=i.getBinding();for(let Be=0;Be<Te.length;Be++){let ht=Te[Be].camera;if(ht){let ot=p[ht];ot||(ot=new Or,p[ht]=ot);let Ke=g.getCameraImage(ht);ot.sourceTexture=Ke}}}}for(let Te=0;Te<C.length;Te++){let Ne=R[Te],we=C[Te];Ne!==null&&we!==void 0&&we.update(Ne,ve,c||o)}ee&&ee(j,ve),ve.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ve}),x=null}let Fe=new Rp;Fe.setAnimationLoop(Re),this.setAnimationLoop=function(j){ee=j},this.dispose=function(){}}},sb=new bt,Bp=new $e;Bp.set(-1,0,0,0,1,0,0,0,1);function rb(n,e){function t(f,p){f.matrixAutoUpdate===!0&&f.updateMatrix(),p.value.copy(f.matrix)}function i(f,p){p.color.getRGB(f.fogColor.value,Ph(n)),p.isFog?(f.fogNear.value=p.near,f.fogFar.value=p.far):p.isFogExp2&&(f.fogDensity.value=p.density)}function s(f,p,M,I,E){p.isNodeMaterial?p.uniformsNeedUpdate=!1:p.isMeshBasicMaterial?r(f,p):p.isMeshLambertMaterial?(r(f,p),p.envMap&&(f.envMapIntensity.value=p.envMapIntensity)):p.isMeshToonMaterial?(r(f,p),g(f,p)):p.isMeshPhongMaterial?(r(f,p),u(f,p),p.envMap&&(f.envMapIntensity.value=p.envMapIntensity)):p.isMeshStandardMaterial?(r(f,p),a(f,p),p.isMeshPhysicalMaterial&&m(f,p,E)):p.isMeshMatcapMaterial?(r(f,p),x(f,p)):p.isMeshDepthMaterial?r(f,p):p.isMeshDistanceMaterial?(r(f,p),S(f,p)):p.isMeshNormalMaterial?r(f,p):p.isLineBasicMaterial?(o(f,p),p.isLineDashedMaterial&&l(f,p)):p.isPointsMaterial?h(f,p,M,I):p.isSpriteMaterial?c(f,p):p.isShadowMaterial?(f.color.value.copy(p.color),f.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(f,p){f.opacity.value=p.opacity,p.color&&f.diffuse.value.copy(p.color),p.emissive&&f.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(f.map.value=p.map,t(p.map,f.mapTransform)),p.alphaMap&&(f.alphaMap.value=p.alphaMap,t(p.alphaMap,f.alphaMapTransform)),p.bumpMap&&(f.bumpMap.value=p.bumpMap,t(p.bumpMap,f.bumpMapTransform),f.bumpScale.value=p.bumpScale,p.side===un&&(f.bumpScale.value*=-1)),p.normalMap&&(f.normalMap.value=p.normalMap,t(p.normalMap,f.normalMapTransform),f.normalScale.value.copy(p.normalScale),p.side===un&&f.normalScale.value.negate()),p.displacementMap&&(f.displacementMap.value=p.displacementMap,t(p.displacementMap,f.displacementMapTransform),f.displacementScale.value=p.displacementScale,f.displacementBias.value=p.displacementBias),p.emissiveMap&&(f.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,f.emissiveMapTransform)),p.specularMap&&(f.specularMap.value=p.specularMap,t(p.specularMap,f.specularMapTransform)),p.alphaTest>0&&(f.alphaTest.value=p.alphaTest);let M=e.get(p),I=M.envMap,E=M.envMapRotation;I&&(f.envMap.value=I,f.envMapRotation.value.setFromMatrix4(sb.makeRotationFromEuler(E)).transpose(),I.isCubeTexture&&I.isRenderTargetTexture===!1&&f.envMapRotation.value.premultiply(Bp),f.reflectivity.value=p.reflectivity,f.ior.value=p.ior,f.refractionRatio.value=p.refractionRatio),p.lightMap&&(f.lightMap.value=p.lightMap,f.lightMapIntensity.value=p.lightMapIntensity,t(p.lightMap,f.lightMapTransform)),p.aoMap&&(f.aoMap.value=p.aoMap,f.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,f.aoMapTransform))}function o(f,p){f.diffuse.value.copy(p.color),f.opacity.value=p.opacity,p.map&&(f.map.value=p.map,t(p.map,f.mapTransform))}function l(f,p){f.dashSize.value=p.dashSize,f.totalSize.value=p.dashSize+p.gapSize,f.scale.value=p.scale}function h(f,p,M,I){f.diffuse.value.copy(p.color),f.opacity.value=p.opacity,f.size.value=p.size*M,f.scale.value=I*.5,p.map&&(f.map.value=p.map,t(p.map,f.uvTransform)),p.alphaMap&&(f.alphaMap.value=p.alphaMap,t(p.alphaMap,f.alphaMapTransform)),p.alphaTest>0&&(f.alphaTest.value=p.alphaTest)}function c(f,p){f.diffuse.value.copy(p.color),f.opacity.value=p.opacity,f.rotation.value=p.rotation,p.map&&(f.map.value=p.map,t(p.map,f.mapTransform)),p.alphaMap&&(f.alphaMap.value=p.alphaMap,t(p.alphaMap,f.alphaMapTransform)),p.alphaTest>0&&(f.alphaTest.value=p.alphaTest)}function u(f,p){f.specular.value.copy(p.specular),f.shininess.value=Math.max(p.shininess,1e-4)}function g(f,p){p.gradientMap&&(f.gradientMap.value=p.gradientMap)}function a(f,p){f.metalness.value=p.metalness,p.metalnessMap&&(f.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,f.metalnessMapTransform)),f.roughness.value=p.roughness,p.roughnessMap&&(f.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,f.roughnessMapTransform)),p.envMap&&(f.envMapIntensity.value=p.envMapIntensity)}function m(f,p,M){f.ior.value=p.ior,p.diffuseRoughness>0&&(f.diffuseRoughness.value=p.diffuseRoughness,p.diffuseRoughnessMap&&(f.diffuseRoughnessMap.value=p.diffuseRoughnessMap,t(p.diffuseRoughnessMap,f.diffuseRoughnessMapTransform))),p.sheen>0&&(f.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),f.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(f.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,f.sheenColorMapTransform)),p.sheenRoughnessMap&&(f.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,f.sheenRoughnessMapTransform))),p.clearcoat>0&&(f.clearcoat.value=p.clearcoat,f.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(f.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,f.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(f.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,f.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(f.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,f.clearcoatNormalMapTransform),f.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===un&&f.clearcoatNormalScale.value.negate())),p.dispersion>0&&(f.dispersion.value=p.dispersion),p.retroreflectivity>0&&(f.retroreflectivity.value=p.retroreflectivity),p.iridescence>0&&(f.iridescence.value=p.iridescence,f.iridescenceIOR.value=p.iridescenceIOR,f.iridescenceThicknessMinimum.value=p.iridescenceThicknessMinimum,f.iridescenceThicknessMaximum.value=p.iridescenceThicknessMaximum,p.iridescenceMap&&(f.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,f.iridescenceMapTransform)),p.iridescenceThicknessMap&&(f.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,f.iridescenceThicknessMapTransform))),p.transmission>0&&(f.transmission.value=p.transmission,f.transmissionSamplerMap.value=M.texture,f.transmissionSamplerSize.value.set(M.width,M.height),p.transmissionMap&&(f.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,f.transmissionMapTransform)),f.thickness.value=p.thickness,p.thicknessMap&&(f.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,f.thicknessMapTransform)),f.attenuationDistance.value=p.attenuationDistance,f.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(f.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(f.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,f.anisotropyMapTransform))),f.specularIntensity.value=p.specularIntensity,f.specularColor.value.copy(p.specularColor),p.specularColorMap&&(f.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,f.specularColorMapTransform)),p.specularIntensityMap&&(f.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,f.specularIntensityMapTransform))}function x(f,p){p.matcap&&(f.matcap.value=p.matcap)}function S(f,p){let M=e.get(p).light;f.referencePosition.value.setFromMatrixPosition(M.matrixWorld),f.nearDistance.value=M.shadow.camera.near,f.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function ob(n,e,t,i){let s={},r={};function o(M,I){let E=I.program;i.uniformBlockBinding(M,E,s[M.id])}function l(M,I){let E=s[M.id];E===void 0&&(x(M),E=h(M),s[M.id]=E,M.addEventListener("dispose",f));let C=I.program;i.updateUBOMapping(M,C);let R=e.render.frame;r[M.id]!==R&&(c(M),r[M.id]=R)}function h(M){let I=n.createBuffer(),E=M.__size,C=M.usage;return n.bindBuffer(n.UNIFORM_BUFFER,I),n.bufferData(n.UNIFORM_BUFFER,E,C),n.bindBuffer(n.UNIFORM_BUFFER,null),I}function c(M){let I=s[M.id],E=M.uniforms,C=M.__cache;n.bindBuffer(n.UNIFORM_BUFFER,I);for(let R=0,_=E.length;R<_;R++){let w=E[R];if(Array.isArray(w))for(let $=0,O=w.length;$<O;$++)u(w[$],R,$,C);else u(w,R,0,C)}n.bindBuffer(n.UNIFORM_BUFFER,null)}function u(M,I,E,C){if(a(M,I,E,C)===!0){let R=M.__offset,_=M.value;if(Array.isArray(_)){let w=0;for(let $=0;$<_.length;$++){let O=_[$],B=S(O,!0);g(O,M.__data,w),w+=B.storage/Float32Array.BYTES_PER_ELEMENT}}else g(_,M.__data,0);n.bufferSubData(n.UNIFORM_BUFFER,R,M.__data)}}function g(M,I,E){typeof M=="number"||typeof M=="boolean"?I[E]=M:M.isMatrix3?(I[E]=M.elements[0],I[E+1]=M.elements[1],I[E+2]=M.elements[2],I[E+3]=0,I[E+4]=M.elements[3],I[E+5]=M.elements[4],I[E+6]=M.elements[5],I[E+7]=0,I[E+8]=M.elements[6],I[E+9]=M.elements[7],I[E+10]=M.elements[8],I[E+11]=0):ArrayBuffer.isView(M)?I.set(M.subarray(0,I.length-E),E):M.toArray(I,E)}function a(M,I,E,C){let R=M.value,_=I+"_"+E;if(Array.isArray(R)){C[_]===void 0&&(C[_]=[]);let w=C[_],$=!1;for(let O=0;O<R.length;O++)m(R[O],w,O)===!0&&($=!0);return $}return m(R,C,_)}function m(M,I,E){if(I[E]===void 0)return typeof M=="number"||typeof M=="boolean"?I[E]=M:ArrayBuffer.isView(M)?I[E]=M.slice():I[E]=M.clone(),!0;{let C=I[E];if(typeof M=="number"||typeof M=="boolean"){if(C!==M)return I[E]=M,!0}else{if(ArrayBuffer.isView(M))return!0;if(C.equals(M)===!1)return C.copy(M),!0}}return!1}function x(M){let I=M.uniforms,E=0,C=16;for(let _=0,w=I.length;_<w;_++){let $=Array.isArray(I[_])?I[_]:[I[_]];for(let O=0,B=$.length;O<B;O++){let Z=$[O],K=Array.isArray(Z.value)?Z.value:[Z.value],P=Array.isArray(I[_])||Array.isArray(Z.value),q=E;for(let F=0,ie=K.length;F<ie;F++){let H=K[F],re=S(H,P),ee=E%C,Re=ee%re.boundary,Fe=ee+Re;E+=Re,Fe!==0&&C-Fe<re.storage&&(E+=C-Fe),F===0&&(q=E),E+=re.storage}let te=Z.type==="int"?Int32Array:Z.type==="uint"?Uint32Array:Float32Array;Z.__data=new te((E-q)/Float32Array.BYTES_PER_ELEMENT),Z.__offset=q}}let R=E%C;return R>0&&(E+=C-R),M.__size=E,M.__cache={},this}function S(M,I){let E={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(E.boundary=4,E.storage=4):M.isVector2?(E.boundary=8,E.storage=8):M.isVector3||M.isColor?(E.boundary=16,E.storage=12):M.isVector4?(E.boundary=16,E.storage=16):M.isMatrix3?(E.boundary=16,E.storage=48):M.isMatrix4?(E.boundary=16,E.storage=64):M.isTexture?ke("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(M)?(E.boundary=16,E.storage=M.byteLength):ke("WebGLRenderer: Unsupported uniform value type.",M),I===!0&&(E.boundary=16,E.storage=Math.ceil(E.storage/16)*16),E}function f(M){let I=M.target;I.removeEventListener("dispose",f),n.deleteBuffer(s[I.id]),delete s[I.id],delete r[I.id]}function p(){for(let M in s)n.deleteBuffer(s[M]);s={},r={}}return{bind:o,update:l,dispose:p}}var ab=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),ai=null;function lb(){return ai===null&&(ai=new xa(ab,16,16,qi,Jn),ai.name="DFG_LUT",ai.minFilter=hn,ai.magFilter=hn,ai.wrapS=si,ai.wrapT=si,ai.generateMipmaps=!1,ai.needsUpdate=!0),ai}var Tl=class{constructor(e={}){let{canvas:t=Kf(),context:i=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:l=!1,premultipliedAlpha:h=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:g=!1,reversedDepthBuffer:a=!1,outputBufferType:m=xn}=e;this.isWebGLRenderer=!0;let x;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");x=i.getContextAttributes().alpha}else x=o;let S=m,f=new Set([$a,Xa,Wa]),p=new Set([xn,Yn,Qs,fs,Ga,Ha]),M=new Uint32Array(4),I=new Int32Array(4),E={textures:[],min:[],max:[],resolution:[]},C=null,R=null,_=[],w=[],$=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=oi,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let O=this,B=!1,Z=null,K=null,P=null,q=null;this._outputColorSpace=an;let te=0,F=0,ie=null,H=-1,re=null,ee=new St,Re=new St,Fe=null,j=new it(0),ve=0,Te=t.width,Ne=t.height,we=1,Ge=null,gt=null,Be=new St(0,0,Te,Ne),ht=new St(0,0,Te,Ne),ot=!1,Ke=new zi,It=new ya,wt=!1,Wt=!1,_t=new bt,Bt=new V,Lt=new St,At={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},nn=!1;function Jt(){return ie===null?we:1}let k=i;function Yt(b,D){return t.getContext(b,D)}let pt,mt,be,Et,De,ze,A,y,G,ue,ce,fe,de,Q,ne,_e,L,se,W,ge,pe,me,Ue;try{let b={alpha:!0,depth:s,stencil:r,antialias:l,premultipliedAlpha:h,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:g};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"187"}`),t.addEventListener("webglcontextlost",Oe,!1),t.addEventListener("webglcontextrestored",He,!1),t.addEventListener("webglcontextcreationerror",Ae,!1),k===null){let D="webgl2";if(k=Yt(D,b),k===null)throw Yt(D)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}qe()}catch(b){throw t.removeEventListener("webglcontextlost",Oe,!1),t.removeEventListener("webglcontextrestored",He,!1),t.removeEventListener("webglcontextcreationerror",Ae,!1),We("WebGLRenderer: "+b.message),b}function qe(){pt=new yy(k),pt.init(),pe=new tb(k,pt),mt=new ly(k,pt,e,pe),be=new Qv(k,pt),mt.reversedDepthBuffer&&a&&be.buffers.depth.setReversed(!0),K=k.createFramebuffer(),P=k.createFramebuffer(),q=k.createFramebuffer(),Et=new Sy(k),De=new kv,ze=new eb(k,pt,be,De,mt,pe,Et),A=new xy(O),y=new w_(k),me=new oy(k,y),G=new vy(k,y,Et,me),ue=new wy(k,G,y,me,Et),se=new My(k,mt,ze),ne=new cy(De),ce=new Bv(O,A,pt,mt,me,ne),fe=new rb(O,De),de=new Vv,Q=new qv(pt),L=new ry(O,A,be,ue,x,h),_e=new jv(O,ue,mt),Ue=new ob(k,Et,mt,be),W=new ay(k,pt,Et),ge=new by(k,pt,Et),Et.programs=ce.programs,O.capabilities=mt,O.extensions=pt,O.properties=De,O.renderLists=de,O.shadowMap=_e,O.state=be,O.info=Et}S!==xn&&($=new Ey(S,t.width,t.height,l,s,r));let he=new Hh(O,k);this.xr=he,this.getContext=function(){return k},this.getContextAttributes=function(){return k.getContextAttributes()},this.forceContextLoss=function(){let b=pt.get("WEBGL_lose_context");b&&b.loseContext()},this.forceContextRestore=function(){let b=pt.get("WEBGL_lose_context");b&&b.restoreContext()},this.getPixelRatio=function(){return we},this.setPixelRatio=function(b){b!==void 0&&(we=b,this.setSize(Te,Ne,!1))},this.getSize=function(b){return b.set(Te,Ne)},this.setSize=function(b,D,J=!0){if(he.isPresenting){ke("WebGLRenderer: Can't change size while VR device is presenting.");return}Te=b,Ne=D,t.width=Math.floor(b*we),t.height=Math.floor(D*we),J===!0&&(t.style.width=b+"px",t.style.height=D+"px"),$!==null&&$.setSize(t.width,t.height),this.setViewport(0,0,b,D)},this.getDrawingBufferSize=function(b){return b.set(Te*we,Ne*we).floor()},this.setDrawingBufferSize=function(b,D,J){Te=b,Ne=D,we=J,t.width=Math.floor(b*J),t.height=Math.floor(D*J),this.setViewport(0,0,b,D)},this.setEffects=function(b){if(S===xn){We("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(b){for(let D=0;D<b.length;D++)if(b[D].isOutputPass===!0){ke("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}$.setEffects(b||[])},this.getCurrentViewport=function(b){return b.copy(ee)},this.getViewport=function(b){return b.copy(Be)},this.setViewport=function(b,D,J,z){b.isVector4?Be.set(b.x,b.y,b.z,b.w):Be.set(b,D,J,z),be.viewport(ee.copy(Be).multiplyScalar(Jt()).round())},this.getScissor=function(b){return b.copy(ht)},this.setScissor=function(b,D,J,z){b.isVector4?ht.set(b.x,b.y,b.z,b.w):ht.set(b,D,J,z),be.scissor(Re.copy(ht).multiplyScalar(Jt()).round())},this.getScissorTest=function(){return ot},this.setScissorTest=function(b){be.setScissorTest(ot=b)},this.setOpaqueSort=function(b){Ge=b},this.setTransparentSort=function(b){gt=b},this.getClearColor=function(b){return b.copy(L.getClearColor())},this.setClearColor=function(){L.setClearColor(...arguments)},this.getClearAlpha=function(){return L.getClearAlpha()},this.setClearAlpha=function(){L.setClearAlpha(...arguments)},this.clear=function(b=!0,D=!0,J=!0){let z=0;if(b){let X=!1;if(ie!==null){let ye=ie.texture.format;X=f.has(ye)}if(X){let ye=ie.texture.type,Ce=p.has(ye),xe=L.getClearColor(),Me=L.getClearAlpha(),Le=xe.r,Ve=xe.g,je=xe.b;Ce?(M[0]=Le,M[1]=Ve,M[2]=je,M[3]=Me,k.clearBufferuiv(k.COLOR,0,M)):(I[0]=Le,I[1]=Ve,I[2]=je,I[3]=Me,k.clearBufferiv(k.COLOR,0,I))}else z|=k.COLOR_BUFFER_BIT}D&&(z|=k.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),J&&(z|=k.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),z!==0&&k.clear(z)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(b){b.setRenderer(this),Z=b},this.dispose=function(){t.removeEventListener("webglcontextlost",Oe,!1),t.removeEventListener("webglcontextrestored",He,!1),t.removeEventListener("webglcontextcreationerror",Ae,!1),L.dispose(),de.dispose(),Q.dispose(),ze.dispose(),De.dispose(),A.dispose(),ue.dispose(),G.dispose(),me.dispose(),Ue.dispose(),ce.dispose(),he.dispose(),he.removeEventListener("sessionstart",Zi),he.removeEventListener("sessionend",vn),bn.stop()};function Oe(b){b.preventDefault(),Ah("WebGLRenderer: Context Lost."),B=!0}function He(){Ah("WebGLRenderer: Context Restored."),B=!1;let b=Et.autoReset,D=_e.enabled,J=_e.autoUpdate,z=_e.needsUpdate,X=_e.type;qe(),Et.autoReset=b,_e.enabled=D,_e.autoUpdate=J,_e.needsUpdate=z,_e.type=X}function Ae(b){We("WebGLRenderer: A WebGL context could not be created. Reason: ",b.statusMessage)}function tt(b){let D=b.target;D.removeEventListener("dispose",tt),Ct(D)}function Ct(b){dn(b),De.remove(b)}function dn(b){let D=De.get(b).programs;D!==void 0&&(D.forEach(function(J){ce.releaseProgram(J)}),b.isShaderMaterial&&ce.releaseShaderCache(b))}this.renderBufferDirect=function(b,D,J,z,X,ye){D===null&&(D=At);let Ce=X.isMesh&&X.matrixWorld.determinantAffine()<0,xe=sr(b,D,J,z,X);be.setMaterial(z,Ce);let Me=J.index,Le=1;if(z.wireframe===!0){if(Me=G.getWireframeAttribute(J),Me===void 0)return;Le=2}let Ve=J.drawRange,je=J.attributes.position,Pe=Ve.start*Le,Ze=(Ve.start+Ve.count)*Le;ye!==null&&(Pe=Math.max(Pe,ye.start*Le),Ze=Math.min(Ze,(ye.start+ye.count)*Le)),Me!==null?(Pe=Math.max(Pe,0),Ze=Math.min(Ze,Me.count)):je!=null&&(Pe=Math.max(Pe,0),Ze=Math.min(Ze,je.count));let Rt=Ze-Pe;if(Rt<0||Rt===1/0)return;me.setup(X,z,xe,J,Me);let at,ut=W;if(Me!==null&&(at=y.get(Me),ut=ge,ut.setIndex(at)),X.isMesh)z.wireframe===!0?(be.setLineWidth(z.wireframeLinewidth*Jt()),ut.setMode(k.LINES)):ut.setMode(k.TRIANGLES);else if(X.isLine){let Ut=z.linewidth;Ut===void 0&&(Ut=1),be.setLineWidth(Ut*Jt()),X.isLineSegments?ut.setMode(k.LINES):X.isLineLoop?ut.setMode(k.LINE_LOOP):ut.setMode(k.LINE_STRIP)}else X.isPoints?ut.setMode(k.POINTS):X.isSprite&&ut.setMode(k.TRIANGLES);if(X.isBatchedMesh)if(pt.get("WEBGL_multi_draw"))ut.renderMultiDraw(X._multiDrawStarts,X._multiDrawCounts,X._multiDrawCount);else{let Ut=X._multiDrawStarts,Ie=X._multiDrawCounts,Qe=X._multiDrawCount,ct=Me?y.get(Me).bytesPerElement:1,kn=De.get(z).currentProgram.getUniforms();for(let rt=0;rt<Qe;rt++)kn.setValue(k,"_gl_DrawID",rt),ut.render(Ut[rt]/ct,Ie[rt])}else if(X.isInstancedMesh)ut.renderInstances(Pe,Rt,X.count);else if(J.isInstancedBufferGeometry){let Ut=J._maxInstanceCount!==void 0?J._maxInstanceCount:1/0,Ie=Math.min(J.instanceCount,Ut);ut.renderInstances(Pe,Rt,Ie)}else ut.render(Pe,Rt)};function Yi(b,D,J,z){Z!==null&&b.isNodeMaterial&&Z.setObject(z,b),wt===!0&&ne.setState(b,J,!1),b.transparent===!0&&b.side===On&&b.forceSinglePass===!1?(b.side=un,b.needsUpdate=!0,Bn(b,D,z),b.side=$i,b.needsUpdate=!0,Bn(b,D,z),b.side=On):Bn(b,D,z)}this.compile=function(b,D,J=null){J===null&&(J=b),Z!==null&&Z.renderStart(b,D,J),R=Q.get(J),R.init(D),w.push(R),J.traverseVisible(function(X){X.isLight&&X.layers.test(D.layers)&&(R.pushLight(X),X.castShadow&&R.pushShadow(X))}),b!==J&&b.traverseVisible(function(X){X.isLight&&X.layers.test(D.layers)&&(R.pushLight(X),X.castShadow&&R.pushShadow(X))}),R.setupLights(),Z!==null&&Z.updateLights(R.state.lightsArray),Wt=this.localClippingEnabled,wt=ne.init(this.clippingPlanes,Wt),wt===!0&&ne.setGlobalState(this.clippingPlanes,D),Z!==null&&_e.render(R.state.shadowsArray,J,D);let z=new Set;return b.traverse(function(X){if(!(X.isMesh||X.isPoints||X.isLine||X.isSprite))return;let ye=X.material;if(ye)if(Array.isArray(ye))for(let Ce=0;Ce<ye.length;Ce++){let xe=ye[Ce];Yi(xe,J,D,X),z.add(xe)}else Yi(ye,J,D,X),z.add(ye)}),R=w.pop(),Z!==null&&Z.renderEnd(),z},this.compileAsync=function(b,D,J=null){let z=this.compile(b,D,J);return new Promise(X=>{function ye(){if(z.forEach(function(Ce){let Me=De.get(Ce).currentProgram;(Me===void 0||Me.isReady())&&z.delete(Ce)}),z.size===0){X(b);return}setTimeout(ye,10)}pt.get("KHR_parallel_shader_compile")!==null?ye():setTimeout(ye,10)})};let Ri=null;function ms(b){Ri&&Ri(b)}function Zi(){bn.stop()}function vn(){bn.start()}let bn=new Rp;bn.setAnimationLoop(ms),typeof self<"u"&&bn.setContext(self),this.setAnimationLoop=function(b){Ri=b,he.setAnimationLoop(b),b===null?bn.stop():bn.start()},he.addEventListener("sessionstart",Zi),he.addEventListener("sessionend",vn),this.render=function(b,D){if(D!==void 0&&D.isCamera!==!0){We("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(B===!0)return;Z!==null&&Z.renderStart(b,D);let J=he.enabled===!0&&he.isPresenting===!0,z=$!==null&&(ie===null||J)&&$.begin(O,ie);if(b.matrixWorldAutoUpdate===!0&&b.updateMatrixWorld(),D.parent===null&&D.matrixWorldAutoUpdate===!0&&D.updateMatrixWorld(),he.enabled===!0&&he.isPresenting===!0&&($===null||$.isCompositing()===!1)&&(he.cameraAutoUpdate===!0&&he.updateCamera(D),D=he.getCamera()),b.isScene===!0&&b.onBeforeRender(O,b,D,ie),R=Q.get(b,w.length),R.init(D),R.state.textureUnits=ze.getTextureUnits(),w.push(R),_t.multiplyMatrices(D.projectionMatrix,D.matrixWorldInverse),D.isArrayCamera?It.setFromArrayCamera(D):Ke.setFromProjectionMatrix(_t,Nn,D.reversedDepth),Wt=this.localClippingEnabled,wt=ne.init(this.clippingPlanes,Wt),C=de.get(b,_.length),C.init(),_.push(C),this.info.render.frame++,he.enabled===!0&&he.isPresenting===!0){let Ce=O.xr.getDepthSensingMesh();Ce!==null&&sn(Ce,D,-1/0,O.sortObjects)}sn(b,D,0,O.sortObjects),C.finish(),Z!==null&&Z.updateLights(R.state.lightsArray),O.sortObjects===!0&&C.sort(Ge,gt),nn=he.enabled===!1||he.isPresenting===!1||he.hasDepthSensing()===!1,nn&&L.addToRenderList(C,b),this.info.autoReset===!0&&this.info.reset(),wt===!0&&ne.beginShadows();let X=R.state.shadowsArray;if(_e.render(X,b,D),wt===!0&&ne.endShadows(),(z&&$.hasRenderPass())===!1){let Ce=C.opaque,xe=C.transmissive;if(R.setupLights(),D.isArrayCamera){let Me=D.cameras;if(xe.length>0)for(let Le=0,Ve=Me.length;Le<Ve;Le++){let je=Me[Le];gs(Ce,xe,b,je)}nn&&L.render(b);for(let Le=0,Ve=Me.length;Le<Ve;Le++){let je=Me[Le];Fn(C,b,je,je.viewport)}}else xe.length>0&&gs(Ce,xe,b,D),nn&&L.render(b),Fn(C,b,D)}ie!==null&&F===0&&(ze.updateMultisampleRenderTarget(ie),ze.updateRenderTargetMipmap(ie)),z&&$.end(O),b.isScene===!0&&b.onAfterRender(O,b,D),me.resetDefaultState(),H=-1,re=null,w.pop(),w.length>0?(R=w[w.length-1],ze.setTextureUnits(R.state.textureUnits),wt===!0&&ne.setGlobalState(O.clippingPlanes,R.state.camera)):R=null,_.pop(),_.length>0?C=_[_.length-1]:C=null,Z!==null&&Z.renderEnd()};function sn(b,D,J,z){if(b.visible===!1)return;if(b.layers.test(D.layers)){if(b.isGroup)J=b.renderOrder;else if(b.isLOD)b.autoUpdate===!0&&b.update(D);else if(b.isLight)R.pushLight(b),b.castShadow&&R.pushShadow(b);else if(b.isSprite){let Ce=D.isArrayCamera?It:Ke;if(!b.frustumCulled||b.intersectsFrustum(Ce)){z&&Lt.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_t);let xe=ue.update(b),Me=b.material;Me.visible&&C.push(b,xe,Me,J,Lt.z,null,D)}}else if(b.isMesh||b.isLine||b.isPoints){let Ce=D.isArrayCamera?It:Ke;if(!b.frustumCulled||b.intersectsFrustum(Ce)){let xe=ue.update(b),Me=b.material;if(z&&(b.boundingSphere!==void 0?(b.boundingSphere===null&&b.computeBoundingSphere(),Lt.copy(b.boundingSphere.center)):(xe.boundingSphere===null&&xe.computeBoundingSphere(),Lt.copy(xe.boundingSphere.center)),Lt.applyMatrix4(b.matrixWorld).applyMatrix4(_t)),Array.isArray(Me)){let Le=xe.groups;for(let Ve=0,je=Le.length;Ve<je;Ve++){let Pe=Le[Ve],Ze=Me[Pe.materialIndex];Ze&&Ze.visible&&C.push(b,xe,Ze,J,Lt.z,Pe,D)}}else Me.visible&&C.push(b,xe,Me,J,Lt.z,null,D)}}}let ye=b.children;for(let Ce=0,xe=ye.length;Ce<xe;Ce++)sn(ye[Ce],D,J,z)}function Fn(b,D,J,z){let{opaque:X,transmissive:ye,transparent:Ce}=b;R.setupLightsView(J),wt===!0&&ne.setGlobalState(O.clippingPlanes,J),z&&be.viewport(ee.copy(z)),X.length>0&&Ci(X,D,J),ye.length>0&&Ci(ye,D,J),Ce.length>0&&Ci(Ce,D,J),be.buffers.depth.setTest(!0),be.buffers.depth.setMask(!0),be.buffers.color.setMask(!0),be.setPolygonOffset(!1)}function gs(b,D,J,z){if((J.isScene===!0?J.overrideMaterial:null)!==null)return;if(R.state.transmissionRenderTarget[z.id]===void 0){let Pe=pt.has("EXT_color_buffer_half_float")||pt.has("EXT_color_buffer_float");R.state.transmissionRenderTarget[z.id]=new Cn(1,1,{generateMipmaps:!0,type:Pe?Jn:xn,minFilter:Ai,samples:Math.max(4,mt.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:st.workingColorSpace})}let ye=R.state.transmissionRenderTarget[z.id],Ce=z.viewport||ee;ye.setSize(Ce.z*O.transmissionResolutionScale,Ce.w*O.transmissionResolutionScale);let xe=O.getRenderTarget(),Me=O.getActiveCubeFace(),Le=O.getActiveMipmapLevel();O.setRenderTarget(ye),O.getClearColor(j),ve=O.getClearAlpha(),ve<1&&O.setClearColor(16777215,.5),O.clear(),nn&&L.render(J);let Ve=O.toneMapping;O.toneMapping=oi;let je=z.viewport;if(z.viewport!==void 0&&(z.viewport=void 0),R.setupLightsView(z),wt===!0&&ne.setGlobalState(O.clippingPlanes,z),Ci(b,J,z),ze.updateMultisampleRenderTarget(ye),ze.updateRenderTargetMipmap(ye),pt.has("WEBGL_multisampled_render_to_texture")===!1){let Pe=!1;for(let Ze=0,Rt=D.length;Ze<Rt;Ze++){let at=D[Ze],{object:ut,geometry:Ut,material:Ie,group:Qe}=at;if(Ie.side===On&&ut.layers.test(z.layers)){let ct=Ie.side;Ie.side=un,Ie.needsUpdate=!0,In(ut,J,z,Ut,Ie,Qe),Ie.side=ct,Ie.needsUpdate=!0,Pe=!0}}Pe===!0&&(ze.updateMultisampleRenderTarget(ye),ze.updateRenderTargetMipmap(ye))}O.setRenderTarget(xe,Me,Le),O.setClearColor(j,ve),je!==void 0&&(z.viewport=je),O.toneMapping=Ve}function Ci(b,D,J){let z=D.isScene===!0?D.overrideMaterial:null;for(let X=0,ye=b.length;X<ye;X++){let Ce=b[X],{object:xe,geometry:Me,group:Le}=Ce,Ve=Ce.material;Ve.allowOverride===!0&&z!==null&&(Ve=z),xe.layers.test(J.layers)&&In(xe,D,J,Me,Ve,Le)}}function In(b,D,J,z,X,ye){Z!==null&&X.isNodeMaterial&&Z.setObject(b,X),b.onBeforeRender(O,D,J,z,X,ye),b.modelViewMatrix.multiplyMatrices(J.matrixWorldInverse,b.matrixWorld),b.normalMatrix.getNormalMatrix(b.modelViewMatrix),X.onBeforeRender(O,D,J,z,b,ye),X.transparent===!0&&X.side===On&&X.forceSinglePass===!1?(X.side=un,X.needsUpdate=!0,O.renderBufferDirect(J,D,z,X,b,ye),X.side=$i,X.needsUpdate=!0,O.renderBufferDirect(J,D,z,X,b,ye),X.side=On):O.renderBufferDirect(J,D,z,X,b,ye),b.onAfterRender(O,D,J,z,X,ye)}function Ji(b){let D=0;for(let J of b)J.texture!==null&&D++;return D}function Bn(b,D,J){D.isScene!==!0&&(D=At);let z=De.get(b),X=R.state.lights,ye=R.state.shadowsArray,Ce=X.state.version,xe=ce.getParameters(b,X.state,ye,D,J,R.state.lightProbeGridArray),Me=ce.getProgramCacheKey(xe),Le=z.programs;z.environment=b.isMeshStandardMaterial||b.isMeshLambertMaterial||b.isMeshPhongMaterial?D.environment:null,z.fog=D.fog;let Ve=b.isMeshStandardMaterial||b.isMeshLambertMaterial&&!b.envMap||b.isMeshPhongMaterial&&!b.envMap;z.envMap=A.get(b.envMap||z.environment,Ve),z.envMapRotation=z.environment!==null&&b.envMap===null?D.environmentRotation:b.envMapRotation,Le===void 0&&(b.addEventListener("dispose",tt),Le=new Map,z.programs=Le,z.programVariants=new Map);let je=Le.get(Me);if(je!==void 0){if(z.currentProgram===je&&z.lightsStateVersion===Ce)return hi(b,xe),je}else xe.uniforms=ce.getUniforms(b),Z!==null&&b.isNodeMaterial&&Z.build(b,J,xe),b.onBeforeCompile(xe,O),je=ce.acquireProgram(xe,Me),Le.set(Me,je),z.uniforms=xe.uniforms;let Pe=z.uniforms;return(!b.isShaderMaterial&&!b.isRawShaderMaterial||b.clipping===!0)&&(Pe.clippingPlanes=ne.uniform),hi(b,xe),z.needsLights=ui(b),z.lightsStateVersion=Ce,z.needsLights&&(Pe.ambientLightColor.value=X.state.ambient,Pe.lightProbe.value=X.state.probe,Pe.sunLights.value=X.state.sun,Pe.sunLightShadows.value=X.state.sunShadow,Pe.directionalLights.value=X.state.directional,Pe.directionalLightShadows.value=X.state.directionalShadow,Pe.spotLights.value=X.state.spot,Pe.spotLightShadows.value=X.state.spotShadow,Pe.rectAreaLights.value=X.state.rectArea,Pe.ltc_1.value=X.state.rectAreaLTC1,Pe.ltc_2.value=X.state.rectAreaLTC2,Pe.pointLights.value=X.state.point,Pe.pointLightShadows.value=X.state.pointShadow,Pe.hemisphereLights.value=X.state.hemi,Pe.sunShadowMatrix.value=X.state.sunShadowMatrix,Pe.sunShadowCascade.value=X.state.sunShadowCascade,Pe.directionalShadowMatrix.value=X.state.directionalShadowMatrix,Pe.spotLightMatrix.value=X.state.spotLightMatrix,Pe.spotLightMap.value=X.state.spotLightMap,Pe.pointShadowMatrix.value=X.state.pointShadowMatrix),z.numLightProbeGrids=Ji(R.state.lightProbeGridArray),z.currentProgram=je,z.uniformsList=null,je}function ro(b,D,J,z,X){let ye=De.get(b),Ce=ye.currentProgram.id+","+z+","+X,xe=ye.programVariants.get(Ce);return xe===void 0?(xe=Bn(b,D,J),ye.programVariants.set(Ce,xe)):(ye.currentProgram=xe,ye.uniformsList=null,ye.outputColorSpace=z,ye.toneMapping=X),xe}function Tt(b){if(b.uniformsList===null){let D=b.currentProgram.getUniforms();b.uniformsList=tr.seqWithValue(D.seq,b.uniforms)}return b.uniformsList}function hi(b,D){let J=De.get(b);J.outputColorSpace=D.outputColorSpace,J.batching=D.batching,J.batchingColor=D.batchingColor,J.instancing=D.instancing,J.instancingColor=D.instancingColor,J.instancingMorph=D.instancingMorph,J.skinning=D.skinning,J.morphTargets=D.morphTargets,J.morphNormals=D.morphNormals,J.morphColors=D.morphColors,J.morphTargetsCount=D.morphTargetsCount,J.numClippingPlanes=D.numClippingPlanes,J.numIntersection=D.numClipIntersection,J.vertexAlphas=D.vertexAlphas,J.vertexTangents=D.vertexTangents,J.toneMapping=D.toneMapping}function sr(b,D,J,z,X){D.isScene!==!0&&(D=At),ze.resetTextureUnits();let ye=D.fog,Ce=z.isMeshStandardMaterial||z.isMeshLambertMaterial||z.isMeshPhongMaterial?D.environment:null,xe=ie===null?O.outputColorSpace:ie.isXRRenderTarget===!0?ie.texture.colorSpace:st.workingColorSpace,Me=z.isMeshStandardMaterial||z.isMeshLambertMaterial&&!z.envMap||z.isMeshPhongMaterial&&!z.envMap,Le=A.get(z.envMap||Ce,Me),Ve=z.vertexColors===!0&&!!J.attributes.color&&J.attributes.color.itemSize===4,je=!!J.attributes.tangent&&(!!z.normalMap||z.anisotropy>0),Pe=!!J.morphAttributes.position,Ze=!!J.morphAttributes.normal,Rt=!!J.morphAttributes.color,at=oi;z.toneMapped&&(ie===null||ie.isXRRenderTarget===!0)&&(at=O.toneMapping);let ut=J.morphAttributes.position||J.morphAttributes.normal||J.morphAttributes.color,Ut=ut!==void 0?ut.length:0,Ie=De.get(z),Qe=R.state.lights;if(wt===!0&&(Wt===!0||b!==re)){let yt=b===re&&z.id===H;ne.setState(z,b,yt)}let ct=!1,kn=!1;z.version===Ie.__version?Ie.needsLights&&Ie.lightsStateVersion!==Qe.state.version||X.isBatchedMesh&&Ie.batching===!1||!X.isBatchedMesh&&Ie.batching===!0||X.isBatchedMesh&&Ie.batchingColor===!0&&X._colorsTexture===null||X.isBatchedMesh&&Ie.batchingColor===!1&&X._colorsTexture!==null||X.isInstancedMesh&&Ie.instancing===!1||!X.isInstancedMesh&&Ie.instancing===!0||X.isSkinnedMesh&&Ie.skinning===!1||!X.isSkinnedMesh&&Ie.skinning===!0||X.isInstancedMesh&&Ie.instancingColor===!0&&X.instanceColor===null||X.isInstancedMesh&&Ie.instancingColor===!1&&X.instanceColor!==null||X.isInstancedMesh&&Ie.instancingMorph===!0&&X.morphTexture===null||X.isInstancedMesh&&Ie.instancingMorph===!1&&X.morphTexture!==null||Ie.envMap!==Le||z.fog===!0&&Ie.fog!==ye||Ie.numClippingPlanes!==void 0&&(Ie.numClippingPlanes!==ne.numPlanes||Ie.numIntersection!==ne.numIntersection)||Ie.vertexAlphas!==Ve||Ie.vertexTangents!==je||Ie.morphTargets!==Pe||Ie.morphNormals!==Ze||Ie.morphColors!==Rt||Ie.morphTargetsCount!==Ut||Ie.numLightProbeGrids!==Ji(R.state.lightProbeGridArray)?ct=!0:(Ie.outputColorSpace!==xe||Ie.toneMapping!==at)&&(kn=!0):(ct=!0,Ie.__version=z.version);let rt=Ie.currentProgram;(ct===!0||kn===!0)&&(rt=kn===!0?ro(z,D,X,xe,at):Bn(z,D,X),Z&&z.isNodeMaterial&&Z.onUpdateProgram(z,rt,Ie));let fn=!1,Dt=!1,jn=!1,Ye=rt.getUniforms(),Nt=Ie.uniforms;if(be.useProgram(rt.program)&&(fn=!0,Dt=!0,jn=!0),z.id!==H&&(H=z.id,Dt=!0),fn||re!==b){be.buffers.depth.getReversed()&&b.reversedDepth!==!0&&(b._reversedDepth=!0,b.updateProjectionMatrix()),Ye.setValue(k,"projectionMatrix",b.projectionMatrix),Ye.setValue(k,"viewMatrix",b.matrixWorldInverse);let Pt=Ye.map.cameraPosition;Pt!==void 0&&Pt.setValue(k,Bt.setFromMatrixPosition(b.matrixWorld)),mt.logarithmicDepthBuffer&&Ye.setValue(k,"logDepthBufFC",2/(Math.log(b.far+1)/Math.LN2)),(z.isMeshPhongMaterial||z.isMeshToonMaterial||z.isMeshLambertMaterial||z.isMeshBasicMaterial||z.isMeshStandardMaterial||z.isShaderMaterial)&&Ye.setValue(k,"isOrthographic",b.isOrthographicCamera===!0),re!==b&&(re=b,Dt=!0,jn=!0)}if(Ie.needsLights&&(Qe.state.sunShadowMap.length>0&&Ye.setValue(k,"sunShadowMap",Qe.state.sunShadowMap,ze),Qe.state.directionalShadowMap.length>0&&Ye.setValue(k,"directionalShadowMap",Qe.state.directionalShadowMap,ze),Qe.state.spotShadowMap.length>0&&Ye.setValue(k,"spotShadowMap",Qe.state.spotShadowMap,ze),Qe.state.pointShadowMap.length>0&&Ye.setValue(k,"pointShadowMap",Qe.state.pointShadowMap,ze)),X.isSkinnedMesh){Ye.setOptional(k,X,"bindMatrix"),Ye.setOptional(k,X,"bindMatrixInverse");let yt=X.skeleton;yt&&(yt.boneTexture===null&&yt.computeBoneTexture(),Ye.setValue(k,"boneTexture",yt.boneTexture,ze))}X.isBatchedMesh&&(Ye.setOptional(k,X,"batchingTexture"),Ye.setValue(k,"batchingTexture",X._matricesTexture,ze),Ye.setOptional(k,X,"batchingIdTexture"),Ye.setValue(k,"batchingIdTexture",X._indirectTexture,ze),Ye.setOptional(k,X,"batchingColorTexture"),X._colorsTexture!==null&&Ye.setValue(k,"batchingColorTexture",X._colorsTexture,ze));let Kt=J.morphAttributes;if((Kt.position!==void 0||Kt.normal!==void 0||Kt.color!==void 0)&&se.update(X,J,rt),(Dt||Ie.receiveShadow!==X.receiveShadow)&&(Ie.receiveShadow=X.receiveShadow,Ye.setValue(k,"receiveShadow",X.receiveShadow)),(z.isMeshStandardMaterial||z.isMeshLambertMaterial||z.isMeshPhongMaterial)&&z.envMap===null&&D.environment!==null&&(Nt.envMapIntensity.value=D.environmentIntensity),Nt.dfgLUT!==void 0&&(Nt.dfgLUT.value=lb()),Dt){if(Ye.setValue(k,"toneMappingExposure",O.toneMappingExposure),Ie.needsLights&&rr(Nt,jn),ye&&z.fog===!0&&fe.refreshFogUniforms(Nt,ye),fe.refreshMaterialUniforms(Nt,z,we,Ne,R.state.transmissionRenderTarget[b.id]),Ie.needsLights&&Ie.numLightProbeGrids>0){let yt=E,Pt=0;for(let Ln of R.state.lightProbeGridArray)Ln.texture!==null&&(yt.textures[Pt]=Ln.texture,yt.min[Pt]=Ln.boundingBox.min,yt.max[Pt]=Ln.boundingBox.max,yt.resolution[Pt]=Ln.resolution,Pt++);for(let Ln in yt)yt[Ln].length=Pt;Nt.probesSH.value=yt.textures,Nt.probesMin.value=yt.min,Nt.probesMax.value=yt.max,Nt.probesResolution.value=yt.resolution}tr.upload(k,Tt(Ie),Nt,ze)}if(z.isShaderMaterial&&z.uniformsNeedUpdate===!0&&(tr.upload(k,Tt(Ie),Nt,ze),z.uniformsNeedUpdate=!1),z.isSpriteMaterial&&Ye.setValue(k,"center",X.center),Ye.setValue(k,"modelViewMatrix",X.modelViewMatrix),Ye.setValue(k,"normalMatrix",X.normalMatrix),Ye.setValue(k,"modelMatrix",X.matrixWorld),z.uniformsGroups!==void 0){let yt=z.uniformsGroups;for(let Pt=0,Ln=yt.length;Pt<Ln;Pt++){let or=yt[Pt];Ue.update(or,rt),Ue.bind(or,rt)}}return rt}function rr(b,D){b.ambientLightColor.needsUpdate=D,b.lightProbe.needsUpdate=D,b.sunLights.needsUpdate=D,b.sunLightShadows.needsUpdate=D,b.directionalLights.needsUpdate=D,b.directionalLightShadows.needsUpdate=D,b.pointLights.needsUpdate=D,b.pointLightShadows.needsUpdate=D,b.spotLights.needsUpdate=D,b.spotLightShadows.needsUpdate=D,b.rectAreaLights.needsUpdate=D,b.hemisphereLights.needsUpdate=D}function ui(b){return b.isMeshLambertMaterial||b.isMeshToonMaterial||b.isMeshPhongMaterial||b.isMeshStandardMaterial||b.isShadowMaterial||b.isShaderMaterial&&b.lights===!0}this.getActiveCubeFace=function(){return te},this.getActiveMipmapLevel=function(){return F},this.getRenderTarget=function(){return ie},this.setRenderTargetTextures=function(b,D,J){let z=De.get(b);z.__autoAllocateDepthBuffer=b.resolveDepthBuffer===!1,z.__autoAllocateDepthBuffer===!1&&(z.__useRenderToTexture=!1),De.get(b.texture).__webglTexture=D,De.get(b.depthTexture).__webglTexture=z.__autoAllocateDepthBuffer?void 0:J,z.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(b,D){let J=De.get(b);J.__webglFramebuffer=D,J.__useDefaultFramebuffer=D===void 0},this.setRenderTarget=function(b,D=0,J=0){ie=b,te=D,F=J;let z=null,X=!1,ye=!1;if(b){let xe=De.get(b);if(xe.__useDefaultFramebuffer!==void 0){be.bindFramebuffer(k.FRAMEBUFFER,xe.__webglFramebuffer),ee.copy(b.viewport),Re.copy(b.scissor),Fe=b.scissorTest,be.viewport(ee),be.scissor(Re),be.setScissorTest(Fe),H=-1;return}else if(xe.__webglFramebuffer===void 0)ze.setupRenderTarget(b);else if(xe.__hasExternalTextures)ze.rebindTextures(b,De.get(b.texture).__webglTexture,De.get(b.depthTexture).__webglTexture);else if(b.depthBuffer){let Ve=b.depthTexture;if(xe.__boundDepthTexture!==Ve){if(Ve!==null&&De.has(Ve)&&(b.width!==Ve.image.width||b.height!==Ve.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");ze.setupDepthRenderbuffer(b)}}let Me=b.texture;(Me.isData3DTexture||Me.isDataArrayTexture||Me.isCompressedArrayTexture)&&(ye=!0);let Le=De.get(b).__webglFramebuffer;b.isWebGLCubeRenderTarget?(Array.isArray(Le[D])?z=Le[D][J]:z=Le[D],X=!0):b.samples>0&&ze.useMultisampledRTT(b)===!1?z=De.get(b).__webglMultisampledFramebuffer:Array.isArray(Le)?z=Le[J]:z=Le,ee.copy(b.viewport),Re.copy(b.scissor),Fe=b.scissorTest}else ee.copy(Be).multiplyScalar(we).floor(),Re.copy(ht).multiplyScalar(we).floor(),Fe=ot;if(J!==0&&(z=K),be.bindFramebuffer(k.FRAMEBUFFER,z)&&be.drawBuffers(b,z),be.viewport(ee),be.scissor(Re),be.setScissorTest(Fe),X){let xe=De.get(b.texture);k.framebufferTexture2D(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_CUBE_MAP_POSITIVE_X+D,xe.__webglTexture,J)}else if(ye){let xe=D;for(let Me=0;Me<b.textures.length;Me++){let Le=De.get(b.textures[Me]);k.framebufferTextureLayer(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0+Me,Le.__webglTexture,J,xe)}}else if(b!==null&&J!==0){let xe=De.get(b.texture);k.framebufferTexture2D(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_2D,xe.__webglTexture,J)}H=-1};function _s(b){let D=De.get(b);return(D.__readFormat!==b.format||D.__readType!==b.type)&&(D.__readFormat=b.format,D.__readType=b.type,D.__formatReadable=mt.textureFormatReadable(b.format),D.__typeReadable=mt.textureTypeReadable(b.type)),D}this.readRenderTargetPixels=function(b,D,J,z,X,ye,Ce,xe=0){if(!(b&&b.isWebGLRenderTarget)){We("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Me=De.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&Ce!==void 0&&(Me=Me[Ce],Array.isArray(Me)&&(Me=Me[0])),Me){be.bindFramebuffer(k.FRAMEBUFFER,Me);try{let Le=b.textures[xe],Ve=Le.format,je=Le.type;b.textures.length>1&&k.readBuffer(k.COLOR_ATTACHMENT0+xe);let Pe=_s(Le);if(Pe.__formatReadable===!1){We("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(Pe.__typeReadable===!1){We("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}D>=0&&D<=b.width-z&&J>=0&&J<=b.height-X&&k.readPixels(D,J,z,X,pe.convert(Ve),pe.convert(je),ye)}finally{let Le=ie!==null?De.get(ie).__webglFramebuffer:null;be.bindFramebuffer(k.FRAMEBUFFER,Le)}}},this.readRenderTargetPixelsAsync=async function(b,D,J,z,X,ye,Ce,xe=0){if(!(b&&b.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Me=De.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&Ce!==void 0&&(Me=Me[Ce],Array.isArray(Me)&&(Me=Me[0])),Me)if(D>=0&&D<=b.width-z&&J>=0&&J<=b.height-X){be.bindFramebuffer(k.FRAMEBUFFER,Me);let Le=b.textures[xe],Ve=Le.format,je=Le.type;b.textures.length>1&&k.readBuffer(k.COLOR_ATTACHMENT0+xe);let Pe=_s(Le);if(Pe.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(Pe.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let Ze=k.createBuffer();k.bindBuffer(k.PIXEL_PACK_BUFFER,Ze),k.bufferData(k.PIXEL_PACK_BUFFER,ye.byteLength,k.STREAM_READ),k.readPixels(D,J,z,X,pe.convert(Ve),pe.convert(je),0),k.bindBuffer(k.PIXEL_PACK_BUFFER,null);let Rt=ie!==null?De.get(ie).__webglFramebuffer:null;be.bindFramebuffer(k.FRAMEBUFFER,Rt);let at=k.fenceSync(k.SYNC_GPU_COMMANDS_COMPLETE,0);return k.flush(),await Qf(k,at,4),k.bindBuffer(k.PIXEL_PACK_BUFFER,Ze),k.getBufferSubData(k.PIXEL_PACK_BUFFER,0,ye),k.bindBuffer(k.PIXEL_PACK_BUFFER,null),k.deleteBuffer(Ze),k.deleteSync(at),ye}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(b,D=null,J=0){let z=Math.pow(2,-J),X=Math.floor(b.image.width*z),ye=Math.floor(b.image.height*z),Ce=D!==null?D.x:0,xe=D!==null?D.y:0;ze.setTexture2D(b,0),k.copyTexSubImage2D(k.TEXTURE_2D,J,0,0,Ce,xe,X,ye),be.unbindTexture()},this.copyTextureToTexture=function(b,D,J=null,z=null,X=0,ye=0){let Ce,xe,Me,Le,Ve,je,Pe,Ze,Rt,at=b.isCompressedTexture?b.mipmaps[ye]:b.image;if(J!==null)Ce=J.max.x-J.min.x,xe=J.max.y-J.min.y,Me=J.isBox3?J.max.z-J.min.z:1,Le=J.min.x,Ve=J.min.y,je=J.isBox3?J.min.z:0;else{let Ye=Math.pow(2,-X);Ce=Math.floor(at.width*Ye),xe=Math.floor(at.height*Ye),b.isDataArrayTexture?Me=at.depth:b.isData3DTexture?Me=Math.floor(at.depth*Ye):Me=1,Le=0,Ve=0,je=0}z!==null?(Pe=z.x,Ze=z.y,Rt=z.z):(Pe=0,Ze=0,Rt=0);let ut=pe.convert(D.format),Ut=pe.convert(D.type),Ie;D.isData3DTexture?(ze.setTexture3D(D,0),Ie=k.TEXTURE_3D):D.isDataArrayTexture||D.isCompressedArrayTexture?(ze.setTexture2DArray(D,0),Ie=k.TEXTURE_2D_ARRAY):(ze.setTexture2D(D,0),Ie=k.TEXTURE_2D),be.activeTexture(k.TEXTURE0),be.pixelStorei(k.UNPACK_FLIP_Y_WEBGL,D.flipY),be.pixelStorei(k.UNPACK_PREMULTIPLY_ALPHA_WEBGL,D.premultiplyAlpha),be.pixelStorei(k.UNPACK_ALIGNMENT,D.unpackAlignment);let Qe=be.getParameter(k.UNPACK_ROW_LENGTH),ct=be.getParameter(k.UNPACK_IMAGE_HEIGHT),kn=be.getParameter(k.UNPACK_SKIP_PIXELS),rt=be.getParameter(k.UNPACK_SKIP_ROWS),fn=be.getParameter(k.UNPACK_SKIP_IMAGES);be.pixelStorei(k.UNPACK_ROW_LENGTH,at.width),be.pixelStorei(k.UNPACK_IMAGE_HEIGHT,at.height),be.pixelStorei(k.UNPACK_SKIP_PIXELS,Le),be.pixelStorei(k.UNPACK_SKIP_ROWS,Ve),be.pixelStorei(k.UNPACK_SKIP_IMAGES,je);let Dt=b.isDataArrayTexture||b.isData3DTexture,jn=D.isDataArrayTexture||D.isData3DTexture;if(b.isDepthTexture){let Ye=De.get(b),Nt=De.get(D),Kt=De.get(Ye.__renderTarget),yt=De.get(Nt.__renderTarget);be.bindFramebuffer(k.READ_FRAMEBUFFER,Kt.__webglFramebuffer),be.bindFramebuffer(k.DRAW_FRAMEBUFFER,yt.__webglFramebuffer);for(let Pt=0;Pt<Me;Pt++)Dt&&(k.framebufferTextureLayer(k.READ_FRAMEBUFFER,k.COLOR_ATTACHMENT0,De.get(b).__webglTexture,X,je+Pt),k.framebufferTextureLayer(k.DRAW_FRAMEBUFFER,k.COLOR_ATTACHMENT0,De.get(D).__webglTexture,ye,Rt+Pt)),k.blitFramebuffer(Le,Ve,Le+Ce,Ve+xe,Pe,Ze,Pe+Ce,Ze+xe,k.DEPTH_BUFFER_BIT,k.NEAREST);be.bindFramebuffer(k.READ_FRAMEBUFFER,null),be.bindFramebuffer(k.DRAW_FRAMEBUFFER,null)}else if(X!==0||b.isRenderTargetTexture||De.has(b)){let Ye=De.get(b),Nt=De.get(D);be.bindFramebuffer(k.READ_FRAMEBUFFER,P),be.bindFramebuffer(k.DRAW_FRAMEBUFFER,q);for(let Kt=0;Kt<Me;Kt++)Dt?k.framebufferTextureLayer(k.READ_FRAMEBUFFER,k.COLOR_ATTACHMENT0,Ye.__webglTexture,X,je+Kt):k.framebufferTexture2D(k.READ_FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_2D,Ye.__webglTexture,X),jn?k.framebufferTextureLayer(k.DRAW_FRAMEBUFFER,k.COLOR_ATTACHMENT0,Nt.__webglTexture,ye,Rt+Kt):k.framebufferTexture2D(k.DRAW_FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_2D,Nt.__webglTexture,ye),X!==0?k.blitFramebuffer(Le,Ve,Le+Ce,Ve+xe,Pe,Ze,Pe+Ce,Ze+xe,k.COLOR_BUFFER_BIT,k.NEAREST):jn?k.copyTexSubImage3D(Ie,ye,Pe,Ze,Rt+Kt,Le,Ve,Ce,xe):k.copyTexSubImage2D(Ie,ye,Pe,Ze,Le,Ve,Ce,xe);be.bindFramebuffer(k.READ_FRAMEBUFFER,null),be.bindFramebuffer(k.DRAW_FRAMEBUFFER,null)}else jn?b.isDataTexture||b.isData3DTexture?k.texSubImage3D(Ie,ye,Pe,Ze,Rt,Ce,xe,Me,ut,Ut,at.data):D.isCompressedArrayTexture?k.compressedTexSubImage3D(Ie,ye,Pe,Ze,Rt,Ce,xe,Me,ut,at.data):k.texSubImage3D(Ie,ye,Pe,Ze,Rt,Ce,xe,Me,ut,Ut,at):b.isDataTexture?k.texSubImage2D(k.TEXTURE_2D,ye,Pe,Ze,Ce,xe,ut,Ut,at.data):b.isCompressedTexture?k.compressedTexSubImage2D(k.TEXTURE_2D,ye,Pe,Ze,at.width,at.height,ut,at.data):k.texSubImage2D(k.TEXTURE_2D,ye,Pe,Ze,Ce,xe,ut,Ut,at);be.pixelStorei(k.UNPACK_ROW_LENGTH,Qe),be.pixelStorei(k.UNPACK_IMAGE_HEIGHT,ct),be.pixelStorei(k.UNPACK_SKIP_PIXELS,kn),be.pixelStorei(k.UNPACK_SKIP_ROWS,rt),be.pixelStorei(k.UNPACK_SKIP_IMAGES,fn),ye===0&&D.generateMipmaps===!0&&D.mipmapsAutoUpdate===!0&&k.generateMipmap(Ie),be.unbindTexture()},this.initRenderTarget=function(b){De.get(b).__webglFramebuffer===void 0&&ze.setupRenderTarget(b)},this.initTexture=function(b){b.isCubeTexture?ze.setTextureCube(b,0):b.isData3DTexture?ze.setTexture3D(b,0):b.isDataArrayTexture||b.isCompressedArrayTexture?ze.setTexture2DArray(b,0):ze.setTexture2D(b,0),be.unbindTexture()},this.resetState=function(){te=0,F=0,ie=null,be.reset(),me.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Nn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=st._getDrawingBufferColorSpace(e),t.unpackColorSpace=st._getUnpackColorSpace()}};var kp={type:"change"},Xh={type:"start"},Vp={type:"end"},Pl=new cs,zp=new Tn,cb=Math.cos(70*Ch.DEG2RAD),Ht=new V,yn=2*Math.PI,dt={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},Wh=1e-6,Il=class extends Xr{constructor(e,t=null){super(e,t),this.state=dt.NONE,this.target=new V,this.cursor=new V,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Wi.ROTATE,MIDDLE:Wi.DOLLY,RIGHT:Wi.PAN},this.touches={ONE:Xi.ROTATE,TWO:Xi.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle="auto",this._domElementKeyEvents=null,this._lastPosition=new V,this._lastQuaternion=new Rn,this._lastTargetPosition=new V,this._quat=new Rn().setFromUnitVectors(e.up,new V(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new Zs,this._sphericalDelta=new Zs,this._scale=1,this._panOffset=new V,this._rotateStart=new Xe,this._rotateEnd=new Xe,this._rotateDelta=new Xe,this._panStart=new Xe,this._panEnd=new Xe,this._panDelta=new Xe,this._dollyStart=new Xe,this._dollyEnd=new Xe,this._dollyDelta=new Xe,this._dollyDirection=new V,this._mouse=new Xe,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=ub.bind(this),this._onPointerDown=hb.bind(this),this._onPointerUp=db.bind(this),this._onContextMenu=yb.bind(this),this._onMouseWheel=mb.bind(this),this._onKeyDown=gb.bind(this),this._onTouchStart=_b.bind(this),this._onTouchMove=xb.bind(this),this._onMouseDown=fb.bind(this),this._onMouseMove=pb.bind(this),this._interceptControlDown=vb.bind(this),this._interceptControlUp=bb.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e==="grab"?this.domElement.style.cursor="grab":this.domElement.style.cursor="auto"}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.ownerDocument.addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.state=dt.NONE,this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.ownerDocument.removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{capture:!0}),this._controlActive=!1,this._pointers.length=0,this._pointerPositions={},this.domElement.style.touchAction="",this.domElement.style.cursor="auto"}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(kp),this.update(),this.state=dt.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;Ht.copy(t).sub(this.target),Ht.applyQuaternion(this._quat),this._spherical.setFromVector3(Ht),this.autoRotate&&this.state===dt.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let i=this.minAzimuthAngle,s=this.maxAzimuthAngle;isFinite(i)&&isFinite(s)&&(i<-Math.PI?i+=yn:i>Math.PI&&(i-=yn),s<-Math.PI?s+=yn:s>Math.PI&&(s-=yn),i<=s?this._spherical.theta=Math.max(i,Math.min(s,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(i+s)/2?Math.max(i,this._spherical.theta):Math.min(s,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let o=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=o!=this._spherical.radius}if(Ht.setFromSpherical(this._spherical),Ht.applyQuaternion(this._quatInverse),t.copy(this.target).add(Ht),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let o=null;if(this.object.isPerspectiveCamera){let l=Ht.length();o=this._clampDistance(l*this._scale);let h=l-o;this.object.position.addScaledVector(this._dollyDirection,h),this.object.updateMatrixWorld(),r=!!h}else if(this.object.isOrthographicCamera){let l=new V(this._mouse.x,this._mouse.y,0);l.unproject(this.object);let h=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=h!==this.object.zoom;let c=new V(this._mouse.x,this._mouse.y,0);c.unproject(this.object),this.object.position.sub(c).add(l),this.object.updateMatrixWorld(),o=Ht.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;o!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(o).add(this.object.position):(Pl.origin.copy(this.object.position),Pl.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Pl.direction))<cb?this.object.lookAt(this.target):(zp.setFromNormalAndCoplanarPoint(this.object.up,this.target),Pl.intersectPlane(zp,this.target))))}else if(this.object.isOrthographicCamera){let o=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),o!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>Wh||8*(1-this._lastQuaternion.dot(this.object.quaternion))>Wh||this._lastTargetPosition.distanceToSquared(this.target)>Wh?(this.dispatchEvent(kp),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e!==null?yn/60*this.autoRotateSpeed*e:yn/60/60*this.autoRotateSpeed}_getZoomScale(e){let t=Math.abs(e*.01);return Math.pow(.95,this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){Ht.setFromMatrixColumn(t,0),Ht.multiplyScalar(-e),this._panOffset.add(Ht)}_panUp(e,t){this.screenSpacePanning===!0?Ht.setFromMatrixColumn(t,1):(Ht.setFromMatrixColumn(t,0),Ht.crossVectors(this.object.up,Ht)),Ht.multiplyScalar(e),this._panOffset.add(Ht)}_pan(e,t){let i=this.domElement;if(this.object.isPerspectiveCamera){let s=this.object.position;Ht.copy(s).sub(this.target);let r=Ht.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*r/i.clientHeight,this.object.matrix),this._panUp(2*t*r/i.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/i.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/i.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let i=this.domElement.getBoundingClientRect(),s=e-i.left,r=t-i.top,o=i.width,l=i.height;this._mouse.x=s/o*2-1,this._mouse.y=-(r/l)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientY),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(yn*this._rotateDelta.x/t.clientHeight),this._rotateUp(yn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.zoomToCursor&&(this._performCursorZoom=!0,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(yn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-yn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(yn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-yn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0;break}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._rotateStart.set(i,s)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panStart.set(i,s)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),i=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(i*i+s*s);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let i=this._getSecondPointerPosition(e),s=.5*(e.pageX+i.x),r=.5*(e.pageY+i.y);this._rotateEnd.set(s,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(yn*this._rotateDelta.x/t.clientHeight),this._rotateUp(yn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panEnd.set(i,s)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),i=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(i*i+s*s);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let o=(e.pageX+t.x)*.5,l=(e.pageY+t.y)*.5;this._updateZoomParameters(o,l)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new Xe,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,i={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:i.deltaY*=16;break;case 2:i.deltaY*=100;break}return e.ctrlKey&&!this._controlActive&&(i.deltaY*=10),i}};function hb(n){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(n.pointerId),this.domElement.ownerDocument.addEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(n)&&(this._addPointer(n),n.pointerType==="touch"?this._onTouchStart(n):this._onMouseDown(n),this._cursorStyle==="grab"&&(this.domElement.style.cursor="grabbing")))}function ub(n){this.enabled!==!1&&(n.pointerType==="touch"?this._onTouchMove(n):this._onMouseMove(n))}function db(n){switch(this._removePointer(n),this._pointers.length){case 0:this.domElement.releasePointerCapture(n.pointerId),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(Vp),this.state=dt.NONE,this._cursorStyle==="grab"&&(this.domElement.style.cursor="grab");break;case 1:let e=this._pointers[0],t=this._pointerPositions[e];this._onTouchStart({pointerId:e,pageX:t.x,pageY:t.y});break}}function fb(n){let e;switch(n.button){case 0:e=this.mouseButtons.LEFT;break;case 1:e=this.mouseButtons.MIDDLE;break;case 2:e=this.mouseButtons.RIGHT;break;default:e=-1}switch(e){case Wi.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(n),this.state=dt.DOLLY;break;case Wi.ROTATE:if(n.ctrlKey||n.metaKey||n.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(n),this.state=dt.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(n),this.state=dt.ROTATE}break;case Wi.PAN:if(n.ctrlKey||n.metaKey||n.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(n),this.state=dt.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(n),this.state=dt.PAN}break;default:this.state=dt.NONE}this.state!==dt.NONE&&this.dispatchEvent(Xh)}function pb(n){switch(this.state){case dt.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(n);break;case dt.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(n);break;case dt.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(n);break}}function mb(n){this.enabled===!1||this.enableZoom===!1||this.state!==dt.NONE||(n.preventDefault(),this.dispatchEvent(Xh),this._handleMouseWheel(this._customWheelEvent(n)),this.dispatchEvent(Vp))}function gb(n){this.enabled!==!1&&this._handleKeyDown(n)}function _b(n){switch(this._trackPointer(n),this._pointers.length){case 1:switch(this.touches.ONE){case Xi.ROTATE:if(this.enableRotate===!1){this.state=dt.NONE;break}this._handleTouchStartRotate(n),this.state=dt.TOUCH_ROTATE;break;case Xi.PAN:if(this.enablePan===!1){this.state=dt.NONE;break}this._handleTouchStartPan(n),this.state=dt.TOUCH_PAN;break;default:this.state=dt.NONE}break;case 2:switch(this.touches.TWO){case Xi.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(n),this.state=dt.TOUCH_DOLLY_PAN;break;case Xi.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(n),this.state=dt.TOUCH_DOLLY_ROTATE;break;default:this.state=dt.NONE}break;default:this.state=dt.NONE}this.state!==dt.NONE&&this.dispatchEvent(Xh)}function xb(n){switch(this._trackPointer(n),this.state){case dt.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(n),this.update();break;case dt.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(n),this.update();break;case dt.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(n),this.update();break;case dt.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(n),this.update();break;default:this.state=dt.NONE}}function yb(n){this.enabled!==!1&&n.preventDefault()}function vb(n){n.key==="Control"&&(this._controlActive=!0,this.domElement.ownerDocument.addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function bb(n){n.key==="Control"&&(this._controlActive=!1,this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}var so={iso:[1,1,1],front:[0,0,1],top:[0,1,1e-4]},$h=(n,e)=>{let t=document.createElement(n);return e&&(t.className=e),t};function Sb(n){let e=new _n;return e.setAttribute("position",new cn(n.positions,3)),e.setAttribute("normal",new cn(n.normals,3)),n.indices&&e.setIndex(new cn(n.indices,1)),e}function Mb(n){let e=new _n;return n.edges&&e.setAttribute("position",new cn(n.edges,3)),e}function Gp(n,{label:e,onLost:t}){n.tabIndex=0,n.setAttribute("aria-label",e);let i=$h("span");i.style.display="none",n.append(i);let s=new $s({transparent:!0,opacity:.7}),r=new Map,o=new Pr;o.add(new Vr(16777215,9079434,2));let l=new ln(30,1,.1,1e3),h=new Wr(16777215,1.4),c=new Ft;c.position.set(0,0,-1),h.position.set(.25,.5,0),h.target=c,l.add(h,c),o.add(l);let u=null,g=null,a=null,m=0,x=!1,S=!1,f=null,p=$h("canvas");p.width=p.height=1;let M=p.getContext("2d",{willReadFrequently:!0}),I=(F,ie)=>(i.style.color=`var(${F}, ${ie})`,M?(M.clearRect(0,0,1,1),M.fillStyle=ie,M.fillStyle=getComputedStyle(i).color,M.fillRect(0,0,1,1),[...M.getImageData(0,0,1,1).data.slice(0,3)]):[128,128,128]),E=()=>{let[F,ie,H]=I("--foreground","#202020");s.color.setRGB(F/255,ie/255,H/255,an),C()},C=()=>{m||x||!u||(m=requestAnimationFrame(()=>{m=0,!x&&u&&u.render(o,l)}))},R=()=>{let F=new V(1/0,1/0,1/0),ie=new V(-1/0,-1/0,-1/0);for(let H of r.values())!H.model||!H.group.visible||(F.min(new V(...H.model.box.min)),ie.max(new V(...H.model.box.max)));return Number.isFinite(F.x)?{min:F,max:ie}:null},_=F=>{let ie=R();if(!ie||!g)return;f=ie;let H=ie.min.clone().add(ie.max).multiplyScalar(.5),re=Math.max(ie.max.distanceTo(ie.min)/2,.001);l.near=re/100,l.far=re*1e3,g.minDistance=re*.05,g.maxDistance=re*200;let ee=F?new V(...F).normalize():l.position.clone().sub(g.target).normalize();(!Number.isFinite(ee.x)||ee.lengthSq()===0)&&ee.set(...so.iso).normalize();let Re=l.fov*Math.PI/180,Fe=2*Math.atan(Math.tan(Re/2)*l.aspect),j=re/Math.sin(Math.min(Re,Fe)/2)*1.05;l.position.copy(H).addScaledVector(ee,j),g.target.copy(H),l.updateProjectionMatrix(),g.update(),C()},w=F=>{F.preventDefault(),t?.()},$=()=>{let F=n.clientWidth,ie=n.clientHeight;!F||!ie||!u||(u.setSize(F,ie,!1),l.aspect=F/ie,l.updateProjectionMatrix(),g.keyRotateSpeed=ie/36,!S&&f&&_(),C())},O=()=>{let F=R();return F?f?!(f.min.x<=F.min.x&&f.min.y<=F.min.y&&f.min.z<=F.min.z&&F.max.x<=f.max.x&&F.max.y<=f.max.y&&F.max.z<=f.max.z):!0:!1},B=!1,Z=()=>{if(!(u||x||B)){a=$h("canvas"),n.prepend(a);try{u=new Tl({canvas:a,antialias:!0,alpha:!0,powerPreference:"low-power"})}catch{B=!0,a.remove(),a=null,t?.();return}u.setClearColor(0,0),u.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),a.addEventListener("webglcontextlost",w),g=new Il(l,a),g.enableDamping=!1,g.autoRotate=!1,g.screenSpacePanning=!0,g.listenToKeyEvents(n),g.addEventListener("change",C),g.addEventListener("start",()=>{S=!0}),E(),$(),P.observe(n)}},K=F=>{o.remove(F.group),F.mesh.geometry.dispose(),F.edges.geometry.dispose(),F.material.dispose()},P=new ResizeObserver($),q=new MutationObserver(E);q.observe(document.documentElement,{attributes:!0,attributeFilter:["class","style","data-theme"]});let te=window.matchMedia("(prefers-color-scheme: dark)");return te.addEventListener("change",E),{setBody(F,ie,{color:H="#8a8a8a",visible:re=!0}={}){Z();let ee=r.get(F);if(!ee){let Fe=new Br({roughness:.65,metalness:.05,side:On,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1}),j=new Un(new _n,Fe),ve=new Dr(new _n,s),Te=new Ft;Te.add(j,ve),o.add(Te),ee={group:Te,mesh:j,edges:ve,material:Fe,model:null},r.set(F,ee)}ee.material.color.set(H);let Re=[ee.mesh.geometry,ee.edges.geometry];ee.mesh.geometry=Sb(ie),ee.edges.geometry=Mb(ie);for(let Fe of Re)Fe.dispose();ee.model=ie,ee.group.visible=re,(!S||O())&&_(),C()},setVisible(F,ie){let H=r.get(F);H&&(H.group.visible=ie,C())},keep(F){let ie=new Set(F);for(let[H,re]of r)ie.has(H)||(K(re),r.delete(H));C()},fit:F=>_(F),reset(){S=!1,f=null;for(let F of r.values())K(F);r.clear(),C()},resize:$,dispose(){if(!x){x=!0,m&&cancelAnimationFrame(m),P.disconnect(),q.disconnect(),te.removeEventListener("change",E),g&&(g.stopListenToKeyEvents(),g.dispose());for(let F of r.values())K(F);r.clear(),s.dispose(),u&&(a.removeEventListener("webglcontextlost",w),u.renderLists.dispose(),u.dispose(),u.forceContextLoss(),a.width=a.height=0,a.remove()),u=null,p.width=p.height=0,i.remove()}}}}var qh=38,Ab=2e3,Eb=400,Tb=768,Rb=48,Yh=new Set(["pending","running"]),tn=/^[A-Za-z0-9_-]{1,128}$/,Cb=["preview","edit","views","checks","code","files"],Pb=3,Ib="200px",Lb=100,Db=10,Nb=600,Ub=3,Ob=1500,Zh=3,Fb=6e4,ci=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),U=(n,e,t)=>{let i=document.createElement(n);return e&&(i.className=e),t!==void 0&&(i.textContent=t),i},Mt=(n,e,t)=>{let i=U("button",t,n);return i.type="button",i.addEventListener("click",e),i},Xp={openscad:"model.scad",cadquery:"model.py",solidcraft:dr},$p=Object.keys(Xp),ir=n=>$p.includes(n?.language)?n.language:"openscad",Bb=n=>Xp[ir(n)],Dl={get(n){try{return window.localStorage.getItem(`cad-design:${n}`)}catch{return null}},set(n,e){try{window.localStorage.setItem(`cad-design:${n}`,e)}catch{}}},Jh=(n,e,t)=>{for(n.set(e,t);n.size>Rb;)n.delete(n.keys().next().value);return t};function ZA(n,e){let t=Gd(e.locale),{signal:i}=e,s=e.threadFiles??null,r=e.threadUploads??null,o=new Intl.NumberFormat(e.locale,{maximumFractionDigits:2}),l=new Intl.DateTimeFormat(e.locale,{dateStyle:"medium",timeStyle:"short"}),h=d=>{let v=new Date(d);return Number.isNaN(v.getTime())?"":l.format(v)},c=d=>d===null?"?":o.format(d),u=d=>d.map(c).join(" \xD7 "),g=d=>typeof d!="number"?"":d<1024?`${d} B`:d<1024*1024?`${o.format(d/1024)} KiB`:`${o.format(d/1024/1024)} MiB`,a={view:"designs",container:!0,design:null,folder:oc(null),versions:[],selected:null,follow:!0,loaded:null,hidden:new Set,history:Mo(),loadingOlder:!1,stick:!1,run:null,finished:null,detailed:!1,steps:bo(null),attachments:[],uploading:!1,logFull:!1,library:{all:[],designs:[],trash:[],selected:new Set,loading:!1,job:null},tab:"preview",phone:"preview",narrow:!1,note:null,lastRun:null,outcome:null,resuming:!1},m=null,x=null,S=!1,f=null,p=0,M=new Map,I=new Map,E=new Map,C=null,R=new Set,_=(d,v)=>{let T=setTimeout(()=>{R.delete(T),d()},v);return R.add(T),T},w=d=>{clearTimeout(d),R.delete(d)},$=U("style");$.textContent=Bd;let O=U("div","app");n.replaceChildren($,O);let B=U("div","design"),Z=U("header","bar"),K=U("h1","",t.designs),P=(d,v)=>{let T=Mt(v,()=>qp(a.view===d?"designs":d));return T.setAttribute("aria-pressed","false"),T},q=P("library",t.library),te=P("trash",t.trash),F=Mt(t.newDesign,()=>j(H.hidden),"primary"),ie=d=>{let v=ir(d),T=t.languages[v],N=U("span",`lang ${v}`,T);return N.title=t.languageOf(T),N},H=U("div","picker");H.id="cad-language-picker",H.hidden=!0,H.setAttribute("role","group"),H.setAttribute("aria-label",t.pickLanguage),F.setAttribute("aria-expanded","false"),F.setAttribute("aria-controls",H.id);let re=$p.map(d=>{let v=Mt("",()=>Qp(d),"choice");return v.dataset.language=d,v.append(ie({language:d}),U("span","help",t.languageHelp[d])),v}),ee=U("input");ee.type="number",ee.inputMode="numeric",ee.step="1",ee.id="cad-new-steps";let Re=U("span","help"),Fe=U("label","steps");Fe.htmlFor=ee.id,Fe.append(U("span","",t.steps),ee,Re),ee.addEventListener("input",()=>ve(!1)),H.append(U("span","label muted",t.pickLanguage),...re,Fe,Mt(t.cancel,()=>j(!1))),H.addEventListener("keydown",d=>{d.key==="Escape"&&(j(!1),F.focus())});function j(d){H.hidden=!d,F.setAttribute("aria-expanded",String(d)),d&&(ve(!0),re[0].focus())}function ve(d){let v=a.steps;ee.min=String(v.min),ee.max=String(v.max),d&&(ee.value=String(v.default));let T=So(ee.value,v);ee.setAttribute("aria-invalid",String(T===null)),Re.textContent=T===null?t.stepsInvalid(v.min,v.max):t.stepsHelp(uc(T))}Z.append(K,U("span","grow"),q,te,F);let Te=U("div"),Ne=U("div","notice");Ne.hidden=!0,Ne.setAttribute("role","status");let we=(d,v)=>{let T=U("label","tick"),N=U("input");return N.type="checkbox",N.checked=v,T.append(N,U("span","",d)),{node:T,input:N}},Ge=U("div","library-bar");Ge.hidden=!0;let gt=we(t.selectAll,!1),Be=U("span","muted"),ht=U("label","field"),ot=U("select");ot.setAttribute("aria-label",t.format);for(let d of Object.keys(As))ot.append(new Option(t.formats[d],d));ht.append(U("span","muted",t.format),ot);let Ke=we(t.includeReasoning,!0),It=we(t.redactSecrets,!0),wt=we(t.onlyVersions,!1),Wt=we(t.onlyFinished,!1),_t=U("label","field"),Bt=U("select");Bt.setAttribute("aria-label",t.answeredBy),Bt.append(new Option(t.anyModel,"")),_t.append(U("span","muted",t.answeredBy),Bt);let Lt=U("label","field"),At=U("select");At.setAttribute("aria-label",t.toldAs),At.append(new Option(t.anyTold,"")),At.addEventListener("change",()=>{a.library.loading||Nl(jh(),a.library.all,a.library.trash)}),Lt.append(U("span","muted",t.toldAs),At);let nn=Mt(t.exportLogs,()=>Jp(),"primary"),Jt=Mt(t.cancel,()=>{a.library.job&&(a.library.job.cancelled=!0)});Jt.hidden=!0;let k=Mt(t.clearLogs,()=>Kp()),Yt=U("span","muted status");Yt.setAttribute("role","status");let pt=U("div","row");pt.append(gt.node,Be,U("span","grow"),ht,nn,Jt,k);let mt=U("div","row");mt.append(_t,Lt,Ke.node,It.node,wt.node,Wt.node,Yt),Ge.append(U("p","muted",t.libraryNote),pt,mt);let be=new Map,Et=new Set;gt.input.addEventListener("change",()=>{let{all:d}=yc(a.library.designs,a.library.selected);a.library.selected=new Set(d?[]:a.library.designs.filter(ti).map(v=>v.id)),di()});let De=U("ul","list");B.append(Z,H,Te,Ne,Ge,De);let ze=U("div","design");ze.hidden=!0;let A=U("header","bar"),y=Mt(`\u2190 ${t.backToDesigns}`,()=>{(!x?.state.edited||window.confirm(t.editor.confirmLeave))&&nm()});window.addEventListener("beforeunload",d=>{x?.state.edited&&d.preventDefault()},{signal:i});let G=U("h1"),ue=U("span","lang"),ce=Mt(t.rename,()=>eu(a.design,G)),fe=Mt(t.detailed,()=>tm());fe.setAttribute("aria-pressed","false"),fe.title=t.detailedHelp;let de=U("input");de.type="number",de.inputMode="numeric",de.step="1",de.id="cad-design-steps";let Q=U("label","steps");Q.htmlFor=de.id,Q.append(U("span","",t.steps),de),de.addEventListener("change",()=>Mm()),de.addEventListener("keydown",d=>{d.key==="Enter"&&de.blur()});let ne=U("span","muted");ne.setAttribute("role","status");let _e=U("span","usage"),L=null;try{L=e.threadUsage?.mount(_e)??null}catch{L=null}_e.hidden=!L,A.append(y,G,ue,ce,U("span","grow"),Q,fe,ne,_e);let se=U("div"),W=U("div","notice");W.hidden=!0,W.setAttribute("role","status");let ge=U("nav","phone-tabs");ge.setAttribute("role","tablist");let pe={};for(let d of["prompt","preview"]){let v=Mt(t.tabs[d],()=>Kt(d));v.setAttribute("role","tab"),pe[d]=v,ge.append(v)}let me=U("span","dot");me.hidden=!0,pe.preview.append(me);let Ue=U("div","split"),qe=U("section","chat");qe.setAttribute("aria-label",t.conversation);let he=U("div","messages");he.setAttribute("role","log"),he.setAttribute("aria-live","polite");let Oe=Mt(t.showEarlier,()=>lr({older:!0}),"earlier");Oe.hidden=!0;let He=U("div","history"),Ae=U("div","live");he.append(Oe,He,Ae);let tt=U("div","notice");tt.hidden=!0,tt.setAttribute("role","status");let Ct=Mt(t.retry,()=>{tt.hidden=!0,lr({older:Ct.dataset.older==="true"})});tt.append(U("span","",t.errors.history)," ",Ct);let dn=U("form","composer"),Yi=U("div","muted viewing");Yi.hidden=!0;let Ri=U("div","muted viewing");Ri.hidden=!0;let ms=U("div","muted viewing");ms.hidden=!0;let Zi=U("div","viewing error");Zi.hidden=!0;let vn=U("textarea");vn.placeholder=t.promptPlaceholder,vn.setAttribute("aria-label",t.promptPlaceholder),vn.maxLength=8e3;let bn=U("div","run-controls");bn.hidden=!0;let sn=null,Fn=null,gs=Mt(t.stop,()=>wm());gs.hidden=!0;let Ci=U("button","primary",t.send);Ci.type="submit";let In=U("input");In.type="file",In.accept="image/*",In.multiple=!0,In.hidden=!0,In.addEventListener("change",()=>{let d=[...In.files??[]];In.value="",Kl(d)});let Ji=Mt(t.attach,()=>In.click());Ji.title=t.attachHelp(4),Ji.hidden=!r;let Bn=U("ul","attachments");Bn.setAttribute("aria-label",t.attachments),Bn.hidden=!0;let ro=U("div","row");ro.append(bn,Ji,In,U("span","grow"),gs,Ci),dn.append(Yi,ms,Ri,Zi,Bn,vn,ro),vn.addEventListener("paste",d=>{let v=[...d.clipboardData?.files??[]];!r||!v.some(T=>T.type.startsWith("image/"))||(d.preventDefault(),Kl(v))}),dn.addEventListener("dragover",d=>{r&&d.dataTransfer?.types?.includes("Files")&&d.preventDefault()}),dn.addEventListener("drop",d=>{let v=[...d.dataTransfer?.files??[]];!r||!v.length||(d.preventDefault(),Kl(v))}),qe.append(tt,he,dn);let Tt=U("button","divider");Tt.type="button",Tt.setAttribute("role","separator"),Tt.setAttribute("aria-orientation","vertical"),Tt.setAttribute("aria-label",t.resize),Tt.setAttribute("aria-valuemin","20"),Tt.setAttribute("aria-valuemax","75");let hi=U("section","work");hi.dataset.tab="preview";let sr=U("div","tabs"),rr=U("label","version"),ui=U("select");ui.setAttribute("aria-label",t.version),rr.append(U("span","muted",t.version),ui),ui.addEventListener("change",()=>{let d=Number(ui.value);a.versions.includes(d)&&(a.follow=d===Dt(),a.selected=d,Xl(),ru(d))});let _s=U("div","tablist");_s.setAttribute("role","tablist");let b={};for(let d of Cb){let v=Mt(t.tabs[d],()=>Nt(d));v.setAttribute("role","tab"),b[d]=v,_s.append(v)}sr.append(rr,_s);let D=U("div","notice outcome");D.hidden=!0,D.setAttribute("role","status");let J=U("div","panel preview"),z=U("div","toolbar"),X=(d,v)=>{let T=Mt(d,()=>m?.fit(v));return T.setAttribute("aria-label",t.viewLabel(d)),T};z.append(Mt(t.fit,()=>m?.fit()),X(t.top,so.top),X(t.front,so.front),X(t.iso,so.iso));let ye=U("div","stage"),Ce=U("div","viewport"),xe=U("div","placeholder",t.noVersion),Me=U("div","overlay");Me.hidden=!0,Me.setAttribute("role","status"),Ce.append(xe,Me);let Le=U("ul","bodies");Le.setAttribute("aria-label",t.bodies),ye.append(Ce,Le);let Ve=U("div","info");J.append(z,ye,Ve);let je=U("div","panel edit"),Pe=U("div","panel views"),Ze=U("div","panel checks"),Rt=U("div","panel code"),at=U("pre","source");at.tabIndex=0,at.setAttribute("aria-label",t.tabs.code),Rt.append(at);let ut=U("div","panel files");hi.append(sr,D,J,je,Pe,Ze,Rt,ut),Ue.append(qe,Tt,hi),ze.append(A,se,W,ge,Ue),O.append(B,ze);let Ut=Number(Dl.get("left")),Ie=Ut>=20&&Ut<=75?Ut:qh;Ie!==qh&&Ue.style.setProperty("--left",`${Ie}%`),Tt.setAttribute("aria-valuenow",String(Math.round(Ie)));let Qe=(d,v,T="error")=>{let N=(Array.isArray(v)?v:[v]).filter(Y=>typeof Y=="string"&&Y);d.hidden=!N.length,d.className=T==="info"?"notice info":"notice",d.textContent=N[0]??"";for(let Y of N.slice(1))d.append(U("p","line",Y))},ct=d=>/\(409\)/.test(String(d?.message??"")),kn=d=>{let v=Td(d);return v==="retry"?null:{notice:v==="gone"?null:t.errors[v]}},rt=async(d,v)=>{let T=await e.callBackend(d,v);if(i.aborted)throw new DOMException("closed","AbortError");return T},fn=(d,v)=>{i.aborted||Qe(d,ct(v)?t.errors.busy:t.errors.action)},Dt=()=>a.versions[a.versions.length-1]??0;function jn(){if(Te.replaceChildren(),se.replaceChildren(),a.container)return;let d=U("div","notice info banner");d.setAttribute("role","status");let v=U("pre");v.textContent=t.container.commands.join(`
`),d.append(U("strong","",t.container.title),U("p","",t.container.body),v,U("p","",t.container.after)),(a.design?se:Te).append(d)}function Ye(d,v=!1){!d&&S&&(d=t.errors.webgl,v=!0),Me.hidden=!d,Me.textContent=d??"",Me.classList.toggle("error",v)}function Nt(d){a.tab=d,hi.dataset.tab=d;for(let[v,T]of Object.entries(b))T.setAttribute("aria-selected",String(v===d));je.inert=d!=="edit",d==="preview"&&m?.resize(),d==="code"&&uu(),d==="edit"&&x?.show(a.narrow),Fl()}function Kt(d){a.phone=d,O.dataset.phone=d;for(let[v,T]of Object.entries(pe))T.setAttribute("aria-selected",String(v===d));hi.inert=d==="prompt",d==="preview"&&(me.hidden=!0,a.tab==="preview"&&m?.resize())}Nt("preview"),Kt("preview");function yt(){if(m)return m;if(S)return null;try{m=Gp(Ce,{label:t.viewport,onLost:()=>{S=!0,Ye(t.errors.webgl,!0),co()}})}catch{return S=!0,Ye(t.errors.webgl,!0),null}return m}let Pt=d=>{let v=Math.min(75,Math.max(20,d));Ue.style.setProperty("--left",`${v}%`),Tt.setAttribute("aria-valuenow",String(Math.round(v))),Dl.set("left",String(Math.round(v))),m?.resize()};Tt.addEventListener("pointerdown",d=>{d.preventDefault(),Tt.setPointerCapture(d.pointerId);let v=N=>{let Y=Ue.getBoundingClientRect();Y.width>0&&Pt((N.clientX-Y.left)/Y.width*100)},T=()=>{Tt.removeEventListener("pointermove",v),Tt.removeEventListener("pointerup",T),Tt.removeEventListener("pointercancel",T)};Tt.addEventListener("pointermove",v),Tt.addEventListener("pointerup",T),Tt.addEventListener("pointercancel",T)}),Tt.addEventListener("keydown",d=>{let v=Number(Tt.getAttribute("aria-valuenow"))||qh;if(d.key==="ArrowLeft")Pt(v-2);else if(d.key==="ArrowRight")Pt(v+2);else return;d.preventDefault()});let Ln=new ResizeObserver(()=>{let d=O.clientWidth>0&&O.clientWidth<=Tb;d!==a.narrow&&(a.narrow=d,O.classList.toggle("narrow",d),Kt(d?a.phone:"preview"),m?.resize())});Ln.observe(O);let or=()=>{let d;try{d=sn?.runContext()}catch{return{}}return d&&typeof d=="object"&&!Array.isArray(d)?{context:d}:{}};function qp(d){a.library.job&&d!=="library"&&(a.library.job.cancelled=!0),a.view=d,q.setAttribute("aria-pressed",String(d==="library")),te.setAttribute("aria-pressed",String(d==="trash")),K.textContent=d==="library"?t.library:t.designs,xs()}async function xs(){let d=jh(),v=a.view;a.library.loading=v==="library",Qe(Ne,null),Ge.hidden=v!=="library",De.replaceChildren(U("li","empty",t.loading));let T;try{T=v==="library"?await rt("library",{}):await rt("list_designs",{trash:v==="trash"})}catch(oe){if(d!==C)return;ao(),De.replaceChildren(),fn(Ne,oe),v==="library"&&Nl(d,[]);return}if(d!==C)return;if(v==="library"){Nl(d,T?.designs,T?.trash);return}a.container=T?.container!==!1,a.steps=bo(T),H.hidden||ve(!1),jn();let N=T?.designs,Y=v==="trash";if(De.replaceChildren(),!Array.isArray(N)||!N.length){De.append(U("li","empty",Y?t.emptyTrash:t.emptyList));return}for(let oe of N){if(!oe||!tn.test(oe.id??""))continue;let ae=U("li","card"),Se=U("span","name",oe.title||t.untitled),le=h(oe.deleted_at??oe.updated_at),Je=U("span","meta",le),xt=s&&tn.test(oe.thread_id??"")?U("span","thumb"):null;xt?.setAttribute("aria-hidden","true");let kt=[xt,Se,ie(oe),Je].filter(Boolean),rn=U("div","actions");if(Y)ae.append(...kt),rn.append(Mt(t.restore,()=>Ul("restore_design",oe)),Mt(t.purge,()=>{window.confirm(t.confirmPurge(oe.title||t.untitled))&&Ul("purge_design",oe)}));else{let pn=U("button","open");pn.type="button",pn.append(...kt),pn.addEventListener("click",()=>nu(oe.id)),ae.append(pn),rn.append(Mt(t.rename,()=>eu(oe,Se)),Mt(t.delete,()=>Ul("delete_design",oe)))}ae.append(rn),De.append(ae),xt&&Kh(d,xt,Je,le,oe)}}function Kh(d,v,T,N,Y){let oe=E.get(Y.id);oe&&oe.stamp===Y.updated_at?Qh(v,T,N,Y,oe.value):d.watch(v,async()=>{let ae;try{ae=await jp(Y,d.signal)}catch{return}d===C&&Qh(v,T,N,Y,ae)})}function Nl(d,v,T=[]){a.library.loading=!1,a.library.all=(Array.isArray(v)?v:[]).filter(le=>ci(le)&&tn.test(le.id??""));let N=At.value,Y=fd(a.library.all);At.replaceChildren(new Option(t.anyTold,""),...Object.entries(Y).filter(([,le])=>le.length).map(([le,Je])=>{let xt=U("optgroup");return xt.label=t.told[le],xt.append(...Je.map(kt=>new Option(kt,kt))),xt})),At.value=Object.values(Y).flat().includes(N)?N:"",a.library.designs=a.library.all.filter(le=>Co(le,At.value)),a.library.trash=(Array.isArray(T)?T:[]).filter(le=>ci(le)&&tn.test(le.id??""));let oe=new Set(a.library.designs.filter(ti).map(le=>le.id));a.library.selected=new Set([...a.library.selected].filter(le=>oe.has(le)));let ae=Bt.value,Se=dd(a.library.all);Bt.replaceChildren(new Option(t.anyModel,""),...Se.map(le=>new Option(le,le))),Bt.value=Se.includes(ae)?ae:"",be.clear(),Et.clear(),De.replaceChildren(),a.library.designs.length||De.append(U("li","empty",t.emptyLibrary));for(let le of a.library.designs){let Je=ti(le),xt=U("li",Je?"card":"card off"),kt=U("label","open"),rn=U("input");rn.type="checkbox",rn.disabled=!Je,rn.checked=a.library.selected.has(le.id),rn.addEventListener("change",()=>{rn.checked?a.library.selected.add(le.id):a.library.selected.delete(le.id),di()}),be.set(le.id,rn);let pn=s&&tn.test(le.thread_id??"")?U("span","thumb"):null;pn?.setAttribute("aria-hidden","true");let Qi=U("span","pick");Qi.append(rn,U("span","name",le.title||t.untitled)),kt.append(...[pn,Qi].filter(Boolean));let mo=h(le.last_at??le.updated_at),ur=U("span","meta",mo),Sn=Zt=>(Array.isArray(Zt)?Zt:[]).filter(Pi=>typeof Pi=="string").join(", "),Mn=U("span",Je?"meta stats":"meta stats muted",Je?t.logStats(le.runs,g(le.bytes)||"0 B",Sn(le.provider_models),Sn(le.variants),Sn(le.families)):le.detailed===!0?t.logOnNoRuns:t.noLog);xt.append(kt,ie(le),ur,Mn),le.full===!0&&xt.append(U("span","meta stats error",t.logFull)),De.append(xt),pn&&Kh(d,pn,ur,mo,le)}if(a.library.trash.length){let le=U("li","section");le.append(U("h2","",t.trashLogs),U("p","muted",t.trashLogsNote)),De.append(le)}for(let le of a.library.trash){let Je=U("li","card off trashed"),xt=Mt(t.clearLog,()=>Yp(le));Et.add(xt);let kt=U("div","actions");kt.append(xt),Je.append(U("span","name",le.title||t.untitled),U("span","meta stats",t.logStats(le.runs,g(le.bytes)||"0 B")),kt),De.append(Je)}di()}async function Yp(d){if(a.library.job||!window.confirm(t.confirmClear(1,d.title||t.untitled)))return;let v={cancelled:!1,clearing:!0};a.library.job=v,di(),zn(t.clearing);let T=!1;try{await rt("clear_trace",{design_id:d.id})}catch{T=!0}finally{a.library.job===v&&(a.library.job=null)}i.aborted||(zn(T?t.errors.clear:t.cleared(1),T),a.view==="library"?xs():di())}function di(){let d=yc(a.library.designs,a.library.selected),v=!!a.library.job;gt.input.checked=d.all,gt.input.indeterminate=d.some,gt.input.disabled=v||!d.exportable,Be.textContent=t.selection(d.count,g(d.bytes));for(let[T,N]of be){N.checked=a.library.selected.has(T);let Y=a.library.designs.find(oe=>oe.id===T);N.disabled=v||!ti(Y)}nn.disabled=v||!d.count,k.disabled=v||!d.count;for(let T of Et)T.disabled=v;Jt.hidden=!v||a.library.job.clearing===!0;for(let T of[ot,Bt,At,Ke.input,It.input,wt.input,Wt.input])T.disabled=v}let zn=(d,v=!1)=>{Yt.textContent=d??"",Yt.classList.toggle("error",v)},oo=new Set;function Zp(d,v){let T=URL.createObjectURL(d);oo.add(T);let N=U("a");N.href=T,N.download=v,N.hidden=!0,O.append(N),N.click(),N.remove(),_(()=>{URL.revokeObjectURL(T),oo.delete(T)},Fb)}async function Jp(){if(a.library.job)return;let d=a.library.designs.filter(Se=>a.library.selected.has(Se.id)&&ti(Se));if(!d.length)return;let v=Object.hasOwn(As,ot.value)?ot.value:"markdown",T=Ke.input.checked,N=It.input.checked,Y={model:Bt.value,told:At.value,finished:Wt.input.checked,versions:wt.input.checked},oe={cancelled:!1};a.library.job=oe;let ae=()=>oe.cancelled||i.aborted;di(),zn(t.listingRuns);try{let Se=await Po(d,Zh,async Sn=>{let Mn=await rt("trace_runs",{design_id:Sn.id});return(Array.isArray(Mn?.runs)?Mn.runs:[]).filter(Zt=>ci(Zt)&&tn.test(Zt.run_id??"")&&Co(Zt,Y.told)&&(!Y.model||vc(Zt.provider_models,Y.model)))},ae);if(ae())return;let le=d.flatMap((Sn,Mn)=>Se[Mn].map((Zt,Pi)=>({design:Sn,run:Zt,index:Pi+1}))),Je=0,xt={capped:0,unanswered:0};zn(t.exporting(0,le.length));let kt=await Po(le,Zh,async({design:Sn,run:Mn,index:Zt})=>{let Pi;try{Pi=await rt("export_run",{design_id:Sn.id,run_id:Mn.run_id,redact:N})}catch(vu){if(!/\(404\)/.test(String(vu?.message??"")))throw vu}Je+=1,ae()||zn(t.exporting(Je,le.length));let es=Pi?.record;if(!ci(es)||es.schema!==Eo)return null;let yu=Ro(es);if(!gd(yu,Y))return null;let ic=v==="markdown"?[ud(es,{reasoning:T,index:Zt})]:(v==="openai"?rd(es,{reasoning:T}):od(es,{reasoning:T})).map(_d);return ic.length||(xt[md(es)]+=1),ic.length?{summary:yu,parts:ic}:null},ae);if(ae())return;let rn=[],pn=[],Qi=0;for(let Sn of d){let Mn=kt.filter((Zt,Pi)=>Zt&&le[Pi].design===Sn);if(Mn.length){rn.push(Sn),Qi+=Mn.length,v==="markdown"&&pn.push(hd(Sn,Mn.map(Zt=>Zt.summary)));for(let Zt of Mn)pn.push(...Zt.parts)}}if(!Qi){zn(xt.capped||xt.unanswered?t.exportUnstored(xt.capped,xt.unanswered):t.exportEmpty);return}let mo=v==="markdown"?[cd({designs:rn.length,runs:Qi,exportedAt:new Date().toISOString()}),...pn]:pn,ur=td(v,rn,new Date);Zp(new Blob(mo,{type:As[v].type}),ur),zn(t.exported(ur,Qi,xt.capped,xt.unanswered))}catch{i.aborted||zn(t.errors.export,!0)}finally{oe.cancelled&&!i.aborted&&zn(t.exportCancelled),a.library.job===oe&&(a.library.job=null),i.aborted||di()}}async function Kp(){if(a.library.job)return;let d=a.library.designs.filter(Y=>a.library.selected.has(Y.id)&&ti(Y));if(!d.length)return;let v=d.length===1?d[0].title||t.untitled:null;if(!window.confirm(t.confirmClear(d.length,v)))return;let T={cancelled:!1,clearing:!0};a.library.job=T,di(),zn(t.clearing);let N=!1;try{await Po(d,Zh,Y=>rt("clear_trace",{design_id:Y.id}),()=>i.aborted)}catch{N=!0}finally{a.library.job===T&&(a.library.job=null)}i.aborted||(zn(N?t.errors.clear:t.cleared(d.length),N),a.view==="library"?xs():di())}function ao(){C&&(C.controller.abort(),C.observer?.disconnect(),C=null)}function jh(){ao();let d=new AbortController,v=[],T=new WeakMap,N=0,Y={controller:d,signal:AbortSignal.any([i,d.signal]),observer:null},oe=()=>{for(;C===Y&&N<Pb&&v.length;){let Se=v.shift();N+=1,Se().finally(()=>{N-=1,oe()})}},ae=Se=>{let le=T.get(Se);le&&(T.delete(Se),v.push(le),oe())};return typeof IntersectionObserver=="function"&&(Y.observer=new IntersectionObserver(Se=>{for(let le of Se)le.isIntersecting&&(Y.observer.unobserve(le.target),ae(le.target))},{root:De,rootMargin:Ib})),Y.watch=(Se,le)=>{T.set(Se,le),Y.observer?Y.observer.observe(Se):ae(Se)},C=Y,Y}async function jp(d,v){let T=await Iu(async N=>{try{return await s.list(d.thread_id,N,{signal:v})}catch(Y){if(Y?.status===404)return null;throw Y}});return v.aborted||E.set(d.id,{stamp:d.updated_at,value:T}),T}function Qh(d,v,T,N,Y){if(!Y){d.classList.add("none"),d.textContent=t.noRender;return}let oe;try{oe=s.url(N.thread_id,Y.entry.path)}catch{return}let ae=U("img");ae.alt="",ae.decoding="async",ae.addEventListener("error",()=>ae.remove(),{once:!0}),ae.src=cc(oe,Y.entry),d.replaceChildren(ae);let Se=t.versionLabel(Y.n,!1);v.textContent=T?`${Se} \xB7 ${T}`:Se}async function Ul(d,v){try{await rt(d,{design_id:v.id})}catch(T){fn(Ne,T);return}xs()}function eu(d,v){if(!d||v.querySelector("input"))return;let T=v.textContent,N=U("input");N.type="text",N.value=d.title||"",N.maxLength=200,N.setAttribute("aria-label",t.renamePrompt),v.replaceChildren(N),N.focus(),N.select();let Y=!1,oe=async ae=>{if(Y)return;Y=!0;let Se=N.value.trim();if(v.textContent=ae&&Se?Se:T,!(!ae||!Se||Se===d.title))try{let{design:le}=await rt("rename_design",{design_id:d.id,title:Se});d.title=le?.title??Se,v.textContent=d.title}catch(le){v.textContent=T,fn(a.design?W:Ne,le)}};N.addEventListener("keydown",ae=>{ae.key==="Enter"?oe(!0):ae.key==="Escape"&&oe(!1)}),N.addEventListener("blur",()=>oe(!0))}async function Qp(d){let v=So(ee.value,a.steps);if(v===null){ve(!1),ee.focus();return}let T=[F,...re,ee];for(let N of T)N.disabled=!0;try{let{design:N}=await rt("create_design",{...Fn?{choice:Fn}:{},language:d,...v===a.steps.default?{}:{steps:v}});j(!1),N?.id&&await nu(N.id)}catch(N){fn(Ne,N)}finally{for(let N of T)N.disabled=!1}}function em(d,v){tu();try{sn=e.composerControls?.mount(bn,{storageKey:Vu(d.id),initial:Gu(v),onChange:T=>{a.design===d&&(Fn=vo(T)??Fn,lo())}})??null}catch{sn=null}bn.hidden=!sn}function tu(){if(sn){let d=null;try{d=sn.runContext()}catch{d=null}Fn=vo(d)??Fn;try{sn.dispose()}catch{}}sn=null,bn.hidden=!0}async function tm(){let d=a.design;if(d){fe.disabled=!0;try{let v=await rt("set_detailed",{design_id:d.id,on:!a.detailed});a.design===d&&(a.detailed=v?.detailed===!0)}catch(v){a.design===d&&fn(W,v)}finally{a.design===d&&(fe.disabled=!1,lo())}}}function lo(){fe.setAttribute("aria-pressed",String(a.detailed));let d=null;try{d=sn?.runContext()??null}catch{d=null}let v=a.detailed&&Hu(d);Ri.hidden=!v,Ri.textContent=v?t.flashHint:"";let T=a.detailed&&a.logFull;Zi.hidden=!T,Zi.textContent=T?t.logFullHint:""}let Ol=new Map;async function nu(d){Qe(Ne,null);let v;try{v=await rt("get_design",{design_id:d})}catch(N){fn(Ne,N);return}if(!tn.test(v?.design?.id??"")){Qe(Ne,t.errors.action);return}ao(),B.hidden=!0,ze.hidden=!1,Qe(W,null),f?.abort(),f=new AbortController,a.design=v.design,a.steps=bo(v),jl(),Ql(),em(a.design,v.choice),a.detailed=v.detailed===!0,a.logFull=v.log_full===!0,fe.disabled=!1,a.folder=oc(v.folder),a.container=v.container!==!1,a.versions=[],a.selected=null,a.follow=!0,a.loaded=null,a.hidden=new Set,a.note=null,a.lastRun=Pm(v.last_run),a.resuming=tn.test(a.design.run_id??""),tc(),a.history=Ol.get(a.design.id)??Mo(),a.finished=null,a.loadingOlder=!1,a.stick=!0,tt.hidden=!0,fu(),M.clear(),I.clear(),G.textContent=a.design.title||t.untitled;let T=ir(a.design);ue.className=`lang ${T}`,ue.textContent=t.languages[T],ue.title=t.languageOf(t.languages[T]),L?.setThread(tn.test(a.design.thread_id??"")?a.design.thread_id:null),m?.reset(),im(a.design),Ye(null),jn(),Wl(),Xl(),$l(),ji(),lo(),fi(),lr(),Hl().catch(()=>{}),Am()}function nm(){gu(),w(uo),tu(),f?.abort(),f=null,p+=1,a.design&&(E.delete(a.design.id),Jh(Ol,a.design.id,a.history)),a.design=null,x=null,jl(),a.lastRun=null,a.resuming=!1,tc(),a.history=Mo(),a.finished=null,fu(),a.loaded=null,L?.setThread(null),M.clear(),I.clear(),ze.hidden=!0,B.hidden=!1,m?.dispose(),m=null,S=!1,Ye(null),xs()}function im(d){x=null;let v=ir(d)==="solidcraft"&&s&&r;b.edit.hidden=!v,hi.classList.toggle("editing",!!v),a.tab==="edit"&&Nt("preview"),v&&(x=zu(je,{text:t,signal:ys(),read:sm,onSave:()=>(a.narrow&&Kt("prompt"),rm()),onChange:Fl,full:Dl.get("editor-size")!=="split",onFull:T=>Dl.set("editor-size",T?"full":"split")})),Fl()}async function sm(d){let v=a.loaded?.n===d?a.loaded.top.get(dr):null;if(!v)throw new Error(t.noCode(dr));let T=await s.read(a.design.thread_id,v.path,{signal:ys(),maxBytes:33554432});return new TextDecoder().decode(T)}function Fl(){let d=x?.state;ms.hidden=!d?.edited,ms.textContent=d?.edited?d.behind?t.editor.staysBehind(d.from):t.editor.goesAlong:"";let v=a.tab==="edit"&&!!d?.full;for(let T of[A,se,W,ge,qe,Tt,sr,D])T.inert=v}async function iu(d,v){if(!x?.state.ready)return null;a.uploading=!0,ji();try{let T=await x.take(v);if(!T)return null;let[N]=await r.put(d.thread_id,[new File([T.text],ku(T.from),{type:"application/json"})]),{filename:Y,size:oe}=N??{};if(typeof Y!="string"||!Number.isInteger(oe))throw new Error("upload");let ae=T.from===null?{}:{version:T.from};return{taken:T,edited:{filename:Y,size:oe,...ae}}}finally{a.uploading=!1,ji()}}async function rm(){let d=a.design;if(a.run||a.uploading||!d)return;a.note=null;let v=Dt(),T;try{T=await iu(d,{behind:!0})}catch{a.design===d&&Qe(W,t.errors.edits);return}if(!T||a.design!==d)return;let N=t.editor.saveMessage;await mu({design_id:d.id,text:N,edited:T.edited,...or()},N)&&x?.keep(T.taken,v)}let ys=()=>AbortSignal.any([i,f.signal]);async function Ki(d){try{return await s.list(a.design.thread_id,d,{signal:ys()})}catch(v){if(v?.status===404)return null;throw v}}function Bl(d,v){try{return s.url(a.design.thread_id,d.path,v)}catch{return null}}function kl(d){if(!d)return Promise.resolve(void 0);if(typeof d.size=="number"&&d.size>1048576)return Promise.resolve(null);let v=yo(d),T=I.get(v);if(T)return T;let N=s.read(a.design.thread_id,d.path,{signal:ys(),maxBytes:1048576}).then(Au).catch(()=>(I.delete(v),null));return Jh(I,v,N)}function om(d){let v=yo(d),T=M.get(v);if(T)return T;let N=ys(),Y=s.read(a.design.thread_id,d.path,{signal:N}).then(oe=>Mu(oe,"stl",N));return Y.catch(()=>M.delete(v)),Jh(M,v,Y)}let zl=null,Vl=0,ar=null,Gl=!1,su=(d=Eb)=>{w(Vl),Vl=_(()=>Hl().catch(()=>{}),d)};function Hl(){return ar?(Gl=!0,ar):(ar=(async()=>{do Gl=!1,await am();while(Gl&&a.design&&!i.aborted)})().finally(()=>{ar=null}),ar)}async function am(){let d=a.design;if(!d||!tn.test(d.thread_id??""))return;if(L?.refresh(),!s){Qe(W,t.errors.noFiles,"info");return}let v;try{v=await Ki(a.folder)}catch{a.design===d&&!i.aborted&&Qe(W,t.errors.list);return}if(a.design!==d)return;let T=Dt();a.versions=xo(v??[]),Dt()>T&&a.narrow&&a.phone!=="preview"&&(me.hidden=!1);let N=a.run??zl;N&&!N.jumped&&Dt()>N.newestBefore&&(N.jumped=!0,a.follow=!0);let Y=Pd(a.versions,{selected:a.selected,follow:a.follow});Wl(Y),Xl(),co(),await ru(Y)}async function ru(d){let v=++p,T=a.design;if(a.selected=d,Wl(d),a.outcome&&po(),d===null){a.loaded=null,m?.keep([]),$l();return}let N=`${a.folder}/v${d}`;a.loaded?.n!==d&&Ye(t.loadingVersion(d));let Y,oe=[],ae=[];try{Y=await Ki(N)??[],ac(Y,"views")&&(oe=await Ki(`${N}/views`)??[]),ac(Y,"print")&&(ae=await Ki(`${N}/print`)??[])}catch{v===p&&!i.aborted&&(Ye(null),Qe(W,t.errors.list));return}if(v!==p||a.design!==T)return;let Se=ts(Y),le=ts(ae),[Je,xt,kt]=await Promise.all([kl(Se.get("report.json")),kl(Se.get("check.json")),kl(le.get("print.json")??Se.get("print.json"))]);v!==p||a.design!==T||(a.loaded={n:d,base:N,top:Se,viewFiles:ts(oe),printFiles:le,report:Je,check:xt,print:kt,bodies:Eu(Je,Se),failed:new Set},$l(),await lm(v))}async function lm(d){let v=a.loaded,T=v.bodies.filter(N=>N.file);m?.keep(T.map(N=>N.name));for(let N of T){let Y;try{Y=await om(v.top.get(N.file))}catch{if(d!==p||i.aborted)return;v.failed.add(N.name),m?.keep(T.filter(ae=>!v.failed.has(ae.name)).map(ae=>ae.name)),lu();continue}if(d!==p)return;let oe=yt();if(oe)try{oe.setBody(N.name,Y,{color:N.color,visible:!a.hidden.has(N.name)})}catch{S=!0}}d===p&&(Ye(null),co())}function Wl(d=a.selected){let v=Dt();ui.replaceChildren(...[...a.versions].reverse().map(T=>new Option(t.versionLabel(T,T===v),String(T)))),ui.value=d===null?"":String(d),ui.disabled=a.versions.length<2,rr.hidden=!a.versions.length}function Xl(){let d=a.selected!==null&&a.selected<Dt()&&!a.follow;Yi.hidden=!d,Yi.textContent=d?t.viewingOlder(a.selected):""}function co(){xe.hidden=a.versions.length>0||S}function ou(d){return Cd(!!a.run||a.resuming)==="rendering"?t.rendering(d):t.renderStopped(d)}function au(){!a.loaded||a.loaded.report!==void 0||(cu(),hu())}function $l(){lu(),cu(),cm(),hu(),hm(),a.tab==="code"&&uu(),x?.version(a.loaded?.n??null),co(),a.loaded||Ye(null)}function lu(){Le.replaceChildren();let d=a.loaded;if(Le.hidden=!d?.bodies.length,!!d)for(let v of d.bodies){let T=U("li","body"),N=U("label"),Y=U("input");Y.type="checkbox",Y.checked=!a.hidden.has(v.name),Y.disabled=!v.file,Y.setAttribute("aria-label",t.showBody(v.name)),Y.addEventListener("change",()=>{Y.checked?a.hidden.delete(v.name):a.hidden.add(v.name),m?.setVisible(v.name,Y.checked)});let oe=U("span","swatch");oe.style.background=v.color,N.append(Y,oe,U("span","name",v.name)),T.append(N);let ae=[];v.size&&ae.push(t.size(...v.size.map(c))),v.volume!==null&&ae.push(t.volume(c(v.volume))),v.mass!==null&&ae.push(t.mass(c(v.mass))),ae.length&&T.append(U("span","meta",ae.join(" \xB7 "))),v.watertight===!1&&!v.error&&T.append(U("span","meta error",t.open)),v.error?T.append(U("span","meta error",t.bodyFailed(v.error))):v.file?d.failed.has(v.name)&&T.append(U("span","meta error",t.bodyUnreadable)):T.append(U("span","meta error",t.noStl)),Le.append(T)}}function cu(){Ve.replaceChildren();let d=a.loaded;if(!d)return;let v=lc(d.report);Ve.append(U("span","",t.summary(d.n,d.bodies.length,v?.seconds??null))),d.report===void 0&&Ve.append(U("span","muted",ou(d.n)))}function cm(){Pe.replaceChildren();let d=a.loaded,v=d?Pu(d.viewFiles):[];if(!v.length){Pe.append(U("p","muted pad",t.noViews));return}let T=U("div","gallery");for(let N of v){let Y=d.viewFiles.get(N),oe=Bl(Y);if(!oe)continue;let ae=cc(oe,Y),Se=U("figure"),le=U("a");le.href=ae,le.target="_blank",le.rel="noopener noreferrer";let Je=U("img");Je.src=ae,Je.alt=t.viewAlt(N),Je.loading="lazy",Je.decoding="async",le.append(Je),Se.append(le,U("figcaption","",N)),T.append(Se)}Pe.append(T.childElementCount?T:U("p","muted pad",t.noViews))}function ql(d){let v=U("section","check");return v.append(U("h3","",d)),Ze.append(v),v}let ho=d=>{let v=U("ul");for(let T of d)v.append(U("li","",T));return v};function hu(){Ze.replaceChildren();let d=a.loaded;if(!d){Ze.append(U("p","muted pad",t.noChecks));return}let v=t.checks,T=ql(v.render),N=lc(d.report);d.report===void 0?T.append(U("p","muted",ou(d.n))):N?(N.seconds!==null&&T.append(U("p","",v.seconds(c(N.seconds)))),d.bodies.length>1&&T.append(N.clashes.length?U("p","error",v.asModelled):U("p","",v.noOverlap)),N.clashes.length&&T.append(ho(N.clashes.map(le=>v.clash(le.pair,c(le.volume),le.where)))),N.warnings.length&&(T.append(U("p","",v.warnings(t.languages[ir(a.design)]))),T.append(ho(N.warnings))),N.echo&&T.append(U("p","muted",v.echo(N.echo)))):T.append(U("p","error",v.unreadable("report.json")));let Y=ql(v.collisions),oe=Ru(d.check);d.check===void 0?Y.append(U("p","muted",v.notRun("check"))):oe?(Y.append(U("p",oe.clashes?"error":"",v.states(c(oe.states),c(oe.clashes),oe.clearance))),oe.findings.length&&Y.append(ho(oe.findings.map(le=>v.stateClash(le.pose,le.state,le.pair,c(le.volume))))),oe.more&&Y.append(U("p","muted",v.more(oe.more)))):Y.append(U("p","error",v.unreadable("check.json")));let ae=ql(v.print),Se=Cu(d.print);if(d.print===void 0)ae.append(U("p","muted",v.notRun("print")));else if(!Se)ae.append(U("p","error",v.unreadable("print.json")));else{Se.layout&&Se.bed&&ae.append(U("p","",v.layout(u(Se.layout),u(Se.bed)))),Se.problems.length?(ae.append(U("p","error",v.problems)),ae.append(ho(Se.problems)),Se.more&&ae.append(U("p","muted",v.more(Se.more)))):ae.append(U("p","",v.noProblems));let le=Se.slicer;ae.append(U("p",le.error?"error":"",`${v.slicer}: ${le.error??le.skipped??v.sliced(le.filament,le.time,le.settings)}`))}}let vs=null;async function uu(){let d=a.loaded,v=Bb(a.design),T=d?.top.get(v);if(!T){vs=null,at.textContent=d?t.noCode(v):"";return}if(typeof T.size=="number"&&T.size>524288){vs=null,at.textContent=t.codeTooLarge(v);return}let N=yo(T);if(vs===N)return;vs=N,at.textContent=t.loading;let Y;try{let oe=await s.read(a.design.thread_id,T.path,{signal:ys(),maxBytes:524288});Y=new TextDecoder().decode(oe)}catch{Y=null}vs===N&&(Y===null&&(vs=null),at.textContent=Y??t.codeTooLarge(v))}function hm(){ut.replaceChildren();let d=a.loaded,v=d?[["",d.top],["views/",d.viewFiles],["print/",d.printFiles]].filter(([,N])=>N.size):[];if(!v.length){ut.append(U("p","muted pad",t.noFiles));return}let T=U("ul","file-list");for(let[N,Y]of v)for(let oe of[...Y.keys()].sort()){let ae=Y.get(oe),Se=Bl(ae,{download:!0});if(!Se)continue;let le=U("li"),Je=U("a","",`${N}${oe}`);Je.href=Se,Je.download=oe,Je.setAttribute("aria-label",t.download(`${N}${oe}`)),le.append(Je,U("span","muted",g(ae.size))),T.append(le)}ut.append(T.childElementCount?T:U("p","muted pad",t.noFiles))}let Yl=new Map,uo=0;async function Zl(d,v){let T={design_id:d.id,limit:Lb};return v!==null&&(T.before_seq=v),Xu(await rt("messages",T))}async function lr({older:d=!1,quiet:v=!1}={}){let T=a.design;if(!T||d&&(a.loadingOlder||!a.history.hasMore))return!1;let N=`${T.id}:${d?"older":"newest"}`,Y=(Yl.get(N)??0)+1;Yl.set(N,Y);let oe=()=>a.design===T&&Yl.get(N)===Y;d&&(a.loadingOlder=!0,fi());try{let ae=[];if(d)ae.push(await Zl(T,a.history.before));else{let Se=a.history.source==="feed"?dc(a.history.rows):null,le=await Zl(T,null);ae.push(le);let Je=le.messages.length;for(;oe()&&ae.length<Db&&qu(le,Se,Je);)le=await Zl(T,le.next_before_seq),ae.push(le),Je+=le.messages.length}return oe()?(um(ae,d),tt.hidden=!0,!0):!1}catch{return!oe()||i.aborted||v||(Ct.dataset.older=String(d),tt.hidden=!1),!1}finally{d&&a.design===T&&(a.loadingOlder=!1,fi())}}function um(d,v){let T=a.history.source==="feed",N=a.history.rows;for(let Se of d)N=$u(N,Se.messages).rows;let Y=d[d.length-1],oe=dc(N)!==null,ae={...a.history,rows:N,source:oe?"feed":"checkpoint"};v||oe&&!T?(ae.hasMore=Y.source==="feed"&&Y.has_more,ae.before=ae.hasMore?Y.next_before_seq:null):oe||(ae.hasMore=!1,ae.before=null),a.history=ae,pm(),fi()}function dm(){w(uo),uo=_(()=>lr({quiet:!0}),Nb)}let fm=d=>fc(d,Mc(d.state),Lo(d.state),a.history.rows);function pm(){let d=a.finished;d&&(Yu(d,[...d.state.messages.keys()],Mc(d.state),Lo(d.state),a.history.rows)||(a.finished=null))}let cr=0;function mm(){cr||(cr=requestAnimationFrame(()=>{cr=0,fi()}))}let du=(d,v)=>v?`${d}: ${v}`:String(d);function Jl(d,v,T=[],{model:N="",cut:Y=!1}={}){let oe=U("div",`msg ${d}`),ae=d==="user"?t.you:t.assistant;oe.append(U("div","who",N?`${ae} \xB7 ${N}`:ae)),v&&oe.append(U("div","text",v)),Y&&oe.append(U("div","muted cut",t.shortened));for(let Se of T)oe.append(U("span","chip",Se));return oe}function gm(d){if(Wu(d)){let T=String(d.text??"");if(!T.trim())return null;let N=U("div","msg assistant question");return N.append(U("div","who",t.asks)),N.append(U("div","text",T)),d.truncated===!0&&N.append(U("div","muted cut",t.shortened)),N}if(d.role==="tool"){let T=String(d.text??"");if(!T.trim())return null;let N=U("details","msg tool");return N.append(U("summary","",t.toolResult(String(d.tool_name??""))),U("pre","",T)),N}let v=(Array.isArray(d.tool_calls)?d.tool_calls:[]).map(T=>du(String(T?.name??""),String(T?.summary??"")));if(d.role==="user"&&Array.isArray(d.files))for(let T of d.files)typeof T=="string"&&T&&v.push(t.attached(T));return!d.text&&!v.length?null:Jl(d.role,String(d.text??""),v,{model:d.role==="assistant"&&typeof d.model=="string"?d.model:"",cut:d.truncated===!0})}let bs=new Map,hr=[];function fu(){He.replaceChildren(),bs.clear(),hr=[]}function _m(){let d=a.history.rows,v=d.map(fr);if(v.length===hr.length&&v.every((Y,oe)=>Y===hr[oe]))return;let T=new Set(v);for(let Y of hr)T.has(Y)||(bs.get(Y)?.remove(),bs.delete(Y));let N=null;for(let Y=d.length-1;Y>=0;Y--){let oe=v[Y];if(bs.has(oe)){N=bs.get(oe)??N;continue}let ae=gm(d[Y]);bs.set(oe,ae),ae&&(He.insertBefore(ae,N),N=ae)}hr=v}function xm(){for(let d of He.children)if(d.offsetTop+d.offsetHeight>he.scrollTop)return d;return null}function ym(){let d=[],v=a.run??a.finished;if(v){let T=fm(v);T.prompt&&d.push(Jl("user",T.prompt));for(let N of T.assistant)d.push(Jl("assistant",N.text));for(let N of T.calls)d.push(U("span",N.done?"chip done":"chip",du(N.name,N.summary)));a.run&&d.push(U("div","working",t.working))}a.note&&d.push(U("div","working note",a.note)),!He.childElementCount&&!d.length&&d.push(U("p","muted",[t.noMessages(t.languages[ir(a.design)]),x?t.editor.orDraw:""].join(" "))),Ae.replaceChildren(...d)}function fi(){let d=a.stick||he.scrollHeight-he.scrollTop-he.clientHeight<40;a.stick=!1;let v=d?null:xm(),T=v?.offsetTop??0;Oe.hidden=!a.history.hasMore,Oe.disabled=a.loadingOlder,Oe.textContent=a.loadingOlder?t.loadingEarlier:t.showEarlier,he.setAttribute("aria-busy",String(!!a.run||a.loadingOlder)),_m(),ym(),d?he.scrollTop=he.scrollHeight:v?.isConnected&&(he.scrollTop+=v.offsetTop-T)}dn.addEventListener("submit",d=>{d.preventDefault(),pu()}),vn.addEventListener("keydown",d=>{d.key==="Enter"&&!d.shiftKey&&!d.isComposing&&(d.preventDefault(),pu())});async function pu(){let d=vn.value.trim(),v=a.attachments;if(!d&&!v.length||a.run||a.uploading||!a.design)return;let T=d||t.attachedOnly,N=a.design;a.note=null;let Y=await Sm(N,v);if(!Y||a.design!==N)return;let oe=a.selected!==null?{viewing:a.selected,newest:Dt()}:{},ae=or(),Se=Y.map(kt=>kt.filename),le=Dt(),Je;try{Je=await iu(N)}catch{a.design===N&&Qe(W,t.errors.edits);return}if(a.design!==N)return;await mu({design_id:N.id,text:T,...oe,...ae,...Y.length?{files:Y}:{},...Je?{edited:Je.edited}:{}},Se.length?`${T}

${Se.map(kt=>t.attached(kt)).join("  ")}`:T)&&(Je&&x?.keep(Je.taken,le),vn.value="",jl(),Fn=vo(ae.context)??Fn)}let vm={decode:d=>createImageBitmap(d,{imageOrientation:"from-image"}),async encode(d,v,T){let N=typeof OffscreenCanvas=="function"?new OffscreenCanvas(v,T):Object.assign(document.createElement("canvas"),{width:v,height:T}),Y=N.getContext("2d");return Y.fillStyle="#fff",Y.fillRect(0,0,v,T),Y.drawImage(d,0,0,v,T),N.convertToBlob?N.convertToBlob({type:"image/jpeg",quality:.85}):new Promise((oe,ae)=>N.toBlob(Se=>Se?oe(Se):ae(new Error("encode")),"image/jpeg",.85))}};async function Kl(d){if(!r||!a.design)return;let v=a.design,{files:T,refused:N}=Nu(a.attachments.map(Y=>Y.source),d);Qe(W,N?t.errors.attachRefused(4):null);for(let Y of T){let oe;try{oe=await Uu(Y,vm)}catch{a.design===v&&Qe(W,t.errors.unreadable(Y.name));continue}if(i.aborted||a.design!==v)return;if(a.attachments.length>=4)break;a.attachments.push({source:Y,file:oe,url:URL.createObjectURL(oe),stored:null})}fo()}function bm(d){URL.revokeObjectURL(d.url),a.attachments=a.attachments.filter(v=>v!==d),fo(),vn.focus()}function jl(){for(let d of a.attachments)URL.revokeObjectURL(d.url);a.attachments=[],fo()}function fo(){Bn.replaceChildren(...a.attachments.map(d=>{let v=U("li","attachment"),T=U("img");T.src=d.url,T.alt="";let N=Mt("\xD7",()=>bm(d),"icon");return N.setAttribute("aria-label",t.removeAttachment(d.file.name)),N.disabled=a.uploading||!!a.run,v.append(T,U("span","name",d.file.name),U("span","muted",g(d.file.size)),N),v})),Bn.hidden=!a.attachments.length,Ji.disabled=a.uploading||!!a.run||a.attachments.length>=4}async function Sm(d,v){let T=v.filter(N=>!N.stored);if(T.length){if(!r||!tn.test(d.thread_id??""))return Qe(W,t.errors.attach),null;a.uploading=!0,ji();try{let N=await r.put(d.thread_id,T.map(Y=>Y.file));if(!Array.isArray(N)||N.length!==T.length)throw new Error("upload");T.forEach((Y,oe)=>{let{filename:ae,size:Se}=N[oe]??{};if(typeof ae!="string"||!Number.isInteger(Se))throw new Error("upload");Y.stored={filename:ae,size:Se}})}catch{return!i.aborted&&a.design===d&&Qe(W,t.errors.attach),null}finally{a.uploading=!1,ji()}}return v.map(N=>N.stored)}function Ql(){let d=a.steps,v=Number.isInteger(a.design?.steps)?a.design.steps:d.default;de.min=String(d.min),de.max=String(d.max),de.value=String(v),de.removeAttribute("aria-invalid"),Q.title=t.stepsHelp(uc(v))}async function Mm(){let d=a.design;if(!d)return;let v=So(de.value,a.steps);if(v===null){de.setAttribute("aria-invalid","true"),Qe(W,t.stepsInvalid(a.steps.min,a.steps.max));return}let T=Number.isInteger(d.steps)?d.steps:a.steps.default;if(v===T){Ql();return}de.disabled=!0;try{let N=await rt("set_steps",{design_id:d.id,steps:v===a.steps.default?null:v});if(a.design!==d)return;N?.design&&(a.design={...d,steps:N.design.steps}),Qe(W,null)}catch(N){a.design===d&&fn(W,N)}finally{de.disabled=!1,a.design===d&&Ql()}}function ji(){let d=!!a.run;Ci.disabled=d||a.uploading||!a.design,gs.hidden=!d,vn.disabled=d||a.uploading,ne.textContent=a.uploading?t.uploading:d?t.working:"",x?.setRunning(d||a.uploading),fo(),au()}async function mu(d,v){if(a.run)return!1;Qe(W,null);let T;try{T=await rt("prompt",d)}catch(N){return fn(W,N),!1}return!tn.test(T?.run_id??"")||!tn.test(T?.thread_id??"")?(Qe(W,t.errors.action),!1):(a.stick=!0,_u(T.run_id,T.thread_id,"prompt",v),!0)}function gu(){a.run&&(a.run.controller.abort(),a.run=null)}async function wm(){let d=a.run;if(d){d.stopped=!0;try{await rt("cancel",{design_id:a.design.id,run_id:d.id})}catch(v){fn(W,v)}}}async function Am(){let d=a.design,v=d?.run_id;if(!d||a.run)return;if(!v||!tn.test(v)){let oe=a.lastRun;if(!oe)return;let ae=null,Se=null;try{ae=await rt("run_status",{design_id:d.id,run_id:oe.id})}catch(le){Se=i.aborted?null:kn(le)?.notice}if(a.design!==d||a.run)return;if(Se){Qe(W,Se);return}if(ci(ae)&&Yh.has(ae.status))return;nc({id:oe.id,startedAt:ci(ae)?ae.started_at:null,stopReason:ci(ae)?ae.stop_reason:null}).catch(()=>{});return}let T=null,N=!1,Y=null;try{T=await rt("run_status",{design_id:d.id,run_id:v})}catch(oe){let ae=i.aborted?{notice:null}:kn(oe);N=!ae,Y=ae?.notice??null}if(a.design===d&&(a.resuming=!1,!a.run)){if(N||T&&Yh.has(T.status)){_u(v,d.thread_id,"resume");return}au(),Y&&Qe(W,Y),ci(T)&&nc({id:v,startedAt:T.started_at,stopReason:T.stop_reason}).catch(()=>{})}}async function _u(d,v,T,N=null){let Y=new AbortController,oe=()=>Y.abort();i.addEventListener("abort",oe,{once:!0});let ae={id:d,kind:T,prompt:N,designId:a.design.id,controller:Y,state:Dd(),usersBefore:Zu(a.history.rows),newestBefore:Dt(),results:0,streamed:!1,stopped:!1,startedAt:null,stopReason:null,lostNotice:null,ended:null};if(a.run=ae,a.finished=null,tc(),ji(),fi(),e.joinRunStream)try{for await(let Se of e.joinRunStream(v,d,{signal:Y.signal}))if(ae.streamed=!0,Od(ae.state,Se),Em(ae),ae.state.ended)break}catch{if(Y.signal.aborted)return;ae.streamed&&Qe(W,t.errors.stream,"info")}Y.signal.aborted||(await Tm(ae),!Y.signal.aborted&&(i.removeEventListener("abort",oe),await Cm(ae)))}function Em(d){if(a.run!==d)return;mm();let v=d.state.results.size;v!==d.results&&(d.results=v,su(),dm())}async function Tm(d){for(;!d.controller.signal.aborted;){let v=null;try{v=await rt("run_status",{design_id:d.designId,run_id:d.id})}catch(T){if(i.aborted)return;let N=kn(T);if(N){d.lostNotice=N.notice;return}}if(ci(v)&&(Rm(d,v),!Yh.has(v.status))){let T=v.log_full;typeof T=="boolean"&&a.design?.id===d.designId&&(a.logFull=T,lo()),d.ended={status:v.status,error:v.error,stopReason:v.stop_reason},(v.status==="error"||v.status==="interrupted")&&(d.state.error=v.status);return}(!d.streamed||!d.state.ended)&&su(0),await new Promise(T=>_(T,Ab))}}function Rm(d,v){ni(v.started_at)!==null&&(d.startedAt=v.started_at,a.design?.id===d.designId&&(a.lastRun={id:d.id,started_at:v.started_at})),d.stopReason=on(v.stop_reason)||null}async function Cm(d){if(a.run!==d)return;a.run=null,a.finished=d,d.controller.abort(),w(Vl),w(uo),ji(),fi();let v=xu(d,0);zl=d;try{await Hl()}catch{}finally{zl=null}if(a.design?.id===d.designId&&x?.ended(),a.design?.id!==d.designId){await v;return}if(d.lostNotice){Qe(W,d.lostNotice),fi(),await v;return}let T=d.ended?bd({...d.ended,made:Dt()>(d.newestBefore??0)},t.runEnded):[];T.length?Qe(W,T):d.state.error&&Qe(W,d.state.error==="error"?t.runEnded.error:String(d.state.error)),!d.state.error&&Fd(Lo(d.state))?a.note=t.waitingForAnswer:vd(d,Dt())&&(a.note=t.noNewVersion),fi(),nc({id:d.id,startedAt:d.startedAt,stopReason:d.stopReason}).catch(()=>{}),await v}let ec=0;function Pm(d){return ci(d)&&tn.test(d.id??"")&&ni(d.started_at)!==null?{id:d.id,started_at:d.started_at}:null}function tc(){ec+=1,a.outcome=null,po()}async function nc(d){let v=++ec;a.outcome=null,po();let T=a.design,N=d.startedAt??(a.lastRun?.id===d.id?a.lastRun.started_at:null);if(!T||!s||a.run||!tn.test(T.thread_id??"")||ni(N)===null)return;let Y=()=>v===ec&&a.design===T&&!a.run&&!i.aborted,oe=[],ae=null,Se=null;try{oe=xo(await Ki(a.folder)??[]),ae=oe.length?oe[oe.length-1]:null,ae!==null&&(Se=await Ki(`${a.folder}/v${ae}`)??[])}catch{return}if(!Y()||Sd({newestEntries:Se,startedAt:N})!=="none")return;let le={newest:ae,stopReason:on(d.stopReason)||null,files:[],strays:[],added:null,truncated:!1,failed:!1};try{let Je=await Rd(Ki,{skip:Ad({folder:a.folder,newest:ae,shown:a.selected,startedAt:N})});le.files=Md(Je.entries,N),le.strays=wd(le.files,a.folder),le.truncated=Je.truncated,!le.truncated&&!le.strays.length&&(le.added=Ed(le.files,a.folder,oe))}catch{le.failed=!0}Y()&&(a.outcome=le,po(),a.narrow&&a.phone!=="preview"&&(me.hidden=!1))}function po(){let d=a.outcome;if(D.replaceChildren(),D.hidden=!d,!d)return;let v=t.lastRun;D.className=d.added?"notice outcome added":"notice outcome";let T=a.selected??d.newest;D.append(U("strong","",d.added?v.added(d.added):v.none(a.folder,T))),d.stopReason&&D.append(U("p","",v.stopped(d.stopReason)));for(let N of d.strays)D.append(U("p","",v.stray(N.folder,N.n)));if(d.failed){D.append(U("p","",v.unlisted));return}if(!d.files.length)D.append(U("p","",v.wroteNothing));else{d.added||D.append(U("p","",v.wrote));let N=U("ul");for(let Y of d.files.slice(0,Io)){let oe=Y.path.slice(mr.length+1),ae=U("li"),Se=Bl(Y,{download:!0});if(Se){let le=U("a","",oe);le.href=Se,le.download=Y.name,le.setAttribute("aria-label",t.download(oe)),ae.append(le)}else ae.append(oe);typeof Y.size=="number"&&ae.append(" ",U("span","muted",g(Y.size))),N.append(ae)}d.files.length>Io&&N.append(U("li","muted",v.more(d.files.length-Io))),D.append(N)}d.truncated&&D.append(U("p","muted",v.partial))}async function xu(d,v){!await lr()||a.finished!==d||v+1>=Ub||(await new Promise(N=>_(N,Ob)),a.finished===d&&a.design?.id===d.designId&&await xu(d,v+1))}return xs(),function(){gu(),ao(),E.clear(),f?.abort(),a.library.job&&(a.library.job.cancelled=!0);for(let v of R)clearTimeout(v);R.clear();for(let v of oo)URL.revokeObjectURL(v);oo.clear();for(let v of a.attachments)URL.revokeObjectURL(v.url);a.attachments=[],cr&&cancelAnimationFrame(cr),Ln.disconnect(),m?.dispose(),m=null;try{sn?.dispose()}catch{}sn=null,Ol.clear(),L?.dispose(),L=null,M.clear(),I.clear(),n.replaceChildren()}}export{ZA as mountPage};
/*! Bundled license information:

three/build/three.core.js:
three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2026 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
