// Re-check of a held cloud file on page open (LT-02 real data).
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync('../src/index.html','utf8').replace('<script src="ies.js"></script>','<script>'+fs.readFileSync('../src/ies.js','utf8')+'</script>');
const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>{if(!/getContext|Not implemented/.test(e.message))errs.push(e.message)});
const spy=fs.readFileSync('./spy_w_500.ies','utf8');
const DATA=new Map();const subs=[];const notify=()=>setTimeout(()=>subs.forEach(s=>s()),5);
const B='data/users/u1/settings';
DATA.set(B,{active:'p1',sector:'Health/Community',tpl:'{type}'});
DATA.set(B+'/projects/p1',{name:'Clinic',sector:'Health/Community',created:1});
DATA.set(B+'/fixtures/f2',{pid:'p1',type:'LT-02',mfr:'Delta Light',cat:'414 31 811 922 W',desc:'SPY TRIMLESS 92733 B trimless semi-recessed rotational downlight, white',lumens:530,watts:12,lenFt:null,held:{name:'SPY-9-2733-W-500.ies',why:'x'},auto:{at:'2026-12-30',via:'cloud',notes:['held']},created:1});
DATA.set(B+'/ies/h_f2',{name:'SPY-9-2733-W-500.ies',text:spy});
const snapDoc=(p)=>({exists:DATA.has(p),data:()=>DATA.get(p),id:p.split('/').pop()});
function docRef(p){return{set:async v=>{DATA.set(p,JSON.parse(JSON.stringify(v)));notify()},get:async()=>snapDoc(p),delete:async()=>{DATA.delete(p);notify()},onSnapshot:(f)=>{const s=()=>f(snapDoc(p));subs.push(s);s();},collection:(c)=>colRef(p+'/'+c)}}
function colRef(p){return{doc:(id)=>docRef(p+'/'+id),onSnapshot:(f)=>{const s=()=>{const docs=[...DATA.keys()].filter(k=>k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/')).map(k=>({id:k.split('/').pop(),data:()=>DATA.get(k)}));f({docs,metadata:{fromCache:false}})};subs.push(s);s();}}}
new JSDOM(html,{runScripts:'dangerously',virtualConsole:vc,url:'https://example.test/',pretendToBeVisual:true,beforeParse(w){
 w.ResizeObserver=class{observe(){}};w.Element.prototype.scrollIntoView=function(){};w.TextDecoder=TextDecoder;w.CSS={escape:s=>s};w.matchMedia=()=>({matches:false});
 w.claude={use:async n=>({db:{doc:p=>docRef(p)},user:{id:async()=>'u1'}})[n]||null};}});
setTimeout(()=>{const f=DATA.get(B+'/fixtures/f2');console.log('LT-02 attached on open:',!!f.ies,'held cleared:',f.held,'note:',f.auto.notes[0],'held doc left:',DATA.has(B+'/ies/h_f2'),'ies doc:',DATA.get(B+'/ies/f2')?.name);console.log('ERRS:',errs.join('\n')||'none');process.exit(0)},1500);
