/* 길잡이 — 스펙을 절 순서가 아니라 이해 순서로 따라 읽는 경로(길잡이 → 회차 → 단계)를 따라 이동한다(코덱 공용).
 *
 * 입력은 window.KR_GUIDE = { page, guides: [{ id, title, rounds: [{ title, steps: [{ sec, hid, title, k, n, u, html }] }] }] }이다.
 *   spec_kr.py build가 코덱 폴더의 길잡이 원천(guides/*.md)으로 산출 파일 옆 `{산출 이름}.gd.js`를 쓴다. 데이터가 없으면 아무것도
 *   하지 않는다(버튼도 없음). 단계의 대상(k·n·u)은 코멘트와 같은 주소 규칙(window.KR_ADDR — bilingual.js)으로 찾는다. 설명 본문은
 *   절 코멘트가 갖고, 길잡이는 단계의 차례와 이어 주는 글(html)만 갖는다.
 * 버튼·목록 — 버튼 줄(#kr-bar) 끝의 "길잡이" 버튼이 목록(#kr-gd-list — 길잡이 → 회차 → 단계)을 열고 닫는다. 기억된 마지막
 *   단계가 있으면 맨 위에 "이어서 보기"를 둔다. 회차를 누르면 그 회차 첫 단계, 단계를 누르면 그 단계로 간다. 목록은 버튼 줄(찾기
 *   막대가 열려 있으면 그 아래) 아래 오른쪽에 화면 고정으로 뜨고, 목록 밖을 누르거나 Esc·× 단추로 닫는다. 찾기 막대가 열리면
 *   닫는다(같은 자리를 쓰므로). 길잡이가 진행 중이면 버튼을 칠한다.
 * 띠 — 길잡이가 진행 중이면 화면 아래 가운데에 고정된 띠(#kr-gd-bar)를 둔다. 머리줄은 "길잡이 제목 · N회차 회차 제목 · k/n"과
 *   단추(이전·다음 — 회차 경계를 넘어 길잡이 끝까지 이어짐, 목록, 링크 복사, 닫기), 그 아래가 대상 줄(누르면 대상으로 다시 감)과
 *   이어 주는 글이다. 데스크톱은 본문 칼럼 폭 안 가운데에 두어 오른쪽 여백의 장치(영문 병기·호출 관계 패널·코멘트 상자)와
 *   겹치지 않고, 호출 관계가 좁은 화면의 아래 띠(.kr-ch-sheet)로 떠 있으면 그 위에 놓는다. 휴대폰처럼 화면을 줄여 보는 동안은
 *   보이는 화면 아래에 일정한 글자 크기로 둔다(window.KR_VIEW.sync — CSS 값을 화면 px로 적음). 띠가 화면 아래에서 차지하는
 *   높이를 window.KR_GUIDE.reserve()(화면 px)로 알리고 띠가 나타나거나 사라지거나 높이가 바뀌면 kr-guide-bar 이벤트를 보내,
 *   코멘트의 떠 있는 상자가 띠를 가리지 않게 한다. 띠는 Esc로 닫지 않는다(× 단추).
 * 단계 이동 — 대상이 좁은 화면에서 접힌 장(div.section-content)·닫힌 details 안이면 펴고(식별자 찾기의 이동과 같은 처리 —
 *   편 뒤 식별자 색의 블록 좌표를 다시 잼), 대상의 위 끝을 버튼 줄 아래(화면 높이의 TOP_AT 자리보다 위로는 올리지 않음)에 맞춰
 *   스크롤한 뒤 대상을 잠깐 테두리로 짚는다(층 #kr-gd-layer 안의 상자라 본문 배치가 그대로). 데스크톱 — 코멘트가 여백 상자를
 *   둘 폭(window.KR_CM.ctl.side())이면 그 절에 코멘트가 있고 코멘트가 꺼져 있을 때 켠다(ctl.show() — 버튼을 누른 것과 같아
 *   오른쪽 여백 규약의 kr-margin-on으로 영문 병기가 물러남). 떠 있는 상자를 쓰는 좁은 화면·휴대폰에서는 상자를 열지 않는다.
 * 절 표지 — 단계가 든 절의 제목 글 끝 옆에 작고 옅은 표지(.kr-gd-mark)를 길잡이가 진행 중이 아니어도 늘 둔다(층 #kr-gd-layer
 *   안 문서 좌표라 본문 배치가 그대로). 가리키면 "길잡이 제목 N회차 · k/n"을 보이고, 누르면 그 단계에서 길잡이를 시작한다. 한
 *   절이 여러 단계에 들면 목록을 그 단계들로 좁혀 열어 고르게 한다. 창 크기·본문 크기(그림·수식 로드, 장 접기, 한/영 전환)·
 *   화면 배율이 바뀌면 다시 놓는다(rAF로 묶음 — 표지가 든 절 제목만 잼).
 * 주소 — 페이지를 `#guide={id}-{회차}`(회차 첫 단계)·`#guide={id}-{회차}.{단계}`로 열거나 주소가 그렇게 바뀌면 그 단계에서
 *   시작한다. 그 꼴의 주소인 동안은 단계를 옮길 때 주소를 지금 단계로 바꾼다(history.replaceState — 기록을 늘리지 않음). 절
 *   앵커(#id) 같은 그 밖의 주소는 건드리지 않는다. 띠의 링크 단추가 지금 단계의 주소를 클립보드에 복사한다.
 * 기억 — localStorage `kr-guide`에 코덱(page)마다 마지막 단계를 둔다. 다시 열면 띠를 띄우지 않고 목록의 "이어서 보기"로만 준다.
 * 다른 장치와의 관계 — 띠·목록·표지의 글은 식별자 찾기·호출 관계 그래프·한/영 전환의 위치 기준·넓은 요소 가두기가 건너뛴다
 *   (각 장치의 건너뛰기 목록). 띠의 이어 주는 글은 코멘트 상자 글처럼 식별자 색을 칠하고(window.KR_IDENT) 정의 팝업이 뜬다.
 *   Esc는 정의 팝업·찾기 막대·코멘트의 떠 있는 상자·그림 크게 보기가 먼저 받고, 모두 닫혀 있을 때 길잡이 목록을 닫는다(호출
 *   관계의 띠 접기보다 먼저 — 호출 관계가 목록이 열린 동안 Esc를 맡지 않음). 한/영 어느 상태에서도 동작하고(길잡이 글은 한글
 *   그대로) 인쇄 때는 숨긴다. 층·띠·목록은 window.KR_UI() 그릇에 넣고 뺀다.
 * 확인용으로 window.KR_GUIDE.stat에 단계 수·찾은 대상 수·표지 수·지금 단계(id-회차.단계)를 둔다.
 */
