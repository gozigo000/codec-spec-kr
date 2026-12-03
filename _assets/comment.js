/* 코멘트 — 스펙 본문 옆에 그 대목의 기능·의미·동작을 풀어 적은 글과 참고 그림을 보인다(코덱 공용).
 *
 * 입력은 window.KR_CM = { items: [{ sec, hid, title, k, n, u, html }] }이다. spec_kr.py build가 코덱 폴더의 코멘트 원천
 *   (comments/*.md)으로 산출 파일 옆 `{산출 이름}.cm.js`를 쓴다. 데이터가 없으면 아무것도 하지 않는다(버튼도 없음).
 * 대상 찾기 — 항목은 절 제목 id(hid)와 대상(k·n·u)으로 본문의 한 대목을 가리킨다. 주소 규칙은 길잡이와 함께 쓰는
 *   window.KR_ADDR(bilingual.js 대목 주소 머리 주석)이 정하고 comments_kr.py와 같다. 대상은 처음 켤 때 한 번 찾는다.
 * 보이기 — 화면 오른쪽 위 버튼 줄(#kr-bar)의 "코멘트" 버튼으로 켜고 끈다(상태는 localStorage에 기억).
 *   본문 칼럼 오른쪽 여백이 SIDE_MIN 이상이면 대상 옆 여백에 상자를 문서 좌표로 둔다(층 #kr-cm-layer, 흐름 밖이라 본문의
 *   자리와 크기는 그대로). 상자는 대상 위 끝에 맞추되 앞 상자·칼럼 밖으로 나온 요소(넓은 표·코드 등)를 피해 아래로 밀리고,
 *   밀리면 대상에서 상자까지 점선을 긋는다. 너무 멀리 밀릴 자리면 그 항목만 표지로 둔다. 다 펼친 상자가 다음 코멘트의
 *   자리(다음 대상의 위 끝)를 넘을 때만 그 자리 앞까지 접고(FOLD_LINES줄보다 작게는 접지 않음) "펼치기"로 편다 — 편 상자는
 *   뒤 상자를 아래로 민다. 넘지 않으면 접기 단추 없이 다 보인다. 대상에는 칼럼 오른쪽 끝에 가는 띠를 긋고, 상자를
 *   가리키면 대상을 테두리로 보인다.
 *   여백이 좁으면(좁은 창·휴대폰) 대상의 오른쪽에 작은 반투명 표지를 두고, 누르면 떠 있는 상자를 연다. 휴대폰처럼 화면을 줄여 보는
 *   동안은 떠 있는 상자를 보이는 화면(visual viewport) 위쪽에 일정한 글자 크기로 둔다(window.KR_VIEW.sync).
 *   상자 밖을 누르거나 Esc·닫기 단추로 닫는다. 데스크톱에서는 그림을 누르면 크게 보인다.
 * 표 — 글 속 표(.kr-cm-table 그릇 안의 table)는 상자 폭에 맞춰 그리고, 상자보다 넓으면 그릇 안에서 가로로 스크롤한다. 넓은
 *   표에만 kr-cm-table-wide를 달고(배치할 때·떠 있는 상자를 놓을 때 잼), 데스크톱에서 그 표를 누르면 그림 크게 보기와 같은 층에
 *   표를 복제해 크게 보인다(층의 빈 곳을 누르거나 Esc로 닫음). 표 안 식별자를 누른 클릭(정의 팝업이 맡음 — krDef 표지)·링크·
 *   글자 고르기·더블클릭은 크게 보기를 열지 않는다. 표 안 글자도 상자 글과 같이 식별자 색을 칠하고 정의 팝업이 뜬다.
 * 길잡이와의 관계 — 길잡이(guide.js)가 단계로 옮겨 갈 때 데스크톱(여백 상자를 둘 폭)이면 이 장치를 켜도록 window.KR_CM.ctl
 *   (on()·side()·show())을 둔다. show()는 버튼을 누른 것과 같이 켜고 기억한다(오른쪽 여백 규약의 kr-margin-on을 보냄). 떠 있는
 *   상자는 길잡이 띠(window.KR_GUIDE.reserve()가 돌려주는 화면 아래 높이)를 가리지 않게 높이를 줄이고, 띠가 나타나고 사라지면
 *   (kr-guide-bar) 다시 놓는다.
 * 다른 장치와의 관계
 *   오른쪽 여백 — 영문 병기·호출 관계와 같은 여백을 쓴다(규약은 bilingual.js 영문 병기 머리 주석). 영문 병기와는 함께
 *     켜지지 않고 호출 관계와는 함께 켜진다. 켤 때 kr-margin-on(detail.by = 'cm')을 보내 영문 병기가 스스로 물러나게 하고,
 *     영문 병기의 kr-margin-on('bi')을 받으면 끈다. 호출 관계 패널은 코멘트 층(여백 상자·표지)보다 위에 뜨고(겹치는
 *     자리에서는 패널이 상자를 가림 — 상자 자리는 패널을 피하지 않음), 떠 있는 상자·그림 크게 보기는 패널보다 위에 뜬다.
 *     영문 병기가 한/영 전환의 영어 상태에서 쉬는 동안 코멘트를 켜면 영문 병기는 그 이벤트로 되살릴 상태를 지우므로, 한글로
 *     돌아와도 되살아나지 않는다.
 *   한/영 전환 — 코멘트는 어느 상태에서도 동작한다. 상자 글의 식별자는 window.KR_IDENT로 본문과 같은 색을 칠하고, 전환으로
 *     본문 칠이 다시 될 때 함께 다시 칠한다. 한/영 전환은 위치 기준 블록을 고를 때 코멘트 층·상자를 건너뛴다.
 *   식별자 찾기·호출 관계·넓은 요소 가두기 — 코멘트 층·상자를 건너뛴다(찾기는 상자 글을 세지 않고, 상자 안 더블클릭으로
 *     열리지 않음). 상자 글은 해설이라 본문 출현·절 링크로 세면 코멘트를 켜고 끔에 따라 결과가 달라진다.
 *   식별자 정의 팝업 — 상자 안 식별자를 누르면 뜬다(팝업이 떠 있는 상자 위에 놓임). 팝업이 열린 동안(kr-def-open ~
 *     kr-def-close)은 팝업 안을 누르거나 Esc를 눌러도 떠 있는 상자를 닫지 않는다(Esc는 팝업이 먼저 받음).
 * 확인용으로 window.KR_CM.stat에 항목 수·찾은 수·방식(side·mark)·상자 수·접힌 상자 수·표지 수·마지막 배치 시간을 둔다.
 */
