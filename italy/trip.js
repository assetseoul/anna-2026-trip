/* 여행 데이터. 확정되는 대로 이 파일만 고치면 앱 전체에 반영된다.
   공개 저장소이므로 예약번호·항공권번호·여권·금액·성이 붙은 이름은 여기에 적지 않는다.
   (예약번호는 앱의 예약 화면에서 각자 기기에만 메모한다.)

   members  ["이름", ...]
   cities   {id, name, it, lat, lon}
   days     {date:"YYYY-MM-DD", city:"rome", title, note, events:[...]}  city가 미정이면 생략
   events   {id, time:"HH:MM", tz:"Asia/Seoul"|"Asia/Tokyo"(이탈리아 시각이 아닐 때만), type, title, it, addr, phone, url, note, status, place, who:["이름"](일부만 해당할 때), book(예약 id, e티켓 버튼)}
            type: flight train car stay food sight shop walk rest
   bookings {id, kind:"flight|stay|train|car|ticket|food", title, when, detail, status:"확정|대기|필요",
             deadline:{date, label}, addr, phone, url}
   votes    {id, q, note, choices:[{id, title, note}]}
   place는 places.js의 명소 id. 적으면 일정에서 명소 카드로 이어진다.
   id는 한 번 정하면 바꾸지 않는다. 완료 표시와 메모가 id에 연결된다. */
window.TRIP = {
  id: "italy-2027",
  title: "이탈리아",
  subtitle: "2027 첫 가족 여행",
  tz: "Europe/Rome",
  start: "2027-05-01",
  end: "2027-05-09",
  members: ["세원", "영학", "영심", "인현", "영은", "규식"],
  cities: [
    { id: "rome", name: "로마", it: "Roma", lat: 41.9, lon: 12.5 },
    { id: "milan", name: "밀라노", it: "Milano", lat: 45.46, lon: 9.19 }
  ],
  days: [
    { date: "2027-05-01", city: "rome", title: "로마로 모이는 날", note: "인천에서 다섯 명, 도쿄에서 규식. 로마 공항 T3에 15분 차이로 도착합니다.", events: [
      { id: "f-ke706", book: "b-ke931", time: "09:20", tz: "Asia/Tokyo", type: "flight", title: "나리타 출발, 인천 경유", it: "KE706", who: ["규식"], note: "나리타 T1 출발, 인천 T2 11:45 도착. 환승 1시간 35분" },
      { id: "f-tw405", book: "b-tw405", time: "12:40", tz: "Asia/Seoul", type: "flight", title: "인천 출발", it: "TW405", who: ["세원", "영학", "영심", "인현", "영은"], note: "인천 T1. 직항 13시간 35분, 위탁수하물 1인 23kg" },
      { id: "f-ke931", book: "b-ke931", time: "13:20", tz: "Asia/Seoul", type: "flight", title: "인천 출발", it: "KE931", who: ["규식"], note: "인천 T2" },
      { id: "a-tw405", book: "b-tw405", time: "19:15", type: "flight", title: "로마 도착", it: "TW405, Fiumicino T3", addr: "Aeroporto di Roma Fiumicino, Terminal 3", who: ["세원", "영학", "영심", "인현", "영은"] },
      { id: "a-ke931", book: "b-ke931", time: "19:30", type: "flight", title: "로마 도착", it: "KE931, Fiumicino T3", addr: "Aeroporto di Roma Fiumicino, Terminal 3", who: ["규식"] }
    ] },
    { date: "2027-05-02", title: "일정 정하는 중", events: [] },
    { date: "2027-05-03", title: "일정 정하는 중", events: [] },
    { date: "2027-05-04", title: "일정 정하는 중", events: [] },
    { date: "2027-05-05", title: "일정 정하는 중", events: [] },
    { date: "2027-05-06", title: "일정 정하는 중", events: [] },
    { date: "2027-05-07", city: "milan", title: "규식, 영은 먼저 출발", events: [
      { id: "f-ke928-07", book: "b-ke928-07", time: "22:00", type: "flight", title: "밀라노 출발, 인천 경유 도쿄행", it: "KE928, Malpensa T1", addr: "Aeroporto di Milano Malpensa, Terminal 1", who: ["규식", "영은"], note: "인천 T2에 다음 날 16:35 도착" }
    ] },
    { date: "2027-05-08", city: "milan", title: "이탈리아 마지막 날", events: [
      { id: "a-ke928-07", book: "b-ke928-07", time: "16:35", tz: "Asia/Seoul", type: "flight", title: "인천 도착, 환승", it: "KE928", who: ["규식", "영은"], note: "인천 T2. 환승 1시간 55분" },
      { id: "f-ke717", book: "b-ke928-07", time: "18:30", tz: "Asia/Seoul", type: "flight", title: "인천 출발", it: "KE717", who: ["규식", "영은"], note: "인천 T2 출발, 나리타 T1 21:00 도착" },
      { id: "f-ke928-08", book: "b-ke928-08", time: "22:00", type: "flight", title: "밀라노 출발", it: "KE928, Malpensa T1", addr: "Aeroporto di Milano Malpensa, Terminal 1", who: ["세원", "영학", "영심", "인현"], note: "인천 T2에 다음 날 16:35 도착" }
    ] },
    { date: "2027-05-09", title: "집으로", events: [
      { id: "a-ke928-08", book: "b-ke928-08", time: "16:35", tz: "Asia/Seoul", type: "flight", title: "인천 도착", it: "KE928", who: ["세원", "영학", "영심", "인현"], note: "인천 T2" }
    ] }
  ],
  bookings: [
    { id: "b-tw405", tickets: [{ who: "세원", pages: ["tw405-sewon-1"] }, { who: "영학", pages: ["tw405-younghak-1"] }, { who: "영심", pages: ["tw405-youngsim-1"] }, { who: "인현", pages: ["tw405-inhyun-1"] }, { who: "영은", pages: ["tw405-youngeun-1"] }], kind: "flight", title: "인천 – 로마 TW405", when: "5월 1일 12:40 – 19:15", status: "확정", detail: "세원 7E, 영학 7F, 영은 13D, 영심 13E, 인현 13F. 트리니티항공 일반석, 위탁수하물 1인 23kg" },
    { id: "b-ke931", tickets: [{ who: "규식", pages: ["ke-gyusik-1", "ke-gyusik-2"] }], kind: "flight", title: "도쿄 – 인천 – 로마 KE706, KE931", when: "5월 1일 09:20 – 19:30", status: "확정", detail: "규식. 대한항공 일반석, 위탁수하물 1개. 정리한 시점에 좌석 미지정" },
    { id: "b-ke928-07", tickets: [{ who: "규식", pages: ["ke-gyusik-1", "ke-gyusik-2"] }, { who: "영은", pages: ["ke928-youngeun-1", "ke928-youngeun-2"] }], kind: "flight", title: "밀라노 – 인천 – 도쿄 KE928, KE717", when: "5월 7일 22:00 – 8일 21:00", status: "확정", detail: "규식, 영은. 대한항공 일반석, 위탁수하물 1개. 영은은 짐이 도쿄까지 연결됩니다. 정리한 시점에 두 사람 모두 좌석 미지정" },
    { id: "b-ke928-08", tickets: [{ who: "세원", pages: ["ke928-sewon-1"] }], kind: "flight", title: "밀라노 – 인천 KE928", when: "5월 8일 22:00 – 9일 16:35", status: "확정", detail: "세원 31A, 영학 31B, 인현 31H, 영심 31J. 대한항공 일반석, 위탁수하물 1개" }
  ],
  votes: []
};
