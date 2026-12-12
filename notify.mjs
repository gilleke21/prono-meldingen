import webpush from 'web-push';
const DB='https://pronostiek-sk-munkzwalm-default-rtdb.firebaseio.com';
webpush.setVapidDetails('mailto:pronostiek@example.com',process.env.VAPID_PUBLIC,process.env.VAPID_PRIVATE);
const get=async p=>{const r=await fetch(`${DB}/${p}.json`);if(!r.ok)throw new Error(p+' '+r.status);return r.json();};
const patch=(p,o)=>fetch(`${DB}/${p}.json`,{method:'PATCH',body:JSON.stringify(o)});
const del=p=>fetch(`${DB}/${p}.json`,{method:'DELETE'});
const off=ts=>{const x=new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Brussels',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}).formatToParts(new Date(ts));const g=t=>+x.find(i=>i.type===t).value;return Date.UTC(g('year'),g('month')-1,g('day'),g('hour'),g('minute'))-ts;};
const be=s=>{if(!s)return null;const[d,t]=s.split('T');const[y,mo,da]=d.split('-').map(Number);const[h,mi]=(t||'00:00').split(':').map(Number);const g=Date.UTC(y,mo-1,da,h,mi);return g-off(g);};
const fmt=ts=>new Date(ts).toLocaleString('nl-BE',{timeZone:'Europe/Brussels',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});

const weeks=await get('weeks')||{},subm=await get('submitted')||{},subs=await get('push/subs')||{};
let sent=await get('push/sent');const first=sent===null;sent=sent||{};
const now=Date.now(),mark={},jobs=[];
const done=(k,silent)=>{mark[k]=now;sent[k]=now;};
for(const[id,w]of Object.entries(weeks)){
  const open=be(w.openDate),dl=be(w.deadline),ms=Object.values(w.matches||{});
  const started=!open||now>=open,live=started&&(!dl||now<dl);
  let openDue=false;
  if(live&&!sent[id+'_open']){if(first)done(id+'_open');else{openDue=true;done(id+'_open');jobs.push({to:'all',title:'Speeldag open ⚽',body:`${w.name} staat open. Vul je pronostiek in!`,tag:id+'_open'});}}
  if(live&&dl){
    const due=[[24,'r24'],[3,'r3']].filter(([h,t])=>now>=dl-h*36e5&&!sent[id+'_'+t]);
    due.forEach(([h,t],i)=>{done(id+'_'+t);if(i===due.length-1&&!openDue)jobs.push({to:'missing',wid:id,title:'Vergeet je prono niet! ⏰',body:`${w.name}: deadline ${fmt(dl)}. Je hebt nog niet ingediend.`,tag:id+'_'+t});});
  }
  if(ms.length&&ms.every(m=>m.res)&&!sent[id+'_done']){done(id+'_done');if(!first)jobs.push({to:'all',title:'Speeldag verbeterd ✅',body:`De uitslagen en punten van ${w.name} staan klaar.`,tag:id+'_done'});}
}
for(const j of jobs){
  for(const[key,e]of Object.entries(subs)){
    if(j.to==='missing'&&subm[e.uk+'_'+j.wid])continue;
    try{await webpush.sendNotification(e.s,JSON.stringify(j),{TTL:6*3600});}
    catch(err){if(err.statusCode===404||err.statusCode===410)await del('push/subs/'+key);else console.log('fout',err.statusCode);}
  }
}
if(first)mark._init=now;
if(Object.keys(mark).length)await patch('push/sent',mark);
console.log('klaar, meldingen:',jobs.length);
