/* 여행 데이터. 확정되는 대로 이 파일만 고치면 앱 전체에 반영된다.
   공개 저장소이므로 예약번호·여권·연락처 같은 개인정보는 여기에 적지 않는다.
   (예약번호는 앱의 예약 화면에서 각자 기기에만 메모한다.)

   members  ["이름", ...]
   cities   {id, name, it, lat, lon}
   days     {date:"YYYY-MM-DD", city:"rome", title, note, events:[...]}
   events   {id, time:"HH:MM", tz:"Asia/Seoul"(한국 시각일 때만), type, title, it, addr, phone, url, note, status, place}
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
  start: null,
  end: null,
  members: [],
  cities: [],
  days: [],
  bookings: [],
  votes: []
};
