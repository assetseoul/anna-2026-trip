/* 화면과 무관한 계산: 날짜, 정산. node에서도 불러 시험할 수 있다. */
(function (root) {
  const C = {};
  C.nowIn = (tz, at) => {
    const p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at || new Date()).forEach(x => p[x.type] = x.value);
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  };
  C.gap = (a, b) => Math.round((Date.parse(b + "T00:00Z") - Date.parse(a + "T00:00Z")) / 864e5);
  C.fmt = d => { const [, m, x] = d.split("-"); return `${+m}월 ${+x}일`; };
  C.dow = d => "일월화수목금토"[new Date(d + "T00:00Z").getUTCDay()];
  C.toKrw = (amount, cur, rate) => cur === "KRW" ? Math.round(amount) : rate ? Math.round(amount * rate) : null;

  /* 원 단위 정수로 계산해서 합계가 항상 0이 되게 한다. FUND는 공금 봉투.
     expense: {type:"expense", krw, payer, split:[...]}, 공금 입금: {type:"fund", krw, payer} */
  C.FUND = "공금";
  C.settle = entries => {
    const bal = {}, add = (k, v) => bal[k] = (bal[k] || 0) + v;
    let total = 0, fund = 0;
    for (const e of entries) {
      add(e.payer, e.krw);
      if (e.type === "fund") { add(C.FUND, -e.krw); fund += e.krw; continue; }
      total += e.krw;
      if (e.payer === C.FUND) fund -= e.krw;
      const base = Math.floor(e.krw / e.split.length); let rest = e.krw - base * e.split.length;
      for (const m of e.split) add(m, -(base + (rest-- > 0 ? 1 : 0)));
    }
    const plus = [], minus = [];
    for (const [k, v] of Object.entries(bal)) if (v > 0) plus.push([k, v]); else if (v < 0) minus.push([k, -v]);
    plus.sort((a, b) => b[1] - a[1]); minus.sort((a, b) => b[1] - a[1]);
    const moves = [];
    while (plus.length && minus.length) {
      const n = Math.min(plus[0][1], minus[0][1]);
      moves.push({ from: minus[0][0], to: plus[0][0], krw: n });
      if (!(plus[0][1] -= n)) plus.shift();
      if (!(minus[0][1] -= n)) minus.shift();
    }
    return { bal, moves, total, fund };
  };
  root.CORE = C;
  if (typeof module !== "undefined") module.exports = C;
})(typeof window !== "undefined" ? window : globalThis);
