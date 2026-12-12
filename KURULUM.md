# Antalya Ulaşım — Kurulum Rehberi (ebeveyn için)

Toplam süre: yaklaşık 20–30 dakika. Bunu bir kere yapacaksınız.

## 1. Google anahtarını alın (yaklaşık 15 dk)

Uygulama otobüs bilgisini Google'dan alır. Bunun için bir "API anahtarı" gerekiyor.

1. Bilgisayardan **https://console.cloud.google.com** adresine gidin ve Google hesabınızla giriş yapın.
2. Üstteki proje seçiciden **Yeni Proje** oluşturun. Adını örneğin `antalya-ulasim` koyun.
3. Sol menüden **Faturalandırma (Billing)** bölümüne girin ve bir kredi kartı tanımlayın.
   - Google her ay belirli bir ücretsiz kullanım hakkı veriyor. Bir öğrencinin günlük kullanımı büyük ihtimalle bu sınırın içinde kalır.
   - İçiniz rahat etsin diye **Bütçeler ve uyarılar (Budgets & alerts)** bölümünden örneğin 1 $'lık bir bütçe uyarısı kurun. Böylece bir ücret oluşmaya başlarsa e-posta alırsınız.
4. **API'ler ve Hizmetler → Kitaplık (Library)** bölümünde şu iki hizmeti arayıp **Etkinleştir (Enable)** düğmesine basın:
   - **Routes API**
   - **Places API (New)**
5. **API'ler ve Hizmetler → Kimlik Bilgileri (Credentials) → Kimlik bilgisi oluştur → API anahtarı** adımlarını izleyin. `AIza…` ile başlayan bir anahtar çıkacak.
6. Anahtarın yanındaki kaleme basıp **kısıtlayın**. Bu önemli, çünkü böylece anahtarı başkası kullanamaz:
   - **Uygulama kısıtlamaları:** *Web siteleri (HTTP yönlendirenler)*. Buraya 2. adımda alacağınız adresi yazın, örneğin `https://KULLANICIADINIZ.github.io/*`
   - **API kısıtlamaları:** *Anahtarı kısıtla* seçeneğini işaretleyin ve sadece **Routes API** ile **Places API (New)** hizmetlerini seçin.
   - Kaydedin.

## 2. Uygulamayı internette yayınlayın (yaklaşık 10 dk)

Uygulama birkaç dosyadan oluşan bir web sayfası. Ücretsiz olarak GitHub Pages'te yayımlanabilir.

1. **https://github.com** adresinde ücretsiz bir hesap açın.
2. `antalya-ulasim` adında yeni bir depo (repository) oluşturun ve bu klasördeki dosyaları yükleyin. (Bu adımı sizin yerinize ben de yapabilirim.)
3. Depoda **Settings → Pages** bölümüne girin. **Branch: main** ve **/ (root)** seçip kaydedin.
4. Birkaç dakika sonra uygulama şu adreste açılır: `https://KULLANICIADINIZ.github.io/antalya-ulasim/`

## 3. Oğlunuzun telefonuna kurun (yaklaşık 3 dk)

1. Telefonda yukarıdaki adresi açın.
   - **iPhone:** Safari ile açın → Paylaş düğmesi → **Ana Ekrana Ekle**.
   - **Android:** Chrome ile açın → ⋮ menüsü → **Ana ekrana ekle** (veya **Uygulamayı yükle**).
2. Uygulamayı açın, **⚙ Yerlerimi düzenle** düğmesine basın, ardından en alttaki **Ayarlar (ebeveyn için)** bölümünü açın. 1. adımda aldığınız anahtarı yapıştırıp **Anahtarı kaydet** düğmesine basın.
3. Aynı ekranda **Ev**, **Okul**, **Dershane** gibi yerleri ekleyin. Bu yerler ana ekranda büyük düğmeler olarak görünecek.
4. İlk aramada telefon konum izni isteyecek. **İzin ver** deyin.

## Sorun olursa

| Ekranda görünen | Ne yapmalı |
|---|---|
| "Google anahtarı ayarlanmamış" | Yukarıdaki 3. bölümün 2. adımını yapın. |
| "Google anahtarı çalışmıyor" | Anahtarın kısıtlamasındaki adresin, uygulamanın adresiyle aynı olduğunu ve iki API'nin etkin olduğunu kontrol edin. |
| "Konumunu alamadım" | Telefon ayarlarından tarayıcıya konum izni verin ya da "Nereden" kutusuna başlangıç yerini yazın. |
| "Rota bulunamadı" | Alttaki "Google Haritalar'da aç" düğmesine basın. |

## Geliştirici notları

- Testler: `npm test` (mantık) ve `npm run smoke` (arayüz; Playwright ve python3 gerekir).
- Anahtar istenirse `js/config.example.js` dosyası `js/config.js` adıyla kopyalanarak da verilebilir. Uygulamada girilen anahtar önceliklidir.
