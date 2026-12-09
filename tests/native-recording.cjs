const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,launchOptions}=require('./browser.cjs');
(async()=>{
  const browser=await chromium.launch(launchOptions);
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.Android={startRecording(){window.startCalls=(window.startCalls||0)+1;},stopRecording(){window.stopCalls=(window.stopCalls||0)+1;},exportBackup(json){window.backupJson=json;}};
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../app/src/main/assets/www/index.html')).href);
    await page.locator('#startBtn').click();await page.locator('#activeContent [data-action="pause"]').click();
    await page.locator('#activeContent [data-action="note"]').click();
    await page.locator('#toggleRecording').click();assert.equal(await page.evaluate(()=>window.startCalls),1);
    assert.equal(await page.locator('#toggleRecording').isDisabled(),true);
    await page.locator('#cancelEdit').click();assert.equal(await page.locator('#editModal').isVisible(),true);
    await page.evaluate(()=>window.onNativeRecordingError('麦克风权限未授予'));
    assert.equal(await page.locator('#toggleRecording').isEnabled(),true);
    assert.match(await page.locator('#recordingStatus').innerText(),/权限未授予/);
    await page.locator('#toggleRecording').click();await page.evaluate(()=>window.onNativeRecordingStarted());
    assert.equal(await page.locator('#toggleRecording').innerText(),'停止并保存');
    await page.locator('#editForm button[type="submit"]').click();assert.equal(await page.locator('#editModal').isVisible(),true);
    await page.locator('#toggleRecording').click();assert.equal(await page.evaluate(()=>window.stopCalls),1);
    await page.locator('#cancelEdit').click();assert.equal(await page.locator('#editModal').isVisible(),true);
    // A valid small WAV tests the binary callback/storage path without a physical microphone.
    const wav=Buffer.alloc(44+1600);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(1600,40);
    await page.evaluate(data=>window.onNativeRecordingSaved(data),'data:audio/wav;base64,'+wav.toString('base64'));
    assert.equal(await page.locator('#editAttachments .attachment-row').count(),1);
    await page.locator('#editForm button[type="submit"]').click();
    await page.locator('[data-page="records"]').click();await page.locator('[data-view-attachments]').click();
    await page.locator('#attachmentContent audio').waitFor({state:'visible'});
    assert.equal(await page.locator('#attachmentContent audio').count(),1);
    await page.locator('#closeAttachments').click();await page.reload();
    await page.locator('#settingsEntry').click();await page.locator('#openBackup').click();await page.locator('#exportBackup').click();
    await page.waitForFunction(()=>!!window.backupJson);
    const backup=await page.evaluate(()=>JSON.parse(window.backupJson));assert.equal(backup.attachments.length,1);
    assert.equal(backup.data.records[0].segments[0].attachments[0].kind,'audio');
    assert.deepEqual(Buffer.from(backup.attachments[0].data.split(',')[1],'base64'),wav);
    const targetContext=await browser.newContext(),target=await targetContext.newPage();
    target.on('pageerror',e=>errors.push(e.message));
    await target.addInitScript(()=>{window.Android={exportBackup(json){window.backupJson=json;}};});
    await target.goto(pathToFileURL(path.resolve(__dirname,'../app/src/main/assets/www/index.html')).href);
    await target.locator('#settingsEntry').click();await target.locator('#openBackup').click();
    await target.evaluate(json=>window.onBackupFile(json),JSON.stringify(backup));await target.locator('#confirmImport').click();
    await target.waitForFunction(()=>JSON.parse(localStorage.getItem('workTimer.v1')).records.length===1);
    await target.locator('#exportBackup').click();await target.waitForFunction(()=>!!window.backupJson);
    const restored=await target.evaluate(()=>JSON.parse(window.backupJson));assert.equal(restored.data.records[0].segments[0].attachments[0].kind,'audio');
    assert.deepEqual(Buffer.from(restored.attachments[0].data.split(',')[1],'base64'),wav);
    await targetContext.close();
    assert.deepEqual(errors,[]);
    console.log('PASS: native recording bridge start/stop, permission failure/retry, safe edit closure, audio persistence/playback element, cross-device restore and exact backup bytes (simulated microphone)');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
