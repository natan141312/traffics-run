# Traffic Run

אפליקציית ווב שמאחדת תחבורה ציבורית בישראל למסלול אחד מסודר וברור.
פרוסה חי: https://traffics-run.vercel.app

## מה יש
- ארבעה מצבים: מוביט, רכבת, הייבריד, נסיעה פעילה.
- הרשמה וכניסה במייל עם אימות (Firebase Authentication).
- כל משתמש רואה רק את המסלולים שלו (Cloud Firestore, `users/{uid}/routes`).
- ממשק בעברית RTL, מובייל קודם, ניווט תחתון, manifest ואייקונים למסך הבית.
- חיפוש מסלול אמיתי באוטובוס וברכבת, עד שתי החלפות, על לוחות הזמנים הרשמיים של משרד התחבורה.
- זמן אמת עדיין לא מחובר; כל זמן מסומן "לפי הלוח".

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

## רענון לוחות הזמנים
הקובץ מכסה 14 יום, ולכן צריך לרענן אותו לפחות פעם בשבוע:
```
curl -o feed.zip https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip
python tools/build_data.py feed.zip data/net.bin.gz
```

---
Crafted by [Malka Systems](https://malka-systems.vercel.app)
