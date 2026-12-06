// EDIT BY NADA: Explicit local manager review. No application fallback, environment change, server startup or live API calls.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node CLI. */
const fs=require('node:fs');const path=require('node:path');
const {openReviewBrowser}=require('../tests/helpers/operations-review-browser.cjs');
(async()=>{
  const profile=path.join(__dirname,'../.next/diagnostics','manager-review-'+Date.now(),'profile');fs.mkdirSync(profile,{recursive:true});
  const review=await openReviewBrowser({profile,headless:false});
  await review.newPage('/maintenance-report.html');
  console.log('Isolated DEMO review window opened. Next must already be running on 127.0.0.1:3001.');
  console.log('Use the yellow navigation bar for Maintenance Reports, Installations and Maintenance Requests.');
  console.log('All API calls are intercepted. Sample changes are in memory only. Close this window or press Ctrl+C to end the demo.');
  process.once('SIGINT',()=>{void review.browser.close();});
  await new Promise(resolve=>review.browser.process.once('exit',resolve));
  console.log('Review closed. Normal application data, cookies, API settings and files were not changed.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