(function () {
	'use strict';
	var CM = window.KR_CM;
	var doc = document, body = doc.body, de = doc.documentElement;
	if (!CM || !CM.items || !CM.items.length || !body) return;
	// 층·떠 있는 상자·그림 크게 보기를 넣고 빼는 그릇 — body에 바로 넣고 빼면 문서 전체의 스타일을 다시 계산한다(bilingual.js의
	// window.KR_UI 머리 주석). bilingual.js가 없는 화면에서는 body에 넣는다.
	function ui() { return window.KR_UI ? window.KR_UI() : body; }

	var STORE_KEY = 'kr-comment';
	var MARGIN = 'cm';     // 오른쪽 여백 규약의 이 장치 이름(kr-margin-on detail.by)
	var GAP = 12;          // 본문 칼럼 오른쪽 끝과 상자 사이
	var EDGE = 10;         // 화면 오른쪽 끝 여백
	var SIDE_MIN = 200;    // 여백 상자를 두는 최소 폭 — 이보다 좁으면 표지
	var SIDE_MAX = 460;    // 여백 상자 최대 폭
	var VGAP = 8;          // 상자 사이
	var FOLD_LINES = 3;    // 다음 코멘트 자리 앞에서 접을 때 남기는 최소 글 줄 수(이보다 작게 접으면 머리만 남아 쓸모가 없음)
	var FIT_MIN = 140;     // 아래 장애물 앞에서 (접지 않던 상자를) 접어 넣을 최소 높이
	var DRIFT_MAX = 480;   // 대상에서 이만큼 넘게 밀려야 하면 상자 대신 표지
	var MARK = 22;         // 표지 크기(화면 px)
	var POP_W = 460;       // 떠 있는 상자 최대 폭(화면 px)
	var OBSTACLES = '.overlarge, table, pre, figure, img, svg, video, iframe, .sdl-syntax-wrapper, mjx-container';
	var LABEL = { sec: '절', p: '문단', pre: '코드 블록', li: '목록 항목', ul: '목록', ol: '목록', table: '표', syntax: '신택스 표', u: '문단' };
	var BUBBLE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2.5h11a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H7l-3 2.6V11H2.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1z" fill="currentColor"/></svg>';

	var stat = CM.stat = { items: CM.items.length, found: 0, mode: '', boxes: 0, folds: 0, marks: 0, ms: 0 };
	var on = false, btn = null, layer = null, items = null;
	var ro = null, mo = null, frame = 0, painted = [];
	var pop = null, popItem = null, hot = null, hotItem = null, zoom = null, zoomPainted = [];
	var defOpen = false;   // 식별자 정의 팝업이 열려 있음(kr-def-open ~ kr-def-close)

	function px(v) { return parseFloat(v) || 0; }
	function readStore() { try { return localStorage.getItem(STORE_KEY) === 'on'; } catch (e) { return false; } }
	function writeStore(v) { try { localStorage.setItem(STORE_KEY, v ? 'on' : 'off'); } catch (e) { /* 저장 불가 — 무시 */ } }
	function scale() { return window.KR_VIEW ? window.KR_VIEW.scale() : 1; }
	function el(tag, cls, html) {
		var e = doc.createElement(tag);
		if (cls) e.className = cls;
		if (html != null) e.innerHTML = html;
		return e;
	}

	// ------------------------------------------------------------ 대상 찾기

	// 항목마다 본문 대목을 찾는다 — 주소 규칙은 bilingual.js의 window.KR_ADDR(길잡이와 같은 규칙).
	function resolve() {
		var cache = {}, list = [], A = window.KR_ADDR;
		for (var i = 0; i < CM.items.length && A; i++) {
			var t = A.find(CM.items[i], cache);
			if (!t) continue;
			list.push({ d: CM.items[i], t: t, idx: i, box: null, mark: null, bar: null, lead: null, open: false });
		}
		stat.found = list.length;
		return list;
	}

	function targetRect(t) { return window.KR_ADDR.rect(t); }

	// ------------------------------------------------------------ 글 상자

	function paint(root) {
		var KI = window.KR_IDENT;
		if (!KI || !KI.paint) return;
		var w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), t;
		while ((t = w.nextNode())) KI.paint(t, painted);
	}

	function repaint() {
		var KI = window.KR_IDENT;
		if (!KI || !KI.unpaint) return;
		KI.unpaint(painted);
		if (layer) paint(layer);
		if (pop) paint(pop);
	}

	function headHtml(it) {
		var d = it.d;
		return '<span class="kr-cm-where">§' + d.sec + (d.k === 'sec' ? ' ' + esc(d.title) : ' · ' + LABEL[d.k]) + '</span>';
	}

	function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

	function makeBox(it) {
		var b = el('div', 'kr-cm-box');
		b.setAttribute('data-i', it.idx);
		b.appendChild(el('div', 'kr-cm-head', headHtml(it)));
		var c = el('div', 'kr-cm-body', it.d.html);
		b.appendChild(c);
		var more = el('button', 'kr-cm-more', '펼치기');
		more.type = 'button';
		more.addEventListener('click', function (e) {
			e.stopPropagation();
			// 아래 장애물 앞이라 펴도 다 보일 자리가 없으면 떠 있는 상자로 전부 보인다.
			if (it.cut && b.classList.contains('kr-cm-folded')) { openPop(it); return; }
			it.open = !it.open;
			schedule();
		});
		b.appendChild(more);
		b.addEventListener('mouseenter', function () { showHot(it); });
		b.addEventListener('mouseleave', function () { showHot(null); });
		hookImages(b);
		hookTables(b);
		layer.appendChild(b);
		paint(b);
		return b;
	}

	function hookImages(root) {
		var imgs = root.querySelectorAll('img');
		for (var i = 0; i < imgs.length; i++) {
			// 폭·높이 속성이 있는 그림은 읽히기 전에 자리를 잡아(height: auto + 속성의 비율) 읽혀도 상자 크기가 그대로이므로
			// 다시 놓지 않는다 — 그림은 화면에 다가갈 때 읽히므로(loading="lazy") 다시 놓으면 스크롤 도중에 배치가 돈다.
			if (!(imgs[i].getAttribute('width') && imgs[i].getAttribute('height'))) imgs[i].addEventListener('load', function () { schedule(); });
			imgs[i].addEventListener('click', onImgClick);
		}
	}

	function hookTables(root) {
		var ts = root.querySelectorAll('.kr-cm-table');
		for (var i = 0; i < ts.length; i++) ts[i].addEventListener('click', onTableClick);
	}

	// 상자 폭보다 넓은 표에 표지를 단다(누르면 크게 보기, 커서 모양) — 폭을 정한 뒤에 부른다.
	function markWide(root) {
		var ts = root.querySelectorAll('.kr-cm-table');
		for (var i = 0; i < ts.length; i++) ts[i].classList.toggle('kr-cm-table-wide', ts[i].scrollWidth > ts[i].clientWidth + 1);
	}

	function makeMark(it) {
		var m = el('button', 'kr-cm-mark', BUBBLE);
		m.type = 'button';
		m.setAttribute('data-i', it.idx);
		m.title = '코멘트 — ' + headText(it);
		m.setAttribute('aria-label', m.title);
		m.addEventListener('click', function (e) {
			e.stopPropagation();
			if (popItem === it) closePop(); else openPop(it);
		});
		layer.appendChild(m);
		return m;
	}

	function headText(it) {
		var d = it.d;
		return '§' + d.sec + (d.k === 'sec' ? ' ' + d.title : ' · ' + LABEL[d.k]);
	}

	function dropParts(it) {
		['box', 'mark', 'bar', 'lead'].forEach(function (k) {
			if (it[k]) { it[k].remove(); it[k] = null; }
		});
	}

	// ------------------------------------------------------------ 배치

	function layout() {
		var t0 = performance.now();
		var hovered = hotItem;
		showHot(null);
		var sx = window.pageXOffset, sy = window.pageYOffset;
		var bs = getComputedStyle(body), br = body.getBoundingClientRect();
		var colRight = br.right - px(bs.paddingRight) - px(bs.borderRightWidth) + sx;
		var viewRight = de.clientWidth - EDGE + sx;
		var lr = layer.getBoundingClientRect();
		var ox = lr.left + sx, oy = lr.top + sy;
		var s = scale();
		var side = s === 1 && viewRight - (colRight + GAP) >= SIDE_MIN;
		var width = Math.min(SIDE_MAX, Math.floor(viewRight - (colRight + GAP)));
		var mk = Math.round(Math.max(MARK, MARK / s));

		var obs = [], cand = body.querySelectorAll(OBSTACLES), i, r;
		for (i = 0; i < cand.length; i++) {
			if (cand[i].closest('#kr-cm-layer, #kr-bi-layer, #kr-def-layer, #kr-callh, #kr-bar, #kr-find, #kr-cm-pop, ' +
				'#kr-gd-bar, #kr-gd-list, #kr-gd-layer')) continue;
			r = cand[i].getBoundingClientRect();
			if (r.width && r.height && r.right + sx > colRight + 1) obs.push({ top: r.top + sy, bottom: r.bottom + sy, right: r.right + sx });
		}
		obs.sort(function (a, b) { return a.top - b.top; });

		var vis = [];
		for (i = 0; i < items.length; i++) {
			var it = items[i];
			r = targetRect(it.t);
			if (!r.width && !r.height) { dropParts(it); continue; }
			it.top = r.top + sy;
			it.bottom = r.bottom + sy;
			it.right = r.right + sx;
			vis.push(it);
		}
		vis.sort(function (a, b) { return (a.top - b.top) || (a.idx - b.idx); });

		// 1단계 — 여백 상자를 만들고 폭을 정해 다 펼친 높이(full)와 글 밖의 높이(머리·안쪽 여백·테두리 — chrome)를 잰다.
		// 접기 단추 한 줄의 높이(moreH)와 글 한 줄의 높이(lineH)는 첫 상자에서 잰다.
		var moreH = 0, lineH = 0;
		if (side) {
			for (i = 0; i < vis.length; i++) {
				it = vis[i];
				if (it.mark) { it.mark.remove(); it.mark = null; }
				if (!it.box) it.box = makeBox(it);
				var bx = it.box;
				bx.style.width = width + 'px';
				bx.classList.remove('kr-cm-folded', 'kr-cm-foldable');
				bx.style.removeProperty('--kr-cm-fold');
				markWide(bx);
				it.full = bx.offsetHeight;
				var bd = bx.querySelector('.kr-cm-body');
				it.chrome = it.full - bd.offsetHeight;
				if (!i) {
					bx.classList.add('kr-cm-foldable');
					moreH = bx.offsetHeight - it.full;
					bx.classList.remove('kr-cm-foldable');
					lineH = px(getComputedStyle(bd).lineHeight) || 20;
				}
			}
		}

		// 2단계 — 위에서부터 자리를 정한다. 다음 코멘트의 자리 nx는 다음 대상의 위 끝이다(그 상자·표지가 놓이고 싶은 곳).
		var left = colRight + GAP, last = -Infinity, lastMark = -Infinity, boxes = 0, marks = 0, folds = 0;
		for (i = 0; i < vis.length; i++) {
			it = vis[i];
			var placed = false;
			if (side) {
				var nx = i + 1 < vis.length ? vis[i + 1].top : Infinity;
				var fmin = it.chrome + moreH + Math.ceil(FOLD_LINES * lineH);   // 접어도 이 높이는 남긴다
				var top = Math.max(it.top, last + VGAP), h = it.full, need = false, cut = false, guard = 0;
				while (guard++ < 50) {
					var hit = null, lim = Infinity;
					for (var j = 0; j < obs.length; j++) {
						var ob = obs[j];
						if (ob.right + GAP <= left || ob.bottom <= top) continue;
						if (ob.top <= top) { hit = ob; break; }
						lim = Math.min(lim, ob.top);
					}
					if (hit) { top = hit.bottom + VGAP; continue; }
					// 다 펴면 다음 코멘트 자리를 넘는가 — 넘으면 (편 상태가 아닐 때) 그 자리 앞까지 접는다.
					var nroom = Math.floor(nx - VGAP - top);
					need = it.full > nroom;
					h = need && !it.open ? Math.max(nroom, Math.min(it.full, fmin)) : it.full;
					cut = false;
					var room = lim - VGAP - top;
					if (h <= room) break;
					if (room >= (h < it.full ? fmin : FIT_MIN)) { h = Math.floor(room); cut = true; break; }
					for (j = 0; j < obs.length; j++) {
						if (obs[j].top >= lim - 0.5 && obs[j].right + GAP > left) { top = obs[j].bottom + VGAP; break; }
					}
				}
				if (top - it.top <= DRIFT_MAX) {
					placed = true;
					var b = it.box, folded = h < it.full;
					it.cut = cut;
					b.classList.toggle('kr-cm-folded', folded);
					b.classList.toggle('kr-cm-foldable', folded || (need && it.open));
					b.querySelector('.kr-cm-more').textContent = folded ? '펼치기' : '접기';
					if (folded) { b.style.setProperty('--kr-cm-fold', Math.max(lineH, h - it.chrome - moreH) + 'px'); folds++; }
					b.style.left = (left - ox) + 'px';
					b.style.top = (top - oy) + 'px';
					last = top + b.offsetHeight;
					boxes++;
					bar(it, colRight, ox, oy);
					lead(it, top, colRight, ox, oy);
				}
			}
			if (!placed) {
				if (it.box) { it.box.remove(); it.box = null; }
				if (it.lead) { it.lead.remove(); it.lead = null; }
				if (it.bar) { it.bar.remove(); it.bar = null; }
				if (!it.mark) it.mark = makeMark(it);
				var m = it.mark;
				m.style.width = m.style.height = mk + 'px';
				var y = Math.max(it.top + Math.min(4, Math.max(0, (it.bottom - it.top - mk) / 2)), lastMark + 2);
				// 표지는 늘 오른쪽에 둔다(코멘트가 오른쪽 여백의 장치라 눈과 손이 한쪽으로 감). 여백에 다 들어가지 않으면 화면
				// 오른쪽 끝에 붙이고, 여백의 상자와 겹칠 자리면 칼럼 안쪽 끝에 둔다 — 그때는 본문 글자 위에 얹히므로 표지는
				// 반투명이다(comment.css).
				var x = colRight + Math.max(6, GAP / 2), inMargin = true;
				if (x + mk > viewRight + EDGE - 2) { x = Math.max(sx + 2, viewRight + EDGE - 2 - mk); inMargin = false; }
				else if (side && y < last + VGAP) { x = colRight - mk - 2; inMargin = false; }
				m.style.left = (x - ox) + 'px';
				m.style.top = (y - oy) + 'px';
				lastMark = y + mk;
				if (side && inMargin) last = Math.max(last, y + mk);  // 뒤 상자가 여백의 표지를 덮지 않게
				marks++;
			}
		}
		stat.mode = side ? 'side' : 'mark';
		stat.boxes = boxes;
		stat.folds = folds;
		stat.marks = marks;
		stat.ms = Math.round((performance.now() - t0) * 10) / 10;
		btn.title = side
			? '코멘트 — 스펙 본문 옆에 해설과 그림을 보입니다'
			: '코멘트 — 화면 옆자리가 좁아, 본문 옆 표지를 누르면 해설을 띄웁니다';
		if (pop) placePop();
		// 다시 배치하는 동안(그림이 늦게 읽힘 등)에도 가리키던 상자·열린 상자의 대상 테두리를 다시 그린다
		var keep = popItem || (hovered && hovered.box && hovered.box.matches(':hover') ? hovered : null);
		if (keep) showHot(keep);
	}

	// 대상 옆 띠 — 칼럼 오른쪽 끝(대상이 칼럼 밖으로 나오면 생략)
	function bar(it, colRight, ox, oy) {
		if (it.right > colRight + 1) { if (it.bar) { it.bar.remove(); it.bar = null; } return; }
		if (!it.bar) { it.bar = el('div', 'kr-cm-bar'); layer.appendChild(it.bar); }
		var b = it.bar.style;
		b.left = (colRight + 3 - ox) + 'px';
		b.top = (it.top - oy) + 'px';
		b.height = Math.max(8, it.bottom - it.top) + 'px';
	}

	// 상자가 대상보다 아래로 밀렸을 때 대상 위 끝에서 상자까지 긋는 점선
	function lead(it, top, colRight, ox, oy) {
		if (top - it.top < 6) { if (it.lead) { it.lead.remove(); it.lead = null; } return; }
		if (!it.lead) { it.lead = el('div', 'kr-cm-lead'); layer.appendChild(it.lead); }
		var l = it.lead.style;
		l.left = (colRight + 6 - ox) + 'px';
		l.top = (it.top - oy) + 'px';
		l.width = (GAP - 6) + 'px';
		l.height = (top - it.top + 10) + 'px';
	}

	function showHot(it) {
		hotItem = it;
		if (!it || !layer) { if (hot) hot.style.display = 'none'; return; }
		if (!hot) { hot = el('div', 'kr-cm-hot'); layer.appendChild(hot); }
		var r = targetRect(it.t), lr = layer.getBoundingClientRect();
		if (!r.width && !r.height) { hot.style.display = 'none'; return; }
		hot.style.display = 'block';
		hot.style.left = (r.left - lr.left - 3) + 'px';
		hot.style.top = (r.top - lr.top - 2) + 'px';
		hot.style.width = (r.width + 6) + 'px';
		hot.style.height = (r.height + 4) + 'px';
	}

	function schedule() {
		if (!on || frame) return;
		frame = requestAnimationFrame(function () {
			frame = 0;
			if (on) layout();
		});
	}

	// ------------------------------------------------------------ 떠 있는 상자

	function openPop(it) {
		closePop();
		popItem = it;
		pop = el('div', '');
		pop.id = 'kr-cm-pop';
		pop.setAttribute('role', 'dialog');
		var head = el('div', 'kr-cm-head', headHtml(it));
		var x = el('button', 'kr-cm-close', '×');
		x.type = 'button';
		x.title = '닫기';
		x.setAttribute('aria-label', '닫기');
		x.addEventListener('click', closePop);
		head.appendChild(x);
		pop.appendChild(head);
		pop.appendChild(el('div', 'kr-cm-body', it.d.html));
		hookImages(pop);
		hookTables(pop);
		ui().appendChild(pop);
		paint(pop);
		placePop();
		showHot(it);
		if (it.mark) it.mark.classList.add('kr-cm-mark-on');
	}

	function closePop() {
		if (!pop) return;
		var KI = window.KR_IDENT;
		pop.remove();
		pop = null;
		if (popItem && popItem.mark) popItem.mark.classList.remove('kr-cm-mark-on');
		popItem = null;
		showHot(null);
		if (KI && KI.unpaint) { KI.unpaint(painted); if (layer) paint(layer); }
	}

	// 화면 아래에서 길잡이 띠가 차지하는 높이(화면 px, 띠가 없으면 0) — 떠 있는 상자가 띠를 가리지 않게 그만큼 비운다.
	function reserve() {
		var G = window.KR_GUIDE;
		return G && G.reserve ? G.reserve() : 0;
	}

	// 화면에 맞춰 둔다 — 화면을 줄여 보는 동안(배율 s ≠ 1)은 보이는 화면 위쪽 버튼 줄 아래에, CSS 값을 화면 px로 적고
	// KR_VIEW.sync가 배율을 되돌린다. 데스크톱은 표지 높이 근처 오른쪽에 둔다. 아래 끝은 길잡이 띠 위에서 멈춘다.
	function placePop() {
		if (!pop) return;
		var s = scale(), vv = window.visualViewport, st = pop.style;
		var vw = vv && s !== 1 ? vv.width * s : de.clientWidth;
		var vh = (vv && s !== 1 ? vv.height * s : window.innerHeight) - reserve();
		var bar = doc.getElementById('kr-bar');
		var barBottom = bar && window.KR_VIEW ? window.KR_VIEW.bottom(bar) : 44;
		st.width = Math.max(200, Math.min(POP_W, vw - 28)) + 'px';
		st.right = '12px';
		st.left = 'auto';
		if (s !== 1) {
			st.top = (barBottom + 8) + 'px';
			st.maxHeight = Math.max(120, vh - barBottom - 20) + 'px';
			window.KR_VIEW.sync(pop);
			markWide(pop);
			return;
		}
		st.maxHeight = Math.max(120, vh - barBottom - 20) + 'px';
		var anchor = popItem && popItem.mark ? popItem.mark.getBoundingClientRect() : null;
		// 표지 옆에 둔다 — 여백의 표지들을 가리지 않게 표지의 안쪽(본문 쪽)으로 연다.
		if (anchor) {
			if (anchor.left > vw / 2) {
				st.right = Math.max(12, vw - anchor.left + 8) + 'px';
				st.width = Math.max(200, Math.min(POP_W, anchor.left - 20)) + 'px';
			} else {
				st.right = 'auto';
				st.left = Math.min(anchor.right + 8, vw - 212) + 'px';
				st.width = Math.max(200, Math.min(POP_W, vw - anchor.right - 20)) + 'px';
			}
		}
		markWide(pop);
		var h = pop.offsetHeight;
		var top = anchor ? anchor.top - 8 : barBottom + 8;
		top = Math.max(barBottom + 8, Math.min(top, vh - h - 10));
		st.top = top + 'px';
	}

	// ------------------------------------------------------------ 그림 크게 보기(데스크톱)

	function onImgClick(e) {
		if (scale() !== 1) return;
		var img = e.currentTarget;
		e.stopPropagation();
		zoom = el('div', '');
		zoom.id = 'kr-cm-zoom';
		var big = el('img', '');
		big.src = img.src;
		big.alt = img.alt;
		var w = img.naturalWidth || img.width || 300;
		big.style.width = Math.min(w * 2.2, window.innerWidth * 0.9, (window.innerHeight * 0.88) * (w / (img.naturalHeight || img.height || w))) + 'px';
		zoom.appendChild(big);
		zoom.addEventListener('click', closeZoom);
		ui().appendChild(zoom);
	}

	// 넓은 표를 누르면 같은 층에 표를 복제해 크게 보인다(데스크톱). 표 안 식별자를 누른 클릭은 정의 팝업이 맡고(krDef 표지 —
	// 문서 캡처 단계에서 달림), 링크·글자 고르기·더블클릭도 크게 보기를 열지 않는다 — 더블클릭의 첫 클릭과 가리려고 잠시 기다린다.
	var tableWait = 0;
	function onTableClick(e) {
		var w = e.currentTarget;
		clearTimeout(tableWait);
		tableWait = 0;
		if (scale() !== 1 || !w.classList.contains('kr-cm-table-wide') || e.krDef || e.detail > 1) return;
		if (e.target.closest && e.target.closest('a, button')) return;
		var sel = window.getSelection && window.getSelection();
		if (sel && !sel.isCollapsed && w.contains(sel.anchorNode)) return;
		e.stopPropagation();
		tableWait = setTimeout(function () { tableWait = 0; openTableZoom(w); }, 260);
	}

	function openTableZoom(w) {
		var t = w.querySelector('table');
		if (!t || !w.isConnected) return;
		closeZoom();
		zoom = el('div', 'kr-cm-zoom-tables');
		zoom.id = 'kr-cm-zoom';
		var box = el('div', 'kr-cm-zoom-box kr-cm-body');
		box.appendChild(t.cloneNode(true));
		zoom.appendChild(box);
		// 층의 빈 곳을 누르면 닫는다 — 표 안은 스크롤·글자 고르기를 하도록 닫지 않는다.
		zoom.addEventListener('click', function (e) { if (!box.contains(e.target)) closeZoom(); });
		ui().appendChild(zoom);
		var KI = window.KR_IDENT;
		if (KI && KI.paint) {
			var tw = doc.createTreeWalker(box, NodeFilter.SHOW_TEXT, null), n;
			while ((n = tw.nextNode())) KI.paint(n, zoomPainted);
		}
	}

	function closeZoom() {
		var KI = window.KR_IDENT;
		if (KI && KI.unpaint) KI.unpaint(zoomPainted);
		if (zoom) { zoom.remove(); zoom = null; }
	}

	// ------------------------------------------------------------ 켜고 끄기

	function connect() {
		if (!items) items = resolve();
		layer = el('div', '');
		layer.id = 'kr-cm-layer';
		ui().appendChild(layer);
		layout();
		if (window.ResizeObserver) {
			ro = new ResizeObserver(function () { schedule(); });
			ro.observe(body);
		}
		mo = new MutationObserver(function () { schedule(); });
		mo.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
		window.addEventListener('resize', schedule);
	}

	function disconnect() {
		if (frame) { cancelAnimationFrame(frame); frame = 0; }
		if (ro) ro.disconnect();
		if (mo) mo.disconnect();
		ro = mo = null;
		window.removeEventListener('resize', schedule);
		closePop();
		closeZoom();
		var KI = window.KR_IDENT;
		if (KI && KI.unpaint) KI.unpaint(painted);
		if (items) for (var i = 0; i < items.length; i++) { dropParts(items[i]); items[i].open = false; }
		hot = null;
		if (layer) { layer.remove(); layer = null; }
	}

	function setOn(v) {
		if (v === on) return;
		on = v;
		btn.setAttribute('aria-pressed', v ? 'true' : 'false');
		writeStore(v);
		if (!v) { disconnect(); return; }
		// 영문 병기가 먼저 물러나야 상자를 놓을 여백이 빈다(호출 관계는 이 이벤트로 꺼지지 않음 — 함께 켜짐).
		doc.dispatchEvent(new CustomEvent('kr-margin-on', { detail: { by: MARGIN } }));
		connect();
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
		btn.id = 'kr-cm-toggle';
		btn.setAttribute('aria-pressed', 'false');
		btn.title = '코멘트 — 스펙 본문 옆에 해설과 그림을 보입니다';
		btn.textContent = '코멘트';
		btn.addEventListener('click', function () { setOn(!on); });
		toolbar().appendChild(btn);

		doc.addEventListener('kr-lang', function () {
			if (on) { setTimeout(repaint, 0); schedule(); }
		});
		// 오른쪽 여백 규약 — 영문 병기가 켜질 때만 물러난다(호출 관계와는 함께 켜짐).
		doc.addEventListener('kr-margin-on', function (e) {
			if (on && e.detail && e.detail.by === 'bi') setOn(false);
		});
		doc.addEventListener('kr-def-open', function () { defOpen = true; });
		doc.addEventListener('kr-def-close', function () { defOpen = false; });
		doc.addEventListener('kr-view', function () { if (on && pop) placePop(); });
		doc.addEventListener('kr-guide-bar', function () { if (on && pop) placePop(); });
		// 길잡이가 쓰는 조작 — 켜짐 여부, 지금 화면이 여백 상자를 둘 폭인지(layout의 side 판정과 같음), 켜기.
		CM.ctl = {
			on: function () { return on; },
			side: function () {
				if (scale() !== 1) return false;
				var bs = getComputedStyle(body), br = body.getBoundingClientRect();
				var colRight = br.right - px(bs.paddingRight) - px(bs.borderRightWidth);
				return (de.clientWidth - EDGE) - (colRight + GAP) >= SIDE_MIN;
			},
			show: function () { setOn(true); }
		};
		doc.addEventListener('click', function (e) {
			if (on && e.target && e.target.closest && e.target.closest('.section-toggle')) schedule();
		});
		doc.addEventListener('pointerdown', function (e) {
			if (!pop) return;
			var t = e.target;
			// 상자 자신·표지·그림 크게 보기와, 상자 안 식별자로 연 정의 팝업(층은 열린 동안만 문서에 있음) 안을 누르면 닫지 않는다.
			if (t && t.closest && t.closest('#kr-cm-pop, .kr-cm-mark, #kr-cm-zoom, #kr-def-layer')) return;
			closePop();
		}, true);
		// 잡기 단계 — 정의 팝업의 Esc 듣개(문서 거품 단계)가 팝업을 닫기 전에 열려 있었는지를 본다.
		doc.addEventListener('keydown', function (e) {
			if (e.key !== 'Escape') return;
			if (zoom) closeZoom(); else if (pop && !defOpen) closePop();
		}, true);
		if (readStore()) setOn(true);
	}

	init();
})();
