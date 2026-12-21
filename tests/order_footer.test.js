// Order page footer (js/orderbar.js): new layout, delete next to «تعديل الطلب», switch «ما يحتاج دفعة أولى».
const ROOT=require('path').resolve(__dirname,'..'),OS=require('os');
const {chromium}=require(process.env.PW||'playwright');const fs=require('fs');
const html=fs.readFileSync(ROOT+'/index.html','utf8'),mock=fs.readFileSync(__dirname+'/mock_supabase.js','utf8');
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m))};
async function page(b,role,store,vw){const ctx=await b.newContext({viewport:vw||{width:390,height:844}});await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://app.test'});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>{const u=r.request().url();
  if(u==='https://app.test/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
  if(u.endsWith('/lib/supabase.min.js'))return r.fulfill({contentType:'text/javascript',body:'window.__ROLE="'+role+'";'+mock});
  if(u.startsWith('https://app.test/')){const f=ROOT+'/'+u.replace('https://app.test/','').split('?')[0];return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:/\.css$/.test(f)?'text/css':/\.js$/.test(f)?'text/javascript':'font/woff2'}):r.fulfill({status:404,body:''})}
  return r.abort()});
 await p.goto('https://app.test/');await p.evaluate(s=>{localStorage.setItem('mocksess','1');if(s)localStorage.setItem('mockdb',s)},store||'');await p.reload();
 await p.waitForFunction(()=>typeof LOADS!=='undefined'&&LOADS.every(c=>loaded[c]));return {p,ctx,errs}}
const ago=n=>{const d=new Date(Date.now()-n*864e5);return d.toISOString().slice(0,10)};
const co='yiwu';
const docs=[{col:'companies',id:'main',data:{name:'كوانزو',createdAt:1}},{col:'companies',id:'yiwu',data:{name:'ايو',createdAt:2}},
 {col:'factories',id:'fz',data:{name:'Zohair',companyId:co,createdAt:1}},
 {col:'orders',id:'o1',data:{ref:'ZA 136',factoryId:'fz',total:12709,currency:'CNY',cartons:24,orderDate:'2026-11-10',stage:'ready',companyId:co,createdAt:1}},
 {col:'payments',id:'p1',data:{orderId:'o1',amount:1000,paid:true,paidDate:'2026-11-19',dueDate:'2026-11-19',companyId:co,createdAt:1}},
 {col:'payments',id:'p2',data:{orderId:'o1',amount:11709,paid:true,paidDate:'2026-12-14',dueDate:'2026-12-14',companyId:co,createdAt:2}},
 {col:'orders',id:'o2',data:{ref:'ZA 137',factoryId:'fz',total:5000,currency:'CNY',orderDate:ago(5),stage:'production',companyId:co,createdAt:2}},
 {col:'orders',id:'o3',data:{ref:'ZA 138',factoryId:'fz',total:3000,currency:'CNY',orderDate:ago(1),stage:'ready',companyId:co,createdAt:3}}];
