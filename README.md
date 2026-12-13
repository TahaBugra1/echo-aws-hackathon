# ECHO

Güncel deneyimde ilk ses başladıktan sonraki 8 saniyelik yerel analiz, Kıvılcım, Gelgit, Fırtına, Yankı veya Kozmik görsel arketipini seçer. Seçim ses yoğunluğu, yoğunluğun değişimi ve zaman alanı sıfır geçişlerinden türetilen titreşim dokusuna dayanır. Bu sanatsal eşleme ses türü ya da kişi tanıma yapmaz.

Kimlik Yeni Varlık Oluştur seçilene veya sayfa yeniden yüklenene kadar korunur. Mikrofon ile demo arasında geçiş ve demoyu tekrar oynatma kimliği değiştirmez. Etkileşim biriktikçe uzantılar gelişir. PNG Olarak İndir yalnızca mevcut Canvas görüntüsünü kaydeder. Fiziksel mikrofon ve sınıf ortamındaki performans son kullanıcı tarafından denenmelidir.

Sesini görünür kıl. Ses yoğunluğunu, tarayıcı içinde yaşayan bir dijital sanat sahnesine dönüştüren React + TypeScript uygulaması.

## Yerel çalıştırma

Node.js 22.12 veya üzeri kullanın. Windows PowerShell betik çalıştırma kısıtı varsa `npm` yerine `npm.cmd` kullanın.

```powershell
npm.cmd ci
npm.cmd run dev
```

Yerel adres: http://127.0.0.1:5173/ . Mikrofon için localhost veya HTTPS gerekir. `index.html` dosyasını doğrudan açmayın.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

`.npmrc`, npm 10'un Vitest isteğe bağlı eş bağımlılıklarını çözerken karşılaşılan hatasını önlemek için `legacy-peer-deps=true` içerir. Sürümler `package-lock.json` içinde sabitlenmiştir.

## Deneyim

- **Mikrofonu Başlat:** açık kullanıcı etkileşiminden sonra izin ister. Yaklaşık 1,5 saniye sessiz kalın; ortam sesi ölçüldükten sonra ses yoğunluğu sahneyi kontrol eder.
- **Sahne Demosunu Başlat:** mikrofon izni olmadan 25 saniyelik deterministik sahne çalıştırır. Sessizlik (0–3), uyanış (3–7), yükseliş (7–13), doruk (13–17), dinginlik (17–25).
- **Durdur:** mikrofon akışını, ses düğümlerini ve AudioContext'i temizler; sahne sakinleşir.
- **Tekrar Oynat:** demoyu baştan başlatır. Kaynak değiştirmek önceki mikrofon akışını durdurur.

Canvas 2D ile küre, akış halkaları ve parçacık ağı aynı normalize sinyale tepki verir. Tek `requestAnimationFrame` döngüsü kullanılır. Masaüstünde 68, dar ekranlarda 38 parçacık; piksel oranı en fazla 2. Küçük ekran yerleşimi ve azaltılmış hareket tercihi desteklenir.

## Gizlilik ve ayarlar

Ses kaydı, ses yükleme, örnek saklama, konuşma tanıma, harici API, analitik, uzaktan görsel veya font yoktur. AnalyserNode'un geçici örnek tamponu yalnızca yerel RMS hesabı için kullanılır ve durdurmada sıfırlanır. Mikrofon hoparlöre bağlanmaz. Kalibrasyon süresi, gürültü kapısı ve atak/salım parametreleri `src/audio/audioMath.ts`; görsel limitler `src/visual/visualConfig.ts` içindedir.

## AWS Amplify Hosting — Git olmadan yayınlama

Hazır **echo-amplify.zip** dosyasını kullanın. Yeniden paketlemek için proje kökünde:

```powershell
npm.cmd run build
Compress-Archive -Path .\dist\* -DestinationPath .\echo-amplify.zip -Force
```

1. AWS konsolunda **Amplify Hosting** sayfasını açın.
2. **Create new app → Deploy without Git → Next** seçin.
3. Uygulama adı `echo`, dal adı `production` girin.
4. Yöntem olarak **Drag and drop** seçip `echo-amplify.zip` yükleyin.
5. **Save and deploy** seçin; tamamlanınca verilen HTTPS adresini açın.
6. İlk olarak demoyu oynatın; ardından mikrofon izni vererek kalibrasyon, ses tepkisi ve Durdur düğmesini kontrol edin.

ZIP kökünde `index.html`, `favicon.svg` ve `assets/` bulunmalıdır; ZIP içinde üst `dist/` klasörü bulunmamalıdır. Yalnızca statik üretim dosyaları yüklenir. Backend, ortam değişkeni veya AWS SDK gerekmez. Tek sayfa kök adreste çalışır; ek rota ayarı gerektirmez.

Resmî yönerge: https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html

## Doğrulama durumu

Gerçek komut sonuçları `VERIFICATION.md` dosyasındadır. Otomatik testlerde ses hesapları, kalibrasyon, izin hataları, geç izin yanıtı, zaman aşımı, temizlik ve demo evreleri sınanır. Bu testler fiziksel mikrofon testinin yerini tutmaz.

Tarayıcı otomasyonu önceki Escape durdurmasından sonra erişim sağlayamadığı için masaüstü/mobil ekran kontrolü ve gerçek mikrofon testi tamamlanmadı. Yayın öncesi HTTPS üzerinde şu kısa kontrol yapılmalıdır:

- Demo izinsiz başlar, doruğa ulaşır, 25 saniyede biter; tekrar oynatma ve durdurma çalışır.
- Mikrofon açılışı → ortam ölçümü → ECHO aktif akışı tamamlanır; sesle küre ve halkalar canlanır.
- Durdur veya demo geçişinden sonra tarayıcının mikrofon göstergesi kapanır.
- İzin reddedilince hata açıklaması ve demo seçeneği görünür.
- 390 × 844 ve 1440 × 900 ekranlarda küre görünür, düğmeler erişilebilirdir.

## Dört dakikalık sunum akışı

- **0:00–0:30:** “ECHO, sesi yerel olarak ışığa ve harekete dönüştüren bir dijital sanat deneyimi.” İlk sahneyi gösterin.
- **0:30–1:00:** Sahne demosunu başlatın. Üç görsel katmanın yoğunlukla değişimini anlatın.
- **1:00–2:00:** Mikrofonu başlatın, ölçüm boyunca sessiz kalın; düşük ve güçlü sesle tepkiyi gösterin.
- **2:00–3:00:** Sessizlikte sakinleşmeyi, güvenli durdurmayı ve yerel ses işleme yaklaşımını anlatın.
- **3:00–4:00:** Demoyu tekrar oynatın; Canvas performansı ve AWS üzerinde statik HTTPS dağıtımını anlatın.

Mikrofon kullanılamazsa sunumun tamamını demo üzerinden yapabilirsiniz. Uygulama veri girişi istemez.
