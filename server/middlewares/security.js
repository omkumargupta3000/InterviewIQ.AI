// Browser-origin check for all state-changing requests, independent of CORS.
export function originGuard(origins) {
  const allowed=new Set(origins);
  return (req,res,next)=>{
    if(["GET","HEAD","OPTIONS"].includes(req.method))return next();
    const origin=req.get("Origin");
    if((origin&&!allowed.has(origin))||(!origin&&req.get("Sec-Fetch-Site")==="cross-site"))return res.status(403).json({message:"Origin not allowed"});
    return next();
  };
}
export function limitRequests(max,windowMs,keyFn=req=>req.ip){
  const buckets=new Map();
  return (req,res,next)=>{
    const now=Date.now(),key=String(keyFn(req));
    if(buckets.size>10000)for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);
    if(buckets.size>10000&&!buckets.has(key))return res.status(429).json({message:"Try again later"});
    let bucket=buckets.get(key);
    if(!bucket||bucket.until<=now){bucket={count:0,until:now+windowMs};buckets.set(key,bucket)}
    if(++bucket.count>max){res.set("Retry-After",String(Math.ceil((bucket.until-now)/1000)));return res.status(429).json({message:"Too many requests. Try again later."})}
    return next();
  };
}
