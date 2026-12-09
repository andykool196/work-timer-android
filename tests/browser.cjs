const fs=require('node:fs');
const {chromium}=require('playwright');
const executablePath=process.env.WORKTIMER_BROWSER_PATH||[
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
].find(candidate=>fs.existsSync(candidate));
module.exports={chromium,launchOptions:{headless:true,...(executablePath?{executablePath}:{})}};
