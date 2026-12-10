const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,launchOptions}=require('./browser.cjs');

(async()=>{
  const browser=await chromium.launch(launchOptions);
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Shanghai'});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const start=new Date(2026,11,8,9).getTime();
    const seed={activities:['设备巡检'],theme:'green',todos:[],records:[
      {id:'multi',name:'设备巡检',status:'running',createdAt:start,segments:[
        {start,end:start+60000,name:'设备巡检',note:'首次备注',attachments:[{id:'attachment-first',kind:'image',name:'现场.jpg',mime:'image/jpeg',size:1}]},
        {start:start+120000,end:null,name:'设备巡检',note:'继续备注'}
      ]},
      {id:'pauseOnDelete',name:'设备巡检',status:'running',createdAt:start+300000,segments:[
        {start:start+300000,end:start+360000,name:'设备巡检',note:'保留的时段'},
        {start:start+370000,end:null,name:'设备巡检',note:'要删除的计时段'}
      ]},
      {id:'single',name:'临时工作',status:'completed',createdAt:start+420000,finishedAt:start+480000,segments:[
        {start:start+420000,end:start+480000,name:'临时工作',note:''}
      ]}
    ]};
    await page.addInitScript(data=>{Date.now=()=>new Date(2026,11,8,10).getTime();localStorage.setItem('workTimer.v1',JSON.stringify(data));},seed);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../app/src/main/assets/www/index.html')).href);
    await page.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('workTimerAttachments',1);req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put({id:'attachment-first',blob:new Blob(['x'],{type:'image/jpeg'})});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    });
    await page.locator('[data-page="records"]').click();
    assert.equal(await page.locator('#recordList .record').count(),5);
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('workTimer.v1')));
    const deleteButton=(id,index)=>page.locator(`#recordList [data-action="delete"][data-id="${id}"][data-segment-index="${index}"]`);
    await deleteButton('multi',0).click();
    assert.equal(await page.locator('#confirmModal').isVisible(),true);
    assert.match(await page.locator('#confirmDescription').innerText(),/附件也会一起删除/);
    await page.locator('#cancelConfirm').click();
    assert.equal((await read()).records.find(r=>r.id==='multi').segments.length,2);
    const attachmentExists=()=>page.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('workTimerAttachments',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      return await new Promise((resolve,reject)=>{const req=db.transaction('files').objectStore('files').get('attachment-first');req.onsuccess=()=>resolve(!!req.result);req.onerror=()=>reject(req.error);});
    });
    assert.equal(await attachmentExists(),true);
    await deleteButton('multi',0).click();await page.locator('#acceptConfirm').click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('workTimer.v1')).records.find(r=>r.id==='multi').segments.length===1);
    assert.equal(await attachmentExists(),false);
    assert.equal((await read()).records.find(r=>r.id==='multi').status,'running');
    await deleteButton('multi',0).click();await page.locator('#acceptConfirm').click();
    await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('workTimer.v1')).records.some(r=>r.id==='multi'));
    await deleteButton('pauseOnDelete',1).click();await page.locator('#acceptConfirm').click();
    await page.waitForFunction(()=>{const r=JSON.parse(localStorage.getItem('workTimer.v1')).records.find(x=>x.id==='pauseOnDelete');return r&&r.status==='paused'&&r.segments.length===1;});
    const paused=(await read()).records.find(r=>r.id==='pauseOnDelete');
    assert.equal(paused.segments[0].note,'保留的时段');
    assert.equal(paused.segments.some(s=>s.end==null),false);
    await deleteButton('single',0).click();await page.locator('#acceptConfirm').click();
    await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('workTimer.v1')).records.some(r=>r.id==='single'));
    assert.equal(await page.locator('#recordList .record').count(),1);
    assert.deepEqual(errors,[]);
    console.log('PASS: confirmed single-entry deletion, cancel keeps data, attachments are cleaned, other intervals remain, active timer deletion pauses or removes its parent safely');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
