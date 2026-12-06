/* 길잡이 — 스펙을 절 순서가 아니라 이해 순서로 따라 읽는 경로를 카드로 넘겨 본다(코덱 공용).
 *
 * 입력은 window.KR_GUIDE = { page, guides: [{ id, title, rounds: [{ title, topics: [{ title, cards: [카드] }] }] }] }이다.
 *   카드 = { sec, hid, title, k, n, u, html, marks: [표시] }, 표시 = { sec, hid, k, n, u } + 고르개 하나(r: [a, b] 행 · l: [a, b] 줄 ·
 *   s·i 글자와 번째, 없으면 요소 전체). spec_kr.py build가 코덱 폴더의 길잡이 원천(guides/*.md, 꼴은 guides_kr.py)으로 산출 파일 옆
 *   `{산출 이름}.gd.js`를 쓴다. 데이터가 없으면 아무것도 하지 않는다(버튼도 없음). 대상은 코멘트와 같은 주소 규칙(window.KR_ADDR —
 *   bilingual.js)으로 찾는다. 설명 본문은 카드가 갖고, 코멘트(그 절의 일반 설명)에 기대지 않는다 — 카드로 옮겨 가도 코멘트를
 *   켜지 않는다.
 * 카드 상자(#kr-gd-card) — 머리줄("길잡이 제목 · N회차 · 주제 · k/n", 목록·링크 복사·접기·닫기), 몸(대상 줄 — 누르면 대상으로
 *   다시 감, 카드 글 — 문단·목록·표·그림), 아래 고정 줄(이전·다음 — 주제·회차 경계를 넘어 길잡이 끝까지 이어짐). 두 자리 가운데
 *   하나에 둔다.
 *   여백(side) — 본문 칼럼 오른쪽 여백이 SIDE_MIN 이상이고 화면을 줄여 보지 않을 때. 여백 폭에 화면 고정, 아래 끝을 화면 아래에
 *     맞추고 내용만큼 위로 자란다(높이 상한 = 화면 높이 × SIDE_H, 버튼 줄·찾기 막대 아래까지는 올라가지 않음 — 넘치면 몸이 안에서
 *     세로 스크롤). 이전·다음은 늘 상자 아래쪽 고정 줄이라 카드 길이와 무관하게 같은 자리다. 호출 관계 패널은 오른쪽 여백 위쪽에
 *     있고 카드 위 끝(window.KR_GUIDE.sideTop())에서 멈추며, 그래도 겹치면 카드가 위에 뜬다(guide.css z-index).
 *   시트(sheet) — 그 밖(좁은 창·휴대폰). 화면 아래에 붙고(폭 SHEET_W까지 오른쪽 끝에 맞춤) 높이 상한은 화면 높이 × SHEET_H다.
 *     머리줄의 ▾로 접으면 머리줄과 이전·다음만 남는다(접은 상태는 localStorage `kr-guide-fold`). 호출 관계의 좁은 화면 띠
 *     (.kr-ch-sheet)가 떠 있으면 그 위에 놓고, 띠가 커지거나 접히거나 꺼지면 따라 옮긴다. 휴대폰처럼 화면을 줄여 보는 동안은 보이는
 *     화면 아래에 일정한 글자 크기로 둔다(window.KR_VIEW.sync — CSS 값을 화면 px로 적음). 시트가 화면 아래에서 차지하는 높이를
 *     window.KR_GUIDE.reserve()(화면 px)로 알려 코멘트의 떠 있는 상자가 시트를 가리지 않게 한다.
 *   카드가 나타나거나 사라지거나 크기·자리가 바뀌면 문서에 kr-guide-card 이벤트를 보낸다(호출 관계 패널·코멘트의 떠 있는 상자가
 *   다시 놓음). 카드는 Esc로 닫지 않는다(× 단추) — Esc는 다른 장치를 닫는 데 쓰여, 그것을 닫다가 진행 중인 경로를 잃지 않게 한다.
 * 카드 이동 — 대상과 표시 대상이 좁은 화면에서 접힌 장(div.section-content)·닫힌 details 안이면 펴고(편 뒤 식별자 색의 블록
 *   좌표를 다시 잼), 표시를 칠한 뒤 스크롤한다. 보여야 할 것(표시들, 표시가 없으면 대상)이 이미 보이는 자리(버튼 줄·찾기 막대 아래 ~
 *   화면 아래 또는 시트 위)에 다 들어 있으면 스크롤하지 않는다 — 같은 대상을 차례로 짚는 카드에서 화면이 튀지 않게. 대상이 바뀌면
 *   대상 위 끝을 보이는 자리 위쪽(화면 높이 × TOP_AT보다 위로는 올리지 않음)에 맞추고, 그러면 표시가 다 보이지 않을 때는 표시
 *   위 끝을 보이는 자리의 FOCUS_AT 지점에, 그래도 다 들지 않으면(표시가 보이는 자리보다 김) 보이는 자리 위쪽에 맞춘다. 대상이
 *   같으면 표시가 보이는 만큼만 움직인다. 시트를 펴거나 호출 관계 띠가 들고 나 시트 자리가 바뀌어도 같은 규칙으로 다시 맞춘다.
 * 표시 — 카드가 떠 있는 동안 계속 칠하고, 다른 카드로 가거나 닫으면 걷는다. 본문 DOM·배치는 그대로다.
 *   글자("…") — CSS Custom Highlight `kr-gd-text`(바탕색만 — 식별자 색 위에 겹쳐도 글자가 읽힘). 대상의 글자 노드를 이어 붙인
 *     글자에서 찾는다(수식 mjx-container는 한 글자로 막음, 공백 덩어리는 WS의 어느 글자 몇 개와도 맞음 — guides_kr.py와 같은 규칙).
 *     한/영 전환으로 글자가 바뀌어 맞지 않으면 조용히 건너뛴다(한글 상태에서 맞는지는 build·verify가 봄).
 *   행(r)·줄(L)·요소 — 층(#kr-gd-hl, mix-blend-mode: multiply) 안 문서 좌표의 상자(옅은 바탕 + 왼쪽 띠). 행은 대상 안 tr을 문서
 *     순서로 센 a~b번째, 줄은 pre 글자를 줄바꿈으로 나눈 a~b번째(DOM을 쪼개지 않고 Range로 잼 — 상자 폭은 pre의 보이는 폭),
 *     요소는 대상 전체다. 표시가 없는 카드는 대상 전체를 더 옅게 칠한다. 가로로 스크롤되는 조상(pre·넓은 요소 가두기 그릇) 안이면
 *     그 보이는 폭으로 자른다. 창 크기·본문 크기(그림·수식 로드, 장 접기)·한/영 전환이 바뀌면 다시 잰다(rAF로 묶음, 표시만 잼).
 * 목록(#kr-gd-list) — 버튼 줄 끝의 "길잡이" 버튼이 연다. 맨 위에 기억된 마지막 카드의 "이어서 보기", 그 아래 길잡이 → 회차 →
 *   주제다(카드 낱장은 펼치지 않음). 회차를 누르면 그 회차 첫 카드, 주제를 누르면 그 주제 첫 카드로 간다. 버튼 줄(찾기 막대가
 *   열려 있으면 그 아래) 아래 오른쪽에 화면 고정으로 뜨고, 목록 밖을 누르거나 Esc·× 단추로 닫는다. 찾기 막대가 열리면 닫는다.
 * 절 표지 — 카드 대상이 든 절의 제목 글 끝(따라가기 단추 .kr-hstep가 있으면 그 뒤) 옆에 작고 옅은 표지(.kr-gd-mark)를 늘 둔다(층
 *   #kr-gd-layer 안 문서 좌표 — 단추는 문서를 연 뒤 한가할 때 달리므로 kr-head-tools 이벤트에 다시 놓음). 누르면 그
 *   절을 대상으로 하는 주제로 간다 — 주제가 하나면 그 주제에서 그 절을 가리키는 첫 카드로, 여럿이면 그 주제들만 담은 목록을 연다.
 *   창 크기·본문 크기·한/영 전환·화면 배율이 바뀌면 다시 놓는다(표지가 든 절 제목만 잼).
 * 주소 — `#guide={id}-{회차}`(회차 첫 카드)·`#guide={id}-{회차}.{카드}`(회차 안 카드 순번)로 열거나 주소가 그렇게 바뀌면 그
 *   카드에서 시작한다. 그 꼴의 주소인 동안은 카드를 옮길 때 주소를 지금 카드로 바꾼다(history.replaceState). 링크 단추가 지금
 *   카드의 주소를 복사한다. 수식 조판이 끝나 배치가 바뀌면 사람이 움직이기 전까지 대상 자리를 다시 맞춘다.
 * 기억 — localStorage `kr-guide`에 코덱(page)마다 마지막 카드를 둔다. 다시 열면 카드를 띄우지 않고 목록의 "이어서 보기"로만 준다.
 * 키 — 카드가 떠 있고 입력 칸에 초점이 없으면 ←·→(수식 키 없이)로 이전·다음 카드. 그림 크게 보기가 열려 있으면 받지 않는다.
 * 그림·표 크게 보기(#kr-gd-zoom, 데스크톱) — 카드 글의 그림을 누르거나 상자보다 넓은 표를 누르면 크게 보인다(코멘트와 같은
 *   방식). 층의 빈 곳을 누르거나 Esc로 닫는다(Esc를 이것이 먼저 받음).
 * 다른 장치와의 관계 — 카드·목록·표지·표시 층의 글은 식별자 찾기·호출 관계 그래프·한/영 전환의 위치 기준·넓은 요소 가두기가
 *   건너뛴다(각 장치의 건너뛰기 목록). 카드 글은 식별자 색을 칠하고(window.KR_IDENT) 정의 팝업이 뜬다. 오른쪽 여백 규약
 *   (bilingual.js 영문 병기 머리 주석)에 by = 'guide'로 참여한다 — 여백 자리의 카드가 뜰 때 kr-margin-on을 보내 영문 병기가
 *   물러나고, 영문 병기가 켜지면(by = 'bi') 카드를 닫는다. 호출 관계·코멘트와는 함께 켜진다. Esc는 그림 크게 보기, 정의 팝업·찾기
 *   막대·코멘트의 떠 있는 상자·코멘트 그림 크게 보기가 먼저 받고, 모두 닫혀 있을 때 길잡이 목록을 닫는다. 한/영 어느 상태에서도
 *   동작하고 인쇄 때는 숨긴다. 층·카드·목록은 window.KR_UI() 그릇에 넣고 뺀다. 스크롤 때는 아무것도 하지 않는다.
 * 확인용으로 window.KR_GUIDE.stat에 카드 수·찾은 대상 수·표지 수·지금 카드(id-회차.카드)·자리(side·sheet)·칠한 표시 수를 둔다.
 */
