/* DOM smoke test for static dashboard's rendering and controls. */
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..','site'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const dataset=JSON.parse(fs.readFileSync(path.join(root,'..','index.json'),'utf8'));
const nodes=new Map();
class N {
  constructor(tag='div'){this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.style={};this.classList={toggle(){}};this.events={};this.textContent='';this.value='';this.clientWidth=800;this.clientHeight=215;this.hidden=false;}
  append(...xs){this.children.push(...xs)}
  replaceChildren(...xs){this.children=xs}
  addEventListener(k,fn){this.events[k]=fn}
  setAttribute(k,v){this.attributes[k]=v;if(k==='data-point')this.dataset.point=v}
  getAttribute(k){return this.attributes[k]}
  removeAttribute(k){delete this.attributes[k]}
  getBoundingClientRect(){return {top:200}}
  querySelectorAll(s){return this.children.filter(n=>n instanceof N && (s==='[data-point]'?n.dataset.point:s==='.point-selected'?n.attributes.class==='point-selected':n.tag===s))}
  remove(){}
  before(){}
}
for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new N());
nodes.get('history-filter').value='all';
const rangeBtns=['30','90','all'].map(range=>{let x=new N('button');x.dataset.range=range;return x});
const nav=[...html.matchAll(/class="nav-link[^"]*" href="(#[^"]+)"/g)].map(m=>{let n=new N('a');n.hash=m[1];n.attributes.href=m[1];return n});
const document={getElementById:id=>nodes.get(id),createElement:t=>new N(t),createElementNS:(_,t)=>new N(t),createTextNode:s=>s,documentElement:new N('html'),querySelectorAll:s=>s==='.nav-link'?nav:rangeBtns,addEventListener(){},body:new N('body')};
document.documentElement.scrollHeight=1600;
const window={innerHeight:900,scrollY:0,addEventListener(){}};
const ctx={document,window,localStorage:{getItem(){return null},setItem(){}},setInterval(){},fetch:async()=>({ok:true,json:async()=>dataset}),console,URL,Date,Intl,requestAnimationFrame:fn=>fn()};
vm.runInNewContext(fs.readFileSync(path.join(root,'dashboard-v2.js'),'utf8'),ctx);
setImmediate(()=>{
  assert.equal(nodes.get('score').textContent,'5.36');
  assert.equal(nodes.get('change').textContent,'+0.02');
  assert.equal(nodes.get('total').textContent,'+0.36');
  assert.equal(nodes.get('direction').children[1].textContent,'Risk increased · +0.02');
  assert.equal(nodes.get('direction').className,'score-direction worsening');
  assert.equal(nodes.get('ledger').children[0].children[1].textContent,'5.36');
  assert.equal(nodes.get('ledger').children[6].children[1].textContent,'5.00');
  assert.equal(nodes.get('raw').children[1].textContent,'+0.0250');
  assert.equal(dataset.observations.at(-1).score,4.64);
  assert.equal(nodes.get('dimensions').children.length,6);
  assert.equal(nodes.get('chart').querySelectorAll('[data-point]').length,7);
  assert.equal(nodes.get('daily-list').children.length,2);
  assert.equal(nodes.get('comparison-body').children.length,6);
  assert.equal(nodes.get('ledger').children.length,7);
  nodes.get('history-search').value='2026-12-27';
  nodes.get('history-search').events.input();
  assert.equal(nodes.get('ledger').children.length,1);
  nodes.get('theme').events.click();
  assert.equal(document.documentElement.dataset.theme,'dark');
  console.log('DOM smoke test passed: score, six drivers, 7 points, daily log, comparisons, search, theme.');
});
