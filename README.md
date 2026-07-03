# Depo ve Stok Hareket Yönetim Sistemi

## Proje Hakkında

Bu proje, depolar arası sevk, müşterilere satış/çıkış ve barkod terminali destekli stok giriş-çıkış işlemlerini yöneten dinamik bir web uygulamasıdır. Modern ve responsive tasarımı sayesinde hem masaüstü hem de mobil cihazlarda sorunsuz çalışır.

## Özellikler

### ✅ Mevcut Özellikler

1. **Dashboard**
   - Toplam ürün, depo ve hareket istatistikleri
   - Kritik stok uyarıları
   - Son stok hareketleri görüntüleme
   - Hızlı barkod tarama

2. **Barkod Entegrasyonu**
   - Manuel barkod girişi
   - Kamera destekli barkod tarama (tarayıcı desteği gerekli)
   - Barkod ile ürün bilgisi sorgulama
   - Stok durumu kontrolü

3. **Stok İşlemleri**
   - **Stok Girişi**: Yeni ürünlerin depoya girişi
   - **Depo Transferi**: Depolar arası ürün sevkıyatı
   - **Müşteri Çıkışı**: Müşterilere ürün satışı
   - Tüm işlemlerin tarih ve detaylarıyla kaydı

4. **Raporlama Sistemi**
   - Stok durumu grafiği
   - Hareket türüne göre dağılım grafiği
   - Tarih aralıklı detaylı raporlama
   - Depo bazlı filtreleme

5. **Yönetim Paneli**
   - Ürün ekleme/düzenleme
   - Depo ekleme/düzenleme
   - Müşteri ekleme/düzenleme
   - Liste görüntüleme

6. **Veri Yönetimi**
   - RESTful API tabanlı veri saklama
   - CRUD (Create, Read, Update, Delete) işlemleri
   - Gerçek zamanlı veri güncelleme

### 📱 Teknik Detaylar

- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **UI Framework**: Bootstrap 5
- **İkonlar**: Font Awesome 6
- **Grafikler**: Chart.js
- **Veri Saklama**: RESTful Table API
- **Responsive**: Mobil uyumlu tasarım

## Kurulum ve Kullanım

### Gereksinimler
- Modern bir web tarayıcısı (Chrome, Firefox, Safari, Edge)
- İnternet bağlantısı (CDN kaynakları için)

### Kullanım
1. Projeyi açın
2. `index.html` dosyasını tarayıcınızda açın
3. Navigasyon menüsünden istediğiniz bölüme geçin

## Veri Modeli

### Ürünler Tablosu
- **Barkod No**: Anahtar alan
- **Ürün Adı**: Ürün tanımı
- **Kategori**: Ürün kategorisi
- **Birim**: Ölçü birimi (adet, kg, litre vb.)
- **Kritik Stok Seviyesi**: Uyarı için minimum stok miktarı

### Depolar Tablosu
- **Depo Adı**: Depo tanımı
- **Lokasyon**: Coğrafi konum
- **Sorumlu**: Depo sorumlusu

### Stok Hareketleri Tablosu
- **İşlem Tipi**: Giriş, Sevk, Çıkış
- **Kaynak Depo**: Hareketin başladığı depo
- **Hedef Depo/Müşteri**: Hareketin hedefi
- **Ürün**: Ürün barkodu
- **Miktar**: Hareket miktarı
- **Tarih**: İşlem tarihi

### Müşteriler Tablosu
- **Müşteri Adı**: Müşteri tanımı
- **İletişim**: E-posta/telefon
- **Adres**: Fiziksel adres

## Kullanıcı Arayüzü

### Ana Bölümler

1. **Dashboard**: Genel bakış ve istatistikler
2. **Stok İşlemleri**: Tüm stok hareketleri
3. **Raporlar**: Grafiksel raporlar
4. **Yönetim**: Ürün/depo/müşteri yönetimi

### Hızlı Erişim
- Tek tıklamayla stok girişi, transfer ve çıkış işlemleri
- Barkod okuma ile hızlı ürün sorgulama
- Güncel stok durumu takibi

## Geliştirilebilirlik

### 🔮 Gelecekteki Özellikler

1. **Seri No Takibi**
   - Her ürün için seri numarası takibi
   - Garanti ve servis yönetimi

2. **FIFO/LIFO Maliyetlendirme**
   - İlk giren ilk çıkar / Son giren ilk çıkar
   - Maliyet analizleri

3. **Gelişmiş Raporlama**
   - Excel/PDF dışa aktarma
   - Detaylı analiz raporları
   - Trend analizleri

4. **Kullanıcı Yönetimi**
   - Çoklu kullanıcı desteği
   - Yetkilendirme sistemi

5. **Entegrasyonlar**
   - ERP sistemleri ile entegrasyon
   - E-fatura/e-irsaliye desteği

6. **Mobil Uygulama**
   - PWA (Progressive Web App) desteği
   - Offline çalışma
   - Push bildirimleri

## Güvenlik ve Veri Bütünlüğü

- Tüm veri işlemleri RESTful API üzerinden güvenli şekilde yapılır
- İstemci tarafında veri doğrulama
- Hata yönetimi ve kullanıcı bildirimleri

## Performans

- Lazy loading ile optimize edilmiş yükleme
- CDN kullanımı ile hızlı içerik dağıtımı
- Veri önbellekleme mekanizmaları
- Responsive tasarım ile mobil uyum

## Destek ve Katkı

Bu proje açık kaynaklıdır ve geliştirmeye açıktır. Katkıda bulunmak için:

1. Fork yapın
2. Feature branch oluşturun
3. Değişikliklerinizi yapın
4. Pull request gönderin

## Lisans

Bu proje MIT lisansı altında lisanslanmıştır.

## İletişim

Herhangi bir sorunuz veya öneriniz varsa, lütfen proje sahibi ile iletişime geçin.

---

**Not**: Bu uygulama modern web tarayıcılarında test edilmiştir. En iyi performans için güncel bir tarayıcı kullanmanız önerilir.