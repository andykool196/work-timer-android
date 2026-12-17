const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,launchOptions}=require('./browser.cjs');
(async()=>{
  const browser=await chromium.launch(launchOptions);
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const epoch=Date.UTC(2026,11,15,2,0,0);
    await page.addInitScript(epoch=>{
      window.testNow=epoch;Date.now=()=>window.testNow;
      const minute=60000;
      localStorage.setItem('workTimer.v1',JSON.stringify({activities:['日常工作'],theme:'green',todos:[],records:[
        {id:'finished',name:'已结束记录',status:'completed',createdAt:epoch-120*minute,finishedAt:epoch-60*minute,segments:[{start:epoch-120*minute,end:epoch-60*minute,name:'已结束记录',note:'保留备注'}]},
        {id:'paused',name:'暂停记录',status:'paused',createdAt:epoch-100*minute,segments:[{start:epoch-100*minute,end:epoch-80*minute,name:'暂停记录',note:'第一段'},{start:epoch-70*minute,end:epoch-50*minute,name:'暂停记录',note:'第二段'}]},
        {id:'running',name:'正在计时',status:'running',createdAt:epoch-30*minute,segments:[{start:epoch-30*minute,end:null,name:'正在计时',note:'当前备注'}]}
      ]}));
    },epoch);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../app/src/main/assets/www/index.html')).href);
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('workTimer.v1')));
    const format=minutes=>{const d=new Date(epoch+minutes*60000);const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}${d.getSeconds()?':'+p(d.getSeconds()):''}`;};
    await page.setViewportSize({width:320,height:568});
    await page.locator('[data-page="records"]').click();
    await page.locator('[data-action="edit"][data-id="finished"]').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'editTitle');
    for(const [width,height] of [[320,568],[360,720],[390,844],[640,320]]){
      await page.setViewportSize({width,height});
      const layout=await page.evaluate(()=>{
        const form=document.getElementById('editForm'),body=document.getElementById('editBody');
        const inputs=[...form.querySelectorAll('.time-field input')];
        const rect=el=>el.getBoundingClientRect();
        const buttons=[...form.querySelectorAll('.actions button')];
        const inView=el=>rect(el).top>=0&&rect(el).bottom<=innerHeight&&rect(el).left>=0&&rect(el).right<=innerWidth;
        const fits=el=>el.scrollWidth<=el.clientWidth;
        const bodyBounds=rect(body);
        const initial=buttons.every(inView);
        body.scrollTop=body.scrollHeight;
        const afterScroll=buttons.every(inView)&&rect(document.getElementById('addPhoto')).bottom<=bodyBounds.bottom;
        body.scrollTop=0;
        return {
          noOverflow:[form,body,...inputs].every(fits)&&inView(form),
          stacked:rect(inputs[0]).bottom<rect(inputs[1]).top&&inputs.every(el=>rect(el).width>220),
          timesVisible:inputs.every(el=>rect(el).top>=bodyBounds.top&&rect(el).bottom<=bodyBounds.bottom),
          initial,afterScroll
        };
      });
      assert.ok(layout.noOverflow&&layout.stacked&&layout.initial&&layout.afterScroll,JSON.stringify({width,height,layout}));
      if(height>480)assert.ok(layout.timesVisible);
    }
    await page.setViewportSize({width:320,height:568});
    assert.equal(await page.locator('#editDuration').innerText(),'01:00:00');
    assert.equal(await page.locator('#editStart').inputValue(),format(-120));assert.equal(await page.locator('#editEnd').inputValue(),format(-60));
    await page.locator('#editStart').fill(format(-115));
    assert.equal(await page.locator('#editDuration').innerText(),'00:55:00');
    await page.locator('#editEnd').fill(format(-55));await page.locator('#editForm button[type="submit"]').click();
    let saved=await read();assert.equal(saved.records.find(r=>r.id==='finished').segments[0].start,epoch-115*60000);assert.equal(saved.records.find(r=>r.id==='finished').segments[0].end,epoch-55*60000);assert.equal(saved.records.find(r=>r.id==='finished').segments[0].note,'保留备注');
    assert.match(await page.locator('[data-record-id="finished"]').innerText(),/用时 01:00:00/);
    await page.locator('[data-action="edit"][data-id="paused"][data-segment-index="1"]').click();
    await page.locator('#editStart').fill(format(-69));await page.locator('#editEnd').fill(format(-60));await page.locator('#editForm button[type="submit"]').click();
    saved=await read();assert.equal(saved.records.find(r=>r.id==='paused').segments[1].start,epoch-69*60000);assert.equal(saved.records.find(r=>r.id==='paused').segments[1].end,epoch-60*60000);assert.equal(saved.records.find(r=>r.id==='paused').status,'paused');
    await page.locator('[data-page="timer"]').click();
    await page.locator('#activeContent [data-action="note"][data-id="running"]').click();
    await page.locator('#editStart').fill(format(-25));await page.locator('#editEnd').fill('');await page.locator('#editForm button[type="submit"]').click();
    saved=await read();assert.equal(saved.records.find(r=>r.id==='running').status,'running');assert.equal(saved.records.find(r=>r.id==='running').segments[0].start,epoch-25*60000);assert.equal(saved.records.find(r=>r.id==='running').segments[0].end,null);
    await page.locator('#activeContent [data-action="note"][data-id="running"]').click();
    await page.locator('#editEnd').fill(format(-5));await page.locator('#editForm button[type="submit"]').click();
    saved=await read();assert.equal(saved.records.find(r=>r.id==='running').status,'completed');assert.equal(saved.records.find(r=>r.id==='running').segments[0].end,epoch-5*60000);assert.equal(saved.records.find(r=>r.id==='running').finishedAt,epoch-5*60000);
    await page.locator('[data-page="records"]').click();
    await page.locator('[data-action="edit"][data-id="paused"][data-segment-index="1"]').click();
    await page.locator('#editStart').fill(format(-85));await page.locator('#editForm button[type="submit"]').click();
    assert.match(await page.locator('#editError').innerText(),/上一时段结束时间/);await page.locator('#cancelEdit').click();
    await page.locator('[data-action="edit"][data-id="finished"]').click();
    await page.locator('#editEnd').fill(format(-130));
    assert.equal(await page.locator('#editDuration').innerText(),'--:--:--');
    await page.locator('#editForm button[type="submit"]').click();
    assert.match(await page.locator('#editError').innerText(),/早于开始时间/);await page.locator('#cancelEdit').click();
    assert.deepEqual(errors,[]);
    console.log('PASS: 4 mobile layouts, visible actions and duration preview, edit start/end on completed and paused records, update live timer start, backfill active end, recalculate duration, validate time ranges');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
