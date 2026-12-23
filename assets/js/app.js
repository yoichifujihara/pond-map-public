/* ============================================================
   石川県 ため池マップ 公開版
   ------------------------------------------------------------
   ・外部ライブラリは Leaflet のみ（サイト内に配置）
   ・外部通信は国土地理院の地図タイルのみ
   ・JSONの値は createElement / textContent で表示（innerHTML未使用）
   ============================================================ */

(function () {
  'use strict';

  /* ==========================================================
     1. 設定
     必要に応じてこの部分だけを書き換えれば調整できます。
     ========================================================== */

  var CONFIG = {

    /* ため池データ（同一サイト内のファイル） */
    dataUrl: 'data/ishikawa_ponds.json',

    /* 背景地図：国土地理院 淡色地図 */
    tileUrl: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
    tileAttribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院</a>',

    /* 地図右下のライブラリ表記。
       Leaflet 1.9 の既定表記には装飾用の旗の画像が含まれるため、
       文字のみの表記に差し替えています。 */
    attributionPrefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>',

    /* 地図を縮小できる限度（7 より広くすると日本の大半が映り、石川県が分かりにくくなる） */
    tileMinZoom: 7,
    tileMaxZoom: 18,

    /* 表示範囲に合わせるとき（初期表示・市町の絞り込み・クリア）のズームの刻み。
       県全域などが地図いっぱいに入るよう 0.25 段刻みにする。
       それ以外（＋／−ボタン・ホイール・ピンチ）は 1 段刻みで、整数のズームに戻る
       （整数のズームでは背景地図の文字が縮まない） */
    zoomSnap: 0.25,

    /* 初期表示時の最大ズーム（データ範囲に合わせて自動調整） */
    initialMaxZoom: 12,
    /* 市町で絞り込んだときの最大ズーム */
    cityMaxZoom: 14,
    /* 1か所を選択したときのズーム */
    focusZoom: 16,

    /* 緯度経度の妥当性チェック範囲（日本国内相当）。
       この範囲外の地点は異常値として表示から除外します。 */
    validArea: { latMin: 30, latMax: 46, lonMin: 128, lonMax: 146 },

    /* データを読み込めなかった場合に地図が真っ白にならないための表示位置。
       通常の初期表示は、データの緯度経度から自動計算します。 */
    fallbackCenter: [36.75, 136.75],
    fallbackZoom: 8,

    /* ため池を示す円の見た目（色で区別し、ポップアップの「区分」にも文字で表示します。
       円の大きさは下の markerRadius でズームに応じて変えます） */
    markerStyle: {
      color: '#0b3d6b',
      weight: 1,
      opacity: 1,
      fillColor: '#2f7fd0',
      fillOpacity: 0.85
    },
    /* 防災重点農業用ため池の円（赤） */
    jutenMarkerStyle: {
      color: '#7f0000',
      weight: 1,
      opacity: 1,
      fillColor: '#d62728',
      fillOpacity: 0.9
    },

    /* ズームに応じた円の半径（ピクセル。防災重点もその他も同じ大きさ）。
       広い範囲を表示しているときは円を小さくして、重なりで隠れないようにします。
       maxZoom 以下のズームでその行の大きさを使います（上から順に判定）。 */
    markerRadius: [
      { maxZoom: 9,  radius: 3 },
      { maxZoom: 11, radius: 4 },
      { maxZoom: 99, radius: 5 }
    ],

    /* 地図上の円の当たり判定の広さ（ピクセル）。
       指で操作する端末（スマートフォン・タブレット）では広くする */
    tapTolerance: 6,
    touchTolerance: 15,

    /* 防災重点農業用ため池の表記（ポップアップの「区分」欄と件数表示） */
    jutenLabel: '防災重点農業用ため池',
    otherLabel: 'その他のため池',

    /* ポップアップに表示する数値項目（単位は県提供データの見出しによる）。
       ------------------------------------------------------
       項目を増やす・減らす場合は、この一覧を書き換えてください。
       unit が '' の場合は単位を表示しません。
       ------------------------------------------------------ */
    numericFields: [
      { key: 'dam_h', label: '堤高',     unit: ' m' },
      { key: 'crest', label: '堤頂長',   unit: ' m' },
      { key: 'vol',   label: '総貯水量', unit: ' m³' }
    ],

    /* ポップアップに表示する外部地図へのリンク。
       ------------------------------------------------------
       ※ URLの形式はここに固定して記述しています。
          JSONから使用するのは lat / lon の数値だけです。
          いずれも「通常のリンク」であり、ページを開いただけでは
          これらのサイトへ通信しません。利用者がリンクを
          クリックしたときにだけ、新しいタブで開きます。
          外部のJavaScript・CSS・API・iframeは使用していません。
       ------------------------------------------------------ */
    externalLinks: [
      {
        label: '地理院地図',
        title: '地理院地図（国土地理院）を新しいタブで開きます',
        url: function (lat, lon) {
          return 'https://maps.gsi.go.jp/#17/' + lat + '/' + lon + '/';
        }
      },
      {
        label: 'Googleマップ',
        title: 'Googleマップを新しいタブで開きます',
        url: function (lat, lon) {
          return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lon;
        }
      }
    ],

    /* 外部地図リンクの見出し */
    externalLinksLabel: '外部地図で確認',

    /* 値がない場合の表示 */
    emptyText: '記載なし',

    /* 問い合わせ先（データを読み込めなかったときの案内で使用。about.html の「運営・問い合わせ」と同じ） */
    contact: '石川県立大学 生物資源環境学部 藤原洋一（yfuji[at]ishikawa-pu.ac.jp）',

    /* 名称検索の候補一覧に表示する最大件数 */
    maxResults: 100
  };


  /* ==========================================================
     2. 状態
     ========================================================== */

  var map = null;
  var pondLayer = null;

  /* entries[i] = { rec: 元レコード, cityName: 検索用市町名, juten: 防災重点か,
                    keys: 検索用文字列（名称・よみがな・コード）, point: 地点 } */
  var entries = [];

  /* 同じ地点（約1〜2m以内）のため池は1つの地点（円）にまとめます。
     points[i] = { lat, lon, entries: [...], juten: 防災重点を含むか, marker } */
  var points = [];

  var initialBounds = null;
  var tileErrorShown = false;

  /* 一覧から選んだため池（ポップアップで先頭に表示する） */
  var selectedEntry = null;

  /* 一覧のボタンや検索から開いたポップアップを閉じたとき、フォーカスを戻す先
     （地図の丸を押して開いたときは null） */
  var returnFocusTo = null;

  /* 共有パネルを開いたときの値（ポップアップを閉じても、パネルの中身は変わらない）
     shareEntry：共有するため池 / shareCount：そのポップアップに並べたため池の数（要約文の「同じ地点：ほか N か所」）/
     shareOpener：パネルを開いたポップアップの「このため池を共有」ボタン（閉じたらここへフォーカスを戻す） */
  var shareEntry = null;
  var shareCount = 0;
  var shareOpener = null;
  /* データの時点（JSON の as_of が YYYY-MM-DD のときだけ「2026年3月31日」の形で入れる） */
  var dataAsOf = '';

  var elCitySelect = document.getElementById('city-select');
  var elNameInput = document.getElementById('name-input');
  var elTypeAll = document.getElementById('type-all');
  var elTypeJuten = document.getElementById('type-juten');
  var elSearchButton = document.getElementById('search-button');
  var elClearButton = document.getElementById('clear-button');
  var elStatus = document.getElementById('status');
  var elMapMessage = document.getElementById('map-message');
  var elResults = document.getElementById('results');
  var elResultList = document.getElementById('result-list');
  var elResultsHeading = document.getElementById('results-heading');
  var elDataSource = document.getElementById('data-source');
  var elSharePanel = document.getElementById('share-panel');
  var elShareUrl = document.getElementById('share-url');
  var elShareText = document.getElementById('share-text');
  var elShareDone = document.getElementById('share-done');
  var elShareTitle = document.getElementById('share-title');
  var elShareNote = document.getElementById('share-note');


  /* ==========================================================
     3. 小さな共通処理
     ========================================================== */

  /* city から括弧より前の現在市町名を取り出す（検索・絞り込み用）
     例： 七尾市（鹿島郡中島町） → 七尾市                       */
  function toCityName(city) {
    var s = (city === null || city === undefined) ? '' : String(city);
    var i = s.search(/[（(]/);
    if (i >= 0) {
      s = s.slice(0, i);
    }
    return s.trim();
  }

  /* 検索用にそろえた文字列にする
     ・全角英数と半角英数の違いを吸収（NFKC正規化）
     ・大文字小文字の違いを吸収
     ・カタカナをひらがなにそろえる（よみがな検索用）
     ・「ヶ」「ケ」「ヵ」の表記の違いを吸収（例：三ヶ村／三ケ村）
     ・濁点・半濁点の有無を区別しない（例：なかつつみ／なかづつみ）  */
  function toSearchKey(value) {
    var s = (value === null || value === undefined) ? '' : String(value);
    if (typeof s.normalize === 'function') {
      s = s.normalize('NFKC');
    }
    s = s.replace(/[\u30a1-\u30f6]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0x60);
    });
    s = s.replace(/\u3095/g, '\u304b').replace(/\u3096/g, '\u3051');  /* ゕ→か、ゖ→け */
    if (typeof s.normalize === 'function') {
      /* 濁点・半濁点を分けてから取り除き、元の形に戻す（づ→つ、ぱ→は） */
      s = s.normalize('NFD').replace(/[\u3099\u309a]/g, '').normalize('NFC');
    }
    return s.toLowerCase();
  }

  /* 文字列項目の表示値（空なら「記載なし」） */
  function displayText(value) {
    if (value === null || value === undefined) {
      return CONFIG.emptyText;
    }
    var s = String(value).trim();
    return s === '' ? CONFIG.emptyText : s;
  }

  /* 数値項目の表示値
     ・値がない場合は「記載なし」（0 は 0 として表示）
     ・数値は桁区切りを付け、単位を付ける
     ・数値以外の文字（例：2.0／1.5）はそのまま表示する           */
  function displayNumber(value, unit) {
    if (value === null || value === undefined) {
      return CONFIG.emptyText;
    }
    if (typeof value === 'number') {
      if (!isFinite(value)) {
        return CONFIG.emptyText;
      }
      return value.toLocaleString('ja-JP', { maximumFractionDigits: 3 }) + unit;
    }
    var s = String(value).trim();
    return s === '' ? CONFIG.emptyText : s + unit;
  }

  /* 緯度経度が数値であり、妥当な範囲に収まっているか */
  function hasValidCoords(rec) {
    var a = CONFIG.validArea;
    var lat = rec.lat;
    var lon = rec.lon;
    if (typeof lat !== 'number' || !isFinite(lat)) { return false; }
    if (typeof lon !== 'number' || !isFinite(lon)) { return false; }
    if (lat < a.latMin || lat > a.latMax) { return false; }
    if (lon < a.lonMin || lon > a.lonMax) { return false; }
    return true;
  }

  /* メッセージ表示 */
  function setStatus(message, isError) {
    elStatus.textContent = message;
    if (isError) {
      elStatus.classList.add('is-error');
    } else {
      elStatus.classList.remove('is-error');
    }
  }


  /* ==========================================================
     4. ポップアップ（DOMを組み立てて渡す。HTML文字列は作らない）
     ========================================================== */

  function appendRow(dl, label, value) {
    var dt = document.createElement('dt');
    dt.textContent = label;
    var dd = document.createElement('dd');
    dd.textContent = value;
    dl.appendChild(dt);
    dl.appendChild(dd);
  }

  /* 外部地図へのリンク（通常の <a> 要素。window.open は使用しない） */
  function buildExternalLinks(lat, lon) {
    /* 検証済みの数値のみを、桁を固定した文字列にして使用する */
    var la = lat.toFixed(6);
    var lo = lon.toFixed(6);

    var wrap = document.createElement('div');
    wrap.className = 'pond-links';

    var label = document.createElement('span');
    label.className = 'pond-links-label';
    label.textContent = CONFIG.externalLinksLabel;
    wrap.appendChild(label);

    var list = document.createElement('div');
    list.className = 'pond-links-list';

    for (var i = 0; i < CONFIG.externalLinks.length; i++) {
      var def = CONFIG.externalLinks[i];
      var a = document.createElement('a');
      a.textContent = def.label;
      a.title = def.title;
      a.href = def.url(la, lo);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.referrerPolicy = 'no-referrer';
      list.appendChild(a);
    }

    wrap.appendChild(list);
    return wrap;
  }

  /* ため池1か所分の情報
     並び：ため池名 → よみがな → 区分（凡例と同じ色の丸＋文字）→ 「このため池を共有」→ コード・市町・所在地 → 諸元
     （共有のボタンは名前のすぐ下に置く：横向きの低い画面でも送らずに見え、複数並ぶときもどのため池のボタンか分かるように）
     count：そのポップアップに並べたため池の数 */
  function buildPondItem(entry, count) {
    var rec = entry.rec;
    var item = document.createElement('div');
    item.className = 'pond-item';

    /* tabindex="-1"：ポップアップを開いたときに、ここへフォーカスを移すため */
    var title = document.createElement('h2');
    title.className = 'pond-name';
    title.tabIndex = -1;
    title.textContent = displayText(rec.name);
    item.appendChild(title);

    var kana = (rec.kana === null || rec.kana === undefined) ? '' : String(rec.kana).trim();
    if (kana !== '') {
      var kanaLine = document.createElement('p');
      kanaLine.className = 'pond-kana';
      kanaLine.textContent = kana;
      item.appendChild(kanaLine);
    }

    var type = document.createElement('p');
    type.className = 'pond-type';
    var mark = document.createElement('span');
    mark.className = 'legend-mark ' + (entry.juten ? 'legend-mark-juten' : 'legend-mark-other');
    mark.setAttribute('aria-hidden', 'true');
    type.appendChild(mark);
    type.appendChild(document.createTextNode(entry.juten ? CONFIG.jutenLabel : CONFIG.otherLabel));
    item.appendChild(type);

    /* 共有：ため池ごとに置く（同じ地点に複数あっても、そのため池を共有できるように）。
       読み上げの名前にはため池名を添える（同じ名前のボタンが並ばないように。見える文字も含む） */
    var share = document.createElement('button');
    share.type = 'button';
    share.className = 'pond-share';
    share.textContent = 'このため池を共有';
    share.setAttribute('aria-label', 'このため池を共有（' + displayText(rec.name) + '）');
    share.setAttribute('aria-controls', 'share-panel');
    share.setAttribute('aria-expanded', 'false');
    share.addEventListener('click', function (event) {
      /* document の「パネルの外を押したら閉じる」に当たらないように */
      event.stopPropagation();
      /* 開いているときにもう一度押したら閉じる */
      if (!elSharePanel.hidden && shareOpener === share) {
        setShareOpen(false, false);
        return;
      }
      /* event.detail === 0：キーボード（Enter・スペース）で押されたとき */
      openShareFor(entry, count, share, event.detail === 0);
    });
    item.appendChild(share);

    var dl = document.createElement('dl');
    appendRow(dl, 'ため池コード', displayText(rec.code));
    /* 市町はポップアップでは元の値をそのまま表示する */
    appendRow(dl, '市町', displayText(rec.city));
    appendRow(dl, '所在地', displayText(rec.addr));

    for (var i = 0; i < CONFIG.numericFields.length; i++) {
      var f = CONFIG.numericFields[i];
      appendRow(dl, f.label, displayNumber(rec[f.key], f.unit));
    }
    item.appendChild(dl);
    return item;
  }

  /* 1地点分のポップアップ。同じ座標に複数のため池があれば全件を並べる
     （開いたときの絞り込み条件に合うものだけ） */
  function buildPopupContent(point) {
    var list = [];
    for (var i = 0; i < point.entries.length; i++) {
      if (matchesFilter(point.entries[i])) {
        list.push(point.entries[i]);
      }
    }
    if (list.length === 0) {
      list = point.entries.slice();
    }

    /* 一覧から選んだため池があれば先頭にする（1回だけ使う） */
    var idx = selectedEntry ? list.indexOf(selectedEntry) : -1;
    if (idx > 0) {
      list.splice(idx, 1);
      list.unshift(selectedEntry);
    }
    selectedEntry = null;

    var box = document.createElement('div');
    box.className = 'pond-popup';

    if (list.length > 1) {
      var note = document.createElement('p');
      note.className = 'pond-multi';
      note.textContent = 'この地点に ' + list.length + ' か所あります。下へ送るとすべて見られます。';
      box.appendChild(note);
    }

    for (var j = 0; j < list.length; j++) {
      box.appendChild(buildPondItem(list[j], list.length));
    }

    box.appendChild(buildExternalLinks(point.lat, point.lon));
    return box;
  }


  /* ==========================================================
     5. 地図の初期化
     ========================================================== */

  function createMap() {
    /* 指で操作する端末か（主な入力が指）。Leaflet 1.9 の L.Browser.touch は
       マウスの PC でも true になるため、画面の性質（pointer: coarse）で判断する */
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

    map = L.map('map', {
      renderer: L.canvas({ tolerance: coarse ? CONFIG.touchTolerance : CONFIG.tapTolerance }),
      zoomSnap: 1,
      zoomControl: false,
      minZoom: CONFIG.tileMinZoom,
      maxZoom: CONFIG.tileMaxZoom
    });

    /* 拡大・縮小ボタン（操作名を日本語にする） */
    L.control.zoom({ zoomInTitle: '拡大', zoomOutTitle: '縮小' }).addTo(map);

    map.setView(CONFIG.fallbackCenter, CONFIG.fallbackZoom);
    map.attributionControl.setPrefix(CONFIG.attributionPrefix);

    /* ポップアップを開いたら、閉じるボタンの操作名を日本語にする。
       一覧や検索から開いたときは、ため池名へフォーカスを移す（キーボードや読み上げで続けて読めるように）。
       地図の丸を押して開いたときは移さない（ため池名に枠が出ないように） */
    map.on('popupopen', function (e) {
      var el = e.popup.getElement();
      var close = el.querySelector('.leaflet-popup-close-button');
      if (close) {
        close.setAttribute('aria-label', '閉じる');
        close.title = '閉じる';
      }
      var name = el.querySelector('.pond-name');
      if (name && returnFocusTo) {
        name.focus({ preventScroll: true });
      }
    });

    /* 一覧や検索から開いたポップアップを閉じたら、開いた元へフォーカスを戻す
       （フォーカスがポップアップの中にあったときだけ） */
    map.on('popupclose', function (e) {
      var active = document.activeElement;
      var inPopup = !active || active === document.body || e.popup.getElement().contains(active);
      if (returnFocusTo && inPopup && document.body.contains(returnFocusTo)) {
        returnFocusTo.focus({ preventScroll: true });
      }
      returnFocusTo = null;
    });

    /* Escape キーでポップアップを閉じる（ポップアップの中にフォーカスがあるときも） */
    map.getContainer().addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        map.closePopup();
      }
    });

    var tiles = L.tileLayer(CONFIG.tileUrl, {
      minZoom: CONFIG.tileMinZoom,
      maxZoom: CONFIG.tileMaxZoom,
      attribution: CONFIG.tileAttribution
    });
    /* 背景地図が取得できないときは、1回だけ案内を出す */
    tiles.on('tileerror', function () {
      if (tileErrorShown) { return; }
      tileErrorShown = true;
      elMapMessage.textContent = '背景地図（国土地理院）の一部を読み込めませんでした。' +
        '通信状況をご確認ください。（海上など、背景地図が用意されていない範囲もあります）';
      elMapMessage.hidden = false;
    });
    tiles.addTo(map);

    pondLayer = L.layerGroup().addTo(map);
  }


  /* ==========================================================
     6. データ読み込みと地点作成
     ========================================================== */

  function extractPonds(json) {
    if (json && Object.prototype.toString.call(json.ponds) === '[object Array]') {
      return json.ponds;
    }
    if (Object.prototype.toString.call(json) === '[object Array]') {
      return json;
    }
    return null;
  }

  /* データの出典を表示する（JSONに文字列があれば置き換える） */
  function showDataSource(json) {
    /* データの時点（要約文に入れる）。形が YYYY-MM-DD のときだけ使う */
    var m = (json && typeof json.as_of === 'string') ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(json.as_of) : null;
    if (m) {
      dataAsOf = Number(m[1]) + '年' + Number(m[2]) + '月' + Number(m[3]) + '日';
    }
    if (!elDataSource || !json || typeof json.source !== 'string') { return; }
    var s = json.source.trim();
    if (s !== '' && s.length <= 200) {
      elDataSource.textContent = s;
    }
  }

  function buildEntries(records) {
    var skipped = 0;
    var pointIndex = {};

    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      if (!rec || typeof rec !== 'object') {
        skipped++;
        continue;
      }
      if (!hasValidCoords(rec)) {
        skipped++;
        continue;
      }

      /* 同じ地点（約1〜2m以内）のため池は1つの地点にまとめる。
         緯度経度を小数5桁（約1m）のます目に分け、
         同じます目と周りの8つのます目にある地点を探す。 */
      var cy = Math.round(rec.lat * 1e5);
      var cx = Math.round(rec.lon * 1e5);
      var point = null;
      for (var dy = -1; dy <= 1 && !point; dy++) {
        for (var dx = -1; dx <= 1 && !point; dx++) {
          var nearKey = (cy + dy) + ',' + (cx + dx);
          if (Object.prototype.hasOwnProperty.call(pointIndex, nearKey)) {
            point = pointIndex[nearKey];
          }
        }
      }
      if (!point) {
        point = { lat: rec.lat, lon: rec.lon, entries: [], juten: false, marker: null };
        pointIndex[cy + ',' + cx] = point;
        points.push(point);
      }

      var entry = {
        rec: rec,
        cityName: toCityName(rec.city),
        juten: rec.juten === true,
        keys: [toSearchKey(rec.name), toSearchKey(rec.kana), toSearchKey(rec.code)],
        point: point
      };
      point.entries.push(entry);
      if (entry.juten) { point.juten = true; }
      entries.push(entry);
    }

    var zoom = map.getZoom();
    for (var j = 0; j < points.length; j++) {
      var p = points[j];
      p.marker = L.circleMarker([p.lat, p.lon],
        p.juten ? CONFIG.jutenMarkerStyle : CONFIG.markerStyle);
      p.marker.setRadius(radiusFor(zoom));
      /* ポップアップの中身は開いたときに組み立てる */
      p.marker.bindPopup(makePopupBuilder(p), {
        autoPanPaddingTopLeft: [64, 10],
        autoPanPaddingBottomRight: [10, 10]
      });
    }

    return skipped;
  }

  /* ズームに応じた円の半径 */
  function radiusFor(zoom) {
    var list = CONFIG.markerRadius;
    for (var i = 0; i < list.length; i++) {
      if (zoom <= list[i].maxZoom) {
        return list[i].radius;
      }
    }
    return list[list.length - 1].radius;
  }

  function updateRadius() {
    var radius = radiusFor(map.getZoom());
    for (var i = 0; i < points.length; i++) {
      points[i].marker.setRadius(radius);
    }
  }

  /* ポップアップを開くたびに、大きさをそのときの地図の大きさに合わせ、中身を組み立てる
     （画面の向きを変えたときなどにも合うように）。
     ・幅：左上の拡大・縮小ボタンに重ならないよう、左側を空ける
     ・高さ：吹き出しの先と上下の余白を除いた高さ。これを超える分は中で送って見る */
  function makePopupBuilder(point) {
    return function (layer) {
      var size = map.getSize();
      var options = layer.getPopup().options;
      options.maxWidth = Math.max(200, Math.min(320, size.x - 130));
      options.maxHeight = Math.max(140, size.y - 70);
      return buildPopupContent(point);
    };
  }

  /* 市町プルダウンをデータから作る（データ内の出現順） */
  function fillCitySelect() {
    var seen = {};
    for (var i = 0; i < entries.length; i++) {
      var name = entries[i].cityName;
      if (name === '' || Object.prototype.hasOwnProperty.call(seen, name)) {
        continue;
      }
      seen[name] = true;
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      elCitySelect.appendChild(option);
    }
  }


  /* ==========================================================
     7. 表示の切り替え
     ========================================================== */

  /* 市町と「防災重点のみ」の条件に合うか */
  function matchesFilter(entry) {
    var cityName = elCitySelect.value;
    if (cityName !== '' && entry.cityName !== cityName) { return false; }
    if (elTypeJuten.checked && !entry.juten) { return false; }
    return true;
  }

  function boundsOf(list) {
    var latlngs = [];
    for (var i = 0; i < list.length; i++) {
      latlngs.push([list[i].rec.lat, list[i].rec.lon]);
    }
    return latlngs.length > 0 ? L.latLngBounds(latlngs) : null;
  }

  /* 表示範囲に合わせる。このときだけ 0.25 段刻みにし、終わったら 1 段刻みに戻す。
     animate:false：アニメーションをしない。直後に1か所へ移動するとき（共有リンクで開いたとき・
     1件だけ当たる検索）に、アニメーションの終わりで表示が範囲の方へ戻されないようにするため */
  function fitTo(bounds, maxZoom) {
    if (!bounds) { return; }
    map.options.zoomSnap = CONFIG.zoomSnap;
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: maxZoom, animate: false });
    map.options.zoomSnap = 1;
  }

  /* 絞り込み条件に合わせて地図上の地点を入れ替える */
  function applyFilter(moveMap) {
    var cityName = elCitySelect.value;
    var visible = [];
    var jutenCount = 0;

    pondLayer.clearLayers();

    for (var i = 0; i < entries.length; i++) {
      if (matchesFilter(entries[i])) {
        visible.push(entries[i]);
        if (entries[i].juten) { jutenCount++; }
      }
    }

    /* 防災重点（赤）の円がその他（青）の円に隠れないよう、その他 → 防災重点 の順に描く
       （後から描いた円が上になり、押したときも上の円が選ばれる） */
    for (var pass = 0; pass < 2; pass++) {
      for (var j = 0; j < points.length; j++) {
        var p = points[j];
        if (p.juten !== (pass === 1)) { continue; }
        for (var k = 0; k < p.entries.length; k++) {
          if (matchesFilter(p.entries[k])) {
            pondLayer.addLayer(p.marker);
            break;
          }
        }
      }
    }

    if (moveMap) {
      if (cityName === '' && !elTypeJuten.checked) {
        fitTo(initialBounds, CONFIG.initialMaxZoom);
      } else {
        fitTo(boundsOf(visible), cityName === '' ? CONFIG.initialMaxZoom : CONFIG.cityMaxZoom);
      }
    }

    var head = (cityName === '') ? '全域' : cityName;
    if (elTypeJuten.checked) {
      setStatus(head + '：' + CONFIG.jutenLabel + ' ' + formatCount(visible.length) +
        ' か所を表示しています。', false);
    } else {
      setStatus(head + '：' + formatCount(visible.length) + ' か所のため池を表示しています（うち' +
        CONFIG.jutenLabel + ' ' + formatCount(jutenCount) + ' か所）。', false);
    }
    return visible.length;
  }

  function formatCount(n) {
    return n.toLocaleString('ja-JP');
  }

  function clearResults() {
    while (elResultList.firstChild) {
      elResultList.removeChild(elResultList.firstChild);
    }
    elResults.hidden = true;
  }

  /* 1か所へ移動してポップアップを開く（移動はアニメーションなし）。
     fromButton：一覧のボタンから開いたときのボタン（閉じたらここへフォーカスを戻す） */
  function focusEntry(entry, fromButton) {
    /* 検索欄（Enter）や検索ボタンから開いたときは、閉じたら検索ボタンへ戻す
       （検索欄へ戻すと、スマートフォンでキーボードが開いてしまうため） */
    var active = document.activeElement;
    var from = fromButton ||
      ((active === elNameInput || active === elSearchButton) ? elSearchButton : null);
    /* 地図の一部が画面の外にあるとき（検索結果の一覧で押し下げられたとき、
       スマートフォンなど）は、地図を画面内へ移動する（アニメーションなし） */
    var rect = map.getContainer().getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      map.getContainer().scrollIntoView({ block: 'start' });
    }
    map.setView([entry.rec.lat, entry.rec.lon], CONFIG.focusZoom, { animate: false });
    map.closePopup();
    returnFocusTo = from;
    selectedEntry = entry;
    entry.point.marker.openPopup();
  }

  /* 候補一覧を作る（すべて createElement / textContent） */
  function renderResults(matched) {
    clearResults();

    for (var i = 0; i < matched.length && i < CONFIG.maxResults; i++) {
      var entry = matched[i];
      var rec = entry.rec;

      var button = document.createElement('button');
      button.type = 'button';

      var nameSpan = document.createElement('span');
      nameSpan.className = 'result-name';
      nameSpan.textContent = displayText(rec.name) + (entry.juten ? '（防災重点）' : '');
      button.appendChild(nameSpan);

      var subSpan = document.createElement('span');
      subSpan.className = 'result-sub';
      subSpan.textContent = displayText(rec.city) + '　' + displayText(rec.addr) +
        '　コード ' + displayText(rec.code);
      button.appendChild(subSpan);

      button.addEventListener('click', makeResultHandler(entry));

      var li = document.createElement('li');
      li.appendChild(button);
      elResultList.appendChild(li);
    }

    /* 見出しに件数を出す（一覧に載せきれないときは、その旨も） */
    elResultsHeading.textContent = '検索結果 ' + formatCount(matched.length) + ' 件' +
      (matched.length > CONFIG.maxResults ? '（はじめの ' + CONFIG.maxResults + ' 件を表示）' : '');
    elResults.hidden = false;
  }

  function makeResultHandler(entry) {
    return function (event) {
      focusEntry(entry, event.currentTarget);
    };
  }


  /* ==========================================================
     8. 操作
     ========================================================== */

  function onFilterChange() {
    clearResults();
    map.closePopup();
    applyFilter(true);
    /* 検索語が入っていれば、新しい条件で検索し直す */
    if (toSearchKey(elNameInput.value).trim() !== '') {
      onSearch();
    }
  }

  function onSearch() {
    var keyword = toSearchKey(elNameInput.value).trim();

    /* 名称が空のときは絞り込みだけを行う */
    if (keyword === '') {
      clearResults();
      map.closePopup();
      applyFilter(true);
      return;
    }

    applyFilter(false);

    var matched = [];
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (!matchesFilter(entry)) { continue; }
      for (var k = 0; k < entry.keys.length; k++) {
        if (entry.keys[k].indexOf(keyword) >= 0) {
          matched.push(entry);
          break;
        }
      }
    }

    if (matched.length === 0) {
      clearResults();
      var filtered = elCitySelect.value !== '' || elTypeJuten.checked;
      setStatus(filtered ? '選んだ条件（市町・防災重点）の中に、該当するため池はありませんでした。'
        : '該当するため池はありませんでした。', false);
      return;
    }

    if (matched.length === 1) {
      renderResults(matched);
      setStatus('該当 1 か所です。', false);
      focusEntry(matched[0]);
      return;
    }

    /* 件数はこの行にも出す（画面の読み上げで、件数が自動で読まれるように） */
    renderResults(matched);
    setStatus('該当 ' + formatCount(matched.length) + ' か所です。一覧から選んでください。', false);
  }

  function onClear() {
    elCitySelect.value = '';
    elNameInput.value = '';
    elTypeAll.checked = true;
    clearResults();
    map.closePopup();
    applyFilter(true);
  }


  /* ==========================================================
     9. 共有（リンクと要約文のコピー）
     ・入口は、ポップアップのため池ごとの「このため池を共有」だけ
     ・共有するのは、そのため池（ため池コード）・市町・防災重点の絞り込みだけ
     ・外部へは何も送らない。クリップボードへは、ボタンを押したときだけ書き込む
     ・共有リンクの値（code・city・type）は、開いたときに形を確かめ、
       読み込み済みのデータから選ぶことにだけ使う（applyShareParams）
     ========================================================== */

  /* 共有する状態を [名前, 値] の並びで返す（順番は固定） */
  function shareParams() {
    var out = [];
    if (shareEntry) { out.push(['code', String(shareEntry.rec.code)]); }
    if (elCitySelect.value !== '') { out.push(['city', elCitySelect.value]); }
    if (elTypeJuten.checked) { out.push(['type', 'juten']); }
    return out;
  }

  function buildShareUrl() {
    var params = shareParams();
    var qs = [];
    for (var i = 0; i < params.length; i++) {
      qs.push(params[i][0] + '=' + encodeURIComponent(params[i][1]));
    }
    /* いま開いているページの場所（? と # より前）に付ける。県のサーバでもそのまま使える */
    var base = location.href.split(/[?#]/)[0];
    return base + (qs.length ? '?' + qs.join('&') : '');
  }

  function buildShareText() {
    var lines = ['【石川県 ため池マップ】'];
    var e = shareEntry;
    if (e) {
      var where = (displayText(e.rec.city) + ' ' + displayText(e.rec.addr)).trim();
      lines.push('ため池：' + displayText(e.rec.name) + '（' + where + '）');
      if (shareCount > 1) {
        lines.push('同じ地点：ほか ' + (shareCount - 1) + ' か所');
      }
      lines.push('ため池コード：' + displayText(e.rec.code));
      lines.push('区分：' + (e.juten ? CONFIG.jutenLabel : CONFIG.otherLabel));
    }
    var cond = [];
    if (elCitySelect.value !== '') { cond.push(elCitySelect.value); }
    if (elTypeJuten.checked) { cond.push('防災重点ため池のみ'); }
    if (cond.length) { lines.push('表示：' + cond.join('・')); }
    if (dataAsOf !== '') { lines.push('データ：' + dataAsOf + '時点'); }
    var d = new Date();
    var z = function (n) { return (n < 10 ? '0' : '') + n; };
    lines.push('作成：' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()));
    lines.push(buildShareUrl());
    return lines.join('\n');
  }

  /* 欄の中身は value / textContent で入れる（HTML にしない）。
     説明文には、どのため池かを名前と所在地で示す（パネルがポップアップから離れていても分かるように） */
  function renderSharePanel() {
    if (shareEntry) {
      var where = (displayText(shareEntry.rec.city) + ' ' + displayText(shareEntry.rec.addr)).trim();
      elShareNote.textContent = displayText(shareEntry.rec.name) + '（' + where +
        '）と、いまの市町・防災重点の絞り込みを、このリンクで開けます。';
    }
    elShareUrl.value = buildShareUrl();
    elShareText.value = buildShareText();
  }

  /* ポップアップの「このため池を共有」から開く。
     entry：共有するため池 / count：そのポップアップのため池の数 / opener：押したボタン */
  function openShareFor(entry, count, opener, fromKeyboard) {
    if (shareOpener && shareOpener !== opener) {
      shareOpener.setAttribute('aria-expanded', 'false');
    }
    shareEntry = entry;
    shareCount = count;
    shareOpener = opener;
    setShareOpen(true, false, fromKeyboard);
  }

  /* fromKeyboard：キーボードで開いたとき true。リンクの欄へ移して選ぶ。
     指やマウスで開いたときは見出しへ移す（入力欄に枠や選択の印が出ないように）。
     returnFocus：閉じたら、開いたボタンへフォーカスを戻す（ボタンがまだ画面にあるときだけ） */
  function setShareOpen(open, returnFocus, fromKeyboard) {
    if (open) {
      setShareDone('', false);
      renderSharePanel();
    }
    elSharePanel.hidden = !open;
    if (shareOpener) {
      shareOpener.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open && fromKeyboard) {
      elShareUrl.focus();
      elShareUrl.select();
    } else if (open) {
      elShareTitle.focus({ preventScroll: true });
    } else if (returnFocus && shareOpener && document.body.contains(shareOpener)) {
      shareOpener.focus({ preventScroll: true });
    }
  }

  var shareDoneTimer = 0;
  function setShareDone(text, isError) {
    clearTimeout(shareDoneTimer);
    elShareDone.textContent = text;
    elShareDone.classList.toggle('is-error', isError);
  }

  function copyShare(el, label) {
    /* 成功の案内は 2.5 秒で消す。失敗の案内は、読めるように消さない（赤の文字） */
    var done = function (ok) {
      if (ok) {
        setShareDone(label + 'をコピーしました。', false);
        shareDoneTimer = setTimeout(function () { setShareDone('', false); }, 2500);
      } else {
        setShareDone('コピーできませんでした。欄の文字を長押しして（パソコンでは Ctrl＋C で）コピーしてください。', true);
        /* 低い画面（スマートフォンの横向き）で案内が画面の下に切れないように、見える所まで送る */
        elShareDone.scrollIntoView({ block: 'nearest' });
      }
    };
    var fallback = function () {
      el.focus();
      el.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      done(ok);
    };
    renderSharePanel();  /* コピーの直前の状態で作り直す */
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(el.value).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  function setupShare() {
    elSharePanel.addEventListener('click', function (event) {
      event.stopPropagation();
    });
    /* フォーカスがパネルと、開いたボタンの外へ出たら閉じる
       （Tab で外へ出たとき、パネルの下に隠れた所にフォーカスが残らないように） */
    elSharePanel.addEventListener('focusout', function (event) {
      var to = event.relatedTarget;
      if (to && !elSharePanel.contains(to) && to !== shareOpener) {
        setShareOpen(false, false);
      }
    });
    document.getElementById('share-copy-url').addEventListener('click', function () {
      copyShare(elShareUrl, 'リンク');
    });
    document.getElementById('share-copy-text').addEventListener('click', function () {
      copyShare(elShareText, '要約文');
    });
    document.getElementById('share-close').addEventListener('click', function () {
      setShareOpen(false, true);
    });
    /* パネルの外を押したら閉じる */
    document.addEventListener('click', function () {
      if (!elSharePanel.hidden) { setShareOpen(false, false); }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !elSharePanel.hidden) {
        setShareOpen(false, true);
      }
    });
  }

  /* 共有リンクで開いたときに、絞り込みとため池を元に戻す（起動時に1回だけ）。
     値は形を確かめ、データにあるものだけを使う。合わない値は黙って無視する */
  function applyShareParams() {
    if (typeof URLSearchParams !== 'function' || location.search === '') { return; }
    var q = new URLSearchParams(location.search);
    var changed = false;

    var city = q.get('city');
    if (city) {
      for (var i = 0; i < elCitySelect.options.length; i++) {
        if (elCitySelect.options[i].value !== '' && elCitySelect.options[i].value === city) {
          elCitySelect.value = city;
          changed = true;
          break;
        }
      }
    }
    if (q.get('type') === 'juten') {
      elTypeJuten.checked = true;
      changed = true;
    }
    if (changed) {
      applyFilter(true);
    }

    /* ため池コードは 9けたの数字のときだけ使う（それ以外は何も知らせずに無視する）。
       開けないときは、件数の行の後ろに理由を添える（textContent なので値はそのまま文字として出る） */
    var code = q.get('code');
    if (code && /^\d{9}$/.test(code)) {
      var found = null;
      for (var j = 0; j < entries.length; j++) {
        if (String(entries[j].rec.code) === code) {
          found = entries[j];
          break;
        }
      }
      if (found && matchesFilter(found)) {
        focusEntry(found);
      } else if (found) {
        setStatus(elStatus.textContent + '　共有リンクのため池（コード ' + code +
          '）は、いまの絞り込みに合わないため表示していません。「クリア」を押すと、すべてのため池を表示します。', false);
      } else {
        setStatus(elStatus.textContent + '　共有リンクのため池コード ' + code +
          ' は、いまのデータにありません。', false);
      }
    }
  }


  /* ==========================================================
     10. 起動
     ========================================================== */

  function start(json) {
    var records = extractPonds(json);
    if (!records) {
      fail('ため池データの形式が正しくありません。');
      return;
    }

    showDataSource(json);
    var skipped = buildEntries(records);

    if (entries.length === 0) {
      fail('表示できるため池データがありませんでした。');
      return;
    }

    initialBounds = boundsOf(entries);
    fillCitySelect();

    elCitySelect.addEventListener('change', onFilterChange);
    elTypeAll.addEventListener('change', onFilterChange);
    elTypeJuten.addEventListener('change', onFilterChange);
    map.on('zoomend', updateRadius);
    elSearchButton.addEventListener('click', onSearch);
    elClearButton.addEventListener('click', onClear);
    elNameInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        onSearch();
      }
    });

    applyFilter(true);

    if (skipped > 0) {
      setStatus(elStatus.textContent +
        '（位置情報が正しくない ' + skipped + ' 件は表示していません）', false);
    }

    setupShare();
    applyShareParams();
  }

  function fail(message) {
    setStatus(message + '　解決しない場合は ' + CONFIG.contact + ' へお問い合わせください。', true);
  }

  function init() {
    createMap();

    /* 同一サイト内のJSONのみを読み込む（URLは固定） */
    fetch(CONFIG.dataUrl, { credentials: 'omit' })
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        return response.json();
      })
      .then(start)
      .catch(function () {
        fail('ため池データを読み込めませんでした。時間をおいて再度お試しください。');
      });
  }

  init();

}());
