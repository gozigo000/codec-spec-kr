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
 */
(function () {
	'use strict';
	var EN = window.KR_EN;
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!EN || !body || !doc.createRange) return;

	var STORE_KEY = 'kr-bilingual';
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
					list.push({ id: id, node: open, el: null, range: r, target: host });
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
			if (layer.contains(cand[i]) || cand[i].closest('#kr-def-layer')) continue;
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
		body.appendChild(layer);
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

	function setOn(v) {
		on = v;
		btn.setAttribute('aria-pressed', v ? 'true' : 'false');
		writeStore(v);
		if (v) connect(); else disconnect();
	}

	function init() {
		btn = doc.createElement('button');
		btn.type = 'button';
		btn.id = 'kr-bi-toggle';
		btn.setAttribute('aria-pressed', 'false');
		btn.title = '영문 병기 — 한글 문단 옆에 영문 원문을 보입니다';
		btn.innerHTML = '영문 병기<span class="kr-bi-mode">가리키면 표시</span>';
		btn.addEventListener('click', function () { setOn(!on); });
		body.appendChild(btn);
		doc.addEventListener('pointermove', onPointerMove, { passive: true });
		doc.addEventListener('click', onClick);
		doc.addEventListener('keydown', onKey);
		doc.addEventListener('kr-def-open', function () { defOpen = true; hidePop(); });
		doc.addEventListener('kr-def-close', function () { defOpen = false; });
		if (readStore()) setOn(true);
	}

	init();
})();

/* 식별자 색 — 번역된 단위 안의 변수·상수·함수·신택스 요소 이름을 코드 블록의 식별자와 같은 색으로 칠한다.
 *
 * 식별자로 보는 낱말
 *   꼴   밑줄이 있거나(film_grain_params_present, OBU_MSDO), 소문자 뒤에 대문자가 오거나(isCompound),
 *        대문자가 둘 이상이면서 소문자가 섞였거나(NumSamples, OutY), 소문자와 숫자가 섞인 낱말(w8, x64).
 *   코드 그 밖의 낱말(count, idx, NONE …)은 이 문서의 코드 블록에 식별자로 나오는 것만. 단 번역문이 영어로
 *        둔 용어의 낱말(window.KR_KEEP — spec_kr.py build가 용어집에서 뽑아 영문 데이터 파일에 적음)은 뺀다
 *        (mode info의 mode, atlas segment의 segment 등).
 * 영어로 둔 용어(film grain, temporal unit …)와 약어(OBU, TIP …)는 칠하지 않는다.
 * CSS Custom Highlight API(`CSS.highlights`)로 칠한다 — 글자 구간(Range)에 색만 입히므로 본문 DOM과 배치가
 * 그대로다. 색은 bilingual.css의 `::highlight(kr-ident)`. 링크 글자와 Note 머리(.marker)는 제 색을 두려고 뺀다.
 * 이 API가 없는 브라우저에서는 칠하지 않는다.
 */
