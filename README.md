# Traffics Run

אפליקציית ווב שמאחדת תחבורה ציבורית בישראל למסלול אחד מסודר וברור.
פרוסה חי: https://traffics-run.vercel.app

## מה יש
- ארבעה מצבים: מוביט, רכבת, הייבריד, נסיעה פעילה.
- הרשמה וכניסה במייל עם אימות (Firebase Authentication).
- כל משתמש רואה רק את המסלולים שלו (Cloud Firestore, `users/{uid}/routes`).
- ממשק בעברית RTL, מובייל קודם, ניווט תחתון, manifest ואייקונים למסך הבית.
- חיפוש בזמן אמת עדיין לא מחובר; זמנים מסומנים "לפי הלוח".

## מבנה
| נתיב | תפקיד |
|---|---|
| `src/index.html` | מבנה המסכים |
| `src/styles.css` | עיצוב |
| `src/app.js` | לוגיקה: Auth, Firestore, ניווט |
| `src/firebase-config.js` | קונפיג Web של Firebase (ציבורי מעצם הגדרתו, לא סוד) |
| `src/manifest.webmanifest`, `src/icons/` | התקנה למסך הבית |

## ארכיטקטורה
- **GitHub** הוא מקור הקוד.
- **Vercel** הוא האחסון היחיד וקורא מהריפו (אתר סטטי, תיקיית הפלט `src`).
- **Firebase** משמש רק ל־Authentication ול־Firestore, לא ל־Hosting.

## הרצה מקומית
```
python -m http.server 5180 -d src
```

---
Crafted by [Malka Systems](https://malka-systems.vercel.app)
