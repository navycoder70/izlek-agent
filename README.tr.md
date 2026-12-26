# İzlek · Araç kullanan ajan oluşturma

[Stüdyoyu aç](https://navycoder70.github.io/izlek-agent/?lang=tr) · [English](README.md)

Ajanına ad ver. İade, kargo, onarım veya fatura görevlerinden birini seç. Yedi araçtan hangilerine erişebileceğini, kaç adım atabileceğini ve minimum seçim puanını belirle. Ajanı kaydet ve karar akışındaki satırlara tıklayarak alternatifleri incele.

![Ajan ekranı](docs/demo.png)

## Dört deneme

- MK-104 için iadeyi başlat. Onay vermeden taslak oluşmadığını kontrol et.
- MK-227 için iadeyi dene. Örnek iade süresi geçtiğinden görev insana devredilir.
- Kargo takibinde puan eşiğini %90 yap. Ajanın neden durduğunu incele.
- Sipariş bulma iznini kapat. Aynı ayarlarla 20 senaryoyu birlikte çalıştır.

Tarayıcı, önceden hesaplanan SmolLM2 puanlarını kullanır. Her adımda gerçek model çıkarımı için [yerel kurulum](README.md#reproduce) adımlarını izle. `node agent.mjs check` aynı 28 girdiyi karşılaştırır. `node agent.mjs return MK-104` gerçek modeli yerel olarak çağırır. Tüm siparişler kurgusaldır ve araçlar dış sistemlere işlem göndermez.

## Deney sınırı

Modelin yedi araç etiketine ait çıktı ağırlıklarına düşük dereceli bir güncelleme uyguladım. İki yeni İngilizce kalıp üzerindeki 56 örnekte 54 doğru tahmin elde ettim. Her iki hata da iade taleplerinde oluştu. Testteki görev ve durumlar eğitimde de var. Bu ölçüm serbest müşteri mesajlarını anlama başarısını göstermez.

[Teknik ayrıntılar](docs/architecture.md) · [Puanlar ve hatalar](src/policy.json)
