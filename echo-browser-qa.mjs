import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
const dir = resolve('qa-results/organism');
mkdirSync(dir, {recursive:true});
const child = spawn(process.execPath,[join(process.env.TEMP,'echo-browser-qa/node_modules/chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js'),'--headless','--isolated','--no-usage-statistics','--no-performance-crux','--chromeArg=--use-fake-device-for-media-stream','--chromeArg=--use-fake-ui-for-media-stream'], {windowsHide:true,stdio:['pipe','pipe','inherit']});
const pending = new Map();
let seq=0;
createInterface({input:child.stdout}).on('line', line=>{
  try {const msg=JSON.parse(line);pending.get(msg.id)?.(msg);} catch {}
});
child.on('exit',()=>{ for(const resolve of pending.values()) resolve({error:'MCP exited'}); });
async function call(method,params){
  const id=++seq;
  const result=new Promise(resolve=>pending.set(id,resolve));
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  const msg=await result;pending.delete(id);
  if(msg.error) throw Error(JSON.stringify(msg.error));
  return msg.result;
}
async function tool(name,args){
  const r=await call('tools/call',{name,arguments:name==='new_page'?args:{pageId:2,...args}});
  const s=r.content.filter(x=>x.type==='text').map(x=>x.text).join(' ');
  if(r.isError)throw Error(s);return s;
}
const ev=fn=>tool('evaluate_script',{function:fn});
const shot=async name=>{const path=join(process.env.TEMP,'echo-'+name+'.png');await tool('take_screenshot',{filePath:path});copyFileSync(path,join(dir,name+'.png'));};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
  await call('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'echo-local-qa',version:'1'}});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  await tool('new_page',{url:'http://127.0.0.1:5173/'});
  await tool('resize_page',{width:1672,height:941});
  const prefix=process.argv[2]??'before';
  await shot(prefix+'-discovery');
  await ev("()=>document.querySelector('.button-secondary').click()");
  await wait(6500);await shot(prefix+'-formation');
  await wait(9000);console.log(await ev('()=>document.body.innerText'));
  await shot(prefix+'-organism');
  if(prefix!=='before'){
    await wait(11000); await shot(prefix+'-rest');
    console.log(await ev("()=>({title:document.querySelector('h1').innerText, mode:document.querySelector('main').className})"));
    await tool('resize_page',{width:390,height:844});await wait(500);
    await shot(prefix+'-mobile');
    console.log(await ev('()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll("button")].every(b=>b.getBoundingClientRect().bottom<=innerHeight)})'));
    if(prefix==='final'){
      const checks=[];
      const check=async(label,fn)=>{const result=await ev(fn);checks.push({label,result});console.log(label,result);};
      await tool('resize_page',{width:1366,height:768});
      await ev("()=>document.querySelector('.button-primary').click()");
      await wait(2600);
      await check('Chrome virtual microphone', "()=>({mode:document.querySelector('main').className,identity:document.querySelector('h1').textContent})");
      await ev("()=>document.querySelector('.button-stop').click()");
      await ev(`async()=>{
        const context=new AudioContext();await context.resume();
        const oscillator=context.createOscillator(), gain=context.createGain(), stream=context.createMediaStreamDestination();
        oscillator.frequency.value=115;gain.gain.value=0;oscillator.connect(gain);gain.connect(stream);oscillator.start();
        window.tone={context,oscillator,gain,stream};
        navigator.mediaDevices.getUserMedia=async()=>stream.stream;
        document.querySelector('.button-primary').click();
      }`);
      await wait(2400);
      for(const [key,hz] of [['low',115],['mid',880],['high',5400]]){
        await ev(`()=>{window.tone.oscillator.frequency.value=${hz};window.tone.gain.gain.value=.054;}`);
        await wait(1500);
        await check(key,"()=>({mode:document.querySelector('main').className,amplitude:document.querySelector('meter')?.value,identity:document.querySelector('h1').textContent})");
        await shot('tone-'+key);
      }
      await ev("()=>document.querySelector('.button-stop').click()");
      await check('stop',"()=>({track:window.tone.stream.stream.getAudioTracks()[0].readyState,mode:document.querySelector('main').className})");
      await ev("()=>window.tone.context.close()");
      await check('png',`async()=>{const canvas=document.querySelector('canvas');const blob=await new Promise(r=>canvas.toBlob(r));return {type:blob.type,bytes:blob.size,width:canvas.width,height:canvas.height};}`);
      await ev("()=>document.querySelector('.creature-actions button').click()");
      await check('new entity',"()=>({mode:document.querySelector('main').className,title:document.querySelector('h1').innerText})");
      checks.push({console:await tool('list_console_messages',{types:['error','warn']})});
      writeFileSync(join(dir,'checks.json'),JSON.stringify(checks,null,2));
    }
  }
  console.log(await tool('list_console_messages',{types:['error','warn']}));
} finally { child.stdin.end(); }
