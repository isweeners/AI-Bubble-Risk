#!/usr/bin/env python3
"""Validate public AI Bubble Risk Index documents, including append-only history."""
import json, sys
from decimal import Decimal as D, ROUND_HALF_UP
from datetime import date
from urllib.parse import urlparse
from pathlib import Path

def require(v, msg):
    if not v:
        raise ValueError(msg)
def load(path):
    def pairs(items):
        result = {}
        for key,value in items:
            require(key not in result, "Duplicate key: "+key)
            result[key]=value
        return result
    def bad(v):
        raise ValueError("Invalid numeric constant: "+v)
    return json.loads(Path(path).read_text(encoding="utf-8"),parse_float=D,object_pairs_hook=pairs,parse_constant=bad)
def txt(obj,*keys):
    require(all(isinstance(obj.get(k),str) and obj[k].strip() for k in keys),"Missing required text: "+", ".join(keys))
def num(n):
    require(type(n) in (int,D),"Not a number")
    return D(n)
def score(n):
    n=num(n)
    require(n.is_finite() and 0<=n<=10 and n==n.quantize(D(".01")),"Invalid score")
    return n
def dates(items):
    require(isinstance(items,list),"Expected list")
    ds=[date.fromisoformat(item["date"]) for item in items]
    require(ds==sorted(set(ds)) and all(x.isoformat()==o["date"] for x,o in zip(ds,items)),"Dates duplicated, malformed or unsorted")
def links(items):
    require(isinstance(items,list),"Invalid sources list")
    for link in items:
        txt(link,"label","url")
        url=urlparse(link["url"])
        require(url.scheme=="https" and bool(url.hostname) and not url.username and not url.password and url.hostname not in ("chatgpt.com","www.chatgpt.com","chat.openai.com"),"Non-public or invalid source URL")
def verify(d):
    require(d["schemaVersion"]==1,"Incompatible schema")
    txt(d,"asOf","timezone","horizon")
    require(d["timezone"]=="America/Los_Angeles","Unexpected timezone")
    obs=d["observations"]; dates(obs)
    require(len(obs)>=2,"Insufficient historical observations")
    require(obs[0]["date"]=="2026-11-21" and score(obs[0]["score"])==5 and obs[0]["change"] is None,"Baseline changed")
    for i,o in enumerate(obs):
        txt(o,"confidence","status","summary","details"); score(o["score"]); links(o["sources"])
        if i: require(score(o["score"])-score(obs[i-1]["score"])==num(o["change"]),"Historical delta mismatch")
    a=d["assessment"]; txt(a,"date","status","summary","confidence")
    require(a["date"]==d["asOf"]==obs[-1]["date"],"Assessment date mismatch")
    expected={"Valuations":20,"Earnings and monetization":20,"AI infrastructure spending":20,"Market sentiment":15,"Economic conditions":15,"Historical parallels":10}
    dims=a["dimensions"]
    require(len(dims)==6 and {x["name"]:x["weight"] for x in dims}==expected,"Scoring dimensions/weights changed")
    raw=D(0)
    for x in dims:
        txt(x,"name","rationale"); r=x["rating"]
        require(type(r) is int and -2<=r<=2,"Invalid rating")
        contrib=num(x["weight"])/100*r*D(".25")
        require(contrib==num(x["contribution"]),"Contribution mismatch"); raw+=contrib
    require(raw==num(a["rawDelta"]),"Net adjustment mismatch")
    prior=score(a["priorScore"])
    require(prior==score(obs[-2]["score"]),"Prior score mismatch")
    result=max(D(0),min(D(10),prior+raw)).quantize(D(".01"),rounding=ROUND_HALF_UP)
    require(result==score(obs[-1]["score"]),"Current score mismatch")
    require(isinstance(a["developments"],list),"Invalid developments")
    for x in a["developments"]:
        txt(x,"name","direction","summary"); links(x["sources"])
    require(isinstance(a["watch"],list) and all(isinstance(x,str) and x.strip() for x in a["watch"]),"Invalid watchlist")
    daily=d["dailyLog"]; dates(daily)
    for x in daily:
        txt(x,"direction","confidence","summary","details"); links(x["sources"])
        require("score" not in x,"Daily watch cannot assign a new score")
    comp=d["comparison"]; txt(comp,"conclusion")
    require(isinstance(comp["rows"],list),"Invalid comparison rows")
    for x in comp["rows"]: txt(x,"indicator","historical","current")
    txt(d["methodology"],"overview","definition","formula","confidence","provenance")
    return obs,daily
try:
    d=load(sys.argv[1]); obs,daily=verify(d)
    if len(sys.argv)>2:
        old=load(sys.argv[2]); old_obs,old_daily=verify(old)
        new_scores={o["date"]:score(o["score"]) for o in obs}
        require(all(new_scores.get(o["date"])==score(o["score"]) for o in old_obs),"Historical score removed or changed; review correction manually")
        require(set(x["date"] for x in old_daily)<=set(x["date"] for x in daily),"Daily history removed")
        require(d["asOf"]>=old["asOf"],"Assessment rollback")
    print(f"Validated {len(obs)} score observations through {d['asOf']}: {score(obs[-1]['score']):.2f}; {len(daily)} daily entries.")
except Exception as e:
    print("Rejected dataset: "+str(e),file=sys.stderr); sys.exit(1)
