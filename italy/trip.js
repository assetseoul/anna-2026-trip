/* 여행 데이터. 확정되는 대로 이 파일만 고치면 앱 전체에 반영된다.
   공개 저장소이므로 예약번호·항공권번호·여권·금액·성이 붙은 이름은 여기에 적지 않는다.
   (예약번호는 앱의 예약 화면에서 각자 기기에만 메모한다.)

   members  ["이름", ...]
   cities   {id, name, it, lat, lon}
   days     {date:"YYYY-MM-DD", city:"rome", title, note, events:[...]}  city가 미정이면 생략. also는 그날 들를 수 있는 다른 도시
            slots는 함께 정할 자리 [때, 도시, 그때 없는 사람]. 이미 예약했거나 이동하는 때는 넣지 않는다
   events   {id, time:"HH:MM", tz:"Asia/Seoul"|"Asia/Tokyo"(이탈리아 시각이 아닐 때만), type, title, it, addr, phone, url, note, status, place, who:["이름"](일부만 해당할 때), book(예약 id, e티켓 버튼), about:"오전"(시간 미정일 때 time 대신 보여줄 말), todo(명소 카드 id)}
            type: flight train car stay food sight shop walk rest
   bookings {id, kind:"flight|stay|train|car|ticket|food", title, when, detail, status:"확정|대기|필요",
             deadline:{date, label}, addr, phone, url,
             flight:{air, cabin, bag, note, seats:[[이름, 좌석 또는 ""]], legs:[{no, from:[공항, 도시, 터미널], to, dep:[날짜, 현지 시각], arr, dur, stop}]}}
   tips     {date(그날 화면에 뜬다), due(그때까지 챙길 일일 때), title, text}  꿀팁
   votes    {id, q, note, choices:[{id, title, note}]}
   place는 places.js의 명소 id. 적으면 일정에서 명소 카드로 이어진다.
   id는 한 번 정하면 바꾸지 않는다. 완료 표시와 메모가 id에 연결된다. */
