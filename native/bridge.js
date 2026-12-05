// ネイティブ機能の接続口。UIはClaudeが既存画面へ接続する。
import {Capacitor} from '@capacitor/core';
import {PushNotifications} from '@capacitor/push-notifications';
import {Haptics,NotificationType} from '@capacitor/haptics';
const native=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='ios';
let handles=[], token=null;
async function clearListeners(){for(const h of handles)await h.remove();handles=[];}
export async function enablePush(call) {
  if(!native())return {ok:false,reason:'not_native'};
  if(typeof call!=='function')throw Error('認証済みAPI関数が必要です');
  let permission=await PushNotifications.checkPermissions();
  if(permission.receive==='prompt'||permission.receive==='prompt-with-rationale')permission=await PushNotifications.requestPermissions();
  if(permission.receive!=='granted')return {ok:false,reason:'permission'};
  await clearListeners();
  handles.push(await PushNotifications.addListener('registration',async data=>{
    token=data.value;
    try{await call('push_register',{platform:'ios',token});}catch{console.warn('通知登録に失敗しました');}
  }));
  handles.push(await PushNotifications.addListener('registrationError',()=>console.warn('端末の通知登録に失敗しました')));
  handles.push(await PushNotifications.addListener('pushNotificationReceived',()=>{void attackHaptic();}));
  await PushNotifications.register(); return {ok:true};
}
export async function disablePush(call) {
  if(!native())return;
  // トークンが未取得の場合はOSの登録を解除してからアプリ側で全通知設定をOFFにする。
  if(token)await call('push_unregister',{platform:'ios',token});
  await PushNotifications.unregister();
  await clearListeners(); token=null;
}
export async function attackHaptic() { if(!native())return;try{await Haptics.notification({type:NotificationType.Warning});}catch{} }
globalThis.LegionisNative=Object.freeze({enablePush,disablePush,attackHaptic,isAvailable:native});
