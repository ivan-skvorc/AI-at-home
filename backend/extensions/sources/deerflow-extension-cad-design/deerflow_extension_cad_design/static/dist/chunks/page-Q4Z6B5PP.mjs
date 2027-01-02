var hS=Object.freeze({triangles:1e6,vertices:1e6,primitives:2e4,nodes:2e4,jsonBytes:4194304,depth:64,edgeTriangles:6e5}),Nu=15e3,pc=Object.freeze(["invalid-file","truncated","non-finite","external-buffer","unsupported-extension","unsupported-primitive","out-of-bounds","index-out-of-range","node-cycle","too-deep","too-many-triangles","too-many-vertices","too-many-parts","empty","timeout","worker-failed"]),Di=class extends Error{constructor(e){super(e),this.name="ModelError",this.code=pc.includes(e)?e:"worker-failed"}};function Ou(n,e,t,{timeoutMs:i=Nu,workerFactory:s=()=>new Worker(new URL("./model-worker.mjs",import.meta.url),{type:"module"})}={}){return t.aborted?Promise.reject(Uu(t)):new Promise((r,o)=>{let l,h,c=!1,d=(a,m)=>{c||(c=!0,clearTimeout(h),t.removeEventListener("abort",g),l&&(l.onmessage=l.onerror=l.onmessageerror=null,l.terminate()),a?o(a):r(m))},g=()=>d(Uu(t));try{l=s(),t.addEventListener("abort",g,{once:!0}),h=setTimeout(()=>d(new Di("timeout")),i),l.onmessage=({data:m})=>{m&&Object.hasOwn(m,"result")?d(null,m.result):d(new Di(pc.includes(m?.error)?m.error:"worker-failed"))},l.onerror=m=>{m.preventDefault?.(),d(new Di("worker-failed"))},l.onmessageerror=()=>d(new Di("worker-failed"));let a=n.slice(0);l.postMessage({bytes:a,kind:e},[a])}catch{d(new Di("worker-failed"))}})}function Uu(n){return n.reason instanceof Error&&n.reason.name==="AbortError"?n.reason:new DOMException("Preview cancelled","AbortError")}var So="/mnt/user-data/outputs/design",bo=["#4C78A8","#F58518","#54A24B","#E45756","#72B7B2","#B279A2","#EECA3B","#9D755D","#FF9DA6","#BAB0AC"];var Qm=/^v([1-9][0-9]{0,5})$/,eg=/^[A-Za-z0-9_-]{1,40}$/,tg=/^(?!\.\.?$)[^/\\\u0000-\u001f\u007f]{1,255}$/,Vn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),ti=n=>typeof n=="number"&&Number.isFinite(n)?n:null,mc=n=>Array.isArray(n)&&n.length===3&&n.every(Number.isFinite)?n.slice():null,fn=n=>typeof n=="string"?n.replace(/\s+/g," ").trim().slice(0,300):"",Fu=(n,e=20)=>(Array.isArray(n)?n:[]).map(fn).filter(Boolean).slice(0,e);function gc(n){return typeof n=="string"&&/^\/mnt\/user-data\/outputs(\/[A-Za-z0-9_.-]+)+$/.test(n)&&!n.split("/").some(e=>e==="."||e==="..")?n:So}function Mo(n){let e=new Set;for(let t of Array.isArray(n)?n:[]){if(t?.kind!=="directory"||typeof t.name!="string")continue;let i=Qm.exec(t.name);i&&Number(i[1])<=1e5&&e.add(Number(i[1]))}return[...e].sort((t,i)=>t-i)}function ss(n){let e=new Map;for(let t of Array.isArray(n)?n:[])t?.kind==="file"&&tg.test(t.name??"")&&e.set(t.name,t);return e}var _c=(n,e)=>(Array.isArray(n)?n:[]).some(t=>t?.kind==="directory"&&t.name===e),wo=n=>`${n.path}\0${n.size??""}\0${n.modified_at??""}`;function Bu(n){try{let e=JSON.parse(new TextDecoder().decode(n));return Vn(e)?e:null}catch{return null}}function ku(n,e){let t=[],i=s=>e.has(`${s}.stl`)?`${s}.stl`:null;if(Vn(n?.bodies)){for(let[s,r]of Object.entries(n.bodies)){if(t.length===64)break;if(!eg.test(s)||!Vn(r))continue;let o=fn(r.error);t.push({name:s,color:bo[t.length%bo.length],file:o?null:i(s),error:o||null,size:mc(r.size_mm),volume:ti(r.volume_mm3),mass:ti(r.solid_mass_g_pla),triangles:ti(r.triangles),watertight:r.watertight===!0,shells:ti(r.shells)})}return t}for(let s of[...e.keys()].sort()){if(t.length===64)break;let r=/^([A-Za-z0-9_-]{1,40})\.stl$/.exec(s);r&&t.push({name:r[1],color:bo[t.length%bo.length],file:s,error:null,size:null,volume:null,mass:null,triangles:null,watertight:null,shells:null})}return t}var zu=n=>Array.isArray(n)&&n.length===2?n.map(fn).join(" / "):"?";function xc(n){if(!Vn(n))return null;let e=Vn(n.assembled)?(Array.isArray(n.assembled.clashes)?n.assembled.clashes:[]).filter(Vn).slice(0,20).map(t=>({pair:zu(t.pair),volume:ti(t.overlap_mm3),where:fn(t.where)})):[];return{seconds:ti(n.seconds),warnings:Fu(n.warnings),echo:Array.isArray(n.echo)?n.echo.length:0,clashes:e}}function Vu(n){if(!Vn(n))return null;let e=[],t=0;for(let i of Array.isArray(n.results)?n.results:[])if(Vn(i)){for(let s of Array.isArray(i.clashes)?i.clashes:[])if(Vn(s)){if(e.length===20){t+=1;continue}e.push({pose:fn(i.pose),state:fn(i.state),pair:zu(s.pair),volume:ti(s.overlap_mm3),where:fn(s.where)})}}return{states:ti(n.states),clashes:ti(n.clashes),clearance:ti(n.clearance_mm),findings:e,more:t}}function Gu(n){if(!Vn(n))return null;let e=Array.isArray(n.problems)?n.problems:[],t=Vn(n.slicer)?n.slicer:{};return{layout:mc(n.layout_mm),bed:mc(n.bed_mm),problems:Fu(e),more:Math.max(0,e.length-20),slicer:{error:fn(t.error)||null,skipped:fn(t.skipped)||null,filament:fn(t.filament_g)||null,time:fn(t.time)||null,settings:fn(t.settings)||null}}}function Hu(n){return[...n.keys()].filter(e=>/\.png$/i.test(e)).sort((e,t)=>{let i=s=>s.startsWith("shaded")?0:1;return i(e)-i(t)||e.localeCompare(t)})}var ng=3,ig=8*1024*1024,sg=/^shaded[^/]*\.png$/i,rg=(n,e=ng)=>Array.isArray(n)&&e>0?n.slice(-e).reverse():[];function og(n){let e=[...n.keys()].filter(i=>i!=="shaded.png"&&sg.test(i)).sort();return(n.has("shaded.png")?["shaded.png",...e]:e).find(i=>{let s=n.get(i)?.size;return!(typeof s=="number"&&s>ig)})??null}async function Wu(n,e=So){for(let t of rg(Mo(await n(e)))){let i=ss(await n(`${e}/v${t}/views`)),s=og(i);if(s)return{n:t,entry:i.get(s)}}return null}var yc=(n,e)=>`${n}${n.includes("?")?"&":"?"}t=${encodeURIComponent(e?.modified_at??"")}`;var $u=["image/png","image/jpeg","image/webp","image/gif"],ag={"image/png":".png","image/jpeg":".jpg","image/webp":".webp","image/gif":".gif"},lg=/\.(png|jpe?g|webp|gif|heic|heif|avif|bmp|tiff?)$/i;function cg(n,e,t=2048){let i=Math.min(1,t/Math.max(n,e,1));return{width:Math.max(1,Math.round(n*i)),height:Math.max(1,Math.round(e*i))}}function hg(n,e,t){return!$u.includes(n.type)||n.size>4194304||Math.max(e,t)>2048}function Xu(n,e){let t=ag[e]??".jpg";return`${String(n??"").split(/[/\\]/).pop().replace(/[\u0000-\u001f\u007f]/g,"").replace(/\s+/g," ").replace(lg,"").replace(/^[\s.]+|[\s.]+$/g,"").slice(0,100)||"image"}${t}`}function qu(n,e){let t=o=>`${o.name}\0${o.size}\0${o.lastModified}`,i=new Set(n.map(t)),s=[],r=0;for(let o of e){if(!String(o?.type??"").startsWith("image/")||i.has(t(o))||n.length+s.length>=4){r++;continue}i.add(t(o)),s.push(o)}return{files:s,refused:r}}async function Yu(n,e){let t=null;try{t=await e.decode(n)}catch{t=null}let i=()=>new File([n],Xu(n.name,n.type),{type:n.type,lastModified:n.lastModified});if(!t){if($u.includes(n.type)&&n.size<=4194304)return i();throw new Error("unreadable image")}try{if(!hg(n,t.width,t.height))return i();let{width:s,height:r}=cg(t.width,t.height),o=await e.encode(t,s,r);return new File([o],Xu(n.name,"image/jpeg"),{type:"image/jpeg",lastModified:n.lastModified})}finally{t.close?.()}}var Ku="/solidcraft/",ug="allow-scripts allow-downloads",gr="model.json";var Zu="deerflow-solidcraft";var dg=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);async function fg(n,e){let t;try{t=await n(`${Ku}build.json`,{signal:e,credentials:"omit",cache:"no-store"})}catch{return"absent"}if(t.status>=500)return"absent";if(!t.ok)return"stale";try{let{version:i}=await t.json();return typeof i=="string"?"served":"stale"}catch{return"stale"}}function Ju(n){if(typeof n!="string"||n.length>33554432)return null;try{let e=JSON.parse(n);return/^solidcraft\/\d+$/.test(e?.format)?{text:n,name:typeof e.name=="string"&&e.name?e.name:"design"}:null}catch{return null}}var ju=n=>n===null?"edited.json":`edited-v${n}.json`;function vc(n){if(!dg(n)||typeof n.document_id!="string"||!Number.isFinite(n.revision))throw new Error("the editor sent no revision");return`${n.document_id}:${n.revision}`}function pg(n,e=window){let t=new Map,i=0,s=({source:r,data:o})=>{if(r!==n.contentWindow||o?.type!==Zu)return;let l=t.get(o.id);l&&(t.delete(o.id),e.clearTimeout(l.timer),"error"in o?l.reject(new Error(String(o.error).slice(0,300))):l.resolve(o.result))};return e.addEventListener("message",s),{request(r,o={},l=6e4){return new Promise((h,c)=>{let d=++i,g=()=>{if(e.document?.hidden){a.timer=e.setTimeout(g,l);return}t.delete(d),c(new Error("the editor did not answer"))},a={resolve:h,reject:c,timer:e.setTimeout(g,l)};t.set(d,a),n.contentWindow.postMessage({type:Zu,id:d,method:r,params:o},"*")})},dispose(){e.removeEventListener("message",s);for(let{reject:r,timer:o}of t.values())e.clearTimeout(o),r(new Error("closed"));t.clear()}}}function mg({ask:n,read:e,onChange:t=()=>{}}){let i=null,s=null,r=null,o=null,l=null,h=null,c=null,d=()=>s!==null&&r!==s,g=async()=>{r=vc(await n("document.revision"))},a=()=>s!==null&&o!==null&&o!==i&&o!==h?.version&&(l?o>l.over:!d());async function m(p){let f=Ju(await e(p));if(!f)throw new Error(`no readable ${gr}`);if(l?.text===f.text){i=p,l=null;return}await g(),p===o&&(l=null,!d()&&(await n("document.import",f),await g(),s=r,i=p))}async function _(){for(;a();){let p=o;try{await m(p),h=null}catch(f){h={version:p,reason:String(f?.message??f)}}}}function S(){return c||(c=_().finally(()=>{c=null,t()}),t()),c}return{get state(){return{ready:s!==null,opening:c!==null&&a()?o:null,from:i,shown:o,edited:d(),sent:l!==null,behind:d()&&!l&&i!==o,failed:h?.version===o?h:null}},async start(){r=vc(await n("document.revision",{},61e4)),s=r,await S()},async show(p){p!==o&&(o=p,h=null,c&&await c,await S())},async open({drop:p=!1}={}){for(;c;)await c;h=null;try{p&&(await g(),s=r,i=null)}catch(f){h={version:o,reason:String(f?.message??f)},t();return}await S()},async poll(){if(s===null||c)return;let p=r;await g(),r!==p&&t()},async take({behind:p=!1}={}){if(s===null)return null;for(;c;)await c;let f=await n("document.export");if(r=vc(f),!d()||i!==o&&!p)return null;let M=Ju(f.text);if(!M)throw new Error("the editor sent no design");return{text:M.text,from:i,mark:r,revision:f.revision}},async keep(p,f){s=p.mark,l={text:p.text,over:f},t(),await n("document.saved",{revision:p.revision}).catch(()=>{})},async ended(){for(;c;)await c;l&&(l=null,s="",t())}}}var Gn=(n,e,t)=>{let i=document.createElement(n);return e&&(i.className=e),t!==void 0&&(i.textContent=t),i},Ms=(n,e,t)=>{let i=Gn("button",t,n);return i.type="button",i.addEventListener("click",e),i};function Qu(n,{text:e,read:t,onSave:i,onChange:s,full:r=!0,onFull:o=()=>{},signal:l,get:h=(...c)=>fetch(...c)}){let c=e.editor,d="idle",g="",a=null,m=null,_=null,S=!1,p=0,f=r,M=Gn("div","toolbar"),I=Gn("span","status");I.setAttribute("role","status");let E=Ms(e.retry,()=>{d==="ready"?m.open():K()}),P=Ms("",()=>{window.confirm(c.confirmDrop(m.state.from))&&m.open({drop:!0})}),R=Ms(c.save,()=>{f=!1,B(),i()},"primary");R.title=c.saveHelp;let x=Ms("",()=>{r=f=!f,o(r),B()});M.append(I,Gn("span","grow"),E,P,R,x);let w=Gn("div","editor");n.replaceChildren(M,w);let X=()=>f&&w.firstChild?.tagName==="IFRAME",O=()=>({...m?.state??{ready:!1,edited:!1},full:X()});function B(){if(l.aborted)return;let C=O(),q=d==="ready";I.textContent=d==="loading"?c.starting:d==="stopped"?c.stopped(g):q?C.failed?c.notOpened(C.failed.version,C.failed.reason):C.opening!==null?c.opening(C.opening):C.behind?c.behind(C.from,C.shown):C.sent?c.sent:C.edited?c.edited(C.from):c.clean(C.from):"",I.classList.toggle("error",d==="stopped"||!!C.failed),E.hidden=!(d==="stopped"||q&&C.failed),P.hidden=!(q&&C.behind&&C.shown!==null),P.hidden||(P.textContent=c.drop(C.shown)),n.classList.toggle("full",C.full),x.hidden=w.firstChild?.tagName!=="IFRAME",x.className=C.full?"leave":"",x.textContent=C.full?c.leaveFull:c.full,x.title=x.textContent,R.hidden=!q,R.disabled=S||!C.edited||C.opening!==null,s()}function Z(...C){let q=Gn("div","pad note");q.append(...C),w.replaceChildren(q)}async function K(){if(d==="loading"||d==="ready")return;d="loading",B();let C=await fg(h,l);if(l.aborted)return;if(C!=="served"){d="missing";let{title:$,help:de,command:J}=c.notServed[C];Z(Gn("strong","",$),Gn("p","",de),Gn("pre","",J),Ms(e.retry,()=>K())),B();return}a?.dispose();let q=Gn("iframe");q.title=c.title,q.setAttribute("sandbox",ug),q.referrerPolicy="no-referrer",q.src=`${Ku}?embed=editor`;let te=new Promise($=>q.addEventListener("load",$,{once:!0}));if(w.replaceChildren(q),B(),await te,!l.aborted){a=pg(q),m=mg({ask:a.request,read:t,onChange:B}),m.show(_);try{await m.start()}catch($){d="stopped",g=String($?.message??$),B();return}l.aborted||(d="ready",p||=setInterval(()=>{document.hidden||m.poll().catch(()=>{})},1500),B())}}return l.addEventListener("abort",()=>{clearInterval(p),a?.dispose(),n.classList.remove("full"),n.replaceChildren()},{once:!0}),B(),{get state(){return O()},show(C){if(f=r,d!=="idle"){B();return}C?Z(Gn("p","",c.size),Ms(c.load,()=>K())):K()},version(C){_=C,m?.show(C)},setRunning(C){S=C,B()},take:async C=>d==="ready"?m.take(C):null,keep:(C,q)=>m.keep(C,q),ended:async()=>m?.ended()}}var gg=["model_name","mode","reasoning_effort","subagent_model_name"],_g=/^[A-Za-z0-9._-]{1,64}$/;function ed(n){let e=String(n),t=`d.${e}`;if(e.length<=62&&_g.test(t))return t;let i=2166136261,s=2654435769;for(let o=0;o<e.length;o++)i=Math.imul(i^e.charCodeAt(o),16777619)>>>0,s=Math.imul(s^e.charCodeAt(e.length-1-o),16777619)>>>0;let r=o=>o.toString(16).padStart(8,"0");return`h.${r(i)}${r(s)}`}function Ao(n){if(n===null||typeof n!="object"||Array.isArray(n))return null;let e={};for(let t of gg){let i=n[t];typeof i=="string"&&i&&(e[t]=i)}return n.subagent_enabled!==!0&&delete e.subagent_model_name,Object.keys(e).length?e:null}function td(n){return n!==null&&typeof n=="object"&&!Array.isArray(n)?n:void 0}function nd(n){return n===null||typeof n!="object"?!1:n.mode==="flash"||n.thinking_enabled===!1}var xg=17.5;function Eo(n){let e=(r,o)=>Number.isInteger(r)&&r>0?r:o,t=e(n?.max_steps,1e5),i=Math.min(e(n?.min_steps,20),t),s=Math.min(Math.max(e(n?.default_steps,1e3),i),t);return{min:i,max:t,default:s}}function To(n,e){let t=String(n??"").trim();if(!/^\d{1,6}$/.test(t))return null;let i=Number(t);return i>=e.min&&i<=e.max?i:null}function bc(n){return Math.max(1,Math.floor(n/xg))}var xr=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),ni=n=>Number.isSafeInteger(n)&&n>0;function _r(n){return ni(n?.seq)?`s${n.seq}`:`i${n?.id??""}`}function id(n){return xr(n)&&n.role==="tool"&&n.tool_name==="ask_clarification"}function Ro(){return{rows:[],hasMore:!1,before:null,source:null}}function sd(n){let e=n?.has_more===!0&&ni(n.next_before_seq);return{messages:Array.isArray(n?.messages)?n.messages.filter(t=>xr(t)&&(t.role==="user"||t.role==="assistant"||t.role==="tool")):[],has_more:e,next_before_seq:e?n.next_before_seq:null,source:n?.source==="feed"?"feed":"checkpoint"}}function Sc(n){let e=null;for(let t of n)ni(t?.seq)&&(e=t.seq);return e}function rd(n,e){let t=Array.isArray(n)?n.filter(xr):[],i=Array.isArray(e)?e.filter(xr):[],s=new Set(t.map(_r)),r=t.length?_r(t[0]):null,o=i.filter(p=>ni(p.seq)),l=i.filter(p=>!ni(p.seq)),h=new Map;for(let p of t)ni(p.seq)&&h.set(p.seq,p);for(let p of o)h.set(p.seq,p);let c=[...h.keys()].sort((p,f)=>p-f).map(p=>h.get(p)),d=new Set(c.map(p=>p.id).filter(Boolean)),g=t.filter(p=>!ni(p.seq));if(!c.length&&!g.length)g=l.map((p,f)=>typeof p.id=="string"&&p.id?p:{...p,id:`checkpoint-${f}`});else if(!c.length){let p=new Set(g.map(f=>f.id));for(let f of l)typeof f.id!="string"||!f.id||p.has(f.id)||(p.add(f.id),g.push(f))}g=g.filter(p=>!p.id||!d.has(p.id));let a=[...g,...c],m=0,_=0,S=!1;for(let p of a){let f=_r(p);f===r&&(S=!0),!s.has(f)&&(m+=1,r!==null&&!S&&(_+=1))}return{rows:a,added:m,prepended:_}}function od(n,e,t){return n?.has_more!==!0||!ni(n.next_before_seq)?!1:e===null?t===0:n.next_before_seq>e+1}function Mc(n,e,t,i){let s=new Set,r=new Set,o=0,l=!1;for(let c of Array.isArray(i)?i:[]){if(!xr(c))continue;typeof c.id=="string"&&c.id&&s.add(c.id);let d=!!n?.id&&c.run_id===n.id;if(c.role==="user"&&(ni(c.seq)||(o+=1),d&&(l=!0)),d)for(let g of Array.isArray(c.tool_calls)?c.tool_calls:[])typeof g?.id=="string"&&g.id&&r.add(g.id)}let h=l||Number.isInteger(n?.usersBefore)&&o>n.usersBefore;return{prompt:n?.prompt&&!h?n.prompt:null,assistant:(e??[]).filter(c=>!s.has(c.id)),calls:(t??[]).filter(c=>!s.has(c.message)&&!(c.id&&r.has(c.id)))}}function ad(n,e,t,i,s){let r=Mc(n,t,i,s);if(!r.prompt&&!r.assistant.length&&!r.calls.length)return!1;if(r.prompt)return!0;let o=Array.isArray(e)?e:[],l=o[o.length-1];return!(typeof l=="string"&&l&&(Array.isArray(s)?s:[]).some(h=>h?.id===l))}var ld=n=>(Array.isArray(n)?n:[]).filter(e=>e?.role==="user"&&!ni(e.seq)).length;var Io="cad-design.trace/1",Es={markdown:{ext:"md",type:"text/markdown;charset=utf-8"},openai:{ext:"openai.jsonl",type:"application/x-ndjson;charset=utf-8"},sharegpt:{ext:"sharegpt.jsonl",type:"application/x-ndjson;charset=utf-8"}},$t=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),zt=n=>Array.isArray(n)?n:[],ct=n=>typeof n=="string"?n:"",As=(...n)=>n.filter(Boolean).join(`

`);function En(n){return typeof n=="string"?n:zt(n).map(e=>typeof e=="string"?e:e?.type==="text"?ct(e.text):e?.type==="image_url"?"[image]":"").join(`
`)}function fd(n){let e=En(n);if(e.startsWith("{"))try{let t=JSON.parse(e);if($t(t)&&$t(t.deerflow_tool_meta)&&typeof t.content=="string")return{text:t.content,status:ct(t.deerflow_tool_meta.status)||null}}catch{}return{text:e,status:null}}function Ni(n,e=""){let t=String(n??""),i=0;for(let o of t.matchAll(/`+/g))i=Math.max(i,o[0].length);let s="`".repeat(Math.max(3,i+1)),r=t===""||t.endsWith(`
`)?"":`
`;return`${s}${e}
${t}${r}${s}
`}function yg(n,e="design"){return String(n??"").normalize("NFKD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,60).replace(/-+$/,"")||e}function pd(n,e,t=new Date){let{ext:i}=Es[n]??Es.markdown;return e.length===1?`${yg(e[0]?.title)}-log.${i}`:`cad-design-logs-${Number.isNaN(t.getTime())?"export":t.toISOString().slice(0,10)}.${i}`}var Lo=n=>zt(n?.segments).filter(e=>$t(e)&&Array.isArray(e.messages)),Ac=n=>n.messages.filter($t),mi=n=>Number.isInteger(n.trainable_from)&&n.trainable_from>=0?n.trainable_from:0,Ec=(n,e)=>Array.isArray(e?.tools)?e.tools:zt(n?.tools),Tc=n=>Number.isInteger(n.context_from)&&n.context_from>=0&&n.context_from<=mi(n)?n.context_from:mi(n),md=n=>new Set(zt(n.durable_context).filter(Number.isInteger)),gd=n=>$t(n?.ending)?zt(n.ending.messages).filter($t):[],vg=/^v([1-9][0-9]{0,5}): (\d+)\/(\d+) bodies rendered/gm;function bg(n){let e=new Set,t=Lo(n).flatMap((i,s)=>Ac(i).slice(s?Tc(i):mi(i)));for(let i of[...t,...gd(n)])if(i.role==="tool")for(let s of fd(i.content).text.matchAll(vg))Number(s[2])>0&&e.add(Number(s[1]));return{versions:[...e].sort((i,s)=>i-s)}}var Sg=new Set(["length","max_tokens"]);function Mg(n){let e=zt(n?.calls).filter(t=>$t(t)&&t.ok===!0);return ct(e[e.length-1]?.finish_reason)}function Do(n){let e=$t(n?.run)?n.run:{},t=$t(e.requested)?e.requested:{},i=$t(e.tokens)?e.tokens:{},s=r=>typeof r=="number"&&Number.isFinite(r)?r:0;return{run_id:ct(e.run_id),started_at:ct(e.started_at)||null,ended_at:ct(e.ended_at)||null,status:ct(e.status)||null,stop_reason:ct(e.stop_reason)||null,cut_off:Sg.has(Mg(n)),error:ct(n?.ending?.error)||null,requested:{model_name:ct(t.model_name)||null,mode:ct(t.mode)||null,reasoning_effort:ct(t.reasoning_effort)||null},effective_model:ct(e.effective_model)||null,provider_models:zt(e.provider_models).filter(r=>typeof r=="string"),variant:ct(e.variant)||null,variant_reason:ct(e.variant_reason)||null,family:ct(e.family)||null,family_key:ct(e.family_key)||null,small_window:typeof e.small_window=="boolean"?e.small_window:null,calls:s(e.calls),attempts:s(e.attempts),tool_calls:s(e.tool_calls),tokens:{input:s(i.input),output:s(i.output)},model_seconds:s(e.model_seconds),tool_seconds:s(e.tool_seconds),truncated:e.truncated===!0,versions:bg(n).versions}}function _d(n,e,t,i){let s=Do(n),r=$t(n?.design)?n.design:{};return JSON.stringify({schema:Io,design_id:ct(r.id),design_title:ct(r.title),run_id:s.run_id,segment:e,segments:t,...i===void 0?{}:{trainable_from:i},requested:s.requested,effective_model:s.effective_model,provider_models:s.provider_models,variant:s.variant,variant_reason:s.variant_reason,family:s.family,family_key:s.family_key,small_window:s.small_window,status:s.status,stop_reason:s.stop_reason,finished:Td(s),started_at:s.started_at,ended_at:s.ended_at,versions:s.versions,truncated:s.truncated})}function wg(n,e){let{reasoning_content:t,weight:i,...s}=n;return{...s,...e?{reasoning_content:ct(t)}:{},weight:i===0?0:1}}function xd(n,{reasoning:e=!0}={}){let t=Lo(n);return t.map((i,s)=>{let r=ct(i.system),o=r?[{role:"system",content:r}]:[];for(let l of Ac(i))o.push(l.role==="assistant"?wg(l,e):l);return{messages:o,tools:JSON.stringify(Ec(n,i)),metadata:_d(n,s,t.length,mi(i)+(r?1:0))}})}function Rc(n){let e=$t(n?.function)?n.function:{},t=e.arguments;if(typeof t=="string")try{t=JSON.parse(t)}catch{}return{name:ct(e.name),arguments:t??{}}}var Co=n=>n.from==="human"||n.from==="observation"?"user":"model";function rs(n,e){let t=n[n.length-1];if(!t){e.from==="human"&&n.push(e);return}if(Co(e)!==Co(t)){n.push(e);return}if(Co(e)==="user"){if(e.from==="observation"&&t.from==="human")return;t.value=As(t.value,e.value);return}if(n.pop(),t.from==="gpt"){rs(n,{...e,text:As(t.text,e.text),reasoning:As(t.reasoning,e.reasoning)});return}(t.text||t.reasoning)&&rs(n,{from:"gpt",text:t.text,reasoning:t.reasoning}),rs(n,e)}var cd=n=>{let e=As(...n);return e?`<think>
${e}
</think>

`:""},Ag="Earlier in this conversation:",Eg="Since then:";function hd(n){let e=[];for(let t of n)if(t.role==="user")e.push(`User: ${En(t.content)}`);else if(t.role==="tool")e.push(`Tool result${t.name?` (${ct(t.name)})`:""}: ${En(t.content)}`);else if(t.role==="assistant"){let i=En(t.content);i&&e.push(`Assistant: ${i}`);for(let s of zt(t.tool_calls).filter($t)){let{name:r,arguments:o}=Rc(s);e.push(`Assistant called ${r}: ${typeof o=="string"?o:JSON.stringify(o)}`)}}return e.join(`

`)}function Tg(n,e){let t=[];return e.forEach((i,s)=>{let r=t[t.length-1],o=md(i),l=g=>i.messages.filter((a,m)=>m>=g&&$t(a)&&!o.has(m)),h=[...o].sort((g,a)=>g-a).map(g=>i.messages[g]).filter($t).map(g=>En(g.content));if(r&&i.continues===!0){r.messages.push(...l(Tc(i))),r.system=ct(i.system),r.durable=h;return}let c=l(0),d=[...o].filter(g=>g<mi(i)).length;t.push({index:s,messages:c,from:Math.min(mi(i)-d,c.length),system:ct(i.system),durable:h,tools:Ec(n,i)})}),t}function yd(n,{reasoning:e=!0}={}){let t=Lo(n),i=ct(n?.run?.run_id),s=ct(n?.design?.id),r=[];for(let o of Tg(n,t)){let{index:l,messages:h,from:c}=o,d=-1;for(let M=c-1;M>=0;M--)if(h[M].role==="user"){d=M;break}let g=d<0?[]:h.slice(d+1,c),a=g.some(M=>M.role==="assistant"),m=[o.system,...o.durable];for(let M of h)M.role==="system"&&m.push(En(M.content));let _=hd(h.slice(0,Math.max(d,0)).filter(M=>M.role!=="system"));_&&m.push(`${Ag}

${_}`);let S=[],p=h.slice(Math.max(d,0));a&&(rs(S,{from:"human",value:As(En(h[d].content),`${Eg}

${hd(g.filter(M=>M.role!=="system"))}`)}),p=h.slice(c));let f=new Set;for(p.forEach((M,I)=>{let E=a||Math.max(d,0)+I>=c;if(M.role!=="system"){if(M.role==="assistant"&&E&&M.weight===0){f=new Set;return}if(M.role==="user")rs(S,{from:"human",value:En(M.content)});else if(M.role==="tool"){if(!f.has(ct(M.tool_call_id)))return;rs(S,{from:"observation",value:En(M.content)})}else if(M.role==="assistant"){let P=zt(M.tool_calls).filter($t);f=new Set(P.map(x=>ct(x.id)));let R=P.map(Rc);rs(S,{from:R.length?"function_call":"gpt",text:En(M.content),reasoning:e?ct(M.reasoning_content):"",calls:R})}}});S.length&&Co(S[S.length-1])==="user";)S.pop();S.length<2||r.push({id:`${s}/${i}/${l}`,conversations:S.map(M=>M.from==="gpt"?{from:"gpt",value:cd([M.reasoning])+M.text}:M.from==="function_call"?{from:"function_call",value:cd([M.reasoning,M.text])+JSON.stringify(M.calls.length===1?M.calls[0]:M.calls)}:{from:M.from,value:M.value}),system:As(...m),tools:JSON.stringify(o.tools),metadata:_d(n,l,t.length)})}return r}var Po=n=>String(n??"").replace(/\\/g,"\\\\").replace(/\|/g,"\\|").replace(/\s+/g," ").trim(),vd=n=>String(n??"").replace(/\s+/g," ").trim(),wc=n=>`\`${String(n??"").replace(/`/g,"")}\``,ws=(n,e,t)=>`${n} ${n===1?e:t}`,bd=n=>`| | |
|---|---|
${n.map(([e,t])=>`| ${Po(e)} | ${Po(t)} |`).join(`
`)}

`;function Sd({designs:n,runs:e,exportedAt:t}){return`# CAD design logs

Exported ${t} \xB7 ${ws(n,"design","designs")} \xB7 ${ws(e,"run","runs")} \xB7 detailed logs (${Io}).

`}var ud=(n,e)=>[...new Set(n.map(t=>t[e]).filter(Boolean))].join(", ");function Md(n,e){let t=[...new Set(e.flatMap(r=>r.provider_models))],i=e.flatMap(r=>r.versions),s=e.reduce((r,o)=>({input:r.input+o.tokens.input,output:r.output+o.tokens.output}),{input:0,output:0});return`## ${vd(n?.title)||"Untitled design"}

${bd([["Design",n?.id??""],["Runs",e.length],["Answered by",t.join(", ")||"unknown"],["Variant",ud(e,"variant")||"not recorded"],["Family",ud(e,"family")||"none"],["Tokens",`${s.input} in \xB7 ${s.output} out`],["Versions",i.length?i.map(r=>`v${r}`).join(", "):"none"]])}`}function dd(n,e,t){if(n.role==="user")return`**User**

${Ni(En(n.content),"text")}
`;if(n.role==="system")return`**System note**

${Ni(En(n.content),"text")}
`;if(n.role==="tool"){let{text:o,status:l}=fd(n.content),h=l&&l!=="success"?` (${Po(l)})`:"";return`**Tool result** ${wc(n.name||"tool")}${h}

${Ni(o,"text")}
`}if(n.role!=="assistant")return"";let i="**Assistant**";n.weight===0&&(i+=t?" (earlier context)":" (not a training target)"),i+=`

`;let s=ct(n.reasoning_content);e&&s&&(i+=`<details><summary>Reasoning</summary>

${Ni(s,"text")}
</details>

`);let r=En(n.content);r&&(i+=`${Ni(r,"markdown")}
`);for(let o of zt(n.tool_calls).filter($t)){let{name:l,arguments:h}=Rc(o),c=typeof h=="string"?h:JSON.stringify(h,null,2);i+=`**Tool call** ${wc(l)} ${wc(o.id??"")}

${Ni(c,"json")}
`}return i}function Rg(n,e){if(e.length<=n.length)return null;let t=0;for(;t<n.length&&n[t]===e[t];)t+=1;let i=n.length-t;if(e.slice(e.length-i)===n.slice(t))return e.slice(t,e.length-i).trim();let s=n.split(`

`),r=[],o=0;for(let l of e.split(`

`))o<s.length&&l===s[o]?o+=1:r.push(l);return o===s.length?r.join(`

`).trim():null}function wd(n,{reasoning:e=!0,index:t=1}={}){let i=Do(n),s=Lo(n),r=Ec(n,s[0]).map(d=>ct(d?.function?.name)||ct(d?.name)).filter(Boolean),o=[i.requested.model_name??"default model",i.requested.mode,i.requested.reasoning_effort&&`effort ${i.requested.reasoning_effort}`].filter(Boolean).join(" \xB7 "),l=`### Run ${t}${i.started_at?` \xB7 ${vd(i.started_at)}`:""}

${bd([["Run",i.run_id],["Asked for",o],["Configured model",i.effective_model??"unknown"],["Answered by",i.provider_models.join(", ")||"unknown"],["Variant",i.variant?`${i.variant}${i.variant_reason?` (${i.variant_reason})`:""}`:"not recorded"],["Family",`${i.family??"none"}${i.family_key?` (${i.family_key})`:""}`],["Status",`${i.status??"unknown"}${i.stop_reason?` (stopped by the host: ${i.stop_reason})`:""}${i.cut_off?" (last answer cut off at the output limit)":""}`],["Calls",`${ws(i.calls,"model call","model calls")} (${ws(i.attempts,"attempt","attempts")}) \xB7 ${ws(i.tool_calls,"tool call","tool calls")}`],["Tokens",`${i.tokens.input} in \xB7 ${i.tokens.output} out`],["Time",`${i.model_seconds} s model \xB7 ${i.tool_seconds} s tools`],["Versions",i.versions.length?i.versions.map(d=>`v${d}`).join(", "):"none"],["Tools",r.join(", ")]])}`;i.truncated&&(l+=`> This run's log is incomplete: it reached the detailed log's size limit, or the log was switched off during the run.

`);let h=null;s.forEach((d,g)=>{let a=Ac(d),m=md(d),_=mi(d);if(g===0){for(let f=Math.min(_,a.length)-1;f>=0;f--)if(a[f].role==="user"&&!m.has(f)){_=f;break}}else _=Tc(d),d.continues!==!0&&(l+=`> The context changed here (compaction or a new reminder); the model went on from ${ws(mi(d),"earlier message","earlier messages")} of context.

`);let S=ct(d.system),p=h&&d.continues===!0&&S!==h?Rg(h,S):null;p!==null?l+=`<details><summary>System prompt, added</summary>

${Ni(p,"text")}
</details>

`:S&&S!==h&&(l+=`<details><summary>System prompt</summary>

${Ni(S,"text")}
</details>

`),h=S,a.slice(_).forEach((f,M)=>{m.has(_+M)||(l+=dd(f,e,_+M<mi(d)))})});let c=gd(n);if(c.length||i.error){let d=/^CancelledError\b/.test(i.error??"")?"was stopped":i.error?`failed (${Po(i.error)})`:"did not answer";l+=`> The run's next model call ${d}${c.length?"; it had been sent these results:":"."}

`;for(let g of c)l+=dd(g,e,!0)}return l}var ii=n=>Number.isInteger(n?.runs)&&n.runs>0;function Cc(n,e){let t=zt(n).filter(ii),i=t.filter(s=>e.has(s.id));return{exportable:t.length,count:i.length,all:t.length>0&&i.length===t.length,some:i.length>0&&i.length<t.length,bytes:i.reduce((s,r)=>s+(Number.isFinite(r.bytes)?r.bytes:0),0)}}function Ad(n){let e=new Set;for(let t of zt(n).filter(ii))for(let i of zt(t.provider_models))typeof i=="string"&&i&&e.add(i);return[...e].sort((t,i)=>t.localeCompare(i))}function Ed(n){let e=t=>[...new Set(zt(n).filter(ii).flatMap(i=>zt(i[t])).filter(i=>typeof i=="string"&&i))].sort((i,s)=>i.localeCompare(s));return{variants:e("variants"),families:e("families")}}var No=(n,e)=>!e||[...zt(n?.variants),...zt(n?.families),n?.variant,n?.family].includes(e),Td=n=>n.status==="success"&&!n.stop_reason&&!n.cut_off&&!n.truncated,Pc=(n,e)=>{let t=zt(n);return t.length>0&&t.every(i=>i===e)},Rd=n=>zt(n?.calls).some(e=>$t(e)&&e.complete===!1)?"capped":"unanswered";function Cd(n,{model:e="",told:t="",finished:i=!1,versions:s=!1}={}){return!No(n,t)||e&&!Pc(n.provider_models,e)||i&&!Td(n)?!1:!s||n.versions.length>0}async function Uo(n,e,t,i=()=>!1){let s=new Array(n.length),r=0,o=null,l=async()=>{for(;r<n.length&&!o&&!i();){let h=r++;try{s[h]=await t(n[h],h)}catch(c){o??={error:c}}}};if(await Promise.all(Array.from({length:Math.min(Math.max(1,e),n.length)},l)),o)throw o.error;return s}var Pd=n=>`${JSON.stringify(n)}
`;var yr="/mnt/user-data/outputs",Cg=4,Pg=200,Id=4,Oo=30,Ic=/^v([1-9][0-9]{0,5})$/,Ig=/^\/mnt\/user-data\/(outputs(?:\/[^/]+)*)\/v([1-9][0-9]{0,5})\/report\.json$/,Lg=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);function si(n){let e=typeof n=="string"?Date.parse(n):Number.NaN;return Number.isFinite(e)?e:null}function Dd(n,e){return n?.kind!=="prompt"||n.stopped||n.state?.error?!1:(e??0)<=(n.newestBefore??0)}var Ld=2e3,Dg=/\s*Send a message to continue\.$/,Ng=/^The run stopped at its step limit(?: \(recursion_limit=(\d{1,10})\))? before finishing\.\s*/;function Nd({status:n,error:e=null,stopReason:t=null,made:i=!1},s){if(n==="interrupted")return[s.interrupted];if(n!=="error")return[];let r=t==="recursion_capped",o=r?s.capped:s.error,l=typeof e=="string"?e.trim():"";if(r){l=l.replace(Dg,"");let c=Ng.exec(l);c&&(c[1]&&(o=s.cappedAt(Number(c[1]))),l=l.slice(c[0].length))}let h=[o];return l&&h.push(l.length>Ld?`${l.slice(0,Ld)}...`:l),r&&h.push(i?s.kept:s.continue),h}function Ud({newestEntries:n=null,startedAt:e,running:t=!1}={}){if(t)return null;let i=si(e);if(i===null)return null;let s=ss(n??[]),r=s.get("model.scad")??s.get("model.py")??s.get("model.json")??s.get("report.json");if(!r)return"none";let o=si(r.modified_at);return o===null?null:o>=i?"made":"none"}function Od(n,e){let t=si(e);return t===null?[]:(Array.isArray(n)?n:[]).filter(i=>i?.kind==="file"&&typeof i.path=="string"&&i.path.startsWith(`${yr}/`)&&(si(i.modified_at)??-1/0)>=t).sort((i,s)=>i.path<s.path?-1:i.path>s.path?1:0)}function Fd(n,e=So){let t=new Map;for(let i of Array.isArray(n)?n:[]){let s=Ig.exec(i?.path??"");if(!s||`/mnt/user-data/${s[1]}`===e)continue;let r=Number(s[2]);r>(t.get(s[1])??0)&&t.set(s[1],r)}return[...t].sort(([i],[s])=>i<s?-1:i>s?1:0).map(([i,s])=>({folder:i,n:s}))}function Ug(n,e,{keep:t=null,since:i=null}={}){let s=si(i);return r=>{if(r?.kind!=="directory"||typeof r.path!="string")return!1;let o=r.path.lastIndexOf("/");if(r.path.slice(0,o)!==n)return!1;let l=Ic.exec(r.path.slice(o+1));if(!l)return!1;let h=Number(l[1]);if(h===e||h===t)return!1;let c=si(r.modified_at);return s===null||c===null||c<s}}function Og(n){return n?.kind==="directory"&&typeof n.name=="string"&&n.name.startsWith(".")&&n.path===`${yr}/${n.name}`}function Bd({folder:n,newest:e,shown:t=null,startedAt:i}){let s=Ug(n,e,{keep:t,since:i});return r=>Og(r)||s(r)}function kd(n,e,t){let i=Array.isArray(n)?n:[];if(!i.length)return null;let s=new Set(Array.isArray(t)?t:[]),r=new Set;for(let o of i){let l=typeof o?.path=="string"?o.path:"";if(!l.startsWith(`${e}/`))return null;let[h,c,...d]=l.slice(e.length+1).split("/"),g=Ic.exec(h);if(!g||!s.has(Number(g[1]))||c===void 0||d.length&&Ic.test(c))return null;r.add(Number(g[1]))}return[...r].sort((o,l)=>o-l)}function Fg(n){let e=/\((\d{3})\)/.exec(String(n?.message??""));return e?Number(e[1]):null}function zd(n){let e=Fg(n);return e===409?"accountChanged":e===null||e===408||e===429||e>=500?"retry":e>=400?"gone":"retry"}async function Vd(n,{root:e=yr,skip:t=()=>!1,depth:i=Cg,limit:s=Pg}={}){let r=[],o=!1,l=[e];for(let h=0;h<i&&l.length&&!o;h++){let c=[];for(let d=0;d<l.length&&!o;d+=Id){let g=l.slice(d,d+Id),a=await Promise.all(g.map(m=>n(m)));g.forEach((m,_)=>{for(let S of Array.isArray(a[_])?a[_]:[]){if(o)return;if(!(!Lg(S)||typeof S.name!="string"||S.name.includes("/")||S.path!==`${m}/${S.name}`||t(S))){if(r.length>=s){o=!0;return}r.push(S),S.kind==="directory"&&c.push(S.path)}}})}l=c}return{entries:r,truncated:o||l.length>0}}function Gd(n){return n?"rendering":"stopped"}function Hd(n,{selected:e=null,follow:t=!0}={}){if(!n.length)return null;let i=n[n.length-1];return t||e===null||!n.includes(e)?i:e}function $d(){return{messages:new Map,calls:new Map,results:new Map,ended:!1,error:null}}var Bg=["command","path","image_path","filepaths","description","question"],Wd=200,Hn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n);function kg(n){return typeof n=="string"?n:Array.isArray(n)?n.map(e=>typeof e=="string"?e:e?.type==="text"&&typeof e.text=="string"?e.text:"").join(""):""}function Lc(n){let e=n.type??n.role;return e==="AIMessageChunk"||e==="ai"||e==="AIMessage"?"assistant":e==="tool"||e==="ToolMessage"||e==="ToolMessageChunk"?"tool":e==="human"||e==="HumanMessage"||e==="user"?"user":null}function zg(n,e){let t=n.messages.get(e);return t||(t={id:e,text:""},n.messages.set(e,t)),t}function qd(n,e,t){let i=`${e}:${t}`,s=n.calls.get(i);return s||(s={key:i,message:e,id:null,name:null,args:"",full:null},n.calls.set(i,s)),s}function Yd(n,e){typeof e.tool_call_id=="string"&&e.tool_call_id&&n.results.set(e.tool_call_id,{name:typeof e.name=="string"?e.name:null})}function Vg(n,e){let t=Lc(e);if(t==="tool")return Yd(n,e);if(t!=="assistant")return;let i=typeof e.id=="string"?e.id:"_",s=zg(n,i);s.text+=kg(e.content);let r=Array.isArray(e.tool_call_chunks)?e.tool_call_chunks:[];for(let o of r){if(!Hn(o))continue;let l=qd(n,i,Number.isInteger(o.index)?o.index:0);typeof o.id=="string"&&o.id&&(l.id=o.id),typeof o.name=="string"&&o.name&&(l.name=o.name),typeof o.args=="string"&&(l.args+=o.args)}}function Xd(n,e){let t=Lc(e);if(t==="tool")return Yd(n,e);if(t!=="assistant"||!Array.isArray(e.tool_calls))return;let i=typeof e.id=="string"?e.id:"_";e.tool_calls.forEach((s,r)=>{if(!Hn(s))return;let o=qd(n,i,r);typeof s.id=="string"&&(o.id=s.id),typeof s.name=="string"&&(o.name=s.name),Hn(s.args)&&(o.full=s.args)})}function Gg(n){let e=0;return n.forEach((t,i)=>{Hn(t)&&Lc(t)==="user"&&(e=i+1)}),n.slice(e)}function Zd(n,{event:e,data:t}={}){if(e==="end")n.ended=!0;else if(e==="error")n.error=Hn(t)&&typeof t.message=="string"?t.message:typeof t=="string"?t:"error",n.ended=!0;else if(e==="messages")Array.isArray(t)&&Hn(t[0])&&Vg(n,t[0]);else if(e==="messages/partial"||e==="messages/complete"){if(Array.isArray(t))for(let i of t)Hn(i)&&Xd(n,i)}else if(e==="values"&&Hn(t)&&Array.isArray(t.messages))for(let i of Gg(t.messages))Hn(i)&&Xd(n,i);return n}function Dc(n){return[...n.messages.values()].filter(e=>e.text)}function Hg(n){return typeof n=="string"?n.trim().split(/\r?\n/)[0].trim():Array.isArray(n)?n.filter(e=>typeof e=="string"&&e.trim()).slice(0,5).join(", "):""}function Wg(n){if(!Hn(n))return"";let e=[...Bg,...Object.keys(n)];for(let t of e){let i=Hg(n[t]);if(i)return i.length>Wd?`${i.slice(0,Wd)}...`:i}return""}function Xg(n){if(n.full)return n.full;try{let e=JSON.parse(n.args);return Hn(e)?e:null}catch{return null}}function Fo(n){let e=[];for(let t of n.calls.values())t.name&&e.push({message:t.message,id:t.id,name:t.name,summary:Wg(Xg(t)),done:!!t.id&&n.results.has(t.id)});return e}function Jd(n){return(Array.isArray(n)?n:[]).some(e=>e?.name==="ask_clarification"&&e.done===!0)}var Kd=`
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
/* the marked spot: its ring is the mark the viewer draws (viewer.js createMark) */
.pick{display:flex;align-items:center;gap:6px;max-width:100%;align-self:flex-start;border:1px solid var(--border);border-radius:6px;padding:2px 4px 2px 8px;font-size:12px;background:var(--background)}
.pick .target{flex:none;width:12px;height:12px;border-radius:50%;border:3px solid #111;outline:1px solid #fff;background:#fff}
.pick .name{min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.pick button{flex:none}
.viewport .pick{position:absolute;left:8px;top:8px;max-width:calc(100% - 16px)}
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
`;var jd=["make sandbox-enable MODE=container"],$g={loop_capped:"The host stopped it: it kept repeating the same tool calls.",token_capped:"The host stopped it: it used up its token budget.",recursion_capped:"The host stopped it: it reached its step limit.",model_length_capped:"The host stopped it: the model's answer reached the model's output length limit.",spend_capped:"The host stopped it: it reached a spending cap.",safety_capped:"The host stopped it: the model's provider ended the answer for safety reasons.",deviation_stopped:"The host stopped it: the work drifted away from what was asked.",subagent_limit_capped:"The host stopped it: it started more subagents than allowed.",orphan_recovered:"The Gateway restarted during the run, which ended it."},qg="The host stopped it before it finished.",Qd={loop_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u4E00\u76F4\u91CD\u590D\u540C\u6837\u7684\u5DE5\u5177\u8C03\u7528\u3002",token_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u7528\u5B8C\u4E86 token \u9884\u7B97\u3002",recursion_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\u3002",model_length_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u6A21\u578B\u7684\u56DE\u7B54\u8FBE\u5230\u4E86\u6A21\u578B\u7684\u8F93\u51FA\u957F\u5EA6\u4E0A\u9650\u3002",spend_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u8FBE\u5230\u4E86\u82B1\u8D39\u4E0A\u9650\u3002",safety_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u6A21\u578B\u63D0\u4F9B\u65B9\u51FA\u4E8E\u5B89\u5168\u539F\u56E0\u7EC8\u6B62\u4E86\u56DE\u7B54\u3002",deviation_stopped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5DE5\u4F5C\u504F\u79BB\u4E86\u8BF7\u6C42\u3002",subagent_limit_capped:"\u4E3B\u673A\u505C\u6B62\u4E86\u5B83\uFF1A\u5B83\u542F\u52A8\u7684\u5B50\u4EE3\u7406\u8D85\u8FC7\u4E86\u4E0A\u9650\u3002",orphan_recovered:"\u8FD0\u884C\u671F\u95F4 Gateway \u91CD\u542F\uFF0C\u8FD0\u884C\u56E0\u6B64\u7ED3\u675F\u3002"},Yg="\u4E3B\u673A\u5728\u5B83\u5B8C\u6210\u4E4B\u524D\u505C\u6B62\u4E86\u5B83\u3002";function ef(n,e){return typeof e=="string"&&Object.hasOwn(n,e)?n[e]:n===Qd?Yg:qg}var Bo=n=>n===1?"1 matching run has":`${n} matching runs have`,Nc={designs:"Designs",newDesign:"New design",pickLanguage:"Write the new design in",languages:{openscad:"OpenSCAD",cadquery:"CadQuery",solidcraft:"SolidCraft"},languageHelp:{openscad:"OpenSCAD with BOSL2: renders fast and makes meshes.",cadquery:"CadQuery: true fillets and an editable STEP; renders slower.",solidcraft:"SolidCraft: exact solids and STEP, and you can change the design by hand in the browser."},languageOf:n=>`Written in ${n}`,untitled:"Untitled design",trash:"Trash",library:"Library",libraryNote:"Designs whose Detailed log is on record every model call of their runs in full. Tick designs and export their logs, for example to fine-tune a smaller model on a larger one's runs. The file is built in this browser.",emptyLibrary:"No designs yet.",selectAll:"Select all",selection:(n,e)=>n?`${n} selected \xB7 \u2248 ${e} of logs`:"None selected",logStats:(n,e,t,i,s)=>[n===1?"1 run":`${n} runs`,e,t,i&&`variant: ${i}`,s&&`family: ${s}`].filter(Boolean).join(" \xB7 "),noLog:"No detailed log",logOnNoRuns:"Detailed log on \xB7 no run recorded yet",logFull:"Log full: new calls are counted but not stored. Clear logs, those in the Trash too, to record again.",trashLogs:"Logs of designs in the Trash",trashLogsNote:"These logs still count toward your log space until you clear them or delete the design forever.",clearLog:"Clear log",format:"Format",formats:{markdown:"Markdown (.md)",openai:"OpenAI chat JSONL",sharegpt:"ShareGPT JSONL (LLaMA-Factory)"},includeReasoning:"Include reasoning",redactSecrets:"Redact secrets",onlyVersions:"Only runs that made a version",onlyFinished:"Only finished runs",answeredBy:"Answered by",anyModel:"Any model",toldAs:"Variant or family",anyTold:"Any",told:{variants:"Variant",families:"Family"},exportLogs:"Export",cancel:"Cancel",listingRuns:"Listing the logged runs\u2026",exporting:(n,e)=>`Exporting run ${n} of ${e}\u2026`,exported:(n,e,t=0,i=0)=>`Download started: ${n} (${e===1?"1 run":`${e} runs`}).${t?` ${Bo(t)} no call stored in full (the detailed log was full) and ${t===1?"adds":"add"} no line.`:""}${i?` ${Bo(i)} no model answer to train on and ${i===1?"adds":"add"} no line.`:""}`,exportEmpty:"No run matched the options; nothing was exported.",exportUnstored:(n,e=0)=>{let t=[n&&`${Bo(n)} no call stored in full, because the detailed log was full`,e&&`${Bo(e)} no model answer to train on`].filter(Boolean),i=n+e;return`Nothing was exported: ${t.length===1?"the ":""}${t.join("; ")}. Markdown still lists ${i===1?"it":"them"}.`},exportCancelled:"Export cancelled.",clearLogs:"Clear logs",confirmClear:(n,e)=>`Delete the detailed log${e?` of \u201C${e}\u201D`:`s of ${n} designs`} for good? Every logged run goes; Detailed log stays on or off as it is.`,clearing:"Clearing the logs\u2026",cleared:n=>n===1?"Log cleared.":`Logs of ${n} designs cleared.`,detailed:"Detailed log",detailedHelp:"Record every model call of this design's runs in full (prompts, reasoning, tool calls and results), for export from the Library.",flashHint:"Flash records no reasoning; pick Reasoning or Pro",logFullHint:"The detailed log is full: new calls are not recorded. Clear logs in the Library to record again.",showEarlier:"Show earlier messages",loadingEarlier:"Loading earlier messages\u2026",retry:"Retry",shortened:"Shortened here.",backToDesigns:"Designs",rename:"Rename",renamePrompt:"Design name",delete:"Delete",restore:"Restore",purge:"Delete forever",confirmPurge:n=>`Delete \u201C${n}\u201D and all its versions for good?`,emptyList:"No designs yet. Start one and describe the part you need.",emptyTrash:"The trash is empty.",noRender:"No render yet",loading:"Loading\u2026",conversation:"Conversation",promptPlaceholder:"Describe the part, or the change you want\u2026",send:"Send",steps:"Step limit",stepsHelp:n=>`About ${n} model turns per message. Double Plus Ultracode has no limit.`,stepsInvalid:(n,e)=>`The step limit is a whole number from ${n} to ${e}.`,attach:"Attach image",attachHelp:n=>`Attach a sketch or photo, up to ${n} per message. You can also paste or drop one here.`,attachments:"Attached images",attached:n=>`\u{1F4CE} ${n}`,removeAttachment:n=>`Remove ${n}`,attachedOnly:"Design from the attached image.",markHint:"Click or tap the part to mark a spot for your next message.",marked:(n,e,t,i)=>`Marked: ${n} at X ${e}, Y ${t}, Z ${i} mm`,removeMark:n=>`Remove the mark on ${n}`,uploading:"Uploading\u2026",stop:"Stop",you:"You",assistant:"Assistant",asks:"The assistant asks",toolResult:n=>`${n||"tool"} result`,working:"Working\u2026",noMessages:n=>`Describe a part to start. The model writes it in ${n}, renders and checks each version in this design's container, and the preview shows the newest one.`,resize:"Resize panes",tabs:{prompt:"Prompt",preview:"Preview",edit:"Edit",views:"Views",checks:"Checks",code:"Code",files:"Files"},version:"Version",versionLabel:(n,e)=>e?`v${n} (newest)`:`v${n}`,viewingOlder:n=>`You are looking at v${n}; your next message tells the model so.`,fit:"Fit",top:"Top",front:"Front",iso:"Iso",viewLabel:n=>`${n} view`,viewport:"3D preview. Drag to rotate, scroll to zoom; arrow keys rotate.",bodies:"Bodies",showBody:n=>`Show ${n}`,noVersion:"No version yet. Each render the model makes appears here as the next version.",loadingVersion:n=>`Loading v${n}\u2026`,rendering:n=>`v${n} has no report.json yet: cadkit is still rendering it, or the render stopped. Showing the STL files it holds.`,renderStopped:n=>`v${n} has no report.json: its render stopped before it finished (an error, or the command's time limit). Showing the STL files it holds; ask the model to render again.`,size:(n,e,t)=>`${n} \xD7 ${e} \xD7 ${t} mm`,volume:n=>`${n} mm\xB3`,mass:n=>`\u2248 ${n} g PLA`,open:"not a closed solid",bodyFailed:n=>`did not render: ${n}`,bodyUnreadable:"could not be shown",noStl:"no STL file",summary:(n,e,t)=>`v${n} \xB7 ${e===1?"1 body":`${e} bodies`}${t===null?"":` \xB7 rendered in ${t} s`}`,noViews:"No view images for this version. The model writes them with cadkit views.",noChecks:"No checks yet: they belong to a version.",viewAlt:n=>`Rendered view ${n}`,checks:{render:"Render",collisions:"Collisions",print:"Print",seconds:n=>`Rendered in ${n} s.`,warnings:n=>`${n} warnings`,echo:n=>`${n} echo lines in report.json.`,asModelled:"Overlaps as modelled",noOverlap:"No overlap between the bodies as modelled.",clash:(n,e,t)=>`${n}: ${e} mm\xB3${t?` at ${t}`:""}`,states:(n,e,t)=>`${n} states checked, ${e==="1"?"1 overlap":`${e} overlaps`}${t===null?"":`, clearance ${t} mm`}.`,stateClash:(n,e,t,i)=>`${n} [${e}]: ${t} ${i} mm\xB3`,more:n=>`\u2026 ${n} more in the file.`,notRun:n=>`Not run for this version (cadkit ${n}).`,unreadable:n=>`${n} could not be read (missing, malformed or over the size limit); open it from Files.`,layout:(n,e)=>`Layout ${n} mm on a ${e} mm bed.`,noProblems:"No print problems: prints without supports on this layout.",problems:"Problems",slicer:"Slicer",sliced:(n,e,t)=>`${n??"?"} g, ${e??"?"}${t?` (${t})`:""}`},editor:{title:"SolidCraft editor",orDraw:"Or draw it yourself in the Edit tab.",size:"The editor downloads about 110 MB each time it opens. One finger turns the view and two zoom it; drawing is easier on a larger screen.",load:"Open the editor",full:"Full window",leaveFull:"Exit full window",starting:"Starting the editor: it downloads about 110 MB\u2026",stopped:n=>`The editor did not start: ${n}.`,notServed:{absent:{title:"The SolidCraft editor is not running.",help:"The assistant can still work on this design. To change it by hand, run this on the host, then try again:",command:"make solidcraft"},stale:{title:"DeerFlow was updated, but its web server was not restarted.",help:"It does not know the editor yet. Start DeerFlow again on the host the way you usually do, for example with this, then try again:",command:"make up"}},opening:n=>`Opening v${n}\u2026`,notOpened:(n,e)=>`v${n} could not be opened here: ${e}`,clean:n=>n===null?"An empty design":`v${n}`,edited:n=>n===null?"Your drawing is not saved":`v${n} with unsaved changes`,sent:"On its way to being the next version",behind:(n,e)=>`${n===null?"Your drawing is not saved":`v${n} with unsaved changes`}; the other tabs show ${e===null?"no version":`v${e}`}`,drop:n=>`Open v${n} instead`,confirmDrop:n=>`Drop your unsaved ${n===null?"drawing":`changes to v${n}`} for good?`,save:"Save as next version",saveHelp:"The design's container renders and checks your changes as the next version. Changes you do not save go with your next message.",saveMessage:"I changed the design by hand in the Edit tab. Make it the next version as it is and tell me what the checks say; change nothing else.",goesAlong:"Your changes in the Edit tab go with your next message.",staysBehind:n=>`The Edit tab holds ${n===null?"an unsaved drawing":`unsaved changes to v${n}`}, which your next message does not carry.`,confirmLeave:"Leave without saving your changes in the Edit tab?"},noCode:n=>`This version has no ${n}.`,codeTooLarge:n=>`${n} is too large to show here; download it from Files.`,noFiles:"No files yet.",download:n=>`Download ${n}`,noNewVersion:"The model answered without making a new version, so the preview did not change.",waitingForAnswer:"The assistant asked a question; answer it below.",lastRun:{none:(n,e)=>`The last run made no new version: nothing was rendered into ${n}, so ${e===null?"there is nothing to preview":`the preview still shows v${e}`}, whatever its answer says.`,added:n=>`The last run made no new version; it added these files to ${n.map(e=>`v${e}`).join(", ")}:`,stopped:n=>ef($g,n),stray:(n,e)=>`It rendered into ${n}/v${e}, which this page does not show.`,wrote:"Files it wrote under /mnt/user-data/outputs:",more:n=>`\u2026 and ${n} more.`,wroteNothing:"It wrote no file under /mnt/user-data/outputs; its commands are under \u201Cbash result\u201D in the conversation.",partial:"Only part of /mnt/user-data/outputs was searched.",unlisted:"The files under /mnt/user-data/outputs could not be listed."},container:{title:"The Designs page needs the CAD container.",body:"Each design runs OpenSCAD, the checks and the slicer in its own sandbox container, and this DeerFlow does not run sandbox containers. On the host, run:",commands:jd,after:"then restart the Gateway. The CAD image builds itself on that start, in the background."},errors:{busy:"A run is active on this design. Wait for it or stop it.",action:"The request failed. Try again.",attach:"The images could not be attached. Try again.",edits:"Your changes in the Edit tab could not be sent, so nothing was. Try again.",attachRefused:n=>`Only images can be attached, up to ${n} per message.`,unreadable:n=>`${n} could not be read as an image.`,webgl:"This browser could not start the 3D preview.",stream:"Lost the live stream; the result appears when the run ends.",history:"Some messages could not be loaded. Nothing shown was lost.",export:"The export failed. Try again.",clear:"Some logs could not be cleared. Try again.",list:"The design's files could not be listed.",noFiles:"This DeerFlow version cannot show a design's files. Update DeerFlow to see the versions.",accountChanged:"Another account signed in on this browser, so this page no longer follows the run. Reload the page."},runEnded:{error:"The run failed.",interrupted:"The run was stopped.",capped:"The run reached its step limit before it finished.",cappedAt:n=>`The run reached its step limit (${n} steps) before it finished.`,kept:"What it rendered so far is kept. Send a message to continue where it stopped.",continue:"Send a message to continue where it stopped."}},Zg={...Nc,designs:"\u8BBE\u8BA1",newDesign:"\u65B0\u5EFA\u8BBE\u8BA1",pickLanguage:"\u65B0\u8BBE\u8BA1\u4F7F\u7528\u7684\u8BED\u8A00",languageHelp:{openscad:"OpenSCAD \u4E0E BOSL2\uFF1A\u6E32\u67D3\u5FEB\uFF0C\u751F\u6210\u7F51\u683C\u3002",cadquery:"CadQuery\uFF1A\u771F\u6B63\u7684\u5706\u89D2\u548C\u53EF\u7F16\u8F91\u7684 STEP\uFF1B\u6E32\u67D3\u8F83\u6162\u3002",solidcraft:"SolidCraft\uFF1A\u7CBE\u786E\u5B9E\u4F53\u548C STEP\uFF0C\u5E76\u53EF\u5728\u6D4F\u89C8\u5668\u4E2D\u624B\u52A8\u4FEE\u6539\u8BBE\u8BA1\u3002"},languageOf:n=>`\u4F7F\u7528 ${n} \u7F16\u5199`,untitled:"\u672A\u547D\u540D\u8BBE\u8BA1",trash:"\u56DE\u6536\u7AD9",library:"\u8D44\u6599\u5E93",libraryNote:"\u5F00\u542F\u4E86\u201C\u8BE6\u7EC6\u65E5\u5FD7\u201D\u7684\u8BBE\u8BA1\u4F1A\u5B8C\u6574\u8BB0\u5F55\u5176\u8FD0\u884C\u4E2D\u7684\u6BCF\u6B21\u6A21\u578B\u8C03\u7528\u3002\u52FE\u9009\u8BBE\u8BA1\u5E76\u5BFC\u51FA\u65E5\u5FD7\uFF0C\u4F8B\u5982\u7528\u8F83\u5927\u6A21\u578B\u7684\u8FD0\u884C\u6765\u5FAE\u8C03\u8F83\u5C0F\u7684\u6A21\u578B\u3002\u6587\u4EF6\u5728\u6B64\u6D4F\u89C8\u5668\u4E2D\u751F\u6210\u3002",emptyLibrary:"\u8FD8\u6CA1\u6709\u8BBE\u8BA1\u3002",selectAll:"\u5168\u9009",selection:(n,e)=>n?`\u5DF2\u9009 ${n} \u4E2A \xB7 \u65E5\u5FD7\u7EA6 ${e}`:"\u672A\u9009\u62E9",logStats:(n,e,t,i,s)=>[`${n} \u6B21\u8FD0\u884C`,e,t,i&&`\u53D8\u4F53\uFF1A${i}`,s&&`\u7CFB\u5217\uFF1A${s}`].filter(Boolean).join(" \xB7 "),noLog:"\u6CA1\u6709\u8BE6\u7EC6\u65E5\u5FD7",logOnNoRuns:"\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u5F00\u542F \xB7 \u5C1A\u65E0\u8FD0\u884C\u8BB0\u5F55",logFull:"\u65E5\u5FD7\u5DF2\u6EE1\uFF1A\u65B0\u7684\u8C03\u7528\u53EA\u8BA1\u6570\u3001\u4E0D\u4FDD\u5B58\u3002\u6E05\u9664\u65E5\u5FD7\uFF08\u5305\u62EC\u56DE\u6536\u7AD9\u4E2D\u7684\uFF09\u540E\u53EF\u7EE7\u7EED\u8BB0\u5F55\u3002",trashLogs:"\u56DE\u6536\u7AD9\u4E2D\u8BBE\u8BA1\u7684\u65E5\u5FD7",trashLogsNote:"\u5728\u6E05\u9664\u65E5\u5FD7\u6216\u6C38\u4E45\u5220\u9664\u8BBE\u8BA1\u4E4B\u524D\uFF0C\u8FD9\u4E9B\u65E5\u5FD7\u4ECD\u5360\u7528\u4F60\u7684\u65E5\u5FD7\u7A7A\u95F4\u3002",clearLog:"\u6E05\u9664\u65E5\u5FD7",format:"\u683C\u5F0F",formats:{markdown:"Markdown (.md)",openai:"OpenAI \u5BF9\u8BDD JSONL",sharegpt:"ShareGPT JSONL\uFF08LLaMA-Factory\uFF09"},includeReasoning:"\u5305\u542B\u63A8\u7406\u8FC7\u7A0B",redactSecrets:"\u9690\u53BB\u5BC6\u94A5",onlyVersions:"\u4EC5\u751F\u6210\u4E86\u7248\u672C\u7684\u8FD0\u884C",onlyFinished:"\u4EC5\u5DF2\u5B8C\u6210\u7684\u8FD0\u884C",answeredBy:"\u56DE\u7B54\u6A21\u578B",anyModel:"\u4EFB\u610F\u6A21\u578B",toldAs:"\u53D8\u4F53\u6216\u7CFB\u5217",anyTold:"\u4EFB\u610F",told:{variants:"\u53D8\u4F53",families:"\u7CFB\u5217"},exportLogs:"\u5BFC\u51FA",cancel:"\u53D6\u6D88",listingRuns:"\u6B63\u5728\u5217\u51FA\u8BB0\u5F55\u7684\u8FD0\u884C\u2026",exporting:(n,e)=>`\u6B63\u5728\u5BFC\u51FA\u7B2C ${n} / ${e} \u6B21\u8FD0\u884C\u2026`,exported:(n,e,t=0,i=0)=>`\u5DF2\u5F00\u59CB\u4E0B\u8F7D\uFF1A${n}\uFF08${e} \u6B21\u8FD0\u884C\uFF09\u3002${t?`\u53E6\u6709 ${t} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u56E0\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\u3001\u6CA1\u6709\u5B8C\u6574\u4FDD\u5B58\u7684\u8C03\u7528\uFF0C\u672A\u751F\u6210\u4EFB\u4F55\u884C\u3002`:""}${i?`\u53E6\u6709 ${i} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u6CA1\u6709\u53EF\u7528\u4E8E\u8BAD\u7EC3\u7684\u6A21\u578B\u56DE\u7B54\uFF0C\u672A\u751F\u6210\u4EFB\u4F55\u884C\u3002`:""}`,exportEmpty:"\u6CA1\u6709\u7B26\u5408\u9009\u9879\u7684\u8FD0\u884C\uFF0C\u672A\u5BFC\u51FA\u4EFB\u4F55\u5185\u5BB9\u3002",exportUnstored:(n,e=0)=>`\u672A\u5BFC\u51FA\u4EFB\u4F55\u5185\u5BB9\uFF1A${[n&&`${n} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u56E0\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\uFF0C\u6CA1\u6709\u5B8C\u6574\u4FDD\u5B58\u7684\u8C03\u7528`,e&&`${e} \u6B21\u7B26\u5408\u6761\u4EF6\u7684\u8FD0\u884C\u6CA1\u6709\u53EF\u7528\u4E8E\u8BAD\u7EC3\u7684\u6A21\u578B\u56DE\u7B54`].filter(Boolean).join("\uFF1B")}\u3002Markdown \u4ECD\u4F1A\u5217\u51FA\u5B83\u4EEC\u3002`,exportCancelled:"\u5BFC\u51FA\u5DF2\u53D6\u6D88\u3002",clearLogs:"\u6E05\u9664\u65E5\u5FD7",confirmClear:(n,e)=>`\u8981\u5F7B\u5E95\u5220\u9664${e?`\u201C${e}\u201D`:` ${n} \u4E2A\u8BBE\u8BA1`}\u7684\u8BE6\u7EC6\u65E5\u5FD7\u5417\uFF1F\u6240\u6709\u8BB0\u5F55\u7684\u8FD0\u884C\u90FD\u4F1A\u88AB\u5220\u9664\uFF1B\u201C\u8BE6\u7EC6\u65E5\u5FD7\u201D\u5F00\u5173\u4FDD\u6301\u539F\u6837\u3002`,clearing:"\u6B63\u5728\u6E05\u9664\u65E5\u5FD7\u2026",cleared:n=>n===1?"\u65E5\u5FD7\u5DF2\u6E05\u9664\u3002":`\u5DF2\u6E05\u9664 ${n} \u4E2A\u8BBE\u8BA1\u7684\u65E5\u5FD7\u3002`,detailed:"\u8BE6\u7EC6\u65E5\u5FD7",detailedHelp:"\u5B8C\u6574\u8BB0\u5F55\u6B64\u8BBE\u8BA1\u8FD0\u884C\u4E2D\u7684\u6BCF\u6B21\u6A21\u578B\u8C03\u7528\uFF08\u63D0\u793A\u3001\u63A8\u7406\u3001\u5DE5\u5177\u8C03\u7528\u548C\u7ED3\u679C\uFF09\uFF0C\u4EE5\u4FBF\u5728\u8D44\u6599\u5E93\u4E2D\u5BFC\u51FA\u3002",flashHint:"\u95EA\u901F\u6A21\u5F0F\u4E0D\u8BB0\u5F55\u63A8\u7406\u8FC7\u7A0B\uFF1B\u8BF7\u9009\u62E9\u601D\u8003\u6216 Pro",logFullHint:"\u8BE6\u7EC6\u65E5\u5FD7\u5DF2\u6EE1\uFF1A\u65B0\u7684\u8C03\u7528\u4E0D\u4F1A\u88AB\u8BB0\u5F55\u3002\u5728\u8D44\u6599\u5E93\u4E2D\u6E05\u9664\u65E5\u5FD7\u540E\u53EF\u7EE7\u7EED\u8BB0\u5F55\u3002",showEarlier:"\u663E\u793A\u66F4\u65E9\u7684\u6D88\u606F",loadingEarlier:"\u6B63\u5728\u52A0\u8F7D\u66F4\u65E9\u7684\u6D88\u606F\u2026",retry:"\u91CD\u8BD5",shortened:"\u6B64\u5904\u5DF2\u622A\u65AD\u3002",backToDesigns:"\u8BBE\u8BA1",rename:"\u91CD\u547D\u540D",renamePrompt:"\u8BBE\u8BA1\u540D\u79F0",delete:"\u5220\u9664",restore:"\u6062\u590D",purge:"\u6C38\u4E45\u5220\u9664",confirmPurge:n=>`\u6C38\u4E45\u5220\u9664\u201C${n}\u201D\u53CA\u5176\u6240\u6709\u7248\u672C\uFF1F`,emptyList:"\u8FD8\u6CA1\u6709\u8BBE\u8BA1\u3002\u65B0\u5EFA\u4E00\u4E2A\uFF0C\u63CF\u8FF0\u4F60\u9700\u8981\u7684\u96F6\u4EF6\u3002",emptyTrash:"\u56DE\u6536\u7AD9\u662F\u7A7A\u7684\u3002",noRender:"\u8FD8\u6CA1\u6709\u6E32\u67D3",loading:"\u52A0\u8F7D\u4E2D\u2026",conversation:"\u5BF9\u8BDD",promptPlaceholder:"\u63CF\u8FF0\u96F6\u4EF6\uFF0C\u6216\u4F60\u60F3\u505A\u7684\u4FEE\u6539\u2026",send:"\u53D1\u9001",steps:"\u6B65\u6570\u4E0A\u9650",stepsHelp:n=>`\u6BCF\u6761\u6D88\u606F\u7EA6 ${n} \u8F6E\u6A21\u578B\u8C03\u7528\u3002Double Plus Ultracode \u6CA1\u6709\u4E0A\u9650\u3002`,stepsInvalid:(n,e)=>`\u6B65\u6570\u4E0A\u9650\u987B\u4E3A ${n} \u5230 ${e} \u4E4B\u95F4\u7684\u6574\u6570\u3002`,attach:"\u9644\u52A0\u56FE\u7247",attachHelp:n=>`\u9644\u52A0\u8349\u56FE\u6216\u7167\u7247\uFF0C\u6BCF\u6761\u6D88\u606F\u6700\u591A ${n} \u5F20\u3002\u4E5F\u53EF\u4EE5\u7C98\u8D34\u6216\u62D6\u653E\u5230\u8FD9\u91CC\u3002`,attachments:"\u5DF2\u9644\u52A0\u7684\u56FE\u7247",attached:n=>`\u{1F4CE} ${n}`,removeAttachment:n=>`\u79FB\u9664 ${n}`,attachedOnly:"\u6839\u636E\u9644\u52A0\u7684\u56FE\u7247\u8BBE\u8BA1\u3002",markHint:"\u70B9\u51FB\u6216\u8F7B\u89E6\u96F6\u4EF6\uFF0C\u4E3A\u4F60\u7684\u4E0B\u4E00\u6761\u6D88\u606F\u6807\u8BB0\u4E00\u4E2A\u4F4D\u7F6E\u3002",marked:(n,e,t,i)=>`\u5DF2\u6807\u8BB0\uFF1A${n}\uFF0CX ${e}\u3001Y ${t}\u3001Z ${i} mm`,removeMark:n=>`\u79FB\u9664 ${n} \u4E0A\u7684\u6807\u8BB0`,uploading:"\u4E0A\u4F20\u4E2D\u2026",stop:"\u505C\u6B62",you:"\u4F60",assistant:"\u52A9\u624B",asks:"\u52A9\u624B\u63D0\u95EE",toolResult:n=>`${n||"\u5DE5\u5177"} \u7ED3\u679C`,working:"\u5904\u7406\u4E2D\u2026",noMessages:n=>`\u63CF\u8FF0\u4E00\u4E2A\u96F6\u4EF6\u5373\u53EF\u5F00\u59CB\u3002\u6A21\u578B\u7528 ${n} \u7F16\u5199\uFF0C\u5728\u6B64\u8BBE\u8BA1\u7684\u5BB9\u5668\u4E2D\u6E32\u67D3\u5E76\u68C0\u67E5\u6BCF\u4E2A\u7248\u672C\uFF0C\u9884\u89C8\u663E\u793A\u6700\u65B0\u7248\u672C\u3002`,resize:"\u8C03\u6574\u7A97\u683C\u5927\u5C0F",tabs:{prompt:"\u5BF9\u8BDD",preview:"\u9884\u89C8",edit:"\u7F16\u8F91",views:"\u89C6\u56FE",checks:"\u68C0\u67E5",code:"\u4EE3\u7801",files:"\u6587\u4EF6"},version:"\u7248\u672C",versionLabel:(n,e)=>e?`v${n}\uFF08\u6700\u65B0\uFF09`:`v${n}`,viewingOlder:n=>`\u4F60\u6B63\u5728\u67E5\u770B v${n}\uFF1B\u4F60\u7684\u4E0B\u4E00\u6761\u6D88\u606F\u4F1A\u544A\u8BC9\u6A21\u578B\u3002`,fit:"\u9002\u5E94",top:"\u4FEF\u89C6",front:"\u524D\u89C6",iso:"\u7B49\u8F74",viewLabel:n=>`${n}\u89C6\u56FE`,viewport:"3D \u9884\u89C8\u3002\u62D6\u52A8\u65CB\u8F6C\uFF0C\u6EDA\u8F6E\u7F29\u653E\uFF1B\u65B9\u5411\u952E\u65CB\u8F6C\u3002",bodies:"\u90E8\u4EF6",showBody:n=>`\u663E\u793A ${n}`,noVersion:"\u8FD8\u6CA1\u6709\u7248\u672C\u3002\u6A21\u578B\u7684\u6BCF\u6B21\u6E32\u67D3\u90FD\u4F1A\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\u663E\u793A\u5728\u8FD9\u91CC\u3002",loadingVersion:n=>`\u6B63\u5728\u52A0\u8F7D v${n}\u2026`,rendering:n=>`v${n} \u8FD8\u6CA1\u6709 report.json\uFF1Acadkit \u4ECD\u5728\u6E32\u67D3\uFF0C\u6216\u6E32\u67D3\u5DF2\u4E2D\u6B62\u3002\u663E\u793A\u5176\u4E2D\u5DF2\u6709\u7684 STL \u6587\u4EF6\u3002`,renderStopped:n=>`v${n} \u6CA1\u6709 report.json\uFF1A\u6E32\u67D3\u5728\u5B8C\u6210\u524D\u5C31\u505C\u6B62\u4E86\uFF08\u51FA\u9519\uFF0C\u6216\u547D\u4EE4\u8D85\u65F6\uFF09\u3002\u663E\u793A\u5176\u4E2D\u5DF2\u6709\u7684 STL \u6587\u4EF6\uFF1B\u8BF7\u8BA9\u6A21\u578B\u91CD\u65B0\u6E32\u67D3\u3002`,mass:n=>`\u2248 ${n} g PLA`,open:"\u4E0D\u662F\u5C01\u95ED\u5B9E\u4F53",bodyFailed:n=>`\u672A\u80FD\u6E32\u67D3\uFF1A${n}`,bodyUnreadable:"\u65E0\u6CD5\u663E\u793A",noStl:"\u6CA1\u6709 STL \u6587\u4EF6",summary:(n,e,t)=>`v${n} \xB7 ${e} \u4E2A\u90E8\u4EF6${t===null?"":` \xB7 \u6E32\u67D3\u7528\u65F6 ${t} \u79D2`}`,noViews:"\u6B64\u7248\u672C\u6CA1\u6709\u89C6\u56FE\u56FE\u7247\u3002\u6A21\u578B\u7528 cadkit views \u751F\u6210\u3002",noChecks:"\u8FD8\u6CA1\u6709\u68C0\u67E5\u7ED3\u679C\uFF1A\u68C0\u67E5\u5C5E\u4E8E\u67D0\u4E2A\u7248\u672C\u3002",viewAlt:n=>`\u6E32\u67D3\u89C6\u56FE ${n}`,checks:{...Nc.checks,render:"\u6E32\u67D3",collisions:"\u78B0\u649E",print:"\u6253\u5370",seconds:n=>`\u6E32\u67D3\u7528\u65F6 ${n} \u79D2\u3002`,warnings:n=>`${n} \u8B66\u544A`,echo:n=>`report.json \u4E2D\u6709 ${n} \u884C echo \u8F93\u51FA\u3002`,asModelled:"\u5EFA\u6A21\u72B6\u6001\u4E0B\u7684\u91CD\u53E0",noOverlap:"\u5EFA\u6A21\u72B6\u6001\u4E0B\u5404\u90E8\u4EF6\u4E4B\u95F4\u6CA1\u6709\u91CD\u53E0\u3002",states:(n,e,t)=>`\u68C0\u67E5\u4E86 ${n} \u4E2A\u72B6\u6001\uFF0C${e} \u5904\u91CD\u53E0${t===null?"":`\uFF0C\u95F4\u9699 ${t} mm`}\u3002`,more:n=>`\u2026 \u6587\u4EF6\u4E2D\u8FD8\u6709 ${n} \u6761\u3002`,notRun:n=>`\u6B64\u7248\u672C\u672A\u8FD0\u884C\uFF08cadkit ${n}\uFF09\u3002`,unreadable:n=>`\u65E0\u6CD5\u8BFB\u53D6 ${n}\uFF08\u7F3A\u5931\u3001\u683C\u5F0F\u9519\u8BEF\u6216\u8D85\u8FC7\u5927\u5C0F\u9650\u5236\uFF09\uFF1B\u8BF7\u4ECE\u201C\u6587\u4EF6\u201D\u4E2D\u6253\u5F00\u3002`,layout:(n,e)=>`\u5E03\u5C40 ${n} mm\uFF0C\u6253\u5370\u5E8A ${e} mm\u3002`,noProblems:"\u6CA1\u6709\u6253\u5370\u95EE\u9898\uFF1A\u6B64\u5E03\u5C40\u65E0\u9700\u652F\u6491\u5373\u53EF\u6253\u5370\u3002",problems:"\u95EE\u9898",slicer:"\u5207\u7247"},editor:{title:"SolidCraft \u7F16\u8F91\u5668",orDraw:"\u4E5F\u53EF\u4EE5\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u81EA\u5DF1\u7ED8\u5236\u3002",size:"\u7F16\u8F91\u5668\u6BCF\u6B21\u6253\u5F00\u90FD\u4F1A\u4E0B\u8F7D\u7EA6 110 MB\u3002\u5355\u6307\u65CB\u8F6C\u89C6\u56FE\uFF0C\u53CC\u6307\u7F29\u653E\uFF1B\u5728\u8F83\u5927\u7684\u5C4F\u5E55\u4E0A\u7ED8\u5236\u66F4\u65B9\u4FBF\u3002",load:"\u6253\u5F00\u7F16\u8F91\u5668",full:"\u94FA\u6EE1\u7A97\u53E3",leaveFull:"\u9000\u51FA\u94FA\u6EE1\u7A97\u53E3",starting:"\u6B63\u5728\u542F\u52A8\u7F16\u8F91\u5668\uFF1A\u9700\u8981\u4E0B\u8F7D\u7EA6 110 MB\u2026\u2026",stopped:n=>`\u7F16\u8F91\u5668\u672A\u80FD\u542F\u52A8\uFF1A${n}\u3002`,notServed:{absent:{title:"SolidCraft \u7F16\u8F91\u5668\u6CA1\u6709\u8FD0\u884C\u3002",help:"\u52A9\u624B\u4ECD\u53EF\u5904\u7406\u6B64\u8BBE\u8BA1\u3002\u82E5\u8981\u624B\u52A8\u4FEE\u6539\uFF0C\u8BF7\u5728\u4E3B\u673A\u4E0A\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF0C\u7136\u540E\u91CD\u8BD5\uFF1A",command:"make solidcraft"},stale:{title:"DeerFlow \u5DF2\u66F4\u65B0\uFF0C\u4F46\u5176 Web \u670D\u52A1\u5668\u5C1A\u672A\u91CD\u542F\u3002",help:"\u5B83\u8FD8\u4E0D\u8BA4\u8BC6\u7F16\u8F91\u5668\u3002\u8BF7\u5728\u4E3B\u673A\u4E0A\u6309\u5E73\u65F6\u7684\u65B9\u5F0F\u91CD\u65B0\u542F\u52A8 DeerFlow\uFF0C\u4F8B\u5982\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF0C\u7136\u540E\u91CD\u8BD5\uFF1A",command:"make up"}},opening:n=>`\u6B63\u5728\u6253\u5F00 v${n}\u2026\u2026`,notOpened:(n,e)=>`\u65E0\u6CD5\u5728\u6B64\u6253\u5F00 v${n}\uFF1A${e}`,clean:n=>n===null?"\u7A7A\u767D\u8BBE\u8BA1":`v${n}`,edited:n=>n===null?"\u7ED8\u5236\u5185\u5BB9\u5C1A\u672A\u4FDD\u5B58":`v${n}\uFF0C\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539`,sent:"\u6B63\u5728\u6210\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C",behind:(n,e)=>`${n===null?"\u7ED8\u5236\u5185\u5BB9\u5C1A\u672A\u4FDD\u5B58":`v${n}\uFF0C\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539`}\uFF1B\u5176\u4ED6\u6807\u7B7E\u663E\u793A${e===null?"\u5C1A\u65E0\u7248\u672C":` v${e}`}`,drop:n=>`\u6539\u4E3A\u6253\u5F00 v${n}`,confirmDrop:n=>`\u6C38\u4E45\u653E\u5F03${n===null?"\u672A\u4FDD\u5B58\u7684\u7ED8\u5236\u5185\u5BB9":`\u5BF9 v${n} \u7684\u672A\u4FDD\u5B58\u66F4\u6539`}\uFF1F`,save:"\u4FDD\u5B58\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C",saveHelp:"\u8BBE\u8BA1\u7684\u5BB9\u5668\u4F1A\u6E32\u67D3\u5E76\u68C0\u67E5\u4F60\u7684\u66F4\u6539\uFF0C\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\u3002\u672A\u4FDD\u5B58\u7684\u66F4\u6539\u4F1A\u968F\u4E0B\u4E00\u6761\u6D88\u606F\u4E00\u8D77\u53D1\u9001\u3002",saveMessage:"\u6211\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u624B\u52A8\u4FEE\u6539\u4E86\u8BBE\u8BA1\u3002\u8BF7\u6309\u539F\u6837\u628A\u5B83\u4F5C\u4E3A\u4E0B\u4E00\u4E2A\u7248\u672C\uFF0C\u5E76\u544A\u8BC9\u6211\u68C0\u67E5\u7ED3\u679C\uFF1B\u4E0D\u8981\u6539\u52A8\u5176\u4ED6\u5185\u5BB9\u3002",goesAlong:"\u4F60\u5728\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\u4F1A\u968F\u4E0B\u4E00\u6761\u6D88\u606F\u4E00\u8D77\u53D1\u9001\u3002",staysBehind:n=>`\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u6709${n===null?"\u672A\u4FDD\u5B58\u7684\u7ED8\u5236\u5185\u5BB9":`\u5BF9 v${n} \u7684\u672A\u4FDD\u5B58\u66F4\u6539`}\uFF0C\u4E0B\u4E00\u6761\u6D88\u606F\u4E0D\u4F1A\u5305\u542B\u5B83\u3002`,confirmLeave:"\u79BB\u5F00\u800C\u4E0D\u4FDD\u5B58\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\uFF1F"},noCode:n=>`\u6B64\u7248\u672C\u6CA1\u6709 ${n}\u3002`,codeTooLarge:n=>`${n} \u592A\u5927\uFF0C\u65E0\u6CD5\u5728\u6B64\u663E\u793A\uFF1B\u8BF7\u4ECE\u201C\u6587\u4EF6\u201D\u4E0B\u8F7D\u3002`,noFiles:"\u8FD8\u6CA1\u6709\u6587\u4EF6\u3002",download:n=>`\u4E0B\u8F7D ${n}`,noNewVersion:"\u6A21\u578B\u8FD9\u6B21\u56DE\u7B54\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF0C\u6240\u4EE5\u9884\u89C8\u6CA1\u6709\u53D8\u5316\u3002",waitingForAnswer:"\u52A9\u624B\u63D0\u4E86\u4E00\u4E2A\u95EE\u9898\uFF0C\u8BF7\u5728\u4E0B\u65B9\u56DE\u7B54\u3002",lastRun:{none:(n,e)=>`\u4E0A\u6B21\u8FD0\u884C\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF1A\u6CA1\u6709\u4EFB\u4F55\u6E32\u67D3\u7ED3\u679C\u5199\u5165 ${n}\uFF0C\u6240\u4EE5\u65E0\u8BBA\u56DE\u7B54\u600E\u4E48\u8BF4\uFF0C${e===null?"\u90FD\u6CA1\u6709\u53EF\u9884\u89C8\u7684\u5185\u5BB9":`\u9884\u89C8\u4ECD\u662F v${e}`}\u3002`,added:n=>`\u4E0A\u6B21\u8FD0\u884C\u6CA1\u6709\u751F\u6210\u65B0\u7248\u672C\uFF1B\u5B83\u5411 ${n.map(e=>`v${e}`).join("\u3001")} \u6DFB\u52A0\u4E86\u8FD9\u4E9B\u6587\u4EF6\uFF1A`,stopped:n=>ef(Qd,n),stray:(n,e)=>`\u5B83\u6E32\u67D3\u5230\u4E86 ${n}/v${e}\uFF0C\u6B64\u9875\u9762\u4E0D\u663E\u793A\u8BE5\u6587\u4EF6\u5939\u3002`,wrote:"\u5B83\u5728 /mnt/user-data/outputs \u4E0B\u5199\u5165\u7684\u6587\u4EF6\uFF1A",more:n=>`\u2026 \u8FD8\u6709 ${n} \u4E2A\u3002`,wroteNothing:"\u5B83\u6CA1\u6709\u5728 /mnt/user-data/outputs \u4E0B\u5199\u5165\u4EFB\u4F55\u6587\u4EF6\uFF1B\u5B83\u8FD0\u884C\u7684\u547D\u4EE4\u5728\u5BF9\u8BDD\u4E2D\u7684\u201Cbash \u7ED3\u679C\u201D\u91CC\u3002",partial:"\u53EA\u641C\u7D22\u4E86 /mnt/user-data/outputs \u7684\u4E00\u90E8\u5206\u3002",unlisted:"\u65E0\u6CD5\u5217\u51FA /mnt/user-data/outputs \u4E0B\u7684\u6587\u4EF6\u3002"},container:{title:"\u8BBE\u8BA1\u9875\u9762\u9700\u8981 CAD \u5BB9\u5668\u3002",body:"\u6BCF\u4E2A\u8BBE\u8BA1\u5728\u81EA\u5DF1\u7684\u6C99\u7BB1\u5BB9\u5668\u4E2D\u8FD0\u884C OpenSCAD\u3001\u68C0\u67E5\u548C\u5207\u7247\uFF0C\u800C\u6B64 DeerFlow \u6CA1\u6709\u8FD0\u884C\u6C99\u7BB1\u5BB9\u5668\u3002\u8BF7\u5728\u4E3B\u673A\u4E0A\u8FD0\u884C\uFF1A",commands:jd,after:"\u7136\u540E\u91CD\u542F Gateway\u3002CAD \u955C\u50CF\u4F1A\u5728\u542F\u52A8\u65F6\u4E8E\u540E\u53F0\u81EA\u52A8\u6784\u5EFA\u3002"},errors:{busy:"\u6B64\u8BBE\u8BA1\u6709\u6B63\u5728\u8FDB\u884C\u7684\u8FD0\u884C\u3002\u8BF7\u7B49\u5F85\u6216\u505C\u6B62\u5B83\u3002",action:"\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",attach:"\u65E0\u6CD5\u9644\u52A0\u56FE\u7247\uFF0C\u8BF7\u91CD\u8BD5\u3002",edits:"\u201C\u7F16\u8F91\u201D\u6807\u7B7E\u4E2D\u7684\u66F4\u6539\u65E0\u6CD5\u53D1\u9001\uFF0C\u56E0\u6B64\u4EC0\u4E48\u90FD\u6CA1\u6709\u53D1\u9001\u3002\u8BF7\u91CD\u8BD5\u3002",attachRefused:n=>`\u53EA\u80FD\u9644\u52A0\u56FE\u7247\uFF0C\u6BCF\u6761\u6D88\u606F\u6700\u591A ${n} \u5F20\u3002`,unreadable:n=>`\u65E0\u6CD5\u5C06 ${n} \u8BFB\u53D6\u4E3A\u56FE\u7247\u3002`,webgl:"\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u542F\u52A8 3D \u9884\u89C8\u3002",stream:"\u5B9E\u65F6\u6D41\u5DF2\u65AD\u5F00\uFF1B\u8FD0\u884C\u7ED3\u675F\u540E\u4F1A\u663E\u793A\u7ED3\u679C\u3002",history:"\u90E8\u5206\u6D88\u606F\u65E0\u6CD5\u52A0\u8F7D\u3002\u5DF2\u663E\u793A\u7684\u5185\u5BB9\u6CA1\u6709\u4E22\u5931\u3002",export:"\u5BFC\u51FA\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",clear:"\u90E8\u5206\u65E5\u5FD7\u65E0\u6CD5\u6E05\u9664\uFF0C\u8BF7\u91CD\u8BD5\u3002",list:"\u65E0\u6CD5\u5217\u51FA\u6B64\u8BBE\u8BA1\u7684\u6587\u4EF6\u3002",noFiles:"\u6B64 DeerFlow \u7248\u672C\u65E0\u6CD5\u663E\u793A\u8BBE\u8BA1\u7684\u6587\u4EF6\u3002\u8BF7\u66F4\u65B0 DeerFlow \u4EE5\u67E5\u770B\u7248\u672C\u3002",accountChanged:"\u6B64\u6D4F\u89C8\u5668\u4E0A\u767B\u5F55\u4E86\u53E6\u4E00\u4E2A\u8D26\u53F7\uFF0C\u6B64\u9875\u9762\u4E0D\u518D\u8DDF\u8E2A\u8FD9\u6B21\u8FD0\u884C\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u9875\u9762\u3002"},runEnded:{error:"\u8FD0\u884C\u5931\u8D25\u3002",interrupted:"\u8FD0\u884C\u5DF2\u505C\u6B62\u3002",capped:"\u8FD0\u884C\u5728\u5B8C\u6210\u4E4B\u524D\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\u3002",cappedAt:n=>`\u8FD0\u884C\u5728\u5B8C\u6210\u4E4B\u524D\u8FBE\u5230\u4E86\u6B65\u6570\u4E0A\u9650\uFF08${n} \u6B65\uFF09\u3002`,kept:"\u5B83\u5230\u76EE\u524D\u4E3A\u6B62\u6E32\u67D3\u7684\u5185\u5BB9\u90FD\u5DF2\u4FDD\u7559\u3002\u53D1\u9001\u4E00\u6761\u6D88\u606F\uFF0C\u8BA9\u5B83\u4ECE\u505C\u4E0B\u7684\u5730\u65B9\u7EE7\u7EED\u3002",continue:"\u53D1\u9001\u4E00\u6761\u6D88\u606F\uFF0C\u8BA9\u5B83\u4ECE\u505C\u4E0B\u7684\u5730\u65B9\u7EE7\u7EED\u3002"}};function tf(n){return/^zh\b/i.test(n??"")?Zg:Nc}var qi={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Yi={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},Uf=0,uh=1,Of=2;var jr=1,Ff=2,Qs=3,Zi=0,_n=1,Fn=2,us=0,er=1,dh=2,fh=3,ph=4,Bf=5;var ds=100,kf=101,zf=102,Vf=103,Gf=104,Hf=200,Wf=201,Xf=202,$f=203,mh=204,gh=205,qf=206,Yf=207,Zf=208,Jf=209,Kf=210,jf=211,Qf=212,ep=213,tp=214,ua=0,da=1,fa=2,Vs=3,pa=4,ma=5,ga=6,_a=7,_h=0,np=1,ip=2,ci=0,xh=1,yh=2,vh=3,bh=4,Sh=5,Mh=6,wh=7;var Ah=300,fs=301,tr=302,Xa=303,$a=304,xa=1e3,oi=1001,ya=1002,Yt=1003,sp=1004;var Qr=1005;var mn=1006,qa=1007;var Ei=1008;var vn=1009,Eh=1010,Th=1011,nr=1012,Ya=1013,Yn=1014,Zn=1015,Jn=1016,Za=1017,Ja=1018,ps=1020,Rh=35902,Ch=35899,Ph=1021,Ih=1022,Kn=1023,Si=1026,Ti=1027,Lh=1028,Ka=1029,Ji=1030,ja=1031;var Qa=1033,eo=33776,to=33777,no=33778,io=33779,el=35840,tl=35841,nl=35842,il=35843,sl=36196,rl=37492,ol=37496,al=37488,ll=37489,so=37490,cl=37491,hl=37808,ul=37809,dl=37810,fl=37811,pl=37812,ml=37813,gl=37814,_l=37815,xl=37816,yl=37817,vl=37818,bl=37819,Sl=37820,Ml=37821,wl=36492,Al=36494,El=36495,Tl=36283,Rl=36284,ro=36285,Cl=36286;var Rr=2300,va=2301,ca=2302,nh=2303,ih=2400,sh=2401,rh=2402;var rp=3200;var Pl=0,op=1,Ri="",sn="srgb",Cr="srgb-linear",Pr="linear",dt="srgb";var ha=7680;var ap=519,lp=512,cp=513,hp=514,Dh=515,up=516,dp=517,Nh=518,Uh=519,fp=35044;var Oh="300 es",Un=2e3,Gs=2001;function Jg(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Kg(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}function Ir(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function pp(){let n=Ir("canvas");return n.style.display="block",n}var nf={},Hs=null;function Fh(...n){let e="THREE."+n.shift();Hs?Hs("log",e,...n):console.log(e,...n)}function mp(n){let e=n[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=n[1];t&&t.isStackTrace?n[0]+=" "+t.getLocation():n[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return n}function ze(...n){n=mp(n);let e="THREE."+n.shift();if(Hs)Hs("warn",e,...n);else{let t=n[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...n)}}function Xe(...n){n=mp(n);let e="THREE."+n.shift();if(Hs)Hs("error",e,...n);else{let t=n[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...n)}}function Ar(...n){let e=n.join(" ");e in nf||(nf[e]=!0,ze(...n))}function gp(n,e,t){return new Promise(function(i,s){function r(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:i()}}setTimeout(r,t)})}var _p={[ua]:ua,[fa]:ga,[pa]:pa,[Vs]:ma,[da]:da,[ga]:fa,[_a]:_a,[ma]:Vs},qn=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){let i=this._listeners;return i===void 0?!1:i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){let i=this._listeners;if(i===void 0)return;let s=i[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let i=t[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},tn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],sf=1234567,Er=Math.PI/180,Ws=180/Math.PI;function ir(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(tn[n&255]+tn[n>>8&255]+tn[n>>16&255]+tn[n>>24&255]+"-"+tn[e&255]+tn[e>>8&255]+"-"+tn[e>>16&15|64]+tn[e>>24&255]+"-"+tn[t&63|128]+tn[t>>8&255]+"-"+tn[t>>16&255]+tn[t>>24&255]+tn[i&255]+tn[i>>8&255]+tn[i>>16&255]+tn[i>>24&255]).toLowerCase()}function it(n,e,t){return Math.max(e,Math.min(t,n))}function Bh(n,e){return(n%e+e)%e}function jg(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Qg(n,e,t){return n!==e?(t-n)/(e-n):0}function Tr(n,e,t){return(1-t)*n+t*e}function e_(n,e,t,i){return Tr(n,e,1-Math.exp(-t*i))}function t_(n,e=1){return e-Math.abs(Bh(n,e*2)-e)}function n_(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function i_(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function s_(n,e){return n+Math.floor(Math.random()*(e-n+1))}function r_(n,e){return n+Math.random()*(e-n)}function o_(n){return n*(.5-Math.random())}function a_(n){n!==void 0&&(sf=n);let e=sf+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function l_(n){return n*Er}function c_(n){return n*Ws}function h_(n){return n>0&&Number.isInteger(n)&&2**Math.round(Math.log2(n))===n}function u_(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function kh(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function d_(n,e,t,i,s){let r=Math.cos,o=Math.sin,l=r(t/2),h=o(t/2),c=r((e+i)/2),d=o((e+i)/2),g=r((e-i)/2),a=o((e-i)/2),m=r((i-e)/2),_=o((i-e)/2);switch(s){case"XYX":n.set(l*d,h*g,h*a,l*c);break;case"YZY":n.set(h*a,l*d,h*g,l*c);break;case"ZXZ":n.set(h*g,h*a,l*d,l*c);break;case"XZX":n.set(l*d,h*_,h*m,l*c);break;case"YXY":n.set(h*m,l*d,h*_,l*c);break;case"ZYZ":n.set(h*_,h*m,l*d,l*c);break;default:ze("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function zh(n){switch(n.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function xp(n,e){if(e.constructor===Float32Array)return n;let t=zh(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(n/t,-1)}function yp(n,e){if(e.constructor===Float32Array)return n;let t=zh(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(n*t)}var Vh={DEG2RAD:Er,RAD2DEG:Ws,generateUUID:ir,clamp:it,euclideanModulo:Bh,mapLinear:jg,inverseLerp:Qg,lerp:Tr,damp:e_,pingpong:t_,smoothstep:n_,smootherstep:i_,randInt:s_,randFloat:r_,randFloatSpread:o_,seededRandom:a_,degToRad:l_,radToDeg:c_,isPowerOfTwo:h_,ceilPowerOfTwo:u_,floorPowerOfTwo:kh,setQuaternionFromProperEuler:d_,normalize:yp,denormalize:xp},We=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=it(this.x,e.x,t.x),this.y=it(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=it(this.x,e,t),this.y=it(this.y,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(it(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(it(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Pn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,l){let h=i[s+0],c=i[s+1],d=i[s+2],g=i[s+3],a=r[o+0],m=r[o+1],_=r[o+2],S=r[o+3];if(g!==S||h!==a||c!==m||d!==_){let p=h*a+c*m+d*_+g*S;p<0&&(a=-a,m=-m,_=-_,S=-S,p=-p);let f=1-l;if(p<.9995){let M=Math.acos(p),I=Math.sin(M);f=Math.sin(f*M)/I,l=Math.sin(l*M)/I,h=h*f+a*l,c=c*f+m*l,d=d*f+_*l,g=g*f+S*l}else{h=h*f+a*l,c=c*f+m*l,d=d*f+_*l,g=g*f+S*l;let M=1/Math.sqrt(h*h+c*c+d*d+g*g);h*=M,c*=M,d*=M,g*=M}}e[t]=h,e[t+1]=c,e[t+2]=d,e[t+3]=g}static multiplyQuaternionsFlat(e,t,i,s,r,o){let l=i[s],h=i[s+1],c=i[s+2],d=i[s+3],g=r[o],a=r[o+1],m=r[o+2],_=r[o+3];return e[t]=l*_+d*g+h*m-c*a,e[t+1]=h*_+d*a+c*g-l*m,e[t+2]=c*_+d*m+l*a-h*g,e[t+3]=d*_-l*g-h*a-c*m,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,l=Math.cos,h=Math.sin,c=l(i/2),d=l(s/2),g=l(r/2),a=h(i/2),m=h(s/2),_=h(r/2);switch(o){case"XYZ":this._x=a*d*g+c*m*_,this._y=c*m*g-a*d*_,this._z=c*d*_+a*m*g,this._w=c*d*g-a*m*_;break;case"YXZ":this._x=a*d*g+c*m*_,this._y=c*m*g-a*d*_,this._z=c*d*_-a*m*g,this._w=c*d*g+a*m*_;break;case"ZXY":this._x=a*d*g-c*m*_,this._y=c*m*g+a*d*_,this._z=c*d*_+a*m*g,this._w=c*d*g-a*m*_;break;case"ZYX":this._x=a*d*g-c*m*_,this._y=c*m*g+a*d*_,this._z=c*d*_-a*m*g,this._w=c*d*g+a*m*_;break;case"YZX":this._x=a*d*g+c*m*_,this._y=c*m*g+a*d*_,this._z=c*d*_-a*m*g,this._w=c*d*g-a*m*_;break;case"XZY":this._x=a*d*g-c*m*_,this._y=c*m*g-a*d*_,this._z=c*d*_+a*m*g,this._w=c*d*g+a*m*_;break;default:ze("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],l=t[5],h=t[9],c=t[2],d=t[6],g=t[10],a=i+l+g;if(a>0){let m=.5/Math.sqrt(a+1);this._w=.25/m,this._x=(d-h)*m,this._y=(r-c)*m,this._z=(o-s)*m}else if(i>l&&i>g){let m=2*Math.sqrt(1+i-l-g);this._w=(d-h)/m,this._x=.25*m,this._y=(s+o)/m,this._z=(r+c)/m}else if(l>g){let m=2*Math.sqrt(1+l-i-g);this._w=(r-c)/m,this._x=(s+o)/m,this._y=.25*m,this._z=(h+d)/m}else{let m=2*Math.sqrt(1+g-i-l);this._w=(o-s)/m,this._x=(r+c)/m,this._y=(h+d)/m,this._z=.25*m}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<1e-8?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(it(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,l=t._x,h=t._y,c=t._z,d=t._w;return this._x=i*d+o*l+s*c-r*h,this._y=s*d+o*h+r*l-i*c,this._z=r*d+o*c+i*h-s*l,this._w=o*d-i*l-s*h-r*c,this._onChangeCallback(),this}slerp(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,l=this.dot(e);l<0&&(i=-i,s=-s,r=-r,o=-o,l=-l);let h=1-t;if(l<.9995){let c=Math.acos(l),d=Math.sin(c);h=Math.sin(h*c)/d,t=Math.sin(t*c)/d,this._x=this._x*h+i*t,this._y=this._y*h+s*t,this._z=this._z*h+r*t,this._w=this._w*h+o*t,this._onChangeCallback()}else this._x=this._x*h+i*t,this._y=this._y*h+s*t,this._z=this._z*h+r*t,this._w=this._w*h+o*t,this.normalize();return this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),r=Math.sqrt(i);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},k=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,i=0){this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(rf.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(rf.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,l=e.z,h=e.w,c=2*(o*s-l*i),d=2*(l*t-r*s),g=2*(r*i-o*t);return this.x=t+h*c+o*g-l*d,this.y=i+h*d+l*c-r*g,this.z=s+h*g+r*d-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=it(this.x,e.x,t.x),this.y=it(this.y,e.y,t.y),this.z=it(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=it(this.x,e,t),this.y=it(this.y,e,t),this.z=it(this.z,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(it(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,l=t.y,h=t.z;return this.x=s*h-r*l,this.y=r*o-i*h,this.z=i*l-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return Uc.copy(this).projectOnVector(e),this.sub(Uc)}reflect(e){return this.sub(Uc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(it(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,i=Math.sqrt(1-t*t);return this.x=i*Math.cos(e),this.y=t,this.z=i*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Uc=new k,rf=new Pn,qe=class{static{this.prototype.isMatrix3=!0}constructor(e,t,i,s,r,o,l,h,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,l,h,c)}set(e,t,i,s,r,o,l,h,c){let d=this.elements;return d[0]=e,d[1]=s,d[2]=l,d[3]=t,d[4]=r,d[5]=h,d[6]=i,d[7]=o,d[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],l=i[3],h=i[6],c=i[1],d=i[4],g=i[7],a=i[2],m=i[5],_=i[8],S=s[0],p=s[3],f=s[6],M=s[1],I=s[4],E=s[7],P=s[2],R=s[5],x=s[8];return r[0]=o*S+l*M+h*P,r[3]=o*p+l*I+h*R,r[6]=o*f+l*E+h*x,r[1]=c*S+d*M+g*P,r[4]=c*p+d*I+g*R,r[7]=c*f+d*E+g*x,r[2]=a*S+m*M+_*P,r[5]=a*p+m*I+_*R,r[8]=a*f+m*E+_*x,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],d=e[8];return t*o*d-t*l*c-i*r*d+i*l*h+s*r*c-s*o*h}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],d=e[8],g=d*o-l*c,a=l*h-d*r,m=c*r-o*h,_=t*g+i*a+s*m;if(_===0)return this.set(0,0,0,0,0,0,0,0,0);let S=1/_;return e[0]=g*S,e[1]=(s*c-d*i)*S,e[2]=(l*i-s*o)*S,e[3]=a*S,e[4]=(d*t-s*h)*S,e[5]=(s*r-l*t)*S,e[6]=m*S,e[7]=(i*h-c*t)*S,e[8]=(o*t-i*r)*S,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,l){let h=Math.cos(r),c=Math.sin(r);return this.set(i*h,i*c,-i*(h*o+c*l)+o+e,-s*c,s*h,-s*(-c*o+h*l)+l+t,0,0,1),this}scale(e,t){return Ar("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(Oc.makeScale(e,t)),this}rotate(e){return Ar("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(Oc.makeRotation(-e)),this}translate(e,t){return Ar("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(Oc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},Oc=new qe,of=new qe().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),af=new qe().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function f_(){let n={enabled:!0,workingColorSpace:Cr,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===dt&&(s.r=bi(s.r),s.g=bi(s.g),s.b=bi(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===dt&&(s.r=zs(s.r),s.g=zs(s.g),s.b=zs(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===Ri?Pr:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[o].fromXYZ).multiply(this.spaces[r].toXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],i=[.3127,.329];return n.define({[Cr]:{primaries:e,whitePoint:i,transfer:Pr,toXYZ:of,fromXYZ:af,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:sn},outputColorSpaceConfig:{drawingBufferColorSpace:sn}},[sn]:{primaries:e,whitePoint:i,transfer:dt,toXYZ:of,fromXYZ:af,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:sn}}}),n}var at=f_();function bi(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function zs(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Ts,ba=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let i;if(e instanceof HTMLCanvasElement)i=e;else{Ts===void 0&&(Ts=Ir("canvas")),Ts.width=e.width,Ts.height=e.height;let s=Ts.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),i=Ts}return i.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Ir("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=bi(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(bi(t[i]/255)*255):t[i]=bi(t[i]);return{data:t,width:e.width,height:e.height}}else return ze("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},p_=0,Xs=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:p_++}),this.uuid=ir(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width||0,t.height||0,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,l=s.length;o<l;o++)s[o].isDataTexture?r.push(Fc(s[o].image)):r.push(Fc(s[o]))}else r=Fc(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function Fc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?ba.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(ze("Texture: Unable to serialize Texture."),{})}var m_=0,Bc=new k,gn=class n extends qn{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=oi,s=oi,r=mn,o=Ei,l=Kn,h=vn,c=n.DEFAULT_ANISOTROPY,d=Ri){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:m_++}),this.uuid=ir(),this.name="",this.source=new Xs(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=l,this.internalFormat=null,this.type=h,this.offset=new We(0,0),this.repeat=new We(1,1),this.center=new We(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new qe,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=d,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Bc).x}get height(){return this.source.getSize(Bc).y}get depth(){return this.source.getSize(Bc).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let i=e[t];if(i===void 0){ze(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){ze(`Texture.setValues(): property '${t}' does not exist.`);continue}s&&i&&s.isVector2&&i.isVector2||s&&i&&s.isVector3&&i.isVector3||s&&i&&s.isMatrix3&&i.isMatrix3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Ah)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case xa:e.x=e.x-Math.floor(e.x);break;case oi:e.x=e.x<0?0:1;break;case ya:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case xa:e.y=e.y-Math.floor(e.y);break;case oi:e.y=e.y<0?0:1;break;case ya:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};gn.DEFAULT_IMAGE=null;gn.DEFAULT_MAPPING=Ah;gn.DEFAULT_ANISOTROPY=1;var wt=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,i=0,s=1){this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,h=e.elements,c=h[0],d=h[4],g=h[8],a=h[1],m=h[5],_=h[9],S=h[2],p=h[6],f=h[10];if(Math.abs(d-a)<.01&&Math.abs(g-S)<.01&&Math.abs(_-p)<.01){if(Math.abs(d+a)<.1&&Math.abs(g+S)<.1&&Math.abs(_+p)<.1&&Math.abs(c+m+f-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let I=(c+1)/2,E=(m+1)/2,P=(f+1)/2,R=(d+a)/4,x=(g+S)/4,w=(_+p)/4;return I>E&&I>P?I<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(I),s=R/i,r=x/i):E>P?E<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(E),i=R/s,r=w/s):P<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(P),i=x/r,s=w/r),this.set(i,s,r,t),this}let M=Math.sqrt((p-_)*(p-_)+(g-S)*(g-S)+(a-d)*(a-d));return Math.abs(M)<.001&&(M=1),this.x=(p-_)/M,this.y=(g-S)/M,this.z=(a-d)/M,this.w=Math.acos((c+m+f-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=it(this.x,e.x,t.x),this.y=it(this.y,e.y,t.y),this.z=it(this.z,e.z,t.z),this.w=it(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=it(this.x,e,t),this.y=it(this.y,e,t),this.z=it(this.z,e,t),this.w=it(this.w,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(it(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Sa=class extends qn{constructor(e=1,t=1,i={}){super(),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:mn,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},i),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=i.depth,this.scissor=new wt(0,0,e,t),this.scissorTest=!1,this.viewport=new wt(0,0,e,t),this.textures=[];let s=i.count;for(let r=0;r<s;r++)this.textures[r]=new gn({width:e,height:t,depth:i.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(i),this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveColorBuffer=i.resolveColorBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.storeMultisampledColorBuffer=i.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=i.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=i.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=i.depthTexture,this.samples=i.samples,this.multiview=i.multiview,this.useArrayDepthTexture=i.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:mn,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let i=0;i<this.textures.length;i++)this.textures[i].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,i=1){if(this.width!==e||this.height!==t||this.depth!==i){this.width=e,this.height=t,this.depth=i;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=i,this.textures[s].isData3DTexture!==!0&&(this.textures[s].isArrayTexture=this.textures[s].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,i=e.textures.length;t<i;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let s=Object.assign({},e.textures[t].image);this.textures[t].source=new Xs(s)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},In=class extends Sa{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Lr=class extends gn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Yt,this.minFilter=Yt,this.wrapR=oi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var Ma=class extends gn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Yt,this.minFilter=Yt,this.wrapR=oi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var _t=class n{static{this.prototype.isMatrix4=!0}constructor(e,t,i,s,r,o,l,h,c,d,g,a,m,_,S,p){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,l,h,c,d,g,a,m,_,S,p)}set(e,t,i,s,r,o,l,h,c,d,g,a,m,_,S,p){let f=this.elements;return f[0]=e,f[4]=t,f[8]=i,f[12]=s,f[1]=r,f[5]=o,f[9]=l,f[13]=h,f[2]=c,f[6]=d,f[10]=g,f[14]=a,f[3]=m,f[7]=_,f[11]=S,f[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),i.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this)}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,i=e.elements,s=1/Rs.setFromMatrixColumn(e,0).length(),r=1/Rs.setFromMatrixColumn(e,1).length(),o=1/Rs.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),l=Math.sin(i),h=Math.cos(s),c=Math.sin(s),d=Math.cos(r),g=Math.sin(r);if(e.order==="XYZ"){let a=o*d,m=o*g,_=l*d,S=l*g;t[0]=h*d,t[4]=-h*g,t[8]=c,t[1]=m+_*c,t[5]=a-S*c,t[9]=-l*h,t[2]=S-a*c,t[6]=_+m*c,t[10]=o*h}else if(e.order==="YXZ"){let a=h*d,m=h*g,_=c*d,S=c*g;t[0]=a+S*l,t[4]=_*l-m,t[8]=o*c,t[1]=o*g,t[5]=o*d,t[9]=-l,t[2]=m*l-_,t[6]=S+a*l,t[10]=o*h}else if(e.order==="ZXY"){let a=h*d,m=h*g,_=c*d,S=c*g;t[0]=a-S*l,t[4]=-o*g,t[8]=_+m*l,t[1]=m+_*l,t[5]=o*d,t[9]=S-a*l,t[2]=-o*c,t[6]=l,t[10]=o*h}else if(e.order==="ZYX"){let a=o*d,m=o*g,_=l*d,S=l*g;t[0]=h*d,t[4]=_*c-m,t[8]=a*c+S,t[1]=h*g,t[5]=S*c+a,t[9]=m*c-_,t[2]=-c,t[6]=l*h,t[10]=o*h}else if(e.order==="YZX"){let a=o*h,m=o*c,_=l*h,S=l*c;t[0]=h*d,t[4]=S-a*g,t[8]=_*g+m,t[1]=g,t[5]=o*d,t[9]=-l*d,t[2]=-c*d,t[6]=m*g+_,t[10]=a-S*g}else if(e.order==="XZY"){let a=o*h,m=o*c,_=l*h,S=l*c;t[0]=h*d,t[4]=-g,t[8]=c*d,t[1]=a*g+S,t[5]=o*d,t[9]=m*g-_,t[2]=_*g-m,t[6]=l*d,t[10]=S*g+a}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(g_,e,__)}lookAt(e,t,i){let s=this.elements;return Tn.subVectors(e,t),Tn.lengthSq()===0&&(Tn.z=1),Tn.normalize(),Ui.crossVectors(i,Tn),Ui.lengthSq()===0&&(Math.abs(i.z)===1?Tn.x+=1e-4:Tn.z+=1e-4,Tn.normalize(),Ui.crossVectors(i,Tn)),Ui.normalize(),ko.crossVectors(Tn,Ui),s[0]=Ui.x,s[4]=ko.x,s[8]=Tn.x,s[1]=Ui.y,s[5]=ko.y,s[9]=Tn.y,s[2]=Ui.z,s[6]=ko.z,s[10]=Tn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],l=i[4],h=i[8],c=i[12],d=i[1],g=i[5],a=i[9],m=i[13],_=i[2],S=i[6],p=i[10],f=i[14],M=i[3],I=i[7],E=i[11],P=i[15],R=s[0],x=s[4],w=s[8],X=s[12],O=s[1],B=s[5],Z=s[9],K=s[13],C=s[2],q=s[6],te=s[10],$=s[14],de=s[3],J=s[7],ce=s[11],ae=s[15];return r[0]=o*R+l*O+h*C+c*de,r[4]=o*x+l*B+h*q+c*J,r[8]=o*w+l*Z+h*te+c*ce,r[12]=o*X+l*K+h*$+c*ae,r[1]=d*R+g*O+a*C+m*de,r[5]=d*x+g*B+a*q+m*J,r[9]=d*w+g*Z+a*te+m*ce,r[13]=d*X+g*K+a*$+m*ae,r[2]=_*R+S*O+p*C+f*de,r[6]=_*x+S*B+p*q+f*J,r[10]=_*w+S*Z+p*te+f*ce,r[14]=_*X+S*K+p*$+f*ae,r[3]=M*R+I*O+E*C+P*de,r[7]=M*x+I*B+E*q+P*J,r[11]=M*w+I*Z+E*te+P*ce,r[15]=M*X+I*K+E*$+P*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],l=e[5],h=e[9],c=e[13],d=e[2],g=e[6],a=e[10],m=e[14],_=e[3],S=e[7],p=e[11],f=e[15],M=h*m-c*a,I=l*m-c*g,E=l*a-h*g,P=o*m-c*d,R=o*a-h*d,x=o*g-l*d;return t*(S*M-p*I+f*E)-i*(_*M-p*P+f*R)+s*(_*I-S*P+f*x)-r*(_*E-S*R+p*x)}determinantAffine(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[1],o=e[5],l=e[9],h=e[2],c=e[6],d=e[10];return t*(o*d-l*c)-i*(r*d-l*h)+s*(r*c-o*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],l=e[5],h=e[6],c=e[7],d=e[8],g=e[9],a=e[10],m=e[11],_=e[12],S=e[13],p=e[14],f=e[15],M=t*l-i*o,I=t*h-s*o,E=t*c-r*o,P=i*h-s*l,R=i*c-r*l,x=s*c-r*h,w=d*S-g*_,X=d*p-a*_,O=d*f-m*_,B=g*p-a*S,Z=g*f-m*S,K=a*f-m*p,C=M*K-I*Z+E*B+P*O-R*X+x*w;if(C===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let q=1/C;return e[0]=(l*K-h*Z+c*B)*q,e[1]=(s*Z-i*K-r*B)*q,e[2]=(S*x-p*R+f*P)*q,e[3]=(a*R-g*x-m*P)*q,e[4]=(h*O-o*K-c*X)*q,e[5]=(t*K-s*O+r*X)*q,e[6]=(p*E-_*x-f*I)*q,e[7]=(d*x-a*E+m*I)*q,e[8]=(o*Z-l*O+c*w)*q,e[9]=(i*O-t*Z-r*w)*q,e[10]=(_*R-S*E+f*M)*q,e[11]=(g*E-d*R-m*M)*q,e[12]=(l*X-o*B-h*w)*q,e[13]=(t*B-i*X+s*w)*q,e[14]=(S*I-_*P-p*M)*q,e[15]=(d*P-g*I+a*M)*q,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,l=e.y,h=e.z,c=r*o,d=r*l;return this.set(c*o+i,c*l-s*h,c*h+s*l,0,c*l+s*h,d*l+i,d*h-s*o,0,c*h-s*l,d*h+s*o,r*h*h+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,l=t._z,h=t._w,c=r+r,d=o+o,g=l+l,a=r*c,m=r*d,_=r*g,S=o*d,p=o*g,f=l*g,M=h*c,I=h*d,E=h*g,P=i.x,R=i.y,x=i.z;return s[0]=(1-(S+f))*P,s[1]=(m+E)*P,s[2]=(_-I)*P,s[3]=0,s[4]=(m-E)*R,s[5]=(1-(a+f))*R,s[6]=(p+M)*R,s[7]=0,s[8]=(_+I)*x,s[9]=(p-M)*x,s[10]=(1-(a+S))*x,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements;e.x=s[12],e.y=s[13],e.z=s[14];let r=this.determinantAffine();if(r===0)return i.set(1,1,1),t.identity(),this;let o=Rs.set(s[0],s[1],s[2]).length(),l=Rs.set(s[4],s[5],s[6]).length(),h=Rs.set(s[8],s[9],s[10]).length();r<0&&(o=-o),Wn.copy(this);let c=1/o,d=1/l,g=1/h;return Wn.elements[0]*=c,Wn.elements[1]*=c,Wn.elements[2]*=c,Wn.elements[4]*=d,Wn.elements[5]*=d,Wn.elements[6]*=d,Wn.elements[8]*=g,Wn.elements[9]*=g,Wn.elements[10]*=g,t.setFromRotationMatrix(Wn),i.x=o,i.y=l,i.z=h,this}makePerspective(e,t,i,s,r,o,l=Un,h=!1){let c=this.elements,d=2*r/(t-e),g=2*r/(i-s),a=(t+e)/(t-e),m=(i+s)/(i-s),_,S;if(h)_=r/(o-r),S=o*r/(o-r);else if(l===Un)_=-(o+r)/(o-r),S=-2*o*r/(o-r);else if(l===Gs)_=-o/(o-r),S=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+l);return c[0]=d,c[4]=0,c[8]=a,c[12]=0,c[1]=0,c[5]=g,c[9]=m,c[13]=0,c[2]=0,c[6]=0,c[10]=_,c[14]=S,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,i,s,r,o,l=Un,h=!1){let c=this.elements,d=2/(t-e),g=2/(i-s),a=-(t+e)/(t-e),m=-(i+s)/(i-s),_,S;if(h)_=1/(o-r),S=o/(o-r);else if(l===Un)_=-2/(o-r),S=-(o+r)/(o-r);else if(l===Gs)_=-1/(o-r),S=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+l);return c[0]=d,c[4]=0,c[8]=0,c[12]=a,c[1]=0,c[5]=g,c[9]=0,c[13]=m,c[2]=0,c[6]=0,c[10]=_,c[14]=S,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Rs=new k,Wn=new _t,g_=new k(0,0,0),__=new k(1,1,1),Ui=new k,ko=new k,Tn=new k,lf=new _t,cf=new Pn,Mi=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],l=s[8],h=s[1],c=s[5],d=s[9],g=s[2],a=s[6],m=s[10];switch(t){case"XYZ":this._y=Math.asin(it(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-d,m),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(a,c),this._z=0);break;case"YXZ":this._x=Math.asin(-it(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(l,m),this._z=Math.atan2(h,c)):(this._y=Math.atan2(-g,r),this._z=0);break;case"ZXY":this._x=Math.asin(it(a,-1,1)),Math.abs(a)<.9999999?(this._y=Math.atan2(-g,m),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(h,r));break;case"ZYX":this._y=Math.asin(-it(g,-1,1)),Math.abs(g)<.9999999?(this._x=Math.atan2(a,m),this._z=Math.atan2(h,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(it(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(-d,c),this._y=Math.atan2(-g,r)):(this._x=0,this._y=Math.atan2(l,m));break;case"XZY":this._z=Math.asin(-it(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(a,c),this._y=Math.atan2(l,r)):(this._x=Math.atan2(-d,m),this._y=0);break;default:ze("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return lf.makeRotationFromQuaternion(e),this.setFromRotationMatrix(lf,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return cf.setFromEuler(this),this.setFromQuaternion(cf,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Mi.DEFAULT_ORDER="XYZ";var $s=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},x_=0,hf=new k,Cs=new Pn,gi=new _t,zo=new k,vr=new k,y_=new k,v_=new Pn,uf=new k(1,0,0),df=new k(0,1,0),ff=new k(0,0,1),pf={type:"added"},b_={type:"removed"},Ps={type:"childadded",child:null},kc={type:"childremoved",child:null},Dt=class n extends qn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:x_++}),this.uuid=ir(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new k,t=new Mi,i=new Pn,s=new k(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new _t},normalMatrix:{value:new qe}}),this.matrix=new _t,this.matrixWorld=new _t,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new $s,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Cs.setFromAxisAngle(e,t),this.quaternion.multiply(Cs),this}rotateOnWorldAxis(e,t){return Cs.setFromAxisAngle(e,t),this.quaternion.premultiply(Cs),this}rotateX(e){return this.rotateOnAxis(uf,e)}rotateY(e){return this.rotateOnAxis(df,e)}rotateZ(e){return this.rotateOnAxis(ff,e)}translateOnAxis(e,t){return hf.copy(e).applyQuaternion(this.quaternion),this.position.add(hf.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(uf,e)}translateY(e){return this.translateOnAxis(df,e)}translateZ(e){return this.translateOnAxis(ff,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(gi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?zo.copy(e):zo.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),vr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?gi.lookAt(vr,zo,this.up):gi.lookAt(zo,vr,this.up),this.quaternion.setFromRotationMatrix(gi),s&&(gi.extractRotation(s.matrixWorld),Cs.setFromRotationMatrix(gi),this.quaternion.premultiply(Cs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(Xe("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(pf),Ps.child=e,this.dispatchEvent(Ps),Ps.child=null):Xe("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(b_),kc.child=e,this.dispatchEvent(kc),kc.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),gi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),gi.multiply(e.parent.matrixWorld)),e.applyMatrix4(gi),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(pf),Ps.child=e,this.dispatchEvent(Ps),Ps.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(vr,e,y_),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(vr,v_,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,i=e.y,s=e.z,r=this.matrix.elements;r[12]+=t-r[0]*t-r[4]*i-r[8]*s,r[13]+=i-r[1]*t-r[5]*i-r[9]*s,r[14]+=s-r[2]*t-r[6]*i-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].updateMatrixWorld(e)}updateWorldMatrix(e,t,i=!1){let s=this.parent;if(e===!0&&s!==null&&s.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||i)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,i=!0),t===!0){let r=this.children;for(let o=0,l=r.length;o<l;o++)r[o].updateWorldMatrix(!1,!0,i)}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(l=>({...l,boundingBox:l.boundingBox?l.boundingBox.toJSON():void 0,boundingSphere:l.boundingSphere?l.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(l=>({...l})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(e),s.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(l,h){return l[h.uuid]===void 0&&(l[h.uuid]=h.toJSON(e)),h.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let l=this.geometry.parameters;if(l!==void 0&&l.shapes!==void 0){let h=l.shapes;if(Array.isArray(h))for(let c=0,d=h.length;c<d;c++){let g=h[c];r(e.shapes,g)}else r(e.shapes,h)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let l=[];for(let h=0,c=this.material.length;h<c;h++)l.push(r(e.materials,this.material[h]));s.material=l}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let l=0;l<this.children.length;l++)s.children.push(this.children[l].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let l=0;l<this.animations.length;l++){let h=this.animations[l];s.animations.push(r(e.animations,h))}}if(t){let l=o(e.geometries),h=o(e.materials),c=o(e.textures),d=o(e.images),g=o(e.shapes),a=o(e.skeletons),m=o(e.animations),_=o(e.nodes);l.length>0&&(i.geometries=l),h.length>0&&(i.materials=h),c.length>0&&(i.textures=c),d.length>0&&(i.images=d),g.length>0&&(i.shapes=g),a.length>0&&(i.skeletons=a),m.length>0&&(i.animations=m),_.length>0&&(i.nodes=_)}return i.object=s,i;function o(l){let h=[];for(let c in l){let d=l[c];delete d.metadata,h.push(d)}return h}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};Dt.DEFAULT_UP=new k(0,1,0);Dt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Dt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var hs=class extends Dt{constructor(){super(),this.isGroup=!0,this.type="Group"}},S_={type:"move"},qs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new hs,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new hs,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new k,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new k),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new hs,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new k,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new k,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,l=this._targetRay,h=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let S of e.hand.values()){let p=t.getJointPose(S,i),f=this._getHandJoint(c,S);p!==null&&(f.matrix.fromArray(p.transform.matrix),f.matrix.decompose(f.position,f.quaternion,f.scale),f.matrixWorldNeedsUpdate=!0,f.jointRadius=p.radius),f.visible=p!==null}let d=c.joints["index-finger-tip"],g=c.joints["thumb-tip"],a=d.position.distanceTo(g.position),m=.02,_=.005;c.inputState.pinching&&a>m+_?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&a<=m-_&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else h!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(h.matrix.fromArray(r.transform.matrix),h.matrix.decompose(h.position,h.quaternion,h.scale),h.matrixWorldNeedsUpdate=!0,r.linearVelocity?(h.hasLinearVelocity=!0,h.linearVelocity.copy(r.linearVelocity)):h.hasLinearVelocity=!1,r.angularVelocity?(h.hasAngularVelocity=!0,h.angularVelocity.copy(r.angularVelocity)):h.hasAngularVelocity=!1,h.eventsEnabled&&h.dispatchEvent({type:"gripUpdated",data:e,target:this})));l!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(l.matrix.fromArray(s.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,s.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(s.linearVelocity)):l.hasLinearVelocity=!1,s.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(s.angularVelocity)):l.hasAngularVelocity=!1,this.dispatchEvent(S_)))}return l!==null&&(l.visible=s!==null),h!==null&&(h.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new hs;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},vp={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Oi={h:0,s:0,l:0},Vo={h:0,s:0,l:0};function zc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var tt=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=sn){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,at.colorSpaceToWorking(this,t),this}setRGB(e,t,i,s=at.workingColorSpace){return this.r=e,this.g=t,this.b=i,at.colorSpaceToWorking(this,s),this}setHSL(e,t,i,s=at.workingColorSpace){if(e=Bh(e,1),t=it(t,0,1),i=it(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=zc(o,r,e+1/3),this.g=zc(o,r,e),this.b=zc(o,r,e-1/3)}return at.colorSpaceToWorking(this,s),this}setStyle(e,t=sn){function i(r){r!==void 0&&parseFloat(r)<1&&ze("Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],l=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,t);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:ze("Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);ze("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=sn){let i=vp[e.toLowerCase()];return i!==void 0?this.setHex(i,t):ze("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=bi(e.r),this.g=bi(e.g),this.b=bi(e.b),this}copyLinearToSRGB(e){return this.r=zs(e.r),this.g=zs(e.g),this.b=zs(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=sn){return at.workingToColorSpace(nn.copy(this),e),Math.round(it(nn.r*255,0,255))*65536+Math.round(it(nn.g*255,0,255))*256+Math.round(it(nn.b*255,0,255))}getHexString(e=sn){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=at.workingColorSpace){at.workingToColorSpace(nn.copy(this),t);let i=nn.r,s=nn.g,r=nn.b,o=Math.max(i,s,r),l=Math.min(i,s,r),h,c,d=(l+o)/2;if(l===o)h=0,c=0;else{let g=o-l;switch(c=d<=.5?g/(o+l):g/(2-o-l),o){case i:h=(s-r)/g+(s<r?6:0);break;case s:h=(r-i)/g+2;break;case r:h=(i-s)/g+4;break}h/=6}return e.h=h,e.s=c,e.l=d,e}getRGB(e,t=at.workingColorSpace){return at.workingToColorSpace(nn.copy(this),t),e.r=nn.r,e.g=nn.g,e.b=nn.b,e}getStyle(e=sn){at.workingToColorSpace(nn.copy(this),e);let t=nn.r,i=nn.g,s=nn.b;return e!==sn?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Oi),this.setHSL(Oi.h+e,Oi.s+t,Oi.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Oi),e.getHSL(Vo);let i=Tr(Oi.h,Vo.h,t),s=Tr(Oi.s,Vo.s,t),r=Tr(Oi.l,Vo.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},nn=new tt;tt.NAMES=vp;var Dr=class extends Dt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Mi,this.environmentIntensity=1,this.environmentRotation=new Mi,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background!==null?e.background.clone():null,this.environment=e.environment!==null?e.environment.clone():null,this.fog=e.fog!==null?e.fog.clone():null,this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial!==null?e.overrideMaterial.clone():null,this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},Xn=new k,_i=new k,Vc=new k,xi=new k,Is=new k,Ls=new k,mf=new k,Gc=new k,Hc=new k,Wc=new k,Xc=new wt,$c=new wt,qc=new wt,zi=class n{constructor(e=new k,t=new k,i=new k){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),Xn.subVectors(e,t),s.cross(Xn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){Xn.subVectors(s,t),_i.subVectors(i,t),Vc.subVectors(e,t);let o=Xn.dot(Xn),l=Xn.dot(_i),h=Xn.dot(Vc),c=_i.dot(_i),d=_i.dot(Vc),g=o*c-l*l;if(g===0)return r.set(0,0,0),null;let a=1/g,m=(c*h-l*d)*a,_=(o*d-l*h)*a;return r.set(1-m-_,_,m)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,xi)===null?!1:xi.x>=0&&xi.y>=0&&xi.x+xi.y<=1}static getInterpolation(e,t,i,s,r,o,l,h){return this.getBarycoord(e,t,i,s,xi)===null?(h.x=0,h.y=0,"z"in h&&(h.z=0),"w"in h&&(h.w=0),null):(h.setScalar(0),h.addScaledVector(r,xi.x),h.addScaledVector(o,xi.y),h.addScaledVector(l,xi.z),h)}static getInterpolatedAttribute(e,t,i,s,r,o){return Xc.setScalar(0),$c.setScalar(0),qc.setScalar(0),Xc.fromBufferAttribute(e,t),$c.fromBufferAttribute(e,i),qc.fromBufferAttribute(e,s),o.setScalar(0),o.addScaledVector(Xc,r.x),o.addScaledVector($c,r.y),o.addScaledVector(qc,r.z),o}static isFrontFacing(e,t,i,s){return Xn.subVectors(i,t),_i.subVectors(e,t),Xn.cross(_i).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Xn.subVectors(this.c,this.b),_i.subVectors(this.a,this.b),Xn.cross(_i).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,l;Is.subVectors(s,i),Ls.subVectors(r,i),Gc.subVectors(e,i);let h=Is.dot(Gc),c=Ls.dot(Gc);if(h<=0&&c<=0)return t.copy(i);Hc.subVectors(e,s);let d=Is.dot(Hc),g=Ls.dot(Hc);if(d>=0&&g<=d)return t.copy(s);let a=h*g-d*c;if(a<=0&&h>=0&&d<=0&&h-d>0)return o=h/(h-d),t.copy(i).addScaledVector(Is,o);Wc.subVectors(e,r);let m=Is.dot(Wc),_=Ls.dot(Wc);if(_>=0&&m<=_)return t.copy(r);let S=m*c-h*_;if(S<=0&&c>=0&&_<=0)return l=c/(c-_),t.copy(i).addScaledVector(Ls,l);let p=d*_-m*g;if(p<=0&&g-d>=0&&m-_>=0)return mf.subVectors(r,s),l=(g-d)/(g-d+(m-_)),t.copy(s).addScaledVector(mf,l);let f=1/(p+S+a);return o=S*f,l=a*f,t.copy(i).addScaledVector(Is,o).addScaledVector(Ls,l)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Vi=class{constructor(e=new k(1/0,1/0,1/0),t=new k(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint($n.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint($n.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=$n.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let o=0,l=r.count;o<l;o++)e.isMesh===!0?e.getVertexPosition(o,$n):$n.fromBufferAttribute(r,o),$n.applyMatrix4(e.matrixWorld),this.expandByPoint($n);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Go.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Go.copy(i.boundingBox)),Go.applyMatrix4(e.matrixWorld),this.union(Go)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,$n),$n.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(br),Ho.subVectors(this.max,br),Ds.subVectors(e.a,br),Ns.subVectors(e.b,br),Us.subVectors(e.c,br),Fi.subVectors(Ns,Ds),Bi.subVectors(Us,Ns),os.subVectors(Ds,Us);let t=[0,-Fi.z,Fi.y,0,-Bi.z,Bi.y,0,-os.z,os.y,Fi.z,0,-Fi.x,Bi.z,0,-Bi.x,os.z,0,-os.x,-Fi.y,Fi.x,0,-Bi.y,Bi.x,0,-os.y,os.x,0];return!Yc(t,Ds,Ns,Us,Ho)||(t=[1,0,0,0,1,0,0,0,1],!Yc(t,Ds,Ns,Us,Ho))?!1:(Wo.crossVectors(Fi,Bi),t=[Wo.x,Wo.y,Wo.z],Yc(t,Ds,Ns,Us,Ho))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,$n).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize($n).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(yi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),yi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),yi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),yi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),yi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),yi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),yi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),yi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(yi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},yi=[new k,new k,new k,new k,new k,new k,new k,new k],$n=new k,Go=new Vi,Ds=new k,Ns=new k,Us=new k,Fi=new k,Bi=new k,os=new k,br=new k,Ho=new k,Wo=new k,as=new k;function Yc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){as.fromArray(n,r);let l=s.x*Math.abs(as.x)+s.y*Math.abs(as.y)+s.z*Math.abs(as.z),h=e.dot(as),c=t.dot(as),d=i.dot(as);if(Math.max(-Math.max(h,c,d),Math.min(h,c,d))>l)return!1}return!0}var Ft=new k,Xo=new We,M_=0,rn=class extends qn{constructor(e,t,i=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:M_++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=fp,this.updateRanges=[],this.gpuType=Zn,this.version=0,this._normalizationScale=e!==void 0?zh(e):void 0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Xo.fromBufferAttribute(this,t),Xo.applyMatrix3(e),this.setXY(t,Xo.x,Xo.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Ft.fromBufferAttribute(this,t),Ft.applyMatrix3(e),this.setXYZ(t,Ft.x,Ft.y,Ft.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Ft.fromBufferAttribute(this,t),Ft.applyMatrix4(e),this.setXYZ(t,Ft.x,Ft.y,Ft.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Ft.fromBufferAttribute(this,t),Ft.applyNormalMatrix(e),this.setXYZ(t,Ft.x,Ft.y,Ft.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Ft.fromBufferAttribute(this,t),Ft.transformDirection(e),this.setXYZ(t,Ft.x,Ft.y,Ft.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=this._denormalize(i)),i}setComponent(e,t,i){return this.normalized&&(i=this._normalize(i)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),s=this._normalize(s)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),s=this._normalize(s),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(e){let t=this._normalizationScale;return t!==void 0?Math.max(e/t,-1):xp(e,this.array)}_normalize(e){let t=this._normalizationScale;return t!==void 0?Math.round(e*t):yp(e,this.array)}};var Nr=class extends rn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Ur=class extends rn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var yn=class extends rn{constructor(e,t,i){super(new Float32Array(e),t,i)}},w_=new Vi,Sr=new k,Zc=new k,Gi=class{constructor(e=new k,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):w_.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Sr.subVectors(e,this.center);let t=Sr.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(Sr,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Zc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Sr.copy(e.center).add(Zc)),this.expandByPoint(Sr.copy(e.center).sub(Zc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},A_=0,Nn=new _t,Jc=new Dt,Os=new k,Rn=new Vi,Mr=new Vi,qt=new k,on=class n extends qn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:A_++}),this.uuid=ir(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Jg(e)?Ur:Nr)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new qe().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return Nn.makeRotationFromQuaternion(e),this.applyMatrix4(Nn),this}rotateX(e){return Nn.makeRotationX(e),this.applyMatrix4(Nn),this}rotateY(e){return Nn.makeRotationY(e),this.applyMatrix4(Nn),this}rotateZ(e){return Nn.makeRotationZ(e),this.applyMatrix4(Nn),this}translate(e,t,i){return Nn.makeTranslation(e,t,i),this.applyMatrix4(Nn),this}scale(e,t,i){return Nn.makeScale(e,t,i),this.applyMatrix4(Nn),this}lookAt(e){return Jc.lookAt(e),Jc.updateMatrix(),this.applyMatrix4(Jc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Os).negate(),this.translate(Os.x,Os.y,Os.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let i=[];for(let s=0,r=e.length;s<r;s++){let o=e[s];i.push(o.x,o.y,o.z||0)}this.setAttribute("position",new yn(i,3))}else{let i=Math.min(e.length,t.count);for(let s=0;s<i;s++){let r=e[s];t.setXYZ(s,r.x,r.y,r.z||0)}e.length>t.count&&ze("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Vi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){Xe("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new k(-1/0,-1/0,-1/0),new k(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];Rn.setFromBufferAttribute(r),this.morphTargetsRelative?(qt.addVectors(this.boundingBox.min,Rn.min),this.boundingBox.expandByPoint(qt),qt.addVectors(this.boundingBox.max,Rn.max),this.boundingBox.expandByPoint(qt)):(this.boundingBox.expandByPoint(Rn.min),this.boundingBox.expandByPoint(Rn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&Xe('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Gi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){Xe("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new k,1/0);return}if(e){let i=this.boundingSphere.center;if(Rn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let l=t[r];Mr.setFromBufferAttribute(l),this.morphTargetsRelative?(qt.addVectors(Rn.min,Mr.min),Rn.expandByPoint(qt),qt.addVectors(Rn.max,Mr.max),Rn.expandByPoint(qt)):(Rn.expandByPoint(Mr.min),Rn.expandByPoint(Mr.max))}Rn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)qt.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(qt));if(t)for(let r=0,o=t.length;r<o;r++){let l=t[r],h=this.morphTargetsRelative;for(let c=0,d=l.count;c<d;c++)qt.fromBufferAttribute(l,c),h&&(Os.fromBufferAttribute(e,c),qt.add(Os)),s=Math.max(s,i.distanceToSquared(qt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&Xe('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){Xe("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=t.position,s=t.normal,r=t.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==i.count)&&(o=new rn(new Float32Array(4*i.count),4),this.setAttribute("tangent",o));let l=[],h=[],c=new Uint8Array(i.count);for(let X=0;X<i.count;X++)l[X]=new k,h[X]=new k;let d=new k,g=new k,a=new k,m=new We,_=new We,S=new We,p=new k,f=new k;function M(X,O,B){c[X]=c[O]=c[B]=1,d.fromBufferAttribute(i,X),g.fromBufferAttribute(i,O),a.fromBufferAttribute(i,B),m.fromBufferAttribute(r,X),_.fromBufferAttribute(r,O),S.fromBufferAttribute(r,B),g.sub(d),a.sub(d),_.sub(m),S.sub(m);let Z=1/(_.x*S.y-S.x*_.y);isFinite(Z)&&(p.copy(g).multiplyScalar(S.y).addScaledVector(a,-_.y).multiplyScalar(Z),f.copy(a).multiplyScalar(_.x).addScaledVector(g,-S.x).multiplyScalar(Z),l[X].add(p),l[O].add(p),l[B].add(p),h[X].add(f),h[O].add(f),h[B].add(f))}let I=this.groups;I.length===0&&(I=[{start:0,count:e.count}]);for(let X=0,O=I.length;X<O;++X){let B=I[X],Z=B.start,K=B.count;for(let C=Z,q=Z+K;C<q;C+=3)M(e.getX(C+0),e.getX(C+1),e.getX(C+2))}let E=new k,P=new k,R=new k,x=new k;function w(X){R.fromBufferAttribute(s,X),x.copy(R);let O=l[X];E.copy(O),E.sub(R.multiplyScalar(R.dot(O))).normalize(),P.crossVectors(x,O);let Z=P.dot(h[X])<0?-1:1;o.setXYZW(X,E.x,E.y,E.z,Z)}for(let X=0,O=i.count;X<O;++X)c[X]&&w(X);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0||i.count!==t.count)i=new rn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let a=0,m=i.count;a<m;a++)i.setXYZ(a,0,0,0);let s=new k,r=new k,o=new k,l=new k,h=new k,c=new k,d=new k,g=new k;if(e)for(let a=0,m=e.count;a<m;a+=3){let _=e.getX(a+0),S=e.getX(a+1),p=e.getX(a+2);s.fromBufferAttribute(t,_),r.fromBufferAttribute(t,S),o.fromBufferAttribute(t,p),d.subVectors(o,r),g.subVectors(s,r),d.cross(g),l.fromBufferAttribute(i,_),h.fromBufferAttribute(i,S),c.fromBufferAttribute(i,p),l.add(d),h.add(d),c.add(d),i.setXYZ(_,l.x,l.y,l.z),i.setXYZ(S,h.x,h.y,h.z),i.setXYZ(p,c.x,c.y,c.z)}else for(let a=0,m=t.count;a<m;a+=3)s.fromBufferAttribute(t,a+0),r.fromBufferAttribute(t,a+1),o.fromBufferAttribute(t,a+2),d.subVectors(o,r),g.subVectors(s,r),d.cross(g),i.setXYZ(a+0,d.x,d.y,d.z),i.setXYZ(a+1,d.x,d.y,d.z),i.setXYZ(a+2,d.x,d.y,d.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)qt.fromBufferAttribute(e,t),qt.normalize(),e.setXYZ(t,qt.x,qt.y,qt.z)}toNonIndexed(){function e(l,h){let c=l.array,d=l.itemSize,g=l.normalized,a=new c.constructor(h.length*d),m=0,_=0;for(let S=0,p=h.length;S<p;S++){l.isInterleavedBufferAttribute?m=h[S]*l.data.stride+l.offset:m=h[S]*d;for(let f=0;f<d;f++)a[_++]=c[m++]}return new rn(a,d,g)}if(this.index===null)return ze("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let l in s){let h=s[l],c=e(h,i);t.setAttribute(l,c)}let r=this.morphAttributes;for(let l in r){let h=[],c=r[l];for(let d=0,g=c.length;d<g;d++){let a=c[d],m=e(a,i);h.push(m)}t.morphAttributes[l]=h}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let l=0,h=o.length;l<h;l++){let c=o[l];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let h=this.parameters;for(let c in h)h[c]!==void 0&&(e[c]=h[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let h in i){let c=i[h];e.data.attributes[h]=c.toJSON(e.data)}let s={},r=!1;for(let h in this.morphAttributes){let c=this.morphAttributes[h],d=[];for(let g=0,a=c.length;g<a;g++){let m=c[g];d.push(m.toJSON(e.data))}d.length>0&&(s[h]=d,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let l=this.boundingSphere;return l!==null&&(e.data.boundingSphere=l.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone());let s=e.attributes;for(let c in s){let d=s[c];this.setAttribute(c,d.clone(t))}let r=e.morphAttributes;for(let c in r){let d=[],g=r[c];for(let a=0,m=g.length;a<m;a++)d.push(g[a].clone(t));this.morphAttributes[c]=d}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,d=o.length;c<d;c++){let g=o[c];this.addGroup(g.start,g.count,g.materialIndex)}let l=e.boundingBox;l!==null&&(this.boundingBox=l.clone());let h=e.boundingSphere;return h!==null&&(this.boundingSphere=h.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}};var Kc=new k,E_=new k,T_=new qe,Cn=class{constructor(e=new k(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Kc.subVectors(i,t).cross(E_.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,i=!0){let s=e.delta(Kc),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let o=-(e.start.dot(this.normal)+this.constant)/r;return i===!0&&(o<0||o>1)?null:t.copy(e.start).addScaledVector(s,o)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||T_.getNormalMatrix(e),s=this.coplanarPoint(Kc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},R_=0,ai=class extends qn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:R_++}),this.uuid=ir(),this.name="",this.type="Material",this.blending=er,this.side=Zi,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=mh,this.blendDst=gh,this.blendEquation=ds,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new tt(0,0,0),this.blendAlpha=0,this.depthFunc=Vs,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=ap,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ha,this.stencilZFail=ha,this.stencilZPass=ha,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){ze(`Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){ze(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector2&&i&&i.isVector2||s&&s.isEuler&&i&&i.isEuler||s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,i.blending=this.blending,i.side=this.side,i.shadowSide=this.shadowSide,i.vertexColors=this.vertexColors,i.opacity=this.opacity,i.transparent=this.transparent,i.blendSrc=this.blendSrc,i.blendDst=this.blendDst,i.blendEquation=this.blendEquation,i.blendSrcAlpha=this.blendSrcAlpha,i.blendDstAlpha=this.blendDstAlpha,i.blendEquationAlpha=this.blendEquationAlpha,i.blendColor=this.blendColor.getHex(),i.blendAlpha=this.blendAlpha,i.depthFunc=this.depthFunc,i.depthTest=this.depthTest,i.depthWrite=this.depthWrite,i.colorWrite=this.colorWrite,i.clipIntersection=this.clipIntersection,i.clipShadows=this.clipShadows,i.stencilWriteMask=this.stencilWriteMask,i.stencilFunc=this.stencilFunc,i.stencilRef=this.stencilRef,i.stencilFuncMask=this.stencilFuncMask,i.stencilFail=this.stencilFail,i.stencilZFail=this.stencilZFail,i.stencilZPass=this.stencilZPass,i.stencilWrite=this.stencilWrite,i.polygonOffset=this.polygonOffset,i.polygonOffsetFactor=this.polygonOffsetFactor,i.polygonOffsetUnits=this.polygonOffsetUnits,i.dithering=this.dithering,i.alphaTest=this.alphaTest,i.alphaHash=this.alphaHash,i.alphaToCoverage=this.alphaToCoverage,i.premultipliedAlpha=this.premultipliedAlpha,i.forceSinglePass=this.forceSinglePass,i.allowOverride=this.allowOverride,i.visible=this.visible,i.toneMapped=this.toneMapped,i.name=this.name,this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(i.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(i.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(i.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(i.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(i.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(i.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(i.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(i.clippingPlanes=this.clippingPlanes.map(r=>r.toJSON())),this.rotation!==void 0&&(i.rotation=this.rotation),this.depthPacking!==void 0&&(i.depthPacking=this.depthPacking),this.linewidth!==void 0&&(i.linewidth=this.linewidth),this.linecap!==void 0&&(i.linecap=this.linecap),this.linejoin!==void 0&&(i.linejoin=this.linejoin),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.wireframe!==void 0&&(i.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(i.flatShading=this.flatShading),this.fog!==void 0&&(i.fog=this.fog),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let l in r){let h=r[l];delete h.metadata,o.push(h)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new tt().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(i=>new Cn().fromJSON(i))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let i=e.normalScale;Array.isArray(i)===!1&&(i=[i,i]),this.normalScale=new We().fromArray(i)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new We().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var vi=new k,jc=new k,$o=new k,qo=new k,wi=class{constructor(e=new k,t=new k(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,vi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=vi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(vi.copy(this.origin).addScaledVector(this.direction,t),vi.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){jc.copy(e).add(t).multiplyScalar(.5),$o.copy(t).sub(e).normalize(),qo.copy(this.origin).sub(jc);let r=e.distanceTo(t)*.5,o=-this.direction.dot($o),l=qo.dot(this.direction),h=-qo.dot($o),c=qo.lengthSq(),d=Math.abs(1-o*o),g,a,m,_;if(d>0)if(g=o*h-l,a=o*l-h,_=r*d,g>=0)if(a>=-_)if(a<=_){let S=1/d;g*=S,a*=S,m=g*(g+o*a+2*l)+a*(o*g+a+2*h)+c}else a=r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;else a=-r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;else a<=-_?(g=Math.max(0,-(-o*r+l)),a=g>0?-r:Math.min(Math.max(-r,-h),r),m=-g*g+a*(a+2*h)+c):a<=_?(g=0,a=Math.min(Math.max(-r,-h),r),m=a*(a+2*h)+c):(g=Math.max(0,-(o*r+l)),a=g>0?r:Math.min(Math.max(-r,-h),r),m=-g*g+a*(a+2*h)+c);else a=o>0?-r:r,g=Math.max(0,-(o*a+l)),m=-g*g+a*(a+2*h)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,g),s&&s.copy(jc).addScaledVector($o,a),m}intersectSphere(e,t){if(e.radius<0)return null;vi.subVectors(e.center,this.origin);let i=vi.dot(this.direction),s=vi.dot(vi)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),l=i-o,h=i+o;return h<0?null:l<0?this.at(h,t):this.at(l,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,l,h,c=1/this.direction.x,d=1/this.direction.y,g=1/this.direction.z,a=this.origin;return c>=0?(i=(e.min.x-a.x)*c,s=(e.max.x-a.x)*c):(i=(e.max.x-a.x)*c,s=(e.min.x-a.x)*c),d>=0?(r=(e.min.y-a.y)*d,o=(e.max.y-a.y)*d):(r=(e.max.y-a.y)*d,o=(e.min.y-a.y)*d),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),g>=0?(l=(e.min.z-a.z)*g,h=(e.max.z-a.z)*g):(l=(e.max.z-a.z)*g,h=(e.min.z-a.z)*g),i>h||l>s)||((l>i||i!==i)&&(i=l),(h<s||s!==s)&&(s=h),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,vi)!==null}intersectTriangle(e,t,i,s,r){let o=this.origin,l=this.direction,h=l.x,c=l.y,d=l.z,g=e.x-o.x,a=e.y-o.y,m=e.z-o.z,_=t.x-o.x,S=t.y-o.y,p=t.z-o.z,f=i.x-o.x,M=i.y-o.y,I=i.z-o.z,E=Math.abs(h),P=Math.abs(c),R=Math.abs(d),x,w,X,O,B,Z,K,C,q,te,$,de;if(E>=P&&E>=R?(X=h,Z=g,q=_,de=f,h>=0?(x=c,w=d,O=a,B=m,K=S,C=p,te=M,$=I):(x=d,w=c,O=m,B=a,K=p,C=S,te=I,$=M)):P>=R?(X=c,Z=a,q=S,de=M,c>=0?(x=d,w=h,O=m,B=g,K=p,C=_,te=I,$=f):(x=h,w=d,O=g,B=m,K=_,C=p,te=f,$=I)):(X=d,Z=m,q=p,de=I,d>=0?(x=h,w=c,O=g,B=a,K=_,C=S,te=f,$=M):(x=c,w=h,O=a,B=g,K=S,C=_,te=M,$=f)),X===0)return null;let J=x/X,ce=w/X,ae=1/X,De=O-J*Z,Ve=B-ce*Z,ee=K-J*q,j=C-ce*q,ue=te-J*de,Me=$-ce*de,me=ue*j-Me*ee,Be=De*Me-Ve*ue,Ze=ee*Ve-j*De;if(s){if(me<0||Be<0||Ze<0)return null}else if((me<0||Be<0||Ze<0)&&(me>0||Be>0||Ze>0))return null;let Oe=me+Be+Ze;if(Oe===0)return null;let et=ae*(me*Z+Be*q+Ze*de);return(Oe>0?et<0:et>0)?null:this.at(et/Oe,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},wa=class extends ai{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new tt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Mi,this.combine=_h,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},gf=new _t,ls=new wi,Yo=new Gi,_f=new k,Zo=new k,Jo=new k,Ko=new k,Qc=new k,jo=new k,xf=new k,Qo=new k,On=class extends Dt{constructor(e=new on,t=new wa){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let l=this.morphTargetInfluences;if(r&&l){jo.set(0,0,0);for(let h=0,c=r.length;h<c;h++){let d=l[h],g=r[h];d!==0&&(Qc.fromBufferAttribute(g,e),o?jo.addScaledVector(Qc,d):jo.addScaledVector(Qc.sub(t),d))}t.add(jo)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Yo.copy(i.boundingSphere),Yo.applyMatrix4(r),ls.copy(e.ray).recast(e.near),!(Yo.containsPoint(ls.origin)===!1&&(ls.intersectSphere(Yo,_f)===null||ls.origin.distanceToSquared(_f)>(e.far-e.near)**2))&&(gf.copy(r).invert(),ls.copy(e.ray).applyMatrix4(gf),!(i.boundingBox!==null&&ls.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,ls)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,l=r.index,h=r.attributes.position,c=r.attributes.uv,d=r.attributes.uv1,g=r.attributes.normal,a=r.groups,m=r.drawRange;if(l!==null)if(Array.isArray(o))for(let _=0,S=a.length;_<S;_++){let p=a[_],f=o[p.materialIndex],M=Math.max(p.start,m.start),I=Math.min(l.count,Math.min(p.start+p.count,m.start+m.count));for(let E=M,P=I;E<P;E+=3){let R=l.getX(E),x=l.getX(E+1),w=l.getX(E+2);s=ea(this,f,e,i,c,d,g,R,x,w),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let _=Math.max(0,m.start),S=Math.min(l.count,m.start+m.count);for(let p=_,f=S;p<f;p+=3){let M=l.getX(p),I=l.getX(p+1),E=l.getX(p+2);s=ea(this,o,e,i,c,d,g,M,I,E),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}else if(h!==void 0)if(Array.isArray(o))for(let _=0,S=a.length;_<S;_++){let p=a[_],f=o[p.materialIndex],M=Math.max(p.start,m.start),I=Math.min(h.count,Math.min(p.start+p.count,m.start+m.count));for(let E=M,P=I;E<P;E+=3){let R=E,x=E+1,w=E+2;s=ea(this,f,e,i,c,d,g,R,x,w),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let _=Math.max(0,m.start),S=Math.min(h.count,m.start+m.count);for(let p=_,f=S;p<f;p+=3){let M=p,I=p+1,E=p+2;s=ea(this,o,e,i,c,d,g,M,I,E),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}}};function C_(n,e,t,i,s,r,o,l){let h;if(e.side===_n?h=i.intersectTriangle(o,r,s,!0,l):h=i.intersectTriangle(s,r,o,e.side===Zi,l),h===null)return null;Qo.copy(l),Qo.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Qo);return c<t.near||c>t.far?null:{distance:c,point:Qo.clone(),object:n}}function ea(n,e,t,i,s,r,o,l,h,c){n.getVertexPosition(l,Zo),n.getVertexPosition(h,Jo),n.getVertexPosition(c,Ko);let d=C_(n,e,t,i,Zo,Jo,Ko,xf);if(d){let g=new k;zi.getBarycoord(xf,Zo,Jo,Ko,g),s&&(d.uv=zi.getInterpolatedAttribute(s,l,h,c,g,new We)),r&&(d.uv1=zi.getInterpolatedAttribute(r,l,h,c,g,new We)),o&&(d.normal=zi.getInterpolatedAttribute(o,l,h,c,g,new k),d.normal.dot(i.direction)>0&&d.normal.multiplyScalar(-1));let a={a:l,b:h,c,normal:new k,materialIndex:0};zi.getNormal(Zo,Jo,Ko,a.normal),d.face=a,d.barycoord=g}return d}var Aa=class extends gn{constructor(e=null,t=1,i=1,s,r,o,l,h,c=Yt,d=Yt,g,a){super(null,o,l,h,c,d,s,r,g,a),this.isDataTexture=!0,this.image={data:e,width:t,height:i},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var cs=new Gi,P_=new We(.5,.5),ta=new k,Hi=class{constructor(e=new Cn,t=new Cn,i=new Cn,s=new Cn,r=new Cn,o=new Cn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let l=this.planes;return l[0].copy(e),l[1].copy(t),l[2].copy(i),l[3].copy(s),l[4].copy(r),l[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Un,i=!1){let s=this.planes,r=e.elements,o=r[0],l=r[1],h=r[2],c=r[3],d=r[4],g=r[5],a=r[6],m=r[7],_=r[8],S=r[9],p=r[10],f=r[11],M=r[12],I=r[13],E=r[14],P=r[15];if(s[0].setComponents(c-o,m-d,f-_,P-M).normalize(),s[1].setComponents(c+o,m+d,f+_,P+M).normalize(),s[2].setComponents(c+l,m+g,f+S,P+I).normalize(),s[3].setComponents(c-l,m-g,f-S,P-I).normalize(),i)s[4].setComponents(h,a,p,E).normalize(),s[5].setComponents(c-h,m-a,f-p,P-E).normalize();else if(s[4].setComponents(c-h,m-a,f-p,P-E).normalize(),t===Un)s[5].setComponents(c+h,m+a,f+p,P+E).normalize();else if(t===Gs)s[5].setComponents(h,a,p,E).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),cs.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),cs.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(cs)}intersectsSprite(e){cs.center.set(0,0,0);let t=P_.distanceTo(e.center);return cs.radius=.7071067811865476+t,cs.applyMatrix4(e.matrixWorld),this.intersectsSphere(cs)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(ta.x=s.normal.x>0?e.max.x:e.min.x,ta.y=s.normal.y>0?e.max.y:e.min.y,ta.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(ta)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},yf=new _t,Ea=class n{constructor(){this.coordinateSystem=Un,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,i=this._frustums;for(let s=0;s<t.length;s++){let r=t[s];yf.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),i[s]===void 0&&(i[s]=new Hi),i[s].setFromProjectionMatrix(yf,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,i=e._frustums;for(let s=0;s<e._count;s++)t[s]===void 0&&(t[s]=new Hi),t[s].copy(i[s]);return this._count=e._count,this}clone(){return new n().copy(this)}};var Ys=class extends ai{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new tt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Ta=new k,Ra=new k,vf=new _t,wr=new wi,na=new Gi,eh=new k,bf=new k,Ca=class extends Dt{constructor(e=new on,t=new Ys){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)Ta.fromBufferAttribute(t,s-1),Ra.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=Ta.distanceTo(Ra);e.setAttribute("lineDistance",new yn(i,1))}else ze("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),na.copy(i.boundingSphere),na.applyMatrix4(s),na.radius+=r,e.ray.intersectsSphere(na)===!1)return;vf.copy(s).invert(),wr.copy(e.ray).applyMatrix4(vf);let l=r/((this.scale.x+this.scale.y+this.scale.z)/3),h=l*l,c=this.isLineSegments?2:1,d=i.index,a=i.attributes.position;if(d!==null){let m=Math.max(0,o.start),_=Math.min(d.count,o.start+o.count);for(let S=m,p=_-1;S<p;S+=c){let f=d.getX(S),M=d.getX(S+1),I=ia(this,e,wr,h,f,M,S);I&&t.push(I)}if(this.isLineLoop){let S=d.getX(_-1),p=d.getX(m),f=ia(this,e,wr,h,S,p,_-1);f&&t.push(f)}}else{let m=Math.max(0,o.start),_=Math.min(a.count,o.start+o.count);for(let S=m,p=_-1;S<p;S+=c){let f=ia(this,e,wr,h,S,S+1,S);f&&t.push(f)}if(this.isLineLoop){let S=ia(this,e,wr,h,_-1,m,_-1);S&&t.push(S)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}};function ia(n,e,t,i,s,r,o){let l=n.geometry.attributes.position;if(Ta.fromBufferAttribute(l,s),Ra.fromBufferAttribute(l,r),t.distanceSqToSegment(Ta,Ra,eh,bf)>i)return;eh.applyMatrix4(n.matrixWorld);let c=e.ray.origin.distanceTo(eh);if(!(c<e.near||c>e.far))return{distance:c,point:bf.clone().applyMatrix4(n.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:n}}var Sf=new k,Mf=new k,Or=class extends Ca{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[];for(let s=0,r=t.count;s<r;s+=2)Sf.fromBufferAttribute(t,s),Mf.fromBufferAttribute(t,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+Sf.distanceTo(Mf);e.setAttribute("lineDistance",new yn(i,1))}else ze("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Zs=class extends ai{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new tt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},wf=new _t,oh=new wi,sa=new Gi,ra=new k,Fr=class extends Dt{constructor(e=new on,t=new Zs){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Points.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),sa.copy(i.boundingSphere),sa.applyMatrix4(s),sa.radius+=r,e.ray.intersectsSphere(sa)===!1)return;wf.copy(s).invert(),oh.copy(e.ray).applyMatrix4(wf);let l=r/((this.scale.x+this.scale.y+this.scale.z)/3),h=l*l,c=i.index,g=i.attributes.position;if(c!==null){let a=Math.max(0,o.start),m=Math.min(c.count,o.start+o.count);for(let _=a,S=m;_<S;_++){let p=c.getX(_);ra.fromBufferAttribute(g,p),Af(ra,p,h,s,e,t,this)}}else{let a=Math.max(0,o.start),m=Math.min(g.count,o.start+o.count);for(let _=a,S=m;_<S;_++)ra.fromBufferAttribute(g,_),Af(ra,_,h,s,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let l=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=r}}}}};function Af(n,e,t,i,s,r,o){let l=oh.distanceSqToPoint(n);if(l<t){let h=new k;oh.closestPointToPoint(n,h),h.applyMatrix4(i);let c=s.ray.origin.distanceTo(h);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(l),point:h,index:e,face:null,faceIndex:null,barycoord:null,object:o})}}var Br=class extends gn{constructor(e=[],t=fs,i,s,r,o,l,h,c,d){super(e,t,i,s,r,o,l,h,c,d),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},kr=class extends gn{constructor(e,t,i,s,r,o,l,h,c){super(e,t,i,s,r,o,l,h,c),this.isCanvasTexture=!0,this.needsUpdate=!0}};var Ai=class extends gn{constructor(e,t,i=Yn,s,r,o,l=Yt,h=Yt,c,d=Si,g=1){if(d!==Si&&d!==Ti)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let a={width:e,height:t,depth:g};super(a,s,r,o,l,h,d,i,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new Xs(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},zr=class extends Ai{constructor(e,t=Yn,i=fs,s,r,o=Yt,l=Yt,h,c=Si){let d={width:e,height:e,depth:1},g=[d,d,d,d,d,d];super(e,e,t,i,s,r,o,l,h,c),this.image=g,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},Vr=class extends gn{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},Js=class n extends on{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let l=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let h=[],c=[],d=[],g=[],a=0,m=0;_("z","y","x",-1,-1,i,t,e,o,r,0),_("z","y","x",1,-1,i,t,-e,o,r,1),_("x","z","y",1,1,e,i,t,s,o,2),_("x","z","y",1,-1,e,i,-t,s,o,3),_("x","y","z",1,-1,e,t,i,s,r,4),_("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(h),this.setAttribute("position",new yn(c,3)),this.setAttribute("normal",new yn(d,3)),this.setAttribute("uv",new yn(g,2));function _(S,p,f,M,I,E,P,R,x,w,X){let O=E/x,B=P/w,Z=E/2,K=P/2,C=R/2,q=x+1,te=w+1,$=0,de=0,J=new k;for(let ce=0;ce<te;ce++){let ae=ce*B-K;for(let De=0;De<q;De++){let Ve=De*O-Z;J[S]=Ve*M,J[p]=ae*I,J[f]=C,c.push(J.x,J.y,J.z),J[S]=0,J[p]=0,J[f]=R>0?1:-1,d.push(J.x,J.y,J.z),g.push(De/x),g.push(1-ce/w),$+=1}}for(let ce=0;ce<w;ce++)for(let ae=0;ae<x;ae++){let De=a+ae+q*ce,Ve=a+ae+q*(ce+1),ee=a+(ae+1)+q*(ce+1),j=a+(ae+1)+q*ce;h.push(De,Ve,j),h.push(Ve,ee,j),de+=6}l.addGroup(m,de,X),m+=de,a+=$}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var Gr=class n extends on{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,l=Math.floor(i),h=Math.floor(s),c=l+1,d=h+1,g=e/l,a=t/h,m=[],_=[],S=[],p=[];for(let f=0;f<d;f++){let M=f*a-o;for(let I=0;I<c;I++){let E=I*g-r;_.push(E,-M,0),S.push(0,0,1),p.push(I/l),p.push(1-f/h)}}for(let f=0;f<h;f++)for(let M=0;M<l;M++){let I=M+c*f,E=M+c*(f+1),P=M+1+c*(f+1),R=M+1+c*f;m.push(I,E,R),m.push(E,P,R)}this.setIndex(m),this.setAttribute("position",new yn(_,3)),this.setAttribute("normal",new yn(S,3)),this.setAttribute("uv",new yn(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}};function ms(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];if(Ef(s))s.isRenderTargetTexture?(ze("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone();else if(Array.isArray(s))if(Ef(s[0])){let r=[];for(let o=0,l=s.length;o<l;o++)r[o]=s[o].clone();e[t][i]=r}else e[t][i]=s.slice();else e[t][i]=s}}return e}function an(n){let e={};for(let t=0;t<n.length;t++){let i=ms(n[t]);for(let s in i)e[s]=i[s]}return e}function Ef(n){return n&&(n.isColor||n.isMatrix3||n.isMatrix4||n.isVector2||n.isVector3||n.isVector4||n.isTexture||n.isQuaternion)}function I_(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Gh(n){let e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:at.workingColorSpace}var bp={clone:ms,merge:an},L_=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,D_=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,li=class extends ai{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=L_,this.fragmentShader=D_,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=ms(e.uniforms),this.uniformsGroups=I_(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let i in e.uniforms){let s=e.uniforms[i];switch(this.uniforms[i]={},s.type){case"t":this.uniforms[i].value=t[s.value]||null;break;case"c":this.uniforms[i].value=new tt().setHex(s.value);break;case"v2":this.uniforms[i].value=new We().fromArray(s.value);break;case"v3":this.uniforms[i].value=new k().fromArray(s.value);break;case"v4":this.uniforms[i].value=new wt().fromArray(s.value);break;case"m3":this.uniforms[i].value=new qe().fromArray(s.value);break;case"m4":this.uniforms[i].value=new _t().fromArray(s.value);break;default:this.uniforms[i].value=s.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let i in e.extensions)this.extensions[i]=e.extensions[i];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},Pa=class extends li{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Hr=class extends ai{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new tt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new tt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Pl,this.normalScale=new We(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Mi,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}};var Ia=class extends ai{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=rp,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},La=class extends ai{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function Fs(n,e){return!n||n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function oa(n){return n!==void 0&&n.inTangents!==void 0&&n.outTangents!==void 0}var Wi=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let l=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===l)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let l=t[1];e<l&&(i=2,r=l);for(let h=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===h)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let l=i+o>>>1;e<t[l]?o=l:i=l+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Da=class extends Wi{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:ih,endingEnd:ih}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,l=s[r],h=s[o];if(l===void 0)switch(this.getSettings_().endingStart){case sh:r=e,l=2*t-i;break;case rh:r=s.length-2,l=t+s[r]-s[r+1];break;default:r=e,l=i}if(h===void 0)switch(this.getSettings_().endingEnd){case sh:o=e,h=2*i-t;break;case rh:o=1,h=i+s[1]-s[0];break;default:o=e-1,h=t}let c=(i-t)*.5,d=this.valueSize;this._weightPrev=c/(t-l),this._weightNext=c/(h-i),this._offsetPrev=r*d,this._offsetNext=o*d}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,d=this._offsetPrev,g=this._offsetNext,a=this._weightPrev,m=this._weightNext,_=(i-t)/(s-t),S=_*_,p=S*_,f=-a*p+2*a*S-a*_,M=(1+a)*p+(-1.5-2*a)*S+(-.5+a)*_+1,I=(-1-m)*p+(1.5+m)*S+.5*_,E=m*p-m*S;for(let P=0;P!==l;++P)r[P]=f*o[d+P]+M*o[c+P]+I*o[h+P]+E*o[g+P];return r}},Na=class extends Wi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,d=(i-t)/(s-t),g=1-d;for(let a=0;a!==l;++a)r[a]=o[c+a]*g+o[h+a]*d;return r}},Ua=class extends Wi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Oa=class extends Wi{interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=e*l,c=h-l,d=this.inTangents,g=this.outTangents;if(!d||!g){let _=(i-t)/(s-t),S=1-_;for(let p=0;p!==l;++p)r[p]=o[c+p]*S+o[h+p]*_;return r}let a=l*2,m=e-1;for(let _=0;_!==l;++_){let S=o[c+_],p=o[h+_],f=m*a+_*2,M=g[f],I=g[f+1],E=e*a+_*2,P=d[E],R=d[E+1],x=U_(i,t,M,P,s);r[_]=Sp(x,S,I,R,p)}return r}};function Sp(n,e,t,i,s){let r=1-n;return r*r*r*e+3*r*r*n*t+3*r*n*n*i+n*n*n*s}function N_(n,e,t,i,s){let r=1-n;return 3*r*r*(t-e)+6*r*n*(i-t)+3*n*n*(s-i)}function U_(n,e,t,i,s){let r=(n-e)/(s-e);for(let o=0;o<8;o++){let l=Sp(r,e,t,i,s)-n;if(Math.abs(l)<1e-10)break;let h=N_(r,e,t,i,s);if(Math.abs(h)<1e-10)break;r=Math.max(0,Math.min(1,r-l/h))}return r}var Ln=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Fs(t,this.TimeBufferType),this.values=Fs(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Fs(e.times,Array),values:Fs(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s),oa(e.settings)&&(i.settings={inTangents:Fs(e.settings.inTangents,Array),outTangents:Fs(e.settings.outTangents,Array)})}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Ua(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Na(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Da(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Oa(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case Rr:t=this.InterpolantFactoryMethodDiscrete;break;case va:t=this.InterpolantFactoryMethodLinear;break;case ca:t=this.InterpolantFactoryMethodSmooth;break;case nh:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return ze("KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Rr;case this.InterpolantFactoryMethodLinear:return va;case this.InterpolantFactoryMethodSmooth:return ca;case this.InterpolantFactoryMethodBezier:return nh}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e;oa(this.settings)&&(Tf(this.settings.inTangents,e),Tf(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e;oa(this.settings)&&(Rf(this.settings.inTangents,e),Rf(this.settings.outTangents,e))}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let l=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*l,o*l)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(Xe("KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(Xe("KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let l=0;l!==r;l++){let h=i[l];if(typeof h=="number"&&isNaN(h)){Xe("KeyframeTrack: Time is not a valid number.",this,l,h),e=!1;break}if(o!==null&&o>h){Xe("KeyframeTrack: Out of order keys.",this,l,h,o),e=!1;break}o=h}if(s!==void 0&&Kg(s))for(let l=0,h=s.length;l!==h;++l){let c=s[l];if(isNaN(c)){Xe("KeyframeTrack: Value is not a valid number.",this,l,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===ca,r=e.length-1,o=1;for(let l=1;l<r;++l){let h=!1,c=e[l],d=e[l+1];if(c!==d&&(l!==1||c!==e[0]))if(s)h=!0;else{let g=l*i,a=g-i,m=g+i;for(let _=0;_!==i;++_){let S=t[g+_];if(S!==t[a+_]||S!==t[m+_]){h=!0;break}}}if(h){if(l!==o){e[o]=e[l];let g=l*i,a=o*i;for(let m=0;m!==i;++m)t[a+m]=t[g+m]}++o}}if(r>0){e[o]=e[r];for(let l=r*i,h=o*i,c=0;c!==i;++c)t[h+c]=t[l+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,oa(this.settings)&&(s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),s}};function Tf(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]+=e}function Rf(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]*=e}Ln.prototype.ValueTypeName="";Ln.prototype.TimeBufferType=Float32Array;Ln.prototype.ValueBufferType=Float32Array;Ln.prototype.DefaultInterpolation=va;var Xi=class extends Ln{constructor(e,t,i){super(e,t,i)}};Xi.prototype.ValueTypeName="bool";Xi.prototype.ValueBufferType=Array;Xi.prototype.DefaultInterpolation=Rr;Xi.prototype.InterpolantFactoryMethodLinear=void 0;Xi.prototype.InterpolantFactoryMethodSmooth=void 0;var Fa=class extends Ln{constructor(e,t,i,s){super(e,t,i,s)}};Fa.prototype.ValueTypeName="color";var Ba=class extends Ln{constructor(e,t,i,s){super(e,t,i,s)}};Ba.prototype.ValueTypeName="number";var ka=class extends Wi{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,l=this.valueSize,h=(i-t)/(s-t),c=e*l;for(let d=c+l;c!==d;c+=4)Pn.slerpFlat(r,0,o,c-l,o,c,h);return r}},Wr=class extends Ln{constructor(e,t,i,s){super(e,t,i,s)}InterpolantFactoryMethodLinear(e){return new ka(this.times,this.values,this.getValueSize(),e)}};Wr.prototype.ValueTypeName="quaternion";Wr.prototype.InterpolantFactoryMethodSmooth=void 0;var $i=class extends Ln{constructor(e,t,i){super(e,t,i)}};$i.prototype.ValueTypeName="string";$i.prototype.ValueBufferType=Array;$i.prototype.DefaultInterpolation=Rr;$i.prototype.InterpolantFactoryMethodLinear=void 0;$i.prototype.InterpolantFactoryMethodSmooth=void 0;var za=class extends Ln{constructor(e,t,i,s){super(e,t,i,s)}};za.prototype.ValueTypeName="vector";var Va=class{constructor(e,t,i){let s=this,r=!1,o=0,l=0,h,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this._abortController=null,this.itemStart=function(d){l++,r===!1&&s.onStart!==void 0&&s.onStart(d,o,l),r=!0},this.itemEnd=function(d){o++,s.onProgress!==void 0&&s.onProgress(d,o,l),o===l&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(d){s.onError!==void 0&&s.onError(d)},this.resolveURL=function(d){return d=d.normalize("NFC"),h?h(d):d},this.setURLModifier=function(d){return h=d,this},this.addHandler=function(d,g){return c.push(d,g),this},this.removeHandler=function(d){let g=c.indexOf(d);return g!==-1&&c.splice(g,2),this},this.getHandler=function(d){for(let g=0,a=c.length;g<a;g+=2){let m=c[g],_=c[g+1];if(m.global&&(m.lastIndex=0),m.test(d))return _}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},Mp=new Va,Ga=class{constructor(e){this.manager=e!==void 0?e:Mp,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};Ga.DEFAULT_MATERIAL_NAME="__DEFAULT";var Xr=class extends Dt{static registerNode(e){this.prototype._lightNode=e}constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new tt(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},$r=class extends Xr{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Dt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new tt(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}toJSON(e){let t=super.toJSON(e);return t.object.groundColor=this.groundColor.getHex(),t}},th=new _t,Cf=new k,Pf=new k,Ha=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new We(512,512),this.mapType=vn,this.map=null,this.mapPass=null,this.matrix=new _t,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Hi,this._frameExtents=new We(1,1),this._viewportCount=1,this._viewports=[new wt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;Cf.setFromMatrixPosition(e.matrixWorld),t.position.copy(Cf),Pf.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Pf),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,i,s){th.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),i.setFromProjectionMatrix(th,e.coordinateSystem,e.reversedDepth);let r=this._frameExtents,o=s?s.z/r.x:1,l=s?s.w/r.y:1,h=s?s.x/r.x:0,c=s?s.y/r.y:0;e.coordinateSystem===Gs||e.reversedDepth?t.set(.5*o,0,0,.5*o+h,0,.5*l,0,.5*l+c,0,0,1,0,0,0,0,1):t.set(.5*o,0,0,.5*o+h,0,.5*l,0,.5*l+c,0,0,.5,.5,0,0,0,1),t.multiply(th)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.mapType=e.mapType,this.biasNode=e.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.mapType=this.mapType,e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},aa=new k,la=new Pn,ri=new k,qr=class extends Dt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new _t,this.projectionMatrix=new _t,this.projectionMatrixInverse=new _t,this.coordinateSystem=Un,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(aa,la,ri),ri.x===1&&ri.y===1&&ri.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(aa,la,ri.set(1,1,1)).invert()}updateWorldMatrix(e,t,i=!1){super.updateWorldMatrix(e,t,i),this.matrixWorld.decompose(aa,la,ri),ri.x===1&&ri.y===1&&ri.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(aa,la,ri.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},ki=new k,If=new We,Lf=new We,pn=class extends qr{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Ws*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Er*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Ws*2*Math.atan(Math.tan(Er*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,i){ki.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(ki.x,ki.y).multiplyScalar(-e/ki.z),ki.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(ki.x,ki.y).multiplyScalar(-e/ki.z)}getViewSize(e,t){return this.getViewBounds(e,If,Lf),t.subVectors(Lf,If)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Er*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let h=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/h,t-=o.offsetY*i/c,s*=o.width/h,i*=o.height/c}let l=this.filmOffset;l!==0&&(r+=e*l/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}};var Yr=class extends qr{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,l=s+t,h=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,d=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,l-=d*this.view.offsetY,h=l-d*this.view.height}this.projectionMatrix.makeOrthographic(r,o,l,h,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},ah=class extends Ha{constructor(){super(new Yr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Zr=class extends Xr{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Dt.DEFAULT_UP),this.updateMatrix(),this.target=new Dt,this.shadow=new ah}dispose(){super.dispose(),this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}};var Bs=-90,ks=1,Ks=class extends Dt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new pn(Bs,ks,e,t);s.layers=this.layers,this.add(s);let r=new pn(Bs,ks,e,t);r.layers=this.layers,this.add(r);let o=new pn(Bs,ks,e,t);o.layers=this.layers,this.add(o);let l=new pn(Bs,ks,e,t);l.layers=this.layers,this.add(l);let h=new pn(Bs,ks,e,t);h.layers=this.layers,this.add(h);let c=new pn(Bs,ks,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,l,h]=t;for(let c of t)this.remove(c);if(e===Un)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),l.up.set(0,1,0),l.lookAt(0,0,1),h.up.set(0,1,0),h.lookAt(0,0,-1);else if(e===Gs)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),l.up.set(0,-1,0),l.lookAt(0,0,1),h.up.set(0,-1,0),h.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,l,h,c,d]=this.children,g=e.getRenderTarget(),a=e.getActiveCubeFace(),m=e.getActiveMipmapLevel(),_=e.xr.enabled;e.xr.enabled=!1;let S=i.texture.mipmapsAutoUpdate;i.texture.mipmapsAutoUpdate=!1;let p=!1;e.isWebGLRenderer===!0?p=e.state.buffers.depth.getReversed():p=e.reversedDepthBuffer,e.setRenderTarget(i,0,s),p&&e.autoClear===!1&&e.clearDepth(),e.render(t,r),e.setRenderTarget(i,1,s),p&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(i,2,s),p&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(i,3,s),p&&e.autoClear===!1&&e.clearDepth(),e.render(t,h),e.setRenderTarget(i,4,s),p&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),i.texture.mipmapsAutoUpdate=S,e.setRenderTarget(i,5,s),p&&e.autoClear===!1&&e.clearDepth(),e.render(t,d),e.setRenderTarget(g,a,m),e.xr.enabled=_,i.texture.needsPMREMUpdate=!0}},Wa=class extends pn{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}};var Hh="\\[\\]\\.:\\/",O_=new RegExp("["+Hh+"]","g"),Wh="[^"+Hh+"]",F_="[^"+Hh.replace("\\.","")+"]",B_=/((?:WC+[\/:])*)/.source.replace("WC",Wh),k_=/(WCOD+)?/.source.replace("WCOD",F_),z_=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Wh),V_=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Wh),G_=new RegExp("^"+B_+k_+z_+V_+"$"),H_=["material","materials","bones","map"],lh=class{constructor(e,t,i){let s=i||St.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},St=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(O_,"")}static parseTrackName(e){let t=G_.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);H_.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let l=r[o];if(l.name===t||l.uuid===t)return l;let h=i(l.children);if(h)return h}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){ze("PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){Xe("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){Xe("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){Xe("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let d=0;d<e.length;d++)if(e[d].name===c){c=d;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){Xe("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){Xe("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){Xe("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){Xe("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;Xe("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let l=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?l=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(l=this.Versioning.MatrixWorldNeedsUpdate);let h=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){Xe("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){Xe("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}h=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(h=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(h=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[h],this.setValue=this.SetterByBindingTypeAndVersioning[h][l]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};St.Composite=lh;St.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};St.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};St.prototype.GetterByBindingType=[St.prototype._getValue_direct,St.prototype._getValue_array,St.prototype._getValue_arrayElement,St.prototype._getValue_toArray];St.prototype.SetterByBindingTypeAndVersioning=[[St.prototype._setValue_direct,St.prototype._setValue_direct_setNeedsUpdate,St.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[St.prototype._setValue_array,St.prototype._setValue_array_setNeedsUpdate,St.prototype._setValue_array_setMatrixWorldNeedsUpdate],[St.prototype._setValue_arrayElement,St.prototype._setValue_arrayElement_setNeedsUpdate,St.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[St.prototype._setValue_fromArray,St.prototype._setValue_fromArray_setNeedsUpdate,St.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var AS=new Float32Array(1);var Df=new _t,Jr=class{constructor(e,t,i=0,s=1/0){this.ray=new wi(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new $s,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,t.projectionMatrix.elements[14]).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):Xe("Raycaster: Unsupported camera type: "+t.type)}setFromXRController(e){return Df.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Df),this}intersectObject(e,t=!0,i=[]){return ch(e,this,i,t),i.sort(Nf),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)ch(e[s],this,i,t);return i.sort(Nf),i}};function Nf(n,e){return n.distance-e.distance}function ch(n,e,t,i){let s=!0;if(n.layers.test(e.layers)&&n.raycast(e,t)===!1&&(s=!1),s===!0&&i===!0){let r=n.children;for(let o=0,l=r.length;o<l;o++)ch(r[o],e,t,!0)}}var js=class{constructor(e=1,t=0,i=0){this.radius=e,this.phi=t,this.theta=i}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=it(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(it(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};var hh=class{static{this.prototype.isMatrix2=!0}constructor(e,t,i,s){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,i,s)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let i=0;i<4;i++)this.elements[i]=e[i+t];return this}set(e,t,i,s){let r=this.elements;return r[0]=e,r[2]=t,r[1]=i,r[3]=s,this}};var Kr=class extends qn{constructor(e,t=null){super(),this.object=e,this.domElement=t,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(e){this.domElement!==null&&this.disconnect(),this.domElement=e}disconnect(){}dispose(){}update(){}};function Xh(n,e,t,i){let s=W_(i);switch(t){case Ph:return n*e;case Lh:return n*e/s.components*s.byteLength;case Ka:return n*e/s.components*s.byteLength;case Ji:return n*e*2/s.components*s.byteLength;case ja:return n*e*2/s.components*s.byteLength;case Ih:return n*e*3/s.components*s.byteLength;case Kn:return n*e*4/s.components*s.byteLength;case Qa:return n*e*4/s.components*s.byteLength;case eo:case to:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case no:case io:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case tl:case il:return Math.max(n,16)*Math.max(e,8)/4;case el:case nl:return Math.max(n,8)*Math.max(e,8)/2;case sl:case rl:case al:case ll:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case ol:case so:case cl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case hl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case ul:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case dl:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case fl:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case pl:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case ml:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case gl:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case _l:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case xl:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case yl:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case vl:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case bl:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case Sl:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case Ml:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case wl:case Al:case El:return Math.ceil(n/4)*Math.ceil(e/4)*16;case Tl:case Rl:return Math.ceil(n/4)*Math.ceil(e/4)*8;case ro:case Cl:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function W_(n){switch(n){case vn:case Eh:return{byteLength:1,components:1};case nr:case Th:case Jn:return{byteLength:2,components:1};case Za:case Ja:return{byteLength:2,components:4};case Yn:case Ya:case Zn:return{byteLength:4,components:1};case Rh:case Ch:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${n}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"187"}}));typeof window<"u"&&(window.__THREE__?ze("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="187");function Xp(){let n=null,e=!1,t=null,i=null;function s(r,o){i=n.requestAnimationFrame(s),t(r,o)}return{start:function(){e!==!0&&t!==null&&n!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n!==null&&n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function $_(n){let e=new WeakMap;function t(l,h){let c=l.array,d=l.usage,g=c.byteLength,a=n.createBuffer();n.bindBuffer(h,a),n.bufferData(h,c,d),l.onUploadCallback();let m;if(c instanceof Float32Array)m=n.FLOAT;else if(typeof Float16Array<"u"&&c instanceof Float16Array)m=n.HALF_FLOAT;else if(c instanceof Uint16Array)l.isFloat16BufferAttribute?m=n.HALF_FLOAT:m=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)m=n.SHORT;else if(c instanceof Uint32Array)m=n.UNSIGNED_INT;else if(c instanceof Int32Array)m=n.INT;else if(c instanceof Int8Array)m=n.BYTE;else if(c instanceof Uint8Array)m=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)m=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:a,type:m,bytesPerElement:c.BYTES_PER_ELEMENT,version:l.version,size:g}}function i(l,h,c){let d=h.array,g=h.updateRanges;if(n.bindBuffer(c,l),g.length===0)n.bufferSubData(c,0,d);else{g.sort((m,_)=>m.start-_.start);let a=0;for(let m=1;m<g.length;m++){let _=g[a],S=g[m];S.start<=_.start+_.count+1?_.count=Math.max(_.count,S.start+S.count-_.start):(++a,g[a]=S)}g.length=a+1;for(let m=0,_=g.length;m<_;m++){let S=g[m];n.bufferSubData(c,S.start*d.BYTES_PER_ELEMENT,d,S.start,S.count)}h.clearUpdateRanges()}h.onUploadCallback()}function s(l){return l.isInterleavedBufferAttribute&&(l=l.data),e.get(l)}function r(l){l.isInterleavedBufferAttribute&&(l=l.data);let h=e.get(l);h&&(n.deleteBuffer(h.buffer),e.delete(l))}function o(l,h){if(l.isInterleavedBufferAttribute&&(l=l.data),l.isGLBufferAttribute){let d=e.get(l);(!d||d.version<l.version)&&e.set(l,{buffer:l.buffer,type:l.type,bytesPerElement:l.elementSize,version:l.version});return}let c=e.get(l);if(c===void 0)e.set(l,t(l,h));else if(c.version<l.version){if(c.size!==l.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,l,h),c.version=l.version}}return{get:s,remove:r,update:o}}var q_=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Y_=`#ifdef USE_ALPHAHASH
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
#endif`,Z_=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,J_=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,K_=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,j_=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Q_=`#ifdef USE_AOMAP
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
#endif`,e0=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,t0=`#ifdef USE_BATCHING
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
#endif`,n0=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,i0=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,s0=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,r0=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,o0=`#ifdef USE_IRIDESCENCE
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
#endif`,a0=`#ifdef USE_BUMPMAP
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
#endif`,l0=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,c0=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,h0=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,u0=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,d0=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,f0=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,p0=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,m0=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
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
#endif`,g0=`#define PI 3.141592653589793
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
} // validated`,_0=`vec3 transformedNormal = objectNormal;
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
#endif`,x0=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,y0=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,v0=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,b0=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,S0="gl_FragColor = linearToOutputTexel( gl_FragColor );",M0=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,w0=`#ifdef USE_ENVMAP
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
#endif`,A0=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,E0=`#ifdef USE_ENVMAP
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
#endif`,T0=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,R0=`#ifdef USE_ENVMAP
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
#endif`,C0=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,P0=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,I0=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,L0=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,D0=`#ifdef USE_GRADIENTMAP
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
}`,N0=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,U0=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,O0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,F0=`uniform bool receiveShadow;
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
#include <lightprobes_pars_fragment>`,B0=`#ifdef USE_ENVMAP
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
#endif`,k0=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,z0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,V0=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,G0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,H0=`PhysicalMaterial material;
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
#endif`,W0=`uniform sampler2D dfgLUT;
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
}`,X0=`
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
#endif`,$0=`#if defined( RE_IndirectDiffuse )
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
#endif`,q0=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Y0=`#if NUM_LIGHT_PROBE_GRIDS > 0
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
#endif`,Z0=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,J0=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,K0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,j0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Q0=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,ex=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,tx=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,nx=`#if defined( USE_POINTS_UV )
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
#endif`,ix=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,sx=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,rx=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,ox=`#if defined( USE_MORPHCOLORS )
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
#endif`,ax=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,lx=`#ifdef USE_MORPHTARGETS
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
#endif`,cx=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,hx=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,ux=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,dx=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,fx=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,px=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,mx=`#ifdef USE_NORMALMAP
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
#endif`,gx=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,_x=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,xx=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,yx=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,vx=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,bx=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,Sx=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Mx=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,wx=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Ax=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Ex=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Tx=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Rx=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Cx=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Px=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,Ix=`float getShadowMask() {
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
}`,Lx=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Dx=`#ifdef USE_SKINNING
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
#endif`,Nx=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Ux=`#ifdef USE_SKINNING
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
#endif`,Ox=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Fx=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Bx=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,kx=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,zx=`#ifdef USE_TRANSMISSION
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
#endif`,Vx=`#ifdef USE_TRANSMISSION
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
#endif`,Gx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Hx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Wx=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Xx=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,$x=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,qx=`uniform sampler2D t2D;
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
}`,Yx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Zx=`uniform float backgroundBlurriness;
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
}`,Jx=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Kx=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,jx=`#include <common>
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
}`,Qx=`#if DEPTH_PACKING == 3200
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
}`,ey=`#define DISTANCE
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
}`,ty=`#define DISTANCE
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
}`,ny=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,iy=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,sy=`uniform float scale;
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
}`,ry=`uniform vec3 diffuse;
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
}`,oy=`#include <common>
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
}`,ay=`uniform vec3 diffuse;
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
}`,ly=`#define LAMBERT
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
}`,cy=`#define LAMBERT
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
}`,hy=`#define MATCAP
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
}`,uy=`#define MATCAP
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
}`,dy=`#define NORMAL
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
}`,fy=`#define NORMAL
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
}`,py=`#define PHONG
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
}`,my=`#define PHONG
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
}`,gy=`#define STANDARD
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
}`,_y=`#define STANDARD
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
}`,xy=`#define TOON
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
}`,yy=`#define TOON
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
}`,vy=`uniform float size;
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
}`,by=`uniform vec3 diffuse;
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
}`,Sy=`#include <common>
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
}`,My=`uniform vec3 color;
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
}`,wy=`uniform float rotation;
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
}`,Ay=`uniform vec3 diffuse;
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
}`,Qe={alphahash_fragment:q_,alphahash_pars_fragment:Y_,alphamap_fragment:Z_,alphamap_pars_fragment:J_,alphatest_fragment:K_,alphatest_pars_fragment:j_,aomap_fragment:Q_,aomap_pars_fragment:e0,batching_pars_vertex:t0,batching_vertex:n0,begin_vertex:i0,beginnormal_vertex:s0,bsdfs:r0,iridescence_fragment:o0,bumpmap_pars_fragment:a0,clipping_planes_fragment:l0,clipping_planes_pars_fragment:c0,clipping_planes_pars_vertex:h0,clipping_planes_vertex:u0,color_fragment:d0,color_pars_fragment:f0,color_pars_vertex:p0,color_vertex:m0,common:g0,defaultnormal_vertex:_0,displacementmap_pars_vertex:x0,displacementmap_vertex:y0,emissivemap_fragment:v0,emissivemap_pars_fragment:b0,colorspace_fragment:S0,colorspace_pars_fragment:M0,envmap_fragment:w0,envmap_common_pars_fragment:A0,envmap_pars_fragment:E0,envmap_pars_vertex:T0,envmap_physical_pars_fragment:B0,envmap_vertex:R0,fog_vertex:C0,fog_pars_vertex:P0,fog_fragment:I0,fog_pars_fragment:L0,gradientmap_pars_fragment:D0,lightmap_pars_fragment:N0,lights_lambert_fragment:U0,lights_lambert_pars_fragment:O0,lights_pars_begin:F0,lights_toon_fragment:k0,lights_toon_pars_fragment:z0,lights_phong_fragment:V0,lights_phong_pars_fragment:G0,lights_physical_fragment:H0,lights_physical_pars_fragment:W0,lights_fragment_begin:X0,lights_fragment_maps:$0,lights_fragment_end:q0,lightprobes_pars_fragment:Y0,logdepthbuf_fragment:Z0,logdepthbuf_pars_fragment:J0,logdepthbuf_pars_vertex:K0,logdepthbuf_vertex:j0,map_fragment:Q0,map_pars_fragment:ex,map_particle_fragment:tx,map_particle_pars_fragment:nx,metalnessmap_fragment:ix,metalnessmap_pars_fragment:sx,morphinstance_vertex:rx,morphcolor_vertex:ox,morphnormal_vertex:ax,morphtarget_pars_vertex:lx,morphtarget_vertex:cx,normal_fragment_begin:hx,normal_fragment_maps:ux,normal_pars_fragment:dx,normal_pars_vertex:fx,normal_vertex:px,normalmap_pars_fragment:mx,clearcoat_normal_fragment_begin:gx,clearcoat_normal_fragment_maps:_x,clearcoat_pars_fragment:xx,iridescence_pars_fragment:yx,opaque_fragment:vx,packing:bx,premultiplied_alpha_fragment:Sx,project_vertex:Mx,dithering_fragment:wx,dithering_pars_fragment:Ax,roughnessmap_fragment:Ex,roughnessmap_pars_fragment:Tx,shadowmap_pars_fragment:Rx,shadowmap_pars_vertex:Cx,shadowmap_vertex:Px,shadowmask_pars_fragment:Ix,skinbase_vertex:Lx,skinning_pars_vertex:Dx,skinning_vertex:Nx,skinnormal_vertex:Ux,specularmap_fragment:Ox,specularmap_pars_fragment:Fx,tonemapping_fragment:Bx,tonemapping_pars_fragment:kx,transmission_fragment:zx,transmission_pars_fragment:Vx,uv_pars_fragment:Gx,uv_pars_vertex:Hx,uv_vertex:Wx,worldpos_vertex:Xx,background_vert:$x,background_frag:qx,backgroundCube_vert:Yx,backgroundCube_frag:Zx,cube_vert:Jx,cube_frag:Kx,depth_vert:jx,depth_frag:Qx,distance_vert:ey,distance_frag:ty,equirect_vert:ny,equirect_frag:iy,linedashed_vert:sy,linedashed_frag:ry,meshbasic_vert:oy,meshbasic_frag:ay,meshlambert_vert:ly,meshlambert_frag:cy,meshmatcap_vert:hy,meshmatcap_frag:uy,meshnormal_vert:dy,meshnormal_frag:fy,meshphong_vert:py,meshphong_frag:my,meshphysical_vert:gy,meshphysical_frag:_y,meshtoon_vert:xy,meshtoon_frag:yy,points_vert:vy,points_frag:by,shadow_vert:Sy,shadow_frag:My,sprite_vert:wy,sprite_frag:Ay},Re={common:{diffuse:{value:new tt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new qe},alphaMap:{value:null},alphaMapTransform:{value:new qe},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new qe}},envmap:{envMap:{value:null},envMapRotation:{value:new qe},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new qe}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new qe}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new qe},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new qe},normalScale:{value:new We(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new qe},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new qe}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new qe}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new qe}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new tt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new tt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new qe},alphaTest:{value:0},uvTransform:{value:new qe}},sprite:{diffuse:{value:new tt(16777215)},opacity:{value:1},center:{value:new We(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new qe},alphaMap:{value:null},alphaMapTransform:{value:new qe},alphaTest:{value:0}}},ui={basic:{uniforms:an([Re.common,Re.specularmap,Re.envmap,Re.aomap,Re.lightmap,Re.fog]),vertexShader:Qe.meshbasic_vert,fragmentShader:Qe.meshbasic_frag},lambert:{uniforms:an([Re.common,Re.specularmap,Re.envmap,Re.aomap,Re.lightmap,Re.emissivemap,Re.bumpmap,Re.normalmap,Re.displacementmap,Re.fog,Re.lights,{emissive:{value:new tt(0)},envMapIntensity:{value:1}}]),vertexShader:Qe.meshlambert_vert,fragmentShader:Qe.meshlambert_frag},phong:{uniforms:an([Re.common,Re.specularmap,Re.envmap,Re.aomap,Re.lightmap,Re.emissivemap,Re.bumpmap,Re.normalmap,Re.displacementmap,Re.fog,Re.lights,{emissive:{value:new tt(0)},specular:{value:new tt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:Qe.meshphong_vert,fragmentShader:Qe.meshphong_frag},standard:{uniforms:an([Re.common,Re.envmap,Re.aomap,Re.lightmap,Re.emissivemap,Re.bumpmap,Re.normalmap,Re.displacementmap,Re.roughnessmap,Re.metalnessmap,Re.fog,Re.lights,{emissive:{value:new tt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Qe.meshphysical_vert,fragmentShader:Qe.meshphysical_frag},toon:{uniforms:an([Re.common,Re.aomap,Re.lightmap,Re.emissivemap,Re.bumpmap,Re.normalmap,Re.displacementmap,Re.gradientmap,Re.fog,Re.lights,{emissive:{value:new tt(0)}}]),vertexShader:Qe.meshtoon_vert,fragmentShader:Qe.meshtoon_frag},matcap:{uniforms:an([Re.common,Re.bumpmap,Re.normalmap,Re.displacementmap,Re.fog,{matcap:{value:null}}]),vertexShader:Qe.meshmatcap_vert,fragmentShader:Qe.meshmatcap_frag},points:{uniforms:an([Re.points,Re.fog]),vertexShader:Qe.points_vert,fragmentShader:Qe.points_frag},dashed:{uniforms:an([Re.common,Re.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Qe.linedashed_vert,fragmentShader:Qe.linedashed_frag},depth:{uniforms:an([Re.common,Re.displacementmap]),vertexShader:Qe.depth_vert,fragmentShader:Qe.depth_frag},normal:{uniforms:an([Re.common,Re.bumpmap,Re.normalmap,Re.displacementmap,{opacity:{value:1}}]),vertexShader:Qe.meshnormal_vert,fragmentShader:Qe.meshnormal_frag},sprite:{uniforms:an([Re.sprite,Re.fog]),vertexShader:Qe.sprite_vert,fragmentShader:Qe.sprite_frag},background:{uniforms:{uvTransform:{value:new qe},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Qe.background_vert,fragmentShader:Qe.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new qe}},vertexShader:Qe.backgroundCube_vert,fragmentShader:Qe.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Qe.cube_vert,fragmentShader:Qe.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Qe.equirect_vert,fragmentShader:Qe.equirect_frag},distance:{uniforms:an([Re.common,Re.displacementmap,{referencePosition:{value:new k},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Qe.distance_vert,fragmentShader:Qe.distance_frag},shadow:{uniforms:an([Re.lights,Re.fog,{color:{value:new tt(0)},opacity:{value:1}}]),vertexShader:Qe.shadow_vert,fragmentShader:Qe.shadow_frag}};ui.physical={uniforms:an([ui.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new qe},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new qe},clearcoatNormalScale:{value:new We(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new qe},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new qe},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new qe},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new qe},sheen:{value:0},sheenColor:{value:new tt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new qe},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new qe},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new qe},transmissionSamplerSize:{value:new We},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new qe},attenuationDistance:{value:0},attenuationColor:{value:new tt(0)},specularColor:{value:new tt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new qe},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new qe},anisotropyVector:{value:new We},anisotropyMap:{value:null},anisotropyMapTransform:{value:new qe}}]),vertexShader:Qe.meshphysical_vert,fragmentShader:Qe.meshphysical_frag};var Il={r:0,b:0,g:0},Ey=new _t,$p=new qe;$p.set(-1,0,0,0,1,0,0,0,1);function Ty(n,e,t,i,s,r){let o=new tt(0),l=s===!0?0:1,h,c,d=null,g=0,a=null;function m(M){let I=M.isScene===!0?M.background:null;if(I&&I.isTexture){let E=M.backgroundBlurriness>0;I=e.get(I,E)}return I}function _(M){let I=!1,E=m(M);E===null?p(o,l):E&&E.isColor&&(p(E,1),I=!0);let P=n.xr.getEnvironmentBlendMode();P==="additive"?t.buffers.color.setClear(0,0,0,1,r):P==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,r),(n.autoClear||I)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function S(M,I){let E=m(I);E&&E.isCubeTexture?(c===void 0&&(c=new On(new Js(1,1,1),new li({name:"BackgroundCubeMaterial",uniforms:ms(ui.backgroundCube.uniforms),vertexShader:ui.backgroundCube.vertexShader,fragmentShader:ui.backgroundCube.fragmentShader,side:_n,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(P,R,x){this.matrixWorld.copyPosition(x.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),i.update(c)),c.material.uniforms.envMap.value=E,c.material.uniforms.backgroundBlurriness.value=I.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=I.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(Ey.makeRotationFromEuler(I.backgroundRotation)).transpose(),E.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply($p),c.material.toneMapped=at.getTransfer(E.colorSpace)!==dt,(d!==E||g!==E.version||a!==n.toneMapping)&&(c.material.needsUpdate=!0,d=E,g=E.version,a=n.toneMapping),c.layers.enableAll(),M.unshift(c,c.geometry,c.material,0,0,null)):E&&E.isTexture&&(h===void 0&&(h=new On(new Gr(2,2),new li({name:"BackgroundMaterial",uniforms:ms(ui.background.uniforms),vertexShader:ui.background.vertexShader,fragmentShader:ui.background.fragmentShader,side:Zi,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),h.geometry.deleteAttribute("normal"),Object.defineProperty(h.material,"map",{get:function(){return this.uniforms.t2D.value}}),i.update(h)),h.material.uniforms.t2D.value=E,h.material.uniforms.backgroundIntensity.value=I.backgroundIntensity,h.material.toneMapped=at.getTransfer(E.colorSpace)!==dt,E.matrixAutoUpdate===!0&&E.updateMatrix(),h.material.uniforms.uvTransform.value.copy(E.matrix),(d!==E||g!==E.version||a!==n.toneMapping)&&(h.material.needsUpdate=!0,d=E,g=E.version,a=n.toneMapping),h.layers.enableAll(),M.unshift(h,h.geometry,h.material,0,0,null))}function p(M,I){M.getRGB(Il,Gh(n)),t.buffers.color.setClear(Il.r,Il.g,Il.b,I,r)}function f(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),h!==void 0&&(h.geometry.dispose(),h.material.dispose(),h=void 0)}return{getClearColor:function(){return o},setClearColor:function(M,I=1){o.set(M),l=I,p(o,l)},getClearAlpha:function(){return l},setClearAlpha:function(M){l=M,p(o,l)},render:_,addToRenderList:S,dispose:f}}function Ry(n,e){let t=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=a(null),r=s,o=!1;function l(B,Z,K,C,q){let te=!1,$=g(B,C,K,Z);r!==$&&(r=$,c(r.object)),te=m(B,C,K,q),te&&_(B,C,K,q),q!==null&&e.update(q,n.ELEMENT_ARRAY_BUFFER),(te||o)&&(o=!1,E(B,Z,K,C),q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get(q).buffer))}function h(){return n.createVertexArray()}function c(B){return n.bindVertexArray(B)}function d(B){return n.deleteVertexArray(B)}function g(B,Z,K,C){let q=C.wireframe===!0,te=i[Z.id];te===void 0&&(te={},i[Z.id]=te);let $=B.isInstancedMesh===!0?B.id:0,de=te[$];de===void 0&&(de={},te[$]=de);let J=de[K.id];J===void 0&&(J={},de[K.id]=J);let ce=J[q];return ce===void 0&&(ce=a(h()),J[q]=ce),ce}function a(B){let Z=[],K=[],C=[];for(let q=0;q<t;q++)Z[q]=0,K[q]=0,C[q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:Z,enabledAttributes:K,attributeDivisors:C,object:B,attributes:{},index:null}}function m(B,Z,K,C){let q=r.attributes,te=Z.attributes,$=0,de=K.getAttributes();for(let J in de)if(de[J].location>=0){let ae=q[J],De=te[J];if(De===void 0&&(J==="instanceMatrix"&&B.instanceMatrix&&(De=B.instanceMatrix),J==="instanceColor"&&B.instanceColor&&(De=B.instanceColor)),ae===void 0||ae.attribute!==De||De&&ae.data!==De.data)return!0;$++}return r.attributesNum!==$||r.index!==C}function _(B,Z,K,C){let q={},te=Z.attributes,$=0,de=K.getAttributes();for(let J in de)if(de[J].location>=0){let ae=te[J];ae===void 0&&(J==="instanceMatrix"&&B.instanceMatrix&&(ae=B.instanceMatrix),J==="instanceColor"&&B.instanceColor&&(ae=B.instanceColor));let De={};De.attribute=ae,ae&&ae.data&&(De.data=ae.data),q[J]=De,$++}r.attributes=q,r.attributesNum=$,r.index=C}function S(){let B=r.newAttributes;for(let Z=0,K=B.length;Z<K;Z++)B[Z]=0}function p(B){f(B,0)}function f(B,Z){let K=r.newAttributes,C=r.enabledAttributes,q=r.attributeDivisors;K[B]=1,C[B]===0&&(n.enableVertexAttribArray(B),C[B]=1),q[B]!==Z&&(n.vertexAttribDivisor(B,Z),q[B]=Z)}function M(){let B=r.newAttributes,Z=r.enabledAttributes;for(let K=0,C=Z.length;K<C;K++)Z[K]!==B[K]&&(n.disableVertexAttribArray(K),Z[K]=0)}function I(B,Z,K,C,q,te,$){$===!0?n.vertexAttribIPointer(B,Z,K,q,te):n.vertexAttribPointer(B,Z,K,C,q,te)}function E(B,Z,K,C){S();let q=C.attributes,te=K.getAttributes(),$=Z.defaultAttributeValues;for(let de in te){let J=te[de];if(J.location>=0){let ce=q[de];if(ce===void 0&&(de==="instanceMatrix"&&B.instanceMatrix&&(ce=B.instanceMatrix),de==="instanceColor"&&B.instanceColor&&(ce=B.instanceColor)),ce!==void 0){let ae=ce.normalized,De=ce.itemSize,Ve=e.get(ce);if(Ve===void 0)continue;let ee=Ve.buffer,j=Ve.type,ue=Ve.bytesPerElement,Me=j===n.INT||j===n.UNSIGNED_INT||ce.gpuType===Ya;if(ce.isInterleavedBufferAttribute){let me=ce.data,Be=me.isInterleavedBuffer===!0?me.stride:me.itemSize,Ze=ce.offset;if(me.isInstancedInterleavedBuffer||me.isInstancedBufferAttribute){for(let Oe=0;Oe<J.locationSize;Oe++)f(J.location+Oe,me.meshPerAttribute);B.isInstancedMesh!==!0&&C._maxInstanceCount===void 0&&(C._maxInstanceCount=me.meshPerAttribute*me.count)}else for(let Oe=0;Oe<J.locationSize;Oe++)p(J.location+Oe);n.bindBuffer(n.ARRAY_BUFFER,ee);for(let Oe=0;Oe<J.locationSize;Oe++)I(J.location+Oe,De/J.locationSize,j,ae,Be*ue,(Ze+De/J.locationSize*Oe)*ue,Me)}else{if(ce.isInstancedBufferAttribute){for(let me=0;me<J.locationSize;me++)f(J.location+me,ce.meshPerAttribute);B.isInstancedMesh!==!0&&C._maxInstanceCount===void 0&&(C._maxInstanceCount=ce.meshPerAttribute*ce.count)}else for(let me=0;me<J.locationSize;me++)p(J.location+me);n.bindBuffer(n.ARRAY_BUFFER,ee);for(let me=0;me<J.locationSize;me++)I(J.location+me,De/J.locationSize,j,ae,De*ue,De/J.locationSize*me*ue,Me)}}else if($!==void 0){let ae=$[de];if(ae!==void 0)switch(ae.length){case 2:n.vertexAttrib2fv(J.location,ae);break;case 3:n.vertexAttrib3fv(J.location,ae);break;case 4:n.vertexAttrib4fv(J.location,ae);break;default:n.vertexAttrib1fv(J.location,ae)}}}}M()}function P(){X();for(let B in i){let Z=i[B];for(let K in Z){let C=Z[K];for(let q in C){let te=C[q];for(let $ in te)d(te[$].object),delete te[$];delete C[q]}}delete i[B]}}function R(B){if(i[B.id]===void 0)return;let Z=i[B.id];for(let K in Z){let C=Z[K];for(let q in C){let te=C[q];for(let $ in te)d(te[$].object),delete te[$];delete C[q]}}delete i[B.id]}function x(B){for(let Z in i){let K=i[Z];for(let C in K){let q=K[C];if(q[B.id]===void 0)continue;let te=q[B.id];for(let $ in te)d(te[$].object),delete te[$];delete q[B.id]}}}function w(B){for(let Z in i){let K=i[Z],C=B.isInstancedMesh===!0?B.id:0,q=K[C];if(q!==void 0){for(let te in q){let $=q[te];for(let de in $)d($[de].object),delete $[de];delete q[te]}delete K[C],Object.keys(K).length===0&&delete i[Z]}}}function X(){O(),o=!0,r!==s&&(r=s,c(r.object))}function O(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:l,reset:X,resetDefaultState:O,dispose:P,releaseStatesOfGeometry:R,releaseStatesOfObject:w,releaseStatesOfProgram:x,initAttributes:S,enableAttribute:p,disableUnusedAttributes:M}}function Cy(n,e,t){let i;function s(h){i=h}function r(h,c){n.drawArrays(i,h,c),t.update(c,i,1)}function o(h,c,d){d!==0&&(n.drawArraysInstanced(i,h,c,d),t.update(c,i,d))}function l(h,c,d){if(d===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,h,0,c,0,d);let a=0;for(let m=0;m<d;m++)a+=c[m];t.update(a,i,1)}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=l}function Py(n,e,t,i){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){let x=e.get("EXT_texture_filter_anisotropic");s=n.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(x){return!(x!==Kn&&i.convert(x)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function l(x){let w=x===Jn&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(x!==vn&&x!==Zn&&!w&&i.convert(x)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE))}function h(x){if(x==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";x="mediump"}return x==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",d=h(c);d!==c&&(ze("WebGLRenderer:",c,"not supported, using",d,"instead."),c=d);let g=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),a=t.logarithmicDepthBuffer===!0&&g===!1;t.reversedDepthBuffer===!0&&g===!1&&ze("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),t.logarithmicDepthBuffer===!0&&g===!0&&ze("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let m=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),_=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),S=n.getParameter(n.MAX_TEXTURE_SIZE),p=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),f=n.getParameter(n.MAX_VERTEX_ATTRIBS),M=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),I=n.getParameter(n.MAX_VARYING_VECTORS),E=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),P=n.getParameter(n.MAX_SAMPLES),R=n.getParameter(n.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:h,textureFormatReadable:o,textureTypeReadable:l,precision:c,logarithmicDepthBuffer:a,reversedDepthBuffer:g,maxTextures:m,maxVertexTextures:_,maxTextureSize:S,maxCubemapSize:p,maxAttributes:f,maxVertexUniforms:M,maxVaryings:I,maxFragmentUniforms:E,maxSamples:P,samples:R}}function Iy(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Cn,l=new qe,h={value:null,needsUpdate:!1};this.uniform=h,this.numPlanes=0,this.numIntersection=0,this.init=function(g,a){let m=g.length!==0||a||i!==0||s;return s=a,i=g.length,m},this.beginShadows=function(){r=!0,d(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(g,a){t=d(g,a,0)},this.setState=function(g,a,m){let _=g.clippingPlanes,S=g.clipIntersection,p=g.clipShadows,f=n.get(g);if(!s||_===null||_.length===0||r&&!p)r?d(null):c();else{let M=r?0:i,I=M*4,E=f.clippingState||null;h.value=E,E=d(_,a,I,m);for(let P=0;P!==I;++P)E[P]=t[P];f.clippingState=E,this.numIntersection=S?this.numPlanes:0,this.numPlanes+=M}};function c(){h.value!==t&&(h.value=t,h.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function d(g,a,m,_){let S=g!==null?g.length:0,p=null;if(S!==0){if(p=h.value,_!==!0||p===null){let f=m+S*4,M=a.matrixWorldInverse;l.getNormalMatrix(M),(p===null||p.length<f)&&(p=new Float32Array(f));for(let I=0,E=m;I!==S;++I,E+=4)o.copy(g[I]).applyMatrix4(M,l),o.normal.toArray(p,E),p[E+3]=o.constant}h.value=p,h.needsUpdate=!0}return e.numPlanes=S,e.numIntersection=0,p}}var lo=class extends In{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];this.texture=new Br(s),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new Js(5,5,5),r=new li({name:"CubemapFromEquirect",uniforms:ms(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:_n,blending:us});r.uniforms.tEquirect.value=t;let o=new On(s,r),l=t.minFilter;return t.minFilter===Ei&&(t.minFilter=mn),new Ks(1,10,this).update(e,o),t.minFilter=l,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,i=!0,s=!0){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},wp=256,Ly=3,Dy=20,qp=256,Yp=16,Ny=3,Uy=new k,Oy=new tt,Dl=class n{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new Ks(1,10,null),this._boxMesh=new On(new Js(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,i=.1,s=100,r={}){let{size:o=256,position:l=Uy}=r,h=this._renderer;this._setSize(o);let c=this._allocateTarget(),d=this._getSourceTarget(!0);t>0&&(d.texture.mipmapsAutoUpdate=!1);let g=h.autoClear,a=h.autoClearColor,m=h.autoClearDepth,_=h.autoClearStencil,S=e.background;h.autoClear=!0,h.autoClearColor=!0,h.autoClearDepth=!0,h.autoClearStencil=!0,S===null&&(e.background=h.getClearColor(Oy));let p=new Ks(i,s,d);return p.position.copy(l),p.update(h,e),h.autoClear=g,h.autoClearColor=a,h.autoClearDepth=m,h.autoClearStencil=_,e.background=S,t>0&&(d.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Tp(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Ep(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(wp,kh(e))}_fromTexture(e,t){e.mapping===fs||e.mapping===tr?this._setSize(e.image.length===0?wp:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let i=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(i),i}_allocateTarget(){let e=this._cubeSize,t=Ap(e,!1,!1),i=Math.log2(e)-Ly;for(let s=0;s<=i;s++)t.texture.mipmaps.push({width:e>>s,height:e>>s});return t.texture.name="PMREM",t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,i=this._sourceTarget;return(i===null||i.width!==t||e&&i.depthBuffer===!1)&&(i!==null&&i.dispose(),this._sourceTarget=Ap(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,i){let s=this._boxMesh,r=this._cubeCamera;s.material=i,r.renderTarget=e,r.activeMipmapLevel=t;let o=e.width>>t;e.viewport.set(0,0,o,o),r.update(this._renderer,s),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===fs||e.mapping===tr?(this._cubemapMaterial===null&&(this._cubemapMaterial=Tp()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=Ep()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(e){this._ggxMaterial===null&&(this._ggxMaterial=Fy(),this._integrationMaterial=By());let t=this._cubeSize,i=e.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(t/Yp);for(let o=0;o<=i;o++){let l=n.lodToRoughness(o,i);if(o>i-Ny)r.roughness.value=l,this._renderCube(e,o,this._integrationMaterial);else{let h=l>0?Math.log2(t)+.5*Math.log2(6/(qp*Math.pow(l,4)))+.5:0;s.roughness.value=l,s.lodBias.value=h,this._renderCube(e,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=ky());let i=this._blurMaterial,s=i.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._renderCube(e,0,i),s.envMap.value=e.texture,this._renderCube(r,0,i)}};function Ap(n,e,t){return new lo(n,{minFilter:Ei,generateMipmaps:e,type:Jn,colorSpace:Cr,depthBuffer:t})}function co(n,e,t){return new li({name:n,uniforms:e,vertexShader:Qe.cube_vert,fragmentShader:t,side:_n,blending:us,depthTest:!1,depthWrite:!1})}function Fy(){return co("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${qp}u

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
	`)}function By(){return co("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Yp}},`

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
	`)}function ky(){return co("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${Dy}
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
	`)}function Ep(){return co("PMREMEquirectangularToCubemap",{envMap:{value:null}},`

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
	`)}function Tp(){return co("PMREMCubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function zy(n){let e=new WeakMap,t=new WeakMap,i=null;function s(a,m=!1){return a==null?null:m?o(a):r(a)}function r(a){if(a&&a.isTexture){let m=a.mapping;if(m===Xa||m===$a)if(e.has(a)){let _=e.get(a).texture;return l(_,a.mapping)}else{let _=a.image;if(_&&_.height>0){let S=new lo(_.height);return S.fromEquirectangularTexture(n,a),e.set(a,S),a.addEventListener("dispose",c),l(S.texture,a.mapping)}else return null}}return a}function o(a){if(a&&a.isTexture&&a.isPMREMTexture!==!0){let m=a.mapping,_=m===Xa||m===$a,S=m===fs||m===tr;if(_||S){let p=t.get(a),f=p!==void 0?p.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==f)return i===null&&(i=new Dl(n)),p=_?i.fromEquirectangular(a,p):i.fromCubemap(a,p),p.texture.pmremVersion=a.pmremVersion,t.set(a,p),p.texture;if(p!==void 0)return p.texture;{let M=a.image;return _&&M&&M.height>0||S&&M&&h(M)?(i===null&&(i=new Dl(n)),p=_?i.fromEquirectangular(a):i.fromCubemap(a),p.texture.pmremVersion=a.pmremVersion,t.set(a,p),a.addEventListener("dispose",d),p.texture):null}}}return a}function l(a,m){return m===Xa?a.mapping=fs:m===$a&&(a.mapping=tr),a}function h(a){let m=0,_=6;for(let S=0;S<_;S++)a[S]!==void 0&&m++;return m===_}function c(a){let m=a.target;m.removeEventListener("dispose",c);let _=e.get(m);_!==void 0&&(e.delete(m),_.dispose())}function d(a){let m=a.target;m.removeEventListener("dispose",d);let _=t.get(m);_!==void 0&&(t.delete(m),_.dispose())}function g(){e=new WeakMap,t=new WeakMap,i!==null&&(i.dispose(),i=null)}return{get:s,dispose:g}}function Vy(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s=n.getExtension(i);return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(i){let s=t(i);return s===null&&Ar("WebGLRenderer: "+i+" extension not supported."),s}}}function Gy(n,e,t,i){let s={},r=new WeakMap,o=new FinalizationRegistry(_=>delete s[_]);function l(_){h(_.target)}function h(_){_.index!==null&&e.remove(_.index);for(let p in _.attributes)e.remove(_.attributes[p]);_.removeEventListener("dispose",l),delete s[_.id],o.unregister(_);let S=r.get(_);S&&(e.remove(S),r.delete(_)),i.releaseStatesOfGeometry(_),_.isInstancedBufferGeometry===!0&&delete _._maxInstanceCount,t.memory.geometries--}function c(_,S){return s[S.id]!==void 0||(S.addEventListener("dispose",l),s[S.id]=new WeakRef(S),o.register(S,S.id,S),t.memory.geometries++),S}function d(_){let S=_.attributes;for(let p in S)e.update(S[p],n.ARRAY_BUFFER)}function g(_){let S=_.index,p=_.attributes.position,f=0;if(p===void 0)return;let M=S!==null?S.array.length:p.array.length/3-1,I=p.count>=65535?Ur:Nr,E=new I(Math.ceil(M/3)*6,1),P=E.array;if(S!==null){let x=S.array;f=S.version;for(let w=0,X=0;w<M;w+=3){let O=x[w+0],B=x[w+1],Z=x[w+2];P[X++]=O,P[X++]=B,P[X++]=B,P[X++]=Z,P[X++]=Z,P[X++]=O}}else{f=p.version;for(let x=0,w=0;x<M;x+=3){let X=x+0,O=x+1,B=x+2;P[w++]=X,P[w++]=O,P[w++]=O,P[w++]=B,P[w++]=B,P[w++]=X}}E.version=f;let R=r.get(_);R&&e.remove(R),r.set(_,E)}function a(_){let S=r.get(_);if(S){let p=_.index;p!==null&&S.version<p.version&&g(_)}else g(_);return r.get(_)}function m(){for(let _ in s){let S=s[_].deref();S!==void 0&&h(S)}}return{get:c,update:d,getWireframeAttribute:a,dispose:m}}function Hy(n,e,t){let i;function s(g){i=g}let r,o;function l(g){r=g.type,o=g.bytesPerElement}function h(g,a){n.drawElements(i,a,r,g*o),t.update(a,i,1)}function c(g,a,m){m!==0&&(n.drawElementsInstanced(i,a,r,g*o,m),t.update(a,i,m))}function d(g,a,m){if(m===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,a,0,r,g,0,m);let S=0;for(let p=0;p<m;p++)S+=a[p];t.update(S,i,1)}this.setMode=s,this.setIndex=l,this.render=h,this.renderInstances=c,this.renderMultiDraw=d}function Wy(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,l){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=l*(r/3);break;case n.LINES:t.lines+=l*(r/2);break;case n.LINE_STRIP:t.lines+=l*(r-1);break;case n.LINE_LOOP:t.lines+=l*r;break;case n.POINTS:t.points+=l*r;break;default:Xe("WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function Xy(n,e,t){let i=new WeakMap,s=new wt;function r(o,l,h){let c=o.morphTargetInfluences,d=l.morphAttributes.position||l.morphAttributes.normal||l.morphAttributes.color,g=d!==void 0?d.length:0,a=i.get(l);if(a===void 0||a.count!==g){let X=function(){x.dispose(),i.delete(l),l.removeEventListener("dispose",X)};a!==void 0&&a.texture.dispose();let m=l.morphAttributes.position!==void 0,_=l.morphAttributes.normal!==void 0,S=l.morphAttributes.color!==void 0,p=l.morphAttributes.position||[],f=l.morphAttributes.normal||[],M=l.morphAttributes.color||[],I=0;m===!0&&(I=1),_===!0&&(I=2),S===!0&&(I=3);let E=l.attributes.position.count*I,P=1;E>e.maxTextureSize&&(P=Math.ceil(E/e.maxTextureSize),E=e.maxTextureSize);let R=new Float32Array(E*P*4*g),x=new Lr(R,E,P,g);x.type=Zn,x.needsUpdate=!0;let w=I*4;for(let O=0;O<g;O++){let B=p[O],Z=f[O],K=M[O],C=E*P*4*O;for(let q=0;q<B.count;q++){let te=q*w;m===!0&&(s.fromBufferAttribute(B,q),R[C+te+0]=s.x,R[C+te+1]=s.y,R[C+te+2]=s.z,R[C+te+3]=0),_===!0&&(s.fromBufferAttribute(Z,q),R[C+te+4]=s.x,R[C+te+5]=s.y,R[C+te+6]=s.z,R[C+te+7]=0),S===!0&&(s.fromBufferAttribute(K,q),R[C+te+8]=s.x,R[C+te+9]=s.y,R[C+te+10]=s.z,R[C+te+11]=K.itemSize===4?s.w:1)}}a={count:g,texture:x,size:new We(E,P)},i.set(l,a),l.addEventListener("dispose",X)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)h.getUniforms().setValue(n,"morphTexture",o.morphTexture,t);else{let m=0;for(let S=0;S<c.length;S++)m+=c[S];let _=l.morphTargetsRelative?1:1-m;h.getUniforms().setValue(n,"morphTargetBaseInfluence",_),h.getUniforms().setValue(n,"morphTargetInfluences",c)}h.getUniforms().setValue(n,"morphTargetsTexture",a.texture,t),h.getUniforms().setValue(n,"morphTargetsTextureSize",a.size)}return{update:r}}function $y(n,e,t,i,s){let r=new WeakMap;function o(c){let d=s.render.frame,g=c.geometry,a=e.get(c,g);if(r.get(a)!==d&&(e.update(a),r.set(a,d)),c.isInstancedMesh&&(c.hasEventListener("dispose",h)===!1&&c.addEventListener("dispose",h),r.get(c)!==d&&(t.update(c.instanceMatrix,n.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,n.ARRAY_BUFFER),r.set(c,d))),c.isSkinnedMesh){let m=c.skeleton;r.get(m)!==d&&(m.update(),r.set(m,d))}return a}function l(){r=new WeakMap}function h(c){let d=c.target;d.removeEventListener("dispose",h),i.releaseStatesOfObject(d),t.remove(d.instanceMatrix),d.instanceColor!==null&&t.remove(d.instanceColor)}return{update:o,dispose:l}}var qy={[xh]:"LINEAR_TONE_MAPPING",[yh]:"REINHARD_TONE_MAPPING",[vh]:"CINEON_TONE_MAPPING",[bh]:"ACES_FILMIC_TONE_MAPPING",[Mh]:"AGX_TONE_MAPPING",[wh]:"NEUTRAL_TONE_MAPPING",[Sh]:"CUSTOM_TONE_MAPPING"};function Yy(n,e,t,i,s,r){let o=new In(e,t,{type:n,depthBuffer:s,stencilBuffer:r,samples:i?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),l=null,h=null,c=null,d=new on;d.setAttribute("position",new yn([-1,3,0,-1,-1,0,3,-1,0],3)),d.setAttribute("uv",new yn([0,2,0,0,2,0],2));let g=new Pa({uniforms:{tDiffuse:{value:null}},vertexShader:`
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
			}`,depthTest:!1,depthWrite:!1}),a=new On(d,g),m=new Yr(-1,1,1,-1,0,1),_=null,S=null,p=!1,f,M=null,I=[],E=!1;this.setSize=function(P,R){o.setSize(P,R),l!==null&&l.setSize(P,R),h!==null&&h.setSize(P,R);for(let x=0;x<I.length;x++){let w=I[x];w.setSize&&w.setSize(P,R)}},this.setEffects=function(P){I=P,E=I.length>0&&I[0].isRenderPass===!0;let R=o.width,x=o.height;I.length>0&&l===null&&(l=new In(R,x,{type:Jn,depthBuffer:!1,stencilBuffer:!1}),h=new In(R,x,{type:Jn,depthBuffer:!1,stencilBuffer:!1}));let w=s===!0&&I.some(X=>X.needsDepthTexture===!0);w!==(o.depthTexture!==null)&&(w===!0&&c===null&&(c=new Ai(R,x),r===!0&&(c.format=Ti,c.type=ps)),o.dispose(),o.depthTexture=w?c:null,o.resolveDepthBuffer=w,o.storeMultisampledDepthBuffer=w);for(let X=0;X<I.length;X++){let O=I[X];O.setSize&&O.setSize(R,x),w&&O.needsDepthTexture===!0&&O.setDepthTexture&&O.setDepthTexture(c)}},this.begin=function(P,R){if(p||P.toneMapping===ci&&I.length===0)return!1;if(M=R,R!==null){let x=R.width,w=R.height;(o.width!==x||o.height!==w)&&this.setSize(x,w)}return E===!1&&P.setRenderTarget(o),f=P.toneMapping,P.toneMapping=ci,!0},this.hasRenderPass=function(){return E},this.end=function(P,R){P.toneMapping=f,p=!0;let x=o,w=l;for(let X=0;X<I.length;X++){let O=I[X];O.enabled!==!1&&(O.render(P,w,x,R),O.needsSwap!==!1&&(x=w,w=w===l?h:l))}if(_!==P.outputColorSpace||S!==P.toneMapping){_=P.outputColorSpace,S=P.toneMapping,g.defines={},at.getTransfer(_)===dt&&(g.defines.SRGB_TRANSFER="");let X=qy[S];X&&(g.defines[X]=""),g.needsUpdate=!0}g.uniforms.tDiffuse.value=x.texture,P.setRenderTarget(M),P.render(a,m),M=null,p=!1},this.isCompositing=function(){return p},this.dispose=function(){o.dispose(),l!==null&&l.dispose(),h!==null&&h.dispose(),d.dispose(),g.dispose()}}var Zp=new gn,Jp=new Ai(1,1),Kp=new zr(1),jp=new Lr,Qp=new Ma,em=new Br,Rp=[],Cp=[],Pp=new Float32Array(16),Ip=new Float32Array(9),Lp=new Float32Array(4);function rr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=Rp[s];if(r===void 0&&(r=new Float32Array(s),Rp[s]=r),e!==0){i.toArray(r,0);for(let o=1,l=0;o!==e;++o)l+=t,n[o].toArray(r,l)}return r}function Vt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Gt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Ul(n,e){let t=Cp[e];t===void 0&&(t=new Int32Array(e),Cp[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function Zy(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function Jy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2fv(this.addr,e),Gt(t,e)}}function Ky(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Vt(t,e))return;n.uniform3fv(this.addr,e),Gt(t,e)}}function jy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4fv(this.addr,e),Gt(t,e)}}function Qy(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;Lp.set(i),n.uniformMatrix2fv(this.addr,!1,Lp),Gt(t,i)}}function ev(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;Ip.set(i),n.uniformMatrix3fv(this.addr,!1,Ip),Gt(t,i)}}function tv(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;Pp.set(i),n.uniformMatrix4fv(this.addr,!1,Pp),Gt(t,i)}}function nv(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function iv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2iv(this.addr,e),Gt(t,e)}}function sv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Vt(t,e))return;n.uniform3iv(this.addr,e),Gt(t,e)}}function rv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4iv(this.addr,e),Gt(t,e)}}function ov(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function av(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2uiv(this.addr,e),Gt(t,e)}}function lv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Vt(t,e))return;n.uniform3uiv(this.addr,e),Gt(t,e)}}function cv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4uiv(this.addr,e),Gt(t,e)}}function Ol(n){return n.version===0&&(n.compareFunction=Uh,n.needsUpdate=!0),n}function hv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_2D_SHADOW?r=Ol(Jp):r=Zp,t.setTexture2D(e||r,s)}function uv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Qp,s)}function dv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_CUBE_SHADOW?r=Ol(Kp):r=em,t.setTextureCube(e||r,s)}function fv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||jp,s)}function pv(n){switch(n){case 5126:return Zy;case 35664:return Jy;case 35665:return Ky;case 35666:return jy;case 35674:return Qy;case 35675:return ev;case 35676:return tv;case 5124:case 35670:return nv;case 35667:case 35671:return iv;case 35668:case 35672:return sv;case 35669:case 35673:return rv;case 5125:return ov;case 36294:return av;case 36295:return lv;case 36296:return cv;case 35678:case 36198:case 36298:case 36306:case 35682:return hv;case 35679:case 36299:case 36307:return uv;case 35680:case 36300:case 36308:case 36293:return dv;case 36289:case 36303:case 36311:case 36292:return fv}}function mv(n,e){n.uniform1fv(this.addr,e)}function gv(n,e){let t=rr(e,this.size,2);n.uniform2fv(this.addr,t)}function _v(n,e){let t=rr(e,this.size,3);n.uniform3fv(this.addr,t)}function xv(n,e){let t=rr(e,this.size,4);n.uniform4fv(this.addr,t)}function yv(n,e){let t=rr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function vv(n,e){let t=rr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function bv(n,e){let t=rr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function Sv(n,e){n.uniform1iv(this.addr,e)}function Mv(n,e){n.uniform2iv(this.addr,e)}function wv(n,e){n.uniform3iv(this.addr,e)}function Av(n,e){n.uniform4iv(this.addr,e)}function Ev(n,e){n.uniform1uiv(this.addr,e)}function Tv(n,e){n.uniform2uiv(this.addr,e)}function Rv(n,e){n.uniform3uiv(this.addr,e)}function Cv(n,e){n.uniform4uiv(this.addr,e)}function Pv(n,e,t){let i=this.cache,s=e.length,r=Ul(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));let o;this.type===n.SAMPLER_2D_SHADOW?o=Ol(Jp):o=Zp;for(let l=0;l!==s;++l)t.setTexture2D(e[l]||o,r[l])}function Iv(n,e,t){let i=this.cache,s=e.length,r=Ul(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Qp,r[o])}function Lv(n,e,t){let i=this.cache,s=e.length,r=Ul(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));let o;this.type===n.SAMPLER_CUBE_SHADOW?o=Ol(Kp):o=em;for(let l=0;l!==s;++l)t.setTextureCube(e[l]||o,r[l])}function Dv(n,e,t){let i=this.cache,s=e.length,r=Ul(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||jp,r[o])}function Nv(n){switch(n){case 5126:return mv;case 35664:return gv;case 35665:return _v;case 35666:return xv;case 35674:return yv;case 35675:return vv;case 35676:return bv;case 5124:case 35670:return Sv;case 35667:case 35671:return Mv;case 35668:case 35672:return wv;case 35669:case 35673:return Av;case 5125:return Ev;case 36294:return Tv;case 36295:return Rv;case 36296:return Cv;case 35678:case 36198:case 36298:case 36306:case 35682:return Pv;case 35679:case 36299:case 36307:return Iv;case 35680:case 36300:case 36308:case 36293:return Lv;case 36289:case 36303:case 36311:case 36292:return Dv}}var Yh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=pv(t.type)}},Zh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Nv(t.type)}},Jh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let l=s[r];l.setValue(e,t[l.id],i)}}},$h=/(\w+)(\])?(\[|\.)?/g;function Dp(n,e){n.seq.push(e),n.map[e.id]=e}function Uv(n,e,t){let i=n.name,s=i.length;for($h.lastIndex=0;;){let r=$h.exec(i),o=$h.lastIndex,l=r[1],h=r[2]==="]",c=r[3];if(h&&(l=l|0),c===void 0||c==="["&&o+2===s){Dp(t,c===void 0?new Yh(l,n,e):new Zh(l,n,e));break}else{let g=t.map[l];g===void 0&&(g=new Jh(l),Dp(t,g)),t=g}}}var sr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let o=0;o<i;++o){let l=e.getActiveUniform(t,o),h=e.getUniformLocation(t,l.name);Uv(l,h,this)}let s=[],r=[];for(let o of this.seq)o.type===e.SAMPLER_2D_SHADOW||o.type===e.SAMPLER_CUBE_SHADOW||o.type===e.SAMPLER_2D_ARRAY_SHADOW?s.push(o):r.push(o);s.length>0&&(this.seq=s.concat(r))}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let l=t[r],h=i[l.id];h.needsUpdate!==!1&&l.setValue(e,h.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function Np(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var Ov=37297,Fv=0;function Bv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let l=o+1;i.push(`${l===e?">":" "} ${l}: ${t[o]}`)}return i.join(`
`)}var Up=new qe;function kv(n){at._getMatrix(Up,at.workingColorSpace,n);let e=`mat3( ${Up.elements.map(t=>t.toFixed(4))} )`;switch(at.getTransfer(n)){case Pr:return[e,"LinearTransferOETF"];case dt:return[e,"sRGBTransferOETF"];default:return ze("WebGLProgram: Unsupported color space: ",n),[e,"LinearTransferOETF"]}}function Op(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),r=(n.getShaderInfoLog(e)||"").trim();if(i&&r==="")return"";let o=/ERROR: 0:(\d+)/.exec(r);if(o){let l=parseInt(o[1]);return t.toUpperCase()+`

`+r+`

`+Bv(n.getShaderSource(e),l)}else return r}function zv(n,e){let t=kv(e);return[`vec4 ${n}( vec4 value ) {`,`	return ${t[1]}( vec4( ${t[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var Vv={[xh]:"Linear",[yh]:"Reinhard",[vh]:"Cineon",[bh]:"ACESFilmic",[Mh]:"AgX",[wh]:"Neutral",[Sh]:"Custom"};function Gv(n,e){let t=Vv[e];return t===void 0?(ze("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+n+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Ll=new k;function Hv(){at.getLuminanceCoefficients(Ll);let n=Ll.x.toFixed(4),e=Ll.y.toFixed(4),t=Ll.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${n}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function Wv(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(ao).join(`
`)}function Xv(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function $v(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,l=1;r.type===n.FLOAT_MAT2&&(l=2),r.type===n.FLOAT_MAT3&&(l=3),r.type===n.FLOAT_MAT4&&(l=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:l}}return t}function ao(n){return n!==""}function Fp(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,e.numLightProbeGrids)}function Bp(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var qv=/^[ \t]*#include +<([\w\d./]+)>/gm;function Kh(n){return n.replace(qv,Yv)}function Yv(n,e){let t=Qe[e];if(t===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">");return Kh(t)}var Zv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function kp(n){return n.replace(Zv,Jv)}function Jv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function zp(n){let e=`precision ${n.precision} float;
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
#define LOW_PRECISION`),e}var Kv={[jr]:"SHADOWMAP_TYPE_PCF",[Qs]:"SHADOWMAP_TYPE_VSM"};function jv(n){return Kv[n.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var Qv={[tr]:"ENVMAP_MODE_REFRACTION"};function eb(n){return n.envMap===!1?"ENVMAP_MODE_REFLECTION":Qv[n.envMapMode]||"ENVMAP_MODE_REFLECTION"}var tb={[_h]:"ENVMAP_BLENDING_MULTIPLY",[np]:"ENVMAP_BLENDING_MIX",[ip]:"ENVMAP_BLENDING_ADD"};function nb(n){return n.envMap===!1?"ENVMAP_BLENDING_NONE":tb[n.combine]||"ENVMAP_BLENDING_NONE"}function ib(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,l=t.fragmentShader,h=jv(t),c=t.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",d=eb(t),g=nb(t),a=Wv(t),m=Xv(r),_=s.createProgram(),S,p,f=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(S=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m].filter(ao).join(`
`),S.length>0&&(S+=`
`),p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m].filter(ao).join(`
`),p.length>0&&(p+=`
`)):(S=[zp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+d:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+t.diffuseRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+h:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ao).join(`
`),p=[zp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,m,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+d:"",t.envMap?"#define "+g:"",t.envMapPMREM?"#define ENVMAP_MAX_LOD "+t.envMapMaxLod+".0":"",t.envMapPMREM?"#define ENVMAP_SIZE "+t.envMapSize+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+h:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==ci?"#define TONE_MAPPING":"",t.toneMapping!==ci?Qe.tonemapping_pars_fragment:"",t.toneMapping!==ci?Gv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",Qe.colorspace_pars_fragment,zv("linearToOutputTexel",t.outputColorSpace),Hv(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(ao).join(`
`)),o=Kh(o),o=Fp(o,t),o=Bp(o,t),l=Kh(l),l=Fp(l,t),l=Bp(l,t),o=kp(o),l=kp(l),t.isRawShaderMaterial!==!0&&(f=`#version 300 es
`,S=[a,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+S,p=["#define varying in",t.glslVersion===Oh?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Oh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+p);let M=f+S+o,I=f+p+l,E=Np(s,s.VERTEX_SHADER,M),P=Np(s,s.FRAGMENT_SHADER,I);s.attachShader(_,E),s.attachShader(_,P),t.index0AttributeName!==void 0?s.bindAttribLocation(_,0,t.index0AttributeName):t.hasPositionAttribute===!0&&s.bindAttribLocation(_,0,"position"),s.linkProgram(_);function R(O){if(n.debug.checkShaderErrors){let B=s.getProgramInfoLog(_)||"",Z=s.getShaderInfoLog(E)||"",K=s.getShaderInfoLog(P)||"",C=B.trim(),q=Z.trim(),te=K.trim(),$=!0,de=!0;if(s.getProgramParameter(_,s.LINK_STATUS)===!1)if($=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,_,E,P);else{let J=Op(s,E,"vertex"),ce=Op(s,P,"fragment");Xe("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(_,s.VALIDATE_STATUS)+`

Material Name: `+O.name+`
Material Type: `+O.type+`

Program Info Log: `+C+`
`+J+`
`+ce)}else C!==""?ze("WebGLProgram: Program Info Log:",C):(q===""||te==="")&&(de=!1);de&&(O.diagnostics={runnable:$,programLog:C,vertexShader:{log:q,prefix:S},fragmentShader:{log:te,prefix:p}})}s.deleteShader(E),s.deleteShader(P),x=new sr(s,_),w=$v(s,_)}let x;this.getUniforms=function(){return x===void 0&&R(this),x};let w;this.getAttributes=function(){return w===void 0&&R(this),w};let X=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return X===!1&&(X=s.getProgramParameter(_,Ov)),X},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(_),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=Fv++,this.cacheKey=e,this.usedTimes=1,this.program=_,this.vertexShader=E,this.fragmentShader=P,this}var sb=0,jh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,i){let s=this._getShaderCacheForMaterial(e);return s.has(t)===!1&&(s.add(t),t.usedTimes++),s.has(i)===!1&&(s.add(i),i.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Qh(e),t.set(e,i)),i}},Qh=class{constructor(e){this.id=sb++,this.code=e,this.usedTimes=0}};function rb(n){return n===Ji||n===so||n===ro}function ob(n,e,t,i,s,r){let o=new $s,l=new jh,h=new Set,c=[],d=new Map,g=i.logarithmicDepthBuffer,a={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function m(x){return h.add(x),x===0?"uv":`uv${x}`}function _(x,w,X,O,B,Z){let K=O.fog,C=B.geometry,q=x.isMeshStandardMaterial||x.isMeshLambertMaterial||x.isMeshPhongMaterial?O.environment:null,te=x.isMeshStandardMaterial||x.isMeshLambertMaterial&&!x.envMap||x.isMeshPhongMaterial&&!x.envMap,$=e.get(x.envMap||q,te),de=a[x.type],J=i.precision;x.precision!==null&&(J=i.getMaxPrecision(x.precision),J!==x.precision&&ze("WebGLProgram.getParameters:",x.precision,"not supported, using",J,"instead."));let ce=C.morphAttributes.position||C.morphAttributes.normal||C.morphAttributes.color,ae=ce!==void 0?ce.length:0,De=0;C.morphAttributes.position!==void 0&&(De=1),C.morphAttributes.normal!==void 0&&(De=2),C.morphAttributes.color!==void 0&&(De=3);let Ve,ee,j,ue;if(de){let Ee=ui[de];Ve=Ee.vertexShader,ee=Ee.fragmentShader}else{Ve=x.vertexShader,ee=x.fragmentShader;let Ee=l.getVertexShaderStage(x),nt=l.getFragmentShaderStage(x);l.update(x,Ee,nt),j=Ee.id,ue=nt.id}let Me=n.getRenderTarget(),me=n.state.buffers.depth.getReversed(),Be=B.isInstancedMesh===!0,Ze=B.isBatchedMesh===!0,Oe=!!x.map,et=!!x.matcap,st=!!$,Je=st&&$.isPMREMTexture===!0,vt=!!x.aoMap,At=!!x.lightMap,Wt=!!x.bumpMap&&x.wireframe===!1,xt=!!x.normalMap,Bt=!!x.displacementMap,It=!!x.emissiveMap,Et=!!x.metalnessMap,cn=!!x.roughnessMap,jt=x.anisotropy>0,F=x.clearcoat>0,Zt=x.diffuseRoughness>0,mt=x.dispersion>0,gt=x.retroreflectivity>0,we=x.iridescence>0,Tt=x.sheen>0,Ne=x.transmission>0,Ge=jt&&!!x.anisotropyMap,A=F&&!!x.clearcoatMap,y=F&&!!x.clearcoatNormalMap,V=F&&!!x.clearcoatRoughnessMap,fe=Zt&&!!x.diffuseRoughnessMap,le=we&&!!x.iridescenceMap,ge=we&&!!x.iridescenceThicknessMap,pe=Tt&&!!x.sheenColorMap,Q=Tt&&!!x.sheenRoughnessMap,ne=!!x.specularMap,be=!!x.specularColorMap,L=!!x.specularIntensityMap,ie=Ne&&!!x.transmissionMap,G=Ne&&!!x.thicknessMap,ye=!!x.gradientMap,_e=!!x.alphaMap,xe=x.alphaTest>0,Ue=!!x.alphaHash,Ye=!!x.extensions,he=ci;x.toneMapped&&(Me===null||Me.isXRRenderTarget===!0)&&(he=n.toneMapping);let Fe=Je?$.isCompressedCubeTexture?$.image[0].mipmaps:$.mipmaps:null,$e={shaderID:de,shaderType:x.type,shaderName:x.name,vertexShader:Ve,fragmentShader:ee,defines:x.defines,customVertexShaderID:j,customFragmentShaderID:ue,isRawShaderMaterial:x.isRawShaderMaterial===!0,glslVersion:x.glslVersion,precision:J,batching:Ze,batchingColor:Ze&&B._colorsTexture!==null,instancing:Be,instancingColor:Be&&B.instanceColor!==null,instancingMorph:Be&&B.morphTexture!==null,outputColorSpace:Me===null?n.outputColorSpace:Me.isXRRenderTarget===!0?Me.texture.colorSpace:at.workingColorSpace,alphaToCoverage:!!x.alphaToCoverage,map:Oe,matcap:et,envMap:st,envMapMode:st&&$.mapping,envMapPMREM:Je,envMapMaxLod:Je?Fe.length-1:null,envMapSize:Je?Fe[0].width:null,aoMap:vt,lightMap:At,bumpMap:Wt,normalMap:xt,displacementMap:Bt,emissiveMap:It,normalMapObjectSpace:xt&&x.normalMapType===op,normalMapTangentSpace:xt&&x.normalMapType===Pl,packedNormalMap:xt&&x.normalMapType===Pl&&rb(x.normalMap.format),metalnessMap:Et,roughnessMap:cn,anisotropy:jt,anisotropyMap:Ge,clearcoat:F,clearcoatMap:A,clearcoatNormalMap:y,clearcoatRoughnessMap:V,diffuseRoughness:Zt,diffuseRoughnessMap:fe,dispersion:mt,retroreflection:gt,iridescence:we,iridescenceMap:le,iridescenceThicknessMap:ge,sheen:Tt,sheenColorMap:pe,sheenRoughnessMap:Q,specularMap:ne,specularColorMap:be,specularIntensityMap:L,transmission:Ne,transmissionMap:ie,thicknessMap:G,gradientMap:ye,opaque:x.transparent===!1&&x.blending===er&&x.alphaToCoverage===!1,alphaMap:_e,alphaTest:xe,alphaHash:Ue,combine:x.combine,mapUv:Oe&&m(x.map.channel),aoMapUv:vt&&m(x.aoMap.channel),lightMapUv:At&&m(x.lightMap.channel),bumpMapUv:Wt&&m(x.bumpMap.channel),normalMapUv:xt&&m(x.normalMap.channel),displacementMapUv:Bt&&m(x.displacementMap.channel),emissiveMapUv:It&&m(x.emissiveMap.channel),metalnessMapUv:Et&&m(x.metalnessMap.channel),roughnessMapUv:cn&&m(x.roughnessMap.channel),anisotropyMapUv:Ge&&m(x.anisotropyMap.channel),clearcoatMapUv:A&&m(x.clearcoatMap.channel),clearcoatNormalMapUv:y&&m(x.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:V&&m(x.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:fe&&m(x.diffuseRoughnessMap.channel),iridescenceMapUv:le&&m(x.iridescenceMap.channel),iridescenceThicknessMapUv:ge&&m(x.iridescenceThicknessMap.channel),sheenColorMapUv:pe&&m(x.sheenColorMap.channel),sheenRoughnessMapUv:Q&&m(x.sheenRoughnessMap.channel),specularMapUv:ne&&m(x.specularMap.channel),specularColorMapUv:be&&m(x.specularColorMap.channel),specularIntensityMapUv:L&&m(x.specularIntensityMap.channel),transmissionMapUv:ie&&m(x.transmissionMap.channel),thicknessMapUv:G&&m(x.thicknessMap.channel),alphaMapUv:_e&&m(x.alphaMap.channel),vertexTangents:!!C.attributes.tangent&&(xt||jt),vertexNormals:!!C.attributes.normal,vertexColors:x.vertexColors,vertexAlphas:x.vertexColors===!0&&!!C.attributes.color&&C.attributes.color.itemSize===4,pointsUvs:B.isPoints===!0&&!!C.attributes.uv&&(Oe||_e),fog:!!K,useFog:x.fog===!0,fogExp2:!!K&&K.isFogExp2,flatShading:x.wireframe===!1&&(x.flatShading===!0||C.attributes.normal===void 0&&xt===!1&&(x.isMeshLambertMaterial||x.isMeshPhongMaterial||x.isMeshStandardMaterial||x.isMeshPhysicalMaterial)),sizeAttenuation:x.sizeAttenuation===!0,logarithmicDepthBuffer:g,reversedDepthBuffer:me,skinning:B.isSkinnedMesh===!0,hasPositionAttribute:C.attributes.position!==void 0,morphTargets:C.morphAttributes.position!==void 0,morphNormals:C.morphAttributes.normal!==void 0,morphColors:C.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:De,numSunLights:w.sun.length,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numSunLightShadows:w.sunShadowMap.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numLightProbeGrids:Z.filter(Ee=>Ee.texture!==null).length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:x.dithering,shadowMapEnabled:n.shadowMap.enabled&&X.length>0,shadowMapType:n.shadowMap.type,toneMapping:he,decodeVideoTexture:Oe&&x.map.isVideoTexture===!0&&at.getTransfer(x.map.colorSpace)===dt,decodeVideoTextureEmissive:It&&x.emissiveMap.isVideoTexture===!0&&at.getTransfer(x.emissiveMap.colorSpace)===dt,premultipliedAlpha:x.premultipliedAlpha,doubleSided:x.side===Fn,flipSided:x.side===_n,useDepthPacking:x.depthPacking>=0,depthPacking:x.depthPacking||0,index0AttributeName:x.index0AttributeName,extensionClipCullDistance:Ye&&x.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Ye&&x.extensions.multiDraw===!0||Ze)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:x.customProgramCacheKey()};return $e.vertexUv1s=h.has(1),$e.vertexUv2s=h.has(2),$e.vertexUv3s=h.has(3),h.clear(),$e}function S(x){let w=[];if(x.shaderID?w.push(x.shaderID):(w.push(x.customVertexShaderID),w.push(x.customFragmentShaderID)),x.defines!==void 0)for(let X in x.defines)w.push(X),w.push(x.defines[X]);return x.isRawShaderMaterial===!1&&(p(w,x),f(w,x),w.push(n.outputColorSpace)),w.push(x.customProgramCacheKey),w.join()}function p(x,w){x.push(w.precision),x.push(w.outputColorSpace),x.push(w.envMapMode),x.push(w.envMapPMREM),x.push(w.envMapMaxLod),x.push(w.envMapSize),x.push(w.mapUv),x.push(w.alphaMapUv),x.push(w.lightMapUv),x.push(w.aoMapUv),x.push(w.bumpMapUv),x.push(w.normalMapUv),x.push(w.displacementMapUv),x.push(w.emissiveMapUv),x.push(w.metalnessMapUv),x.push(w.roughnessMapUv),x.push(w.anisotropyMapUv),x.push(w.clearcoatMapUv),x.push(w.clearcoatNormalMapUv),x.push(w.clearcoatRoughnessMapUv),x.push(w.diffuseRoughnessMapUv),x.push(w.iridescenceMapUv),x.push(w.iridescenceThicknessMapUv),x.push(w.sheenColorMapUv),x.push(w.sheenRoughnessMapUv),x.push(w.specularMapUv),x.push(w.specularColorMapUv),x.push(w.specularIntensityMapUv),x.push(w.transmissionMapUv),x.push(w.thicknessMapUv),x.push(w.combine),x.push(w.fogExp2),x.push(w.sizeAttenuation),x.push(w.morphTargetsCount),x.push(w.numSunLights),x.push(w.numDirLights),x.push(w.numPointLights),x.push(w.numSpotLights),x.push(w.numSpotLightMaps),x.push(w.numHemiLights),x.push(w.numRectAreaLights),x.push(w.numSunLightShadows),x.push(w.numDirLightShadows),x.push(w.numPointLightShadows),x.push(w.numSpotLightShadows),x.push(w.numSpotLightShadowsWithMaps),x.push(w.numLightProbes),x.push(w.numLightProbeGrids),x.push(w.shadowMapType),x.push(w.toneMapping),x.push(w.numClippingPlanes),x.push(w.numClipIntersection),x.push(w.depthPacking)}function f(x,w){o.disableAll(),w.instancing&&o.enable(0),w.instancingColor&&o.enable(1),w.instancingMorph&&o.enable(2),w.matcap&&o.enable(3),w.envMap&&o.enable(4),w.normalMapObjectSpace&&o.enable(5),w.normalMapTangentSpace&&o.enable(6),w.clearcoat&&o.enable(7),w.iridescence&&o.enable(8),w.alphaTest&&o.enable(9),w.vertexColors&&o.enable(10),w.vertexAlphas&&o.enable(11),w.vertexUv1s&&o.enable(12),w.vertexUv2s&&o.enable(13),w.vertexUv3s&&o.enable(14),w.vertexTangents&&o.enable(15),w.anisotropy&&o.enable(16),w.alphaHash&&o.enable(17),w.batching&&o.enable(18),w.dispersion&&o.enable(19),w.retroreflection&&o.enable(24),w.diffuseRoughness&&o.enable(25),w.batchingColor&&o.enable(20),w.gradientMap&&o.enable(21),w.packedNormalMap&&o.enable(22),w.vertexNormals&&o.enable(23),x.push(o.mask),o.disableAll(),w.fog&&o.enable(0),w.useFog&&o.enable(1),w.flatShading&&o.enable(2),w.logarithmicDepthBuffer&&o.enable(3),w.reversedDepthBuffer&&o.enable(4),w.skinning&&o.enable(5),w.morphTargets&&o.enable(6),w.morphNormals&&o.enable(7),w.morphColors&&o.enable(8),w.premultipliedAlpha&&o.enable(9),w.shadowMapEnabled&&o.enable(10),w.doubleSided&&o.enable(11),w.flipSided&&o.enable(12),w.useDepthPacking&&o.enable(13),w.dithering&&o.enable(14),w.transmission&&o.enable(15),w.sheen&&o.enable(16),w.opaque&&o.enable(17),w.pointsUvs&&o.enable(18),w.decodeVideoTexture&&o.enable(19),w.decodeVideoTextureEmissive&&o.enable(20),w.alphaToCoverage&&o.enable(21),w.numLightProbeGrids>0&&o.enable(22),w.hasPositionAttribute&&o.enable(23),x.push(o.mask)}function M(x){let w=a[x.type],X;if(w){let O=ui[w];X=bp.clone(O.uniforms)}else X=x.uniforms;return X}function I(x,w){let X=d.get(w);return X!==void 0?++X.usedTimes:(X=new ib(n,w,x,s),c.push(X),d.set(w,X)),X}function E(x){if(--x.usedTimes===0){let w=c.indexOf(x);c[w]=c[c.length-1],c.pop(),d.delete(x.cacheKey),x.destroy()}}function P(x){l.remove(x)}function R(){l.dispose()}return{getParameters:_,getProgramCacheKey:S,getUniforms:M,acquireProgram:I,releaseProgram:E,releaseShaderCache:P,programs:c,dispose:R}}function ab(){let n=new WeakMap;function e(o){return n.has(o)}function t(o){let l=n.get(o);return l===void 0&&(l={},n.set(o,l)),l}function i(o){n.delete(o)}function s(o,l,h){n.get(o)[l]=h}function r(){n=new WeakMap}return{has:e,get:t,remove:i,update:s,dispose:r}}function lb(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.materialVariant!==e.materialVariant?n.materialVariant-e.materialVariant:n.z!==e.z?n.z-e.z:n.id-e.id}function Vp(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Gp(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(a){let m=0;return a.isInstancedMesh&&(m+=2),a.isSkinnedMesh&&(m+=1),m}function l(a,m,_,S,p,f){let M=n[e];return M===void 0?(M={id:a.id,object:a,geometry:m,material:_,materialVariant:o(a),groupOrder:S,renderOrder:a.renderOrder,z:p,group:f},n[e]=M):(M.id=a.id,M.object=a,M.geometry=m,M.material=_,M.materialVariant=o(a),M.groupOrder=S,M.renderOrder=a.renderOrder,M.z=p,M.group=f),e++,M}function h(a,m,_,S,p,f,M){M.reversedDepth===!0&&(p=-p);let I=l(a,m,_,S,p,f);_.transmission>0?i.push(I):_.transparent===!0?s.push(I):t.push(I)}function c(a,m,_,S,p,f){let M=l(a,m,_,S,p,f);_.transmission>0?i.unshift(M):_.transparent===!0?s.unshift(M):t.unshift(M)}function d(a,m){t.length>1&&t.sort(a||lb),i.length>1&&i.sort(m||Vp),s.length>1&&s.sort(m||Vp)}function g(){for(let a=e,m=n.length;a<m;a++){let _=n[a];if(_.id===null)break;_.id=null,_.object=null,_.geometry=null,_.material=null,_.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:h,unshift:c,finish:g,sort:d}}function cb(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Gp,n.set(i,[o])):s>=r.length?(o=new Gp,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function hb(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new k,color:new tt};break;case"SpotLight":t={position:new k,direction:new k,color:new tt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new k,color:new tt,distance:0,decay:0};break;case"HemisphereLight":t={direction:new k,skyColor:new tt,groundColor:new tt};break;case"RectAreaLight":t={color:new tt,position:new k,halfWidth:new k,halfHeight:new k};break}return n[e.id]=t,t}}}function ub(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new We};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new We};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new We,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var db=0;function fb(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function pb(n){let e=new hb,t=ub(),i={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new k);let s=new k,r=new _t,o=new _t;function l(c){let d=0,g=0,a=0;for(let Z=0;Z<9;Z++)i.probe[Z].set(0,0,0);let m=0,_=0,S=0,p=0,f=0,M=0,I=0,E=0,P=0,R=0,x=0,w=0,X=0,O=0;c.sort(fb);for(let Z=0,K=c.length;Z<K;Z++){let C=c[Z],q=C.color,te=C.intensity,$=C.distance,de=null;if(C.shadow&&C.shadow.map&&(C.shadow.map.texture.format===Ji?de=C.shadow.map.texture:de=C.shadow.map.depthTexture||C.shadow.map.texture),C.isAmbientLight)d+=q.r*te,g+=q.g*te,a+=q.b*te;else if(C.isLightProbe){for(let J=0;J<9;J++)i.probe[J].addScaledVector(C.sh.coefficients[J],te);O++}else if(C.isSunLight){let J=e.get(C);if(J.color.copy(C.color).multiplyScalar(C.intensity),C.castShadow){let ce=C.shadow,ae=t.get(C);ae.shadowIntensity=ce.intensity,ae.shadowBias=ce.bias,ae.shadowNormalBias=ce.normalBias,ae.shadowRadius=ce.radius,ae.shadowMapSize.copy(ce.mapSize).multiply(ce.getFrameExtents()),i.sunShadow[_]=ae,i.sunShadowMap[_]=de;let De=ce.getViewportCount();for(let Ve=0;Ve<De;Ve++)i.sunShadowMatrix[S+Ve]=ce.getMatrix(Ve),i.sunShadowCascade[S+Ve]=ce._cascadeData[Ve];S+=De,_++}i.sun[m]=J,m++}else if(C.isDirectionalLight){let J=e.get(C);if(J.color.copy(C.color).multiplyScalar(C.intensity),C.castShadow){let ce=C.shadow,ae=t.get(C);ae.shadowIntensity=ce.intensity,ae.shadowBias=ce.bias,ae.shadowNormalBias=ce.normalBias,ae.shadowRadius=ce.radius,ae.shadowMapSize=ce.mapSize,i.directionalShadow[p]=ae,i.directionalShadowMap[p]=de,i.directionalShadowMatrix[p]=C.shadow.matrix,P++}i.directional[p]=J,p++}else if(C.isSpotLight){let J=e.get(C);J.position.setFromMatrixPosition(C.matrixWorld),J.color.copy(q).multiplyScalar(te),J.distance=$,J.coneCos=Math.cos(C.angle),J.penumbraCos=Math.cos(C.angle*(1-C.penumbra)),J.decay=C.decay,i.spot[M]=J;let ce=C.shadow;if(C.map&&(i.spotLightMap[w]=C.map,w++,ce.updateMatrices(C),C.castShadow&&X++),i.spotLightMatrix[M]=ce.matrix,C.castShadow){let ae=t.get(C);ae.shadowIntensity=ce.intensity,ae.shadowBias=ce.bias,ae.shadowNormalBias=ce.normalBias,ae.shadowRadius=ce.radius,ae.shadowMapSize=ce.mapSize,i.spotShadow[M]=ae,i.spotShadowMap[M]=de,x++}M++}else if(C.isRectAreaLight){let J=e.get(C);J.color.copy(q).multiplyScalar(te),J.halfWidth.set(C.width*.5,0,0),J.halfHeight.set(0,C.height*.5,0),i.rectArea[I]=J,I++}else if(C.isPointLight){let J=e.get(C);if(J.color.copy(C.color).multiplyScalar(C.intensity),J.distance=C.distance,J.decay=C.decay,C.castShadow){let ce=C.shadow,ae=t.get(C);ae.shadowIntensity=ce.intensity,ae.shadowBias=ce.bias,ae.shadowNormalBias=ce.normalBias,ae.shadowRadius=ce.radius,ae.shadowMapSize=ce.mapSize,ae.shadowCameraNear=ce.camera.near,ae.shadowCameraFar=ce.camera.far,i.pointShadow[f]=ae,i.pointShadowMap[f]=de,i.pointShadowMatrix[f]=C.shadow.matrix,R++}i.point[f]=J,f++}else if(C.isHemisphereLight){let J=e.get(C);J.skyColor.copy(C.color).multiplyScalar(te),J.groundColor.copy(C.groundColor).multiplyScalar(te),i.hemi[E]=J,E++}}I>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=Re.LTC_FLOAT_1,i.rectAreaLTC2=Re.LTC_FLOAT_2):(i.rectAreaLTC1=Re.LTC_HALF_1,i.rectAreaLTC2=Re.LTC_HALF_2)),i.ambient[0]=d,i.ambient[1]=g,i.ambient[2]=a;let B=i.hash;(B.sunLength!==m||B.directionalLength!==p||B.pointLength!==f||B.spotLength!==M||B.rectAreaLength!==I||B.hemiLength!==E||B.numSunShadows!==_||B.numDirectionalShadows!==P||B.numPointShadows!==R||B.numSpotShadows!==x||B.numSpotMaps!==w||B.numLightProbes!==O)&&(i.sun.length=m,i.directional.length=p,i.spot.length=M,i.rectArea.length=I,i.point.length=f,i.hemi.length=E,i.sunShadow.length=_,i.sunShadowMap.length=_,i.sunShadowMatrix.length=S,i.sunShadowCascade.length=S,i.directionalShadow.length=P,i.directionalShadowMap.length=P,i.directionalShadowMatrix.length=P,i.pointShadow.length=R,i.pointShadowMap.length=R,i.pointShadowMatrix.length=R,i.spotShadow.length=x,i.spotShadowMap.length=x,i.spotLightMatrix.length=x+w-X,i.spotLightMap.length=w,i.numSpotLightShadowsWithMaps=X,i.numLightProbes=O,B.sunLength=m,B.directionalLength=p,B.pointLength=f,B.spotLength=M,B.rectAreaLength=I,B.hemiLength=E,B.numSunShadows=_,B.numDirectionalShadows=P,B.numPointShadows=R,B.numSpotShadows=x,B.numSpotMaps=w,B.numLightProbes=O,i.version=db++)}function h(c,d){let g=0,a=0,m=0,_=0,S=0,p=0,f=d.matrixWorldInverse;for(let M=0,I=c.length;M<I;M++){let E=c[M];if(E.isSunLight){let P=i.sun[g];P.direction.setFromMatrixPosition(E.matrixWorld),P.direction.transformDirection(f),g++}else if(E.isDirectionalLight){let P=i.directional[a];P.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),P.direction.sub(s),P.direction.transformDirection(f),a++}else if(E.isSpotLight){let P=i.spot[_];P.position.setFromMatrixPosition(E.matrixWorld),P.position.applyMatrix4(f),P.direction.setFromMatrixPosition(E.matrixWorld),s.setFromMatrixPosition(E.target.matrixWorld),P.direction.sub(s),P.direction.transformDirection(f),_++}else if(E.isRectAreaLight){let P=i.rectArea[S];P.position.setFromMatrixPosition(E.matrixWorld),P.position.applyMatrix4(f),o.identity(),r.copy(E.matrixWorld),r.premultiply(f),o.extractRotation(r),P.halfWidth.set(E.width*.5,0,0),P.halfHeight.set(0,E.height*.5,0),P.halfWidth.applyMatrix4(o),P.halfHeight.applyMatrix4(o),S++}else if(E.isPointLight){let P=i.point[m];P.position.setFromMatrixPosition(E.matrixWorld),P.position.applyMatrix4(f),m++}else if(E.isHemisphereLight){let P=i.hemi[p];P.direction.setFromMatrixPosition(E.matrixWorld),P.direction.transformDirection(f),p++}}}return{setup:l,setupView:h,state:i}}function Hp(n){let e=new pb(n),t=[],i=[],s=[];function r(g){d.camera=g,t.length=0,i.length=0,s.length=0}function o(g){g.isLightProbeGrid?s.push(g):t.push(g)}function l(g){i.push(g)}function h(){e.setup(t),s.sort((g,a)=>g.priority-a.priority||g.id-a.id)}function c(g){e.setupView(t,g)}let d={lightsArray:t,shadowsArray:i,lightProbeGridArray:s,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:d,setupLights:h,setupLightsView:c,pushLight:o,pushShadow:l}}function mb(n){let e=new WeakMap;function t(s,r=0){let o=e.get(s),l;return o===void 0?(l=new Hp(n),e.set(s,[l])):r>=o.length?(l=new Hp(n),o.push(l)):l=o[r],l}function i(){e=new WeakMap}return{get:t,dispose:i}}var gb=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,_b=`uniform sampler2D shadow_pass;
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
}`,xb=[new k(1,0,0),new k(-1,0,0),new k(0,1,0),new k(0,-1,0),new k(0,0,1),new k(0,0,-1)],yb=[new k(0,-1,0),new k(0,-1,0),new k(0,0,1),new k(0,0,-1),new k(0,-1,0),new k(0,-1,0)],Wp=new _t,oo=new k,qh=new k;function vb(n,e,t){let i=new Hi,s=new We,r=new We,o=new wt,l=new Ia,h=new La,c={},d=t.maxTextureSize,g={[Zi]:_n,[_n]:Zi,[Fn]:Fn},a=new li({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new We},radius:{value:4}},vertexShader:gb,fragmentShader:_b}),m=a.clone();m.defines.HORIZONTAL_PASS=1;let _=new on;_.setAttribute("position",new rn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let S=new On(_,a),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=jr;let f=this.type;this.render=function(R,x,w){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||R.length===0)return;this.type===Ff&&(ze("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=jr);let X=n.getRenderTarget(),O=n.getActiveCubeFace(),B=n.getActiveMipmapLevel(),Z=n.state;Z.setBlending(us),Z.buffers.depth.getReversed()===!0?Z.buffers.color.setClear(0,0,0,0):Z.buffers.color.setClear(1,1,1,1),Z.buffers.depth.setTest(!0),Z.setScissorTest(!1);let K=f!==this.type;K&&x.traverse(function(C){C.material&&(Array.isArray(C.material)?C.material.forEach(q=>q.needsUpdate=!0):C.material.needsUpdate=!0)});for(let C=0,q=R.length;C<q;C++){let te=R[C],$=te.shadow;if($===void 0){ze("WebGLShadowMap:",te,"has no shadow.");continue}if($.autoUpdate===!1&&$.needsUpdate===!1)continue;s.copy($.mapSize);let de=$.getFrameExtents();s.multiply(de),r.copy($.mapSize),(s.x>d||s.y>d)&&(s.x>d&&(r.x=Math.floor(d/de.x),s.x=r.x*de.x,$.mapSize.x=r.x),s.y>d&&(r.y=Math.floor(d/de.y),s.y=r.y*de.y,$.mapSize.y=r.y));let J=n.state.buffers.depth.getReversed();if($.camera._reversedDepth=J,$.map===null||K===!0){if($.map!==null&&($.map.depthTexture!==null&&($.map.depthTexture.dispose(),$.map.depthTexture=null),$.map.dispose()),this.type===Qs){if(te.isPointLight){ze("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}$.map=new In(s.x,s.y,{format:Ji,type:Jn,minFilter:mn,magFilter:mn,generateMipmaps:!1}),$.map.texture.name=te.name+".shadowMap",$.map.depthTexture=new Ai(s.x,s.y,Zn),$.map.depthTexture.name=te.name+".shadowMapDepth",$.map.depthTexture.format=Si,$.map.depthTexture.compareFunction=null,$.map.depthTexture.minFilter=Yt,$.map.depthTexture.magFilter=Yt}else te.isPointLight?($.map=new lo(s.x),$.map.depthTexture=new zr(s.x,Yn)):($.map=new In(s.x,s.y),$.map.depthTexture=new Ai(s.x,s.y,Yn)),$.map.depthTexture.name=te.name+".shadowMap",$.map.depthTexture.format=Si,this.type===jr?($.map.depthTexture.compareFunction=J?Nh:Dh,$.map.depthTexture.minFilter=mn,$.map.depthTexture.magFilter=mn):($.map.depthTexture.compareFunction=null,$.map.depthTexture.minFilter=Yt,$.map.depthTexture.magFilter=Yt);$.camera.updateProjectionMatrix()}$.map.isWebGLCubeRenderTarget!==!0&&($.map.width!==s.x||$.map.height!==s.y)&&$.map.setSize(s.x,s.y);let ce=$.map.isWebGLCubeRenderTarget?6:$.getViewportCount();te.isPointLight!==!0&&$.updateMatrices(te,w);let ae=($.camera.layers.mask&4294967294)!==0?$.camera.layers:w.layers;for(let De=0;De<ce;De++){let Ve=$.getCamera(De);if(te.isPointLight){let ee=$.camera,j=$.matrix,ue=te.distance||ee.far;ue!==ee.far&&(ee.far=ue,ee.updateProjectionMatrix()),oo.setFromMatrixPosition(te.matrixWorld),ee.position.copy(oo),qh.copy(ee.position),qh.add(xb[De]),ee.up.copy(yb[De]),ee.lookAt(qh),ee.updateMatrixWorld(),j.makeTranslation(-oo.x,-oo.y,-oo.z),Wp.multiplyMatrices(ee.projectionMatrix,ee.matrixWorldInverse),$._frustum.setFromProjectionMatrix(Wp,ee.coordinateSystem,ee.reversedDepth)}if($.map.isWebGLCubeRenderTarget)n.setRenderTarget($.map,De),n.clear();else{De===0&&(n.setRenderTarget($.map),n.clear());let ee=$.getViewport(De);o.set(r.x*ee.x,r.y*ee.y,r.x*ee.z,r.y*ee.w),Z.viewport(o)}i=$.getFrustum(De),E(x,w,Ve,te,ae,this.type)}$.isPointLightShadow!==!0&&this.type===Qs&&M($,w),$.needsUpdate=!1}f=this.type,p.needsUpdate=!1,n.setRenderTarget(X,O,B)};function M(R,x){let w=e.update(S);a.defines.VSM_SAMPLES!==R.blurSamples&&(a.defines.VSM_SAMPLES=R.blurSamples,m.defines.VSM_SAMPLES=R.blurSamples,a.needsUpdate=!0,m.needsUpdate=!0),R.mapPass===null?R.mapPass=new In(s.x,s.y,{format:Ji,type:Jn}):(R.mapPass.width!==R.map.width||R.mapPass.height!==R.map.height)&&R.mapPass.setSize(R.map.width,R.map.height),a.uniforms.shadow_pass.value=R.map.depthTexture,a.uniforms.resolution.value.set(R.map.width,R.map.height),a.uniforms.radius.value=R.radius,n.setRenderTarget(R.mapPass),n.clear(),n.renderBufferDirect(x,null,w,a,S,null),m.uniforms.shadow_pass.value=R.mapPass.texture,m.uniforms.resolution.value.set(R.map.width,R.map.height),m.uniforms.radius.value=R.radius,n.setRenderTarget(R.map),n.clear(),n.renderBufferDirect(x,null,w,m,S,null)}function I(R,x,w,X){let O=null,B=w.isPointLight===!0?R.customDistanceMaterial:R.customDepthMaterial;if(B!==void 0)O=B;else if(O=w.isPointLight===!0?h:l,n.localClippingEnabled&&x.clipShadows===!0&&Array.isArray(x.clippingPlanes)&&x.clippingPlanes.length!==0||x.displacementMap&&x.displacementScale!==0||x.alphaMap&&x.alphaTest>0||x.map&&x.alphaTest>0||x.alphaToCoverage===!0){let Z=O.uuid,K=x.uuid,C=c[Z];C===void 0&&(C={},c[Z]=C);let q=C[K];q===void 0&&(q=O.clone(),C[K]=q,x.addEventListener("dispose",P)),O=q}if(O.visible=x.visible,O.wireframe=x.wireframe,X===Qs?O.side=x.shadowSide!==null?x.shadowSide:x.side:O.side=x.shadowSide!==null?x.shadowSide:g[x.side],O.alphaMap=x.alphaMap,O.alphaTest=x.alphaToCoverage===!0?.5:x.alphaTest,O.map=x.map,O.clipShadows=x.clipShadows,O.clippingPlanes=x.clippingPlanes,O.clipIntersection=x.clipIntersection,O.displacementMap=x.displacementMap,O.displacementScale=x.displacementScale,O.displacementBias=x.displacementBias,O.wireframeLinewidth=x.wireframeLinewidth,O.linewidth=x.linewidth,w.isPointLight===!0&&O.isMeshDistanceMaterial===!0){let Z=n.properties.get(O);Z.light=w}return O}function E(R,x,w,X,O,B){if(R.visible===!1)return;if(R.layers.test(O)&&(R.isMesh||R.isLine||R.isPoints)&&(R.castShadow||R.receiveShadow&&B===Qs)&&(!R.frustumCulled||R.intersectsFrustum(i))){R.modelViewMatrix.multiplyMatrices(w.matrixWorldInverse,R.matrixWorld);let C=e.update(R),q=R.material;if(Array.isArray(q)){let te=C.groups;for(let $=0,de=te.length;$<de;$++){let J=te[$],ce=q[J.materialIndex];if(ce&&ce.visible){let ae=I(R,ce,X,B);R.onBeforeShadow(n,R,x,w,C,ae,J),n.renderBufferDirect(w,null,C,ae,R,J),R.onAfterShadow(n,R,x,w,C,ae,J)}}}else if(q.visible){let te=I(R,q,X,B);R.onBeforeShadow(n,R,x,w,C,te,null),n.renderBufferDirect(w,null,C,te,R,null),R.onAfterShadow(n,R,x,w,C,te,null)}}let K=R.children;for(let C=0,q=K.length;C<q;C++)E(K[C],x,w,X,O,B)}function P(R){R.target.removeEventListener("dispose",P);for(let w in c){let X=c[w],O=R.target.uuid;O in X&&(X[O].dispose(),delete X[O])}}}function bb(n,e){function t(){let L=!1,ie=new wt,G=null,ye=new wt(0,0,0,0);return{setMask:function(_e){G!==_e&&!L&&(n.colorMask(_e,_e,_e,_e),G=_e)},setLocked:function(_e){L=_e},setClear:function(_e,xe,Ue,Ye,he){he===!0&&(_e*=Ye,xe*=Ye,Ue*=Ye),ie.set(_e,xe,Ue,Ye),ye.equals(ie)===!1&&(n.clearColor(_e,xe,Ue,Ye),ye.copy(ie))},reset:function(){L=!1,G=null,ye.set(-1,0,0,0)}}}function i(){let L=!1,ie=!1,G=null,ye=null,_e=null;return{setReversed:function(xe){if(ie!==xe){let Ue=e.get("EXT_clip_control");xe?Ue.clipControlEXT(Ue.LOWER_LEFT_EXT,Ue.ZERO_TO_ONE_EXT):Ue.clipControlEXT(Ue.LOWER_LEFT_EXT,Ue.NEGATIVE_ONE_TO_ONE_EXT),ie=xe;let Ye=_e;_e=null,this.setClear(Ye)}},getReversed:function(){return ie},setTest:function(xe){xe?me(n.DEPTH_TEST):Be(n.DEPTH_TEST)},setMask:function(xe){G!==xe&&!L&&(n.depthMask(xe),G=xe)},setFunc:function(xe){if(ie&&(xe=_p[xe]),ye!==xe){switch(xe){case ua:n.depthFunc(n.NEVER);break;case da:n.depthFunc(n.ALWAYS);break;case fa:n.depthFunc(n.LESS);break;case Vs:n.depthFunc(n.LEQUAL);break;case pa:n.depthFunc(n.EQUAL);break;case ma:n.depthFunc(n.GEQUAL);break;case ga:n.depthFunc(n.GREATER);break;case _a:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ye=xe}},setLocked:function(xe){L=xe},setClear:function(xe){_e!==xe&&(_e=xe,ie&&(xe=1-xe),n.clearDepth(xe))},reset:function(){L=!1,G=null,ye=null,_e=null,ie=!1}}}function s(){let L=!1,ie=null,G=null,ye=null,_e=null,xe=null,Ue=null,Ye=null,he=null;return{setTest:function(Fe){L||(Fe?me(n.STENCIL_TEST):Be(n.STENCIL_TEST))},setMask:function(Fe){ie!==Fe&&!L&&(n.stencilMask(Fe),ie=Fe)},setFunc:function(Fe,$e,Ee){(G!==Fe||ye!==$e||_e!==Ee)&&(n.stencilFunc(Fe,$e,Ee),G=Fe,ye=$e,_e=Ee)},setOp:function(Fe,$e,Ee){(xe!==Fe||Ue!==$e||Ye!==Ee)&&(n.stencilOp(Fe,$e,Ee),xe=Fe,Ue=$e,Ye=Ee)},setLocked:function(Fe){L=Fe},setClear:function(Fe){he!==Fe&&(n.clearStencil(Fe),he=Fe)},reset:function(){L=!1,ie=null,G=null,ye=null,_e=null,xe=null,Ue=null,Ye=null,he=null}}}let r=new t,o=new i,l=new s,h={},c=new WeakMap,d={},g={},a={},m=new WeakMap,_=[],S=null,p=!1,f=null,M=null,I=null,E=null,P=null,R=null,x=null,w=new tt(0,0,0),X=0,O=!1,B=null,Z=null,K=null,C=null,q=null,te=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),$=!1,de=0,J=n.getParameter(n.VERSION);J.indexOf("WebGL")!==-1?(de=parseFloat(/^WebGL (\d)/.exec(J)[1]),$=de>=1):J.indexOf("OpenGL ES")!==-1&&(de=parseFloat(/^OpenGL ES (\d)/.exec(J)[1]),$=de>=2);let ce=null,ae={},De=n.getParameter(n.SCISSOR_BOX),Ve=n.getParameter(n.VIEWPORT),ee=new wt().fromArray(De),j=new wt().fromArray(Ve);function ue(L,ie,G,ye){let _e=new Uint8Array(4),xe=n.createTexture();n.bindTexture(L,xe),n.texParameteri(L,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(L,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Ue=0;Ue<G;Ue++)L===n.TEXTURE_3D||L===n.TEXTURE_2D_ARRAY?n.texImage3D(ie,0,n.RGBA,1,1,ye,0,n.RGBA,n.UNSIGNED_BYTE,_e):n.texImage2D(ie+Ue,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,_e);return xe}let Me={};Me[n.TEXTURE_2D]=ue(n.TEXTURE_2D,n.TEXTURE_2D,1),Me[n.TEXTURE_CUBE_MAP]=ue(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),Me[n.TEXTURE_2D_ARRAY]=ue(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Me[n.TEXTURE_3D]=ue(n.TEXTURE_3D,n.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),l.setClear(0),me(n.DEPTH_TEST),o.setFunc(Vs),Wt(!1),xt(uh),me(n.CULL_FACE),vt(us);function me(L){d[L]!==!0&&(n.enable(L),d[L]=!0)}function Be(L){d[L]!==!1&&(n.disable(L),d[L]=!1)}function Ze(L,ie){return a[L]!==ie?(n.bindFramebuffer(L,ie),a[L]=ie,L===n.DRAW_FRAMEBUFFER&&(a[n.FRAMEBUFFER]=ie),L===n.FRAMEBUFFER&&(a[n.DRAW_FRAMEBUFFER]=ie),!0):!1}function Oe(L,ie){let G=_,ye=!1;if(L){G=m.get(ie),G===void 0&&(G=[],m.set(ie,G));let _e=L.textures;if(G.length!==_e.length||G[0]!==n.COLOR_ATTACHMENT0){for(let xe=0,Ue=_e.length;xe<Ue;xe++)G[xe]=n.COLOR_ATTACHMENT0+xe;G.length=_e.length,ye=!0}}else G[0]!==n.BACK&&(G[0]=n.BACK,ye=!0);ye&&n.drawBuffers(G)}function et(L){return S!==L?(n.useProgram(L),S=L,!0):!1}let st={[ds]:n.FUNC_ADD,[kf]:n.FUNC_SUBTRACT,[zf]:n.FUNC_REVERSE_SUBTRACT};st[Vf]=n.MIN,st[Gf]=n.MAX;let Je={[Hf]:n.ZERO,[Wf]:n.ONE,[Xf]:n.SRC_COLOR,[mh]:n.SRC_ALPHA,[Kf]:n.SRC_ALPHA_SATURATE,[Zf]:n.DST_COLOR,[qf]:n.DST_ALPHA,[$f]:n.ONE_MINUS_SRC_COLOR,[gh]:n.ONE_MINUS_SRC_ALPHA,[Jf]:n.ONE_MINUS_DST_COLOR,[Yf]:n.ONE_MINUS_DST_ALPHA,[jf]:n.CONSTANT_COLOR,[Qf]:n.ONE_MINUS_CONSTANT_COLOR,[ep]:n.CONSTANT_ALPHA,[tp]:n.ONE_MINUS_CONSTANT_ALPHA};function vt(L,ie,G,ye,_e,xe,Ue,Ye,he,Fe){if(L===us){p===!0&&(Be(n.BLEND),p=!1);return}if(p===!1&&(me(n.BLEND),p=!0),L!==Bf){if(L!==f||Fe!==O){if((M!==ds||P!==ds)&&(n.blendEquation(n.FUNC_ADD),M=ds,P=ds),Fe)switch(L){case er:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case dh:n.blendFunc(n.ONE,n.ONE);break;case fh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case ph:n.blendFuncSeparate(n.DST_COLOR,n.ONE_MINUS_SRC_ALPHA,n.ZERO,n.ONE);break;default:Xe("WebGLState: Invalid blending: ",L);break}else switch(L){case er:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case dh:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE,n.ONE,n.ONE);break;case fh:Xe("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case ph:Xe("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:Xe("WebGLState: Invalid blending: ",L);break}I=null,E=null,R=null,x=null,w.set(0,0,0),X=0,f=L,O=Fe}return}_e=_e||ie,xe=xe||G,Ue=Ue||ye,(ie!==M||_e!==P)&&(n.blendEquationSeparate(st[ie],st[_e]),M=ie,P=_e),(G!==I||ye!==E||xe!==R||Ue!==x)&&(n.blendFuncSeparate(Je[G],Je[ye],Je[xe],Je[Ue]),I=G,E=ye,R=xe,x=Ue),(Ye.equals(w)===!1||he!==X)&&(n.blendColor(Ye.r,Ye.g,Ye.b,he),w.copy(Ye),X=he),f=L,O=!1}function At(L,ie){L.side===Fn?Be(n.CULL_FACE):me(n.CULL_FACE);let G=L.side===_n;ie&&(G=!G),Wt(G),L.blending===er&&L.transparent===!1?vt(us):vt(L.blending,L.blendEquation,L.blendSrc,L.blendDst,L.blendEquationAlpha,L.blendSrcAlpha,L.blendDstAlpha,L.blendColor,L.blendAlpha,L.premultipliedAlpha),o.setFunc(L.depthFunc),o.setTest(L.depthTest),o.setMask(L.depthWrite),r.setMask(L.colorWrite);let ye=L.stencilWrite;l.setTest(ye),ye&&(l.setMask(L.stencilWriteMask),l.setFunc(L.stencilFunc,L.stencilRef,L.stencilFuncMask),l.setOp(L.stencilFail,L.stencilZFail,L.stencilZPass)),It(L.polygonOffset,L.polygonOffsetFactor,L.polygonOffsetUnits),L.alphaToCoverage===!0?me(n.SAMPLE_ALPHA_TO_COVERAGE):Be(n.SAMPLE_ALPHA_TO_COVERAGE)}function Wt(L){B!==L&&(L?n.frontFace(n.CW):n.frontFace(n.CCW),B=L)}function xt(L){L!==Uf?(me(n.CULL_FACE),L!==Z&&(L===uh?n.cullFace(n.BACK):L===Of?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Be(n.CULL_FACE),Z=L}function Bt(L){L!==K&&($&&n.lineWidth(L),K=L)}function It(L,ie,G){L?(me(n.POLYGON_OFFSET_FILL),(C!==ie||q!==G)&&(C=ie,q=G,o.getReversed()&&(ie=-ie,G=-G),n.polygonOffset(ie,G))):Be(n.POLYGON_OFFSET_FILL)}function Et(L){L?me(n.SCISSOR_TEST):Be(n.SCISSOR_TEST)}function cn(L){L===void 0&&(L=n.TEXTURE0+te-1),ce!==L&&(n.activeTexture(L),ce=L)}function jt(L,ie,G){G===void 0&&(ce===null?G=n.TEXTURE0+te-1:G=ce);let ye=ae[G];ye===void 0&&(ye={type:void 0,texture:void 0},ae[G]=ye),(ye.type!==L||ye.texture!==ie)&&(ce!==G&&(n.activeTexture(G),ce=G),n.bindTexture(L,ie||Me[L]),ye.type=L,ye.texture=ie)}function F(){let L=ae[ce];L!==void 0&&L.type!==void 0&&(n.bindTexture(L.type,null),L.type=void 0,L.texture=void 0)}function Zt(){try{n.compressedTexImage2D(...arguments)}catch(L){Xe("WebGLState:",L)}}function mt(){try{n.compressedTexImage3D(...arguments)}catch(L){Xe("WebGLState:",L)}}function gt(){try{n.texSubImage2D(...arguments)}catch(L){Xe("WebGLState:",L)}}function we(){try{n.texSubImage3D(...arguments)}catch(L){Xe("WebGLState:",L)}}function Tt(){try{n.compressedTexSubImage2D(...arguments)}catch(L){Xe("WebGLState:",L)}}function Ne(){try{n.compressedTexSubImage3D(...arguments)}catch(L){Xe("WebGLState:",L)}}function Ge(){try{n.texStorage2D(...arguments)}catch(L){Xe("WebGLState:",L)}}function A(){try{n.texStorage3D(...arguments)}catch(L){Xe("WebGLState:",L)}}function y(){try{n.texImage2D(...arguments)}catch(L){Xe("WebGLState:",L)}}function V(){try{n.texImage3D(...arguments)}catch(L){Xe("WebGLState:",L)}}function fe(L){return g[L]!==void 0?g[L]:n.getParameter(L)}function le(L,ie){g[L]!==ie&&(n.pixelStorei(L,ie),g[L]=ie)}function ge(L){ee.equals(L)===!1&&(n.scissor(L.x,L.y,L.z,L.w),ee.copy(L))}function pe(L){j.equals(L)===!1&&(n.viewport(L.x,L.y,L.z,L.w),j.copy(L))}function Q(L,ie){let G=c.get(ie);G===void 0&&(G=new WeakMap,c.set(ie,G));let ye=G.get(L);ye===void 0&&(ye=n.getUniformBlockIndex(ie,L.name),n.uniformBlockBinding(ie,ye,ye),G.set(L,ye))}function ne(L,ie,G){let _e=c.get(ie).get(L);h[_e]!==G&&(n.bindBufferBase(n.UNIFORM_BUFFER,_e,G),h[_e]=G)}function be(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),o.setReversed(!1),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),n.pixelStorei(n.PACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,n.BROWSER_DEFAULT_WEBGL),n.pixelStorei(n.PACK_ROW_LENGTH,0),n.pixelStorei(n.PACK_SKIP_PIXELS,0),n.pixelStorei(n.PACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_ROW_LENGTH,0),n.pixelStorei(n.UNPACK_IMAGE_HEIGHT,0),n.pixelStorei(n.UNPACK_SKIP_PIXELS,0),n.pixelStorei(n.UNPACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_SKIP_IMAGES,0),d={},g={},ce=null,ae={},a={},h={},m=new WeakMap,_=[],S=null,p=!1,f=null,M=null,I=null,E=null,P=null,R=null,x=null,w=new tt(0,0,0),X=0,O=!1,B=null,Z=null,K=null,C=null,q=null,ee.set(0,0,n.canvas.width,n.canvas.height),j.set(0,0,n.canvas.width,n.canvas.height),r.reset(),o.reset(),l.reset()}return{buffers:{color:r,depth:o,stencil:l},enable:me,disable:Be,bindFramebuffer:Ze,drawBuffers:Oe,useProgram:et,setBlending:vt,setMaterial:At,setFlipSided:Wt,setCullFace:xt,setLineWidth:Bt,setPolygonOffset:It,setScissorTest:Et,activeTexture:cn,bindTexture:jt,unbindTexture:F,compressedTexImage2D:Zt,compressedTexImage3D:mt,texImage2D:y,texImage3D:V,pixelStorei:le,getParameter:fe,updateUBOMapping:Q,uniformBlockBinding:ne,texStorage2D:Ge,texStorage3D:A,texSubImage2D:gt,texSubImage3D:we,compressedTexSubImage2D:Tt,compressedTexSubImage3D:Ne,scissor:ge,viewport:pe,reset:be}}function Sb(n,e,t,i,s,r,o){let l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,h=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new We,d=new WeakMap,g=new Set,a,m=new WeakMap,_=new Set,S=new FinalizationRegistry(A=>_.delete(A)),p=!1;try{p=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function f(A,y){return p?new OffscreenCanvas(A,y):Ir("canvas")}function M(A,y,V){let fe=1,le=Ge(A);if((le.width>V||le.height>V)&&(fe=V/Math.max(le.width,le.height)),fe<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){let ge=Math.floor(fe*le.width),pe=Math.floor(fe*le.height);a===void 0&&(a=f(ge,pe));let Q=y?f(ge,pe):a;return Q.width=ge,Q.height=pe,Q.getContext("2d").drawImage(A,0,0,ge,pe),ze("WebGLRenderer: Texture has been resized from ("+le.width+"x"+le.height+") to ("+ge+"x"+pe+")."),Q}else return"data"in A&&ze("WebGLRenderer: Image in DataTexture is too big ("+le.width+"x"+le.height+")."),A;return A}function I(A){return A.generateMipmaps}function E(A){n.generateMipmap(A)}function P(A){return A.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?n.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?n.TEXTURE_2D_ARRAY:n.TEXTURE_2D}function R(A,y,V,fe,le,ge=!1){if(A!==null){if(n[A]!==void 0)return n[A];ze("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let pe;fe&&(pe=e.get("EXT_texture_norm16"),pe||ze("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let Q=y;if(y===n.RED&&(V===n.FLOAT&&(Q=n.R32F),V===n.HALF_FLOAT&&(Q=n.R16F),V===n.UNSIGNED_BYTE&&(Q=n.R8),V===n.UNSIGNED_SHORT&&pe&&(Q=pe.R16_EXT),V===n.SHORT&&pe&&(Q=pe.R16_SNORM_EXT)),y===n.RED_INTEGER&&(V===n.UNSIGNED_BYTE&&(Q=n.R8UI),V===n.UNSIGNED_SHORT&&(Q=n.R16UI),V===n.UNSIGNED_INT&&(Q=n.R32UI),V===n.BYTE&&(Q=n.R8I),V===n.SHORT&&(Q=n.R16I),V===n.INT&&(Q=n.R32I)),y===n.RG&&(V===n.FLOAT&&(Q=n.RG32F),V===n.HALF_FLOAT&&(Q=n.RG16F),V===n.UNSIGNED_BYTE&&(Q=n.RG8),V===n.UNSIGNED_SHORT&&pe&&(Q=pe.RG16_EXT),V===n.SHORT&&pe&&(Q=pe.RG16_SNORM_EXT)),y===n.RG_INTEGER&&(V===n.UNSIGNED_BYTE&&(Q=n.RG8UI),V===n.UNSIGNED_SHORT&&(Q=n.RG16UI),V===n.UNSIGNED_INT&&(Q=n.RG32UI),V===n.BYTE&&(Q=n.RG8I),V===n.SHORT&&(Q=n.RG16I),V===n.INT&&(Q=n.RG32I)),y===n.RGB_INTEGER&&(V===n.UNSIGNED_BYTE&&(Q=n.RGB8UI),V===n.UNSIGNED_SHORT&&(Q=n.RGB16UI),V===n.UNSIGNED_INT&&(Q=n.RGB32UI),V===n.BYTE&&(Q=n.RGB8I),V===n.SHORT&&(Q=n.RGB16I),V===n.INT&&(Q=n.RGB32I)),y===n.RGBA_INTEGER&&(V===n.UNSIGNED_BYTE&&(Q=n.RGBA8UI),V===n.UNSIGNED_SHORT&&(Q=n.RGBA16UI),V===n.UNSIGNED_INT&&(Q=n.RGBA32UI),V===n.BYTE&&(Q=n.RGBA8I),V===n.SHORT&&(Q=n.RGBA16I),V===n.INT&&(Q=n.RGBA32I)),y===n.RGB&&(V===n.UNSIGNED_SHORT&&pe&&(Q=pe.RGB16_EXT),V===n.SHORT&&pe&&(Q=pe.RGB16_SNORM_EXT),V===n.UNSIGNED_INT_5_9_9_9_REV&&(Q=n.RGB9_E5),V===n.UNSIGNED_INT_10F_11F_11F_REV&&(Q=n.R11F_G11F_B10F)),y===n.RGBA){let ne=ge?Pr:at.getTransfer(le);V===n.FLOAT&&(Q=n.RGBA32F),V===n.HALF_FLOAT&&(Q=n.RGBA16F),V===n.UNSIGNED_BYTE&&(Q=ne===dt?n.SRGB8_ALPHA8:n.RGBA8),V===n.UNSIGNED_SHORT&&pe&&(Q=pe.RGBA16_EXT),V===n.SHORT&&pe&&(Q=pe.RGBA16_SNORM_EXT),V===n.UNSIGNED_SHORT_4_4_4_4&&(Q=n.RGBA4),V===n.UNSIGNED_SHORT_5_5_5_1&&(Q=n.RGB5_A1)}return(Q===n.R16F||Q===n.R32F||Q===n.RG16F||Q===n.RG32F||Q===n.RGBA16F||Q===n.RGBA32F)&&e.get("EXT_color_buffer_float"),Q}function x(A,y){let V;return A?y===null||y===Yn||y===ps?V=n.DEPTH24_STENCIL8:y===Zn?V=n.DEPTH32F_STENCIL8:y===nr&&(V=n.DEPTH24_STENCIL8,ze("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):y===null||y===Yn||y===ps?V=n.DEPTH_COMPONENT24:y===Zn?V=n.DEPTH_COMPONENT32F:y===nr&&(V=n.DEPTH_COMPONENT16),V}function w(A,y){return I(A)===!0||A.isFramebufferTexture&&A.minFilter!==Yt&&A.minFilter!==mn?Math.log2(Math.max(y.width,y.height))+1:A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?y.mipmaps.length:1}function X(A){let y=new WeakRef(A);i.get(A).__ref=y,_.add(y),S.register(A,y,y)}function O(A){let y=i.get(A).__ref;y!==void 0&&(_.delete(y),S.unregister(y))}function B(A){K(A.target)}function Z(A){C(A.target)}function K(A){A.removeEventListener("dispose",B),O(A),te(A),A.isVideoTexture&&d.delete(A),A.isHTMLTexture&&g.delete(A)}function C(A){A.removeEventListener("dispose",Z),O(A),de(A)}function q(){for(let A of _){let y=A.deref();y!==void 0&&(y.isRenderTarget===!0?C(y):K(y))}_.clear(),g.clear()}function te(A){let y=i.get(A);if(y.__webglInit===void 0)return;let V=A.source,fe=m.get(V);if(fe){let le=fe[y.__cacheKey];le.usedTimes--,le.usedTimes===0&&$(A),Object.keys(fe).length===0&&m.delete(V)}i.remove(A)}function $(A){let y=i.get(A);n.deleteTexture(y.__webglTexture);let V=A.source,fe=m.get(V);delete fe[y.__cacheKey],o.memory.textures--}function de(A){let y=i.get(A);y.__depthDisposeCallback&&y.__depthDisposeCallback();let V=A.depthTexture;if(V&&V.renderTarget===A&&K(V),A.isWebGLCubeRenderTarget)for(let le=0;le<6;le++){if(Array.isArray(y.__webglFramebuffer[le]))for(let ge=0;ge<y.__webglFramebuffer[le].length;ge++)n.deleteFramebuffer(y.__webglFramebuffer[le][ge]);else n.deleteFramebuffer(y.__webglFramebuffer[le]);y.__webglDepthbuffer&&n.deleteRenderbuffer(y.__webglDepthbuffer[le])}else{if(Array.isArray(y.__webglFramebuffer))for(let le=0;le<y.__webglFramebuffer.length;le++)n.deleteFramebuffer(y.__webglFramebuffer[le]);else n.deleteFramebuffer(y.__webglFramebuffer);if(y.__webglDepthbuffer&&n.deleteRenderbuffer(y.__webglDepthbuffer),y.__webglMultisampledFramebuffer&&n.deleteFramebuffer(y.__webglMultisampledFramebuffer),y.__webglColorRenderbuffer)for(let le=0;le<y.__webglColorRenderbuffer.length;le++)y.__webglColorRenderbuffer[le]&&n.deleteRenderbuffer(y.__webglColorRenderbuffer[le]);y.__webglDepthRenderbuffer&&n.deleteRenderbuffer(y.__webglDepthRenderbuffer)}let fe=A.textures;for(let le=0,ge=fe.length;le<ge;le++){let pe=i.get(fe[le]);pe.__webglTexture&&(n.deleteTexture(pe.__webglTexture),o.memory.textures--),i.remove(fe[le])}i.remove(A)}let J=0;function ce(){J=0}function ae(){return J}function De(A){J=A}function Ve(){let A=J;return A>=s.maxTextures&&ze("WebGLTextures: Trying to use "+(A+1)+" texture units while this GPU supports only "+s.maxTextures),J+=1,A}function ee(A){let y=[];return y.push(A.wrapS),y.push(A.wrapT),y.push(A.wrapR||0),y.push(A.magFilter),y.push(A.minFilter),y.push(A.anisotropy),y.push(A.internalFormat),y.push(A.format),y.push(A.type),y.push(A.generateMipmaps),y.push(A.mipmapsAutoUpdate),y.push(A.premultiplyAlpha),y.push(A.flipY),y.push(A.unpackAlignment),y.push(A.colorSpace),y.join()}function j(A,y){let V=i.get(A);if(A.isVideoTexture&&Tt(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&V.__version!==A.version){let fe=A.image;if(fe===null)ze("WebGLRenderer: Texture marked for update but no image data found.");else if(fe.complete===!1)ze("WebGLRenderer: Texture marked for update but image is incomplete");else{At(V,A,y);return}}else A.isExternalTexture&&(V.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(n.TEXTURE_2D,V.__webglTexture,n.TEXTURE0+y)}function ue(A,y){let V=i.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&V.__version!==A.version){At(V,A,y);return}else A.isExternalTexture&&(V.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(n.TEXTURE_2D_ARRAY,V.__webglTexture,n.TEXTURE0+y)}function Me(A,y){let V=i.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&V.__version!==A.version){At(V,A,y);return}t.bindTexture(n.TEXTURE_3D,V.__webglTexture,n.TEXTURE0+y)}function me(A,y){let V=i.get(A);if(A.version>0&&V.__version!==A.version){Wt(V,A,y);return}t.bindTexture(n.TEXTURE_CUBE_MAP,V.__webglTexture,n.TEXTURE0+y)}let Be={[xa]:n.REPEAT,[oi]:n.CLAMP_TO_EDGE,[ya]:n.MIRRORED_REPEAT},Ze={[Yt]:n.NEAREST,[sp]:n.NEAREST_MIPMAP_NEAREST,[Qr]:n.NEAREST_MIPMAP_LINEAR,[mn]:n.LINEAR,[qa]:n.LINEAR_MIPMAP_NEAREST,[Ei]:n.LINEAR_MIPMAP_LINEAR},Oe={[lp]:n.NEVER,[Uh]:n.ALWAYS,[cp]:n.LESS,[Dh]:n.LEQUAL,[hp]:n.EQUAL,[Nh]:n.GEQUAL,[up]:n.GREATER,[dp]:n.NOTEQUAL};function et(A,y){if(y.type===Zn&&e.has("OES_texture_float_linear")===!1&&(y.magFilter===mn||y.magFilter===qa||y.magFilter===Qr||y.magFilter===Ei||y.minFilter===mn||y.minFilter===qa||y.minFilter===Qr||y.minFilter===Ei)&&ze("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(A,n.TEXTURE_WRAP_S,Be[y.wrapS]),n.texParameteri(A,n.TEXTURE_WRAP_T,Be[y.wrapT]),(A===n.TEXTURE_3D||A===n.TEXTURE_2D_ARRAY)&&n.texParameteri(A,n.TEXTURE_WRAP_R,Be[y.wrapR]),n.texParameteri(A,n.TEXTURE_MAG_FILTER,Ze[y.magFilter]),n.texParameteri(A,n.TEXTURE_MIN_FILTER,Ze[y.minFilter]),y.compareFunction&&(n.texParameteri(A,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(A,n.TEXTURE_COMPARE_FUNC,Oe[y.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(y.magFilter===Yt||y.minFilter!==Qr&&y.minFilter!==Ei||y.type===Zn&&e.has("OES_texture_float_linear")===!1)return;if(y.anisotropy>1||i.get(y).__currentAnisotropy){let V=e.get("EXT_texture_filter_anisotropic");n.texParameterf(A,V.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(y.anisotropy,s.getMaxAnisotropy())),i.get(y).__currentAnisotropy=y.anisotropy}}}function st(A,y){let V=!1;A.__webglInit===void 0&&(A.__webglInit=!0,y.addEventListener("dispose",B),X(y));let fe=y.source,le=m.get(fe);le===void 0&&(le={},m.set(fe,le));let ge=ee(y);if(ge!==A.__cacheKey){le[ge]===void 0&&(le[ge]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,V=!0),le[ge].usedTimes++;let pe=le[A.__cacheKey];pe!==void 0&&(le[A.__cacheKey].usedTimes--,pe.usedTimes===0&&$(y)),A.__cacheKey=ge,A.__webglTexture=le[ge].texture}return V}function Je(A,y,V){return Math.floor(Math.floor(A/V)/y)}function vt(A,y,V,fe){let ge=A.updateRanges;if(ge.length===0)t.texSubImage2D(n.TEXTURE_2D,0,0,0,y.width,y.height,V,fe,y.data);else{ge.sort((L,ie)=>L.start-ie.start);let pe=0;for(let L=1;L<ge.length;L++){let ie=ge[pe],G=ge[L],ye=ie.start+ie.count,_e=Je(G.start,y.width,4),xe=Je(ie.start,y.width,4);G.start<=ye+1&&_e===xe&&Je(G.start+G.count-1,y.width,4)===_e?ie.count=Math.max(ie.count,G.start+G.count-ie.start):(++pe,ge[pe]=G)}ge.length=pe+1;let Q=t.getParameter(n.UNPACK_ROW_LENGTH),ne=t.getParameter(n.UNPACK_SKIP_PIXELS),be=t.getParameter(n.UNPACK_SKIP_ROWS);t.pixelStorei(n.UNPACK_ROW_LENGTH,y.width);for(let L=0,ie=ge.length;L<ie;L++){let G=ge[L],ye=Math.floor(G.start/4),_e=Math.ceil(G.count/4),xe=ye%y.width,Ue=Math.floor(ye/y.width),Ye=_e,he=1;t.pixelStorei(n.UNPACK_SKIP_PIXELS,xe),t.pixelStorei(n.UNPACK_SKIP_ROWS,Ue),t.texSubImage2D(n.TEXTURE_2D,0,xe,Ue,Ye,he,V,fe,y.data)}A.clearUpdateRanges(),t.pixelStorei(n.UNPACK_ROW_LENGTH,Q),t.pixelStorei(n.UNPACK_SKIP_PIXELS,ne),t.pixelStorei(n.UNPACK_SKIP_ROWS,be)}}function At(A,y,V){let fe=n.TEXTURE_2D;(y.isDataArrayTexture||y.isCompressedArrayTexture)&&(fe=n.TEXTURE_2D_ARRAY),y.isData3DTexture&&(fe=n.TEXTURE_3D);let le=st(A,y),ge=y.source;t.bindTexture(fe,A.__webglTexture,n.TEXTURE0+V);let pe=i.get(ge);if(ge.version!==pe.__version||le===!0){if(t.activeTexture(n.TEXTURE0+V),(typeof ImageBitmap<"u"&&y.image instanceof ImageBitmap)===!1){let he=at.getPrimaries(at.workingColorSpace),Fe=y.colorSpace===Ri?null:at.getPrimaries(y.colorSpace),$e=y.colorSpace===Ri||he===Fe?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,y.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,y.premultiplyAlpha),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,$e)}t.pixelStorei(n.UNPACK_ALIGNMENT,y.unpackAlignment);let ne=M(y.image,!1,s.maxTextureSize);ne=Ne(y,ne);let be=r.convert(y.format,y.colorSpace),L=r.convert(y.type),ie=R(y.internalFormat,be,L,y.normalized,y.colorSpace,y.isVideoTexture);et(fe,y);let G,ye=y.mipmaps,_e=y.isVideoTexture!==!0,xe=pe.__version===void 0||le===!0,Ue=ge.dataReady,Ye=w(y,ne);if(y.isDepthTexture)ie=x(y.format===Ti,y.type),xe&&(_e?t.texStorage2D(n.TEXTURE_2D,1,ie,ne.width,ne.height):t.texImage2D(n.TEXTURE_2D,0,ie,ne.width,ne.height,0,be,L,null));else if(y.isDataTexture)if(ye.length>0){_e&&xe&&t.texStorage2D(n.TEXTURE_2D,Ye,ie,ye[0].width,ye[0].height);for(let he=0,Fe=ye.length;he<Fe;he++)G=ye[he],_e?Ue&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,G.width,G.height,be,L,G.data):t.texImage2D(n.TEXTURE_2D,he,ie,G.width,G.height,0,be,L,G.data);y.generateMipmaps=!1}else _e?(xe&&t.texStorage2D(n.TEXTURE_2D,Ye,ie,ne.width,ne.height),Ue&&vt(y,ne,be,L)):t.texImage2D(n.TEXTURE_2D,0,ie,ne.width,ne.height,0,be,L,ne.data);else if(y.isCompressedTexture)if(y.isCompressedArrayTexture){_e&&xe&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Ye,ie,ye[0].width,ye[0].height,ne.depth);for(let he=0,Fe=ye.length;he<Fe;he++)if(G=ye[he],y.format!==Kn)if(be!==null)if(_e){if(Ue)if(y.layerUpdates.size>0){let $e=Xh(G.width,G.height,y.format,y.type);for(let Ee of y.layerUpdates){let nt=G.data.subarray(Ee*$e/G.data.BYTES_PER_ELEMENT,(Ee+1)*$e/G.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,Ee,G.width,G.height,1,be,nt)}}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,0,G.width,G.height,ne.depth,be,G.data)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,he,ie,G.width,G.height,ne.depth,0,G.data,0,0);else ze("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else _e?Ue&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,he,0,0,0,G.width,G.height,ne.depth,be,L,G.data):t.texImage3D(n.TEXTURE_2D_ARRAY,he,ie,G.width,G.height,ne.depth,0,be,L,G.data);y.layerUpdates.size>0&&y.clearLayerUpdates()}else{_e&&xe&&t.texStorage2D(n.TEXTURE_2D,Ye,ie,ye[0].width,ye[0].height);for(let he=0,Fe=ye.length;he<Fe;he++)G=ye[he],y.format!==Kn?be!==null?_e?Ue&&t.compressedTexSubImage2D(n.TEXTURE_2D,he,0,0,G.width,G.height,be,G.data):t.compressedTexImage2D(n.TEXTURE_2D,he,ie,G.width,G.height,0,G.data):ze("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):_e?Ue&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,G.width,G.height,be,L,G.data):t.texImage2D(n.TEXTURE_2D,he,ie,G.width,G.height,0,be,L,G.data)}else if(y.isDataArrayTexture)if(_e){if(xe&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Ye,ie,ne.width,ne.height,ne.depth),Ue)if(y.layerUpdates.size>0){let he=Xh(ne.width,ne.height,y.format,y.type);for(let Fe of y.layerUpdates){let $e=ne.data.subarray(Fe*he/ne.data.BYTES_PER_ELEMENT,(Fe+1)*he/ne.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,Fe,ne.width,ne.height,1,be,L,$e)}y.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ne.width,ne.height,ne.depth,be,L,ne.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,ie,ne.width,ne.height,ne.depth,0,be,L,ne.data);else if(y.isData3DTexture)_e?(xe&&t.texStorage3D(n.TEXTURE_3D,Ye,ie,ne.width,ne.height,ne.depth),Ue&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ne.width,ne.height,ne.depth,be,L,ne.data)):t.texImage3D(n.TEXTURE_3D,0,ie,ne.width,ne.height,ne.depth,0,be,L,ne.data);else if(y.isFramebufferTexture){if(xe)if(_e)t.texStorage2D(n.TEXTURE_2D,Ye,ie,ne.width,ne.height);else{let he=ne.width,Fe=ne.height;for(let $e=0;$e<Ye;$e++)t.texImage2D(n.TEXTURE_2D,$e,ie,he,Fe,0,be,L,null),he>>=1,Fe>>=1}}else if(y.isHTMLTexture){if("texElementImage2D"in n){let he=n.canvas;if(he.hasAttribute("layoutsubtree")||he.setAttribute("layoutsubtree","true"),ne.parentNode!==he){he.appendChild(ne),g.add(y),he.onpaint=Fe=>{let $e=Fe.changedElements;for(let Ee of g)$e.includes(Ee.image)&&(Ee.needsUpdate=!0)},he.requestPaint();return}if(n.texElementImage2D.length===3)n.texElementImage2D(n.TEXTURE_2D,n.RGBA8,ne);else{let $e=n.RGBA,Ee=n.RGBA,nt=n.UNSIGNED_BYTE;n.texElementImage2D(n.TEXTURE_2D,0,$e,Ee,nt,ne)}n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}}else if(ye.length>0){if(_e&&xe){let he=Ge(ye[0]);t.texStorage2D(n.TEXTURE_2D,Ye,ie,he.width,he.height)}for(let he=0,Fe=ye.length;he<Fe;he++)G=ye[he],_e?Ue&&t.texSubImage2D(n.TEXTURE_2D,he,0,0,be,L,G):t.texImage2D(n.TEXTURE_2D,he,ie,be,L,G);y.generateMipmaps=!1}else if(_e){if(xe){let he=Ge(ne);t.texStorage2D(n.TEXTURE_2D,Ye,ie,he.width,he.height)}Ue&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,be,L,ne)}else t.texImage2D(n.TEXTURE_2D,0,ie,be,L,ne);I(y)&&y.mipmapsAutoUpdate===!0&&E(fe),pe.__version=ge.version,y.onUpdate&&y.onUpdate(y)}A.__version=y.version}function Wt(A,y,V){if(y.image.length!==6)return;let fe=st(A,y),le=y.source;t.bindTexture(n.TEXTURE_CUBE_MAP,A.__webglTexture,n.TEXTURE0+V);let ge=i.get(le);if(le.version!==ge.__version||fe===!0){t.activeTexture(n.TEXTURE0+V);let pe=at.getPrimaries(at.workingColorSpace),Q=y.colorSpace===Ri?null:at.getPrimaries(y.colorSpace),ne=y.colorSpace===Ri||pe===Q?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,y.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,y.premultiplyAlpha),t.pixelStorei(n.UNPACK_ALIGNMENT,y.unpackAlignment),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ne);let be=y.isCompressedTexture||y.image[0].isCompressedTexture,L=y.image[0]&&y.image[0].isDataTexture,ie=[];for(let Ee=0;Ee<6;Ee++)!be&&!L?ie[Ee]=M(y.image[Ee],!0,s.maxCubemapSize):ie[Ee]=L?y.image[Ee].image:y.image[Ee],ie[Ee]=Ne(y,ie[Ee]);let G=ie[0],ye=r.convert(y.format,y.colorSpace),_e=r.convert(y.type),xe=R(y.internalFormat,ye,_e,y.normalized,y.colorSpace),Ue=y.isVideoTexture!==!0,Ye=ge.__version===void 0||fe===!0,he=le.dataReady,Fe=w(y,G);et(n.TEXTURE_CUBE_MAP,y);let $e;if(y.isDepthTexture){if(xe=x(y.format===Ti,y.type),Ye)if(Ue)t.texStorage2D(n.TEXTURE_CUBE_MAP,1,xe,G.width,G.height);else for(let Ee=0;Ee<6;Ee++)t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,0,xe,G.width,G.height,0,ye,_e,null)}else if(be){Ue&&Ye&&t.texStorage2D(n.TEXTURE_CUBE_MAP,Fe,xe,G.width,G.height);for(let Ee=0;Ee<6;Ee++){$e=ie[Ee].mipmaps;for(let nt=0;nt<$e.length;nt++){let Pt=$e[nt];y.format!==Kn?ye!==null?Ue?he&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt,0,0,Pt.width,Pt.height,ye,Pt.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt,xe,Pt.width,Pt.height,0,Pt.data):ze("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt,0,0,Pt.width,Pt.height,ye,_e,Pt.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt,xe,Pt.width,Pt.height,0,ye,_e,Pt.data)}}}else{if($e=y.mipmaps,Ue&&Ye){$e.length>0&&Fe++;let Ee=Ge(ie[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,Fe,xe,Ee.width,Ee.height)}for(let Ee=0;Ee<6;Ee++)if(L){Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,0,0,0,ie[Ee].width,ie[Ee].height,ye,_e,ie[Ee].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,0,xe,ie[Ee].width,ie[Ee].height,0,ye,_e,ie[Ee].data);for(let nt=0;nt<$e.length;nt++){let hn=$e[nt].image[Ee].image;Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt+1,0,0,hn.width,hn.height,ye,_e,hn.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt+1,xe,hn.width,hn.height,0,ye,_e,hn.data)}}else{Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,0,0,0,ye,_e,ie[Ee]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,0,xe,ye,_e,ie[Ee]);for(let nt=0;nt<$e.length;nt++){let Pt=$e[nt];Ue?he&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt+1,0,0,ye,_e,Pt.image[Ee]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+Ee,nt+1,xe,ye,_e,Pt.image[Ee])}}}I(y)&&y.mipmapsAutoUpdate===!0&&E(n.TEXTURE_CUBE_MAP),ge.__version=le.version,y.onUpdate&&y.onUpdate(y)}A.__version=y.version}function xt(A,y,V,fe,le,ge){let pe=r.convert(V.format,V.colorSpace),Q=r.convert(V.type),ne=R(V.internalFormat,pe,Q,V.normalized,V.colorSpace),be=i.get(y),L=i.get(V);if(L.__renderTarget=y,!be.__hasExternalTextures){let ie=Math.max(1,y.width>>ge),G=Math.max(1,y.height>>ge);le===n.TEXTURE_3D||le===n.TEXTURE_2D_ARRAY?t.texImage3D(le,ge,ne,ie,G,y.depth,0,pe,Q,null):t.texImage2D(le,ge,ne,ie,G,0,pe,Q,null)}t.bindFramebuffer(n.FRAMEBUFFER,A),we(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,fe,le,L.__webglTexture,0,gt(y)):(le===n.TEXTURE_2D||le>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&le<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,fe,le,L.__webglTexture,ge),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Bt(A,y,V){if(n.bindRenderbuffer(n.RENDERBUFFER,A),y.depthBuffer){let fe=y.depthTexture,le=fe&&fe.isDepthTexture?fe.type:null,ge=x(y.stencilBuffer,le),pe=y.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;we(y)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,gt(y),ge,y.width,y.height):V?n.renderbufferStorageMultisample(n.RENDERBUFFER,gt(y),ge,y.width,y.height):n.renderbufferStorage(n.RENDERBUFFER,ge,y.width,y.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,pe,n.RENDERBUFFER,A)}else{let fe=y.textures;for(let le=0;le<fe.length;le++){let ge=fe[le],pe=r.convert(ge.format,ge.colorSpace),Q=r.convert(ge.type),ne=R(ge.internalFormat,pe,Q,ge.normalized,ge.colorSpace);we(y)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,gt(y),ne,y.width,y.height):V?n.renderbufferStorageMultisample(n.RENDERBUFFER,gt(y),ne,y.width,y.height):n.renderbufferStorage(n.RENDERBUFFER,ne,y.width,y.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function It(A,y,V){let fe=y.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(n.FRAMEBUFFER,A),!(y.depthTexture&&y.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let le=i.get(y.depthTexture);le.__renderTarget=y;let ge=fe?y.depthTexture.image[0]:y.depthTexture.image;(!le.__webglTexture||ge.width!==y.width||ge.height!==y.height)&&(ge.width=y.width,ge.height=y.height,y.depthTexture.needsUpdate=!0),fe?me(y.depthTexture,0):j(y.depthTexture,0);let pe=le.__webglTexture,Q=gt(y),ne=fe?n.TEXTURE_CUBE_MAP_POSITIVE_X+V:n.TEXTURE_2D,be=y.depthTexture.format===Ti?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;if(y.depthTexture.format===Si)we(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,be,ne,pe,0,Q):n.framebufferTexture2D(n.FRAMEBUFFER,be,ne,pe,0);else if(y.depthTexture.format===Ti)we(y)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,be,ne,pe,0,Q):n.framebufferTexture2D(n.FRAMEBUFFER,be,ne,pe,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Et(A){let y=i.get(A),V=A.isWebGLCubeRenderTarget===!0;if(y.__boundDepthTexture!==A.depthTexture){let fe=A.depthTexture;if(y.__depthDisposeCallback&&y.__depthDisposeCallback(),fe){let le=()=>{delete y.__boundDepthTexture,delete y.__depthDisposeCallback,fe.removeEventListener("dispose",le)};fe.addEventListener("dispose",le),y.__depthDisposeCallback=le}y.__boundDepthTexture=fe}if(A.depthTexture&&!y.__autoAllocateDepthBuffer)if(V)for(let fe=0;fe<6;fe++)It(y.__webglFramebuffer[fe],A,fe);else A.texture.mipmaps.length>0?It(y.__webglFramebuffer[0],A,0):It(y.__webglFramebuffer,A,0);else if(V){y.__webglDepthbuffer=[];for(let fe=0;fe<6;fe++)if(t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer[fe]),y.__webglDepthbuffer[fe]===void 0)y.__webglDepthbuffer[fe]=n.createRenderbuffer(),Bt(y.__webglDepthbuffer[fe],A,!1);else{let le=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ge=y.__webglDepthbuffer[fe];n.bindRenderbuffer(n.RENDERBUFFER,ge),n.framebufferRenderbuffer(n.FRAMEBUFFER,le,n.RENDERBUFFER,ge)}}else if(A.texture.mipmaps.length>0?t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer[0]):t.bindFramebuffer(n.FRAMEBUFFER,y.__webglFramebuffer),y.__webglDepthbuffer===void 0)y.__webglDepthbuffer=n.createRenderbuffer(),Bt(y.__webglDepthbuffer,A,!1);else{let le=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ge=y.__webglDepthbuffer;n.bindRenderbuffer(n.RENDERBUFFER,ge),n.framebufferRenderbuffer(n.FRAMEBUFFER,le,n.RENDERBUFFER,ge)}t.bindFramebuffer(n.FRAMEBUFFER,null)}function cn(A,y,V){let fe=i.get(A);y!==void 0&&xt(fe.__webglFramebuffer,A,A.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),V!==void 0&&Et(A)}function jt(A){let y=A.texture,V=i.get(A),fe=i.get(y);A.addEventListener("dispose",Z),X(A);let le=A.textures,ge=A.isWebGLCubeRenderTarget===!0,pe=le.length>1;if(pe||(fe.__webglTexture===void 0&&(fe.__webglTexture=n.createTexture()),fe.__version=y.version,o.memory.textures++),ge){V.__webglFramebuffer=[];for(let Q=0;Q<6;Q++)if(y.mipmaps.length>0){V.__webglFramebuffer[Q]=[];for(let ne=0;ne<y.mipmaps.length;ne++)V.__webglFramebuffer[Q][ne]=n.createFramebuffer()}else V.__webglFramebuffer[Q]=n.createFramebuffer()}else{if(y.mipmaps.length>0){V.__webglFramebuffer=[];for(let Q=0;Q<y.mipmaps.length;Q++)V.__webglFramebuffer[Q]=n.createFramebuffer()}else V.__webglFramebuffer=n.createFramebuffer();if(pe)for(let Q=0,ne=le.length;Q<ne;Q++){let be=i.get(le[Q]);be.__webglTexture===void 0&&(be.__webglTexture=n.createTexture(),o.memory.textures++)}if(A.samples>0&&we(A)===!1){V.__webglMultisampledFramebuffer=n.createFramebuffer(),V.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,V.__webglMultisampledFramebuffer);for(let Q=0;Q<le.length;Q++){let ne=le[Q];V.__webglColorRenderbuffer[Q]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,V.__webglColorRenderbuffer[Q]);let be=r.convert(ne.format,ne.colorSpace),L=r.convert(ne.type),ie=R(ne.internalFormat,be,L,ne.normalized,ne.colorSpace,A.isXRRenderTarget===!0),G=gt(A);n.renderbufferStorageMultisample(n.RENDERBUFFER,G,ie,A.width,A.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Q,n.RENDERBUFFER,V.__webglColorRenderbuffer[Q])}n.bindRenderbuffer(n.RENDERBUFFER,null),A.depthBuffer&&(V.__webglDepthRenderbuffer=n.createRenderbuffer(),Bt(V.__webglDepthRenderbuffer,A,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(ge){t.bindTexture(n.TEXTURE_CUBE_MAP,fe.__webglTexture),et(n.TEXTURE_CUBE_MAP,y);for(let Q=0;Q<6;Q++)if(y.mipmaps.length>0)for(let ne=0;ne<y.mipmaps.length;ne++)xt(V.__webglFramebuffer[Q][ne],A,y,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Q,ne);else xt(V.__webglFramebuffer[Q],A,y,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Q,0);I(y)?E(n.TEXTURE_CUBE_MAP):y.mipmaps.length>0&&n.texParameteri(n.TEXTURE_CUBE_MAP,n.TEXTURE_MAX_LEVEL,y.mipmaps.length-1),t.unbindTexture()}else if(pe){for(let Q=0,ne=le.length;Q<ne;Q++){let be=le[Q],L=i.get(be),ie=n.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(ie=A.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(ie,L.__webglTexture),et(ie,be),xt(V.__webglFramebuffer,A,be,n.COLOR_ATTACHMENT0+Q,ie,0),I(be)&&E(ie)}t.unbindTexture()}else{let Q=n.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(Q=A.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(Q,fe.__webglTexture),et(Q,y),y.mipmaps.length>0)for(let ne=0;ne<y.mipmaps.length;ne++)xt(V.__webglFramebuffer[ne],A,y,n.COLOR_ATTACHMENT0,Q,ne);else xt(V.__webglFramebuffer,A,y,n.COLOR_ATTACHMENT0,Q,0);I(y)?E(Q):y.mipmaps.length>0&&n.texParameteri(Q,n.TEXTURE_MAX_LEVEL,y.mipmaps.length-1),t.unbindTexture()}A.depthBuffer&&Et(A)}function F(A){let y=A.textures;for(let V=0,fe=y.length;V<fe;V++){let le=y[V];if(I(le)&&le.mipmapsAutoUpdate===!0){let ge=P(A),pe=i.get(le).__webglTexture;t.bindTexture(ge,pe),E(ge),t.unbindTexture()}}}let Zt=[];function mt(A){if(A.samples>0){if(we(A)===!1){let y=A.textures,V=A.width,fe=A.height,le=n.COLOR_BUFFER_BIT,ge=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,pe=i.get(A),Q=y.length>1;if(Q)for(let be=0;be<y.length;be++)t.bindFramebuffer(n.FRAMEBUFFER,pe.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+be,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,pe.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+be,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,pe.__webglMultisampledFramebuffer),A.texture.mipmaps.length>0?t.bindFramebuffer(n.DRAW_FRAMEBUFFER,pe.__webglFramebuffer[0]):t.bindFramebuffer(n.DRAW_FRAMEBUFFER,pe.__webglFramebuffer);for(let be=0;be<y.length;be++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(le|=n.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(le|=n.STENCIL_BUFFER_BIT)),Q){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,pe.__webglColorRenderbuffer[be]);let L=i.get(y[be]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,L,0)}n.blitFramebuffer(0,0,V,fe,0,0,V,fe,le,n.NEAREST),h===!0&&(Zt.length=0,Zt.push(n.COLOR_ATTACHMENT0+be),A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&Zt.push(ge),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,Zt))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Q)for(let be=0;be<y.length;be++){t.bindFramebuffer(n.FRAMEBUFFER,pe.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+be,n.RENDERBUFFER,pe.__webglColorRenderbuffer[be]);let L=i.get(y[be]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,pe.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+be,n.TEXTURE_2D,L,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,pe.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&h){let y=A.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[y])}}}function gt(A){return Math.min(s.maxSamples,A.samples)}function we(A){let y=i.get(A);return A.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&y.__useRenderToTexture!==!1}function Tt(A){let y=o.render.frame;d.get(A)!==y&&(d.set(A,y),A.update())}function Ne(A,y){let V=A.colorSpace,fe=A.format,le=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||V!==Cr&&V!==Ri&&(at.getTransfer(V)===dt?(fe!==Kn||le!==vn)&&ze("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):Xe("WebGLTextures: Unsupported texture color space:",V)),y}function Ge(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(c.width=A.naturalWidth||A.width,c.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(c.width=A.displayWidth,c.height=A.displayHeight):(c.width=A.width,c.height=A.height),c}this.allocateTextureUnit=Ve,this.resetTextureUnits=ce,this.getTextureUnits=ae,this.setTextureUnits=De,this.setTexture2D=j,this.setTexture2DArray=ue,this.setTexture3D=Me,this.setTextureCube=me,this.rebindTextures=cn,this.setupRenderTarget=jt,this.updateRenderTargetMipmap=F,this.updateMultisampleRenderTarget=mt,this.setupDepthRenderbuffer=Et,this.setupFrameBufferTexture=xt,this.useMultisampledRTT=we,this.dispose=q}function Mb(n,e){function t(i,s=Ri){let r,o=at.getTransfer(s);if(i===vn)return n.UNSIGNED_BYTE;if(i===Za)return n.UNSIGNED_SHORT_4_4_4_4;if(i===Ja)return n.UNSIGNED_SHORT_5_5_5_1;if(i===Rh)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===Ch)return n.UNSIGNED_INT_10F_11F_11F_REV;if(i===Eh)return n.BYTE;if(i===Th)return n.SHORT;if(i===nr)return n.UNSIGNED_SHORT;if(i===Ya)return n.INT;if(i===Yn)return n.UNSIGNED_INT;if(i===Zn)return n.FLOAT;if(i===Jn)return n.HALF_FLOAT;if(i===Ph)return n.ALPHA;if(i===Ih)return n.RGB;if(i===Kn)return n.RGBA;if(i===Si)return n.DEPTH_COMPONENT;if(i===Ti)return n.DEPTH_STENCIL;if(i===Lh)return n.RED;if(i===Ka)return n.RED_INTEGER;if(i===Ji)return n.RG;if(i===ja)return n.RG_INTEGER;if(i===Qa)return n.RGBA_INTEGER;if(i===eo||i===to||i===no||i===io)if(o===dt)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===eo)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===to)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===no)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===io)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===eo)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===to)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===no)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===io)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===el||i===tl||i===nl||i===il)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===el)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===tl)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===nl)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===il)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===sl||i===rl||i===ol||i===al||i===ll||i===so||i===cl)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(i===sl||i===rl)return o===dt?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===ol)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(i===al)return r.COMPRESSED_R11_EAC;if(i===ll)return r.COMPRESSED_SIGNED_R11_EAC;if(i===so)return r.COMPRESSED_RG11_EAC;if(i===cl)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(i===hl||i===ul||i===dl||i===fl||i===pl||i===ml||i===gl||i===_l||i===xl||i===yl||i===vl||i===bl||i===Sl||i===Ml)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(i===hl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===ul)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===dl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===fl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===pl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===ml)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===gl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===_l)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===xl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===yl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===vl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===bl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===Sl)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===Ml)return o===dt?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===wl||i===Al||i===El)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(i===wl)return o===dt?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===Al)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===El)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===Tl||i===Rl||i===ro||i===Cl)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(i===Tl)return r.COMPRESSED_RED_RGTC1_EXT;if(i===Rl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===ro)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===Cl)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===ps?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:t}}var wb=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,Ab=`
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

}`,eu=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let i=new Vr(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=i}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,i=new li({vertexShader:wb,fragmentShader:Ab,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new On(new Gr(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},tu=class extends qn{constructor(e,t){super();let i=this,s=null,r=1,o=null,l="local-floor",h=1,c=null,d=null,g=null,a=null,m=null,_=null,S=typeof XRWebGLBinding<"u",p=new eu,f={},M=t.getContextAttributes(),I=null,E=null,P=[],R=[],x=new We,w=null,X=null,O=new pn;O.viewport=new wt;let B=new pn;B.viewport=new wt;let Z=[O,B],K=new Wa,C=null,q=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(ee){let j=P[ee];return j===void 0&&(j=new qs,P[ee]=j),j.getTargetRaySpace()},this.getControllerGrip=function(ee){let j=P[ee];return j===void 0&&(j=new qs,P[ee]=j),j.getGripSpace()},this.getHand=function(ee){let j=P[ee];return j===void 0&&(j=new qs,P[ee]=j),j.getHandSpace()};function te(ee){let j=R.indexOf(ee.inputSource);if(j===-1)return;let ue=P[j];ue!==void 0&&(ue.update(ee.inputSource,ee.frame,c||o),ue.dispatchEvent({type:ee.type,data:ee.inputSource}))}function $(){s.removeEventListener("select",te),s.removeEventListener("selectstart",te),s.removeEventListener("selectend",te),s.removeEventListener("squeeze",te),s.removeEventListener("squeezestart",te),s.removeEventListener("squeezeend",te),s.removeEventListener("end",$),s.removeEventListener("inputsourceschange",de);for(let ee=0;ee<P.length;ee++){let j=R[ee];j!==null&&(R[ee]=null,P[ee].disconnect(j))}C=null,q=null,p.reset();for(let ee in f)delete f[ee];if(e.setRenderTarget(I),m=null,a=null,g=null,s=null,E=null,Ve.stop(),i.isPresenting=!1,e.setPixelRatio(w),e.setSize(x.width,x.height,!1),X!==null){let ee=X.camera;ee.fov=X.fov,ee.zoom=X.zoom,ee.updateProjectionMatrix(),X=null}i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(ee){r=ee,i.isPresenting===!0&&ze("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(ee){l=ee,i.isPresenting===!0&&ze("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(ee){c=ee},this.getBaseLayer=function(){return a!==null?a:m},this.getBinding=function(){return g===null&&S&&(g=new XRWebGLBinding(s,t)),g},this.getFrame=function(){return _},this.getSession=function(){return s},this.setSession=async function(ee){if(s=ee,s!==null){if(I=e.getRenderTarget(),s.addEventListener("select",te),s.addEventListener("selectstart",te),s.addEventListener("selectend",te),s.addEventListener("squeeze",te),s.addEventListener("squeezestart",te),s.addEventListener("squeezeend",te),s.addEventListener("end",$),s.addEventListener("inputsourceschange",de),M.xrCompatible!==!0&&await t.makeXRCompatible(),w=e.getPixelRatio(),e.getSize(x),S&&"createProjectionLayer"in XRWebGLBinding.prototype){let ue=null,Me=null,me=null;M.depth&&(me=M.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,ue=M.stencil?Ti:Si,Me=M.stencil?ps:Yn);let Be={colorFormat:t.RGBA8,depthFormat:me,scaleFactor:r};g=this.getBinding(),a=g.createProjectionLayer(Be),s.updateRenderState({layers:[a]}),e.setPixelRatio(1),e.setSize(a.textureWidth,a.textureHeight,!1),E=new In(a.textureWidth,a.textureHeight,{format:Kn,type:vn,depthTexture:new Ai(a.textureWidth,a.textureHeight,Me,void 0,void 0,void 0,void 0,void 0,void 0,ue),stencilBuffer:M.stencil,colorSpace:e.outputColorSpace,samples:M.antialias?4:0,resolveDepthBuffer:a.ignoreDepthValues===!1,resolveStencilBuffer:a.ignoreDepthValues===!1,storeMultisampledDepthBuffer:a.ignoreDepthValues===!1,storeMultisampledStencilBuffer:a.ignoreDepthValues===!1})}else{let ue={antialias:M.antialias,alpha:!0,depth:M.depth,stencil:M.stencil,framebufferScaleFactor:r};m=new XRWebGLLayer(s,t,ue),s.updateRenderState({baseLayer:m}),e.setPixelRatio(1),e.setSize(m.framebufferWidth,m.framebufferHeight,!1),E=new In(m.framebufferWidth,m.framebufferHeight,{format:Kn,type:vn,colorSpace:e.outputColorSpace,stencilBuffer:M.stencil,resolveDepthBuffer:m.ignoreDepthValues===!1,resolveStencilBuffer:m.ignoreDepthValues===!1,storeMultisampledDepthBuffer:m.ignoreDepthValues===!1,storeMultisampledStencilBuffer:m.ignoreDepthValues===!1})}E.isXRRenderTarget=!0,this.setFoveation(h),c=null,o=await s.requestReferenceSpace(l),Ve.setContext(s),Ve.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return p.getDepthTexture()};function de(ee){for(let j=0;j<ee.removed.length;j++){let ue=ee.removed[j],Me=R.indexOf(ue);Me>=0&&(R[Me]=null,P[Me].disconnect(ue))}for(let j=0;j<ee.added.length;j++){let ue=ee.added[j],Me=R.indexOf(ue);if(Me===-1){for(let Be=0;Be<P.length;Be++)if(Be>=R.length){R.push(ue),Me=Be;break}else if(R[Be]===null){R[Be]=ue,Me=Be;break}if(Me===-1)break}let me=P[Me];me&&me.connect(ue)}}function J(ee,j){j===null?ee.matrixWorld.copy(ee.matrix):ee.matrixWorld.multiplyMatrices(j.matrixWorld,ee.matrix),ee.matrixWorldInverse.copy(ee.matrixWorld).invert()}this.updateCamera=function(ee){if(s===null)return;let j=ee.near,ue=ee.far;p.texture!==null&&(p.depthNear>0&&(j=p.depthNear),p.depthFar>0&&(ue=p.depthFar)),K.near=B.near=O.near=j,K.far=B.far=O.far=ue,(C!==K.near||q!==K.far)&&(s.updateRenderState({depthNear:K.near,depthFar:K.far}),C=K.near,q=K.far),K.layers.mask=ee.layers.mask|6,O.layers.mask=K.layers.mask&-5,B.layers.mask=K.layers.mask&-3;let Me=ee.parent,me=K.cameras;J(K,Me);for(let Be=0;Be<me.length;Be++)J(me[Be],Me);K.projectionMatrix.copy(O.projectionMatrix),K.projectionMatrixInverse.copy(O.projectionMatrixInverse),X===null&&ee.isPerspectiveCamera&&(X={camera:ee,fov:ee.fov,zoom:ee.zoom}),ce(ee,K,Me)};function ce(ee,j,ue){ue===null?ee.matrix.copy(j.matrixWorld):(ee.matrix.copy(ue.matrixWorld),ee.matrix.invert(),ee.matrix.multiply(j.matrixWorld)),ee.matrix.decompose(ee.position,ee.quaternion,ee.scale),ee.updateMatrixWorld(!0),ee.projectionMatrix.copy(j.projectionMatrix),ee.projectionMatrixInverse.copy(j.projectionMatrixInverse),ee.isPerspectiveCamera&&(ee.fov=Ws*2*Math.atan(1/ee.projectionMatrix.elements[5]),ee.zoom=1)}this.getCamera=function(){return K},this.getFoveation=function(){if(!(a===null&&m===null))return h},this.setFoveation=function(ee){h=ee,a!==null&&(a.fixedFoveation=ee),m!==null&&m.fixedFoveation!==void 0&&(m.fixedFoveation=ee)},this.hasDepthSensing=function(){return p.texture!==null},this.getDepthSensingMesh=function(){return p.getMesh(K)},this.getCameraTexture=function(ee){return f[ee]};let ae=null;function De(ee,j){if(d=j.getViewerPose(c||o),_=j,d!==null){let ue=d.views;m!==null&&(e.setRenderTargetFramebuffer(E,m.framebuffer),e.setRenderTarget(E));let Me=!1;ue.length!==K.cameras.length&&(K.cameras.length=0,Me=!0);for(let Oe=0;Oe<ue.length;Oe++){let et=ue[Oe],st=null;if(m!==null)st=m.getViewport(et);else{let vt=g.getViewSubImage(a,et);st=vt.viewport,Oe===0&&(e.setRenderTargetTextures(E,vt.colorTexture,vt.depthStencilTexture),e.setRenderTarget(E))}let Je=Z[Oe];Je===void 0&&(Je=new pn,Je.layers.enable(Oe),Je.viewport=new wt,Z[Oe]=Je),Je.matrix.fromArray(et.transform.matrix),Je.matrix.decompose(Je.position,Je.quaternion,Je.scale),Je.projectionMatrix.fromArray(et.projectionMatrix),Je.projectionMatrixInverse.copy(Je.projectionMatrix).invert(),Je.viewport.set(st.x,st.y,st.width,st.height),Oe===0&&(K.matrix.copy(Je.matrix),K.matrix.decompose(K.position,K.quaternion,K.scale)),Me===!0&&K.cameras.push(Je)}let me=s.enabledFeatures;if(me&&me.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&S){g=i.getBinding();let Oe=g.getDepthInformation(ue[0]);Oe&&Oe.isValid&&Oe.texture&&p.init(Oe,s.renderState)}if(me&&me.includes("camera-access")&&S){e.state.unbindTexture(),g=i.getBinding();for(let Oe=0;Oe<ue.length;Oe++){let et=ue[Oe].camera;if(et){let st=f[et];st||(st=new Vr,f[et]=st);let Je=g.getCameraImage(et);st.sourceTexture=Je}}}}for(let ue=0;ue<P.length;ue++){let Me=R[ue],me=P[ue];Me!==null&&me!==void 0&&me.update(Me,j,c||o)}ae&&ae(ee,j),j.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:j}),_=null}let Ve=new Xp;Ve.setAnimationLoop(De),this.setAnimationLoop=function(ee){ae=ee},this.dispose=function(){}}},Eb=new _t,tm=new qe;tm.set(-1,0,0,0,1,0,0,0,1);function Tb(n,e){function t(p,f){p.matrixAutoUpdate===!0&&p.updateMatrix(),f.value.copy(p.matrix)}function i(p,f){f.color.getRGB(p.fogColor.value,Gh(n)),f.isFog?(p.fogNear.value=f.near,p.fogFar.value=f.far):f.isFogExp2&&(p.fogDensity.value=f.density)}function s(p,f,M,I,E){f.isNodeMaterial?f.uniformsNeedUpdate=!1:f.isMeshBasicMaterial?r(p,f):f.isMeshLambertMaterial?(r(p,f),f.envMap&&(p.envMapIntensity.value=f.envMapIntensity)):f.isMeshToonMaterial?(r(p,f),g(p,f)):f.isMeshPhongMaterial?(r(p,f),d(p,f),f.envMap&&(p.envMapIntensity.value=f.envMapIntensity)):f.isMeshStandardMaterial?(r(p,f),a(p,f),f.isMeshPhysicalMaterial&&m(p,f,E)):f.isMeshMatcapMaterial?(r(p,f),_(p,f)):f.isMeshDepthMaterial?r(p,f):f.isMeshDistanceMaterial?(r(p,f),S(p,f)):f.isMeshNormalMaterial?r(p,f):f.isLineBasicMaterial?(o(p,f),f.isLineDashedMaterial&&l(p,f)):f.isPointsMaterial?h(p,f,M,I):f.isSpriteMaterial?c(p,f):f.isShadowMaterial?(p.color.value.copy(f.color),p.opacity.value=f.opacity):f.isShaderMaterial&&(f.uniformsNeedUpdate=!1)}function r(p,f){p.opacity.value=f.opacity,f.color&&p.diffuse.value.copy(f.color),f.emissive&&p.emissive.value.copy(f.emissive).multiplyScalar(f.emissiveIntensity),f.map&&(p.map.value=f.map,t(f.map,p.mapTransform)),f.alphaMap&&(p.alphaMap.value=f.alphaMap,t(f.alphaMap,p.alphaMapTransform)),f.bumpMap&&(p.bumpMap.value=f.bumpMap,t(f.bumpMap,p.bumpMapTransform),p.bumpScale.value=f.bumpScale,f.side===_n&&(p.bumpScale.value*=-1)),f.normalMap&&(p.normalMap.value=f.normalMap,t(f.normalMap,p.normalMapTransform),p.normalScale.value.copy(f.normalScale),f.side===_n&&p.normalScale.value.negate()),f.displacementMap&&(p.displacementMap.value=f.displacementMap,t(f.displacementMap,p.displacementMapTransform),p.displacementScale.value=f.displacementScale,p.displacementBias.value=f.displacementBias),f.emissiveMap&&(p.emissiveMap.value=f.emissiveMap,t(f.emissiveMap,p.emissiveMapTransform)),f.specularMap&&(p.specularMap.value=f.specularMap,t(f.specularMap,p.specularMapTransform)),f.alphaTest>0&&(p.alphaTest.value=f.alphaTest);let M=e.get(f),I=M.envMap,E=M.envMapRotation;I&&(p.envMap.value=I,p.envMapRotation.value.setFromMatrix4(Eb.makeRotationFromEuler(E)).transpose(),I.isCubeTexture&&I.isRenderTargetTexture===!1&&p.envMapRotation.value.premultiply(tm),p.reflectivity.value=f.reflectivity,p.ior.value=f.ior,p.refractionRatio.value=f.refractionRatio),f.lightMap&&(p.lightMap.value=f.lightMap,p.lightMapIntensity.value=f.lightMapIntensity,t(f.lightMap,p.lightMapTransform)),f.aoMap&&(p.aoMap.value=f.aoMap,p.aoMapIntensity.value=f.aoMapIntensity,t(f.aoMap,p.aoMapTransform))}function o(p,f){p.diffuse.value.copy(f.color),p.opacity.value=f.opacity,f.map&&(p.map.value=f.map,t(f.map,p.mapTransform))}function l(p,f){p.dashSize.value=f.dashSize,p.totalSize.value=f.dashSize+f.gapSize,p.scale.value=f.scale}function h(p,f,M,I){p.diffuse.value.copy(f.color),p.opacity.value=f.opacity,p.size.value=f.size*M,p.scale.value=I*.5,f.map&&(p.map.value=f.map,t(f.map,p.uvTransform)),f.alphaMap&&(p.alphaMap.value=f.alphaMap,t(f.alphaMap,p.alphaMapTransform)),f.alphaTest>0&&(p.alphaTest.value=f.alphaTest)}function c(p,f){p.diffuse.value.copy(f.color),p.opacity.value=f.opacity,p.rotation.value=f.rotation,f.map&&(p.map.value=f.map,t(f.map,p.mapTransform)),f.alphaMap&&(p.alphaMap.value=f.alphaMap,t(f.alphaMap,p.alphaMapTransform)),f.alphaTest>0&&(p.alphaTest.value=f.alphaTest)}function d(p,f){p.specular.value.copy(f.specular),p.shininess.value=Math.max(f.shininess,1e-4)}function g(p,f){f.gradientMap&&(p.gradientMap.value=f.gradientMap)}function a(p,f){p.metalness.value=f.metalness,f.metalnessMap&&(p.metalnessMap.value=f.metalnessMap,t(f.metalnessMap,p.metalnessMapTransform)),p.roughness.value=f.roughness,f.roughnessMap&&(p.roughnessMap.value=f.roughnessMap,t(f.roughnessMap,p.roughnessMapTransform)),f.envMap&&(p.envMapIntensity.value=f.envMapIntensity)}function m(p,f,M){p.ior.value=f.ior,f.diffuseRoughness>0&&(p.diffuseRoughness.value=f.diffuseRoughness,f.diffuseRoughnessMap&&(p.diffuseRoughnessMap.value=f.diffuseRoughnessMap,t(f.diffuseRoughnessMap,p.diffuseRoughnessMapTransform))),f.sheen>0&&(p.sheenColor.value.copy(f.sheenColor).multiplyScalar(f.sheen),p.sheenRoughness.value=f.sheenRoughness,f.sheenColorMap&&(p.sheenColorMap.value=f.sheenColorMap,t(f.sheenColorMap,p.sheenColorMapTransform)),f.sheenRoughnessMap&&(p.sheenRoughnessMap.value=f.sheenRoughnessMap,t(f.sheenRoughnessMap,p.sheenRoughnessMapTransform))),f.clearcoat>0&&(p.clearcoat.value=f.clearcoat,p.clearcoatRoughness.value=f.clearcoatRoughness,f.clearcoatMap&&(p.clearcoatMap.value=f.clearcoatMap,t(f.clearcoatMap,p.clearcoatMapTransform)),f.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=f.clearcoatRoughnessMap,t(f.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),f.clearcoatNormalMap&&(p.clearcoatNormalMap.value=f.clearcoatNormalMap,t(f.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(f.clearcoatNormalScale),f.side===_n&&p.clearcoatNormalScale.value.negate())),f.dispersion>0&&(p.dispersion.value=f.dispersion),f.retroreflectivity>0&&(p.retroreflectivity.value=f.retroreflectivity),f.iridescence>0&&(p.iridescence.value=f.iridescence,p.iridescenceIOR.value=f.iridescenceIOR,p.iridescenceThicknessMinimum.value=f.iridescenceThicknessMinimum,p.iridescenceThicknessMaximum.value=f.iridescenceThicknessMaximum,f.iridescenceMap&&(p.iridescenceMap.value=f.iridescenceMap,t(f.iridescenceMap,p.iridescenceMapTransform)),f.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=f.iridescenceThicknessMap,t(f.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),f.transmission>0&&(p.transmission.value=f.transmission,p.transmissionSamplerMap.value=M.texture,p.transmissionSamplerSize.value.set(M.width,M.height),f.transmissionMap&&(p.transmissionMap.value=f.transmissionMap,t(f.transmissionMap,p.transmissionMapTransform)),p.thickness.value=f.thickness,f.thicknessMap&&(p.thicknessMap.value=f.thicknessMap,t(f.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=f.attenuationDistance,p.attenuationColor.value.copy(f.attenuationColor)),f.anisotropy>0&&(p.anisotropyVector.value.set(f.anisotropy*Math.cos(f.anisotropyRotation),f.anisotropy*Math.sin(f.anisotropyRotation)),f.anisotropyMap&&(p.anisotropyMap.value=f.anisotropyMap,t(f.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=f.specularIntensity,p.specularColor.value.copy(f.specularColor),f.specularColorMap&&(p.specularColorMap.value=f.specularColorMap,t(f.specularColorMap,p.specularColorMapTransform)),f.specularIntensityMap&&(p.specularIntensityMap.value=f.specularIntensityMap,t(f.specularIntensityMap,p.specularIntensityMapTransform))}function _(p,f){f.matcap&&(p.matcap.value=f.matcap)}function S(p,f){let M=e.get(f).light;p.referencePosition.value.setFromMatrixPosition(M.matrixWorld),p.nearDistance.value=M.shadow.camera.near,p.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function Rb(n,e,t,i){let s={},r={};function o(M,I){let E=I.program;i.uniformBlockBinding(M,E,s[M.id])}function l(M,I){let E=s[M.id];E===void 0&&(_(M),E=h(M),s[M.id]=E,M.addEventListener("dispose",p));let P=I.program;i.updateUBOMapping(M,P);let R=e.render.frame;r[M.id]!==R&&(c(M),r[M.id]=R)}function h(M){let I=n.createBuffer(),E=M.__size,P=M.usage;return n.bindBuffer(n.UNIFORM_BUFFER,I),n.bufferData(n.UNIFORM_BUFFER,E,P),n.bindBuffer(n.UNIFORM_BUFFER,null),I}function c(M){let I=s[M.id],E=M.uniforms,P=M.__cache;n.bindBuffer(n.UNIFORM_BUFFER,I);for(let R=0,x=E.length;R<x;R++){let w=E[R];if(Array.isArray(w))for(let X=0,O=w.length;X<O;X++)d(w[X],R,X,P);else d(w,R,0,P)}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(M,I,E,P){if(a(M,I,E,P)===!0){let R=M.__offset,x=M.value;if(Array.isArray(x)){let w=0;for(let X=0;X<x.length;X++){let O=x[X],B=S(O,!0);g(O,M.__data,w),w+=B.storage/Float32Array.BYTES_PER_ELEMENT}}else g(x,M.__data,0);n.bufferSubData(n.UNIFORM_BUFFER,R,M.__data)}}function g(M,I,E){typeof M=="number"||typeof M=="boolean"?I[E]=M:M.isMatrix3?(I[E]=M.elements[0],I[E+1]=M.elements[1],I[E+2]=M.elements[2],I[E+3]=0,I[E+4]=M.elements[3],I[E+5]=M.elements[4],I[E+6]=M.elements[5],I[E+7]=0,I[E+8]=M.elements[6],I[E+9]=M.elements[7],I[E+10]=M.elements[8],I[E+11]=0):ArrayBuffer.isView(M)?I.set(M.subarray(0,I.length-E),E):M.toArray(I,E)}function a(M,I,E,P){let R=M.value,x=I+"_"+E;if(Array.isArray(R)){P[x]===void 0&&(P[x]=[]);let w=P[x],X=!1;for(let O=0;O<R.length;O++)m(R[O],w,O)===!0&&(X=!0);return X}return m(R,P,x)}function m(M,I,E){if(I[E]===void 0)return typeof M=="number"||typeof M=="boolean"?I[E]=M:ArrayBuffer.isView(M)?I[E]=M.slice():I[E]=M.clone(),!0;{let P=I[E];if(typeof M=="number"||typeof M=="boolean"){if(P!==M)return I[E]=M,!0}else{if(ArrayBuffer.isView(M))return!0;if(P.equals(M)===!1)return P.copy(M),!0}}return!1}function _(M){let I=M.uniforms,E=0,P=16;for(let x=0,w=I.length;x<w;x++){let X=Array.isArray(I[x])?I[x]:[I[x]];for(let O=0,B=X.length;O<B;O++){let Z=X[O],K=Array.isArray(Z.value)?Z.value:[Z.value],C=Array.isArray(I[x])||Array.isArray(Z.value),q=E;for(let $=0,de=K.length;$<de;$++){let J=K[$],ce=S(J,C),ae=E%P,De=ae%ce.boundary,Ve=ae+De;E+=De,Ve!==0&&P-Ve<ce.storage&&(E+=P-Ve),$===0&&(q=E),E+=ce.storage}let te=Z.type==="int"?Int32Array:Z.type==="uint"?Uint32Array:Float32Array;Z.__data=new te((E-q)/Float32Array.BYTES_PER_ELEMENT),Z.__offset=q}}let R=E%P;return R>0&&(E+=P-R),M.__size=E,M.__cache={},this}function S(M,I){let E={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(E.boundary=4,E.storage=4):M.isVector2?(E.boundary=8,E.storage=8):M.isVector3||M.isColor?(E.boundary=16,E.storage=12):M.isVector4?(E.boundary=16,E.storage=16):M.isMatrix3?(E.boundary=16,E.storage=48):M.isMatrix4?(E.boundary=16,E.storage=64):M.isTexture?ze("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(M)?(E.boundary=16,E.storage=M.byteLength):ze("WebGLRenderer: Unsupported uniform value type.",M),I===!0&&(E.boundary=16,E.storage=Math.ceil(E.storage/16)*16),E}function p(M){let I=M.target;I.removeEventListener("dispose",p),n.deleteBuffer(s[I.id]),delete s[I.id],delete r[I.id]}function f(){for(let M in s)n.deleteBuffer(s[M]);s={},r={}}return{bind:o,update:l,dispose:f}}var Cb=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),hi=null;function Pb(){return hi===null&&(hi=new Aa(Cb,16,16,Ji,Jn),hi.name="DFG_LUT",hi.minFilter=mn,hi.magFilter=mn,hi.wrapS=oi,hi.wrapT=oi,hi.generateMipmaps=!1,hi.needsUpdate=!0),hi}var Nl=class{constructor(e={}){let{canvas:t=pp(),context:i=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:l=!1,premultipliedAlpha:h=!0,preserveDrawingBuffer:c=!1,powerPreference:d="default",failIfMajorPerformanceCaveat:g=!1,reversedDepthBuffer:a=!1,outputBufferType:m=vn}=e;this.isWebGLRenderer=!0;let _;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");_=i.getContextAttributes().alpha}else _=o;let S=m,p=new Set([Qa,ja,Ka]),f=new Set([vn,Yn,nr,ps,Za,Ja]),M=new Uint32Array(4),I=new Int32Array(4),E={textures:[],min:[],max:[],resolution:[]},P=null,R=null,x=[],w=[],X=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=ci,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let O=this,B=!1,Z=null,K=null,C=null,q=null;this._outputColorSpace=sn;let te=0,$=0,de=null,J=-1,ce=null,ae=new wt,De=new wt,Ve=null,ee=new tt(0),j=0,ue=t.width,Me=t.height,me=1,Be=null,Ze=null,Oe=new wt(0,0,ue,Me),et=new wt(0,0,ue,Me),st=!1,Je=new Hi,vt=new Ea,At=!1,Wt=!1,xt=new _t,Bt=new k,It=new wt,Et={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},cn=!1;function jt(){return de===null?me:1}let F=i;function Zt(b,N){return t.getContext(b,N)}let mt,gt,we,Tt,Ne,Ge,A,y,V,fe,le,ge,pe,Q,ne,be,L,ie,G,ye,_e,xe,Ue;try{let b={alpha:!0,depth:s,stencil:r,antialias:l,premultipliedAlpha:h,preserveDrawingBuffer:c,powerPreference:d,failIfMajorPerformanceCaveat:g};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"187"}`),t.addEventListener("webglcontextlost",Fe,!1),t.addEventListener("webglcontextrestored",$e,!1),t.addEventListener("webglcontextcreationerror",Ee,!1),F===null){let N="webgl2";if(F=Zt(N,b),F===null)throw Zt(N)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}Ye()}catch(b){throw t.removeEventListener("webglcontextlost",Fe,!1),t.removeEventListener("webglcontextrestored",$e,!1),t.removeEventListener("webglcontextcreationerror",Ee,!1),Xe("WebGLRenderer: "+b.message),b}function Ye(){mt=new Vy(F),mt.init(),_e=new Mb(F,mt),gt=new Py(F,mt,e,_e),we=new bb(F,mt),gt.reversedDepthBuffer&&a&&we.buffers.depth.setReversed(!0),K=F.createFramebuffer(),C=F.createFramebuffer(),q=F.createFramebuffer(),Tt=new Wy(F),Ne=new ab,Ge=new Sb(F,mt,we,Ne,gt,_e,Tt),A=new zy(O),y=new $_(F),xe=new Ry(F,y),V=new Gy(F,y,Tt,xe),fe=new $y(F,V,y,xe,Tt),ie=new Xy(F,gt,Ge),ne=new Iy(Ne),le=new ob(O,A,mt,gt,xe,ne),ge=new Tb(O,Ne),pe=new cb,Q=new mb(mt),L=new Ty(O,A,we,fe,_,h),be=new vb(O,fe,gt),Ue=new Rb(F,Tt,gt,we),G=new Cy(F,mt,Tt),ye=new Hy(F,mt,Tt),Tt.programs=le.programs,O.capabilities=gt,O.extensions=mt,O.properties=Ne,O.renderLists=pe,O.shadowMap=be,O.state=we,O.info=Tt}S!==vn&&(X=new Yy(S,t.width,t.height,l,s,r));let he=new tu(O,F);this.xr=he,this.getContext=function(){return F},this.getContextAttributes=function(){return F.getContextAttributes()},this.forceContextLoss=function(){let b=mt.get("WEBGL_lose_context");b&&b.loseContext()},this.forceContextRestore=function(){let b=mt.get("WEBGL_lose_context");b&&b.restoreContext()},this.getPixelRatio=function(){return me},this.setPixelRatio=function(b){b!==void 0&&(me=b,this.setSize(ue,Me,!1))},this.getSize=function(b){return b.set(ue,Me)},this.setSize=function(b,N,W=!0){if(he.isPresenting){ze("WebGLRenderer: Can't change size while VR device is presenting.");return}ue=b,Me=N,t.width=Math.floor(b*me),t.height=Math.floor(N*me),W===!0&&(t.style.width=b+"px",t.style.height=N+"px"),X!==null&&X.setSize(t.width,t.height),this.setViewport(0,0,b,N)},this.getDrawingBufferSize=function(b){return b.set(ue*me,Me*me).floor()},this.setDrawingBufferSize=function(b,N,W){ue=b,Me=N,me=W,t.width=Math.floor(b*W),t.height=Math.floor(N*W),this.setViewport(0,0,b,N)},this.setEffects=function(b){if(S===vn){Xe("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(b){for(let N=0;N<b.length;N++)if(b[N].isOutputPass===!0){ze("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}X.setEffects(b||[])},this.getCurrentViewport=function(b){return b.copy(ae)},this.getViewport=function(b){return b.copy(Oe)},this.setViewport=function(b,N,W,z){b.isVector4?Oe.set(b.x,b.y,b.z,b.w):Oe.set(b,N,W,z),we.viewport(ae.copy(Oe).multiplyScalar(jt()).round())},this.getScissor=function(b){return b.copy(et)},this.setScissor=function(b,N,W,z){b.isVector4?et.set(b.x,b.y,b.z,b.w):et.set(b,N,W,z),we.scissor(De.copy(et).multiplyScalar(jt()).round())},this.getScissorTest=function(){return st},this.setScissorTest=function(b){we.setScissorTest(st=b)},this.setOpaqueSort=function(b){Be=b},this.setTransparentSort=function(b){Ze=b},this.getClearColor=function(b){return b.copy(L.getClearColor())},this.setClearColor=function(){L.setClearColor(...arguments)},this.getClearAlpha=function(){return L.getClearAlpha()},this.setClearAlpha=function(){L.setClearAlpha(...arguments)},this.clear=function(b=!0,N=!0,W=!0){let z=0;if(b){let H=!1;if(de!==null){let Se=de.texture.format;H=p.has(Se)}if(H){let Se=de.texture.type,Ce=f.has(Se),ve=L.getClearColor(),Te=L.getClearAlpha(),Pe=ve.r,He=ve.g,Ke=ve.b;Ce?(M[0]=Pe,M[1]=He,M[2]=Ke,M[3]=Te,F.clearBufferuiv(F.COLOR,0,M)):(I[0]=Pe,I[1]=He,I[2]=Ke,I[3]=Te,F.clearBufferiv(F.COLOR,0,I))}else z|=F.COLOR_BUFFER_BIT}N&&(z|=F.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),W&&(z|=F.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),z!==0&&F.clear(z)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(b){b.setRenderer(this),Z=b},this.dispose=function(){t.removeEventListener("webglcontextlost",Fe,!1),t.removeEventListener("webglcontextrestored",$e,!1),t.removeEventListener("webglcontextcreationerror",Ee,!1),L.dispose(),pe.dispose(),Q.dispose(),Ge.dispose(),Ne.dispose(),A.dispose(),fe.dispose(),V.dispose(),xe.dispose(),Ue.dispose(),le.dispose(),he.dispose(),he.removeEventListener("sessionstart",ji),he.removeEventListener("sessionend",Qt),Sn.stop()};function Fe(b){b.preventDefault(),Fh("WebGLRenderer: Context Lost."),B=!0}function $e(){Fh("WebGLRenderer: Context Restored."),B=!1;let b=Tt.autoReset,N=be.enabled,W=be.autoUpdate,z=be.needsUpdate,H=be.type;Ye(),Tt.autoReset=b,be.enabled=N,be.autoUpdate=W,be.needsUpdate=z,be.type=H}function Ee(b){Xe("WebGLRenderer: A WebGL context could not be created. Reason: ",b.statusMessage)}function nt(b){let N=b.target;N.removeEventListener("dispose",nt),Pt(N)}function Pt(b){hn(b),Ne.remove(b)}function hn(b){let N=Ne.get(b).programs;N!==void 0&&(N.forEach(function(W){le.releaseProgram(W)}),b.isShaderMaterial&&le.releaseShaderCache(b))}this.renderBufferDirect=function(b,N,W,z,H,Se){N===null&&(N=Et);let Ce=H.isMesh&&H.matrixWorld.determinantAffine()<0,ve=Ii(b,N,W,z,H);we.setMaterial(z,Ce);let Te=W.index,Pe=1;if(z.wireframe===!0){if(Te=V.getWireframeAttribute(W),Te===void 0)return;Pe=2}let He=W.drawRange,Ke=W.attributes.position,Ie=He.start*Pe,je=(He.start+He.count)*Pe;Se!==null&&(Ie=Math.max(Ie,Se.start*Pe),je=Math.min(je,(Se.start+Se.count)*Pe)),Te!==null?(Ie=Math.max(Ie,0),je=Math.min(je,Te.count)):Ke!=null&&(Ie=Math.max(Ie,0),je=Math.min(je,Ke.count));let bt=je-Ie;if(bt<0||bt===1/0)return;xe.setup(H,z,ve,W,Te);let ft,lt=G;if(Te!==null&&(ft=y.get(Te),lt=ye,lt.setIndex(ft)),H.isMesh)z.wireframe===!0?(we.setLineWidth(z.wireframeLinewidth*jt()),lt.setMode(F.LINES)):lt.setMode(F.TRIANGLES);else if(H.isLine){let Lt=z.linewidth;Lt===void 0&&(Lt=1),we.setLineWidth(Lt*jt()),H.isLineSegments?lt.setMode(F.LINES):H.isLineLoop?lt.setMode(F.LINE_LOOP):lt.setMode(F.LINE_STRIP)}else H.isPoints?lt.setMode(F.POINTS):H.isSprite&&lt.setMode(F.TRIANGLES);if(H.isBatchedMesh)if(mt.get("WEBGL_multi_draw"))lt.renderMultiDraw(H._multiDrawStarts,H._multiDrawCounts,H._multiDrawCount);else{let Lt=H._multiDrawStarts,Le=H._multiDrawCounts,kt=H._multiDrawCount,ke=Te?y.get(Te).bytesPerElement:1,di=Ne.get(z).currentProgram.getUniforms();for(let Nt=0;Nt<kt;Nt++)di.setValue(F,"_gl_DrawID",Nt),lt.render(Lt[Nt]/ke,Le[Nt])}else if(H.isInstancedMesh)lt.renderInstances(Ie,bt,H.count);else if(W.isInstancedBufferGeometry){let Lt=W._maxInstanceCount!==void 0?W._maxInstanceCount:1/0,Le=Math.min(W.instanceCount,Lt);lt.renderInstances(Ie,bt,Le)}else lt.render(Ie,bt)};function Ki(b,N,W,z){Z!==null&&b.isNodeMaterial&&Z.setObject(z,b),At===!0&&ne.setState(b,W,!1),b.transparent===!0&&b.side===Fn&&b.forceSinglePass===!1?(b.side=_n,b.needsUpdate=!0,kn(b,N,z),b.side=Zi,b.needsUpdate=!0,kn(b,N,z),b.side=Fn):kn(b,N,z)}this.compile=function(b,N,W=null){W===null&&(W=b),Z!==null&&Z.renderStart(b,N,W),R=Q.get(W),R.init(N),w.push(R),W.traverseVisible(function(H){H.isLight&&H.layers.test(N.layers)&&(R.pushLight(H),H.castShadow&&R.pushShadow(H))}),b!==W&&b.traverseVisible(function(H){H.isLight&&H.layers.test(N.layers)&&(R.pushLight(H),H.castShadow&&R.pushShadow(H))}),R.setupLights(),Z!==null&&Z.updateLights(R.state.lightsArray),Wt=this.localClippingEnabled,At=ne.init(this.clippingPlanes,Wt),At===!0&&ne.setGlobalState(this.clippingPlanes,N),Z!==null&&be.render(R.state.shadowsArray,W,N);let z=new Set;return b.traverse(function(H){if(!(H.isMesh||H.isPoints||H.isLine||H.isSprite))return;let Se=H.material;if(Se)if(Array.isArray(Se))for(let Ce=0;Ce<Se.length;Ce++){let ve=Se[Ce];Ki(ve,W,N,H),z.add(ve)}else Ki(Se,W,N,H),z.add(Se)}),R=w.pop(),Z!==null&&Z.renderEnd(),z},this.compileAsync=function(b,N,W=null){let z=this.compile(b,N,W);return new Promise(H=>{function Se(){if(z.forEach(function(Ce){let Te=Ne.get(Ce).currentProgram;(Te===void 0||Te.isReady())&&z.delete(Ce)}),z.size===0){H(b);return}setTimeout(Se,10)}mt.get("KHR_parallel_shader_compile")!==null?Se():setTimeout(Se,10)})};let Ci=null;function gs(b){Ci&&Ci(b)}function ji(){Sn.stop()}function Qt(){Sn.start()}let Sn=new Xp;Sn.setAnimationLoop(gs),typeof self<"u"&&Sn.setContext(self),this.setAnimationLoop=function(b){Ci=b,he.setAnimationLoop(b),b===null?Sn.stop():Sn.start()},he.addEventListener("sessionstart",ji),he.addEventListener("sessionend",Qt),this.render=function(b,N){if(N!==void 0&&N.isCamera!==!0){Xe("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(B===!0)return;Z!==null&&Z.renderStart(b,N);let W=he.enabled===!0&&he.isPresenting===!0,z=X!==null&&(de===null||W)&&X.begin(O,de);if(b.matrixWorldAutoUpdate===!0&&b.updateMatrixWorld(),N.parent===null&&N.matrixWorldAutoUpdate===!0&&N.updateMatrixWorld(),he.enabled===!0&&he.isPresenting===!0&&(X===null||X.isCompositing()===!1)&&(he.cameraAutoUpdate===!0&&he.updateCamera(N),N=he.getCamera()),b.isScene===!0&&b.onBeforeRender(O,b,N,de),R=Q.get(b,w.length),R.init(N),R.state.textureUnits=Ge.getTextureUnits(),w.push(R),xt.multiplyMatrices(N.projectionMatrix,N.matrixWorldInverse),N.isArrayCamera?vt.setFromArrayCamera(N):Je.setFromProjectionMatrix(xt,Un,N.reversedDepth),Wt=this.localClippingEnabled,At=ne.init(this.clippingPlanes,Wt),P=pe.get(b,x.length),P.init(),x.push(P),this.info.render.frame++,he.enabled===!0&&he.isPresenting===!0){let Ce=O.xr.getDepthSensingMesh();Ce!==null&&un(Ce,N,-1/0,O.sortObjects)}un(b,N,0,O.sortObjects),P.finish(),Z!==null&&Z.updateLights(R.state.lightsArray),O.sortObjects===!0&&P.sort(Be,Ze),cn=he.enabled===!1||he.isPresenting===!1||he.hasDepthSensing()===!1,cn&&L.addToRenderList(P,b),this.info.autoReset===!0&&this.info.reset(),At===!0&&ne.beginShadows();let H=R.state.shadowsArray;if(be.render(H,b,N),At===!0&&ne.endShadows(),(z&&X.hasRenderPass())===!1){let Ce=P.opaque,ve=P.transmissive;if(R.setupLights(),N.isArrayCamera){let Te=N.cameras;if(ve.length>0)for(let Pe=0,He=Te.length;Pe<He;Pe++){let Ke=Te[Pe];_s(Ce,ve,b,Ke)}cn&&L.render(b);for(let Pe=0,He=Te.length;Pe<He;Pe++){let Ke=Te[Pe];Bn(P,b,Ke,Ke.viewport)}}else ve.length>0&&_s(Ce,ve,b,N),cn&&L.render(b),Bn(P,b,N)}de!==null&&$===0&&(Ge.updateMultisampleRenderTarget(de),Ge.updateRenderTargetMipmap(de)),z&&X.end(O),b.isScene===!0&&b.onAfterRender(O,b,N),xe.resetDefaultState(),J=-1,ce=null,w.pop(),w.length>0?(R=w[w.length-1],Ge.setTextureUnits(R.state.textureUnits),At===!0&&ne.setGlobalState(O.clippingPlanes,R.state.camera)):R=null,x.pop(),x.length>0?P=x[x.length-1]:P=null,Z!==null&&Z.renderEnd()};function un(b,N,W,z){if(b.visible===!1)return;if(b.layers.test(N.layers)){if(b.isGroup)W=b.renderOrder;else if(b.isLOD)b.autoUpdate===!0&&b.update(N);else if(b.isLight)R.pushLight(b),b.castShadow&&R.pushShadow(b);else if(b.isSprite){let Ce=N.isArrayCamera?vt:Je;if(!b.frustumCulled||b.intersectsFrustum(Ce)){z&&It.setFromMatrixPosition(b.matrixWorld).applyMatrix4(xt);let ve=fe.update(b),Te=b.material;Te.visible&&P.push(b,ve,Te,W,It.z,null,N)}}else if(b.isMesh||b.isLine||b.isPoints){let Ce=N.isArrayCamera?vt:Je;if(!b.frustumCulled||b.intersectsFrustum(Ce)){let ve=fe.update(b),Te=b.material;if(z&&(b.boundingSphere!==void 0?(b.boundingSphere===null&&b.computeBoundingSphere(),It.copy(b.boundingSphere.center)):(ve.boundingSphere===null&&ve.computeBoundingSphere(),It.copy(ve.boundingSphere.center)),It.applyMatrix4(b.matrixWorld).applyMatrix4(xt)),Array.isArray(Te)){let Pe=ve.groups;for(let He=0,Ke=Pe.length;He<Ke;He++){let Ie=Pe[He],je=Te[Ie.materialIndex];je&&je.visible&&P.push(b,ve,je,W,It.z,Ie,N)}}else Te.visible&&P.push(b,ve,Te,W,It.z,null,N)}}}let Se=b.children;for(let Ce=0,ve=Se.length;Ce<ve;Ce++)un(Se[Ce],N,W,z)}function Bn(b,N,W,z){let{opaque:H,transmissive:Se,transparent:Ce}=b;R.setupLightsView(W),At===!0&&ne.setGlobalState(O.clippingPlanes,W),z&&we.viewport(ae.copy(z)),H.length>0&&Pi(H,N,W),Se.length>0&&Pi(Se,N,W),Ce.length>0&&Pi(Ce,N,W),we.buffers.depth.setTest(!0),we.buffers.depth.setMask(!0),we.buffers.color.setMask(!0),we.setPolygonOffset(!1)}function _s(b,N,W,z){if((W.isScene===!0?W.overrideMaterial:null)!==null)return;if(R.state.transmissionRenderTarget[z.id]===void 0){let Ie=mt.has("EXT_color_buffer_half_float")||mt.has("EXT_color_buffer_float");R.state.transmissionRenderTarget[z.id]=new In(1,1,{generateMipmaps:!0,type:Ie?Jn:vn,minFilter:Ei,samples:Math.max(4,gt.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:at.workingColorSpace})}let Se=R.state.transmissionRenderTarget[z.id],Ce=z.viewport||ae;Se.setSize(Ce.z*O.transmissionResolutionScale,Ce.w*O.transmissionResolutionScale);let ve=O.getRenderTarget(),Te=O.getActiveCubeFace(),Pe=O.getActiveMipmapLevel();O.setRenderTarget(Se),O.getClearColor(ee),j=O.getClearAlpha(),j<1&&O.setClearColor(16777215,.5),O.clear(),cn&&L.render(W);let He=O.toneMapping;O.toneMapping=ci;let Ke=z.viewport;if(z.viewport!==void 0&&(z.viewport=void 0),R.setupLightsView(z),At===!0&&ne.setGlobalState(O.clippingPlanes,z),Pi(b,W,z),Ge.updateMultisampleRenderTarget(Se),Ge.updateRenderTargetMipmap(Se),mt.has("WEBGL_multisampled_render_to_texture")===!1){let Ie=!1;for(let je=0,bt=N.length;je<bt;je++){let ft=N[je],{object:lt,geometry:Lt,material:Le,group:kt}=ft;if(Le.side===Fn&&lt.layers.test(z.layers)){let ke=Le.side;Le.side=_n,Le.needsUpdate=!0,Dn(lt,W,z,Lt,Le,kt),Le.side=ke,Le.needsUpdate=!0,Ie=!0}}Ie===!0&&(Ge.updateMultisampleRenderTarget(Se),Ge.updateRenderTargetMipmap(Se))}O.setRenderTarget(ve,Te,Pe),O.setClearColor(ee,j),Ke!==void 0&&(z.viewport=Ke),O.toneMapping=He}function Pi(b,N,W){let z=N.isScene===!0?N.overrideMaterial:null;for(let H=0,Se=b.length;H<Se;H++){let Ce=b[H],{object:ve,geometry:Te,group:Pe}=Ce,He=Ce.material;He.allowOverride===!0&&z!==null&&(He=z),ve.layers.test(W.layers)&&Dn(ve,N,W,Te,He,Pe)}}function Dn(b,N,W,z,H,Se){Z!==null&&H.isNodeMaterial&&Z.setObject(b,H),b.onBeforeRender(O,N,W,z,H,Se),b.modelViewMatrix.multiplyMatrices(W.matrixWorldInverse,b.matrixWorld),b.normalMatrix.getNormalMatrix(b.modelViewMatrix),H.onBeforeRender(O,N,W,z,b,Se),H.transparent===!0&&H.side===Fn&&H.forceSinglePass===!1?(H.side=_n,H.needsUpdate=!0,O.renderBufferDirect(W,N,z,H,b,Se),H.side=Zi,H.needsUpdate=!0,O.renderBufferDirect(W,N,z,H,b,Se),H.side=Fn):O.renderBufferDirect(W,N,z,H,b,Se),b.onAfterRender(O,N,W,z,H,Se)}function Qi(b){let N=0;for(let W of b)W.texture!==null&&N++;return N}function kn(b,N,W){N.isScene!==!0&&(N=Et);let z=Ne.get(b),H=R.state.lights,Se=R.state.shadowsArray,Ce=H.state.version,ve=le.getParameters(b,H.state,Se,N,W,R.state.lightProbeGridArray),Te=le.getProgramCacheKey(ve),Pe=z.programs;z.environment=b.isMeshStandardMaterial||b.isMeshLambertMaterial||b.isMeshPhongMaterial?N.environment:null,z.fog=N.fog;let He=b.isMeshStandardMaterial||b.isMeshLambertMaterial&&!b.envMap||b.isMeshPhongMaterial&&!b.envMap;z.envMap=A.get(b.envMap||z.environment,He),z.envMapRotation=z.environment!==null&&b.envMap===null?N.environmentRotation:b.envMapRotation,Pe===void 0&&(b.addEventListener("dispose",nt),Pe=new Map,z.programs=Pe,z.programVariants=new Map);let Ke=Pe.get(Te);if(Ke!==void 0){if(z.currentProgram===Ke&&z.lightsStateVersion===Ce)return Rt(b,ve),Ke}else ve.uniforms=le.getUniforms(b),Z!==null&&b.isNodeMaterial&&Z.build(b,W,ve),b.onBeforeCompile(ve,O),Ke=le.acquireProgram(ve,Te),Pe.set(Te,Ke),z.uniforms=ve.uniforms;let Ie=z.uniforms;return(!b.isShaderMaterial&&!b.isRawShaderMaterial||b.clipping===!0)&&(Ie.clippingPlanes=ne.uniform),Rt(b,ve),z.needsLights=cr(b),z.lightsStateVersion=Ce,z.needsLights&&(Ie.ambientLightColor.value=H.state.ambient,Ie.lightProbe.value=H.state.probe,Ie.sunLights.value=H.state.sun,Ie.sunLightShadows.value=H.state.sunShadow,Ie.directionalLights.value=H.state.directional,Ie.directionalLightShadows.value=H.state.directionalShadow,Ie.spotLights.value=H.state.spot,Ie.spotLightShadows.value=H.state.spotShadow,Ie.rectAreaLights.value=H.state.rectArea,Ie.ltc_1.value=H.state.rectAreaLTC1,Ie.ltc_2.value=H.state.rectAreaLTC2,Ie.pointLights.value=H.state.point,Ie.pointLightShadows.value=H.state.pointShadow,Ie.hemisphereLights.value=H.state.hemi,Ie.sunShadowMatrix.value=H.state.sunShadowMatrix,Ie.sunShadowCascade.value=H.state.sunShadowCascade,Ie.directionalShadowMatrix.value=H.state.directionalShadowMatrix,Ie.spotLightMatrix.value=H.state.spotLightMatrix,Ie.spotLightMap.value=H.state.spotLightMap,Ie.pointShadowMatrix.value=H.state.pointShadowMatrix),z.numLightProbeGrids=Qi(R.state.lightProbeGridArray),z.currentProgram=Ke,z.uniformsList=null,Ke}function Qn(b,N,W,z,H){let Se=Ne.get(b),Ce=Se.currentProgram.id+","+z+","+H,ve=Se.programVariants.get(Ce);return ve===void 0?(ve=kn(b,N,W),Se.programVariants.set(Ce,ve)):(Se.currentProgram=ve,Se.uniformsList=null,Se.outputColorSpace=z,Se.toneMapping=H),ve}function ar(b){if(b.uniformsList===null){let N=b.currentProgram.getUniforms();b.uniformsList=sr.seqWithValue(N.seq,b.uniforms)}return b.uniformsList}function Rt(b,N){let W=Ne.get(b);W.outputColorSpace=N.outputColorSpace,W.batching=N.batching,W.batchingColor=N.batchingColor,W.instancing=N.instancing,W.instancingColor=N.instancingColor,W.instancingMorph=N.instancingMorph,W.skinning=N.skinning,W.morphTargets=N.morphTargets,W.morphNormals=N.morphNormals,W.morphColors=N.morphColors,W.morphTargetsCount=N.morphTargetsCount,W.numClippingPlanes=N.numClippingPlanes,W.numIntersection=N.numClipIntersection,W.vertexAlphas=N.vertexAlphas,W.vertexTangents=N.vertexTangents,W.toneMapping=N.toneMapping}function Ii(b,N,W,z,H){N.isScene!==!0&&(N=Et),Ge.resetTextureUnits();let Se=N.fog,Ce=z.isMeshStandardMaterial||z.isMeshLambertMaterial||z.isMeshPhongMaterial?N.environment:null,ve=de===null?O.outputColorSpace:de.isXRRenderTarget===!0?de.texture.colorSpace:at.workingColorSpace,Te=z.isMeshStandardMaterial||z.isMeshLambertMaterial&&!z.envMap||z.isMeshPhongMaterial&&!z.envMap,Pe=A.get(z.envMap||Ce,Te),He=z.vertexColors===!0&&!!W.attributes.color&&W.attributes.color.itemSize===4,Ke=!!W.attributes.tangent&&(!!z.normalMap||z.anisotropy>0),Ie=!!W.morphAttributes.position,je=!!W.morphAttributes.normal,bt=!!W.morphAttributes.color,ft=ci;z.toneMapped&&(de===null||de.isXRRenderTarget===!0)&&(ft=O.toneMapping);let lt=W.morphAttributes.position||W.morphAttributes.normal||W.morphAttributes.color,Lt=lt!==void 0?lt.length:0,Le=Ne.get(z),kt=R.state.lights;if(At===!0&&(Wt===!0||b!==ce)){let pt=b===ce&&z.id===J;ne.setState(z,b,pt)}let ke=!1,di=!1;z.version===Le.__version?Le.needsLights&&Le.lightsStateVersion!==kt.state.version||H.isBatchedMesh&&Le.batching===!1||!H.isBatchedMesh&&Le.batching===!0||H.isBatchedMesh&&Le.batchingColor===!0&&H._colorsTexture===null||H.isBatchedMesh&&Le.batchingColor===!1&&H._colorsTexture!==null||H.isInstancedMesh&&Le.instancing===!1||!H.isInstancedMesh&&Le.instancing===!0||H.isSkinnedMesh&&Le.skinning===!1||!H.isSkinnedMesh&&Le.skinning===!0||H.isInstancedMesh&&Le.instancingColor===!0&&H.instanceColor===null||H.isInstancedMesh&&Le.instancingColor===!1&&H.instanceColor!==null||H.isInstancedMesh&&Le.instancingMorph===!0&&H.morphTexture===null||H.isInstancedMesh&&Le.instancingMorph===!1&&H.morphTexture!==null||Le.envMap!==Pe||z.fog===!0&&Le.fog!==Se||Le.numClippingPlanes!==void 0&&(Le.numClippingPlanes!==ne.numPlanes||Le.numIntersection!==ne.numIntersection)||Le.vertexAlphas!==He||Le.vertexTangents!==Ke||Le.morphTargets!==Ie||Le.morphNormals!==je||Le.morphColors!==bt||Le.morphTargetsCount!==Lt||Le.numLightProbeGrids!==Qi(R.state.lightProbeGridArray)?ke=!0:(Le.outputColorSpace!==ve||Le.toneMapping!==ft)&&(di=!0):(ke=!0,Le.__version=z.version);let Nt=Le.currentProgram;(ke===!0||di===!0)&&(Nt=di===!0?Qn(z,N,H,ve,ft):kn(z,N,H),Z&&z.isNodeMaterial&&Z.onUpdateProgram(z,Nt,Le));let Ct=!1,Xt=!1,Ut=!1,ot=Nt.getUniforms(),yt=Le.uniforms;if(we.useProgram(Nt.program)&&(Ct=!0,Xt=!0,Ut=!0),z.id!==J&&(J=z.id,Xt=!0),Ct||ce!==b){we.buffers.depth.getReversed()&&b.reversedDepth!==!0&&(b._reversedDepth=!0,b.updateProjectionMatrix()),ot.setValue(F,"projectionMatrix",b.projectionMatrix),ot.setValue(F,"viewMatrix",b.matrixWorldInverse);let Ot=ot.map.cameraPosition;Ot!==void 0&&Ot.setValue(F,Bt.setFromMatrixPosition(b.matrixWorld)),gt.logarithmicDepthBuffer&&ot.setValue(F,"logDepthBufFC",2/(Math.log(b.far+1)/Math.LN2)),(z.isMeshPhongMaterial||z.isMeshToonMaterial||z.isMeshLambertMaterial||z.isMeshBasicMaterial||z.isMeshStandardMaterial||z.isShaderMaterial)&&ot.setValue(F,"isOrthographic",b.isOrthographicCamera===!0),ce!==b&&(ce=b,Xt=!0,Ut=!0)}if(Le.needsLights&&(kt.state.sunShadowMap.length>0&&ot.setValue(F,"sunShadowMap",kt.state.sunShadowMap,Ge),kt.state.directionalShadowMap.length>0&&ot.setValue(F,"directionalShadowMap",kt.state.directionalShadowMap,Ge),kt.state.spotShadowMap.length>0&&ot.setValue(F,"spotShadowMap",kt.state.spotShadowMap,Ge),kt.state.pointShadowMap.length>0&&ot.setValue(F,"pointShadowMap",kt.state.pointShadowMap,Ge)),H.isSkinnedMesh){ot.setOptional(F,H,"bindMatrix"),ot.setOptional(F,H,"bindMatrixInverse");let pt=H.skeleton;pt&&(pt.boneTexture===null&&pt.computeBoneTexture(),ot.setValue(F,"boneTexture",pt.boneTexture,Ge))}H.isBatchedMesh&&(ot.setOptional(F,H,"batchingTexture"),ot.setValue(F,"batchingTexture",H._matricesTexture,Ge),ot.setOptional(F,H,"batchingIdTexture"),ot.setValue(F,"batchingIdTexture",H._indirectTexture,Ge),ot.setOptional(F,H,"batchingColorTexture"),H._colorsTexture!==null&&ot.setValue(F,"batchingColorTexture",H._colorsTexture,Ge));let dn=W.morphAttributes;if((dn.position!==void 0||dn.normal!==void 0||dn.color!==void 0)&&ie.update(H,W,Nt),(Xt||Le.receiveShadow!==H.receiveShadow)&&(Le.receiveShadow=H.receiveShadow,ot.setValue(F,"receiveShadow",H.receiveShadow)),(z.isMeshStandardMaterial||z.isMeshLambertMaterial||z.isMeshPhongMaterial)&&z.envMap===null&&N.environment!==null&&(yt.envMapIntensity.value=N.environmentIntensity),yt.dfgLUT!==void 0&&(yt.dfgLUT.value=Pb()),Xt){if(ot.setValue(F,"toneMappingExposure",O.toneMappingExposure),Le.needsLights&&lr(yt,Ut),Se&&z.fog===!0&&ge.refreshFogUniforms(yt,Se),ge.refreshMaterialUniforms(yt,z,me,Me,R.state.transmissionRenderTarget[b.id]),Le.needsLights&&Le.numLightProbeGrids>0){let pt=E,Ot=0;for(let Mn of R.state.lightProbeGridArray)Mn.texture!==null&&(pt.textures[Ot]=Mn.texture,pt.min[Ot]=Mn.boundingBox.min,pt.max[Ot]=Mn.boundingBox.max,pt.resolution[Ot]=Mn.resolution,Ot++);for(let Mn in pt)pt[Mn].length=Ot;yt.probesSH.value=pt.textures,yt.probesMin.value=pt.min,yt.probesMax.value=pt.max,yt.probesResolution.value=pt.resolution}sr.upload(F,ar(Le),yt,Ge)}if(z.isShaderMaterial&&z.uniformsNeedUpdate===!0&&(sr.upload(F,ar(Le),yt,Ge),z.uniformsNeedUpdate=!1),z.isSpriteMaterial&&ot.setValue(F,"center",H.center),ot.setValue(F,"modelViewMatrix",H.modelViewMatrix),ot.setValue(F,"normalMatrix",H.normalMatrix),ot.setValue(F,"modelMatrix",H.matrixWorld),z.uniformsGroups!==void 0){let pt=z.uniformsGroups;for(let Ot=0,Mn=pt.length;Ot<Mn;Ot++){let hr=pt[Ot];Ue.update(hr,Nt),Ue.bind(hr,Nt)}}return Nt}function lr(b,N){b.ambientLightColor.needsUpdate=N,b.lightProbe.needsUpdate=N,b.sunLights.needsUpdate=N,b.sunLightShadows.needsUpdate=N,b.directionalLights.needsUpdate=N,b.directionalLightShadows.needsUpdate=N,b.pointLights.needsUpdate=N,b.pointLightShadows.needsUpdate=N,b.spotLights.needsUpdate=N,b.spotLightShadows.needsUpdate=N,b.rectAreaLights.needsUpdate=N,b.hemisphereLights.needsUpdate=N}function cr(b){return b.isMeshLambertMaterial||b.isMeshToonMaterial||b.isMeshPhongMaterial||b.isMeshStandardMaterial||b.isShadowMaterial||b.isShaderMaterial&&b.lights===!0}this.getActiveCubeFace=function(){return te},this.getActiveMipmapLevel=function(){return $},this.getRenderTarget=function(){return de},this.setRenderTargetTextures=function(b,N,W){let z=Ne.get(b);z.__autoAllocateDepthBuffer=b.resolveDepthBuffer===!1,z.__autoAllocateDepthBuffer===!1&&(z.__useRenderToTexture=!1),Ne.get(b.texture).__webglTexture=N,Ne.get(b.depthTexture).__webglTexture=z.__autoAllocateDepthBuffer?void 0:W,z.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(b,N){let W=Ne.get(b);W.__webglFramebuffer=N,W.__useDefaultFramebuffer=N===void 0},this.setRenderTarget=function(b,N=0,W=0){de=b,te=N,$=W;let z=null,H=!1,Se=!1;if(b){let ve=Ne.get(b);if(ve.__useDefaultFramebuffer!==void 0){we.bindFramebuffer(F.FRAMEBUFFER,ve.__webglFramebuffer),ae.copy(b.viewport),De.copy(b.scissor),Ve=b.scissorTest,we.viewport(ae),we.scissor(De),we.setScissorTest(Ve),J=-1;return}else if(ve.__webglFramebuffer===void 0)Ge.setupRenderTarget(b);else if(ve.__hasExternalTextures)Ge.rebindTextures(b,Ne.get(b.texture).__webglTexture,Ne.get(b.depthTexture).__webglTexture);else if(b.depthBuffer){let He=b.depthTexture;if(ve.__boundDepthTexture!==He){if(He!==null&&Ne.has(He)&&(b.width!==He.image.width||b.height!==He.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");Ge.setupDepthRenderbuffer(b)}}let Te=b.texture;(Te.isData3DTexture||Te.isDataArrayTexture||Te.isCompressedArrayTexture)&&(Se=!0);let Pe=Ne.get(b).__webglFramebuffer;b.isWebGLCubeRenderTarget?(Array.isArray(Pe[N])?z=Pe[N][W]:z=Pe[N],H=!0):b.samples>0&&Ge.useMultisampledRTT(b)===!1?z=Ne.get(b).__webglMultisampledFramebuffer:Array.isArray(Pe)?z=Pe[W]:z=Pe,ae.copy(b.viewport),De.copy(b.scissor),Ve=b.scissorTest}else ae.copy(Oe).multiplyScalar(me).floor(),De.copy(et).multiplyScalar(me).floor(),Ve=st;if(W!==0&&(z=K),we.bindFramebuffer(F.FRAMEBUFFER,z)&&we.drawBuffers(b,z),we.viewport(ae),we.scissor(De),we.setScissorTest(Ve),H){let ve=Ne.get(b.texture);F.framebufferTexture2D(F.FRAMEBUFFER,F.COLOR_ATTACHMENT0,F.TEXTURE_CUBE_MAP_POSITIVE_X+N,ve.__webglTexture,W)}else if(Se){let ve=N;for(let Te=0;Te<b.textures.length;Te++){let Pe=Ne.get(b.textures[Te]);F.framebufferTextureLayer(F.FRAMEBUFFER,F.COLOR_ATTACHMENT0+Te,Pe.__webglTexture,W,ve)}}else if(b!==null&&W!==0){let ve=Ne.get(b.texture);F.framebufferTexture2D(F.FRAMEBUFFER,F.COLOR_ATTACHMENT0,F.TEXTURE_2D,ve.__webglTexture,W)}J=-1};function ei(b){let N=Ne.get(b);return(N.__readFormat!==b.format||N.__readType!==b.type)&&(N.__readFormat=b.format,N.__readType=b.type,N.__formatReadable=gt.textureFormatReadable(b.format),N.__typeReadable=gt.textureTypeReadable(b.type)),N}this.readRenderTargetPixels=function(b,N,W,z,H,Se,Ce,ve=0){if(!(b&&b.isWebGLRenderTarget)){Xe("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Te=Ne.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&Ce!==void 0&&(Te=Te[Ce],Array.isArray(Te)&&(Te=Te[0])),Te){we.bindFramebuffer(F.FRAMEBUFFER,Te);try{let Pe=b.textures[ve],He=Pe.format,Ke=Pe.type;b.textures.length>1&&F.readBuffer(F.COLOR_ATTACHMENT0+ve);let Ie=ei(Pe);if(Ie.__formatReadable===!1){Xe("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(Ie.__typeReadable===!1){Xe("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}N>=0&&N<=b.width-z&&W>=0&&W<=b.height-H&&F.readPixels(N,W,z,H,_e.convert(He),_e.convert(Ke),Se)}finally{let Pe=de!==null?Ne.get(de).__webglFramebuffer:null;we.bindFramebuffer(F.FRAMEBUFFER,Pe)}}},this.readRenderTargetPixelsAsync=async function(b,N,W,z,H,Se,Ce,ve=0){if(!(b&&b.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Te=Ne.get(b).__webglFramebuffer;if(b.isWebGLCubeRenderTarget&&Ce!==void 0&&(Te=Te[Ce],Array.isArray(Te)&&(Te=Te[0])),Te)if(N>=0&&N<=b.width-z&&W>=0&&W<=b.height-H){we.bindFramebuffer(F.FRAMEBUFFER,Te);let Pe=b.textures[ve],He=Pe.format,Ke=Pe.type;b.textures.length>1&&F.readBuffer(F.COLOR_ATTACHMENT0+ve);let Ie=ei(Pe);if(Ie.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(Ie.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let je=F.createBuffer();F.bindBuffer(F.PIXEL_PACK_BUFFER,je),F.bufferData(F.PIXEL_PACK_BUFFER,Se.byteLength,F.STREAM_READ),F.readPixels(N,W,z,H,_e.convert(He),_e.convert(Ke),0),F.bindBuffer(F.PIXEL_PACK_BUFFER,null);let bt=de!==null?Ne.get(de).__webglFramebuffer:null;we.bindFramebuffer(F.FRAMEBUFFER,bt);let ft=F.fenceSync(F.SYNC_GPU_COMMANDS_COMPLETE,0);return F.flush(),await gp(F,ft,4),F.bindBuffer(F.PIXEL_PACK_BUFFER,je),F.getBufferSubData(F.PIXEL_PACK_BUFFER,0,Se),F.bindBuffer(F.PIXEL_PACK_BUFFER,null),F.deleteBuffer(je),F.deleteSync(ft),Se}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(b,N=null,W=0){let z=Math.pow(2,-W),H=Math.floor(b.image.width*z),Se=Math.floor(b.image.height*z),Ce=N!==null?N.x:0,ve=N!==null?N.y:0;Ge.setTexture2D(b,0),F.copyTexSubImage2D(F.TEXTURE_2D,W,0,0,Ce,ve,H,Se),we.unbindTexture()},this.copyTextureToTexture=function(b,N,W=null,z=null,H=0,Se=0){let Ce,ve,Te,Pe,He,Ke,Ie,je,bt,ft=b.isCompressedTexture?b.mipmaps[Se]:b.image;if(W!==null)Ce=W.max.x-W.min.x,ve=W.max.y-W.min.y,Te=W.isBox3?W.max.z-W.min.z:1,Pe=W.min.x,He=W.min.y,Ke=W.isBox3?W.min.z:0;else{let ot=Math.pow(2,-H);Ce=Math.floor(ft.width*ot),ve=Math.floor(ft.height*ot),b.isDataArrayTexture?Te=ft.depth:b.isData3DTexture?Te=Math.floor(ft.depth*ot):Te=1,Pe=0,He=0,Ke=0}z!==null?(Ie=z.x,je=z.y,bt=z.z):(Ie=0,je=0,bt=0);let lt=_e.convert(N.format),Lt=_e.convert(N.type),Le;N.isData3DTexture?(Ge.setTexture3D(N,0),Le=F.TEXTURE_3D):N.isDataArrayTexture||N.isCompressedArrayTexture?(Ge.setTexture2DArray(N,0),Le=F.TEXTURE_2D_ARRAY):(Ge.setTexture2D(N,0),Le=F.TEXTURE_2D),we.activeTexture(F.TEXTURE0),we.pixelStorei(F.UNPACK_FLIP_Y_WEBGL,N.flipY),we.pixelStorei(F.UNPACK_PREMULTIPLY_ALPHA_WEBGL,N.premultiplyAlpha),we.pixelStorei(F.UNPACK_ALIGNMENT,N.unpackAlignment);let kt=we.getParameter(F.UNPACK_ROW_LENGTH),ke=we.getParameter(F.UNPACK_IMAGE_HEIGHT),di=we.getParameter(F.UNPACK_SKIP_PIXELS),Nt=we.getParameter(F.UNPACK_SKIP_ROWS),Ct=we.getParameter(F.UNPACK_SKIP_IMAGES);we.pixelStorei(F.UNPACK_ROW_LENGTH,ft.width),we.pixelStorei(F.UNPACK_IMAGE_HEIGHT,ft.height),we.pixelStorei(F.UNPACK_SKIP_PIXELS,Pe),we.pixelStorei(F.UNPACK_SKIP_ROWS,He),we.pixelStorei(F.UNPACK_SKIP_IMAGES,Ke);let Xt=b.isDataArrayTexture||b.isData3DTexture,Ut=N.isDataArrayTexture||N.isData3DTexture;if(b.isDepthTexture){let ot=Ne.get(b),yt=Ne.get(N),dn=Ne.get(ot.__renderTarget),pt=Ne.get(yt.__renderTarget);we.bindFramebuffer(F.READ_FRAMEBUFFER,dn.__webglFramebuffer),we.bindFramebuffer(F.DRAW_FRAMEBUFFER,pt.__webglFramebuffer);for(let Ot=0;Ot<Te;Ot++)Xt&&(F.framebufferTextureLayer(F.READ_FRAMEBUFFER,F.COLOR_ATTACHMENT0,Ne.get(b).__webglTexture,H,Ke+Ot),F.framebufferTextureLayer(F.DRAW_FRAMEBUFFER,F.COLOR_ATTACHMENT0,Ne.get(N).__webglTexture,Se,bt+Ot)),F.blitFramebuffer(Pe,He,Pe+Ce,He+ve,Ie,je,Ie+Ce,je+ve,F.DEPTH_BUFFER_BIT,F.NEAREST);we.bindFramebuffer(F.READ_FRAMEBUFFER,null),we.bindFramebuffer(F.DRAW_FRAMEBUFFER,null)}else if(H!==0||b.isRenderTargetTexture||Ne.has(b)){let ot=Ne.get(b),yt=Ne.get(N);we.bindFramebuffer(F.READ_FRAMEBUFFER,C),we.bindFramebuffer(F.DRAW_FRAMEBUFFER,q);for(let dn=0;dn<Te;dn++)Xt?F.framebufferTextureLayer(F.READ_FRAMEBUFFER,F.COLOR_ATTACHMENT0,ot.__webglTexture,H,Ke+dn):F.framebufferTexture2D(F.READ_FRAMEBUFFER,F.COLOR_ATTACHMENT0,F.TEXTURE_2D,ot.__webglTexture,H),Ut?F.framebufferTextureLayer(F.DRAW_FRAMEBUFFER,F.COLOR_ATTACHMENT0,yt.__webglTexture,Se,bt+dn):F.framebufferTexture2D(F.DRAW_FRAMEBUFFER,F.COLOR_ATTACHMENT0,F.TEXTURE_2D,yt.__webglTexture,Se),H!==0?F.blitFramebuffer(Pe,He,Pe+Ce,He+ve,Ie,je,Ie+Ce,je+ve,F.COLOR_BUFFER_BIT,F.NEAREST):Ut?F.copyTexSubImage3D(Le,Se,Ie,je,bt+dn,Pe,He,Ce,ve):F.copyTexSubImage2D(Le,Se,Ie,je,Pe,He,Ce,ve);we.bindFramebuffer(F.READ_FRAMEBUFFER,null),we.bindFramebuffer(F.DRAW_FRAMEBUFFER,null)}else Ut?b.isDataTexture||b.isData3DTexture?F.texSubImage3D(Le,Se,Ie,je,bt,Ce,ve,Te,lt,Lt,ft.data):N.isCompressedArrayTexture?F.compressedTexSubImage3D(Le,Se,Ie,je,bt,Ce,ve,Te,lt,ft.data):F.texSubImage3D(Le,Se,Ie,je,bt,Ce,ve,Te,lt,Lt,ft):b.isDataTexture?F.texSubImage2D(F.TEXTURE_2D,Se,Ie,je,Ce,ve,lt,Lt,ft.data):b.isCompressedTexture?F.compressedTexSubImage2D(F.TEXTURE_2D,Se,Ie,je,ft.width,ft.height,lt,ft.data):F.texSubImage2D(F.TEXTURE_2D,Se,Ie,je,Ce,ve,lt,Lt,ft);we.pixelStorei(F.UNPACK_ROW_LENGTH,kt),we.pixelStorei(F.UNPACK_IMAGE_HEIGHT,ke),we.pixelStorei(F.UNPACK_SKIP_PIXELS,di),we.pixelStorei(F.UNPACK_SKIP_ROWS,Nt),we.pixelStorei(F.UNPACK_SKIP_IMAGES,Ct),Se===0&&N.generateMipmaps===!0&&N.mipmapsAutoUpdate===!0&&F.generateMipmap(Le),we.unbindTexture()},this.initRenderTarget=function(b){Ne.get(b).__webglFramebuffer===void 0&&Ge.setupRenderTarget(b)},this.initTexture=function(b){b.isCubeTexture?Ge.setTextureCube(b,0):b.isData3DTexture?Ge.setTexture3D(b,0):b.isDataArrayTexture||b.isCompressedArrayTexture?Ge.setTexture2DArray(b,0):Ge.setTexture2D(b,0),we.unbindTexture()},this.resetState=function(){te=0,$=0,de=null,we.reset(),xe.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Un}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=at._getDrawingBufferColorSpace(e),t.unpackColorSpace=at._getUnpackColorSpace()}};var nm={type:"change"},iu={type:"start"},sm={type:"end"},Fl=new wi,im=new Cn,Ib=Math.cos(70*Vh.DEG2RAD),Ht=new k,bn=2*Math.PI,ut={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},nu=1e-6,Bl=class extends Kr{constructor(e,t=null){super(e,t),this.state=ut.NONE,this.target=new k,this.cursor=new k,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:qi.ROTATE,MIDDLE:qi.DOLLY,RIGHT:qi.PAN},this.touches={ONE:Yi.ROTATE,TWO:Yi.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle="auto",this._domElementKeyEvents=null,this._lastPosition=new k,this._lastQuaternion=new Pn,this._lastTargetPosition=new k,this._quat=new Pn().setFromUnitVectors(e.up,new k(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new js,this._sphericalDelta=new js,this._scale=1,this._panOffset=new k,this._rotateStart=new We,this._rotateEnd=new We,this._rotateDelta=new We,this._panStart=new We,this._panEnd=new We,this._panDelta=new We,this._dollyStart=new We,this._dollyEnd=new We,this._dollyDelta=new We,this._dollyDirection=new k,this._mouse=new We,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=Db.bind(this),this._onPointerDown=Lb.bind(this),this._onPointerUp=Nb.bind(this),this._onContextMenu=Vb.bind(this),this._onMouseWheel=Fb.bind(this),this._onKeyDown=Bb.bind(this),this._onTouchStart=kb.bind(this),this._onTouchMove=zb.bind(this),this._onMouseDown=Ub.bind(this),this._onMouseMove=Ob.bind(this),this._interceptControlDown=Gb.bind(this),this._interceptControlUp=Hb.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e==="grab"?this.domElement.style.cursor="grab":this.domElement.style.cursor="auto"}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.ownerDocument.addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.state=ut.NONE,this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.ownerDocument.removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{capture:!0}),this._controlActive=!1,this._pointers.length=0,this._pointerPositions={},this.domElement.style.touchAction="",this.domElement.style.cursor="auto"}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(nm),this.update(),this.state=ut.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;Ht.copy(t).sub(this.target),Ht.applyQuaternion(this._quat),this._spherical.setFromVector3(Ht),this.autoRotate&&this.state===ut.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let i=this.minAzimuthAngle,s=this.maxAzimuthAngle;isFinite(i)&&isFinite(s)&&(i<-Math.PI?i+=bn:i>Math.PI&&(i-=bn),s<-Math.PI?s+=bn:s>Math.PI&&(s-=bn),i<=s?this._spherical.theta=Math.max(i,Math.min(s,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(i+s)/2?Math.max(i,this._spherical.theta):Math.min(s,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let o=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=o!=this._spherical.radius}if(Ht.setFromSpherical(this._spherical),Ht.applyQuaternion(this._quatInverse),t.copy(this.target).add(Ht),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let o=null;if(this.object.isPerspectiveCamera){let l=Ht.length();o=this._clampDistance(l*this._scale);let h=l-o;this.object.position.addScaledVector(this._dollyDirection,h),this.object.updateMatrixWorld(),r=!!h}else if(this.object.isOrthographicCamera){let l=new k(this._mouse.x,this._mouse.y,0);l.unproject(this.object);let h=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=h!==this.object.zoom;let c=new k(this._mouse.x,this._mouse.y,0);c.unproject(this.object),this.object.position.sub(c).add(l),this.object.updateMatrixWorld(),o=Ht.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;o!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(o).add(this.object.position):(Fl.origin.copy(this.object.position),Fl.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(Fl.direction))<Ib?this.object.lookAt(this.target):(im.setFromNormalAndCoplanarPoint(this.object.up,this.target),Fl.intersectPlane(im,this.target))))}else if(this.object.isOrthographicCamera){let o=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),o!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>nu||8*(1-this._lastQuaternion.dot(this.object.quaternion))>nu||this._lastTargetPosition.distanceToSquared(this.target)>nu?(this.dispatchEvent(nm),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e!==null?bn/60*this.autoRotateSpeed*e:bn/60/60*this.autoRotateSpeed}_getZoomScale(e){let t=Math.abs(e*.01);return Math.pow(.95,this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){Ht.setFromMatrixColumn(t,0),Ht.multiplyScalar(-e),this._panOffset.add(Ht)}_panUp(e,t){this.screenSpacePanning===!0?Ht.setFromMatrixColumn(t,1):(Ht.setFromMatrixColumn(t,0),Ht.crossVectors(this.object.up,Ht)),Ht.multiplyScalar(e),this._panOffset.add(Ht)}_pan(e,t){let i=this.domElement;if(this.object.isPerspectiveCamera){let s=this.object.position;Ht.copy(s).sub(this.target);let r=Ht.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*r/i.clientHeight,this.object.matrix),this._panUp(2*t*r/i.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/i.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/i.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let i=this.domElement.getBoundingClientRect(),s=e-i.left,r=t-i.top,o=i.width,l=i.height;this._mouse.x=s/o*2-1,this._mouse.y=-(r/l)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientY),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(bn*this._rotateDelta.x/t.clientHeight),this._rotateUp(bn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.zoomToCursor&&(this._performCursorZoom=!0,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(bn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-bn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(bn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-bn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0;break}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._rotateStart.set(i,s)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panStart.set(i,s)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),i=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(i*i+s*s);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let i=this._getSecondPointerPosition(e),s=.5*(e.pageX+i.x),r=.5*(e.pageY+i.y);this._rotateEnd.set(s,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(bn*this._rotateDelta.x/t.clientHeight),this._rotateUp(bn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),i=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panEnd.set(i,s)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),i=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(i*i+s*s);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let o=(e.pageX+t.x)*.5,l=(e.pageY+t.y)*.5;this._updateZoomParameters(o,l)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new We,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,i={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:i.deltaY*=16;break;case 2:i.deltaY*=100;break}return e.ctrlKey&&!this._controlActive&&(i.deltaY*=10),i}};function Lb(n){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(n.pointerId),this.domElement.ownerDocument.addEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(n)&&(this._addPointer(n),n.pointerType==="touch"?this._onTouchStart(n):this._onMouseDown(n),this._cursorStyle==="grab"&&(this.domElement.style.cursor="grabbing")))}function Db(n){this.enabled!==!1&&(n.pointerType==="touch"?this._onTouchMove(n):this._onMouseMove(n))}function Nb(n){switch(this._removePointer(n),this._pointers.length){case 0:this.domElement.releasePointerCapture(n.pointerId),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(sm),this.state=ut.NONE,this._cursorStyle==="grab"&&(this.domElement.style.cursor="grab");break;case 1:let e=this._pointers[0],t=this._pointerPositions[e];this._onTouchStart({pointerId:e,pageX:t.x,pageY:t.y});break}}function Ub(n){let e;switch(n.button){case 0:e=this.mouseButtons.LEFT;break;case 1:e=this.mouseButtons.MIDDLE;break;case 2:e=this.mouseButtons.RIGHT;break;default:e=-1}switch(e){case qi.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(n),this.state=ut.DOLLY;break;case qi.ROTATE:if(n.ctrlKey||n.metaKey||n.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(n),this.state=ut.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(n),this.state=ut.ROTATE}break;case qi.PAN:if(n.ctrlKey||n.metaKey||n.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(n),this.state=ut.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(n),this.state=ut.PAN}break;default:this.state=ut.NONE}this.state!==ut.NONE&&this.dispatchEvent(iu)}function Ob(n){switch(this.state){case ut.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(n);break;case ut.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(n);break;case ut.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(n);break}}function Fb(n){this.enabled===!1||this.enableZoom===!1||this.state!==ut.NONE||(n.preventDefault(),this.dispatchEvent(iu),this._handleMouseWheel(this._customWheelEvent(n)),this.dispatchEvent(sm))}function Bb(n){this.enabled!==!1&&this._handleKeyDown(n)}function kb(n){switch(this._trackPointer(n),this._pointers.length){case 1:switch(this.touches.ONE){case Yi.ROTATE:if(this.enableRotate===!1){this.state=ut.NONE;break}this._handleTouchStartRotate(n),this.state=ut.TOUCH_ROTATE;break;case Yi.PAN:if(this.enablePan===!1){this.state=ut.NONE;break}this._handleTouchStartPan(n),this.state=ut.TOUCH_PAN;break;default:this.state=ut.NONE}break;case 2:switch(this.touches.TWO){case Yi.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(n),this.state=ut.TOUCH_DOLLY_PAN;break;case Yi.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(n),this.state=ut.TOUCH_DOLLY_ROTATE;break;default:this.state=ut.NONE}break;default:this.state=ut.NONE}this.state!==ut.NONE&&this.dispatchEvent(iu)}function zb(n){switch(this._trackPointer(n),this.state){case ut.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(n),this.update();break;case ut.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(n),this.update();break;case ut.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(n),this.update();break;case ut.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(n),this.update();break;default:this.state=ut.NONE}}function Vb(n){this.enabled!==!1&&n.preventDefault()}function Gb(n){n.key==="Control"&&(this._controlActive=!0,this.domElement.ownerDocument.addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function Hb(n){n.key==="Control"&&(this._controlActive=!1,this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}var rm=([n,e,t])=>[n,-t,e],su=([n,e,t])=>[n,t,-e],om=n=>Math.round(n*100)/100+0,lm=({version:n,body:e,point:t,normal:i})=>({version:n,body:e,point:rm(t).map(om),normal:rm(i).map(om)}),am={mouse:4,other:10};function cm(){let n=null;return e=>{if(e.type==="pointerdown")return n=e.isPrimary&&e.button===0?e:null,!1;if(n?.pointerId!==e.pointerId)return!1;let t=Math.hypot(e.clientX-n.clientX,e.clientY-n.clientY)>(e.pointerType==="mouse"?am.mouse:am.other);return e.type==="pointermove"&&!t?!1:(n=null,e.type==="pointerup"&&!t)}}var ho={iso:[1,1,1],front:[0,0,1],top:[0,1,1e-4]},kl=(n,e)=>{let t=document.createElement(n);return e&&(t.className=e),t};function Wb(n){let e=new on;return e.setAttribute("position",new rn(n.positions,3)),e.setAttribute("normal",new rn(n.normals,3)),n.indices&&e.setIndex(new rn(n.indices,1)),e}function Xb(n){let e=new on;return n.edges&&e.setAttribute("position",new rn(n.edges,3)),e}var $b=26,qb=.35;function Yb(){let n=kl("canvas");n.width=n.height=64;let e=n.getContext("2d");for(let[r,o,l]of[[22,16,"#fff"],[22,8,"#111"],[3,14,"#fff"],[3,6,"#111"]])e.lineWidth=o,e.strokeStyle=l,e.beginPath(),e.arc(32,32,r,0,2*Math.PI),e.stroke();let t=new kr(n);t.colorSpace=sn;let i=new on;i.setAttribute("position",new rn(new Float32Array(3),3));let s=new Fr(i,new Zs({map:t,size:$b,sizeAttenuation:!1,transparent:!0,depthTest:!1,depthWrite:!1}));return s.renderOrder=1,s}function hm(n,{label:e,onLost:t,onPick:i}){n.tabIndex=0,n.setAttribute("aria-label",e);let s=kl("span");s.style.display="none",n.append(s);let r=new Ys({transparent:!0,opacity:.7}),o=new Map,l=new Dr;l.add(new $r(16777215,9079434,2));let h=new pn(30,1,.1,1e3),c=new Zr(16777215,1.4),d=new Dt;d.position.set(0,0,-1),c.position.set(.25,.5,0),c.target=d,h.add(c,d),l.add(h);let g=null,a=null,m=null,_=0,S=!1,p=!1,f=null,M=null,I=new k,E=kl("canvas");E.width=E.height=1;let P=E.getContext("2d",{willReadFrequently:!0}),R=(j,ue)=>(s.style.color=`var(${j}, ${ue})`,P?(P.clearRect(0,0,1,1),P.fillStyle=ue,P.fillStyle=getComputedStyle(s).color,P.fillRect(0,0,1,1),[...P.getImageData(0,0,1,1).data.slice(0,3)]):[128,128,128]),x=()=>{let[j,ue,Me]=R("--foreground","#202020");r.color.setRGB(j/255,ue/255,Me/255,sn),w()},w=()=>{_||S||!g||(_=requestAnimationFrame(()=>{_=0,!(S||!g)&&(M?.parent&&(M.material.opacity=I.dot(h.position.clone().sub(M.position))>0?1:qb),g.render(l,h))}))},X=cm(),O=!1,B=j=>{O=X(j)},Z=new Jr,K=j=>{if(!O)return;O=!1;let ue=m.getBoundingClientRect();h.updateMatrixWorld(),Z.setFromCamera(new We((j.clientX-ue.left)/ue.width*2-1,1-(j.clientY-ue.top)/ue.height*2),h),Z.near=h.near;let Me=[...o].filter(([,Oe])=>Oe.group.visible),[me]=Z.intersectObjects(Me.map(([,Oe])=>Oe.mesh),!1);if(!me)return;let[Be,Ze]=Me.find(([,Oe])=>Oe.mesh===me.object);i?.(lm({version:Ze.version,body:Be,point:me.point.toArray(),normal:me.face.normal.toArray()}))},C=()=>{let j=new k(1/0,1/0,1/0),ue=new k(-1/0,-1/0,-1/0);for(let Me of o.values())!Me.model||!Me.group.visible||(j.min(new k(...Me.model.box.min)),ue.max(new k(...Me.model.box.max)));return Number.isFinite(j.x)?{min:j,max:ue}:null},q=j=>{let ue=C();if(!ue||!a)return;f=ue;let Me=ue.min.clone().add(ue.max).multiplyScalar(.5),me=Math.max(ue.max.distanceTo(ue.min)/2,.001);h.near=me/100,h.far=me*1e3,a.minDistance=me*.05,a.maxDistance=me*200;let Be=j?new k(...j).normalize():h.position.clone().sub(a.target).normalize();(!Number.isFinite(Be.x)||Be.lengthSq()===0)&&Be.set(...ho.iso).normalize();let Ze=h.fov*Math.PI/180,Oe=2*Math.atan(Math.tan(Ze/2)*h.aspect),et=me/Math.sin(Math.min(Ze,Oe)/2)*1.05;h.position.copy(Me).addScaledVector(Be,et),a.target.copy(Me),h.updateProjectionMatrix(),a.update(),w()},te=j=>{j.preventDefault(),t?.()},$=()=>{let j=n.clientWidth,ue=n.clientHeight;!j||!ue||!g||(g.setSize(j,ue,!1),h.aspect=j/ue,h.updateProjectionMatrix(),a.keyRotateSpeed=ue/36,!p&&f&&q(),w())},de=()=>{let j=C();return j?f?!(f.min.x<=j.min.x&&f.min.y<=j.min.y&&f.min.z<=j.min.z&&j.max.x<=f.max.x&&j.max.y<=f.max.y&&j.max.z<=f.max.z):!0:!1},J=!1,ce=()=>{if(!(g||S||J)){m=kl("canvas"),n.prepend(m);try{g=new Nl({canvas:m,antialias:!0,alpha:!0,powerPreference:"low-power"})}catch{J=!0,m.remove(),m=null,t?.();return}g.setClearColor(0,0),g.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),m.addEventListener("webglcontextlost",te);for(let j of["pointerdown","pointermove","pointerup","pointercancel"])m.addEventListener(j,B);m.addEventListener("click",K),a=new Bl(h,m),a.enableDamping=!1,a.autoRotate=!1,a.screenSpacePanning=!0,a.listenToKeyEvents(n),a.addEventListener("change",w),a.addEventListener("start",()=>{p=!0}),x(),$(),De.observe(n)}},ae=j=>{l.remove(j.group),j.mesh.geometry.dispose(),j.edges.geometry.dispose(),j.material.dispose()},De=new ResizeObserver($),Ve=new MutationObserver(x);Ve.observe(document.documentElement,{attributes:!0,attributeFilter:["class","style","data-theme"]});let ee=window.matchMedia("(prefers-color-scheme: dark)");return ee.addEventListener("change",x),{setBody(j,ue,{color:Me="#8a8a8a",visible:me=!0,version:Be}={}){ce();let Ze=o.get(j);if(!Ze){let et=new Hr({roughness:.65,metalness:.05,side:Fn,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1}),st=new On(new on,et),Je=new Or(new on,r),vt=new Dt;vt.add(st,Je),l.add(vt),Ze={group:vt,mesh:st,edges:Je,material:et,model:null,version:null},o.set(j,Ze)}Ze.material.color.set(Me);let Oe=[Ze.mesh.geometry,Ze.edges.geometry];Ze.mesh.geometry=Wb(ue),Ze.edges.geometry=Xb(ue);for(let et of Oe)et.dispose();Ze.model=ue,Ze.version=Be,Ze.group.visible=me,(!p||de())&&q(),w()},setVisible(j,ue){let Me=o.get(j);Me&&(Me.group.visible=ue,w())},keep(j){let ue=new Set(j);for(let[Me,me]of o)ue.has(Me)||(ae(me),o.delete(Me));w()},fit:j=>q(j),mark(j){M?.removeFromParent();let ue=j?o.get(j.body):null;ue&&(M??=Yb(),M.position.set(...su(j.point)),I.set(...su(j.normal)),ue.group.add(M)),w()},reset(){p=!1,f=null;for(let j of o.values())ae(j);o.clear(),w()},resize:$,dispose(){if(!S){S=!0,_&&cancelAnimationFrame(_),De.disconnect(),Ve.disconnect(),ee.removeEventListener("change",x),a&&(a.stopListenToKeyEvents(),a.dispose());for(let j of o.values())ae(j);o.clear(),M&&(M.geometry.dispose(),M.material.map.dispose(),M.material.dispose()),r.dispose(),g&&(m.removeEventListener("webglcontextlost",te),g.renderLists.dispose(),g.dispose(),g.forceContextLoss(),m.width=m.height=0,m.remove()),g=null,E.width=E.height=0,s.remove()}}}}var ru=38,Jb=2e3,Kb=400,jb=768,Qb=48,ou=new Set(["pending","running"]),ln=/^[A-Za-z0-9_-]{1,128}$/,eS=["preview","edit","views","checks","code","files"],tS=3,nS="200px",iS=100,sS=10,rS=600,oS=3,aS=1500,au=3,lS=6e4,jn=n=>n!==null&&typeof n=="object"&&!Array.isArray(n),U=(n,e,t)=>{let i=document.createElement(n);return e&&(i.className=e),t!==void 0&&(i.textContent=t),i},Mt=(n,e,t)=>{let i=U("button",t,n);return i.type="button",i.addEventListener("click",e),i},fm={openscad:"model.scad",cadquery:"model.py",solidcraft:gr},pm=Object.keys(fm),or=n=>pm.includes(n?.language)?n.language:"openscad",cS=n=>fm[or(n)],Vl={get(n){try{return window.localStorage.getItem(`cad-design:${n}`)}catch{return null}},set(n,e){try{window.localStorage.setItem(`cad-design:${n}`,e)}catch{}}},lu=(n,e,t)=>{for(n.set(e,t);n.size>Qb;)n.delete(n.keys().next().value);return t};function xE(n,e){let t=tf(e.locale),{signal:i}=e,s=e.threadFiles??null,r=e.threadUploads??null,o=new Intl.NumberFormat(e.locale,{maximumFractionDigits:2}),l=new Intl.DateTimeFormat(e.locale,{dateStyle:"medium",timeStyle:"short"}),h=u=>{let v=new Date(u);return Number.isNaN(v.getTime())?"":l.format(v)},c=u=>u===null?"?":o.format(u),d=u=>u.map(c).join(" \xD7 "),g=u=>typeof u!="number"?"":u<1024?`${u} B`:u<1024*1024?`${o.format(u/1024)} KiB`:`${o.format(u/1024/1024)} MiB`,a={view:"designs",container:!0,design:null,folder:gc(null),versions:[],selected:null,follow:!0,loaded:null,hidden:new Set,history:Ro(),loadingOlder:!1,stick:!1,run:null,finished:null,detailed:!1,steps:Eo(null),attachments:[],pick:null,uploading:!1,logFull:!1,library:{all:[],designs:[],trash:[],selected:new Set,loading:!1,job:null},tab:"preview",phone:"preview",narrow:!1,note:null,lastRun:null,outcome:null,resuming:!1},m=null,_=null,S=!1,p=null,f=0,M=new Map,I=new Map,E=new Map,P=null,R=new Set,x=(u,v)=>{let T=setTimeout(()=>{R.delete(T),u()},v);return R.add(T),T},w=u=>{clearTimeout(u),R.delete(u)},X=U("style");X.textContent=Kd;let O=U("div","app");n.replaceChildren(X,O);let B=U("div","design"),Z=U("header","bar"),K=U("h1","",t.designs),C=(u,v)=>{let T=Mt(v,()=>mm(a.view===u?"designs":u));return T.setAttribute("aria-pressed","false"),T},q=C("library",t.library),te=C("trash",t.trash),$=Mt(t.newDesign,()=>ee(J.hidden),"primary"),de=u=>{let v=or(u),T=t.languages[v],D=U("span",`lang ${v}`,T);return D.title=t.languageOf(T),D},J=U("div","picker");J.id="cad-language-picker",J.hidden=!0,J.setAttribute("role","group"),J.setAttribute("aria-label",t.pickLanguage),$.setAttribute("aria-expanded","false"),$.setAttribute("aria-controls",J.id);let ce=pm.map(u=>{let v=Mt("",()=>bm(u),"choice");return v.dataset.language=u,v.append(de({language:u}),U("span","help",t.languageHelp[u])),v}),ae=U("input");ae.type="number",ae.inputMode="numeric",ae.step="1",ae.id="cad-new-steps";let De=U("span","help"),Ve=U("label","steps");Ve.htmlFor=ae.id,Ve.append(U("span","",t.steps),ae,De),ae.addEventListener("input",()=>j(!1)),J.append(U("span","label muted",t.pickLanguage),...ce,Ve,Mt(t.cancel,()=>ee(!1))),J.addEventListener("keydown",u=>{u.key==="Escape"&&(ee(!1),$.focus())});function ee(u){J.hidden=!u,$.setAttribute("aria-expanded",String(u)),u&&(j(!0),ce[0].focus())}function j(u){let v=a.steps;ae.min=String(v.min),ae.max=String(v.max),u&&(ae.value=String(v.default));let T=To(ae.value,v);ae.setAttribute("aria-invalid",String(T===null)),De.textContent=T===null?t.stepsInvalid(v.min,v.max):t.stepsHelp(bc(T))}Z.append(K,U("span","grow"),q,te,$);let ue=U("div"),Me=U("div","notice");Me.hidden=!0,Me.setAttribute("role","status");let me=(u,v)=>{let T=U("label","tick"),D=U("input");return D.type="checkbox",D.checked=v,T.append(D,U("span","",u)),{node:T,input:D}},Be=U("div","library-bar");Be.hidden=!0;let Ze=me(t.selectAll,!1),Oe=U("span","muted"),et=U("label","field"),st=U("select");st.setAttribute("aria-label",t.format);for(let u of Object.keys(Es))st.append(new Option(t.formats[u],u));et.append(U("span","muted",t.format),st);let Je=me(t.includeReasoning,!0),vt=me(t.redactSecrets,!0),At=me(t.onlyVersions,!1),Wt=me(t.onlyFinished,!1),xt=U("label","field"),Bt=U("select");Bt.setAttribute("aria-label",t.answeredBy),Bt.append(new Option(t.anyModel,"")),xt.append(U("span","muted",t.answeredBy),Bt);let It=U("label","field"),Et=U("select");Et.setAttribute("aria-label",t.toldAs),Et.append(new Option(t.anyTold,"")),Et.addEventListener("change",()=>{a.library.loading||Gl(uu(),a.library.all,a.library.trash)}),It.append(U("span","muted",t.toldAs),Et);let cn=Mt(t.exportLogs,()=>xm(),"primary"),jt=Mt(t.cancel,()=>{a.library.job&&(a.library.job.cancelled=!0)});jt.hidden=!0;let F=Mt(t.clearLogs,()=>ym()),Zt=U("span","muted status");Zt.setAttribute("role","status");let mt=U("div","row");mt.append(Ze.node,Oe,U("span","grow"),et,cn,jt,F);let gt=U("div","row");gt.append(xt,It,Je.node,vt.node,At.node,Wt.node,Zt),Be.append(U("p","muted",t.libraryNote),mt,gt);let we=new Map,Tt=new Set;Ze.input.addEventListener("change",()=>{let{all:u}=Cc(a.library.designs,a.library.selected);a.library.selected=new Set(u?[]:a.library.designs.filter(ii).map(v=>v.id)),fi()});let Ne=U("ul","list");B.append(Z,J,ue,Me,Be,Ne);let Ge=U("div","design");Ge.hidden=!0;let A=U("header","bar"),y=Mt(`\u2190 ${t.backToDesigns}`,()=>{(!_?.state.edited||window.confirm(t.editor.confirmLeave))&&wm()});window.addEventListener("beforeunload",u=>{_?.state.edited&&u.preventDefault()},{signal:i});let V=U("h1"),fe=U("span","lang"),le=Mt(t.rename,()=>fu(a.design,V)),ge=Mt(t.detailed,()=>Mm());ge.setAttribute("aria-pressed","false"),ge.title=t.detailedHelp;let pe=U("input");pe.type="number",pe.inputMode="numeric",pe.step="1",pe.id="cad-design-steps";let Q=U("label","steps");Q.htmlFor=pe.id,Q.append(U("span","",t.steps),pe),pe.addEventListener("change",()=>Xm()),pe.addEventListener("keydown",u=>{u.key==="Enter"&&pe.blur()});let ne=U("span","muted");ne.setAttribute("role","status");let be=U("span","usage"),L=null;try{L=e.threadUsage?.mount(be)??null}catch{L=null}be.hidden=!L,A.append(y,V,fe,le,U("span","grow"),Q,ge,ne,be);let ie=U("div"),G=U("div","notice");G.hidden=!0,G.setAttribute("role","status");let ye=U("nav","phone-tabs");ye.setAttribute("role","tablist");let _e={};for(let u of["prompt","preview"]){let v=Mt(t.tabs[u],()=>pt(u));v.setAttribute("role","tab"),_e[u]=v,ye.append(v)}let xe=U("span","dot");xe.hidden=!0,_e.preview.append(xe);let Ue=U("div","split"),Ye=U("section","chat");Ye.setAttribute("aria-label",t.conversation);let he=U("div","messages");he.setAttribute("role","log"),he.setAttribute("aria-live","polite");let Fe=Mt(t.showEarlier,()=>dr({older:!0}),"earlier");Fe.hidden=!0;let $e=U("div","history"),Ee=U("div","live");he.append(Fe,$e,Ee);let nt=U("div","notice");nt.hidden=!0,nt.setAttribute("role","status");let Pt=Mt(t.retry,()=>{nt.hidden=!0,dr({older:Pt.dataset.older==="true"})});nt.append(U("span","",t.errors.history)," ",Pt);let hn=U("form","composer"),Ki=U("div","muted viewing");Ki.hidden=!0;let Ci=U("div","muted viewing");Ci.hidden=!0;let gs=U("div","muted viewing");gs.hidden=!0;let ji=U("div","viewing error");ji.hidden=!0;let Qt=U("textarea");Qt.placeholder=t.promptPlaceholder,Qt.setAttribute("aria-label",t.promptPlaceholder),Qt.maxLength=8e3;let Sn=U("div","run-controls");Sn.hidden=!0;let un=null,Bn=null,_s=Mt(t.stop,()=>$m());_s.hidden=!0;let Pi=U("button","primary",t.send);Pi.type="submit";let Dn=U("input");Dn.type="file",Dn.accept="image/*",Dn.multiple=!0,Dn.hidden=!0,Dn.addEventListener("change",()=>{let u=[...Dn.files??[]];Dn.value="",ac(u)});let Qi=Mt(t.attach,()=>Dn.click());Qi.title=t.attachHelp(4),Qi.hidden=!r;let kn=U("ul","attachments");kn.setAttribute("aria-label",t.attachments),kn.hidden=!0;let Qn=U("div","pick");Qn.hidden=!0,Qn.setAttribute("role","status");let ar=U("div","row");ar.append(Sn,Qi,Dn,U("span","grow"),_s,Pi),hn.append(Ki,gs,Ci,ji,kn,Qn,Qt,ar),Qt.addEventListener("paste",u=>{let v=[...u.clipboardData?.files??[]];!r||!v.some(T=>T.type.startsWith("image/"))||(u.preventDefault(),ac(v))}),hn.addEventListener("dragover",u=>{r&&u.dataTransfer?.types?.includes("Files")&&u.preventDefault()}),hn.addEventListener("drop",u=>{let v=[...u.dataTransfer?.files??[]];!r||!v.length||(u.preventDefault(),ac(v))}),Ye.append(nt,he,hn);let Rt=U("button","divider");Rt.type="button",Rt.setAttribute("role","separator"),Rt.setAttribute("aria-orientation","vertical"),Rt.setAttribute("aria-label",t.resize),Rt.setAttribute("aria-valuemin","20"),Rt.setAttribute("aria-valuemax","75");let Ii=U("section","work");Ii.dataset.tab="preview";let lr=U("div","tabs"),cr=U("label","version"),ei=U("select");ei.setAttribute("aria-label",t.version),cr.append(U("span","muted",t.version),ei),ei.addEventListener("change",()=>{let u=Number(ei.value);a.versions.includes(u)&&(a.follow=u===Ut(),a.selected=u,Ql(),xu(u))});let b=U("div","tablist");b.setAttribute("role","tablist");let N={};for(let u of eS){let v=Mt(t.tabs[u],()=>dn(u));v.setAttribute("role","tab"),N[u]=v,b.append(v)}lr.append(cr,b);let W=U("div","notice outcome");W.hidden=!0,W.setAttribute("role","status");let z=U("div","panel preview"),H=U("div","toolbar"),Se=(u,v)=>{let T=Mt(u,()=>m?.fit(v));return T.setAttribute("aria-label",t.viewLabel(u)),T};H.append(Mt(t.fit,()=>m?.fit()),Se(t.top,ho.top),Se(t.front,ho.front),Se(t.iso,ho.iso));let Ce=U("div","stage"),ve=U("div","viewport"),Te=U("div","placeholder",t.noVersion),Pe=U("div","overlay");Pe.hidden=!0,Pe.setAttribute("role","status"),ve.append(Te,Pe);let He=U("ul","bodies");He.setAttribute("aria-label",t.bodies),Ce.append(ve,He);let Ke=U("div","info");z.append(H,Ce,Ke);let Ie=U("div","panel edit"),je=U("div","panel views"),bt=U("div","panel checks"),ft=U("div","panel code"),lt=U("pre","source");lt.tabIndex=0,lt.setAttribute("aria-label",t.tabs.code),ft.append(lt);let Lt=U("div","panel files");Ii.append(lr,W,z,Ie,je,bt,ft,Lt),Ue.append(Ye,Rt,Ii),Ge.append(A,ie,G,ye,Ue),O.append(B,Ge);let Le=Number(Vl.get("left")),kt=Le>=20&&Le<=75?Le:ru;kt!==ru&&Ue.style.setProperty("--left",`${kt}%`),Rt.setAttribute("aria-valuenow",String(Math.round(kt)));let ke=(u,v,T="error")=>{let D=(Array.isArray(v)?v:[v]).filter(Y=>typeof Y=="string"&&Y);u.hidden=!D.length,u.className=T==="info"?"notice info":"notice",u.textContent=D[0]??"";for(let Y of D.slice(1))u.append(U("p","line",Y))},di=u=>/\(409\)/.test(String(u?.message??"")),Nt=u=>{let v=zd(u);return v==="retry"?null:{notice:v==="gone"?null:t.errors[v]}},Ct=async(u,v)=>{let T=await e.callBackend(u,v);if(i.aborted)throw new DOMException("closed","AbortError");return T},Xt=(u,v)=>{i.aborted||ke(u,di(v)?t.errors.busy:t.errors.action)},Ut=()=>a.versions[a.versions.length-1]??0;function ot(){if(ue.replaceChildren(),ie.replaceChildren(),a.container)return;let u=U("div","notice info banner");u.setAttribute("role","status");let v=U("pre");v.textContent=t.container.commands.join(`
`),u.append(U("strong","",t.container.title),U("p","",t.container.body),v,U("p","",t.container.after)),(a.design?ie:ue).append(u)}function yt(u,v=!1){!u&&S&&(u=t.errors.webgl,v=!0),Pe.hidden=!u,Pe.textContent=u??"",Pe.classList.toggle("error",v)}function dn(u){a.tab=u,Ii.dataset.tab=u;for(let[v,T]of Object.entries(N))T.setAttribute("aria-selected",String(v===u));Ie.inert=u!=="edit",u==="preview"&&m?.resize(),u==="code"&&Mu(),u==="edit"&&_?.show(a.narrow),Xl()}function pt(u){a.phone=u,O.dataset.phone=u;for(let[v,T]of Object.entries(_e))T.setAttribute("aria-selected",String(v===u));Ii.inert=u==="prompt",Tu(),u==="preview"&&(xe.hidden=!0,a.tab==="preview"&&m?.resize())}dn("preview"),pt("preview");function Ot(){if(m)return m;if(S)return null;try{m=hm(ve,{label:t.viewport,onLost:()=>{S=!0,yt(t.errors.webgl,!0),mo(),tc()},onPick:u=>{u.version===a.selected&&Ss(u)}})}catch{return S=!0,yt(t.errors.webgl,!0),null}return m}let Mn=u=>{let v=Math.min(75,Math.max(20,u));Ue.style.setProperty("--left",`${v}%`),Rt.setAttribute("aria-valuenow",String(Math.round(v))),Vl.set("left",String(Math.round(v))),m?.resize()};Rt.addEventListener("pointerdown",u=>{u.preventDefault(),Rt.setPointerCapture(u.pointerId);let v=D=>{let Y=Ue.getBoundingClientRect();Y.width>0&&Mn((D.clientX-Y.left)/Y.width*100)},T=()=>{Rt.removeEventListener("pointermove",v),Rt.removeEventListener("pointerup",T),Rt.removeEventListener("pointercancel",T)};Rt.addEventListener("pointermove",v),Rt.addEventListener("pointerup",T),Rt.addEventListener("pointercancel",T)}),Rt.addEventListener("keydown",u=>{let v=Number(Rt.getAttribute("aria-valuenow"))||ru;if(u.key==="ArrowLeft")Mn(v-2);else if(u.key==="ArrowRight")Mn(v+2);else return;u.preventDefault()});let hr=new ResizeObserver(()=>{let u=O.clientWidth>0&&O.clientWidth<=jb;u!==a.narrow&&(a.narrow=u,O.classList.toggle("narrow",u),pt(u?a.phone:"preview"),m?.resize())});hr.observe(O);let cu=()=>{let u;try{u=un?.runContext()}catch{return{}}return u&&typeof u=="object"&&!Array.isArray(u)?{context:u}:{}};function mm(u){a.library.job&&u!=="library"&&(a.library.job.cancelled=!0),a.view=u,q.setAttribute("aria-pressed",String(u==="library")),te.setAttribute("aria-pressed",String(u==="trash")),K.textContent=u==="library"?t.library:t.designs,xs()}async function xs(){let u=uu(),v=a.view;a.library.loading=v==="library",ke(Me,null),Be.hidden=v!=="library",Ne.replaceChildren(U("li","empty",t.loading));let T;try{T=v==="library"?await Ct("library",{}):await Ct("list_designs",{trash:v==="trash"})}catch(oe){if(u!==P)return;fo(),Ne.replaceChildren(),Xt(Me,oe),v==="library"&&Gl(u,[]);return}if(u!==P)return;if(v==="library"){Gl(u,T?.designs,T?.trash);return}a.container=T?.container!==!1,a.steps=Eo(T),J.hidden||j(!1),ot();let D=T?.designs,Y=v==="trash";if(Ne.replaceChildren(),!Array.isArray(D)||!D.length){Ne.append(U("li","empty",Y?t.emptyTrash:t.emptyList));return}for(let oe of D){if(!oe||!ln.test(oe.id??""))continue;let se=U("li","card"),Ae=U("span","name",oe.title||t.untitled),re=h(oe.deleted_at??oe.updated_at),rt=U("span","meta",re),ht=s&&ln.test(oe.thread_id??"")?U("span","thumb"):null;ht?.setAttribute("aria-hidden","true");let en=[ht,Ae,de(oe),rt].filter(Boolean),Jt=U("div","actions");if(Y)se.append(...en),Jt.append(Mt(t.restore,()=>Hl("restore_design",oe)),Mt(t.purge,()=>{window.confirm(t.confirmPurge(oe.title||t.untitled))&&Hl("purge_design",oe)}));else{let xn=U("button","open");xn.type="button",xn.append(...en),xn.addEventListener("click",()=>mu(oe.id)),se.append(xn),Jt.append(Mt(t.rename,()=>fu(oe,Ae)),Mt(t.delete,()=>Hl("delete_design",oe)))}se.append(Jt),Ne.append(se),ht&&hu(u,ht,rt,re,oe)}}function hu(u,v,T,D,Y){let oe=E.get(Y.id);oe&&oe.stamp===Y.updated_at?du(v,T,D,Y,oe.value):u.watch(v,async()=>{let se;try{se=await vm(Y,u.signal)}catch{return}u===P&&du(v,T,D,Y,se)})}function Gl(u,v,T=[]){a.library.loading=!1,a.library.all=(Array.isArray(v)?v:[]).filter(re=>jn(re)&&ln.test(re.id??""));let D=Et.value,Y=Ed(a.library.all);Et.replaceChildren(new Option(t.anyTold,""),...Object.entries(Y).filter(([,re])=>re.length).map(([re,rt])=>{let ht=U("optgroup");return ht.label=t.told[re],ht.append(...rt.map(en=>new Option(en,en))),ht})),Et.value=Object.values(Y).flat().includes(D)?D:"",a.library.designs=a.library.all.filter(re=>No(re,Et.value)),a.library.trash=(Array.isArray(T)?T:[]).filter(re=>jn(re)&&ln.test(re.id??""));let oe=new Set(a.library.designs.filter(ii).map(re=>re.id));a.library.selected=new Set([...a.library.selected].filter(re=>oe.has(re)));let se=Bt.value,Ae=Ad(a.library.all);Bt.replaceChildren(new Option(t.anyModel,""),...Ae.map(re=>new Option(re,re))),Bt.value=Ae.includes(se)?se:"",we.clear(),Tt.clear(),Ne.replaceChildren(),a.library.designs.length||Ne.append(U("li","empty",t.emptyLibrary));for(let re of a.library.designs){let rt=ii(re),ht=U("li",rt?"card":"card off"),en=U("label","open"),Jt=U("input");Jt.type="checkbox",Jt.disabled=!rt,Jt.checked=a.library.selected.has(re.id),Jt.addEventListener("change",()=>{Jt.checked?a.library.selected.add(re.id):a.library.selected.delete(re.id),fi()}),we.set(re.id,Jt);let xn=s&&ln.test(re.thread_id??"")?U("span","thumb"):null;xn?.setAttribute("aria-hidden","true");let ns=U("span","pick");ns.append(Jt,U("span","name",re.title||t.untitled)),en.append(...[xn,ns].filter(Boolean));let vo=h(re.last_at??re.updated_at),mr=U("span","meta",vo),wn=Kt=>(Array.isArray(Kt)?Kt:[]).filter(Li=>typeof Li=="string").join(", "),An=U("span",rt?"meta stats":"meta stats muted",rt?t.logStats(re.runs,g(re.bytes)||"0 B",wn(re.provider_models),wn(re.variants),wn(re.families)):re.detailed===!0?t.logOnNoRuns:t.noLog);ht.append(en,de(re),mr,An),re.full===!0&&ht.append(U("span","meta stats error",t.logFull)),Ne.append(ht),xn&&hu(u,xn,mr,vo,re)}if(a.library.trash.length){let re=U("li","section");re.append(U("h2","",t.trashLogs),U("p","muted",t.trashLogsNote)),Ne.append(re)}for(let re of a.library.trash){let rt=U("li","card off trashed"),ht=Mt(t.clearLog,()=>gm(re));Tt.add(ht);let en=U("div","actions");en.append(ht),rt.append(U("span","name",re.title||t.untitled),U("span","meta stats",t.logStats(re.runs,g(re.bytes)||"0 B")),en),Ne.append(rt)}fi()}async function gm(u){if(a.library.job||!window.confirm(t.confirmClear(1,u.title||t.untitled)))return;let v={cancelled:!1,clearing:!0};a.library.job=v,fi(),zn(t.clearing);let T=!1;try{await Ct("clear_trace",{design_id:u.id})}catch{T=!0}finally{a.library.job===v&&(a.library.job=null)}i.aborted||(zn(T?t.errors.clear:t.cleared(1),T),a.view==="library"?xs():fi())}function fi(){let u=Cc(a.library.designs,a.library.selected),v=!!a.library.job;Ze.input.checked=u.all,Ze.input.indeterminate=u.some,Ze.input.disabled=v||!u.exportable,Oe.textContent=t.selection(u.count,g(u.bytes));for(let[T,D]of we){D.checked=a.library.selected.has(T);let Y=a.library.designs.find(oe=>oe.id===T);D.disabled=v||!ii(Y)}cn.disabled=v||!u.count,F.disabled=v||!u.count;for(let T of Tt)T.disabled=v;jt.hidden=!v||a.library.job.clearing===!0;for(let T of[st,Bt,Et,Je.input,vt.input,At.input,Wt.input])T.disabled=v}let zn=(u,v=!1)=>{Zt.textContent=u??"",Zt.classList.toggle("error",v)},uo=new Set;function _m(u,v){let T=URL.createObjectURL(u);uo.add(T);let D=U("a");D.href=T,D.download=v,D.hidden=!0,O.append(D),D.click(),D.remove(),x(()=>{URL.revokeObjectURL(T),uo.delete(T)},lS)}async function xm(){if(a.library.job)return;let u=a.library.designs.filter(Ae=>a.library.selected.has(Ae.id)&&ii(Ae));if(!u.length)return;let v=Object.hasOwn(Es,st.value)?st.value:"markdown",T=Je.input.checked,D=vt.input.checked,Y={model:Bt.value,told:Et.value,finished:Wt.input.checked,versions:At.input.checked},oe={cancelled:!1};a.library.job=oe;let se=()=>oe.cancelled||i.aborted;fi(),zn(t.listingRuns);try{let Ae=await Uo(u,au,async wn=>{let An=await Ct("trace_runs",{design_id:wn.id});return(Array.isArray(An?.runs)?An.runs:[]).filter(Kt=>jn(Kt)&&ln.test(Kt.run_id??"")&&No(Kt,Y.told)&&(!Y.model||Pc(Kt.provider_models,Y.model)))},se);if(se())return;let re=u.flatMap((wn,An)=>Ae[An].map((Kt,Li)=>({design:wn,run:Kt,index:Li+1}))),rt=0,ht={capped:0,unanswered:0};zn(t.exporting(0,re.length));let en=await Uo(re,au,async({design:wn,run:An,index:Kt})=>{let Li;try{Li=await Ct("export_run",{design_id:wn.id,run_id:An.run_id,redact:D})}catch(Du){if(!/\(404\)/.test(String(Du?.message??"")))throw Du}rt+=1,se()||zn(t.exporting(rt,re.length));let is=Li?.record;if(!jn(is)||is.schema!==Io)return null;let Lu=Do(is);if(!Cd(Lu,Y))return null;let fc=v==="markdown"?[wd(is,{reasoning:T,index:Kt})]:(v==="openai"?xd(is,{reasoning:T}):yd(is,{reasoning:T})).map(Pd);return fc.length||(ht[Rd(is)]+=1),fc.length?{summary:Lu,parts:fc}:null},se);if(se())return;let Jt=[],xn=[],ns=0;for(let wn of u){let An=en.filter((Kt,Li)=>Kt&&re[Li].design===wn);if(An.length){Jt.push(wn),ns+=An.length,v==="markdown"&&xn.push(Md(wn,An.map(Kt=>Kt.summary)));for(let Kt of An)xn.push(...Kt.parts)}}if(!ns){zn(ht.capped||ht.unanswered?t.exportUnstored(ht.capped,ht.unanswered):t.exportEmpty);return}let vo=v==="markdown"?[Sd({designs:Jt.length,runs:ns,exportedAt:new Date().toISOString()}),...xn]:xn,mr=pd(v,Jt,new Date);_m(new Blob(vo,{type:Es[v].type}),mr),zn(t.exported(mr,ns,ht.capped,ht.unanswered))}catch{i.aborted||zn(t.errors.export,!0)}finally{oe.cancelled&&!i.aborted&&zn(t.exportCancelled),a.library.job===oe&&(a.library.job=null),i.aborted||fi()}}async function ym(){if(a.library.job)return;let u=a.library.designs.filter(Y=>a.library.selected.has(Y.id)&&ii(Y));if(!u.length)return;let v=u.length===1?u[0].title||t.untitled:null;if(!window.confirm(t.confirmClear(u.length,v)))return;let T={cancelled:!1,clearing:!0};a.library.job=T,fi(),zn(t.clearing);let D=!1;try{await Uo(u,au,Y=>Ct("clear_trace",{design_id:Y.id}),()=>i.aborted)}catch{D=!0}finally{a.library.job===T&&(a.library.job=null)}i.aborted||(zn(D?t.errors.clear:t.cleared(u.length),D),a.view==="library"?xs():fi())}function fo(){P&&(P.controller.abort(),P.observer?.disconnect(),P=null)}function uu(){fo();let u=new AbortController,v=[],T=new WeakMap,D=0,Y={controller:u,signal:AbortSignal.any([i,u.signal]),observer:null},oe=()=>{for(;P===Y&&D<tS&&v.length;){let Ae=v.shift();D+=1,Ae().finally(()=>{D-=1,oe()})}},se=Ae=>{let re=T.get(Ae);re&&(T.delete(Ae),v.push(re),oe())};return typeof IntersectionObserver=="function"&&(Y.observer=new IntersectionObserver(Ae=>{for(let re of Ae)re.isIntersecting&&(Y.observer.unobserve(re.target),se(re.target))},{root:Ne,rootMargin:nS})),Y.watch=(Ae,re)=>{T.set(Ae,re),Y.observer?Y.observer.observe(Ae):se(Ae)},P=Y,Y}async function vm(u,v){let T=await Wu(async D=>{try{return await s.list(u.thread_id,D,{signal:v})}catch(Y){if(Y?.status===404)return null;throw Y}});return v.aborted||E.set(u.id,{stamp:u.updated_at,value:T}),T}function du(u,v,T,D,Y){if(!Y){u.classList.add("none"),u.textContent=t.noRender;return}let oe;try{oe=s.url(D.thread_id,Y.entry.path)}catch{return}let se=U("img");se.alt="",se.decoding="async",se.addEventListener("error",()=>se.remove(),{once:!0}),se.src=yc(oe,Y.entry),u.replaceChildren(se);let Ae=t.versionLabel(Y.n,!1);v.textContent=T?`${Ae} \xB7 ${T}`:Ae}async function Hl(u,v){try{await Ct(u,{design_id:v.id})}catch(T){Xt(Me,T);return}xs()}function fu(u,v){if(!u||v.querySelector("input"))return;let T=v.textContent,D=U("input");D.type="text",D.value=u.title||"",D.maxLength=200,D.setAttribute("aria-label",t.renamePrompt),v.replaceChildren(D),D.focus(),D.select();let Y=!1,oe=async se=>{if(Y)return;Y=!0;let Ae=D.value.trim();if(v.textContent=se&&Ae?Ae:T,!(!se||!Ae||Ae===u.title))try{let{design:re}=await Ct("rename_design",{design_id:u.id,title:Ae});u.title=re?.title??Ae,v.textContent=u.title}catch(re){v.textContent=T,Xt(a.design?G:Me,re)}};D.addEventListener("keydown",se=>{se.key==="Enter"?oe(!0):se.key==="Escape"&&oe(!1)}),D.addEventListener("blur",()=>oe(!0))}async function bm(u){let v=To(ae.value,a.steps);if(v===null){j(!1),ae.focus();return}let T=[$,...ce,ae];for(let D of T)D.disabled=!0;try{let{design:D}=await Ct("create_design",{...Bn?{choice:Bn}:{},language:u,...v===a.steps.default?{}:{steps:v}});ee(!1),D?.id&&await mu(D.id)}catch(D){Xt(Me,D)}finally{for(let D of T)D.disabled=!1}}function Sm(u,v){pu();try{un=e.composerControls?.mount(Sn,{storageKey:ed(u.id),initial:td(v),onChange:T=>{a.design===u&&(Bn=Ao(T)??Bn,po())}})??null}catch{un=null}Sn.hidden=!un}function pu(){if(un){let u=null;try{u=un.runContext()}catch{u=null}Bn=Ao(u)??Bn;try{un.dispose()}catch{}}un=null,Sn.hidden=!0}async function Mm(){let u=a.design;if(u){ge.disabled=!0;try{let v=await Ct("set_detailed",{design_id:u.id,on:!a.detailed});a.design===u&&(a.detailed=v?.detailed===!0)}catch(v){a.design===u&&Xt(G,v)}finally{a.design===u&&(ge.disabled=!1,po())}}}function po(){ge.setAttribute("aria-pressed",String(a.detailed));let u=null;try{u=un?.runContext()??null}catch{u=null}let v=a.detailed&&nd(u);Ci.hidden=!v,Ci.textContent=v?t.flashHint:"";let T=a.detailed&&a.logFull;ji.hidden=!T,ji.textContent=T?t.logFullHint:""}let Wl=new Map;async function mu(u){ke(Me,null);let v;try{v=await Ct("get_design",{design_id:u})}catch(D){Xt(Me,D);return}if(!ln.test(v?.design?.id??"")){ke(Me,t.errors.action);return}fo(),B.hidden=!0,Ge.hidden=!1,ke(G,null),p?.abort(),p=new AbortController,a.design=v.design,a.steps=Eo(v),lc(),Ss(null),cc(),Sm(a.design,v.choice),a.detailed=v.detailed===!0,a.logFull=v.log_full===!0,ge.disabled=!1,a.folder=gc(v.folder),a.container=v.container!==!1,a.versions=[],a.selected=null,a.follow=!0,a.loaded=null,a.hidden=new Set,a.note=null,a.lastRun=jm(v.last_run),a.resuming=ln.test(a.design.run_id??""),uc(),a.history=Wl.get(a.design.id)??Ro(),a.finished=null,a.loadingOlder=!1,a.stick=!0,nt.hidden=!0,Au(),M.clear(),I.clear(),V.textContent=a.design.title||t.untitled;let T=or(a.design);fe.className=`lang ${T}`,fe.textContent=t.languages[T],fe.title=t.languageOf(t.languages[T]),L?.setThread(ln.test(a.design.thread_id??"")?a.design.thread_id:null),m?.reset(),Am(a.design),yt(null),ot(),jl(),Ql(),ec(),ts(),po(),pi(),dr(),Kl().catch(()=>{}),qm()}function wm(){Cu(),w(_o),pu(),p?.abort(),p=null,f+=1,a.design&&(E.delete(a.design.id),lu(Wl,a.design.id,a.history)),a.design=null,_=null,lc(),Ss(null),a.lastRun=null,a.resuming=!1,uc(),a.history=Ro(),a.finished=null,Au(),a.loaded=null,L?.setThread(null),M.clear(),I.clear(),Ge.hidden=!0,B.hidden=!1,m?.dispose(),m=null,S=!1,yt(null),xs()}function Am(u){_=null;let v=or(u)==="solidcraft"&&s&&r;N.edit.hidden=!v,Ii.classList.toggle("editing",!!v),a.tab==="edit"&&dn("preview"),v&&(_=Qu(Ie,{text:t,signal:ys(),read:Em,onSave:()=>(a.narrow&&pt("prompt"),Tm()),onChange:Xl,full:Vl.get("editor-size")!=="split",onFull:T=>Vl.set("editor-size",T?"full":"split")})),Xl()}async function Em(u){let v=a.loaded?.n===u?a.loaded.top.get(gr):null;if(!v)throw new Error(t.noCode(gr));let T=await s.read(a.design.thread_id,v.path,{signal:ys(),maxBytes:33554432});return new TextDecoder().decode(T)}function Xl(){let u=_?.state;gs.hidden=!u?.edited,gs.textContent=u?.edited?u.behind?t.editor.staysBehind(u.from):t.editor.goesAlong:"";let v=a.tab==="edit"&&!!u?.full;for(let T of[A,ie,G,ye,Ye,Rt,lr,W])T.inert=v}async function gu(u,v){if(!_?.state.ready)return null;a.uploading=!0,ts();try{let T=await _.take(v);if(!T)return null;let[D]=await r.put(u.thread_id,[new File([T.text],ju(T.from),{type:"application/json"})]),{filename:Y,size:oe}=D??{};if(typeof Y!="string"||!Number.isInteger(oe))throw new Error("upload");let se=T.from===null?{}:{version:T.from};return{taken:T,edited:{filename:Y,size:oe,...se}}}finally{a.uploading=!1,ts()}}async function Tm(){let u=a.design;if(a.run||a.uploading||!u)return;a.note=null;let v=Ut(),T;try{T=await gu(u,{behind:!0})}catch{a.design===u&&ke(G,t.errors.edits);return}if(!T||a.design!==u)return;let D=t.editor.saveMessage;await Ru({design_id:u.id,text:D,edited:T.edited,...cu()},D)&&_?.keep(T.taken,v)}let ys=()=>AbortSignal.any([i,p.signal]);async function es(u){try{return await s.list(a.design.thread_id,u,{signal:ys()})}catch(v){if(v?.status===404)return null;throw v}}function $l(u,v){try{return s.url(a.design.thread_id,u.path,v)}catch{return null}}function ql(u){if(!u)return Promise.resolve(void 0);if(typeof u.size=="number"&&u.size>1048576)return Promise.resolve(null);let v=wo(u),T=I.get(v);if(T)return T;let D=s.read(a.design.thread_id,u.path,{signal:ys(),maxBytes:1048576}).then(Bu).catch(()=>(I.delete(v),null));return lu(I,v,D)}function Rm(u){let v=wo(u),T=M.get(v);if(T)return T;let D=ys(),Y=s.read(a.design.thread_id,u.path,{signal:D}).then(oe=>Ou(oe,"stl",D));return Y.catch(()=>M.delete(v)),lu(M,v,Y)}let Yl=null,Zl=0,ur=null,Jl=!1,_u=(u=Kb)=>{w(Zl),Zl=x(()=>Kl().catch(()=>{}),u)};function Kl(){return ur?(Jl=!0,ur):(ur=(async()=>{do Jl=!1,await Cm();while(Jl&&a.design&&!i.aborted)})().finally(()=>{ur=null}),ur)}async function Cm(){let u=a.design;if(!u||!ln.test(u.thread_id??""))return;if(L?.refresh(),!s){ke(G,t.errors.noFiles,"info");return}let v;try{v=await es(a.folder)}catch{a.design===u&&!i.aborted&&ke(G,t.errors.list);return}if(a.design!==u)return;let T=Ut();a.versions=Mo(v??[]),Ut()>T&&a.narrow&&a.phone!=="preview"&&(xe.hidden=!1);let D=a.run??Yl;D&&!D.jumped&&Ut()>D.newestBefore&&(D.jumped=!0,a.follow=!0);let Y=Hd(a.versions,{selected:a.selected,follow:a.follow});jl(Y),Ql(),mo(),await xu(Y)}async function xu(u){let v=++f,T=a.design;if(a.selected=u,a.pick&&a.pick.version!==u&&Ss(null),jl(u),a.outcome&&yo(),u===null){a.loaded=null,m?.keep([]),ec();return}let D=`${a.folder}/v${u}`;a.loaded?.n!==u&&yt(t.loadingVersion(u));let Y,oe=[],se=[];try{Y=await es(D)??[],_c(Y,"views")&&(oe=await es(`${D}/views`)??[]),_c(Y,"print")&&(se=await es(`${D}/print`)??[])}catch{v===f&&!i.aborted&&(yt(null),ke(G,t.errors.list));return}if(v!==f||a.design!==T)return;let Ae=ss(Y),re=ss(se),[rt,ht,en]=await Promise.all([ql(Ae.get("report.json")),ql(Ae.get("check.json")),ql(re.get("print.json")??Ae.get("print.json"))]);v!==f||a.design!==T||(a.loaded={n:u,base:D,top:Ae,viewFiles:ss(oe),printFiles:re,report:rt,check:ht,print:en,bodies:ku(rt,Ae),failed:new Set},ec(),await Pm(v))}async function Pm(u){let v=a.loaded,T=v.bodies.filter(D=>D.file);m?.keep(T.map(D=>D.name));for(let D of T){let Y;try{Y=await Rm(v.top.get(D.file))}catch{if(u!==f||i.aborted)return;v.failed.add(D.name),m?.keep(T.filter(se=>!v.failed.has(se.name)).map(se=>se.name)),bu();continue}if(u!==f)return;let oe=Ot();if(oe)try{oe.setBody(D.name,Y,{color:D.color,visible:!a.hidden.has(D.name),version:v.n})}catch{S=!0}}u===f&&(yt(null),mo())}function jl(u=a.selected){let v=Ut();ei.replaceChildren(...[...a.versions].reverse().map(T=>new Option(t.versionLabel(T,T===v),String(T)))),ei.value=u===null?"":String(u),ei.disabled=a.versions.length<2,cr.hidden=!a.versions.length}function Ql(){let u=a.selected!==null&&a.selected<Ut()&&!a.follow;Ki.hidden=!u,Ki.textContent=u?t.viewingOlder(a.selected):""}function mo(){Te.hidden=a.versions.length>0||S}function yu(u){return Gd(!!a.run||a.resuming)==="rendering"?t.rendering(u):t.renderStopped(u)}function vu(){!a.loaded||a.loaded.report!==void 0||(tc(),Su())}function ec(){bu(),tc(),Im(),Su(),Lm(),a.tab==="code"&&Mu(),_?.version(a.loaded?.n??null),mo(),a.loaded||yt(null)}function bu(){He.replaceChildren();let u=a.loaded;if(He.hidden=!u?.bodies.length,!!u)for(let v of u.bodies){let T=U("li","body"),D=U("label"),Y=U("input");Y.type="checkbox",Y.checked=!a.hidden.has(v.name),Y.disabled=!v.file,Y.setAttribute("aria-label",t.showBody(v.name)),Y.addEventListener("change",()=>{Y.checked?a.hidden.delete(v.name):a.hidden.add(v.name),m?.setVisible(v.name,Y.checked)});let oe=U("span","swatch");oe.style.background=v.color,D.append(Y,oe,U("span","name",v.name)),T.append(D);let se=[];v.size&&se.push(t.size(...v.size.map(c))),v.volume!==null&&se.push(t.volume(c(v.volume))),v.mass!==null&&se.push(t.mass(c(v.mass))),se.length&&T.append(U("span","meta",se.join(" \xB7 "))),v.watertight===!1&&!v.error&&T.append(U("span","meta error",t.open)),v.error?T.append(U("span","meta error",t.bodyFailed(v.error))):v.file?u.failed.has(v.name)&&T.append(U("span","meta error",t.bodyUnreadable)):T.append(U("span","meta error",t.noStl)),He.append(T)}}function tc(){Ke.replaceChildren();let u=a.loaded;if(!u)return;let v=xc(u.report);Ke.append(U("span","",t.summary(u.n,u.bodies.length,v?.seconds??null))),u.report===void 0&&Ke.append(U("span","muted",yu(u.n))),!S&&u.bodies.some(T=>T.file)&&Ke.append(U("span","muted",t.markHint))}function Im(){je.replaceChildren();let u=a.loaded,v=u?Hu(u.viewFiles):[];if(!v.length){je.append(U("p","muted pad",t.noViews));return}let T=U("div","gallery");for(let D of v){let Y=u.viewFiles.get(D),oe=$l(Y);if(!oe)continue;let se=yc(oe,Y),Ae=U("figure"),re=U("a");re.href=se,re.target="_blank",re.rel="noopener noreferrer";let rt=U("img");rt.src=se,rt.alt=t.viewAlt(D),rt.loading="lazy",rt.decoding="async",re.append(rt),Ae.append(re,U("figcaption","",D)),T.append(Ae)}je.append(T.childElementCount?T:U("p","muted pad",t.noViews))}function nc(u){let v=U("section","check");return v.append(U("h3","",u)),bt.append(v),v}let go=u=>{let v=U("ul");for(let T of u)v.append(U("li","",T));return v};function Su(){bt.replaceChildren();let u=a.loaded;if(!u){bt.append(U("p","muted pad",t.noChecks));return}let v=t.checks,T=nc(v.render),D=xc(u.report);u.report===void 0?T.append(U("p","muted",yu(u.n))):D?(D.seconds!==null&&T.append(U("p","",v.seconds(c(D.seconds)))),u.bodies.length>1&&T.append(D.clashes.length?U("p","error",v.asModelled):U("p","",v.noOverlap)),D.clashes.length&&T.append(go(D.clashes.map(re=>v.clash(re.pair,c(re.volume),re.where)))),D.warnings.length&&(T.append(U("p","",v.warnings(t.languages[or(a.design)]))),T.append(go(D.warnings))),D.echo&&T.append(U("p","muted",v.echo(D.echo)))):T.append(U("p","error",v.unreadable("report.json")));let Y=nc(v.collisions),oe=Vu(u.check);u.check===void 0?Y.append(U("p","muted",v.notRun("check"))):oe?(Y.append(U("p",oe.clashes?"error":"",v.states(c(oe.states),c(oe.clashes),oe.clearance))),oe.findings.length&&Y.append(go(oe.findings.map(re=>v.stateClash(re.pose,re.state,re.pair,c(re.volume))))),oe.more&&Y.append(U("p","muted",v.more(oe.more)))):Y.append(U("p","error",v.unreadable("check.json")));let se=nc(v.print),Ae=Gu(u.print);if(u.print===void 0)se.append(U("p","muted",v.notRun("print")));else if(!Ae)se.append(U("p","error",v.unreadable("print.json")));else{Ae.layout&&Ae.bed&&se.append(U("p","",v.layout(d(Ae.layout),d(Ae.bed)))),Ae.problems.length?(se.append(U("p","error",v.problems)),se.append(go(Ae.problems)),Ae.more&&se.append(U("p","muted",v.more(Ae.more)))):se.append(U("p","",v.noProblems));let re=Ae.slicer;se.append(U("p",re.error?"error":"",`${v.slicer}: ${re.error??re.skipped??v.sliced(re.filament,re.time,re.settings)}`))}}let vs=null;async function Mu(){let u=a.loaded,v=cS(a.design),T=u?.top.get(v);if(!T){vs=null,lt.textContent=u?t.noCode(v):"";return}if(typeof T.size=="number"&&T.size>524288){vs=null,lt.textContent=t.codeTooLarge(v);return}let D=wo(T);if(vs===D)return;vs=D,lt.textContent=t.loading;let Y;try{let oe=await s.read(a.design.thread_id,T.path,{signal:ys(),maxBytes:524288});Y=new TextDecoder().decode(oe)}catch{Y=null}vs===D&&(Y===null&&(vs=null),lt.textContent=Y??t.codeTooLarge(v))}function Lm(){Lt.replaceChildren();let u=a.loaded,v=u?[["",u.top],["views/",u.viewFiles],["print/",u.printFiles]].filter(([,D])=>D.size):[];if(!v.length){Lt.append(U("p","muted pad",t.noFiles));return}let T=U("ul","file-list");for(let[D,Y]of v)for(let oe of[...Y.keys()].sort()){let se=Y.get(oe),Ae=$l(se,{download:!0});if(!Ae)continue;let re=U("li"),rt=U("a","",`${D}${oe}`);rt.href=Ae,rt.download=oe,rt.setAttribute("aria-label",t.download(`${D}${oe}`)),re.append(rt,U("span","muted",g(se.size))),T.append(re)}Lt.append(T.childElementCount?T:U("p","muted pad",t.noFiles))}let ic=new Map,_o=0;async function sc(u,v){let T={design_id:u.id,limit:iS};return v!==null&&(T.before_seq=v),sd(await Ct("messages",T))}async function dr({older:u=!1,quiet:v=!1}={}){let T=a.design;if(!T||u&&(a.loadingOlder||!a.history.hasMore))return!1;let D=`${T.id}:${u?"older":"newest"}`,Y=(ic.get(D)??0)+1;ic.set(D,Y);let oe=()=>a.design===T&&ic.get(D)===Y;u&&(a.loadingOlder=!0,pi());try{let se=[];if(u)se.push(await sc(T,a.history.before));else{let Ae=a.history.source==="feed"?Sc(a.history.rows):null,re=await sc(T,null);se.push(re);let rt=re.messages.length;for(;oe()&&se.length<sS&&od(re,Ae,rt);)re=await sc(T,re.next_before_seq),se.push(re),rt+=re.messages.length}return oe()?(Dm(se,u),nt.hidden=!0,!0):!1}catch{return!oe()||i.aborted||v||(Pt.dataset.older=String(u),nt.hidden=!1),!1}finally{u&&a.design===T&&(a.loadingOlder=!1,pi())}}function Dm(u,v){let T=a.history.source==="feed",D=a.history.rows;for(let Ae of u)D=rd(D,Ae.messages).rows;let Y=u[u.length-1],oe=Sc(D)!==null,se={...a.history,rows:D,source:oe?"feed":"checkpoint"};v||oe&&!T?(se.hasMore=Y.source==="feed"&&Y.has_more,se.before=se.hasMore?Y.next_before_seq:null):oe||(se.hasMore=!1,se.before=null),a.history=se,Om(),pi()}function Nm(){w(_o),_o=x(()=>dr({quiet:!0}),rS)}let Um=u=>Mc(u,Dc(u.state),Fo(u.state),a.history.rows);function Om(){let u=a.finished;u&&(ad(u,[...u.state.messages.keys()],Dc(u.state),Fo(u.state),a.history.rows)||(a.finished=null))}let fr=0;function Fm(){fr||(fr=requestAnimationFrame(()=>{fr=0,pi()}))}let rc=({body:u,point:v})=>t.marked(String(u),...v.map(c)),wu=(u,v)=>v?`${u}: ${v}`:String(u);function oc(u,v,T=[],{model:D="",cut:Y=!1}={}){let oe=U("div",`msg ${u}`),se=u==="user"?t.you:t.assistant;oe.append(U("div","who",D?`${se} \xB7 ${D}`:se)),v&&oe.append(U("div","text",v)),Y&&oe.append(U("div","muted cut",t.shortened));for(let Ae of T)oe.append(U("span","chip",Ae));return oe}function Bm(u){if(id(u)){let T=String(u.text??"");if(!T.trim())return null;let D=U("div","msg assistant question");return D.append(U("div","who",t.asks)),D.append(U("div","text",T)),u.truncated===!0&&D.append(U("div","muted cut",t.shortened)),D}if(u.role==="tool"){let T=String(u.text??"");if(!T.trim())return null;let D=U("details","msg tool");return D.append(U("summary","",t.toolResult(String(u.tool_name??""))),U("pre","",T)),D}let v=(Array.isArray(u.tool_calls)?u.tool_calls:[]).map(T=>wu(String(T?.name??""),String(T?.summary??"")));if(u.role==="user"&&Array.isArray(u.files))for(let T of u.files)typeof T=="string"&&T&&v.push(t.attached(T));return u.role==="user"&&jn(u.pick)&&v.push(rc(u.pick)),!u.text&&!v.length?null:oc(u.role,String(u.text??""),v,{model:u.role==="assistant"&&typeof u.model=="string"?u.model:"",cut:u.truncated===!0})}let bs=new Map,pr=[];function Au(){$e.replaceChildren(),bs.clear(),pr=[]}function km(){let u=a.history.rows,v=u.map(_r);if(v.length===pr.length&&v.every((Y,oe)=>Y===pr[oe]))return;let T=new Set(v);for(let Y of pr)T.has(Y)||(bs.get(Y)?.remove(),bs.delete(Y));let D=null;for(let Y=u.length-1;Y>=0;Y--){let oe=v[Y];if(bs.has(oe)){D=bs.get(oe)??D;continue}let se=Bm(u[Y]);bs.set(oe,se),se&&($e.insertBefore(se,D),D=se)}pr=v}function zm(){for(let u of $e.children)if(u.offsetTop+u.offsetHeight>he.scrollTop)return u;return null}function Vm(){let u=[],v=a.run??a.finished;if(v){let T=Um(v);T.prompt&&u.push(oc("user",T.prompt));for(let D of T.assistant)u.push(oc("assistant",D.text));for(let D of T.calls)u.push(U("span",D.done?"chip done":"chip",wu(D.name,D.summary)));a.run&&u.push(U("div","working",t.working))}a.note&&u.push(U("div","working note",a.note)),!$e.childElementCount&&!u.length&&u.push(U("p","muted",[t.noMessages(t.languages[or(a.design)]),_?t.editor.orDraw:""].join(" "))),Ee.replaceChildren(...u)}function pi(){let u=a.stick||he.scrollHeight-he.scrollTop-he.clientHeight<40;a.stick=!1;let v=u?null:zm(),T=v?.offsetTop??0;Fe.hidden=!a.history.hasMore,Fe.disabled=a.loadingOlder,Fe.textContent=a.loadingOlder?t.loadingEarlier:t.showEarlier,he.setAttribute("aria-busy",String(!!a.run||a.loadingOlder)),km(),Vm(),u?he.scrollTop=he.scrollHeight:v?.isConnected&&(he.scrollTop+=v.offsetTop-T)}hn.addEventListener("submit",u=>{u.preventDefault(),Eu()}),Qt.addEventListener("keydown",u=>{u.key==="Enter"&&!u.shiftKey&&!u.isComposing&&(u.preventDefault(),Eu())});async function Eu(){let u=Qt.value.trim(),v=a.attachments;if(!u&&!v.length||a.run||a.uploading||!a.design)return;let T=u||t.attachedOnly,D=a.design;a.note=null;let Y=await Wm(D,v);if(!Y||a.design!==D)return;let oe=a.selected!==null?{viewing:a.selected,newest:Ut()}:{},se=a.pick,Ae=cu(),re=Y.map(Jt=>t.attached(Jt.filename));se&&re.push(rc(se));let rt=Ut(),ht;try{ht=await gu(D)}catch{a.design===D&&ke(G,t.errors.edits);return}if(a.design!==D)return;await Ru({design_id:D.id,text:T,...oe,...Ae,...Y.length?{files:Y}:{},...se?{pick:se}:{},...ht?{edited:ht.edited}:{}},re.length?`${T}

${re.join("  ")}`:T)&&(ht&&_?.keep(ht.taken,rt),Qt.value="",lc(),a.pick===se&&Ss(null),Bn=Ao(Ae.context)??Bn)}function Ss(u){a.pick=u,m?.mark(u),Tu()}function Tu(){if(a.narrow&&a.phone==="preview"?ve.append(Qn):hn.insertBefore(Qn,Qt),Qn.hidden=!a.pick,!a.pick){Qn.replaceChildren();return}let u=Mt("\xD7",()=>{Ss(null),(a.narrow&&a.phone==="preview"||Qt.disabled?ve:Qt).focus()},"icon");u.setAttribute("aria-label",t.removeMark(a.pick.body)),Qn.replaceChildren(U("span","target"),U("span","name",rc(a.pick)),u)}let Gm={decode:u=>createImageBitmap(u,{imageOrientation:"from-image"}),async encode(u,v,T){let D=typeof OffscreenCanvas=="function"?new OffscreenCanvas(v,T):Object.assign(document.createElement("canvas"),{width:v,height:T}),Y=D.getContext("2d");return Y.fillStyle="#fff",Y.fillRect(0,0,v,T),Y.drawImage(u,0,0,v,T),D.convertToBlob?D.convertToBlob({type:"image/jpeg",quality:.85}):new Promise((oe,se)=>D.toBlob(Ae=>Ae?oe(Ae):se(new Error("encode")),"image/jpeg",.85))}};async function ac(u){if(!r||!a.design)return;let v=a.design,{files:T,refused:D}=qu(a.attachments.map(Y=>Y.source),u);ke(G,D?t.errors.attachRefused(4):null);for(let Y of T){let oe;try{oe=await Yu(Y,Gm)}catch{a.design===v&&ke(G,t.errors.unreadable(Y.name));continue}if(i.aborted||a.design!==v)return;if(a.attachments.length>=4)break;a.attachments.push({source:Y,file:oe,url:URL.createObjectURL(oe),stored:null})}xo()}function Hm(u){URL.revokeObjectURL(u.url),a.attachments=a.attachments.filter(v=>v!==u),xo(),Qt.focus()}function lc(){for(let u of a.attachments)URL.revokeObjectURL(u.url);a.attachments=[],xo()}function xo(){kn.replaceChildren(...a.attachments.map(u=>{let v=U("li","attachment"),T=U("img");T.src=u.url,T.alt="";let D=Mt("\xD7",()=>Hm(u),"icon");return D.setAttribute("aria-label",t.removeAttachment(u.file.name)),D.disabled=a.uploading||!!a.run,v.append(T,U("span","name",u.file.name),U("span","muted",g(u.file.size)),D),v})),kn.hidden=!a.attachments.length,Qi.disabled=a.uploading||!!a.run||a.attachments.length>=4}async function Wm(u,v){let T=v.filter(D=>!D.stored);if(T.length){if(!r||!ln.test(u.thread_id??""))return ke(G,t.errors.attach),null;a.uploading=!0,ts();try{let D=await r.put(u.thread_id,T.map(Y=>Y.file));if(!Array.isArray(D)||D.length!==T.length)throw new Error("upload");T.forEach((Y,oe)=>{let{filename:se,size:Ae}=D[oe]??{};if(typeof se!="string"||!Number.isInteger(Ae))throw new Error("upload");Y.stored={filename:se,size:Ae}})}catch{return!i.aborted&&a.design===u&&ke(G,t.errors.attach),null}finally{a.uploading=!1,ts()}}return v.map(D=>D.stored)}function cc(){let u=a.steps,v=Number.isInteger(a.design?.steps)?a.design.steps:u.default;pe.min=String(u.min),pe.max=String(u.max),pe.value=String(v),pe.removeAttribute("aria-invalid"),Q.title=t.stepsHelp(bc(v))}async function Xm(){let u=a.design;if(!u)return;let v=To(pe.value,a.steps);if(v===null){pe.setAttribute("aria-invalid","true"),ke(G,t.stepsInvalid(a.steps.min,a.steps.max));return}let T=Number.isInteger(u.steps)?u.steps:a.steps.default;if(v===T){cc();return}pe.disabled=!0;try{let D=await Ct("set_steps",{design_id:u.id,steps:v===a.steps.default?null:v});if(a.design!==u)return;D?.design&&(a.design={...u,steps:D.design.steps}),ke(G,null)}catch(D){a.design===u&&Xt(G,D)}finally{pe.disabled=!1,a.design===u&&cc()}}function ts(){let u=!!a.run;Pi.disabled=u||a.uploading||!a.design,_s.hidden=!u,Qt.disabled=u||a.uploading,ne.textContent=a.uploading?t.uploading:u?t.working:"",_?.setRunning(u||a.uploading),xo(),vu()}async function Ru(u,v){if(a.run)return!1;ke(G,null);let T;try{T=await Ct("prompt",u)}catch(D){return Xt(G,D),!1}return!ln.test(T?.run_id??"")||!ln.test(T?.thread_id??"")?(ke(G,t.errors.action),!1):(a.stick=!0,Pu(T.run_id,T.thread_id,"prompt",v),!0)}function Cu(){a.run&&(a.run.controller.abort(),a.run=null)}async function $m(){let u=a.run;if(u){u.stopped=!0;try{await Ct("cancel",{design_id:a.design.id,run_id:u.id})}catch(v){Xt(G,v)}}}async function qm(){let u=a.design,v=u?.run_id;if(!u||a.run)return;if(!v||!ln.test(v)){let oe=a.lastRun;if(!oe)return;let se=null,Ae=null;try{se=await Ct("run_status",{design_id:u.id,run_id:oe.id})}catch(re){Ae=i.aborted?null:Nt(re)?.notice}if(a.design!==u||a.run)return;if(Ae){ke(G,Ae);return}if(jn(se)&&ou.has(se.status))return;dc({id:oe.id,startedAt:jn(se)?se.started_at:null,stopReason:jn(se)?se.stop_reason:null}).catch(()=>{});return}let T=null,D=!1,Y=null;try{T=await Ct("run_status",{design_id:u.id,run_id:v})}catch(oe){let se=i.aborted?{notice:null}:Nt(oe);D=!se,Y=se?.notice??null}if(a.design===u&&(a.resuming=!1,!a.run)){if(D||T&&ou.has(T.status)){Pu(v,u.thread_id,"resume");return}vu(),Y&&ke(G,Y),jn(T)&&dc({id:v,startedAt:T.started_at,stopReason:T.stop_reason}).catch(()=>{})}}async function Pu(u,v,T,D=null){let Y=new AbortController,oe=()=>Y.abort();i.addEventListener("abort",oe,{once:!0});let se={id:u,kind:T,prompt:D,designId:a.design.id,controller:Y,state:$d(),usersBefore:ld(a.history.rows),newestBefore:Ut(),results:0,streamed:!1,stopped:!1,startedAt:null,stopReason:null,lostNotice:null,ended:null};if(a.run=se,a.finished=null,uc(),ts(),pi(),e.joinRunStream)try{for await(let Ae of e.joinRunStream(v,u,{signal:Y.signal}))if(se.streamed=!0,Zd(se.state,Ae),Ym(se),se.state.ended)break}catch{if(Y.signal.aborted)return;se.streamed&&ke(G,t.errors.stream,"info")}Y.signal.aborted||(await Zm(se),!Y.signal.aborted&&(i.removeEventListener("abort",oe),await Km(se)))}function Ym(u){if(a.run!==u)return;Fm();let v=u.state.results.size;v!==u.results&&(u.results=v,_u(),Nm())}async function Zm(u){for(;!u.controller.signal.aborted;){let v=null;try{v=await Ct("run_status",{design_id:u.designId,run_id:u.id})}catch(T){if(i.aborted)return;let D=Nt(T);if(D){u.lostNotice=D.notice;return}}if(jn(v)&&(Jm(u,v),!ou.has(v.status))){let T=v.log_full;typeof T=="boolean"&&a.design?.id===u.designId&&(a.logFull=T,po()),u.ended={status:v.status,error:v.error,stopReason:v.stop_reason},(v.status==="error"||v.status==="interrupted")&&(u.state.error=v.status);return}(!u.streamed||!u.state.ended)&&_u(0),await new Promise(T=>x(T,Jb))}}function Jm(u,v){si(v.started_at)!==null&&(u.startedAt=v.started_at,a.design?.id===u.designId&&(a.lastRun={id:u.id,started_at:v.started_at})),u.stopReason=fn(v.stop_reason)||null}async function Km(u){if(a.run!==u)return;a.run=null,a.finished=u,u.controller.abort(),w(Zl),w(_o),ts(),pi();let v=Iu(u,0);Yl=u;try{await Kl()}catch{}finally{Yl=null}if(a.design?.id===u.designId&&_?.ended(),a.design?.id!==u.designId){await v;return}if(u.lostNotice){ke(G,u.lostNotice),pi(),await v;return}let T=u.ended?Nd({...u.ended,made:Ut()>(u.newestBefore??0)},t.runEnded):[];T.length?ke(G,T):u.state.error&&ke(G,u.state.error==="error"?t.runEnded.error:String(u.state.error)),!u.state.error&&Jd(Fo(u.state))?a.note=t.waitingForAnswer:Dd(u,Ut())&&(a.note=t.noNewVersion),pi(),dc({id:u.id,startedAt:u.startedAt,stopReason:u.stopReason}).catch(()=>{}),await v}let hc=0;function jm(u){return jn(u)&&ln.test(u.id??"")&&si(u.started_at)!==null?{id:u.id,started_at:u.started_at}:null}function uc(){hc+=1,a.outcome=null,yo()}async function dc(u){let v=++hc;a.outcome=null,yo();let T=a.design,D=u.startedAt??(a.lastRun?.id===u.id?a.lastRun.started_at:null);if(!T||!s||a.run||!ln.test(T.thread_id??"")||si(D)===null)return;let Y=()=>v===hc&&a.design===T&&!a.run&&!i.aborted,oe=[],se=null,Ae=null;try{oe=Mo(await es(a.folder)??[]),se=oe.length?oe[oe.length-1]:null,se!==null&&(Ae=await es(`${a.folder}/v${se}`)??[])}catch{return}if(!Y()||Ud({newestEntries:Ae,startedAt:D})!=="none")return;let re={newest:se,stopReason:fn(u.stopReason)||null,files:[],strays:[],added:null,truncated:!1,failed:!1};try{let rt=await Vd(es,{skip:Bd({folder:a.folder,newest:se,shown:a.selected,startedAt:D})});re.files=Od(rt.entries,D),re.strays=Fd(re.files,a.folder),re.truncated=rt.truncated,!re.truncated&&!re.strays.length&&(re.added=kd(re.files,a.folder,oe))}catch{re.failed=!0}Y()&&(a.outcome=re,yo(),a.narrow&&a.phone!=="preview"&&(xe.hidden=!1))}function yo(){let u=a.outcome;if(W.replaceChildren(),W.hidden=!u,!u)return;let v=t.lastRun;W.className=u.added?"notice outcome added":"notice outcome";let T=a.selected??u.newest;W.append(U("strong","",u.added?v.added(u.added):v.none(a.folder,T))),u.stopReason&&W.append(U("p","",v.stopped(u.stopReason)));for(let D of u.strays)W.append(U("p","",v.stray(D.folder,D.n)));if(u.failed){W.append(U("p","",v.unlisted));return}if(!u.files.length)W.append(U("p","",v.wroteNothing));else{u.added||W.append(U("p","",v.wrote));let D=U("ul");for(let Y of u.files.slice(0,Oo)){let oe=Y.path.slice(yr.length+1),se=U("li"),Ae=$l(Y,{download:!0});if(Ae){let re=U("a","",oe);re.href=Ae,re.download=Y.name,re.setAttribute("aria-label",t.download(oe)),se.append(re)}else se.append(oe);typeof Y.size=="number"&&se.append(" ",U("span","muted",g(Y.size))),D.append(se)}u.files.length>Oo&&D.append(U("li","muted",v.more(u.files.length-Oo))),W.append(D)}u.truncated&&W.append(U("p","muted",v.partial))}async function Iu(u,v){!await dr()||a.finished!==u||v+1>=oS||(await new Promise(D=>x(D,aS)),a.finished===u&&a.design?.id===u.designId&&await Iu(u,v+1))}return xs(),function(){Cu(),fo(),E.clear(),p?.abort(),a.library.job&&(a.library.job.cancelled=!0);for(let v of R)clearTimeout(v);R.clear();for(let v of uo)URL.revokeObjectURL(v);uo.clear();for(let v of a.attachments)URL.revokeObjectURL(v.url);a.attachments=[],fr&&cancelAnimationFrame(fr),hr.disconnect(),m?.dispose(),m=null;try{un?.dispose()}catch{}un=null,Wl.clear(),L?.dispose(),L=null,M.clear(),I.clear(),n.replaceChildren()}}export{xE as mountPage};
/*! Bundled license information:

three/build/three.core.js:
three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2026 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