(async()=>{const b=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 let {p,ctx,errs}=await page(b,'admin',JSON.stringify({docs}));
 await p.evaluate(()=>{switchCompany('yiwu');go('orders');openOrder('o2')});await p.waitForTimeout(250);
 const f=await p.evaluate(()=>{const m=document.querySelector('.mf.of');return m&&{stage:!!m.querySelector('[data-act=next-stage]'),tog:!!m.querySelector('[data-act=no-dep]'),edit:!!m.querySelector('[data-act=edit-order]'),del:!!m.querySelector('.of-main [data-act=del-ask]')}});
 ok(f&&f.stage&&f.tog&&f.edit&&f.del,'footer: stage, switch, edit, delete next to edit '+JSON.stringify(f));
 ok((await p.textContent('#mform')).includes('بدون دفعة أولى'),'unpaid badge inside order before switch');
 await p.evaluate(()=>document.documentElement.setAttribute('data-ui','light'));await p.evaluate(()=>{const m=document.querySelector('.modal');m.scrollTop=m.scrollHeight});await p.waitForTimeout(150);await p.screenshot({path:OS.tmpdir()+'/of_off_light.png'});
 const before=await p.evaluate(()=>{const o=byId('orders','o2');return JSON.stringify([o.total,o.items,o.stage,S.payments])});
 await p.click('[data-act=no-dep]');await p.waitForTimeout(300);
 ok(await p.evaluate(()=>byId('orders','o2').noDeposit===true),'switch saves noDeposit');
 ok(await p.evaluate(()=>document.querySelector('[data-act=no-dep]').getAttribute('aria-checked')==='true'),'switch shows on');
 ok(!(await p.textContent('#mform')).includes('بدون دفعة أولى ·'),'badge gone inside order');
 await p.screenshot({path:OS.tmpdir()+'/of_on_light.png'});
 ok(await p.evaluate(b=>{const o=byId('orders','o2');return JSON.stringify([o.total,o.items,o.stage,S.payments])===b},before),'money/stage untouched');
 await p.evaluate(()=>{closeModal(true);go('orders')});await p.waitForTimeout(200);
 ok(await p.evaluate(()=>{const r=[...document.querySelectorAll('.ph-row')].find(e=>e.textContent.includes('ZA 137'));return r&&!r.textContent.includes('بدون دفعة')}),'badge gone in list');
 await p.evaluate(()=>go('home'));await p.waitForTimeout(200);ok(!(await p.textContent('#view')).includes('ZA 137 بدون دفعة'),'home alert gone');
 await p.evaluate(()=>openOrder('o2'));await p.waitForTimeout(200);await p.click('[data-act=no-dep]');await p.waitForTimeout(300);
 ok(await p.evaluate(()=>byId('orders','o2').noDeposit===undefined)&&(await p.textContent('#mform')).includes('بدون دفعة أولى'),'switch off brings the reminder back');
 // edit form keeps the flag
 await p.click('[data-act=no-dep]');await p.waitForTimeout(300);await p.click('[data-act=edit-order]');await p.waitForTimeout(250);await p.click('.modal .mf .btn[type=submit]');await p.waitForTimeout(400);
 ok(await p.evaluate(()=>byId('orders','o2').noDeposit===true),'editing the order keeps «ما يحتاج دفعة أولى»');
 // filter «بدون دفعة أولى»: o2 now has the switch on -> only o3 (unpaid, ready) stays
 await p.evaluate(()=>{closeModal(true);go('orders')});await p.waitForTimeout(200);await p.click('.ochip[data-st=nofirst]');await p.waitForTimeout(200);
 ok(await p.evaluate(()=>{const t=document.querySelector('#list').textContent;return t.includes('ZA 138')&&!t.includes('ZA 137')&&!t.includes('ZA 136')}),'filter «بدون دفعة أولى» lists only orders still waiting for a first payment');
 await p.screenshot({path:OS.tmpdir()+'/of_filter.png'});await p.click('.ochip[data-st=""]');
 // chips instead of the long dropdown
 await p.evaluate(()=>go('orders'));await p.waitForTimeout(200);
 const ch=await p.evaluate(()=>[...document.querySelectorAll('.ochip')].map(b=>b.textContent));const selHidden=await p.evaluate(()=>document.querySelector('#s_orders').hidden);
 ok(ch.length===4&&ch[0].startsWith('الطلبات الحالية')&&ch[3].startsWith('بدون دفعة أولى')&&selHidden,'4 chips, dropdown hidden: '+ch.join('|'));
 await p.click('.ochip[data-st=nofirst]');await p.waitForTimeout(150);
 ok(await p.evaluate(()=>FL.orders.st==='nofirst'&&document.querySelector('.ochip.on').dataset.st==='nofirst'&&document.querySelector('#list').textContent.includes('ZA 138')&&!document.querySelector('#list').textContent.includes('ZA 136')),'chip filters the list');
 await p.evaluate(()=>document.documentElement.setAttribute('data-ui','light'));await p.screenshot({path:OS.tmpdir()+'/of_chips_light.png'});await p.evaluate(()=>document.documentElement.removeAttribute('data-ui'));
 await p.click('.ochip[data-st=""]');await p.waitForTimeout(150);
 await p.evaluate(()=>{FL.orders.st='ready';go('orders')});await p.waitForTimeout(150);
 ok(await p.evaluate(()=>{const on=document.querySelector('.ochip.on');return on&&on.textContent.includes('جاهزة للشحن')&&document.querySelectorAll('.ochip').length===5}),'filter opened from home shows as extra chip');
 await p.evaluate(()=>{FL.orders.st=''});
 // delete asks first
 await p.evaluate(()=>{closeModal(true);openOrder('o3')});await p.waitForTimeout(200);await p.click('.of-main [data-act=del-ask]');await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!byId('orders','o3'))&&(await p.textContent('#layer')).length>0,'delete asks before deleting');
 await p.evaluate(()=>closeModal(true));
 // shipped order: next + back in row 1
 await p.evaluate(()=>openOrder('o1'));await p.waitForTimeout(200);
 await p.evaluate(()=>document.documentElement.removeAttribute('data-ui'));await p.evaluate(()=>{const m=document.querySelector('.modal');m.scrollTop=m.scrollHeight});await p.waitForTimeout(150);await p.screenshot({path:OS.tmpdir()+'/of_dark.png'});
 ok(errs.length===0,'js errors '+errs.join('|'));
 // laptop
 ({p,ctx,errs}=await page(b,'admin',JSON.stringify({docs}),{width:1280,height:800}));await p.evaluate(()=>{switchCompany('yiwu');openOrder('o3')});await p.waitForTimeout(250);await p.evaluate(()=>{const m=document.querySelector('.modal');m.scrollTop=m.scrollHeight});await p.screenshot({path:OS.tmpdir()+'/of_laptop.png'});
 ok(errs.length===0,'laptop js errors '+errs.join('|'));
 // staff: no delete, switch in Chinese
 ({p,ctx,errs}=await page(b,'staff',JSON.stringify({docs})));await p.evaluate(()=>openOrder('o2'));await p.waitForTimeout(700);
 ok(await p.evaluate(()=>{const d=document.querySelector('.of-main [data-act=del-ask]');return !d||getComputedStyle(d).display==='none'}),'staff: no delete button');
 ok((await p.textContent('#mform')).includes('无需首付款'),'staff sees switch in Chinese');await p.screenshot({path:OS.tmpdir()+'/of_staff.png'});
 ok(errs.length===0,'staff js errors '+errs.join('|'));
 await b.close();console.log('PASS',pass,'FAIL',fail)})().catch(e=>{console.log('ERR',e.message.split('\n')[0]);process.exit(1)});
