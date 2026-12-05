// macOSでcap add ios後に実行する。テンプレート生成物へ必要な設定を適用。
import {readFile,writeFile,access,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import sharp from 'sharp';
const root=fileURLToPath(new URL('../',import.meta.url)), app=join(root,'ios','App','App'), plist=join(app,'Info.plist');
const buddy='/usr/libexec/PlistBuddy';
const run=cmd=>execFileSync(buddy,['-c',cmd,plist],{stdio:'pipe'});
const set=(key,type,value)=>{try{run('Delete :'+key);}catch{}run('Add :'+key+' '+type+(value===undefined?'':' '+value));};
set('ITSAppUsesNonExemptEncryption','bool','false');
for(const key of ['UISupportedInterfaceOrientations','UISupportedInterfaceOrientations~ipad']){set(key,'array');run('Add :'+key+':0 string UIInterfaceOrientationPortrait');}
set('UIRequiresFullScreen','bool','true');
const delegate=join(app,'AppDelegate.swift');
let swift=await readFile(delegate,'utf8');
const methods=`
    // APNsの登録結果をCapacitorへ中継
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
`;
if(!swift.includes('didRegisterForRemoteNotificationsWithDeviceToken')){
  const last=swift.lastIndexOf('}');if(last<0)throw Error('AppDelegateの形式が変わりました');
  swift=swift.slice(0,last)+methods+swift.slice(last);await writeFile(delegate,swift);
}
const xml='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n';
await writeFile(join(app,'App.entitlements'),xml+'<plist version="1.0"><dict><key>aps-environment</key><string>production</string></dict></plist>\n');
const launch=join(app,'Base.lproj','LaunchScreen.storyboard');
await access(launch);
await writeFile(launch,`<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" version="3.0" toolsVersion="23094" targetRuntime="iOS.CocoaTouch" useAutolayout="YES" launchScreen="YES" initialViewController="VC0">
<dependencies><deployment identifier="iOS"/><plugIn identifier="com.apple.InterfaceBuilder.IBCocoaTouchPlugin" version="23084"/></dependencies>
<scenes><scene sceneID="SC0"><objects><viewController id="VC0" sceneMemberID="viewController"><view key="view" contentMode="scaleToFill" id="V0"><rect key="frame" x="0" y="0" width="390" height="844"/><color key="backgroundColor" red="0.0784" green="0.1294" blue="0.2392" alpha="1" colorSpace="custom" customColorSpace="sRGB"/></view></viewController><placeholder placeholderIdentifier="IBFirstResponder" id="FR0" sceneMemberID="firstResponder"/></objects></scene></scenes></document>`);
const iconDir=join(app,'Assets.xcassets','AppIcon.appiconset');
await mkdir(iconDir,{recursive:true});
const source=join(root,'assets','ui','app-icon.webp');
await sharp(source).resize(1024,1024,{fit:'contain',background:'#14213d'}).flatten({background:'#14213d'}).removeAlpha().png().toFile(join(iconDir,'LegionisIcon.png'));
await writeFile(join(iconDir,'Contents.json'),JSON.stringify({images:[{filename:'LegionisIcon.png',idiom:'universal',platform:'ios',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2)+'\n');
console.log('iOS設定を適用しました。');