(function () {
	'use strict';
	var doc = document, body = doc.body;
	if (!body || !window.CSS || !CSS.highlights || typeof Highlight !== 'function') return;

	var WORD = /[A-Za-z0-9_]+/g;  // 숫자로 시작하는 토막(8x8, 64x64)은 낱말로 보지 않는다
	var SHAPE = /_|[a-z][A-Z]|[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*[A-Z]|[A-Z]{2,}[a-z]|[a-z][0-9]|[0-9][a-z]/;
	var SKIP = 'a, .marker, script, style';
	var hl = new Highlight();

	// 코드 블록의 식별자(<c- n>·<c- nf>·<c- vi> 등 이름 계열 토큰)
	var codeNames = new Set(), toks = doc.querySelectorAll('pre.highlight > *'), i, k;
	for (i = 0; i < toks.length; i++) {
		var el = toks[i];
		if (el.localName !== 'c-') continue;
		for (k = 0; k < el.attributes.length; k++) {
			var an = el.attributes[k].name;
			if (an.charAt(0) === 'n' || an.charAt(0) === 'v') { codeNames.add(el.textContent); break; }
		}
	}
	var keep = new Set(window.KR_KEEP || []);

	function isIdent(w) {
		if (SHAPE.test(w)) return true;
		return codeNames.has(w) && !keep.has(w);
	}

	function paintText(t) {
		var p = t.parentNode;
		if (!p || p.nodeType !== 1 || p.closest(SKIP)) return;
		var s = t.data, m, r;
		WORD.lastIndex = 0;
		while ((m = WORD.exec(s))) {
			if (!/^[A-Za-z_]/.test(m[0]) || !isIdent(m[0])) continue;
			r = doc.createRange();
			r.setStart(t, m.index);
			r.setEnd(t, m.index + m[0].length);
			hl.add(r);
		}
	}

	function paintElement(el) {
		var w = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), t;
		while ((t = w.nextNode())) paintText(t);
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

	var els = doc.querySelectorAll('[data-kr-u]');
	for (i = 0; i < els.length; i++) paintElement(els[i]);
	var cw = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT, null), c, open = null;
	while ((c = cw.nextNode())) {
		if (c.data.lastIndexOf('kr-u:', 0) === 0) open = c;
		else if (c.data === '/kr-u' && open) { paintBetween(open, c); open = null; }
	}
	CSS.highlights.set('kr-ident', hl);
	// 식별자 정의 팝업이 복제한 번역 단위를 같은 규칙으로 칠할 때 쓴다.
	window.KR_IDENT = { isIdent: isIdent, highlight: hl, skip: SKIP };
})();

