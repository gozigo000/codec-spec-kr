/* 한/영 전환 — 번역된 단위의 내용을 한글 번역문과 영어 원문 사이에서 바꾼다(코덱 공용).
 *
 * 입력은 영문 병기와 같다(window.KR_EN, 단위 표지). 단위마다 내용 노드만 바꾸고 표지(data-kr-u 속성, kr-u 주석)는
 *   그대로 둔다. 한글 노드와 영어 노드는 처음 만든 것을 보관해 두고 오가므로, 되돌리면 한글 본문이 같은 노드 그대로
 *   돌아온다. 영어 노드는 처음 영어로 바꿀 때 KR_EN의 원문 HTML로 만든다(id 속성도 그대로 둠 — 한글 노드가 문서에서
 *   빠지므로 겹치지 않고, 앵커 링크가 두 상태 모두에서 동작함). 번역되지 않은 곳은 어느 상태든 그대로다.
 * 문서 언어 — <html lang>은 번역본의 값("ko") 그대로 두고, 영어 상태에서는 단위를 품은 요소에 lang="en"을 단다(아래
 *   markHosts — 뿌리의 lang을 바꾸면 문서 전체를 다시 계산해 전환이 1초 넘게 멈춘다).
 * 위치 유지 — 바꾸기 직전에 화면 안에서 시작하는 첫 블록(번역 단위, 아니면 그 자리의 블록 요소)을 잡아 두고, 바꾼 뒤 그
 *   블록이 같은 자리에 오도록 스크롤을 고친다. 화면 위쪽 절반에 그런 블록이 없으면 화면 맨 위에 걸친 블록을 잡고, 블록
 *   안에서 화면 맨 위가 가리키던 비율을 지킨다. 브라우저의 자체 스크롤 고정(overflow-anchor)은 그동안 끈다(두 보정이
 *   겹치지 않게). 모든 단위를 한 번에 바꾼다(화면 근처만 먼저 바꾸면 나머지를 바꿀 때 문서 높이가 뒤늦게 변해 화면이 튐).
 * 상태는 localStorage에 기억하고, 영어 상태로 열면 스크립트가 실행되는 즉시(본문을 그리기 전에) 바꾼다.
 * 위치 기준 블록은 본문에서만 고른다(화면 장치의 층·패널·떠 있는 상자는 SKIP_AT으로 건너뜀).
 * 다른 장치에는 바꾼 뒤 문서에 kr-lang 이벤트(detail.lang)로 알린다 — 영문 병기는 영어 상태 동안 쉬고, 식별자 색은 다시
 *   칠하고, 식별자 정의 팝업은 닫고 색인을 다시 만든다. 현재 상태는 window.KR_LANG.lang('ko'·'en'), 확인용으로 단위 수
 *   (units)와 마지막 전환에 걸린 시간(lastMs, 위치 보정까지)도 둔다.
 * 버튼 — 화면 오른쪽 위 버튼 줄(#kr-bar)의 왼쪽 끝. "한 | 영" 가운데 지금 보이는 언어 쪽이 칠해진다.
 */

/* 화면 장치 그릇 — 켜고 끄는 층·패널·막대(영문 병기 층, 정의 팝업 층, 찾기 막대, 호출 관계 패널, 코멘트 층·떠 있는 상자·그림
 * 크게 보기)는 body에 바로 붙이지 않고 window.KR_UI()가 돌려주는 그릇(#kr-ui)에 넣고 뺀다. Chrome 기본 스타일시트에 형제 위치를
 * 보는 규칙(MathML의 `mprescripts ~ :nth-child(…)`)이 있어, body의 맨 끝이 아닌 자식을 넣거나 빼면 body 아래 전체의 스타일을
 * 다시 계산한다(AV2 약 0.6초 멈춤). 그릇 안에서 넣고 빼면 그릇 안만 다시 계산한다. 그릇은 스크립트가 처음 돌 때(문서를 읽는
 * 중) body 끝에 붙이고 떼지 않는다. display: contents(bilingual.css)라 상자가 없어, 안에 든 것의 배치·겹침 순서는 body에 바로
 * 붙였을 때와 같다.
 */
window.KR_UI = window.KR_UI || function () {
	var h = document.getElementById('kr-ui');
	if (!h) {
		h = document.createElement('div');
		h.id = 'kr-ui';
		document.body.appendChild(h);
	}
	return h;
};
if (document.body) window.KR_UI();

/* 대목 주소 — 코멘트 데이터의 항목({ hid, k, n, u })이 가리키는 본문 대목을 찾는다(코멘트와 따라가기의 걸음 설명·덧표시가 같은 규칙을 쓰게 여기 둠).
 *
 * k가 'sec'이면 절 제목(id = hid), 'u'면 그 절 안의 번역 단위(data-kr-u 요소 또는 kr-u 주석 짝 사이), 그 밖(p·pre·li·ul·ol·
 *   table·syntax)은 절 제목 다음부터 다음 제목(h2~h6) 앞까지 그 종류의 요소를 문서 순서로 센 n번째다. 세는 규칙은 build의 주소
 *   풀이(comments_kr.py)와 같다 — 번역 단위 요소 안과 화면 장치의 층(id가 kr-로 시작하는 요소)은 세지 않는다(한/영 전환이 단위
 *   안 내용을 바꿔도 순번이 흔들리지 않게).
 * window.KR_ADDR — find(item, cache): 대상 { el } 또는 { open, close }(맨 텍스트 단위), 없으면 null. cache는 절마다 센 결과를 담아
 *   둘 객체다(여러 항목을 찾을 때 같은 절을 다시 세지 않게). rect(t): 대상의 화면 사각형(맨 텍스트 단위는 두 주석 사이).
 */
window.KR_ADDR = window.KR_ADDR || (function () {
	'use strict';
	var HEAD = /^H[2-6]$/;

	function kindOf(e) {
		var t = e.tagName;
		if (t === 'P' || t === 'PRE' || t === 'LI' || t === 'UL' || t === 'OL') return t.toLowerCase();
		if (t === 'TABLE' && !e.classList.contains('sdl-syntax-table')) return 'table';
		if (t === 'DIV' && e.classList.contains('sdl-syntax-wrapper')) return 'syntax';
		return null;
	}

	function isUi(x) { return !!(x.id && x.id.lastIndexOf('kr-', 0) === 0); }

	// 절 제목 h 다음부터 다음 제목 앞까지 — { 종류: [요소…], u: { 단위 id: 대상 } }
	function sectionTargets(h) {
		var out = { u: {} }, n, open = null;
		function next(x) {
			if (x.firstChild && !(x.nodeType === 1 && (isUi(x) || x.hasAttribute('data-kr-u') || x === h))) return x.firstChild;
			while (x && !x.nextSibling) x = x.parentNode;
			return x ? x.nextSibling : null;
		}
		n = next(h);
		while (n) {
			if (n.nodeType === 1) {
				if (HEAD.test(n.tagName)) break;
				var k = kindOf(n);
				if (k && !isUi(n)) (out[k] || (out[k] = [])).push(n);
				var uid = n.getAttribute('data-kr-u');
				if (uid && !out.u[uid]) out.u[uid] = { el: n };
			} else if (n.nodeType === 8) {
				if (n.data.lastIndexOf('kr-u:', 0) === 0) open = n;
				else if (n.data === '/kr-u' && open) {
					var id = open.data.slice(5);
					if (!out.u[id]) out.u[id] = { open: open, close: n };
					open = null;
				}
			}
			n = next(n);
		}
		return out;
	}

	function find(it, cache) {
		var h = document.getElementById(it.hid);
		if (!h) return null;
		if (it.k === 'sec') return { el: h };
		cache = cache || {};
		var st = cache[it.hid] || (cache[it.hid] = sectionTargets(h));
		if (it.k === 'u') return st.u[it.u] || null;
		return st[it.k] && st[it.k][it.n - 1] ? { el: st[it.k][it.n - 1] } : null;
	}

	function rect(t) {
		if (t.el) return t.el.getBoundingClientRect();
		var r = document.createRange();
		r.setStartAfter(t.open);
		r.setEndBefore(t.close);
		return r.getBoundingClientRect();
	}

	return { find: find, rect: rect };
})();

/* 덧표시 — 따라가기 걸음 설명의 표시({ sec, hid, k, n, u } + 고르개 하나 — r: [a, b] 행 · l: [a, b] 줄 · s·i 글자와 번째, 없으면
 * 요소 전체)를 지금 본문에서 푼다(줄 범위 걸음의 줄 Range도 같은 코드로 잼). 대상은 window.KR_ADDR로 찾는다.
 *   글자 — 대상의 글자 노드를 문서 순서로 이어 붙인 글자에서 찾는다(수식 mjx-container는 한 글자로 막고 script·style은 건너뜀,
 *     공백 덩어리는 WS의 어느 글자 몇 개와도 맞음 — comments_kr.py seg_text·needle_re와 같은 규칙). 한/영 전환으로 글자가 바뀌어
 *     맞지 않으면 null이다(한글 상태에서 맞는지는 build·verify가 봄).
 *   행 — 대상 안 tr을 문서 순서로 센 a~b번째. 줄 — 대상 글자를 줄바꿈으로 나눈 a~b번째(DOM을 쪼개지 않고 Range로 잼).
 * window.KR_MARK — resolve(m, cache, faint): { t, kind: 'el'|'rows'|'lines'|'text', rows, range, faint } 또는 null.
 *   rect(x): 화면 사각형(뷰포트 좌표 — 줄은 대상의 보이는 폭, 글자는 글자 자리). clipX(node, r): 가로로 스크롤되는 node·조상의
 *   보이는 폭으로 r을 자른다. lineRange(t, a, b): 대상 t의 a~b번째 줄 Range(없으면 null). host(x): 자를 기준 요소.
 */
window.KR_MARK = window.KR_MARK || (function () {
	'use strict';
	var doc = document;
	var WS = '[ \\t\\n\\r\\f\\u00a0\\u2000-\\u200a\\u202f\\u205f\\u3000]';
	var MATH_MARK = '￼';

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

	// 대상 t의 a~b번째 줄(1부터, 끝 포함)의 Range — 끝의 빈 줄은 세지 않는다. 줄 수를 넘으면 undefined, 글자가 없는 줄들이면 null.
	function lineRange(t, a, b) {
		var ix = textIndex(t), ls = ix.s.split('\n'), starts = [0], i;
		for (i = 0; i < ix.s.length; i++) if (ix.s.charAt(i) === '\n') starts.push(i + 1);
		if (ls.length && ls[ls.length - 1] === '') ls.pop();
		if (!(a >= 1 && b >= a && b <= ls.length)) return undefined;
		var x = starts[a - 1], y = starts[b - 1] + ls[b - 1].length;
		return y > x ? rangeOf(ix, x, y) : null;
	}

	function resolve(m, cache, faint) {
		var A = window.KR_ADDR, t = A ? A.find(m, cache) : null;
		if (!t) return null;
		var out = { t: t, faint: !!faint, kind: 'el', rows: null, range: null };
		if (m.r) {
			if (!t.el) return null;
			var rows = t.el.querySelectorAll('tr');
			if (m.r[1] > rows.length) return null;
			out.kind = 'rows';
			out.rows = [rows[m.r[0] - 1], rows[m.r[1] - 1]];
		} else if (m.l) {
			if (!t.el) return null;
			var lr = lineRange(t, m.l[0], m.l[1]);
			if (lr === undefined) return null;
			out.kind = 'lines';
			out.range = lr;
		} else if (m.s) {
			var ix = textIndex(t), re = needleRe(m.s), hit = null, k = 0, mm;
			while ((mm = re.exec(ix.s))) {
				if (++k === (m.i || 1)) { hit = mm; break; }
			}
			if (!hit) return null;
			var r = rangeOf(ix, hit.index, hit.index + hit[0].length);
			if (!r) return null;
			out.kind = 'text';
			out.range = r;
		}
		return out;
	}

	function rect(x) {
		var r;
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
			var er = window.KR_ADDR.rect(x.t);
			r = { left: er.left, right: er.right, top: er.top, bottom: er.bottom };
		}
		return r;
	}

	function clipX(node, r) {
		var body = doc.body, de = doc.documentElement;
		for (var a = node; a && a !== body && a !== de; a = a.parentElement) {
			if (getComputedStyle(a).overflowX === 'visible') continue;
			var ar = a.getBoundingClientRect();
			r.left = Math.max(r.left, ar.left);
			r.right = Math.min(r.right, ar.right);
		}
		return r;
	}

	function host(x) { return x.kind === 'rows' ? x.rows[0] : (x.t.el || x.t.open.parentNode); }

	return { resolve: resolve, rect: rect, clipX: clipX, lineRange: lineRange, host: host };
})();

(function () {
	'use strict';
	var EN = window.KR_EN;
	var doc = document, body = doc.body, de = doc.documentElement;
	var state = window.KR_LANG = { lang: 'ko', units: 0, lastMs: 0 };
	if (!EN || !body) return;

	var STORE_KEY = 'kr-lang';
	// 위치 기준으로 삼지 않는 떠 있는 것 — 버튼 줄·목차·화면 장치의 층과 패널(코멘트 포함)·제목 옆 따라가기 단추·원본 페이지의 떠 있는 안내 상자
	var SKIP_AT = '#kr-bar, #toc, #kr-bi-layer, #kr-def-layer, #kr-callh, #kr-step, #kr-st-starts, #kr-st-hl, #kr-cm-layer, #kr-cm-pop, #kr-cm-zoom, ' +
		'.kr-hstep, .dfn-panel, .ref-hint';
	var units = null, hosts = [], btn = null, anchorTimer = 0, anchorPrev = '';

	function readStore() { try { return localStorage.getItem(STORE_KEY) === 'en' ? 'en' : 'ko'; } catch (e) { return 'ko'; } }
	function writeStore(v) { try { localStorage.setItem(STORE_KEY, v); } catch (e) { /* 저장 불가 — 무시 */ } }
	function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
	function slice(list) { return Array.prototype.slice.call(list); }

	// 번역 단위 — 문단 {el}, 맨 텍스트 {open, close}(같은 부모 아래의 주석 짝)
	function collect() {
		var list = [], els = doc.querySelectorAll('[data-kr-u]'), i, id;
		for (i = 0; i < els.length; i++) {
			id = els[i].getAttribute('data-kr-u');
			if (EN[id] != null) list.push({ id: id, el: els[i], ko: null, en: null });
		}
		var w = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT, null), c, open = null;
		while ((c = w.nextNode())) {
			if (c.data.lastIndexOf('kr-u:', 0) === 0) {
				open = c;
			} else if (c.data === '/kr-u' && open) {
				id = open.data.slice(5);
				if (EN[id] != null && open.parentNode === c.parentNode) list.push({ id: id, open: open, close: c, ko: null, en: null });
				open = null;
			}
		}
		state.units = list.length;
		var seen = new Set();
		for (i = 0; i < list.length; i++) {
			var h = list[i].el || list[i].open.parentNode;
			if (seen.has(h) || /^(?:main|body|html|div)$/.test(h.localName)) continue;
			seen.add(h);
			hosts.push({ el: h, lang: h.getAttribute('lang') });
		}
		return list;
	}

	// 단위를 품은 요소(문단 단위는 그 <p>, 맨 텍스트 단위는 감싼 칸·항목)에 언어를 단다. 문서 뿌리의 lang은 건드리지 않는다 —
	// 뿌리의 lang을 바꾸면 모든 요소의 글꼴 언어가 바뀌어 문서 전체의 스타일 재계산과 글자 재배치(AV2 약 1~1.5초, AV1 약
	// 1.5~3초)가 일어나지만, 단위 요소에 달면 어차피 내용을 바꿔 다시 그리는 그 요소들만 다시 계산된다. 맨 텍스트 단위를 품은
	// 요소가 본문 칼럼(main·div)이면 달지 않는다(그 아래 전체가 다시 계산됨).
	function markHosts(lang) {
		for (var i = 0; i < hosts.length; i++) {
			var h = hosts[i], v = lang === 'en' ? 'en' : h.lang;
			if (v == null) h.el.removeAttribute('lang');
			else h.el.setAttribute('lang', v);
		}
	}

	function current(u) {
		if (u.el) return slice(u.el.childNodes);
		var out = [];
		for (var n = u.open.nextSibling; n && n !== u.close; n = n.nextSibling) out.push(n);
		return out;
	}

	var parser = null;
	function parse(html) {
		if (!parser) parser = doc.createElement('div');
		parser.innerHTML = html;
		var out = slice(parser.childNodes);
		parser.textContent = '';
		return out;
	}
	// 단위 하나를 바꾼다. 지금 내용은 나가는 언어 쪽에 보관한다(페이지가 그동안 단 속성까지 그대로 돌아오게).
	// 맨 텍스트는 새 내용을 여는 주석 바로 뒤에 넣은 다음 옛 내용을 떼어, 주석 사이를 잡은 다른 장치의 Range가 새 내용을 품게 한다.
	function swap(u, to) {
		var cur = current(u), next;
		u[to === 'en' ? 'ko' : 'en'] = cur;
		next = to === 'en' ? (u.en || parse(EN[u.id])) : u.ko;
		if (!next) return;
		if (u.el) {
			if (u.el.replaceChildren) u.el.replaceChildren.apply(u.el, next);
			else { u.el.textContent = ''; for (var i = 0; i < next.length; i++) u.el.appendChild(next[i]); }
		} else {
			var f = doc.createDocumentFragment(), k;
			for (k = 0; k < next.length; k++) f.appendChild(next[k]);
			u.open.parentNode.insertBefore(f, u.open.nextSibling);
			for (k = 0; k < cur.length; k++) if (cur[k].parentNode) cur[k].parentNode.removeChild(cur[k]);
		}
	}

	// ------------------------------------------------------------ 위치 유지

	function holdsUnit(el) {
		if (el.querySelector('[data-kr-u]')) return true;
		for (var i = 0; i < units.length; i++) if (units[i].open && el.contains(units[i].open)) return true;
		return false;
	}

	// 위치 기준 블록 — 본문 칼럼 가운데를 위에서부터 짚어 내려가며, 화면 안에서 시작하는 첫 블록(읽던 문단)을 고른다. 화면
	// 위쪽 절반 안에 그런 블록이 없으면(긴 블록 하나가 덮음) 화면 맨 위에 걸친 블록을 고르고 그 안의 비율을 지킨다.
	function findAnchor() {
		var vw = de.clientWidth, vh = window.innerHeight, br = body.getBoundingClientRect();
		var x = Math.round(clamp((Math.max(br.left, 0) + Math.min(br.right, vw)) / 2, 1, vw - 2));
		var first = null;
		for (var y = 2; y < vh * 0.5; y += 12) {
			var el = doc.elementFromPoint(x, y);
			if (!el || el === body || el === de || el.closest(SKIP_AT)) continue;
			var n = el.closest('[data-kr-u]');
			if (!n) {
				for (n = el; n && n !== body; n = n.parentElement) {
					var d = getComputedStyle(n).display;
					if (d !== 'contents' && d.indexOf('inline') !== 0) break;
				}
				if (!n || n === body) continue;
				// 번역 단위를 품은 큰 덩어리(절 내용 div 등)는 바꾸면 높이가 크게 변해 기준이 못 된다 — 아래를 더 짚는다.
				if (n.getBoundingClientRect().height > vh / 2 && holdsUnit(n)) continue;
			}
			var r = n.getBoundingClientRect();
			if (!r.height) continue;
			var a = { el: n, top: r.top, h: r.height };
			if (r.top >= 0) return a;
			if (!first) first = a;
			y = Math.max(y, Math.floor(r.bottom));  // 걸친 블록의 아래로 건너뛴다
		}
		return first;
	}

	function keepAnchor(a) {
		var r = a.el.getBoundingClientRect();
		var want = a.top < 0 && r.height ? a.top / a.h * r.height : a.top;
		var d = Math.round(r.top - want);
		if (d) window.scrollTo({ left: window.pageXOffset, top: window.pageYOffset + d, behavior: 'instant' });
	}

	// ------------------------------------------------------------ 전환

	function typeset() {
		var mj = window.MathJax, hosts = [];
		if (!mj || typeof mj.typesetPromise !== 'function') return;
		for (var i = 0; i < units.length; i++) {
			var u = units[i], host = u.el || u.open.parentNode;
			if (/\\\(|\\\[|\$\$/.test(u.el ? host.textContent : current(u).map(function (n) { return n.textContent; }).join(''))) hosts.push(host);
		}
		if (hosts.length) mj.typesetPromise(hosts).then(null, function () { /* 수식 처리 실패 — 글자 그대로 둠 */ });
	}

	function setLang(lang, keepView) {
		if (lang === state.lang) return;
		var t0 = performance.now();
		if (!units) units = collect();
		var a = keepView ? findAnchor() : null;
		if (!anchorTimer) anchorPrev = de.style.overflowAnchor;
		de.style.overflowAnchor = 'none';
		for (var i = 0; i < units.length; i++) swap(units[i], lang);
		markHosts(lang);
		state.lang = lang;
		paintButton();
		doc.dispatchEvent(new CustomEvent('kr-lang', { detail: { lang: lang } }));
		if (a) keepAnchor(a);
		typeset();
		state.lastMs = Math.round((performance.now() - t0) * 10) / 10;
		clearTimeout(anchorTimer);
		anchorTimer = setTimeout(function () {
			anchorTimer = 0;
			de.style.overflowAnchor = anchorPrev;
			if (!de.getAttribute('style')) de.removeAttribute('style');
		}, 300);
	}

	function bar() {
		var b = doc.getElementById('kr-bar');
		if (!b) {
			b = doc.createElement('div');
			b.id = 'kr-bar';
			body.appendChild(b);
		}
		return b;
	}

	function paintButton() {
		var en = state.lang === 'en';
		btn.classList.toggle('kr-lang-en', en);
		var t = en ? '한/영 전환 — 지금은 영어 원문입니다. 누르면 한글 번역으로 바꿉니다'
			: '한/영 전환 — 지금은 한글 번역입니다. 누르면 영어 원문으로 바꿉니다';
		btn.title = t;
		btn.setAttribute('aria-label', t);
	}

	function init() {
		btn = doc.createElement('button');
		btn.type = 'button';
		btn.id = 'kr-lang-toggle';
		btn.innerHTML = '<span class="kr-lang-opt kr-lang-ko" lang="ko">한</span><span class="kr-lang-opt kr-lang-en" lang="ko">영</span>';
		btn.addEventListener('click', function () {
			var to = state.lang === 'en' ? 'ko' : 'en';
			writeStore(to);
			setLang(to, true);
		});
		bar().insertBefore(btn, bar().firstChild);
		paintButton();
		if (readStore() === 'en') setLang('en', window.pageYOffset > 0);
	}

	init();
})();

/* 번역본 영문 병기 — 한글 번역 단위 옆(오른쪽 여백)에 대응하는 영문 원문을 띄운다(코덱 공용).
 *
 * 입력
 *   window.KR_EN  단위 id → 영문 원문 inner HTML. spec_kr.py build가 산출 파일 옆 `{산출 이름}.en.js`로 쓴다.
 *   단위 표지     문단은 <p data-kr-u="id">, 맨 텍스트는 앞뒤 주석 <!--kr-u:id--> … <!--/kr-u-->.
 *
 * 원칙 — 한글 본문의 자리·크기는 영문을 켜고 꺼도 같다.
 *   버튼은 position: fixed, 영문 상자는 body 끝에 둔 층(position: absolute, 크기 0) 안에 문서 좌표로 둔다.
 *   본문 요소에는 클래스·속성을 더하지 않는다(마우스를 올린 단위의 outline만 잠시 바꾼다 — outline은 배치에 영향이 없음).
 *
 * 넓은 화면 — 본문 칼럼 오른쪽 끝 + GAP부터 화면 오른쪽 끝 - EDGE까지가 상자 폭, 단위의 top이 상자 top.
 *   허용 높이는 다음 단위의 top(또는 칼럼 밖으로 나온 표·그림의 top)까지라 상자끼리·본문과 겹치지 않는다.
 *   같은 줄에 나란한 단위(표의 칸 등)는 한 상자에 차례로 담는다.
 *   기본 글자 크기(본문의 BASE_RATIO배)로 넘치면 이분 탐색으로 줄인다. MIN_FONT에서도 넘치면 잘라 두고,
 *   마우스를 올리거나 누르면 그 상자만 기본 크기로 펼쳐 다른 것 위에 띄운다.
 * 목록 표지 — 한글 단위가 목록 항목의 첫 내용이면 영문 앞에도 같은 표지(1. a. i. • 등)를 내어쓰기로 단다.
 * 좁은 화면 — 상자 폭이 NARROW보다 좁으면(본문 칼럼 오른쪽에 자리가 없음) 여백에 상자를 두지 않는다.
 *   한글 단위에 마우스를 올리거나 누르면 그 단위의 영문을 떠 있는 상자로 보인다.
 * 성능 — 상자는 화면 근처 단위에만 만든다(IntersectionObserver). 창 크기·본문 크기(이미지·글꼴·수식 로드)·
 *   목차 사이드바 접힘(body class)이 바뀌면 다시 잰다. 스크롤 때는 다시 재지 않는다(상자가 문서 좌표라 함께 움직임).
 * 오른쪽 여백 규약 — 영문 병기·호출 관계·코멘트는 본문 칼럼 오른쪽 여백을 쓴다. 영문 병기는 여백을 단위마다 빈틈없이
 *   채우므로 혼자 쓰고, 호출 관계(화면 고정 패널)와 코멘트(문서 좌표 상자)는 함께 켤 수 있다 — 겹치는 자리에서는 패널이 z 순서로
 *   코멘트 상자를 가린다(bilingual.css #kr-callh). 켜는 장치는 문서에 kr-margin-on 이벤트(detail.by = 'bi'·'callh'·'cm')를
 *   보낸다. 영문 병기는 다른 이름의 그 이벤트를 받으면, 호출 관계·코멘트는 'bi'를 받으면 스스로 끄고 기억한 상태도 끈다.
 *   장치끼리 서로의 버튼을 누르지 않아 어느 장치가 없는 화면(코멘트 없는 코덱)에서도 그대로 동작한다.
 */
(function () {
	'use strict';
	var EN = window.KR_EN;
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!EN || !body || !doc.createRange) return;

	var STORE_KEY = 'kr-bilingual';
	var MARGIN = 'bi';     // 오른쪽 여백 규약의 이 장치 이름(kr-margin-on detail.by)
	var GAP = 16;          // 본문 칼럼 오른쪽 끝과 상자 사이
	var EDGE = 12;         // 화면 오른쪽 끝 여백
	var VGAP = 6;          // 상자와 다음 단위 사이
	var NARROW = 120;      // 이보다 좁으면 여백 상자 대신 떠 있는 상자
	var MIN_FONT = 7;      // 여백 상자 글자 크기 하한(px)
	var BASE_RATIO = 0.9;  // 기본 글자 크기 = 본문 글자 크기 × 이 값
	var ROW_EPS = 2;       // top 차이가 이보다 작으면 같은 줄로 봄
	var OPEN_W = 520;      // 펼친 상자·떠 있는 상자의 폭(화면이 좁으면 줄임)
	var NEAR = '150% 0px'; // 상자를 만들어 둘 범위(화면 위아래로 화면 높이의 1.5배)
	// 칼럼 오른쪽으로 나올 수 있는 요소 — 그 옆에는 상자를 두지 않는다.
	var OBSTACLES = '.overlarge, table, pre, figure, img, svg, video, iframe, .sdl-syntax-wrapper, mjx-container';

	var on = false, units = null, groups = [], layer = null, btn = null;
	var elUnit = new Map(), tParents = new Map(), targetUnits = new Map();
	var io = null, ro = null, mo = null;
	var needLayout = false, frame = 0;
	var fitCache = {};
	var base = 14.4, ox = 0, oy = 0, viewRight = 0;
	var hot = null, hotOutline = null;
	var pop = null, popFor = null, popPinned = false, showTimer = 0, hideTimer = 0;
	var popMuted = null;  // 눌러 닫은 단위 — 마우스가 그 단위를 떠날 때까지 가리키기로 다시 띄우지 않음
	var defOpen = false;  // 식별자 정의 팝업이 열려 있음 — 그동안 가리키기로 떠 있는 상자를 띄우지 않음
	var moveFrame = 0, lastMove = null;

	function px(v) { return parseFloat(v) || 0; }
	function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
	function readStore() { try { return localStorage.getItem(STORE_KEY) === 'on'; } catch (e) { return false; } }
	function writeStore(v) { try { localStorage.setItem(STORE_KEY, v ? 'on' : 'off'); } catch (e) { /* 저장 불가 — 무시 */ } }

	// ------------------------------------------------------------ 단위 수집

	function collect() {
		var list = [], i, id;
		var els = doc.querySelectorAll('[data-kr-u]');
		for (i = 0; i < els.length; i++) {
			id = els[i].getAttribute('data-kr-u');
			if (EN[id] != null) list.push({ id: id, node: els[i], el: els[i], range: null, target: els[i] });
		}
		var w = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT, null), c, open = null;
		while ((c = w.nextNode())) {
			if (c.data.lastIndexOf('kr-u:', 0) === 0) {
				open = c;
			} else if (c.data === '/kr-u' && open) {
				id = open.data.slice(5);
				if (EN[id] != null) {
					var r = doc.createRange();
					r.setStartAfter(open);
					r.setEndBefore(c);
					var host = r.commonAncestorContainer;
					if (host.nodeType !== 1) host = host.parentNode;
					list.push({ id: id, node: open, close: c, el: null, range: r, target: host });
				}
				open = null;
			}
		}
		list.sort(function (a, b) {
			return a.node === b.node ? 0 : (a.node.compareDocumentPosition(b.node) & 4 ? -1 : 1);
		});
		for (i = 0; i < list.length; i++) {
			var u = list[i];
			u.idx = i;
			u.near = false;
			u.group = null;
			if (u.el) elUnit.set(u.el, u);
			else (tParents.get(u.target) || tParents.set(u.target, []).get(u.target)).push(u);
			(targetUnits.get(u.target) || targetUnits.set(u.target, []).get(u.target)).push(u);
		}
		return list;
	}

	function unitRect(u) {
		return u.el ? u.el.getBoundingClientRect() : u.range.getBoundingClientRect();
	}

	// ------------------------------------------------------------ 배치

	function layout() {
		closeAll();
		var sx = window.pageXOffset, sy = window.pageYOffset;
		var bs = getComputedStyle(body), br = body.getBoundingClientRect();
		var colRight = br.right - px(bs.paddingRight) - px(bs.borderRightWidth) + sx;
		viewRight = de.clientWidth - EDGE + sx;
		base = Math.round(px(bs.fontSize) * BASE_RATIO * 10) / 10 || 14.4;
		var lr = layer.getBoundingClientRect();
		ox = lr.left + sx;
		oy = lr.top + sy;
		var docBottom = br.bottom + sy;

		var vis = [], i, u, r;
		for (i = 0; i < units.length; i++) {
			u = units[i];
			u.group = null;
			r = unitRect(u);
			if (!r.width && !r.height) continue;  // 숨은 단위(접힌 절 등)
			u.top = r.top + sy;
			u.right = r.right + sx;
			vis.push(u);
		}
		vis.sort(function (a, b) { return (a.top - b.top) || (a.idx - b.idx); });

		var obs = [], cand = body.querySelectorAll(OBSTACLES);
		for (i = 0; i < cand.length; i++) {
			if (layer.contains(cand[i]) || cand[i].closest('#kr-def-layer, #kr-cm-layer, #kr-cm-pop, #kr-cm-zoom, #kr-st-starts, #kr-st-hl')) continue;
			r = cand[i].getBoundingClientRect();
			if (r.width && r.height && r.right + sx > colRight + 1) {
				obs.push({ top: r.top + sy, bottom: r.bottom + sy, right: r.right + sx });
			}
		}
		obs.sort(function (a, b) { return a.top - b.top; });

		groups = [];
		var g = null;
		for (i = 0; i < vis.length; i++) {
			u = vis[i];
			if (g && u.top - g.top < ROW_EPS) {
				g.units.push(u);
			} else {
				g = { units: [u], top: u.top, box: null, pinned: false };
				groups.push(g);
			}
			u.group = g;
		}
		for (i = 0; i < groups.length; i++) {
			g = groups[i];
			var right = colRight;
			for (var k = 0; k < g.units.length; k++) right = Math.max(right, g.units[k].right);
			var left = right + GAP;
			var limit = i + 1 < groups.length ? groups[i + 1].top : docBottom;
			for (var j = 0; j < obs.length; j++) {
				var ob = obs[j];
				if (ob.top >= limit) break;
				if (ob.bottom <= g.top + 1) continue;
				if (ob.top <= g.top + 1) {
					left = Math.max(left, ob.right + GAP);  // 단위 줄 옆으로 이미 나와 있는 요소(단위를 품은 넓은 표 등)
				} else if (ob.right > left - GAP) {
					limit = ob.top;                          // 아래에서 칼럼 밖으로 나오는 요소 — 그 앞에서 멈춤
					break;
				}
			}
			g.left = left;
			g.width = Math.floor(viewRight - left);
			g.maxH = Math.floor(limit - VGAP - g.top);
			g.mode = (g.width >= NARROW && g.maxH >= Math.ceil(MIN_FONT * 1.35) + 1) ? 'side' : 'pop';
		}
		var narrow = viewRight - (colRight + GAP) < NARROW;
		btn.classList.toggle('kr-narrow', narrow);
		btn.title = narrow
			? '영문 병기 — 화면 오른쪽에 자리가 없어, 한글 문단을 가리키거나 누르면 영문을 띄웁니다'
			: '영문 병기 — 한글 문단 옆에 영문 원문을 보입니다';
	}

	function render() {
		for (var i = 0; i < groups.length; i++) {
			var g = groups[i];
			var want = g.mode === 'side' && g.units.some(function (u) { return u.near; });
			if (want && !g.box) makeBox(g);
			else if (!want && g.box && !g.pinned) dropBox(g);
		}
	}

	function schedule(relayout) {
		if (!on) return;
		if (relayout) needLayout = true;
		if (frame) return;
		frame = requestAnimationFrame(function () {
			frame = 0;
			if (!on) return;
			if (needLayout) {
				needLayout = false;
				layout();
			}
			render();
		});
	}

	// ------------------------------------------------------------ 목록 표지
	// 한글 단위가 목록 항목(ol·ul > li)의 내용이면 영문 쪽에도 한글 쪽에 보이는 표지를 단다.
	// 원본 스타일시트는 본문 목록에 ::marker·counter를 쓰지 않으므로(목차만 list-style: none) 브라우저 기본
	// 표지 규칙(계산된 list-style-type + ol의 start·reversed·li value)을 따라 글자를 만든다.
	// 표지는 li의 첫 내용인 단위에만 달고, 같은 li의 다른 단위는 들여쓰기만 맞춘다. 중첩 깊이는 들여쓰지 않는다(여백이 좁음).

	var listCache = new WeakMap();
	var ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
		[50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];

	function alpha(n) {
		var s = '';
		while (n > 0) { n--; s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); }
		return s;
	}

	function roman(n) {
		var s = '';
		for (var i = 0; i < ROMAN.length; i++) while (n >= ROMAN[i][0]) { s += ROMAN[i][1]; n -= ROMAN[i][0]; }
		return s;
	}

	// 계산된 list-style-type과 순번으로 표지 글자 — 빈 문자열이면 표지 없음.
	function markerText(type, n, ordered) {
		switch (type) {
			case 'none': return '';
			case 'disc': return '•';
			case 'circle': return '◦';
			case 'square': return '▪';
			case 'decimal': return n + '.';
			case 'decimal-leading-zero': return (n >= 0 && n < 10 ? '0' + n : n) + '.';
			case 'lower-alpha': case 'lower-latin': return (n > 0 ? alpha(n) : n) + '.';
			case 'upper-alpha': case 'upper-latin': return (n > 0 ? alpha(n).toUpperCase() : n) + '.';
			case 'lower-roman': return (n > 0 && n < 4000 ? roman(n) : n) + '.';
			case 'upper-roman': return (n > 0 && n < 4000 ? roman(n).toUpperCase() : n) + '.';
		}
		var m = /^"(.*)"$/.exec(type);  // list-style-type: "…" (문자열 표지)
		if (m) return m[1];
		return ordered ? n + '.' : '•';  // 그 밖의 계수 꼴은 십진수·점으로 대신함
	}

	// 목록 하나의 항목별 표지와 내어쓰기 폭(em) — 가장 긴 표지에 맞춰 항목끼리 정렬을 맞춘다.
	function listMarkers(list) {
		var c = listCache.get(list);
		if (c) return c;
		var ordered = list.tagName === 'OL', items = [], k;
		for (k = 0; k < list.children.length; k++) {
			var ch = list.children[k];
			if (ch.tagName === 'LI' && getComputedStyle(ch).display.indexOf('list-item') >= 0) items.push(ch);
		}
		var reversed = ordered && list.hasAttribute('reversed');
		var n = ordered ? parseInt(list.getAttribute('start'), 10) : NaN;
		if (isNaN(n)) n = reversed ? items.length : 1;
		var map = new Map(), maxLen = 0;
		for (k = 0; k < items.length; k++) {
			var li = items[k], v = ordered ? parseInt(li.getAttribute('value'), 10) : NaN;
			if (!isNaN(v)) n = v;
			var cs = getComputedStyle(li);
			var t = cs.listStyleImage !== 'none' ? '•' : markerText(cs.listStyleType, n, ordered);  // 그림 표지는 점으로 대신함
			map.set(li, t);
			maxLen = Math.max(maxLen, t.length);
			n += reversed ? -1 : 1;
		}
		c = { map: map, width: Math.max(1.2, Math.round((maxLen * 0.6 + 0.5) * 10) / 10) };
		listCache.set(list, c);
		return c;
	}

	// 단위의 목록 정보 {mark: 표지 글자(li의 첫 내용이 아니면 ''), width: 내어쓰기 em} — 목록 밖이거나 표지가 없으면 null.
	function listInfo(u) {
		if (u.li !== undefined) return u.li;
		u.li = null;
		var li = (u.el || u.node.parentElement).closest('li');
		if (!li || !li.parentElement || !/^(OL|UL|MENU)$/.test(li.parentElement.tagName)) return null;
		var info = listMarkers(li.parentElement), mark = info.map.get(li);
		if (!mark) return null;
		var r = doc.createRange();
		r.setStart(li, 0);
		if (u.el) r.setEndBefore(u.el); else r.setEndAfter(u.node);
		var first = !/\S/.test(r.toString()) && !r.cloneContents().querySelector('img, svg, video, iframe, input, math');
		u.li = { mark: first ? mark : '', width: info.width };
		return u.li;
	}

	// ------------------------------------------------------------ 상자

	function fill(container, list) {
		for (var i = 0; i < list.length; i++) {
			var part = doc.createElement('div');
			part.className = 'kr-en-part';
			part.innerHTML = EN[list[i].id];
			// 원문 요소의 id는 본문에 이미 있다 — 복제본에서 걷어 id가 겹치지 않게 함(내부 앵커 href는 그대로 동작)
			var withId = part.querySelectorAll('[id]');
			for (var k = 0; k < withId.length; k++) withId[k].removeAttribute('id');
			// 목록 표지 — em 단위라 상자 글자 크기를 따라 줄고, 상자 안 내용이라 글자 크기 맞춤에 폭이 함께 계산된다.
			var li = listInfo(list[i]);
			if (li) {
				part.classList.add('kr-li');
				part.style.paddingLeft = li.width + 'em';
				if (li.mark) {
					part.style.textIndent = -li.width + 'em';
					var m = doc.createElement('span');
					m.className = 'kr-en-mark';
					m.setAttribute('aria-hidden', 'true');
					m.style.width = li.width + 'em';
					m.textContent = li.mark;
					part.insertBefore(m, part.firstChild);
				}
			}
			container.appendChild(part);
		}
	}

	function typeset(box, after) {
		var mj = window.MathJax;
		if (!mj || typeof mj.typesetPromise !== 'function') return;
		if (!/\$|\\\(|\\\[/.test(box.textContent)) return;
		mj.typesetPromise([box]).then(after, function () { /* 수식 처리 실패 — 글자 그대로 둠 */ });
	}

	function makeBox(g) {
		var box = doc.createElement('div');
		box.className = 'kr-en';
		box.lang = 'en';
		fill(box, g.units);
		box.style.left = (g.left - ox) + 'px';
		box.style.top = (g.top - oy) + 'px';
		box.style.width = g.width + 'px';
		layer.appendChild(box);
		g.box = box;
		fit(g);
		box.addEventListener('pointerenter', function (e) {
			setHotKo(g);
			if (e.pointerType === 'mouse' && g.clip) openBox(g);
		});
		box.addEventListener('pointerleave', function (e) {
			setHotKo(null);
			if (e.pointerType === 'mouse' && !g.pinned) closeBox(g);
		});
		box.addEventListener('click', function (e) {
			if (!g.clip || e.target.closest('a')) return;
			if (g.pinned) { g.pinned = false; closeBox(g); } else { g.pinned = true; openBox(g); }
		});
		typeset(box, function () {
			delete fitCache[g.key];
			if (g.box === box && !box.classList.contains('kr-open')) fit(g);
		});
	}

	function dropBox(g) {
		if (g.box) g.box.remove();
		g.box = null;
		g.pinned = false;
		if (hot === g) setHotKo(null);
	}

	function heightAt(box, f) {
		box.style.fontSize = f + 'px';
		return box.offsetHeight;
	}

	// 상자 높이가 허용 높이 안에 들도록 글자 크기를 정한다(음수 = 하한에서도 넘쳐 잘림).
	function fit(g) {
		var box = g.box, maxH = g.maxH;
		g.key = g.units.map(function (u) { return u.id; }).join(' ') + '|' + g.width + '|' + maxH + '|' + base;
		box.classList.remove('kr-clip');
		box.style.height = '';
		var f = fitCache[g.key];
		if (f == null) {
			f = base;
			if (heightAt(box, base) > maxH) {
				if (heightAt(box, MIN_FONT) > maxH) {
					f = -MIN_FONT;
				} else {
					var lo = MIN_FONT, hi = base;
					while (hi - lo > 0.2) {
						var mid = (lo + hi) / 2;
						if (heightAt(box, mid) <= maxH) lo = mid; else hi = mid;
					}
					f = Math.floor(lo * 10) / 10;
				}
			}
			fitCache[g.key] = f;
		}
		g.clip = f < 0;
		g.font = Math.abs(f);
		box.style.fontSize = g.font + 'px';
		if (g.clip) {
			box.style.height = maxH + 'px';
			box.classList.add('kr-clip');
		}
	}

	function openBox(g) {
		var box = g.box;
		if (!box) return;
		var vw = de.clientWidth, vh = window.innerHeight;
		var w = Math.max(g.width, Math.min(OPEN_W, vw - 2 * EDGE));
		box.classList.add('kr-open');
		box.style.height = '';
		box.style.fontSize = base + 'px';
		box.style.width = w + 'px';
		box.style.left = (viewRight - w - ox) + 'px';
		var topV = g.top - window.pageYOffset;
		box.style.maxHeight = Math.max(160, Math.floor(vh - Math.max(topV, 0) - EDGE)) + 'px';
	}

	function closeBox(g) {
		var box = g.box;
		if (!box || !box.classList.contains('kr-open')) return;
		box.classList.remove('kr-open');
		box.style.maxHeight = '';
		box.style.width = g.width + 'px';
		box.style.left = (g.left - ox) + 'px';
		fit(g);
	}

	function closeAll() {
		hidePop();
		setHotKo(null);
		for (var i = 0; i < groups.length; i++) dropBox(groups[i]);
	}

	// 상자를 가리키면 그 한글 문단에 outline — outline은 배치에 영향이 없다.
	function setHotKo(g) {
		if (hot === g) return;
		if (hot) {
			if (hot.box) hot.box.classList.remove('kr-hot');
			if (hotOutline) {
				for (var i = 0; i < hotOutline.length; i++) {
					hotOutline[i][0].style.outline = hotOutline[i][1];
					hotOutline[i][0].style.outlineOffset = hotOutline[i][2];
				}
			}
		}
		hot = g;
		hotOutline = null;
		if (!g) return;
		if (g.box) g.box.classList.add('kr-hot');
		hotOutline = [];
		for (var k = 0; k < g.units.length; k++) {
			var el = g.units[k].el;
			if (!el) continue;
			hotOutline.push([el, el.style.outline, el.style.outlineOffset]);
			el.style.outline = '1px dashed rgba(49, 130, 206, .55)';
			el.style.outlineOffset = '2px';
		}
	}

	// ------------------------------------------------------------ 좁은 화면 — 떠 있는 상자

	function hitUnit(target, x, y) {
		if (!target || target.nodeType !== 1 || (layer && layer.contains(target))) return null;
		var p = target.closest('[data-kr-u]');
		if (p && elUnit.has(p)) return elUnit.get(p);
		for (var n = target; n && n !== de; n = n.parentElement) {
			var list = tParents.get(n);
			if (!list) continue;
			for (var i = 0; i < list.length; i++) {
				var rs = list[i].range.getClientRects();
				for (var k = 0; k < rs.length; k++) {
					var r = rs[k];
					if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return list[i];
				}
			}
		}
		return null;
	}

	function showPop(g, x, y) {
		clearTimeout(showTimer);
		clearTimeout(hideTimer);
		if (!pop) {
			pop = doc.createElement('div');
			pop.className = 'kr-pop';
			pop.lang = 'en';
		}
		pop.textContent = '';
		fill(pop, g.units);
		popFor = g;
		var sx = window.pageXOffset, sy = window.pageYOffset;
		var vw = de.clientWidth, vh = window.innerHeight;
		var w = Math.min(OPEN_W, vw - 2 * EDGE);
		pop.style.width = w + 'px';
		pop.style.fontSize = base + 'px';
		pop.style.maxHeight = Math.round(vh * 0.6) + 'px';
		pop.style.left = '0px';
		pop.style.top = '0px';
		if (!pop.parentNode) layer.appendChild(pop);
		var h = pop.offsetHeight;
		var r = null;
		for (var i = 0; i < g.units.length; i++) {
			var q = unitRect(g.units[i]);
			r = r ? { left: Math.min(r.left, q.left), top: Math.min(r.top, q.top), bottom: Math.max(r.bottom, q.bottom) } : q;
		}
		var left = clamp(r.left, EDGE, vw - EDGE - w);
		var top;
		if (r.bottom >= 0 && r.bottom + 6 + h <= vh - EDGE) top = r.bottom + 6;
		else if (r.top <= vh && r.top - 6 - h >= EDGE) top = r.top - 6 - h;
		else if (y + 18 + h <= vh - EDGE) top = y + 18;
		else top = Math.max(EDGE, y - 18 - h);
		pop.style.left = (left + sx - ox) + 'px';
		pop.style.top = (top + sy - oy) + 'px';
		typeset(pop, function () {});
	}

	function hidePop() {
		clearTimeout(showTimer);
		clearTimeout(hideTimer);
		if (pop && pop.parentNode) pop.remove();
		popFor = null;
		popPinned = false;
	}

	function onPointerMove(e) {
		if (!on || e.pointerType !== 'mouse') return;
		lastMove = e;
		if (moveFrame) return;
		moveFrame = requestAnimationFrame(function () {
			moveFrame = 0;
			var ev = lastMove;
			if (!on || !ev) return;
			var t = ev.target;
			if (pop && pop.contains(t)) { clearTimeout(hideTimer); return; }
			if (layer.contains(t)) return;  // 여백 상자 위 — 상자 쪽 이벤트가 처리
			var u = hitUnit(t, ev.clientX, ev.clientY);
			var g = u && u.group;
			if (g && g.mode === 'side') setHotKo(g);
			else if (!hot || !hot.box || !hot.box.matches(':hover')) setHotKo(null);
			if (g !== popMuted) popMuted = null;
			if (g && g.mode === 'pop' && g !== popMuted && !defOpen) {
				clearTimeout(hideTimer);
				if (popFor !== g && !popPinned) {
					clearTimeout(showTimer);
					var x = ev.clientX, y = ev.clientY;
					showTimer = setTimeout(function () { if (on) showPop(g, x, y); }, 150);
				}
			} else {
				clearTimeout(showTimer);
				if (popFor && !popPinned) {
					clearTimeout(hideTimer);
					hideTimer = setTimeout(hidePop, 250);
				}
			}
		});
	}

	function onClick(e) {
		if (!on) return;
		var t = e.target;
		// 식별자 정의 팝업이 맡은 클릭(식별자를 누름) — 영문 상자는 띄우지 않고, 마우스가 그 단위를 떠날 때까지 가리키기로도 띄우지 않는다.
		if (e.krDef) {
			hidePop();
			var hu = hitUnit(t, e.clientX, e.clientY);
			popMuted = hu && hu.group;
			return;
		}
		if (t === btn || btn.contains(t)) return;
		if (pop && pop.contains(t)) return;
		if (layer && layer.contains(t)) return;
		// 펼쳐 고정한 여백 상자는 다른 곳을 누르면 닫는다.
		for (var i = 0; i < groups.length; i++) {
			if (groups[i].pinned) { groups[i].pinned = false; closeBox(groups[i]); }
		}
		if (t.closest && t.closest('a, button, input, select, textarea, summary, label')) return;
		var sel = window.getSelection && String(window.getSelection());
		if (sel) return;  // 글자를 고르는 중
		var u = hitUnit(t, e.clientX, e.clientY);
		var g = u && u.group;
		if (g && g.mode === 'pop') {
			if (popFor === g && popPinned) { hidePop(); popMuted = g; return; }
			showPop(g, e.clientX, e.clientY);
			popPinned = true;
			popMuted = null;
		} else if (popFor) {
			hidePop();
		}
	}

	function onKey(e) {
		if (!on || e.key !== 'Escape') return;
		popMuted = popFor;
		hidePop();
		for (var i = 0; i < groups.length; i++) {
			if (groups[i].box) { groups[i].pinned = false; closeBox(groups[i]); }
		}
	}

	// ------------------------------------------------------------ 켜기·끄기

	function onResize() { schedule(true); }

	function connect() {
		if (!units) units = collect();
		if (!layer) {
			layer = doc.createElement('div');
			layer.id = 'kr-bi-layer';
		}
		window.KR_UI().appendChild(layer);
		layout();
		io = new IntersectionObserver(function (entries) {
			for (var i = 0; i < entries.length; i++) {
				var list = targetUnits.get(entries[i].target) || [];
				for (var k = 0; k < list.length; k++) list[k].near = entries[i].isIntersecting;
			}
			schedule(false);
		}, { rootMargin: NEAR });
		targetUnits.forEach(function (_, target) { io.observe(target); });
		// 본문 크기 변화(이미지·글꼴·수식 로드, 접힌 절 펼침) — 상자 층은 흐름 밖이라 본문 크기에 들지 않음
		if (window.ResizeObserver) {
			ro = new ResizeObserver(function () { schedule(true); });
			ro.observe(body);
		}
		// 목차 사이드바 접힘·펼침은 body class로 바뀌고 본문 크기는 그대로일 수 있어 따로 본다.
		mo = new MutationObserver(function () { schedule(true); });
		mo.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
		window.addEventListener('resize', onResize);
		render();
	}

	function disconnect() {
		if (frame) { cancelAnimationFrame(frame); frame = 0; }
		if (io) io.disconnect();
		if (ro) ro.disconnect();
		if (mo) mo.disconnect();
		io = ro = mo = null;
		window.removeEventListener('resize', onResize);
		closeAll();
		groups = [];
		if (layer && layer.parentNode) layer.remove();
	}

	// 오른쪽 여백 규약(머리 주석) — 켤 때 호출 관계·코멘트가 먼저 물러나도록 kr-margin-on을 보낸 뒤 상자를 놓는다.
	function setOn(v) {
		on = v;
		btn.setAttribute('aria-pressed', v ? 'true' : 'false');
		writeStore(v);
		if (v) {
			doc.dispatchEvent(new CustomEvent('kr-margin-on', { detail: { by: MARGIN } }));
			connect();
		} else {
			disconnect();
		}
	}

	// 호출 관계나 코멘트가 켜짐 — 끄고 기억한 상태도 끈다. 영어 상태에서 쉬는 동안이면 되살릴 상태(resumeOn)를 지워, 그 사이
	// 다른 장치가 켜졌으면 한글로 돌아와도 영문 병기를 되살리지 않는다.
	function onMargin(e) {
		if (!e.detail || e.detail.by === MARGIN) return;
		resumeOn = false;
		if (on) setOn(false); else writeStore(false);
	}

	// 한/영 전환의 영어 상태 — 본문이 이미 원문이라 영문 상자가 뜻이 없다. 버튼을 막고 상자를 걷되 기억한 상태는 그대로
	// 두었다가, 한글로 돌아오면 이전 상태(켜짐·꺼짐)를 되살린다. 그 사이 다른 여백 장치가 켜졌으면 onMargin이 되살릴 상태를
	// 지워 되살리지 않는다(되살아난 영문 병기가 사용자가 켠 장치를 끄지 않게).
	var TITLE = '영문 병기 — 한글 문단 옆에 영문 원문을 보입니다';
	var suspended = false, resumeOn = false;

	function suspend(v) {
		if (v === suspended) return;
		suspended = v;
		btn.disabled = v;
		if (v) {
			resumeOn = on;
			if (on) {
				on = false;
				btn.setAttribute('aria-pressed', 'false');
				disconnect();
			}
			btn.title = '영문 병기 — 영어 원문을 보는 동안은 쓰지 않습니다';
			return;
		}
		btn.title = TITLE;
		// 맨 텍스트 단위의 Range를 주석 짝 사이로 다시 맞춘다(내용이 바뀐 뒤라 확실히 하려고).
		if (units) {
			for (var i = 0; i < units.length; i++) {
				var u = units[i];
				if (u.range && u.close && u.close.parentNode) {
					u.range.setStartAfter(u.node);
					u.range.setEndBefore(u.close);
				}
			}
		}
		if (resumeOn) setOn(true);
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

	function init() {
		btn = doc.createElement('button');
		btn.type = 'button';
		btn.id = 'kr-bi-toggle';
		btn.setAttribute('aria-pressed', 'false');
		btn.title = TITLE;
		btn.innerHTML = '영문 병기<span class="kr-bi-mode">가리키면 표시</span>';
		btn.addEventListener('click', function () { if (!suspended) setOn(!on); });
		toolbar().appendChild(btn);
		doc.addEventListener('pointermove', onPointerMove, { passive: true });
		doc.addEventListener('click', onClick);
		doc.addEventListener('keydown', onKey);
		doc.addEventListener('kr-def-open', function () { defOpen = true; hidePop(); });
		doc.addEventListener('kr-def-close', function () { defOpen = false; });
		doc.addEventListener('kr-lang', function (e) { suspend(e.detail.lang === 'en'); });
		doc.addEventListener('kr-margin-on', onMargin);
		if (window.KR_LANG && window.KR_LANG.lang === 'en') {
			suspend(true);
			resumeOn = readStore();
		} else if (readStore()) {
			setOn(true);
		}
	}

	init();
})();

/* 식별자 색 — 번역된 단위 안의 식별자와 코드 블록·신택스 테이블의 식별자를 종류별 색으로 칠한다(코덱 공용).
 *
 * 종류와 색(bilingual.css)
 *   함수   #8a4f00  코드에서 이름 바로 뒤(공백 허용)에 "("가 오는 이름 — 정의·호출, 수학 함수(Min·Clip3 …), 신택스 구조
 *                   (frame_header_obu( ) …), 서술자(NS( n ) …)가 모두 든다.
 *   상수   #005f8a  대문자·숫자·밑줄로만 된 두 글자 이상의 이름(OBU_MSDO, NONE, NEWMV …). 단 코드에서 값을 받는 이름(A·T·VBI
 *                   처럼 "X = …"·"X[ i ] = …"·"X++"의 왼쪽에 오는 것)은 변수다.
 *   변수   #0077aa  그 밖의 식별자 전부(신택스 요소 이름 포함) — 코드 블록의 원래 식별자 색(c-[n])과 같다.
 *   if·for·while·return 같은 예약어와 주석은 칠하지 않는다.
 * 코드 — 이름이 함수인지는 그 자리로 정한다. 같은 이름이 어떤 곳에서는 지역 변수이고 다른 곳에서는 함수 호출인 일이 있어서다
 *   (min = …·min( a, b ), diag = …·diag( … ), L[ i ][ j ]·L( bits )). 대문자 상수 꼴에 밑줄이 든 이름(AUX_LAYER 등)은
 *   뒤에 "("가 와도 상수다 — 이 꼴의 함수는 없고, 값 표기("AUX_LAYER (1)")에서 괄호가 뒤따른다.
 *   토큰이 있는 코드 블록(pre.highlight의 <c- n> 등 이름 토큰)은 함수·상수 토큰에 class(kr-fn·kr-const)를 단다 — 변수 토큰은
 *   원래 색 그대로이고, 정의 팝업이 코드 블록을 복제하면 class도 함께 복제되어 같은 색이 된다. 토큰이 없는 코드(신택스 테이블의
 *   이름·코드 칸 th.sdl-syntax-name·td.sdl-code·td.sdl-var-with-descriptor, 토큰 없는 pre.highlight)는 글자를 낱말로 나눠
 *   kr-code-var·kr-code-fn·kr-code-const 하이라이트로 칠한다. 블록 주석은 신택스 테이블의 여러 칸에 걸치므로 표 단위로 이어서
 *   본다. 서술자 칸(td.sdl-descriptor — f(1)·su(1+n) 등)과 토큰 없는 맨 pre(값 표·예시 설명)는 칠하지 않는다.
 * 본문 — 번역 단위 안에서 식별자로 보는 낱말은 아래 둘이고, 종류는 이름으로 정한다: 코드에서 함수 자리가 변수 자리보다
 *   적지 않은 이름은 함수(Min·Max·Round2 …; min·max·diag처럼 주로 지역 변수로 쓰이는 이름은 변수), 그 밖은 상수 꼴이면 상수,
 *   아니면 변수. 하이라이트는 kr-ident(변수)·kr-ident-fn·kr-ident-const.
 *   꼴   밑줄이 있거나(film_grain_params_present, OBU_MSDO), 소문자 뒤에 대문자가 오거나(isCompound),
 *        대문자가 둘 이상이면서 소문자가 섞였거나(NumSamples, OutY), 소문자와 숫자가 섞인 낱말(w8, x64).
 *   코드 그 밖의 낱말(count, idx, NONE, NEWMV …)은 이 문서의 코드 블록에 이름 토큰으로 나오는 것과, 토큰 없는 코드
 *        (신택스 테이블의 이름·코드 칸, 토큰 없는 pre.highlight)에 나오는 상수 꼴 낱말(대문자·숫자로만 된 두 글자 이상 —
 *        AV1의 NEWMV·SIMPLE처럼 토큰 없는 코드에만 나오는 상수)만. 토큰 없는 코드의 소문자가 든 낱말은 넣지 않는다 —
 *        코드를 칠하려고 나눈 낱말이라 본문에 색을 퍼뜨리면 안 된다. 단 번역문이 영어로 둔 용어의 낱말(window.KR_KEEP —
 *        spec_kr.py build가 용어집에서 뽑아 영문 데이터 파일에 적음)은 뺀다(mode info의 mode, atlas segment의 segment,
 *        약어 OBMC 등).
 *   영어로 둔 용어(film grain, temporal unit …)와 약어(OBU, TIP …)는 칠하지 않는다.
 *   입력·출력 선언 이름은 위 판별·종류와 무관하게 변수다 — 프로세스가 입력·출력으로 내놓는 이름은 KR_KEEP 낱말(mode,
 *        weight …)이거나 한 글자이거나 코드에서 함수로도 불려도 그 자리에서는 변수이기 때문이다. 자리는 머리 문단
 *        ("…의 입력은/출력은 다음과 같다:" — 앞에 다른 문장이 붙어도 됨) 바로 다음 목록의 직속 항목과, 한 줄짜리 입력·출력
 *        문장("이 프로세스의 출력은 … 변수 posValid이다.") 단위다. 자리 판정은 단위의 영문 원문(KR_EN)으로 하므로 한/영
 *        상태와 무관하다. 이름은 도입 낱말(변수·배열·크기·세기·방향·모션 벡터 / variable(s)·array(s)·motion vector·
 *        a·an 뒤의 size·strength·direction) 바로 뒤의 이름과 그에 및·와·과·쉼표(and·쉼표)로 이어진 이름들, 그리고
 *        "pred라는 이름의"·"named pred"다(declIn). 항목 설명 속의 다른 낱말(CurrFrame[ plane ]의 plane, warp, TIP …)은
 *        그대로 둔다.
 *   한/영 전환의 영어 상태에서는 꼴로 알 수 있는 낱말과, 코드 그 밖의 낱말 가운데 종류가 상수인 것(LOCALWARP, NONE, NEWMV …)만
 *   칠한다 — 코드 집합에만 기대는 낱말은 영어 문장의 일반 낱말(count, mode, left …)과 겹치지만, 상수는 대문자·숫자로만 된 두
 *   글자 이상이라 겹치지 않는다(대문자 약어는 KR_KEEP으로 빠지고, 한 글자 대문자 A·T는 상수 꼴이 아님).
 *   그래서 상수는 두 상태에서 같은 자리가 칠해진다. 입력·출력 선언 이름은 영어 상태에서도 변수로 칠한다.
 *   전환할 때마다 문서의 번역 단위를 다시 칠한다(코드는 전환과 무관해 그대로 둔다). 링크 글자와 Note 머리(.marker)는 제 색을
 *   두려고 뺀다.
 * CSS Custom Highlight API(`CSS.highlights`)로 칠한다 — 글자 구간(Range)에 색만 입히고 토큰에는 class만 달므로 DOM 구조와
 * 배치가 그대로다. 하이라이트는 글자색만 주고 찾기·정의 표시·호출 자리 하이라이트는 바탕색만 주므로 겹쳐도 둘 다 보인다.
 * 이 API가 없는 브라우저에서는 아무것도 칠하지 않는다(코드 블록은 원래 색).
 * 화면 근처만 등록 — 문서의 구간은 모두 만들어 두되 하이라이트에는 화면 위아래 NEAR 화면 높이 안의 것만 넣는다. Chrome은 문서의
 *   DOM이나 스타일이 조금이라도 바뀐 프레임마다(가리킨 식별자 표시, 커서 모양, 코멘트 상자 짚기, 링크 :hover 등) 등록된 구간을
 *   모두 다시 맞추는데, 그 시간이 구간 수에 비례해 AV2 전부(약 2만 개)를 넣으면 그런 프레임 하나가 수십 ms 걸리고 마우스를 본문
 *   위에 둔 채 스크롤하면 버벅인다. 구간은 그것을 품은 블록(문단·목록 항목·표 행·코드 블록 등)별로 묶어 블록의 문서 좌표로
 *   고른다. 스크롤해 화면이 고른 범위의 가장자리(BAND 화면 높이 안쪽)에 다가가면 다시 고르고(스크롤 이벤트 안에서 고르므로
 *   새로 들어온 글자가 칠해지기 전에 그려지지 않음), 창 크기·본문 크기(이미지·글꼴·수식 로드, 장 접기, 한/영 전환)가 바뀌면
 *   블록 좌표를 다시 잰다. 인쇄할 때는 모두 넣었다가 끝나면 되돌린다. 정의 팝업·코멘트 상자의 복제본에 칠하는 구간(paint의
 *   out)은 고르지 않고 바로 넣는다. 식별자 찾기의 출현(kr-find)도 track으로 맡아 같은 블록 좌표 재기·같은 범위로 고른다(따로
 *   재지 않으므로 배치를 강제하는 횟수가 늘지 않음).
 * 확인용으로 window.KR_IDENT.stat에 이름 수·칠한 자리 수(ranges — 문서 전체, active — 지금 등록된 문서 구간)·시간·본문의
 * 입력·출력 선언 이름 자리 수(decl)를 둔다.
 */
(function () {
	'use strict';
	var doc = document, body = doc.body;
	if (!body || !window.CSS || !CSS.highlights || typeof Highlight !== 'function') return;
	var t0 = performance.now();

	var WORD = /[A-Za-z0-9_]+/g;  // 숫자로 시작하는 토막(8x8, 64x64)은 낱말로 보지 않는다
	var SHAPE = /_|[a-z][A-Z]|[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*[A-Z]|[A-Z]{2,}[a-z]|[a-z][0-9]|[0-9][a-z]/;
	var SKIP = 'a, .marker, script, style';
	var CODE_CELL = 'th.sdl-syntax-name, td.sdl-code, td.sdl-var-with-descriptor';
	var KEYWORD = /^(?:if|else|for|while|do|switch|case|default|break|continue|return|sizeof)$/;
	var CONST = /^[A-Z][A-Z0-9_]+$/;
	var CONST_US = /^[A-Z][A-Z0-9]*_[A-Z0-9_]*$/;
	// 값을 받는 자리 — 이름(과 첨자) 뒤에 대입 연산자나 ++·--가 온다
	var ASSIGN = /^[ \t]*(?:\[[^\[\]\n]*(?:\[[^\[\]\n]*\][^\[\]\n]*)*\][ \t]*)*(?:(?:[-+*\/%&|^]|<<|>>)?=(?!=)|\+\+|--)/;

	var HB = { 'var': new Highlight(), fn: new Highlight(), 'const': new Highlight() };  // 번역 단위
	var HC = { 'var': new Highlight(), fn: new Highlight(), 'const': new Highlight() };  // 토큰 없는 코드
	var stat = { ms: 0, codeMs: 0, bodyMs: 0, decl: 0, names: { fn: 0, 'const': 0, 'var': 0 }, tokens: { fn: 0, 'const': 0, 'var': 0 },
		ranges: { body: 0, code: 0 }, active: 0, picks: 0, measureMs: 0 };

	// ------------------------------------------------------------ 화면 근처만 등록
	var NEAR = 1.5;   // 화면 위아래로 이만큼(화면 높이 배수) 안의 블록의 구간을 등록한다
	var BAND = 0.5;   // 화면이 등록 범위 가장자리에서 이만큼(화면 높이 배수) 안쪽으로 다가가면 다시 고른다
	var ANCHOR = 'p, li, tr, pre, dd, dt, figcaption, caption, h1, h2, h3, h4, h5, h6, div';
	// 모음 — m: 묶음 블록 → 묶음 { a: 블록, list: [하이라이트, 구간, …], top, bottom, on, s: 모음, pin }, active: 지금 등록된 구간 수,
	// all: 인쇄 때 모두 넣음, make: 묶음이 처음 등록될 때 list를 만드는 함수(맡긴 모음). 식별자 색의 본문·코드 모음과 다른 장치가
	// 맡긴 모음(track)을 같은 블록 좌표·같은 범위로 고른다.
	var setB = { m: new Map(), active: 0, all: true }, setC = { m: new Map(), active: 0, all: true };
	var sets = [setB, setC];
	var lastP = null, lastA = null;
	var winLo = 0, winHi = -1, printing = false, measureFrame = 0;

	function stash(s, t, h, r) {
		var p = t.parentNode;
		if (p !== lastP) { lastP = p; lastA = (p.closest && p.closest(ANCHOR)) || p; }
		var g = s.m.get(lastA);
		if (!g) { g = { a: lastA, list: [], top: NaN, bottom: NaN, on: false, s: s, pin: false }; s.m.set(lastA, g); }
		g.list.push(h, r);
	}

	function setOn(g, v) {
		if (g.on === v) return;
		g.on = v;
		var l = g.list || (g.list = g.s.make(g.items)), i;
		if (v) for (i = 0; i < l.length; i += 2) l[i].add(l[i + 1]);
		else for (i = 0; i < l.length; i += 2) l[i]['delete'](l[i + 1]);
		g.s.active += v ? l.length / 2 : -l.length / 2;
	}

	function measureIn(s, sy) {
		s.m.forEach(function (g) {
			var r = g.a.getBoundingClientRect();
			if (!r.width && !r.height) { g.top = g.bottom = NaN; return; }
			g.top = r.top + sy;
			g.bottom = r.bottom + sy;
		});
	}

	// 블록 좌표를 다시 재고 고른다
	function measure() {
		measureFrame = 0;
		var t = performance.now(), sy = window.pageYOffset;
		for (var i = 0; i < sets.length; i++) measureIn(sets[i], sy);
		stat.measureMs = Math.round((performance.now() - t) * 10) / 10;
		pick(true);
	}

	function remeasure() {
		if (!measureFrame) measureFrame = requestAnimationFrame(measure);
	}

	function pickIn(s, lo, hi) {
		var all = printing && s.all;
		s.m.forEach(function (g) { setOn(g, all || g.pin || (g.bottom >= lo && g.top <= hi)); });
	}

	function pick(force) {
		var sy = window.pageYOffset, vh = window.innerHeight || doc.documentElement.clientHeight;
		if (!force && !printing && sy - BAND * vh >= winLo && sy + vh + BAND * vh <= winHi) return;
		winLo = sy - NEAR * vh;
		winHi = sy + vh + NEAR * vh;
		for (var i = 0; i < sets.length; i++) pickIn(sets[i], winLo, winHi);
		stat.active = setB.active + setC.active;
		stat.picks++;
	}

	function dropAll(s) {
		s.m.forEach(function (g) { setOn(g, false); });
		s.m.clear();
		stat.active = setB.active + setC.active;
		lastP = lastA = null;
	}

	// 다른 장치가 맡기는 모음 — nodes[i]는 i번째 자리의 글자 노드(문서 순서), make(자리 번호 목록)는 그 자리들의
	// [하이라이트, 구간, …]을 낸다(묶음이 처음 등록될 때 부름). pin 선택자 안의 블록(안에서 스크롤하는 층)은 늘 넣는다.
	// 인쇄 때도 모두 넣지 않고 화면 근처만 둔다. 맡긴 즉시 블록 좌표를 재고 지금 범위로 고른다.
	function track(nodes, make, pin) {
		var s = { m: new Map(), active: 0, all: false, make: make }, lp = null, la = null, g, p;
		for (var i = 0; i < nodes.length; i++) {
			p = nodes[i].parentNode;
			if (p !== lp) { lp = p; la = (p.closest && p.closest(ANCHOR)) || p; }
			g = s.m.get(la);
			if (!g) {
				g = { a: la, list: null, items: [], top: NaN, bottom: NaN, on: false, s: s, pin: !!(pin && la.closest && la.closest(pin)) };
				s.m.set(la, g);
			}
			g.items.push(i);
		}
		sets.push(s);
		measureIn(s, window.pageYOffset);
		pickIn(s, winLo, winHi);
		return s;
	}

	// 모음을 고르기에서 뗀다 — 등록한 구간은 빼지 않으므로 장치가 자기 하이라이트를 비운다.
	function untrack(s) {
		var k = sets.indexOf(s);
		if (k >= 0) sets.splice(k, 1);
	}

	// 글자 구간 — StaticRange를 쓴다. 문서는 살아 있는 Range를 모두 들고 있다가 DOM이 바뀔 때마다 하나하나 고치므로, 수천 개를
	// 등록해 두면 한/영 전환처럼 노드를 많이 바꾸는 일이 몇 배 느려진다. 칠한 글자 노드는 바뀌지 않고, 내용이 바뀌면 다시 칠한다.
	var mkRange = typeof StaticRange === 'function'
		? function (t, a, b) { return new StaticRange({ startContainer: t, startOffset: a, endContainer: t, endOffset: b }); }
		: function (t, a, b) { var r = doc.createRange(); r.setStart(t, a); r.setEnd(t, b); return r; };

	// ------------------------------------------------------------ 코드의 이름

	// 이름 토큰 — <c- n>·<c- nf>·<c- vi> 등 속성 이름이 n·v로 시작하는 토큰
	function nameTok(el) {
		if (el.localName !== 'c-') return false;
		for (var k = 0; k < el.attributes.length; k++) {
			var c = el.attributes[k].name.charAt(0);
			if (c === 'n' || c === 'v') return true;
		}
		return false;
	}

	var codeNames = new Set(), fnSites = new Map(), varSites = new Map(), assigned = new Set();
	var toks = [], words = [];
	function count(m, w) { m.set(w, (m.get(w) || 0) + 1); }
	function isCall(w, call) { return call && !CONST_US.test(w); }

	// 토큰 뒤 같은 줄의 글자(대입 판정용, 최대 120자)
	function tokAfter(el) {
		var s = '';
		for (var n = el.nextSibling; n && s.length < 120; n = n.nextSibling) {
			var d = n.textContent, k = d.indexOf('\n');
			if (k >= 0) return s + d.slice(0, k);
			s += d;
		}
		return s;
	}

	// 토큰 뒤 첫 글자가 "("인가(공백 토막은 건너뜀)
	function tokCall(el) {
		for (var n = el.nextSibling; n; n = n.nextSibling) {
			var d = n.textContent;
			for (var i = 0; i < d.length; i++) {
				var ch = d.charAt(i);
				if (ch === ' ' || ch === '\t') continue;
				return ch === '(';
			}
		}
		return false;
	}

	function scanTokens(pre) {
		for (var el = pre.firstElementChild; el; el = el.nextElementSibling) {
			if (!nameTok(el)) continue;
			var w = el.textContent;
			codeNames.add(w);
			var call = tokCall(el);
			count(isCall(w, call) ? fnSites : varSites, w);
			if (CONST.test(w) && ASSIGN.test(tokAfter(el))) assigned.add(w);
			toks.push({ el: el, w: w, call: call });
		}
	}

	// 토큰 없는 코드의 글자 노드 하나 — 주석(/* … */, // …)을 건너뛰며 낱말마다 fn(t, a, b, w, call)을 부른다.
	// st.c는 앞 노드에서 이어지는 블록 주석 안인가(신택스 테이블의 주석은 여러 칸에 걸침).
	function codeWords(t, st, fn) {
		var s = t.data, n = s.length, i = 0;
		while (i < n) {
			if (st.c) {
				var e = s.indexOf('*/', i);
				if (e < 0) return;
				st.c = false;
				i = e + 2;
				continue;
			}
			var a = s.indexOf('/*', i), b = s.indexOf('//', i), end = n, kind = 0;
			if (a >= 0 && (b < 0 || a < b)) { end = a; kind = 1; } else if (b >= 0) { end = b; kind = 2; }
			WORD.lastIndex = i;
			var m;
			while ((m = WORD.exec(s)) && m.index < end) {
				var w = m[0];
				if (!/^[A-Za-z_]/.test(w) || KEYWORD.test(w)) continue;
				var j = m.index + w.length;
				while (j < n && (s.charAt(j) === ' ' || s.charAt(j) === '\t')) j++;
				fn(t, m.index, m.index + w.length, w, s.charAt(j) === '(');
			}
			if (kind === 1) { st.c = true; i = end + 2; }
			else if (kind === 2) { var nl = s.indexOf('\n', end); if (nl < 0) return; i = nl; }
			else return;
		}
	}

	function eachText(el, fn) {
		var w = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), t;
		while ((t = w.nextNode())) fn(t);
	}

	// root 안(root 자신 포함)의 토큰 없는 코드 그릇을 문서 순서로 — [그릇, 주석 상태]. 신택스 테이블의 칸들은 상태를 함께 쓴다.
	function codeBoxes(root) {
		var out = [], i, k, st;
		var sel = 'pre.highlight, table.sdl-syntax-table';
		var list = [].slice.call(root.querySelectorAll(sel));
		if (root.nodeType === 1 && root.matches(sel)) list.unshift(root);
		for (i = 0; i < list.length; i++) {
			var b = list[i];
			if (b.tagName === 'PRE') {
				if (!b.querySelector(':scope > c-')) out.push([b, { c: false }]);
				continue;
			}
			var cells = b.querySelectorAll(CODE_CELL);
			st = { c: false };
			for (k = 0; k < cells.length; k++) out.push([cells[k], st]);
		}
		return out;
	}

	function scanCode() {
		var pres = doc.querySelectorAll('pre.highlight'), i;
		for (i = 0; i < pres.length; i++) scanTokens(pres[i]);
		var boxes = codeBoxes(body);
		// 토큰 없는 코드의 낱말은 상수 꼴(NEWMV …)만 코드 이름 집합에 넣는다 — 이 코드에서는 낱말을 토큰처럼 가를 수 없어 일반
		// 낱말이 본문에 색을 퍼뜨리지 않게 하고, 상수는 대문자·숫자로만 되어 영어 낱말과 겹치지 않는다(약어는 KR_KEEP으로 빠짐).
		function site(t, a, b, w, call) {
			count(isCall(w, call) ? fnSites : varSites, w);
			if (CONST.test(w)) {
				codeNames.add(w);
				if (ASSIGN.test(t.data.slice(b, b + 120))) assigned.add(w);
			}
			words.push({ t: t, a: a, b: b, w: w, call: call });
		}
		for (i = 0; i < boxes.length; i++) {
			var st = boxes[i][1];
			eachText(boxes[i][0], function (t) { codeWords(t, st, site); });
		}
	}

	function isConst(w) { return CONST.test(w) && !assigned.has(w); }
	// 코드 자리의 종류 — 뒤에 "("가 오면 함수
	function siteKind(w, call) { return isCall(w, call) ? 'fn' : isConst(w) ? 'const' : 'var'; }
	// 본문 낱말의 종류 — 이름으로 정한다
	function kind(w) {
		var f = fnSites.get(w) || 0;
		if (f && f >= (varSites.get(w) || 0)) return 'fn';
		return isConst(w) ? 'const' : 'var';
	}

	function paintCode() {
		var i, k;
		for (i = 0; i < toks.length; i++) {
			k = siteKind(toks[i].w, toks[i].call);
			stat.tokens[k]++;
			if (k !== 'var') toks[i].el.classList.add(k === 'fn' ? 'kr-fn' : 'kr-const');
		}
		for (i = 0; i < words.length; i++) {
			var s = words[i];
			stash(setC, s.t, HC[siteKind(s.w, s.call)], mkRange(s.t, s.a, s.b));
		}
		stat.ranges.code = words.length;
		toks = words = null;
	}

	// root 안의 토큰 없는 코드를 칠한다(정의 팝업의 복제본) — 등록한 [하이라이트, Range]를 out에 넣는다.
	function paintCodeIn(root, out) {
		var boxes = codeBoxes(root);
		function site(t, a, b, w, call) {
			var h = HC[siteKind(w, call)], r = mkRange(t, a, b);
			h.add(r);
			out.push([h, r]);
		}
		for (var i = 0; i < boxes.length; i++) {
			var st = boxes[i][1];
			eachText(boxes[i][0], function (t) { codeWords(t, st, site); });
		}
	}

	// ------------------------------------------------------------ 번역 단위의 낱말

	var keep = new Set(window.KR_KEEP || []);
	// 한/영 전환의 영어 상태 — 원문 문장의 흔한 영어 낱말(count, mode, plane …)이 코드 식별자 집합과 겹치므로, 꼴로 알 수 있는
	// 낱말 말고는 코드 집합의 낱말 가운데 종류가 상수인 것(LOCALWARP, NONE …)만 칠한다. 상수는 대문자·숫자로만 된 두 글자
	// 이상이라 소문자가 든 영어 낱말과 겹치지 않고, 대문자 약어(OBU, DC …)는 KR_KEEP으로 빠지며, 한 글자 대문자(A, T …)는 상수
	// 꼴이 아니다. 대문자 약어의 복수형(OBUs, MVs)은 꼴에 걸려도 코드 식별자가 아니면 칠하지 않는다.
	var PLURAL = /^[A-Z][A-Z0-9]*s$/;
	var en = !!(window.KR_LANG && window.KR_LANG.lang === 'en');

	function isIdent(w) {
		if (SHAPE.test(w)) return !(en && PLURAL.test(w) && !codeNames.has(w));
		if (!codeNames.has(w) || keep.has(w)) return false;
		return !en || kind(w) === 'const';
	}

	// ------------------------------------------------------------ 입력·출력 선언 이름

	// 판정은 단위의 영문 원문(KR_EN)으로 하므로 한/영 상태와 무관하다. 머리 문단은 그 앞에 다른 문장이 붙어도 된다.
	var EN_SRC = window.KR_EN || {};
	var IO_HEAD = /(?:^|\.\s+)The (?:inputs?|outputs?) (?:to|of|from) this (?:process|filter|block) (?:is|are)(?: the variables)?:?\s*$/;
	var IO_SENT = /(?:^|\.\s+|\(\s*)The (?:inputs?|outputs?) (?:to|of|from) this (?:process|filter|block) (?:is|are)\s/;
	var D_NAME = /[A-Za-z_][A-Za-z0-9_]*(?![A-Za-z0-9_])/y;
	// 한글 — 도입 낱말 뒤의 이름과 및·와·과·쉼표로 이어진 이름들. 이름 사이에 괄호 풀이가 끼어도 된다. 마지막 이름 뒤가
	// 조사(에·의·를 …)이면 선언이 아니다(배열 OutY, OutU, OutV에 담긴 …). "pred라는 이름의"도 선언이다.
	var KO_INTRO = /(?:^|[^가-힣])(?:변수|배열|크기|세기|방향|모션 벡터)[ \t\n]+(?=[A-Za-z_])/g;
	var KO_JOIN = /(?:\([^()]*\))?(?:[ \t\n]*(?:와|과)[ \t\n]*|[ \t\n]+및[ \t\n]+|[ \t\n]*,[ \t\n]*)(?=[A-Za-z_])/y;
	var KO_END = /(?:\([^()]*\))?(?:$|[\s,.:;()]|이다|가다|이며|이고)/y;
	var KO_NAMED = /([A-Za-z_][A-Za-z0-9_]*)라는 이름의/g;
	// 영어 — 관사·is·are·and(또는 문단 첫머리) 뒤에 꾸밈말 네 낱말까지(length 2·8 by 8·2D·filter 등 — 기능어는 꾸밈말이
	// 아님), 도입 낱말, 이름. 관사 앞이 전치사이면 선언이 아니다(values in the array CurrFrame, data in arrays OutY — 한글 쪽의
	// 조사 규칙과 같은 자리). 이름은 영어 문장의 기능어가 아니어야 하고(the size of …, a filter strength between …), 이어지는
	// 이름 자리에서는 다음 선언의 도입 낱말도 아니어야 한다(the variable warpValid and variables alpha …).
	var EN_INTRO = /(?:^|(?<!\b(?:of|in|on|at|to|for|from|with|by|into)\s)\b(?:a|an|the|The|is|are|and)\s+)(?:\d+ by \d+\s+|(?!(?:of|in|on|at|to|for|from|with|by|into|the|a|an|and|or|is|are)\s)[\w-]+\s+){0,4}?(?:variables?|arrays?|motion vector|(?<=\ban?\s(?:\S+\s+){0,4})(?:size|strength|direction))\s+(?=[A-Za-z_])/g;
	var EN_JOIN = /(?:\s*,\s*(?:and\s+)?|\s+and\s+)(?=[A-Za-z_])/y;
	var EN_NAMED = /\bnamed\s+([A-Za-z_][A-Za-z0-9_]*)/g;
	var EN_STOP = /^(?:of|between|that|which|specifying|specifies|specify|containing|giving|representing|describing|indicating|proportional|equal|with|to|for|in|on|at|from|by|the|a|an|and|or|is|are|be|used|produced|level|named)$/;
	var EN_KW = /^(?:variables?|arrays?|size|strength|direction|named)$/;

	function enName(w, next) { return !EN_STOP.test(w) && !(next && EN_KW.test(w)); }

	// 글자 s에서 선언 이름의 자리 [[시작, 끝], …]를 찾는다(lang 'ko'·'en').
	function declIn(s, lang) {
		var out = [], m, list, i, at;
		var ko = lang !== 'en', intro = ko ? KO_INTRO : EN_INTRO, join = ko ? KO_JOIN : EN_JOIN;
		intro.lastIndex = 0;
		while ((m = intro.exec(s))) {
			at = intro.lastIndex;
			list = [];
			for (;;) {
				D_NAME.lastIndex = at;
				var n = D_NAME.exec(s);
				if (!n || (!ko && !enName(n[0]))) break;
				list.push([at, at + n[0].length]);
				at += n[0].length;
				join.lastIndex = at;
				var j = join.exec(s);
				if (!j) break;
				D_NAME.lastIndex = join.lastIndex;
				var nx = D_NAME.exec(s);
				if (!nx || (!ko && !enName(nx[0], true))) break;
				at = join.lastIndex;
			}
			if (!list.length) continue;
			if (ko) { KO_END.lastIndex = list[list.length - 1][1]; if (!KO_END.test(s)) continue; }
			for (i = 0; i < list.length; i++) out.push(list[i]);
		}
		var named = ko ? KO_NAMED : EN_NAMED;
		named.lastIndex = 0;
		while ((m = named.exec(s))) {
			at = ko ? m.index : m.index + m[0].length - m[1].length;
			if (ko || enName(m[1])) out.push([at, at + m[1].length]);
		}
		return out;
	}

	function enText(id) { return id && EN_SRC[id] != null ? EN_SRC[id].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() : ''; }

	// 글자 노드가 든 번역 단위의 id — 문단 단위(data-kr-u)나 같은 부모 아래 앞쪽의 여는 주석
	function unitOf(t) {
		for (var n = t; n && n !== body; n = n.parentNode) {
			if (n.nodeType === 1 && n.hasAttribute('data-kr-u')) return n.getAttribute('data-kr-u');
			for (var s = n.previousSibling; s; s = s.previousSibling) {
				if (s.nodeType !== 8) continue;
				if (s.data.lastIndexOf('kr-u:', 0) === 0) return s.data.slice(5);
				if (s.data === '/kr-u') break;
			}
		}
		return null;
	}

	// 입력·출력을 선언하는 자리인가 — 머리 문단 바로 다음 목록의 직속 항목이거나 한 줄짜리 입력·출력 문장 단위
	var itemMemo = new WeakMap(), sentMemo = new Map();
	function declScope(t) {
		var li = t.parentNode.closest('li');
		if (li) {
			var v = itemMemo.get(li);
			if (v === undefined) {
				var h = li.parentElement && li.parentElement.previousElementSibling;
				v = !!(h && h.hasAttribute('data-kr-u') && IO_HEAD.test(enText(h.getAttribute('data-kr-u'))));
				itemMemo.set(li, v);
			}
			if (v) return true;
		}
		var id = unitOf(t);
		if (!id) return false;
		if (!sentMemo.has(id)) { var e = enText(id); sentMemo.set(id, IO_SENT.test(e) && !IO_HEAD.test(e)); }
		return sentMemo.get(id);
	}

	var DECL_HINT = /변수|배열|크기|세기|방향|모션 벡터|라는 이름의|variable|array|size|strength|direction|motion vector|named/;

	// 글자 노드의 식별자를 칠한다 — out이 있으면 등록한 [하이라이트, Range]를 넣는다(복제본을 닫을 때 떼려고).
	// 입력·출력 선언 이름은 식별자 판별·종류와 무관하게 변수다.
	function paintText(t, out) {
		var p = t.parentNode;
		if (!p || p.nodeType !== 1 || p.closest(SKIP)) return;
		var s = t.data, m, decl = null;
		if (DECL_HINT.test(s) && declScope(t)) {
			var d = declIn(s, en ? 'en' : 'ko');
			if (d.length) { decl = new Set(); for (var k = 0; k < d.length; k++) decl.add(d[k][0]); }
		}
		WORD.lastIndex = 0;
		while ((m = WORD.exec(s))) {
			var dv = decl && decl.has(m.index);
			if (!dv && (!/^[A-Za-z_]/.test(m[0]) || !isIdent(m[0]))) continue;
			var h = dv ? HB['var'] : HB[kind(m[0])], r = mkRange(t, m.index, m.index + m[0].length);
			if (out) { h.add(r); out.push([h, r]); continue; }
			if (dv) stat.decl++;
			stash(setB, t, h, r);
			stat.ranges.body++;
		}
	}

	// 맨 텍스트 단위 — 주석 표지 <!--kr-u:id--> 와 <!--/kr-u--> 사이의 텍스트 노드
	function paintBetween(open, close) {
		var w = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT, null), t;
		w.currentNode = open;
		while ((t = w.nextNode())) {
			if (close.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) break;
			paintText(t);
		}
	}

	// 문서의 번역 단위를 모두 칠한다 — 한/영 전환으로 내용 노드가 바뀌면 옛 Range는 뜻을 잃으므로 비우고 다시 칠한다.
	function paintAll() {
		var b0 = performance.now();
		dropAll(setB);
		HB['var'].clear();
		HB.fn.clear();
		HB['const'].clear();
		stat.decl = 0;
		stat.ranges.body = 0;
		var els = doc.querySelectorAll('[data-kr-u]'), j;
		for (j = 0; j < els.length; j++) eachText(els[j], paintText);
		var cw = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT, null), c, open = null;
		while ((c = cw.nextNode())) {
			if (c.data.lastIndexOf('kr-u:', 0) === 0) open = c;
			else if (c.data === '/kr-u' && open) { paintBetween(open, c); open = null; }
		}
		stat.bodyMs = Math.round((performance.now() - b0) * 10) / 10;
	}

	var c0 = performance.now();
	scanCode();
	var seen = new Set();
	function countName(n, w) { if (!seen.has(w)) { seen.add(w); stat.names[kind(w)]++; } }
	fnSites.forEach(countName);
	varSites.forEach(countName);
	paintCode();
	stat.codeMs = Math.round((performance.now() - c0) * 10) / 10;
	paintAll();
	CSS.highlights.set('kr-ident', HB['var']);
	CSS.highlights.set('kr-ident-fn', HB.fn);
	CSS.highlights.set('kr-ident-const', HB['const']);
	CSS.highlights.set('kr-code-var', HC['var']);
	CSS.highlights.set('kr-code-fn', HC.fn);
	CSS.highlights.set('kr-code-const', HC['const']);
	measure();
	stat.ms = Math.round((performance.now() - t0) * 10) / 10;
	doc.addEventListener('kr-lang', function (e) { en = e.detail.lang === 'en'; paintAll(); measure(); });
	window.addEventListener('scroll', function () { pick(false); }, { passive: true });
	if (window.visualViewport) {
		visualViewport.addEventListener('scroll', function () { pick(false); });
		visualViewport.addEventListener('resize', function () { pick(true); });
	}
	window.addEventListener('resize', remeasure);
	window.addEventListener('load', remeasure);
	if (window.ResizeObserver) new ResizeObserver(remeasure).observe(body);
	window.addEventListener('beforeprint', function () { printing = true; pick(true); });
	window.addEventListener('afterprint', function () { printing = false; pick(true); });

	// 다른 장치가 쓰는 것 — 정의 팝업은 복제한 번역 단위를 paint로, 복제한 토큰 없는 코드를 paintCode로 칠하고 닫을 때
	// unpaint로 뗀다(지금 상태의 언어 규칙을 따름). 식별자 찾기는 언어와 무관한 판별(꼴 shape, 코드 식별자 code)을 쓰고, 번역
	// 단위 안의 코드 식별자는 지금 상태의 판별(isIdent)로 가린다 — 입력·출력 선언 이름이라는 것만으로는 찾기 대상이 되지 않는다. 식별자 찾기는 칠할 출현을 track으로 맡겨 화면 근처만
	// 등록하고, 배치를 바꾼 직후(접힌 곳을 편 뒤)에는 measure로 블록 좌표를 다시 잰다. decl(글자, 'ko'|'en')·declScope(글자 노드)는
	// 확인용이다.
	window.KR_IDENT = {
		isIdent: isIdent, kind: kind, skip: SKIP, range: mkRange, stat: stat, measure: measure,
		track: track, untrack: untrack,
		highlights: { body: HB, code: HC },
		paint: paintText,
		paintCode: paintCodeIn,
		unpaint: function (out) { for (var i = 0; i < out.length; i++) out[i][0]['delete'](out[i][1]); out.length = 0; },
		decl: declIn, declScope: declScope,
		shape: function (w) { return SHAPE.test(w); },
		code: function (w) { return codeNames.has(w) && !keep.has(w); }
	};
})();

/* 목차 접기 — 하위 항목이 있는 목차 줄의 번호 왼쪽에 접기 단추를 달아 하위 목차를 접고 편다.
 *
 * 처음 상태는 window.KR_TOC_FOLD = { sections: [장 번호…], from: 장 번호, depth: 깊이 }가 정한다(spec_kr.py build가
 * config.json의 toc_fold를 영문 데이터 파일에 적음) — sections의 장과, from부터 그 뒤의 최상위 항목, 그리고 깊이(최상위 = 1)가
 * depth 이상인 항목이 접힌 채 열린다. 셋은 함께 쓰이며 하나라도 걸리면 접힌다.
 * 사람이 접거나 편 상태는 localStorage에 기억하며 처음 상태보다 앞선다. 접힌 항목 안의 절로 이동하면
 * (목차·본문 링크, 주소의 #위치) 그 절까지 가는 길의 항목을 편다. 단추는 줄 위에 떠 있어 목차 글자의 자리는
 * 그대로다. 인쇄 때는 단추를 숨기고 전부 편다(bilingual.css).
 * 지금 보는 절의 목차 줄은 회색 띠로 칠하고 스크롤을 따라 옮긴다(아래 "지금 보는 절").
 */
(function () {
	'use strict';
	var doc = document, toc = doc.getElementById('toc');
	if (!toc) return;
	var STORE_KEY = 'kr-toc-fold';
	var conf = window.KR_TOC_FOLD || {};
	var saved = {};
	try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { saved = {}; }
	function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); } catch (e) { /* 저장 불가 — 무시 */ } }

	function childList(li) {
		for (var c = li.firstElementChild; c; c = c.nextElementSibling) if (c.tagName === 'OL' || c.tagName === 'UL') return c;
		return null;
	}
	function childLink(li) {
		for (var c = li.firstElementChild; c; c = c.nextElementSibling) if (c.tagName === 'A') return c;
		return null;
	}
	function secno(li) {
		var a = childLink(li), s = a && a.querySelector('.secno');
		return s ? s.textContent.replace(/\s+/g, '') : '';
	}
	function setClosed(li, closed) {
		li.classList.toggle('kr-toc-closed', closed);
		var b = li.querySelector(':scope > a .kr-toc-tw');
		if (b) {
			b.setAttribute('aria-expanded', closed ? 'false' : 'true');
			b.title = closed ? '하위 목차 펴기' : '하위 목차 접기';
		}
	}

	// 처음 접어 둘 최상위 항목
	var root = toc.querySelector('ol, ul');
	if (!root) return;
	var defaults = new Set(), from = false, top = root.children, i;
	var sections = (conf.sections || []).map(String);
	for (i = 0; i < top.length; i++) {
		var no = secno(top[i]);
		if (conf.from != null && no === String(conf.from)) from = true;
		if (from || (no && sections.indexOf(no) >= 0)) defaults.add(top[i]);
	}

	// 깊이로 접기 — 목차 안에서 이 항목을 품은 목록의 수가 깊이다(최상위 항목 = 1).
	var foldDepth = conf.depth != null ? Number(conf.depth) : 0;
	function depthOf(li) {
		var d = 0;
		for (var p = li.parentNode; p && p !== toc; p = p.parentNode) if (p.tagName === 'OL' || p.tagName === 'UL') d++;
		return d;
	}

	var items = toc.querySelectorAll('li'), byHref = {};
	for (i = 0; i < items.length; i++) {
		var li = items[i], a = childLink(li), href = a && a.getAttribute('href');
		if (href) byHref[href] = li;
		if (!childList(li) || !href) continue;
		if (foldDepth > 0 && depthOf(li) >= foldDepth) defaults.add(li);
		var btn = doc.createElement('button');
		btn.type = 'button';
		btn.className = 'kr-toc-tw';
		li.classList.add('kr-toc-has');
		// 목차의 ol·li·a는 display: contents라 상자가 없다 — 상자가 있는 번호 칸(.secno, 없으면 제목 칸)에 단추를 건다.
		var host = a.querySelector('.secno') || a.querySelector('.content') || a;
		host.classList.add('kr-toc-host');
		host.appendChild(btn);
		li.setAttribute('data-kr-toc', href);
		setClosed(li, saved[href] != null ? !!saved[href] : defaults.has(li));
	}

	toc.addEventListener('click', function (e) {
		var b = e.target.closest ? e.target.closest('.kr-toc-tw') : null;
		if (!b) return;
		e.preventDefault();
		e.stopPropagation();
		var li = b.closest('li'), closed = !li.classList.contains('kr-toc-closed');
		setClosed(li, closed);
		saved[li.getAttribute('data-kr-toc')] = closed ? 1 : 0;
		save();
		schedCur(true, false);
	}, true);

	// 이동한 절까지 가는 길을 편다 — 편 상태는 기억하지 않는다(다음에 열면 처음 상태로).
	function reveal(hash) {
		if (!hash || hash === '#') return;
		var li = byHref[hash];
		if (!li) {
			// 목차에 없는 위치(문단·용어 id) — 그 요소 앞에서 가장 가까운 제목의 목차 항목을 쓴다.
			var el = null;
			try { el = doc.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { el = null; }
			var heads = el ? doc.querySelectorAll('h2[id], h3[id], h4[id], h5[id], h6[id]') : [], best = null;
			for (var k = 0; k < heads.length; k++) {
				if (heads[k] === el || (heads[k].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) best = heads[k];
				else break;
			}
			li = best ? byHref['#' + best.id] : null;
		}
		for (var p = li && li.parentNode; p && p !== toc; p = p.parentNode) {
			if (p.tagName === 'LI' && p.classList.contains('kr-toc-closed')) setClosed(p, false);
		}
		schedCur(true, true);
	}

	// 지금 보는 절 — 화면 위에서 화면 높이 × CUR_BASE 지점보다 위에 제목 위 끝이 있는 번호 절
	// 가운데 문서 순서상 마지막 것의 목차 줄에 kr-toc-cur를 단다(첫 번호 절 전에는 달지 않음). 그 줄이 접힌 항목 안이면 보이는
	// 가장 가까운 상위 줄, 곧 가장 바깥의 접힌 조상에 단다 — 사람이 접어 둔 목차를 펴지 않는다. 띠는 번호 칸에 그리고
	// (bilingual.css) 띠가 목차 상자의 왼쪽·오른쪽 끝까지 닿도록 번호 칸에서 두 끝까지의 거리를 --kr-toc-band-l·-r로 준다.
	// 제목 위치는 재어 두고 스크롤 때는 이분 탐색만 한다. 고른 제목과 그 다음 제목의 실제 위치를 기준선과 맞대어 재어 둔 값이
	// 낡았으면 다시 잰다. 상자가 없는 제목(좁은 화면의 접힌 장·닫힌 details 안)은 앞 제목의 위치를 물려받고 고르지 않는다.
	// 목차가 화면에 고정된 사이드바이면 칠한 줄이 목차의 보이는 범위 밖일 때 목차 자신의 scrollTop만 옮겨 보이게 한다
	// (scrollIntoView는 본문도 굴리므로 쓰지 않음). 마우스가 목차 위에 있거나 사람이 목차를 굴린 직후(USER_MS)는 끌어가지 않는다.
	var CUR_BASE = 0.3;     // 기준선 = 화면 위에서 화면 높이 × 이 값 — 호출 관계 패널의 BASE와 같은 값이라 두 장치가 같은 절을 가리킨다
	var KEEP = 40;          // 칠한 줄이 목차의 위·아래 끝에서 이만큼 안쪽에 있어야 보인다고 본다(px)
	var PLACE_AT = 0.3;     // 목차를 옮길 때 칠한 줄을 놓는 높이 = 목차의 보이는 높이 × 이 값
	var USER_MS = 1000;     // 사람이 목차를 굴린 뒤 끌어가지 않는 시간
	var BAND_L = 24;        // 띠가 번호 칸 왼쪽으로 적어도 이만큼 나간다(px) — 목차가 본문 안에 놓여 왼쪽 여백이 없어도 접기 단추 자리를 덮음
	var heads = [], tops = [], boxless = [], curDirty = true, curFrame = 0, curLi = null, follow = false;
	var hover = false, userAt = 0, ownTop = -1;
	(function () {
		var hs = doc.querySelectorAll('[data-level][id]');
		for (var k = 0; k < hs.length; k++) {
			var h = hs[k], tli = byHref['#' + h.id];
			if (tli && !toc.contains(h)) heads.push({ el: h, li: tli });
		}
	})();

	function noBox(r) { return !r.width && !r.height; }
	function rowOf(li) {
		var a = childLink(li);
		return a && (a.querySelector('.secno') || a.querySelector('.content'));
	}
	function setBand() {
		var s = toc.querySelector('.secno');
		if (!s) return;
		var r = s.getBoundingClientRect(), t = toc.getBoundingClientRect();
		if (noBox(r)) return;
		var left = t.left + toc.clientLeft, right = left + toc.clientWidth;
		toc.style.setProperty('--kr-toc-band-l', Math.max(BAND_L, Math.round(r.left - left)) + 'px');
		toc.style.setProperty('--kr-toc-band-r', Math.max(0, Math.round(right - r.right)) + 'px');
	}
	function measureHeads() {
		curDirty = false;
		setBand();
		var sy = window.pageYOffset, prev = -Infinity;
		for (var k = 0; k < heads.length; k++) {
			var r = heads[k].el.getBoundingClientRect();
			boxless[k] = noBox(r);
			if (!boxless[k]) prev = Math.max(prev, r.top + sy);
			tops[k] = prev;
		}
	}
	function pickHead() {
		if (curDirty) measureHeads();
		for (var pass = 0; ; pass++) {
			var base = window.innerHeight * CUR_BASE, y = window.pageYOffset + base;
			var lo = 0, hi = heads.length - 1, best = -1;
			while (lo <= hi) {
				var mid = (lo + hi) >> 1;
				if (tops[mid] <= y) { best = mid; lo = mid + 1; } else hi = mid - 1;
			}
			while (best >= 0 && boxless[best]) best--;
			var next = best + 1;
			while (next < heads.length && boxless[next]) next++;
			var ok = true, r;
			if (best >= 0) { r = heads[best].el.getBoundingClientRect(); if (noBox(r) || r.top > base) ok = false; }
			if (ok && next < heads.length) { r = heads[next].el.getBoundingClientRect(); if (noBox(r) || r.top <= base) ok = false; }
			if (ok || pass) return best;
			measureHeads();
		}
	}
	function shownLi(li) {
		var out = li;
		for (var p = li.parentNode; p && p !== toc; p = p.parentNode) {
			if (p.tagName === 'LI' && p.classList.contains('kr-toc-closed')) out = p;
		}
		return out;
	}
	function keepInView() {
		if (!curLi || hover || Date.now() - userAt < USER_MS) return;
		if (getComputedStyle(toc).position !== 'fixed') return;
		var row = rowOf(curLi);
		if (!row) return;
		var r = row.getBoundingClientRect(), t = toc.getBoundingClientRect(), h = toc.clientHeight;
		var top = r.top - t.top - toc.clientTop;
		if (noBox(r) || (top >= KEEP && top + r.height <= h - KEEP)) return;
		var want = Math.max(0, Math.min(Math.round(toc.scrollTop + top - h * PLACE_AT), toc.scrollHeight - h));
		if (Math.abs(want - toc.scrollTop) < 1) return;
		toc.scrollTop = want;
		ownTop = toc.scrollTop;
	}
	function curTick() {
		curFrame = 0;
		var k = pickHead(), li = k < 0 ? null : shownLi(heads[k].li), moved = li !== curLi;
		if (moved) {
			if (curLi) curLi.classList.remove('kr-toc-cur');
			if (li) li.classList.add('kr-toc-cur');
			curLi = li;
		}
		if (moved || follow) keepInView();
		follow = false;
	}
	// dirty — 배치가 바뀌었을 수 있어 다시 잼, keep — 줄이 그대로여도 목차 안에서 보이게 함(사이드바를 연 때 등)
	function schedCur(dirty, keep) {
		if (dirty) curDirty = true;
		if (keep) follow = true;
		if (!curFrame && heads.length) curFrame = requestAnimationFrame(curTick);
	}

	toc.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') hover = true; });
	toc.addEventListener('pointerleave', function () { hover = false; });
	toc.addEventListener('scroll', function () { if (Math.abs(toc.scrollTop - ownTop) >= 1) userAt = Date.now(); }, { passive: true });
	window.addEventListener('scroll', function () { schedCur(false, false); }, { passive: true });
	window.addEventListener('resize', function () { schedCur(true, true); });
	window.addEventListener('load', function () { schedCur(true, true); });
	doc.addEventListener('kr-lang', function () { schedCur(true, false); });
	doc.addEventListener('toggle', function () { schedCur(true, false); }, true);
	doc.addEventListener('click', function (e) {
		if (e.target.closest && e.target.closest('.section-toggle')) schedCur(true, false);
	});
	if (window.ResizeObserver) new ResizeObserver(function () { schedCur(true, false); }).observe(doc.body);
	new MutationObserver(function () { schedCur(true, true); }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });

	window.addEventListener('hashchange', function () { reveal(location.hash); });
	reveal(location.hash);
	schedCur(true, true);
})();

/* 식별자 정의 팝업 — 식별자(변수·상수·신택스 요소·함수 이름)를 누르면 3장(Symbols)의 상수 표나 6장(Syntax structures
 * semantics)에 있는 그 식별자의 정의를 떠 있는 상자에 보인다.
 *
 * 상수 색인 — 3장의 표마다 이름 칸(머리가 "Symbol name"·"Name…"인 칸, 없으면 첫 칸)에 든 식별자를 그 행으로 색인한다.
 *   팝업에는 그 표의 머리행과 그 행만 가진 표를 싣는다(수백 행인 표 전체는 싣지 않음).
 * 정의 색인 — 6장의 블록(제목 아래 차례로 놓인 p·table·ul·ol·pre·Note)을 한 번 훑어 이름 → 정의 블록을 만든다.
 *   정의 문단  직속 <strong>의 글자가 식별자 이름인 <p>. 첫 내용이 그 strong이거나, 앞말이 짧은 머리("The variable",
 *              "Variables" 등 HEAD_MAX자 이하이고 마침표·쌍점이 없음)일 때만 정의로 본다. 그 문단의 식별자 strong이
 *              모두 정의되는 이름이다. 이름 뒤의 첨자·인자(lr_tools_disable[ i ], load_cdfs( ctx ))는 떼고 색인한다.
 *   정의 블록  정의 문단부터 다음 정의 문단·제목·소제목 문단(<p><strong>식별자가 아닌 말</strong>…) 앞까지.
 *              뒤따르는 조건 문단·표·목록·Note·코드가 모두 그 정의에 딸린다.
 *   항목 정의  목록 항목의 첫 자식이 정의 문단이면(<li><p><strong>ops_xlayer_map</strong> …) 그 li 하나가 정의 블록이다.
 *              팝업에는 그 목록을 얕게 복제해 그 항목만 넣어 싣는다(표지·들여쓰기·번호가 원래 자리와 같음).
 *   값 표      표의 이름 칸(머리가 "Name…"·"Label"인 칸)에 든 대문자 상수(UV_CFL_PRED, NEWMV …)와, 어느 칸이든 칸 전체가
 *              밑줄 든 대문자 상수인 것(MAXQ_10_BITS)은 그 표를 가진 블록으로 색인한다. 첫 머리 칸이 X이고 "Name of X"
 *              머리 칸이 있는 표는 그 블록을 X의 정의로도 단다(다른 절에서 이어지는 YMode 값 표 등). 정의 블록 밖의 표는
 *              바로 앞 문단과 표를 한 블록으로 삼는다.
 *   한 이름에 블록이 여럿이면(3장 상수이면서 6장 값 표에도 있는 이름 등) 문서 순서대로 모두 싣고 블록마다 그 절
 *   제목(링크)을 머리로 단다.
 *   색인은 로드 뒤 브라우저가 한가할 때 만들고, 그 전에 누르면 그때 만든다.
 * 클릭 — 누른 자리의 글자(caretPositionFromPoint)에서 식별자 낱말을 넓혀 잡고, 그 낱말 글자 위를 누른 경우만 본다.
 *   번역문·영어 원문·코드 블록·인라인 code·표 어디서나 같다. 링크·단추·목차·영문 병기 상자를 누른 경우, 글자를 끌어 고른
 *   경우, 이중 클릭, 6장의 정의 문단에서 그 이름 자체를 누른 경우, 3장 상수 표의 이름 칸을 누른 경우는 띄우지 않는다.
 *   팝업 안의 식별자를 누르면 같은 팝업이 그 정의로 바뀌고, 머리줄의 뒤로 단추로 앞 정의로 돌아간다.
 *   식별자 위의 한 번 클릭은 CLICK_WAIT 동안 두 번째 클릭을 기다렸다가 팝업을 띄운다(더블클릭은 식별자 찾기). 끌어 고르기는
 *   누른 자리에서 포인터가 움직였을 때만 보므로, 더블클릭으로 고른 낱말 위를 다시 누르면 팝업이 뜬다.
 * 표시 — 마우스가 색인된 식별자 위에 있을 때만 그 낱말에 옅은 바탕(CSS Custom Highlight kr-def-hot, 색은 bilingual.css)을
 *   깔고 커서를 손가락으로 바꾼다. 늘 붙는 밑줄 장식은 두지 않는다 — 번역문 한 줄에 정의 있는 식별자가 대여섯 개씩 나와
 *   장식이 문단을 덮고, 이름 속 밑줄 문자(UV_CFL_PRED의 _)와 겹쳐 이름을 잘못 읽게 하며, 식별자는 이미 식별자 색으로
 *   구별된다. 커서는 그 글자를 품은 요소의 inline cursor를 잠시 바꾸고 되돌린다(cursor는 배치에 영향이 없고, 문서 뿌리에
 *   걸면 문서 전체의 스타일 재계산이 길어 글자의 부모에만 건다).
 * 같은 모습 — 정의 블록 요소를 cloneNode로 복제해 넣는다. 원본 스타일시트가 6장 내용에 거는 규칙은 조상으로 body만
 *   요구하므로(팝업은 body 끝의 층 안에 있음) 글꼴·표 줄무늬·테두리·코드 글꼴·링크 색이 그대로 나온다. 내용 폭은 6장
 *   본문 칼럼 폭과 같게 두어 줄바꿈도 같다(화면이 좁으면 줄이고, 넘치는 표는 팝업 안에서 가로로 스크롤). 복제본은 id를
 *   걷고(중복 방지), 번역 단위 표지(data-kr-u 속성, kr-u 주석)도 걷어 영문 병기 장치가 단위로 보지 않게 한다. 번역된 단위
 *   였던 부분은 걷기 전에 식별자 색(window.KR_IDENT)을 본문과 같은 규칙으로 칠하고, 토큰 없는 코드(신택스 테이블 칸 등)도
 *   코드와 같은 규칙으로 칠한다(토큰 있는 코드 블록은 복제된 토큰 class가 함수·상수 색을 정함).
 *   3장 상수 행은 표를 얕게 복제해 머리행과 그 행만 넣는다. 칸 폭은 행 하나로 다시 재지 않고 원래 표의 머리 칸 폭을
 *   비율로 옮겨(colgroup, table-layout: fixed) 원래 표와 같게 하고, 줄무늬(홀수 행에 바탕)는 원래 행의 홀짝이 같아지도록
 *   짝수 행 앞에 보이지 않는 빈 행을 하나 둔다.
 * 배치 — 팝업은 body 끝의 층(#kr-def-layer, 크기 0, position: absolute) 안에 문서 좌표로 놓여 본문 배치를 바꾸지 않고,
 *   스크롤 때 본문과 함께 움직인다. 누른 낱말 아래(자리가 없으면 위)에 뜨며, 높이는 화면의 MAX_H배까지이고 넘치는 내용은
 *   팝업 안에서 스크롤한다. 닫기: × 단추, Esc, 팝업 밖 클릭, 창 크기 변화. 머리줄의 "정의로 이동"은 6장의 그 정의 문단
 *   (3장 상수는 표의 그 행)으로 스크롤한다(주소는 그 절 제목의 #id — 정의 문단과 행에는 id가 없음).
 * 영문 병기와의 관계 — 식별자를 누른 클릭은 이벤트에 krDef 표지를 달아 영문 병기의 좁은 화면 상자가 같은 클릭으로 뜨지
 *   않게 하고(정의 팝업 우선), 팝업이 열리고 닫힐 때 kr-def-open·kr-def-close 이벤트로 알려 열린 동안은 가리키기로도
 *   영문 상자를 띄우지 않게 한다.
 * 코멘트와의 관계 — 코멘트 상자(여백 상자·떠 있는 상자) 안의 식별자도 누르면 팝업이 뜬다. 팝업 층은 코멘트의 떠 있는 상자
 *   위에 놓이고, 코멘트 장치는 kr-def-open·kr-def-close로 팝업이 열린 줄 알아 팝업 안을 누르거나 Esc를 눌러도 제 상자를
 *   닫지 않는다(Esc는 팝업이 먼저 받음).
 * 한/영 전환 — 전환하면 팝업을 닫고 색인을 버린 뒤 한가할 때 지금 언어의 DOM으로 다시 만든다. 그래서 팝업은 늘 지금
 *   보이는 언어의 정의를 싣는다. 표 머리 칸이 번역된 칸이면 이름 칸·"Name of X" 판정은 원문 글자로 한다(언어와 무관).
 * 따라가기와의 관계 — 따라가기 띠의 걸음 설명 상자(.kr-st-desc)는 걸음에 든 구문 요소의 정의를 window.KR_DEF.fill(상자, 이름,
 *   구간 목록)로 팝업과 같은 꼴로 넣고, 바꿀 때 KR_DEF.unpaint(구간 목록)로 식별자 색을 뗀다. 그 상자 안의 식별자도 누르면 팝업이 뜬다.
 * 확인용으로 window.KR_DEF에 색인 크기(이름·블록·3장 상수 행 수·목록 항목 정의 수)·구축 시간과 이름 조회 has(name)를 둔다(has는
 *   색인을 처음 만든 뒤에 생김).
 */
(function () {
	'use strict';
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!body || !doc.createRange || !(doc.caretPositionFromPoint || doc.caretRangeFromPoint)) return;

	var SYMBOLS = '3';     // 상수 표가 있는 장(Symbols)
	var CHAPTER = '6';     // 정의를 모으는 장(Syntax structures semantics)
	var HEAD_MAX = 40;     // 정의 문단의 첫 strong 앞에 허용하는 머리말 길이
	var EDGE = 12;         // 화면 가장자리 여백
	var GAP = 6;           // 누른 낱말과 팝업 사이
	var MAX_H = 0.7;       // 팝업 높이 상한 = 화면 높이 × 이 값
	var MIN_H = 140;       // 위아래 어느 쪽에도 자리가 모자랄 때 팝업 높이 하한
	var PAD_X = 14;        // 팝업 내용의 좌우 여백(bilingual.css .kr-def-scroll과 같게)
	var CLICK_WAIT = 230;  // 식별자 위 한 번 클릭 뒤 두 번째 클릭(더블클릭 = 찾기)을 기다리는 시간(ms)
	var IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
	var WORD_CH = /[A-Za-z0-9_]/;
	var CONST_HEAD = /^([A-Z][A-Z0-9_]*)(?![A-Za-z0-9_])/;  // 이름 칸 글자의 앞머리 대문자 상수(NONE (this block …) → NONE)
	var CONST_ALL = /^[A-Z][A-Z0-9]*_[A-Z0-9_]*$/;          // 칸 전체가 밑줄 든 대문자 상수
	// 누르거나 가리켜도 식별자로 보지 않는 곳 — 링크·조작부·목차·영문 병기 상자·호출 관계 패널·다른 떠 있는 상자·팝업
	// 머리줄·코멘트의 그림 크게 보기·따라가기 출발점 목록과 칠한 층. 코멘트 상자(#kr-cm-layer·#kr-cm-pop)의 글은 넣지 않는다 —
	// 해설이 식별자를 들어 설명하므로 거기서 정의를 바로 보는 것이 쓸모 있다(팝업 층이 코멘트의 떠 있는 상자보다 위에 뜸 —
	// bilingual.css #kr-def-layer).
	// 따라가기 띠(#kr-step)는 조작부만 넣는다 — 띠의 걸음 설명 상자(.kr-st-desc)는 해설과 정의를 싣는 곳이라 코멘트 상자와 같다.
	var IGNORE = 'a, button, input, select, textarea, summary, label, #toc, #kr-bar, #kr-find, #kr-bi-layer, #kr-callh, #kr-step > :not(.kr-st-desc), ' +
		'.dfn-panel, .ref-hint, .table-modal-overlay, .kr-def-head, #kr-cm-zoom, #kr-st-starts, #kr-st-hl';
	var EN = window.KR_EN || {};
	var KI = window.KR_IDENT || null;  // 식별자 색 장치(없는 브라우저에서는 복제본을 칠하지 않음)
	var HL = !!(window.CSS && CSS.highlights && typeof Highlight === 'function');

	var index = null;            // 이름 → [정의 블록 {head, els, names, row(3장 상수 행일 때)}]
	var starts = new Map();      // 정의 문단·3장 이름 칸 → 그 자리가 정의하는 이름들
	var stat = { names: 0, blocks: 0, symbols: 0, items: 0, buildMs: 0 };
	var hlHot = null, hotRange = null;
	var layer = null, pop = null, scroller = null, nameEl = null, countEl = null, goEl = null, backBtn = null;
	var cur = null, anchor = null, stack = [], cloneRanges = [];
	var hoverEl = null, hoverPrev = '', hoverHad = false, moveFrame = 0, lastMove = null;
	var flashTimer = 0, flashed = [];
	var pending = 0, shownAt = 0;  // 기다리는 한 번 클릭의 타이머, 팝업을 띄운 시각

	function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

	// ------------------------------------------------------------ 정의 색인

	// 장의 블록 요소 — 장 제목 다음부터 다음 장 제목 앞까지(장 내용을 감싼 div.section-content는 풀어서 봄)
	function chapterBlocks(no) {
		var h = doc.querySelector('h2[data-level="' + no + '"]'), list = [];
		if (!h) return list;
		list.head = h;
		for (var el = h.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) {
			if (el.classList.contains('section-content')) {
				for (var k = el.firstElementChild; k; k = k.nextElementSibling) list.push(k);
			} else {
				list.push(el);
			}
		}
		return list;
	}

	function normName(s) {
		s = s.replace(/[\[(][\s\S]*$/, '').trim();
		return IDENT.test(s) ? s : '';
	}

	// 문단이 정의하는 이름들 — null: 정의 문단 아님, []: 소제목 문단(앞 정의가 끝남)
	function defNames(p) {
		var first = null, pre = '', c;
		for (c = p.firstChild; c; c = c.nextSibling) {
			if (c.nodeType === 1 && c.tagName === 'STRONG') { first = c; break; }
			if (c.nodeType === 1 || c.nodeType === 3) pre += c.textContent;
		}
		if (!first) return null;
		pre = pre.trim();
		if (!normName(first.textContent)) return pre ? null : [];
		if (pre.length > HEAD_MAX || /[.:;]/.test(pre)) return null;
		var names = [];
		for (c = first; c; c = c.nextSibling) {
			if (c.nodeType !== 1 || c.tagName !== 'STRONG') continue;
			var n = normName(c.textContent);
			if (n && names.indexOf(n) < 0) names.push(n);
		}
		return names;
	}

	function add(name, block) {
		var list = index.get(name);
		if (!list) index.set(name, list = []);
		if (list.indexOf(block) < 0) list.push(block);
	}

	function cellText(c) { return c.textContent.replace(/\s+/g, ' ').trim(); }

	// 머리 칸 글자 — 번역된 칸이면 원문 글자로 본다. 머리말("Name…"·"Name of X")로 이름 칸을 찾는 규칙이 한글 번역문과
	// 영어 원문 어느 쪽이 보이든 같게 맞게 하기 위함이다.
	var enCell = null;
	function headCellText(c) {
		var id = null, p = c.querySelector('[data-kr-u]');
		if (p) id = p.getAttribute('data-kr-u');
		else {
			var w = doc.createTreeWalker(c, NodeFilter.SHOW_COMMENT, null), m;
			while ((m = w.nextNode())) if (m.data.lastIndexOf('kr-u:', 0) === 0) { id = m.data.slice(5); break; }
		}
		if (id == null || EN[id] == null) return cellText(c);
		if (!enCell) enCell = doc.createElement('div');
		enCell.innerHTML = EN[id];
		var s = cellText(enCell);
		enCell.textContent = '';
		return s;
	}

	function tableNames(t, block) {
		var hr = (t.tHead && t.tHead.rows[0]) || t.rows[0];
		if (!hr) return;
		var heads = [], nameCols = [], i, k;
		for (i = 0; i < hr.cells.length; i++) {
			heads.push(headCellText(hr.cells[i]));
			if (/^(name|label)\b/i.test(heads[i])) nameCols.push(i);
		}
		var x = normName(heads[0] || '');
		if (x && heads.indexOf('Name of ' + x) > 0) add(x, block);
		for (i = 0; i < t.rows.length; i++) {
			var row = t.rows[i];
			if (row === hr || (row.parentNode && row.parentNode.tagName === 'THEAD')) continue;
			for (k = 0; k < row.cells.length; k++) {
				var s = cellText(row.cells[k]), m;
				if (nameCols.indexOf(k) >= 0) {
					m = CONST_HEAD.exec(s);
					if (m && m[1].length >= 2) add(m[1], block);
				} else if (CONST_ALL.test(s)) {
					add(s, block);
				}
			}
		}
	}

	// 3장 상수 표 — 몸통 행마다 이름 칸의 식별자를 그 행 하나로 색인한다.
	function symbolRows() {
		var els = chapterBlocks(SYMBOLS), n = 0, i, j, k;
		for (i = 0; i < els.length; i++) {
			var ts = els[i].tagName === 'TABLE' ? [els[i]] : els[i].querySelectorAll('table');
			for (j = 0; j < ts.length; j++) {
				var t = ts[j], hr = t.tHead && t.tHead.rows[0], col = 0;
				if (!hr || !t.tBodies.length) continue;
				for (k = 0; k < hr.cells.length; k++) {
					if (/^(symbol\s+)?name\b/i.test(headCellText(hr.cells[k]))) { col = k; break; }
				}
				for (var b = 0; b < t.tBodies.length; b++) {
					var rows = t.tBodies[b].rows;
					for (k = 0; k < rows.length; k++) {
						var c = rows[k].cells[col], name = c && normName(cellText(c));
						if (!name) continue;
						add(name, { head: els.head, els: [t], names: [name], row: rows[k] });
						starts.set(c, [name]);
						n++;
					}
				}
			}
		}
		return n;
	}

	// 목록 항목 안의 정의 문단(<li><p><strong>ops_xlayer_map</strong> …) — 항목마다 그 li 하나를 정의 블록으로 삼는다.
	// 목록 자체는 지금까지처럼 앞 정의 블록에 딸리거나 홀로 남고, 항목의 이름만 따로 색인된다.
	function itemDefs(list, head) {
		var lis = list.querySelectorAll('li'), n = 0;
		for (var i = 0; i < lis.length; i++) {
			var p = lis[i].firstElementChild;
			if (!p || p.tagName !== 'P' || starts.has(p)) continue;
			var names = defNames(p);
			if (!names || !names.length) continue;
			var block = { head: head, els: [lis[i]], names: names, list: lis[i].parentElement };
			starts.set(p, names);
			for (var k = 0; k < names.length; k++) add(names[k], block);
			n++;
		}
		return n;
	}

	function build() {
		if (index) return;
		var t0 = performance.now();
		index = new Map();
		var blocks = stat.symbols = symbolRows();  // 3장이 6장보다 앞이므로 먼저 색인해 이름별 블록이 문서 순서로 놓이게 한다
		var els = chapterBlocks(CHAPTER), head = null, block = null, free = null, tables = [];
		stat.items = 0;
		for (var i = 0; i < els.length; i++) {
			var el = els[i], tag = el.tagName;
			if (/^H[1-6]$/.test(tag)) { head = el; block = null; free = null; continue; }
			if (tag === 'BUTTON' || tag === 'SCRIPT' || tag === 'STYLE' || el.classList.contains('back-to-toc-wrapper')) continue;
			if (tag === 'UL' || tag === 'OL') {
				var ni = itemDefs(el, head);
				stat.items += ni;
				blocks += ni;
			}
			if (tag === 'P') {
				var names = defNames(el);
				if (names && names.length) {
					block = { head: head, els: [el], names: names };
					blocks++;
					starts.set(el, names);
					for (var k = 0; k < names.length; k++) add(names[k], block);
					continue;
				}
				if (names) block = null;
			}
			if (block) {
				block.els.push(el);
				if (tag === 'TABLE') tables.push([el, block]);
			} else if (tag === 'TABLE') {
				var own = { head: head, els: free && free.tagName === 'P' ? [free, el] : [el], names: [] };
				blocks++;
				tables.push([el, own]);
				free = null;
			} else {
				free = el;
			}
		}
		for (i = 0; i < tables.length; i++) tableNames(tables[i][0], tables[i][1]);
		stat.names = index.size;
		stat.blocks = blocks;
		stat.buildMs = Math.round((performance.now() - t0) * 10) / 10;
	}

	// ------------------------------------------------------------ 복제본의 식별자 색

	// root 안의 번역 단위 텍스트 노드 — 문단 단위([data-kr-u])와 주석 표지 사이의 맨 텍스트
	function eachUnitText(root, fn) {
		var list = [].slice.call(root.querySelectorAll('[data-kr-u]')), i, w, t;
		if (root.nodeType === 1 && root.hasAttribute('data-kr-u')) list.unshift(root);
		for (i = 0; i < list.length; i++) {
			w = doc.createTreeWalker(list[i], NodeFilter.SHOW_TEXT, null);
			while ((t = w.nextNode())) fn(t);
		}
		var cw = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT, null), c, open = null;
		while ((c = cw.nextNode())) {
			if (c.data.lastIndexOf('kr-u:', 0) === 0) {
				open = c;
			} else if (c.data === '/kr-u' && open) {
				w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
				w.currentNode = open;
				while ((t = w.nextNode())) {
					if (c.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) break;
					fn(t);
				}
				open = null;
			}
		}
	}

	// 텍스트 노드의 식별자를 식별자 색 장치와 같은 규칙으로 칠한다 — 등록한 구간을 cloneRanges에 모아 닫을 때 뗀다.
	function paintText(t) {
		KI.paint(t, cloneRanges);
	}

	// ------------------------------------------------------------ 가리킨 식별자 표시

	function setHot(h) {
		if (!HL) return;
		if (!hlHot) {
			hlHot = new Highlight();
			CSS.highlights.set('kr-def-hot', hlHot);
		}
		if (hotRange) hlHot.delete(hotRange);
		hotRange = null;
		if (!h) return;
		hotRange = doc.createRange();
		hotRange.setStart(h.node, h.start);
		hotRange.setEnd(h.node, h.end);
		hlHot.add(hotRange);
	}

	// ------------------------------------------------------------ 클릭 자리의 낱말

	function caretAt(x, y) {
		if (doc.caretPositionFromPoint) {
			var cp = doc.caretPositionFromPoint(x, y);
			return cp && { node: cp.offsetNode, off: cp.offset };
		}
		var cr = doc.caretRangeFromPoint(x, y);
		return cr && { node: cr.startContainer, off: cr.startOffset };
	}

	// (x, y)가 색인된 식별자의 글자 위이면 {node, start, end, word, rect}
	function hitWord(x, y) {
		var c = caretAt(x, y);
		if (!c || !c.node || c.node.nodeType !== 3) return null;
		var s = c.node.data, a = c.off, b = c.off;
		while (a > 0 && WORD_CH.test(s.charAt(a - 1))) a--;
		while (b < s.length && WORD_CH.test(s.charAt(b))) b++;
		if (a === b) return null;
		var w = s.slice(a, b);
		if (!/^[A-Za-z_]/.test(w)) return null;
		build();
		if (!index.has(w)) return null;
		var r = doc.createRange();
		r.setStart(c.node, a);
		r.setEnd(c.node, b);
		var rs = r.getClientRects();
		for (var i = 0; i < rs.length; i++) {
			var q = rs[i];
			if (x >= q.left - 1 && x <= q.right + 1 && y >= q.top - 1 && y <= q.bottom + 1) {
				return { node: c.node, start: a, end: b, word: w, rect: q };
			}
		}
		return null;
	}

	// 6장의 정의 문단에서 그 이름 자체(정의되는 strong)를 누름, 또는 3장 상수 표의 이름 칸을 누름
	function isDefSite(h) {
		var p = h.node.parentNode;
		if (!p || p.nodeType !== 1) return false;
		var s = p.closest('strong'), names = s && starts.get(s.parentNode);
		if (!names) {
			var c = p.closest('td, th');
			names = c && starts.get(c);
		}
		return !!(names && names.indexOf(h.word) >= 0);
	}

	// 글자를 끌어 고르는 중인가 — 고른 글자가 있고 누른 자리에서 포인터가 움직였을 때만 본다. 더블클릭으로 고른 낱말(식별자
	// 찾기)이 남아 있어도 그 위를 다시 한 번 누르면 팝업이 뜨게 하기 위함이다.
	var downAt = null;
	function selecting(e) {
		var sel = window.getSelection && window.getSelection();
		if (!(sel && !sel.isCollapsed && String(sel))) return false;
		return !downAt || Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y) > 4;
	}

	// ------------------------------------------------------------ 팝업

	function button(cls, text, title) {
		var b = doc.createElement('button');
		b.type = 'button';
		b.className = cls;
		b.textContent = text;
		b.title = title;
		b.setAttribute('aria-label', title);
		return b;
	}

	function ensurePop() {
		if (pop) return;
		layer = doc.createElement('div');
		layer.id = 'kr-def-layer';
		pop = doc.createElement('div');
		pop.className = 'kr-def-pop';
		pop.setAttribute('role', 'dialog');
		var head = doc.createElement('div');
		head.className = 'kr-def-head';
		backBtn = button('kr-def-back', '←', '앞 정의로 돌아가기');
		nameEl = doc.createElement('code');
		nameEl.className = 'kr-def-name';
		countEl = doc.createElement('span');
		countEl.className = 'kr-def-count';
		var fill = doc.createElement('span');
		fill.className = 'kr-def-fill';
		goEl = doc.createElement('a');
		goEl.className = 'kr-def-go';
		goEl.textContent = '정의로 이동';
		var close = button('kr-def-close', '×', '닫기 (Esc)');
		head.appendChild(backBtn);
		head.appendChild(nameEl);
		head.appendChild(countEl);
		head.appendChild(fill);
		head.appendChild(goEl);
		head.appendChild(close);
		scroller = doc.createElement('div');
		scroller.className = 'kr-def-scroll';
		pop.appendChild(head);
		pop.appendChild(scroller);
		layer.appendChild(pop);
		backBtn.addEventListener('click', back);
		close.addEventListener('click', hide);
		pop.addEventListener('click', function (e) {
			var a = e.target.closest && e.target.closest('a');
			if (!a) return;
			if (a === goEl || a.classList.contains('kr-def-jump')) {
				e.preventDefault();
				jump(a === goEl ? cur.defs[0] : cur.defs[+a.getAttribute('data-i')]);
			} else {
				setTimeout(hide, 0);  // 팝업 안 링크로 이동 — 이동이 끝난 뒤 닫는다(누른 링크를 먼저 떼면 이동이 취소됨)
			}
		});
	}

	function headId(d) {
		return d.head && d.head.id ? d.head.id : '';
	}

	function headText(d) {
		if (!d.head) return '';
		var no = d.head.querySelector('.secno'), ti = d.head.querySelector('.content');
		return no && ti ? no.textContent.trim() + ' ' + ti.textContent.trim() : d.head.textContent.trim();
	}

	// 6장 본문 칼럼 폭 — 정의 블록 요소의 폭(목록 항목이면 그 목록의 폭, 접혀 보이지 않으면 body 내용 폭)
	function columnWidth(d) {
		if (d.list) {
			var lw = d.list.getBoundingClientRect().width;
			if (lw) return lw;
		}
		for (var i = 0; i < d.els.length; i++) {
			var w = d.els[i].getBoundingClientRect().width;
			if (w) return w;
		}
		var bs = getComputedStyle(body);
		return body.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
	}

	// 복제본에서 id·번역 단위 표지를 걷는다 — 걷기 전에 번역 단위였던 글자와 토큰 없는 코드(신택스 테이블 등)를 본문과 같은
	// 규칙으로 칠함(토큰 있는 코드 블록은 복제된 토큰 class가 색을 정함)
	// 칠한 구간은 sink(없으면 팝업의 cloneRanges)에 모은다.
	function cleanClone(box, sink) {
		if (KI) {
			var out = sink || cloneRanges;
			eachUnitText(box, sink ? function (t) { KI.paint(t, out); } : paintText);
			KI.paintCode(box, out);
		}
		var all = box.querySelectorAll('[id], [data-kr-u]'), i;
		for (i = 0; i < all.length; i++) {
			all[i].removeAttribute('id');
			all[i].removeAttribute('data-kr-u');
		}
		var cw = doc.createTreeWalker(box, NodeFilter.SHOW_COMMENT, null), c, marks = [];
		while ((c = cw.nextNode())) if (/^\/?kr-u(:|$)/.test(c.data)) marks.push(c);
		for (i = 0; i < marks.length; i++) marks[i].remove();
	}

	// 3장 상수 행의 복제 — 원래 표를 얕게 복제해 머리행과 그 행만 넣는다(캡션은 절 제목 줄이 대신함). 칸 폭은 원래 표의
	// 머리 칸 폭 비율로 고정하고, 줄무늬가 원래 행과 같게 짝수 행이면 앞에 보이지 않는 빈 행을 둔다.
	function rowTable(d) {
		var t = d.els[0], row = d.row, copy = t.cloneNode(false);
		var hr = t.tHead && t.tHead.rows[0], tw = t.getBoundingClientRect().width;
		if (hr && tw) {
			var cg = doc.createElement('colgroup');
			for (var i = 0; i < hr.cells.length; i++) {
				var col = doc.createElement('col'), cw = hr.cells[i].getBoundingClientRect().width;
				if (hr.cells[i].colSpan > 1) col.span = hr.cells[i].colSpan;
				col.style.width = (cw / tw * 100).toFixed(3) + '%';
				cg.appendChild(col);
			}
			copy.appendChild(cg);
			copy.style.tableLayout = 'fixed';
		}
		if (t.tHead) copy.appendChild(t.tHead.cloneNode(true));
		var tb = row.parentNode.cloneNode(false);
		if (row.sectionRowIndex % 2) {
			var pad = doc.createElement('tr');
			pad.hidden = true;
			tb.appendChild(pad);
		}
		tb.appendChild(row.cloneNode(true));
		copy.appendChild(tb);
		return copy;
	}

	// 목록 항목 정의의 복제 — 그 목록을 얕게 복제해 항목 하나만 넣는다(표지·들여쓰기가 원래 자리와 같게). 번호 목록은 원래
	// 항목의 번호에서 시작하게 한다.
	function itemList(d) {
		var li = d.els[0], list = d.list.cloneNode(false);
		if (d.list.tagName === 'OL') {
			var n = parseInt(d.list.getAttribute('start'), 10);
			if (isNaN(n)) n = 1;
			for (var c = d.list.firstElementChild; c && c !== li; c = c.nextElementSibling) {
				if (c.tagName !== 'LI') continue;
				var v = parseInt(c.getAttribute('value'), 10);
				n = (isNaN(v) ? n : v) + 1;
			}
			list.removeAttribute('reversed');
			list.setAttribute('start', String(n));
		}
		list.appendChild(li.cloneNode(true));
		return list;
	}

	function clearClones() {
		if (KI) KI.unpaint(cloneRanges);
	}

	function render(name) {
		setHover(null);
		clearClones();
		var defs = index.get(name);
		cur = { name: name, defs: defs };
		nameEl.textContent = name;
		countEl.textContent = defs.length > 1 ? '정의 ' + defs.length + '곳' : '';
		goEl.href = '#' + headId(defs[0]);
		backBtn.hidden = !stack.length;
		scroller.textContent = '';
		var vw = de.clientWidth;
		var gutter = scroller.offsetWidth - scroller.clientWidth;  // 세로 스크롤 막대 자리(scrollbar-gutter: stable)
		var colW = columnWidth(defs[0]);
		var w = Math.floor(Math.max(120, Math.min(colW, vw - 2 * EDGE - 2 * PAD_X - gutter - 2)));
		pop.style.width = (w + 2 * PAD_X + gutter + 2) + 'px';
		for (var i = 0; i < defs.length; i++) {
			var item = defItem(defs[i], defs.length > 1 ? i : -1, w);
			scroller.appendChild(item);
			cleanClone(item.lastChild);
		}
		// 식별자 찾기가 팝업 안의 출현을 다시 세도록 알린다(내용은 바로 다음 배치 뒤에 자리를 잡음).
		setTimeout(function () { doc.dispatchEvent(new CustomEvent('kr-def-render')); }, 0);
	}

	// 정의 블록 하나 — 절 제목 링크 줄(jump ≥ 0이면 그 번호의 "정의로 이동" 링크도)과 복제본(w > 0이면 그 폭). 복제본은 아직 칠하지 않음.
	function defItem(d, jump, w) {
		var item = doc.createElement('div');
		item.className = 'kr-def-item';
		var src = doc.createElement('div');
		src.className = 'kr-def-src';
		var a = doc.createElement('a');
		a.href = '#' + headId(d);
		a.textContent = headText(d);
		src.appendChild(a);
		if (jump >= 0) {
			var j = doc.createElement('a');
			j.className = 'kr-def-jump';
			j.href = a.href;
			j.setAttribute('data-i', String(jump));
			j.textContent = '정의로 이동';
			src.appendChild(j);
		}
		item.appendChild(src);
		var content = doc.createElement('div');
		content.className = 'kr-def-content';
		if (w > 0) content.style.width = w + 'px';
		if (d.row) content.appendChild(rowTable(d));
		else if (d.list) content.appendChild(itemList(d));
		else for (var k = 0; k < d.els.length; k++) content.appendChild(d.els[k].cloneNode(true));
		item.appendChild(content);
		return item;
	}

	// 다른 장치가 쓰는 것 — name의 정의 블록을 팝업과 같은 꼴(절 제목 링크 줄 + 복제본, 폭은 넣는 곳을 따름)로 box에 넣고 넣은 블록
	// 수를 돌려준다(정의가 없으면 0). 복제본의 식별자 색은 sink에 모으므로 쓰는 쪽이 unpaint(sink)로 뗀다. 정의는 지금 보이는
	// 언어의 DOM에서 복제하므로 한/영 전환 뒤에는 다시 넣는다. 따라가기 띠의 걸음 설명이 쓴다.
	function fill(box, name, sink) {
		build();
		var defs = index.get(name);
		if (!defs) return 0;
		for (var i = 0; i < defs.length; i++) {
			var item = defItem(defs[i], -1, 0);
			box.appendChild(item);
			cleanClone(item.lastChild, sink);
		}
		return defs.length;
	}

	// 누른 낱말(문서 좌표 anchor) 아래, 자리가 없으면 위에 놓는다.
	function place() {
		var vw = de.clientWidth, vh = window.innerHeight;
		var sx = window.pageXOffset, sy = window.pageYOffset;
		var r = { left: anchor.left - sx, top: anchor.top - sy, bottom: anchor.bottom - sy };
		pop.style.left = '0px';
		pop.style.top = '0px';
		var cap = Math.floor(vh * MAX_H);
		pop.style.maxHeight = cap + 'px';
		var h = pop.offsetHeight, w = pop.offsetWidth;
		var below = vh - EDGE - (r.bottom + GAP), above = r.top - GAP - EDGE, top;
		if (h <= below) {
			top = r.bottom + GAP;
		} else if (h <= above) {
			top = r.top - GAP - h;
		} else if (below >= above) {
			h = Math.min(cap, Math.max(MIN_H, below));
			pop.style.maxHeight = h + 'px';
			top = r.bottom + GAP;
		} else {
			h = Math.min(cap, Math.max(MIN_H, above));
			pop.style.maxHeight = h + 'px';
			top = Math.max(EDGE, r.top - GAP - h);
		}
		var left = clamp(r.left - 16, EDGE, Math.max(EDGE, vw - EDGE - w));
		var lr = layer.getBoundingClientRect();
		pop.style.left = Math.round(left - lr.left) + 'px';
		pop.style.top = Math.round(top - lr.top) + 'px';
	}

	function isOpen() { return !!(layer && layer.parentNode); }

	// at — 누른 낱말의 문서 좌표 {left, top, bottom}
	function show(name, at) {
		ensurePop();
		var was = isOpen();
		stack = [];
		anchor = at;
		shownAt = Date.now();
		pop.style.visibility = 'hidden';
		if (!was) window.KR_UI().appendChild(layer);
		render(name);
		place();
		scroller.scrollTop = 0;
		pop.style.visibility = '';
		if (!was) doc.dispatchEvent(new CustomEvent('kr-def-open'));
	}

	function go(name) {
		stack.push({ name: cur.name, scroll: scroller.scrollTop });
		render(name);
		place();
		scroller.scrollTop = 0;
	}

	function back() {
		var s = stack.pop();
		if (!s) return;
		render(s.name);
		place();
		scroller.scrollTop = s.scroll;
	}

	function hide() {
		if (!isOpen()) return;
		setHover(null);
		layer.remove();
		clearClones();
		scroller.textContent = '';
		cur = null;
		stack = [];
		doc.dispatchEvent(new CustomEvent('kr-def-close'));
	}

	// 정의 자리(6장 정의 블록, 3장 상수는 그 행)로 스크롤하고 잠시 테두리로 짚는다(outline은 배치에 영향이 없음).
	function jump(d) {
		var marks = d.row ? [d.row] : d.els, el = marks[0];
		hide();
		var sc = el.closest('.section-content.collapsed');  // 좁은 기기에서 접힌 장
		if (sc) {
			var tb = doc.querySelector('button.section-toggle[data-section="' + sc.id + '"]');
			if (tb) tb.click(); else sc.classList.remove('collapsed');
		}
		var id = headId(d);
		if (id && history.pushState) {
			try { history.pushState(null, '', '#' + id); } catch (e) { /* 주소 갱신 불가 — 스크롤만 함 */ }
		}
		var r = el.getBoundingClientRect();
		window.scrollTo(window.pageXOffset, r.top + window.pageYOffset - Math.round(window.innerHeight * 0.2));
		unflash();
		for (var i = 0; i < marks.length; i++) {
			var x = marks[i];
			flashed.push([x, x.style.outline, x.style.outlineOffset, x.hasAttribute('style')]);
			x.style.outline = '2px solid rgba(49, 130, 206, .55)';
			x.style.outlineOffset = '3px';
		}
		flashTimer = setTimeout(unflash, 1800);
	}

	function unflash() {
		clearTimeout(flashTimer);
		for (var i = 0; i < flashed.length; i++) {
			var f = flashed[i];
			f[0].style.outline = f[1];
			f[0].style.outlineOffset = f[2];
			if (!f[3] && !f[0].getAttribute('style')) f[0].removeAttribute('style');
		}
		flashed = [];
	}

	// ------------------------------------------------------------ 이벤트

	function cancelPending() {
		clearTimeout(pending);
		pending = 0;
	}

	// 문서 캡처 단계 — 영문 병기(문서 거품 단계)보다 먼저 보고 맡은 클릭에 krDef 표지를 단다.
	// 식별자 위의 한 번 클릭은 CLICK_WAIT 동안 두 번째 클릭을 기다렸다가 팝업을 띄운다 — 더블클릭은 식별자 찾기가 맡으므로
	// 그때 팝업이 떴다 사라지지 않게 한다.
	function onClick(e) {
		if (e.button !== 0) return;
		var t = e.target;
		if (!t || t.nodeType !== 1) return;
		if (e.detail > 1) {  // 더블클릭의 두 번째 클릭
			if (pending) { cancelPending(); e.krDef = true; }
			return;
		}
		if (t.closest('#kr-find')) return;                          // 찾기 막대
		var open = isOpen(), inPop = open && pop.contains(t);
		if (inPop && t.closest('a, button, .kr-def-head')) return;  // 팝업의 조작부·링크는 팝업이 처리
		if (selecting(e)) return;                                    // 글자를 끌어 고름
		var h = t.closest(IGNORE) ? null : hitWord(e.clientX, e.clientY);
		if (h && !inPop && isDefSite(h)) h = null;
		cancelPending();
		if (h) {
			e.krDef = true;
			var word = h.word, sx = window.pageXOffset, sy = window.pageYOffset;
			var at = { left: h.rect.left + sx, top: h.rect.top + sy, bottom: h.rect.bottom + sy };
			pending = setTimeout(function () {
				pending = 0;
				if (!inPop) show(word, at);
				else if (isOpen() && word !== cur.name) go(word);
			}, CLICK_WAIT);
			return;
		}
		if (open && !inPop) hide();
	}

	// 가리킨 식별자(h, 없으면 null) — 낱말에 바탕을 깔고 그 글자를 품은 요소의 커서를 손가락으로 바꾼다.
	function setHover(h) {
		var el = h ? h.node.parentNode : null;
		if (!h || !hotRange || hotRange.startContainer !== h.node || hotRange.startOffset !== h.start) setHot(h);
		if (hoverEl === el) return;
		if (hoverEl) {
			hoverEl.style.cursor = hoverPrev;
			if (!hoverHad && !hoverEl.getAttribute('style')) hoverEl.removeAttribute('style');
		}
		hoverEl = el;
		if (!el) return;
		hoverHad = el.hasAttribute('style');
		hoverPrev = el.style.cursor;
		el.style.cursor = 'pointer';
	}

	function onMove(e) {
		if (e.pointerType && e.pointerType !== 'mouse') return;
		lastMove = e;
		if (moveFrame) return;
		moveFrame = requestAnimationFrame(function () {
			moveFrame = 0;
			var ev = lastMove, t = ev && ev.target, h = null;
			if (index && t && t.nodeType === 1 && !t.closest(IGNORE) && (ev.buttons & 1) === 0) {
				h = hitWord(ev.clientX, ev.clientY);
				if (h && isDefSite(h) && !(pop && pop.contains(t))) h = null;
			}
			setHover(h);
		});
	}

	function onKey(e) {
		if (e.key === 'Escape' && isOpen()) hide();
	}

	function init() {
		build();
		stat.has = function (name) { build(); return index.has(name); };
	}
	stat.fill = fill;
	stat.unpaint = function (sink) { if (KI) KI.unpaint(sink); else sink.length = 0; };
	window.KR_DEF = stat;

	doc.addEventListener('click', onClick, true);
	doc.addEventListener('mousedown', function (e) { downAt = { x: e.clientX, y: e.clientY }; }, true);
	doc.addEventListener('pointermove', onMove, { passive: true });
	doc.addEventListener('keydown', onKey);
	// 포인터가 창을 떠나거나 휠로 글자가 포인터 밑에서 움직이면 가리킨 표시를 뗀다(다음 움직임에서 다시 잡음).
	de.addEventListener('mouseleave', function () { setHover(null); });
	window.addEventListener('scroll', function () { if (hoverEl) setHover(null); }, { passive: true });
	window.addEventListener('resize', hide);
	function idle() {
		if (window.requestIdleCallback) requestIdleCallback(init, { timeout: 3000 });
		else setTimeout(init, 200);
	}
	// 한/영 전환 — 정의 문단의 꼴(머리말·strong)이 언어마다 달라 색인을 버리고 한가할 때 지금 언어로 다시 만든다(그 전에
	// 누르면 그때 만듦). 열려 있던 팝업은 닫는다(복제본과 그 식별자 색이 옛 언어임).
	// 식별자 찾기가 더블클릭을 맡음 — 기다리던 한 번 클릭을 버리고, 느린 더블클릭의 첫 클릭이 방금 띄운 팝업은 닫는다.
	doc.addEventListener('kr-find-open', function (e) {
		cancelPending();
		var t = e.detail && e.detail.target;
		if (isOpen() && !(t && pop.contains(t)) && Date.now() - shownAt < 700) hide();
	});
	doc.addEventListener('kr-lang', function () {
		cancelPending();
		hide();
		unflash();
		setHover(null);
		index = null;
		starts = new Map();
		idle();
	});
	if (doc.readyState === 'complete') idle(); else window.addEventListener('load', idle);
})();

/* 식별자 찾기 — 식별자를 더블클릭하면 문서 전체에서 그 식별자의 출현을 모두 칠하고, 찾기 막대로 하나씩 오간다.
 *
 * 브라우저의 찾기 막대(Ctrl+F)는 스크립트로 열거나 검색어를 넣을 수 없어 같은 일을 하는 막대를 따로 둔다. Ctrl+F는 가로채지 않는다.
 * 더블클릭 — 누른 자리의 낱말([A-Za-z0-9_] 연속)이 식별자일 때만 찾는다. 식별자는 꼴(밑줄·대소문자 섞임·글자+숫자),
 *   식별자 정의 색인에 있는 이름, 코드 식별자 집합의 낱말(코드 블록·인라인 code 안이거나, 번역 단위 안에서 식별자 색이
 *   칠하는 낱말일 때 — 영어 상태는 상수만, 영어 문장의 일반 낱말과 겹치므로)이다. 그 밖의 낱말은 브라우저의 낱말 선택만 일어난다. 낱말 선택은 그대로 둔다(바로 복사할
 *   수 있게). 누른 그 출현이 "현재"가 된다. 정의 팝업은 한 번 클릭을 잠시 기다렸다 띄우므로 더블클릭 때는 뜨지 않는다.
 * 일치 — 식별자 꼴의 검색어는 낱말 단위·대소문자 구분(mode는 mode_info·YMode 안에서 잡지 않음). 막대에 직접 넣은 검색어가
 *   식별자 꼴이 아니면(한글·공백·기호가 섞임) 부분 문자열·대소문자 무시로 찾고, 검색어의 공백은 스페이스와 줄어들지 않는
 *   공백(U+00A0·U+202F 등) 어느 것과도 맞는다(SPACE_CH). 텍스트 노드 하나 안에서만 맞춘다.
 * 범위 — body의 텍스트 전부(번역문·원문·코드·표·열린 정의 팝업). 목차, 장치 자신(버튼 줄·찾기 막대·영문 병기 상자·호출 관계
 *   패널·따라가기 띠·출발점 목록·코멘트 상자 — 이 장치들 안에서는 더블클릭으로 찾기를 열지도 않음), 문서의
 *   단추·떠 있는 안내 상자·스크립트·hidden 요소·수식의 보조 MathML은 뺀다. 좁은 화면에서 접힌 장(div.section-content)과 닫힌
 *   details는 세고, 그 안의 출현으로 이동할 때 편다.
 * 칠하기 — CSS Custom Highlight(kr-find 전체, kr-find-cur 현재 — 바탕색만 주어 식별자 글자색과 함께 보임). StaticRange라 본문
 *   DOM·배치가 그대로다. 출현은 MAX개까지 세고 넘으면 "N+"로 보인다. kr-find에는 화면 근처의 출현만 등록한다 — 출현을
 *   식별자 색 장치(KR_IDENT.track)에 맡겨, 식별자 색과 같은 블록 좌표·같은 범위(화면 위아래 1.5 화면)로 고르고 스크롤 이벤트
 *   안에서 다시 고른다. Chrome은 DOM·스타일이 바뀐 프레임마다 등록된 구간을 모두 다시 맞추므로 흔한 낱말의 출현 수천 개를
 *   다 넣으면 스크롤이 버벅인다. 구간은 블록이 처음 등록될 때 만든다. 정의 팝업 층(#kr-def-layer — 안에서 스크롤함)의 출현은
 *   고르지 않고 늘 넣는다. 건수·이동 순서·현재 출현(kr-find-cur 하나)은 출현 목록 전체로 정한다. 이동하며 접힌 곳을 펴면
 *   스크롤하기 전에 블록 좌표를 다시 잰다.
 * 이동 — 다음·이전(끝에서 처음으로 돌아감). 출현이 화면 밖이거나 막대 아래 가장자리에 있으면 화면 가운데로 스크롤한다(가로로
 *   넘치는 코드 블록·팝업 내용 칸도 안에서 스크롤). 키: 막대가 열려 있을 때 Enter·F3 = 다음, Shift+Enter·Shift+F3 = 이전,
 *   Esc = 닫기(정의 팝업이 열려 있으면 Esc는 팝업만 닫음). 검색어 칸에서 Enter는 바뀐 검색어면 새로 찾고, 같으면 다음.
 * 다시 찾기 — 한/영 전환(kr-lang), 정의 팝업 열고 닫기·내용 바뀜(kr-def-render·kr-def-close) 때 같은 검색어로 다시 찾는다.
 *   현재 출현이 남아 있으면 그대로, 전환 때는 화면 맨 위 뒤의 첫 출현이 현재가 된다(스크롤하지 않음).
 * 이 API(Highlight·StaticRange)가 없는 브라우저에서는 기능을 끈다. 확인용으로 window.KR_FIND에 마지막 찾기의 시간·개수를 둔다.
 */
(function () {
	'use strict';
	var doc = document, body = doc.body, de = doc.documentElement;
	var KI = window.KR_IDENT;
	if (!body || !KI || !window.CSS || !CSS.highlights || typeof Highlight !== 'function' || typeof StaticRange !== 'function' ||
		!(doc.caretPositionFromPoint || doc.caretRangeFromPoint)) return;

	var MAX = 20000;   // 세는 출현 상한
	var PIN = '#kr-def-layer';  // 고르지 않고 늘 등록하는 층(안에서 스크롤해 창 스크롤로 다시 고를 수 없음)
	var EDGE = 14;    // 화면 가장자리 여백
	var GAP = 6;       // 버튼 줄과 막대 사이
	var IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
	var WORD_CH = /[A-Za-z0-9_]/;
	// 세지 않는 곳 — 목차·장치 자신(버튼 줄·찾기 막대·영문 병기 상자·호출 관계 패널·따라가기 띠·출발점 목록·코멘트 상자·제목 옆
	// 따라가기 단추)·문서의 단추·떠 있는 안내 상자 등. 코멘트 상자와 따라가기 띠의 글은 해설이라 본문의 출현이 아니고, 켜고 끔에
	// 따라 건수가 달라지지 않게 뺀다.
	var EXCLUDE = '#toc, #kr-bar, #kr-find, #kr-bi-layer, #kr-callh, #kr-step, #kr-st-starts, #kr-st-hl, #kr-cm-layer, #kr-cm-pop, #kr-cm-zoom, .kr-hstep, ' +
		'script, style, noscript, template, button, .dfn-panel, .ref-hint, [hidden], mjx-assistive-mml';
	// 더블클릭해도 찾지 않는 곳 — 링크(첫 클릭이 이동함)·조작부·목차·장치(세지 않는 장치 글에서 찾기를 열면 누른 출현이 목록에 없음)
	var NO_DBL = 'a, button, input, select, textarea, label, #toc, #kr-bar, #kr-find, #kr-bi-layer, #kr-callh, #kr-step, #kr-st-starts, #kr-st-hl, ' +
		'#kr-cm-layer, #kr-cm-pop, #kr-cm-zoom, .kr-def-head';

	var hlAll = new Highlight(), hlCur = new Highlight();
	hlCur.priority = 1;
	CSS.highlights.set('kr-find', hlAll);
	CSS.highlights.set('kr-find-cur', hlCur);

	var bar = null, input = null, countEl = null;
	var term = '', exact = true, matches = [], capped = false, cur = -1;
	var near = null;  // 화면 근처만 등록하도록 맡긴 모음(KI.track)
	var defOpen = false, refreshTimer = 0;
	var stat = window.KR_FIND = { ms: 0, count: 0, capped: false, term: '' };

	function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
	function isOpen() { return !!(bar && bar.parentNode); }
	function mk(m) { return new StaticRange({ startContainer: m.node, startOffset: m.start, endContainer: m.node, endOffset: m.end }); }

	// ------------------------------------------------------------ 찾기

	// 찾을 텍스트 노드(문서 순서). 요소마다 선택자를 맞춰 보는 걸러내기 콜백은 이 문서(요소 10만여 개)에서 0.1초 넘게 걸려,
	// 뺄 요소를 querySelectorAll로 한 번에 모으고 텍스트 노드의 부모 사슬을 요소별로 한 번만 따져 기억한다.
	function textNodes() {
		var ex = new Set(body.querySelectorAll(EXCLUDE)), memo = new Map(), out = [], t, p;
		memo.set(body, false);
		function skipped(el) {
			var v = memo.get(el);
			if (v === undefined) {
				v = ex.has(el) || !el.parentElement || skipped(el.parentElement);
				memo.set(el, v);
			}
			return v;
		}
		var w = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT, null);
		while ((t = w.nextNode())) {
			p = t.parentElement;
			if (p && !skipped(p)) out.push(t);
		}
		return out;
	}

	// 식별자 꼴이 아닌 검색어의 공백 한 글자는 스페이스와 화면에서 줄어들지 않는 공백(U+00A0·U+2000~U+200A·U+202F 등)
	// 어느 것과도 맞는다. 원본은 `§ 7.3.7`의 `§` 뒤에 좁은 공백(U+202F)을 쓰고 번역문·영문 데이터도 그 글자를 그대로 두므로,
	// 사람이 스페이스로 친 `§ 7.3.7`이나 화면에서 복사한 검색어가 같은 자리를 찾게 한다. 글자 하나가 글자 하나와 맞아
	// 출현의 자리·길이는 그대로다.
	var SPACE_CH = /[   -   　]/g;
	var SPACE_CLASS = '[ \\u00a0\\u2000-\\u200a\\u202f\\u205f\\u3000]';

	function collect(q, ex) {
		var list = [], nodes = textNodes(), i, m, s;
		var re = ex ? new RegExp('(?<![A-Za-z0-9_])' + q + '(?![A-Za-z0-9_])', 'g')
			: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(SPACE_CH, SPACE_CLASS), 'gi');
		capped = false;
		for (i = 0; i < nodes.length; i++) {
			s = nodes[i].data;
			if (ex && s.indexOf(q) < 0) continue;
			re.lastIndex = 0;
			while ((m = re.exec(s))) {
				if (list.length >= MAX) { capped = true; return list; }
				list.push({ node: nodes[i], start: m.index, end: m.index + m[0].length });
			}
		}
		return list;
	}

	// 문서 순서에서 출현 m이 기준 자리 ref {node, off}와 같거나 뒤인가
	function atOrAfter(m, ref) {
		if (m.node === ref.node) return m.start >= ref.off;
		return !!(ref.node.compareDocumentPosition(m.node) & Node.DOCUMENT_POSITION_FOLLOWING);
	}

	function firstFrom(ref) {
		var lo = 0, hi = matches.length;
		while (lo < hi) {
			var mid = (lo + hi) >> 1;
			if (atOrAfter(matches[mid], ref)) hi = mid; else lo = mid + 1;
		}
		return lo < matches.length ? lo : 0;
	}

	function caretAt(x, y) {
		if (doc.caretPositionFromPoint) {
			var cp = doc.caretPositionFromPoint(x, y);
			return cp && { node: cp.offsetNode, off: cp.offset };
		}
		var cr = doc.caretRangeFromPoint(x, y);
		return cr && { node: cr.startContainer, off: cr.startOffset };
	}

	// 화면 맨 위(막대 아래)의 문서 자리 — 본문 칼럼 가운데를 짚는다.
	function viewRef() {
		var br = body.getBoundingClientRect(), vw = de.clientWidth;
		var x = Math.round(clamp((Math.max(br.left, 0) + Math.min(br.right, vw)) / 2, 1, vw - 2));
		for (var y = barBottom() + GAP; y < window.innerHeight; y += 16) {
			var c = caretAt(x, y);
			if (c && c.node && c.node !== body && c.node !== de && !(c.node.nodeType === 1 && c.node.closest('#kr-bar, #kr-find'))) return c;
		}
		return null;
	}

	function setCount() {
		if (!countEl) return;
		countEl.textContent = matches.length ? (cur + 1) + '/' + matches.length + (capped ? '+' : '') : (term ? '없음' : '');
		countEl.title = capped ? '출현이 ' + MAX + '개를 넘어 그 뒤는 세지 않았습니다' : '';
		bar.classList.toggle('kr-find-none', !!term && !matches.length);
	}

	// 전체 출현을 비우고, 출현이 있으면 화면 근처만 등록하도록 맡긴다.
	function drop() {
		hlAll.clear();
		if (near) KI.untrack(near);
		near = null;
	}

	// 칠한다 — all이면 출현 목록이 새것이라 kr-find를 다시 맡기고, 늘 현재 출현을 다시 칠한다.
	function paint(all) {
		if (all) {
			drop();
			if (matches.length) {
				var list = matches, nodes = new Array(list.length);
				for (var i = 0; i < list.length; i++) nodes[i] = list[i].node;
				near = KI.track(nodes, function (idx) {
					var out = [];
					for (var k = 0; k < idx.length; k++) out.push(hlAll, mk(list[idx[k]]));
					return out;
				}, PIN);
			}
		}
		hlCur.clear();
		if (cur >= 0) hlCur.add(mk(matches[cur]));
		setCount();
	}

	// q를 찾는다. at = 현재로 삼을 자리 {node, off}(없으면 화면 맨 위 뒤의 첫 출현)
	function search(q, ex, at) {
		var t0 = performance.now();
		term = q;
		exact = ex;
		matches = q ? collect(q, ex) : [];
		cur = -1;
		if (matches.length) {
			var ref = at || viewRef();
			cur = ref ? firstFrom(ref) : 0;
		}
		paint(true);
		stat.ms = Math.round((performance.now() - t0) * 10) / 10;
		stat.count = matches.length;
		stat.capped = capped;
		stat.term = q;
	}

	// 같은 검색어로 다시 찾는다 — 현재 출현이 남아 있으면 그것, 없으면 useView면 화면 맨 위 뒤, 아니면 같은 차례 근처.
	function refresh(useView) {
		if (!isOpen() || !term) return;
		var old = cur >= 0 ? matches[cur] : null, oldIdx = cur;
		search(term, exact, old && old.node.isConnected ? { node: old.node, off: old.start } : null);
		if (!old || old.node.isConnected || useView || !matches.length) return;
		cur = clamp(oldIdx, 0, matches.length - 1);
		paint(false);
	}

	function later(useView) {
		clearTimeout(refreshTimer);
		refreshTimer = setTimeout(function () { refresh(useView); }, 0);
	}

	// ------------------------------------------------------------ 이동

	function barBottom() {
		return bar && bar.parentNode ? bar.getBoundingClientRect().bottom : 0;
	}

	// 출현을 보이게 한다 — 접힌 곳을 펴고, 안쪽 스크롤 상자와 창을 스크롤한다.
	function reveal(m) {
		var el = m.node.parentElement;
		if (!el) return;
		var opened = false;
		for (var d = el.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) { d.open = true; opened = true; }
		var sc = el.closest('.section-content.collapsed');  // 좁은 화면에서 접힌 장
		if (sc) {
			var tb = doc.querySelector('button.section-toggle[data-section="' + sc.id + '"]');
			if (tb) tb.click(); else sc.classList.remove('collapsed');
			opened = true;
		}
		// 편 곳 뒤의 블록 좌표가 밀렸으므로 스크롤하기 전에 다시 잰다(스크롤 이벤트 안의 고르기가 새 좌표를 쓰게)
		if (opened) KI.measure();
		var r = doc.createRange();
		r.setStart(m.node, m.start);
		r.setEnd(m.node, m.end);
		var q = r.getBoundingClientRect();
		if (!q.width && !q.height) return;  // 보이지 않는 자리
		for (var p = el; p && p !== body && p !== de; p = p.parentElement) {
			var cs = getComputedStyle(p), pr = null;
			if (/auto|scroll/.test(cs.overflowX) && p.scrollWidth > p.clientWidth) {
				pr = p.getBoundingClientRect();
				if (q.left < pr.left || q.right > pr.left + p.clientWidth) p.scrollLeft += q.left + q.width / 2 - pr.left - p.clientWidth / 2;
			}
			if (/auto|scroll/.test(cs.overflowY) && p.scrollHeight > p.clientHeight) {
				pr = pr || p.getBoundingClientRect();
				if (q.top < pr.top || q.bottom > pr.top + p.clientHeight) p.scrollTop += q.top + q.height / 2 - pr.top - p.clientHeight / 2;
			}
			if (pr) q = r.getBoundingClientRect();
		}
		var vh = window.innerHeight, vw = de.clientWidth;
		var dy = q.top < barBottom() + GAP || q.bottom > vh - GAP ? q.top + q.height / 2 - vh / 2 : 0;
		var dx = q.left < 0 || q.right > vw ? q.left + q.width / 2 - vw / 2 : 0;
		if (dx || dy) window.scrollTo({ left: window.pageXOffset + dx, top: window.pageYOffset + dy, behavior: 'instant' });
	}

	function step(d) {
		if (!matches.length) return;
		if (!matches[cur] || !matches[cur].node.isConnected) refresh(false);
		if (!matches.length) return;
		cur = (cur + d + matches.length) % matches.length;
		var sel = window.getSelection && window.getSelection();
		if (sel && !sel.isCollapsed && !(input && input === doc.activeElement)) sel.removeAllRanges();  // 더블클릭 때 고른 낱말
		paint(false);
		reveal(matches[cur]);
	}

	// ------------------------------------------------------------ 막대

	function button(cls, text, title, fn) {
		var b = doc.createElement('button');
		b.type = 'button';
		b.className = cls;
		b.textContent = text;
		b.title = title;
		b.setAttribute('aria-label', title);
		b.addEventListener('click', fn);
		return b;
	}

	// 막대의 top — 버튼 줄 아래. 보이는 화면 따라가기(KR_VIEW)가 있으면 버튼 줄의 변환 전 아래 끝으로 정하고 같은 변환을 받는다.
	function place() {
		var b = doc.getElementById('kr-bar'), v = window.KR_VIEW;
		var top = b && b.getBoundingClientRect().height ? (v ? v.bottom(b) : b.getBoundingClientRect().bottom) + GAP : EDGE;
		bar.style.top = Math.round(top) + 'px';
		if (v) v.sync(bar);
	}

	function open() {
		if (!bar) {
			bar = doc.createElement('div');
			bar.id = 'kr-find';
			bar.setAttribute('role', 'search');
			input = doc.createElement('input');
			input.type = 'text';
			input.className = 'kr-find-input';
			input.spellcheck = false;
			input.autocomplete = 'off';
			input.setAttribute('aria-label', '찾을 말 — 식별자는 낱말 단위·대소문자 구분, 그 밖의 말은 부분 일치·대소문자 무시');
			input.title = input.getAttribute('aria-label');
			countEl = doc.createElement('span');
			countEl.className = 'kr-find-count';
			countEl.setAttribute('aria-live', 'polite');
			bar.appendChild(input);
			bar.appendChild(countEl);
			bar.appendChild(button('kr-find-prev', '↑', '이전 (Shift+Enter, Shift+F3)', function () { step(-1); }));
			bar.appendChild(button('kr-find-next', '↓', '다음 (Enter, F3)', function () { step(1); }));
			bar.appendChild(button('kr-find-close', '×', '닫기 (Esc)', close));
			input.addEventListener('keydown', function (e) {
				if (e.isComposing) return;
				if (e.key === 'Enter') {
					e.preventDefault();
					var v = input.value.trim();
					if (v !== term) {
						search(v, IDENT.test(v), null);
						if (cur >= 0) reveal(matches[cur]);
					} else {
						step(e.shiftKey ? -1 : 1);
					}
				} else if (e.key === 'Escape') {
					e.preventDefault();
					close();
				}
			});
		}
		if (!bar.parentNode) window.KR_UI().appendChild(bar);
		place();
	}

	// 막대를 닫으면 kr-find-close로 알린다(막대 아래로 비켜 있던 호출 관계 패널이 다시 올라옴).
	function close() {
		if (!isOpen()) return;
		clearTimeout(refreshTimer);
		if (input === doc.activeElement) input.blur();
		bar.remove();
		drop();
		hlCur.clear();
		matches = [];
		term = '';
		cur = -1;
		doc.dispatchEvent(new CustomEvent('kr-find-close'));
	}

	// ------------------------------------------------------------ 더블클릭

	// 텍스트 노드가 번역 단위 안인가 — 문단 단위이거나, 같은 부모 아래 앞쪽의 가장 가까운 단위 주석이 여는 주석임
	function inUnit(t) {
		if (t.parentNode.closest('[data-kr-u]')) return true;
		for (var n = t; n && n !== body; n = n.parentNode) {
			for (var s = n.previousSibling; s; s = s.previousSibling) {
				if (s.nodeType !== 8) continue;
				if (s.data === '/kr-u') break;
				if (s.data.lastIndexOf('kr-u:', 0) === 0) return true;
			}
		}
		return false;
	}

	function isIdentWord(w, t) {
		if (!IDENT.test(w)) return false;
		if (KI.shape(w)) return true;
		if (window.KR_DEF && window.KR_DEF.has && window.KR_DEF.has(w)) return true;
		if (!KI.code(w)) return false;
		if (t.parentNode.closest('pre, code')) return true;
		return inUnit(t) && KI.isIdent(w);
	}

	function onDblClick(e) {
		if (e.button !== 0) return;
		var t = e.target;
		if (!t || t.nodeType !== 1 || t.closest(NO_DBL)) return;
		var c = caretAt(e.clientX, e.clientY);
		if (!c || !c.node || c.node.nodeType !== 3) return;
		var s = c.node.data, a = c.off, b = c.off;
		while (a > 0 && WORD_CH.test(s.charAt(a - 1))) a--;
		while (b < s.length && WORD_CH.test(s.charAt(b))) b++;
		if (a === b) return;
		var w = s.slice(a, b);
		var r = doc.createRange();
		r.setStart(c.node, a);
		r.setEnd(c.node, b);
		var q = r.getBoundingClientRect();
		if (e.clientX < q.left - 2 || e.clientX > q.right + 2 || e.clientY < q.top - 2 || e.clientY > q.bottom + 2) return;
		if (!isIdentWord(w, c.node)) return;
		doc.dispatchEvent(new CustomEvent('kr-find-open', { detail: { target: t } }));
		open();
		input.value = w;
		search(w, true, { node: c.node, off: a });
	}

	doc.addEventListener('dblclick', onDblClick);
	doc.addEventListener('keydown', function (e) {
		if (!isOpen()) return;
		if (e.key === 'F3') {
			e.preventDefault();
			step(e.shiftKey ? -1 : 1);
			return;
		}
		if (e.target === input || e.ctrlKey || e.altKey || e.metaKey) return;
		if (e.key === 'Escape') {
			if (!defOpen) close();
		} else if (e.key === 'Enter') {
			var a = doc.activeElement;
			if (a && a !== body && a !== de && a.closest('a, button, input, select, textarea, [contenteditable]')) return;
			e.preventDefault();
			step(e.shiftKey ? -1 : 1);
		}
	}, true);
	doc.addEventListener('kr-lang', function () { later(true); });
	doc.addEventListener('kr-def-open', function () { defOpen = true; });
	doc.addEventListener('kr-def-render', function () { later(false); });
	doc.addEventListener('kr-def-close', function () { defOpen = false; later(false); });
	window.addEventListener('resize', function () { if (isOpen()) place(); });
	doc.addEventListener('kr-view', function () { if (isOpen()) place(); });
})();

/* 호출 관계 — 지금 보고 있는 절을 호출하는 절(들어오는 호출)과 그 절이 호출하는 절(나가는 호출)을 본문 오른쪽 여백의 패널에
 * 보인다(코덱 공용). 스펙의 프로세스 절은 프로그래밍의 함수처럼 다른 절을 부르므로, 편집기의 호출 계층 보기와 같은 일을 절
 * 단위로 한다.
 *
 * 그래프 — 노드는 번호 있는 절 제목(data-level). 요소가 속한 절은 문서 순서상 그 앞의 가장 가까운 제목이고, 번호 없는 제목
 *   (머리말·Index·References) 뒤의 요소는 어느 절에도 속하지 않는다. 처음 켤 때(켜진 채 열면 한가할 때) 한 번 만든다.
 *   링크 간선    본문의 a[href^="#"]가 다른 절 제목을 가리키면 소속 절 → 대상 절. 그 링크가 든 문장에 호출 표지(invoke·
 *                invocation·is called·call to/of·function call·calling)가 있으면 호출, 없으면 참조다. 번역 단위의 문장은
 *                영문 병기 데이터(KR_EN)의 원문으로 판정하므로 한/영 전환 상태와 무관하게 같은 그래프가 나온다(화면 글자로
 *                판정하는 곳에서는 한국어 표지 "호출"·"시작된다"도 본다).
 *   방향 뒤집기  "This process is triggered by a call to f … in § N"처럼 링크가 부르는 쪽을 가리키는 문장은 대상 절 → 소속 절
 *                참조로, "f is invoked at the start of § N"·"called at the end of § N"·"invoked during § N"은 대상 절 →
 *                소속 절 호출로 단다.
 *   함수 대응    "The function call to f indicates that the X process specified in § N is invoked", "f is a function call that
 *                indicates/invokes … § N", "When (the function) f is called, … § N … is invoked", "the call to f invokes …
 *                § N", "f( i ) denotes an invocation of … § N", "This function call invokes …"(앞 문장의 call to f), "When
 *                this function is called, …"(앞 문장의 f)는 f → § N이다. 이런 문장의 링크는 함수 설명이라 참조로 센다(호출은
 *                코드의 f( 가 셈). "This process is triggered/invoked … call to f"와 "f is invoked at the start of § N"류는
 *                그 문장이 든 절이 f의 절이고, 코드 블록·신택스 테이블의 "f( … ) {" 줄은 f를 그 절에서 정의한다. 이것들이
 *                없을 때만 "f is a function call that …"·"The function f( … ) indicates/returns …"를 설명하는 절을 f의 절로
 *                본다. 한 이름이 어떤 절과 그 상위 절에 함께 대응하면 하위 절만 둔다. 코드에 f( 꼴로 나오지 않는 이름과
 *                4장(표기 규약 — 수학 함수·서술자)은 대응에서 뺀다.
 *   함수 간선    코드 블록(pre)·신택스 테이블 칸에서 대응이 있는 이름이 f( 꼴로 나오면 그 코드의 절 → f의 절 호출. 정의 줄과
 *                같은 절 안의 호출은 뺀다. 한 이름이 여러 절에 대응하면 모두 간선으로 넣고 "모호"를 단다.
 *   보조 짝      한 절에 함수가 여럿 대응하면 다른 절이 그 절의 주제가 아닌 보조 함수만 빌려 쓰는 짝이 생기고(7.12.2 →
 *                5.20.7.6의 is_inter_ref_frame), 이런 짝이 절 단위 순환을 만들어 그래프를 복잡하게 한다. 그래서 절마다 주 함수를
 *                정하고(mainFns), 짝의 호출 자리가 모두 주 함수가 아닌 함수 이름이고 참조 자리가 없으면 그 짝을 보조 짝(p.aux)으로
 *                둔다. 링크 호출 자리("… process is invoked")는 주제 호출이고, 주제 호출과 섞이거나 참조를 겸한 짝은 보조 짝이
 *                아니다. 주 함수 — 대응한 함수가 하나면 그것, 제목이 "… functions"인 함수 모음 절은 모두, 함수 이름 낱말과 절
 *                제목 낱말이 맞으면(titleScore — 함수 낱말의 50% 이상·제목 낱말의 34% 이상) 가장 잘 맞는 것, 아니면 본문
 *                문장으로만 대응한 함수가 하나일 때 그것이다. 그래도 정해지지 않는 절은 모두 주 함수로 본다(잘못 가려지는 것보다
 *                덜 가려지는 편이 안전하므로).
 * 패널 — 머리줄은 단추(참조 보임, 보조 보임, 깃 그래프, 모두 접기, 깃 그래프에서는 모두 접기 대신 깊이 1·2·3 — 깃 그래프 단추가 두 보기에서 같은 자리에 있도록 그 뒤에서만 바뀐다)다. 고정 단추는 지금 절 줄의 오른쪽 끝에 둔다(placePin). 관계가 없는 절은 지금 절 줄 하나만, 번호 없는 절(머리말·Index 등)은 그 제목 한 줄만 보인다. 그 아래가 한 줄기 호출 나무다. 가운데 줄이 지금 보고 있는 절(화면 위에서 화면
 *   높이 × BASE 지점을 지난 마지막 절 제목 — 스크롤을 따라감)이고 굵은 글자·바탕으로 구별한다. 그 위에 이 절을 호출하는 절,
 *   아래에 이 절이 호출하는 절을 둔다. 묶음 머리말은 두지 않고 방향은 자리로 읽는다(펼침 단추의 title만 방향을 말함).
 *   항목은 번호·제목과 자리 수(×N)다. 호출이 있는 항목이 지금 절 쪽, 참조만 있는 항목(흐린 글자에 "참조" 표지)이 그 바깥이다
 *   — 아래쪽은 호출 다음 참조, 위쪽은 거울상이라 참조 다음 호출이다. 보조 짝은 "보조" 단추(기억, 기본 꺼짐)를 켰을 때만 보이고
 *   호출 무리 안에서 흐린 글자에 "보조" 표지(title이 빌려 쓴 함수 이름)를 단다. 같은 무리 안은 위에서 아래로 본문에 나오는 순서다 — 짝의
 *   자리(×N이 도는 자리) 가운데 호출하는 절 안에서 가장 앞선 자리의 문서 순서라, 아래쪽은 이 절 본문이 부르는 차례대로, 위쪽은
 *   부르는 자리가 문서에 나오는 차례대로 놓인다(절 번호 순이 아니라 읽는 차례를 따르게). 호출하는 절 안에 자리가 없는 짝(방향
 *   뒤집기만 있음)은 무리의 끝이다. 자리마다 매기는 문서 순번은 그래프를 만들 때 한 번 정한다(같은 번역 단위 안은 원문 글자 위치
 *   순이라 한/영 전환과 무관). 항목 글자를
 *   누르면 그 절로 가고, ×N을 누르면 그 호출 자리(링크, 또는 코드의 함수 이름)로 차례로 가서 잠시 짚는다. 호출 자리를 보는
 *   동안은 절을 따라가지 않고 사람이 스크롤하면 다시 따라간다. ▸로 한 단계씩 더 펼친다 — 아래쪽 항목은 그 항목이 호출하는
 *   절을 항목 아래에, 위쪽 항목은 그 항목을 호출하는 절을 항목 위에 낸다. 이미 사슬에 나온 절은 "순환"을 달고 펼치지 않는다.
 *   들여쓰기는 위에서 아래로 호출 순서대로 한 단(폭은 bilingual.css가 정함)씩 깊어진다. 위쪽에서 지금 보이는 가장 깊은
 *   단계 수가 D면 위쪽 d단계 항목은 (D − d)단, 지금 절은 D단, 아래쪽 d단계 항목은 (D + d)단이다 — 위쪽을 펼치면 지금 절과
 *   아래쪽이 함께 밀리고 접으면 돌아온다(목록 꼭대기의 --kr-ch-top이 D, 항목의 --d가 d). 펼친 뒤에는 새로 나온 직계 한
 *   단과 누른 줄이 보이도록 패널이 내용만큼 자란다 — 높이 상한(넓은 화면은 화면 아래 끝, 띠는 화면 높이의 SHEET_H배)에
 *   닿기 전에는 패널 안 스크롤이 생기지 않는다. 상한을 넘으면 새로 나온 직계 한 단(많으면 누른 줄에 가까운 쪽부터 목록에
 *   드는 만큼)과 누른 줄이 함께 보이는 것이 먼저고, 그 안에서 누른 줄이 화면에서 가장 적게 움직이게 스크롤한다(keepRow).
 *   접을 때는 누른 줄이 제자리에 있게 한다. 절이 바뀌어 다시 그리면 지금 절 줄이 보이게 한다(넘치면 지금 절을 보이는 높이의
 *   ROOT_AT 자리에 둠).
 * 깃 그래프 보기 — "깃 그래프" 단추(켜짐 기억, 기본 꺼짐)는 호출 관계를 커밋 그래프 모양으로 보인다. 나무와 달리 펼치기가
 *   없고("모두 접기"와 ▸를 쓰지 않음), 머리줄의 깊이 단추 1·2·3(기억, 기본 1)이 지금 절에서 위쪽(이 절을 호출하는 쪽)·아래쪽
 *   (이 절이 호출하는 쪽)으로 처음에 몇 단계까지 한 번에 그릴지 정한다. "참조" 단추를 끄면 참조만 있는 간선은, "보조" 단추를
 *   끄면 보조 짝은 따라가지도 그리지도 않는다(visible — 선 수·깊이·레인·더 놓을 것 판정에서도 빠짐).
 *   점 누름 — 지금 절이 아닌 점을 누르면 그 절에서 그 쪽 방향으로 한 단계 더 나아간 절을 모두 놓는다(깊이 밖이어도). 이미 놓인
 *     절은 새 점 없이 선으로 잇는다. 다시 누르면 그 누름으로 놓인 절과 그 아래로 더 펼친 것을 거둔다. 점 모양은 누르면 무엇이
 *     되는지를 말한다 — 눌러서 거둘 수 있는 점(펼친 점)은 고리 크기로 꽉 채운 점, 눌러서 더 놓을 수 있는 점은 빈 고리를 두른
 *     점, 눌러도 바뀌지 않는 점(끝 점, 깊이 단추로 이미 짝을 다 그린 점)은 작은 점이다. 누름 영역은 그래프 칸 폭 × 이웃 줄과의
 *     가운데까지라 점보다 넓다(SVG에 직접 단 처리기 — 폰의 터치 보정이 누름을 항목 줄로 옮기지 않게). 펼친 상태(gexp)는
 *     절·깊이·참조·보조·보기가 바뀌면 비운다(render).
 *   점 위 강조 — 마우스(또는 펜)를 점의 누름 영역(지금 절 포함)에 올리면 그 점에서 나가고 드는 선 전부와 이어진 점·항목 줄을
 *     강조하고 나머지는 흐리게 한다(setHover). 선은 간선마다 따로 그리므로 세로선을 함께 쓰는 형제 선도 하나씩 강조된다. 손가락
 *     누름은 hover가 없으므로 강조하지 않고(pointerType), 벗어나거나 다시 그리면(펼침·깊이·참조·절 바뀜·크기 변화) 지운다.
 *   한 절 한 점 — 범위 안의 절은 한 줄에 한 번만 나온다. 자리는 지금 절에서 가장 짧은 거리의 쪽이고(두 쪽을 한 단계씩 함께
 *     넓혀 먼저 닿은 쪽, 같은 단계면 아래쪽), 한 쪽에 놓인 절은 그 쪽 방향으로만 더 따라간다. 줄은 나무를 깊이만큼 다 펼친 순서
 *     (visible의 차례 — 본문에 나오는 순서, 깊이 우선)에서 처음 만나는, 거리가 하나 짧은 부모 아래(위쪽은 위)에 놓는다. 나무처럼
 *     같은 절을 경로마다 되풀이하지 않으므로 같은 절을 여러 절이 부르는 구조가 한 점으로 모여 보인다.
 *   줄 순서 — 부모 다음에 자식의 하위 나무를 나무와 같은 차례(본문에 나오는 순서)로 둔다(위쪽은 이를 뒤집은 거울상). 읽는 차례가
 *     나무 보기와 같아야 두 보기를 오가도 줄을 다시 찾지 않기 때문이다.
 *   간선 — 나무를 깊이 N까지 펼쳤을 때 나올 간선 전부(아래쪽은 거리 < N인 절의 나가는 짝, 위쪽은 들어오는 짝)와 펼친 점의 그 쪽
 *     짝 전부를 모두 선으로 그린다. 호출받는 절이 아래 줄이면 앞으로 가는 선, 위 줄이면 되돌아가는 선이다.
 *   선 모양(git 커밋 그래프) — 모든 선이 한 꼴이다. 출발 점에서 세로로 나가 도착 줄에서 둥글게 꺾여 도착 점으로 든다. 앞으로
 *     가는 선의 출발 점은 지금 절에 가까운 쪽(아래쪽은 호출하는 절이 내려가고, 위쪽은 거울상으로 호출받는 절이 올라감)이고,
 *     되돌아가는 선은 호출하는 절에서 거슬러 올라가 도착 점 쪽 끝에 화살촉을 단다(위→아래 규약을 거스르므로). 자식 점은 자식 수와
 *     무관하게 부모 점보다 한 칸 옆 레인에 놓이고, 같은 부모의 자식으로 가는 선은 부모 점에서 나가는 세로선 하나를 함께 쓴다(곧은
 *     세로선으로 두 점을 잇지 않으므로 한 세로선 위의 점들이 사슬로 잘못 읽히지 않음). 합치기(다른 부모 아래에 이미 놓인 절로
 *     가는 선)와 되돌아가는 선은 출발 점의 레인을 그대로 따라가되, 중간 줄의 점을 관통하거나 곧은 선이 되거나 다른 출발 점의
 *     세로선과 같은 구간을 지나게 되면 그 선만 바깥쪽 빈 레인으로 비켜 간다(graphModel). 자기 자신을 호출하는 절(재귀 —
 *     G.selfCall)은 점 옆 작은 고리다.
 *   레인 — 지금 절이 레인 0이고, 틀(아래쪽은 아래로, 위쪽은 위로 읽는 줄 순서)의 차례대로 점을 놓은 뒤 합치기·되돌아가는 선의
 *     레인을 화면 줄 기준으로 정한다. 한 레인의 한 구간은 한 출발 점의 선만 쓰므로 다른 출발 점의 선이 같은 세로 구간을 함께
 *     지나지 않고, 점을 다른 선이 관통하지 않는다(가로로 엇갈리는 것은 있음). 끝난 레인은 다시 쓴다.
 *   폭 — 그래프 칸은 레인 수 × 레인 간격(LANE)이고 목록 폭의 GRAPH_MAX를 넘으면 레인 간격을 LANE_MIN까지 줄인다. 항목 글자는
 *     모두 그래프 칸 오른쪽의 한 세로 줄에서 시작한다. 절 수가 MAX_ROWS를 넘으면(점 누름으로 놓인 절 포함) 가까운 절부터 그만큼만
 *     그리고 알림 줄을 둔다.
 *   색·점 — 선을 내는 출발 점마다 LANE_COLORS를 돌려 쓰고(지금 절의 선은 첫 색), 점은 그 점으로 드는 부모 선의 색이다. 참조만
 *     있는 간선은 점선, 그 점은 속이 빈 점이며(펼친 점은 참조여도 꽉 채움), 지금 절의 점은 크고 테두리가 있다. 보조 짝의 선은
 *     출발 점과 무관하게 회색(AUX_COLOR) 실선이고 화살촉도 회색이다 — 주제 호출의 색 선과 참조의 점선 어느 쪽과도 구별되게.
 *     보조 선으로 놓인 점은 같은 규칙으로 회색이고, 그 점에서 나가는 선은 출발 점 색 규칙을 따른다.
 *   줄 — 항목 글자는 그 절로 가고, ×N은 그 줄을 놓은 부모와의 짝의 자리를 돈다(한 줄로 여러 간선이 들어와도 대상이 하나로
 *     정해지게 — title이 그 부모를 말함). 고정·참조·보조·hold 알림·띠의 높이 처리는 나무와 같다. 절이 바뀌면 다시 계산해
 *     그리고 지금 절 줄이 보이게 한다(centerRoot). 나무의 펼친 상태는 그래프로 갈 때 떼어 두었다가 같은 절·같은 참조·보조 상태로
 *     돌아오면 되붙인다. 줄 높이는 제목 줄바꿈으로 달라지므로 점 자리를 재어 목록 내용 위에 겹친 SVG 하나에 그리고(점의 누름
 *     영역 밖에서는 누름을 가로채지 않음), 목록 크기가 바뀌면(패널 폭, 글꼴 로드, 띠 펴기 — ResizeObserver) 다음 프레임에 다시
 *     맞춘다.
 * 자리 — 넓은 화면은 본문 칼럼 오른쪽 여백에 화면 고정(position: fixed), 여백이 MIN_W보다 좁으면 화면 아래에 붙는 접이식
 *   띠다. body 끝에 붙고 흐름 밖이라 본문 배치가 바뀌지 않는다. 오른쪽 여백 규약(영문 병기 머리 주석) — 켤 때
 *   kr-margin-on(detail.by = 'callh')을 보내고, 영문 병기의 것('bi')을 받으면 끈다. 코멘트와는 함께 켜지며, 패널이 코멘트
 *   층(여백 상자·표지)보다 위에 뜨고 코멘트의 떠 있는 상자·그림 크게 보기보다는 아래다(z-index — bilingual.css #kr-callh).
 *   그래서 좁은 화면의 띠가 떠 있는 상자를 가리지 않는다. Esc는 떠 있는 상자·그림 크게 보기가 열려 있으면 그쪽이 먼저 받는다.
 * 따라가기 — 지금 절 줄의 ▶, 또는 본문 절 제목 옆의 ▶(걸음이 있는 절만 — 제목 옆 단추 주석)로 그 절에서 시작해 호출 자리를 디버거처럼
 *   한 걸음씩 따라간다(띠 #kr-step, 몸·걸음은 stepData). 패널과 따로 돈다 — 패널이 꺼진 채로 시작·진행·끝내기가 되고, 패널을 켜고
 *   꺼도 따라가기는 이어지며 띠만 다시 놓는다(bandFollow).
 *   신택스 표로 된 함수 몸의 걸음은 연속한 표 줄들이다 — 걸음 설명(window.KR_CM.steps)이 덮는 줄은 그 범위, 나머지는 자동 규칙
 *   (rowSteps 위 주석). 줄 범위 걸음이면 띠 맨 위 상자에 걸음 설명과 든 구문 요소의 정의를 싣는다(renderDesc — "설명" 단추로 접고
 *   폄, 기억). 걸음 설명은 코멘트 데이터 파일에 들지만 코멘트 단추와 무관하게 쓰이고, 걸음 설명이 없는 코덱(AV1)은 자동 규칙만 쓴다.
 * 그래프·절 위치는 본문에서만 모은다 — 화면 장치의 층·패널(코멘트 상자의 § 링크 포함)은 SKIP으로 건너뛴다.
 * 성능 — 절 제목 위치를 재어 두고 스크롤 때는 이분 탐색만 한다(rAF로 묶음). 본문 크기·창 크기·body class·한/영 전환으로
 *   배치가 바뀌면 다시 잰다. 패널은 절이 바뀔 때만 다시 그린다.
 * 확인용으로 window.KR_CALLH에 그래프 크기·구축 시간, 마지막 스크롤 처리(tickMs)·다시 그리기(renderMs) 시간, 간선 목록
 * edges()(짝마다 보조 여부 aux·빌려 쓴 보조 함수 auxFns), 자기 호출 selfCalls(), 함수 대응 fns()(보조 함수로 보는 절 auxAt),
 * 상태 state(), 깃 그래프 모형 요약 graph()를 둔다.
 */
(function () {
	'use strict';
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!body || !doc.createRange || typeof Map !== 'function' || !('content' in doc.createElement('template'))) return;

	var STORE_KEY = 'kr-callh';        // 켜짐·꺼짐
	var STORE_REF = 'kr-callh-ref';    // 참조만 있는 항목을 보임(기본 보임)
	var STORE_AUX = 'kr-callh-aux';    // 보조 짝을 보임(기본 숨김)
	var STORE_FOLD = 'kr-callh-fold';  // 화면 아래 띠를 접음
	var STORE_GRAPH = 'kr-callh-graph';  // 깃 그래프 보기(기본 꺼짐 — 들여쓴 나무)
	var STORE_DEPTH = 'kr-callh-depth';  // 깃 그래프의 깊이(1·2·3, 기본 1)
	var LANE = 10;         // 깃 그래프 레인 간격(px) — 여백 패널이 좁고 모든 줄의 글자가 가장 깊은 레인 오른쪽에서 시작하므로 나무의 한 단(14px)보다 좁게
	var LANE_MIN = 5;      // 레인이 많을 때 줄여 쓰는 레인 간격의 하한
	var GRAPH_MAX = 0.4;   // 그래프 칸 폭의 상한 = 목록 폭 × 이 값(글자 칸을 남기려고 — 넘으면 레인 간격을 줄임)
	var LANE_GAP = 4;      // 깃 그래프 칸(가장 깊은 레인)과 항목 글자 사이
	var HIT_END = 12;      // 깃 그래프 맨 위·맨 아래 줄 점의 누름 영역 — 점 가운데에서 바깥쪽으로(다른 줄은 이웃 줄과의 가운데까지)
	var MAX_ROWS = 300;    // 깃 그래프에 놓는 절 수의 상한(지금 절 빼고) — 넘으면 가까운 절부터 이만큼만 그리고 알림 줄을 둠
	var LANE_COLORS = ['#2b6cb0', '#dd6b20', '#2f855a', '#d53f8c', '#6b46c1', '#0987a0'];  // 선을 내는 주인마다 돌려 씀(지금 절의 선이 첫 색)
	var AUX_COLOR = '#a0aec0';  // 보조 짝의 선·화살촉과 보조 선으로 놓인 점(주인 색과 무관)
	var GAP = 16;          // 본문 칼럼 오른쪽 끝과 패널 사이
	var EDGE = 12;         // 화면 가장자리 여백
	var MIN_W = 220;       // 여백이 이보다 좁으면 화면 아래 띠
	var SHEET_H = 0.42;    // 띠 높이 상한 = 화면 높이 × 이 값
	var SHEET_W = 760;     // 띠 폭 상한(오른쪽 끝에 맞춤 — 항목 글자와 ×N이 멀어지지 않게, 왼쪽 목차 사이드바의 단추를 덮지 않게)
	var BASE = 0.3;        // 지금 보고 있는 절의 기준선 = 화면 위에서 화면 높이 × 이 값(목차 강조의 CUR_BASE와 같은 값)
	var SITE_AT = 0.3;     // 호출 자리로 갈 때 그 자리를 놓는 높이 = 화면 높이 × 이 값
	var FLASH_MS = 1800;   // 이동한 자리를 짚어 두는 시간
	var MIN_H = 120;       // 넓은 화면 패널 높이 상한의 하한(창이 낮아도 이 높이는 둠)
	var ROOT_AT = 0.4;     // 목록이 넘칠 때 지금 절 줄을 놓는 높이 = 목록의 보이는 높이 × 이 값(위쪽 가까운 호출자와 아래쪽이 함께 보이게)
	var EN = window.KR_EN || {};
	var HL = !!(window.CSS && CSS.highlights && typeof Highlight === 'function');
	var SKIP = '#toc, #kr-bar, #kr-find, #kr-bi-layer, #kr-def-layer, #kr-callh, #kr-step, #kr-st-starts, #kr-st-hl, #kr-cm-layer, #kr-cm-pop, #kr-cm-zoom, .kr-hstep';
	var BLOCK = 'p, li, td, th, dd, dt, figcaption, caption, blockquote';
	var BLOCK_TAG = /^(?:P|LI|TD|TH|DD|DT|DIV|FIGCAPTION|CAPTION|BLOCKQUOTE|SECTION|BODY|UL|OL|TABLE|TR|PRE)$/;
	var NO_FN = /^4(?:\.|$)/;  // 함수 대응에서 빼는 장(표기 규약)
	var KEYWORD = /^(?:if|for|while|switch|else|do|return|sizeof)$/;
	var DEF_LINE = /^[ \t]*([A-Za-z_][A-Za-z0-9_]*)[ \t]*\([^()]*\)\s*\{[ \t]*$/gm;  // 인자 목록이 여러 줄이어도 됨
	var CALL_TOK = /\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
	var CALL_EN = /\binvok|\binvocation\b|\bis\s+called\b|\bcalls?\s+(?:to|of)\b|\bfunction\s+calls?\b|\bcalling\b/i;
	var CALL_KO = /호출|시작된다/;
	var WORDS = /invok|call|trigger|function|denotes|호출/i;  // 링크가 없는 글 가운데 함수 대응 문형을 볼 것
	var HREF = /href="#([^"]+)"/g;

	// 함수 대응 문형 — 공백 자리는 줄바꿈을 포함한 공백 연속으로 맞춘다.
	var NAME = '([A-Za-z_][A-Za-z0-9_]*)', ARGS = '(?:\\s*\\([^()]*\\))?';
	function rx(src, flags) { return new RegExp(src.replace(/ /g, '\\s+'), flags); }
	var P_CALL_OF = rx('\\bcalls? (?:to|of) (?:the function )?' + NAME + '(?:\\s*\\(\\s*\\))? (?:indicates?|invokes?|specifies)\\b', 'g');
	var P_WHEN = rx('\\bWhen (?:the function |the )?' + NAME + ARGS + '(?: function)? is (?:called|invoked)\\b', 'g');
	var P_INVOKES = rx('\\b' + NAME + ' invokes\\b', 'g');
	var P_THIS_CALL = rx('\\bThis function call invokes\\b', 'g');
	var P_THIS_FN = rx('\\bWhen this function is (?:called|invoked)\\b', 'g');
	var P_DENOTES = rx('\\b' + NAME + ARGS + ' denotes an invocation of\\b', 'g');
	var P_SUBJECT = rx('^\\s*' + NAME + ARGS + ' is a function call\\b', '');
	var P_SUBJECT2 = rx('^\\s*The function ' + NAME + ARGS + ' (?:indicates|returns)\\b', '');
	var P_PROCESS = rx('^\\s*(?:This process|The [A-Za-z0-9 ]+? process) is (?:triggered|invoked)\\b', '');
	var P_PROCESS_FN = rx('(?:\\bcalls? (?:to|of)|\\bthe function) (?:the function )?' + NAME, '');
	var P_AT = rx('\\b' + NAME + ARGS + '(?: function)? is (?:invoked|called) (?:at the (?:start|end|beginning) of|during)\\b', 'g');
	var P_LAST_CALL = rx('\\bcalls? (?:to|of) (?:the function )?' + NAME, 'g');
	var P_CALLED_FROM = /\btriggered\b|\bcalled\s+from\b/i;
	var P_THIS_SUB = /\bthis\s+sub-?section\b/i;
	var P_DECL = /\b(?:indicates|invokes|specified\s+in|defined\s+in)\b/i;
	var SENT_END = /[.;](?=\s+[A-Z§(])/g;

	var G = null;  // 그래프
	var stat = window.KR_CALLH = { nodes: 0, pairs: 0, callPairs: 0, sites: { call: 0, ref: 0, decl: 0, fn: 0 }, fnCount: 0, ambiguous: 0, buildMs: 0 };
	var on = false, pinned = false, hold = false, showRef = true, showAux = false, folded = false, narrow = false, graph = false;
	var btn = null, panel = null, headTitle = null, refBtn = null, auxBtn = null, pinBtn = null, foldBtn = null, holdEl = null, scroller = null;
	var graphBtn = null, collapseBtn = null, depthEl = null, svg = null, gro = null, topD = 0;
	var depth = 1, gm = null, lanePx = LANE, treeSave = null, graphFrame = 0;
	var gexp = [];  // 깃 그래프에서 눌러 펼친 점(절 번호, 누른 차례) — render가 비우고 점 누름만 바꾼다
	var hovIdx = -1;  // 깃 그래프에서 마우스를 올린 점(절 번호) — 다시 그리면 비운다(clearHover)
	var rootRow = null, inList = null, outList = null, needCenter = false;
	var rootIdx = -1, shownIdx = -2;
	var curHead = null, outEl = null, shownOut = null;  // 화면 기준 높이의 제목 요소, 번호 없는 절에 있을 때 그 제목(보일 것·보인 것)
	var pos = null, posDirty = true, frame = 0, lastX = 0, buildTimer = 0;
	var ro = null, mo = null;
	var flashTimer = 0, flashed = [], hlSite = null;

	function px(v) { return parseFloat(v) || 0; }
	function readFlag(key, def) { try { var v = localStorage.getItem(key); return v == null ? def : v === 'on'; } catch (e) { return def; } }
	function writeFlag(key, v) { try { localStorage.setItem(key, v ? 'on' : 'off'); } catch (e) { /* 저장 불가 — 무시 */ } }
	function readDepth() { try { var v = +localStorage.getItem(STORE_DEPTH); return v >= 1 && v <= 3 ? v : 1; } catch (e) { return 1; } }
	function writeDepth(v) { try { localStorage.setItem(STORE_DEPTH, String(v)); } catch (e) { /* 저장 불가 — 무시 */ } }
	function hashId(href) { try { return decodeURIComponent(href.slice(1)); } catch (e) { return href.slice(1); } }
	function el(tag, cls) { var e = doc.createElement(tag); if (cls) e.className = cls; return e; }

	// ------------------------------------------------------------ 그래프

	function secno(h) {
		var s = h.querySelector('.secno');
		return s ? s.textContent.trim().replace(/\.$/, '') : '';
	}

	function titleOf(h) {
		var c = h.querySelector('.content');
		return (c ? c.textContent : h.textContent).replace(/\s+/g, ' ').trim();
	}

	// 요소 n이 속한 절(번호 없는 제목 뒤나 첫 제목 앞이면 null) — 제목 목록을 문서 순서로 이분 탐색
	function secOf(n) {
		var H = G.heads, lo = 0, hi = H.length - 1, best = -1;
		while (lo <= hi) {
			var mid = (lo + hi) >> 1, h = H[mid].el;
			if (h === n || (h.compareDocumentPosition(n) & 4)) { best = mid; lo = mid + 1; } else hi = mid - 1;
		}
		return best < 0 ? null : H[best].node;
	}

	// 화면의 노드가 번역 단위 안인가 — 문단 단위이거나, 같은 블록 안 앞쪽의 가장 가까운 단위 주석이 여는 주석임
	function inUnit(n) {
		if (n.closest('[data-kr-u]')) return true;
		for (var x = n; x && x.nodeType === 1 && !BLOCK_TAG.test(x.tagName); x = x.parentNode) {
			for (var s = x.previousSibling; s; s = s.previousSibling) {
				if (s.nodeType !== 8) continue;
				if (s.data === '/kr-u') return false;
				if (s.data.lastIndexOf('kr-u:', 0) === 0) return true;
			}
		}
		return false;
	}

	function mapFn(f, node, strong) {
		if (!f || !node || KEYWORD.test(f)) return;
		var m = strong ? G.strong : G.weak, set = m.get(f);
		if (!set) m.set(f, set = new Set());
		set.add(node.i);
	}

	function addSite(a, b, site) {
		if (!a || !b) return;
		if (a === b) {  // 자기 자신 — 짝을 만들지 않고(나무·간선 목록 밖) 호출 자리 수만 센다(깃 그래프의 자기 호출 고리)
			if (site.kind === 'call' || site.kind === 'fn') G.selfCall.set(a.i, (G.selfCall.get(a.i) || 0) + 1);
			return;
		}
		var key = a.i * 65536 + b.i, p = G.pairs.get(key);
		if (!p) {
			p = { src: a, dst: b, calls: 0, refs: 0, rev: 0, amb: false, sites: [], kinds: { call: 0, ref: 0, decl: 0, fn: 0 }, order: null };
			G.pairs.set(key, p);
			G.out[a.i].push(p);
			G.inn[b.i].push(p);
		}
		p.sites.push(site);
		p.kinds[site.kind]++;
		if (site.rev) p.rev++;
		if (site.kind === 'call' || site.kind === 'fn') p.calls++; else p.refs++;
		if (site.amb) p.amb = true;
	}

	function lastCall(text) {
		var m, f = null;
		P_LAST_CALL.lastIndex = 0;
		while ((m = P_LAST_CALL.exec(text))) f = m[1];
		return f;
	}

	function hits(re, text, list, pick, tag) {
		var m;
		re.lastIndex = 0;
		while ((m = re.exec(text))) {
			var f = pick(m);
			if (f) list.push({ f: f, at: m.index + m[0].length, tag: tag || '' });
		}
	}

	// 문장 하나 — 링크(anchors, 이 문장 안의 것)의 종류를 정하고 함수 대응을 모은다. 링크 위치는 글 전체 기준(off = 문장 시작).
	// 돌려주는 subject는 "f is a function call …"이 링크 없이 끝나 다음 문장(When this function is called …)이 이을 수 있는 f.
	function sentence(st, off, anchors, prev, src) {
		var done = [], rev = false, i, m, q, list = [];
		function next(p) {
			for (var k = 0; k < anchors.length; k++) if (!done[k] && anchors[k].start - off >= p) return k;
			return -1;
		}
		function set(k, kind, r) { done[k] = true; anchors[k].kind = kind; anchors[k].rev = !!r; }
		var res = { subject: null, usedPrev: false };
		// f is invoked at the start of / called at the end of / invoked during § N — § N이 f(이 절)를 부른다
		P_AT.lastIndex = 0;
		while ((m = P_AT.exec(st))) {
			if (!/_|[a-z][A-Z]/.test(m[1])) continue;
			mapFn(m[1], src, true);
			q = next(m.index + m[0].length);
			if (q >= 0) set(q, 'call', true);
			rev = true;
		}
		// This process is triggered/invoked … call to f … (in § N) — 이 절이 f의 절, 링크는 부르는 쪽
		var pm = P_PROCESS.test(st) ? P_PROCESS_FN.exec(st) : null;
		if (pm) mapFn(pm[1], src, true);
		if (pm || P_CALLED_FROM.test(st)) {
			for (i = 0; i < anchors.length; i++) if (!done[i]) set(i, 'decl', true);
			rev = true;
		}
		// 함수 설명 — f가 뜻하는 절은 뒤따르는 링크(링크가 없고 this sub-section이면 이 절)
		hits(P_CALL_OF, st, list, function (x) { return x[1]; });
		hits(P_WHEN, st, list, function (x) { return x[1] === 'this' ? null : x[1]; });
		hits(P_INVOKES, st, list, function (x) {
			return /_/.test(x[1]) || /(?:call\s+(?:to|of)|function\s+call)\s+$/.test(st.slice(0, x.index)) ? x[1] : null;
		});
		hits(P_DENOTES, st, list, function (x) { return x[1]; });
		hits(P_THIS_CALL, st, list, function () { return prev ? lastCall(prev.text) : null; });
		hits(P_THIS_FN, st, list, function () { return prev && prev.subject; }, 'prev');
		list.sort(function (a, b) { return a.at - b.at; });
		for (i = 0; i < list.length; i++) {
			q = next(list[i].at);
			if (q >= 0) {
				set(q, 'decl');
				mapFn(list[i].f, anchors[q].tgt, true);
				if (list[i].tag) res.usedPrev = true;
			} else if (P_THIS_SUB.test(st)) {
				mapFn(list[i].f, src, true);
			}
		}
		// f is a function call … / The function f indicates … — 이 문장에 링크가 있으면 그 절, 없으면 다음 문장이 잇거나 이 절
		m = P_SUBJECT.exec(st) || P_SUBJECT2.exec(st);
		if (m) {
			q = P_DECL.test(st) ? next(m.index + m[0].length) : -1;
			if (q >= 0) {
				set(q, 'decl');
				mapFn(m[1], anchors[q].tgt, true);
			} else {
				res.subject = m[1];
			}
		}
		// 나머지 링크 — 호출 표지가 있으면 호출, 없으면 참조(방향을 뒤집은 문장의 다른 링크는 참조)
		var call = !rev && (CALL_EN.test(st) || CALL_KO.test(st));
		for (i = 0; i < anchors.length; i++) if (!done[i]) set(i, call ? 'call' : 'ref');
		return res;
	}

	// 글 덩어리 하나(번역 단위의 원문 조각, 또는 화면의 블록) — 글자와 절 제목 링크의 자리를 모아 문장마다 판정한다.
	// unit이 있으면 번역 단위이고 링크 자리는 (단위, href, 같은 href 중 순번)으로 남긴다(한/영 전환으로 노드가 바뀌어도 찾게).
	function analyze(root, src, unit) {
		var uid = unit || null;
		var text = '', spans = [], seen = {}, i, m;
		(function walk(n) {
			for (var c = n.firstChild; c; c = c.nextSibling) {
				if (c.nodeType === 3) { text += c.data; continue; }
				if (c.nodeType !== 1) continue;
				var tag = c.tagName;
				if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'MJX-ASSISTIVE-MML') continue;
				var href = tag === 'A' ? c.getAttribute('href') || '' : '';
				var tgt = href.charAt(0) === '#' ? G.byId.get(hashId(href)) : null;
				if (!tgt) { walk(c); continue; }
				var k = seen[href] = (seen[href] || 0) + 1, s = text.length;
				walk(c);
				if (tgt !== src && (uid || !inUnit(c))) spans.push({ start: s, end: text.length, tgt: tgt, a: uid ? null : c, h: href, k: k - 1 });
			}
		})(root);
		if (!spans.length && !WORDS.test(text)) return;
		var bounds = [0];
		SENT_END.lastIndex = 0;
		while ((m = SENT_END.exec(text))) {
			var b = m.index + 1, inside = false;
			for (i = 0; i < spans.length && !inside; i++) inside = spans[i].start < b && b < spans[i].end;
			if (!inside) bounds.push(b);
		}
		bounds.push(text.length);
		var j = 0, prev = null, subjects = [];
		for (var s0 = 0; s0 + 1 < bounds.length; s0++) {
			var a0 = bounds[s0], a1 = bounds[s0 + 1], inS = [];
			while (j < spans.length && spans[j].start < a1) inS.push(spans[j++]);
			var st = text.slice(a0, a1), r = sentence(st, a0, inS, prev, src);
			if (r.usedPrev && subjects.length) subjects.pop();
			if (r.subject) subjects.push(r.subject);
			prev = { text: st, subject: r.subject };
		}
		for (i = 0; i < subjects.length; i++) G.weakSrc.push([subjects[i], src]);
		for (i = 0; i < spans.length; i++) {
			var sp = spans[i], site = { kind: sp.kind, rev: sp.rev, a: sp.a, u: uid, h: sp.h, k: sp.k, sec: src, at: sp.start };
			if (sp.rev) addSite(sp.tgt, src, site); else addSite(src, sp.tgt, site);
		}
	}

	var tpl = null;
	function fragment(html) {
		if (!tpl) tpl = doc.createElement('template');
		tpl.innerHTML = html;  // template 안은 비활성 문서라 이미지·스크립트를 읽지 않는다
		return tpl.content;
	}

	function hasHeadLink(html) {
		var m;
		HREF.lastIndex = 0;
		while ((m = HREF.exec(html))) if (G.byId.has(hashId('#' + m[1]))) return true;
		return false;
	}

	// ------------------------------------------------------------ 주 함수·보조 짝

	// 제목 맞대기에서 빼는 낱말과 함수 이름의 약어 → 제목 낱말 앞머리
	var TITLE_STOP = new Set(['process', 'processes', 'syntax', 'semantics', 'function', 'functions', 'the', 'of', 'a', 'an', 'for',
		'and', 'to', 'in', 'on', 'from', 'with', 'by']);
	var ABBR = { tpl: ['temporal'], dist: ['distance'], ref: ['reference'], refs: ['references', 'reference'], info: ['information'],
		ctx: ['context'], mvs: ['mv', 'motion'], intra: ['intra'], pred: ['prediction'], coef: ['coefficient', 'coefficients'],
		coeffs: ['coefficients'], tx: ['transform'], bsize: ['block'], params: ['parameters'], param: ['parameter'] };

	// 절 제목의 낱말(소문자, TITLE_STOP 뺌) — 제목이 "General"이면 상위 절 제목으로 본다(제목만으로는 주제를 알 수 없으므로).
	function titleWords(node) {
		var t = node.title;
		if (/^general$/i.test(t.trim()) && node.level.indexOf('.') >= 0) {
			var up = G.byLevel.get(node.level.replace(/[.][^.]+$/, ''));
			if (up) t = up.title;
		}
		return (t.toLowerCase().match(/[a-z0-9]+/g) || []).filter(function (w) { return !TITLE_STOP.has(w); });
	}

	// 함수 이름의 낱말 — 밑줄과 대소문자 경계로 나눈다(is_inter_ref_frame → is·inter·ref·frame, MHCCPPred → mhccp·pred).
	function fnWords(f) {
		var out = [], parts = f.split('_');
		for (var i = 0; i < parts.length; i++) {
			var m = parts[i].match(/[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])/g);
			if (m) for (var k = 0; k < m.length; k++) out.push(m[k].toLowerCase());
		}
		return out;
	}

	// 함수 낱말 t가 맞는 제목 낱말의 자리 — 같은 낱말·앞머리 일치·약어(ABBR), 없으면 이어진 제목 낱말의 머리글자(mv = motion
	// vector, pc = pixel classified). 맞지 않으면 빈 목록.
	function tokMatch(t, words) {
		var i, j, k, a = ABBR.hasOwnProperty(t) ? ABBR[t] : [];
		for (i = 0; i < words.length; i++) {
			var w = words[i];
			if (w === t || (t.length >= 2 && w.lastIndexOf(t, 0) === 0) || (w.length >= 3 && t.lastIndexOf(w, 0) === 0)) return [i];
			for (k = 0; k < a.length; k++) if (w.lastIndexOf(a[k], 0) === 0 || a[k].lastIndexOf(w, 0) === 0) return [i];
		}
		var tt = t.length > 2 && t.charAt(t.length - 1) === 's' ? t.slice(0, -1) : t;
		for (i = 0; i < words.length; i++) {
			for (j = i + 2; j <= Math.min(words.length, i + 6); j++) {
				var s = '';
				for (k = i; k < j; k++) s += words[k].charAt(0);
				if (s === tt) { var r = []; for (k = i; k < j; k++) r.push(k); return r; }
			}
		}
		return [];
	}

	// 함수 이름과 절 제목이 맞는 정도 — [맞은 함수 낱말의 비율, 맞은 제목 낱말의 비율]. get은 제목에 get이 없으면 세지 않는다.
	function titleScore(f, words) {
		var toks = fnWords(f).filter(function (t) { return !(t === 'get' && words.indexOf('get') < 0); });
		if (!toks.length || !words.length) return [0, 0];
		var hit = 0, cov = new Set();
		for (var i = 0; i < toks.length; i++) {
			var m = tokMatch(toks[i], words);
			if (m.length) { hit++; for (var k = 0; k < m.length; k++) cov.add(m[k]); }
		}
		return [hit / toks.length, cov.size / words.length];
	}

	// 절의 주 함수(머리 주석 "보조 짝") — 주 함수가 아닌 대응 함수(보조 함수)의 이름 집합을 돌려준다. 정해지지 않으면 빈 집합.
	function auxOf(node, fl, defs) {
		var none = new Set();
		if (fl.length < 2 || /\bfunctions\s*$/i.test(node.title)) return none;
		var words = titleWords(node), sc = new Map(), best = null, i, f;
		for (i = 0; i < fl.length; i++) {
			var s = titleScore(fl[i], words);
			sc.set(fl[i], s);
			if (!best || s[0] > best[0] || (s[0] === best[0] && s[1] > best[1])) best = s;
		}
		var main = new Set();
		if (best[0] >= 0.5 && best[1] >= 0.34) {
			for (i = 0; i < fl.length; i++) {
				var v = sc.get(fl[i]);
				if (v[0] >= 0.5 && v[1] >= 0.34 && v[0] >= best[0] - 0.01) main.add(fl[i]);
			}
		} else {
			var sent = fl.filter(function (x) { return !(defs && defs.has(x)); });
			if (sent.length !== 1) return none;
			main.add(sent[0]);
		}
		var aux = new Set();
		for (i = 0; i < fl.length; i++) if (!main.has(f = fl[i])) aux.add(f);
		return aux;
	}

	// 보조 짝 — 호출 자리가 모두 호출받는 절의 보조 함수 이름이고 참조 자리가 없는 짝(p.aux, 빌려 쓴 함수 p.auxFns).
	function markAux(defAt) {
		var fnsAt = new Map();
		G.fns.forEach(function (list, f) {
			for (var k = 0; k < list.length; k++) {
				if (!fnsAt.has(list[k].i)) fnsAt.set(list[k].i, []);
				fnsAt.get(list[k].i).push(f);
			}
		});
		G.auxAt = new Map();  // 절 번호 → 보조 함수 이름 집합
		fnsAt.forEach(function (fl, idx) {
			var s = auxOf(G.nodes[idx], fl, defAt.get(idx));
			if (s.size) G.auxAt.set(idx, s);
		});
		G.pairs.forEach(function (p) {
			p.aux = false;
			p.auxFns = null;
			var set = G.auxAt.get(p.dst.i);
			if (!set || !p.calls || p.refs) return;
			var names = [];
			for (var k = 0; k < p.sites.length; k++) {
				var s = p.sites[k];
				if (s.kind === 'call' || (s.kind === 'fn' && !set.has(s.f))) return;
				if (s.kind === 'fn' && names.indexOf(s.f) < 0) names.push(s.f);
			}
			p.aux = true;
			p.auxFns = names.sort();
		});
	}

	function build() {
		if (G) return;
		var t0 = performance.now(), i, k, m;
		G = { nodes: [], heads: [], byId: new Map(), byLevel: new Map(), pairs: new Map(), out: [], inn: [],
			units: [], strong: new Map(), weak: new Map(), weakSrc: [], fns: new Map(), fnUse: new Map(), selfCall: new Map(), codes: [], calls: [] };
		var hs = body.querySelectorAll('h2[id], h3[id], h4[id], h5[id], h6[id]');
		for (i = 0; i < hs.length; i++) {
			var h = hs[i], lv = h.getAttribute('data-level');
			if (h.closest(SKIP)) continue;
			if (!lv) { G.heads.push({ el: h, node: null }); continue; }
			var node = { i: G.nodes.length, el: h, id: h.id, level: lv, no: secno(h), title: titleOf(h) };
			G.nodes.push(node);
			G.byId.set(h.id, node);
			G.byLevel.set(lv, node);
			G.heads.push({ el: h, node: node });
			G.out.push([]);
			G.inn.push([]);
		}

		// 번역 단위 — 원문(KR_EN)으로 판정한다. 원문이 같은 단위는 id를 함께 쓰므로 단위는 자리(요소·주석 짝)로 구별한다.
		var us = body.querySelectorAll('[data-kr-u]');
		for (i = 0; i < us.length; i++) {
			var id = us[i].getAttribute('data-kr-u');
			if (EN[id] != null) G.units.push({ id: id, el: us[i] });
		}
		var cw = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT, null), c, open = null;
		while ((c = cw.nextNode())) {
			if (c.data.lastIndexOf('kr-u:', 0) === 0) open = c;
			else if (c.data === '/kr-u' && open) {
				id = open.data.slice(5);
				if (open.parentNode === c.parentNode && EN[id] != null) G.units.push({ id: id, open: open, close: c });
				open = null;
			}
		}
		for (i = 0; i < G.units.length; i++) {
			var u = G.units[i], html = EN[u.id];
			if (!WORDS.test(html) && !hasHeadLink(html)) continue;
			var usrc = secOf(u.el || u.open);
			if (usrc && !(u.el || u.open.parentNode).closest(SKIP)) analyze(fragment(html), usrc, u);
		}

		// 번역 단위 밖 — 화면 글자(번역하지 않은 절은 원문 그대로)로 판정한다.
		var conts = new Set(), as = body.querySelectorAll('a[href^="#"]');
		for (i = 0; i < as.length; i++) {
			var a = as[i];
			if (!G.byId.has(hashId(a.getAttribute('href')))) continue;
			if (a.closest('h1, h2, h3, h4, h5, h6') || a.closest(SKIP) || inUnit(a)) continue;
			conts.add(a.closest(BLOCK) || a.parentElement);
		}
		var ps = body.querySelectorAll('p:not([data-kr-u])');
		for (i = 0; i < ps.length; i++) {
			if (!conts.has(ps[i]) && WORDS.test(ps[i].textContent) && !ps[i].closest(SKIP)) conts.add(ps[i]);
		}
		conts.forEach(function (box) {
			var src = secOf(box);
			if (src) analyze(box, src, null);
		});

		// 코드 — 코드 블록과 신택스 테이블 칸(머리 칸 th.sdl-syntax-name이 "f( ) {"로 신택스 구조를 정의). "f( … ) {" 줄은 정의다.
		var codes = [], pres = body.querySelectorAll('pre'), tabs = body.querySelectorAll('table.sdl-syntax-table');
		for (i = 0; i < pres.length; i++) {
			if (pres[i].closest(SKIP)) continue;
			var ps2 = secOf(pres[i]);
			if (ps2) codes.push({ el: pres[i], src: ps2, grp: pres[i] });
		}
		for (i = 0; i < tabs.length; i++) {
			var ts = secOf(tabs[i]), cells = tabs[i].querySelectorAll('th.sdl-syntax-name, td.sdl-code');
			if (!ts) continue;
			for (k = 0; k < cells.length; k++) codes.push({ el: cells[k], src: ts, grp: tabs[i] });
		}
		var inCode = new Set();  // 코드에 f( 꼴로 나오는 이름
		var own = new Map();  // 코드 덩어리(pre 하나·문법 표 하나) → 그 안에서 정의하는 함수 이름(재귀 판정)
		var defAt = new Map();  // 절 번호 → 그 절의 코드가 정의하는 함수 이름(주 함수 판정에서 문장으로만 대응한 함수를 가림)
		for (i = 0; i < codes.length; i++) {
			var cd = codes[i], text = cd.el.textContent;
			cd.text = text;
			cd.defs = [];
			cd.defF = [];  // 정의 줄 { f, pos: 이름 위치, line: 줄 시작, open: 여는 중괄호 } — 따라가기의 함수 몸(stepData)
			DEF_LINE.lastIndex = 0;
			while ((m = DEF_LINE.exec(text))) {
				if (KEYWORD.test(m[1])) continue;
				mapFn(m[1], cd.src, true);
				if (!defAt.has(cd.src.i)) defAt.set(cd.src.i, new Set());
				defAt.get(cd.src.i).add(m[1]);
				cd.defs.push(m.index + m[0].indexOf(m[1]));
				cd.defF.push({ f: m[1], pos: m.index + m[0].indexOf(m[1]), line: m.index, open: m.index + m[0].lastIndexOf('{') });
				if (!own.has(cd.grp)) own.set(cd.grp, new Set());
				own.get(cd.grp).add(m[1]);
			}
			CALL_TOK.lastIndex = 0;
			while ((m = CALL_TOK.exec(text))) inCode.add(m[1]);
		}

		// 함수 → 절 — 문형·정의가 정한 대응, 없으면 함수 설명 문장의 절. 상위 절과 하위 절에 함께 대응하면 하위 절만 둔다.
		// 코드에 나오지 않는 이름(문형이 잘못 잡은 낱말 포함)은 간선을 만들지 못하므로 버린다.
		for (i = 0; i < G.weakSrc.length; i++) mapFn(G.weakSrc[i][0], G.weakSrc[i][1], false);
		var all = new Map();
		G.strong.forEach(function (set, f) { all.set(f, set); });
		G.weak.forEach(function (set, f) { if (!all.has(f)) all.set(f, set); });
		all.forEach(function (set, f) {
			if (!inCode.has(f)) return;
			var list = [];
			set.forEach(function (n) { if (!NO_FN.test(G.nodes[n].level)) list.push(G.nodes[n]); });
			list = list.filter(function (x) {
				return !list.some(function (y) { return y !== x && y.level.indexOf(x.level + '.') === 0; });
			});
			if (list.length) G.fns.set(f, list);
		});

		// 함수 간선 — 코드에서 f( 꼴로 부름. 같은 절 안의 호출을 포함한 모든 호출 자리는 G.calls에도 남긴다(따라가기의 걸음 —
		// 간선·짝은 아래 규칙 그대로).
		G.codes = codes;
		G.calls = [];
		for (i = 0; i < codes.length; i++) {
			cd = codes[i];
			CALL_TOK.lastIndex = 0;
			while ((m = CALL_TOK.exec(cd.text))) {
				var targets = G.fns.get(m[1]);
				if (!targets || cd.defs.indexOf(m.index) >= 0) continue;
				G.calls.push({ cd: cd, off: m.index, f: m[1] });
				for (k = 0; k < targets.length; k++) {
					if (targets[k] === cd.src) {  // 같은 절 — 같은 코드 덩어리에서 정의한 함수를 부르면 재귀로 보고 짝 없이 자기 호출로만 센다(addSite)
						if (own.has(cd.grp) && own.get(cd.grp).has(m[1])) addSite(cd.src, cd.src, { kind: 'fn' });
						continue;
					}
					addSite(cd.src, targets[k], { kind: 'fn', el: cd.el, off: m.index, len: m[1].length, f: m[1], amb: targets.length > 1,
						sec: cd.src, at: m.index });
					G.fnUse.set(m[1], (G.fnUse.get(m[1]) || 0) + 1);
				}
			}
		}

		// 자리 순번 — 자리마다 문서 순번(ord)을 한 번 매겨 둔다. 차례는 자리가 든 절(sec)의 문서 순서, 절 안에서는 자리를 품은
		// 요소(host)의 문서 순서, 같은 요소 안에서는 글자 위치(at — 번역 단위는 원문 기준이라 한/영 전환과 무관)다. 짝의 차례와
		// ×N이 도는 차례가 이 순번을 쓰므로 다시 그릴 때마다 문서 위치를 재지 않는다.
		var bySec = [], ord = 0;
		G.pairs.forEach(function (p) {
			for (var q = 0; q < p.sites.length; q++) (bySec[p.sites[q].sec.i] || (bySec[p.sites[q].sec.i] = [])).push(p.sites[q]);
		});
		bySec.forEach(function (list) {
			var hosts = [], rank = new Map(), q, hx;
			for (q = 0; q < list.length; q++) if (!rank.has(hx = host(list[q]))) { rank.set(hx, 0); hosts.push(hx); }
			hosts.sort(function (x, y) { return x === y ? 0 : x.compareDocumentPosition(y) & 4 ? -1 : 1; });
			for (q = 0; q < hosts.length; q++) rank.set(hosts[q], q);
			list.sort(function (a, b) { return rank.get(host(a)) - rank.get(host(b)) || a.at - b.at; });
			for (q = 0; q < list.length; q++) list[q].ord = ord++;
		});
		G.pairs.forEach(function (p) { p.first = firstSite(p, ord); });
		markAux(defAt);
		// 형제의 차례 — 짝이 본문에 처음 나오는 자리 순(firstSite). 아래쪽은 이 절 본문에서 부르는 차례, 위쪽은 부르는 절들의 자리 차례다.
		for (i = 0; i < G.nodes.length; i++) {
			G.out[i].sort(function (x, y) { return x.first - y.first || x.dst.i - y.dst.i; });
			G.inn[i].sort(function (x, y) { return x.first - y.first || x.src.i - y.src.i; });
		}
		stat.nodes = G.nodes.length;
		stat.pairs = G.pairs.size;
		stat.callPairs = 0;
		stat.sites = { call: 0, ref: 0, decl: 0, fn: 0 };
		G.pairs.forEach(function (p) {
			if (p.calls) stat.callPairs++;
			for (var key in p.kinds) stat.sites[key] += p.kinds[key];
		});
		stat.fnCount = G.fns.size;
		stat.ambiguous = 0;
		G.fns.forEach(function (list) { if (list.length > 1) stat.ambiguous++; });
		stat.buildMs = Math.round((performance.now() - t0) * 10) / 10;
	}

	// ------------------------------------------------------------ 호출 자리

	// 링크 자리 — 번역 단위 안이면 지금 화면의 단위 내용에서 같은 href의 그 순번 링크를 찾는다.
	function unitAnchors(u) {
		var out = [], n;
		function take(x) {
			if (x.nodeType !== 1) return;
			if (x.tagName === 'A') out.push(x);
			var inner = x.getElementsByTagName('a');
			for (var i = 0; i < inner.length; i++) out.push(inner[i]);
		}
		if (u.el) take(u.el);
		else for (n = u.open.nextSibling; n && n !== u.close; n = n.nextSibling) take(n);
		return out;
	}

	function resolve(s) {
		if (s.el) return { el: s.el, range: textRange(s.el, s.off, s.len) };
		if (s.a) return { el: s.a, range: null };
		var u = s.u;
		if (!u) return null;
		var list = unitAnchors(u).filter(function (x) { return x.getAttribute('href') === s.h; });
		return { el: list[s.k] || u.el || u.open.parentNode, range: null };
	}

	// 요소 안 글자 [off, off + len)의 Range
	function textRange(root, off, len) {
		var w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), t, at = 0, r = doc.createRange(), started = false;
		while ((t = w.nextNode())) {
			var n = t.data.length;
			if (!started && off < at + n) { r.setStart(t, off - at); started = true; }
			if (started && off + len <= at + n) { r.setEnd(t, off + len - at); return r; }
			at += n;
		}
		return null;
	}

	function host(s) {
		if (s.el || s.a) return s.el || s.a;
		return s.u ? s.u.el || s.u.open : body;
	}

	// 짝의 자리 목록 — 호출이 있으면 호출 자리만, 없으면 참조 자리. 문서 순서(자리 순번).
	function siteOrder(p) {
		if (p.order) return p.order;
		var list = p.sites.filter(function (s) { return !p.calls || s.kind === 'call' || s.kind === 'fn'; });
		list.sort(function (a, b) { return a.ord - b.ord; });
		return (p.order = list);
	}

	// 짝이 본문에 처음 나오는 자리 — ×N이 도는 자리 가운데 호출하는 절(src) 안의 가장 앞선 자리의 순번. 그런 자리가 없는 짝
	// (호출받는 절의 문장이 부르는 쪽을 가리키는 방향 뒤집기만 있음)은 부르는 절 본문에 나오지 않으므로 total을 더해 뒤에 둔다.
	function firstSite(p, total) {
		var list = siteOrder(p);
		for (var i = 0; i < list.length; i++) if (list[i].sec === p.src) return list[i].ord;
		return total + list[0].ord;
	}

	// 접힌 곳(좁은 화면에서 접힌 장, 닫힌 details)을 편다.
	function reveal(x) {
		var e = x.nodeType === 1 ? x : x.parentElement;
		if (!e) return;
		for (var d = e.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) d.open = true;
		var sc = e.closest('.section-content.collapsed');
		if (sc) {
			var tb = doc.querySelector('button.section-toggle[data-section="' + sc.id + '"]');
			if (tb) tb.click(); else sc.classList.remove('collapsed');
		}
	}

	function unflash() {
		clearTimeout(flashTimer);
		for (var i = 0; i < flashed.length; i++) {
			var f = flashed[i];
			f[0].style.outline = f[1];
			f[0].style.outlineOffset = f[2];
			if (!f[3] && !f[0].getAttribute('style')) f[0].removeAttribute('style');
		}
		flashed = [];
		if (hlSite) hlSite.clear();
	}

	// 자리를 잠시 짚는다 — 링크·신택스 테이블 칸은 테두리(outline은 배치에 영향이 없음), 코드 블록 안 이름은 바탕색.
	function flash(r) {
		unflash();
		var named = !!(r.range && HL);
		if (named) {
			if (!hlSite) {
				hlSite = new Highlight();
				CSS.highlights.set('kr-callh-site', hlSite);
			}
			hlSite.add(r.range);
		}
		if (!named || r.el.tagName !== 'PRE') {  // 코드 블록 전체에 테두리를 두르면 짚는 자리가 흐려진다
			var x = r.el;
			flashed.push([x, x.style.outline, x.style.outlineOffset, x.hasAttribute('style')]);
			x.style.outline = '2px solid rgba(214, 120, 0, .75)';
			x.style.outlineOffset = '2px';
		}
		flashTimer = setTimeout(unflash, FLASH_MS);
	}

	// 가로로 넘치는 상자(코드 블록 등) 안이면 그 안에서 자리를 보이게 가로 스크롤한다.
	function scrollInside(r) {
		var q = r.range ? r.range.getBoundingClientRect() : r.el.getBoundingClientRect();
		for (var p = r.el.nodeType === 1 ? r.el : r.el.parentElement; p && p !== body && p !== de; p = p.parentElement) {
			if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) {
				var pr = p.getBoundingClientRect();
				if (q.left < pr.left || q.right > pr.left + p.clientWidth) p.scrollLeft += q.left + q.width / 2 - pr.left - p.clientWidth / 2;
			}
		}
	}

	function setHold(v) {
		hold = v;
		if (holdEl) holdEl.hidden = !v;
		if (!v) schedule();
	}

	function jumpSite(s) {
		var r = resolve(s);
		if (!r || !r.el.isConnected) return;
		reveal(r.el);
		setHold(true);
		scrollInside(r);
		var q = r.range ? r.range.getBoundingClientRect() : r.el.getBoundingClientRect();
		var sec = secOf(r.el);
		if (sec && history.pushState) {
			try { history.pushState(null, '', '#' + sec.id); } catch (e) { /* 주소 갱신 불가 — 스크롤만 함 */ }
		}
		window.scrollTo({ left: window.pageXOffset, top: window.pageYOffset + q.top - Math.round(window.innerHeight * SITE_AT), behavior: 'instant' });
		flash(r);
	}

	function goSection(node) {
		reveal(node.el);
		setHold(false);
		unflash();
		var h = '#' + node.id;
		if (location.hash === h) node.el.scrollIntoView({ block: 'start' });
		else location.hash = h;
	}

	// ------------------------------------------------------------ 지금 보고 있는 절

	function measure() {
		posDirty = false;
		var sy = window.pageYOffset, list = [];
		for (var i = 0; i < G.heads.length; i++) {
			var r = G.heads[i].el.getBoundingClientRect();
			if (!r.width && !r.height) continue;  // 접혀 보이지 않는 제목
			list.push({ top: r.top + sy, node: G.heads[i].node, el: G.heads[i].el });
		}
		pos = list;
	}

	function currentNode() {
		if (posDirty || !pos) measure();
		var y = window.pageYOffset + window.innerHeight * BASE, lo = 0, hi = pos.length - 1, best = -1;
		while (lo <= hi) {
			var mid = (lo + hi) >> 1;
			if (pos[mid].top <= y) { best = mid; lo = mid + 1; } else hi = mid - 1;
		}
		curHead = best < 0 ? null : pos[best].el;
		return best < 0 ? null : pos[best].node;
	}

	function tick() {
		frame = 0;
		if (!on) return;
		var t0 = performance.now();
		if (window.pageXOffset !== lastX) place();
		if (!G) return;
		if (!pinned && !hold) {
			var n = currentNode();
			rootIdx = n ? n.i : -1;
			outEl = n ? null : curHead;
		}
		var t1 = performance.now();
		stat.tickMs = Math.round((t1 - t0) * 100) / 100;
		if (rootIdx !== shownIdx || (rootIdx < 0 && outEl !== shownOut)) {
			render();
			stat.renderMs = Math.round((performance.now() - t1) * 100) / 100;
		}
	}

	function schedule() {
		if (on && !frame) frame = requestAnimationFrame(tick);
	}

	function relayout() {
		posDirty = true;
		if (!on) return;
		place();
		schedule();
	}

	// ------------------------------------------------------------ 패널

	function button(cls, text, title) {
		var b = el('button', cls);
		b.type = 'button';
		b.textContent = text;
		b.title = title;
		b.setAttribute('aria-label', title);
		return b;
	}

	// 제목이 "General"인 절은 제목만으로는 무슨 절인지 알 수 없으므로 상위 절의 번호·제목을 윗줄에 덧붙여 두 줄로 적는다
	// (아랫줄이 그 절 자신). 한 줄만 들어가는 자리(oneLine — 접힌 띠의 머리줄)는 "번호 상위 제목 (General)"로 적는다.
	function label(node, into, oneLine) {
		var title = node.title, up = null;
		if (/^general$/i.test(title)) {
			up = G && G.byLevel.get(node.level.replace(/[.][^.]+$/, ''));
			if (up === node) up = null;
		}
		if (up && oneLine) title = up.title + ' (' + title + ')';
		else if (up) {
			var u = el('span', 'kr-ch-upline');
			numbered(up.no, up.title, u);
			into.appendChild(u);
		}
		numbered(node.no, title, into);
	}

	function numbered(no, title, into) {
		if (no) {
			var s = el('span', 'kr-ch-no');
			s.textContent = no;
			into.appendChild(s);
			into.appendChild(doc.createTextNode(' '));
		}
		into.appendChild(doc.createTextNode(title));
	}

	function ensurePanel() {
		if (panel) return;
		panel = el('div');
		panel.id = 'kr-callh';
		panel.setAttribute('role', 'complementary');
		panel.setAttribute('aria-label', '호출 관계');
		var head = el('div', 'kr-ch-head'), cur = el('div', 'kr-ch-cur'), cap = el('span', 'kr-ch-cap');
		cap.textContent = '호출 관계';
		headTitle = el('a', 'kr-ch-title');
		headTitle.lang = 'en';
		cur.appendChild(cap);
		cur.appendChild(headTitle);
		refBtn = button('kr-ch-btn kr-ch-refbtn', '참조', '참조만 있는 절(호출 표지가 없는 링크)도 흐린 글자로 보입니다');
		auxBtn = button('kr-ch-btn kr-ch-auxbtn', '보조', '절의 주제가 아닌 보조 함수만 빌려 쓰는 관계(예: 7.12.2가 5.20.7.6의 is_inter_ref_frame만 부름)도 ' +
			'보입니다 — 나무는 흐린 글자에 "보조" 표지, 깃 그래프는 회색 선');
		pinBtn = button('kr-ch-btn kr-ch-pinbtn', 'fix', '지금 절에 고정 — 스크롤해도 바꾸지 않습니다');
		stepBtn = button('kr-ch-btn kr-ch-stepbtn', '▶', '따라가기 — 이 절에서 시작해 호출 자리를 한 걸음씩 따라갑니다(디버거의 한 걸음 실행처럼). ' +
			'키: N 다음 걸음 · O 건너가기 · I 들어가기 · U 나오기 · B 이전 · Q 끝내기');
		var sl = el('span', 'kr-ch-steplbl');
		sl.textContent = ' 따라가기';
		stepBtn.appendChild(sl);
		stepBtn.setAttribute('aria-pressed', stepOn ? 'true' : 'false');
		foldBtn = button('kr-ch-btn kr-ch-foldbtn', '▾', '접기 (Esc)');
		head.appendChild(cur);
		head.appendChild(refBtn);
		head.appendChild(auxBtn);
		collapseBtn = button('kr-ch-btn kr-ch-collapsebtn', '모두 접기', '펼친 항목을 모두 접어 처음 모습으로 돌립니다');
		graphBtn = button('kr-ch-btn kr-ch-graphbtn', '깃 그래프', '호출 관계를 깃 그래프 모양(한 절 한 점, 레인·연결선)으로 봅니다');
		head.appendChild(graphBtn);
		head.appendChild(collapseBtn);
		depthEl = el('span', 'kr-ch-depth');
		depthEl.setAttribute('role', 'group');
		depthEl.setAttribute('aria-label', '깊이');
		for (var k = 1; k <= 3; k++) {
			var db = button('kr-ch-btn kr-ch-depthbtn', String(k), '깊이 ' + k + ' — 지금 절에서 위·아래로 ' + k + '단계까지 그립니다');
			db._depth = k;
			depthEl.appendChild(db);
		}
		head.appendChild(depthEl);
		head.appendChild(pinBtn);
		head.appendChild(foldBtn);
		holdEl = el('div', 'kr-ch-hold');
		holdEl.textContent = '호출 자리를 보는 동안은 절을 따라가지 않습니다 — 스크롤하면 다시 따라갑니다.';
		holdEl.hidden = true;
		scroller = el('div', 'kr-ch-scroll');
		panel.appendChild(head);
		panel.appendChild(holdEl);
		panel.appendChild(scroller);
		panel.addEventListener('click', onPanelClick);
	}

	function paintButtons() {
		if (!panel) return;
		refBtn.setAttribute('aria-pressed', showRef ? 'true' : 'false');
		auxBtn.setAttribute('aria-pressed', showAux ? 'true' : 'false');
		graphBtn.setAttribute('aria-pressed', graph ? 'true' : 'false');
		panel.classList.toggle('kr-ch-graph', graph);
		collapseBtn.hidden = graph;  // 깃 그래프에는 펼침이 없다(깊이 단추가 대신함)
		depthEl.hidden = !graph;
		for (var b = depthEl.firstChild; b; b = b.nextSibling) b.setAttribute('aria-pressed', b._depth === depth ? 'true' : 'false');
		pinBtn.setAttribute('aria-pressed', pinned ? 'true' : 'false');
		foldBtn.hidden = !narrow;
		foldBtn.textContent = folded ? '▴' : '▾';
		foldBtn.title = folded ? '펴기' : '접기 (Esc)';
		foldBtn.setAttribute('aria-label', foldBtn.title);
		foldBtn.setAttribute('aria-expanded', folded ? 'false' : 'true');
	}

	function topLine() {
		var t = EDGE, r, b = doc.getElementById('kr-bar'), f = doc.getElementById('kr-find');
		if (b && (r = b.getBoundingClientRect()).height) t = Math.max(t, r.bottom + 8);
		if (f && f.isConnected && (r = f.getBoundingClientRect()).height) t = Math.max(t, r.bottom + 8);
		return Math.round(t);
	}

	// 넓은 화면은 본문 칼럼 오른쪽 여백(버튼 줄·찾기 막대 아래), 좁으면 화면 아래 띠.
	function place() {
		if (!panel || !panel.parentNode) return;
		lastX = window.pageXOffset;
		var bs = getComputedStyle(body), br = body.getBoundingClientRect();
		var colRight = br.right - px(bs.paddingRight) - px(bs.borderRightWidth);
		var vw = de.clientWidth, vh = window.innerHeight;
		var left = Math.round(colRight + GAP), w = Math.floor(vw - EDGE - left);
		narrow = w < MIN_W;
		panel.classList.toggle('kr-ch-sheet', narrow);
		panel.classList.toggle('kr-ch-side', !narrow);
		panel.classList.toggle('kr-ch-folded', narrow && folded);
		var s = panel.style;
		if (narrow) {
			s.left = Math.max(EDGE, vw - EDGE - SHEET_W) + 'px';
			s.right = EDGE + 'px';
			s.width = '';
			s.top = '';
			s.bottom = '0px';
			s.maxHeight = Math.round(vh * SHEET_H) + 'px';
		} else {
			// 아래 끝 — 화면 아래 끝 - EDGE. 창이 낮아 MIN_H보다 낮아지면 그 높이를 둔다.
			var top = topLine();
			s.left = left + 'px';
			s.right = '';
			s.width = w + 'px';
			s.top = top + 'px';
			s.bottom = '';
			s.maxHeight = Math.max(MIN_H, vh - EDGE - top) + 'px';
		}
		paintButtons();
		if (needCenter) centerRoot();
	}

	function note(text) {
		var n = el('div', 'kr-ch-note');
		n.textContent = text;
		scroller.appendChild(n);
		return n;
	}

	// 보이는 짝을 위에서 아래로 놓을 차례 — 호출이 지금 절 쪽이므로 아래쪽(out)은 호출·참조, 위쪽(in)은 참조·호출. 보조 짝은
	// 호출 무리 안에서 본문에 나오는 순서를 따르고, "보조" 단추를 끄면 뺀다.
	function visible(pairs, dir) {
		var calls = [], refs = [];
		for (var i = 0; i < pairs.length; i++) {
			if (pairs[i].calls) { if (showAux || !pairs[i].aux) calls.push(pairs[i]); }
			else if (showRef) refs.push(pairs[i]);
		}
		return dir === 'in' ? refs.concat(calls) : calls.concat(refs);
	}

	// 한쪽의 짝이 모두 숨겨졌을 때의 알림 — 숨긴 까닭(참조·보조)에 맞는 단추를 말한다.
	function hiddenNote(dir, pairs) {
		var ref = false, aux = false;
		for (var i = 0; i < pairs.length; i++) { if (!pairs[i].calls) ref = true; else if (pairs[i].aux) aux = true; }
		var e = el('div', 'kr-ch-empty kr-ch-' + dir);
		e.textContent = (dir === 'in' ? '이 절을 가리키는' : '이 절이 가리키는') + ' 절은 ' +
			(ref && aux ? '참조·보조 함수 호출만 있음 — "참조"·"보조" 단추로' : aux ? '보조 함수 호출만 있음 — "보조" 단추로' : '참조만 있음 — "참조" 단추로') + ' 봅니다';
		scroller.appendChild(e);
	}

	var AUX_TIP = '절의 주제가 아닌 보조 함수만 빌려 쓰는 관계입니다 — ';

	function tag(row, text, cls, title) {
		var t = el('span', 'kr-ch-tag ' + cls);
		t.textContent = text;
		t.title = title;
		row.appendChild(t);
	}

	function item(p, dir, path) {
		var other = dir === 'in' ? p.src : p.dst;
		var li = el('li', 'kr-ch-item' + (p.calls ? p.aux ? ' kr-ch-aux' : '' : ' kr-ch-ref'));
		li._pair = p;
		li._dir = dir;
		li._path = path;
		li._k = -1;
		li.style.setProperty('--d', String(path.length));  // 지금 절에서 몇 단계째인가(들여쓰기)
		var row = li._row = el('div', 'kr-ch-row');
		var cyc = path.indexOf(other.i) >= 0;
		var kids = !cyc && visible(dir === 'in' ? G.inn[other.i] : G.out[other.i], dir).length > 0;
		var tw = el(kids ? 'button' : 'span', 'kr-ch-tw');
		if (kids) {
			tw.type = 'button';
			tw.setAttribute('aria-expanded', 'false');
			tw.title = dir === 'in' ? '이 절을 호출하는 절 펼치기' : '이 절이 호출하는 절 펼치기';
			tw.setAttribute('aria-label', tw.title);
		}
		row.appendChild(tw);
		var a = el('a', 'kr-ch-lbl');
		a.href = '#' + other.id;
		a.lang = 'en';
		a.title = '이 절로 이동';
		label(other, a);
		row.appendChild(a);
		if (cyc) tag(row, '순환', 'kr-ch-cyc', '이미 이 호출 사슬에 나온 절입니다 — 더 펼치지 않습니다');
		if (!p.calls) tag(row, '참조', 'kr-ch-reftag', '호출 표지 없이 가리키는 링크(설명·참조)만 있습니다');
		if (p.aux) tag(row, '보조', 'kr-ch-auxtag', AUX_TIP + p.auxFns.join(', '));
		if (p.amb) tag(row, '모호', 'kr-ch-amb', '여러 절에 대응하는 함수 이름으로 단 간선이 들어 있습니다');
		var n = p.calls || p.refs;
		row.appendChild(button('kr-ch-n', '×' + n, (p.calls ? '호출 자리 ' : '참조 자리 ') + n + '곳 — 누를 때마다 다음 자리로 이동'));
		li.appendChild(row);
		return li;
	}

	function items(pairs, dir, path) {
		var list = visible(pairs, dir);
		if (!list.length) return null;
		var ul = el('ul', 'kr-ch-list');
		for (var i = 0; i < list.length; i++) ul.appendChild(item(list[i], dir, path));
		return ul;
	}

	// 한쪽(위 = 이 절을 호출하는 절, 아래 = 이 절이 호출하는 절). 짝이 없으면 비우고, 참조·보조 짝만 있는데 숨겼으면 그렇다고 알린다.
	function side(dir, n) {
		var pairs = dir === 'in' ? G.inn[n.i] : G.out[n.i];
		var ul = items(pairs, dir, [n.i]);
		if (ul) {
			ul.classList.add('kr-ch-' + dir);
			ul.setAttribute('aria-label', dir === 'in' ? '이 절을 호출하는 절' : '이 절이 호출하는 절');
			scroller.appendChild(ul);
		} else if (pairs.length) hiddenNote(dir, pairs);
		return ul;
	}

	// 고정 단추는 고정되는 대상인 지금 절 줄의 오른쪽 끝(다른 줄의 자리 수 단추 자리)에 둔다. 번호 있는 절이 아니면 고정할 절이
	// 없으므로 숨긴다(머리줄에 붙여 둠).
	// 따라가기 단추는 같은 줄의 고정 단추 앞이다(따라가기는 지금 절에서 시작하므로).
	function placePin() {
		pinBtn.hidden = stepBtn.hidden = !rootRow;
		if (rootRow) {
			rootRow.appendChild(stepBtn);
			rootRow.appendChild(pinBtn);
		} else {
			panel.querySelector('.kr-ch-head').insertBefore(pinBtn, foldBtn);
			panel.querySelector('.kr-ch-head').insertBefore(stepBtn, pinBtn);
		}
	}

	// 번호 없는 절(머리말·Index·References 등)의 줄 — 제목만 보인다. 첫 제목 앞이면 문서 제목(h1).
	function makeOutRow(h) {
		var r = el('div', 'kr-ch-row kr-ch-rootrow'), a = el('a', 'kr-ch-title kr-ch-rootlbl');
		r.appendChild(el('span', 'kr-ch-tw'));
		if (h.id) a.href = '#' + h.id;
		a.lang = 'en';
		a.textContent = titleOf(h);
		r.appendChild(a);
		return r;
	}

	function makeRootRow(n) {
		var r = el('div', 'kr-ch-row kr-ch-rootrow'), a = el('a', 'kr-ch-title kr-ch-rootlbl');
		r.appendChild(el('span', 'kr-ch-tw'));  // 펼침 단추 자리 — 지금 절의 글자를 항목 글자와 같은 칸에 맞춤
		a.href = '#' + n.id;
		a.lang = 'en';
		a.title = '지금 보고 있는 절 — 이 절의 제목으로 이동';
		label(n, a);
		r.appendChild(a);
		return r;
	}

	// 위쪽에서 지금 보이는 가장 깊은 단계 수 D — 지금 절은 D단, 위쪽 d단계는 (D − d)단, 아래쪽 d단계는 (D + d)단(CSS).
	function indentTop() {
		var d = 0;
		if (inList) {
			var lis = inList.getElementsByTagName('li');
			for (var i = 0; i < lis.length; i++) if (lis[i]._path.length > d) d = lis[i]._path.length;
		}
		topD = d;
		scroller.style.setProperty('--kr-ch-top', String(d));
	}

	// ------------------------------------------------------------ 깃 그래프 보기

	// 그래프 모형 — 지금 절 n에서 위·아래로 depth단계까지(머리 주석 "깃 그래프 보기"). 이 함수는 화면을 건드리지 않고 다음을
	// 정한다: side(절 → { dir: 'root'|'in'|'out', d: 거리 }), parent·pair(절 → 그 줄을 놓은 부모와 그 짝), rows(위에서 아래로
	// 놓을 절), vrow(절 → rows의 차례), edges(선으로 그릴 간선 — 주인·대상·세로선 레인 vl), self(자기 자신을 호출하는 절 → 호출
	// 자리 수), lane(점의 레인), color·gcolor(점의 색 번호·주인이 내는 선의 색 번호), open·more·addedBy(펼친 점·더 놓을 것이 있는
	// 점·새로 놓인 절을 놓은 펼친 점).
	// 틀(frame) — 아래쪽 구역('out')은 지금 절에서 아래로, 위쪽 구역('in')은 지금 절에서 위로 읽는 같은 꼴이다. 위쪽은 이 틀에서
	//   레인을 정한 뒤 줄 순서를 뒤집어 놓으므로 거울상이 된다. 틀 안에서 선의 주인은 지금 절에 가까운 쪽(아래쪽은 호출하는 절,
	//   위쪽은 호출받는 절)이고, 대상은 틀에서 늘 주인보다 뒤 줄이다.
	function graphModel(n) {
		var N = depth, side = new Map(), count = 0, cut = false, d, i, j, l;
		side.set(n.i, { dir: 'root', d: 0 });
		// 거리 — 두 쪽을 한 단계씩 함께 넓힌다. 같은 단계에서 두 쪽이 닿으면 아래쪽이 먼저 가진다. 한 절은 한 번만 든다.
		var fo = [n], fi = [n];
		for (d = 1; d <= N; d++) {
			var no = [], ni = [];
			for (i = 0; i < fo.length; i++) {
				l = visible(G.out[fo[i].i], 'out');
				for (j = 0; j < l.length; j++) {
					if (side.has(l[j].dst.i)) continue;
					if (count >= MAX_ROWS) { cut = true; continue; }
					side.set(l[j].dst.i, { dir: 'out', d: d });
					no.push(l[j].dst);
					count++;
				}
			}
			for (i = 0; i < fi.length; i++) {
				l = visible(G.inn[fi[i].i], 'in');
				for (j = l.length - 1; j >= 0; j--) {  // 지금 절에 붙은 쪽(호출)부터
					if (side.has(l[j].src.i)) continue;
					if (count >= MAX_ROWS) { cut = true; continue; }
					side.set(l[j].src.i, { dir: 'in', d: d });
					ni.push(l[j].src);
					count++;
				}
			}
			fo = no;
			fi = ni;
		}
		// 펼친 점 — 누른 차례대로 그 절에서 한 단계 더 나아간 절을 놓는다(아래쪽 점은 그 절이 가리키는 절, 위쪽 점은 그 절을
		// 가리키는 절). 깊이 밖이어도 놓고, 이미 놓인 절은 새 점을 만들지 않는다(아래 간선이 합치기 선이나 되돌아가는 선으로 잇는다).
		// 누른 점이 그래프에서 빠졌으면 그 누름도 버린다. addedBy는 새로 놓인 절 → 그 절을 놓은 펼친 점(거둘 때 씀).
		var open = new Set(), addedBy = new Map();
		gexp = gexp.filter(function (u) {
			var s = side.get(u);
			if (!s || s.dir === 'root') return false;
			var out = s.dir === 'out', a = visible(out ? G.out[u] : G.inn[u], s.dir);
			for (var k = 0; k < a.length; k++) {
				var x = out ? a[k].dst : a[a.length - 1 - k].src;  // 위쪽은 지금 절에 붙은 쪽부터(거리 넓히기와 같은 차례)
				if (side.has(x.i)) continue;
				if (count >= MAX_ROWS) { cut = true; continue; }
				side.set(x.i, { dir: s.dir, d: s.d + 1 });
				addedBy.set(x.i, u);
				count++;
			}
			open.add(u);
			return true;
		});
		// 자리 — 나무를 다 펼친 순서(visible의 차례, 깊이 우선)에서 처음 만나는, 거리가 하나 짧은 부모 아래에 놓는다. 펼친 점은
		// 깊이 밖이어도 그 아래를 따라간다.
		var parent = new Map(), pair = new Map(), kids = { out: new Map(), 'in': new Map() };
		function place(u, du, dir) {
			if (du >= N && !open.has(u.i)) return;
			var a = visible(dir === 'out' ? G.out[u.i] : G.inn[u.i], dir);
			if (dir === 'in') a = a.slice().reverse();  // 틀 안에서는 지금 절에 가까운 것부터
			for (var k = 0; k < a.length; k++) {
				var x = dir === 'out' ? a[k].dst : a[k].src, s = side.get(x.i);
				if (!s || s.dir !== dir || s.d !== du + 1 || parent.has(x.i)) continue;
				parent.set(x.i, u);
				pair.set(x.i, a[k]);
				var b = kids[dir].get(u.i);
				if (!b) kids[dir].set(u.i, b = []);
				b.push(x);
				place(x, du + 1, dir);
			}
		}
		place(n, 0, 'out');
		place(n, 0, 'in');
		// 줄 순서 — 부모 다음에 자식의 하위 나무를 나무와 같은 차례(본문에 나오는 순서)로 둔다(깊이 우선).
		var frames = { out: [], 'in': [] };
		function emit(u, dir) {
			frames[dir].push(u);
			var a = kids[dir].get(u.i);
			if (a) for (var k = 0; k < a.length; k++) emit(a[k], dir);
		}
		emit(n, 'out');
		emit(n, 'in');
		var rows = frames['in'].slice(1).reverse().concat(frames.out), vrow = new Map(), pos = { out: new Map(), 'in': new Map() };
		for (i = 0; i < rows.length; i++) vrow.set(rows[i].i, i);
		['out', 'in'].forEach(function (f) { frames[f].forEach(function (x, k) { pos[f].set(x.i, k); }); });
		// 간선 — 나무를 깊이 N까지 펼쳤을 때 나올 간선 전부(아래쪽은 거리 < N인 절의 나가는 짝, 위쪽은 들어오는 짝)와 펼친 점의
		// 그 쪽 짝 전부.
		var seen = new Set(), E = [];
		function take(p, other) { if (side.has(other.i) && !seen.has(p)) { seen.add(p); E.push(p); } }
		side.forEach(function (s, idx) {
			if (s.d >= N && !open.has(idx)) return;
			var a, k;
			if (s.dir !== 'in') for (a = visible(G.out[idx], 'out'), k = 0; k < a.length; k++) take(a[k], a[k].dst);
			if (s.dir !== 'out') for (a = visible(G.inn[idx], 'in'), k = 0; k < a.length; k++) take(a[k], a[k].src);
		});
		// 선으로 그릴 간선 — 호출받는 절이 아래 줄이면 앞으로 가는 선이고, 그 주인은 틀에서 지금 절에 가까운 쪽(아래쪽은 호출하는
		// 절, 위쪽은 호출받는 절)이다. 대상이 주인 아래(위쪽은 위)에 놓인 자식이면 'child', 다른 부모 아래에 이미 놓인 절이면 합치기
		// 'merge'다. 호출받는 절이 위 줄이면 되돌아가는 선 'back'이고 주인은 호출하는 절이다(선이 호출하는 절에서 거슬러 올라가 호출받는
		// 절로 든다). 자기 자신을 호출하는 절은 짝이 없어(G.selfCall) 선 대신 점 옆 고리로 나타낸다(self — 절 → 호출 자리 수).
		var edges = [], extra = [], last = new Map(), self = new Map();
		side.forEach(function (s, idx) { if (G.selfCall.has(idx)) self.set(idx, G.selfCall.get(idx)); });
		E.forEach(function (p) {
			var s = p.src, t = p.dst, e;
			if (vrow.get(t.i) < vrow.get(s.i)) e = { p: p, owner: s, other: t, frame: null, kind: 'back', vl: -1 };
			else {
				var f = side.get(t.i).dir === 'out' ? 'out' : 'in', owner = f === 'out' ? s : t, other = f === 'out' ? t : s;
				e = { p: p, owner: owner, other: other, frame: f, kind: parent.get(other.i) === owner ? 'child' : 'merge', vl: -1 };
			}
			edges.push(e);
			if (e.kind !== 'child') extra.push(e);
			else last.set(e.owner.i, Math.max(last.get(e.owner.i) || 0, pos[e.frame].get(e.other.i)));
		});
		// 선 모양 — 모든 선이 한 꼴이다. 주인 점에서 세로로 나가 대상 줄에서 둥글게 꺾여 대상 점으로 든다(아래쪽의 선은 내려가고
		// 위쪽의 선은 올라가며, 되돌아가는 선은 호출하는 절에서 거슬러 올라감). 그래서 자식 점은 자식 수와 무관하게 부모 점보다 한 칸
		// 옆 레인에 놓이고, 같은 부모의 자식으로 가는 선은 부모 점에서 내려오는 세로선 하나를 함께 쓴다(곧은 세로선으로 두 점을 잇지
		// 않으므로 한 세로선 위의 두 점이 호출 관계로 잘못 읽히지 않음).
		// 레인(첫 단계) — 틀의 줄 순서대로 점을 놓는다. 지금 절은 레인 0, 그 밖의 절은 부모 레인 오른쪽에서 그 줄이 비어 있는 첫 레인
		//   이다. 주인의 세로선은 주인 줄부터 마지막 자식 줄까지 주인 레인을 쥐므로 그 사이의 다른 점은 그 레인에 놓이지 않는다. 끝난
		//   레인은 아래에서 다시 쓴다. 형제는 앞 형제의 하위 나무가 끝난 뒤 줄이라 대개 부모 레인 바로 오른쪽 한 세로 줄에 선다.
		//   점과 세로선은 화면 줄 번호(vrow)로 옮겨 segs(레인 → 세로 구간 목록)·dotAt(줄 → 점의 레인)에 모은다 — 되돌아가는 선이
		//   지금 절의 줄을 넘어 위아래 구역을 잇기도 하므로 둘째 단계는 화면 줄로 센다.
		var lane = new Map(), color = new Map(), gcolor = new Map(), colorN = 0, maxLane = 0, segs = [], dotAt = [], at = vrow.get(n.i);
		['out', 'in'].forEach(function (f) {
			var a = frames[f], end = [], v = f === 'out' ? function (k) { return at + k; } : function (k) { return at - k; };
			for (var k = 0; k < a.length; k++) {
				var x = a[k], L = 0;
				if (k) for (L = lane.get(parent.get(x.i).i) + 1; end[L] >= k; L++);
				lane.set(x.i, L);
				dotAt[v(k)] = L;
				if (last.has(x.i)) {
					end[L] = last.get(x.i);
					(segs[L] || (segs[L] = [])).push({ a: Math.min(v(k), v(end[L])), b: Math.max(v(k), v(end[L])), o: x.i });
				}
				if (L > maxLane) maxLane = L;
			}
		});
		// 레인(둘째 단계) — 합치기와 되돌아가는 선은 주인 레인을 그대로 따라가 대상 줄에서 꺾여 든다(합치기는 그 주인의 세로선을 함께
		//   씀). 다만 그 레인의 주인 줄과 대상 줄 사이에 다른 점이 있거나(예: 주인의 형제), 대상 점이 같은 레인이라 꺾임 없는 곧은 선이
		//   되거나, 다른 주인의 세로선과 같은 구간을 지나게 되면, 그 선만 주인 레인 오른쪽(바깥쪽)의 빈 레인으로 비켜 간다 — 주인 점과
		//   이웃 줄 사이에서 세로 결을 지킨 채 그 레인으로 옮겨 세로로 가다가 대상 줄에서 꺾여 든다. 비켜 가는 레인은 주인마다(합치기와
		//   되돌아가는 선을 따로) 하나를 먼저 다시 써 보고, 막히면 다음 빈 레인을 찾는다. 합치기를 먼저(틀 차례대로), 되돌아가는 선은
		//   짧은 것부터 정한다. 첫 단계의 점·세로선과 앞서 정한 선을 모두 피하므로 다른 주인의 세로선이 같은 구간을 함께 지나지 않고
		//   선이 점을 관통하지 않는다(가로로 엇갈리는 것은 있음).
		function clear(L, a, b, who) {
			var lo = Math.min(a, b), hi = Math.max(a, b), s = segs[L] || [], r;
			for (r = lo; r <= hi; r++) if (r !== a && dotAt[r] === L) return false;
			for (r = 0; r < s.length; r++) if (s[r].o !== who && Math.max(s[r].a, lo) < Math.min(s[r].b, hi)) return false;
			return true;
		}
		function span(e) { return Math.abs(vrow.get(e.owner.i) - vrow.get(e.other.i)); }
		extra.sort(function (x, y) {
			var bx = x.kind === 'back', by = y.kind === 'back';
			if (bx !== by) return bx ? 1 : -1;
			if (bx) return span(x) - span(y) || vrow.get(x.owner.i) - vrow.get(y.owner.i);
			return x.frame !== y.frame ? (x.frame === 'out' ? -1 : 1) :
				pos[x.frame].get(x.owner.i) - pos[y.frame].get(y.owner.i) || pos[x.frame].get(x.other.i) - pos[y.frame].get(y.other.i);
		});
		var detour = { merge: new Map(), back: new Map() };
		extra.forEach(function (e) {
			var o = e.owner.i, a = vrow.get(o), b = vrow.get(e.other.i), L = lane.get(o), M = L, dm = detour[e.kind];
			if (!clear(L, a, b, o)) {
				M = dm.get(o);
				if (M == null || !clear(M, a, b, o)) {
					for (M = L + 1; !clear(M, a, b, o); M++);
					dm.set(o, M);
				}
			}
			e.vl = M;
			(segs[M] || (segs[M] = [])).push({ a: Math.min(a, b), b: Math.max(a, b), o: o });
			if (M > maxLane) maxLane = M;
		});
		// 색 — 선을 내는 주인마다 LANE_COLORS를 돌려 쓰고(지금 절의 선은 첫 색), 점은 그 점으로 드는 부모 선의 색이다. 보조 짝의
		// 선은 주인과 무관하게 회색이라 주인의 색 차례에 들지 않고, 보조 선으로 놓인 점은 회색(-1)이다.
		color.set(n.i, 0);
		edges.forEach(function (e) { if (e.kind === 'child') e.vl = lane.get(e.owner.i); if (!e.p.aux) gcolor.set(e.owner.i, -1); });
		['out', 'in'].forEach(function (f) {
			frames[f].forEach(function (x, k) {
				if (gcolor.get(x.i) === -1) gcolor.set(x.i, x === n ? 0 : ++colorN);
				if (k) color.set(x.i, pair.get(x.i).aux ? -1 : gcolor.get(parent.get(x.i).i));
			});
		});
		// 더 놓을 것이 있는 점 — 깊이 안의 절(거리 < N)은 짝을 이미 다 따라갔다. 깊이 끝의 절은 그 쪽 짝 가운데 아직 그리지 않은
		// 것(놓이지 않은 절로 가는 짝, 또는 놓인 절과의 아직 긋지 않은 짝)이 하나라도 있으면 누를 거리가 있다.
		var more = new Set();
		side.forEach(function (s, idx) {
			if (s.dir === 'root' || s.d < N || open.has(idx)) return;
			var a = visible(s.dir === 'out' ? G.out[idx] : G.inn[idx], s.dir);
			for (var k = 0; k < a.length; k++) if (!seen.has(a[k])) { more.add(idx); return; }
		});
		return { root: n, side: side, parent: parent, pair: pair, rows: rows, vrow: vrow, edges: edges, self: self, lane: lane,
			color: color, gcolor: gcolor, lanes: maxLane + 1, cut: cut, open: open, more: more, addedBy: addedBy, rowEl: new Map() };
	}

	// 깃 그래프 보기의 줄 — 번호·제목, 표지(참조·모호), 이 줄을 놓은 부모와의 짝의 ×N. 펼침 단추 칸은 점 높이를 재는 자리로만 둔다.
	function gitem(x) {
		var p = gm.pair.get(x.i), par = gm.parent.get(x.i), dir = gm.side.get(x.i).dir;
		var li = el('li', 'kr-ch-item' + (p.calls ? p.aux ? ' kr-ch-aux' : '' : ' kr-ch-ref'));
		li._pair = p;
		li._dir = dir;
		li._path = [];
		li._k = -1;
		var row = li._row = el('div', 'kr-ch-row');
		row.appendChild(el('span', 'kr-ch-tw'));
		var a = el('a', 'kr-ch-lbl');
		a.href = '#' + x.id;
		a.lang = 'en';
		a.title = '이 절로 이동';
		label(x, a);
		row.appendChild(a);
		if (!p.calls) tag(row, '참조', 'kr-ch-reftag', '호출 표지 없이 가리키는 링크(설명·참조)만 있습니다');
		if (p.aux) tag(row, '보조', 'kr-ch-auxtag', AUX_TIP + p.auxFns.join(', '));
		if (p.amb) tag(row, '모호', 'kr-ch-amb', '여러 절에 대응하는 함수 이름으로 단 간선이 들어 있습니다');
		var k = p.calls || p.refs;
		row.appendChild(button('kr-ch-n', '×' + k, (p.calls ? '호출 자리 ' : '참조 자리 ') + k + '곳 — 이 줄을 놓은 절(' +
			(par.no || par.title) + ')과의 짝, 누를 때마다 다음 자리로 이동'));
		li.appendChild(row);
		gm.rowEl.set(x.i, row);
		return li;
	}

	// 점 누름 — 더 놓을 것이 있는 점이면 펼치고, 펼친 점이면 그 누름으로 놓인 절과 그 아래로 더 펼친 것을 거둔다(놓은 펼친 점을
	// addedBy로 거슬러 올라가 그 점에 닿는 누름을 모두 버림). 다시 그린 뒤 누른 점의 줄을 누르기 전 화면 높이에 둔다.
	function toggleOpen(idx) {
		if (!gm || !(gm.more.has(idx) || gm.open.has(idx))) return;
		var row = gm.rowEl.get(idx), before = row ? row.getBoundingClientRect().top : 0;
		if (gm.open.has(idx)) {
			var ab = gm.addedBy;
			gexp = gexp.filter(function (w) {
				for (var x = w; x != null; x = ab.get(x)) if (x === idx) return false;
				return true;
			});
		} else gexp.push(idx);
		render(true);
		row = gm && gm.rowEl.get(idx);
		if (row && row.isConnected) scroller.scrollTop += Math.round(row.getBoundingClientRect().top - before);
	}

	// 위쪽 줄·지금 절 줄·아래쪽 줄과 빈 쪽 알림, 잘림 알림을 놓는다(render가 부름).
	function renderGraph(n) {
		gm = graphModel(n);
		var r = gm.rows, at = r.indexOf(n), k, ul;
		if (at > 0) {
			ul = inList = el('ul', 'kr-ch-list kr-ch-gin');
			ul.setAttribute('aria-label', '이 절을 호출하는 절');
			for (k = 0; k < at; k++) ul.appendChild(gitem(r[k]));
			scroller.appendChild(ul);
		} else if (G.inn[n.i].length) hiddenNote('in', G.inn[n.i]);  // 한쪽에 짝이 있으나 모두 숨겼음(나무와 같은 글)
		rootRow = makeRootRow(n);
		gm.rowEl.set(n.i, rootRow);
		scroller.appendChild(rootRow);
		if (at < r.length - 1) {
			ul = outList = el('ul', 'kr-ch-list kr-ch-gout');
			ul.setAttribute('aria-label', '이 절이 호출하는 절');
			for (k = at + 1; k < r.length; k++) ul.appendChild(gitem(r[k]));
			scroller.appendChild(ul);
		} else if (G.out[n.i].length) hiddenNote('out', G.out[n.i]);
		if (gm.cut) note('줄이 많아 가까운 절 ' + MAX_ROWS + '개까지만 그렸습니다 — 깊이를 줄이면 모두 보입니다.');
		placePin();
	}

	// 그래프 칸의 폭 — 레인 수 × 레인 간격. 글자 칸이 너무 좁아지지 않게 그래프 칸은 목록 폭의 GRAPH_MAX까지로 하고, 넘으면 레인
	// 간격을 LANE_MIN까지 줄인다(그래도 넘으면 그 폭 그대로 — 레인이 그만큼 많은 것은 깊이 3의 넓은 절뿐이다). 항목 글자는 모두
	// 그래프 칸 오른쪽의 한 세로 줄에서 시작한다(--kr-ch-gw, bilingual.css).
	function fitLanes() {
		var n = graph && gm && rootRow ? gm.lanes : 0;
		lanePx = n ? Math.max(LANE_MIN, Math.min(LANE, Math.floor(scroller.clientWidth * GRAPH_MAX / n))) : LANE;
		var v = (n ? n * lanePx + LANE_GAP : 0) + 'px';
		if (scroller.style.getPropertyValue('--kr-ch-gw') !== v) scroller.style.setProperty('--kr-ch-gw', v);
	}

	// 줄의 점 높이 — 펼침 단추 칸의 세로 가운데(제목이 줄바꿈해도 첫 줄에 맞음). 상위 절 제목을 윗줄에 덧붙인 두 줄 항목은
	// 두 줄이 한 절을 가리키므로 제목 전체의 세로 가운데에 둔다. 목록 내용 기준 좌표.
	function dotY(row, oy) {
		var up = row.querySelector('.kr-ch-upline');
		var r = (up ? up.parentNode : row.firstChild).getBoundingClientRect();
		return r.top + r.height / 2 - oy;
	}

	function fmt(v) { return Math.round(v * 10) / 10; }

	// 점 위 강조 — 마우스를 올린 점에서 나가고 드는 간선 전부(자식·합치기·되돌아가는 선, 참조 선 포함)의 선·화살촉을 강조 층
	// (.kr-ch-ghl — 선 층 위, 점 아래)에 덧그리고, 그 점과 이어진 점·항목 줄에 kr-ch-hl을, 목록 그릇에 kr-ch-hov를 단다(흐림·굵기는
	// bilingual.css). 흐림은 선 층 전체에 한 번 건다 — 같은 주인의 자식 선은 세로선 구간을 겹쳐 그리므로 선마다 흐리게 하면 겹친
	// 만큼 다시 진해진다. 덧그림은 간선마다 따로 그린 path의 사본이라, 한 간선만 강조해도 다른 형제로 가는 꺾임은 흐린 채 남는다.
	function setHover(idx) {
		if (idx === hovIdx) return;
		clearHover();
		var layer = svg && svg.querySelector('.kr-ch-ghl');
		if (idx < 0 || !gm || !layer || !gm.rowEl.has(idx)) return;
		hovIdx = idx;
		var near = new Set([idx]), es = new Set(), i, a, c;
		for (i = 0; i < gm.edges.length; i++) {
			var p = gm.edges[i].p;
			if (p.src.i !== idx && p.dst.i !== idx) continue;
			es.add(String(i));
			near.add(p.src.i === idx ? p.dst.i : p.src.i);
		}
		for (a = svg.querySelectorAll('.kr-ch-glines [data-e]'), i = 0; i < a.length; i++) {
			if (!es.has(a[i].getAttribute('data-e'))) continue;
			c = a[i].cloneNode(false);
			c.removeAttribute('data-o');  // 사본은 선 검사(주인별 세로 구간)에 들지 않게
			layer.appendChild(c);
		}
		for (a = svg.querySelectorAll('circle[data-i]'), i = 0; i < a.length; i++) if (near.has(+a[i].getAttribute('data-i'))) a[i].classList.add('kr-ch-hl');
		near.forEach(function (j) { var row = gm.rowEl.get(j); if (row) row.classList.add('kr-ch-hl'); });
		scroller.classList.add('kr-ch-hov');
	}

	function clearHover() {
		hovIdx = -1;
		if (!scroller || !scroller.classList.contains('kr-ch-hov')) return;
		scroller.classList.remove('kr-ch-hov');
		for (var a = scroller.querySelectorAll('.kr-ch-hl'), i = 0; i < a.length; i++) a[i].classList.remove('kr-ch-hl');
		var layer = svg && svg.querySelector('.kr-ch-ghl');
		if (layer) layer.textContent = '';
	}

	// 선과 점을 목록 내용 위에 겹친 SVG 하나에 그린다(점의 누름 영역 밖에서는 누름을 가로채지 않음). 선은 모두 주인 점에서
	// 세로선 레인(vl)으로 곧게 가다가 대상 줄 높이에서 둥글게 꺾여 대상 점으로 든다 — 아래쪽은 아래로, 위쪽은 위로, 되돌아가는
	// 선은 거슬러 올라가는 같은 꼴이다. 세로선 레인이 주인 레인이 아니면(비켜 가는 선) 주인 점과 이웃 줄 사이에서 세로로 나가 둥글게
	// 꺾이는 짧은 가로 결로 그 레인에 옮겨 탄다. 같은 주인의 선은 세로선이 겹쳐 한 줄로 보인다. 색은 주인의 색이다. 되돌아가는 선은 위→아래
	// 규약을 거스르므로 도착 점 쪽 끝에 화살촉을 단다(앞으로 가는 선은 위가 호출하는 절이라 화살촉 없이 읽힘). 자기 자신을 호출하는
	// 절은 점 오른쪽 위에 작은 고리를 둔다. 참조만 있는 간선은 점선, 보조 짝은 회색 실선으로 그 차례대로 먼저 그려, 같은 세로선을
	// 지나는 주제 호출 간선의 색 실선이 그 위에 온다. 배치를 바꾸지 않으므로 크기 감시에서 불러도 된다.
	function drawGraph() {
		if (!graph || !panel || !scroller) return;
		clearHover();
		if (!gm || !rootRow || !rootRow.isConnected || !scroller.clientHeight) { if (svg) svg.remove(); return; }
		if (!svg) {
			svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
			svg.setAttribute('class', 'kr-ch-graphsvg');
			svg.setAttribute('aria-hidden', 'true');
			// 점 누름은 SVG에 직접 단다 — 누르는 요소에 처리기가 있어야 폰 브라우저의 터치 보정이 누름을 이웃 항목 줄로 옮기지 않는다.
			svg.addEventListener('click', function (e) {
				var gh = e.target.closest && e.target.closest('.kr-ch-ghit');
				if (gh) toggleOpen(+gh.getAttribute('data-i'));
			});
			// 강조는 마우스·펜이 점 위에 머물 때만 — 손가락 누름은 hover가 없으므로 펼침·거둠만 하고 강조를 남기지 않는다.
			svg.addEventListener('pointerover', function (e) {
				if (e.pointerType === 'touch') return;
				var gh = e.target.closest && e.target.closest('.kr-ch-ghit');
				if (gh) setHover(+gh.getAttribute('data-i'));
			});
			svg.addEventListener('pointerout', function () { setHover(-1); });
		}
		if (svg.parentNode !== scroller) scroller.insertBefore(svg, scroller.firstChild);
		var sr = scroller.getBoundingClientRect(), lp = lanePx, k = LANE_COLORS.length;
		var ox = sr.left + scroller.clientLeft - scroller.scrollLeft, oy = sr.top + scroller.clientTop - scroller.scrollTop;
		var x0 = rootRow.getBoundingClientRect().left - px(getComputedStyle(rootRow).marginLeft) - ox;  // 레인 0의 왼쪽 끝
		var ys = new Map(), maxY = 0, refPaths = '', auxPaths = '', callPaths = '', arrows = '', dots = '', i;
		function X(L) { return x0 + L * lp + lp / 2; }
		function C(x) { var c = gm.color.get(x.i); return c < 0 ? AUX_COLOR : LANE_COLORS[c % k]; }
		gm.rowEl.forEach(function (row, idx) { var y = dotY(row, oy); ys.set(idx, y); if (y > maxY) maxY = y; });
		for (i = 0; i < gm.edges.length; i++) {
			var e = gm.edges[i], o = e.owner, t = e.other, yo = ys.get(o.i), yt = ys.get(t.i);
			var xo = X(gm.lane.get(o.i)), xv = X(e.vl), xt = X(gm.lane.get(t.i)), sg = yt > yo ? 1 : -1, span = Math.abs(yt - yo);
			var b = xt > xv ? 1 : -1, h = 0, d = 'M' + fmt(xo) + ' ' + fmt(yo);
			if (xv !== xo) {
				// 옮겨 타기 — 세로로 나가 둥글게 꺾여 가로로 가고, 다시 둥글게 꺾여 세로로 든다(높이 h = 2r, 이웃 줄의 점 앞에서 끝남)
				var nb = gm.rows[gm.vrow.get(o.i) + sg], ax = xv > xo ? 1 : -1;
				h = Math.max(7, Math.min(2 * lp, Math.abs(ys.get(nb.i) - yo) - 6, span / 2));
				var r = Math.min(h / 2, Math.abs(xv - xo) / 2), ym = yo + sg * r;
				h = 2 * r;
				d += 'Q' + fmt(xo) + ' ' + fmt(ym) + ' ' + fmt(xo + ax * r) + ' ' + fmt(ym) + 'H' + fmt(xv - ax * r) +
					'Q' + fmt(xv) + ' ' + fmt(ym) + ' ' + fmt(xv) + ' ' + fmt(yo + sg * h);
			}
			var R = Math.min(lp, Math.abs(xt - xv), span / 2, span - h);
			d += 'V' + fmt(yt - sg * R) + 'Q' + fmt(xv) + ' ' + fmt(yt) + ' ' + fmt(xv + b * R) + ' ' + fmt(yt) + 'H' + fmt(xt);
			var col = e.p.aux ? AUX_COLOR : LANE_COLORS[gm.gcolor.get(o.i) % k];  // 보조 짝은 주인과 무관하게 회색
			var s = '<path d="' + d + '" stroke="' + col + '" data-o="' + o.i + '" data-e="' + i + '"' +
				(e.p.calls ? e.p.aux ? ' class="kr-ch-gaux"' : '' : ' class="kr-ch-gref"') + '/>';
			if (!e.p.calls) refPaths += s; else if (e.p.aux) auxPaths += s; else callPaths += s;
			if (e.kind === 'back') {  // 화살촉 — 끝은 도착 점(고리가 있으면 그 고리)의 테두리, 마지막 가로 결(b) 쪽을 가리킴
				var rt = t === gm.root ? 5 : gm.open.has(t.i) ? 4.4 : gm.more.has(t.i) ? 5.6 : 3.2;
				var tx = xt - b * (rt + 0.6), bx = tx - b * 4.6;
				arrows += '<polygon points="' + fmt(tx) + ',' + fmt(yt) + ' ' + fmt(bx) + ',' + fmt(yt - 2.7) + ' ' + fmt(bx) + ',' + fmt(yt + 2.7) +
					'" fill="' + col + '" data-e="' + i + '" class="kr-ch-garrow' + (e.p.calls ? e.p.aux ? ' kr-ch-gaux' : '' : ' kr-ch-gref') + '"/>';
			}
		}
		// 자기 자신을 호출하는 절의 고리 — 점(고리가 둘러 있으면 그 고리) 오른쪽 위
		function selfMark(idx, cx, cy, r, col) {
			if (!gm.self.has(idx)) return '';
			var off = r * 0.75 + 1.6;
			return '<circle cx="' + fmt(cx + off) + '" cy="' + fmt(cy - off) + '" r="2.3" fill="none" stroke="' + col + '" data-i="' + idx + '" class="kr-ch-gself"/>';
		}
		function selfTip(idx) {
			var k = gm.self.get(idx);
			return k ? ' · 작은 고리: 이 절이 자기 자신을 호출합니다(' + k + '곳)' : '';
		}
		// 누름 영역 — 보이는 점보다 넉넉하게: 가로는 그래프 칸 전체(한 줄에 점은 하나뿐이므로 겹치지 않고, 항목 줄 앞에서 끝나 절 이름
		// 누름과 섞이지 않음), 세로는 이웃 줄과의 가운데까지(맨 끝 줄은 점에서 HIT_END만큼).
		function hitRect(idx, cls, tip) {
			var v = gm.vrow.get(idx), y = ys.get(idx), up = v > 0 ? ys.get(gm.rows[v - 1].i) : null, dn = v < gm.rows.length - 1 ? ys.get(gm.rows[v + 1].i) : null;
			var y0 = up != null ? (up + y) / 2 : y - HIT_END, y1 = dn != null ? (dn + y) / 2 : y + HIT_END;
			return '<rect class="kr-ch-ghit' + cls + '" data-i="' + idx + '" x="0" y="' + fmt(y0) + '" width="' + fmt(gx1) +
				'" height="' + fmt(y1 - y0) + '"><title>' + tip + '</title></rect>';
		}
		var hits = '', what = showRef ? '호출·참조하는' : '호출하는', gx1 = x0 + gm.lanes * lp + LANE_GAP;  // gx1 — 항목 줄이 시작하는 곳
		gm.rowEl.forEach(function (_, idx) {
			var x = G.nodes[idx], cx = fmt(X(gm.lane.get(idx))), cy = fmt(ys.get(idx)), at = '<circle cx="' + cx + '" cy="' + cy + '" data-i="' + idx + '" ';
			if (x === gm.root) {
				dots += at + 'r="5" fill="' + C(x) + '" class="kr-ch-groot"/>' + selfMark(idx, +cx, +cy, 5, C(x));
				hits += hitRect(idx, '', '지금 절' + selfTip(idx));  // 누름은 아무것도 하지 않고, 마우스를 올리면 이어진 선을 강조
				return;
			}
			// 점 세 종류 — 눌러서 거둘 수 있는 점(펼친 점)은 고리 크기로 꽉 채운 점, 눌러서 더 놓을 수 있는 점은 빈 고리를 두른 점,
			// 눌러도 바뀌지 않는 점(끝 점, 깊이 단추로 이미 다 놓인 점)은 작은 점이다.
			var ref = !gm.pair.get(idx).calls, more = gm.more.has(idx), open = gm.open.has(idx), out = gm.side.get(idx).dir === 'out';
			if (open) dots += at + 'r="4.4" fill="' + C(x) + '" stroke="' + C(x) + '" class="kr-ch-gopen"/>';
			else {
				if (more) dots += at + 'r="5.6" fill="none" stroke="' + C(x) + '" class="kr-ch-gring"/>';
				dots += at + 'r="3.2" ' + (ref ? 'fill="#fff" stroke="' + C(x) + '" class="kr-ch-gref"' : 'fill="' + C(x) + '" stroke="#fff"') + '/>';
			}
			dots += selfMark(idx, +cx, +cy, open ? 4.4 : more ? 5.6 : 3.2, C(x));
			var tip = open ? '다시 누르면 이 점을 눌러 놓은 절을 거둡니다' : more ? '누르면 ' + (out ? '이 절이 ' + what + ' 절' : '이 절을 ' + what + ' 절') +
				'을 더 놓습니다' : '더 놓을 절이 없습니다';
			hits += hitRect(idx, more || open ? ' kr-ch-gtap' : '', tip + selfTip(idx));
		});
		svg.setAttribute('width', String(Math.ceil(gx1)));  // 누름 영역이 항목 줄 앞까지
		svg.setAttribute('height', String(Math.ceil(maxY + 8)));
		svg.innerHTML = '<g class="kr-ch-glines">' + refPaths + auxPaths + callPaths + arrows + '</g><g class="kr-ch-ghl"></g>' + dots + hits;
	}

	// 나무 ↔ 깃 그래프. 나무의 펼친 상태는 그래프로 갈 때 떼어 두었다가, 같은 절·같은 참조·보조 상태로 돌아오면 그대로 되붙인다.
	function setGraph(v) {
		clearHover();
		if (v) {
			treeSave = { idx: shownIdx, ref: showRef, aux: showAux, kids: Array.prototype.slice.call(scroller.childNodes), rootRow: rootRow,
				inList: inList, outList: outList, topD: topD, st: scroller.scrollTop };
		}
		graph = v;
		writeFlag(STORE_GRAPH, v);
		paintButtons();
		var t = v ? null : treeSave;
		if (!v) treeSave = null;
		if (!v && t && G && t.idx >= 0 && t.idx === rootIdx && t.ref === showRef && t.aux === showAux) {
			gm = null;
			scroller.textContent = '';
			for (var i = 0; i < t.kids.length; i++) scroller.appendChild(t.kids[i]);
			rootRow = t.rootRow;
			inList = t.inList;
			outList = t.outList;
			shownIdx = t.idx;
			indentTop();
			placePin();
			scroller.scrollTop = t.st;
			watchGraph();
		} else {
			render();
		}
	}

	// 크기 감시 — 목록 그릇과 그 바로 아래 덩어리(위쪽 목록·지금 절 줄·아래쪽 목록)의 크기가 바뀌면(패널 폭 변화, 제목 줄바꿈,
	// 글꼴 로드, 띠 펴기) 다음 프레임에 그래프 칸 폭을 다시 맞추고 선을 다시 그린다(감시 콜백 안에서 배치를 바꾸지 않게).
	function onGraphResize() {
		if (!graph || graphFrame) return;
		graphFrame = requestAnimationFrame(function () {
			graphFrame = 0;
			if (!graph || !panel) return;
			fitLanes();
			drawGraph();
		});
	}

	function watchGraph() {
		if (!gro) return;
		gro.disconnect();
		gro.observe(scroller);
		for (var c = scroller.firstElementChild; c; c = c.nextElementSibling) if (c !== svg) gro.observe(c);
	}

	// 지금 절 줄이 목록 안에서 보이게 한다 — 넘치면 보이는 높이의 ROOT_AT 자리에 둔다. 목록이 접혀 있거나 아직 붙지 않았으면
	// 보일 때(place) 한다.
	function centerRoot() {
		if (!rootRow || !rootRow.isConnected || !scroller.clientHeight) { needCenter = !!rootRow; return; }
		needCenter = false;
		var top = rootRow.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
		if (top + rootRow.offsetHeight <= scroller.clientHeight) { scroller.scrollTop = 0; return; }
		scroller.scrollTop = Math.round(top - scroller.clientHeight * ROOT_AT);
	}

	function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

	// 펼치고 접은 뒤 목록의 스크롤을 정한다. 목록 높이는 손대지 않는다 — 패널은 내용만큼 자라고 높이 상한(place가 화면에 맞춰
	// 정함)을 넘을 때만 안에서 스크롤하므로, 자리가 남았는데 스크롤이 생기는 일이 없다. 넘칠 때 먼저 보여야 할 덩어리 [A, B]
	// (목록 내용 기준 높이)는 누른 줄과, 펼쳤으면 새로 나온 직계 한 단(sub의 항목 — 많으면 누른 줄에 가까운 쪽부터 목록 높이 Hn에
	// 드는 만큼)이다. 그 덩어리가 보이는 스크롤 범위 [max(0, B − Hn), A]에서 누른 줄이 펼치기 전 화면 높이(before)에 가장 가까운
	// 값을 고른다 — 새 항목이 보이는 것이 먼저고, 누른 줄을 붙잡는 것은 그다음이다. 접을 때는 덩어리가 누른 줄뿐이다.
	function keepRow(row, before, sub, dir) {
		var st = scroller.scrollTop, Hn = scroller.clientHeight;
		if (scroller.scrollHeight <= Hn + 0.5) return;  // 넘치지 않음 — 패널이 내용만큼 자랐다
		var base = scroller.getBoundingClientRect().top - st;  // 목록 내용 높이 0의 화면 높이
		var rr = row.getBoundingClientRect(), d = rr.top - before;
		var A = rr.top - base, B = rr.bottom - base, i, r;
		if (sub) {
			var kids = sub.querySelectorAll(':scope > li > .kr-ch-row');
			if (dir === 'in') {
				for (i = kids.length - 1; i >= 0; i--) {
					r = kids[i].getBoundingClientRect();
					if (B - (r.top - base) > Hn) break;
					A = r.top - base;
				}
			} else {
				for (i = 0; i < kids.length; i++) {
					r = kids[i].getBoundingClientRect();
					if (r.bottom - base - A > Hn) break;
					B = r.bottom - base;
				}
			}
		}
		scroller.scrollTop = Math.round(clamp(st + d, Math.max(0, B - Hn), A));
	}

	function related(n) { return G.inn[n.i].length + G.out[n.i].length > 0; }

	// keep — 깃 그래프의 점 누름으로 다시 그릴 때만 참이다. 그 밖(절 바뀜·깊이·참조·보조·보기 전환·다시 모음)은 펼친 점을 비워
	// 깊이 단추가 정한 모양부터 다시 그린다.
	function render(keep) {
		if (!keep) gexp = [];
		clearHover();
		shownIdx = rootIdx;
		var n = G && rootIdx >= 0 ? G.nodes[rootIdx] : null;
		headTitle.textContent = '';
		scroller.textContent = '';
		scroller.style.height = '';
		scroller.style.setProperty('--kr-ch-top', '0');
		scroller.scrollTop = 0;
		rootRow = inList = outList = gm = null;
		topD = 0;
		needCenter = false;
		placePin();
		shownOut = outEl;
		var oh = n ? null : ((outEl && !/^(subtitle|profile-and-date)$/.test(outEl.id) ? outEl : null) || doc.querySelector('h1') || outEl);  // 표지의 부제·일자 줄은 문서 제목으로
		if (n) {
			headTitle.href = '#' + n.id;
			headTitle.title = '이 절의 제목으로 이동';
			label(n, headTitle, true);
		} else {
			headTitle.removeAttribute('href');
			headTitle.removeAttribute('title');
			headTitle.textContent = G && oh ? titleOf(oh) : '';
		}
		if (!G) note('호출 관계를 모으는 중입니다…');
		else if (!n) { if (oh) scroller.appendChild(makeOutRow(oh)); }  // 번호 없는 절 — 제목 한 줄
		else if (graph) renderGraph(n);
		else if (!related(n)) {  // 관계 없는 절 — 지금 절 한 줄
			rootRow = makeRootRow(n);
			scroller.appendChild(rootRow);
			placePin();
		} else {
			inList = side('in', n);
			rootRow = makeRootRow(n);
			scroller.appendChild(rootRow);
			outList = side('out', n);
			placePin();
			indentTop();
		}
		fitLanes();
		if (rootRow) centerRoot();
		drawGraph();
		watchGraph();
	}

	function setPinned(v) {
		pinned = v;
		paintButtons();
		if (!v) {
			setHold(false);
			schedule();
		}
	}

	// 펼치기·접기 — 아래쪽 항목은 하위 목록을 항목 줄 아래에, 위쪽 항목은 줄 위에 둔다(위쪽은 거울상).
	function toggleItem(li, tw) {
		var row = li.querySelector(':scope > .kr-ch-row'), before = row.getBoundingClientRect().top;
		var openNow = tw.getAttribute('aria-expanded') === 'true';
		var sub = li.querySelector(':scope > .kr-ch-list');
		if (openNow) {
			if (sub) sub.remove();
			tw.setAttribute('aria-expanded', 'false');
		} else {
			var p = li._pair, other = li._dir === 'in' ? p.src : p.dst;
			var ul = items(li._dir === 'in' ? G.inn[other.i] : G.out[other.i], li._dir, li._path.concat(other.i));
			if (ul) {
				if (li._dir === 'in') li.insertBefore(ul, row);
				else li.appendChild(ul);
			}
			tw.setAttribute('aria-expanded', 'true');
		}
		if (li._dir === 'in') indentTop();
		keepRow(row, before, openNow ? null : ul, li._dir);
	}

	function onPanelClick(e) {
		var t = e.target;
		if (!t || t.nodeType !== 1) return;
		if (t.closest('.kr-ch-refbtn')) {
			showRef = !showRef;
			writeFlag(STORE_REF, showRef);
			paintButtons();
			render();
			return;
		}
		if (t.closest('.kr-ch-auxbtn')) {
			showAux = !showAux;
			writeFlag(STORE_AUX, showAux);
			paintButtons();
			render();
			if (stepOn && !ask) renderBand();  // 보조 걸음을 세거나 빼므로 걸음 수가 바뀜
			return;
		}
		if (t.closest('.kr-ch-stepbtn')) { stepClick(); return; }
		if (t.closest('.kr-ch-collapsebtn')) { render(); return; }  // 펼침 상태는 줄에만 있으므로 다시 그리면 모두 접힌다
		if (t.closest('.kr-ch-graphbtn')) { setGraph(!graph); return; }
		var db = t.closest('.kr-ch-depthbtn');
		if (db) {
			if (db._depth !== depth) {
				depth = db._depth;
				writeDepth(depth);
				paintButtons();
				render();
			}
			return;
		}
		if (t.closest('.kr-ch-pinbtn')) { setPinned(!pinned); return; }
		if (t.closest('.kr-ch-foldbtn')) {
			folded = !folded;
			writeFlag(STORE_FOLD, folded);
			place();
			return;
		}
		if (t.closest('.kr-ch-title')) {
			if (G && rootIdx >= 0) { e.preventDefault(); goSection(G.nodes[rootIdx]); }  // 번호 없는 절의 제목은 링크대로 간다
			return;
		}
		var li = t.closest('.kr-ch-item');
		if (!li) return;
		var tw = t.closest('.kr-ch-tw');
		if (tw) {
			if (tw.tagName === 'BUTTON') toggleItem(li, tw);
			return;
		}
		if (t.closest('.kr-ch-lbl')) {
			e.preventDefault();
			goSection(li._dir === 'in' ? li._pair.src : li._pair.dst);
			return;
		}
		var nb = t.closest('.kr-ch-n');
		if (nb) {
			var order = siteOrder(li._pair);
			if (!order.length) return;
			li._k = (li._k + 1) % order.length;
			nb.textContent = (li._k + 1) + '/' + order.length;
			jumpSite(order[li._k]);
		}
	}

	// 사람이 스크롤하면(휠·터치·키·스크롤 막대·주소 이동) 호출 자리 보기를 끝내고 다시 절을 따라간다. 따라가기 중의 걸음 키(화살표 등 —
	// stepKeyAct)는 창을 굴리지 않으므로 스크롤로 치지 않는다(걸음이 옮겨 가면 paintStep이 따로 놓는다).
	var NAV_KEY = /^(?:PageUp|PageDown|ArrowUp|ArrowDown|Home|End| |Spacebar)$/;
	function release(e) {
		if (!hold) return;
		var t = e.target;
		if (e.type === 'keydown' && (!NAV_KEY.test(e.key) || stepKeyAct(e) || (t && t.closest && t.closest('input, textarea, select, [contenteditable]')))) return;
		if (e.type === 'pointerdown' && t !== de && t !== doc) return;
		if ((e.type === 'wheel' || e.type === 'touchmove') && panel && t && t.nodeType === 1 && panel.contains(t)) return;
		setHold(false);
	}

	function onEsc(e) {
		if (e.key !== 'Escape' || !on || !narrow || folded) return;
		// 정의 팝업·찾기 막대·코멘트의 떠 있는 상자·그림 크게 보기·따라가기 출발점 목록이 열려 있으면 그쪽이 Esc를 맡는다(이 처리는 그보다 먼저
		// 불리므로 열린 상태를 그대로 봄 — 띠보다 위에 뜬, 사람이 방금 연 것부터 닫히게).
		if (doc.getElementById('kr-def-layer') || doc.getElementById('kr-find') ||
			doc.getElementById('kr-cm-pop') || doc.getElementById('kr-cm-zoom') ||
			doc.getElementById('kr-st-starts')) return;
		folded = true;
		writeFlag(STORE_FOLD, true);
		place();
	}

	// ------------------------------------------------------------ 따라가기

	var STEP_KEY = 'kr-callh-step';  // 문서(page)마다의 진행 — 스택·본 몸·되돌리기 기록
	// 걸음 종류(코드 호출 f( · 과정 호출 링크 · 신택스 표의 줄 범위 · 코드 블록의 줄 범위 · 절 본문의 블록) — 새 종류는 stepData가 걸음을 만들고 여기에 넣는다
	var STEP_KINDS = { fn: true, call: true, rows: true, lines: true, block: true, def: true };
	var BLOCK_LABEL = { p: '문단', li: '목록 항목', ul: '목록', ol: '목록', table: '표', pre: '코드 블록', u: '문단' };
	var STRIPE = 6;        // 줄 범위·블록·덧표시 상자를 대상 왼쪽으로 내미는 폭(왼쪽 띠가 글자를 덮지 않게)
	var STORE_DESC = 'kr-callh-stepdesc';  // 띠의 걸음 설명 상자를 펼침(기본 펼침)
	var DESC_MAX = 260;    // 걸음 설명 상자 높이 상한(px)
	var DESC_PART = 0.35;  // 걸음 설명 상자 높이 상한 = 띠를 놓을 수 있는 높이 × 이 값(둘 가운데 작은 쪽 — 좁은 창에서 본문 자리를 남기려고)
	var DESC_VIEW = 140;   // 걸음 설명 상자를 펴도 띠 위에 남기는 본문 높이(px)
	var STEP_KEYS = { KeyN: 'next', KeyO: 'over', KeyI: 'into', KeyU: 'out', KeyB: 'back', KeyQ: 'stop' };  // e.code — 자판 배열과 무관
	// 화살표·Tab도 걸음 키(e.key — 숫자 키패드의 화살표도 같음). 위·아래는 띠 단추 아이콘(들어가기 ↓·나오기 ↑)과 같은 방향이다.
	var STEP_NAV = { ArrowRight: 'next', ArrowLeft: 'back', ArrowDown: 'into', ArrowUp: 'out', Tab: 'over' };
	var HIST_MAX = 2000;   // 되돌리기 기록 상한(메모리)
	var HIST_SAVE = 200;   // 저장하는 되돌리기 기록 상한(localStorage가 커지지 않게)
	var BAND_W = 720;      // 띠 폭 상한
	var BAND_GAP = 8;      // 띠와 그 아래 호출 관계 띠 사이, 보이는 자리의 가장자리 틈
	var CRUMB_MAX = 4;     // 지나온 길에 다 적는 프레임 수 — 넘으면 첫 프레임과 끝 CRUMB_MAX − 1개만 적고 가운데를 줄인다
	var STEP_AT = 0.3;     // 걸음이 보이는 자리 밖이면 그 자리를 놓는 높이 = 보이는 자리 높이 × 이 값
	var SD = null;         // 몸·걸음(stepData — 처음 쓸 때 G에서 만든다)
	var stp = null;        // 진행 { stack: [{ b: 몸, i: 걸음 색인(−1 = 머리) }], seen: 본 몸 열쇠 Set, hist: 되돌리기 기록, done, choose: 대상을 고르는 걸음 }
	var stepOn = false, ask = null, pend = null;
	var band = null, bandPath = null, bandPos = null, bandWhat = null, bandRow = null, bandList = null, bandB = {}, stepBtn = null;
	var bandDesc = null, descOn = true, descRanges = [];  // 걸음 설명 상자, 펼침, 상자 안 식별자 색 구간
	var hlStep = null, hlBody = null, hlMark = null, stepEls = [], bandRo = null, bandFrame = 0;
	var spanLayer = null, spanShown = [];  // 줄 범위·블록·덧표시 상자의 층(#kr-st-hl)과 칠한 것 [{ box, x(window.KR_MARK의 풀린 표시), span }]
	var startList = null, startBtn = null; // 출발점 목록(#kr-st-starts)과 버튼 줄의 따라가기 버튼(#kr-st-toggle)

	function docCmp(x, y) { return x === y ? 0 : x.compareDocumentPosition(y) & 4 ? -1 : 1; }

	// 여는 중괄호 t[open]의 짝이 되는 닫는 중괄호 다음 위치(주석 // … · /* … */ 안은 세지 않음). 없으면 −1.
	function closeBrace(t, open) {
		var d = 0;
		for (var i = open; i < t.length; i++) {
			var c = t.charCodeAt(i);
			if (c === 47 && t.charCodeAt(i + 1) === 47) { i = t.indexOf('\n', i); if (i < 0) return -1; continue; }
			if (c === 47 && t.charCodeAt(i + 1) === 42) { i = t.indexOf('*/', i + 2); if (i < 0) return -1; i++; continue; }
			if (c === 123) d++;
			else if (c === 125 && --d === 0) return i + 1;
		}
		return -1;
	}

	// 몸과 걸음 — 그래프를 만들 때 모아 둔 코드 덩어리(G.codes — 정의 줄 cd.defF)와 코드 호출 자리(G.calls), 짝의 링크 자리로 만든다
	// (문서를 다시 훑지 않음).
	//   함수 몸 — 구문 표 하나(머리 칸이 정의하는 함수 — 표 안 정의가 여럿이면 정의 칸부터 다음 정의 칸 앞까지) 또는 코드 블록 안의
	//     정의 하나(정의 줄부터 짝 맞는 닫는 중괄호까지 — 못 찾으면 다음 정의 줄 앞까지, broken).
	//   절 몸 — 절 전체. 과정 호출의 대상이고, 함수 몸에 들지 않는 그 절의 걸음(문장 링크, 함수 밖 코드)을 담는다.
	//   걸음 { type, at(resolve가 되짚는 자리), f, into(들어갈 몸 하나), cand(대상이 여럿 — 들어갈 때 고름), aux } — 코드 호출(f( —
	//     같은 절 안의 호출 포함)과 과정 호출(호출 표지 문장 링크, 방향 뒤집기는 뺌). 참조·선언 링크는 걸음이 아니다.
	//   들어갈 곳 — 코드 호출은 f를 코드로 정의한 함수 몸, 없으면 f가 대응한 절의 절 몸. 과정 호출은 링크가 가리키는 절의 절 몸.
	//   차례 — 함수 몸은 덩어리 안 칸 차례·글자 위치, 절 몸은 자리를 품은 요소의 문서 순서·글자 위치(자리 순번과 같은 원칙).
	//   보조 — 코드 호출의 f가 대상 절들 모두에서 보조 함수이고 대상 절이 부르는 절이 아니면 보조 걸음("보조" 단추를 끄면 건너뜀).
	//   줄 범위 걸음 — 신택스 표로 된 함수 몸은 위 코드 호출 걸음을 줄 범위 걸음 { type: 'rows', tab, r0, r1(tr.rowIndex, 끝 포함),
	//     note(걸음 설명), auto, elems(구문 요소 이름), split, 호출이 있으면 그 호출의 f·at·into·cand·auxCall }으로 바꾼다(rowSteps).
	//     코드 블록 안 함수 몸과 절 몸은 호출 자리 걸음 그대로다.
	//   범위 걸음 — 걸음 설명이 코드 블록의 줄 범위(L{a}-{b})나 절 본문의 블록(p·li·ul·ol·table·pre·u:)을 가리키면 그 범위가 한
	//     걸음이다. 줄 범위 { type: 'lines', cd, a0, a1(글자 자리), la, lb(줄 번호) }는 그 자리를 품은 함수 몸(없으면 절 몸)의 걸음,
	//     블록 { type: 'block', t(대상) }은 절 몸의 걸음이다. 범위에 든 호출 걸음은 걷어 범위 걸음이 싣는다(via — 'fn' 코드 호출 ·
	//     'call' 과정 호출, 그 호출의 f·at·into·cand·auxCall). 범위가 없는 자리는 위 규칙 그대로다.
	//   머리 설명 — 걸음 설명이 함수 머리(f( ))나 절 제목을 가리키면 그 몸의 headNote — 몸의 머리(0/N)에 선 동안 걸음 설명 상자에 보인다.
	//   정의 걸음 — 걸음 설명이 달린 절 몸(머리 설명이 있거나 걸음 설명이 정한 걸음이 하나라도 있음)에 그 절의 주 함수(mainOf)가 있으면
	//     주 함수 정의 자리에 걸음 { type: 'def', df(함수 이름), at(정의 줄의 이름 글자), into(주 함수 몸) }을 더한다. 그런 절은 절 몸에서
	//     시작하므로(startBody) 절 머리 글·문단·함수 밖 코드 줄을 문서 차례대로 걷다가 정의 자리에서 주 함수 몸으로 들어간다. 호출이
	//     아니므로 코드 호출 수(check의 lostCall)에 들지 않는다(f는 null). 걸음 설명이 없는 절 몸에는 더하지 않는다.
	//     정의 걸음은 걸음 설명을 달 수 없으므로(정의 줄은 범위 걸음의 몸 밖) 설명 상자에는 들어갈 주 함수 몸의 머리 설명을 보인다
	//     (noteShown) — 함수에 들어가기 전에 그 함수의 개관·그림을 읽게 한다. 머리 설명이 없으면 상자도 없고, 그 머리 설명의
	//     덧표시는 칠하지 않는다(몸의 머리에 섰을 때 칠함).
	function stepData() {
		build();
		if (SD && SD.G === G) return SD;
		var bodies = [], byKey = new Map(), fnOf = new Map(), secB = new Map(), grpB = new Map(), grpCodes = new Map(), fnSteps = [];
		var info = { broken: 0, overlap: 0 };
		function add(b) {
			var k0 = b.key, n = 2;
			while (byKey.has(b.key)) b.key = k0 + '~' + n++;
			b.steps = [];
			bodies.push(b);
			byKey.set(b.key, b);
			return b;
		}
		// 정의 줄의 서명 — 함수 이름부터 여는 중괄호 앞까지(공백은 한 칸으로). 띠의 머리·정의 걸음 글이 파라미터를 보이게 한다.
		function defSig(text, d) {
			return text.slice(d.pos, d.open).replace(/\s+/g, ' ').trim();
		}
		function secBody(node) {
			var b = secB.get(node.i);
			if (!b) secB.set(node.i, b = add({ key: 's:' + node.level, kind: 'sec', f: null, sec: node, head: { a: node.el } }));
			return b;
		}
		G.codes.forEach(function (cd) {
			var l = grpCodes.get(cd.grp);
			if (!l) grpCodes.set(cd.grp, l = []);
			cd.gi = l.length;
			l.push(cd);
		});
		grpCodes.forEach(function (list, grp) {
			var out = [], j, d;
			if (grp.tagName === 'PRE') {
				var cd = list[0], t = cd.text, defs = cd.defF;
				for (j = 0; j < defs.length; j++) {
					d = defs[j];
					var lim = j + 1 < defs.length ? defs[j + 1].line : t.length, end = closeBrace(t, d.open), broken = end < 0;
					if (broken) { end = lim; info.broken++; } else if (end > lim) info.overlap++;
					out.push(add({ key: 'f:' + cd.src.level + ':' + d.f, kind: 'fn', f: d.f, sec: cd.src, grp: grp, cd: cd, from: d.line, to: end, open: d.open,
						broken: broken, head: { el: cd.el, off: d.pos, len: d.f.length }, sig: defSig(t, d) }));
				}
			} else {
				var at = [];
				list.forEach(function (c) { c.defF.forEach(function (x) { at.push({ c: c, d: x }); }); });
				for (j = 0; j < at.length; j++) {
					var c0 = at[j].c.gi, c1 = j + 1 < at.length ? Math.max(c0 + 1, at[j + 1].c.gi) : list.length;
					// 표 줄(tr.rowIndex — 머리 행 0) 범위 [rf, rt): 정의 칸의 다음 줄부터 다음 정의 칸의 줄 앞(없으면 표 끝)까지
					var dr = rowOf(at[j].c.el), nr = j + 1 < at.length ? rowOf(at[j + 1].c.el) : grp.rows.length;
					d = at[j].d;
					out.push(add({ key: 'f:' + at[j].c.src.level + ':' + d.f, kind: 'fn', f: d.f, sec: at[j].c.src, grp: grp, cd: null, from: c0, to: c1,
						rf: dr + 1, rt: Math.max(dr + 1, nr), broken: false, head: { el: at[j].c.el, off: d.pos, len: d.f.length }, sig: defSig(at[j].c.text, d) }));
				}
			}
			for (j = 0; j < out.length; j++) {
				if (!fnOf.has(out[j].f)) fnOf.set(out[j].f, []);
				fnOf.get(out[j].f).push(out[j]);
			}
			if (out.length) grpB.set(grp, out);
		});
		// 코드 호출 자리가 든 몸 — 그 자리를 품은 함수 몸(겹치면 가장 안쪽), 없으면 절 몸
		function hostOf(cd, off) {
			var L = grpB.get(cd.grp), best = null;
			if (L) {
				for (var q = 0; q < L.length; q++) {
					var b = L[q], x = b.cd ? off : cd.gi;
					if (b.from <= x && x < b.to && (!best || b.from >= best.from)) best = b;
				}
			}
			return best || secBody(cd.src);
		}
		G.calls.forEach(function (c) {
			var hb = hostOf(c.cd, c.off);
			var st = { type: 'fn', at: { el: c.cd.el, off: c.off, len: c.f.length }, f: c.f, host: hb, cd: c.cd, off: c.off, into: null, cand: null, aux: false };
			hb.steps.push(st);
			fnSteps.push(st);
		});
		G.pairs.forEach(function (p) {
			for (var q = 0; q < p.sites.length; q++) {
				var s = p.sites[q];
				if (s.kind !== 'call' || s.rev) continue;
				var hb = secBody(s.sec);
				hb.steps.push({ type: 'call', at: s, f: null, host: hb, into: secBody(p.dst), cand: null, aux: false });
			}
		});
		var amb = { code: 0, sec: 0 };
		fnSteps.forEach(function (st) {
			var cb = fnOf.get(st.f) || [], ts = G.fns.get(st.f) || [], list = cb.length ? cb : ts.map(secBody), hs = st.host.sec;
			if (list.length === 1) st.into = list[0];
			else if (list.length > 1) { st.cand = list; amb[cb.length ? 'code' : 'sec']++; }
			st.aux = ts.length > 0 && ts.every(function (t) { return t !== hs && G.auxAt.has(t.i) && G.auxAt.get(t.i).has(st.f); });
		});
		// 신택스 표로 된 함수 몸 — 코드 호출 걸음을 줄 범위 걸음으로 바꾼다(호출 걸음의 들어갈 곳·보조는 그 호출을 품은 줄 범위 걸음이 물려받음).
		var notes = noteRanges(), viol = notes.viol, splits = [];
		bodies.forEach(function (b) {
			if (b.kind !== 'fn' || b.cd) return;
			b.steps.sort(function (x, y) { return x.cd.gi - y.cd.gi || x.off - y.off; });
			rowSteps(b, notes, viol, splits);
		});
		// 코드 블록의 줄 범위·절 본문의 블록 — 범위에 든 호출 걸음을 걷어 범위 걸음이 싣는다(carry). 몸의 머리 설명은 몸에 단다.
		var preCd = new Map();
		G.codes.forEach(function (cd) { if (cd.grp.tagName === 'PRE') preCd.set(cd.grp, cd); });
		notes.lines.forEach(function (l) { l.forEach(function (n) { if (!n.bad) linesStep(n); }); });
		notes.blocks.forEach(function (n) { if (!n.bad) blockStep(n); });
		notes.heads.forEach(function (n) { if (!n.bad) headNote(n); });
		notes.all.forEach(function (n) { if (!n.used && !n.bad) viol.push({ kind: 'outsideBody', note: n.name }); });
		secB.forEach(function (sb) {
			if (!(sb.headNote || sb.steps.some(function (st) { return !!st.note; }))) return;
			var m = mainOf(sb.sec);
			if (m) sb.steps.push({ type: 'def', df: m.f, f: null, at: m.head, host: sb, cd: m.cd || null, into: m, cand: null, aux: false, auxCall: false });
		});
		// 줄 범위 [a0, a1)가 든 몸 — 그 자리를 품은 함수 몸(가장 안쪽), 없으면 절 몸. 몸의 정의 줄에 걸치거나 몸을 넘거나, 다른 함수
		// 몸에 일부만 걸치면 위반이다(comments_kr.py가 build에서 먼저 막음).
		function linesStep(n) {
			var cd = preCd.get(n.pre);
			if (!cd) { n.bad = true; viol.push({ kind: 'notFound', note: n.name }); return; }
			var hb = hostOf(cd, n.a0), L = grpB.get(cd.grp) || [];
			var cross = (hb.kind === 'fn' && (n.a0 <= hb.open || n.a1 > hb.to)) ||
				L.some(function (x) { return x !== hb && x.from < n.a1 && n.a0 < x.to && !(x.from <= n.a0 && n.a1 <= x.to); });
			if (cross) { n.bad = true; viol.push({ kind: 'outsideBody', note: n.name, body: hb.key }); return; }
			n.used = true;
			var cs = [];
			hb.steps = hb.steps.filter(function (st) {
				if (st.type === 'fn' && st.cd === cd && st.off >= n.a0 && st.off < n.a1) { cs.push(st); return false; }
				return true;
			});
			cs.sort(function (x, y) { return x.off - y.off; });
			carry(hb, { type: 'lines', cd: cd, a0: n.a0, a1: n.a1, la: n.d.a, lb: n.d.b, note: n.d }, cs, n.name);
		}
		// 블록 — 그 절의 절 몸 걸음 가운데 자리가 블록 안인 것(코드 호출·과정 호출)을 싣는다. 블록 안에 함수 몸(정의)이 있으면 위반.
		function blockStep(n) {
			var node = G.byId.get(n.d.hid), t = n.t;
			if (!node) { n.bad = true; viol.push({ kind: 'notFound', note: n.name }); return; }
			function inside(h) {
				if (!h) return false;
				if (t.el) return t.el === h || t.el.contains(h);
				return h === t.open || !!((t.open.compareDocumentPosition(h) & 4) && (t.close.compareDocumentPosition(h) & 2));
			}
			if (bodies.some(function (b) { return b.kind === 'fn' && inside(b.grp); })) { n.bad = true; viol.push({ kind: 'defInBlock', note: n.name }); return; }
			n.used = true;
			var sb = secBody(node), cs = [];
			sb.steps = sb.steps.filter(function (st) {
				if ((st.type === 'fn' || st.type === 'call') && inside(hostEl(st))) { cs.push(st); return false; }
				return true;
			});
			cs.sort(function (x, y) { return docCmp(hostEl(x), hostEl(y)) || atOf(x) - atOf(y); });
			carry(sb, { type: 'block', t: t, note: n.d }, cs, n.name);
		}
		// 절의 주 함수 몸 — 그 절의 함수 몸 가운데 보조 함수가 아닌 것의 문서 순서로 첫째(모두 보조이면 첫째), 함수 몸이 없으면 null.
		function mainOf(node) {
			var fl = bodies.filter(function (b) { return b.kind === 'fn' && b.sec === node; });
			if (!fl.length) return null;
			fl.sort(function (x, y) { return x.head.el === y.head.el ? x.from - y.from : docCmp(x.head.el, y.head.el); });
			var aux = G.auxAt.get(node.i);
			for (var k = 0; k < fl.length; k++) if (!aux || !aux.has(fl[k].f)) return fl[k];
			return fl[0];
		}
		// 몸의 머리 설명 — 함수 머리는 그 절에서 그 이름을 정의한 함수 몸, 절 제목은 절 몸. 한 몸에 하나.
		function headNote(n) {
			var d = n.d, node = G.byId.get(d.hid), b = null;
			if (!node) { n.bad = true; viol.push({ kind: 'notFound', note: n.name }); return; }
			if (d.f) {
				var l = (fnOf.get(d.f) || []).filter(function (x) { return x.sec === node; });
				if (l.length !== 1) { n.bad = true; viol.push({ kind: l.length ? 'ambiguousHead' : 'notFound', note: n.name }); return; }
				b = l[0];
			} else b = secBody(node);
			if (b.headNote) { n.bad = true; viol.push({ kind: 'dupHead', note: n.name, body: b.key }); return; }
			b.headNote = d;
			n.used = true;
		}
		// 범위 걸음 — 실은 호출마다 한 걸음(호출이 없으면 한 걸음, 여럿이면 같은 범위를 호출마다 나누고 위반으로 냄).
		function carry(hb, base, cs, name) {
			var n = Math.max(1, cs.length);
			if (n > 1) viol.push({ kind: 'multiCall', note: name, calls: cs.map(function (c) { return c.f || bodyName(c.into); }) });
			for (var k = 0; k < n; k++) {
				var c = cs[k] || null, st = {};
				for (var key in base) st[key] = base[key];
				st.host = hb;
				st.split = n > 1 ? { k: k + 1, n: n } : null;
				st.via = c ? c.type : null;
				st.f = c ? c.f : null;
				st.at = c ? c.at : null;
				if (!st.cd) st.cd = c && c.cd ? c.cd : null;
				st.off = c && c.type === 'fn' ? c.off : null;
				st.into = c ? c.into : null;
				st.cand = c ? c.cand : null;
				st.auxCall = !!(c && c.aux);
				st.aux = false;
				hb.steps.push(st);
			}
		}
		function hostEl(st) {
			if (st.type === 'block') return st.t.el || st.t.open;
			if (st.type === 'def') return st.at.el;
			return st.type === 'fn' || st.type === 'lines' ? st.cd.el : host(st.at);
		}
		function atOf(st) {
			return st.type === 'fn' ? st.off : st.type === 'lines' ? st.a0 : st.type === 'block' ? 0 : st.type === 'def' ? st.at.off : st.at.at;
		}
		function posOf(st) { return (st.type === 'lines' ? st.a0 : st.off) + (st.split ? st.split.k / 1000 : 0); }
		var total = 0;
		bodies.forEach(function (b) {
			total += b.steps.length;
			if (b.kind === 'fn') { if (b.cd) b.steps.sort(function (x, y) { return posOf(x) - posOf(y); }); return; }
			if (b.steps.length < 2) return;
			var rank = new Map(), hosts = [];
			b.steps.forEach(function (st) { var h = hostEl(st); if (!rank.has(h)) { rank.set(h, 0); hosts.push(h); } });
			hosts.sort(docCmp);
			hosts.forEach(function (h, k) { rank.set(h, k); });
			b.steps.sort(function (x, y) { return rank.get(hostEl(x)) - rank.get(hostEl(y)) || atOf(x) - atOf(y); });
		});
		SD = { G: G, bodies: bodies, byKey: byKey, fnOf: fnOf, secBody: secBody, secPeek: function (node) { return secB.get(node.i) || null; }, mainOf: mainOf,
			info: info, amb: amb, total: total,
			viol: viol, splits: splits, notes: notes.all.length,
			sig: bodies.length + ':' + total + ':' + G.nodes.length };
		return SD;
	}

	// ---- 줄 범위 걸음 — 신택스 표로 된 함수 몸의 걸음은 연속한 표 줄들이다. 걸음 설명(window.KR_CM.steps — 코멘트 원천의 행 범위
	// 주소, comments_kr.py)이 덮는 줄은 그 범위가 한 걸음이고, 덮지 않은 줄은 자동 규칙으로 나눈다.
	//   논리 줄 — 괄호가 덜 닫혔거나 이항 연산자로 끝난 줄은 다음 줄과 한 줄로 본다(표가 "for( r = …;" / "r++) {"처럼 나눠 적은
	//     머리). 주석(줄을 넘어 이어지는 /* … */, // …)은 걷고 본다.
	//   줄 종류 — 구문 요소(코드 칸이 td.sdl-var-with-descriptor이거나 서술자 칸에 글자가 있음), 머리(if·for·while·switch·else if·do,
	//     case·default 꼬리표), 닫기(닫는 중괄호만), else(} else { — 갈래를 바꾸는 줄), 여는 중괄호만, do-while 꼬리(} while …),
	//     빈 줄·주석 줄, 그 밖은 문장.
	//   묶기 — 호출이 없는 머리는 모아 두었다가 그 안의 첫 걸음에 붙인다. 구문 요소 하나, 호출이 든 줄 하나, do-while 꼬리가 각각 한
	//     걸음이다. 호출 없는 문장은 바로 앞 걸음이 호출 없는 문장 묶음이고 줄이 이어지면 거기에 붙는다(대입이 이어지는 자리가 한
	//     걸음). 닫기·else·여는 중괄호 줄은 어느 걸음에도 들지 않고 강조도 하지 않는다 — 블록의 끝·갈래 바꿈은 읽을 내용이 없고, 다음
	//     걸음의 첫 줄이 그 블록 밖·다른 갈래임을 보인다. 모아 둔 머리는 그 줄 앞에서 홀로 한 걸음이 된다(빈 블록). 빈 줄·주석 줄은
	//     모아 둔 머리가 있으면 그 머리에 붙고, 없으면 어느 걸음에도 들지 않는다. 그런 줄에 호출이 있으면(주석 속 f( ) 등) 그 줄도 걸음이다.
	//   호출은 걸음마다 하나까지 — 한 논리 줄에 호출이 여럿이면(if ( f( ) || g( ) )) 같은 줄들을 호출마다 한 걸음으로 나눈다(split —
	//     걸음끼리 줄이 겹치는 유일한 경우). 걸음 설명의 범위에 호출이 여럿이어도 같게 나누고 check()가 위반으로 낸다.
	//   보조 — 자동 걸음의 호출이 보조 호출이면 보조 걸음이다("보조" 단추를 끄면 건너뜀). 걸음 설명은 늘 보이고, 그 호출이 보조이면
	//     "보조" 단추를 끈 동안 들어가지 않는다(auxCall).
	var ROW_CODE = 'th.sdl-syntax-name, td.sdl-code, td.sdl-var-with-descriptor';
	var CONT_END = /(?:&&|\|\||[?,=+\-*\/%|&\^<>(])$/;
	var ROW_HEAD = /^(?:\}\s*)?(?:else\s+)?(?:if|for|while|switch)\b|^do\b|^case\b|^default\s*:/;
	var IDENT_HEAD = /[A-Za-z_][A-Za-z0-9_]*/;

	function rowOf(cell) { var tr = cell.closest('tr'); return tr ? tr.rowIndex : -1; }

	// 표 줄 하나 — 주석을 걷은 코드 글자, 주석이 있었는지, 줄 끝에서 /* … */가 열려 있는지, 구문 요소인지
	function rowInfo(tr, inCmt) {
		var c = tr.querySelector(ROW_CODE), d = tr.querySelector('td.sdl-descriptor');
		var raw = c ? c.textContent : '', t = '', i = 0, cmt = inCmt, open = inCmt;
		while (i < raw.length) {
			if (open) {
				var e = raw.indexOf('*/', i);
				if (e < 0) break;
				i = e + 2;
				open = false;
				continue;
			}
			var a = raw.indexOf('/*', i), b = raw.indexOf('//', i);
			if (b >= 0 && (a < 0 || b < a)) { t += raw.slice(i, b); cmt = true; break; }
			if (a < 0) { t += raw.slice(i); break; }
			t += raw.slice(i, a);
			i = a + 2;
			open = cmt = true;
		}
		return { text: t.replace(/\s+/g, ' ').trim(), cmt: cmt, open: open,
			elem: !!c && (c.classList.contains('sdl-var-with-descriptor') || !!(d && d.textContent.trim())) };
	}

	function parenDepth(t) {
		var n = 0;
		for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); if (c === 40) n++; else if (c === 41) n--; }
		return n;
	}

	function lineKind(l) {
		if (l.elem) return 'elem';
		var t = l.text;
		if (!t) return l.cmt ? 'cmt' : 'empty';
		if (/^\}\s*;?$/.test(t)) return 'close';
		if (/^(?:\}\s*)?else\s*\{?$/.test(t)) return 'else';
		if (t === '{') return 'open';
		if (/^\}\s*while\b/.test(t)) return 'tail';
		if (ROW_HEAD.test(t)) return 'head';
		return 'stmt';
	}

	// 줄 [from, to)의 논리 줄 { r0, r1, text, elem, cmt, kind }
	function logicalLines(rows, from, to) {
		var out = [], cur = null, inCmt = false;
		for (var k = from; k < to; k++) {
			var ri = rowInfo(rows[k], inCmt);
			inCmt = ri.open;
			if (cur) {
				cur.r1 = k;
				cur.text = (cur.text + ' ' + ri.text).trim();
				cur.elem = cur.elem || ri.elem;
				cur.cmt = cur.cmt || ri.cmt;
			} else {
				cur = { r0: k, r1: k, text: ri.text, elem: ri.elem, cmt: ri.cmt };
			}
			var t = cur.text;
			if (k + 1 < to && !cur.elem && t && (parenDepth(t) > 0 || (CONT_END.test(t) && !/(?:\+\+|--)$/.test(t)))) continue;
			cur.kind = lineKind(cur);
			out.push(cur);
			cur = null;
		}
		return out;
	}

	// 자동 규칙 — 논리 줄 목록을 걸음 { r0, r1, calls }로 묶는다(calls(r0, r1): 그 줄들의 호출 걸음).
	function autoSteps(lines, calls) {
		var out = [], pend = null, grp = null;
		function take(l, cs) {
			var s = { r0: pend ? pend.r0 : l.r0, r1: l.r1, calls: cs };
			out.push(s);
			pend = null;
			return s;
		}
		function flush() {
			if (pend) out.push({ r0: pend.r0, r1: pend.r1, calls: [] });
			pend = null;
		}
		for (var k = 0; k < lines.length; k++) {
			var l = lines[k], cs = calls(l.r0, l.r1);
			switch (l.kind) {
				case 'head':
					grp = null;
					if (cs.length) take(l, cs);
					else if (pend) pend.r1 = l.r1;
					else pend = { r0: l.r0, r1: l.r1 };
					break;
				case 'stmt':
					if (!cs.length && grp && !pend && grp.r1 + 1 === l.r0) { grp.r1 = l.r1; break; }
					var s = take(l, cs);
					grp = cs.length ? null : s;
					break;
				case 'elem':
				case 'tail':
					take(l, cs);
					grp = null;
					break;
				default:  // 닫기·else·여는 중괄호·빈 줄·주석 줄
					if (cs.length) { take(l, cs); grp = null; break; }
					if (l.kind === 'cmt' || l.kind === 'empty') { if (pend) pend.r1 = l.r1; else grp = null; break; }
					flush();
					grp = null;
			}
		}
		flush();
		return out;
	}

	// 줄 범위의 구문 요소 이름(코드 칸 글자의 첫 식별자 — ref_frame_idx[ i ]이면 ref_frame_idx), 겹치면 한 번
	function elemsOf(rows, r0, r1) {
		var out = [];
		for (var k = r0; k <= r1; k++) {
			var c = rows[k] && rows[k].querySelector(ROW_CODE), d = rows[k] && rows[k].querySelector('td.sdl-descriptor');
			if (!c || !(c.classList.contains('sdl-var-with-descriptor') || (d && d.textContent.trim()))) continue;
			var m = IDENT_HEAD.exec(c.textContent);
			if (m && out.indexOf(m[0]) < 0) out.push(m[0]);
		}
		return out;
	}

	// 걸음 설명 — window.KR_CM.steps의 항목을 꼴(t)마다 본문에서 찾는다. { all, by: 신택스 표 → [행 범위], lines: 코드 블록 → [줄
	// 범위 { pre, a0, a1(글자 자리 — a1은 끝 줄의 줄바꿈 자리) }], blocks: [블록 { t: 대상 }], heads: [몸의 머리] }. 못 찾음·표 밖·
	// 코드 블록 밖·겹침은 viol에 둔다(주소 규칙은 window.KR_ADDR — comments_kr.py와 같음).
	function noteName(d) {
		var rg = d.a + (d.b !== d.a ? '-' + d.b : '');
		if (d.t === 'head') return d.sec + ' ' + (d.f ? d.f + '( )' : '절 제목');
		if (d.t === 'lines') return d.sec + ' pre' + d.n + ' L' + rg;
		if (d.t === 'block') return d.sec + ' ' + (d.k === 'u' ? 'u:' + d.u : d.k + d.n);
		return d.sec + ' syntax' + d.n + ' r' + rg;
	}
	function noteRanges() {
		var CMD = window.KR_CM, list = CMD && Array.isArray(CMD.steps) ? CMD.steps : [], A = window.KR_ADDR, cache = {};
		var all = [], by = new Map(), viol = [], lines = new Map(), blocks = [], heads = [];
		list.forEach(function (d) {
			var name = noteName(d), n, t;
			if (d.t === 'head') {
				all.push(n = { d: d, name: name, used: false, bad: false });
				heads.push(n);
				return;
			}
			if (d.t === 'block') {
				t = A ? A.find({ hid: d.hid, k: d.k, n: d.n, u: d.u }, cache) : null;
				if (!t) { viol.push({ kind: 'notFound', note: name }); return; }
				all.push(n = { d: d, name: name, t: t, used: false, bad: false });
				blocks.push(n);
				return;
			}
			if (d.t === 'lines') {
				t = A ? A.find({ hid: d.hid, k: 'pre', n: d.n }, cache) : null;
				if (!t || !t.el) { viol.push({ kind: 'notFound', note: name }); return; }
				var text = t.el.textContent, starts = [0];
				for (var i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
				var cnt = starts.length - (text.length && text.charCodeAt(text.length - 1) === 10 ? 1 : 0);
				if (!(d.a >= 1 && d.b >= d.a && d.b <= cnt)) { viol.push({ kind: 'outOfPre', note: name, lines: cnt }); return; }
				var nx = text.indexOf('\n', starts[d.b - 1]);
				all.push(n = { d: d, name: name, pre: t.el, a0: starts[d.a - 1], a1: nx < 0 ? text.length : nx, used: false, bad: false });
				if (!lines.has(t.el)) lines.set(t.el, []);
				lines.get(t.el).push(n);
				return;
			}
			t = A ? A.find({ hid: d.hid, k: 'syntax', n: d.n }, cache) : null;
			var tab = t && t.el ? t.el.querySelector('table.sdl-syntax-table') : null;
			if (!tab) { viol.push({ kind: 'notFound', note: name }); return; }
			if (!(d.a >= 1 && d.b >= d.a && d.b <= tab.rows.length)) { viol.push({ kind: 'outOfTable', note: name, rows: tab.rows.length }); return; }
			var n = { d: d, name: name, tab: tab, r0: d.a - 1, r1: d.b - 1, used: false, bad: false };
			all.push(n);
			if (!by.has(tab)) by.set(tab, []);
			by.get(tab).push(n);
		});
		by.forEach(function (l) {
			l.sort(function (x, y) { return x.r0 - y.r0 || x.r1 - y.r1; });
			for (var k = 1, last = l[0]; k < l.length; k++) {
				if (l[k].r0 <= last.r1) { l[k].bad = true; viol.push({ kind: 'overlap', note: l[k].name, with: last.name }); }
				else last = l[k];
			}
		});
		lines.forEach(function (l) {
			l.sort(function (x, y) { return x.a0 - y.a0 || x.a1 - y.a1; });
			for (var k = 1, last = l[0]; k < l.length; k++) {
				if (l[k].a0 < last.a1) { l[k].bad = true; viol.push({ kind: 'overlap', note: l[k].name, with: last.name }); }
				else last = l[k];
			}
		});
		return { all: all, by: by, viol: viol, lines: lines, blocks: blocks, heads: heads };
	}

	// 함수 몸 b(신택스 표)의 걸음을 줄 범위 걸음으로 — b.steps(코드 호출 걸음, 칸 차례로 정렬됨)를 줄마다 나눠 걸음에 싣는다.
	function rowSteps(b, notes, viol, splits) {
		var rows = b.grp.rows, rf = b.rf, rt = b.rt, cs = b.steps, cr = cs.map(function (c) { return rowOf(c.cd.el); });
		function callsIn(r0, r1) { return cs.filter(function (c, k) { return cr[k] >= r0 && cr[k] <= r1; }); }
		var segs = [], at = rf;
		(notes.by.get(b.grp) || []).forEach(function (n) {
			if (n.bad || n.r1 < rf || n.r0 >= rt) return;
			if (n.r0 < rf || n.r1 >= rt) { n.bad = true; viol.push({ kind: 'outsideBody', note: n.name, body: b.key }); return; }
			n.used = true;
			if (n.r0 > at) segs.push({ r0: at, r1: n.r0 - 1 });
			segs.push({ r0: n.r0, r1: n.r1, note: n });
			at = n.r1 + 1;
		});
		if (at < rt) segs.push({ r0: at, r1: rt - 1 });
		var lines = segs.some(function (g) { return !g.note; }) ? logicalLines(rows, rf, rt) : [], raw = [];
		segs.forEach(function (g) {
			if (g.note) { raw.push({ r0: g.r0, r1: g.r1, calls: callsIn(g.r0, g.r1), note: g.note }); return; }
			var sub = [];
			lines.forEach(function (l) {
				if (l.r1 < g.r0 || l.r0 > g.r1) return;
				sub.push(l.r0 >= g.r0 && l.r1 <= g.r1 ? l : { r0: Math.max(l.r0, g.r0), r1: Math.min(l.r1, g.r1), text: l.text, elem: l.elem, cmt: l.cmt, kind: l.kind });
			});
			raw.push.apply(raw, autoSteps(sub, callsIn));
		});
		var out = [];
		raw.forEach(function (s) {
			var n = Math.max(1, s.calls.length);
			if (n > 1) {
				if (s.note) viol.push({ kind: 'multiCall', note: s.note.name, calls: s.calls.map(function (c) { return c.f; }) });
				else splits.push({ body: b.key, r0: s.r0 + 1, r1: s.r1 + 1, calls: s.calls.map(function (c) { return c.f; }) });
			}
			var elems = elemsOf(rows, s.r0, s.r1);
			for (var k = 0; k < n; k++) {
				var c = s.calls[k] || null;
				out.push({ type: 'rows', tab: b.grp, r0: s.r0, r1: s.r1, host: b, auto: !s.note, note: s.note ? s.note.d : null,
					split: n > 1 ? { k: k + 1, n: n } : null, elems: elems,
					f: c ? c.f : null, at: c ? c.at : null, cd: c ? c.cd : null, off: c ? c.off : null,
					into: c ? c.into : null, cand: c ? c.cand : null, auxCall: !!(c && c.aux), aux: !!(c && c.aux && !s.note) });
			}
		});
		// 덮지 못한 호출(있으면 규칙의 빈틈) — check()가 낸다
		var got = 0;
		out.forEach(function (s) { if (s.f) got++; });
		if (got !== cs.length) viol.push({ kind: 'lostCall', body: b.key, calls: cs.length, inSteps: got });
		b.steps = out;
	}

	function bodyName(b) {
		var no = b.sec.no ? b.sec.no + ' ' : '';
		return no + (b.kind === 'fn' ? b.f : b.sec.title);
	}

	function bodyByKey(key) {
		var b = SD.byKey.get(key);
		if (!b && typeof key === 'string' && key.lastIndexOf('s:', 0) === 0) {
			var n = G.byLevel.get(key.slice(2));
			if (n) b = SD.secBody(n);
		}
		return b || null;
	}

	// 절에서 시작할 몸 — 그 절에 함수 몸이 없으면 절 몸. 있으면 주 함수(SD.mainOf — 보조 함수가 아닌 것 가운데 문서 순서로 첫째)의
	// 몸이되, 절 몸에 걸음 설명이 달려 있으면(정의 걸음이 있음 — stepData 머리 주석) 절 몸이다. 절 머리 글·문단·함수 밖 코드 줄에 단
	// 걸음 설명은 절 몸의 걸음이라, 주 함수 몸에서 시작하면 그 절에 과정 호출로 들어올 때만 보이기 때문이다. 절 몸은 문서 차례대로
	// 걷고 주 함수 정의 자리의 정의 걸음에서 주 함수 몸으로 들어간다. 주 함수 몸에 걸음·머리 설명이 없고 절 몸에 걸음이 있어도
	// 절 몸이다(빈 몸에서 시작하면 0/0에서 바로 끝나므로).
	// peek이면 절 몸을 새로 만들지 않는다(없으면 null — 걸음이 있는 절 몸은 stepData가 이미 만들어 둠). 제목 옆 단추를 가릴 때 몸 수가
	// 늘지 않게.
	function startBody(node, peek) {
		var pick = SD.mainOf(node);
		if (!pick) return peek ? SD.secPeek(node) : SD.secBody(node);
		var sb = SD.secPeek(node);
		if (sb && sb.steps.some(function (st) { return st.type === 'def'; })) return sb;
		if (!pick.steps.length && !pick.headNote && sb && (sb.steps.length || sb.headNote)) return sb;
		return pick;
	}

	// 본문 없는 절의 첫 하위 절 — 절 제목 바로 다음 요소(장 내용을 감싼 div.section-content는 풀어서 봄)가 문서 차례로 다음 절의
	// 제목이고 그 절이 하위 절(번호가 이 절 번호 + '.'로 시작)이면 그 절, 아니면 null. 그런 절(AV1 7.14 → 7.14.1)은 제목만 있고
	// 내용이 모두 하위 절에 있으므로, 따라가기가 그 절 몸에 들어와 머리를 보인 뒤에는 첫 하위 절로 이어 걷는다(subBody).
	function subNode(node) {
		if (node.sub !== undefined) return node.sub;
		var nx = G.nodes[node.i + 1] || null, e = node.el.nextElementSibling;
		while (e && e.classList.contains('section-content')) e = e.firstElementChild;
		node.sub = nx && e === nx.el && nx.level.lastIndexOf(node.level + '.', 0) === 0 ? nx : null;
		return node.sub;
	}
	// 몸 b가 머리 다음에 이어 걸을 몸 — 걸음이 없는 절 몸이고 그 절이 본문 없는 절이면 첫 하위 절에서 시작할 몸(startBody — 그 하위
	// 절의 제목 옆 단추가 시작할 몸과 같음), 아니면 null. peek이면 몸을 새로 만들지 않는다(startBody의 peek).
	function subBody(b, peek) {
		var n = b && b.kind === 'sec' && !b.steps.length ? subNode(b.sec) : null;
		return n ? startBody(n, peek) : null;
	}
	// 절에서 시작하면 걸을 것이 있는가 — 시작 몸에 걸음이나 머리 글이 있거나, 본문 없는 절이면 첫 하위 절에 걸을 것이 있음(거듭).
	// 제목 옆 단추·출발점 목록의 단추·check()의 startEmpty가 같은 판정을 쓴다.
	function walkable(node) {
		for (; node; node = subNode(node)) {
			var b = startBody(node, true);
			if (b && (b.steps.length || b.headNote)) return true;
			if (b && b.kind !== 'sec') return false;
		}
		return false;
	}

	function topF() { return stp.stack[stp.stack.length - 1]; }
	function curStep() { var F = topF(); return F.i >= 0 ? F.b.steps[F.i] : null; }
	function shownStep(st) { return !!STEP_KINDS[st.type] && (showAux || !st.aux); }
	// 들어갈 수 있는 걸음 — 들어갈 곳이 있고, 걸음 설명의 보조 호출이면 "보조" 단추가 켜져 있음
	function canEnter(st) { return !!(st.into || st.cand) && (showAux || !st.auxCall); }
	function nextIdx(b, i) {
		for (var j = i + 1; j < b.steps.length; j++) if (shownStep(b.steps[j])) return j;
		return -1;
	}
	function inStack(b) {
		for (var k = 0; k < stp.stack.length; k++) if (stp.stack[k].b === b) return true;
		return false;
	}
	function snapStack() { return stp.stack.map(function (F) { return [F.b.key, F.i]; }); }
	function restoreStack(s) {
		if (!Array.isArray(s) || !s.length) return null;
		var out = [];
		for (var k = 0; k < s.length; k++) {
			var b = Array.isArray(s[k]) ? bodyByKey(s[k][0]) : null, i = Array.isArray(s[k]) ? s[k][1] : NaN;
			if (!b || typeof i !== 'number' || i < -1 || i >= b.steps.length || i !== Math.floor(i)) return null;
			out.push({ b: b, i: i });
		}
		return out;
	}

	// 조작 하나 — 바꾸기 전 상태를 되돌리기 기록에 둔다(fn이 'ask'를 돌려주면 대상 고르기만 연 것이라 기록하지 않음).
	function op(fn) {
		if (!stp || !stepOn || ask) return false;
		var h = pend = { s: snapStack(), d: stp.done, a: [] };
		var r = fn();
		pend = null;
		if (r === 'ask') { renderBand(); placeLaterBand(); return true; }
		if (!r) return false;
		stp.hist.push(h);
		if (stp.hist.length > HIST_MAX) stp.hist.splice(0, stp.hist.length - HIST_MAX);
		moved(true);
		return true;
	}
	function enter(b) {
		stp.stack.push({ b: b, i: -1 });
		stp.done = false;
		stp.choose = null;
		if (!stp.seen.has(b.key)) {
			stp.seen.add(b.key);
			if (pend) pend.a.push(b.key);
		}
	}
	// 같은 몸의 다음 걸음 — 몸의 끝이면 나와서 부른 몸의 다음 걸음(거듭), 맨 바닥 몸의 끝이면 끝(done).
	// 본문 없는 절의 몸(subBody)은 머리에 서 있을 때 첫 하위 절의 몸으로 들어간다 — 그 절의 내용이 하위 절에 있으므로 들어간 곳·본 곳을
	// 가리지 않는다(재귀만 막음). 하위 절을 다 걸으면 나와서 걸음이 없는 그 절 몸도 바로 지나 부른 몸으로 돌아간다(맨 바닥이면 끝).
	function advance() {
		stp.choose = null;
		var F0 = topF(), sb = F0.i < 0 && !stp.done ? subBody(F0.b) : null;
		if (sb && !inStack(sb)) { enter(sb); return true; }
		for (;;) {
			var F = topF(), j = nextIdx(F.b, F.i);
			if (j >= 0) { F.i = j; stp.done = false; return true; }
			if (stp.stack.length === 1) {
				if (stp.done) return false;
				stp.done = true;
				return true;
			}
			stp.stack.pop();
		}
	}
	function unseen(b) { return !stp.seen.has(b.key) && !inStack(b); }
	// "다음"이 지금 걸음에서 들어가는가(들어갈 곳을 묻는 것 포함) — 아니면 "다음"과 "건너가기"가 같은 일을 한다.
	function nextEnters(s) {
		return !!(s && shownStep(s) && canEnter(s) && (s.into ? unseen(s.into) : s.cand.some(unseen)));
	}
	function doNext() {
		return op(function () {
			if (stp.done) return false;
			if (stp.choose) return advance();  // 고르는 중에 다시 누르면 들어가지 않고 다음 걸음
			var s = curStep();
			if (nextEnters(s)) {
				if (s.into) { enter(s.into); return true; }
				stp.choose = s;
				return 'ask';
			}
			return advance();
		});
	}
	function doOver() { return op(function () { return stp.done && !stp.choose ? false : advance(); }); }
	function doInto() {
		return op(function () {
			var s = curStep();
			if (!s || !canEnter(s)) return false;
			if (s.into) { enter(s.into); return true; }
			if (s.cand) { stp.choose = s; return 'ask'; }
			return false;
		});
	}
	function doPick(k) {
		return op(function () {
			var s = stp.choose;
			if (!s || !s.cand || !s.cand[k]) return false;
			enter(s.cand[k]);
			return true;
		});
	}
	// 나오기 — 부른 자리로. 나온 곳이 본문 없는 절의 몸(머리에서 하위 절로 이어 들어간 것)이면 그 몸도 걸을 것이 없으므로 거듭 나오고,
	// 맨 바닥까지 그런 몸이면 끝(done)이다 — 머리에 남기면 "다음"이 같은 하위 절로 다시 들어간다.
	function doOut() {
		return op(function () {
			if (stp.stack.length < 2) return false;
			stp.stack.pop();
			while (stp.stack.length > 1 && topF().i < 0 && subBody(topF().b)) stp.stack.pop();
			stp.done = topF().i < 0 && !!subBody(topF().b);
			stp.choose = null;
			return true;
		});
	}
	function doCrumb(k) {
		return op(function () {
			if (!(k >= 0 && k < stp.stack.length - 1)) return false;
			stp.stack.length = k + 1;
			stp.done = false;
			stp.choose = null;
			return true;
		});
	}
	function doBack() {
		if (!stp || !stepOn || ask || !stp.hist.length) return false;
		var h = stp.hist.pop(), s = restoreStack(h.s);
		if (!s) return false;
		stp.stack = s;
		stp.done = !!h.d;
		stp.choose = null;
		for (var k = 0; k < h.a.length; k++) stp.seen.delete(h.a[k]);
		moved(true);
		return true;
	}

	// ---- 기억 — localStorage STEP_KEY에 문서(주소의 파일 이름)마다 { sig, s: 스택, d, seen, h: 되돌리기 기록 }. sig(몸 수·걸음 수·절
	// 수)나 몸 열쇠·걸음 색인이 지금 문서와 맞지 않으면(문서가 바뀜) 버리고 처음부터 한다.
	function pageKey() { return (location.pathname.split('/').pop() || '').replace(/\.x?html?$/i, '') || 'page'; }
	function readSaved() {
		try {
			var o = JSON.parse(localStorage.getItem(STEP_KEY) || '{}');
			return o && typeof o === 'object' ? o : {};
		} catch (e) { return {}; }
	}
	function saveStep() {
		if (!stp || !SD) return;
		var o = readSaved();
		o[pageKey()] = { sig: SD.sig, s: snapStack(), d: stp.done, seen: Array.from(stp.seen), h: stp.hist.slice(-HIST_SAVE) };
		try { localStorage.setItem(STEP_KEY, JSON.stringify(o)); } catch (e) { /* 저장 불가 — 무시 */ }
	}
	function loadStep() {
		var v = readSaved()[pageKey()];
		if (!v || typeof v !== 'object' || v.sig !== SD.sig) return null;
		var s = restoreStack(v.s);
		if (!s) return null;
		var hist = (Array.isArray(v.h) ? v.h : []).filter(function (h) { return h && restoreStack(h.s); });
		hist.forEach(function (h) { h.d = !!h.d; h.a = Array.isArray(h.a) ? h.a.filter(function (k) { return typeof k === 'string'; }) : []; });
		var seen = new Set((Array.isArray(v.seen) ? v.seen : []).filter(function (k) { return typeof k === 'string'; }));
		s.forEach(function (F) { seen.add(F.b.key); });
		return { stack: s, seen: seen, hist: hist, done: !!v.d, choose: null };
	}

	// ---- 강조 — 지금 걸음(코드 호출은 함수 이름 글자 바탕, 링크·제목은 테두리, 줄 범위는 그 줄들의 옅은 바탕과 위아래 선 + 호출이
	// 있으면 함수 이름 글자 바탕)과 지금 몸의 범위(코드 블록 안 함수는 옅은 바탕, 구문 표·절 제목은 왼쪽 막대)를 걸음을 옮길 때까지
	// 칠해 둔다. 자리는 걸음의 at을 resolve로 되짚으므로 한/영 전환 뒤 다시 칠하면 맞는다.
	function clearPaint() {
		if (hlStep) hlStep.clear();
		if (hlBody) hlBody.clear();
		if (hlMark) hlMark.clear();
		for (var i = 0; i < stepEls.length; i++) stepEls[i][0].classList.remove(stepEls[i][1]);
		stepEls = [];
		for (i = 0; i < spanShown.length; i++) if (spanShown[i].box) spanShown[i].box.remove();
		spanShown = [];
		if (spanLayer && spanLayer.isConnected) spanLayer.remove();
	}
	// 줄 범위·블록·덧표시 상자 — 층(#kr-st-hl, 문서 좌표) 안에 둔다(본문 DOM은 그대로).
	function spanBox(x, cls, span) {
		if (!spanLayer) {
			spanLayer = el('div');
			spanLayer.id = 'kr-st-hl';
		}
		if (!spanLayer.isConnected) window.KR_UI().appendChild(spanLayer);
		var b = el('div', cls);
		spanLayer.appendChild(b);
		spanShown.push({ box: b, x: x, span: !!span });
	}
	function placeSpans() {
		var M = window.KR_MARK;
		if (!M || !spanLayer || !spanLayer.isConnected || !spanShown.length) return;
		var lr = spanLayer.getBoundingClientRect();
		for (var i = 0; i < spanShown.length; i++) {
			var s = spanShown[i];
			if (!s.box) continue;
			var r = M.clipX(M.host(s.x), M.rect(s.x)), st = s.box.style;
			if (r.right <= r.left || r.bottom <= r.top) { st.display = 'none'; continue; }
			st.display = '';
			st.left = (r.left - lr.left - STRIPE) + 'px';
			st.top = (r.top - lr.top) + 'px';
			st.width = (r.right - r.left + STRIPE) + 'px';
			st.height = (r.bottom - r.top) + 'px';
		}
	}
	// 지금 걸음(없으면 몸의 머리 설명)의 덧표시를 칠한다 — 글자는 바탕색(하이라이트 kr-st-mark), 행·줄·요소는 상자(.kr-st-mk).
	// 한/영 전환으로 글자가 맞지 않는 표시는 건너뛴다.
	function paintMarks(note) {
		var M = window.KR_MARK, list = note && note.marks;
		if (!M || !list || !list.length) return;
		var cache = {};
		for (var i = 0; i < list.length; i++) {
			var x = M.resolve(list[i], cache);
			if (!x) continue;
			if (x.kind === 'text') {
				if (HL) { hlMark.add(x.range); spanShown.push({ box: null, x: x, span: false }); }
			} else spanBox(x, 'kr-st-mk', false);
		}
	}
	function firstMarkRect() {
		for (var i = 0; i < spanShown.length; i++) {
			if (spanShown[i].span) continue;
			var r = window.KR_MARK.rect(spanShown[i].x);
			return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.right - r.left, height: r.bottom - r.top };
		}
		return null;
	}
	// 지금 자리의 걸음 설명 — 걸음이면 그 걸음의 것, 몸의 머리면 머리 설명. 덧표시(paintMarks)는 이것만 칠한다.
	function noteNow() {
		if (!stp || ask) return null;
		var F = topF(), s = curStep();
		return s ? s.note || null : F.b.headNote || null;
	}
	// 설명 상자에 보일 글 — noteNow에 더해, 정의 걸음은 제 걸음 설명이 없으므로 들어갈 주 함수 몸의 머리 설명을 보인다
	// (stepData 머리 주석의 정의 걸음). 그 머리 설명의 덧표시는 칠하지 않는다 — 아직 몸에 들어가지 않았고, 덧표시는 몸의
	// 머리에 섰을 때 칠한다.
	function noteShown() {
		var n = noteNow();
		if (n || !stp || ask) return n;
		var s = curStep();
		return (s && s.type === 'def' && s.into && s.into.headNote) || null;
	}
	function markEl(e, cls) {
		if (!e || e.nodeType !== 1) return;
		e.classList.add(cls);
		stepEls.push([e, cls]);
	}
	function stepAt() { var F = topF(); return F.i >= 0 ? F.b.steps[F.i].at : F.b.head; }
	function siteNow() {
		if (!stp) return null;
		var s = curStep();
		if (s && s.type === 'rows') return rowsSite(s);
		if (s && (s.type === 'lines' || s.type === 'block')) return spanSite(s);
		return resolve(stepAt());
	}
	// 범위 걸음의 자리 — { el: 코드 블록·블록 요소(맨 텍스트 단위는 부모), span: 칠할 범위(window.KR_MARK의 풀린 표시 꼴),
	// range: 실은 코드 호출의 함수 이름 글자, link: 실은 과정 호출의 링크 }
	function spanSite(s) {
		var x;
		if (s.type === 'lines') {
			var M = window.KR_MARK, lr = M ? M.lineRange({ el: s.cd.el }, s.la, s.lb) : null;
			x = { kind: 'lines', t: { el: s.cd.el }, range: lr || null, rows: null };
		} else {
			var t = window.KR_ADDR.find({ hid: s.note.hid, k: s.note.k, n: s.note.n, u: s.note.u }, {});
			if (!t) return null;
			x = { kind: 'el', t: t, range: null, rows: null };
		}
		var out = { el: x.t.el || x.t.open.parentNode, span: x, range: null, link: null };
		if (s.at) {
			var c = resolve(s.at);
			if (c && c.range) out.range = c.range;
			else if (c && c.el) out.link = c.el;
		}
		return out;
	}
	// 줄 범위 걸음의 자리 — { el: 첫 줄 tr, rows: [tr…], range: 호출이 있으면 그 함수 이름 글자 }
	function rowsSite(s) {
		var rows = s.tab.rows, out = { el: rows[s.r0], rows: [], range: null };
		if (!out.el) return null;
		for (var k = s.r0; k <= s.r1 && k < rows.length; k++) out.rows.push(rows[k]);
		if (s.at) { var x = resolve(s.at); if (x && x.range) out.range = x.range; }
		return out;
	}
	// 자리의 화면 사각형 — 줄 범위는 첫 줄 위부터 끝 줄 아래까지
	function siteRect(r) {
		if (r.span && window.KR_MARK) {
			var M = window.KR_MARK, q = M.clipX(M.host(r.span), M.rect(r.span));
			return { top: q.top, bottom: q.bottom, left: q.left, right: q.right, width: Math.max(0, q.right - q.left), height: q.bottom - q.top };
		}
		if (!r.rows) return r.range ? r.range.getBoundingClientRect() : r.el.getBoundingClientRect();
		var a = r.rows[0].getBoundingClientRect(), z = r.rows[r.rows.length - 1].getBoundingClientRect();
		return { top: a.top, bottom: z.bottom, left: Math.min(a.left, z.left), right: Math.max(a.right, z.right),
			width: Math.max(a.right, z.right) - Math.min(a.left, z.left), height: z.bottom - a.top };
	}

	// 보이는 자리(뷰포트 좌표) — 위는 버튼 줄·찾기 막대 아래, 아래는 띠·좁은 화면의 호출 관계 띠 위
	function viewArea() {
		var vv = window.visualViewport, s = window.KR_VIEW ? window.KR_VIEW.scale() : 1, mob = s !== 1 && vv;
		var t = mob ? vv.offsetTop : 0, b = t + (mob ? vv.height : window.innerHeight), r, i;
		var tops = [doc.getElementById('kr-bar'), doc.getElementById('kr-find')];
		for (i = 0; i < tops.length; i++) if (tops[i] && tops[i].isConnected && (r = tops[i].getBoundingClientRect()).height) t = Math.max(t, r.bottom);
		var lows = [band, sheetPanel()];
		for (i = 0; i < lows.length; i++) if (lows[i] && lows[i].isConnected && (r = lows[i].getBoundingClientRect()).height) b = Math.min(b, r.top);
		var g = BAND_GAP / s;
		return { top: t + g, bottom: Math.max(t + g + 40, b - g) };
	}

	var scrollBody = null;  // 바로 앞 걸음을 보여 준 몸

	// ---- 걸음 굴림 — 같은 몸 안의 걸음 이동은 창을 requestAnimationFrame으로 직접 굴린다(프레임마다 behavior: 'instant'로 위치를
	// 적음). 브라우저의 behavior: 'smooth'는 OS의 애니메이션 효과가 꺼져 있으면 크롬이 굴리지 않고 한 번에 옮기기 때문이다. 굴림은
	// ease-out(3차)이고 시간은 거리에 따라 GLIDE_MIN~GLIDE_MAX다. prefers-reduced-motion은 보지 않는다 — 꾸밈이 아니라 걸음 사이에서
	// 눈이 자리를 잃지 않게 하는 이동이고, 짧게 한 방향으로만 감속한다.
	//   굴리는 중에 다음 걸음이 오면 지금 위치에서 새 목표로 다시 굴린다(보이는지는 굴리던 목표 위치에서 재므로 연달아 누른 걸음도
	//   한 걸음씩 간 것과 같은 자리에 선다). 사람이 창을 굴리면(glideHand) 그 자리에서 멈춰 사람에게 넘긴다. 다른 코드나 브라우저가
	//   창을 옮겨(찾기·스크롤 막대 끌기·스크롤 고정) 위치가 직전에 적은 값과 달라져도 멈춘다 — 옛 목표로 끌고 가면 그쪽이 맞춘 자리를
	//   깨므로. 한/영 전환은 굴림을 끊고, 전환의 자리 지키기가 끝난 뒤 걸음 자리가 보이는 자리 밖이면 바로 옮겨 놓는다(onLang).
	//   같은 몸이라도 거리가 창 높이의 GLIDE_FAR배를 넘으면 굴리지 않고 바로 옮긴다 — 긴 거리를 짧은 시간에 굴리면 본문이 훑고 지나가
	//   눈이 따라가지 못하므로. 목표는 문서 끝에서 갈 수 있는 값으로 자르고, 굴림은 시간이 다 되면 끝난다.
	var GLIDE_MIN = 200, GLIDE_MAX = 400, GLIDE_PX = 0.2;  // 최소·최대 시간(ms), 거리 1px마다 더하는 시간(ms)
	var GLIDE_FAR = 3;  // 이보다 먼 거리(창 높이의 배수)는 같은 몸이어도 바로 옮김
	var glide = null;  // 굴리는 중 — { from, to, t0, dur, at: 직전에 적고 읽은 위치, raf }
	function maxY() {
		var se = doc.scrollingElement || de, vv = window.visualViewport;
		return Math.max(0, se.scrollHeight - (vv ? Math.min(vv.height, window.innerHeight) : window.innerHeight));
	}
	function glideStop() {
		if (!glide) return;
		cancelAnimationFrame(glide.raf);
		glide = null;
	}
	// 굴림이 살아 있는지 — 다른 것이 창을 옮겼으면 여기서 멈춘다
	function glideLive() {
		if (glide && Math.abs(window.pageYOffset - glide.at) > 1) glideStop();
		return !!glide;
	}
	function jumpY(y) {
		glideStop();
		window.scrollTo({ left: window.pageXOffset, top: y, behavior: 'instant' });
	}
	function glideTo(y) {
		glideStop();
		var from = window.pageYOffset, to = Math.max(0, Math.min(Math.round(y), maxY())), dist = Math.abs(to - from);
		if (dist < 1) return;
		glide = { from: from, to: to, t0: performance.now(), dur: Math.min(GLIDE_MAX, GLIDE_MIN + dist * GLIDE_PX), at: from, raf: 0 };
		glide.raf = requestAnimationFrame(glideFrame);
	}
	function glideFrame(now) {
		var g = glide;
		if (!g || !glideLive()) return;
		var k = Math.max(0, Math.min(1, (now - g.t0) / g.dur)), e = 1 - Math.pow(1 - k, 3);
		window.scrollTo({ left: window.pageXOffset, top: k >= 1 ? g.to : g.from + (g.to - g.from) * e, behavior: 'instant' });
		g.at = window.pageYOffset;
		if (k >= 1) glide = null;
		else g.raf = requestAnimationFrame(glideFrame);
	}
	// 사람의 스크롤 입력 — 창을 굴리는 입력이면 굴림을 멈춘다. 창을 굴리지 않는 입력은 멈추지 않는다: 단추·입력 칸 위의 Space(단추를
	// 누름 — 띠의 "다음" 단추면 이어 오는 걸음이 굴림을 이어 받음), 안쪽 스크롤 상자(띠의 설명 상자·패널·팝업)가 받는 휠·스크롤 키,
	// 스크롤 막대 밖의 마우스 누름, 띠·단추 위나 안쪽 스크롤 상자 안에서 시작한 터치. 그런 터치가 끌어 창을 굴리면 위치가 직전에 적은
	// 값과 달라져 굴림이 멈춘다(glideLive).
	var PRESS_EL = 'button, summary, select, input, textarea, [contenteditable], [role="button"], [role="tab"], [role="checkbox"], [role="menuitem"]';
	var TAP_EL = PRESS_EL + ', a[href], label';
	// t에서 위로 안쪽 스크롤 상자가 dir 쪽(1 아래 · -1 위 · 0 어느 쪽이든)으로 굴림을 받는지 — 더 굴릴 수 있거나, 끝에 닿았어도
	// overscroll-behavior로 창에 넘기지 않으면 받는다
	function innerTakes(t, dir) {
		for (var p = t && t.nodeType === 1 ? t : t && t.parentElement; p && p !== body && p !== de; p = p.parentElement) {
			if (p.scrollHeight <= p.clientHeight + 1) continue;
			var cs = getComputedStyle(p);
			if (!/auto|scroll/.test(cs.overflowY)) continue;
			if (!dir || (dir > 0 ? p.scrollTop + p.clientHeight < p.scrollHeight - 1 : p.scrollTop > 0)) return true;
			if (cs.overscrollBehaviorY && cs.overscrollBehaviorY !== 'auto') return true;
		}
		return false;
	}
	var KEY_DIR = { ArrowDown: 1, PageDown: 1, End: 1, ' ': 1, Spacebar: 1, ArrowUp: -1, PageUp: -1, Home: -1 };
	function glideHand(e) {
		if (!glide) return;
		var t = e.target, el = t && t.nodeType === 1 ? t : null;
		if (e.type === 'keydown') {
			// 따라가기의 걸음 키(화살표 등)는 창을 굴리지 않는다 — 다음 걸음이 굴림을 이어 받는다
			if (!NAV_KEY.test(e.key) || stepKeyAct(e) || (el && el.closest('input, textarea, select, [contenteditable]'))) return;
			var space = e.key === ' ' || e.key === 'Spacebar';
			if (space && el && el.closest(PRESS_EL)) return;
			if (innerTakes(el, space && e.shiftKey ? -1 : KEY_DIR[e.key] || 0)) return;
		} else if (e.type === 'wheel') {
			if (!e.deltaY || innerTakes(el, e.deltaY > 0 ? 1 : -1)) return;
		} else if (e.type === 'pointerdown') {
			if (e.pointerType === 'touch' || (t !== de && t !== doc && e.button !== 1)) return;  // 스크롤 막대(문서 뿌리)·가운데 단추 자동 스크롤만
		} else if (e.type === 'touchstart') {
			if (el && ((band && band.contains(el)) || el.closest(TAP_EL) || innerTakes(el, 0))) return;
		}
		glideStop();
	}
	function shiftY(q, d) {
		return { top: q.top - d, bottom: q.bottom - d, left: q.left, right: q.right, width: q.width, height: q.height };
	}

	function paintStep(scroll) {
		clearPaint();
		if (!stp || !stepOn || ask) return;
		var b = topF().b, r = siteNow();
		if (!r || !r.el || !r.el.isConnected) return;
		reveal(r.el);
		if (HL && !hlStep) {
			hlBody = new Highlight();
			CSS.highlights.set('kr-step-body', hlBody);
			hlStep = new Highlight();
			hlStep.priority = 1;
			CSS.highlights.set('kr-step-site', hlStep);
			hlMark = new Highlight();
			hlMark.priority = 2;
			CSS.highlights.set('kr-st-mark', hlMark);
		}
		if (r.span) {
			// 코드 블록의 줄 범위·블록 — 층의 상자(옅은 바탕 + 왼쪽 띠, .kr-st-span), 실은 호출이 코드 호출이면 그 함수 이름은 걸음 바탕,
			// 과정 호출이면 그 링크에 테두리
			spanBox(r.span, 'kr-st-span', true);
			if (r.range && HL) hlStep.add(r.range);
			if (r.link) markEl(r.link, 'kr-step-site');
		} else if (r.rows) {
			// 줄 범위 — 줄마다 옅은 바탕, 첫 줄·끝 줄에 테두리 선(.kr-step-row-a·-z), 호출이 있으면 그 함수 이름은 걸음 바탕
			for (var k = 0; k < r.rows.length; k++) {
				markEl(r.rows[k], 'kr-step-row');
				if (!k) markEl(r.rows[k], 'kr-step-row-a');
				if (k === r.rows.length - 1) markEl(r.rows[k], 'kr-step-row-z');
			}
			if (r.range && HL) hlStep.add(r.range);
		} else if (r.range && HL) hlStep.add(r.range);
		else markEl(r.el, 'kr-step-site');
		if (b.kind === 'fn' && b.cd) {
			var br = HL ? textRange(b.cd.el, b.from, b.to - b.from) : null;
			if (br) hlBody.add(br);
		} else markEl(b.kind === 'fn' ? b.grp : b.sec.el, 'kr-step-body');
		paintMarks(noteNow());
		placeSpans();
		if (!scroll) return;
		if (hold) setHold(false);  // ×N으로 호출 자리를 보던 중이면 패널이 다시 절을 따라가게
		scrollInside(r);
		if (spanShown.length) placeSpans();  // 가로 스크롤로 자를 폭이 바뀌었을 수 있음
		// 굴리는 중이면 자리가 보이는지는 굴림의 목표 위치에서 잰다(off — 목표까지 남은 거리)
		var off = glideLive() ? glide.to - window.pageYOffset : 0;
		var q = shiftY(siteRect(r), off), near = scroll !== 'jump' && b === scrollBody;
		if (q.width || q.height) {
			var v = viewArea(), H = v.bottom - v.top, y = null;
			if (r.rows || r.span) {
				// 줄 범위·블록은 다 보이게 — 들어가면 보이는 자리의 STEP_AT 높이(아래가 넘치면 그만큼 올림), 넘치면 첫 줄을 위 끝에
				// 두되 호출 이름(없으면 첫 덧표시)이 아래로 밀려나면 그것을 STEP_AT 높이에 둔다.
				if (q.top < v.top || q.bottom > v.bottom) {
					if (q.height <= H) y = v.top + Math.max(0, Math.min(H * STEP_AT, H - q.height));
					else {
						y = v.top;
						var cq = r.range ? r.range.getBoundingClientRect() : r.link ? r.link.getBoundingClientRect() : firstMarkRect();
						if (cq) cq = shiftY(cq, off);
						if (cq && cq.height && cq.bottom - q.top > H) { q = cq; y = v.top + H * STEP_AT; }
					}
				}
			} else if (q.top < v.top || Math.min(q.bottom, q.top + 48) > v.bottom) y = v.top + H * STEP_AT;
			// 같은 몸 안의 이동은 눈이 따라가도록 굴리고(glideTo), 다른 몸으로 건너갈 때·창 높이의 GLIDE_FAR배보다 멀 때·scroll이
			// 'jump'일 때는 사이의 본문이 훑고 지나가지 않게 바로 옮긴다. 바로 옮길 때 굴리던 것이 있으면 끊는다 — 새 자리가 굴리던 목표
			// 위치에서 보이면(y 없음) 그 목표 위치로 바로 옮긴다.
			var at = window.pageYOffset + off, to = y != null ? at + q.top - y : at;
			if (near && y != null && Math.abs(to - window.pageYOffset) > window.innerHeight * GLIDE_FAR) near = false;
			if (!near) { if (y != null || glide) jumpY(to); }
			else if (y != null) glideTo(to);
		} else if (!near && glide) jumpY(glide.to);
		scrollBody = b;
		var sec = secOf(r.el);
		if (sec && history.replaceState && location.hash !== '#' + sec.id) {
			try { history.replaceState(history.state, '', '#' + sec.id); } catch (e) { /* 주소 갱신 불가 — 무시 */ }
		}
	}

	function moved(scroll) {
		saveStep();
		renderBand();
		placeBand();  // 띠 높이가 바뀌었을 수 있으므로 보이는 자리를 재기 전에 놓는다
		paintStep(scroll);
	}

	// ---- 띠

	function sheetPanel() { return panel && panel.isConnected && panel.classList.contains('kr-ch-sheet') ? panel : null; }

	// 단추 아이콘 — 디버거의 걸음 아이콘 꼴(점 = 지금 걸음). 16×16, 선·채움 색은 글자색을 따른다. 이름은 title·aria-label이 말한다.
	var STEP_ICON = {
		back: '<path class="kr-st-fill" d="M11.5 3v10L4 8z"/>',
		next: '<path class="kr-st-fill" d="M4.5 3v10L12 8z"/>',
		over: '<path d="M2.5 9.5a5.6 5.6 0 0 1 10.6-2"/><path d="M13.6 3.6v4.2H9.4"/><circle class="kr-st-fill" cx="8" cy="12.6" r="1.4"/>',
		into: '<path d="M8 1.5v7.3M4.9 5.9 8 9l3.1-3.1"/><circle class="kr-st-fill" cx="8" cy="12.6" r="1.4"/>',
		out: '<path d="M8 9V1.7M4.9 4.8 8 1.7l3.1 3.1"/><circle class="kr-st-fill" cx="8" cy="12.6" r="1.4"/>',
		stop: '<path d="M4 4l8 8M12 4l-8 8"/>'
	};
	function sbtn(act, text, title, cls) {
		var b = button('kr-st-btn' + (cls ? ' ' + cls : ''), text, title);
		b.setAttribute('data-act', act);
		if (STEP_ICON[act]) {
			b.classList.add('kr-st-ico');
			b.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' + STEP_ICON[act] + '</svg>';
		}
		return b;
	}

	function ensureBand() {
		if (band) return;
		band = el('div');
		band.id = 'kr-step';
		band.setAttribute('role', 'region');
		band.setAttribute('aria-label', '따라가기');
		bandPath = el('div', 'kr-st-path');
		bandRow = el('div', 'kr-st-row');
		var inf = el('div', 'kr-st-info');
		bandPos = el('span', 'kr-st-pos');
		bandWhat = el('span', 'kr-st-what');
		inf.appendChild(bandPos);
		inf.appendChild(bandWhat);
		var bs = el('div', 'kr-st-btns');
		// 걸음 설명 단추는 지나온 길 줄의 오른쪽 끝 — 단추 줄에 두면 휴대폰 폭에서 끝 단추가 밀려난다
		bandB.desc = sbtn('desc', '설명', '걸음 설명 — 이 걸음의 해설과 든 구문 요소의 정의를 띠 위쪽 상자에 보이거나 접습니다', 'kr-st-descbtn');
		bandB.back = sbtn('back', '◀', '이전 (B, ←) — 한 걸음 되돌립니다');
		bandB.next = sbtn('next', '다음 ▶', '다음 걸음 (N, →) — 지금 걸음이 부르는 곳을 아직 안 봤으면 들어가고, 아니면 같은 곳의 다음 걸음, 끝이면 부른 자리로 나옵니다', 'kr-st-main');
		bandB.over = sbtn('over', '건너가기', '건너가기 (O, Tab) — 들어가지 않고 같은 곳의 다음 걸음으로 갑니다. "다음"이 들어갈 걸음에서만 켜집니다');
		bandB.into = sbtn('into', '들어가기', '들어가기 (I, ↓) — 지금 걸음이 부르는 곳으로 들어갑니다(이미 본 곳이어도)');
		bandB.out = sbtn('out', '나오기', '나오기 (U, ↑) — 부른 자리로 돌아갑니다');
		bandB.stop = sbtn('stop', '×', '끝내기 (Q) — 진행은 기억합니다');
		['back', 'next', 'over', 'into', 'out', 'stop'].forEach(function (k) { bs.appendChild(bandB[k]); });
		bandRow.appendChild(inf);
		bandRow.appendChild(bs);
		bandList = el('div', 'kr-st-list');
		bandList.hidden = true;
		bandDesc = el('div', 'kr-st-desc');
		bandDesc.hidden = true;
		bandDesc.setAttribute('role', 'note');
		bandDesc.setAttribute('aria-label', '걸음 설명');
		var top = el('div', 'kr-st-top');
		top.appendChild(bandPath);
		top.appendChild(bandB.desc);
		band.appendChild(bandDesc);
		band.appendChild(top);
		band.appendChild(bandRow);
		band.appendChild(bandList);
		band.addEventListener('click', onBandClick);
	}

	function stepTag(into, text, cls, title) {
		var t = el('span', 'kr-st-tag' + (cls ? ' ' + cls : ''));
		t.textContent = text;
		if (title) t.title = title;
		into.appendChild(t);
	}

	// 지나온 길 — live면 앞 프레임을 누르면 그 프레임으로 돌아가는 단추, 아니면(묻는 중) 글자만
	function crumbs(list, into, live) {
		var n = list.length, idx = [], k;
		if (n <= CRUMB_MAX) for (k = 0; k < n; k++) idx.push(k);
		else { idx.push(0, -1); for (k = n - CRUMB_MAX + 1; k < n; k++) idx.push(k); }
		for (k = 0; k < idx.length; k++) {
			if (k) { var sp = el('span', 'kr-st-sep'); sp.textContent = '→'; into.appendChild(sp); }
			var j = idx[k];
			if (j < 0) {
				var gap = el('span', 'kr-st-gap');
				gap.textContent = '…';
				gap.title = list.slice(1, n - CRUMB_MAX + 1).map(bodyName).join(' → ');
				into.appendChild(gap);
				continue;
			}
			var c;
			if (j === n - 1 || !live) {
				c = el('span', 'kr-st-crumb' + (j === n - 1 ? ' kr-st-cur' : ''));
				if (j === n - 1) c.setAttribute('aria-current', 'step');
				c.title = bodyName(list[j]);
			} else {
				c = button('kr-st-crumb', '', bodyName(list[j]) + ' — 이 곳으로 돌아갑니다(그 위로 들어간 곳을 걷음)');
				c.setAttribute('data-k', String(j));
			}
			c.textContent = bodyName(list[j]);
			c.lang = 'en';
			into.appendChild(c);
		}
	}

	function renderBand() {
		if (!band) return;
		bandPath.textContent = '';
		bandList.textContent = '';
		bandList.hidden = true;
		bandWhat.textContent = '';
		renderDesc(ask ? null : curStep());
		if (ask) {
			bandRow.hidden = true;
			var cap = el('span', 'kr-st-cap');
			cap.textContent = '지난 따라가기';
			bandPath.appendChild(cap);
			crumbs(ask.saved.stack.map(function (F) { return F.b; }), bandPath, false);
			bandList.hidden = false;
			bandList.appendChild(sbtn('resume', '이어서', '지난 자리에서 이어 갑니다', 'kr-st-main'));
			if (ask.node) bandList.appendChild(sbtn('fresh', '처음부터 — ' + (ask.node.no || ask.node.title), '지금 절(' + (ask.node.no || ask.node.title) + ')에서 새로 시작합니다'));
			bandList.appendChild(sbtn('stop', '×', '닫기'));
			return;
		}
		bandRow.hidden = false;
		var F = topF(), b = F.b, s = curStep(), tot = 0, at = 0;
		crumbs(stp.stack.map(function (x) { return x.b; }), bandPath, true);
		for (var j = 0; j < b.steps.length; j++) {
			if (shownStep(b.steps[j])) tot++;
			if (j === F.i) at = tot;
		}
		bandPos.textContent = (F.i < 0 ? 0 : at) + '/' + tot;
		bandPos.title = '지금 걸음 / 이 곳의 걸음 수' + (showAux ? '' : ' — "보조" 단추가 꺼져 있어 보조 함수 호출은 세지 않습니다');
		var w = el('span', 'kr-st-wtext');
		w.lang = 'en';
		var callText = s && s.f ? s.f + '( ) → ' + (s.into ? bodyName(s.into) : s.cand ? '대상 ' + s.cand.length + '곳' : '들어갈 곳 없음') :
			s && s.via === 'call' ? '과정 호출 → ' + bodyName(s.into) : '';
		var sub = !s && !stp.done ? subBody(b) : null;  // 본문 없는 절의 머리 — "다음"이 들어갈 하위 절을 보인다
		if (!s) w.textContent = b.kind === 'fn' ? (b.sig || b.f + '( )') + ' 정의' : '절 제목' + (sub ? ' → 하위 절 ' + bodyName(sub) : '');
		else if (s.type === 'call') w.textContent = '과정 호출 → ' + bodyName(s.into);
		else if (s.type === 'def') w.textContent = (s.into.sig || s.df + '( )') + ' 정의 → ' + bodyName(s.into);
		else if (s.type === 'rows') {
			// 줄 범위 — "r3–5"(표의 행 번호, 머리 행 = r1) 뒤에 호출, 없으면 구문 요소, 그것도 없으면 첫 줄 글자
			var rg = el('span', 'kr-st-rows');
			rg.textContent = 'r' + (s.r0 + 1) + (s.r1 > s.r0 ? '–' + (s.r1 + 1) : '') + (s.split ? ' (' + s.split.k + '/' + s.split.n + ')' : '');
			rg.title = '신택스 표의 행 ' + (s.r0 + 1) + (s.r1 > s.r0 ? '~' + (s.r1 + 1) : '') + (s.auto ? ' — 걸음 설명이 없어 자동 규칙으로 나눈 걸음' : ' — 걸음 설명이 있는 걸음') +
				(s.split ? ' — 한 줄에 호출이 여럿이라 호출마다 나눈 ' + s.split.k + '번째' : '');
			bandWhat.appendChild(rg);
			w.textContent = callText || (s.elems.length ? '구문 요소 ' + s.elems.join(', ') : rowText(s.tab.rows[s.r0]));
		}
		else if (s.type === 'lines' || s.type === 'block') {
			// 범위 — 줄 범위는 "L4–5"(코드 블록의 줄 번호), 블록은 그 종류 뒤에 실은 호출, 없으면 첫 줄 글자
			var lg = el('span', 'kr-st-rows'), sp = s.split ? ' (' + s.split.k + '/' + s.split.n + ')' : '';
			if (s.type === 'lines') {
				lg.textContent = 'L' + s.la + (s.lb > s.la ? '–' + s.lb : '') + sp;
				lg.title = '코드 블록의 줄 ' + s.la + (s.lb > s.la ? '~' + s.lb : '') + ' — 걸음 설명이 있는 걸음';
			} else {
				lg.textContent = (BLOCK_LABEL[s.note.k] || s.note.k) + sp;
				lg.title = '절 본문의 ' + (BLOCK_LABEL[s.note.k] || s.note.k) + ' — 걸음 설명이 있는 걸음';
			}
			if (s.split) lg.title += ' — 범위에 호출이 여럿이라 호출마다 나눈 ' + s.split.k + '번째';
			bandWhat.appendChild(lg);
			w.textContent = callText || spanText(s);
			if (!callText && s.type === 'block') w.lang = '';
		}
		else w.textContent = callText;
		w.title = w.textContent;  // 띠가 좁아 말줄임으로 잘린 글(긴 서명 등)을 가리켜 다 보게
		bandWhat.appendChild(w);
		if (s && (s.aux || s.auxCall)) stepTag(bandWhat, '보조', 'kr-st-auxtag', '이 절의 주제가 아닌 보조 함수 호출입니다' + (s.auxCall && !showAux ? ' — "보조" 단추가 꺼져 있어 들어가지 않습니다' : ''));
		if (s && s.into && inStack(s.into)) stepTag(bandWhat, '재귀', 'kr-st-seen', '지나온 길에 이미 있는 곳입니다 — 다음 걸음은 들어가지 않습니다');
		else if (s && (s.into ? stp.seen.has(s.into.key) : s.cand && !s.cand.some(unseen))) stepTag(bandWhat, '본 곳', 'kr-st-seen', '이미 들어가 본 곳입니다 — 다음 걸음은 들어가지 않고 넘어갑니다(들어가기로는 들어감)');
		if (stp.done) stepTag(bandWhat, '끝', 'kr-st-end', '처음 곳의 끝까지 왔습니다');
		bandB.back.disabled = !stp.hist.length;
		bandB.next.disabled = stp.done && !stp.choose;
		// 건너가기 단추는 "다음"과 하는 일이 다를 때만 켠다 — "다음"이 들어갈 걸음이거나 들어갈 곳을 고르는 중일 때.
		bandB.over.disabled = !(stp.choose || (!stp.done && nextEnters(s)));
		bandB.into.disabled = !(s && canEnter(s));
		bandB.out.disabled = stp.stack.length < 2;
		if (stp.choose) {
			bandList.hidden = false;
			var lc = el('span', 'kr-st-cap');
			lc.textContent = '들어갈 곳:';
			bandList.appendChild(lc);
			stp.choose.cand.forEach(function (c, k) {
				var cb = sbtn('pick', bodyName(c) + (stp.seen.has(c.key) ? ' (본 곳)' : ''), '여기로 들어갑니다');
				cb.setAttribute('data-k', String(k));
				cb.lang = 'en';
				bandList.appendChild(cb);
			});
		}
	}

	function rowText(tr) {
		var c = tr && tr.querySelector(ROW_CODE);
		return c ? c.textContent.replace(/\s+/g, ' ').trim() : '';
	}
	// 범위 걸음의 첫 줄 글자 — 줄 범위는 그 첫 줄, 블록은 지금 보이는 글자(80자까지)
	function spanText(s) {
		if (s.type === 'lines') return s.cd.text.slice(s.a0, s.a1).split('\n')[0].replace(/\s+/g, ' ').trim();
		var t = s.t, x = '';
		if (t.el) x = t.el.textContent;
		else for (var n = t.open.nextSibling; n && n !== t.close; n = n.nextSibling) x += n.textContent;
		x = x.replace(/\s+/g, ' ').trim();
		return x.length > 80 ? x.slice(0, 80) + '…' : x;
	}

	// 걸음 설명 상자 — 띠 맨 위에 (1) 걸음 설명(지금 걸음의 것, 몸의 머리에 서 있으면 머리 설명 — 코멘트 원천의 글이고 코멘트 상자와
	// 같은 HTML이라 § 링크·코드 글꼴·그림·표가 같고 식별자 색을 칠함)과 (2) 신택스 표의 줄 범위 걸음이면 그 줄들에 든 구문 요소마다
	// 정의 팝업과 같은 정의(window.KR_DEF.fill — 지금 보이는 언어)를 싣는다.
	// 둘 다 없거나 "설명" 단추로 접었으면 상자를 감춘다. 상자 안은 스크롤되고 높이 상한은 placeBand가 정한다. 상자 안의 식별자는 눌러
	// 정의 팝업을 띄울 수 있다(정의 팝업의 IGNORE가 이 상자를 뺌).
	function renderDesc(s) {
		var KI = window.KR_IDENT, D = window.KR_DEF;
		if (KI && KI.unpaint) KI.unpaint(descRanges); else descRanges.length = 0;
		bandDesc.textContent = '';
		var note = noteShown(), elems = s && s.type === 'rows' ? s.elems : [];
		var has = !!(note || elems.length);
		bandB.desc.disabled = !has;
		bandB.desc.hidden = !!ask;  // 묻는 중(지난 따라가기)에는 감춤
		bandB.desc.setAttribute('aria-pressed', has && descOn ? 'true' : 'false');
		bandDesc.hidden = !(has && descOn);
		if (bandDesc.hidden) return;
		if (note) {
			var nb = el('div', 'kr-st-note');
			nb.innerHTML = note.html;
			bandDesc.appendChild(nb);
			if (KI && KI.paint) {
				var tw = doc.createTreeWalker(nb, NodeFilter.SHOW_TEXT, null), t;
				while ((t = tw.nextNode())) KI.paint(t, descRanges);
			}
			// 그림·넓은 표는 눌러 크게 본다(코멘트와 같은 크게 보기 — comment.js의 window.KR_CM.zoom). 그림이 읽히면 상자 높이가 바뀌므로 띠를 다시 놓는다.
			var Z = window.KR_CM && window.KR_CM.zoom;
			if (Z) Z.hook(nb);
			var im = nb.querySelectorAll('img');
			for (var q = 0; q < im.length; q++) if (!im[q].complete) im[q].addEventListener('load', placeLaterBand);
		}
		if (elems.length) {
			var dl = el('div', 'kr-st-defs'), cap = el('div', 'kr-st-defcap');
			cap.textContent = '구문 요소의 의미';
			dl.appendChild(cap);
			elems.forEach(function (name) {
				var one = el('div', 'kr-st-def');
				if (!(D && D.fill && D.fill(one, name, descRanges))) {
					var nm = el('code', 'kr-st-defname');
					nm.textContent = name;
					one.appendChild(nm);
					one.appendChild(doc.createTextNode(' — 6장에서 정의를 찾지 못했습니다'));
				}
				dl.appendChild(one);
			});
			bandDesc.appendChild(dl);
		}
		bandDesc.scrollTop = 0;
	}
	function wideDesc() {
		var Z = window.KR_CM && window.KR_CM.zoom;
		if (Z && bandDesc && !bandDesc.hidden) Z.wide(bandDesc);
	}

	function toggleDesc() {
		descOn = !descOn;
		writeFlag(STORE_DESC, descOn);
		renderBand();
		placeBand();
		return true;
	}

	// 띠의 자리 — 화면을 줄여 보는 동안(휴대폰)은 보이는 화면 아래에 같은 크기로(CSS 값을 화면 px로 적고 KR_VIEW.sync가 배율을
	// 되돌림), 그 밖에는 본문 칼럼 가운데 아래. 어느 쪽이든 좁은 화면의 호출 관계 띠 위에 둔다.
	function placeBand() {
		if (!band || !band.isConnected) return;
		var V = window.KR_VIEW, s = V ? V.scale() : 1, vv = window.visualViewport, st = band.style, low, w, k, r;
		var below = [sheetPanel()];
		band.classList.toggle('kr-st-big', s !== 1 || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches));
		if (s !== 1 && vv && V) {
			var svw = vv.width * s, svh = vv.height * s;
			w = Math.min(BAND_W, svw - 2 * EDGE);
			low = svh - EDGE;
			for (k = 0; k < below.length; k++) if (below[k] && (r = below[k].getBoundingClientRect()).height) low = Math.min(low, (r.top - vv.offsetTop) * s - BAND_GAP);
			descCap(low - EDGE);
			st.left = 'auto';
			st.bottom = 'auto';
			st.right = EDGE + 'px';
			st.width = Math.round(w) + 'px';
			st.top = Math.round(Math.max(EDGE, low - band.offsetHeight)) + 'px';
			V.sync(band);
			afterPlace();
			return;
		}
		if (V) V.sync(band);  // 배율이 1로 돌아왔으면 변환을 걷는다
		var vw = de.clientWidth, vh = window.innerHeight, bs = getComputedStyle(body), bb = body.getBoundingClientRect();
		low = vh - EDGE;
		for (k = 0; k < below.length; k++) if (below[k] && (r = below[k].getBoundingClientRect()).height) low = Math.min(low, r.top - BAND_GAP);
		var bar = doc.getElementById('kr-bar'), top0 = bar && bar.isConnected ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
		descCap(low - Math.max(EDGE, top0));
		var c0 = bb.left + px(bs.paddingLeft) + px(bs.borderLeftWidth), c1 = bb.right - px(bs.paddingRight) - px(bs.borderRightWidth);
		w = Math.min(BAND_W, vw - 2 * EDGE, Math.max(c1 - c0, 360));
		var left = Math.max(EDGE, Math.min(vw - EDGE - w, (c0 + c1 - w) / 2));
		st.top = 'auto';
		st.right = 'auto';
		st.left = Math.round(left) + 'px';
		st.width = Math.round(w) + 'px';
		st.bottom = Math.round(vh - low) + 'px';
		afterPlace();
	}
	// 띠를 놓은 뒤 — 상자 폭이 정해졌으니 넓은 표 표지를 다시 재고, 창·본문 크기가 바뀌었을 수 있으니 범위·덧표시 상자를 다시 놓는다.
	function afterPlace() {
		wideDesc();
		placeSpans();
	}
	// 걸음 설명 상자 높이 상한 — 띠를 놓을 수 있는 높이(avail — 띠 아래 끝부터 위쪽 버튼 줄까지) × DESC_PART와 DESC_MAX 가운데 작은 쪽.
	// 그래도 띠 위에 본문이 DESC_VIEW만큼 남지 않으면(좁은 창에 호출 관계 띠가 함께 떠 있을 때) 그만큼 남도록 더 줄인다(48px까지).
	function descCap(avail) {
		if (!bandDesc) return;
		var cap = Math.min(DESC_MAX, avail * DESC_PART), base = band.offsetHeight - (bandDesc.hidden ? 0 : bandDesc.offsetHeight);
		cap = Math.min(cap, avail - base - DESC_VIEW);
		bandDesc.style.maxHeight = Math.round(Math.max(48, cap)) + 'px';
	}
	function placeLaterBand() {
		if (!bandFrame) bandFrame = requestAnimationFrame(function () { bandFrame = 0; placeBand(); });
	}
	function watchBand(v) {
		if (v) {
			window.addEventListener('resize', placeLaterBand);
			doc.addEventListener('kr-view', placeLaterBand);
			if (window.ResizeObserver && !bandRo) {
				bandRo = new ResizeObserver(placeLaterBand);
				bandRo.observe(band);
				bandRo.observe(body);  // 본문 크기(그림·수식 로드, 장 접기)가 바뀌면 범위·덧표시 상자를 다시 놓는다
				if (panel) bandRo.observe(panel);
			}
		} else {
			window.removeEventListener('resize', placeLaterBand);
			doc.removeEventListener('kr-view', placeLaterBand);
			if (bandRo) bandRo.disconnect();
			bandRo = null;
			if (bandFrame) { cancelAnimationFrame(bandFrame); bandFrame = 0; }
		}
	}

	function showBand() {
		ensureBand();
		if (!band.isConnected) {
			window.KR_UI().appendChild(band);
			watchBand(true);
		}
		stepOn = true;
		if (stepBtn) stepBtn.setAttribute('aria-pressed', 'true');
		paintStartBtn();
	}

	// 시작 — level 절에서 처음부터. startBody가 고른 몸(주 함수 몸, 절 몸에 걸음 설명이 있거나 함수 몸이 없으면 절 몸)의 머리에 선다.
	function stepStart(level) {
		stepData();
		var node = level != null ? G.byLevel.get(String(level)) : rootIdx >= 0 ? G.nodes[rootIdx] : null;
		if (!node) return false;
		stp = { stack: [], seen: new Set(), hist: [], done: false, choose: null };
		enter(startBody(node));
		ask = null;
		scrollBody = null;  // 시작·이어서의 첫 걸음은 바로 옮긴다(따라가기 밖에서 창이 어디 있었든)
		showBand();
		moved(true);
		return true;
	}
	function stepResume(saved) {
		stepData();
		var sv = saved || loadStep();
		if (!sv) return false;
		stp = sv;
		ask = null;
		scrollBody = null;
		showBand();
		moved(true);
		return true;
	}
	// 따라가기 단추 — 기억한 진행(이 화면에서 멈춘 것, 아니면 저장한 것)이 있으면 "이어서 / 처음부터"를 묻고, 없으면 그 절에서 시작한다.
	// level이 있으면 그 절(제목 옆 단추), 없으면 패널의 지금 절(패널 단추).
	function stepClick(level) {
		stepData();
		var node = level != null ? G.byLevel.get(String(level)) || null : rootIdx >= 0 ? G.nodes[rootIdx] : null, sv = stp || loadStep();
		if (!sv) { if (node) stepStart(node.level); return; }
		clearPaint();
		ask = { saved: sv, node: node };
		showBand();
		renderBand();
		placeBand();
	}
	function stepStop() {
		if (!stepOn) return false;
		glideStop();
		scrollBody = null;
		stepOn = false;
		ask = null;
		clearPaint();
		watchBand(false);
		if (band && band.isConnected) band.remove();
		if (stepBtn) stepBtn.setAttribute('aria-pressed', 'false');
		paintStartBtn();
		return true;
	}

	function stepAct(a, k) {
		switch (a) {
			case 'next': return doNext();
			case 'over': return doOver();
			case 'into': return doInto();
			case 'out': return doOut();
			case 'back': return doBack();
			case 'pick': return doPick(k);
			case 'crumb': return doCrumb(k);
			case 'stop': return stepStop();
			case 'desc': return toggleDesc();
			case 'resume': return stepResume(ask && ask.saved);
			case 'fresh': return !!(ask && ask.node) && stepStart(ask.node.level);
		}
		return false;
	}

	function onBandClick(e) {
		var t = e.target;
		if (!t || t.nodeType !== 1) return;
		var c = t.closest('.kr-st-crumb[data-k]');
		if (c) { stepAct('crumb', +c.getAttribute('data-k')); return; }
		var b = t.closest('[data-act]');
		if (b && !b.disabled) stepAct(b.getAttribute('data-act'), +b.getAttribute('data-k'));
	}

	// 키 — 따라가기 중(묻는 중이 아닐 때)이고 입력 칸에 초점이 없을 때 수식 키 없는 N·O·I·U·B·Q와 화살표·Tab. 이 키의 동작 이름을
	// 돌려준다(걸음 키가 아니면 null). Shift가 붙으면 받지 않으므로 Shift+Tab은 초점을 되돌리는 키로 남는다. 누르고 있으면 자동 반복되는
	// 대로 걸음을 거듭 옮긴다. 굴림(glideHand)·호출 자리 보기(release)도 이 판정으로 걸음 키를 사람의 스크롤 키로 치지 않는다.
	function stepKeyAct(e) {
		if (!stepOn || ask || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return null;
		var a = STEP_KEYS[e.code] || STEP_NAV[e.key], t = e.target;
		if (!a || (t && t.closest && t.closest('input, textarea, select, [contenteditable]'))) return null;
		return a;
	}
	function onStepKey(e) {
		var a = stepKeyAct(e);
		if (!a) return;
		e.preventDefault();  // 창 스크롤·초점 이동을 막는다
		stepAct(a);
	}

	function stepState() {
		if (!stp) return { on: stepOn, ask: !!ask, depth: 0 };
		var s = curStep(), r = stepOn ? siteNow() : null, q = null, cq = null, dq = null;
		function box(x) { return { top: x.top, bottom: x.bottom, left: x.left, right: x.right }; }
		if (r && r.el && r.el.isConnected) {
			q = box(siteRect(r));
			if ((r.rows || r.span) && r.range) cq = box(r.range.getBoundingClientRect());
			else if (r.span) { var mq = r.link ? r.link.getBoundingClientRect() : firstMarkRect(); if (mq) cq = box(mq); }
		}
		if (stepOn && bandDesc && !bandDesc.hidden && bandDesc.isConnected) dq = box(bandDesc.getBoundingClientRect());
		return { on: stepOn, ask: !!ask, depth: stp.stack.length, done: stp.done, seen: stp.seen.size, hist: stp.hist.length,
			stack: stp.stack.map(function (F) { return { key: F.b.key, name: bodyName(F.b), i: F.i, n: F.b.steps.length }; }),
			choose: stp.choose ? stp.choose.cand.map(function (b) { return b.key; }) : null,
			cur: s ? { type: s.type, f: s.f, df: s.df || null, into: s.into ? s.into.key : null, cand: s.cand ? s.cand.map(function (b) { return b.key; }) : null,
				aux: s.aux, auxCall: !!s.auxCall, seen: !!(s.into && stp.seen.has(s.into.key)), inStack: !!(s.into && inStack(s.into)),
				r0: s.type === 'rows' ? s.r0 + 1 : null, r1: s.type === 'rows' ? s.r1 + 1 : null, auto: s.type === 'rows' ? s.auto : null,
				l0: s.type === 'lines' ? s.la : null, l1: s.type === 'lines' ? s.lb : null, block: s.type === 'block' ? s.note.k : null, via: s.via || null,
				note: !!s.note, elems: s.elems ? s.elems.slice() : null, split: s.split || null } : null,
			headNote: !!(!s && topF().b.headNote),
			// 설명 상자에 뜬 글의 출처 — 'step' 걸음 설명 · 'head' 몸의 머리 설명 · 'def' 정의 걸음이 보이는 주 함수 몸의 머리 설명 · null 없음
			shown: (function () { var n = noteShown(); return !n ? null : n === noteNow() ? (s ? 'step' : 'head') : 'def'; })(),
			paint: { spans: spanShown.filter(function (x) { return x.span && x.box && x.box.style.display !== 'none'; }).length,
				marks: spanShown.filter(function (x) { return !x.span; }).length,
				descText: stepOn && bandDesc && !bandDesc.hidden ? bandDesc.textContent.length : 0,
				descImgs: stepOn && bandDesc && !bandDesc.hidden ? bandDesc.querySelectorAll('.kr-st-note img').length : 0,
				descTables: stepOn && bandDesc && !bandDesc.hidden ? bandDesc.querySelectorAll('.kr-st-note table').length : 0 },
			site: q, call: cq, desc: dq, descOn: descOn, view: stepOn ? viewArea() : null, glide: glide ? glide.to : null };
	}

	// ---- 제목 옆 단추 — 걸음이 있는 절(walkable — 시작 몸에 걸음이 하나 이상이거나 머리 설명이 있음, 본문 없는 절은 이어 걷는 첫 하위 절이
	// 그러함)의 제목 글 끝에 ▶ 단추(.kr-hstep)를 둔다. 누르면 패널의 ▶를 그
	// 절에서 누른 것과 같다(stepClick). 패널을 켜지 않아도 쓴다.
	//   어느 절에 둘지는 몸·걸음(stepData)을 만들어야 알므로, 문서를 연 뒤(load) 브라우저가 한가할 때 일을 셋으로 나눠 한다 — 그래프
	//   (build), 몸·걸음(stepData), 단추 달기. 한 번에 하면 긴 일 하나가 되고, 나누면 사이사이에 브라우저가 화면을 그린다. 일마다
	//   사람이 스크롤·휠·터치로 움직인 뒤 HEAD_QUIET 동안 조용해야 시작한다(움직이는 중에 긴 일이 끼어 스크롤이 멈칫하지 않게). 패널을
	//   켜거나 단추를 눌러 먼저 만들어졌으면 그 단계는 건너뛴다.
	//   단추에는 글자 노드가 없다(▶는 CSS 그림 — bilingual.css .kr-hstep). 그래서 제목을 복사해도 따라 나오지 않고, 한/영 전환·식별자
	//   찾기·정의 팝업·그래프 수집·대목 주소가 글자로 세지 않는다(button이라 그 장치들의 건너뛰기 목록에도 듦).
	var HEAD_QUIET = 400;  // 제목 옆 단추를 준비하는 일을 시작하기 전에 스크롤·입력이 없어야 하는 시간(ms)
	var heads = null, headMove = 0, headTimer = 0;
	function headStir() { headMove = Date.now(); }
	function headIdle() {
		if (headTimer || heads) return;
		headTimer = window.requestIdleCallback ? requestIdleCallback(headWork) : setTimeout(headWork, 200);
	}
	function headWork() {
		headTimer = 0;
		var wait = HEAD_QUIET - (Date.now() - headMove);
		if (wait > 0) { headTimer = setTimeout(function () { headTimer = 0; headIdle(); }, wait); return; }
		if (!G) { build(); headIdle(); return; }
		if (!SD || SD.G !== G) { stepData(); headIdle(); return; }
		requestAnimationFrame(attachHeads);
	}
	function onHeadClick(e) {
		e.preventDefault();
		e.stopPropagation();
		stepClick(this.getAttribute('data-kr-step'));
	}
	function attachHeads() {
		if (heads) return;
		stepData();
		heads = [];
		for (var i = 0; i < G.nodes.length; i++) {
			var n = G.nodes[i];
			if (!walkable(n)) continue;
			var t = '따라가기 — ' + (n.no ? n.no + ' ' : '') + n.title + '에서 시작해 호출 자리를 한 걸음씩 따라갑니다';
			var x = button('kr-hstep', '', t);
			x.setAttribute('data-kr-step', n.level);  // data-level은 절 제목을 찾는 선택자([data-level])에 걸리므로 쓰지 않는다
			x.addEventListener('click', onHeadClick);
			var c = n.el.querySelector('.content');
			if (c && c.parentNode === n.el) n.el.insertBefore(x, c.nextSibling); else n.el.appendChild(x);
			heads.push(x);
		}
		window.removeEventListener('scroll', headStir);
		window.removeEventListener('wheel', headStir);
		window.removeEventListener('touchmove', headStir);
		doc.addEventListener('kr-view', headHit);
		headHit();
	}
	// 휴대폰은 고정 폭 레이아웃을 줄여 보이므로(window.KR_VIEW) 단추가 제목 글자와 함께 작아진다. 보이는 크기는 글자를 따르게 두고
	// (단추 크기를 바꾸면 제목 줄이 다시 흐름), 흐름 밖의 누름 영역(::after)만 1/배율로 넓혀 줄여 본 화면에서도 누를 만하게 한다
	// (bilingual.css --kr-hs). 배율이 바뀔 때만 단추마다 값을 적는다 — kr-view는 화면을 옮길 때마다 오고, 뿌리에 적으면 문서 전체의
	// 스타일을 다시 계산한다.
	var headK = 1;
	function headHit() {
		var s = window.KR_VIEW ? window.KR_VIEW.scale() : 1, k = Math.round(Math.max(1, 1 / s) * 20) / 20;
		if (!heads || k === headK) return;
		headK = k;
		for (var i = 0; i < heads.length; i++) heads[i].style.setProperty('--kr-hs', String(k));
	}
	function initHeads() {
		window.addEventListener('scroll', headStir, { passive: true });
		window.addEventListener('wheel', headStir, { passive: true });
		window.addEventListener('touchmove', headStir, { passive: true });
		if (doc.readyState === 'complete') headIdle(); else window.addEventListener('load', headIdle);
	}

	// ---- 출발점 목록 — 버튼 줄의 "따라가기" 버튼(#kr-st-toggle)이 연다(#kr-st-starts). 맨 위에 기억한 진행의 "이어서", 그 아래
	// 주제마다 출발점(window.KR_STARTS = [{ title, items: [{ sec, hid, title, html }] }] — spec_kr.py build가 코덱 폴더의 starts.md로
	// en.js에 씀), 맨 아래 "지금 보는 절에서 시작"이다. 출발점을 누르면 그 절에서 처음부터 시작한다(stepStart — startBody가 고른 몸,
	// 없으면 절 몸). 목록 원천이 없는 코덱은 "이어서"와 "지금 보는 절에서 시작"만 있다. 시작할 걸음이 없는 절은 단추를 끈다.
	// 버튼 줄(찾기 막대가 열려 있으면 그 아래) 아래 오른쪽에 화면 고정으로 뜨고(휴대폰은 화면 px로 적고 KR_VIEW.sync가 배율을
	// 되돌림), 목록 밖을 누르거나 Esc·× 단추로 닫으며 찾기 막대가 열리면 닫는다. 버튼은 따라가기가 도는 동안
	// 눌린 꼴(aria-pressed)이고 목록이 열려 있으면 aria-expanded다.
	var START_W = 400;  // 목록 최대 폭
	function paintStartBtn() {
		if (!startBtn) return;
		startBtn.setAttribute('aria-pressed', stepOn ? 'true' : 'false');
		startBtn.setAttribute('aria-expanded', startList ? 'true' : 'false');
	}
	function startable(node) {
		return !!node && walkable(node);
	}
	function nowNode() {
		build();
		posDirty = true;
		return currentNode();
	}
	function escHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
	function listBtn(cls, html, title, fn) {
		var b = el('button', 'kr-st-litem' + (cls ? ' ' + cls : ''));
		b.type = 'button';
		b.innerHTML = html;
		b.title = title;
		b.addEventListener('click', fn);
		return b;
	}
	function openStarts() {
		closeStarts();
		stepData();
		var ST = Array.isArray(window.KR_STARTS) ? window.KR_STARTS : [];
		startList = el('div');
		startList.id = 'kr-st-starts';
		startList.setAttribute('role', 'dialog');
		startList.setAttribute('aria-label', '따라가기 출발점');
		var head = el('div', 'kr-st-lhead'), tt = el('span', 'kr-st-ltitle');
		tt.textContent = '따라가기';
		head.appendChild(tt);
		var x = button('kr-st-lclose', '×', '닫기 (Esc)');
		x.addEventListener('click', closeStarts);
		head.appendChild(x);
		startList.appendChild(head);
		var box = el('div', 'kr-st-lbody'), sv = stp || loadStep();
		if (sv) {
			var path = sv.stack.map(function (F) { return bodyName(F.b); }), F0 = sv.stack[sv.stack.length - 1];
			var where = (path.length > 2 ? '… → ' : '') + path.slice(-2).join(' → ');
			box.appendChild(listBtn('kr-st-resume', '<span class="kr-st-llabel">이어서</span> <span class="kr-st-lwhere">' + escHtml(where) +
				'</span><span class="kr-st-lat">' + (sv.done ? '끝까지 본 자리' : F0.i < 0 ? '머리' : (F0.i + 1) + '번째 걸음') + '</span>',
				'지난 자리에서 이어 갑니다', function () { closeStarts(); stepResume(sv); }));
		}
		ST.forEach(function (tp) {
			var g = el('div', 'kr-st-topic'), gt = el('div', 'kr-st-ttitle');
			gt.textContent = tp.title;
			g.appendChild(gt);
			(tp.items || []).forEach(function (it) {
				var node = G.byId.get(it.hid) || null, ok = startable(node);
				var b = listBtn('kr-st-start', '<span class="kr-st-lsec">§' + escHtml(it.sec) + '</span> <span class="kr-st-lname">' + escHtml(it.title) + '</span>' +
					(it.html ? '<span class="kr-st-ldesc">' + it.html.replace(/<p>/g, '').replace(/<\/p>/g, ' ').trim() + '</span>' : ''),
					ok ? '§' + it.sec + ' ' + it.title + '에서 처음부터 시작합니다' : '이 절에서 시작할 걸음이 없습니다',
					function () { closeStarts(); stepStart(node.level); });
				// 설명 글의 링크는 단추 안에서 누를 수 없게 글자로 둔다(단추 안 링크는 누름이 엇갈림)
				var as = b.querySelectorAll('a');
				for (var k = as.length - 1; k >= 0; k--) {
					var sp = el('span');
					while (as[k].firstChild) sp.appendChild(as[k].firstChild);
					as[k].parentNode.replaceChild(sp, as[k]);
				}
				b.disabled = !ok;
				g.appendChild(b);
			});
			box.appendChild(g);
		});
		var node = nowNode(), okNow = startable(node);
		var nb = listBtn('kr-st-here', '<span class="kr-st-llabel">지금 보는 절에서 시작</span>' +
			(node ? ' <span class="kr-st-lsec">§' + escHtml(node.no || node.level) + '</span> <span class="kr-st-lname">' + escHtml(node.title) + '</span>' : ''),
			okNow ? '지금 보는 절에서 처음부터 시작합니다' : '지금 보는 절에는 따라갈 걸음이 없습니다',
			function () { closeStarts(); stepStart(node.level); });
		nb.disabled = !okNow;
		box.appendChild(nb);
		startList.appendChild(box);
		window.KR_UI().appendChild(startList);
		placeStarts();
		paintStartBtn();
	}
	function closeStarts() {
		if (!startList) return;
		startList.remove();
		startList = null;
		paintStartBtn();
	}
	function placeStarts() {
		if (!startList) return;
		var V = window.KR_VIEW, s = V ? V.scale() : 1, vv = window.visualViewport, st = startList.style, top = EDGE, ids = ['kr-bar', 'kr-find'];
		var follow = s !== 1 && vv && V;
		for (var i = 0; i < ids.length; i++) {
			var b = doc.getElementById(ids[i]);
			if (!b || !b.getBoundingClientRect().height) continue;
			top = Math.max(top, (V ? V.bottom(b) : b.getBoundingClientRect().bottom) + 6);
		}
		var vw = follow ? vv.width * s : de.clientWidth, vh = follow ? vv.height * s : window.innerHeight;
		st.right = '14px';
		st.top = Math.round(top) + 'px';
		st.width = Math.round(Math.min(START_W, vw - 28)) + 'px';
		st.maxHeight = Math.round(Math.max(140, vh - top - EDGE)) + 'px';
		if (V) V.sync(startList);
	}
	function startsState() {
		if (!startList) return { open: false };
		var r = startList.getBoundingClientRect();
		return { open: true, rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
			resume: !!startList.querySelector('.kr-st-resume'),
			topics: Array.prototype.map.call(startList.querySelectorAll('.kr-st-ttitle'), function (t) { return t.textContent; }),
			items: Array.prototype.map.call(startList.querySelectorAll('.kr-st-start'), function (b) {
				return { text: b.querySelector('.kr-st-lsec').textContent, disabled: b.disabled };
			}),
			here: (function (b) { return b ? { text: b.textContent, disabled: b.disabled } : null; })(startList.querySelector('.kr-st-here')) };
	}
	function initStarts() {
		startBtn = doc.createElement('button');
		startBtn.type = 'button';
		startBtn.id = 'kr-st-toggle';
		startBtn.textContent = '따라가기';
		startBtn.title = '따라가기 — 출발점을 골라 호출 자리를 한 걸음씩 따라갑니다(이어서 · 주제별 출발점 · 지금 보는 절에서 시작)';
		startBtn.addEventListener('click', function () { if (startList) closeStarts(); else openStarts(); });
		paintStartBtn();
		toolbar().appendChild(startBtn);
		doc.addEventListener('pointerdown', function (e) {
			if (!startList) return;
			var t = e.target;
			if (t && t.closest && t.closest('#kr-st-starts, #kr-st-toggle')) return;
			closeStarts();
		}, true);
		// 창 캡처 단계 — 정의 팝업·찾기 막대·코멘트의 떠 있는 상자·크게 보기가 열려 있으면 그쪽이 Esc를 맡는다.
		window.addEventListener('keydown', function (e) {
			if (e.key !== 'Escape' || !startList) return;
			if (doc.getElementById('kr-def-layer') || doc.getElementById('kr-find') || doc.getElementById('kr-cm-pop') ||
				doc.getElementById('kr-cm-zoom')) return;
			closeStarts();
		}, true);
		doc.addEventListener('kr-find-open', closeStarts);
		doc.addEventListener('kr-view', placeStarts);
		window.addEventListener('resize', placeStarts);
	}

	// ------------------------------------------------------------ 켜기·끄기

	function onScroll() { schedule(); }
	function onResize() { relayout(); }
	function onHash() { setHold(false); }
	function onLang() {
		posDirty = true;
		unflash();
		relayout();
		// 굴리는 중이었으면 끊는다 — 전환이 본문 높이를 바꾸므로 옛 목표가 맞지 않는다. 이 이벤트 뒤에 전환의 자리 지키기(keepAnchor)가
		// 창을 옮기므로, 그다음 차례에 걸음 자리가 보이는 자리 밖이면 바로 옮겨 놓는다.
		var cut = !!glide;
		glideStop();
		if (stepOn) paintStep(false);  // 번역 단위의 링크 노드가 바뀌었으므로 걸음 자리를 다시 되짚어 칠한다
		if (cut && stepOn && !ask) setTimeout(function () { if (stepOn && !ask) paintStep('jump'); }, 0);
		// 걸음 설명 상자의 정의는 지금 언어의 DOM에서 복제한 것이라 다시 싣는다(정의 색인이 같은 이벤트로 버려진 뒤에)
		if (stepOn && !ask) setTimeout(function () { if (stepOn && !ask) { renderBand(); placeBand(); } }, 0);
	}

	function buildNow() {
		buildTimer = 0;
		if (!on) return;
		build();
		posDirty = true;
		shownIdx = -2;
		schedule();
	}

	function connect(lazy) {
		ensurePanel();
		window.KR_UI().appendChild(panel);
		place();
		shownIdx = -2;
		if (!G) {
			render();
			if (lazy) {
				if (window.requestIdleCallback) buildTimer = requestIdleCallback(buildNow, { timeout: 2000 });
				else buildTimer = setTimeout(buildNow, 200);
			} else {
				buildNow();
			}
		}
		if (window.ResizeObserver) {
			ro = new ResizeObserver(relayout);
			ro.observe(body);
			gro = new ResizeObserver(onGraphResize);
			watchGraph();
		}
		mo = new MutationObserver(relayout);
		mo.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onResize);
		window.addEventListener('hashchange', onHash);
		schedule();
		bandFollow(true);
	}

	// 따라가기 중에 패널을 켜고 끔 — 따라가기는 그대로 두고, 띠를 좁은 화면의 패널 띠 위(또는 화면 아래)에 다시 놓는다. 띠의
	// ResizeObserver가 패널 크기 변화(접기·펴기·펼침)도 따르게 패널을 넣고 뺀다.
	function bandFollow(v) {
		if (!stepOn || !panel) return;
		if (bandRo) { if (v) bandRo.observe(panel); else bandRo.unobserve(panel); }
		placeLaterBand();
	}

	function disconnect() {
		if (frame) { cancelAnimationFrame(frame); frame = 0; }
		if (ro) ro.disconnect();
		if (mo) mo.disconnect();
		if (gro) gro.disconnect();
		if (graphFrame) { cancelAnimationFrame(graphFrame); graphFrame = 0; }
		ro = mo = gro = null;
		window.removeEventListener('scroll', onScroll);
		window.removeEventListener('resize', onResize);
		window.removeEventListener('hashchange', onHash);
		unflash();
		setHold(false);
		if (panel && panel.parentNode) panel.remove();
		bandFollow(false);  // 따라가기는 제목 옆 단추로도 시작하고 패널 없이 걷으므로 끝내지 않는다
	}

	function setOn(v, lazy) {
		if (v === on) return;
		on = v;
		btn.setAttribute('aria-pressed', v ? 'true' : 'false');
		writeFlag(STORE_KEY, v);
		if (v) {
			doc.dispatchEvent(new CustomEvent('kr-margin-on', { detail: { by: 'callh' } }));
			connect(lazy);
		} else {
			disconnect();
		}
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

	function init() {
		btn = doc.createElement('button');
		btn.type = 'button';
		btn.id = 'kr-callh-toggle';
		btn.setAttribute('aria-pressed', 'false');
		btn.textContent = '호출 관계';
		btn.title = '호출 관계 — 지금 보고 있는 절을 호출하는 절과 그 절이 호출하는 절을 보입니다';
		btn.addEventListener('click', function () { setOn(!on, false); });
		toolbar().appendChild(btn);
		initStarts();
		showRef = readFlag(STORE_REF, true);
		showAux = readFlag(STORE_AUX, false);
		folded = readFlag(STORE_FOLD, false);
		descOn = readFlag(STORE_DESC, true);
		graph = readFlag(STORE_GRAPH, false);
		depth = readDepth();
		// 오른쪽 여백 규약 — 영문 병기가 켜질 때만 물러난다(코멘트와는 함께 켜짐).
		doc.addEventListener('kr-margin-on', function (e) { if (on && e.detail && e.detail.by === 'bi') setOn(false); });
		doc.addEventListener('kr-lang', onLang);
		doc.addEventListener('kr-find-open', function () { if (on) setTimeout(place, 0); });
		doc.addEventListener('kr-find-close', function () { if (on) place(); });
		window.addEventListener('keydown', onEsc, true);
		window.addEventListener('keydown', release, true);
		window.addEventListener('wheel', release, { passive: true, capture: true });
		window.addEventListener('touchmove', release, { passive: true, capture: true });
		doc.addEventListener('pointerdown', release, true);
		stat.edges = function () {
			build();
			var out = [];
			G.pairs.forEach(function (p) {
				out.push({ src: p.src.level, dst: p.dst.level, calls: p.calls, refs: p.refs, rev: p.rev, kinds: p.kinds, amb: p.amb,
					aux: p.aux, auxFns: p.auxFns ? p.auxFns.slice() : [] });
			});
			return out;
		};
		stat.selfCalls = function () {
			build();
			var out = {};
			G.selfCall.forEach(function (k, i) { out[G.nodes[i].level] = k; });
			return out;
		};
		stat.fns = function () {
			build();
			var out = {};
			G.fns.forEach(function (list, f) {
				out[f] = { to: list.map(function (n) { return n.level; }), calls: G.fnUse.get(f) || 0,
					auxAt: list.filter(function (n) { return G.auxAt.has(n.i) && G.auxAt.get(n.i).has(f); }).map(function (n) { return n.level; }) };
			});
			return out;
		};
		stat.graph = function () {
			if (!gm) return null;
			var lv = function (x) { return x.level; };
			return { rows: gm.rows.map(lv), lanes: gm.lanes, lanePx: lanePx, cut: gm.cut,
				edges: gm.edges.map(function (e) {
					return { src: e.p.src.level, dst: e.p.dst.level, kind: e.kind, frame: e.frame, owner: e.owner.level,
						lane: gm.lane.get(e.owner.i), to: gm.lane.get(e.other.i), vl: e.vl, aux: e.p.aux, ref: !e.p.calls };
				}),
				open: Array.from(gm.open, function (i) { return G.nodes[i].level; }),
				more: Array.from(gm.more, function (i) { return G.nodes[i].level; }),
				lane: gm.rows.map(function (x) { return gm.lane.get(x.i); }),
				parent: gm.rows.map(function (x) { var p = gm.parent.get(x.i); return p ? p.level : null; }),
				self: Array.from(gm.self.keys(), function (i) { return G.nodes[i].level; }) };
		};
		stat.rebuild = function () { stepStop(); stp = SD = null; G = null; pos = null; posDirty = true; build(); shownIdx = -2; schedule(); return stat.buildMs; };
		window.addEventListener('keydown', onStepKey);
		window.addEventListener('keydown', glideHand, true);
		window.addEventListener('wheel', glideHand, { passive: true, capture: true });
		window.addEventListener('touchstart', glideHand, { passive: true, capture: true });
		doc.addEventListener('pointerdown', glideHand, true);
		// 따라가기 확인용 — bodies(): 몸과 걸음, stat(): 크기, check(): 걸음 규칙 위반, state(): 지금 상태, 조작 함수(돌려주는 값은 바뀌었는지)
		window.KR_STEP = {
			bodies: function (level) {  // level을 주면 그 절의 몸만, 코드 블록 안 함수 몸은 본문 글자(text)도
				var d = stepData();
				return d.bodies.filter(function (b) { return level == null || b.sec.level === String(level); }).map(function (b) {
					return { key: b.key, kind: b.kind, f: b.f, sec: b.sec.level, broken: !!b.broken, from: b.from, to: b.to, pre: !!b.cd,
						text: level != null && b.cd ? b.cd.text.slice(b.from, b.to) : undefined,
						rf: b.rf != null ? b.rf + 1 : null, rt: b.rt != null ? b.rt : null, headNote: !!b.headNote,
						steps: b.steps.map(function (s) {
							var o = { type: s.type, f: s.f, into: s.into ? s.into.key : null, cand: s.cand ? s.cand.map(function (c) { return c.key; }) : null,
								aux: s.aux, gi: s.cd ? s.cd.gi : null, off: s.type === 'fn' ? s.off : null,
								code: s.cd && s.f && s.off != null ? s.cd.text.slice(s.off, s.off + s.f.length) : null };
							if (s.type === 'lines' || s.type === 'block') {
								o.via = s.via;
								o.note = true;
								o.split = s.split;
								o.auxCall = s.auxCall;
								if (s.type === 'lines') { o.l0 = s.la; o.l1 = s.lb; } else { o.block = s.note.k; o.n = s.note.n; o.u = s.note.u || null; }
								if (level != null) o.text = spanText(s);
							}
							if (s.type === 'def') o.def = s.df;
							if (s.type === 'rows') {
								o.r0 = s.r0 + 1;
								o.r1 = s.r1 + 1;
								o.auto = s.auto;
								o.note = !!s.note;
								o.auxCall = s.auxCall;
								o.elems = s.elems.slice();
								o.split = s.split;
								if (level != null) o.text = rowText(s.tab.rows[s.r0]);
							}
							return o;
						}) };
				});
			},
			// 크기 — 몸 수(함수 몸은 코드 블록 안 preBodies·신택스 표 tableBodies로도), 걸음 수(종류별 fnSteps·callSteps·rowsSteps·
			// linesSteps·blockSteps·defSteps(정의 걸음), 신택스 표의 줄 범위 걸음은 호출 있음 rowsCall·없음 rowsPlain·걸음 설명 rowsNote·자동 rowsAuto·나눔
			// rowsSplit, 범위 걸음이 실은 호출 carried), 머리 설명이 달린 몸 수(headNotes), 걸음 설명 수(notes)
			stat: function () {
				var d = stepData(), o = { fnBodies: 0, secBodies: 0, preBodies: 0, tableBodies: 0, steps: 0, fnSteps: 0, callSteps: 0, rowsSteps: 0,
					linesSteps: 0, blockSteps: 0, defSteps: 0, carried: 0, headNotes: 0,
					rowsCall: 0, rowsPlain: 0, rowsNote: 0, rowsAuto: 0, rowsSplit: 0, auxSteps: 0, withSteps: 0, broken: d.info.broken,
					overlap: d.info.overlap, ambCode: d.amb.code, ambSec: d.amb.sec, notes: d.notes, multiDef: {}, ambFns: {} };
				d.bodies.forEach(function (b) {
					o[b.kind === 'fn' ? 'fnBodies' : 'secBodies']++;
					if (b.kind === 'fn') o[b.cd ? 'preBodies' : 'tableBodies']++;
					if (b.headNote) o.headNotes++;
					o.steps += b.steps.length;
					if (b.steps.length) o.withSteps++;
					b.steps.forEach(function (s) {
						o[s.type + 'Steps']++;
						if (s.aux) o.auxSteps++;
						if ((s.type === 'lines' || s.type === 'block') && s.via) o.carried++;
						if (s.type !== 'rows') return;
						o[s.f ? 'rowsCall' : 'rowsPlain']++;
						o[s.note ? 'rowsNote' : 'rowsAuto']++;
						if (s.split) o.rowsSplit++;
					});
				});
				d.fnOf.forEach(function (l, f) { if (l.length > 1) o.multiDef[f] = l.map(function (b) { return b.key; }); });
				G.fns.forEach(function (l, f) { if (l.length > 1) o.ambFns[f] = l.map(function (n) { return n.level; }); });
				return o;
			},
			// 걸음 규칙 위반 — 걸음 설명의 대상을 못 찾음(notFound)·표 밖(outOfTable)·코드 블록 밖(outOfPre)·겹침(overlap)·한 몸 밖이거나
			// 몸에 일부만 걸침(outsideBody)·호출이 여럿(multiCall — 본문 문장으로만 대응한 함수까지 센 판정이라 build의 검사보다 넓음)·블록
			// 안에 함수 정의(defInBlock)·한 몸에 머리 설명 둘(dupHead)·함수 머리의 정의가 그 절에 여럿(ambiguousHead), 신택스 표의 줄 범위
			// 걸음이 몸 밖이거나(outOfBody) 서로 겹침(overlapStep — 같은 줄을 호출마다 나눈 걸음끼리는 제외), 걸음 줄들에 든 호출 수가 그
			// 줄들의 걸음이 싣는 호출 수와 다름(callCount — 한 걸음에 호출 둘 이상이나 빠진 호출), 몸에서 걸음이 싣지 못한 호출(lostCall —
			// 몸마다, 그리고 body '*'는 모든 몸의 걸음이 실은 코드 호출 수와 문서의 코드 호출 수가 다름), 출발점 목록(window.KR_STARTS)의
			// 절을 못 찾거나(startMissing) 그 절에서 시작할 걸음이 없음(startEmpty). splits는 한 줄에 호출이 여럿이라 호출마다 나눈 자동
			// 걸음(위반 아님).
			check: function () {
				var d = stepData(), out = d.viol.slice(), rowsOfCall = new Map(), carried = 0;
				d.bodies.forEach(function (b) { b.steps.forEach(function (s) { if (s.f) carried++; }); });
				if (carried !== G.calls.length) out.push({ kind: 'lostCall', body: '*', calls: G.calls.length, inSteps: carried });
				var ST = window.KR_STARTS, nStarts = 0;
				(Array.isArray(ST) ? ST : []).forEach(function (tp) {
					(tp.items || []).forEach(function (it) {
						nStarts++;
						var node = G.byId.get(it.hid);
						if (!node) out.push({ kind: 'startMissing', sec: it.sec });
						else if (!walkable(node)) out.push({ kind: 'startEmpty', sec: it.sec });
					});
				});
				G.calls.forEach(function (c) {
					if (c.cd.grp.tagName !== 'TABLE') return;
					if (!rowsOfCall.has(c.cd.grp)) rowsOfCall.set(c.cd.grp, []);
					rowsOfCall.get(c.cd.grp).push(rowOf(c.cd.el));
				});
				d.bodies.forEach(function (b) {
					if (b.kind !== 'fn' || b.cd) return;
					var prev = null, cr = rowsOfCall.get(b.grp) || [];
					b.steps.forEach(function (s) {
						if (s.type !== 'rows') return;
						var nm = b.key + ' r' + (s.r0 + 1) + '-' + (s.r1 + 1);
						if (s.r0 < b.rf || s.r1 >= b.rt || s.r1 < s.r0) out.push({ kind: 'outOfBody', step: nm });
						if (prev && s.r0 <= prev.r1 && !(s.split && prev.r0 === s.r0 && prev.r1 === s.r1)) out.push({ kind: 'overlapStep', step: nm });
						var have = cr.filter(function (r) { return r >= s.r0 && r <= s.r1; }).length, want = s.split ? s.split.n : s.f ? 1 : 0;
						if (have !== want) out.push({ kind: 'callCount', step: nm, calls: have, steps: want });
						prev = s;
					});
				});
				return { violations: out, splits: d.splits.slice(), notes: d.notes, starts: nStarts };
			},
			state: stepState,
			start: function (level) { stepStart(level); return stepState(); },
			resume: function () { stepResume(null); return stepState(); },
			click: function (level) { stepClick(level); return stepState(); },
			// 제목 옆 따라가기 단추가 달린 절 번호(아직 달지 않았으면 null), now면 기다리지 않고 바로 단다
			heads: function (now) {
				if (now) attachHeads();
				return heads ? heads.map(function (x) { return x.getAttribute('data-kr-step'); }) : null;
			},
			next: function () { return doNext(); },
			over: function () { return doOver(); },
			into: function () { return doInto(); },
			out: function () { return doOut(); },
			back: function () { return doBack(); },
			pick: function (k) { return doPick(k); },
			crumb: function (k) { return doCrumb(k); },
			stop: function () { return stepStop(); },
			// 출발점 목록 — true면 열고 false면 닫은 뒤, 지금 목록(열림·이어서·주제·출발점·지금 절 단추)을 돌려준다
			starts: function (open) {
				if (open === true) openStarts();
				else if (open === false) closeStarts();
				return startsState();
			}
		};
		stat.state = function () {
			return { on: on, narrow: narrow, pinned: pinned, hold: hold, folded: folded, showRef: showRef, showAux: showAux, graph: graph, depth: depth,
				root: G && rootIdx >= 0 ? G.nodes[rootIdx].level : null };
		};
		if (readFlag(STORE_KEY, false)) setOn(true, true);
		initHeads();
	}

	init();
})();

/* 넓은 요소 가두기 — 레이아웃 뷰포트의 오른쪽 끝을 넘는 표·코드 블록·수식 블록을 그 자리에서 가로로 스크롤되는 상자로 만든다
 * (코덱 공용).
 *
 * 이유: 넘는 요소가 하나라도 있으면 문서 전체가 옆으로 스크롤되고, 휴대폰은 그 폭까지 화면에 맞춰 더 줄여 보여 오른쪽에 빈
 *   자리가 생긴다(position: fixed의 기준 폭도 그만큼 넓어져 버튼 줄이 오른쪽으로 밀림).
 * 방법: 넘는 요소의 폭과 줄바꿈은 그대로 두고 최대 폭만 뷰포트 오른쪽 끝(EDGE 안쪽)까지로 묶어, 나머지는 상자 안에서 스크롤한다.
 *   표는 display: block으로 바꾸므로 지금 폭을 width로 적어 칸 나눔이 바뀌지 않게 한다. 값은 CSS 변수(--kr-wide-w·
 *   --kr-wide-max)로 주고 규칙은 bilingual.css의 .kr-wide(@media screen)라 인쇄에는 걸리지 않는다. 넘지 않는 요소는 건드리지
 *   않는다.
 * 대상은 가장 바깥의 table·pre·수식 블록(mjx-container[display="true"])이고, 장치 자신과 목차, 이미 가로 스크롤 상자 안에 든
 *   것은 뺀다. 다시 재는 때 — 처음, load, MathJax 조판 끝, 창 크기 변화, 한/영 전환(kr-lang), 접힌 장 펴기(.section-toggle 누름).
 * 확인용으로 window.KR_WIDE에 가둔 요소 수(count)와 마지막에 걸린 시간(ms)을 둔다.
 */
(function () {
	'use strict';
	var doc = document, de = doc.documentElement, body = doc.body;
	if (!body) return;

	var EDGE = 4;  // 뷰포트 오른쪽 끝 여백
	var SEL = 'table, pre, mjx-container[display="true"]';
	var SKIP = '#toc, #kr-bar, #kr-find, #kr-bi-layer, #kr-def-layer, #kr-callh, #kr-step, #kr-st-starts, #kr-st-hl, #kr-cm-layer, #kr-cm-pop, #kr-cm-zoom';
	var marked = [], timer = 0;
	var stat = window.KR_WIDE = { count: 0, ms: 0 };

	// 조상 가운데 가로 넘침을 이미 가두는 상자가 있는가
	function clipped(e) {
		for (var p = e.parentElement; p && p !== body; p = p.parentElement) {
			if (getComputedStyle(p).overflowX !== 'visible') return true;
		}
		return false;
	}

	function fit() {
		timer = 0;
		var t0 = performance.now(), i, e, r;
		for (i = 0; i < marked.length; i++) {
			e = marked[i];
			e.classList.remove('kr-wide');
			e.style.removeProperty('--kr-wide-w');
			e.style.removeProperty('--kr-wide-max');
			if (!e.getAttribute('style')) e.removeAttribute('style');
		}
		marked = [];
		var lim = de.clientWidth - EDGE, sx = window.pageXOffset, list = doc.querySelectorAll(SEL), hit = [];
		for (i = 0; i < list.length; i++) {
			e = list[i];
			r = e.getBoundingClientRect();
			if (!r.width || r.right + sx <= lim + 0.5) continue;
			if (e.parentElement.closest(SEL) || e.closest(SKIP) || clipped(e)) continue;
			hit.push({ e: e, left: r.left + sx, w: r.width });
		}
		for (i = 0; i < hit.length; i++) {
			e = hit[i].e;
			e.style.setProperty('--kr-wide-max', Math.max(0, Math.floor(lim - hit[i].left)) + 'px');
			if (e.tagName === 'TABLE') e.style.setProperty('--kr-wide-w', hit[i].w + 'px');
			e.classList.add('kr-wide');
			marked.push(e);
		}
		stat.count = marked.length;
		stat.ms = Math.round(performance.now() - t0);
	}

	function later(ms) {
		clearTimeout(timer);
		timer = setTimeout(fit, ms);
	}

	fit();
	window.addEventListener('load', function () {
		fit();
		var mj = window.MathJax;
		if (mj && mj.startup && mj.startup.promise) mj.startup.promise.then(function () { later(0); });
	});
	window.addEventListener('resize', function () { later(150); });
	doc.addEventListener('kr-lang', function () { later(0); });
	doc.addEventListener('click', function (e) {
		if (e.target && e.target.closest && e.target.closest('.section-toggle')) later(0);
	});
})();

/* 보이는 화면 따라가기 — 버튼 줄(#kr-bar)과 찾기 막대(#kr-find)를 보이는 화면(visual viewport)의 오른쪽 위에, 확대 배율과
 * 관계없이 일정한 크기로 둔다(코덱 공용).
 *
 * 휴대폰은 고정 폭 레이아웃(viewport meta width=880)을 화면에 맞춰 줄여 보이고, 사용자가 확대해 옆으로 옮기면 보이는 화면이
 *   레이아웃 뷰포트 안에서 움직인다. position: fixed는 레이아웃 뷰포트 기준이라 그대로 두면 단추가 줄어 보이거나 화면 밖으로
 *   나간다. 그래서 visualViewport의 배율 s(scale — CSS px 하나가 화면에서 차지하는 크기, 레이아웃을 화면에 맞춘 처음 배율도
 *   들어 있음), 위치(offsetLeft·offsetTop — 레이아웃 뷰포트 기준), 폭(width — CSS px)으로 transform을 준다. 원점은 오른쪽 위이고
 *   scale(1/s)로 CSS에 적은 크기가 화면에서 그대로 보이게 하며, translate로 CSS의 right·top 여백이 보이는 화면 오른쪽 위에서
 *   화면 크기로 잰 값이 되게 한다. 최대 폭(CSS의 100vw − 28px)도 보이는 화면 폭(width × s) − 28px로 다시 정한다(버튼이 한 줄에
 *   들지 않을 때 오른쪽 끝을 맞춰 줄을 넘기는 폭).
 * 배율 1·위치 0이면(데스크톱 — 브라우저 확대 Ctrl +는 배율을 바꾸지 않음) transform·최대 폭을 걷어 CSS 그대로 둔다.
 * 찾기 막대의 top은 찾기 장치가 버튼 줄의 변환 전 아래 끝(bottom)으로 정하고 이 장치의 sync로 같은 식의 변환을 받는다. 보이는
 *   화면이 바뀌면 버튼 줄을 옮긴 뒤 문서에 kr-view 이벤트를 보내 찾기 막대가 top을 다시 정하게 한다.
 * window.KR_VIEW — scale(): 지금 쓰는 배율(따라가지 않으면 1), bottom(el): el의 변환 전 아래 끝(CSS top + 화면 크기의 높이),
 *   sync(el): el 하나를 지금 보이는 화면에 맞춤.
 */
(function () {
	'use strict';
	var vv = window.visualViewport, doc = document;
	if (!vv) return;

	var SIDE = 28;  // 최대 폭에서 빼는 좌우 여백 합(bilingual.css의 calc(100vw - 28px)와 같음)
	var s = 1, on = false, raf = 0;

	function following() {
		return !(Math.abs(vv.scale - 1) < 1e-3 && Math.abs(vv.offsetLeft) < 0.5 && Math.abs(vv.offsetTop) < 0.5);
	}

	function sync(el) {
		if (!el || !el.isConnected) return;
		var st = el.style;
		if (!on) {
			if (el._krView) {
				st.transform = '';
				st.transformOrigin = '';
				st.maxWidth = '';
				el._krView = null;
			}
			return;
		}
		var cur = el._krView || { x: 0, y: 0 };
		st.maxWidth = Math.max(0, vv.width * s - SIDE) + 'px';
		var cs = getComputedStyle(el), r = el.getBoundingClientRect();
		// 변환 전 오른쪽 위 꼭짓점 = 지금 꼭짓점 − 지금 이동량(원점이 오른쪽 위라 배율은 이 점을 옮기지 않음)
		var x = vv.offsetLeft + vv.width - parseFloat(cs.right) / s - (r.right - cur.x);
		var y = vv.offsetTop + parseFloat(cs.top) / s - (r.top - cur.y);
		st.transformOrigin = '100% 0';
		st.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + (1 / s) + ')';
		el._krView = { x: x, y: y };
	}

	function update() {
		raf = 0;
		on = following();
		s = on ? vv.scale : 1;
		sync(doc.getElementById('kr-bar'));
		doc.dispatchEvent(new CustomEvent('kr-view', { detail: { scale: s } }));
		sync(doc.getElementById('kr-find'));
	}

	function schedule() {
		if (!raf) raf = requestAnimationFrame(update);
	}

	window.KR_VIEW = {
		scale: function () { return s; },
		bottom: function (el) { return parseFloat(getComputedStyle(el).top) + el.getBoundingClientRect().height * s; },
		sync: sync
	};
	vv.addEventListener('resize', schedule);
	vv.addEventListener('scroll', schedule);
	window.addEventListener('resize', schedule);
	update();
})();
