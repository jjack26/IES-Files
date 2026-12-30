const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync('../src/index.html','utf8').replace('<script src="ies.js"></script>','<script>'+fs.readFileSync('../src/ies.js','utf8')+'</script>');
const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>{if(!/getContext|Not implemented/.test(e.message))errs.push(e.message+' '+(e.detail&&e.detail.stack||''))});vc.on('warn',m=>errs.push('warn '+m));
const ies4=fs.readFileSync('./LBL4_test.ies','utf8');
const spy=fs.readFileSync('./spy_w_500.ies','utf8');const ies8=ies4.replace('LBL4 LP840','LBL8 LP840').replace('1 1 0.33 4 0','1 1 0.33 8 0');
// fake db
const DATA=new Map();const subs=[];
const notify=()=>setTimeout(()=>subs.forEach(s=>s()),5);
const snapDoc=(p)=>({exists:DATA.has(p),data:()=>DATA.get(p),id:p.split('/').pop()});
function docRef(p){return{set:async v=>{DATA.set(p,JSON.parse(JSON.stringify(v)));notify()},get:async()=>snapDoc(p),delete:async()=>{DATA.delete(p);notify()},
 onSnapshot:(f)=>{const s=()=>f(snapDoc(p));subs.push(s);s();},collection:(c)=>colRef(p+'/'+c)}}