/* 목차 접기 — 하위 항목이 있는 목차 줄의 번호 왼쪽에 접기 단추를 달아 하위 목차를 접고 편다.
 *
 * 처음 상태는 window.KR_TOC_FOLD = { sections: [장 번호…], from: 장 번호 }가 정한다(spec_kr.py build가 config.json의
 * toc_fold를 영문 데이터 파일에 적음) — sections의 장과, from부터 그 뒤의 최상위 항목이 접힌 채 열린다.
 * 사람이 접거나 편 상태는 localStorage에 기억하며 처음 상태보다 앞선다. 접힌 항목 안의 절로 이동하면
 * (목차·본문 링크, 주소의 #위치) 그 절까지 가는 길의 항목을 편다. 단추는 줄 위에 떠 있어 목차 글자의 자리는
 * 그대로다. 인쇄 때는 단추를 숨기고 전부 편다(bilingual.css).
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

	var items = toc.querySelectorAll('li'), byHref = {};
	for (i = 0; i < items.length; i++) {
		var li = items[i], a = childLink(li), href = a && a.getAttribute('href');
		if (href) byHref[href] = li;
		if (!childList(li) || !href) continue;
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
	}
	window.addEventListener('hashchange', function () { reveal(location.hash); });
	reveal(location.hash);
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
 * 표시 — 마우스가 색인된 식별자 위에 있을 때만 그 낱말에 옅은 바탕(CSS Custom Highlight kr-def-hot, 색은 bilingual.css)을
 *   깔고 커서를 손가락으로 바꾼다. 늘 붙는 밑줄 장식은 두지 않는다 — 번역문 한 줄에 정의 있는 식별자가 대여섯 개씩 나와
 *   장식이 문단을 덮고, 이름 속 밑줄 문자(UV_CFL_PRED의 _)와 겹쳐 이름을 잘못 읽게 하며, 식별자는 이미 식별자 색으로
 *   구별된다. 커서는 그 글자를 품은 요소의 inline cursor를 잠시 바꾸고 되돌린다(cursor는 배치에 영향이 없고, 문서 뿌리에
 *   걸면 문서 전체의 스타일 재계산이 길어 글자의 부모에만 건다).
 * 같은 모습 — 정의 블록 요소를 cloneNode로 복제해 넣는다. 원본 스타일시트가 6장 내용에 거는 규칙은 조상으로 body만
 *   요구하므로(팝업은 body 끝의 층 안에 있음) 글꼴·표 줄무늬·테두리·코드 글꼴·링크 색이 그대로 나온다. 내용 폭은 6장
 *   본문 칼럼 폭과 같게 두어 줄바꿈도 같다(화면이 좁으면 줄이고, 넘치는 표는 팝업 안에서 가로로 스크롤). 복제본은 id를
 *   걷고(중복 방지), 번역 단위 표지(data-kr-u 속성, kr-u 주석)도 걷어 영문 병기 장치가 단위로 보지 않게 한다. 번역된 단위
 *   였던 부분은 걷기 전에 식별자 색(window.KR_IDENT)을 본문과 같은 규칙으로 칠한다.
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
 * 확인용으로 window.KR_DEF에 색인 크기(이름·블록·3장 상수 행 수)·구축 시간과 이름 조회 has(name)를 둔다.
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
	var IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
	var WORD_CH = /[A-Za-z0-9_]/;
	var CONST_HEAD = /^([A-Z][A-Z0-9_]*)(?![A-Za-z0-9_])/;  // 이름 칸 글자의 앞머리 대문자 상수(NONE (this block …) → NONE)
	var CONST_ALL = /^[A-Z][A-Z0-9]*_[A-Z0-9_]*$/;          // 칸 전체가 밑줄 든 대문자 상수
	// 누르거나 가리켜도 식별자로 보지 않는 곳 — 링크·조작부·목차·영문 병기 상자·다른 떠 있는 상자·팝업 머리줄
	var IGNORE = 'a, button, input, select, textarea, summary, label, #toc, #kr-bi-toggle, #kr-bi-layer, ' +
		'.dfn-panel, .ref-hint, .table-modal-overlay, .kr-def-head';
	var KI = window.KR_IDENT || null;  // 식별자 색 장치(없는 브라우저에서는 복제본을 칠하지 않음)
	var HL = !!(window.CSS && CSS.highlights && typeof Highlight === 'function');

	var index = null;            // 이름 → [정의 블록 {head, els, names, row(3장 상수 행일 때)}]
	var starts = new Map();      // 정의 문단·3장 이름 칸 → 그 자리가 정의하는 이름들
	var stat = { names: 0, blocks: 0, symbols: 0, buildMs: 0 };
	var hlHot = null, hotRange = null;
	var layer = null, pop = null, scroller = null, nameEl = null, countEl = null, goEl = null, backBtn = null;
	var cur = null, anchor = null, stack = [], cloneRanges = [];
	var hoverEl = null, hoverPrev = '', hoverHad = false, moveFrame = 0, lastMove = null;
	var flashTimer = 0, flashed = [];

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

	function tableNames(t, block) {
		var hr = (t.tHead && t.tHead.rows[0]) || t.rows[0];
		if (!hr) return;
		var heads = [], nameCols = [], i, k;
		for (i = 0; i < hr.cells.length; i++) {
			heads.push(cellText(hr.cells[i]));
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
					if (/^(symbol\s+)?name\b/i.test(cellText(hr.cells[k]))) { col = k; break; }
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

	function build() {
		if (index) return;
		var t0 = performance.now();
		index = new Map();
		var blocks = stat.symbols = symbolRows();  // 3장이 6장보다 앞이므로 먼저 색인해 이름별 블록이 문서 순서로 놓이게 한다
		var els = chapterBlocks(CHAPTER), head = null, block = null, free = null, tables = [];
		for (var i = 0; i < els.length; i++) {
			var el = els[i], tag = el.tagName;
			if (/^H[1-6]$/.test(tag)) { head = el; block = null; free = null; continue; }
			if (tag === 'BUTTON' || tag === 'SCRIPT' || tag === 'STYLE' || el.classList.contains('back-to-toc-wrapper')) continue;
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

	// 텍스트 노드의 식별자를 식별자 색 장치와 같은 규칙으로 칠한다 — 등록한 Range를 cloneRanges에 모아 닫을 때 뗀다.
	function paintText(t) {
		var p = t.parentNode;
		if (!p || p.nodeType !== 1 || p.closest(KI.skip)) return;
		var s = t.data, re = /[A-Za-z0-9_]+/g, m;
		while ((m = re.exec(s))) {
			var w = m[0];
			if (!/^[A-Za-z_]/.test(w) || !KI.isIdent(w)) continue;
			var r = doc.createRange();
			r.setStart(t, m.index);
			r.setEnd(t, m.index + w.length);
			KI.highlight.add(r);
			cloneRanges.push(r);
		}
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

	function selecting() {
		var sel = window.getSelection && window.getSelection();
		return !!(sel && !sel.isCollapsed && String(sel));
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

	// 6장 본문 칼럼 폭 — 정의 블록 요소의 폭(접혀 보이지 않으면 body 내용 폭)
	function columnWidth(d) {
		for (var i = 0; i < d.els.length; i++) {
			var w = d.els[i].getBoundingClientRect().width;
			if (w) return w;
		}
		var bs = getComputedStyle(body);
		return body.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
	}

	// 복제본에서 id·번역 단위 표지를 걷는다 — 걷기 전에 번역 단위였던 글자를 본문과 같은 규칙으로 칠함
	function cleanClone(box) {
		if (KI) eachUnitText(box, paintText);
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

	function clearClones() {
		for (var i = 0; i < cloneRanges.length; i++) KI.highlight.delete(cloneRanges[i]);
		cloneRanges = [];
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
			var d = defs[i];
			var item = doc.createElement('div');
			item.className = 'kr-def-item';
			var src = doc.createElement('div');
			src.className = 'kr-def-src';
			var a = doc.createElement('a');
			a.href = '#' + headId(d);
			a.textContent = headText(d);
			src.appendChild(a);
			if (defs.length > 1) {
				var j = doc.createElement('a');
				j.className = 'kr-def-jump';
				j.href = a.href;
				j.setAttribute('data-i', String(i));
				j.textContent = '정의로 이동';
				src.appendChild(j);
			}
			item.appendChild(src);
			var content = doc.createElement('div');
			content.className = 'kr-def-content';
			content.style.width = w + 'px';
			if (d.row) content.appendChild(rowTable(d));
			else for (var k = 0; k < d.els.length; k++) content.appendChild(d.els[k].cloneNode(true));
			item.appendChild(content);
			scroller.appendChild(item);
			cleanClone(content);
		}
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

	function show(name, rect) {
		ensurePop();
		var was = isOpen();
		stack = [];
		anchor = { left: rect.left + window.pageXOffset, top: rect.top + window.pageYOffset, bottom: rect.bottom + window.pageYOffset };
		pop.style.visibility = 'hidden';
		if (!was) body.appendChild(layer);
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

	// 문서 캡처 단계 — 영문 병기(문서 거품 단계)보다 먼저 보고 맡은 클릭에 krDef 표지를 단다.
	function onClick(e) {
		if (e.button !== 0 || e.detail > 1) return;
		var t = e.target;
		if (!t || t.nodeType !== 1) return;
		var open = isOpen(), inPop = open && pop.contains(t);
		if (inPop && t.closest('a, button, .kr-def-head')) return;  // 팝업의 조작부·링크는 팝업이 처리
		if (selecting()) return;                                     // 글자를 끌어 고름
		var h = t.closest(IGNORE) ? null : hitWord(e.clientX, e.clientY);
		if (h && !inPop && isDefSite(h)) h = null;
		if (h) {
			e.krDef = true;
			if (!inPop) show(h.word, h.rect);
			else if (h.word !== cur.name) go(h.word);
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
		window.KR_DEF = stat;
	}

	doc.addEventListener('click', onClick, true);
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
	if (doc.readyState === 'complete') idle(); else window.addEventListener('load', idle);
})();
