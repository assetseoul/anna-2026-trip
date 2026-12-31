/* 누구나 받을 수 있는 여행 정보. 이 저장소와 주소는 공개라서 도시 이름까지만 적는다.
   이름, 날짜, 항공편, 좌석, 예약, 꿀팁은 비공개 저장소의 trip.json 에 있다. 가족 코드를 입력한 기기만 /api/italy?trip=1 로 받아
   localStorage 의 italy-2027:trip 에 보관하고, 아래에서 합친다. 확정되는 내용은 trip.json 을 고쳐 같은 주소로 POST 한다.
   trip.json 에도 예약번호, 항공권번호, 여권, 금액은 적지 않는다.

   members  ["이름", ...]
   days     {date:"YYYY-MM-DD", city:"rome", to(자는 도시가 다를 때), title, note, late(첫날 안내), free(그날 무료인 곳), skip(그날 고를 수 없는 도시), events:[...]}  also는 그날 들를 수 있는 다른 도시
            slots는 함께 정할 자리 [때, 도시, 그때 없는 사람]. 이미 예약했거나 이동하는 때는 넣지 않는다
   events   {id, time:"HH:MM", tz:"Asia/Seoul"|"Asia/Tokyo"(이탈리아 시각이 아닐 때만), type, title, it, addr, phone, url, note, place, who:["이름"](일부만 해당할 때), book(예약 id, e티켓 버튼), about:"오전"(시간 미정일 때 time 대신 보여줄 말), todo(명소 카드 id), mins(차나 기차로 걸리는 분)}
            type: flight train car stay food sight shop walk rest
   bookings {id, kind:"flight|stay|train|car|ticket|food", title, when, detail, status:"미예약|예약 예정|예약 완료|취소",
             deadline:{date, label}, addr, phone, url, home(돌아오는 항공편), city·from·to·out(숙소: 도시, 묵는 날, 그날 없는 사람),
             flight:{air, cabin, bag, note, seats:[[이름, 좌석 또는 ""]], legs:[{no, from:[공항, 도시, 터미널], to, dep:[날짜, 현지 시각], arr, dur, stop}]}}
             항공편이 아닌 예약의 상태와 숙소 주소는 가족이 앱에서 고칠 수 있고, 고친 값(book/<id>)이 이긴다
             숙소는 lat, lon(가까운 카드를 찾을 때), gallery:[{title:"공용 시설"|"예약 객실", shots:[[비공개 사진 id, 설명, 너비, 높이]], list:[[이름, 설명]], url}], services:[[묶음 이름, [내용]]],
             pic, picNote(사진이 없을 때 대신 보일 명소 카드 id와 설명), credit
   places   [{id, city:"roma", kind, name, it, img(비공개 사진 id), inn(이어진 숙소의 예약 id), off_site(숙소 밖이면 true), open:[일~토 문 여는 시각], ...명소 카드와 같은 항목}]  묵는 곳이 드러나는 카드
   tips     {date(그날 화면에 뜬다), due(그때까지 챙길 일일 때), title, text}  꿀팁
   away     {"날짜 도시": 그날 식사 시간이 겹치는 이유}, climate {도시: [낮, 밤, 비 오는 날]}, cards {명소 카드 id: 가족에게만 보일 내용}
   id는 한 번 정하면 바꾸지 않는다. 메모와 사진이 id에 연결된다. */
window.TRIP = {
  id: "italy-2027", locked: true,
  title: "아버님 칠순 기념 이탈리아 가족여행",
  tz: "Europe/Rome",
  cities: [
    { id: "rome", name: "로마", it: "Roma", lat: 41.9, lon: 12.5 },
    { id: "florence", name: "피렌체", it: "Firenze", lat: 43.77, lon: 11.26 },
    { id: "modena", name: "모데나", it: "Modena", lat: 44.65, lon: 10.93, photo: "modena" },
    { id: "milan", name: "밀라노", it: "Milano", lat: 45.46, lon: 9.19 }
  ],
  members: [], days: [], bookings: [], tips: [], votes: []
};
try { const t = JSON.parse(localStorage.getItem("italy-2027:trip")); if (t?.id === window.TRIP.id && t.days) window.TRIP = t; } catch { /* 아직 받지 않았거나 저장 공간을 못 쓰는 기기 */ }
