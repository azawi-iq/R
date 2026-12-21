// Copy text per payment (English, for the shipping company) + reminder for orders with no first payment.
// Display only: no data or money may change.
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
 await p.evaluate(()=>{ACTIVE='yiwu';try{switchCompany&&switchCompany('yiwu')}catch(e){}});
 const before=await p.evaluate(()=>JSON.stringify([S.orders,S.payments]));
 ok(await p.evaluate(()=>document.title==='AZAWI R'&&!!document.querySelector('link[rel=apple-touch-icon][href="icons/apple-touch-icon.png"]')),'title AZAWI R + home-screen icon');
 const t1=await p.evaluate(()=>{const o=byId('orders','o1');return payPlan(o).map(x=>payCopyText(o,x))});
 ok(t1[0]==='Zohair no.136\nFirst payment 1,000¥\n11/19','first payment text: '+JSON.stringify(t1[0]));
 ok(t1[1]==='Zohair no.136\nLast payment 11,709¥\n24 carton\n12/14','last payment text: '+JSON.stringify(t1[1]));
 ok(await p.evaluate(()=>{const o={ref:'rasool no.115',companyId:'main',factoryId:'fz',currency:'CNY'};return copyHead(o)==='Rasool no.115'&&copyHead({ref:'ZA 136',companyId:'yiwu'})==='Zohair no.136'}),'first line: كوانزو Rasool no.N / ايو Zohair no.N');
 await p.evaluate(()=>openOrder('o1'));await p.waitForTimeout(200);
 ok(await p.locator('#mform [data-act=pay-copy]').count()===2,'copy button on each payment');
 ok(!(await p.textContent('#mform')).includes('لا توجد شحنات مرتبطة')&&await p.locator('#mform [data-act=new-shipment]').count()===0,'no shipments section inside the order');
 await p.locator('#mform [data-act=pay-copy]').nth(1).click();await p.waitForTimeout(200);
 ok((await p.evaluate(()=>navigator.clipboard.readText()))===t1[1],'button copies the text');
 await p.evaluate(()=>document.documentElement.setAttribute('data-ui','light'));await p.evaluate(()=>{const h=[...document.querySelectorAll('#mform h3')].find(x=>x.textContent.includes('الدفعات'));h&&h.scrollIntoView({block:'start'})});await p.waitForTimeout(200);await p.screenshot({path:OS.tmpdir()+'/pc_order_light.png'});await p.evaluate(()=>document.documentElement.removeAttribute('data-ui'));
 await p.screenshot({path:OS.tmpdir()+'/pc_order.png'});
 await p.evaluate(()=>{closeModal(true);go('orders')});await p.waitForTimeout(250);
 const lt=await p.textContent('#view');
 ok(lt.includes('بدون دفعة أولى · 5 أيام')&&lt.includes('بدون دفعة أولى · يوم'),'badge with days on unpaid orders');
 ok(await p.evaluate(()=>noFirstPay(byId('orders','o1'))===null),'no badge on paid order');
 ok(await p.evaluate(()=>{const r=[...document.querySelectorAll('.ph-row')];const g=x=>r.find(e=>e.textContent.includes(x));return g('ZA 136').textContent.includes('جاهز للشحن')&&!g('ZA 136').textContent.includes('بدون دفعة')&&g('ZA 137').textContent.includes('بدون دفعة أولى')}),'paid+ready order shows only «جاهز للشحن», unpaid shows badge');
 await p.screenshot({path:OS.tmpdir()+'/pc_list.png'});await p.evaluate(()=>document.documentElement.setAttribute('data-ui','light'));await p.waitForTimeout(150);await p.screenshot({path:OS.tmpdir()+'/pc_list_light.png'});await p.evaluate(()=>document.documentElement.removeAttribute('data-ui'));
 await p.evaluate(()=>go('home'));await p.waitForTimeout(250);const h=await p.textContent('#view');
 ok(h.includes('ZA 137')&&h.includes('بدون دفعة أولى')&&!h.includes('ZA 138 بدون'),'home alert only after 3 days');
 await p.screenshot({path:OS.tmpdir()+'/pc_home.png'});
 ok(await p.locator('.ph-att [data-act=next-stage][data-id=o1]').count()===1&&!(await p.textContent('#view')).includes('ما مسجل شحنة'),'ready alert offers «انشحن»');
 ok(await p.evaluate(()=>{const e=document.querySelector('.ph-pct');return !!e&&e.textContent.includes('مدفوع للمصانع')&&e.textContent.includes('61%')&&e.textContent.includes('تحتاج ترسل ¥8,000')}),'phone home shows paid 61%');
 ok(await p.evaluate(()=>paidPct(99.6,100)===99&&paidPct(100,100)===100&&paidPct(0,0)===0),'never 100% before fully paid');
 await p.evaluate(()=>{document.documentElement.setAttribute('data-ui','light')});await p.waitForTimeout(150);await p.screenshot({path:OS.tmpdir()+'/pc_home_light.png'});

 await p.evaluate(()=>{document.documentElement.removeAttribute('data-ui');go('companies')});await p.waitForTimeout(250);
 ok(!(await p.textContent('#view')).includes('تحتاج ترسل'),'accounts page unchanged');
 ok(await p.evaluate(()=>(x=>x.replace(/<[^>]+>/g,''))(netParts({w:{CNY:220247},r:{CNY:323096}})).includes('تحتاج ترسل ¥102,849')&&(x=>x.replace(/<[^>]+>/g,''))(netParts({w:{CNY:500},r:{CNY:200}})).includes('يزيد لك ¥300')),'net math both ways');
 await p.screenshot({path:OS.tmpdir()+'/pc_accounts.png'});
 ok(await p.evaluate(b=>JSON.stringify([S.orders,S.payments])===b,before),'no data changed');
 await p.evaluate(()=>go('home'));await p.waitForTimeout(200);await p.click('.ph-att [data-act=next-stage][data-id=o1]');await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{const o=byId('orders','o1');return o.stage==='shipped'&&!!o.shippedAt&&o.total===12709}),'«انشحن» moves the order to shipped (money untouched)');
 ok(errs.length===0,'js errors '+errs.join('|'));
 // laptop
 ({p,ctx,errs}=await page(b,'admin',JSON.stringify({docs}),{width:1280,height:800}));
 await p.evaluate(()=>{ACTIVE='yiwu';try{switchCompany&&switchCompany('yiwu')}catch(e){};go('orders')});await p.waitForTimeout(300);
 ok((await p.textContent('#view')).includes('بدون دفعة أولى'),'laptop card badge');await p.screenshot({path:OS.tmpdir()+'/pc_list_laptop.png'});
 await p.evaluate(()=>go('home'));await p.waitForTimeout(250);ok((await p.textContent('#view')).includes('الطلب ZA 137 بدون دفعة أولى'),'laptop home alert');ok((await p.textContent('#view')).includes('نسبة المدفوع 61%'),'laptop home shows paid %');await p.screenshot({path:OS.tmpdir()+'/pc_home_laptop.png'});
 ok(errs.length===0,'laptop js errors '+errs.join('|'));
 // staff (Chinese)
 ({p,ctx,errs}=await page(b,'staff',JSON.stringify({docs})));await p.evaluate(()=>go('orders'));await p.waitForTimeout(600);
 ok((await p.textContent('#view')).includes('未付首款'),'staff sees Chinese badge');await p.screenshot({path:OS.tmpdir()+'/pc_staff.png'});
 ok(errs.length===0,'staff js errors '+errs.join('|'));
 await b.close();console.log('PASS',pass,'FAIL',fail)})().catch(e=>{console.log('ERR',e.message.split('\n')[0]);process.exit(1)});