function colRef(p){return{doc:(id)=>docRef(p+'/'+id),onSnapshot:(f)=>{const s=()=>{const docs=[...DATA.keys()].filter(k=>k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/')).map(k=>({id:k.split('/').pop(),data:()=>DATA.get(k)}));f({docs,metadata:{fromCache:false}})};subs.push(s);s();}}}
const fired=[];let mode={};
const dom=new JSDOM(html,{runScripts:'dangerously',virtualConsole:vc,url:'https://example.test/',pretendToBeVisual:true,beforeParse(w){
 w.ResizeObserver=class{observe(){}};w.Element.prototype.scrollIntoView=function(){};w.TextDecoder=TextDecoder;w.TextEncoder=TextEncoder;w.CSS={escape:s=>s};
 w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};w.matchMedia=()=>({matches:false});w.createImageBitmap=async()=>{throw 1};
 const assets={upload:async()=>({id:'a'.repeat(32),url:'/_blob/x'}),url:()=>'/_blob/x'};
 const sample=async()=>({text:'{"product_page":null,"ies_download":null}',sources:[]});
 sample.limits=async()=>({images:{maxCount:5},webSearch:{}});
 sample.json=async()=>({rows_seen:3,fixtures:[
  {type:'A1',manufacturer:'Lithonia Lighting',catalog:'LBL8 LP840',length_ft:8,cct:'4000K',missing:[],confidence:'high'},
  {type:'A2',manufacturer:'Lithonia Lighting',catalog:'LBL8 LP840',length_ft:8,cct:'4000K',missing:[],confidence:'high'},
  {type:'LT-02',manufacturer:'Delta Light',catalog:'414 31 811 922 W',description:'SPY TRIMLESS 92733 B trimless semi-recessed rotational downlight, white',lumens:530,watts:12,missing:[],confidence:'high'},
  {type:'L4',manufacturer:'Mark Architectural Lighting',catalog:'SLOT 1 Recessed',length_ft:24,cct:'3500K',missing:[],confidence:'high'}]});
 const mcp={listTools:async()=>({servers:[{server:'Claude Code Remote',authStatus:'ok',tools:['create_trigger','fire_trigger','list_triggers','list_environments'].map(n=>({name:n,description:''}))}]}),
  callTool:async(s,t,i)=>{ if(t==='list_environments')return{payload:{environments:[{environment_id:'env_pc',name:'JonathanJ',kind:'bridge',state:'active'},{environment_id:'env_open',name:'Open web',kind:'anthropic_cloud',state:'active'}]}};
   if(t==='create_trigger'){mode.created=i;return{payload:{trigger:{id:'trig_abc'}}}}
   if(t==='fire_trigger'){fired.push(i);return{payload:{ok:true}}}
   if(t==='update_trigger'){mode.updated=i;return{payload:{ok:true}}}
   if(t==='list_triggers')return{payload:{data:[{id:'trig_abc',last_run:mode.lastRun}]}};
   throw {code:'bad_request'} }};
 const db={doc:p=>docRef(p)};const user={id:async()=>'u1'};
 w.claude={use:async n=>({sample,assets,mcp,db,user})[n]||null};
}});
const w=dom.window,d=w.document;const tick=(ms=80)=>new Promise(r=>setTimeout(r,ms));const T=s=>s.replace(/\s+/g,' ');
const setv=(id,v,ev='change')=>{const e=d.getElementById(id);e.value=v;e.dispatchEvent(new w.Event(ev,{bubbles:true}));};
const inbox=(id,v)=>{DATA.set('data/users/u1/settings/inbox/'+id,v);notify()};
(async()=>{
 await tick(300);setv('sector','Business');await tick();setv('projName','Warehouse 121');await tick(200);
 d.getElementById('src').value='schedule';d.getElementById('extract').click();await tick(900);
 // add all pending
 const all=[...d.querySelectorAll('#pending button')].find(b=>/^All|Add all/i.test(b.textContent.trim()));
 if(all){all.click()}else{[...d.querySelectorAll('#pending button')].filter(b=>/^Add/.test(b.textContent.trim())).forEach(b=>b.click())}
 await tick(600);
 console.log('LIB:',T(d.getElementById('lib').tBodies[0].textContent).slice(0,200));
 console.log('CLOUD1:',T(d.getElementById('cloudBox').textContent));
 console.log('env opts:',[...d.querySelectorAll('#cloudEnv option')].map(o=>o.textContent).join(' | '));
 setv('cloudEnv','env_open');d.getElementById('cloudSetup').click();await tick(300);
 console.log('prompt has browser:',/headless browser/.test(mode.created.prompt),'visual-3d:',/visual-3d/.test(mode.created.prompt));console.log('created env:',mode.created.environment_id,'fresh:',mode.created.create_new_session_on_fire,'prompt has db_write:',/db_write/.test(mode.created.prompt));
 console.log('CLOUD2:',T(d.getElementById('cloudBox').textContent).slice(0,220));
 d.getElementById('cloudGo').click();await tick(300);
 const job=JSON.parse(fired[0].text);console.log('fired trig:',fired[0].trigger_id,'fixtures:',job.fixtures.map(f=>f.type+':'+f.lenFt).join(','),'uid:',job.uid,'slug ok:',job.slug.length===36);
 console.log('CLOUD3:',T(d.getElementById('cloudBox').textContent).slice(0,260));
 // status before any write back, run finished
 mode.lastRun={status:'ROUTINE_RUN_STATUS_RUNNING',fired_at:new Date().toISOString()};
 d.getElementById('cloudCheck').click();await tick(200);console.log('CHECK running:',T(d.getElementById('cloudBox').textContent).match(/The cloud run is [a-z]+/)?.[0]);
 const fid=t=>job.fixtures.find(f=>f.type===t).fid;
 inbox(job.job+'_start',{kind:'start',job:job.job,net:'ok'});await tick(300);
 inbox(job.job+'_'+fid('A1'),{kind:'fixture',job:job.job,fid:fid('A1'),status:'found',reason:'',page:'https://maker.example.com/lbl8',iesUrl:'https://maker.example.com/LBL8.ies',ies:{name:'LBL8.ies',text:ies8}});
 inbox(job.job+'_'+fid('A1')+'_img',{kind:'image',job:job.job,fid:fid('A1'),mime:'image/jpeg',b64:Buffer.from([0xFF,0xD8,0xFF,0xE0,1,2,3]).toString('base64'),url:'https://maker.example.com/a.jpg'});
 inbox(job.job+'_'+fid('A2'),{kind:'fixture',job:job.job,fid:fid('A2'),status:'held',reason:'Only a 4 ft file is offered.',page:'https://maker.example.com/lbl4',iesUrl:'',ies:{name:'LBL4.ies',text:ies4}});
 inbox(job.job+'_'+fid('L4'),{kind:'fixture',job:job.job,fid:fid('L4'),status:'not_found',reason:'The maker only lists 4 ft files; ask Mark for a 24 ft run file.',page:'https://www.acuitybrands.com/x',ies:null});
 inbox(job.job+'_'+fid('LT-02'),{kind:'fixture',job:job.job,fid:fid('LT-02'),status:'found',reason:'',page:'https://deltalight.com/x',iesUrl:'https://deltalight.com/asset/file/abc',ies:{name:'SPY-9-2733-W-500.ies',text:spy}});
 inbox(job.job+'_done',{kind:'done',job:job.job,lines:[]});
 inbox('jold_x',{kind:'fixture',job:'jold',fid:'nope'});
 await tick(1500);
 console.log('LIB2:',T(d.getElementById('lib').tBodies[0].textContent).slice(0,400));
 console.log('CLOUD4:',T(d.getElementById('cloudBox').textContent));
 console.log('inbox left:',[...DATA.keys()].filter(k=>k.includes('/inbox/')).length);
 const fx=k=>DATA.get('data/users/u1/settings/fixtures/'+fid(k));
 console.log('A1 ies:',!!fx('A1').ies,'photo:',!!fx('A1').photo,'notes:',fx('A1').auto.notes.join(' / '));
 console.log('A2 ies:',!!fx('A2').ies,'notes:',fx('A2').auto.notes.join(' / '));
 console.log('LT-02 ies:',!!fx('LT-02').ies,'notes:',fx('LT-02').auto.notes.join(' / '));
 console.log('L4 page:',fx('L4').links?.page,'notes:',fx('L4').auto.notes.join(' / '));
 // second run: nothing written back
 console.log('go disabled with none needed?',d.getElementById('cloudGo').disabled, T(d.getElementById('cloudGo').textContent));
 {const k='data/users/u1/settings';const v=DATA.get(k);v.cloud={...v.cloud,pv:1};DATA.set(k,v);notify();await tick(200);}
 d.getElementById('cloudGo').click();await tick(400);console.log('old routine updated:',!!mode.updated&&mode.updated.trigger_id,'new pv:',DATA.get('data/users/u1/settings').cloud.pv);const job2=JSON.parse(fired[1].text);console.log('run2 fixtures:',job2.fixtures.map(f=>f.type).join(','));
 mode.lastRun={status:'ROUTINE_RUN_STATUS_SUCCEEDED',fired_at:new Date(Date.now()+1000).toISOString()};
 d.getElementById('cloudCheck').click();await tick(300);console.log('CHECK no write:',T(d.getElementById('cloudBox').textContent).match(/The cloud run finished[^.]*\./)?.[0]);
 console.log('ERRS:',errs.join('\n')||'none');process.exit(0);
})();
