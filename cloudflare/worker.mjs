const ORIGIN = "https://therealbnaru.github.io";
const UPSTREAM = "https://events.vex.com";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: {"Content-Type":"application/json; charset=utf-8", ...headers}
  });
}

function cors(response) {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", ORIGIN);
  headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  headers.set("Vary", "Origin");
  return new Response(response.body, {status: response.status, headers});
}

function numeric(value, fallback) {
  const string = value ?? fallback;
  if (!/^\d{1,8}$/.test(string)) throw new Error("Invalid numeric parameter");
  return String(Number(string));
}

function upstreamFor(url) {
  const p = url.searchParams;
  let path, params, auth = true, ttl = 300;
  if (url.pathname === "/api/skills") {
    const grade = p.get("grade") ?? "High School";
    if (!["High School", "Middle School"].includes(grade)) throw new Error("Invalid grade");
    path = "/api/seasons/" + numeric(p.get("season"), "204") + "/skills";
    params = {"grade_level":grade}; auth = false; ttl = 900;
  } else if (/^\/api\/(events\/\d{1,8}\/teams|teams\/\d{1,8}\/events)$/.test(url.pathname)) {
    path=url.pathname.replace("/api/","/api/v2/");
    params={page:numeric(p.get("page"),"1"),per_page:"100"};
    if(path.endsWith("/events"))params["season[]"]="204";
    ttl=300;
  } else if (url.pathname === "/api/calendar") {
    const page=numeric(p.get("page"),"1");
    if(+page<1||+page>50)throw new Error("Invalid page");
    path="/api/v2/events";params={"season[]":"204","page":page,"per_page":"250"};ttl=21600;
  } else if (url.pathname === "/api/events") {
    const sku=(p.get("sku")||"").toUpperCase().trim();
    if(!/^(?:RE-V5RC|VE-V5)-\d{2}-\d{4,6}$/.test(sku))throw new Error("Use an event code like RE-V5RC-26-4498");
    path="/api/v2/events";params={"sku[]":sku};ttl=1800;
  } else if (url.pathname === "/api/teams") {
    const number = (p.get("number") ?? "").trim().toUpperCase();
    if (!/^\d{1,8}[A-Z0-9]{0,8}$/.test(number)) throw new Error("Invalid team number");
    path = "/api/v2/teams"; params = {"number[]":number,"program[]":"1","per_page":"20"}; ttl=3600;
  } else if (/^\/api\/teams\/\d{1,8}\/matches$/.test(url.pathname)) {
    path = url.pathname.replace("/api/","/api/v2/");
    params = {"season[]":numeric(p.get("season"),"204"),"page":numeric(p.get("page"),"1"),"per_page":"100"};
  } else if (/^\/api\/events\/\d{1,8}\/(?:skills|divisions\/\d{1,8}\/(matches|rankings))$/.test(url.pathname)) {
    path = url.pathname.replace("/api/","/api/v2/");
    params = {"page":numeric(p.get("page"),"1"),"per_page":"100"};
    ttl=60;
  } else return null;
  const upstream = new URL(path,UPSTREAM);
  Object.entries(params).forEach(([key,value])=>upstream.searchParams.set(key,value));
  return {upstream,auth,ttl};
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return cors(new Response(null,{status:204}));
    if (request.method !== "GET") return cors(json({error:"GET only"},405));
    if (url.pathname === "/health") return cors(json({status:"ok",apiConfigured:Boolean(env.VEX_API_TOKEN)}));
    let route;
    try {route=upstreamFor(url);} catch(error){return cors(json({error:error.message},400));}
    if(!route)return cors(json({error:"Unknown route"},404));
    if(route.auth&&!env.VEX_API_TOKEN)return cors(json({error:"VEX Events API token is not configured"},503));
    const keyUrl=new URL("/cache",url.origin);
    keyUrl.searchParams.set("request",route.upstream.pathname+route.upstream.search);
    const key=new Request(keyUrl.toString());
    const cached=await caches.default.match(key);
    if(cached)return cors(cached);
    const headers={Accept:"application/json"};
    if(route.auth) headers.Authorization="Bearer "+env.VEX_API_TOKEN;
    let response;
    try {response=await fetch(route.upstream,{headers,redirect:"manual"});}
    catch{return cors(json({error:"VEX Events is unavailable"},502));}
    if(!response.ok)return cors(json({error:"VEX Events returned "+response.status},response.status===429?429:502));
    let body;
    try{body=await response.json();
    }catch{return cors(json({error:"VEX Events returned invalid JSON"},502));}
    if(url.pathname==="/api/calendar"){
      body={meta:{last_page:body.meta?.last_page},data:(body.data||[]).map(e=>({
        sku:e.sku,name:e.name,date:e.start?.slice(0,10),city:e.location?.city,region:e.location?.region,country:e.location?.country
      }))};
    }
    const result=json(body,200,{"Cache-Control":"public, max-age="+route.ttl});
    ctx.waitUntil(caches.default.put(key,result.clone()).catch(()=>{}));
    return cors(result);
  }
};