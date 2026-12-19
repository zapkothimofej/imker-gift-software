import {chromium} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
process.chdir(fileURLToPath(new URL(".",import.meta.url)));
const font=(await readFile('../../app/fonts/onest-latin.woff2')).toString('base64');
const mark=(await readFile('../../public/apiary.svg')).toString('base64');
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1440,height:480}});
const labels=['Was war noch','zu tun?','Dein letzter Eintrag','Einfach diktieren','Alle Völker im Blick','Imker Logbuch','Dein Tagebuch am Bienenstand.',''];
for(const [i,title] of labels.entries()){
 await page.setContent(`<style>@font-face{font-family:a;src:url(data:font/woff2;base64,${font});font-weight:100 900}body{margin:0;display:grid;place-items:center;height:480px}span{font: ${i===6?490:620} 222px/1 a;letter-spacing:${i===6?-.015:-.035}em;color:${i===1?'#a65810':'#342515'};white-space:nowrap}img{height:446px}</style>${title?'<span>'+title+'</span>':'<img src="data:image/svg+xml;base64,'+mark+'">' }`);
 await page.evaluate(async i=>{await document.fonts.ready;let a=document.querySelector('span');if(a)a.style.fontSize=Math.min(i===6?88:i===1?258:222,222*1330/a.offsetWidth)+'px'},i);
 await page.screenshot({path:'src/label'+i+'.png',omitBackground:true})
}
await browser.close();
