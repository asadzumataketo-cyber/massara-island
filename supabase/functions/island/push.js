// APNs通知。資格情報はサーバーの環境変数のみ。鍵がない場合は何もしない。
export const DEFAULT_NOTIFY = Object.freeze({attacked:true,troops:true,shield:true});
export function notifySettings(value) { const out={...DEFAULT_NOTIFY}; for(const k of Object.keys(out)) if(typeof value?.[k]==='boolean')out[k]=value[k]; return out; }
export function notificationText(kind,detail={}) { if(kind==='attacked'){const pct=Math.max(0,Math.min(100,Math.floor(Number(detail.pct)||0)));return {title:'島が攻められた！',body:`${String(detail.name||'相手').slice(0,12)}に攻め込まれた！ ${pct}%壊された`};} if(kind==='troops')return {title:'訓練完了！',body:'新しい兵が育ったよ。島を確認しよう。'};if(kind==='shield')return {title:'保護がもうすぐ終了',body:'島の守りを確認しよう。'};return null; }
export function pushConfig(env) { const c={id:env('APNS_KEY_ID'),team:env('APNS_TEAM_ID'),key:env('APNS_KEY'),topic:env('APNS_TOPIC'),sandbox:env('APNS_SANDBOX')==='true'}; return c.id&&c.team&&c.key&&c.topic?c:null; }
export function normalizeToken(value,platform){if(typeof value!=='string')return null;const token=value.trim();if(platform==='ios')return /^[a-fA-F0-9]{32,512}$/.test(token)&&token.length%2===0?token.toLowerCase():null;if(platform==='web')return /^[A-Za-z0-9_-]{16,512}$/.test(token)?token:null;return null;}
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
let cached;
async function providerToken(c,now) {
  const iat = Math.floor(now/1000);
  if (cached && cached.id===c.id && cached.team===c.team && cached.key===c.key && iat>=cached.iat && iat-cached.iat<45*60) return cached.token;
  const raw = c.key.replace(/\\n/g,'\n').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
  const key = await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(raw),x=>x.charCodeAt(0)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const head = b64url(enc.encode(JSON.stringify({alg:'ES256',kid:c.id})));
  const claims = b64url(enc.encode(JSON.stringify({iss:c.team,iat})));
  const unsigned = head+'.'+claims;
  const sig = new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(unsigned)));
  const token = unsigned+'.'+b64url(sig); cached={id:c.id,team:c.team,key:c.key,iat,token}; return token;
}
export async function sendNotification({env,settings,kind,detail,tokens,fetcher=globalThis.fetch,now=Date.now()}) {
  const config=pushConfig(env), message=notificationText(kind,detail);
  if(!config||!message||!notifySettings(settings)[kind])return {sent:0,failed:0,skipped:true};
  const ios=[...new Set(tokens.filter(r=>r.platform==='ios').map(r=>normalizeToken(r.token,'ios')).filter(Boolean))].slice(0,20);
  if(!ios.length)return {sent:0,failed:0,skipped:true};
  let jwt;
  try { jwt=await providerToken(config,now); } catch { return {sent:0,failed:ios.length}; }
  const host=config.sandbox?'https://api.sandbox.push.apple.com':'https://api.push.apple.com';
  const results=await Promise.all(ios.map(async token=>{
    try {
      const res=await fetcher(host+'/3/device/'+token,{method:'POST',headers:{authorization:'bearer '+jwt,'apns-topic':config.topic,'apns-push-type':'alert','apns-priority':'10','content-type':'application/json'},body:JSON.stringify({aps:{alert:message,sound:'default'}}),signal:AbortSignal.timeout(2500)});
      // トークンと本文をログに出さない。APNsの応答は消費する。
      try { await res.text(); } catch {}
      return res.ok;
    } catch { return false; }
  }));
  return {sent:results.filter(Boolean).length,failed:results.filter(x=>!x).length};
}
