# İmzalama — Yapay Zeka Destekli Sözleşme Risk Analizi (v1.0)

[![Release](https://img.shields.io/badge/release-v1.0-0F172A?style=flat-square)](https://github.com)
[![.NET 9](https://img.shields.io/badge/.NET-9.0-512BD4?style=flat-square&logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![Python FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11%2B-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Expo React Native](https://img.shields.io/badge/Expo-React%20Native%20%2B%20TS-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![pgvector](https://img.shields.io/badge/pgvector-Vector%20RAG-336791?style=flat-square&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Gemini Embeddings](https://img.shields.io/badge/Gemini%20Embeddings-gemini--embedding--001-4285F4?style=flat-square&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![KVKK Zero-Retention](https://img.shields.io/badge/KVKK-Zero--Retention%20%26%20PII%20Masking-16A34A?style=flat-square)](#temel-özellikler)

**İmzalama**, kira, iş ve genel sözleşmeleri imzalamadan önce saniyeler içinde inceleyerek Türk hukuku çerçevesindeki kritik riskleri, doğrudan kanun maddesi atıflarını ve uygulanabilir karşı teklif önerilerini sade bir Türkçe raporla sunan, KVKK ve gizlilik odaklı bir mobil uygulamadır.

---

## Temel Özellikler

- **TBK & 4857 Sayılı İş Kanunu Odaklı Risk Analizi:** Kira, iş ve genel sözleşmelerde seçilen taraf rolüne göre (*Kiracı / Kiraya Veren*, *Çalışan / İşveren*, *İmzalayan*) 0–100 arası risk puanı (deterministik hesaplama), **Kritik / Uyarı / Güvenli** madde sınıflandırması ve kopyalanabilir karşı teklif önerileri üretir.
- **Mevzuat Destekli Hukuki RAG Hattı (`pgvector` + `gemini-embedding-001`):** 6098 sayılı Türk Borçlar Kanunu (TBK) ve 4857 sayılı İş Kanunu'ndan yapılandırılmış **21 kritik kanun maddesi**, PostgreSQL (`pgvector`) üzerinde vektörleştirilerek saklanır. Kosinüs benzerliği (*cosine similarity*) ile semantik arama yapılarak analiz raporlarında doğrudan kanun maddesi atıfları (`TBK Md. 342`, `TBK Md. 352`, `TBK Md. 301`, `TBK Md. 325` vb.) üretilir; vektör araması erişilemez olduğunda sistem kesintisiz biçimde standart analize döner (*graceful fallback*).
- **KVKK & Gizlilik Odaklı Mimari:** Yüklenen sözleşme dosyaları diske veya bulut depolamaya kaydedilmez (**Zero-Retention**, yalnızca bellek içi işleme). LLM'e gönderilmeden önce **T.C. Kimlik No** (algoritmik doğrulamalı), **IBAN** (`[IBAN]`), **telefon numarası** ve **e-posta** verileri deterministik olarak maskelenir (**PII Masking**). Kullanıcılar tekil analiz raporlarını veya tüm analiz geçmişlerini tek dokunuşla kalıcı olarak silebilir.
- **PDF ve Çoklu Fotoğraf OCR Desteği:** Tek bir **PDF** (maks. 10 MB) veya kamera/galeriden **1–10 sayfa arası çoklu fotoğraf** (JPG, PNG, WEBP; toplam maks. 20 MB) yüklemeyi destekler. Görseller bellek içinde EXIF yön düzeltmesi ve boyut optimizasyonundan geçirilerek yerel OCR ve gerekli durumlarda Vision LLM fallback ile okunur.
- **Kredi / Hak Yönetimi:** Kullanıcı bazlı analiz hakkı takibi (varsayılan 3 ücretsiz hak), backend seviyesinde doğrulama (`HTTP 402`), okunamayan belgelerde (`HTTP 422`) veya servis hatalarında (`HTTP 502`) hak düşülmemesi ve 0 hak durumunda mobil arayüz koruması (`remainingCredits <= 0`) sunar.

---

## Sistem Mimarisi

Mobil istemci yapay zeka servisiyle doğrudan iletişim kurmaz; kimlik doğrulama (JWT), analiz hakkı kontrolü ve veritabanı işlemleri **.NET 9 Web API** tarafından yönetilir. **Python FastAPI** servisi ise belge okuma, PII maskeleme, **PostgreSQL (`pgvector`) + Gemini Embeddings (`gemini-embedding-001`)** tabanlı hukuki RAG araması ve yapılandırılmış LLM analizini yürütür.

```mermaid
flowchart LR
    Mobile["React Native (Expo)<br/>src/mobile"]
    API[".NET 9 Web API<br/>Clean Architecture + CQRS<br/>src/api (:5080)"]
    DB[("PostgreSQL 16 + pgvector<br/>Users, ContractAnalyses,<br/>RiskFindings, legal_articles (:5433)")]
    AI["Python FastAPI<br/>AI, OCR & RAG Service<br/>src/ai-service (:8001)"]
    Embed["Gemini Embeddings<br/>(gemini-embedding-001, 768d)"]
    LLM["OpenAI-Uyumlu LLM<br/>(Structured Output)"]

    Mobile -->|"HTTPS + JWT<br/>Multipart (1 PDF / 1-10 Görsel)"| API
    API -->|"EF Core (Yalnızca Maskelenmiş<br/>Analiz Özeti & Bulgular)"| DB
    API -->|"İç Ağ + X-Internal-Api-Key<br/>Bellek İçi Dosya Akışı"| AI
    AI -->|"1. PDF/OCR & PII Maskeleme<br/>2. Sorgu Vektörü"| Embed
    AI <-->|"3. Semantik Arama (Cosine Similarity)<br/>Top-K TBK & 4857 Maddeleri"| DB
    AI -->|"4. Maskelenmiş Metin +<br/>Mevzuat Bağlamı"| LLM
    LLM -->|"Pydantic v2 JSON<br/>(Açık Kanun Atıflı)"| AI
    AI -->|"5. Deterministik Risk Puanı"| API
```

### Hukuki RAG (Retrieval-Augmented Generation) Hattı
1. **Yapılandırılmış Mevzuat Vektörleştirme:** `src/ai-service/data/legal_articles.json` içerisinde tanımlı **21 kritik TBK ve 4857 sayılı İş Kanunu maddesi**, `Gemini Embeddings (gemini-embedding-001)` modeliyle 768 boyutlu vektörlere dönüştürülerek PostgreSQL `legal_articles` tablosuna (`pgvector`) idempotent (`ON CONFLICT DO UPDATE`) biçimde kaydedilir.
2. **Kosinüs Benzerliği ile Semantik Arama:** Maskelenmiş sözleşme metni analiz edilirken `pgvector` kosinüs uzaklık operatörü (`<=>`) kullanılarak sözleşme içeriğiyle en yüksek anlamsal benzerliğe sahip (`top_k=5`) kanun maddeleri çekilir.
3. **Açık Madde Atfı & Kesintisiz Yedekleme (Graceful Fallback):** Bulunan maddeler sistem istemine öncelikli referans bloğu olarak enjekte edilerek modelin `TBK Md. 342`, `TBK Md. 352`, `TBK Md. 301`, `TBK Md. 325` gibi somut kanun dayanakları üretmesi sağlanır. Veritabanı veya embedding erişiminde bir sorun yaşanırsa hata yutulmadan loglanır ve analiz standart hukuki kurallarla kesintisiz tamamlanır.

---

## Monorepo Klasör Yapısı

```text
imzalama/
├── docs/                        # Mimari karar belgeleri ve ekran görüntüleri
├── src/
│   ├── api/                     # .NET 9 Web API (Domain, Application, Infrastructure, API)
│   ├── ai-service/              # Python FastAPI (OCR, PII Masking, pgvector RAG, LLM Analizi)
│   └── mobile/                  # React Native (Expo Router, TypeScript)
├── tests/
│   ├── api.tests/               # .NET 9 xUnit birim testleri (15 test)
│   └── ai-service.tests/        # Python pytest testleri (42 test)
├── docker-compose.yml           # PostgreSQL 16 (pgvector) ve ai-service tanımları
└── .env.example                 # Kök ortam değişkeni şablonu
```

---

## Yerel Kurulum ve Çalıştırma

### Ön Gereksinimler
- [.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0)
- [Python 3.11+](https://www.python.org/downloads/)
- [Node.js 20+](https://nodejs.org/) ve npm
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (`pgvector/pgvector:pg16` için)

### 1. PostgreSQL (`pgvector`) Veritabanını Başlatma
Kök dizinde `.env.example` dosyasını `.env` olarak kopyalayıp kendi yerel değerlerinizi girin, ardından `pgvector` destekli PostgreSQL 16 konteynerini başlatın (varsayılan port: `5433`):

```bash
cp .env.example .env
docker compose up -d postgres
```

### 2. Python AI Servisini Başlatma ve Mevzuat Verisini Yükleme (`port: 8001`)
```bash
cd src/ai-service
cp .env.example .env
# .env içine INTERNAL_API_KEY, LLM_API_KEY, LLM_BASE_URL, LLM_MODEL ve DATABASE_URL değerlerini girin

python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt

# 21 TBK ve 4857 sayılı İş Kanunu maddesini vektörleştirip PostgreSQL'e (pgvector) yükleyin
python app/rag_service.py

uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

### 3. .NET 9 Web API'yi Yapılandırma ve Başlatma (`port: 5080`)
Hassas ayarları yerel ortamda `.NET User Secrets` ile tanımlayın (`AiService:InternalApiKey` değeri `src/ai-service/.env` içindeki `INTERNAL_API_KEY` ile aynı olmalıdır):

```bash
cd src/api/Imzalama.API

dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5433;Database=imzalama;Username=imzalama;Password=imzalama_dev_password"
dotnet user-secrets set "Jwt:Key" "en_az_32_karakterlik_guclu_rastgele_bir_gizli_anahtar"
dotnet user-secrets set "Jwt:Issuer" "Imzalama.API"
dotnet user-secrets set "Jwt:Audience" "Imzalama.Mobile"
dotnet user-secrets set "AiService:BaseUrl" "http://localhost:8001"
dotnet user-secrets set "AiService:InternalApiKey" "change_me_to_a_shared_internal_secret_key"

# Veritabanı şemasını uygulayın
dotnet ef database update --project ../Imzalama.Infrastructure --startup-project .

# API'yi başlatın (http://localhost:5080, Swagger: /swagger)
dotnet run
```

### 4. Mobil Uygulamayı Başlatma (Expo)
```bash
cd src/mobile
cp .env.example .env
# Fiziksel cihaz (Expo Go) için EXPO_PUBLIC_API_URL=http://<YEREL_LAN_IP>:5080
# Android Emülatör için EXPO_PUBLIC_API_URL=http://10.0.2.2:5080

npm install
npx expo start
```

---

## Testler ve Doğrulama

| Katman | Komut | Kapsam |
|---|---|---|
| **.NET 9 Backend** | `dotnet build src/api/Imzalama.sln && dotnet test src/api/Imzalama.sln` | 15 xUnit testi (dosya doğrulama, kredi düşümü/koruması, kullanıcı sahiplik ve silme kontrolleri) |
| **Python AI Service** | `pytest tests/ai-service.tests -v` | 42 pytest testi (31 PII maskeleme & deterministik puanlama + 9 FastAPI uç nokta & OCR + 2 `pgvector` RAG & fallback testi) |
| **Expo Mobile** | `cd src/mobile && npx tsc --noEmit` | TypeScript katı tip kontrolü (0 hata) |
| **Altyapı** | `docker compose config` | `docker-compose.yml` yapılandırma doğrulaması |

---

## Ekran Görüntüleri

### Analiz Raporu — Açık Kanun Maddesi Atıfları (`pgvector` RAG) ve KVKK Maskeleme

<div align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/01-report-summary.jpg" alt="Analiz Raporu Özeti ve Risk Puanı" width="220" /><br />
        <sub><b>Analiz Raporu Özeti</b><br />10/100 Risk Puanı &amp; 7 Hassas Bilgi Maskelendi</sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/02-finding-tbk-342-deposit.jpg" alt="Kritik Bulgu — Depozito (TBK Md. 342)" width="220" /><br />
        <sub><b>Kritik Bulgu — Depozito</b><br /><code>TBK Md. 342</code> (3 Ay Kira Sınırı &amp; Vadeli Hesap)</sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/03-finding-tbk-352-eviction.jpg" alt="Kritik Bulgu — Tahliye Taahhütnamesi (TBK Md. 352)" width="220" /><br />
        <sub><b>Kritik Bulgu — Tahliye Taahhütnamesi</b><br /><code>TBK Md. 352</code> (Aynı Gün Alınan Boş Taahhüt)</sub>
      </td>
    </tr>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/04-finding-tbk-301-maintenance.jpg" alt="Kritik Bulgu — Demirbaş ve Esaslı Onarım (TBK Md. 301)" width="220" /><br />
        <sub><b>Kritik Bulgu — Demirbaş ve Onarım</b><br /><code>TBK Md. 301</code> (Esaslı Onarım Yükümlülüğü)</sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/05-finding-tbk-325-early-termination.jpg" alt="Kritik Bulgu — Erken Fesih ve Cezai Şart (TBK Md. 325)" width="220" /><br />
        <sub><b>Kritik Bulgu — Erken Fesih &amp; Cezai Şart</b><br /><code>TBK Md. 325</code> (Makul Süre Sorumluluğu)</sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/06-finding-rent-increase.jpg" alt="Kritik Bulgu — Yasal Sınırı Aşan Kira Artışı" width="220" /><br />
        <sub><b>Kritik Bulgu — Kira Artış Oranı</b><br />6098 S. TBK &amp; TÜFE 12 Aylık Ortalama Sınırı</sub>
      </td>
    </tr>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/07-finding-safe-iban-masked.jpg" alt="Güvenli Madde ve KVKK IBAN Maskelemesi" width="220" /><br />
        <sub><b>Güvenli Madde &amp; KVKK PII Maskeleme</b><br />Sözleşme Metninde <code>[IBAN]</code> Maskelemesi</sub>
      </td>
      <td></td>
      <td></td>
    </tr>
  </table>
</div>

### Uygulama Akışı ve Ekranlar

<div align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/login.jpg" alt="Giriş Yap" width="220" /><br />
        <sub><b>Giriş Yap</b></sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/register.jpg" alt="Hesap Oluştur" width="220" /><br />
        <sub><b>Hesap Oluştur</b></sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/dashboard-empty.jpg" alt="Ana Sayfa (İlk Kullanım)" width="220" /><br />
        <sub><b>Ana Sayfa (İlk Kullanım)</b></sub>
      </td>
    </tr>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/new-analysis.jpg" alt="Yeni Sözleşme Analizi" width="220" /><br />
        <sub><b>Yeni Sözleşme Analizi</b></sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/analysis-loading.jpg" alt="Belge İnceleme ve PII Maskeleme" width="220" /><br />
        <sub><b>Belge İnceleme &amp; PII Maskeleme</b></sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/dashboard.jpg" alt="Ana Sayfa — Son Analizlerim" width="220" /><br />
        <sub><b>Ana Sayfa — Son Analizlerim</b></sub>
      </td>
    </tr>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/profile-privacy.jpg" alt="Profil ve KVKK Veri Gizliliği" width="220" /><br />
        <sub><b>Profil &amp; KVKK Veri Gizliliği</b></sub>
      </td>
      <td></td>
      <td></td>
    </tr>
  </table>
</div>

---

## Not

> Bu proje eğitim, yazılım geliştirme pratiği ve portföy amaçlı geliştirilmiştir.