(function () {
	'use strict';
	var G = window.KR_GUIDE;
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!G || !G.guides || !G.guides.length || !body) return;
	function ui() { return window.KR_UI ? window.KR_UI() : body; }

	var STORE_KEY = 'kr-guide';
	var HASH_RE = /^#guide=(.+)-(\d+)(?:\.(\d+))?$/;
	var EDGE = 12;        // 화면 가장자리 여백
	var GAP = 8;          // 띠와 아래 장치(호출 관계 띠) 사이
	var BAR_W = 620;      // 띠 최대 폭
	var BAR_MIN = 300;    // 본문 칼럼이 이보다 좁으면 띠를 화면 가운데에 둠
	var LIST_W = 380;     // 목록 최대 폭
	var MARK = 15;        // 절 표지 크기(화면 px)
	var FLASH_MS = 1800;  // 대상을 짚는 시간
	var TOP_AT = 0.12;    // 대상 위 끝을 놓는 자리의 하한 — 화면 높이 × 이 값
	var LABEL = { sec: '절', p: '문단', pre: '코드 블록', li: '목록 항목', ul: '목록', ol: '목록', table: '표', syntax: '신택스 표', u: '문단' };
	var ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 1.5h1.6v13H7z' +
		'M8.6 3h4.4l1.8 1.8-1.8 1.8H8.6zM7 8H3L1.2 9.8 3 11.6h4z" fill="currentColor"/></svg>';
	var LINK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.6 9.4a2.6 2.6 0 0 0 3.7 0l2.6-2.6a2.6 2.6 0 0 0-3.7-3.7l-.9.9' +
		'M9.4 6.6a2.6 2.6 0 0 0-3.7 0L3.1 9.2a2.6 2.6 0 0 0 3.7 3.7l.9-.9" fill="none" stroke="currentColor" stroke-width="1.6" ' +
		'stroke-linecap="round"/></svg>';

	// 단계를 한 줄로 편다 — 길잡이 안에서 이전·다음은 회차 경계를 넘어 이어진다.
	var flat = [];
	G.guides.forEach(function (g, gi) {
		g.rounds.forEach(function (r, ri) {
			r.steps.forEach(function (d, si) {
				flat.push({ gi: gi, ri: ri, si: si, g: g, r: r, d: d, k: si + 1, n: r.steps.length, idx: flat.length });
			});
		});
	});
	var stat = G.stat = { steps: flat.length, found: 0, marks: 0, cur: '' };

	var cur = null;                 // 진행 중인 단계(없으면 null)
	var btn = null, bar = null, barText = null, barWhere = null, barTarget = null, prevBtn = null, nextBtn = null, linkBtn = null;
	var list = null, layer = null, flashBox = null, flashTimer = 0, markFrame = 0, marks = [];
	var painted = [], hashMode = false, userMoved = false, barH = -1;
	var uiMo = null, sheetRo = null, sheetEl = null;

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
	function stepName(st) { return st.g.title + ' ' + (st.ri + 1) + '회차 · ' + st.k + '/' + st.n; }
	function hashOf(st) { return '#guide=' + encodeURIComponent(st.g.id) + '-' + (st.ri + 1) + '.' + st.k; }
	function targetLabel(d) { return '§' + d.sec + ' ' + d.title + (d.k === 'sec' ? '' : ' · ' + LABEL[d.k]); }

	function lookup(id, r, s) {
		for (var i = 0; i < flat.length; i++) {
			var st = flat[i];
			if (st.g.id === id && st.ri + 1 === r && st.k === s) return st;
		}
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
		o[G.page || 'page'] = { id: st.g.id, r: st.ri + 1, s: st.k };
		try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) { /* 저장 불가 — 무시 */ }
	}
	function stored() {
		var v = readStore()[G.page || 'page'];
		return v && typeof v === 'object' ? lookup(v.id, +v.r, +v.s) : null;
	}

	// ------------------------------------------------------------ 식별자 색(띠의 이어 주는 글)

	function paint(root) {
		var KI = window.KR_IDENT;
		if (!KI || !KI.paint || !root) return;
		var w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), t;
		while ((t = w.nextNode())) KI.paint(t, painted);
	}
	function unpaint() {
		var KI = window.KR_IDENT;
		if (KI && KI.unpaint) KI.unpaint(painted);
	}

	// ------------------------------------------------------------ 단계 이동

	// 접힌 곳(좁은 화면에서 접힌 장, 닫힌 details)을 편다 — 식별자 찾기의 이동과 같은 처리.
	function reveal(t) {
		var e = t.el || (t.open && t.open.parentNode);
		if (!e || e.nodeType !== 1) return;
		var opened = false;
		for (var d = e.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) { d.open = true; opened = true; }
		var sc = e.closest('.section-content.collapsed');
		if (sc) {
			var tb = doc.querySelector('button.section-toggle[data-section="' + sc.id + '"]');
			if (tb) tb.click(); else sc.classList.remove('collapsed');
			opened = true;
		}
		if (opened && window.KR_IDENT && window.KR_IDENT.measure) window.KR_IDENT.measure();
	}

	// 대상 위 끝을 놓을 자리(레이아웃 뷰포트 기준 CSS px) — 버튼 줄·찾기 막대 아래, 화면 높이 × TOP_AT보다 위로는 올리지 않음.
	function topLine() {
		var s = scale(), vv = window.visualViewport, V = window.KR_VIEW, low = 0;
		var ids = ['kr-bar', 'kr-find'];
		for (var i = 0; i < ids.length; i++) {
			var b = doc.getElementById(ids[i]);
			if (!b || !b.getBoundingClientRect().height) continue;
			low = Math.max(low, s !== 1 && V ? V.bottom(b) / s : b.getBoundingClientRect().bottom);
		}
		var vh = s !== 1 && vv ? vv.height : window.innerHeight;
		return (s !== 1 && vv ? vv.offsetTop : 0) + Math.max(low + 12 / s, vh * TOP_AT);
	}

	function ensureLayer() {
		if (layer && layer.isConnected) return layer;
		layer = el('div', '');
		layer.id = 'kr-gd-layer';
		ui().appendChild(layer);
		return layer;
	}

	function unflash() {
		clearTimeout(flashTimer);
		flashTimer = 0;
		if (flashBox) { flashBox.remove(); flashBox = null; }
	}

	// 대상을 잠깐 테두리로 짚는다 — 층 안의 상자라 본문 배치·스타일을 바꾸지 않는다.
	function flash(t) {
		unflash();
		var r = window.KR_ADDR.rect(t);
		if (!r.width && !r.height) return;
		var lr = ensureLayer().getBoundingClientRect();
		flashBox = el('div', 'kr-gd-flash');
		var st = flashBox.style;
		st.left = (r.left - lr.left - 4) + 'px';
		st.top = (r.top - lr.top - 3) + 'px';
		st.width = (r.width + 8) + 'px';
		st.height = (r.height + 6) + 'px';
		layer.appendChild(flashBox);
		flashTimer = setTimeout(unflash, FLASH_MS);
	}

	function hasComment(sec) {
		var C = window.KR_CM;
		if (!C || !C.items) return false;
		for (var i = 0; i < C.items.length; i++) if (C.items[i].sec === sec) return true;
		return false;
	}

	// 대상으로 스크롤하고 짚는다 — 대상을 찾지 못하면 false.
	function show(st, quiet) {
		var A = window.KR_ADDR, t = A ? A.find(st.d, {}) : null;
		if (!t) return false;
		reveal(t);
		var r = A.rect(t);
		if (!r.width && !r.height) return false;
		window.scrollTo({ left: window.pageXOffset, top: window.pageYOffset + r.top - topLine(), behavior: 'instant' });
		if (!quiet) flash(t);
		return true;
	}

	function go(st) {
		if (!st) return;
		cur = st;
		stat.cur = st.g.id + '-' + (st.ri + 1) + '.' + st.k;
		save(st);
		closeList();
		openBar();
		renderBar();
		var C = window.KR_CM && window.KR_CM.ctl;
		if (C && !C.on() && C.side() && hasComment(st.d.sec)) C.show();
		var ok = show(st);
		barTarget.classList.toggle('kr-gd-lost', !ok);
		barTarget.title = ok ? '대상으로 다시 가기' : '대상을 찾지 못함(접힌 곳이거나 원본 판이 바뀜)';
		if (hashMode && history.replaceState) {
			try { history.replaceState(null, '', hashOf(st)); } catch (e) { /* 주소 갱신 불가 — 무시 */ }
		}
		paintButton();
	}

	function step(dir) {
		if (!cur) return;
		var nx = flat[cur.idx + dir];
		if (nx && nx.gi === cur.gi) go(nx);
	}

	// ------------------------------------------------------------ 띠

	function openBar() {
		if (!bar) {
			bar = el('div', '');
			bar.id = 'kr-gd-bar';
			bar.setAttribute('role', 'region');
			bar.setAttribute('aria-label', '길잡이');
			var head = el('div', 'kr-gd-head');
			barWhere = el('div', 'kr-gd-where');
			var btns = el('div', 'kr-gd-btns');
			prevBtn = button('kr-gd-btn kr-gd-prev', '‹ 이전', '이전 단계', function () { step(-1); });
			nextBtn = button('kr-gd-btn kr-gd-next', '다음 ›', '다음 단계', function () { step(1); });
			btns.appendChild(prevBtn);
			btns.appendChild(nextBtn);
			btns.appendChild(button('kr-gd-btn kr-gd-listbtn', '목록', '길잡이 목록', function (e) { e.stopPropagation(); toggleList(); }));
			linkBtn = button('kr-gd-btn kr-gd-link', LINK, '이 단계의 링크 복사', copyLink);
			btns.appendChild(linkBtn);
			btns.appendChild(button('kr-gd-btn kr-gd-close', '×', '길잡이 닫기', closeBar));
			head.appendChild(barWhere);
			head.appendChild(btns);
			barTarget = button('kr-gd-target', '', '대상으로 다시 가기', function () { if (cur) show(cur); });
			barText = el('div', 'kr-gd-text');
			bar.appendChild(head);
			bar.appendChild(barTarget);
			bar.appendChild(barText);
		}
		if (!bar.isConnected) {
			ui().appendChild(bar);
			watchSheet(true);
			window.addEventListener('resize', placeLater);
		}
	}

	function renderBar() {
		var st = cur;
		unpaint();
		barWhere.innerHTML = '<span class="kr-gd-gt">' + esc(st.g.title) + '</span> · <span class="kr-gd-rt">' + (st.ri + 1) +
			'회차 ' + esc(st.r.title) + '</span> · <span class="kr-gd-k">' + st.k + '/' + st.n + '</span>';
		barTarget.innerHTML = '<span class="kr-gd-arrow">→</span> ' + esc(targetLabel(st.d));
		barText.innerHTML = st.d.html || '';
		barText.hidden = !st.d.html;
		var p = flat[st.idx - 1], n = flat[st.idx + 1];
		prevBtn.disabled = !(p && p.gi === st.gi);
		nextBtn.disabled = !(n && n.gi === st.gi);
		prevBtn.title = prevBtn.disabled ? '첫 단계' : '이전 단계 — ' + stepName(p);
		nextBtn.title = nextBtn.disabled ? '길잡이의 마지막 단계' : '다음 단계 — ' + stepName(n);
		barText.scrollTop = 0;
		paint(barText);
		placeBar();
	}

	function closeBar() {
		if (!bar || !bar.isConnected) return;
		unpaint();
		unflash();
		bar.remove();
		cur = null;
		stat.cur = '';
		watchSheet(false);
		window.removeEventListener('resize', placeLater);
		barH = -1;
		paintButton();
		doc.dispatchEvent(new CustomEvent('kr-guide-bar', { detail: { open: false } }));
	}

	// 좁은 화면의 호출 관계 띠(#kr-callh.kr-ch-sheet) — 길잡이 띠는 그 위에 놓는다. 패널이 들고 나거나 크기가 바뀌면 다시 놓는다.
	function sheet() {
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
			var p = doc.getElementById('kr-callh');
			if (p !== sheetEl && sheetRo) { sheetRo.disconnect(); if (p) sheetRo.observe(p); }
			sheetEl = p;
			placeLater();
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
		if (!placeFrame) placeFrame = requestAnimationFrame(function () { placeFrame = 0; placeBar(); placeList(); });
	}

	function placeBar() {
		if (!bar || !bar.isConnected) return;
		var s = scale(), vv = window.visualViewport, st = bar.style, sh = sheet(), h;
		if (s !== 1 && vv && window.KR_VIEW) {
			// 화면을 줄여 보는 동안 — CSS 값을 화면 px로 적고 KR_VIEW.sync가 배율을 되돌린다(오른쪽 위 기준).
			var vw = vv.width * s, vh = vv.height * s, w = Math.min(BAR_W, vw - 2 * EDGE), low = vh - EDGE;
			if (sh) low = Math.min(low, (sh.getBoundingClientRect().top - vv.offsetTop) * s - GAP);
			st.left = 'auto';
			st.bottom = 'auto';
			st.width = w + 'px';
			st.right = Math.round((vw - w) / 2) + 'px';
			st.maxHeight = Math.round(vh * 0.4) + 'px';
			h = bar.offsetHeight;
			st.top = Math.round(Math.max(EDGE, low - h)) + 'px';
			window.KR_VIEW.sync(bar);
		} else {
			var bs = getComputedStyle(body), br = body.getBoundingClientRect(), vw2 = de.clientWidth, vh2 = window.innerHeight;
			var colL = Math.max(EDGE, br.left + px(bs.paddingLeft) + px(bs.borderLeftWidth));
			var colR = Math.min(vw2 - EDGE, br.right - px(bs.paddingRight) - px(bs.borderRightWidth));
			var w2 = Math.min(BAR_W, colR - colL), left;
			if (w2 < BAR_MIN) { w2 = Math.min(BAR_W, vw2 - 2 * EDGE); left = (vw2 - w2) / 2; } else left = colL + (colR - colL - w2) / 2;
			var bottom = EDGE;
			if (sh) bottom = Math.max(bottom, vh2 - sh.getBoundingClientRect().top + GAP);
			if (window.KR_VIEW) window.KR_VIEW.sync(bar);  // 배율이 1로 돌아왔으면 변환을 걷는다
			st.top = 'auto';
			st.right = 'auto';
			st.left = Math.round(left) + 'px';
			st.width = Math.round(w2) + 'px';
			st.bottom = Math.round(bottom) + 'px';
			st.maxHeight = Math.round(Math.max(120, (vh2 - bottom) * 0.45)) + 'px';
			h = bar.offsetHeight;
		}
		var r = reserveNow();
		if (r !== barH) {
			barH = r;
			doc.dispatchEvent(new CustomEvent('kr-guide-bar', { detail: { open: true } }));
		}
	}

	// 띠가 화면 아래에서 차지하는 높이(화면 px, 띠 위의 틈 포함) — 코멘트의 떠 있는 상자가 이만큼 비운다.
	function reserveNow() {
		if (!bar || !bar.isConnected) return 0;
		var s = scale(), vv = window.visualViewport;
		if (s !== 1 && vv) return Math.max(0, Math.round(vv.height * s - px(bar.style.top) + GAP));
		return Math.max(0, Math.round(window.innerHeight - bar.getBoundingClientRect().top + GAP));
	}
	G.reserve = reserveNow;

	function copyLink() {
		if (!cur) return;
		var url = location.href.split('#')[0] + hashOf(cur);
		function done(ok) {
			linkBtn.classList.add(ok ? 'kr-gd-done' : 'kr-gd-fail');
			linkBtn.title = ok ? '복사함 — ' + url : '복사하지 못함 — ' + url;
			setTimeout(function () {
				linkBtn.classList.remove('kr-gd-done', 'kr-gd-fail');
				linkBtn.title = '이 단계의 링크 복사';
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

	// ------------------------------------------------------------ 목록

	function stepButton(st, withGuide) {
		var b = el('button', 'kr-gd-sbtn');
		b.type = 'button';
		b.innerHTML = '<span class="kr-gd-no">' + (withGuide ? esc(stepName(st)) : st.k) + '</span> ' + esc(targetLabel(st.d));
		if (cur === st) b.setAttribute('aria-current', 'step');
		b.addEventListener('click', function () { go(st); });
		return b;
	}

	// pick이 있으면 그 단계들만(절 표지를 눌렀을 때), 없으면 이어서 보기 + 길잡이 → 회차 → 단계 전부.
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
			for (var p = 0; p < pick.length; p++) box.appendChild(stepButton(pick[p], true));
		} else {
			var last = stored();
			if (last) {
				var rb = el('button', 'kr-gd-resume');
				rb.type = 'button';
				rb.innerHTML = '<span class="kr-gd-rlabel">이어서 보기</span> <span class="kr-gd-rwhere">' + esc(stepName(last)) +
					'</span><span class="kr-gd-rtarget">' + esc(targetLabel(last.d)) + '</span>';
				rb.addEventListener('click', function () { go(last); });
				box.appendChild(rb);
			}
			G.guides.forEach(function (g, gi) {
				var gw = el('div', 'kr-gd-guide');
				gw.appendChild(el('div', 'kr-gd-gtitle', esc(g.title)));
				g.rounds.forEach(function (r, ri) {
					var first = null;
					for (var i = 0; i < flat.length && !first; i++) if (flat[i].gi === gi && flat[i].ri === ri) first = flat[i];
					var rbtn = el('button', 'kr-gd-rbtn');
					rbtn.type = 'button';
					rbtn.innerHTML = '<span class="kr-gd-no">' + (ri + 1) + '회차</span> ' + esc(r.title) +
						' <span class="kr-gd-count">' + r.steps.length + '단계</span>';
					rbtn.addEventListener('click', function () { go(first); });
					gw.appendChild(rbtn);
					var ol = el('div', 'kr-gd-steps');
					for (var j = 0; j < flat.length; j++) if (flat[j].gi === gi && flat[j].ri === ri) ol.appendChild(stepButton(flat[j], false));
					gw.appendChild(ol);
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

	function buildMarks() {
		var bySec = {}, order = [];
		for (var i = 0; i < flat.length; i++) {
			var d = flat[i].d;
			if (!bySec[d.hid]) { bySec[d.hid] = []; order.push(d.hid); }
			bySec[d.hid].push(flat[i]);
		}
		var found = 0;
		for (i = 0; i < flat.length; i++) if (window.KR_ADDR && window.KR_ADDR.find(flat[i].d, {})) found++;
		stat.found = found;
		ensureLayer();
		order.forEach(function (hid) {
			var h = doc.getElementById(hid);
			if (!h) return;
			var steps = bySec[hid], m = el('button', 'kr-gd-mark', ICON);
			m.type = 'button';
			m.title = '길잡이 — ' + steps.map(stepName).join(', ') + (steps.length > 1 ? ' (눌러서 고름)' : ' (누르면 이 단계부터)');
			m.setAttribute('aria-label', m.title);
			m.addEventListener('click', function (e) {
				e.stopPropagation();
				if (steps.length === 1) go(steps[0]);
				else openList(steps, '§' + steps[0].d.sec + ' — 이 절이 든 단계');
			});
			layer.appendChild(m);
			marks.push({ h: h, el: m });
		});
		stat.marks = marks.length;
	}

	function placeMarks() {
		markFrame = 0;
		if (!layer) return;
		var lr = layer.getBoundingClientRect(), s = scale(), size = Math.round(Math.max(MARK, MARK / s));
		for (var i = 0; i < marks.length; i++) {
			var m = marks[i], c = m.h.querySelector('.content') || m.h, rs = c.getClientRects(), st = m.el.style;
			if (!rs.length) { st.display = 'none'; continue; }
			var r = rs[rs.length - 1];
			st.display = '';
			st.width = st.height = size + 'px';
			st.left = Math.round(r.right - lr.left + Math.max(6, size * 0.45)) + 'px';
			st.top = Math.round(r.top - lr.top + (r.height - size) / 2) + 'px';
		}
	}

	function scheduleMarks() {
		if (!markFrame) markFrame = requestAnimationFrame(placeMarks);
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
		go(st);
	}

	// 수식 조판·그림 로드로 배치가 늦게 바뀌면, 사람이 움직이기 전까지는 대상 자리를 다시 맞춘다(짚지 않음).
	function realign() {
		if (cur && !userMoved) show(cur, true);
	}

	// ------------------------------------------------------------ 시작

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

		buildMarks();
		placeMarks();
		if (window.ResizeObserver) new ResizeObserver(scheduleMarks).observe(body);
		window.addEventListener('resize', scheduleMarks);
		window.addEventListener('load', scheduleMarks);
		doc.addEventListener('kr-lang', function () {
			scheduleMarks();
			if (cur) setTimeout(function () { unpaint(); paint(barText); }, 0);
		});
		doc.addEventListener('kr-view', function () { scheduleMarks(); placeLater(); });
		doc.addEventListener('kr-find-open', closeList);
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
			if (e.key !== 'Escape' || !list) return;
			if (doc.getElementById('kr-def-layer') || doc.getElementById('kr-find') ||
				doc.getElementById('kr-cm-pop') || doc.getElementById('kr-cm-zoom')) return;
			closeList();
		}, true);
		['wheel', 'touchmove'].forEach(function (k) { window.addEventListener(k, function () { userMoved = true; }, { passive: true, capture: true }); });
		window.addEventListener('keydown', function () { userMoved = true; }, true);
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
