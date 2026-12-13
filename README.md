<div align="center">

# E C H O

**Turn sound into something you can see.**

*Sesinden doğan, seninle gelişen bir dijital varlık.*

### [▶ echo.amplify.app](https://echo.amplify.app/)

`React 19` · `TypeScript` · `Web Audio API` · `Canvas 2D` · `AWS Amplify Hosting`

<img src="qa-results/v2-demo-22s.png" alt="ECHO — sesten doğan, ışıktan bir dijital varlık" width="860" />

</div>

---

## Fikir

Sesimiz parmak izimiz gibi; tınısı, ritmi ve enerjisi bize özel.
**ECHO**, konuşmanın ilk saniyelerini dinler ve onu ışıktan bir varlığa dönüştürür.
Varlık doğduktan sonra kimliği sabit kalır, ama bedeni sesinle yaşamaya devam eder:
konuştukça şekil değiştirir, büyür ve evrilir.

> ECHO bir test değil, bir enstrümandır. Sesin ölçülebilir özelliklerini görsel bir dile çevirir.
> Kişilik, duygu ya da cinsiyet tespiti yapmaz.

## Deneyim

| Adım | Ne olur |
|---|---|
| **1 · Keşif** | Karanlık bir sahnede, doğmayı bekleyen bir ışık silüeti belirir. |
| **2 · Dinleme** | Mikrofon izni → 1,5 sn ortam sesi kalibrasyonu → ~8 sn konuşma. Canlı dalga formu ve derin/orta/tiz göstergeleri ekranda. |
| **3 · Doğuş** | Enerji çekirdekte toplanır, ışık patlar, beden biçimlenir; varlığın **adı, arketipi ve formu** ortaya çıkar. |
| **4 · Etkileşim** | Varlık sesine anlık tepki verir ve konuştukça **4 evrim aşamasından** geçer. |
| **5 · Yeni varlık** | *Yeni Varlık Oluştur* yeni bir analizle yepyeni bir kimlik doğurur. |

Mikrofon olmadan da çalışır: **Örnek Dönüşümü İzle** 58 saniyelik deterministik bir senaryoyla doğuşu, frekans etkilerini ve evrimi bölüm bölüm anlatır. **Beş Arketipi Gör** ise tüm türleri farklı formlarda arka arkaya gösterir.

## Beş arketip

| Arketip | Karakter | Hangi ses |
|---|---|---|
| **Kozmik** | Katmanlı taç yaprakları, yıldız tozlu filamentler, ileri aşamada büyük kanatlar | Parlak, akıcı, yumuşak |
| **Gelgit** | Su gibi akan zarlar, denizanası çanları, uzun dokunaçlar | Sakin, kesintisiz, derin |
| **Fırtına** | Bedeni saran dönen sarmallar, fırtına girdabı, şimşekler | Güçlü, türbülanslı |
| **Yankı** | Silüetin genişleyen yankı kabukları, ses dalgası uzantıları | Dengeli, ritmik konuşma |
| **Kıvılcım** | Alevden saçlar, alev dilleri ve kanatları, uçuşan közler | Kesik, vurgulu, enerjik |

Her arketip **feminen, maskülen ya da androjen** bir formda doğar. Saç stili, aksesuar ve bakış farklılaşan varyantlarla gelir. Form sesin **perdesinden** sanatsal olarak seçilir; perde belirsizse androjen form oluşur.

## Ses beden nasıl olur

**Kimlik bir kez kilitlenir.** İlk analizdeki enerji, dinamik, ritim, bant dağılımı, parlaklık, süreklilik ve ses perdesi; arketipi, formu, ismi ve renk tonunu belirler. Etkileşim sırasında yeniden sınıflandırma yapılmaz.

**Beden her an sesle değişir:**

| Ses özelliği | Bedendeki karşılığı |
|---|---|
| Derin tonlar (bas) | Omuzlar genişler, zarlar kalınlaşır, çekirdek büyür |
| Orta frekanslar | Saçlar, zarlar ve uzantılar kıvrılır |
| Tiz frekanslar | İnce filamentler ve damarlar dallanır |
| Ses yüksekliği | Işık, hareket ve enerji artar |
| Sürekli ses | Uzantılar uzar, kanatlar açılır |
| Ani ses (alkış vb.) | Şok dalgası, kıvılcım patlaması, anlık genişleme |
| Tını parlaklığı | Saç ve uzantıların yönü salınır |

