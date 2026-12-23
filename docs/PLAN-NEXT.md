# השלב הבא: "להוביל אותך עד התחנה, ואז עד היעד" (נכתב 23.12, מבקשת הבעלים)

## מה הבעלים ביקש (בקצרה)
עיצוב ברמה הרבה מעל רכבת ישראל ומוביט, קווים שנראים מקצועיים, הליכה לתחנה עם הדרכה חיה (מצלמה, תמונה, חצים),
שילוב Google Maps, זיהוי תחנה ומספר תחנה, וחיפוש של כל מקום שמוביל לתחנת הרכבת או האוטובוס המתאימה.

## מה כבר קיים בקוד
- מיקום לכל תחנה, ומציאת תחנות קרובות (`engine/net.mjs`).
- זמן הליכה משוער בלבד: קו ישר כפול 1.3. אין מסלול ברחובות.
- חיפוש של תחנה או עיר בלבד, לא כתובת או עסק.
- מספר תחנה (stop_code) לא נשמר בנתונים. נמצא ב-GTFS, צריך להוסיף ב-`tools/build_data.py`.

## שלבים
### א. בלי תשלום ובלי מפתחות (מומלץ להתחיל)
1. מספר תחנה בכל עלייה, החלפה וירידה.
2. מסך "לך לתחנה": חץ מצפן, מרחק חי, שם ומספר התחנה, וכפתור "נווט בגוגל מפות" (קישור הליכה, שם יש גם Live View).
3. מצב מצלמה: חץ על גבי המצלמה לכיוון התחנה. לכתוב בגלוי: כיוון בקו ישר, לא לפי רחובות.
4. חיפוש כל מקום או כתובת, ובחירת התחנה המתאימה. ספק חינמי עם מגבלת שימוש: לבדוק תנאים לפני בחירה.
5. עיצוב מחדש של מסך המסלול: קו אחד עבה ורציף, שעות גדולות, כרטיס לכל שלב.

### ב. דורש החלטת בעלים
- מפה בתוך האתר והוראות פנייה אחר פנייה: Google Maps דורש כרטיס אשראי וחיוב; OpenStreetMap חינמי ומוגבל.
- זמן אמת: הרשמה ל-SIRI של משרד התחבורה (הבעלים), או מקור פתוח (לבדוק, לא אומת).

## עיצוב
קודם 2 כיוונים כתמונות או מסכי דוגמה, הבעלים בוחר, ורק אז בונים.

## פרומפטים ל-Gemini (הבעלים מדביק, ושומר בתיקיית Traffics Run ב-Drive)
1. "Mobile transit app route screen, Hebrew RTL, dark navy, one thick continuous route ribbon from walk to bus to train, large departure times, station number badges, calm premium 2027 style, no logos of other companies."
2. "Walking-to-station screen over a live camera view of an Israeli street, one large floating direction arrow, distance in metres, station name card at the bottom, Hebrew RTL."
3. "Home screen of a transit app: full screen soft 3D map, a single search field 'לאן?', bottom sheet with nearby stations, dark and light versions."

## כללים
כמו ב-HANDOFF: עובדים על `redesign`, פריסה לתצוגה בלבד, פרסום לחי רק באישור. לא להציג זמן אמת שאין.
