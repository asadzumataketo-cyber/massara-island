// 画面（Board 01〜10）。島の3Dとタップは game.js、決まりごとは screens.js。ここは描くことと、押された時の呼び出しだけ。
import * as G from './rules.js';
import * as S from './screens.js';
import { rises } from './gfx.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const A = n => `assets/ui/${n}.webp`;
const img = (n, alt = '', cls = '') => `<img src="${A(n)}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''}>`;
const ico = (n, cls = 'ico') => `<svg class="${cls}" aria-hidden="true"><use href="#${n}"/></svg>`;
const RESK = ['w', 's', 'i', 'f', 'e'];
const RN = { w: '木', s: '石', i: '鉄', f: '食料', e: 'エネルギー' };
const capImg = k => 'cap-' + k, troopImg = k => 'troop-' + k;

export function initUI(ctx) {
  const nav = S.createNav();
  const scr = $('scr'), body = $('scrB'), foot = $('scrF');
  let page = null;            // 今の画面 { id, arg, acts }
  const memo = { targets: null, sel: null, intel: {}, rankKey: 'power', codexTab: 'all', buildTab: 'bld', pick: 'mars', pull: null, sortieTab: 'list', linkTab: 'show', ob: 0 };
  const V = () => ctx.V();

  /* ---------- 画面の出し入れ ---------- */
  function show(id, arg) {
    nav.open(id); render(id, arg);
  }
  function render(id, arg) {
    const def = SCREENS[id]; if (!def) return;
    const keep = page && page.id === id ? body.scrollTop : 0;
    const v = V(), out = def(arg, v) || {};
    page = { id, arg, acts: out.acts || {}, back: out.back };
    scr.className = 'scr' + (out.art ? ' art' : '');
    $('scrH').hidden = !!out.art;
    $('scrT').textContent = out.title || '';
    $('scrBack').hidden = out.back === false;
    $('scrGear').hidden = !out.gear;
    body.innerHTML = out.body || '';
    foot.innerHTML = out.foot || '';
    scr.hidden = false; ctx.screenOn(true);
    if (out.after) out.after();
    body.scrollTop = keep;
  }
  function close() { scr.hidden = true; page = null; nav.home(); ctx.screenOn(false); }
  function back() {
    if (page && page.acts.$back) return page.acts.$back();
    const to = nav.back();
    if (to === 'home') { if (ctx.started()) close(); else { nav.home(); show('title'); } }
    else render(to);
  }
  function refresh() { if (page) render(page.id, page.arg); }
  $('scrBack').onclick = back;
  $('scrGear').onclick = () => show('settings');
  scr.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled || !page) return;
    const f = page.acts[b.dataset.act]; if (f) f(b.dataset.v, b);
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || scr.hidden) return;
    const a = S.escAction(page); if (a === 'back') back(); else if (a === 'skip') page.acts.skip();
  });

  const tabs = (key, list) => `<div class="tabs" role="tablist">${list.map(([k, n]) => `<button role="tab" data-act="tab" data-v="${key}:${k}" aria-selected="${memo[key] === k}">${esc(n)}</button>`).join('')}</div>`;
  const tabAct = v => { const [k, x] = v.split(':'); memo[k] = x; refresh(); };
  const busyBtn = async (b, f) => { if (b) b.disabled = true; try { await f(); } catch (e) { } finally { if (b && b.isConnected) b.disabled = false; } };

  /* ---------- 画面ごとの中身 ---------- */
  const SCREENS = {
    // Board 01 タイトル
    title: () => ({
      art: true, back: false,
      body: `<div class="title-art">${img('title-art', 'INSULA LEGIONIS ―ローマの島開拓戦記―')}</div>
        <div class="side"><p class="title-sub">レギオニス・アイランド</p><div class="title-acts">
          <button class="btn" data-act="start">ゲーム開始</button>
          <button class="btn cream" data-act="link">${ico('i-link')}データ連携</button></div></div>`,
      acts: { start: () => ctx.cred() ? ctx.boot() : show('make'), link: () => { memo.linkTab = ctx.cred() ? 'show' : 'input'; show('link'); } }
    }),
    // Board 01 島を作る
    make: () => ({
      title: '島を作る',
      body: `<p class="lead">あなただけの島を作って、レギオニス・アイランドの世界に出発しましょう！</p>
        <label class="field" for="nm">島の名前</label><input class="inp" id="nm" maxlength="12" placeholder="例：アポロンの島" autocomplete="off">
        <p class="muted">12文字まで。ほかの島の人にも見えます。</p>
        <div class="isle-art">${img('splash', '')}</div>`,
      foot: `<button class="btn" data-act="go">この名前で始める</button>`,
      after: () => setTimeout(() => $('nm') && $('nm').focus({ preventScroll: true }), 300),
      acts: {
        go: (_, b) => {
          const name = $('nm').value.trim(); if (!name) return ctx.toast('島の名前を入れてください');
          busyBtn(b, async () => { const j = await ctx.call('join', { name }); ctx.setCred({ id: j.id, secret: j.secret }); close(); ctx.boot(j); });
        }
      }
    }),
    // Board 01 データ連携
    link: () => {
      const c = ctx.cred(), code = c ? c.id + '.' + c.secret : '';
      const show_ = memo.linkTab === 'show';
      return {
        title: 'データ連携',
        body: `<p class="lead">別のスマホに島を引き継ぎます</p>
          ${tabs('linkTab', [['show', '合言葉を表示'], ['input', '合言葉を入力']])}
          ${show_ ? (c ? `<div class="sec">あなたの合言葉</div><div class="code"><span id="code">${esc(code)}</span><button class="circ" style="position:static;background:var(--navy)" data-act="copy" aria-label="コピー">${ico('i-copy')}</button></div>
            <p class="muted">新しいスマホの「合言葉を入力」で入れると、同じ島で遊べます。合言葉に期限はありません。人には絶対に見せないでください。</p>`
            : `<div class="empty">島を作ると合言葉が表示されます</div>`)
          : `<label class="field" for="rc">合言葉</label><input class="inp" id="rc" placeholder="前のスマホで表示した合言葉" autocomplete="off">
            <p class="muted">前のスマホの「設定 → データ連携」で表示できます。</p>`}`,
        foot: show_ ? '' : `<button class="btn navy" data-act="restore">${ico('i-check')}確認</button>`,
        acts: {
          tab: tabAct,
          copy: () => { if (!navigator.clipboard) return ctx.toast('長押しでコピーしてください'); navigator.clipboard.writeText(code).then(() => ctx.toast('コピーしました'), () => ctx.toast('長押しでコピーしてください')); },
          restore: (_, b) => {
            const pass = S.parsePass($('rc').value); if (!pass) return ctx.toast('合言葉の形が違います');
            const old = ctx.cred();
            busyBtn(b, async () => {
              ctx.setCred(pass, true);
              try { await ctx.call('state'); } catch (e) { ctx.setCred(old, true); throw e; }
              ctx.setCred(ctx.cred()); close(); ctx.boot(); ctx.toast('おかえりなさい！');
            });
          }
        }
      };
    },
    // Board 02 はじめの案内
    onboard: () => {
      const i = memo.ob, p = S.ONBOARD[i];
      return {
        art: true, back: false,
        body: `<div class="mnv">${img('minerva', 'ミネルヴァ')}</div>
          <div class="side"><div class="talk parch"><b class="nm plq rib">ミネルヴァ</b><h2>${esc(p.title)}</h2><p>${esc(p.text)}</p>
            <div class="row"><button class="btn cream sm" data-act="skip">スキップ</button><button class="btn navy sm" data-act="next">次へ</button></div></div>
            <div class="dots" aria-label="${i + 1}枚目／${S.ONBOARD.length}枚">${S.ONBOARD.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div></div>`,
        acts: { next: () => { if (memo.ob < S.ONBOARD.length - 1) { memo.ob++; refresh(); } else show('summon'); }, skip: () => show('summon') }
      };
    },
    // Board 02 神託召喚
    summon: () => ({
      art: true, back: false,
      body: `<div class="altar" id="altar"><div class="rays"></div><div class="tcard">${ico('temple', '')}</div></div>
        <div class="side altar-wrap" style="padding:16px 20px calc(var(--bot) + 16px);background:var(--navy-d)">
          <h1 class="rib" style="font-size:26px"><svg class="lau" aria-hidden="true"><use href="#laurel"/></svg>神託召喚<svg class="lau r" aria-hidden="true"><use href="#laurel"/></svg></h1>
          <span class="sub-rib">― デウス・インヴォカティオ ―</span>
          <p class="altar-t" style="margin-top:10px">神々の導きにより、あなたの隊長が召喚されます</p>
          <button class="btn" data-act="go">タップで召喚</button></div>`,
      acts: {
        go: (_, b) => busyBtn(b, async () => {
          let j;
          try { j = await ctx.call('gacha0'); }
          catch (e) { if (!S.needGacha(V())) { show('summonRes', V().st.captain); } return; }
          $('altar').classList.add('go');
          await new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 50 : 1700));
          show('summonRes', j.out && j.out.captain || V().st.captain);
        })
      }
    }),
    // Board 02 召喚結果
    summonRes: k => {
      const c = S.captainCard(k);
      return {
        title: '召喚結果', back: false,
        body: `<div class="cres"><div class="portrait">${img(capImg(k), c.n)}<b class="plq">${esc(c.n)}</b></div>
          <dl><div><dt>名前</dt><dd>${esc(c.n)}</dd></div><div><dt>中の人</dt><dd>${esc(c.who)} さん</dd></div><div><dt>得意なこと</dt><dd>${esc(c.good)}</dd></div><div><dt>癖</dt><dd>${esc(c.quirk)}</dd></div></dl></div>
          <div class="follow">${img('troop-mars', '')}${img('troop-mars', '')}${img('troop-mars', '')}</div>
          <p class="follow-t">${esc(S.FOLLOWERS)}</p>`,
        foot: `<button class="btn navy" data-act="ok">OK</button>`,
        acts: { ok: () => { close(); ctx.toast('兵が' + S.armyTotal(V()) + '人になった'); } }
      };
    },
    // Board 04 建設
    build: (_, v) => {
      const list = S.buildCatalog(v).filter(x => x.cat === memo.buildTab), r = ctx.disp();
      return {
        title: '建設', gear: true,
        body: `${tabs('buildTab', [['bld', '建物'], ['def', '防衛']])}<p class="lead">建てる物を選んでください</p>
          <div class="tiles">${list.map(x => {
            const short = x.can && !x.lock && S.shortage(x.cost, r).length;
            const cost = x.can ? Object.entries(x.cost).map(([k, n]) => `<span class="${(r[k] || 0) >= n ? '' : 'no'}">${RN[k]}${n}</span>`).join(' ') || '無料' : esc(x.note);
            return `<button class="tile${x.lock || !x.can ? ' lock' : ''}" data-act="pick" data-v="${x.k}" aria-label="${esc(x.n)}${x.lock ? '（' + esc(x.lock) + '）' : short ? '（素材が足りない）' : ''}">
              <img src="${ctx.thumb(x.k)}" alt="" data-thumb="${x.k}"><b>${esc(x.n)}</b><small>${x.lock ? esc(x.lock) : cost}</small></button>`;
          }).join('')}</div>`,
        after: () => ctx.thumbsReady().then(() => body.querySelectorAll('[data-thumb]').forEach(i => { i.src = ctx.thumb(i.dataset.thumb); })),
        acts: {
          tab: tabAct,
          pick: k => {
            const x = S.buildCatalog(V()).find(o => o.k === k);
            if (!x.can) return ctx.toast(x.note);
            if (x.lock) return ctx.toast(x.lock);
            const short = S.shortage(x.cost, ctx.disp());
            if (short.length) return shortDlg(x, short);
            close(); ctx.place(k);
          }
        }
      };
    },
    // Board 05 訓練
    train: (_, v) => {
      const bars = v.st.blds.map((b, i) => [b, i]).filter(([b]) => b.t === 'barracks');
      return {
        title: '訓練所', gear: true,
        body: `<p class="lead">兵舎で村人が兵を育てます。育てる兵を選びましょう</p>
          <div class="troops">${Object.keys(G.TROOPS).map(k => { const t = S.troopInfo(k); return `<div class="troop">${img(troopImg(k), t.n)}<b>${esc(t.n)}</b><span class="badge info">${esc(t.role)}</span>
            <dl><dt>攻撃</dt><dd>${t.dmg}</dd><dt>HP</dt><dd>${t.hp}</dd><dt>射程</dt><dd>${(t.range / 100).toFixed(1)}</dd><dt>時間</dt><dd>${t.mins}分</dd></dl><small class="muted">${esc(t.cost)}</small></div>`; }).join('')}</div>
          <div class="sec">育てる兵の切り替え</div>
          ${bars.length ? bars.map(([b], n) => `<div class="bar"><h4>兵舎${bars.length > 1 ? n + 1 : ''}</h4>${trainSeg(b)}</div>`).join('') : `<div class="empty">兵舎がまだありません（${S.unlockText(G.BD.barracks.lv)}で建てられます）</div>`}
          <div class="sec">部隊の内訳</div>${armyBox(v)}`,
        foot: bars.length ? '' : `<button class="btn navy" data-act="build">建設へ</button>`,
        acts: { train: (val, b) => doTrain(val, b), build: () => { memo.buildTab = 'def'; show('build'); } }
      };
    },
    army: (_, v) => ({ title: '部隊の内訳', body: `<p class="lead">今の部隊と隊長の状態です</p>${armyBox(v)}`, foot: `<button class="btn cream" data-act="altar">追加召喚</button><button class="btn navy" data-act="go">訓練所へ</button>`, acts: { go: () => show('train'), altar: () => { memo.pull = null; show('altar'); } } }),
    // 追加召喚（1回100アウルム・単発）と所持隊長・出撃隊長の選択
    altar: (_, v) => {
      const p = S.summonPanel(v), res = page && page.id === 'altar' ? memo.pull : null; // 前回の結果は、開き直したら出さない
      if (!p.show) return { title: '追加召喚', body: '<div class="empty">はじめの神託召喚を済ませると使えます</div>' };
      return {
        title: '追加召喚',
        body: `<p class="lead">${img('res-c', '')} ${G.CUR.c} <b class="num">${S.fmt(p.coins)}</b>　／　1回 ${p.cost}</p>
          <p class="lead">ジュエル <b class="num">${S.fmt(p.jewels)}</b>　／　1回 ${p.jCost}</p>
          ${p.pityText ? `<p class="lead"><b>${esc(p.pityText)}</b></p>` : ''}
          ${res ? `<div class="empty"><b>${esc(S.summonResultText(res))}</b></div>` : ''}
          ${p.allOwned ? `<div class="sec">隊長枠は、好きな兵1人になります</div>${tabs('pick', Object.keys(G.TROOPS).map(k => [k, G.TROOPS[k].n]))}` : ''}
          <div class="sec">召喚の確率</div>
          <div class="rows">${p.rates.map(x => `<div class="kv"><span>${esc(x.n)}</span><b class="num">${x.pct}%</b></div>`).join('')}</div>
          <p class="lead"><small>${esc(p.rateNote)}${esc(p.pityNote)}</small></p>
          <div class="sec">持っている隊長（出撃に連れて行く1人を選ぶ）</div>
          <div class="rows">${p.owned.map(c => `<button class="kv" data-act="cap" data-v="${esc(c.k)}" aria-pressed="${c.active}">${img(capImg(c.k), '')}<span>${esc(c.n)}</span><b>${c.active ? '出撃中' : '選ぶ'}</b></button>`).join('')}</div>`,
        foot: `<button class="btn" data-act="pull" ${p.canPull ? '' : 'disabled'}>召喚する<small>${p.canPull ? G.CUR.c + p.cost : G.CUR.c + 'が足りない'}</small></button><button class="btn cream" data-act="pullj" ${p.canPullJ ? '' : 'disabled'}>ジュエルで引く<small>${esc(p.jLabel)}</small></button>`,
        acts: {
          tab: tabAct,
          pull: (_, b) => busyBtn(b, async () => {
            const j = await ctx.call('gacha', { rid: crypto.randomUUID(), pick: memo.pick || 'mars', pay: 'c' });
            memo.pull = j.out; refresh();
          }),
          pullj: (_, b) => busyBtn(b, async () => {
            const j = await ctx.call('gacha', { rid: crypto.randomUUID(), pick: memo.pick || 'mars', pay: 'j' });
            memo.pull = j.out; refresh();
          }),
          cap: (k, b) => busyBtn(b, async () => { await ctx.call('setcaptain', { k }); refresh(); })
        }
      };
    },
    // Board 06 出撃
    sortie: (_, v) => {
      const list = memo.targets;
      const sel = list && list.find(p => p.id === memo.sel);
      const gate = sel ? S.attackGate(v, sel, ctx.now()) : { ok: false, why: '' };
      const hide = G.count(v.st, 'hideout');
      if (memo.sortieTab === 'def') return defenseScreen(v);
      return {
        title: '攻撃先の選択', gear: true,
        body: `${tabs('sortieTab', [['list', '一覧'], ['def', '守りの記録']])}<p class="lead">出撃する相手の島を選んでください</p>
          ${!list ? '<div class="empty">読み込み中…</div>' : !list.length ? '<div class="empty">まだほかの島がありません。友達にこのページを送って、島を作ってもらいましょう</div>'
            : `<div class="rows">${list.map(p => `<button class="isle" data-act="sel" data-v="${esc(p.id)}" aria-pressed="${p.id === memo.sel}"><span class="em"><svg aria-hidden="true"><use href="#isle"/></svg></span><div>
              <h4>${esc(p.name)}${p.shield > 0 ? `<span class="badge sh">保護中 ${S.fmtLeft(p.shield)}</span>` : ''}${p.revenge ? '<span class="badge rest">仕返し</span>' : ''}${p.scouted ? '<span class="badge ok">偵察済み</span>' : ''}</h4>
              <p><span>${img('power', '総合力')}<b class="num">${S.fmt(p.power)}</b></span><span>${img('trophy', 'トロフィー')}<b class="num">${S.fmt(p.trophies)}</b></span></p></div></button>`).join('')}</div>`}
          <p style="margin-top:14px"><button class="btn cream sm" data-act="rank">${ico('i-trophy')}ランキングを見る</button></p>`,
        foot: `<div class="dock">
          <button class="btn" data-act="attack" ${sel && gate.ok ? '' : 'disabled'}>${ico('i-swords')}攻め込む<small>${sel ? (gate.ok ? 'エネルギー' + G.ENERGY.battle : esc(gate.why)) : '島を選ぶ'}</small></button>
          <button class="btn navy" data-act="scout" ${sel && !(sel.shield > 0) ? '' : 'disabled'}>${ico('i-scout')}偵察<small>食料${G.COST.scout.f}</small></button>
          <button class="btn navy" data-act="spy" ${sel && !(sel.shield > 0) && hide ? '' : 'disabled'}>${ico('i-spy')}スパイ<small>${hide ? '石10・食料10' : '隠れ家が要る'}</small></button></div>`,
        after: () => { if (!memo.targets) loadTargets(); },
        acts: {
          tab: tabAct, sel: id => { memo.sel = id; refresh(); }, rank: () => show('ranking'),
          attack: () => show('prep', memo.sel),
          scout: (_, b) => busyBtn(b, async () => { const j = await ctx.call('scout', { to: memo.sel }); keepIntel(memo.sel, 'scout', j.out); show('intel', memo.sel); }),
          spy: () => ctx.dlg('スパイを送る？', '成功すると素材を盗み、たまに建物を燃やします。失敗すると村人が捕まり、寝返ることも。攻撃すると自分の保護は消えます。', [['やめる'], ['送る', () => {
            ctx.call('spy', { to: memo.sel }).then(j => { keepIntel(memo.sel, 'spy', j.out); show('intel', memo.sel); }).catch(() => { });
          }]])
        }
      };
    },
    // Board 06 偵察・スパイの結果
    intel: id => {
      const p = (memo.targets || []).find(x => x.id === id) || { name: '？', power: 0, trophies: 0 }, I = memo.intel[id] || {};
      const sc = I.scout, sp = I.spy, ago = t => Math.max(0, Math.round((Date.now() - t) / 60000)) + '分前';
      return {
        title: '偵察・スパイの結果',
        body: `<p class="lead">${esc(p.name)}の調査報告</p>${isleHead(p)}
          ${sc ? `<div class="report" style="margin-top:12px"><h4>${ico('i-scout')}偵察結果（基本情報）<small>${ago(sc.at)}</small></h4><dl>
            <dt>素材</dt><dd>${['w', 's', 'i', 'f'].map(k => RN[k] + S.fmt(sc.o.r[k])).join('・')}</dd>
            <dt>兵</dt><dd>${S.fmt(sc.o.army)}人</dd><dt>村人</dt><dd>${sc.o.villagers}人</dd><dt>スペクラ</dt><dd>${sc.o.towers}基</dd>
            <dt>隠れ家</dt><dd>${sc.o.hideouts}軒</dd><dt>建物</dt><dd>${sc.o.blds}棟</dd><dt>防衛力</dt><dd>${sc.o.def}</dd></dl></div>` : ''}
          ${sp ? `<div class="report spy" style="margin-top:12px"><h4>${ico('i-spy')}スパイ結果<small>${ago(sp.at)}</small></h4><dl>
            ${sp.o.ok ? `<dt>結果</dt><dd>成功</dd><dt>盗んだ物</dt><dd>${sp.o.stole ? RN[sp.o.stole[0]] + S.fmt(sp.o.stole[1]) : 'なし'}</dd>${sp.o.burnt ? `<dt>燃やした</dt><dd>${esc(sp.o.burnt)}</dd>` : ''}`
              : `<dt>結果</dt><dd>失敗</dd><dt>捕まった村人</dt><dd>${esc(sp.o.traitor || 'なし')}</dd>${sp.o.joined ? '<dt>その後</dt><dd>向こうの島に寝返った</dd>' : ''}`}</dl></div>` : ''}
          ${!sc && !sp ? '<div class="empty">まだ調べていません</div>' : ''}`,
        foot: `<button class="btn" data-act="go" ${S.attackGate(V(), p, ctx.now()).ok ? '' : 'disabled'}>${ico('i-swords')}出撃準備へ</button>`,
        acts: { go: () => show('prep', id) }
      };
    },
    // Board 06 出撃準備
    prep: (id, v) => {
      const p = (memo.targets || []).find(x => x.id === id); if (!p) return SCREENS.sortie(null, v);
      const cs = S.capStatus(v, ctx.now()), gate = S.attackGate(v, p, ctx.now()), e = Math.floor(ctx.disp().e || 0), need = G.ENERGY.battle;
      return {
        title: '出撃準備',
        body: `<p class="lead">部隊を編成して出撃します</p>${isleHead(p)}
          <div class="sec">隊長</div>${capLine(v)}
          <div class="sec">出撃する部隊</div>
          <div class="troops">${S.troopRows(v).map(t => `<div class="troop">${img(troopImg(t.k), '')}<b>${esc(t.n)}</b><b class="num" style="font-size:18px">${S.fmt(t.count)}</b></div>`).join('')}</div>
          <div class="kv" style="margin-top:8px"><span>合計</span><b class="num">${S.fmt(S.armyTotal(v))}人${cs.ok ? '＋隊長' : ''}</b></div>
          <div class="sec">総合力</div><div class="vs"><div><small>相手</small><b class="num">${S.fmt(p.power)}</b></div><span class="muted">対</span><div><small>あなた</small><b class="num">${S.fmt(v.total)}</b></div></div>
          <div class="sec">エネルギー</div><div class="energy">${img('res-e', '')}エネルギーを<em>${need}</em>使う</div>
          <div class="kv" style="margin-top:8px">${img('res-e', '')}<span>今のエネルギー</span><b class="num" style="${e < need ? 'color:var(--bad)' : ''}">${e} / ${need}</b></div>
          ${gate.ok ? '' : `<p class="warn" style="margin-top:8px">${esc(gate.why === 'エネルギーが足りない' ? 'エネルギーが足りません（フルメンで作れます）' : gate.why === '兵がいない' ? '兵がいません。兵舎で育てるか、隊長が休み終わるのを待ちましょう' : '相手は保護中です')}</p>`}
          <p class="muted" style="margin-top:8px">攻め込むと、自分の保護は消えます。偵察30秒のあと戦闘90秒。</p>`,
        foot: `<button class="btn" data-act="go" ${gate.ok ? '' : 'disabled'}>${ico('i-swords')}出撃する</button>`,
        acts: { go: (_, b) => { b.disabled = true; ctx.battle(p.id, p.name).catch(() => ctx.toast('戦闘を始められませんでした')).finally(() => { memo.targets = null; }); } }
      };
    },
    // Board 08 守りの記録
    defense: (_, v) => defenseScreen(v, true),
    // Board 09 ランキング
    ranking: (_, v) => {
      const key = memo.rankKey, rows = memo.rank ? S.rankRows(memo.rank, v.id, key) : null, mine = rows && rows.find(r => r.mine);
      return {
        title: '総合力ランキング',
        body: `${tabs('rankKey', [['power', '総合力'], ['trophies', 'トロフィー']])}<p class="lead">${key === 'power' ? '島の「総合力」の順位です' : '総合力の上位20島をトロフィーで並べています'}</p>
          ${!rows ? '<div class="empty">読み込み中…</div>' : `<table class="rank"><thead><tr><th>順位</th><th>島の名前</th><th>総合力</th><th>トロフィー</th></tr></thead><tbody>
            ${rows.map(r => `<tr class="${r.mine ? 'mine' : ''}"><td><span class="medal ${r.rank <= 3 ? 'm' + r.rank : ''}">${r.rank}</span></td><td>${esc(r.name)}${r.mine ? '（あなた）' : ''}</td><td class="num">${S.fmt(r.power)}</td><td class="num">${S.fmt(r.trophies)}</td></tr>`).join('')}
            ${mine ? '' : `<tr class="mine"><td><span class="medal">―</span></td><td>${esc(v.name)}（あなた）</td><td class="num">${S.fmt(v.total)}</td><td class="num">${S.fmt(v.trophies)}</td></tr>`}</tbody></table>`}`,
        after: () => { if (!memo.rank) ctx.call('ranking').then(j => { memo.rank = j.list || []; if (page && page.id === 'ranking') refresh(); }).catch(() => { }); },
        acts: { tab: tabAct }
      };
    },
    // Board 09 図鑑
    codex: (_, v) => {
      const all = S.codexEntries(v), t = memo.codexTab, list = t === 'all' ? all : all.filter(x => x.kind === t);
      const cnt = k => all.filter(x => k === 'all' || x.kind === k).length;
      return {
        title: '図鑑一覧', gear: true,
        body: `${tabs('codexTab', [['all', 'すべて(' + cnt('all') + ')'], ['cap', '隊長'], ['troop', '兵'], ['bld', '建物']])}<p class="lead">見つけた隊長・兵・建物を確かめられます</p>
          <div class="tiles">${list.map(x => `<button class="tile${x.own ? '' : ' shadow'}" data-act="item" data-v="${x.kind}:${x.k}" aria-label="${x.own ? esc(x.n) : '未発見'}">
            <img src="${x.kind === 'bld' ? ctx.thumb(x.k) : A(x.kind === 'cap' ? capImg(x.k) : troopImg(x.k))}" alt="" ${x.kind === 'bld' ? `data-thumb="${x.k}"` : ''} style="${x.kind === 'cap' ? 'object-fit:cover;object-position:50% 8%;border-radius:10px' : ''}">
            <span class="badge ${x.own ? 'gold' : 'info'}">${x.own ? '所持済み' : '未発見'}</span><b>${x.own ? esc(x.n) : '？？？'}</b></button>`).join('')}</div>`,
        after: () => ctx.thumbsReady().then(() => body.querySelectorAll('[data-thumb]').forEach(i => { i.src = ctx.thumb(i.dataset.thumb); })),
        acts: { tab: tabAct, item: val => codexItem(val) }
      };
    },
    // Board 10 設定
    settings: (_, v) => ({
      title: '設定',
      body: `<div class="sec">サウンド</div>
        <div class="rows"><div class="setrow"><span>BGM<br><small>音はまだありません（準備中）</small></span><button class="sw" role="switch" aria-checked="false" disabled aria-label="BGM"></button></div>
        <div class="setrow"><span>効果音<br><small>音はまだありません（準備中）</small></span><button class="sw" role="switch" aria-checked="false" disabled aria-label="効果音"></button></div></div>
        <div class="sec">名前</div><div class="setrow"><span>島の名前<br><small>名前の変更は準備中です</small></span><b>${esc(v ? v.name : '')}</b></div>
        <div class="sec">データ連携</div><p class="muted" style="margin:0 0 8px">合言葉を使うと、別のスマホでも同じ島で遊べます。</p>
        <button class="btn navy sm" data-act="link">${ico('i-link')}データ連携</button>
        <div class="sec">プロモコード</div><div class="promo"><input class="inp" id="promo" maxlength="20" placeholder="コードを入力" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn navy sm" data-act="redeem">受け取る</button></div>
        <p class="muted">英数字とハイフンの4〜20字です。</p>
        <div class="sec">アプリのように遊ぶ</div><button class="btn cream sm" data-act="a2hs">${ico('i-plus')}ホーム画面に追加する方法</button>
        <div class="sec">記録</div><button class="btn cream sm" data-act="def">${img('shield', '', '')}守りの記録</button>`,
      acts: {
        link: () => { memo.linkTab = 'show'; show('link'); }, a2hs: () => show('a2hs'), def: () => show('defense'),
        redeem: (_, b) => {
          const code = S.validCode($('promo').value); if (!code) return ctx.toast('コードは英数字とハイフンの4〜20字です');
          busyBtn(b, async () => { const j = await ctx.call('redeem', { code }); $('promo').value = ''; ctx.toast('受け取りました：' + S.gotText(j.out && j.out.got), 'res-c', 4200); });
        }
      }
    }),
    // Board 10 ショップ
    shop: () => ({
      title: 'ショップ', gear: true,
      body: `<div class="shop">${img('nav-shop', '')}<span class="sign">準備中</span><p>ショップは現在、<br>β版のため準備中です。<br>正式版でのオープンをお楽しみに！</p></div>`
    }),
    // Board 10 ホーム画面に追加
    a2hs: () => ({
      title: 'ホーム画面に追加',
      body: `<p class="lead">ブラウザから「レギオニス・アイランド」をホーム画面に追加すると、アプリのようにすぐ遊べます</p>
        <div class="rows"><div class="step"><i>1</i><b>ブラウザのメニューを開く（共有ボタンなど）</b><div class="demo">${ico('i-share')}iPhone は下の共有ボタン、Android は右上の「︙」</div></div>
        <div class="step"><i>2</i><b>「ホーム画面に追加」を選ぶ</b><div class="demo">${ico('i-plus')}ホーム画面に追加</div></div>
        <div class="step"><i>3</i><b>「追加」をタップして完了！</b><div class="demo">${img('app-icon', '')}レギオニス・アイランド</div></div></div>`
    })
  };

  /* ---------- 部品 ---------- */
  function trainSeg(b) {
    return `<div class="seg" role="group" aria-label="育てる兵">${Object.entries(G.TROOPS).map(([u, t]) => `<button data-act="train" data-v="${b.k}:${u}" aria-pressed="${(b.train || 'mars') === u}">${img(troopImg(u), '')}${esc(t.n)}</button>`).join('')}</div>`;
  }
  async function doTrain(val, b) {
    const [k, u] = val.split(':');
    await busyBtn(b, async () => { await ctx.call('train', { k: Number(k), u }); ctx.toast('育てる兵：' + G.TROOPS[u].n, troopImg(u)); });
    if (page) refresh(); else card.refresh();
  }
  function capLine(v) {
    const cs = S.capStatus(v, ctx.now());
    if (!cs.key) return `<div class="capline"><div><b>隊長なし</b><small>神託召喚で隊長を呼べます</small></div></div>`;
    const c = G.CAPTAINS[cs.key];
    return `<div class="capline">${img(capImg(cs.key), '')}<div><b>${esc(c.n)}</b><small>${esc(c.good)}</small></div><span class="badge ${cs.ok ? 'ok' : 'rest'}">${esc(cs.text)}</span></div>`;
  }
  function armyBox(v) {
    return `<div class="rows">${S.troopRows(v).map(t => `<div class="kv">${img(troopImg(t.k), '')}<span>${esc(t.n)}</span><b class="num">${S.fmt(t.count)}人</b></div>`).join('')}
      <div class="kv" style="background:#fff3cf"><span>合計兵数</span><b class="num">${S.fmt(S.armyTotal(v))}人</b></div></div>
      <div class="sec">隊長</div>${capLine(v)}`;
  }
  function isleHead(p) {
    return `<div class="isle" style="cursor:default"><span class="em"><svg aria-hidden="true"><use href="#isle"/></svg></span><div><h4>${esc(p.name)}${p.shield > 0 ? '<span class="badge sh">保護中</span>' : ''}</h4>
      <p><span>${img('power', '総合力')}<b class="num">${S.fmt(p.power)}</b></span><span>${img('trophy', 'トロフィー')}<b class="num">${S.fmt(p.trophies)}</b></span></p></div></div>`;
  }
  function defenseScreen(v, alone) {
    const sh = ctx.shieldLeft(), recs = memo.hist ? S.defenseRecords(memo.hist) : null;
    const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? m + '分前' : m < 1440 ? Math.round(m / 60) + '時間前' : Math.round(m / 1440) + '日前'; };
    return {
      title: '守りの記録', gear: !alone,
      body: `${alone ? '' : tabs('sortieTab', [['list', '一覧'], ['def', '守りの記録']])}
        <div class="shield-card">${img('shield', '保護')}<div><small class="muted">保護（シールド）</small><span class="badge ${sh > 0 ? 'ok' : 'rest'}" style="margin-left:6px">${sh > 0 ? '有効' : 'なし'}</span>
          <b class="num">${sh > 0 ? '残り ' + S.fmtLeft(sh) : '攻められることがあります'}</b></div></div>
        <div class="sec">攻められた記録（直近）</div>
        ${!recs ? '<div class="empty">読み込み中…</div>' : !recs.length ? '<div class="empty">まだ攻められていません</div>'
          : `<div class="rows">${recs.map(r => `<div class="rec"><b>${esc(r.who)}</b><em>壊した割合 ${r.pct}%</em><small>${ago(r.at)}</small><span></span><p>奪われた素材：${esc(r.loot || 'なし')}</p></div>`).join('')}</div>`}
        <p class="muted" style="margin-top:10px">半分以上壊されると${G.shieldMin(50) / 60}時間、3割以上なら${G.shieldMin(30) / 60}時間の保護がつきます。</p>`,
      after: () => { if (!memo.hist) ctx.call('history').then(j => { memo.hist = j.list || []; if (page && (page.id === 'defense' || page.id === 'sortie')) refresh(); }).catch(() => { }); },
      acts: { tab: tabAct }
    };
  }
  function codexItem(val) {
    const [kind, k] = val.split(':'), x = S.codexEntries(V()).find(o => o.k === k && o.kind === kind);
    if (!x.own) return ctx.toast('まだ見つけていません');
    let p = '', pic = '';
    if (kind === 'cap') { const c = G.CAPTAINS[k]; p = `中の人：${c.who} さん\n得意：${c.good}\n癖：${c.quirk}`; pic = A(capImg(k)); }
    else if (kind === 'troop') { const t = S.troopInfo(k); p = `${t.role}\n攻撃 ${t.dmg}・HP ${t.hp}・射程 ${(t.range / 100).toFixed(1)}\n1人の素材：${t.cost}（${t.mins}分で育つ）`; pic = A(troopImg(k)); }
    else { const d = G.BD[k]; p = d.d; pic = ctx.thumb(k); }
    ctx.dlg(x.n, p, [['閉じる']], `<img src="${pic}" alt="" style="width:100%;max-height:220px;object-fit:contain;margin:0 0 10px;border-radius:12px;background:radial-gradient(circle at 50% 35%,#dfeaf8,#b9cbe6)">`);
  }
  function shortDlg(x, short) {
    ctx.dlg('素材が足りません', 'この建物を建てるには、次の素材が足りません。', [['閉じる']],
      `<div class="short">${short.map(s => `<div class="kv">${img('res-' + s.r, '')}<span>${esc(s.n)}</span><b class="num" style="color:var(--bad)">${s.have} / ${s.need}</b></div>`).join('')}</div><p class="muted">素材を集めてから、もう一度建設しましょう。</p>`);
  }
  function keepIntel(id, kind, o) { memo.intel[id] = { ...(memo.intel[id] || {}), [kind]: { o, at: Date.now() } }; }
  function loadTargets() {
    ctx.call('targets').then(j => { memo.targets = j.list || []; if (memo.sel && !memo.targets.some(p => p.id === memo.sel)) memo.sel = null; if (!memo.sel) { const f = memo.targets.find(p => !(p.shield > 0)); memo.sel = f ? f.id : null; } if (page && page.id === 'sortie') refresh(); })
      .catch(() => { memo.targets = []; if (page && page.id === 'sortie') refresh(); });
  }

  /* ---------- 島の上部（Board 03） ---------- */
  const hud = $('hud');
  hud.innerHTML = `<div class="hud-a"><div class="lv plq"><i>Lv<b id="hLv">1</b></i><span id="hName"></span></div><div class="coin plq" aria-label="${G.CUR.c}">${img('res-c', '')}<b class="num" id="hC">0</b></div><button class="gear plq" id="hGear" aria-label="設定">${ico('i-gear')}</button></div>
    <div class="hud-b plq">${RESK.map(k => `<div class="cell" id="hr${k}">${img('res-' + k, '')}<div><small id="hl${k}">${RN[k]}</small><b class="num" id="h${k}">0</b></div></div>`).join('')}</div>
    <div class="hud-c plq">
      <button class="cell" id="hPow" aria-label="総合力ランキング">${img('power', '')}<div><small>総合力</small><b class="num" id="hP">0</b></div></button>
      <button class="cell" id="hTro" aria-label="トロフィーのランキング">${img('trophy', '')}<div><small>トロフィー</small><b class="num" id="hT">0</b></div></button>
      <button class="cell" id="hArmy" aria-label="兵の内訳">${img('troop-mars', '')}<div><small>兵の数</small><b class="num" id="hA">0</b></div></button>
      <button class="cell" id="hSh" aria-label="守りの記録">${img('shield', '')}<div><small>保護の残り</small><b class="num" id="hS">なし</b></div></button></div>
    <div class="goal" id="hGoal"><b>目標</b><span id="goal"></span></div>`;
  $('hGear').onclick = () => show('settings');
  $('hPow').onclick = () => { memo.rankKey = 'power'; memo.rank = null; show('ranking'); };
  $('hTro').onclick = () => { memo.rankKey = 'trophies'; memo.rank = null; show('ranking'); };
  $('hArmy').onclick = () => show('army');
  $('hSh').onclick = () => { memo.hist = null; show('defense'); };
  $('nav').addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return; ctx.cancel();
    const id = b.dataset.go;
    if (id === 'sortie') { memo.targets = null; memo.hist = null; memo.sortieTab = 'list'; }
    show(id);
  });
  // 素材・アウルムがまとまって増えた時だけ、その欄を光らせる（時間でじわじわ増える分は光らせない）
  let hudPrev = null;
  const gain = el => { el.classList.remove('gain'); void el.offsetWidth; el.classList.add('gain'); };
  function drawHud() {
    const v = V(); if (!v) return;
    const r = ctx.disp(), st = v.st, set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    set('hLv', String(st.lv + 1)); set('hName', v.name); set('hC', S.fmt(st.c));
    for (const k of RESK) {
      const cap = k === 'e' ? v.ecap : v.cap, val = Math.floor(r[k]);
      set('h' + k, S.fmt(val));
      const t = RN[k] + ' ' + S.fmt(val) + '／上限' + S.fmt(cap), c = $('hr' + k); if (c.title !== t) { c.title = t; c.setAttribute('aria-label', t); }
      $('hr' + k).classList.toggle('full', val >= cap);
    }
    const now = { c: st.c }; for (const k of RESK) now[k] = Math.floor(r[k]);
    rises(hudPrev, now, 2).forEach(k => gain(k === 'c' ? $('hC').parentNode : $('hr' + k))); hudPrev = now;
    set('hP', S.fmt(v.total)); set('hT', S.fmt(v.trophies)); set('hA', S.fmt(S.armyTotal(v)));
    const sh = ctx.shieldLeft(); set('hS', sh > 0 ? S.fmtLeftShort(sh) : 'なし'); $('hSh').classList.toggle('on', sh > 0);
    const g = G.GOALS[st.g]; set('goal', g ? g[0] + '（ごほうび：' + G.rewardText(g[2]) + '）' : '全部クリア！ 島を守りながら攻め込もう');
  }

  /* ---------- 建物・霧のカード（Board 03） ---------- */
  const cardEl = $('card');
  const card = {
    cur: null,
    bld(k) {
      const v = V(), bi = v.st.blds.findIndex(b => b.k === k); if (bi < 0) return card.hide();
      const b = v.st.blds[bi], d = G.BD[b.t], wi = v.workers.indexOf(bi);
      card.cur = { kind: 'bld', k };
      cardEl.innerHTML = `<header><h2 class="rib"><svg class="lau" aria-hidden="true"><use href="#laurel"/></svg>${esc(d.n)}<svg class="lau r" aria-hidden="true"><use href="#laurel"/></svg></h2><button class="x" data-c="x" aria-label="閉じる">${ico('i-x')}</button></header>
        <p>${esc(d.d)}</p>
        ${d.job ? (wi >= 0 ? `<div class="kv who"><span>担当の村人</span><b>${esc(v.st.v[wi])}</b></div>` : `<div class="warn">人手不足　家を建てて村人を増やすと働き始めます</div>`) : ''}
        ${b.t === 'barracks' ? `<div class="sec" style="margin-top:10px">育てる兵</div>${trainSeg(b)}` : ''}
        ${b.t !== 'hut' ? `<div class="acts"><button class="btn cream sm" data-c="del">壊す（素材が半分戻る）</button></div>` : ''}`;
      cardEl.hidden = false;
    },
    fog() {
      const v = V(), nx = G.LV[v.st.lv + 1];
      card.cur = { kind: 'fog' };
      const cost = nx ? Object.entries(nx.c).map(([r, n]) => RN[r] + n).join('・') : '';
      const short = nx ? S.shortage(nx.c, ctx.disp()) : [];
      cardEl.innerHTML = `<header><h2 class="rib"><svg class="lau" aria-hidden="true"><use href="#laurel"/></svg>未開拓のエリア<svg class="lau r" aria-hidden="true"><use href="#laurel"/></svg></h2><button class="x" data-c="x" aria-label="閉じる">${ico('i-x')}</button></header>
        <p>霧に包まれた、まだ開拓していない土地です。開拓すると霧が晴れ、外側の土地が使えるようになります。${v.st.lv === 0 ? '外側には鉄鉱石があり、鉱山と兵舎が解放されます。' : ''}</p>
        ${nx ? `<div class="kv"><span>開拓に必要な素材</span><b style="font-size:14px;${short.length ? 'color:var(--bad)' : ''}">${esc(cost)}</b></div>
          <div class="acts"><button class="btn navy sm" data-c="exp" ${short.length ? 'disabled' : ''}>開拓する</button></div>` : '<p class="muted">島はすべて開拓済みです</p>'}`;
      cardEl.hidden = false;
    },
    hide() { cardEl.hidden = true; card.cur = null; },
    refresh() { if (!card.cur) return; if (card.cur.kind === 'bld') card.bld(card.cur.k); else card.fog(); }
  };
  cardEl.addEventListener('click', e => {
    const b = e.target.closest('[data-c],[data-act]'); if (!b || b.disabled) return;
    if (b.dataset.act === 'train') return doTrain(b.dataset.v, b);
    const c = b.dataset.c;
    if (c === 'x') card.hide();
    if (c === 'exp') busyBtn(b, async () => { await ctx.call('expand'); card.hide(); ctx.toast('開拓しました！ 霧が晴れた'); });
    if (c === 'del') { const k = card.cur.k, d = G.BD[V().st.blds.find(x => x.k === k).t]; ctx.dlg(d.n + 'を壊す？', '素材が半分だけ戻ります。', [['やめる'], ['壊す', () => { ctx.call('demolish', { k }).then(() => { card.hide(); ctx.toast(d.n + 'を壊しました'); }).catch(() => { }); }]]); }
  });

  return {
    show, close, refresh, hud: drawHud, card,
    onState() { drawHud(); if (card.cur) card.refresh(); if (page && ['train', 'army', 'prep', 'build'].includes(page.id) && !document.activeElement?.matches('input')) refresh(); },
    open: () => !scr.hidden, cur: () => page && page.id,
    onboard() { memo.ob = 0; nav.home(); show('onboard'); },
    title() { nav.home(); show('title'); },
    reset() { memo.targets = null; memo.hist = null; memo.rank = null; }
  };
}
