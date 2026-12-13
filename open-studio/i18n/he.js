// Hebrew, stage 1 (13.12). The key is the English text as it stands in the code; the value is the Hebrew, from
// studio/design/hebrew/STRINGS-1.md (rows marked LEVEL-2 or OWNER win). "ctx|key" is used where one English phrase says
// two things in Hebrew (t(key, vars, ctx)). Lines marked (new) are not in the table: written in the same voice, for the owner to fix.
// Names, titles, places and artists' texts are never here: they stay as entered.
export default {
  // shell
  'Home': 'בית', 'Artists': 'אמנים', 'Shows': 'תערוכות', 'Map': 'מפה', 'Search': 'חיפוש', 'Main': 'ראשי', 'Loading…': 'טוענים…',
  'Back': 'חזרה', 'Open Studio, home': 'Open Studio, לבית', 'Close': 'לסגור', 'Send': 'לשלוח', 'Continue': 'להמשיך', 'Next': 'הלאה', 'Skip': 'לדלג',
  'Start': 'להתחיל', 'Later': 'אחר כך', 'Done': 'סיום', 'End': 'לסיים',

  // welcome, sign-up
  'Art, on view now': 'מה תלוי היום?',
  'The shows on today, the artists behind them, and their works at their real size.': 'מוצאים פתיחה קרובה. נכנסים לסטודיו של אמן. מסתובבים במוזיאון, גם בלילה.',
  'Continue with Apple': 'להמשיך עם Apple', 'Continue with Google': 'להמשיך עם Google', 'Continue with email': 'להמשיך עם מייל',
  'Only you see your details.': 'אף אחד אחר לא רואה את הפרטים.', 'Privacy': 'פרטיות',
  'Your email': 'מה המייל שלכם?', 'We\'ll send you a link and a code. No password to remember.': 'נשלח לכם קישור וקוד. לא צריך סיסמה.',
  'Email': 'אימייל', 'Send me a link': 'לשלוח לי קישור',
  'Use another email': 'מייל אחר', 'Check your email': 'בדקו את המייל',
  'We sent a link to {email}. Open it on this phone, or type the code from the email here.': 'שלחנו קישור ל־{email}. פתחו אותו בטלפון הזה, או הקלידו כאן את הקוד מהמייל.',
  'Code from the email': 'הקוד מהמייל',
  'Send again in <span>60</span> s': 'אפשר לשלוח שוב בעוד <span>60</span> שניות', 'Sent. Send again in <span>60</span> s': 'נשלח. אפשר לשלוח שוב בעוד <span>60</span> שניות',
  'Send the email again': 'לשלוח את המייל שוב',
  'That doesn’t look like an email address.': 'זה לא נראה כמו כתובת מייל.',
  'Type the whole code from the email.': 'צריך את כל 6 הספרות מהמייל.',
  'That code didn’t work. Check it, or ask for a new one.': 'הקוד הזה לא עבד. בדקו אותו, או בקשו קוד חדש.',
  'An email can go out once a minute. Wait a minute, then ask again (or use the code from the last email).': 'אפשר לשלוח מייל פעם בדקה. חכו דקה ונסו שוב, או השתמשו בקוד מהמייל הקודם.',
  'An email just went to this address. Wait a minute, then ask again.': 'בדיוק שלחנו מייל לכתובת הזאת. חכו דקה ונסו שוב.',
  'Emails can’t go to this address yet. Try the address you opened Supabase with.': 'אי אפשר לשלוח לכתובת הזאת כרגע. נסו כתובת אחרת.',
  'The email didn’t go. Try again.': 'המייל לא נשלח. נסו שוב.',
  'That didn’t save. Check the connection and try again.': 'זה לא נשמר. בדקו את החיבור ונסו שוב.',
  'Sending…': 'שולחים…', 'Checking…': 'בודקים…', 'Saving…': 'שומרים…', 'Opening…': 'פותחים…',
  'The sign-in service didn’t load. Check the connection.': 'שירות הכניסה לא נטען. בדקו את החיבור.',   // (new)
  'That link was already used, or a newer email replaced it. Type the code from your latest email, or ask for a new one.': 'הקישור הזה כבר היה בשימוש, או שהגיע מייל חדש יותר. הקלידו את הקוד מהמייל האחרון, או בקשו קוד חדש.',   // (new)

  // details
  'What’s your name?': 'איך קוראים לכם?', 'As you would like to be called here.': 'כמו שתרצו שיקראו לכם כאן.',
  'Your details': 'הפרטים שלכם', 'So the artists and shows you see are the right ones. Only you can see this.': 'כדי שהאמנים והתערוכות שתראו יתאימו לכם. רק אתם רואים את זה.',
  'First name': 'שם פרטי', 'Last name': 'שם משפחה', 'Age': 'גיל', 'Country you live in': 'איפה אתם גרים', 'Gender': 'מגדר',
  'Woman': 'אישה', 'Man': 'גבר', 'Non-binary': 'א־בינארי', 'Prefer not to say': 'מעדיפים לא לומר',
  'Your first and last name, please.': 'צריך שם פרטי ושם משפחה.', 'Your age in years (13 or over).': 'כתבו את הגיל במספרים (13 ומעלה).',

  // role, guide, promise
  'Who are you here?': 'נעים להכיר.', 'Signed in as {email}.': 'נכנסתם בתור {email}.', 'You can change this later.': 'אפשר לשנות את זה אחר כך.',
  'I make art': 'אמן/ית', 'Artist · open your studio, show your works at their real size': 'סטודיו פתוח ועמוד אמן, תוך כמה דקות',
  'I love art': 'אוהב/ת אמנות', 'Art lover · follow artists, find what\'s on, walk shows in 3D': 'פתיחות, אמנים, ומה פתוח ליד',
  'Step {i} of {n}': 'שלב {i} מתוך {n}', 'Start looking': 'להתחיל',
  'Follow the artists you like': 'עוקבים אחרי מי שאהבתם', 'Tap Follow on an artist’s page. Their new works and exhibitions come to your Home.': 'עבודה חדשה, תערוכה חדשה: תדעו ראשונים.',
  'Walk through exhibitions': 'להסתובב בתערוכה, מכל מקום', 'Shows that are on now, and virtual ones you walk through in 3D, on your phone.': 'גם בתערוכה שכבר ננעלה.',
  'Find what’s on near you': 'מה פתוח היום, ואיפה', 'The map shows the galleries and museums with a show today. Tap a place for its hours and what hangs there.': 'כל הגלריות על המפה, עם שעות ופתיחות.',
  'Your Home remembers': 'מה שראיתם, קרוב. מה שעוד לא, רחוק.', 'The stars are what you opened last and the artists you follow. Pinch out to meet someone new.': 'מקרבים שתי אצבעות, והשמיים נפתחים.',
  'You’re the artist.<br>We’ll walk you there.': 'חמישה צעדים עד הפתיחה',
  'Your name is in.': 'את השם כבר יש לנו.',
  'Your page': 'הדף שלכם', 'A photo, a few words about you, your story.': 'תמונה, כמה מילים עליכם, הסיפור שלכם.',
  'Bring work in': 'להעלות עבודות', 'From your phone, your website or a Drive folder.': 'מהטלפון, מהאתר שלכם או מתיקייה ב־Drive.',
  'An exhibition': 'תערוכה', 'Hang your works in a 3D room, or add a real show.': 'לתלות עבודות בחדר וירטואלי, או להוסיף תערוכה שהייתה באמת.',
  'Send for review': 'לשלוח לאישור', 'We read it first. Then it goes live.': 'אנחנו עוברים על הכול, ואז זה עולה.',

  // language, account
  'Your account': 'החשבון שלכם', 'Name': 'שם', 'acc|Email': 'מייל', 'Here as': 'כאן בתור', 'An artist': 'מציגים עבודות', 'An art lover': 'באים לראות אמנות',
  'acc|Home': 'לעמוד הבית', 'Language': 'שפה', 'Change your details': 'לשנות את הפרטים', 'Show me around': 'סיור קצר באפליקציה', 'Your studio': 'לסטודיו שלכם',
  'I’m here as an art lover': 'רק לראות אמנות', 'acc|I make art': 'להציג את העבודות שלי', 'Sign out': 'להתנתק', 'Privacy, and deleting your account': 'פרטיות ומחיקת החשבון',

  // feedback bubble
  'Send a note about this screen': 'משהו צורם? משהו יפה?', 'Send a note about this screen (you have a reply)': 'יש לכם תשובה מאיתנו',
  'A note on this screen': 'הערה על המסך הזה', 'What kind of note': 'איזו הערה', 'Improve': 'לתקן', 'Something to fix': '', 'Keep': 'לשמור', 'Something to preserve': '',
  'Your note': 'ההערה שלכם', 'What did you notice?': 'מה שמתם לב?', 'A picture of this screen goes with your note, so we see what you saw.': 'תמונה של המסך נשלחת עם ההערה, כדי שנראה מה ראיתם.',
  'Your notes and replies': 'ההערות שלכם והתשובות', 'No notes yet.': 'עוד אין הערות.', 'You': 'אני', 'Write back': 'לענות', 'done': 'טופל',   // (done: new)
  '<b>Thank you.</b> Noted. If we write back, a small dot appears on this button.': '<b>תודה,</b> קיבלנו. כשנענה, תופיע נקודה קטנה על הכפתור.',
  '<b>Thank you.</b> Noted.': '<b>תודה,</b> קיבלנו.',
  'Couldn’t send. Check the connection, or sign in again, and try once more.': 'זה לא נשלח. בדקו את החיבור, או היכנסו שוב, ונסו עוד פעם.',

  // Home
  'Your art world': 'עולם האמנות שלי',   // (new)
  'tap a face · pinch to zoom · drag sideways': 'נגיעה פותחת · שתי אצבעות מרחיקות', 'your artists, shows and what’s near': 'למטה: האמנים, התערוכות, ומה ליד הבית',
  'come and meet our artists through their open studios': 'ביקור בסטודיו, בלי לתאם',
  'Real exhibitions, virtual tours': 'בתלייה המקורית', 'walk through shows that hung in real galleries and spaces': '',
  'Real exhibitions you can walk through': 'מסתובבים בתערוכות שהיו באמת',   // (new)
  'Exhibitions': 'תערוכות', 'Your artists': 'אמנים שאהבתי', 'All': 'כל האמנים', 'Their shows, on now': 'איפה הם מציגים', 'that’s your sky for today': 'זהו, להיום.',
  'Live now': 'פתוחה עכשיו', 'pill|On now': 'פתוחה עכשיו', 'Step inside': 'פנימה',
  'My Open Studio, a virtual exhibition by {by}: step through the round window': 'My Open Studio, תערוכה וירטואלית של {by}: להיכנס דרך החלון העגול',
  'Open All Night': 'המוזיאון פתוח גם בלילה', 'one exhibition on now': 'תערוכה אחת בפנים', 'two exhibitions on now': 'שתי תערוכות בפנים',
  'three exhibitions on now': 'שלוש תערוכות בפנים', 'four exhibitions on now': 'ארבע תערוכות בפנים', 'five exhibitions on now': 'חמש תערוכות בפנים',
  'six exhibitions on now': 'שש תערוכות בפנים', 'seven exhibitions on now': 'שבע תערוכות בפנים', 'eight exhibitions on now': 'שמונה תערוכות בפנים',
  'Walk into the museum: 1 exhibition on now': 'להיכנס למוזיאון: תערוכה אחת פתוחה עכשיו', 'Walk into the museum: {n} exhibitions on now': 'להיכנס למוזיאון: {n} תערוכות פתוחות עכשיו',
  'Walk in': 'פנימה', 'Meet someone new': 'עוד לא נפגשתם',
  'On now, near you': 'פתוח היום, במרחק הליכה', 'around {name}': 'סביב {name}', 'in Tel Aviv': 'בתל אביב', 'Open the art map': 'לפתוח את המפה', 'you': 'אתם כאן', 'Open the map': 'לפתוח את המפה',
  // the sky
  'Artist': '', 'Show': 'תערוכה', 'In 3D': 'סיור וירטואלי', 'Place': 'מקום', 'Work': 'עבודה', 'Open': 'לפתוח', 'Follow': 'לעקוב', 'Following': 'במעקב', 'Related': 'קרוב לזה',   // (Related: new)
  'Online': 'ברשת', 'On now': 'מוצגת עכשיו', 'On the map': 'למפה',   // (On the map: new)
  '{artist} · in 3D': 'סיור בתערוכה של {artist}',
  'you visited {t}': 'הייתם כאן {t}', 'you were here {t}': 'הייתם כאן {t}', 'you walked it {t}': 'הסתובבתם בה {t}', 'you looked at it {t}': 'הסתכלתם עליה {t}',
  'you looked it up {t}': 'חיפשתם את המקום {t}',   // (new)
  'Art space': 'מקום לאמנות', 'On the art map': 'במפת האמנות', 'walk it in 3D': 'אפשר להסתובב בה',   // (new)
  'just now': 'הרגע', '1h ago': 'לפני שעה', '{h}h ago': 'לפני {h} שעות', '1d ago': 'לפני יום', '{d}d ago': 'לפני {d} ימים',
  // when
  'Tonight': 'הערב', 'Tomorrow': 'מחר', 'today': 'היום', 'Opening': 'פתיחה', 'Talk': 'שיחת גלריה',
  'Online · closing in {n} days': 'ברשת · נעילה בעוד {n} ימים', 'Online now · open all the time': 'פתוחה ברשת, בכל שעה', 'online now': 'פתוחה ברשת',
  'Opens {date}': 'פתיחה ב־{date}', 'Closing in 1 day': 'נעילה מחר', 'Closing in {n} days': 'נעילה בעוד {n} ימים', 'On until {date}': 'מוצגת עד {date}',
  'Closed · walk it in 3D': 'ננעלה · אפשר עדיין להסתובב בה', 'Closed {date}': 'ננעלה ב{date}',
  '1 day left': 'יום אחרון', '{n} days left': 'נשארו {n} ימים', 'Until {date}': 'מוצגת עד {date}',
  '{n} min walk': '{n} דקות הליכה', '{n} km': '{n} ק״מ', '{n} m': '{n} מ׳', '{n} min': '{n} דק׳', '{h} h {n} min': '{h} שע׳ ו־{n} דק׳',
  'and {n} more': 'ועוד {n}',

  // the map
  'Near me': 'קרוב אליי', 'Kinds of places': 'סוגי מקומות',
  'Museums': 'מוזיאונים', 'Public galleries': 'גלריות ציבוריות', 'Galleries': 'גלריות', 'Artist-run': 'חללים של אמנים', 'Art schools': 'בתי ספר לאמנות', 'Art centres': 'מרכזי אמנות', 'Open studios': 'סטודיו פתוח',
  'Art museum': 'מוזיאון לאמנות', 'Public gallery': 'גלריה ציבורית', 'Gallery': 'גלריה', 'Artist-run space': 'חלל בניהול אמנים', 'Art school gallery': 'גלריה של בית ספר לאמנות', 'Art centre': 'מרכז לאמנות', 'Open studio': 'סטודיו פתוח',
  'Around you': 'קרוב אליי',   // new (was סביבכם, owner #65: same words as the list's own 'Near me') 'Live · where you are': 'בזמן אמת · המיקום שלכם', 'art spaces': 'מקומות לאמנות', 'shows on': 'תערוכות פתוחות', 'updated {date}': 'עודכן ב־{date}',   // (art spaces / shows on / updated: new)
  'Places you follow': 'מקומות שאתם עוקבים אחריהם', 'On now, further out': 'פתוח עכשיו, קצת יותר רחוק', 'On now near you': 'פתוח עכשיו בסביבה',
  'Nothing listed yet for these places. We read their own sites every morning.': 'עוד אין כאן תערוכות. אנחנו קוראים את האתרים שלהם כל בוקר.',
  'Openings and talks': 'פתיחות ושיחות גלריה', 'Talks and openings': 'פתיחות ושיחות גלריה', 'More art spaces': 'עוד מקומות לאמנות', 'Show more': 'להציג עוד',
  'Places: Open Studio\'s art-world list and {osm}, checked monthly. What\'s on: read each morning from the places\' own websites. Map: OpenFreeMap, OpenMapTiles, OpenStreetMap.': 'המקומות: הרשימה של Open Studio ו־{osm}, נבדקת כל חודש. מה מוצג: נבדק כל בוקר מהאתרים של המקומות עצמם. המפה: OpenFreeMap, OpenMapTiles, OpenStreetMap.',   // (new)
  'You\'re at': 'אתם ליד', 'About this place': 'על המקום', 'Nothing listed here today.': 'היום אין כאן תערוכה.',
  'Also on around you': 'עוד פתוח בסביבה', 'On around you now': 'פתוח עכשיו בסביבה', 'Tonight, near you': 'הערב, קרוב אליכם',
  '{n} art spaces within a walk, with nothing listed on today.': 'יש {n} מקומות לאמנות במרחק הליכה, ואין בהם כרגע תערוכה.',   // (new)
  '1 art space within a walk, with nothing listed on today.': 'יש מקום אחד לאמנות במרחק הליכה, ואין בו כרגע תערוכה.',   // (new)
  'No art spaces within a walk of here. The nearest are below.': 'אין גלריות במרחק הליכה מכאן. הקרובות ביותר למטה.',
  'No website for this place on the map yet, so there’s nothing to read what’s on from.': 'עוד אין לנו את האתר של המקום הזה, אז אין מאיפה לדעת מה מוצג בו.',
  'Their site didn’t answer when we read it ({when}). We try again every morning.': 'האתר שלהם לא ענה כשניסינו לקרוא אותו ({when}). אנחנו מנסים שוב כל בוקר.',   // (new)
  'Their site asks not to be read automatically, so what’s on is on their site itself.': 'האתר שלהם לא מאפשר קריאה אוטומטית, אז את מה שמוצג רואים רק שם.',   // (new)
  'Their site lists no exhibition with dates for now (read {when}).': 'באתר שלהם אין כרגע תערוכה עם תאריכים (בדקנו ב־{when}).',   // (new)
  'Last day today': 'היום יום אחרון', 'Closes tomorrow': 'נעילה מחר', 'Closes {day}': 'נעילה ב{day}', 'Opened today': 'נפתחה היום', 'Just opened': 'נפתחה עכשיו',
  'Since {date}': 'מאז {date}', 'until {date}': 'עד {date}',   // (new)
  'Artist page': 'לדף האמן', 'Share': 'לשתף', 'you follow': 'אתם עוקבים',   // (you follow: new)
  'Opens': 'פתיחה', 'Opened': 'נפתחה', 'Closes': 'נעילה', 'Dates': 'תאריכים', 'in {n} days': 'בעוד {n} ימים', 'in 1 day': 'מחר', '{n} days ago': 'לפני {n} ימים',
  'Not given on their site: listed there as on now': 'באתר שלהם אין תאריכים, רק שהיא מוצגת עכשיו',
  'Walk it in 3D': 'להסתובב בה', 'Open on Open Studio': 'לפתוח ב־Open Studio', 'On their site ↗': 'באתר שלהם ↖', 'Named in a tour or talk listed this month.': 'מוזכר בסיור או בשיחה שמתקיימים החודש.',
  'Website': 'אתר', 'listed on OpenStreetMap': 'רשום ב־OpenStreetMap', 'approximate location': 'מיקום משוער', 'Directions': 'איך מגיעים',
  'on Open Studio, showing here': 'ב־Open Studio, מציגים כאן', '{n} more on now': 'עוד {n} מוצגות עכשיו', 'Coming up': 'בקרוב',
  'From the place\'s own site, read {when}.': 'מהאתר של המקום, בדקנו ב־{when}.',   // (new)
  'How to get there': 'דרכי הגעה', 'Walk': 'ברגל', 'Cycle': 'באופניים', 'Drive': 'ברכב', 'Finding the way…': 'מחפשים את הדרך…',
  'On at {place}': 'מוצג ב־{place}', 'You\'ve arrived': 'הגעתם', 'On the way to': 'בדרך אל', 'Directions to': 'הדרך אל', 'arrive {time}': 'הגעה ב־{time}', '{n} steps': '{n} צעדים', 'Re-centre': 'למרכז',
  'Directions from OpenStreetMap (OSRM, FOSSGIS). Check the way as you go.': 'המסלול מ־OpenStreetMap ‏(OSRM, FOSSGIS). שימו לב לדרך תוך כדי הליכה.',
  'north': 'צפון', 'northeast': 'צפון־מזרח', 'east': 'מזרח', 'southeast': 'דרום־מזרח', 'south': 'דרום', 'southwest': 'דרום־מערב', 'west': 'מערב', 'northwest': 'צפון־מערב',
  'Head {dir}': 'צאו לכיוון {dir}', ' on {street}': ' ב{street}', ' onto {street}': ' אל {street}', 'Arrive at {dest}': 'הגעתם אל {dest}', 'At the roundabout, take exit {n}': 'בכיכר, צאו ביציאה ה־{n}',   // (Head/on/onto/roundabout: new)
  'nav|Continue': 'המשיכו', 'Turn left': 'פנו שמאלה', 'Turn right': 'פנו ימינה', 'Bear left': 'היצמדו לשמאל', 'Bear right': 'היצמדו לימין', 'Turn sharp left': 'פנו חדה שמאלה', 'Turn sharp right': 'פנו חדה ימינה',
  'Continue straight': 'המשיכו ישר', 'Make a U-turn': 'עשו פרסה',
  'Link copied': 'הקישור הועתק', 'Couldn’t share from here': 'לא הצלחנו לשתף מכאן',
  'Location is off for this site. Allow it in your browser’s settings to see what’s on around you.': 'המיקום כבוי לאתר הזה. אפשרו אותו בהגדרות הדפדפן כדי לראות מה פתוח בסביבה.',
  'Couldn’t find where you are just now.': 'לא הצלחנו למצוא איפה אתם כרגע.', 'This browser can’t tell where you are.': 'הדפדפן הזה לא יודע איפה אתם.',
  'Directions start from where you are: allow this site your location, then try again.': 'המסלול מתחיל מאיפה שאתם: תנו לאתר הזה גישה למיקום, ונסו שוב.',
  'Couldn’t find a way there just now. Try again in a moment.': 'לא מצאנו דרך לשם כרגע. נסו שוב עוד רגע.',
  'The 3D map needs WebGL, which this browser has turned off. The places are all listed below.': 'המפה צריכה WebGL, והדפדפן הזה כיבה אותו. כל המקומות ברשימה למטה.',
  '{artist}: an open studio, come closer': '{artist}: סטודיו פתוח, אפשר להתקרב', '{artist}: step into the open studio': '{artist}: להיכנס לסטודיו הפתוח',
  'Map of Israel\'s art places, in 3D': 'מפת מקומות האמנות בישראל', 'Where': 'איפה', '3D or flat': 'תלת־ממד או שטוח', 'Show where I am': 'להראות איפה אני', 'Loading the art map…': 'טוענים את המפה…',

  // Hebrew stage 1, round 2 (13.12): the install card, the artist page, disciplines. (new): in the same voice, for the owner to fix.
  'Get Open Studio': 'Open Studio על המסך', 'Open this page in Safari to install.': 'פותחים את הדף ב־Safari כדי להתקין.',
  '1. Tap the Share icon {i} at the bottom of Safari.': '<bdi>1.</bdi> מקישים על סמל השיתוף {i} בתחתית Safari', '2. Choose “Add to Home Screen”.': '<bdi>2.</bdi> בוחרים ״הוספה למסך הבית״',
  'Install the app on your phone.': 'מתקינים את האפליקציה בטלפון.', 'Install': 'להתקין',
  'Installation view, {title}': 'מבט על התערוכה {title}', 'About & CV': 'אודות וקורות חיים',
  'Live from the studio': 'מהסטודיו, עכשיו', '{n} new': '{n} חדשים', 'Video': 'וידאו', 'Story': 'סטורי', 'Online exhibition': 'תערוכה וירטואלית',
  'Recent works': 'עבודות חדשות', '1 more work': 'עוד עבודה אחת', '{n} more works': 'עוד {n} עבודות', 'Undated': 'ללא תאריך', 'Other': 'אחר',
  'Held in real places.': 'בגלריות ובחללים אמיתיים.', 'Objects': 'אובייקטים', 'Exhibition': 'תערוכה',
  'come in, this is where I work': 'תיכנסו, הדלת פתוחה', 'A virtual exhibition by {by}': 'תערוכה וירטואלית של {by}',
  '{n} works · open all night': '{n} עבודות · פתוחה כל הלילה', 'Step through': 'פנימה',
  // disciplines (an artist's own field, as it shows on Home and the artist page); an unknown one stays as entered
  'disc|Painting': 'ציור', 'disc|Works on paper': 'עבודות על נייר', 'disc|Prints & painting': 'הדפס וציור', 'disc|Painting & prints': 'ציור והדפס',
  'disc|Prints & drawing': 'הדפס ורישום', 'disc|Painting & pastel': 'ציור ופסטל', 'disc|Prints': 'הדפס',

  // Hebrew stage 1, round 3 (13.12, owner notes #65-#67): Shows, Artists, open calls and residencies. // new (all of it): the owner to fix.
  // Shows
  'Day': 'יום', 'Today': 'היום', 'This week': 'השבוע', 'Events': 'אירועים',   // new
  'day|Opens': 'פתיחות', 'day|Closes': 'נעילות', 'day|Open': 'פתוחים', 'day|Closed': 'סגורים',   // new
  'opens': 'פתיחה', 'last day': 'יום אחרון', 'closed': 'סגור',   // new
  'Opening hours are known for {a} of {b} places (from OpenStreetMap); for the others, open the place\'s page.': 'שעות הפתיחה ידועות ל־{a} מתוך {b} מקומות (מ־OpenStreetMap). את השאר אפשר לבדוק בדף המקום.',   // new
  'On view now': 'מוצגות עכשיו', 'Opening soon': 'נפתחות בקרוב', 'In the next weeks.': 'בשבועות הקרובים.',   // new
  'Real exhibitions in galleries, museums and art institutions in Israel, as they list them.': 'מה שמוצג בגלריות ובמוזיאונים בארץ, לפי האתרים שלהם.',   // new
  'Virtual': 'וירטואלית', 'Real': 'אמיתית', '1 work': 'עבודה אחת', '{n} works': '{n} עבודות', 'online': 'ברשת',   // new
  'Walk in now': 'להיכנס עכשיו', 'See the show': 'לראות את התערוכה', 'Nothing that day yet.': 'ליום הזה עוד אין כלום.', 'Not on Open Studio': 'לא ב־Open Studio',   // new
  'Last chance': 'ימים אחרונים', 'Virtual exhibitions': 'תערוכות וירטואליות',   // new
  'Exist only in Open Studio: no place to visit, open all the time.': 'קיימות רק ב־Open Studio. פתוחות בכל שעה, בלי לצאת מהבית.',   // new
  'The Museum Street': 'רחוב המוזיאון', 'One long walk, {n} exhibitions off it. Each door has the colour of its show.': 'רחוב ארוך אחד, {n} תערוכות. כל דלת בצבע של התערוכה.',   // new
  'Walk-throughs': 'סיורים בתערוכות', 'Real shows, kept as rooms you can walk through after they close.': 'תערוכות שננעלו, ועדיין אפשר להיכנס אליהן.',   // new
  // open calls and residencies (artists only, on the map)
  'For artists only': 'לאמנים בלבד', 'Open calls': 'קולות קוראים', 'Residencies': 'רזידנסי', 'Open call': 'קול קורא', 'Call': 'קול קורא',   // new
  'Solo show': 'תערוכת יחיד', 'Group show': 'תערוכה קבוצתית', 'Project': 'פרויקט', 'Curatorial': 'הצעה אוצרותית', 'Residency': 'רזידנסי', 'Prize or grant': 'פרס או מלגה',   // new
  'Open for proposals for solo exhibitions.': 'קול קורא להצעות לתערוכות יחיד.', 'Open for proposals for a group show.': 'קול קורא להצעות לתערוכה קבוצתית.',   // new
  'Open for project proposals.': 'קול קורא להצעות לפרויקטים.', 'Open for curatorial proposals.': 'קול קורא להצעות אוצרות.',   // new
  'A residency that is taking applications.': 'רזידנסי פתוח להגשת מועמדות.', 'A prize or grant that is taking applications.': 'פרס או מלגה, פתוחים להגשת מועמדות.',   // new
  'Erev Rav': 'ערב רב', 'The Artists’ Association': 'איגוד האמנים',   // new
  'Calls, only for artists': 'קולות קוראים, לאמנים בלבד',   // new
  'Open calls for group and solo shows in Israel, and residencies around the world. They sit under the kinds row as two chips, Open calls and Residencies, each in its own colour on the map, and change every day. Art lovers never see them.': 'קולות קוראים לתערוכות יחיד וקבוצתיות בארץ, ורזידנסי בכל העולם. שני כפתורים מתחת לסוגי המקומות, כל אחד בצבע משלו על המפה. הרשימה מתעדכנת כל יום, ורק אמנים רואים אותה.',   // new
  'New · for artists': 'חדש · לאמנים', 'Not now': 'לא עכשיו', 'Show me': 'לראות',   // new
  'OPEN': 'פתוח', 'Check the call for its date': 'המועד כתוב בקול הקורא', 'closes today': 'נעילה היום', 'closes tomorrow': 'נעילה מחר',   // new
  'Closes {d} · today': 'מועד הגשה: {d} · היום', 'Closes {d} · 1 day': 'מועד הגשה: {d} · מחר', 'Closes {d} · {n} days': 'מועד הגשה: {d} · בעוד {n} ימים',   // new
  'no place named yet': 'עוד לא צוין מקום', '{n} intakes': '{n} מחזורי הגשה', 'read on Res Artis': 'מתוך Res Artis',   // new
  'Free to apply': 'ההגשה חינם', 'Fee {fee}': 'דמי הגשה {fee}', 'Read the call': 'לקרוא את הקול הקורא', 'Saved: remove': 'שמור: להסיר', 'Save': 'לשמור', 'Saved': 'נשמר',   // new
  '{n} open': 'פתוחים: {n}', 'Nothing open in Israel right now.': 'כרגע אין קולות קוראים פתוחים בארץ.', 'No residencies open right now.': 'כרגע אין רזידנסי פתוח.', 'We read them every morning.': 'אנחנו בודקים כל בוקר.',   // new
  'Nearest deadline first.': 'לפי מועד ההגשה, הקרוב ראשון.', 'Open calls from Erev Rav, the Artists’ Association and Artport.': 'קולות קוראים של ערב רב, איגוד האמנים ו־<bdi>Artport</bdi>.',   // new
  'Residencies from Res Artis.': 'רזידנסי מ־<bdi>Res Artis</bdi>.', 'Only a link to each organiser’s page.': 'רק קישור לדף של המארגנים.',   // new
  'read today': 'נבדק היום', 'read {date}': 'נבדק ב־{date}', 'the organiser’s own page': 'הדף של המארגנים', 'Opened {date}': 'נפתח ב־{date}',   // new
  'What': 'מה', 'Intakes': 'מחזורי הגשה', 'closes {date}': 'נסגר ב־{date}', 'closes see the call': 'המועד בקול הקורא', 'Fee': 'דמי הגשה', 'Free': 'חינם', 'Found on': 'מקור',   // new
  'Read the call ↗': 'לקרוא את הקול הקורא ↖', 'Add to calendar': 'להוסיף ליומן', 'Also open at {place}': 'עוד פתוח ב־{place}',   // new
  'Saved. Your calendar file alerts you 7 days and 1 day before it closes.': 'נשמר. קובץ היומן יזכיר לכם שבוע ויום לפני המועד.',   // new
  'Saved calls get a reminder a week before and the day before. Add to your calendar too.': 'על כל קול קורא ששמרתם נזכיר לכם שבוע לפני המועד, ושוב יום לפני. אפשר גם להוסיף ליומן.',   // new
  'This call states no closing date we could read. Check it on the organiser’s page.': 'לא מצאנו בקול הקורא מועד הגשה. כדאי לבדוק בדף של המארגנים.',   // new
  'Check the call': 'בקול הקורא',   // new
  'Closes today: {title}': 'נעילה היום: {title}', 'Closes in a week': 'נעילה בעוד שבוע', 'Residencies in {name}': 'רזידנסי ב־{name}',   // new
};
