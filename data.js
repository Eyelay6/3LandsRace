/* Harita, olaylar ve kartlar. Yeni kart ya da olay eklemek için bu dosyayı düzenle. */
(function (root) {
  // Yol sırasıyla kareler: x,y,etiket. K = kart, * = köprü başı, +n / -n = ileri / geri
  var PATH = {
    col: '420,180 420,200,K 420,220 420,240,+4 420,260 420,280 420,300,K 440,300 460,300,+2 480,300,-4 500,300 520,300 540,300,K 560,300 580,300,+6 600,300 620,300 640,300 660,300,-6 680,300,* 700,300 720,300 740,300,-7 760,300 780,300,+3 780,320 780,340,K 780,360 780,380 780,400 760,400 740,400 720,400,+4 700,400 680,400 660,400,K 640,400 620,400 600,400,+6 580,400 560,400 540,400,-5 520,400 500,400 480,400,K 480,420 480,440 480,460 480,480,-20 460,480,K 440,480,-4 420,480 420,500 420,520,+7 420,540 420,560,K 440,560 460,560 480,560,+7 500,560 520,560 540,560,K 560,560 580,560,* 600,560 620,560 640,560,K 660,560 680,560 700,560 720,560,K 720,540 720,520 720,500,-11 740,500 760,500 780,500,K 780,520 780,540 780,560,+4 780,580 780,600 760,600 740,600,K 720,600 720,620 720,640 720,660,+3',
    buz: '720,680,K 700,680,-8 680,680 660,680 640,680 620,680 600,680,-3 580,680,K 560,680 540,680 520,680,+9 520,700 520,720 520,740 520,760,K 520,780 520,800,* 520,820 520,840 520,860 520,880,-7 500,880 480,880 460,880,+3 440,880 420,880,K 400,880 380,880,+9 360,880 340,880 320,880,-8 320,860,K 320,840 320,820 320,800,* 320,780,-2 320,760 320,740,K 320,720,+3 320,700 320,680 300,680 280,680,+5',
    orman: '280,660 280,640,K 260,640 240,640 220,640 200,640 180,640,-5 160,640,* 140,640,K 120,640,+3 100,640 80,640,K 60,640 60,621,-12 60,602 60,583 60,563 60,544,+4 60,525,K 80,525 100,525 120,525 140,525,-4 160,525,* 180,525 200,525 220,525 240,525,+3 260,525 280,525,K 280,505 280,485 280,465,-6 280,445 280,425,-3 280,405 280,385 280,365,-8 260,365 240,365 220,365,+2 200,365 180,365 160,365,-5 140,365 120,365 100,365 80,365 60,365,-20 40,365 20,365'
  };

  var SQUARES = [null]; // 0 = Başlangıç
  ['col', 'buz', 'orman'].forEach(function (zone) {
    PATH[zone].split(' ').forEach(function (item) {
      var p = item.split(',');
      var tag = p[2] || '';
      var sq = { n: SQUARES.length, x: +p[0], y: +p[1], zone: zone, card: tag === 'K', delta: 0 };
      if (tag.charAt(0) === '+' || tag.charAt(0) === '-') sq.delta = parseInt(tag, 10);
      SQUARES.push(sq);
    });
  });
  var LAST = SQUARES.length - 1; // 182; bunu geçen kazanır

  // from -> to. İki yönlü köprülerde iki kayıt var.
  var BRIDGES = { 20: 35, 64: 96, 105: 123, 123: 105, 139: 155, 155: 139 };

  var EVENTS = {
    4: ['Deve kervanı', 'Kervancı seni devesine aldı.'],
    9: ['Serin vaha', 'Suyu içip güç topladın.'],
    10: ['Serap', 'Gördüğün gölün peşinden boşuna yürüdün.'],
    15: ['Kutsal kitap', 'Kumun altında buldun, yolun açıldı.'],
    19: ['Kum fırtınası', 'Göz gözü görmedi, geri savruldun.'],
    23: ['Akrep sokması', 'Panzehir için geri döndün.', 'zehir'],
    25: ['Eski harita', 'Kestirme bir patika keşfettin.'],
    33: ['Kum kayağı', 'Kırık bir kalkanla tepeden kaydın.'],
    39: ['Sihirli lamba', 'Cin seni ileri uçurdu.'],
    42: ['Çöl haydutları', 'Kaçarken yolunu şaşırdın.'],
    49: ['Büyük şanssızlık', 'Çölde kutup ayısına denk geldin!'],
    51: ['Mumya lahiti', 'Kapağı açtın ve lanetlendin.'],
    54: ['Firavunun tüneli', 'Gizli geçitten ilerledin.'],
    59: ['Altın bok böceği', 'Uğurlu tılsım adımlarını hızlandırdı.'],
    74: ['Piramit tuzağı', 'Zemin çöktü, dehlizde kayboldun.'],
    80: ['Bedevi rehber', 'Güvenli yolu gösterdi.'],
    88: ['Kuzey rüzgârı', 'Serin esinti seni buzullara taşıdı.'],
    90: ['Kaygan yamaç', 'Ta çöle kadar geri kaydın.'],
    95: ['İnce buz', 'Ayağın suya girdi, ateş yakmaya döndün.'],
    99: ['Husky kızağı', 'Köpekler seni rüzgâr gibi götürdü.'],
    109: ['Tipi', 'İzini kaybedip geri döndün.'],
    112: ['Penguen kaydırağı', 'Karnının üstünde kaydın.'],
    116: ['Balina sırtı', 'Dev bir balina seni karşıya geçirdi.'],
    119: ['Kutup ayısı', 'Uyandırdın, arkana bakmadan kaçtın.'],
    124: ['Donmuş parmaklar', 'Isınmak için geri çekildin.'],
    127: ['Eskimo çorbası', 'İgluda ısınıp canlandın.'],
    131: ['Kuzey ışıkları', 'Işığı takip edip ormana ulaştın.'],
    138: ['Arı kovanı', 'Arılardan kaçtın.', 'zehir'],
    141: ['Sarmaşık salıncağı', 'Daldan dala atladın.'],
    145: ['Yılan sokması', 'Şifacı kulübesine taşındın.', 'zehir'],
    149: ['Konuşan baykuş', 'Doğru yolu fısıldadı.'],
    154: ['Avcı tuzağı', 'Ağa takıldın.'],
    159: ['Geyik dostu', 'Seni sırtında taşıdı.'],
    164: ['Zehirli mantar', 'Başın döndü, geri yürüdün.', 'zehir'],
    166: ['Dikenli çalılar', 'Dolanmak zorunda kaldın.'],
    169: ['Cadı büyüsü', 'Yollar birbirine karıştı.'],
    172: ['Orman meyveleri', 'Enerjin yerine geldi.'],
    175: ['Ayı ini', 'Sessizce geri çekildin.'],
    180: ['Kadim ağacın gazabı', 'Kökler seni yakalayıp geri fırlattı.']
  };

  // type: item (eşya) | good (ödül) | bad (ceza). group yalnızca eşyalarda.
  function item(id, group, name, text) { return { id: id, type: 'item', group: group, name: name, text: text }; }
  function good(id, name, text) { return { id: id, type: 'good', name: name, text: text }; }
  function bad(id, name, text) { return { id: id, type: 'bad', name: name, text: text }; }

  var CARDS = [
    item('tufek', 'saldiri', 'Pompalı tüfek', 'Aynı karedeki rakibi 10 kare geri gönder.'),
    item('sapan', 'saldiri', 'Sapan', 'Önünde en fazla 6 kare uzaktaki rakibi 3 kare geri gönder.'),
    item('kartopu', 'saldiri', 'Kartopu', 'Menzili 10: rakibin sonraki zarından 2 düşülür.'),
    item('kement', 'saldiri', 'Kement', 'Önünde en fazla 12 kare uzaktaki rakibi kendi karene çek.'),
    item('ag', 'saldiri', 'Ağ tuzağı', 'Bulunduğun kareye kur: gelen ilk rakip 1 tur bekler.'),
    item('sepet', 'saldiri', 'Yılan sepeti', 'Bulunduğun kareye bırak: gelen ilk rakip 5 kare geri gider.'),
    item('asa', 'saldiri', 'Buz asası', 'Menzili 8: seçtiğin rakip 1 tur donar.'),
    item('maymun', 'saldiri', 'Hırsız maymun', 'Bir rakibin envanterinden rastgele bir eşya al.'),
    item('kutsama', 'hareket', 'Büyücünün kutsaması', '3 kare ilerle.'),
    item('hali', 'hareket', 'Uçan halı', '8 kare ilerle.'),
    item('cift', 'hareket', 'Çift zar', 'Bu tur iki zar at, toplamı kadar ilerle.'),
    item('hileli', 'hareket', 'Hileli zar', 'Zar atmak yerine 1–6 arasından sayı seç.'),
    item('tas', 'hareket', 'Şans taşı', 'Zarı beğenmezsen bir kez daha at.'),
    item('pusula', 'hareket', 'Ters pusula', 'Zarını at, istersen geri ilerle.'),
    item('merdiven', 'hareket', 'İp merdiven', 'Önünde en fazla 6 kare uzaktaki köprüden ileri geç.'),
    item('degisim', 'hareket', 'Yer değiştirme aynası', 'Menzili 15: bir rakiple yer değiştir.'),
    item('kalkan', 'savunma', 'Kalkan', 'Sana yapılan bir saldırıyı engeller.'),
    item('yansitan', 'savunma', 'Yansıtan ayna', 'Sana yapılan saldırıyı saldırana çevirir.'),
    item('panzehir', 'savunma', 'Panzehir', 'Akrep, yılan, arı veya mantar karesini iptal eder.'),
    item('nazar', 'savunma', 'Nazar boncuğu', 'Çektiğin bir ceza kartını iptal eder.'),
    item('kurk', 'savunma', 'Kürk manto', 'Buzuldaki bir eksi kareyi iptal eder.'),
    item('ates', 'savunma', 'Kamp ateşi', 'Donma veya tur bekleme cezasını kaldırır.'),
    item('capa', 'savunma', 'Demir çapa', '5 kare ve üzeri geri gidişi yarıya indirir.'),
    item('kure', 'savunma', 'Kâhin küresi', 'Sonraki kart çekişinde 2 karttan birini seç.'),

    good('ruzgar', 'Arkadan esen rüzgâr', '3 kare ilerle.'),
    good('sansli', 'Şanslı gün', '4 kare ilerle.'),
    good('kervan', 'Gezgin kervan', '5 kare ilerle.'),
    good('at', 'Yaban atı', '6 kare ilerle.'),
    good('patika', 'Gizli patika', '8 kare ilerle.'),
    good('turdaha', 'Bir tur daha', 'Hemen tekrar zar at.'),
    good('kamp', 'Terk edilmiş kamp', 'Desteden çıkan ilk eşyayı al.'),
    good('melek', 'İyilik meleği', 'Sen ve en gerideki piyon 4 kare ilerleyin.'),
    good('izsurucu', 'İz sürücü', 'Önündeki en yakın rakiple arandaki farkın yarısı kadar ilerle (en fazla 10).'),
    good('yolkesen', 'Yol kesen', 'Rakiplerden en öndeki 4 kare geri gider.'),
    good('deprem', 'Deprem', 'Senin dışındaki herkes 2 kare geri gider.'),
    good('usta', 'Zar ustası', 'Bir zar at, iki katı kadar ilerle.'),

    bad('carik', 'Kopan çarık', '3 kare geri git.'),
    bad('yanlis', 'Yanlış yol', '5 kare geri git.'),
    bad('cig', 'Çığ', '7 kare geri git.'),
    bad('kumar', 'Kumar borcu', 'Zar at, çıkan sayı kadar geri git.'),
    bad('uyku', 'Derin uyku', '1 tur bekle.'),
    bad('deve', 'İnatçı deve', 'Sonraki zarının yarısı kadar ilerle (yukarı yuvarlanır).'),
    bad('nezle', 'Nezle', 'Sonraki zarından 2 düşülür.'),
    bad('delik', 'Delik çanta', 'Bir eşyanı desteye geri koy.'),
    bad('hediye', 'Zoraki hediye', 'Bir eşyanı seçtiğin rakibe ver.'),
    bad('buyu', 'Kara büyü', 'Hemen arkandaki piyonla yer değiştir.'),
    bad('kasirga', 'Kasırga', 'Sen dahil herkes 3 kare geri gider.'),
    bad('hafiza', 'Kaybolan hafıza', 'Zar at: 1–3 gelirse 6 kare geri git.')
  ];

  var CARD = {};
  CARDS.forEach(function (c) { CARD[c.id] = c; });

  var DATA = {
    SQUARES: SQUARES, LAST: LAST, BRIDGES: BRIDGES, EVENTS: EVENTS, CARDS: CARDS, CARD: CARD,
    COLORS: ['#E5383B', '#1D63D8', '#F4C20D', '#111111', '#FF7A00', '#E040C0'],
    COLOR_NAMES: ['Kırmızı', 'Mavi', 'Sarı', 'Siyah', 'Turuncu', 'Pembe'],
    MAX_INV: 6
  };
  root.DATA = DATA;
  if (typeof module !== 'undefined') module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
