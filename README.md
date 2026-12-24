# Traffic Run

אפליקציית ווב שמאחדת תחבורה ציבורית בישראל למסלול אחד מסודר וברור.
פרוסה חי: https://traffics-run.vercel.app

## מה יש
- ארבעה מצבים: מוביט, רכבת, הייבריד, נסיעה פעילה.
- הרשמה וכניסה במייל עם אימות (Firebase Authentication).
- כל משתמש רואה רק את המסלולים שלו (Cloud Firestore, `users/{uid}/routes`).
- ממשק בעברית RTL, מובייל קודם, ניווט תחתון, manifest ואייקונים למסך הבית.
- חיפוש מסלול אמיתי באוטובוס וברכבת, עם החלפות, על לוחות הזמנים הרשמיים של משרד התחבורה.
- זמן אמת: הקוד מוכן ומחכה למפתח. כל זמן מסומן "לפי הלוח", ובמסך "לך לתחנה" תופיע שורה ירוקה "זמן אמת" ברגע שהחיבור פעיל.

## מבנה
| נתיב | תפקיד |
|---|---|
| `src/index.html` | מבנה המסכים |
| `src/styles.css` | עיצוב |
| `src/app.js` | המסכים: חיפוש, תוצאות, מסלול, נסיעה פעילה, חשבון |
| `src/account.js` | Firebase: כניסה, אימות מייל, מסלולים שמורים |
| `src/icons.js` | סט האייקונים |
| `src/theme.js` | מצב יום ולילה לפי הזריחה והשקיעה בישראל |
| `api/` | פונקציות Vercel: חיפוש תחנה ותכנון מסלול |
| `engine/` | מנוע המסלולים |
| `data/net.bin.gz` | לוחות זמנים מכווצים ל־14 יום |
| `tools/build_data.py` | בניית קובץ הלוחות מקובץ ה־GTFS הרשמי |
| `src/firebase-config.js` | קונפיג Web של Firebase (ציבורי מעצם הגדרתו, לא סוד) |
| `src/manifest.webmanifest`, `src/icons/` | התקנה למסך הבית |

## ארכיטקטורה
- **GitHub** הוא מקור הקוד.
- **Vercel** הוא האחסון היחיד וקורא מהריפו (אתר סטטי, תיקיית הפלט `src`).
- **Firebase** משמש רק ל־Authentication ול־Firestore, לא ל־Hosting.

## הרצה מקומית
```
npm run dev    # http://localhost:5180
npm test
```

## זמן אמת (SIRI של משרד התחבורה)
`api/live.js` שואל את שירות SIRI Stop Monitoring של משרד התחבורה לפי קוד התחנה, ומסנן לפי מספר הקו.
הוא כבוי עד שמגדירים ב-Vercel (Production) את `MOT_SIRI_KEY`, ואם צריך גם `MOT_SIRI_URL`.
המשרד נותן מפתח לפי בקשה, ומאשר גישה מכתובת IP קבועה. לפונקציות של Vercel אין כתובת קבועה בלי תוספת בתשלום, ולכן ייתכן שיידרש שרת מתווך עם כתובת קבועה.
הנתונים הפתוחים של הסדנא לידע ציבורי (Open Bus Stride) מגיעים באיחור של כ-11 דקות (נבדק ב-24.12.2026), ולכן לא משמשים לזמני הגעה.

## רענון לוחות הזמנים
הקובץ מכסה 14 יום, ולכן צריך לרענן אותו לפחות פעם בשבוע:
```
curl -o feed.zip https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip
python tools/build_data.py feed.zip data/net.bin.gz
```

---
Crafted by [Malka Systems](https://malka-systems.vercel.app)
