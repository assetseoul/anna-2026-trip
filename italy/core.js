/* 화면과 무관한 계산: 날짜와 시각. node에서도 불러 시험할 수 있다. */
(function (root) {
  const C = {};
  C.nowIn = (tz, at) => {
    const p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at || new Date()).forEach(x => p[x.type] = x.value);
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  };
  /* 그곳 시계로 적은 날짜와 시각을 세계 공통 시각(ms)으로 바꾼다. 나라가 달라도 앞뒤를 바르게 견줄 수 있다 */
  C.at = (date, time, tz) => { const g = Date.parse(`${date}T${/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "23:59"}Z`), n = C.nowIn(tz, new Date(g)); return 2 * g - Date.parse(`${n.date}T${n.time}Z`); };
  C.gap = (a, b) => Math.round((Date.parse(b + "T00:00Z") - Date.parse(a + "T00:00Z")) / 864e5);
  C.fmt = d => { const [, m, x] = d.split("-"); return `${+m}월 ${+x}일`; };
  C.dow = d => "일월화수목금토"[new Date(d + "T00:00Z").getUTCDay()];
  root.CORE = C;
  if (typeof module !== "undefined") module.exports = C;
})(typeof window !== "undefined" ? window : globalThis);
