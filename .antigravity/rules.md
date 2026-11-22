# Proje Geliştirme Kuralları ve Mühendislik Standartları

## 1. Geliştirme İş Akışı (Planla -> Onayla -> Uygula -> Doğrula)
- Çok dosyalı veya mimari etki yaratan değişikliklerden önce kısa bir uygulama planı sun ve onay bekle.
- Yalnızca verilen görevin gerektirdiği dosyalara dokun; istenmeyen refaktör yapma.
- Her değişiklik sonrası ilgili build, test veya lint komutlarını çalıştırarak doğrula.

## 2. Klasör ve Mimari Yapı
- Kök dizin yapısını koru (.antigravity/, .github/, docs/, src/, tests/).
- Mevcut isimlendirme kurallarına (naming conventions) birebir uy.

## 3. Paket ve Bağımlılık Kuralları
- Varlığından emin olmadığın kütüphane, SDK veya sürüm numarası uydurma.
- Mevcut paketlerle çözülebilen işler için yeni bağımlılık ekleme.

## 4. Güvenlik ve Gizli Bilgiler
- API anahtarları, şifreler veya token'ları asla kaynak koda yazma.
- Hassas ayarları ortam değişkenlerinden (.env, User Secrets) oku; yeni anahtarları .env.example dosyasına ekle.

## 5. Git ve Son Kontrol
- Tüm commit mesajlarını İngilizce ve Conventional Commits formatında yaz (feat:, fix:, refactor:, docs:, chore:).
- Teslim öncesi: Build başarılı, testler geçiyor, debug kodu/secret yok, git status temiz.
