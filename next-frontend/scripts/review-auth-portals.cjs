/* EDIT BY NADA: Live local authentication and responsive layout review using installed Chrome. */
/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS browser review helper. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BrowserPipe } = require('../tests/helpers/sms-cdp-pipe.cjs');
const output = path.resolve(__dirname, '../.next/diagnostics/auth-portals');
fs.mkdirSync(output, {recursive:true});
const browser = new BrowserPipe(path.join(output,'profile'));
let sid;
const errors = [];
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
const evaluate = expression => browser.evaluate(sid,expression);
async function wait(expression) {
  for (let attempt=0; attempt<150; attempt++) {
    if (await evaluate(expression)) return;
    await pause(200);
  }
  throw new Error('Timed out: '+expression);
}
async function navigate(route) {
  await browser.send('Page.navigate',{url:'http://127.0.0.1:3001'+route},sid);
  await wait(`location.pathname===${JSON.stringify(route)} && !!document.querySelector('.auth-login-card')`);
  await evaluate('document.fonts.ready.then(()=>true)');
  await pause(400);
}
async function screenshot(name) {
  const result = await browser.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true},sid);
  fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(result.data,'base64'));
}
const api = body => evaluate(`(async()=>{const r=await fetch('/api/development/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify(body)})});return {status:r.status,data:await r.json()};})()`);
const clear = () => evaluate(`(async()=>{await fetch('/api/development/session',{method:'DELETE'});sessionStorage.clear();})()`);
browser.on(event=>{if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.text);});
(async()=>{
  try {
    const target=await browser.send('Target.createTarget',{url:'about:blank'});
    sid=(await browser.send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
    await browser.send('Page.enable',{},sid);
    await browser.send('Runtime.enable',{},sid);
    await browser.send('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false},sid);
    await navigate('/login.html');
    assert.equal(await evaluate(`!!document.querySelector('input[name="email"]') && !document.querySelector('select') && !document.querySelector('.observer-global-header')`),true);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.auth-login-scene')).backgroundImage.includes('url(')`),false);
    await screenshot('customer-desktop');
    await evaluate(`document.querySelector('.development-json-login__mode-switch').click()`);
    await wait(`!!document.querySelector('input[name="displayName"]')`);
    assert.equal(await evaluate(`document.querySelector('input[name="password"]').autocomplete`),'new-password');
    await screenshot('customer-registration');
    await evaluate(`document.querySelector('a[href="/employee-login.html"]').click()`);
    await wait(`location.pathname==='/employee-login.html' && !!document.querySelector('#employee-role')`);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('#employee-role option')).map(o=>o.textContent)`),['Select your role','Admin','Technical Support','HR']);
    assert.equal(await evaluate(`document.querySelector('form').querySelector('input,select').id`),'employee-role');
    assert.equal(await evaluate(`!!document.querySelector('input[name="displayName"]') || !!document.querySelector('.observer-global-header')`),false);
    await screenshot('employee-desktop');
    for(const size of [{width:390,height:844},{width:360,height:640},{width:768,height:720}]) {
      await browser.send('Emulation.setDeviceMetricsOverride',{...size,deviceScaleFactor:1,mobile:false},sid);
      for(const route of ['/login.html','/employee-login.html']) {
        await navigate(route);
        const dimensions=await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,submit:document.querySelector('button[type="submit"]').getBoundingClientRect().width,fields:[...document.querySelectorAll('form input,form select')].map(f=>({left:f.getBoundingClientRect().left,right:f.getBoundingClientRect().right}))})`);
        assert.ok(dimensions.scroll<=dimensions.width+1,JSON.stringify(dimensions));
        assert.ok(dimensions.submit>200);
        for(const field of dimensions.fields)assert.ok(field.left>=0&&field.right<=dimensions.width);
        await screenshot((route.includes('employee')?'employee':'customer')+'-'+size.width);
      }
    }
    await browser.send('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false},sid);
    for(const employeeRole of ['admin','technical_support','hr']) {
      const response=await api({email:'admin@gmail.com',password:'nada12',accountType:'employee',employeeRole});
      assert.equal(response.status,200);
      assert.equal(response.data.user.role,'admin');
      assert.equal(response.data.user.employeeRole,employeeRole);
      const verified=await evaluate(`fetch('/api/development/session').then(r=>r.json())`);
      assert.equal(verified.user.employeeRole,employeeRole);
      await clear();
    }
    for(const [body,status] of [
      [{accountType:'customer'},403],
      [{accountType:'employee'},400],
      [{accountType:'employee',employeeRole:'superadmin'},400],
      [{accountType:'employee',employeeRole:'hr',password:'wrong-test-password'},401],
    ]) assert.equal((await api({email:'admin@gmail.com',password:'nada12',...body})).status,status);
    await navigate('/employee-login.html');
    await evaluate(`(()=>{const role=document.querySelector('#employee-role');role.value='hr';role.dispatchEvent(new Event('change',{bubbles:true}));const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;for(const [name,value]of [['email','admin@gmail.com'],['password','nada12']]){const input=document.querySelector('input[name="'+name+'"]');setter.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}document.querySelector('form').requestSubmit();})()`);
    await wait(`['/index.html','/dashboard'].includes(location.pathname)`);
    await wait(`!!document.querySelector('.observer-global-header')`);
    assert.equal(await evaluate(`sessionStorage.getItem('observer-development-employee-role')`),'hr');
    await browser.send('Page.reload',{},sid);
    await wait(`!!document.querySelector('.observer-global-header')`);
    assert.equal(await evaluate(`sessionStorage.getItem('observer-development-employee-role')`),'hr');
    await clear();
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({passed:true,checks:['customer entry and registration form','Employee link and dropdown','desktop and three responsive sizes','all three employee roles','invalid portal, role and password rejected','HR UI sign-in and reload','no runtime errors'],screenshots:output},null,2));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
