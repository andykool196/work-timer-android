const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,launchOptions}=require('./browser.cjs');
(async()=>{
  const browser=await chromium.launch(launchOptions);
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Shanghai'});
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      Array.prototype.at=undefined;Array.prototype.flatMap=undefined;String.prototype.padStart=undefined;window.Intl=undefined;
      window.testTime=new Date(2026,11,3,9).getTime();Date.now=()=>window.testTime;
      window.Android={setColors(status,bg,light){window.chromeColors={status,bg,light};},exportBackup(json){window.backupJson=json;}};
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../app/src/main/assets/www/index.html')).href);
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('workTimer.v1')));
    assert.equal(await page.locator('#timerHeader').isVisible(),true);
    assert.equal(await page.locator('#settingsEntry').isVisible(),true);
    assert.equal(await page.locator('.page-nav button').count(),3);
    assert.equal(await page.locator('#timerHeader #presetToggle,#timerHeader #openBackup').count(),0);
    await page.locator('#startNote').fill('主题切换不丢失计时');await page.locator('#startBtn').click();
    const before=(await read()).records[0];
    for(const target of ['records','todo']){
      await page.locator(`[data-page="${target}"]`).click();
      assert.equal(await page.locator('#timerHeader').isVisible(),false);assert.equal(await page.locator('#settingsEntry').isVisible(),false);
    }
    await page.locator('[data-page="timer"]').click();await page.locator('#settingsEntry').click();
    assert.equal(await page.locator('#settingsPage').isVisible(),true);assert.equal(await page.locator('#timerHeader').isVisible(),false);
    assert.equal(await page.locator('#appVersion').innerText(),'v1.6.2');assert.equal(await page.locator('[data-theme]').count(),12);
    assert.equal(await page.locator('#settingsPage #presetToggle,#settingsPage #openBackup').count(),2);
    await page.locator('#presetToggle').click();await page.locator('#newTask').fill('主题测试任务');await page.locator('#addForm button[type="submit"]').click();
    assert.equal(await page.locator('#settingsPage').isVisible(),true);assert.ok((await read()).activities.includes('主题测试任务'));
    await page.locator('#presetToggle').click();
    for(const key of ['green','blue','purple','teal','amber','slate','candyPink','candyPeach','candyLemon','candyMint','candyLavender','skyBlue']){
      await page.locator(`[data-theme="${key}"]`).click();
      assert.equal((await read()).theme,key);assert.equal(await page.locator(`[data-theme="${key}"]`).getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[data-theme][aria-pressed="true"]').count(),1);
      assert.equal(await page.evaluate(()=>window.chromeColors.light),true);
    }
    await page.locator('[data-theme="blue"]').click();
    await page.screenshot({path:path.join(__dirname,'设置页.png'),fullPage:true});
    await page.reload();assert.equal((await read()).theme,'blue');assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--green')),'#2565a3');
    assert.deepEqual((await read()).records[0],before);
    assert.equal(await page.evaluate(()=>window.chromeColors.status),'#17406b');
    await page.screenshot({path:path.join(__dirname,'蓝色计时页.png'),fullPage:true});
    await page.locator('#settingsEntry').click();await page.locator('[data-theme="skyBlue"]').click();await page.locator('[data-page="timer"]').click();
    assert.equal((await read()).theme,'skyBlue');assert.equal(await page.evaluate(()=>window.chromeColors.status),'#a6d7ff');
    await page.reload();assert.equal((await read()).theme,'skyBlue');assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--green')),'#2878bd');
    await page.screenshot({path:path.join(__dirname,'天空蓝计时页.png'),fullPage:true});
    for(const key of ['candyPink','candyPeach','candyLemon','candyMint','candyLavender']){
      await page.locator('#settingsEntry').click();await page.locator(`[data-theme="${key}"]`).click();
      await page.locator('[data-page="timer"]').click();assert.equal(await page.evaluate(()=>window.chromeColors.light),true);
      assert.notEqual(await page.locator('#timerHeader').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
    }
    await page.reload();assert.equal((await read()).theme,'candyLavender');assert.deepEqual((await read()).records[0],before);
    await page.locator('#settingsEntry').click();await page.locator('[data-theme="candyPink"]').click();await page.screenshot({path:path.join(__dirname,'糖果配色.png'),fullPage:true});
    await page.locator('[data-page="timer"]').click();await page.screenshot({path:path.join(__dirname,'糖果粉计时页.png'),fullPage:true});
    await page.locator('[data-page="records"]').click();assert.equal(await page.locator('#timerHeader').isVisible(),false);
    await page.screenshot({path:path.join(__dirname,'无抬头记录页.png'),fullPage:true});
    await page.locator('[data-page="timer"]').click();await page.locator('#settingsEntry').click();await page.locator('#openBackup').click();assert.equal(await page.locator('#backupModal').isVisible(),true);await page.locator('#closeBackup').click();
    for(const width of [320,360,390]){
      await page.setViewportSize({width,height:760});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: timer-only header, settings, 12 themes including sky blue and 5 candy palettes, readable light headers, native status bar colors, persisted theme/timer data, version, narrow layouts');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
