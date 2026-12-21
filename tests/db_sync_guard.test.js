// Data sync must not redraw for nothing and must not bring back an old value over a fresh save.
// (Order stage «تحديد كمشحون» used to jump back / the page redrew every 2 minutes even when nothing changed.)
const fs=require('fs'),path=require('path');
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m))};
global.document={addEventListener(){},visibilityState:'hidden'};global.window={addEventListener(){}};
if(!global.crypto)global.crypto=require('crypto').webcrypto;
const makeDb=new Function(fs.readFileSync(path.join(__dirname,'../js/db.js'),'utf8')+';return makeDb')();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// fake server: rows in `table`; reads can be held back to simulate a slow refresh; realtime is pushed by hand
let table=[{id:'o1',data:{ref:'A',stage:'ready',total:10}}],hold=null,rt=null;
const sb={
  channel(){const ch={on(_a,_b,cb){rt=cb;return ch},subscribe(cb){setTimeout(()=>cb('SUBSCRIBED'),0);return ch}};return ch},
  async removeChannel(){},
  from(){const q={select:()=>q,eq:()=>q,order:()=>q,
    range:async()=>{const snap=JSON.parse(JSON.stringify(table));if(hold)await hold;return {data:snap,error:null}},
    upsert:async r=>{const i=table.findIndex(x=>x.id===r.id);const row={id:r.id,data:JSON.parse(JSON.stringify(r.data))};i>=0?table[i]=row:table.push(row);return {error:null}}};return q}
};
(async()=>{
 const db=makeDb(sb);let draws=0,last=null;
 db.collection('orders').onSnapshot(s=>{draws++;last=s.docs.map(d=>d.data())});
 await sleep(30);
 ok(draws>=1&&last[0].stage==='ready','first load draws');
 // 1) refresh with identical data (keys in another order, like the database) -> no redraw
 table=[{id:'o1',data:{total:10,stage:'ready',ref:'A'}}];
 let d0=draws;db.refresh();await sleep(30);
 ok(draws===d0,'same data -> no redraw (was '+d0+', now '+draws+')');
 // 2) a slow refresh started before a save must not put the old stage back
 let release;hold=new Promise(r=>release=r);
 db.refresh();await sleep(5);
 await db.doc('orders/o1').set({ref:'A',stage:'shipped',total:10});
 ok(last[0].stage==='shipped','save shows shipped');
 table[0].data.stage='ready'; // the slow read carries the old copy
 release();hold=null;await sleep(30);
 ok(last[0].stage==='shipped','old refresh does not bring «ready» back: '+last[0].stage);
 table[0].data.stage='shipped';
 // 3) two quick saves, echoes arrive late and in order: the first (older) echo must not flash back
 await db.doc('orders/o1').set({ref:'A',stage:'received',total:10});
 await db.doc('orders/o1').set({ref:'A',stage:'shipped',total:10}); // undo «غلط»
 d0=draws;
 rt({eventType:'UPDATE',new:{col:'orders',id:'o1',data:{ref:'A',stage:'shipped',total:10}}}); // echo of save 1 (step 2) already counted? safe either way
 rt({eventType:'UPDATE',new:{col:'orders',id:'o1',data:{ref:'A',stage:'received',total:10}}}); // older echo
 ok(last[0].stage==='shipped','older echo ignored: '+last[0].stage);
 rt({eventType:'UPDATE',new:{col:'orders',id:'o1',data:{stage:'shipped',total:10,ref:'A'}}}); // newest echo, same data
 ok(last[0].stage==='shipped'&&draws===d0,'own echoes cause no redraw ('+(draws-d0)+')');
 // 4) a real change from the other phone still shows right away
 await sleep(5);
 rt({eventType:'UPDATE',new:{col:'orders',id:'o1',data:{ref:'A',stage:'shipped',total:10,note:'from China'}}});
 ok(last[0].note==='from China','change from another device shows');
 // 5) another device adds an order -> refresh shows it
 table.push({id:'o2',data:{ref:'B',stage:'production',total:5}});d0=draws;db.refresh();await sleep(30);
 ok(draws===d0+1&&last.length===2,'new row from refresh draws once');
 console.log('PASS',pass,'FAIL',fail);process.exit(0)})();
