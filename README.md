# Obraz

100 ta son → obraz flip-kartochkasi. Telefon va planshet uchun.

- Kartochkani bosing — rasm ochiladi.
- O‘ngga suring yoki ✓ ni bosing — to‘g‘ri topdingiz, kartochka shu mashqdan chiqadi.
- Chapga suring yoki × ni bosing — qiynaldingiz, kartochka taxminan 4 ta javobdan keyin takrorlanadi.
- Yuqoridagi ↶ belgisi oxirgi javobni bekor qiladi.
- «Qaytadan» — barcha natijalarni tozalab, mashqni boshidan boshlash. ↶ bilan resetni ham qaytarish mumkin.
- «Qiynalganlar» — faqat hozircha qiynalgan kartochkalarni takrorlash; «Barchasi» bilan umumiy mashqqa qaytish. Oldingi to‘g‘ri javoblar saqlanadi.
- Aralashtirish belgisi — tasodifiy yoki son bo‘yicha tartib.
- Yuqoridagi katakchalar — kerakli sonni tanlash.
- Kompyuterda: ← qiynaldim, → bildim; Enter yoki Space kartochkani aylantiradi.

Yuqoridagi hisoblagich topilgan kartochkalarni sanaydi. Hammasi topilgach,
kartochkani bosib yangi mashqni boshlash mumkin. Natijalar, takrorlash navbati,
oxirgi ochilgan kartochka va tartib shu brauzerda eslab qolinadi.
Rasmlarning oxirgi tuzatilgan variantlari ishlatilgan. 00–99 oralig‘idagi barcha 100 ta son kiritilgan.
Tayyor bo‘lmagan sonlar ro‘yxatda ko‘rsatilmaydi.

## GitHub Pages’ga qo‘yish

1. ZIP’ni oching.
2. Shu papka **ichidagi barcha fayllarni**, jumladan assets papkasini, GitHub repository’ning asosiy papkasiga yuklang. index.html repository’ning o‘zida tursin.
3. Repository’da **Settings → Pages → Build and deployment → Source → Deploy from a branch** ni tanlang.
4. **main** va **/(root)** ni tanlab, **Save** ni bosing.

Qo‘shimcha o‘rnatish, npm yoki build kerak emas. Barcha yo‘llar nisbiy:
sayt username.github.io/repository/ manzilida ham ishlaydi.
.nojekyll faylini ham yuklash tavsiya etiladi.

[GitHub’ning rasmiy ko‘rsatmasi](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Kompyuterda ochish

index.html faylini brauzerda ochish kifoya.
Telefon yoki planshetda GitHub Pages manzilini oching.
Brauzer menyusidan «Bosh ekranga qo‘shish» imkonidan ham foydalanish mumkin.

## Tuzilishi

- index.html — sahifa
- styles.css — moslashuvchan ko‘rinish
- app.js — kartochkalar, surish, aralashtirish, saqlash
- cards.js — son, obraz nomi va rasm yo‘li
- assets/cards/ — asl rasmlardan tayyorlangan yengil WebP nusxalar

Yangi kartochka qo‘shish uchun uning rasmini assets/cards/ ichiga joylang va
cards.js ro‘yxatiga id, label va image qiymatlarini kiriting. id ikki xonali
bo‘lsin. Ro‘yxat son bo‘yicha tartiblangan bo‘lishi kerak.

Sayt tashqi shrift, CDN, hisob yoki serverga bog‘lanmaydi.
