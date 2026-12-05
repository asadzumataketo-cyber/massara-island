// HTTPS/localhostのブラウザ版だけで登録。Capacitorのネイティブアプリでは不要。
if('serviceWorker' in navigator && !globalThis.Capacitor?.isNativePlatform?.()) {
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>console.warn('オフライン用の準備に失敗しました')));
}
