# Antalya Ulaşım – Tasarım (kısa)

## Amaç ve neden
Liseye giden oğul için Antalya'da bir yerden başka bir yere toplu taşımayla
nasıl gidileceğini **sade ve kolay anlaşılır** şekilde gösteren uygulama.
Google Haritalar Antalya otobüs tarifini veriyor (kullanıcı doğruladı); sorun
veri değil, ekranın karmaşıklığı.

## Hedefler
- Nereden / nereye seç → tek bakışta anlaşılan adım adım tarif.
- "Ev", "Okul" gibi kayıtlı yerler için tek dokunuşla tarif.
- Telefonda rahat kullanım (büyük yazı, az öğe), Türkçe.

## Hedef dışı
- Canlı otobüs takibi, AntalyaKart bakiye, bilet, hesap/giriş.
- Kendi rota hesaplama motoru veya kendi hat verisi.

## Başarısızlık sayılacak durumlar (anti-hedef)
- Ekranın Google Haritalar kadar kalabalık olması.
- Yanlış durakta inmesine yol açacak belirsiz anlatım.

## Kısıtlar
- Rota verisi Google Routes API (toplu taşıma modu) → Google Cloud hesabı,
  kredi kartı ve API anahtarı (ebeveyn açar). Aylık ücretsiz kotada kalması beklenir.
- Anahtar tarayıcıda olacağından yalnızca uygulamanın adresine kısıtlanmalı.

## Yaklaşımlar
1. **Google'dan veri + kendi sade ekranımız — SEÇİLDİ.** Her yerden her yere,
   tam istediğimiz sadelik. Bedeli: Google Cloud hesabı/anahtar.
2. Anahtarsız: kayıtlı yer düğmeleri Google Haritalar'ı açar. Ücretsiz ama tarif
   ekranı Google'ın kendisi → sadelik hedefini karşılamıyor. (Yedek olarak eklenecek.)
3. Elle girilen sabit güzergâhlar. Doğru ama sadece bilinen yerler.

## Tasarım
- **Biçim (benim kararım):** Telefonda çalışan, ana ekrana eklenebilen tek
  sayfalık web uygulaması (PWA). Mağaza gerekmez, iPhone/Android ikisinde de çalışır.
- **Ana ekran:** "Nereden" (varsayılan: Konumum) ve "Nereye" (yazınca öneri çıkar),
  altında büyük kayıtlı yer düğmeleri (Ev, Okul, …). Çıkış saati varsayılan "şimdi".
- **Sonuç ekranı:** En iyi 1 rota büyük, 2 alternatif küçük. Üstte toplam süre ve
  varış saati. Altında numaralı adımlar:
  🚶 5 dk yürü → "Meltem Durağı"
  🚌 KC06'ya bin (yön: …) · 08:12'de kalkar
  ⏹ 8 durak sonra "Cumhuriyet Lisesi" durağında in
  🚶 2 dk yürü
  Her adımda küçük harita ikonu; tıklayınca o durağı haritada gösterir.
- **Yedek:** Rota bulunamazsa / hata olursa "Google Haritalar'da aç" düğmesi.
- **Kayıtlı yerler:** Ayarlar ekranından eklenir/silinir, telefonda saklanır.

## Uygulayıcıya kalanlar
- Barındırma yeri (GitHub Pages / Netlify vb.), görsel stil ayrıntıları,
  hata mesajlarının metni, adres öneri hizmetinin (Places) tam kullanımı.
