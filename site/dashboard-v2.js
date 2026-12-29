"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const set = (id, text) => { $(id).textContent = text; };
  const fixed = (v, digits=2) => Number(v).toFixed(digits);
  const sign = (v, digits=2) => v === null ? "—" : (v<0?"−":v>0?"+":"") + Math.abs(v).toFixed(digits);
  const tone = v => v>0?"negative":v<0?"positive":"neutral";
  const riskScore = v => Number((10-v).toFixed(2));
  const reverse = v => v===null?null:v===0?0:-v;
  const when = s => new Date(s+"T00:00:00Z");
  const date = (s, short=false) => new Intl.DateTimeFormat("en-US", {timeZone:"UTC",month:"short",day:"numeric",...(short?{}:{year:"numeric"})}).format(when(s));
  const svgNS="http://www.w3.org/2000/svg";
  let data=null, signature="", range="all", selected=null, ro, pollBusy=false, historyExpanded=false;

  function initTheme() {
    let preferred;
    try { preferred=localStorage.getItem("airi-theme"); } catch {}
    if (!["light","dark"].includes(preferred)) preferred="light";
    applyTheme(preferred);
    $("theme").addEventListener("click", () => {
      const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
      applyTheme(next);
      try { localStorage.setItem("airi-theme",next); } catch {}
    });
  }
  function applyTheme(theme) {
    document.documentElement.dataset.theme=theme;
    $("theme").setAttribute("aria-label",theme==="dark"?"Switch to light theme":"Switch to dark theme");
    $("theme").setAttribute("aria-pressed",String(theme==="dark"));
    $("theme-icon").textContent=theme==="dark"?"☀":"◐";
  }
  function markNav() {
    const nav=[...document.querySelectorAll(".nav-link")];
    const choose=id=>nav.forEach(link=>{
      const active=link.getAttribute("href")==="#"+id;
      link.classList.toggle("active",active);
      if(active)link.setAttribute("aria-current","location");else link.removeAttribute("aria-current");
    });
    nav.forEach(link=>link.addEventListener("click",()=>choose(link.hash.slice(1))));
    let queued=false;
    const update=()=>{
      queued=false;
      const offset=145;
      const ids=nav.map(link=>link.hash.slice(1));
      let active=ids[0];
      for(const id of ids)if($(id).getBoundingClientRect().top<=offset)active=id;
      if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-8&&window.scrollY>500)active=ids.at(-1);
      choose(active);
    };
    window.addEventListener("scroll",()=>{if(!queued){queued=true;requestAnimationFrame(update)}},{passive:true});
    update();
  }
  function links(items) {
    const sourceBox=el("div",undefined,"sources");
    for(const s of items||[]) {
      try {
        const u=new URL(s.url);
        if(u.protocol!=="https:"||u.username||u.password)continue;
        const link=el("a",s.label+" ↗","source-link");
        link.href=u.href;link.target="_blank";link.rel="noopener noreferrer";
        sourceBox.append(link);
      } catch {}
    }
    return sourceBox;
  }
  function pill(status, cls) { return el("span",status,"pill "+cls); }
  function statusType(status) {
    const s=status.toLowerCase();
    return s.startsWith("new")?"fresh":s.includes("provisional")?"provisional":s==="baseline"?"base":"recovered";
  }
  function regionType(direction) {
    const d=direction.toLowerCase();
    return d.includes("wors")?"worse":d.includes("improv")||d.includes("better")?"better":d.includes("mixed")?"mixed":d.includes("gap")?"gap":"stable";
  }
  function showPoint(o) {
    selected=o.date;
    $("point-detail").replaceChildren(
      el("strong",date(o.date)+" · "+fixed(o.score)+" / 10"+(o.change===null?"":" · "+sign(o.change))),
      document.createTextNode(" — "+o.status+". "+o.summary)
    );
    $("chart").querySelectorAll(".point-selected").forEach(n=>n.remove());
    const hit=[...$("chart").querySelectorAll("[data-point]")].find(n=>n.dataset.point===o.date);
    if(hit){
      const ring=document.createElementNS(svgNS,"circle");
      ring.setAttribute("cx",hit.getAttribute("cx"));ring.setAttribute("cy",hit.getAttribute("cy"));ring.setAttribute("r","9");
      ring.setAttribute("class","point-selected");ring.setAttribute("pointer-events","none");
      hit.before(ring);
    }
  }
  function chart() {
    if(!data||$("content").hidden)return;
    const svg=$("chart"),w=Math.floor($("plot").clientWidth),h=Math.floor(svg.clientHeight);
    if(w<100||h<100)return;
    const all=data.observations,last=all.at(-1);
    const p=range==="all"?all:all.filter(o=>+when(o.date)>=+when(last.date)-(Number(range)-1)*86400000);
    const first=p[0],lo=+when(first.date),hi=+when(p.at(-1).date);
    const L=30,R=14,T=19,B=28,W=w-L-R,H=h-T-B;
    const x=d=>L+5+(W-10)*(hi===lo?.5:(+when(d)-lo)/(hi-lo));
    const y=v=>T+H*(10-v)/10;
    svg.setAttribute("viewBox","0 0 "+w+" "+h);
    svg.setAttribute("aria-label","Recorded index scores: "+p.map(o=>date(o.date)+" "+fixed(o.score)).join("; ")+". Higher scores mean greater relative risk.");
    svg.replaceChildren();
    function add(tag,attrs,txt) {
      const n=document.createElementNS(svgNS,tag);
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
      if(txt!==undefined)n.textContent=txt;
      svg.append(n);return n;
    }
    for (let v=0;v<=10;v+=2) {
      add("line",{x1:L,x2:w-R,y1:y(v),y2:y(v),class:"grid-line"});
      add("text",{x:L-7,y:y(v)+4,"text-anchor":"end"},v);
    }
    add("line",{x1:L,x2:w-R,y1:y(5),y2:y(5),class:"base-line"});
    // The line connects recorded points only, not an estimate of missing observations.
    if(p.length>1)add("polyline",{points:p.map(o=>x(o.date)+","+y(o.score)).join(" "),class:"trend-line"});
    let prevTick=-Infinity,prevLabel=-Infinity;
    p.forEach((o,i)=>{
      const px=x(o.date),py=y(o.score),start=i===0,end=i===p.length-1;
      const open=o.status.toLowerCase().includes("provisional"),fresh=o.status.toLowerCase().startsWith("new");
      const isBase=o.status==="Baseline";
      if(p.length===1||start||end||(px-prevTick>62&&x(p.at(-1).date)-px>65)){
        const tx=p.length===1?px:start?L:end?w-R:px;
        add("text",{x:tx,y:h-6,"text-anchor":p.length===1?"middle":start?"start":end?"end":"middle"},date(o.date,true));
        prevTick=px;
      }
      if(fresh){
        add("rect",{x:px-5,y:py-5,width:10,height:10,transform:"rotate(45 "+px+" "+py+")",class:"point-new"});
      }else{
        add("circle",{cx:px,cy:py,r:isBase?5:open?5:4.5,class:isBase?"point-base":open?"point-provisional":"point-recovered"});
      }
      if(end){
        add("text",{x:Math.min(px,w-R)-3,y:py+24,"text-anchor":"end",class:"point-latest"},fixed(o.score));
      }else if(px-prevLabel>48&&x(p.at(-1).date)-px>24){
        add("text",{x:px,y:py-13,"text-anchor":start?"start":"middle",class:"point-value"},fixed(o.score));prevLabel=px;
      }
      const hit=add("circle",{cx:px,cy:py,r:11,class:"point-hit",tabindex:0,role:"button","aria-label":date(o.date)+", "+fixed(o.score)+", "+o.status,"data-point":o.date});
      for(const ev of ["mouseenter","focus","click"]) hit.addEventListener(ev,()=>showPoint(o));
      hit.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();showPoint(o);}});
    });
    showPoint(p.find(o=>o.date===selected)||p.at(-1));
  }
  function dimensions(assessment) {
    $("dimensions").replaceChildren(...assessment.dimensions.map(d=>{
      const card=el("article",undefined,"card dimension");
      const head=el("div",undefined,"dimension-head");
      head.append(el("h3",d.name),el("span",d.weight+"%","weight"));
      const reading=el("div",undefined,"dimension-reading");
      reading.append(el("span",sign(d.rating,0),"rating "+tone(d.rating)),el("span",sign(d.contribution,4)+" contribution","contrib "+tone(d.contribution)));
      const bar=el("div",undefined,"rating-line"),middle=el("i",undefined,"center");
      bar.setAttribute("role","img");bar.setAttribute("aria-label","Risk rating "+sign(d.rating,0)+"; negative lowers risk, positive raises risk");
      if(d.rating===0)bar.append(middle,el("i",undefined,"zero"));
      else {
        const fill=el("i",undefined,"fill "+(d.rating<0?"up":"down"));
        const pos=(d.rating+2)*25;
        fill.style.left=Math.min(50,pos)+"%";fill.style.width=Math.abs(pos-50)+"%";
        bar.append(fill,middle);
      }
      const caption=el("div",undefined,"rating-caption");
      caption.append(el("span","−2 less risk"),el("span","0"),el("span","+2 more risk"));
      card.append(head,reading,bar,caption,el("p",d.rationale));
      return card;
    }));
    $("regions").replaceChildren(...assessment.developments.map(d=>{
      const card=el("article",undefined,"card region");
      card.append(pill(d.direction,regionType(d.direction)),el("h3",d.name),el("p",d.summary),links(d.sources));
      return card;
    }));
  }
  function renderHistory() {
    const q=$("history-search").value.trim().toLowerCase();
    const filter=$("history-filter").value;
    const obs=data.observations;
    const filtered=obs.filter(o=>{
      const st=o.status.toLowerCase();
      const scope=filter==="all"||st.includes(filter);
      const hay=[o.date,date(o.date),fixed(o.score),o.status,o.confidence,o.summary,o.details,...(o.sources||[]).map(s=>s.label)].join(" ").toLowerCase();
      return scope&&hay.includes(q);
    }).reverse();
    set("count",filtered.length===obs.length?obs.length+" observations":filtered.length+" of "+obs.length+" observations");
    $("empty").hidden=filtered.length!==0;
    $("ledger").replaceChildren(...filtered.map(o=>{
      const tr=el("tr");
      const st=el("td");st.append(pill(o.status,statusType(o.status)));
      tr.append(el("td",date(o.date)),el("td",fixed(o.score)),el("td",sign(o.change),tone(o.change)),el("td",o.confidence),st);
      return tr;
    }));
    $("archive").replaceChildren(...filtered.map(o=>{
      const d=el("details");d.open=historyExpanded;
      const s=el("summary");
      s.append(el("span",date(o.date),"archive-date"),pill(o.status,statusType(o.status)),el("span",fixed(o.score)+" / 10","archive-score"));
      const detail=el("div",undefined,"archive-content");
      detail.append(el("p",o.summary),el("p","Original assessment notes (stored stability scale; lower = more risk):","legacy-note"),el("p",o.details),links(o.sources));
      d.append(s,detail);return d;
    }));
    $("expand").disabled=filtered.length===0;
    set("expand",historyExpanded?"Collapse all":"Expand all");
  }
  function validate(d) {
    if(!d||d.schemaVersion!==1||!Array.isArray(d.observations)||d.observations.length<2||!d.assessment||!d.methodology)throw Error("Invalid dataset schema");
    const obs=d.observations,a=d.assessment,last=obs.at(-1);
    if(a.date!==d.asOf||last.date!==d.asOf||obs.some((o,i)=>!Number.isFinite(o.score)||o.score<0||o.score>10||(i>0&&o.date<=obs[i-1].date))||!Array.isArray(a.dimensions)||a.dimensions.length!==6||a.dimensions.reduce((n,d)=>n+d.weight,0)!==100)throw Error("Invalid assessment");
  }
  function render(next) {
    validate(next);
    const prevDate=data?.asOf,oldSelected=selected;
    // The canonical schema remains a stability index; the UI derives the risk index.
    data={
      ...next,
      observations:next.observations.map(o=>({...o,score:riskScore(o.score),change:reverse(o.change)})),
      assessment:{...next.assessment,priorScore:riskScore(next.assessment.priorScore),rawDelta:reverse(next.assessment.rawDelta),
        dimensions:next.assessment.dimensions.map(d=>({...d,rating:reverse(d.rating),contribution:reverse(d.contribution)}))},
      methodology:{...next.methodology,
        overview:"0 is lowest relative collapse risk; 5 is the agreed November 21, 2026 reference anchor; 10 is highest relative risk. The risk display is 10 minus the stored stability score. The index is subjective, not a calibrated probability; 5.00 does not mean 50% and neither endpoint means certainty or impossibility.",
        formula:"Rate new evidence in risk terms: −2 materially reduces risk, 0 indicates no verified change, +2 materially increases risk. Contribution = weight ÷ 100 × risk rating × 0.25. The UI sign-reverses the original stability contributions and displays 10 minus the canonical rounded score. The weekly adjustment is bounded at ±0.50; daily research never changes the weekly score. Keep missing evidence neutral and avoid double counting.",
        provenance:next.methodology.provenance+" The displayed risk readings and deltas are inverted consistently; original source JSON and archive notes retain the stability-scale record without rescoring."
      }
    };
    const a=data.assessment,obs=data.observations,last=obs.at(-1),base=obs[0],prior=obs.at(-2);
    set("date",date(data.asOf));set("horizon",data.horizon+" horizon");set("status",a.status);set("score",fixed(last.score));
    $("marker").style.left=last.score*10+"%";
    $("score-scale").setAttribute("aria-label","Index "+fixed(last.score)+" out of 10; higher values indicate higher relative risk.");
    const direction=$("direction");
    const trend=last.change>0?"Risk increased":last.change<0?"Risk decreased":"No material change";
    direction.className="score-direction "+(last.change<0?"improving":last.change===0?"steady":"worsening");
    direction.replaceChildren(el("span",last.change>0?"↗":last.change<0?"↘":"→","direction-icon"),el("span",trend+" · "+sign(last.change)));
    function metric(id,v) { set(id,sign(v));$(id).className="metric-value "+tone(v); }
    metric("change",last.change);metric("total",last.score-base.score);
    set("prior","Change from "+date(prior.date,true));set("baseline","From "+fixed(base.score)+" on "+date(base.date,true));
    set("confidence",last.confidence);
    set("summary-title",last.change>0?"Relative collapse risk increased":last.change<0?"Relative collapse risk decreased":"Index remains unchanged");
    set("summary",a.summary);set("confidence-note",a.confidence);
    $("raw").replaceChildren(document.createTextNode("Raw risk adjustment "),el("strong",sign(a.rawDelta,4)));
    $("watch").replaceChildren(...a.watch.map(s=>el("li",s)));
    dimensions(a);renderHistory();
    const daily = [...(data.dailyLog||[])].reverse();
    set("daily-date", daily.length ? "Latest: "+date(daily[0].date) : "No daily observations");
    $("daily-list").replaceChildren(...daily.map((entry,i)=>{
      const d=el("details");d.open=i===0;
      const head=el("summary");head.append(el("span",date(entry.date),"archive-date"),pill(entry.direction,regionType(entry.direction)),el("span",entry.confidence,"archive-score"));
      const detail=el("div",undefined,"archive-content");
      detail.append(el("p",entry.summary.replace(/Weekly index remains (\d+\.\d+)/,"Stored stability index remains $1")),el("p","Original daily research notes may reference the stored stability score (10 − displayed risk).","legacy-note"),el("p",entry.details),links(entry.sources));
      d.append(head,detail);return d;
    }));
    if(!daily.length)$("daily-list").append(el("p","No daily research entries available.","empty"));
    $("comparison-body").replaceChildren(...(data.comparison?.rows||[]).map(item=>{
      const tr=el("tr");tr.append(el("td",item.indicator),el("td",item.historical),el("td",item.current));return tr;
    }));
    set("comparison-note",data.comparison?.conclusion||"");
    for(const [id,k] of [["overview-note","overview"],["definition","definition"],["formula","formula"],["rubric","confidence"],["provenance","provenance"]])set(id,data.methodology[k]);
    $("loading").hidden=true;$("content").hidden=false;$("export").disabled=false;
    selected=oldSelected&&oldSelected!==prevDate&&obs.some(o=>o.date===oldSelected)?oldSelected:last.date;
    chart();
    if(!ro&&"ResizeObserver" in window){ro=new ResizeObserver(chart);ro.observe($("plot"));}
  }
  async function fetchData(initial=false) {
    if(pollBusy)return;
    pollBusy=true;
    try {
      const embedded=$("inline-dataset");
      const candidate=embedded?JSON.parse(embedded.textContent):await fetch("data/index.json",{cache:"no-store"}).then(r=>{
        if(!r.ok)throw Error("Dataset unavailable");return r.json();
      });
      const nextSignature=JSON.stringify(candidate);
      if(nextSignature!==signature){render(candidate);signature=nextSignature;}
    } catch(e) {
      console.error(e);
      if(initial||!data){set("loading","Could not load validated data. Refresh the dashboard or open the public JSON dataset.");$("loading").hidden=false;}
      // If a refresh fails, retain the last verified rendering.
    } finally {pollBusy=false;}
  }
  document.querySelectorAll("[data-range]").forEach(btn=>btn.addEventListener("click",()=>{
    range=btn.dataset.range;
    document.querySelectorAll("[data-range]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
    chart();
  }));
  $("history-search").addEventListener("input",()=>{historyExpanded=false;if(data)renderHistory();});
  $("history-filter").addEventListener("change",()=>{historyExpanded=false;if(data)renderHistory();});
  $("expand").addEventListener("click",()=>{
    historyExpanded=!historyExpanded;
    $("archive").querySelectorAll("details").forEach(x=>x.open=historyExpanded);
    set("expand",historyExpanded?"Collapse all":"Expand all");
  });
  $("export").addEventListener("click",()=>{
    if(!data)return;
    const q=s=>'"'+String(s??"").replaceAll('"','""')+'"';
    const csv=["date,risk_score,risk_change,confidence,status",...data.observations.map(o=>[o.date,fixed(o.score),o.change===null?"":fixed(o.change),o.confidence,o.status].map(q).join(","))].join("\r\n");
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
    const u=URL.createObjectURL(blob),a=el("a");
    a.href=u;a.download="ai-bubble-risk-index.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),500);
  });
  initTheme();markNav();fetchData(true);
  // Open tabs refresh in place when the host's validated JSON changes.
  if(!$("inline-dataset")){
    setInterval(()=>{if(!document.hidden)fetchData();},60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)fetchData();});
  }
})();
