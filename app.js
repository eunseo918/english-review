/* 영어 복습 — 하루 새 문장 10개 + 틀린 문장 전부 복습. 3일 연속 정답이면 졸업. */
window.startApp = (D, audioSrc) => {
  'use strict';
  const BY_ID = Object.fromEntries(D.items.map(it => [it.id, it]));
  const NEW_PER_DAY = 10;
  const GRADUATE_STREAK = 3;
  const PASS_COUNT = 3; // 퀴즈 4개 중 3개 이상 맞히면 그 문장은 패스
  const KEY = 'rcReview.v1';
  const QTYPES = ['blank', 'order', 'listen', 'write'];
  const QNAME = { blank: '빈칸 채우기', order: '단어 순서', listen: '발음 듣고 받아쓰기', write: '한국어 보고 영어로 쓰기' };
  const $app = document.getElementById('app');
  const $progress = document.getElementById('progress');

  // ---------- state ----------
  // items[id] = { seen, pending, streak, grad, wrongCount, last }
  // sessions[date] = { ids, reviewIds, phase: 'study'|'quiz'|'done', studyIdx, queue:[[id,qtype]], qIdx, res:{id:{blank,order,listen}} }
  let S = load();
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.items) return s; } catch (e) {}
    return { items: {}, sessions: {}, created: today() };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
  function today() { return new Date().toLocaleDateString('sv-SE'); }
  const rec = id => (S.items[id] ??= { seen: false, pending: false, streak: 0, grad: false, wrongCount: 0, last: null });

  function getSession() {
    const d = today();
    if (S.sessions[d]) {
      // 퀴즈 종류가 추가되기 전에 만든 오늘 세션이면, 빠진 라운드를 끝에 붙여요
      const sess = S.sessions[d];
      if (sess.phase !== 'done') {
        for (const q of QTYPES) if (!sess.queue.some(x => x[1] === q)) sess.queue.push(...shuffle(sess.ids.slice()).map(id => [id, q]));
        save();
      }
      return sess;
    }
    // 복습: 아직 졸업 못 한 틀린 문장 전부
    const reviewIds = Object.entries(S.items).filter(([, r]) => r.pending && !r.grad && r.last !== d).map(([id]) => id);
    // 새 문장: 한 번도 안 본 문장 중 랜덤 10개
    const unseen = D.items.filter(it => !S.items[it.id]?.seen).map(it => it.id);
    const newIds = shuffle(unseen).slice(0, NEW_PER_DAY);
    const ids = [...shuffle(reviewIds), ...newIds];
    // 퀴즈 순서: 빈칸 라운드 → 단어순서 라운드 → 듣기 라운드 (라운드마다 섞기)
    const queue = QTYPES.flatMap(q => shuffle(ids.slice()).map(id => [id, q]));
    S.sessions[d] = { ids, reviewIds, phase: 'study', studyIdx: 0, queue, qIdx: 0, res: {} };
    // 오래된 세션 기록은 30일치만 유지
    const keys = Object.keys(S.sessions).sort();
    while (keys.length > 30) delete S.sessions[keys.shift()];
    save();
    return S.sessions[d];
  }

  function finishItem(sess, id) {
    const r = sess.res[id];
    if (!r || QTYPES.some(q => r[q] === undefined)) return;
    if (r.applied) return;
    const ok = QTYPES.filter(q => r[q]).length >= Math.min(PASS_COUNT, QTYPES.length);
    const it = rec(id);
    const wasReview = sess.reviewIds.includes(id);
    it.seen = true; it.last = today();
    if (ok) {
      if (wasReview) { it.streak++; if (it.streak >= GRADUATE_STREAK) { it.pending = false; it.grad = true; } }
    } else {
      it.pending = true; it.grad = false; it.streak = 0; it.wrongCount++;
    }
    r.applied = true; r.ok = ok;
  }

  // ---------- utils ----------
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CONTR = [[/\bcan't\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/\bain't\b/g, 'is not'],
    [/n't\b/g, ' not'], [/\bi'm\b/g, 'i am'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/'d\b/g, ' would'],
    [/\blet's\b/g, 'let us'], [/\b(it|that|what|there|here|he|she|who|where|how|everything|nothing|something)'s\b/g, '$1 is'],
    [/\bgonna\b/g, 'going to'], [/\bwanna\b/g, 'want to'], [/\bgotta\b/g, 'got to'], [/\bkinda\b/g, 'kind of']];
  function norm(s) {
    s = s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"');
    for (const [re, to] of CONTR) s = s.replace(re, to);
    return s.replace(/[^a-z0-9' ]+/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  }
  function wordDiff(a, b) { // Levenshtein on words, returns {dist, ops}
    const A = a.split(' ').filter(Boolean), B = b.split(' ').filter(Boolean);
    const dp = Array.from({ length: A.length + 1 }, (_, i) => [i, ...Array(B.length).fill(0)]);
    for (let j = 1; j <= B.length; j++) dp[0][j] = j;
    for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    const ops = []; let i = A.length, j = B.length;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && A[i - 1] === B[j - 1] && dp[i][j] === dp[i - 1][j - 1]) { ops.unshift(['=', A[i - 1]]); i--; j--; }
      else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) { ops.unshift(['~', A[i - 1], B[j - 1]]); i--; j--; }
      else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) { ops.unshift(['+', B[j - 1]]); j--; }
      else { ops.unshift(['-', A[i - 1]]); i--; }
    }
    return { dist: dp[A.length][B.length], ops, len: B.length };
  }
  function diffHtml(ops) { // user input vs correct
    return ops.map(o => o[0] === '=' ? esc(o[1]) : o[0] === '~' ? `<del>${esc(o[1])}</del> <ins>${esc(o[2])}</ins>` : o[0] === '+' ? `<ins>${esc(o[1])}</ins>` : `<del>${esc(o[1])}</del>`).join(' ');
  }

  // ---------- audio ----------
  // audioSrc(id) -> Promise<url>. 미리 받아 두면 탭 즉시 재생돼요(모바일 자동재생 제한 대응).
  let audio = null;
  const srcCache = new Map();
  const prefetch = id => { if (!srcCache.has(id)) srcCache.set(id, audioSrc(id).catch(() => null)); return srcCache.get(id); };
  function play(id, rate = 1) {
    const it = BY_ID[id];
    if (audio) audio.pause();
    prefetch(id).then(url => {
      if (!url) return tts(it.en, rate);
      audio = new Audio(url);
      audio.playbackRate = rate;
      audio.play().catch(() => {});
    });
  }
  const prefetchAround = (ids, i) => ids.slice(i, i + 3).forEach(prefetch);
  function tts(text, rate) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.95 * rate; speechSynthesis.speak(u);
  }

  // ---------- rendering helpers ----------
  function bottom(buttons) {
    document.querySelectorAll('.bottom').forEach(e => e.remove());
    if (!buttons) return;
    const b = document.createElement('div'); b.className = 'bottom';
    b.innerHTML = `<div class="inner">${buttons.map((x, i) => `<button data-b="${i}" class="${x.cls || ''}" ${x.disabled ? 'disabled' : ''}>${x.label}</button>`).join('')}</div>`;
    b.querySelectorAll('button').forEach(el => el.onclick = () => buttons[+el.dataset.b].onClick());
    document.body.appendChild(b);
  }
  function tagFor(sess, id) {
    const it = BY_ID[id];
    const rv = sess.reviewIds.includes(id);
    const r = S.items[id];
    return `<span class="tag ${rv ? 'review' : ''}">${rv ? `복습 ${r?.streak || 0}/${GRADUATE_STREAK}` : '새 문장'}</span><span class="muted">${it.lv} · ${esc(it.lesson)}</span>`;
  }
  function noteHtml(txt) {
    return txt.split('\n').map(l => {
      const e = esc(l);
      if (/^(▸|#\s*\d|Nuance It Up|Key Points|Related Expressions|Other Related)/i.test(l) || /^["“].+["”]$/.test(l)) return `<b>${e}</b>`;
      return e;
    }).join('\n');
  }
  function relatedHtml(it) {
    let h = '';
    if (it.rel) {
      h += `<h2>핵심 표현 · 비슷한 표현</h2><div><span class="key">${esc(it.rel.k)}</span> — ${esc(it.rel.m)}</div>
        <ul class="syn">${it.rel.s.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    }
    if (it.note != null) {
      h += `<h2>라이브노트 해설</h2><div class="note" id="note">${noteHtml(D.notes[it.note])}</div>
        <button class="ghost" id="noteMore">▼ 펼치기</button>`;
      if (it.more?.length) h += `<details><summary class="muted">관련 해설 더 보기 (${it.more.length})</summary>${it.more.map(n => `<div class="note open" style="margin-top:10px">${noteHtml(D.notes[n])}</div>`).join('')}</details>`;
    }
    if (it.ctx) h += `<h2>수업 대화 속 문장</h2><div class="ctx">${esc(it.ctx)}</div>`;
    return h;
  }
  function bindNote() {
    const n = document.getElementById('note'), b = document.getElementById('noteMore');
    if (!n || !b) return;
    if (n.scrollHeight <= n.clientHeight + 4) { n.classList.add('open'); b.remove(); return; }
    b.onclick = () => { n.classList.toggle('open'); b.textContent = n.classList.contains('open') ? '▲ 접기' : '▼ 펼치기'; };
  }

  // ---------- screens ----------
  function home() {
    const sess = getSession();
    const all = Object.values(S.items);
    const seen = all.filter(r => r.seen).length, pending = all.filter(r => r.pending).length, grad = all.filter(r => r.grad).length;
    const doneQ = sess.qIdx, totalQ = sess.queue.length;
    const label = sess.phase === 'done' ? '오늘 학습 완료 ✅' : sess.phase === 'quiz' ? `퀴즈 이어하기 (${doneQ}/${totalQ})` : sess.studyIdx > 0 ? '학습 이어하기' : '오늘 학습 시작';
    $progress.textContent = '';
    $app.innerHTML = `
      <div class="card">
        <div class="muted">${today()}</div>
        <div style="font-size:20px;font-weight:800;margin:6px 0 2px">오늘은 ${sess.ids.length}문장</div>
        <div class="muted">새 문장 ${sess.ids.length - sess.reviewIds.length}개 + 복습 ${sess.reviewIds.length}개 · 문장마다 퀴즈 ${QTYPES.length}개 (총 ${totalQ}문제)</div>
      </div>
      <div class="card stats">
        <div><b>${seen}</b><span>공부한 문장<br>/ ${D.items.length}</span></div>
        <div><b>${pending}</b><span>복습 대기<br>(틀린 문장)</span></div>
        <div><b>${grad}</b><span>복습 졸업<br>(3일 연속 정답)</span></div>
      </div>
      ${sess.phase === 'done' ? resultSummary(sess) : ''}
      <div class="card">
        <h2 style="margin-top:0">학습 규칙</h2>
        <div class="muted">① 문장 카드로 뜻·발음·비슷한 표현 공부 → ② 빈칸 / 단어순서 / 발음 듣기 / 영어로 쓰기 퀴즈<br>
        퀴즈 4개 중 <b>3개 이상</b> 맞히면 그 문장은 '패스'예요. 틀린 문장은 다음 날부터 매일 다시 나오고, <b>3일 연속</b> 맞히면 더 이상 안 나와요.</div>
      </div>
      <div class="card">
        <h2 style="margin-top:0">진도 백업</h2>
        <div class="muted">진도는 이 기기 브라우저에 저장돼요. 다른 기기로 옮기거나 백업할 때 쓰세요.</div>
        <div class="row" style="margin-top:10px">
          <button class="sub" id="exp">내보내기</button>
          <button class="sub" id="imp">가져오기</button>
          <input type="file" id="impFile" accept=".json,application/json" hidden>
        </div>
      </div>`;
    bottom(sess.phase === 'done'
      ? (pendingWrongToday(sess).length ? [{ label: '틀린 문제 다시 풀기 (연습)', onClick: () => practice(pendingWrongToday(sess)) }] : null)
      : [{ label, onClick: () => (sess.phase === 'study' ? study() : quiz()) }]);
    document.getElementById('exp').onclick = exportData;
    document.getElementById('imp').onclick = () => document.getElementById('impFile').click();
    document.getElementById('impFile').onchange = importData;
  }
  const pendingWrongToday = sess => sess.ids.filter(id => sess.res[id]?.applied && !sess.res[id].ok);

  function resultSummary(sess) {
    const ok = sess.ids.filter(id => sess.res[id]?.ok), bad = pendingWrongToday(sess);
    const grads = sess.reviewIds.filter(id => S.items[id]?.grad);
    return `<div class="card">
      <h2 style="margin-top:0">오늘 결과</h2>
      <div>정답 <b>${ok.length}</b> · 오답 <b>${bad.length}</b>${grads.length ? ` · 졸업 <b>${grads.length}</b> 🎓` : ''}</div>
      ${bad.length ? `<h2>내일 다시 나올 문장</h2>${bad.map(id => `<div class="list-item"><div><b>${esc(BY_ID[id].en)}</b></div><div class="muted">${esc(BY_ID[id].ko)}</div>${wrongWhich(sess.res[id])}</div>`).join('')}` : '<div class="muted" style="margin-top:6px">모두 맞혔어요! 🎉</div>'}
    </div>`;
  }
  const wrongWhich = r => `<div class="muted">틀린 퀴즈: ${QTYPES.filter(q => !r[q]).map(q => QNAME[q]).join(', ')}</div>`;

  // --- study cards ---
  function study() {
    const sess = getSession();
    if (sess.studyIdx >= sess.ids.length) { sess.phase = 'quiz'; save(); return quiz(); }
    const id = sess.ids[sess.studyIdx], it = BY_ID[id];
    prefetchAround(sess.ids, sess.studyIdx);
    $progress.textContent = `학습 ${sess.studyIdx + 1}/${sess.ids.length}`;
    $app.innerHTML = `
      <div class="card">
        <div>${tagFor(sess, id)}</div>
        <div class="en">${esc(it.en)}</div>
        <div class="ko">${esc(it.ko)}</div>
        <div class="row" style="margin-top:12px">
          <button class="play" id="p1">🔊 듣기</button>
          <button class="play" id="p2">🐢 천천히</button>
        </div>
      </div>
      <div class="card">${relatedHtml(it)}</div>`;
    document.getElementById('p1').onclick = () => play(id);
    document.getElementById('p2').onclick = () => play(id, 0.75);
    bindNote();
    play(id);
    window.scrollTo(0, 0);
    bottom([
      ...(sess.studyIdx > 0 ? [{ label: '이전', cls: 'sub', onClick: () => { sess.studyIdx--; save(); study(); } }] : []),
      { label: sess.studyIdx === sess.ids.length - 1 ? '퀴즈 시작 →' : '다음 →', onClick: () => { sess.studyIdx++; save(); study(); } },
    ]);
  }

  // --- quiz ---
  function quiz() {
    const sess = getSession();
    if (sess.qIdx >= sess.queue.length) {
      sess.ids.forEach(id => finishItem(sess, id));
      sess.phase = 'done'; save(); return home();
    }
    const [id, q] = sess.queue[sess.qIdx];
    prefetchAround(sess.queue.map(x => x[0]), sess.qIdx);
    $progress.textContent = `퀴즈 ${sess.qIdx + 1}/${sess.queue.length}`;
    const onResult = ok => {
      (sess.res[id] ??= {})[q] = ok;
      finishItem(sess, id);
      save();
    };
    const next = () => { sess.qIdx++; save(); quiz(); };
    renderQuestion(sess, id, q, onResult, next);
  }

  // practice: 오늘 틀린 문제 다시 풀기 (기록에 반영 안 함)
  function practice(ids) {
    const queue = QTYPES.flatMap(q => shuffle(ids.slice()).map(id => [id, q]));
    let i = 0;
    const sess = getSession();
    const step = () => {
      if (i >= queue.length) return home();
      const [id, q] = queue[i];
      $progress.textContent = `연습 ${i + 1}/${queue.length}`;
      renderQuestion(sess, id, q, () => {}, () => { i++; step(); });
    };
    step();
  }

  function renderQuestion(sess, id, q, onResult, next) {
    const it = BY_ID[id];
    window.scrollTo(0, 0);
    let answered = false;
    const feedback = (ok, html) => {
      answered = true;
      onResult(ok);
      const fb = document.createElement('div');
      fb.className = 'fb ' + (ok ? 'ok' : 'bad');
      fb.innerHTML = `<div class="title">${ok ? '정답! 👍' : '틀렸어요'}</div>${html || ''}
        <div style="margin-top:8px"><b>${esc(it.en)}</b><br><span class="muted">${esc(it.ko)}</span></div>`;
      document.getElementById('qcard').appendChild(fb);
      play(id);
      bottom([{ label: '다음 →', onClick: next }]);
    };
    const head = `<div class="qtype">${QNAME[q]}</div><div style="margin:4px 0 2px">${tagFor(sess, id)}</div>`;

    if (q === 'blank') {
      const [a, b] = it.blank;
      const before = it.words.slice(0, a).join(' '), ans = it.words.slice(a, b).join(' '), after = it.words.slice(b).join(' ');
      const hint = it.words.slice(a, b).map(w => w[0] + w.slice(1).replace(/[A-Za-z]/g, '_')).join(' ');
      $app.innerHTML = `<div class="card" id="qcard">${head}
        <div class="ko" style="margin-top:10px">${esc(it.ko)}</div>
        <div class="blankline">${esc(before)} <span class="gap" id="gap">&nbsp;</span> ${esc(after)}</div>
        <input class="answer" id="ans" placeholder="빈칸에 들어갈 말" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
        <div class="row" style="margin-top:8px"><button class="ghost" id="hint">💡 힌트</button><span class="muted" id="hintTxt"></span></div>
      </div>`;
      const $in = document.getElementById('ans');
      $in.focus();
      document.getElementById('hint').onclick = () => { document.getElementById('hintTxt').textContent = hint + `  (${it.words.slice(a, b).length}단어)`; };
      const check = () => {
        if (answered || !$in.value.trim()) return;
        const ok = norm($in.value) === norm(ans);
        $in.disabled = true;
        document.getElementById('gap').textContent = ans;
        feedback(ok, ok ? '' : `<div>내 답: <del>${esc($in.value)}</del> → 정답: <ins>${esc(ans)}</ins></div>`);
      };
      $in.onkeydown = e => { if (e.key === 'Enter') check(); };
      bottom([{ label: '확인', onClick: check }]);
    }

    if (q === 'order') {
      const tiles = shuffle([...it.words, ...(it.dis || [])].map((w, i) => ({ w, i })));
      const built = [];
      $app.innerHTML = `<div class="card" id="qcard">${head}
        <div class="ko" style="margin:10px 0">${esc(it.ko)}</div>
        <div class="tiles" id="built"></div>
        <div class="tiles" id="pool"></div>
        <div class="muted" style="margin-top:8px">※ 필요 없는 단어도 섞여 있어요. 단어를 누르면 넣고, 위에서 누르면 빠져요.</div>
      </div>`;
      const $b = document.getElementById('built'), $p = document.getElementById('pool');
      const draw = () => {
        $b.innerHTML = built.map((t, k) => `<button class="tile" data-k="${k}">${esc(t.w)}</button>`).join('');
        $p.innerHTML = tiles.map((t, k) => `<button class="tile ${built.includes(t) ? 'used' : ''}" data-k="${k}">${esc(t.w)}</button>`).join('');
        if (answered) return;
        $b.querySelectorAll('.tile').forEach(el => el.onclick = () => { built.splice(+el.dataset.k, 1); draw(); });
        $p.querySelectorAll('.tile').forEach(el => el.onclick = () => { const t = tiles[+el.dataset.k]; if (!built.includes(t)) { built.push(t); draw(); } });
      };
      draw();
      const check = () => {
        if (answered || !built.length) return;
        const mine = built.map(t => t.w).join(' ');
        const ok = norm(mine) === norm(it.words.join(' '));
        draw();
        feedback(ok, ok ? '' : `<div>내 답: ${diffHtml(wordDiff(mine, it.words.join(' ')).ops)}</div>`);
      };
      bottom([{ label: '확인', onClick: check }]);
    }

    if (q === 'write') {
      const hint = it.words.map(w => w[0] + w.slice(1).replace(/[A-Za-z]/g, '_')).join(' ');
      $app.innerHTML = `<div class="card" id="qcard">${head}
        <div class="muted" style="margin:10px 0 4px">이 뜻을 영어 문장으로 써 보세요.</div>
        <div class="en" style="font-size:20px">${esc(it.ko)}</div>
        <input class="answer" id="ans" placeholder="영어로 입력" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="margin-top:10px">
        <div class="row" style="margin-top:8px"><button class="ghost" id="hint">💡 힌트</button><span class="muted" id="hintTxt"></span></div>
      </div>`;
      const $in = document.getElementById('ans');
      $in.focus();
      document.getElementById('hint').onclick = () => { document.getElementById('hintTxt').textContent = `${hint}  (${it.words.length}단어)`; };
      const check = () => {
        if (answered || !$in.value.trim()) return;
        const d = wordDiff(norm($in.value), norm(it.en));
        const ok = d.dist === 0 || (d.len >= 6 && d.dist <= 1);
        $in.disabled = true;
        feedback(ok, d.dist === 0 ? '' : `<div>${ok ? '거의 완벽해요 (한 단어 차이는 정답 처리)<br>' : ''}내 답 비교: ${diffHtml(d.ops)}</div>`);
      };
      $in.onkeydown = e => { if (e.key === 'Enter') check(); };
      bottom([{ label: '확인', onClick: check }]);
    }

    if (q === 'listen') {
      $app.innerHTML = `<div class="card" id="qcard">${head}
        <div class="muted" style="margin:10px 0">문장을 듣고 들리는 대로 영어로 써 보세요.</div>
        <div class="row" style="margin-bottom:12px"><button class="play" id="p1">🔊 다시 듣기</button><button class="play" id="p2">🐢 천천히</button><button class="ghost" id="showKo">한국어 뜻 보기</button></div>
        <div class="ko" id="ko" hidden>${esc(it.ko)}</div>
        <input class="answer" id="ans" placeholder="들리는 문장을 입력" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      </div>`;
      document.getElementById('p1').onclick = () => play(id);
      document.getElementById('p2').onclick = () => play(id, 0.75);
      document.getElementById('showKo').onclick = () => { document.getElementById('ko').hidden = false; };
      const $in = document.getElementById('ans');
      setTimeout(() => play(id), 250);
      const check = () => {
        if (answered || !$in.value.trim()) return;
        const d = wordDiff(norm($in.value), norm(it.en));
        // 6단어 이상 문장은 1단어까지 틀려도 정답으로 인정 (오타 허용)
        const ok = d.dist === 0 || (d.len >= 6 && d.dist <= 1);
        $in.disabled = true;
        feedback(ok, d.dist === 0 ? '' : `<div>${ok ? '거의 완벽해요 (한 단어 차이는 정답 처리)<br>' : ''}내 답 비교: ${diffHtml(d.ops)}</div>`);
      };
      $in.onkeydown = e => { if (e.key === 'Enter') check(); };
      bottom([{ label: '확인', onClick: check }]);
    }
  }

  // ---------- backup ----------
  function exportData() {
    const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `english-review-backup-${today()}.json`; a.click();
  }
  function importData(e) {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      const s = JSON.parse(t);
      if (!s.items) throw new Error('형식 오류');
      if (!confirm('지금 기기의 진도를 백업 파일 내용으로 바꿀까요?')) return;
      S = s; save(); home();
    }).catch(err => alert('가져오기 실패: ' + err.message));
  }

  document.getElementById('homeBtn').onclick = home;
  home();
};

/* ---------- 시작: 일반 데이터(data.js) 또는 암호화된 vault ---------- */
(() => {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (window.RC_DATA) return window.startApp(window.RC_DATA, id => Promise.resolve(`audio/${id}.mp3`));

  const KEY_STORE = 'rcReview.key';
  const $app = document.getElementById('app');
  const b64 = { to: u8 => btoa(String.fromCharCode(...u8)), from: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)) };
  const getBin = p => fetch(p).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.arrayBuffer(); });
  const decrypt = (key, buf) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12) }, key, new Uint8Array(buf, 12));

  async function open(key) {
    const plain = await decrypt(key, await getBin('vault/data.bin'));
    const D = JSON.parse(new TextDecoder().decode(plain));
    window.startApp(D, async id => URL.createObjectURL(new Blob([await decrypt(key, await getBin(`vault/a/${id}.bin`))], { type: 'audio/mpeg' })));
  }
  async function derive(pw, meta) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64.from(meta.salt), iterations: meta.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
  }
  function lockScreen(msg) {
    $app.innerHTML = `<div class="card">
      <div style="font-size:20px;font-weight:800">🔒 비밀번호 입력</div>
      <div class="muted" style="margin:6px 0 14px">처음 한 번만 입력하면 이 기기에서는 기억해 둬요.</div>
      <input class="answer" id="pw" type="password" placeholder="비밀번호" autocomplete="current-password">
      <div class="muted" id="msg" style="margin-top:8px;color:var(--bad)">${msg || ''}</div>
      <button class="big" id="go" style="margin-top:14px">열기</button></div>`;
    const go = async () => {
      const pw = document.getElementById('pw').value; if (!pw) return;
      document.getElementById('go').disabled = true; document.getElementById('msg').textContent = '여는 중…';
      try {
        const meta = await fetch('vault/meta.json').then(r => r.json());
        const key = await derive(pw, meta);
        await open(key);
        localStorage.setItem(KEY_STORE, b64.to(new Uint8Array(await crypto.subtle.exportKey('raw', key))));
      } catch (e) { lockScreen(e.name === 'OperationError' ? '비밀번호가 맞지 않아요.' : '열기 실패: ' + e.message); }
    };
    document.getElementById('go').onclick = go;
    document.getElementById('pw').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  const saved = localStorage.getItem(KEY_STORE);
  if (!saved) return lockScreen();
  crypto.subtle.importKey('raw', b64.from(saved), 'AES-GCM', false, ['decrypt']).then(open)
    .catch(() => { localStorage.removeItem(KEY_STORE); lockScreen('다시 입력해 주세요.'); });
})();