**Evrim kalıcıdır:** İlk form → Hareket artışı → Yeni katmanlar → Gelişmiş form. Aşamalar yalnızca ileri gider.

## Gizlilik

- Ses **kaydedilmez, saklanmaz, hiçbir yere gönderilmez.** Mikrofon hoparlöre bağlanmaz.
- Tüm analiz tarayıcıda, Web Audio API ile yapılır.
- Backend, veritabanı, harici API, yapay zekâ servisi, analitik ve uzak font **yoktur.**
- *Mikrofonu Durdur* tüm ses izlerini kapatır ve tamponları temizler.

## Teknik mimari

```text
Mikrofon ─┐
          ├─► Özellik çıkarımı ─► Ses profili ─► Kimlik (kilitli)
Demo ─────┘   RMS · 3 bant ·        8 sn          arketip · form ·
(sentetik)    merkez · vurgu ·                    varyant · tohum
              perde (YIN)                │
                     │                   ▼
                     └──────────► Morfoloji + Evrim ─► Canvas 2D sahnesi
                                  (anlık)    (kalıcı)   figür · saç · yapılar ·
                                                        parçacıklar · bloom
```

- **Tek `requestAnimationFrame` döngüsü.** React yalnızca seyreltilmiş arayüz anlık görüntülerini alır; animasyon React durumunu her karede güncellemez.
- **Aynı boru hattı:** demo ve arketip turu, mikrofonla aynı analiz, kimlik ve çizim kodundan geçer. Sonuçlar önceden çizilmiş animasyonlar değildir.
- **Uyarlanabilir kalite:** piksel oranı en fazla 2'dir, yavaş cihazlarda ayrıntı otomatik azalır. `prefers-reduced-motion` desteklenir.
- **PNG dışa aktarma:** arayüz olmadan, o anki sanat eseri 2× çözünürlükte, arka planlı ya da şeffaf indirilir.

```text
src/
├── audio/        audioEngine · features · pitch · audioMath
├── entity/       profile · identity · morphology · evolution · session · archetypes
├── demo/         demoScript · showcase
├── experience/   ExperienceController
├── visual/       CanvasRenderer · scene · figure · hair · attachments · palette · primitives
└── components/   arayüz bileşenleri
```

## Çalıştırma

Node.js 22.12+ gerekir. Windows PowerShell'de `npm` yerine `npm.cmd` kullanın.

```powershell
npm ci
npm run dev        # geliştirme sunucusu: http://localhost:5173
npm test           # 34 birim testi
npm run build      # üretim derlemesi → dist/
npm run preview    # derlenmiş sürümü yerelde göster
```

Mikrofon yalnızca `localhost` ya da HTTPS üzerinde çalışır.

## AWS Amplify ile yayınlama

Uygulama tamamen statiktir; sunucu, ortam değişkeni ya da AWS SDK gerekmez.

1. `npm run build` ile derleyin, ardından `dist/` **içeriğini** (klasörün kendisini değil) zip'leyin.
2. Amplify Console → **Create new app → Deploy without Git**.
3. Zip'i sürükleyin. **"needs to be built" seçeneğini işaretlemeyin**, çünkü dosyalar zaten derlenmiş. **Create and deploy** deyin.
4. Güncelleme için: **Deployments → Create deployment → production**, yeni zip.

> **Not:** Derleme çıktısı bilerek tek klasör düzeyindedir (`vite.config.ts` → `assetsDir: ''`). Amplify'ın zip yüklemesinde alt klasördeki dosyalar 404 vermişti.

## Dürüst sınırlar

- Arketip eşlemesi bilimsel değil, **sanatsal bir tasarım kararıdır**. Beş arketip olduğu için farklı kişiler aynı arketipi alabilir; isim, varyant ve renk tonu her doğuşta değişir.
- Sınıflandırma sentetik ses profilleriyle test edildi. Gerçek seslerdeki dağılım henüz geniş bir grupla ölçülmedi.
- Figürler prosedürel Canvas 2D çizimleridir; konsept görsellerindeki kadar ayrıntılı değildir.
- Tarayıcıda doğrulanan: derleme, testler, demo akışı ve konsolda hata olmaması. Fiziksel mikrofonla uçtan uca deneme ve mobil görünüm için kullanıcı denemesi önerilir.

<div align="center">

---

**ECHO** · *Sesini görünür kıl.*

</div>