(function () {
	'use strict';
	var G = window.KR_GUIDE;
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!G || !G.guides || !G.guides.length || !body) return;
	function ui() { return window.KR_UI ? window.KR_UI() : body; }

	var STORE_KEY = 'kr-guide';
	var FOLD_KEY = 'kr-guide-fold';
	var MARGIN = 'guide';  // 오른쪽 여백 규약의 이 장치 이름(kr-margin-on detail.by)
	var HASH_RE = /^#guide=(.+)-(\d+)(?:\.(\d+))?$/;
	var EDGE = 12;        // 화면 가장자리 여백
	var GAP = 16;         // 본문 칼럼 오른쪽 끝과 여백 카드 사이(호출 관계 패널과 같음)
	var SIDE_MIN = 220;   // 여백 카드를 두는 최소 폭 — 이보다 좁으면 시트(호출 관계 패널과 같은 기준)
	var SIDE_H = 0.7;     // 여백 카드 높이 상한 = 화면 높이 × 이 값
	var SHEET_H = 0.45;   // 시트 높이 상한 = 화면 높이 × 이 값
	var SHEET_W = 760;    // 시트 폭 상한
	var SHEET_GAP = 8;    // 시트와 그 아래 호출 관계 띠 사이, 보이는 자리와 시트 사이
	var LIST_W = 380;     // 목록 최대 폭
	var MARK = 15;        // 절 표지 크기(화면 px)
	var TOP_AT = 0.12;    // 대상 위 끝을 놓는 자리의 하한 — 화면 높이 × 이 값
	var FOCUS_AT = 0.25;  // 대상이 바뀌었는데 대상 위 끝을 맞추면 표시가 다 보이지 않을 때 표시 위 끝을 놓는 자리 — 보이는 높이 × 이 값
	var PAD = 12;         // 표시를 보이는 자리 안으로 옮길 때 가장자리와 남기는 틈
	var STRIPE = 6;       // 행·줄·요소 상자를 대상 왼쪽으로 내미는 폭(왼쪽 띠가 글자를 덮지 않게)
	var WS = '[ \\t\\n\\r\\f\\u00a0\\u2000-\\u200a\\u202f\\u205f\\u3000]';  // guides_kr.py WS와 같은 글자 모임
	var MATH_MARK = '￼';
	var LABEL = { sec: '절', p: '문단', pre: '코드 블록', li: '목록 항목', ul: '목록', ol: '목록', table: '표', syntax: '신택스 표', u: '문단' };
	var ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 1.5h1.6v13H7z' +
		'M8.6 3h4.4l1.8 1.8-1.8 1.8H8.6zM7 8H3L1.2 9.8 3 11.6h4z" fill="currentColor"/></svg>';
	var LINK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.6 9.4a2.6 2.6 0 0 0 3.7 0l2.6-2.6a2.6 2.6 0 0 0-3.7-3.7l-.9.9' +
		'M9.4 6.6a2.6 2.6 0 0 0-3.7 0L3.1 9.2a2.6 2.6 0 0 0 3.7 3.7l.9-.9" fill="none" stroke="currentColor" stroke-width="1.6" ' +
		'stroke-linecap="round"/></svg>';
	var HL = !!(window.CSS && CSS.highlights && typeof Highlight === 'function' && typeof StaticRange === 'function');

	// 카드를 한 줄로 편다 — 길잡이 안에서 이전·다음은 주제·회차 경계를 넘어 이어진다. c는 회차 안 순번(1부터 — 주소의 카드 번호),
	// k·n은 주제 안 순번·장수(머리줄의 k/n).
	var flat = [];
	G.guides.forEach(function (g, gi) {
		g.rounds.forEach(function (r, ri) {
			var c = 0;
			r.topics.forEach(function (t, ti) {
				t.cards.forEach(function (d, ki) {
					flat.push({ gi: gi, ri: ri, ti: ti, g: g, r: r, t: t, d: d, c: ++c, k: ki + 1, n: t.cards.length, idx: flat.length });
				});
			});
		});
	});
	var stat = G.stat = { cards: flat.length, found: 0, marks: 0, cur: '', mode: '', painted: 0 };

	var cur = null;                 // 떠 있는 카드(없으면 null)
	var btn = null, card = null, cWhere = null, cTarget = null, cText = null, cBody = null, prevBtn = null, nextBtn = null;
	var linkBtn = null, foldBtn = null, list = null, layer = null, hlLayer = null, zoom = null;
	var markFrame = 0, marks = [], painted = [], zoomPainted = [], hashMode = false, userMoved = false, glideUntil = 0, GLIDE_MS = 800;
	var mode = '', folded = false, lastKey = '', lastSig = '';
	var uiMo = null, sheetRo = null, sheetEl = null, bodyRo = null;
	var shown = [];                 // 칠한 표시 [{ box: 상자 요소 또는 null, range: StaticRange 또는 null, m: 풀린 표시 }]
	var hl = HL ? new Highlight() : null;
	if (hl) CSS.highlights.set('kr-gd-text', hl);

	function px(v) { return parseFloat(v) || 0; }
	function scale() { return window.KR_VIEW ? window.KR_VIEW.scale() : 1; }
	function el(tag, cls, html) {
		var e = doc.createElement(tag);
		if (cls) e.className = cls;
		if (html != null) e.innerHTML = html;
		return e;
	}
	function button(cls, html, title, fn) {
		var b = el('button', cls, html);
		b.type = 'button';
		b.title = title;
		b.setAttribute('aria-label', title);
		b.addEventListener('click', fn);
		return b;
	}
	function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
	function cardName(st) { return st.g.title + ' ' + (st.ri + 1) + '회차 · ' + st.t.title + ' · ' + st.k + '/' + st.n; }
	function hashOf(st) { return '#guide=' + encodeURIComponent(st.g.id) + '-' + (st.ri + 1) + '.' + st.c; }
	function targetLabel(d) { return '§' + d.sec + ' ' + d.title + (d.k === 'sec' ? '' : ' · ' + LABEL[d.k]); }
	function keyOf(d) { return d.hid + '|' + d.k + '|' + d.n + '|' + (d.u || ''); }

	function lookup(id, r, c) {
		for (var i = 0; i < flat.length; i++) {
			var st = flat[i];
			if (st.g.id === id && st.ri + 1 === r && st.c === c) return st;
		}
		return null;
	}
	function firstOfTopic(gi, ri, ti) {
		for (var i = 0; i < flat.length; i++) if (flat[i].gi === gi && flat[i].ri === ri && flat[i].ti === ti) return flat[i];
		return null;
	}

	// ------------------------------------------------------------ 기억

	function readStore() {
		try {
			var o = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
			return o && typeof o === 'object' ? o : {};
		} catch (e) { return {}; }
	}
	function save(st) {
		var o = readStore();
		o[G.page || 'page'] = { id: st.g.id, r: st.ri + 1, s: st.c };
		try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) { /* 저장 불가 — 무시 */ }
	}
	function stored() {
		var v = readStore()[G.page || 'page'];
		return v && typeof v === 'object' ? lookup(v.id, +v.r, +v.s) : null;
	}
	function readFold() { try { return localStorage.getItem(FOLD_KEY) === '1'; } catch (e) { return false; } }
	function writeFold(v) { try { localStorage.setItem(FOLD_KEY, v ? '1' : '0'); } catch (e) { /* 저장 불가 — 무시 */ } }

	// ------------------------------------------------------------ 식별자 색(카드 글)

	function paint(root, out) {
		var KI = window.KR_IDENT;
		if (!KI || !KI.paint || !root) return;
		var w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), t;
		while ((t = w.nextNode())) KI.paint(t, out);
	}
	function unpaint(out) {
		var KI = window.KR_IDENT;
		if (KI && KI.unpaint) KI.unpaint(out);
	}

	// ------------------------------------------------------------ 표시

	// 접힌 곳(좁은 화면에서 접힌 장, 닫힌 details)을 편다 — 식별자 찾기의 이동과 같은 처리. 편 것이 있으면 true.
	function reveal(t) {
		var e = t.el || (t.open && t.open.parentNode);
		if (!e || e.nodeType !== 1) return false;
		var opened = false;
		for (var d = e.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) { d.open = true; opened = true; }
		var sc = e.closest('.section-content.collapsed');
		if (sc) {
			var tb = doc.querySelector('button.section-toggle[data-section="' + sc.id + '"]');
			if (tb) tb.click(); else sc.classList.remove('collapsed');
			opened = true;
		}
		return opened;
	}

	function ensureLayers() {
		if (!layer || !layer.isConnected) {
			layer = el('div', '');
			layer.id = 'kr-gd-layer';
			ui().appendChild(layer);
		}
		if (!hlLayer || !hlLayer.isConnected) {
			hlLayer = el('div', '');
			hlLayer.id = 'kr-gd-hl';
			ui().appendChild(hlLayer);
		}
	}

	// 대상의 글자 — 글자 노드를 문서 순서로 이어 붙인 것과 노드마다의 시작 자리. 수식(mjx-container)은 한 글자로 막고 script·style은
	// 건너뛴다(guides_kr.py seg_text와 같은 규칙).
	function textIndex(t) {
		var parts = [], s = '';
		function walk(n) {
			if (n.nodeType === 3) { parts.push({ n: n, a: s.length }); s += n.data; return; }
			if (n.nodeType !== 1) return;
			var tag = n.tagName;
			if (tag === 'MJX-CONTAINER') { s += MATH_MARK; return; }
			if (tag === 'SCRIPT' || tag === 'STYLE') return;
			for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
		}
		if (t.el) walk(t.el);
		else for (var x = t.open.nextSibling; x && x !== t.close; x = x.nextSibling) walk(x);
		return { s: s, parts: parts };
	}

	// 글자 자리 off → (노드, 노드 안 자리). end가 참이면 노드 끝에 붙는 자리를 앞 노드에서 고른다.
	function pointAt(ix, off, end) {
		var ps = ix.parts;
		for (var i = 0; i < ps.length; i++) {
			var p = ps[i], len = p.n.data.length;
			if (end ? off > p.a && off <= p.a + len : off >= p.a && off < p.a + len) return { n: p.n, o: off - p.a };
		}
		return null;
	}

	function rangeOf(ix, a, b) {
		var s = pointAt(ix, a, false), e = pointAt(ix, b, true);
		if (!s || !e) return null;
		var r = doc.createRange();
		r.setStart(s.n, s.o);
		r.setEnd(e.n, e.o);
		return r;
	}

	function needleRe(s) {
		var parts = String(s).trim().split(new RegExp(WS + '+'));
		return new RegExp(parts.map(function (p) { return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join(WS + '+'), 'g');
	}

	// 표시 하나를 지금 본문에서 푼다 — { t, box: 'el'|'rows'|'lines'|null, text: Range|null, a, b, faint }. 못 풀면 null.
	function resolveMark(m, cache, faint) {
		var A = window.KR_ADDR, t = A ? A.find(m, cache) : null;
		if (!t) return null;
		var out = { t: t, faint: !!faint, kind: 'el' };
		if (m.r) {
			if (!t.el) return null;
			var rows = t.el.querySelectorAll('tr');
			if (m.r[1] > rows.length) return null;
			out.kind = 'rows';
			out.rows = [rows[m.r[0] - 1], rows[m.r[1] - 1]];
		} else if (m.l) {
			if (!t.el) return null;
			var ix = textIndex(t), ls = ix.s.split('\n'), starts = [0], i;
			for (i = 0; i < ix.s.length; i++) if (ix.s.charAt(i) === '\n') starts.push(i + 1);
			if (ls.length && ls[ls.length - 1] === '') ls.pop();
			if (m.l[1] > ls.length) return null;
			var a = starts[m.l[0] - 1], b = starts[m.l[1] - 1] + ls[m.l[1] - 1].length;
			out.kind = 'lines';
			out.range = b > a ? rangeOf(ix, a, b) : null;
		} else if (m.s) {
			if (!hl) return null;
			var ix2 = textIndex(t), re = needleRe(m.s), hit = null, k = 0, mm;
			while ((mm = re.exec(ix2.s))) {
				if (++k === (m.i || 1)) { hit = mm; break; }
			}
			if (!hit) return null;
			var r = rangeOf(ix2, hit.index, hit.index + hit[0].length);
			if (!r) return null;
			out.kind = 'text';
			out.range = r;
		}
		return out;
	}

	// 표시의 화면 사각형(뷰포트 좌표) — 행·줄·요소는 상자로 칠할 자리, 글자는 글자 자리.
	function markRect(x) {
		var A = window.KR_ADDR, r;
		if (x.kind === 'rows') {
			var a = x.rows[0].getBoundingClientRect(), b = x.rows[1].getBoundingClientRect();
			r = { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: a.top, bottom: b.bottom };
		} else if (x.kind === 'lines') {
			var pr = x.t.el.getBoundingClientRect(), rs = x.range ? x.range.getClientRects() : [], top = Infinity, bot = -Infinity;
			for (var i = 0; i < rs.length; i++) if (rs[i].height) { top = Math.min(top, rs[i].top); bot = Math.max(bot, rs[i].bottom); }
			if (top === Infinity) { top = pr.top; bot = pr.bottom; }
			r = { left: pr.left, right: pr.right, top: top, bottom: bot };
		} else if (x.kind === 'text') {
			var tr = x.range.getBoundingClientRect();
			r = { left: tr.left, right: tr.right, top: tr.top, bottom: tr.bottom };
		} else {
			var er = A.rect(x.t);
			r = { left: er.left, right: er.right, top: er.top, bottom: er.bottom };
		}
		return r;
	}

	// 가로로 스크롤되는 요소(node 자신과 조상 — pre·넓은 요소 가두기 그릇 등)의 보이는 폭으로 자른다.
	function clipX(node, r) {
		for (var a = node; a && a !== body && a !== de; a = a.parentElement) {
			var ox = getComputedStyle(a).overflowX;
			if (ox === 'visible') continue;
			var ar = a.getBoundingClientRect();
			r.left = Math.max(r.left, ar.left);
			r.right = Math.min(r.right, ar.right);
		}
		return r;
	}

	function clearMarks() {
		if (hl) hl.clear();
		for (var i = 0; i < shown.length; i++) if (shown[i].box) shown[i].box.remove();
		shown = [];
		stat.painted = 0;
	}

	// 지금 카드의 표시를 풀어 칠한다. 표시가 없으면 대상 전체를 옅게 칠한다.
	function applyMarks(st) {
		clearMarks();
		if (!st) return;
		ensureLayers();
		var cache = {}, list = st.d.marks && st.d.marks.length ? st.d.marks : [st.d];
		var faint = !(st.d.marks && st.d.marks.length);
		function add(x) {
			if (!x) return;
			if (x.kind === 'text') {
				hl.add(new StaticRange({ startContainer: x.range.startContainer, startOffset: x.range.startOffset,
					endContainer: x.range.endContainer, endOffset: x.range.endOffset }));
				shown.push({ box: null, x: x });
			} else {
				var b = el('div', 'kr-gd-box' + (x.faint ? ' kr-gd-faint' : ''));
				hlLayer.appendChild(b);
				shown.push({ box: b, x: x });
			}
		}
		for (var i = 0; i < list.length; i++) add(resolveMark(list[i], cache, faint));
		// 표시가 하나도 칠해지지 않으면(영문 상태에서 글자 표시만 있는 카드 등) 대상 전체를 옅게 칠해 자리는 보이게 한다.
		if (!shown.length && !faint) add(resolveMark(st.d, cache, true));
		stat.painted = shown.length;
		placeMarks();
	}

	function placeMarks() {
		if (!shown.length || !hlLayer) return;
		var lr = hlLayer.getBoundingClientRect();
		for (var i = 0; i < shown.length; i++) {
			var s = shown[i];
			if (!s.box) continue;
			var x = s.x, r = clipX(x.kind === 'rows' ? x.rows[0] : (x.t.el || x.t.open.parentNode), markRect(x));
			var st = s.box.style;
			if (r.right <= r.left || r.bottom <= r.top) { st.display = 'none'; continue; }
			st.display = '';
			st.left = (r.left - lr.left - STRIPE) + 'px';
			st.top = (r.top - lr.top) + 'px';
			st.width = (r.right - r.left + STRIPE) + 'px';
			st.height = (r.bottom - r.top) + 'px';
		}
	}

	// 보여야 할 사각형 — 칠한 표시 전부를 덮는 것(없으면 대상).
	function focusRect(t) {
		var f = null;
		for (var i = 0; i < shown.length; i++) {
			var r = markRect(shown[i].x);
			if (!r || (r.bottom <= r.top && r.right <= r.left)) continue;
			f = f ? { top: Math.min(f.top, r.top), bottom: Math.max(f.bottom, r.bottom) } : { top: r.top, bottom: r.bottom };
		}
		if (!f) { var tr = window.KR_ADDR.rect(t); f = { top: tr.top, bottom: tr.bottom }; }
		return f;
	}

	// 보이는 자리(레이아웃 뷰포트 기준 CSS px) — 위는 버튼 줄·찾기 막대 아래(화면 높이 × TOP_AT보다 위로는 올리지 않음), 아래는 화면
	// 아래 끝 또는 시트 위.
	function area() {
		var s = scale(), vv = window.visualViewport, V = window.KR_VIEW, low = 0, mob = s !== 1 && vv && V;
		var ids = ['kr-bar', 'kr-find'];
		for (var i = 0; i < ids.length; i++) {
			var b = doc.getElementById(ids[i]);
			if (!b || !b.getBoundingClientRect().height) continue;
			low = Math.max(low, mob ? V.bottom(b) / s : b.getBoundingClientRect().bottom);
		}
		var vh = mob ? vv.height : window.innerHeight, off = mob ? vv.offsetTop : 0;
		var top = off + Math.max(low + 12 / s, vh * TOP_AT);
		var bottom = off + vh - PAD / s;
		if (card && card.isConnected && mode === 'sheet') bottom = off + vh - (reserveNow() + SHEET_GAP) / s;
		return { top: top, bottom: Math.max(top + 40, bottom) };
	}

	// 미끄러지는 스크롤 — 프레임마다 스크롤 자리를 직접 옮긴다. 브라우저의 부드러운 스크롤(behavior: 'smooth')은 운영체제의
	// 애니메이션 설정이나 브라우저 설정에 따라 데스크톱에서 곧바로 옮겨지므로 쓰지 않는다. 미끄러지는 중에 같은 목적지로 다시
	// 불리면 그대로 두고, 목적지가 바뀌면 지금 자리에서 다시 출발한다. 사람이 휠·터치·키로 스크롤하면 멈춘다.
	var glideAnim = null, GLIDE_DUR = 380;
	function stopGlide() { if (glideAnim) { cancelAnimationFrame(glideAnim.raf); glideAnim = null; } }
	function glideTo(top) {
		var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
		top = Math.max(0, Math.min(max, top));
		if (glideAnim && Math.abs(glideAnim.to - top) < 1) return;
		stopGlide();
		var from = window.pageYOffset;
		if (Math.abs(top - from) < 1) return;
		var a = glideAnim = { to: top, raf: 0 }, t0 = 0;
		function step(now) {
			if (glideAnim !== a) return;
			if (!t0) t0 = now;
			var k = Math.min(1, (now - t0) / GLIDE_DUR), e = 1 - Math.pow(1 - k, 3);
			window.scrollTo({ left: window.pageXOffset, top: from + (top - from) * e, behavior: 'instant' });
			if (k < 1) a.raf = requestAnimationFrame(step);
			else glideAnim = null;
		}
		a.raf = requestAnimationFrame(step);
	}
	['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) {
		window.addEventListener(ev, function (e) {
			if (!glideAnim) return;
			if (ev === 'keydown' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
			if ((ev === 'mousedown' || ev === 'touchstart') && e.target && e.target.closest && e.target.closest('#kr-gd-card')) return;
			stopGlide();
		}, { passive: true, capture: true });
	});

	// 대상으로 스크롤한다(필요할 때만) — 대상을 찾지 못하면 false. force면 대상 위 끝을 보이는 자리 위쪽에 맞춘다.
	// glide면 미끄러지듯 옮긴다(같은 절 안의 카드로 넘길 때 — 어디로 얼마나 옮겨 갔는지 눈으로 따라갈 수 있게. 절이 바뀌면
	// 거리가 멀어 곧바로 옮긴다).
	function show(st, force, glide) {
		// 미끄러지는 동안 카드 크기가 바뀌어 다시 불려도(곧바로 옮기는 호출) 미끄러짐을 끊지 않는다.
		if (glide) glideUntil = Date.now() + GLIDE_MS;
		else if (Date.now() < glideUntil) glide = true;
		var A = window.KR_ADDR, cache = {}, t = A ? A.find(st.d, cache) : null;
		if (!t) { clearMarks(); return false; }
		var opened = reveal(t);
		(st.d.marks || []).forEach(function (m) { var mt = A.find(m, cache); if (mt && reveal(mt)) opened = true; });
		if (opened && window.KR_IDENT && window.KR_IDENT.measure) window.KR_IDENT.measure();
		applyMarks(st);
		var tr = A.rect(t);
		if (!tr.width && !tr.height) return false;
		var ar = area(), f = focusRect(t), key = keyOf(st.d), dy = 0;
		var inside = f.top >= ar.top && f.bottom <= ar.bottom;
		if (force || (!inside && key !== lastKey)) {
			// 대상 위 끝을 위쪽에 — 그러면 표시가 다 보이지 않을 때는 표시 위 끝을 보이는 자리의 FOCUS_AT 지점에 둔다(표시 앞
			// 대목이 조금 보이게). 표시가 그 아래에 다 들지 않으면 표시 위 끝을 보이는 자리 위쪽에 맞춘다.
			var h = ar.bottom - ar.top;
			dy = tr.top - ar.top;
			if (f.bottom - dy > ar.bottom - PAD) {
				dy = f.top - (ar.top + h * FOCUS_AT);
				if (f.bottom - dy > ar.bottom - PAD) dy = f.top - (ar.top + PAD);
			}
		} else if (!inside) {
			if (f.bottom - f.top > ar.bottom - ar.top || f.top < ar.top) dy = f.top - (ar.top + PAD);
			else dy = f.bottom - (ar.bottom - PAD);
		}
		lastKey = key;
		if (Math.abs(dy) >= 1) {
			if (glide) glideTo(window.pageYOffset + dy);
			else { stopGlide(); window.scrollTo({ left: window.pageXOffset, top: window.pageYOffset + dy, behavior: 'instant' }); }
			placeMarks();
		}
		return true;
	}

	function go(st) {
		if (!st) return;
		var fresh = !cur, glide = !!cur && cur.gi === st.gi && cur.d.sec === st.d.sec;
		if (!glide) glideUntil = 0;
		cur = st;
		stat.cur = st.g.id + '-' + (st.ri + 1) + '.' + st.c;
		save(st);
		closeList();
		openCard();
		renderCard();
		var ok = show(st, false, glide);
		cTarget.classList.toggle('kr-gd-lost', !ok);
		cTarget.title = ok ? '대상으로 다시 가기' : '대상을 찾지 못함(접힌 곳이거나 원본 판이 바뀜)';
		if (hashMode && history.replaceState) {
			try { history.replaceState(null, '', hashOf(st)); } catch (e) { /* 주소 갱신 불가 — 무시 */ }
		}
		paintButton();
		if (fresh) userMoved = false;
	}

	function step(dir) {
		if (!cur) return;
		var nx = flat[cur.idx + dir];
		if (nx && nx.gi === cur.gi) go(nx);
	}

	// ------------------------------------------------------------ 카드 상자

	function openCard() {
		if (!card) {
			card = el('div', '');
			card.id = 'kr-gd-card';
			card.setAttribute('role', 'region');
			card.setAttribute('aria-label', '길잡이');
			var head = el('div', 'kr-gd-head');
			cWhere = el('div', 'kr-gd-where');
			var hb = el('div', 'kr-gd-hbtns');
			hb.appendChild(button('kr-gd-btn kr-gd-listbtn', '목록', '길잡이 목록', function (e) { e.stopPropagation(); toggleList(); }));
			linkBtn = button('kr-gd-btn kr-gd-link', LINK, '이 카드의 링크 복사', copyLink);
			hb.appendChild(linkBtn);
			foldBtn = button('kr-gd-btn kr-gd-fold', '▾', '접기', function () { setFold(!folded); });
			hb.appendChild(foldBtn);
			hb.appendChild(button('kr-gd-btn kr-gd-close', '×', '길잡이 닫기', closeCard));
			head.appendChild(cWhere);
			head.appendChild(hb);
			cBody = el('div', 'kr-gd-body');
			cTarget = button('kr-gd-target', '', '대상으로 다시 가기', function () { if (cur) show(cur, true); });
			cText = el('div', 'kr-gd-text');
			cBody.appendChild(cTarget);
			cBody.appendChild(cText);
			var foot = el('div', 'kr-gd-foot');
			prevBtn = button('kr-gd-btn kr-gd-prev', '‹ 이전', '이전 카드', function () { step(-1); });
			nextBtn = button('kr-gd-btn kr-gd-next', '다음 ›', '다음 카드', function () { step(1); });
			foot.appendChild(prevBtn);
			foot.appendChild(nextBtn);
			card.appendChild(head);
			card.appendChild(cBody);
			card.appendChild(foot);
			cText.addEventListener('click', onTextClick);
		}
		if (!card.isConnected) {
			folded = readFold();
			ui().appendChild(card);
			watchSheet(true);
			window.addEventListener('resize', placeLater);
		}
	}

	function renderCard() {
		var st = cur;
		unpaint(painted);
		cWhere.innerHTML = '<span class="kr-gd-gt">' + esc(st.g.title) + '</span> · <span class="kr-gd-rt">' + (st.ri + 1) +
			'회차</span> · <span class="kr-gd-tt">' + esc(st.t.title) + '</span> · <span class="kr-gd-k">' + st.k + '/' + st.n + '</span>';
		cWhere.title = st.g.title + ' · ' + (st.ri + 1) + '회차 ' + st.r.title + ' · ' + st.t.title + ' · ' + st.k + '/' + st.n;
		cTarget.innerHTML = '<span class="kr-gd-arrow">→</span> ' + esc(targetLabel(st.d));
		cText.innerHTML = st.d.html || '';
		var imgs = cText.querySelectorAll('img');
		for (var i = 0; i < imgs.length; i++) {
			if (!(imgs[i].getAttribute('width') && imgs[i].getAttribute('height'))) imgs[i].addEventListener('load', placeLater);
		}
		var p = flat[st.idx - 1], n = flat[st.idx + 1];
		prevBtn.disabled = !(p && p.gi === st.gi);
		nextBtn.disabled = !(n && n.gi === st.gi);
		prevBtn.title = prevBtn.disabled ? '첫 카드' : '이전 카드 (←) — ' + cardName(p);
		nextBtn.title = nextBtn.disabled ? '길잡이의 마지막 카드' : '다음 카드 (→) — ' + cardName(n);
		cBody.scrollTop = 0;
		paint(cText, painted);
		placeCard();
	}

	function closeCard() {
		if (!card || !card.isConnected) return;
		unpaint(painted);
		closeZoom();
		clearMarks();
		card.remove();
		cur = null;
		lastKey = '';
		stat.cur = '';
		watchSheet(false);
		window.removeEventListener('resize', placeLater);
		mode = '';
		lastSig = '';
		paintButton();
		doc.dispatchEvent(new CustomEvent('kr-guide-card', { detail: { open: false } }));
	}

	function setFold(v) {
		folded = v;
		writeFold(v);
		placeCard();
		if (!v && cur) show(cur, false);  // 편 시트가 표시를 덮으면 표시가 보이는 만큼만 옮긴다
	}

	// 좁은 화면의 호출 관계 띠(#kr-callh.kr-ch-sheet) — 시트는 그 위에 놓는다. 패널이 들고 나거나 크기가 바뀌면 다시 놓는다.
	function callhSheet() {
		var p = doc.getElementById('kr-callh');
		return p && p.isConnected && p.classList.contains('kr-ch-sheet') ? p : null;
	}
	function watchSheet(v) {
		if (!v) {
			if (uiMo) uiMo.disconnect();
			if (sheetRo) sheetRo.disconnect();
			uiMo = sheetRo = sheetEl = null;
			return;
		}
		function hook() {
			var p = doc.getElementById('kr-callh'), changed = p !== sheetEl;
			if (changed && sheetRo) { sheetRo.disconnect(); if (p) sheetRo.observe(p); }
			sheetEl = p;
			placeLater();
			// 패널이 들고 나면 시트 자리가 바뀐다 — 놓은 뒤 표시가 시트에 덮였으면 보이는 만큼만 옮긴다.
			if (changed && cur) requestAnimationFrame(function () { if (cur) show(cur, false); });
		}
		if (window.ResizeObserver && !sheetRo) sheetRo = new ResizeObserver(placeLater);
		if (!uiMo) {
			uiMo = new MutationObserver(hook);
			uiMo.observe(ui(), { childList: true });
		}
		hook();
	}

	var placeFrame = 0;
	function placeLater() {
		if (!placeFrame) placeFrame = requestAnimationFrame(function () { placeFrame = 0; placeCard(); placeList(); placeMarks(); });
	}

	// 본문 칼럼 오른쪽 끝(뷰포트 좌표)
	function colRight() {
		var bs = getComputedStyle(body), br = body.getBoundingClientRect();
		return br.right - px(bs.paddingRight) - px(bs.borderRightWidth);
	}

	function placeCard() {
		if (!card || !card.isConnected) return;
		var s = scale(), vv = window.visualViewport, st = card.style, sh = callhSheet();
		var vw = de.clientWidth, vh = window.innerHeight, left = Math.round(colRight() + GAP);
		var side = s === 1 && vw - EDGE - left >= SIDE_MIN;
		var was = mode;
		mode = side ? 'side' : 'sheet';
		stat.mode = mode;
		card.classList.toggle('kr-gd-side', side);
		card.classList.toggle('kr-gd-sheet', !side);
		card.classList.toggle('kr-gd-folded', !side && folded);
		foldBtn.hidden = side;
		foldBtn.textContent = folded ? '▴' : '▾';
		foldBtn.title = folded ? '펴기' : '접기';
		foldBtn.setAttribute('aria-label', foldBtn.title);
		foldBtn.setAttribute('aria-expanded', folded ? 'false' : 'true');
		if (side && was !== 'side') doc.dispatchEvent(new CustomEvent('kr-margin-on', { detail: { by: MARGIN } }));
		if (s !== 1 && vv && window.KR_VIEW) {
			// 화면을 줄여 보는 동안 — CSS 값을 화면 px로 적고 KR_VIEW.sync가 배율을 되돌린다(오른쪽 위 기준).
			var svw = vv.width * s, svh = vv.height * s, w = Math.min(SHEET_W, svw - 2 * EDGE), low = svh - EDGE;
			if (sh) low = Math.min(low, (sh.getBoundingClientRect().top - vv.offsetTop) * s - SHEET_GAP);
			st.left = 'auto';
			st.bottom = 'auto';
			st.width = w + 'px';
			st.right = EDGE + 'px';
			st.maxHeight = Math.round(svh * SHEET_H) + 'px';
			st.top = Math.round(Math.max(EDGE, low - card.offsetHeight)) + 'px';
			window.KR_VIEW.sync(card);
		} else {
			if (window.KR_VIEW) window.KR_VIEW.sync(card);  // 배율이 1로 돌아왔으면 변환을 걷는다
			st.top = 'auto';
			if (side) {
				st.right = 'auto';
				st.left = left + 'px';
				st.width = (vw - EDGE - left) + 'px';
				st.bottom = EDGE + 'px';
				st.maxHeight = Math.round(Math.max(160, Math.min(vh * SIDE_H, vh - topLine() - EDGE))) + 'px';
			} else {
				var bottom = EDGE;
				if (sh) bottom = Math.max(bottom, vh - sh.getBoundingClientRect().top + SHEET_GAP);
				st.left = 'auto';
				st.right = EDGE + 'px';
				st.width = Math.min(SHEET_W, vw - 2 * EDGE) + 'px';
				st.bottom = Math.round(bottom) + 'px';
				st.maxHeight = Math.round(Math.max(120, Math.min(vh * SHEET_H, vh - bottom - topLine()))) + 'px';
			}
		}
		markWide();
		var sig = mode + ':' + Math.round(card.getBoundingClientRect().top) + ':' + card.offsetHeight;
		if (sig !== lastSig) {
			lastSig = sig;
			doc.dispatchEvent(new CustomEvent('kr-guide-card', { detail: { open: true, mode: mode } }));
		}
	}

	// 버튼 줄·찾기 막대의 아래 끝(뷰포트 좌표) + 틈
	function topLine() {
		var t = EDGE, r, ids = ['kr-bar', 'kr-find'];
		for (var i = 0; i < ids.length; i++) {
			var b = doc.getElementById(ids[i]);
			if (b && b.isConnected && (r = b.getBoundingClientRect()).height) t = Math.max(t, r.bottom + 8);
		}
		return t;
	}

	// 시트가 화면 아래에서 차지하는 높이(화면 px, 시트 위의 틈 포함) — 코멘트의 떠 있는 상자가 이만큼 비운다. 여백 자리면 0.
	function reserveNow() {
		if (!card || !card.isConnected || mode !== 'sheet') return 0;
		var s = scale(), vv = window.visualViewport;
		if (s !== 1 && vv) return Math.max(0, Math.round(vv.height * s - px(card.style.top) + SHEET_GAP));
		return Math.max(0, Math.round(window.innerHeight - card.getBoundingClientRect().top + SHEET_GAP));
	}
	G.reserve = reserveNow;
	// 여백 자리 카드의 위 끝(뷰포트 좌표) — 호출 관계 패널이 이 위에서 멈춘다. 여백 자리가 아니면 null.
	G.sideTop = function () { return card && card.isConnected && mode === 'side' ? card.getBoundingClientRect().top : null; };

	function copyLink() {
		if (!cur) return;
		var url = location.href.split('#')[0] + hashOf(cur);
		function done(ok) {
			linkBtn.classList.add(ok ? 'kr-gd-done' : 'kr-gd-fail');
			linkBtn.title = ok ? '복사함 — ' + url : '복사하지 못함 — ' + url;
			setTimeout(function () {
				linkBtn.classList.remove('kr-gd-done', 'kr-gd-fail');
				linkBtn.title = '이 카드의 링크 복사';
			}, 1500);
		}
		function fallback() {
			var ta = el('textarea', 'kr-gd-copy');
			ta.value = url;
			ui().appendChild(ta);
			ta.select();
			var ok = false;
			try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
			ta.remove();
			done(ok);
		}
		if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { done(true); }, fallback);
		else fallback();
	}

	// ------------------------------------------------------------ 그림·표 크게 보기(데스크톱)

	function onTextClick(e) {
		if (scale() !== 1) return;
		var t = e.target;
		if (t && t.tagName === 'IMG') { e.stopPropagation(); openImgZoom(t); return; }
		var w = t && t.closest && t.closest('.kr-cm-table');
		if (!w || !w.classList.contains('kr-gd-wide') || e.krDef || e.detail > 1) return;
		if (t.closest('a, button')) return;
		var sel = window.getSelection && window.getSelection();
		if (sel && !sel.isCollapsed && w.contains(sel.anchorNode)) return;
		e.stopPropagation();
		openTableZoom(w);
	}

	function openImgZoom(img) {
		closeZoom();
		zoom = el('div', '');
		zoom.id = 'kr-gd-zoom';
		var big = el('img', '');
		big.src = img.src;
		big.alt = img.alt;
		var w = img.naturalWidth || img.width || 300;
		big.style.width = Math.min(w * 2.2, window.innerWidth * 0.9, (window.innerHeight * 0.88) * (w / (img.naturalHeight || img.height || w))) + 'px';
		zoom.appendChild(big);
		zoom.addEventListener('click', closeZoom);
		ui().appendChild(zoom);
	}

	function openTableZoom(w) {
		var t = w.querySelector('table');
		if (!t) return;
		closeZoom();
		zoom = el('div', 'kr-gd-zoom-tables');
		zoom.id = 'kr-gd-zoom';
		var box = el('div', 'kr-gd-zoom-box');
		box.appendChild(t.cloneNode(true));
		zoom.appendChild(box);
		zoom.addEventListener('click', function (e) { if (!box.contains(e.target)) closeZoom(); });
		ui().appendChild(zoom);
		paint(box, zoomPainted);
	}

	function closeZoom() {
		unpaint(zoomPainted);
		if (zoom) { zoom.remove(); zoom = null; }
	}

	// 상자 폭보다 넓은 표에 표지를 단다(누르면 크게 보기) — 카드 폭이 정해진 뒤에 부른다.
	function markWide() {
		if (!cText) return;
		var ts = cText.querySelectorAll('.kr-cm-table');
		for (var i = 0; i < ts.length; i++) ts[i].classList.toggle('kr-gd-wide', ts[i].scrollWidth > ts[i].clientWidth + 1);
	}

	// ------------------------------------------------------------ 목록

	function topicButton(st, withRound) {
		var b = el('button', 'kr-gd-tbtn');
		b.type = 'button';
		b.innerHTML = (withRound ? '<span class="kr-gd-no">' + esc(st.g.title + ' ' + (st.ri + 1) + '회차') + '</span> ' : '') +
			esc(st.t.title) + ' <span class="kr-gd-count">' + st.t.cards.length + '장</span>';
		if (cur && cur.gi === st.gi && cur.ri === st.ri && cur.ti === st.ti) b.setAttribute('aria-current', 'step');
		b.addEventListener('click', function () { go(st); });
		return b;
	}

	// pick이 있으면 그 카드들(주제마다 하나 — 절 표지를 눌렀을 때)만, 없으면 이어서 보기 + 길잡이 → 회차 → 주제 전부.
	function openList(pick, title) {
		closeList();
		list = el('div', '');
		list.id = 'kr-gd-list';
		list.setAttribute('role', 'dialog');
		list.setAttribute('aria-label', '길잡이 목록');
		var head = el('div', 'kr-gd-lhead');
		head.appendChild(el('span', 'kr-gd-ltitle', esc(title || '길잡이')));
		head.appendChild(button('kr-gd-btn kr-gd-close', '×', '닫기 (Esc)', closeList));
		list.appendChild(head);
		var box = el('div', 'kr-gd-lbody');
		if (pick) {
			for (var p = 0; p < pick.length; p++) box.appendChild(topicButton(pick[p], true));
		} else {
			var last = stored();
			if (last) {
				var rb = el('button', 'kr-gd-resume');
				rb.type = 'button';
				rb.innerHTML = '<span class="kr-gd-rlabel">이어서 보기</span> <span class="kr-gd-rwhere">' + esc(cardName(last)) +
					'</span><span class="kr-gd-rtarget">' + esc(targetLabel(last.d)) + '</span>';
				rb.addEventListener('click', function () { go(last); });
				box.appendChild(rb);
			}
			G.guides.forEach(function (g, gi) {
				var gw = el('div', 'kr-gd-guide');
				gw.appendChild(el('div', 'kr-gd-gtitle', esc(g.title)));
				g.rounds.forEach(function (r, ri) {
					var first = firstOfTopic(gi, ri, 0), n = 0;
					r.topics.forEach(function (t) { n += t.cards.length; });
					var rbtn = el('button', 'kr-gd-rbtn');
					rbtn.type = 'button';
					rbtn.innerHTML = '<span class="kr-gd-no">' + (ri + 1) + '회차</span> ' + esc(r.title) +
						' <span class="kr-gd-count">' + r.topics.length + '주제 · ' + n + '장</span>';
					rbtn.addEventListener('click', function () { go(first); });
					gw.appendChild(rbtn);
					var tl = el('div', 'kr-gd-topics');
					r.topics.forEach(function (t, ti) { tl.appendChild(topicButton(firstOfTopic(gi, ri, ti), false)); });
					gw.appendChild(tl);
				});
				box.appendChild(gw);
			});
		}
		list.appendChild(box);
		ui().appendChild(list);
		placeList();
		var c = list.querySelector('[aria-current]');
		if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' });
		paintButton();
	}

	function closeList() {
		if (!list) return;
		list.remove();
		list = null;
		paintButton();
	}

	function toggleList() { if (list) closeList(); else openList(null); }

	// 버튼 줄(찾기 막대가 열려 있으면 그 아래) 아래 오른쪽 — 휴대폰은 화면 px로 적고 KR_VIEW.sync가 배율을 되돌린다.
	function placeList() {
		if (!list) return;
		var s = scale(), vv = window.visualViewport, V = window.KR_VIEW, st = list.style, top = EDGE, ids = ['kr-bar', 'kr-find'];
		var follow = s !== 1 && vv && V;
		for (var i = 0; i < ids.length; i++) {
			var b = doc.getElementById(ids[i]);
			if (!b || !b.getBoundingClientRect().height) continue;
			top = Math.max(top, (V ? V.bottom(b) : b.getBoundingClientRect().bottom) + 6);
		}
		var vw = follow ? vv.width * s : de.clientWidth, vh = follow ? vv.height * s : window.innerHeight;
		st.right = '14px';
		st.top = Math.round(top) + 'px';
		st.width = Math.round(Math.min(LIST_W, vw - 28)) + 'px';
		st.maxHeight = Math.round(Math.max(140, vh - top - EDGE - reserveNow())) + 'px';
		if (V) V.sync(list);
	}

	// ------------------------------------------------------------ 버튼

	function paintButton() {
		if (!btn) return;
		btn.setAttribute('aria-pressed', cur ? 'true' : 'false');
		btn.setAttribute('aria-expanded', list ? 'true' : 'false');
	}

	function toolbar() {
		var b = doc.getElementById('kr-bar');
		if (!b) {
			b = doc.createElement('div');
			b.id = 'kr-bar';
			body.appendChild(b);
		}
		return b;
	}

	// ------------------------------------------------------------ 절 표지

	// 절마다 그 절을 대상으로 하는 주제의 첫 카드(주제마다 하나) — 카드 대상(표시가 아님)의 절로 모은다.
	function buildSecMarks() {
		var bySec = {}, order = [], found = 0, A = window.KR_ADDR, i;
		for (i = 0; i < flat.length; i++) {
			var st = flat[i], hid = st.d.hid, tk = st.gi + '.' + st.ri + '.' + st.ti;
			if (!bySec[hid]) { bySec[hid] = { keys: {}, picks: [] }; order.push(hid); }
			if (!bySec[hid].keys[tk]) { bySec[hid].keys[tk] = true; bySec[hid].picks.push(st); }
			if (A && A.find(st.d, {})) found++;
		}
		stat.found = found;
		ensureLayers();
		order.forEach(function (hid) {
			var h = doc.getElementById(hid);
			if (!h) return;
			var picks = bySec[hid].picks, m = el('button', 'kr-gd-mark', ICON);
			m.type = 'button';
			m.title = '길잡이 — ' + picks.map(function (st) { return st.g.title + ' ' + (st.ri + 1) + '회차 · ' + st.t.title; }).join(', ') +
				(picks.length > 1 ? ' (눌러서 고름)' : ' (누르면 이 주제부터)');
			m.setAttribute('aria-label', m.title);
			m.addEventListener('click', function (e) {
				e.stopPropagation();
				if (picks.length === 1) go(picks[0]);
				else openList(picks, '§' + picks[0].d.sec + ' — 이 절을 다루는 주제');
			});
			layer.appendChild(m);
			marks.push({ h: h, el: m });
		});
		stat.marks = marks.length;
	}

	function placeSecMarks() {
		markFrame = 0;
		if (!layer) return;
		var lr = layer.getBoundingClientRect(), s = scale(), size = Math.round(Math.max(MARK, MARK / s));
		for (var i = 0; i < marks.length; i++) {
			// 제목 글 끝 — 따라가기 단추(.kr-hstep — 제목 글 바로 뒤)가 있으면 그 뒤에 둔다(둘이 겹치지 않게)
			var m = marks[i], c = m.h.querySelector('.kr-hstep') || m.h.querySelector('.content') || m.h, rs = c.getClientRects(), st = m.el.style;
			if (!rs.length) { st.display = 'none'; continue; }
			var r = rs[rs.length - 1];
			st.display = '';
			st.width = st.height = size + 'px';
			st.left = Math.round(r.right - lr.left + Math.max(6, size * 0.45)) + 'px';
			st.top = Math.round(r.top - lr.top + (r.height - size) / 2) + 'px';
		}
		placeMarks();
		markWide();
	}

	function scheduleMarks() {
		if (!markFrame) markFrame = requestAnimationFrame(placeSecMarks);
	}

	// ------------------------------------------------------------ 주소

	function fromHash() {
		var m = HASH_RE.exec(location.hash);
		if (!m) return null;
		var id;
		try { id = decodeURIComponent(m[1]); } catch (e) { return null; }
		return lookup(id, +m[2], m[3] ? +m[3] : 1);
	}

	function startFromHash() {
		var st = fromHash();
		if (!st) return;
		hashMode = true;
		userMoved = false;
		lastKey = '';
		go(st);
	}

	// 수식 조판·그림 로드로 배치가 늦게 바뀌면, 사람이 움직이기 전까지는 대상 자리를 다시 맞춘다.
	function realign() {
		if (cur && !userMoved) show(cur, true);
		else if (cur) applyMarks(cur);
	}

	// ------------------------------------------------------------ 시작

	function isEditable(t) {
		return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
	}

	function init() {
		btn = doc.createElement('button');
		btn.type = 'button';
		btn.id = 'kr-gd-toggle';
		btn.textContent = '길잡이';
		btn.title = '길잡이 — 스펙을 이해 순서로 따라 읽는 경로를 고릅니다';
		btn.setAttribute('aria-haspopup', 'dialog');
		btn.addEventListener('click', function (e) { e.stopPropagation(); toggleList(); });
		toolbar().appendChild(btn);
		paintButton();

		buildSecMarks();
		placeSecMarks();
		if (window.ResizeObserver) { bodyRo = new ResizeObserver(scheduleMarks); bodyRo.observe(body); }
		window.addEventListener('resize', scheduleMarks);
		window.addEventListener('load', scheduleMarks);
		doc.addEventListener('kr-head-tools', scheduleMarks);  // 제목 옆 따라가기 단추가 달림(bilingual.js) — 표지를 단추 뒤로
		doc.addEventListener('kr-lang', function () {
			scheduleMarks();
			if (cur) setTimeout(function () { unpaint(painted); paint(cText, painted); applyMarks(cur); }, 0);
		});
		doc.addEventListener('kr-view', function () { scheduleMarks(); placeLater(); });
		doc.addEventListener('kr-find-open', function () { closeList(); placeLater(); });
		doc.addEventListener('kr-find-close', placeLater);
		// 오른쪽 여백 규약 — 영문 병기가 켜지면 여백 자리의 카드를 닫는다(시트 자리는 여백을 쓰지 않으므로 그대로).
		doc.addEventListener('kr-margin-on', function (e) { if (cur && mode === 'side' && e.detail && e.detail.by === 'bi') closeCard(); });
		doc.addEventListener('click', function (e) {
			if (e.target && e.target.closest && e.target.closest('.section-toggle')) scheduleMarks();
		});
		doc.addEventListener('pointerdown', function (e) {
			if (!list) return;
			var t = e.target;
			if (t && t.closest && t.closest('#kr-gd-list, #kr-gd-toggle, .kr-gd-mark, .kr-gd-listbtn')) return;
			closeList();
		}, true);
		// 창 캡처 단계 — 다른 장치의 Esc 듣개(문서 단계)보다 먼저 불리므로 그것들이 열려 있는지를 그대로 본다.
		window.addEventListener('keydown', function (e) {
			if (e.key === 'Escape' && zoom) { closeZoom(); e.stopImmediatePropagation(); return; }
			if (e.key === 'Escape' && list) {
				if (doc.getElementById('kr-def-layer') || doc.getElementById('kr-find') ||
					doc.getElementById('kr-cm-pop') || doc.getElementById('kr-cm-zoom')) return;
				closeList();
				return;
			}
			if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && cur && !zoom &&
				!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !isEditable(e.target)) {
				e.preventDefault();
				step(e.key === 'ArrowLeft' ? -1 : 1);
			}
		}, true);
		['wheel', 'touchmove'].forEach(function (k) { window.addEventListener(k, function () { userMoved = true; }, { passive: true, capture: true }); });
		window.addEventListener('keydown', function (e) { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') userMoved = true; }, true);
		window.addEventListener('hashchange', function () { if (HASH_RE.test(location.hash)) startFromHash(); else hashMode = false; });

		if (HASH_RE.test(location.hash)) {
			var started = function () {
				startFromHash();
				var mj = window.MathJax;
				if (mj && mj.startup && mj.startup.promise) mj.startup.promise.then(function () { setTimeout(realign, 0); });
			};
			if (doc.readyState === 'complete') setTimeout(started, 0); else window.addEventListener('load', started);
		}
	}

	init();
})();
