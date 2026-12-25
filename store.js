// Keeps everything on this device in IndexedDB, behind the small document API the app uses.
{
const open=new Promise((ok,no)=>{const r=indexedDB.open('five-cards',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const run=async(mode,f)=>{const d=await open;return new Promise((ok,no)=>{const t=d.transaction('docs',mode),q=f(t.objectStore('docs'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
const subs=[],docs=new Map(),copy=v=>JSON.parse(JSON.stringify(v));
const snap=c=>({metadata:{fromCache:false},docs:[...docs].filter(([k])=>k.startsWith(c+'/')).map(([k,v])=>({id:k.slice(c.length+1),data:()=>v}))});
const fire=c=>subs.forEach(([n,f])=>{if(n===c)f(snap(n))});
const ready=(async()=>{const [keys,vals]=[await run('readonly',s=>s.getAllKeys()),await run('readonly',s=>s.getAll())];keys.forEach((k,i)=>docs.set(k,vals[i]));navigator.storage?.persist?.().catch(()=>{});
  return {
    doc:p=>({get:async()=>({exists:docs.has(p),metadata:{fromCache:false},data:()=>docs.get(p)}),
      set:async v=>{v=copy(v);await run('readwrite',s=>s.put(v,p));docs.set(p,v);fire(p.split('/')[0])},
      delete:async()=>{await run('readwrite',s=>s.delete(p));docs.delete(p);fire(p.split('/')[0])}}),
    collection:c=>({onSnapshot:f=>{subs.push([c,f]);f(snap(c))}}),
    dump:()=>copy(Object.fromEntries(docs)),
    load:async all=>{const e=Object.entries(all);await run('readwrite',s=>{for(const [k,v] of e)s.put(v,k)});for(const [k,v] of e)docs.set(k,v);for(const c of new Set(e.map(([k])=>k.split('/')[0])))fire(c)}
  };
})();
ready.catch(()=>{});
window.claude={use:n=>n==='db'?ready:Promise.resolve(null)};
}