window.TRIP = {
  id: "italy-2027",
  title: "아버님 칠순 기념 이탈리아 가족여행",
  subtitle: "2027 첫 가족 여행",
  tz: "Europe/Rome",
  start: "2027-05-01",
  end: "2027-05-09",
  members: ["세원", "영학", "영심", "인현", "영은", "규식"],
  cities: [
    { id: "rome", name: "로마", it: "Roma", lat: 41.9, lon: 12.5 },
    { id: "florence", name: "피렌체", it: "Firenze", lat: 43.77, lon: 11.26 },
    { id: "modena", name: "모데나", it: "Modena", lat: 44.65, lon: 10.93, photo: "modena" },
    { id: "milan", name: "밀라노", it: "Milano", lat: 45.46, lon: 9.19 }
  ],
  /* 갈 수도 있는 도시: 명소 메뉴에서 도시 이름 아래에 보여줄 말 */
  maybe: {
    verona: "아직 정하지 않은 도시입니다. 밀라노에서 기차로 1시간 15분쯤 걸리고, 6일에 모데나에서 밀라노로 가는 길에 들를 수도 있습니다.",
    venezia: "아직 정하지 않은 도시입니다. 피렌체에서는 기차로 2시간 15분쯤, 밀라노에서는 2시간 30분쯤 걸립니다. 하루만 다녀오는 사람은 날짜에 따라 미리 입장 등록을 하고 요금을 내야 하니, 가기로 하면 먼저 확인하세요."
  },
  days: [
    { date: "2027-05-01", city: "rome", title: "로마로 모이는 날", note: "인천에서 다섯 명, 도쿄에서 규식. 로마 공항 T3에 15분 차이로 도착합니다.", events: [
      { id: "f-ke706", book: "b-ke931", time: "09:20", tz: "Asia/Tokyo", type: "flight", title: "나리타 출발, 인천 경유", it: "KE706", who: ["규식"], note: "나리타 T1 출발, 인천 T2 11:45 도착. 환승 1시간 35분" },
      { id: "f-tw405", book: "b-tw405", time: "12:40", tz: "Asia/Seoul", type: "flight", title: "인천 출발", it: "TW405", who: ["세원", "영학", "영심", "인현", "영은"], note: "인천 T1. 직항 13시간 35분, 위탁수하물 1인 23kg" },
      { id: "f-ke931", book: "b-ke931", time: "13:20", tz: "Asia/Seoul", type: "flight", title: "인천 출발", it: "KE931", who: ["규식"], note: "인천 T2" },
      { id: "a-tw405", book: "b-tw405", time: "19:15", type: "flight", title: "로마 도착", it: "TW405, Fiumicino T3", addr: "Aeroporto di Roma Fiumicino, Terminal 3", who: ["세원", "영학", "영심", "인현", "영은"] },
      { id: "a-ke931", book: "b-ke931", time: "19:30", type: "flight", title: "로마 도착", it: "KE931, Fiumicino T3", addr: "Aeroporto di Roma Fiumicino, Terminal 3", who: ["규식"] }
    ] },
    { date: "2027-05-02", slots: [["오전", "roma"], ["점심", "roma"], ["오후", "roma"], ["저녁", "roma"], ["밤", "roma"]],
      city: "rome", title: "로마 첫 번째 하루", events: [] },
    { date: "2027-05-03", slots: [["오전", "roma"], ["점심", "roma"], ["오후", "roma"], ["저녁", "roma"], ["밤", "roma"]],
      city: "rome", title: "로마 두 번째 하루", events: [] },
    { date: "2027-05-04", slots: [["점심", "firenze"], ["오후", "firenze"], ["저녁", "firenze"], ["밤", "firenze"]],
      city: "florence", title: "로마에서 피렌체로", note: "오전에 기차로 옮기고 오후부터 피렌체를 봅니다.", events: [
      { id: "t-rofi", book: "b-rofi", time: "10:00", about: "오전", type: "train", title: "로마에서 피렌체로 이동", it: "Roma Termini – Firenze S. M. Novella", addr: "Roma Termini", note: "고속열차로 1시간 30분쯤. 열차 시간은 아직 정하지 않았습니다" }
    ] },
    { date: "2027-05-05", slots: [["오전", "firenze"], ["점심", "firenze"], ["오후", "firenze"], ["저녁", "firenze"], ["밤", "firenze"]],
      city: "florence", also: ["Venezia"], title: "피렌체에서 온종일", events: [] },
    { date: "2027-05-06", slots: [["저녁", "milano"], ["밤", "milano"]],
      city: "modena", also: ["Bologna", "Milano", "Verona"], title: "모데나에서\u00a0점심, 밀라노로", events: [
      { id: "t-fimo", book: "b-car", time: "09:30", about: "오전", type: "car", title: "피렌체에서 모데나로 이동", it: "Firenze – Modena", addr: "Via Stella 22, 41121 Modena", note: "전세 차량으로 2시간쯤. 바로 가면 9시 30분쯤, 볼로냐에 들르면 8시쯤 출발하세요" },
      { id: "x-bologna", time: "09:31", about: "선택", type: "walk", title: "볼로냐 잠깐 들르기", it: "Piazza Maggiore, Bologna", addr: "Piazza Maggiore, Bologna", note: "갈 수도 있는 일정. 8시쯤 피렌체에서 출발하면 볼로냐에서 1시간쯤 걷고 점심에 맞출 수 있습니다" },
      { id: "l-franc", book: "b-franc", time: "12:30", type: "food", title: "오스테리아 프란체스카나 점심", it: "Osteria Francescana", addr: "Osteria Francescana, Via Stella 22, 41121 Modena", url: "https://osteriafrancescana.it/", todo: "francescana", note: "예약 확정" },
      { id: "t-momi", book: "b-car", time: "16:30", about: "오후", type: "car", title: "모데나에서 밀라노로 이동", it: "Modena – Milano", addr: "Milano", note: "전세 차량으로 2시간 30분쯤. 출발 시각은 아직 정하지 않았습니다" }
    ] },
    { date: "2027-05-07", slots: [["오전", "milano"], ["점심", "milano"], ["오후", "milano"], ["저녁", "milano", ["규식", "영은"]]],
      city: "milan", also: ["Verona", "Venezia"], title: "규식, 영은 먼저 출발", events: [
      { id: "f-ke928-07", book: "b-ke928-07", time: "22:00", type: "flight", title: "밀라노 출발, 인천 경유 도쿄행", it: "KE928, Malpensa T1", addr: "Aeroporto di Milano Malpensa, Terminal 1", who: ["규식", "영은"], note: "인천 T2에 다음 날 16:35 도착" }
    ] },
    { date: "2027-05-08", slots: [["오전", "milano", ["규식", "영은"]], ["점심", "milano", ["규식", "영은"]], ["오후", "milano", ["규식", "영은"]]],
      city: "milan", also: ["Verona", "Venezia"], title: "이탈리아 마지막 날", events: [
      { id: "a-ke928-07", book: "b-ke928-07", time: "16:35", tz: "Asia/Seoul", type: "flight", title: "인천 도착, 환승", it: "KE928", who: ["규식", "영은"], note: "인천 T2. 환승 3시간 55분" },
      { id: "f-ke717", book: "b-ke928-07", time: "20:30", tz: "Asia/Seoul", type: "flight", title: "인천 출발", it: "KE751", who: ["규식", "영은"], note: "인천 T2 출발, 하네다 T3 22:50 도착" },
      { id: "f-ke928-08", book: "b-ke928-08", time: "22:00", type: "flight", title: "밀라노 출발", it: "KE928, Malpensa T1", addr: "Aeroporto di Milano Malpensa, Terminal 1", who: ["세원", "영학", "영심", "인현"], note: "인천 T2에 다음 날 16:35 도착" }
    ] },
    { date: "2027-05-09", title: "집으로", events: [
      { id: "a-ke928-08", book: "b-ke928-08", time: "16:35", tz: "Asia/Seoul", type: "flight", title: "인천 도착", it: "KE928", who: ["세원", "영학", "영심", "인현"], note: "인천 T2" }
    ] }
  ],
  tips: [
    { date: "2027-05-02", title: "콜로세오가 무료인 날", text: "매달 첫 일요일은 국립 유적이 무료입니다. 예약을 받지 않아 줄이 길어요." },
    { date: "2027-05-02", title: "바티칸은 월요일에", text: "바티칸 미술관은 일요일에 보통 쉽니다. 5월 3일로 잡으세요." },
    { date: "2027-05-03", title: "보르게세는 쉬는 날", text: "월요일에 쉬는 미술관이 많습니다. 바티칸 미술관은 엽니다." },
    { date: "2027-05-04", title: "기차표는 미리", text: "고속열차는 일찍 살수록 여섯 자리를 나란히 고르기 좋습니다." },
    { date: "2027-05-05", title: "우피치는 시간 예약", text: "우피치와 다비드상은 예약하면 긴 줄을 피할 수 있습니다." },
    { date: "2027-05-06", title: "볼로냐에 들르면 8시 출발", text: "모데나로 바로 가면 9시 30분쯤 출발해도 12시 30분 점심에 여유가 있습니다." },
    { date: "2027-05-06", title: "내릴 곳과 짐", text: "식당 앞에 차가 설 수 있는지, 식사하는 동안 짐을 차에 두어도 되는지 업체에 확인하세요." },
    { date: "2027-05-06", due: "2027-04-29", title: "못 먹는 음식 알리기", text: "오스테리아 프란체스카나에는 일주일 전까지 알려야 합니다." },
    { date: "2027-05-06", due: "2027-05-02", title: "카드 한도 확인", text: "식사 나흘 전, 식당을 예약한 카드에 보증 승인이 잡힙니다." }
  ],
  bookings: [
    { id: "b-franc", todo: "francescana", kind: "food", title: "오스테리아 프란체스카나", it: "Osteria Francescana", when: "5월 6일 목요일 12:30", status: "확정", detail: "모데나. 마시모 보투라 셰프의 미슐랭 3스타 식당", addr: "Via Stella 22, 41121 Modena", url: "https://osteriafrancescana.it/" },
    { id: "b-rofi", kind: "train", title: "로마 – 피렌체 기차", when: "5월 4일 오전", status: "필요", detail: "고속열차는 일찍 살수록 자리를 고르기 좋습니다." },
    { id: "b-car", kind: "car", title: "모데나 가는 날 전세 차량", when: "5월 6일 목요일", status: "필요", detail: "피렌체에서 모데나를 거쳐 밀라노까지 이동합니다. 볼로냐에 들를 수도 있다고 미리 알려 두세요. 여섯 명과 큰 짐이 모두 실리는지 확인하세요." },
    { id: "b-tw405", tickets: [{ who: "세원", pages: ["tw405-sewon-1"] }, { who: "영학", pages: ["tw405-younghak-1"] }, { who: "영심", pages: ["tw405-youngsim-1"] }, { who: "인현", pages: ["tw405-inhyun-1"] }, { who: "영은", pages: ["tw405-youngeun-1"] }], kind: "flight", title: "인천 – 로마 TW405", when: "5월 1일 12:40 – 19:15", status: "확정", 
      flight: { air: "트리니티항공", cabin: "일반석", bag: "1인 23kg", seats: [["세원", "7E"], ["영학", "7F"], ["영은", "13D"], ["영심", "13E"], ["인현", "13F"]],
        legs: [{ no: "TW405", from: ["ICN", "인천", "T1"], to: ["FCO", "로마", "T3"], dep: ["2027-05-01", "12:40"], arr: ["2027-05-01", "19:15"], dur: "13시간 35분" }] } },
    { id: "b-ke931", tickets: [{ who: "규식", pages: ["ke-gyusik-b1", "ke-gyusik-b2"] }], kind: "flight", title: "도쿄 – 인천 – 로마 KE706, KE931", when: "5월 1일 09:20 – 19:30", status: "확정", 
      flight: { air: "대한항공", cabin: "일반석", bag: "1개", seats: [["규식", ""]],
        legs: [{ no: "KE706", from: ["NRT", "나리타", "T1"], to: ["ICN", "인천", "T2"], dep: ["2027-05-01", "09:20"], arr: ["2027-05-01", "11:45"], dur: "2시간 25분", stop: "인천에서 환승 1시간 35분" },
          { no: "KE931", from: ["ICN", "인천", "T2"], to: ["FCO", "로마", "T3"], dep: ["2027-05-01", "13:20"], arr: ["2027-05-01", "19:30"], dur: "13시간 10분" }] } },
    { id: "b-ke928-07", tickets: [{ who: "규식", pages: ["ke-gyusik-b1", "ke-gyusik-b2"] }, { who: "영은", pages: ["ke928-youngeun-b1", "ke928-youngeun-b2"] }], kind: "flight", title: "밀라노 – 인천 – 도쿄 KE928, KE751", when: "5월 7일 22:00 – 8일 22:50", status: "확정", 
      flight: { air: "대한항공", cabin: "일반석", bag: "1개", note: "영은의 짐은 도쿄까지 연결됩니다.", seats: [["규식", ""], ["영은", ""]],
        legs: [{ no: "KE928", from: ["MXP", "밀라노", "T1"], to: ["ICN", "인천", "T2"], dep: ["2027-05-07", "22:00"], arr: ["2027-05-08", "16:35"], dur: "11시간 35분", stop: "인천에서 환승 3시간 55분" },
          { no: "KE751", from: ["ICN", "인천", "T2"], to: ["HND", "하네다", "T3"], dep: ["2027-05-08", "20:30"], arr: ["2027-05-08", "22:50"], dur: "2시간 20분" }] } },
    { id: "b-ke928-08", tickets: [{ who: "세원", pages: ["ke928-sewon-1"] }, { who: "영심", pages: ["ke928-youngsim-1"] }, { who: "영학", pages: ["ke928-younghak-1"] }, { who: "인현", pages: ["ke928-inhyun-1"] }], kind: "flight", title: "밀라노 – 인천 KE928", when: "5월 8일 22:00 – 9일 16:35", status: "확정", 
      flight: { air: "대한항공", cabin: "일반석", bag: "1개", seats: [["세원", "31A"], ["영학", "31B"], ["인현", "31H"], ["영심", "31J"]],
        legs: [{ no: "KE928", from: ["MXP", "밀라노", "T1"], to: ["ICN", "인천", "T2"], dep: ["2027-05-08", "22:00"], arr: ["2027-05-09", "16:35"], dur: "11시간 35분" }] } }
  ],
  votes: []
};
