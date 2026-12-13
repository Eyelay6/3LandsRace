# Üç Diyar Yarışı

Üç mod: aynı cihazda (2–6), botlara karşı, online (oda koduyla).
"Aynı cihazda" ve "Botlara karşı" modları için kurulum gerekmez: `index.html` dosyasını tarayıcıda aç.

## 1. Firebase (yalnızca online mod için, ücretsiz Spark planı)

1. https://console.firebase.google.com adresinde yeni bir proje oluştur (Google Analytics gerekmez).
2. Proje sayfasında **Web** uygulaması ekle (`</>` simgesi). Sana gösterilen `firebaseConfig` değerlerini kopyala.
3. `firebase-config.js` dosyasında `window.FIREBASE_CONFIG = null;` satırındaki `null` yerine bu değerleri yapıştır.
4. **Authentication** → Sign-in method → **Anonymous** girişini aç.
5. **Firestore Database** → veritabanı oluştur (production mode).
6. Firestore → **Rules** sekmesine `firestore.rules` dosyasının tamamını yapıştır ve **Publish** de.

## 2. GitHub Pages (oyunu internette yayınlamak)

1. GitHub'da yeni bir depo aç (ücretsiz hesapta Pages için depo **Public** olmalı).
2. Bu klasördeki dosyaların hepsini depoya yükle (**Add file → Upload files**).
3. **Settings → Pages** → Source: **Deploy from a branch**, Branch: **main**, klasör: **/(root)** → Save.
4. Birkaç dakika sonra oyun `https://KULLANICIADIN.github.io/DEPOADI/` adresinde açılır.

## Online modun sınırları

- Rakiplerin envanteri ekranda gizlidir. Oyun durumu tek belgede tutulduğu için tarayıcı araçlarını bilen biri yine de okuyabilir; arkadaş arası oyun için tasarlandı, hileye karşı korumalı değildir (durum okunabilir ve değiştirilebilir).
- Sayfayı kapatan oyuncu "Online odaya geri dön" ile devam eder. Dönmezse, sırası gelince 45 saniye sonra kurucu "yerine bot oynasın" diyebilir.
- Biten odalar veritabanında kalır; istersen Firebase konsolundan `rooms` koleksiyonunu temizleyebilirsin.

## Ekleme yapmak

- Yeni olay, kart metni ve kare düzeni: `data.js`
- Kart etkileri ve kurallar: `engine.js` (yeni kartın etkisi `effect` ya da `attack` bölümüne yazılır)
- Botların davranışı: `bot.js`
