/* 예시 데이터. 주소 뒤에 ?demo 를 붙였을 때만 쓴다. 실제 계획이 아니다.
   날짜는 항상 오늘이 여행 둘째 날이 되도록 계산한다. */
(function () {
  function d(n) {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date()).split("-");
    return new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + n)).toISOString().slice(0, 10);
  }
  window.TRIP = {
    id: "italy-demo", title: "이탈리아", subtitle: "예시 여행", tz: "Europe/Rome", demo: true,
    start: d(-1), end: d(3),
    members: ["엄마", "아빠", "첫째", "둘째"],
    cities: [
      { id: "rome", name: "로마", it: "Roma", lat: 41.9, lon: 12.5 },
      { id: "florence", name: "피렌체", it: "Firenze", lat: 43.77, lon: 11.26 }
    ],
    days: [
      { date: d(-1), city: "rome", title: "서울에서 로마로", events: [
        { id: "d1a", time: "13:00", tz: "Asia/Seoul", type: "flight", title: "인천 출발", note: "3시간 전 공항 도착" },
        { id: "d1b", time: "19:00", type: "flight", title: "로마 도착", it: "Aeroporto di Fiumicino", addr: "Aeroporto Leonardo da Vinci, Fiumicino" },
        { id: "d1c", time: "21:00", type: "stay", title: "숙소 체크인" }] },
      { date: d(0), city: "rome", title: "고대 로마를 걷는 날", note: "많이 걷는 날이라 편한 신발이 좋아요.", events: [
        { id: "d2a", place: "colosseo", time: "09:00", type: "sight", title: "콜로세오", it: "Colosseo", addr: "Piazza del Colosseo 1, Roma", status: "확정", note: "입장 15분 전 도착, 신분증 지참" },
        { id: "d2b", time: "13:00", type: "food", title: "트라스테베레에서 점심", it: "Trastevere", addr: "Piazza di Santa Maria in Trastevere, Roma" },
        { id: "d2c", place: "pantheon", time: "16:00", type: "sight", title: "판테온", it: "Pantheon", addr: "Piazza della Rotonda, Roma" },
        { id: "d2d", place: "trevi", time: "18:30", type: "walk", title: "트레비 분수 산책", it: "Fontana di Trevi", addr: "Piazza di Trevi, Roma" },
        { id: "d2e", time: "23:30", type: "rest", title: "숙소에서 휴식" }] },
      { date: d(1), city: "florence", title: "기차 타고 피렌체", events: [
        { id: "d3a", time: "10:00", type: "train", title: "고속열차로 이동", it: "Roma Termini → Firenze S.M.N.", addr: "Roma Termini" },
        { id: "d3b", place: "duomo-fi", time: "15:00", type: "sight", title: "두오모", it: "Santa Maria del Fiore", addr: "Piazza del Duomo, Firenze" }] },
      { date: d(2), city: "florence", title: "미술관과 시장", events: [
        { id: "d4a", place: "uffizi", time: "10:00", type: "sight", title: "우피치 미술관", it: "Galleria degli Uffizi", addr: "Piazzale degli Uffizi 6, Firenze" },
        { id: "d4b", time: "13:00", type: "food", title: "중앙시장 점심", it: "Mercato Centrale", addr: "Piazza del Mercato Centrale, Firenze" }] },
      { date: d(3), city: "florence", title: "집으로", events: [
        { id: "d5a", time: "14:00", type: "flight", title: "귀국편 출발" }] }
    ],
    bookings: [
      { id: "b1", kind: "flight", title: "인천 – 로마 왕복", when: "4인", status: "확정" },
      { id: "b2", kind: "stay", title: "로마 숙소", when: "2박", status: "확정", deadline: { date: d(2), label: "무료 취소 마감" }, addr: "Piazza Navona, Roma" },
      { id: "b3", kind: "train", title: "로마 – 피렌체 고속열차", when: "4석", status: "필요", deadline: { date: d(0), label: "할인 운임 마감" } },
      { id: "b4", kind: "ticket", title: "우피치 미술관", when: "4매", status: "대기" }
    ],
    votes: [{ id: "v1", q: "셋째 날 저녁은?", choices: [
      { id: "a", title: "비스테카", note: "피렌체식 티본스테이크" }, { id: "b", title: "피자", note: "화덕 피자와 젤라토" }] }]
  };
})();
