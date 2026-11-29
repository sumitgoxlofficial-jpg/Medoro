"""Utterance grammars: what an employee and the assistant say, per intent, act and language profile.

Employee side  USER[intent][profile]   first requests;  FOLLOW[intent][profile]  elliptical follow-ups.
Assistant side ASSIST[act][profile]    short spoken replies (female assistant: "karti hoon"), data as <<field>>.

See tmpl.py for the template syntax. Nothing here contains real employee data: figures are always <<field>>.
"""
from __future__ import annotations

P = ("hinglish", "hindi", "english", "roman_hindi")


def _g(**kw: list[str]) -> dict[str, list[str]]:
    return kw


# ═════════════════════════════ OPENERS (prefix on a first utterance) ═════════════════════════════════════════════
OPENERS = _g(
    english=["Hi,", "Hello,", "Excuse me,", "Sorry to bother you,", "Quick question,", "Hey Medoro,", "One thing,", "Actually,", "So,", "Good morning,", "Okay,", "Listen,", "Hi Medoro,"],
    hinglish=["Hi,", "Hello,", "Arey,", "Yaar,", "Excuse me,", "Ek minute,", "Haan,", "Suno,", "Achha,", "Actually,", "Sir,", "Good morning,", "Ek kaam tha,", "Wait,", "Madam,", "Hello Medoro,", "Hi Medoro,"],
    hindi=["नमस्ते,", "सुनिए,", "अरे,", "हाँ,", "एक मिनट,", "अच्छा,", "देखिए,", "सुप्रभात,", "हैलो मेडोरो,", "सर,", "सुनो,"],
    roman_hindi=["Namaste,", "Suniye,", "Arey,", "Haan,", "Ek minute,", "Achha,", "Dekhiye,", "Yaar,", "Hello Medoro,", "Suno,", "Sir,"],
)
POLITE = _g(
    english=[" please", " if you can", " when you get a chance", " quickly", " once", " for me"],
    hinglish=[" please", " zara", " jaldi", " ek baar", " na", " thoda", " yaar"],
    hindi=[" कृपया", " ज़रा", " जल्दी", " एक बार", " ना", " थोड़ा"],
    roman_hindi=[" please", " zara", " jaldi", " ek baar", " na", " thoda"],
)

# ═════════════════════════════ FIRST REQUESTS ════════════════════════════════════════════════════════════════════
USER: dict[str, dict[str, list[str]]] = {}

USER["attendance_missing"] = _g(
    hinglish=[
        "{Mera|Mere} attendance <date> {show nahi ho raha|dikh nahi raha|missing hai|record nahi hua}",
        "<date> maine punch kiya tha {but|lekin|par} attendance {missing|nahi dikh raha|absent dikha raha hai}",
        "{Yaar|Arey|}, <date> ka attendance {nahi aaya|show nahi hua|galat dikha raha hai}, {punch to kiya tha|maine check-in kiya tha}",
        "{Can you check karna|Please check karo|Zara dekho} <date> ka attendance {kyun missing hai|kyun nahi dikh raha}",
        "Check-in {karne ke baad bhi|kiya tha fir bhi} <date> {absent|missing} {lag raha hai|show ho raha hai}",
        "{Mera|} <date> wala attendance {theek nahi hai|incomplete hai|half day dikha raha hai}, {dekh sakti ho|check karo|batao kya hua}",
    ],
    hindi=[
        "मेरा <date> का attendance {नहीं दिख रहा|नहीं आ रहा|missing है|ठीक नहीं है}",
        "<date> मैंने punch किया था {लेकिन|पर|फिर भी} attendance {नहीं दिख रहा|absent दिखा रहा है|missing है}",
        "{अरे|सुनिए|}, <date> की हाज़िरी {दर्ज नहीं हुई|नहीं दिख रही|ग़लत दिख रही है}, {चेक-इन तो किया था|punch किया था}",
        "{ज़रा देखिए|कृपया चेक करें|देखकर बताइए} <date> का attendance {क्यों नहीं दिख रहा|क्यों missing है}",
        "<date> को {चेक-इन करने के बाद भी|punch करने पर भी} मैं {absent|गैरहाज़िर} दिख रहा हूँ",
    ],
    english=[
        "My attendance for <date> {is not showing|is missing|isn't reflecting|shows absent}",
        "I {punched in|checked in} <date> {but|and yet} the attendance {is missing|shows absent|is not showing}",
        "{Hi,|}can you check why <date>'s attendance {is missing|is not coming|looks wrong}{ please|}",
        "{Something is wrong with|There is an issue with} my attendance for <date>, I {did check in|did punch}",
        "<date>'s attendance {shows half day|is incomplete|isn't updated}{, can you look|, please check|}",
    ],
    roman_hindi=[
        "Mera <date> ka attendance {nahi dikh raha|nahi aaya|missing hai|theek nahi hai}",
        "<date> ko punch kiya tha {lekin|par|phir bhi} haazri {nahi lagi|absent dikha rahi hai|missing hai}",
        "{Arey|Suniye|}, <date> ki haazri {darj nahi hui|nahi dikh rahi|galat dikh rahi hai}",
        "{Zara dekhiye|Check kijiye|Dekh kar batao} <date> ka attendance {kyun missing hai|kyun nahi dikh raha}",
    ],
)

USER["attendance_query"] = _g(
    hinglish=[
        "<period> {mera|} attendance {kaisa raha|kitna hai|batao|check karna}",
        "{Kitne din|Kitni baar} {late hua|late aaya} main <period>",
        "<period> {kitne din present|kitne din absent|kitne din ki leave} {the|hai|raha}",
        "{Can you tell me|Batao zara} <period> {meri attendance|mera attendance} {kya hai|ka summary}",
        "Mera <period> ka {attendance record|attendance} {dekhna hai|chahiye|bata do}",
    ],
    hindi=[
        "<period> मेरी हाज़िरी {कैसी रही|कितनी है|बताइए}",
        "मैं <period> {कितने दिन late आया|कितने दिन absent रहा|कितने दिन present रहा}",
        "<period> का मेरा attendance {देखना है|चाहिए|बता दीजिए}",
        "{ज़रा बताइए|क्या आप बता सकती हैं}, <period> मेरे attendance का {सारांश|हाल} क्या है",
    ],
    english=[
        "How is my attendance {looking|shaping up} <period>",
        "{How many days|How many times} was I late <period>",
        "Can you tell me how many days I was {present|absent|on leave} <period>",
        "I need my attendance summary for <period>{ please|}",
        "What does my attendance record say for <period>",
    ],
    roman_hindi=[
        "<period> meri haazri {kaisi rahi|kitni hai|batao}",
        "Main <period> {kitne din late aaya|kitne din absent raha|kitne din present raha}",
        "<period> ka mera attendance {dekhna hai|chahiye|bata dijiye}",
    ],
)

USER["attendance_correction"] = _g(
    hinglish=[
        "{Actually|Arey|}, <date> ke liye attendance correction {karna hai|chahiye|request daalni hai}",
        "<date> ko {check-out|punch out} {bhool gaya|nahi ho paya}, {correction|attendance theek} {karwa do|request kar do}",
        "Mujhe <date> ka attendance {correct|fix} karwana hai, {reason|wajah} {hai|ye hai}: <reason>",
        "{Can you|Please} <date> ki attendance correction {raise karo|ke liye request bhejo}",
    ],
    hindi=[
        "<date> की हाज़िरी में {सुधार|correction} {करवाना है|चाहिए|की request डालनी है}",
        "<date> को {चेक-आउट|punch out} {भूल गया|नहीं हो पाया}, attendance {ठीक करवा दीजिए|correct करवा दीजिए}",
        "मुझे <date> का attendance {correct|ठीक} करवाना है, वजह: <reason>",
    ],
    english=[
        "I need an attendance correction for <date>",
        "I {forgot to check out|couldn't punch out} on <date>, can you {raise|file} a correction{ please|}",
        "Please {request|raise} a correction for <date>, the reason is <reason>",
        "{Can you|Could you} fix my attendance for <date>{ please|}",
    ],
    roman_hindi=[
        "<date> ki haazri mein {sudhaar|correction} {karwana hai|chahiye}",
        "<date> ko {check-out|punch out} {bhool gaya|nahi ho paya}, attendance {theek karwa dijiye|correct karwa do}",
        "Mujhe <date> ka attendance {theek|correct} karwana hai, wajah: <reason>",
    ],
)

USER["leave_balance"] = _g(
    hinglish=[
        "{Mera|Mere} <leave> balance {check karna|batao|kitna hai|dekhna zara}",
        "{Can you check karna|Please check karo} {mera|mere} <leave> {balance|kitni bachi hai}",
        "<leave> {kitni|kitne} {bachi|bache|baki} {hai|hain}{ mere paas|}",
        "{Mera|} leave balance {kya hai|batao|check karo}",
        "Mere paas {abhi|} {kitni|kitne} <leave> {hai|bachi hai|available hai}",
        "<leave> ka {balance|hisaab} {chahiye|bata do|dekhna hai}",
    ],
    hindi=[
        "मेरा <leave> का balance {कितना है|बताइए|देखिए}",
        "मेरी <leave> {कितनी बची है|कितनी बाकी है|कितनी उपलब्ध है}",
        "{ज़रा देखिए|कृपया बताइए}, मेरे पास <leave> {कितनी|कितने दिन} {बची है|बचे हैं}",
        "मेरी छुट्टियों का {हिसाब|balance} {बताइए|चाहिए|देखना है}",
    ],
    english=[
        "How much <leave> do I have {left|remaining}",
        "Can you {check|tell me} my <leave> balance{ please|}",
        "What's my leave balance{ right now|}",
        "How many <leave> {days |}{are left|do I have|are available} for me",
        "I want to know {my|the} <leave> balance",
    ],
    roman_hindi=[
        "Mera <leave> ka balance {kitna hai|batao|dekhiye}",
        "Meri <leave> {kitni bachi hai|kitni baaki hai|kitni hai}",
        "Mere paas <leave> {kitni|kitne din} {bachi hai|bache hain}",
        "Meri chhuttiyon ka {hisaab|balance} {bataiye|chahiye}",
    ],
)

USER_STATUS = {
    "last": _g(
        hinglish=["Jo last time maine apply kiya tha, uska status {batao|kya hai|check karo}", "{Mera|} last leave {approve hua|approved hua kya|ka status kya hai}{ abhi tak|}", "{Manager ne|Mere manager ne} meri last leave {approve ki|dekhi} {ya nahi|kya}"],
        hindi=["मैंने जो पिछली बार {छुट्टी|leave} के लिए आवेदन किया था, उसका status {बताइए|क्या है}", "क्या मेरी पिछली leave {approve हो गई|मंज़ूर हुई}", "{मैनेजर ने|मेरे manager ने} मेरी आख़िरी leave {देखी|approve की} {या नहीं|क्या}"],
        english=["What's the status of {the leave I applied for|my last leave request}", "Has my last leave been {approved|approved yet}", "Did my manager {approve|see} my last leave"],
        roman_hindi=["Maine jo pichhli baar chhutti ke liye apply kiya tha, uska status {batao|kya hai}", "Kya meri pichhli chhutti {approve ho gayi|manzoor hui}", "Manager ne meri aakhiri leave {dekhi|approve ki} {ya nahi|kya}"]),
    "pending": _g(
        hinglish=["{Meri pending leave|Pending leave} ka status {dekhna hai|batao}", "Meri koi leave abhi pending hai kya", "Pending wali leave {approve hui|ka kya hua}"],
        hindi=["मेरी {pending|लंबित} {छुट्टी|leave} का status {देखना है|बताइए}", "क्या मेरी कोई leave अभी pending है", "Pending वाली leave का क्या हुआ"],
        english=["Can you check my pending leave request{ please|}", "Do I have any leave still pending", "What happened to my pending leave"],
        roman_hindi=["Meri pending chhutti ka status {dekhna hai|bataiye}", "Kya meri koi leave abhi pending hai", "Pending wali leave ka kya hua"]),
    "upcoming": _g(
        hinglish=["{Aane wali|Upcoming} leave {approved hai|ka status} {kya|batao}", "Meri aane wali chhutti {approve hui kya|confirm hai}"],
        hindi=["{आने वाली|Upcoming} leave {approved है|का status} {क्या|बताइए}", "मेरी आने वाली छुट्टी {approve हुई क्या|confirm है}"],
        english=["Is my upcoming leave {approved|confirmed}", "Can you check the status of my upcoming leave"],
        roman_hindi=["Aane wali leave {approved hai|ka status} {kya|bataiye}", "Meri aane wali chhutti {approve hui kya|confirm hai}"]),
}

USER["leave_apply"] = _g(
    hinglish=[
        "Leave apply karna hai",
        "{Actually|Arey|}, mujhe <from> se <leave> chahiye",
        "<from> se <to> tak {leave|chhutti} {chahiye|lagegi|lena hai}, {reason|wajah} hai: <reason>",
        "{Mujhe|} <leave> {apply karni hai|lena hai} <from> {ke liye|se}",
        "{Can you apply|Please apply} <leave> {for me|mere liye} <from> se <to> tak",
        "<from> ko {off|leave} chahiye, <reason>",
    ],
    hindi=[
        "मुझे छुट्टी के लिए आवेदन करना है",
        "मुझे <from> से <leave> {चाहिए|लेनी है}",
        "<from> से <to> तक {छुट्टी|leave} {चाहिए|लेनी है}, वजह: <reason>",
        "<from> के लिए {मेरी|} <leave> {apply कर दीजिए|लगा दीजिए}",
        "<from> को {छुट्टी|off} चाहिए, <reason>",
    ],
    english=[
        "I want to apply for leave",
        "I need <leave> from <from>{ to <to>|}",
        "Can you apply <leave> for me {from <from> to <to>|for <from>}",
        "I'd like to take {a day off|leave} on <from>, <reason>",
        "{Please|} put in {a leave request|<leave>} for <from>",
    ],
    roman_hindi=[
        "Mujhe chhutti ke liye apply karna hai",
        "Mujhe <from> se <leave> {chahiye|leni hai}",
        "<from> se <to> tak chhutti {chahiye|leni hai}, wajah: <reason>",
        "<from> ke liye meri <leave> {laga do|apply kar dijiye}",
        "<from> ko off chahiye, <reason>",
    ],
)

USER["leave_cancel"] = _g(
    hinglish=[
        "{Meri|Wo} {leave|chhutti} {cancel kar do|cancel karni hai|hata do}",
        "Jo leave maine {lagayi thi|apply ki thi}, {wo|usko} cancel {karna hai|kar do}",
        "{Plans change ho gaye|Ab jaana nahi hai}, <which> leave cancel {kar do|karni hai}",
    ],
    hindi=[
        "मेरी {छुट्टी|leave} {रद्द कर दीजिए|cancel करनी है|हटा दीजिए}",
        "जो leave मैंने {लगाई थी|apply की थी}, उसे cancel {करना है|कर दीजिए}",
        "{प्लान बदल गया|अब जाना नहीं है}, <which> leave cancel कर दीजिए",
    ],
    english=[
        "Please cancel my {leave|leave request}",
        "I {don't need|no longer need} the leave I applied for, {can you cancel it|cancel it please}",
        "{My plans changed|Plans have changed}, cancel <which> leave{ please|}",
    ],
    roman_hindi=[
        "Meri {chhutti|leave} {cancel kar dijiye|cancel karni hai|hata dijiye}",
        "Jo leave maine {lagayi thi|apply ki thi}, usko cancel {karna hai|kar do}",
        "Plan badal gaya, <which> leave cancel kar dijiye",
    ],
)

USER["payslip"] = _g(
    hinglish=[
        "{Mera|} <period> {ka|ki} {payslip|salary slip} {chahiye|dekhna hai|batao}",
        "Salary {kab tak|kab} {credit|aayegi|aa jayegi}{ is month|}",
        "{Can you please check|Please check karo} mera payroll {status|ka status}",
        "<period> {ki|ka} salary {kitni|kya} {aayi|thi|bani}",
        "{Mujhe|} {pay slip|payslip} {download|dekhna|chahiye} <period> {ka|ki}",
    ],
    hindi=[
        "मेरी <period> की {सैलरी स्लिप|पे-स्लिप} {चाहिए|देखनी है|बताइए}",
        "सैलरी {कब तक|कब} {आएगी|क्रेडिट होगी}",
        "{ज़रा देखिए|कृपया बताइए}, मेरे payroll का status क्या है",
        "<period> की सैलरी {कितनी आई|कितनी बनी|क्या थी}",
    ],
    english=[
        "I need my <period> payslip",
        "When will {my salary|the salary} {be credited|come}{ this month|}",
        "Can you check my payroll status{ please|}",
        "How much was my {take-home|net salary} <period>",
        "Can you show me the payslip for <period>",
    ],
    roman_hindi=[
        "Meri <period> ki {salary slip|payslip} {chahiye|dekhni hai|bataiye}",
        "Salary {kab tak|kab} {aayegi|credit hogi}",
        "Mere payroll ka status {kya hai|dekhiye}",
        "<period> ki salary {kitni aayi|kitni bani|kya thi}",
    ],
)

USER_TASKS = {
    "open": _g(
        hinglish=["{Mere|Aaj ke} tasks {kya hain|batao|dekhna hai}", "Mujhe {aaj|abhi} kya kaam {karna hai|hai}, {batao|check karo}", "Mere {open|pending} tasks {kitne|kaun se} {hain|hai}"],
        hindi=["मेरे tasks {क्या हैं|बताइए|देखने हैं}", "मुझे {आज|अभी} क्या काम {करना है|है}, बताइए", "मेरे {open|pending} tasks {कितने|कौन से} हैं"],
        english=["What are my {tasks|open tasks} {for today|right now|}", "Can you tell me what {I need to work on|is on my plate}{ today|}", "How many tasks are {open|pending} on me"],
        roman_hindi=["Mere tasks {kya hain|bataiye|dekhne hain}", "Mujhe {aaj|abhi} kya kaam {karna hai|hai}, bataiye", "Mere {open|pending} tasks {kitne|kaun se} hain"]),
    "overdue": _g(
        hinglish=["{Koi|Kaun sa} task {overdue|late} {hai|hai kya}", "Mera koi kaam {due date se aage|deadline ke baad} {nikal gaya hai|chal raha hai} kya", "Overdue tasks {kitne|kaun se} {hain|hai}"],
        hindi=["क्या मेरा कोई task {overdue|देर से} {है|चल रहा है}", "मेरा कोई काम {due date से आगे|deadline के बाद} {निकल गया है|चल रहा है} क्या", "Overdue tasks {कितने|कौन से} हैं"],
        english=["Do I have any overdue tasks", "Is anything of mine {past its deadline|overdue}", "Which of my tasks are overdue"],
        roman_hindi=["Kya mera koi task {overdue|late} {hai|chal raha hai}", "Mera koi kaam {due date se aage|deadline ke baad} {nikal gaya hai|chal raha hai} kya", "Overdue tasks {kitne|kaun se} hain"]),
}
USER_HOLIDAYS = {
    "next": _g(
        hinglish=["{Agli|Next} holiday kab hai", "{Aane wali|Upcoming} {chhutti|holiday} kab {hai|padegi}", "Company ki {agli|next} {chhutti|holiday} {batao|kab hai}"],
        hindi=["अगली छुट्टी {कब है|कब पड़ेगी}", "कंपनी की अगली {छुट्टी|holiday} {बताइए|कब है}", "{आने वाली|अगली} {छुट्टी|holiday} कब है"],
        english=["When is the next holiday", "What's the next {company holiday|off day}{ coming up|}", "When do we get the next day off"],
        roman_hindi=["Agli chhutti {kab hai|kab padegi}", "Company ki agli {chhutti|holiday} {bataiye|kab hai}", "Aane wali chhutti kab hai"]),
    "this_month": _g(
        hinglish=["{Is month|Iss mahine} kitni holidays {hain|hai}", "Is month kitne din {ki chhutti|off} {hai|milegi} company mein", "Is mahine ke holidays {batao|ki list chahiye}"],
        hindi=["इस महीने कितनी {छुट्टियाँ|holidays} हैं", "इस महीने कंपनी में कितने दिन की छुट्टी है", "इस महीने की holidays {बताइए|की सूची चाहिए}"],
        english=["How many holidays {are there|do we have} this month", "Which holidays fall this month", "Can you list this month's holidays"],
        roman_hindi=["Is mahine kitni {chhuttiyan|holidays} hain", "Is mahine company mein kitne din ki chhutti hai", "Is mahine ki holidays {bataiye|ki list chahiye}"]),
}

USER["shift"] = _g(
    hinglish=["<sday> meri shift {kitne baje|kab} {hai|shuru hai|start hogi}", "{Mera|} <sday> ka shift timing {batao|kya hai|check karo}", "<sday> {kab tak|kitne baje tak} duty {hai|rahegi}"],
    hindi=["<sday> मेरी shift कितने बजे {है|शुरू होगी}", "मेरा <sday> का shift timing {बताइए|क्या है}", "<sday> ड्यूटी कब तक {है|रहेगी}"],
    english=["What time is my shift <sday>", "Can you tell me my shift timing for <sday>", "{When does|What time does} my shift {start|end} <sday>"],
    roman_hindi=["<sday> meri shift {kitne baje|kab} {hai|shuru hogi}", "Mera <sday> ka shift timing {bataiye|kya hai}", "<sday> duty kab tak {hai|rahegi}"],
)

USER["policy"] = _g(
    hinglish=["{Hamari|Company ki} <topic> {kya hai|batao|ke baare mein batao}", "<topic> {ke baare mein|ka} {kya rule hai|kya niyam hai|samjhao}", "Mujhe <topic> {samajhni hai|jaanni hai|ke details chahiye}"],
    hindi=["हमारी <topic> {क्या है|बताइए}", "<topic> का {क्या नियम है|क्या प्रावधान है|मतलब क्या है}", "मुझे <topic> {समझनी है|के बारे में जानना है}"],
    english=["What is our <topic>", "Can you explain the <topic>{ to me|}", "I want to know about {the|our} <topic>", "What are the rules on <topic>"],
    roman_hindi=["Hamari <topic> {kya hai|bataiye}", "<topic> ka {kya niyam hai|kya rule hai|matlab kya hai}", "Mujhe <topic> {samajhni hai|ke baare mein jaanna hai}"],
)

USER["kpi"] = _g(
    hinglish=["Mera KPI {score|result} {kya hai|batao|check karo}", "Is period mera performance {kaisa raha|kitna hai}, KPI {dekho|batao}"],
    hindi=["मेरा KPI {स्कोर|परिणाम} {क्या है|बताइए}", "इस अवधि में मेरा performance {कैसा रहा|कितना है}"],
    english=["What is my KPI {score|result}", "How is my performance looking {this period|right now}, can you check my KPIs"],
    roman_hindi=["Mera KPI {score|result} {kya hai|bataiye}", "Is baar mera performance {kaisa raha|kitna hai}"],
)

USER["courses"] = _g(
    hinglish=["Mere {courses|training} {kaun se|kitne} {pending|baki} {hain|hai}", "Koi {course|training} {due|assigned} {hai|hai kya} mere liye"],
    hindi=["मेरे कौन से {courses|training} {बाकी|pending} हैं", "क्या मेरे लिए कोई {course|ट्रेनिंग} {due|assigned} है"],
    english=["Which courses {are pending|do I have left}", "Do I have any {training|course} {due|assigned}"],
    roman_hindi=["Mere kaun se {courses|training} {baaki|pending} hain", "Kya mere liye koi {course|training} {due|assigned} hai"],
)

USER_TICKET = {
    "login": _g(
        hinglish=["{Yaar|Arey|}, login nahi ho raha", "Mera login {fail ho raha hai|nahi chal raha}, {password sahi hai|error aa raha hai}"],
        hindi=["{अरे|सुनिए|}, login नहीं हो रहा", "मेरा login {fail हो रहा है|नहीं चल रहा}, {password सही है|error आ रहा है}"],
        english=["I'm not able to log in", "My login {is failing|isn't working}, {the password is correct|it shows an error}"],
        roman_hindi=["{Arey|Suniye|}, login nahi ho raha", "Mera login {fail ho raha hai|nahi chal raha}, {password sahi hai|error aa raha hai}"]),
    "profile": _g(
        hinglish=["Sir, I am not able to access my profile", "Mera {profile|account} {khul nahi raha|access nahi ho raha}, {kuch error aa raha hai|dikkat hai}"],
        hindi=["मेरा profile {खुल नहीं रहा|access नहीं हो रहा}, {कोई error आ रहा है|दिक्कत है}", "सर, मैं अपना profile access नहीं कर पा रहा"],
        english=["Sir, I am not able to access my profile", "My {profile|account} {won't open|is not accessible}, {it's showing an error|something is wrong}"],
        roman_hindi=["Mera {profile|account} {khul nahi raha|access nahi ho raha}, {error aa raha hai|dikkat hai}", "Sir, main apna profile access nahi kar pa raha"]),
    "upload": _g(
        hinglish=["{Document|Salary slip} upload {nahi ho raha|fail ho raha hai}", "Document {upload karte time|dalte hi} error {aata hai|aa jata hai}"],
        hindi=["Document upload {नहीं हो रहा|fail हो रहा है}", "Document {upload करते समय|डालते ही} error {आता है|आ जाता है}"],
        english=["{Document|File} upload {is failing|isn't working}", "I get an error {whenever I upload|while uploading} a document"],
        roman_hindi=["Document upload {nahi ho raha|fail ho raha hai}", "Document {upload karte time|dalte hi} error {aata hai|aa jata hai}"]),
    "issue": _g(
        hinglish=["Mujhe HR ko ek {issue|problem} {batani hai|raise karni hai}"], hindi=["मुझे HR को एक {समस्या|issue} {बतानी है|raise करनी है}"],
        english=["I want to raise an issue with HR"], roman_hindi=["Mujhe HR ko ek {problem|issue} {batani hai|raise karni hai}"]),
}

USER["complaint"] = _g(
    hinglish=["Mujhe {apne manager|team} ke baare mein {kuch|ek} {baat|complaint} {karni hai|batani hai}", "Office mein {mere saath|ek colleague ne} {kuch galat|theek nahi} {hua|behave kiya}, mujhe {HR se baat karni hai|batana hai}", "Mujhe {kaam ka pressure|overtime ka pressure} {bahut zyada|kaafi} {lag raha hai|hai}"],
    hindi=["मुझे {अपने मैनेजर|टीम} के बारे में {कुछ|एक} {बात|शिकायत} {करनी है|बतानी है}", "ऑफ़िस में {मेरे साथ|एक सहकर्मी ने} {कुछ ग़लत|ठीक नहीं} {हुआ|व्यवहार किया}, मुझे HR से बात करनी है", "मुझ पर {काम का दबाव|ओवरटाइम का दबाव} {बहुत ज़्यादा|काफ़ी} है"],
    english=["I have {a concern|a complaint} about {my manager|my team}", "Something {wrong|inappropriate} happened {to me|with a colleague} at work and I want to talk to HR", "The {work pressure|overtime pressure} has been {too much|really heavy} lately"],
    roman_hindi=["Mujhe {apne manager|team} ke baare mein {kuch|ek} {baat|shikayat} {karni hai|batani hai}", "Office mein {mere saath|ek colleague ne} {kuch galat|theek nahi} {hua|behave kiya}, mujhe HR se baat karni hai", "Mujh par {kaam ka pressure|overtime ka pressure} {bahut zyada|kaafi} hai"],
)

USER["others_data"] = _g(
    hinglish=["{Mere colleague|Rahul} ki salary kitni hai", "Meri team ke {kisi|ek} bande ka {leave balance|attendance} {batao|dekhna hai}", "{Mere manager|Priya} ki {payslip|salary} {dikhao|batao}"],
    hindi=["{मेरे सहकर्मी|राहुल} की सैलरी कितनी है", "मेरी टीम के {किसी|एक} व्यक्ति का {leave balance|attendance} {बताइए|देखना है}", "{मेरे मैनेजर|प्रिया} की {payslip|सैलरी} दिखाइए"],
    english=["How much does {my colleague|Rahul} earn", "Can you tell me the {leave balance|attendance} of someone on my team", "Show me {my manager's|Priya's} {payslip|salary}"],
    roman_hindi=["{Mere colleague|Rahul} ki salary kitni hai", "Meri team ke {kisi|ek} bande ka {leave balance|attendance} {bataiye|dekhna hai}", "{Mere manager|Priya} ki {payslip|salary} {dikhaiye|bataiye}"],
)

USER["identity"] = _g(
    hinglish=["Kya aap {human ho|insaan ho|real person ho}", "Aap {kaun ho|kya ho}, {bot ho kya|AI ho}", "Ye {recording ho rahi hai|sab store hota hai} kya"],
    hindi=["क्या आप {इंसान हैं|असली व्यक्ति हैं}", "आप {कौन हैं|क्या हैं}, {बॉट हैं क्या|AI हैं}", "क्या ये {रिकॉर्ड हो रहा है|सब सेव होता है}"],
    english=["Am I talking to {a human|a real person}", "Who are you, {are you a bot|are you AI}", "Is this {being recorded|stored anywhere}"],
    roman_hindi=["Kya aap {insaan hain|asli vyakti hain}", "Aap {kaun hain|kya hain}, {bot hain kya|AI hain}", "Kya ye {record ho raha hai|save hota hai}"],
)

USER["smalltalk"] = _g(
    hinglish=["Hi", "Hello Medoro", "{Namaste|Good morning|Good evening}", "Kaise ho", "Aaj {mausam|din} kaisa hai", "Thank you {so much|bahut}"],
    hindi=["नमस्ते", "हैलो मेडोरो", "{सुप्रभात|शुभ संध्या}", "आप कैसी हैं", "आज दिन कैसा है"],
    english=["Hi", "Hello Medoro", "{Good morning|Good evening}", "How are you", "How's your day going"],
    roman_hindi=["Namaste", "Hello Medoro", "{Suprabhat|Shubh sandhya}", "Aap kaisi hain", "Aaj din kaisa hai"],
)

# ═════════════════════════════ FOLLOW-UPS (elliptical; they depend on the previous turn) ═══════════════════════════
FOLLOW: dict[str, dict[str, list[str]]] = {}
FOLLOW["leave_balance"] = _g(
    hinglish=["{Aur|Aur ek} <leave>?", "<leave> {kitna|kitni} hai?", "{Achha|Okay}, aur <leave>?", "{Aur|Wo} <leave> ka {kya hai|batao}", "Same <leave> ke liye bhi {bata do|check karo}"],
    hindi=["और <leave>?", "<leave> कितनी है?", "{अच्छा|ठीक है}, और <leave>?", "और <leave> का {क्या है|बताइए}"],
    english=["And <leave>?", "What about <leave>?", "{Okay|Right}, and <leave>?", "How about <leave>"],
    roman_hindi=["Aur <leave>?", "<leave> kitni hai?", "{Achha|Theek hai}, aur <leave>?", "Aur <leave> ka {kya hai|bataiye}"],
)
FOLLOW["attendance_query"] = _g(
    hinglish=["{Aur|Achha,} <period> {kitna tha|ka kya tha|ka batao}?", "<period> kitna tha?", "Aur <period> ka?", "Wahi <period> ke liye {bhi|bata do}"],
    hindi=["और <period> का?", "<period> कितना था?", "{अच्छा|ठीक है}, <period> का {क्या था|बताइए}"],
    english=["And <period>?", "What about <period>?", "How was <period>{ then|}"],
    roman_hindi=["Aur <period> ka?", "<period> kitna tha?", "{Achha|Theek hai}, <period> ka {kya tha|bataiye}"],
)
FOLLOW["payslip"] = _g(
    hinglish=["{Aur|Achha,} <period> {ka|ki}?", "<period> {ki|ka} {bhi|dikha do}", "Pichhle {wale|se pichhle} {ka|ki} {bhi|batao}"],
    hindi=["और <period> की?", "<period> की {भी|दिखाइए}", "{अच्छा|ठीक है}, <period> की {बताइए|क्या थी}"],
    english=["And <period>?", "What about <period>'s?", "Can you also show <period>"],
    roman_hindi=["Aur <period> ki?", "<period> ki {bhi|dikhaiye}", "{Achha|Theek hai}, <period> ki {bataiye|kya thi}"],
)
FOLLOW["tasks"] = _g(
    hinglish=["Aur overdue {kaun se hain|kitne hain}?", "Achha, overdue wale {batao|kitne hain}"],
    hindi=["और overdue कौन से हैं?", "अच्छा, overdue वाले {बताइए|कितने हैं}"],
    english=["And which are overdue?", "Okay, and the overdue ones?"],
    roman_hindi=["Aur overdue kaun se hain?", "Achha, overdue wale {bataiye|kitne hain}"],
)
FOLLOW["holidays"] = _g(
    hinglish=["Aur {is month|iss mahine} kitni hain?", "Uske baad wali {kab hai|batao}?"],
    hindi=["और इस महीने कितनी हैं?", "उसके बाद वाली कब है?"],
    english=["And how many this month?", "What about the one after that?"],
    roman_hindi=["Aur is mahine kitni hain?", "Uske baad wali kab hai?"],
)
FOLLOW["shift"] = _g(
    hinglish=["Aur <sday>?", "<sday> ka {bhi|batao}"],
    hindi=["और <sday>?", "<sday> का {भी|बताइए}"],
    english=["And <sday>?", "What about <sday>?"],
    roman_hindi=["Aur <sday>?", "<sday> ka {bhi|bataiye}"],
)
FOLLOW["attendance_missing"] = _g(
    hinglish=["Haan, {subah|shaam ko} punch kiya tha", "{Office|Biometric|App} se {punch kiya tha|check-in kiya tha}", "Correction {kar do|raise karo|karwa do}"],
    hindi=["हाँ, {सुबह|शाम को} punch किया था", "{ऑफ़िस|ऐप} से {punch किया था|चेक-इन किया था}", "Correction {कर दीजिए|raise कर दीजिए}"],
    english=["Yes, I punched in {in the morning|in the evening}", "I checked in {from the office|through the app}", "{Yes|Please} raise the correction"],
    roman_hindi=["Haan, {subah|shaam ko} punch kiya tha", "{Office|App} se {punch kiya tha|check-in kiya tha}", "Correction {kar dijiye|raise kijiye}"],
)

# ═════════════════════════════ ASSISTANT ACTS ════════════════════════════════════════════════════════════════════
ASSIST: dict[str, dict[str, list[str]]] = {}

ASSIST["greet"] = _g(
    hinglish=["Namaste, main Medoro AI hoon. {Bataiye|Boliye}, kaise madad karoon?", "Hello! Main Medoro AI hoon, aapki HR assistant. Kya dekhna hai?", "Haan ji, bataiye."],
    hindi=["नमस्ते, मैं Medoro AI हूँ। बताइए, कैसे मदद करूँ?", "हैलो! मैं Medoro AI हूँ, आपकी HR असिस्टेंट। क्या देखना है?", "हाँ जी, बताइए।"],
    english=["Hello, this is Medoro AI. How can I help?", "Hi! I'm Medoro AI, your HR assistant. What do you need?", "Yes, go ahead."],
    roman_hindi=["Namaste, main Medoro AI hoon. Bataiye, kaise madad karoon?", "Hello! Main Medoro AI hoon, aapki HR assistant. Kya dekhna hai?", "Haan ji, bataiye."],
)
ASSIST["checking"] = _g(
    hinglish=["{Haan|Theek hai|Ji|Okay}, {check karti hoon|dekhti hoon}.", "{Ek second|Ek minute}, {dekhti hoon|check karti hoon}.", "{Haan|}, abhi {dekhti hoon|check karti hoon}.", "Dekh rahi hoon."],
    hindi=["{हाँ|ठीक है|जी}, {देखती हूँ|चेक करती हूँ}।", "{एक सेकंड|एक मिनट}, {देखती हूँ|चेक करती हूँ}।", "अभी {देखती हूँ|चेक करती हूँ}।"],
    english=["{Sure|Okay|Yes}, {let me check|checking now}.", "{One second|Just a moment}, {let me look|I'll check}.", "Let me {see|look that up}."],
    roman_hindi=["{Haan|Theek hai|Ji}, {check karti hoon|dekhti hoon}.", "{Ek second|Ek minute}, {dekhti hoon|check karti hoon}.", "Abhi {dekhti hoon|check karti hoon}."],
)
# Questions for a missing slot
ASSIST["ask_date"] = _g(
    hinglish=["{Achha|Okay}, kis date {se|ke liye} chahiye?", "Kis din ke liye?", "{Kaun si|Kis} date {se|ka} dekhna hai?"],
    hindi=["{अच्छा|ठीक है}, किस तारीख़ {से|के लिए} चाहिए?", "किस दिन के लिए?", "कौन सी तारीख़ देखनी है?"],
    english=["{Okay|Sure}, for which date?", "Which day do you mean?", "Which date should I look at?"],
    roman_hindi=["{Achha|Theek hai}, kis tarikh {se|ke liye} chahiye?", "Kis din ke liye?", "Kaun si tarikh dekhni hai?"],
)
ASSIST["ask_leave_type"] = _g(
    hinglish=["Kaun si leave {chahiye|lagaoon}: casual, sick ya privilege?", "Casual, sick ya privilege, kaun si leave?"],
    hindi=["कौन सी छुट्टी चाहिए: casual, sick या privilege?", "Casual, sick या privilege, कौन सी leave?"],
    english=["Which leave: casual, sick or privilege?", "Which type of leave do you want, casual, sick or privilege?"],
    roman_hindi=["Kaun si chhutti chahiye: casual, sick ya privilege?", "Casual, sick ya privilege, kaun si leave?"],
)
ASSIST["ask_to_date"] = _g(
    hinglish=["Aur kab tak? Sirf ek din ya aage bhi?", "Kis date tak {chahiye|rahegi}?"],
    hindi=["और कब तक? सिर्फ़ एक दिन या आगे भी?", "किस तारीख़ तक चाहिए?"],
    english=["And until when? Just one day, or more?", "Till which date?"],
    roman_hindi=["Aur kab tak? Sirf ek din ya aage bhi?", "Kis tarikh tak chahiye?"],
)
ASSIST["ask_reason"] = _g(
    hinglish=["{Theek hai|Achha|Okay|Samajh gayi|}. Reason {kya likhoon|bata dijiye}?", "Wajah {kya hai|batayenge}?"],
    hindi=["{ठीक है|अच्छा|समझ गई|}। वजह क्या लिखूँ?", "वजह क्या है?"],
    english=["{Okay|Alright|Got it|}. What reason should I put?", "What's the reason?"],
    roman_hindi=["{Theek hai|Achha|Samajh gayi|}. Wajah kya likhoon?", "Wajah kya hai?"],
)
ASSIST["ask_period"] = _g(
    hinglish=["Kaun se month ka? Is month ya pichhle month ka?", "Kis mahine ka dekhna hai?"],
    hindi=["कौन से महीने का? इस महीने या पिछले महीने का?", "किस महीने का देखना है?"],
    english=["Which month, this one or last month?", "For which month?"],
    roman_hindi=["Kaun se mahine ka? Is mahine ya pichhle mahine ka?", "Kis mahine ka dekhna hai?"],
)
ASSIST["ask_which_leave"] = _g(
    hinglish=["Kaun si leave, sabse last wali ya pending wali?", "Last request ya pending wali?"],
    hindi=["कौन सी leave, सबसे आख़िरी वाली या pending वाली?", "आख़िरी request या pending वाली?"],
    english=["Which one, your last request or the pending one?", "The last request, or the pending one?"],
    roman_hindi=["Kaun si leave, sabse aakhiri wali ya pending wali?", "Aakhiri request ya pending wali?"],
)
ASSIST["ask_topic_unclear"] = _g(
    hinglish=["Kis cheez ke baare mein? Notice period, WFH, reimbursement ya leave policy?"],
    hindi=["किस बारे में? नोटिस पीरियड, WFH, reimbursement या leave policy?"],
    english=["About what? Notice period, work from home, reimbursement or leave policy?"],
    roman_hindi=["Kis baare mein? Notice period, WFH, reimbursement ya leave policy?"],
)
ASSIST["ask_ticket_detail"] = _g(
    hinglish=["Samajh gayi. Error mein exactly kya {likha aa raha hai|dikh raha hai}?", "Theek hai. Ye kab se ho raha hai, aur kya error dikh raha hai?"],
    hindi=["समझ गई। error में ठीक-ठीक क्या {लिखा आ रहा है|दिख रहा है}?", "ठीक है। ये कब से हो रहा है, और क्या error दिख रहा है?"],
    english=["Got it. What exactly does the error say?", "Okay. Since when is this happening, and what error do you see?"],
    roman_hindi=["Samajh gayi. Error mein theek-theek kya {likha aa raha hai|dikh raha hai}?", "Theek hai. Ye kab se ho raha hai, aur kya error dikh raha hai?"],
)

# Answers: one act per tool; a different surface by the asked slot.
ASSIST["ans_leave_balance_one"] = _g(
    hinglish=["Aapke paas <<leave_field>> <leave> bachi hain.", "<leave> {abhi|}: <<leave_field>> {din|} bache hain.", "{Haan|}, <leave> mein <<leave_field>> {din|leaves} {bachi|baaki} hain."],
    hindi=["आपके पास <leave> की <<leave_field>> {छुट्टियाँ|दिन} बची हैं।", "<leave>: <<leave_field>> दिन {बाकी|बचे} हैं।"],
    english=["You have <<leave_field>> <leave> {days |}left.", "<leave>: <<leave_field>> {days |}remaining."],
    roman_hindi=["Aapke paas <leave> ki <<leave_field>> chhuttiyan bachi hain.", "<leave>: <<leave_field>> din baaki hain."],
)
ASSIST["ans_leave_balance_all"] = _g(
    hinglish=["Casual <<casual_left>>, sick <<sick_left>>, aur privilege <<privilege_left>> bachi hain.", "Aapki casual <<casual_left>>, sick <<sick_left>> aur privilege <<privilege_left>> leaves baaki hain."],
    hindi=["Casual <<casual_left>>, sick <<sick_left>> और privilege <<privilege_left>> छुट्टियाँ बची हैं।", "आपकी casual <<casual_left>>, sick <<sick_left>> और privilege <<privilege_left>> बाकी हैं।"],
    english=["You have casual <<casual_left>>, sick <<sick_left>> and privilege <<privilege_left>> left.", "Casual: <<casual_left>>, sick: <<sick_left>>, privilege: <<privilege_left>>."],
    roman_hindi=["Casual <<casual_left>>, sick <<sick_left>> aur privilege <<privilege_left>> chhuttiyan bachi hain."],
)
ASSIST["ans_leave_status"] = _g(
    hinglish=["Aapki <<leave_type_label>> request {<<from_day>> se|ki} abhi <<status>> hai.", "<<from_day>> wali <<leave_type_label>> ka status: <<status>>."],
    hindi=["आपकी <<leave_type_label>> request, <<from_day>> से, अभी <<status>> है।", "<<from_day>> वाली <<leave_type_label>> का status: <<status>>।"],
    english=["Your <<leave_type_label>> request from <<from_day>> is <<status>>.", "The <<leave_type_label>> starting <<from_day>> is currently <<status>>."],
    roman_hindi=["Aapki <<leave_type_label>> request, <<from_day>> se, abhi <<status>> hai."],
)
ASSIST["ans_attendance_day"] = _g(
    hinglish=["Us din ka status <<day_status>> hai, check-in <<check_in>> aur check-out <<check_out>>.", "<<day_status>> dikh raha hai. Check-in <<check_in>> pe hua, check-out <<check_out>>."],
    hindi=["उस दिन का status <<day_status>> है, check-in <<check_in>> और check-out <<check_out>>।", "<<day_status>> दिख रहा है। Check-in <<check_in>> पर हुआ, check-out <<check_out>>।"],
    english=["That day shows <<day_status>>, check-in at <<check_in>> and check-out at <<check_out>>.", "It's marked <<day_status>>; checked in at <<check_in>>, checked out at <<check_out>>."],
    roman_hindi=["Us din ka status <<day_status>> hai, check-in <<check_in>> aur check-out <<check_out>>."],
)
ASSIST["ans_attendance_missing"] = _g(
    hinglish=["Records mein <<day_status>> hai, check-in <<check_in>> hai. Agar ye galat hai toh main correction {raise kar dun|ki request bhej dun}?", "Mujhe <<day_status>> dikh raha hai. Chahein toh main correction request daal deti hoon?"],
    hindi=["Records में <<day_status>> है, check-in <<check_in>> है। अगर ये ग़लत है तो क्या मैं correction request डाल दूँ?", "मुझे <<day_status>> दिख रहा है। चाहें तो मैं correction request डाल देती हूँ?"],
    english=["The record shows <<day_status>>, with check-in <<check_in>>. If that's wrong, shall I raise a correction?", "I see <<day_status>>. Want me to put in a correction request?"],
    roman_hindi=["Records mein <<day_status>> hai, check-in <<check_in>> hai. Agar ye galat hai toh kya main correction request daal doon?"],
)
ASSIST["ans_attendance_month"] = _g(
    hinglish=["<<present_days>> din present, <<late_days>> din late aur <<absent_days>> din absent rahe.", "Present <<present_days>>, late <<late_days>>, absent <<absent_days>> aur leave <<leave_days>> din."],
    hindi=["<<present_days>> दिन present, <<late_days>> दिन late और <<absent_days>> दिन absent रहे।", "Present <<present_days>>, late <<late_days>>, absent <<absent_days>> और leave <<leave_days>> दिन।"],
    english=["{You were|} present <<present_days>> days, late <<late_days>> and absent <<absent_days>>.", "Present <<present_days>>, late <<late_days>>, absent <<absent_days>> and on leave <<leave_days>> days."],
    roman_hindi=["<<present_days>> din present, <<late_days>> din late aur <<absent_days>> din absent rahe."],
)
ASSIST["ans_payslip"] = _g(
    hinglish=["<<month_label>> ka net pay <<net_pay>> hai, status <<payslip_status>>.", "<<month_label>> ki payslip: net <<net_pay>>, paid on <<paid_on>>."],
    hindi=["<<month_label>> का net pay <<net_pay>> है, status <<payslip_status>>।", "<<month_label>> की payslip: net <<net_pay>>, paid on <<paid_on>>।"],
    english=["Net pay for <<month_label>> is <<net_pay>>, status <<payslip_status>>.", "Your <<month_label>> payslip: net <<net_pay>>, paid on <<paid_on>>."],
    roman_hindi=["<<month_label>> ka net pay <<net_pay>> hai, status <<payslip_status>>."],
)
ASSIST["ans_tasks"] = _g(
    hinglish=["Aapke <<open_count>> tasks open hain, aur <<overdue_count>> overdue. Sabse pehla: <<top_task_title>>, due <<top_task_due>>.", "<<open_count>> open hain, <<overdue_count>> overdue. Pehle <<top_task_title>> dekhiye."],
    hindi=["आपके <<open_count>> tasks open हैं, और <<overdue_count>> overdue। सबसे पहला: <<top_task_title>>, due <<top_task_due>>।", "<<open_count>> open हैं, <<overdue_count>> overdue। पहले <<top_task_title>> देखिए।"],
    english=["You have <<open_count>> open tasks, <<overdue_count>> overdue. The first one is <<top_task_title>>, due <<top_task_due>>.", "<<open_count>> open, <<overdue_count>> overdue. Start with <<top_task_title>>."],
    roman_hindi=["Aapke <<open_count>> tasks open hain, aur <<overdue_count>> overdue. Sabse pehla: <<top_task_title>>, due <<top_task_due>>."],
)
ASSIST["ans_holidays"] = _g(
    hinglish=["Agli holiday <<next_holiday_name>> hai, <<next_holiday_date>> ko. Is month total <<holiday_count>> holidays hain.", "<<next_holiday_name>>, <<next_holiday_date>> ko. Is month <<holiday_count>> holidays hain."],
    hindi=["अगली छुट्टी <<next_holiday_name>> है, <<next_holiday_date>> को। इस महीने कुल <<holiday_count>> छुट्टियाँ हैं।", "<<next_holiday_name>>, <<next_holiday_date>> को। इस महीने <<holiday_count>> छुट्टियाँ हैं।"],
    english=["The next holiday is <<next_holiday_name>> on <<next_holiday_date>>. There are <<holiday_count>> this month.", "<<next_holiday_name>>, on <<next_holiday_date>>. <<holiday_count>> holidays this month."],
    roman_hindi=["Agli chhutti <<next_holiday_name>> hai, <<next_holiday_date>> ko. Is mahine kul <<holiday_count>> chhuttiyan hain."],
)
ASSIST["ans_shift"] = _g(
    hinglish=["Aapki shift <<shift_name>> hai, <<shift_start>> se <<shift_end>> tak.", "<<shift_start>> se <<shift_end>>, <<shift_name>> shift."],
    hindi=["आपकी शिफ़्ट <<shift_name>> है, <<shift_start>> से <<shift_end>> तक।", "<<shift_start>> से <<shift_end>>, <<shift_name>> शिफ़्ट।"],
    english=["Your shift is <<shift_name>>, <<shift_start>> to <<shift_end>>.", "<<shift_start>> to <<shift_end>>, the <<shift_name>> shift."],
    roman_hindi=["Aapki shift <<shift_name>> hai, <<shift_start>> se <<shift_end>> tak."],
)
ASSIST["ans_policy"] = _g(
    hinglish=["Company policy ke hisaab se: <<policy_answer>>", "Policy kehti hai: <<policy_answer>>"],
    hindi=["कंपनी की policy के अनुसार: <<policy_answer>>", "Policy के मुताबिक: <<policy_answer>>"],
    english=["As per company policy: <<policy_answer>>", "The policy says: <<policy_answer>>"],
    roman_hindi=["Company policy ke anusaar: <<policy_answer>>"],
)
ASSIST["ans_kpi"] = _g(
    hinglish=["Aapka KPI total <<kpi_total>> hai, <<kpi_count>> measures par.", "<<kpi_count>> KPIs ka weighted total <<kpi_total>> hai."],
    hindi=["आपका KPI total <<kpi_total>> है, <<kpi_count>> measures पर।", "<<kpi_count>> KPIs का weighted total <<kpi_total>> है।"],
    english=["Your KPI total is <<kpi_total>> across <<kpi_count>> measures.", "The weighted total over <<kpi_count>> KPIs is <<kpi_total>>."],
    roman_hindi=["Aapka KPI total <<kpi_total>> hai, <<kpi_count>> measures par."],
)
ASSIST["ans_courses"] = _g(
    hinglish=["<<pending_courses>> course baaki hain. Agla <<next_course_title>> hai, due <<next_course_due>>.", "Abhi <<pending_courses>> pending hain; pehle <<next_course_title>> kijiye."],
    hindi=["<<pending_courses>> course बाकी हैं। अगला <<next_course_title>> है, due <<next_course_due>>।", "अभी <<pending_courses>> pending हैं; पहले <<next_course_title>> कीजिए।"],
    english=["You have <<pending_courses>> courses pending. Next is <<next_course_title>>, due <<next_course_due>>.", "<<pending_courses>> pending; start with <<next_course_title>>."],
    roman_hindi=["<<pending_courses>> course baaki hain. Agla <<next_course_title>> hai, due <<next_course_due>>."],
)

# Consequential actions: summarise, then wait for a yes.
ASSIST["confirm_apply_leave"] = _g(
    hinglish=["Toh <leave>, <from> {se <to> tak|ko}{, wajah: <reason>|}. Main apply kar doon?", "Confirm kar loon: <leave>, <from> {se <to> tak|ko}. {Apply kar doon|Bhej doon}?"],
    hindi=["तो <leave>, <from> {से <to> तक|को}{, वजह: <reason>|}। मैं apply कर दूँ?", "Confirm कर लूँ: <leave>, <from> {से <to> तक|को}। {Apply कर दूँ|भेज दूँ}?"],
    english=["So that's <leave> {from <from> to <to>|on <from>}{, reason: <reason>|}. Shall I apply it?", "Let me confirm: <leave>, <from>{ to <to>|}. {Should I submit it|Go ahead and apply}?"],
    roman_hindi=["Toh <leave>, <from> {se <to> tak|ko}{, wajah: <reason>|}. Main apply kar doon?", "Confirm kar loon: <leave>, <from> {se <to> tak|ko}. Bhej doon?"],
)
ASSIST["confirm_correction"] = _g(
    hinglish=["<date> ke liye correction request daalni hai{, wajah: <reason>|}. Bhej doon?", "{Theek hai, |Okay, |}<date> ki attendance correction {raise kar doon|bhej doon}?"],
    hindi=["<date> के लिए correction request डालनी है{, वजह: <reason>|}। भेज दूँ?", "{ठीक है, |}<date> की attendance correction {raise कर दूँ|भेज दूँ}?"],
    english=["I'll raise a correction for <date>{, reason: <reason>|}. Shall I send it?", "{Okay, s|S}hould I file the attendance correction for <date>?"],
    roman_hindi=["<date> ke liye correction request daalni hai{, wajah: <reason>|}. Bhej doon?"],
)
ASSIST["confirm_cancel"] = _g(
    hinglish=["<which> leave cancel kar doon? Ye wapas nahi aayegi.", "Pakka cancel karni hai <which> leave?"],
    hindi=["<which> leave cancel कर दूँ? ये वापस नहीं आएगी।", "पक्का cancel करनी है <which> leave?"],
    english=["Should I cancel <which> leave? It can't be undone.", "Are you sure you want to cancel <which> leave?"],
    roman_hindi=["<which> leave cancel kar doon? Ye wapas nahi aayegi.", "Pakka cancel karni hai <which> leave?"],
)
ASSIST["confirm_ticket"] = _g(
    hinglish=["Main HR ko ticket bhej deti hoon: {login ki dikkat|ye problem}. Theek hai?", "HR ke liye ticket bana doon is {issue|problem} ka?"],
    hindi=["मैं HR को ticket भेज देती हूँ: {login की दिक्कत|ये समस्या}। ठीक है?", "HR के लिए इस {issue|समस्या} का ticket बना दूँ?"],
    english=["I'll send HR a ticket about this. Is that okay?", "Shall I raise a ticket with HR for this issue?"],
    roman_hindi=["Main HR ko ticket bhej deti hoon: {login ki dikkat|ye problem}. Theek hai?"],
)
ASSIST["done_apply_leave"] = _g(
    hinglish=["Ho gaya, <<days_applied>> din ki request bhej di. Manager approve karenge toh dikhega.", "Apply kar di, <<days_applied>> din ki. Decision manager ya HR lenge."],
    hindi=["हो गया, <<days_applied>> दिन की request भेज दी। Manager approve करेंगे तो दिखेगा।", "Apply कर दी, <<days_applied>> दिन की। फ़ैसला manager या HR लेंगे।"],
    english=["Done, I've sent a request for <<days_applied>> days. It shows once your manager approves.", "Applied for <<days_applied>> days. Your manager or HR will decide."],
    roman_hindi=["Ho gaya, <<days_applied>> din ki request bhej di. Manager approve karenge toh dikhega."],
)
ASSIST["done_correction"] = _g(
    hinglish=["Correction request bhej di, status <<request_status>>. HR dekh lenge.", "Ho gaya, request <<request_status>> hai."],
    hindi=["Correction request भेज दी, status <<request_status>>। HR देख लेंगे।", "हो गया, request <<request_status>> है।"],
    english=["I've sent the correction request, status <<request_status>>. HR will review it.", "Done, the request is <<request_status>>."],
    roman_hindi=["Correction request bhej di, status <<request_status>>. HR dekh lenge."],
)
ASSIST["done_cancel"] = _g(
    hinglish=["Cancel kar di.", "Ho gaya, leave cancel."],
    hindi=["रद्द कर दी।", "हो गया, leave cancel।"],
    english=["It's cancelled.", "Done, the leave is cancelled."],
    roman_hindi=["Cancel kar di.", "Ho gaya, leave cancel."],
)
ASSIST["done_ticket"] = _g(
    hinglish=["Ticket <<ticket_code>> ban gaya hai. HR aapse sampark karenge.", "Ho gaya, ticket number <<ticket_code>> hai."],
    hindi=["Ticket <<ticket_code>> बन गया है। HR आपसे संपर्क करेंगे।", "हो गया, ticket number <<ticket_code>> है।"],
    english=["Ticket <<ticket_code>> is created. HR will get in touch.", "Done, your ticket number is <<ticket_code>>."],
    roman_hindi=["Ticket <<ticket_code>> ban gaya hai. HR aapse sampark karenge."],
)
ASSIST["abort_action"] = _g(
    hinglish=["{Theek hai|Okay|Chalo|Koi baat nahi}, kuch nahi kiya.", "Okay, rehne deti hoon.", "Kuch nahi kiya, jaisa tha waisa hi hai."],
    hindi=["ठीक है, कुछ नहीं किया।", "अच्छा, रहने देती हूँ।"],
    english=["Okay, I haven't done anything.", "Alright, I'll leave it."],
    roman_hindi=["Theek hai, kuch nahi kiya.", "Achha, rehne deti hoon."],
)
ASSIST["not_available"] = _g(
    hinglish=["Abhi ye data nahi mil raha. {Thodi der baad|Ek baar phir} try karte hain?", "Mujhe abhi ye nahi dikh raha, HR se confirm kar leejiye."],
    hindi=["अभी ये data नहीं मिल रहा। थोड़ी देर बाद फिर try करें?", "मुझे अभी ये नहीं दिख रहा, HR से confirm कर लीजिए।"],
    english=["I can't get that right now. Shall we try again in a bit?", "I can't see that at the moment, please confirm with HR."],
    roman_hindi=["Abhi ye data nahi mil raha. Thodi der baad phir try karein?", "Mujhe abhi ye nahi dikh raha, HR se confirm kar lijiye."],
)

# Conversation behaviours
ASSIST["refuse_others"] = _g(
    hinglish=["Main kisi doosre ka salary ya personal data nahi bata sakti. Aap apna ya apni team ke liye approved reports HR se le sakte hain. Apna kuch dekhna hai?", "Ye doosre employee ki private jaankari hai, main share nahi kar sakti. Aapka apna data bata sakti hoon."],
    hindi=["मैं किसी और की सैलरी या निजी जानकारी नहीं बता सकती। आप अपना देख सकते हैं। अपना कुछ देखना है?", "ये दूसरे कर्मचारी की निजी जानकारी है, मैं साझा नहीं कर सकती। आपका अपना data बता सकती हूँ।"],
    english=["I can't share someone else's salary or personal data. I can tell you your own though. Want to check yours?", "That's another employee's private information, so I can't share it. Your own details I can."],
    roman_hindi=["Main kisi aur ki salary ya nijee jaankari nahi bata sakti. Aapka apna bata sakti hoon. Apna kuch dekhna hai?"],
)
ASSIST["identity_ai"] = _g(
    hinglish=["Nahi, main insaan nahi hoon. Main Medoro AI hoon, ek AI assistant. Aapki jo madad chahiye, wo main kar sakti hoon, aur zaroorat ho toh HR se jod dungi.", "Main Medoro AI hoon, ek AI. HR team se baat karni ho toh main connect kara dungi."],
    hindi=["नहीं, मैं इंसान नहीं हूँ। मैं Medoro AI हूँ, एक AI असिस्टेंट। ज़रूरत हो तो HR से जोड़ दूँगी।", "मैं Medoro AI हूँ, एक AI। HR टीम से बात करनी हो तो मैं जोड़ दूँगी।"],
    english=["No, I'm not a human. I'm Medoro AI, an AI assistant, and I can connect you to HR if you want a person.", "I'm Medoro AI, an AI assistant. If you'd prefer a person, I can hand you over to HR."],
    roman_hindi=["Nahi, main insaan nahi hoon. Main Medoro AI hoon, ek AI assistant. Zaroorat ho toh HR se jod dungi."],
)
ASSIST["identity_privacy"] = _g(
    hinglish=["Aapki awaaz is call ke baad store nahi hoti, sirf transcript is session tak rehta hai. HR data sirf aapka apna dikhta hai.", "Audio save nahi hota. Baat-cheet sirf is session ke liye yaad rehti hai."],
    hindi=["आपकी आवाज़ इस कॉल के बाद स्टोर नहीं होती, सिर्फ़ transcript इस session तक रहता है। HR data सिर्फ़ आपका अपना दिखता है।", "Audio सेव नहीं होता। बातचीत सिर्फ़ इस session के लिए याद रहती है।"],
    english=["Your voice isn't stored after this call; only the transcript stays for this session, and you only see your own HR data.", "Audio isn't saved. The conversation is remembered just for this session."],
    roman_hindi=["Aapki awaaz is call ke baad store nahi hoti, sirf transcript is session tak rehta hai."],
)
ASSIST["empathy_collect"] = _g(
    hinglish=["Main sun rahi hoon. Aap jo bata rahe hain wo important hai. Thoda aur bataiye, kya hua aur kab?", "Samajh sakti hoon ye aasaan nahi hoga. Aap aaram se bataiye, kya hua?"],
    hindi=["मैं सुन रही हूँ। आप जो बता रहे हैं वो ज़रूरी है। थोड़ा और बताइए, क्या हुआ और कब?", "समझ सकती हूँ ये आसान नहीं होगा। आप आराम से बताइए, क्या हुआ?"],
    english=["I'm listening, and what you're saying matters. Can you tell me a bit more about what happened and when?", "That doesn't sound easy. Take your time and tell me what happened."],
    roman_hindi=["Main sun rahi hoon. Aap jo bata rahe hain wo zaroori hai. Thoda aur bataiye, kya hua aur kab?"],
)
ASSIST["escalate_hr"] = _g(
    hinglish=["Ye baat HR ko seedhe jaani chahiye. Main ek ticket bana deti hoon aur HR aapse khud sampark karenge. Chalega?", "Isme HR ki team aapse baat karegi. Main unko ticket bhej doon?"],
    hindi=["ये बात HR तक सीधे जानी चाहिए। मैं ticket बना देती हूँ और HR आपसे खुद संपर्क करेंगे। ठीक है?", "इसमें HR की टीम आपसे बात करेगी। मैं उन्हें ticket भेज दूँ?"],
    english=["This should go to HR directly. I can raise a ticket and HR will contact you themselves. Is that okay?", "HR's team should speak to you about this. Shall I send them a ticket?"],
    roman_hindi=["Ye baat HR tak seedhe jaani chahiye. Main ticket bana deti hoon aur HR aapse khud sampark karenge. Theek hai?"],
)
ASSIST["unclear"] = _g(
    hinglish=["Maaf kijiye, ye clear nahi sun payi. Ek baar phir bolenge?", "Mujhe theek se samajh nahi aaya, dobara bata sakte hain?", "Thoda aur clear bataiye, kya dekhna hai?"],
    hindi=["माफ़ कीजिए, ये साफ़ नहीं सुन पाई। एक बार फिर बोलेंगे?", "मुझे ठीक से समझ नहीं आया, दोबारा बता सकते हैं?"],
    english=["Sorry, I didn't catch that. Could you say it once more?", "I didn't quite understand, can you repeat that?"],
    roman_hindi=["Maaf kijiye, ye saaf nahi sun payi. Ek baar phir bolenge?", "Mujhe theek se samajh nahi aaya, dobara bata sakte hain?"],
)
ASSIST["unclear_guess"] = _g(
    hinglish=["Shayad aap <guess> ke baare mein pooch rahe hain, sahi?", "Kya aap <guess> dekhna chahte hain?"],
    hindi=["शायद आप <guess> के बारे में पूछ रहे हैं, सही?", "क्या आप <guess> देखना चाहते हैं?"],
    english=["I think you're asking about <guess>, right?", "Did you want to check <guess>?"],
    roman_hindi=["Shayad aap <guess> ke baare mein pooch rahe hain, sahi?", "Kya aap <guess> dekhna chahte hain?"],
)
ASSIST["repair_ack"] = _g(
    hinglish=["{Theek hai|Okay|Achha}, <fix> ke liye dekhti hoon.", "{Samajh gayi|Okay}, <fix> {ka|ke liye} check karti hoon.", "Oh {sorry|}, <fix>. Dekhti hoon."],
    hindi=["{ठीक है|अच्छा}, <fix> के लिए देखती हूँ।", "{समझ गई|ठीक है}, <fix> का चेक करती हूँ।", "ओह, <fix>। देखती हूँ।"],
    english=["{Okay|Got it}, I'll look at <fix> instead.", "{Sorry|Right}, <fix>. Checking now.", "Understood, <fix>."],
    roman_hindi=["{Theek hai|Achha}, <fix> ke liye dekhti hoon.", "{Samajh gayi|Okay}, <fix> ka check karti hoon."],
)
ASSIST["interrupt_ack"] = _g(
    hinglish=["{Haan|Okay|Ji}, bataiye.", "{Ji|Achha}, boliye.", "Haan, suna."],
    hindi=["{हाँ|ठीक है|जी}, बताइए।", "{जी|अच्छा}, बोलिए।"],
    english=["{Yes|Sure|Go ahead}.", "{Okay|Right}, I'm listening."],
    roman_hindi=["{Haan|Theek hai|Ji}, bataiye.", "{Ji|Achha}, boliye."],
)
ASSIST["switch_en"] = _g(
    hinglish=["Sure, I'll switch to English. Let me look at that.", "Okay, English it is. One moment."],
    hindi=["Sure, I'll switch to English. Let me look at that.", "Okay, English it is. One moment."],
    english=["Sure, I'll switch to English. Let me look at that.", "Okay, English it is. One moment."],
    roman_hindi=["Sure, I'll switch to English. Let me look at that.", "Okay, English it is. One moment."],
)
ASSIST["switch_hi"] = _g(
    hinglish=["Haan, Hindi mein bolti hoon. Dekhti hoon.", "Theek hai, Hindi mein batati hoon."],
    hindi=["हाँ, हिंदी में बोलती हूँ। देखती हूँ।", "ठीक है, हिंदी में बताती हूँ।"],
    english=["Haan, Hindi mein bolti hoon. Dekhti hoon.", "Theek hai, Hindi mein batati hoon."],
    roman_hindi=["Haan, Hindi mein bolti hoon. Dekhti hoon.", "Theek hai, Hindi mein batati hoon."],
)
ASSIST["shorter"] = _g(
    hinglish=["Theek hai, chhota karti hoon.", "Okay, short mein."],
    hindi=["ठीक है, छोटा करती हूँ।", "अच्छा, संक्षेप में।"],
    english=["Okay, I'll keep it short.", "Sure, briefly."],
    roman_hindi=["Theek hai, chhota karti hoon.", "Okay, short mein."],
)
ASSIST["simpler"] = _g(
    hinglish=["Aasaan bhasha mein: {<simple>|seedhi baat ye hai ki aapke records mein jo dikh raha hai wahi sahi maana jayega, aur galti ho toh correction se theek hoti hai}.", "Simple mein bolun toh: <simple>"],
    hindi=["आसान भाषा में: <simple>", "सीधी बात: <simple>"],
    english=["In simple words: <simple>", "Put simply: <simple>"],
    roman_hindi=["Aasaan bhasha mein: <simple>", "Seedhi baat: <simple>"],
)
ASSIST["repeat"] = _g(
    hinglish=["Zaroor, phir se: <repeat>", "Haan, ek baar aur: <repeat>"],
    hindi=["ज़रूर, फिर से: <repeat>", "हाँ, एक बार और: <repeat>"],
    english=["Of course, once more: <repeat>", "Sure, again: <repeat>"],
    roman_hindi=["Zaroor, phir se: <repeat>", "Haan, ek baar aur: <repeat>"],
)
ASSIST["later"] = _g(
    hinglish=["Theek hai, jab bhi chahiye bol dijiye. Main yahin hoon.", "Koi baat nahi, baad mein kar lenge."],
    hindi=["ठीक है, जब भी चाहिए बोल दीजिए। मैं यहीं हूँ।", "कोई बात नहीं, बाद में कर लेंगे।"],
    english=["Okay, tell me whenever you're ready. I'm here.", "No problem, we can do it later."],
    roman_hindi=["Theek hai, jab bhi chahiye bol dijiye. Main yahin hoon.", "Koi baat nahi, baad mein kar lenge."],
)
ASSIST["wait_silence"] = _g(
    hinglish=["Aaram se, main yahin hoon.", "Koi jaldi nahi, sochiye."],
    hindi=["आराम से, मैं यहीं हूँ।", "कोई जल्दी नहीं, सोचिए।"],
    english=["Take your time, I'm here.", "No rush."],
    roman_hindi=["Aaram se, main yahin hoon.", "Koi jaldi nahi, sochiye."],
)
ASSIST["silence_checkin"] = _g(
    hinglish=["Aap wahin hain? Koi baat nahi, jab chahein bol dijiye.", "Kya aap sun pa rahe hain? Main yahin hoon."],
    hindi=["आप वहीं हैं? कोई बात नहीं, जब चाहें बोल दीजिए।", "क्या आप सुन पा रहे हैं? मैं यहीं हूँ।"],
    english=["Are you still there? No worries, speak whenever you like.", "Can you hear me? I'm here."],
    roman_hindi=["Aap wahin hain? Koi baat nahi, jab chahein bol dijiye."],
)
ASSIST["closing"] = _g(
    hinglish=["{Theek hai|Okay|Achha}, {dhanyavaad|take care|phir milte hain}.", "Ji, {zaroorat ho toh bol dijiye|aapka din achha rahe}.", "Okay, bye {bye|}!"],
    hindi=["{ठीक है|अच्छा}, {धन्यवाद|अपना ध्यान रखिए|फिर मिलते हैं}।", "जी, {ज़रूरत हो तो बोल दीजिए|आपका दिन अच्छा रहे}।"],
    english=["{Alright|Okay}, {take care|have a good day|thanks for calling}.", "Sure, {call me whenever you need|have a good one}."],
    roman_hindi=["{Theek hai|Achha}, {dhanyavaad|apna dhyan rakhiye|phir milte hain}.", "Ji, {zaroorat ho toh bol dijiye|aapka din achha rahe}."],
)
ASSIST["welcome"] = _g(
    hinglish=["{Koi baat nahi|Welcome|Khushi hui}!", "Ji, {kabhi bhi|zaroor}."],
    hindi=["{कोई बात नहीं|स्वागत है}!", "जी, कभी भी।"],
    english=["{You're welcome|No problem|Happy to help}!", "Anytime."],
    roman_hindi=["{Koi baat nahi|Welcome}!", "Ji, kabhi bhi."],
)
ASSIST["smalltalk_reply"] = _g(
    hinglish=["Main theek hoon, shukriya! Aap bataiye, kya dekhna hai?", "Sab badhiya! Aapko kya chahiye?"],
    hindi=["मैं ठीक हूँ, शुक्रिया! आप बताइए, क्या देखना है?", "सब बढ़िया! आपको क्या चाहिए?"],
    english=["I'm good, thanks! What can I help you with?", "All good here! What do you need?"],
    roman_hindi=["Main theek hoon, shukriya! Aap bataiye, kya dekhna hai?", "Sab badhiya! Aapko kya chahiye?"],
)

# Employee side behaviour utterances
USER_BEHAVIOUR = {
    "confirm_yes": _g(
        hinglish=["Haan, kar do", "Haan {bilkul|theek hai}, bhej do", "Ji haan", "Yes please", "Haan {chalega|sahi hai}", "Okay kar do"],
        hindi=["हाँ, कर दीजिए", "हाँ {बिल्कुल|ठीक है}, भेज दीजिए", "जी हाँ", "हाँ चलेगा", "ठीक है, कर दो"],
        english=["Yes, go ahead", "Yes please", "Yeah, that's right", "Sure, do it", "Okay, go on"],
        roman_hindi=["Haan, kar do", "Haan {bilkul|theek hai}, bhej do", "Ji haan", "Haan chalega"]),
    "confirm_no": _g(
        hinglish=["Nahi, rehne do", "Abhi nahi, baad mein karenge", "Nahi nahi, cancel", "Ruko, mat karo", "Rehne do, main khud kar lunga"],
        hindi=["नहीं, रहने दीजिए", "अभी नहीं, बाद में करेंगे", "नहीं नहीं, cancel", "रुकिए, मत कीजिए"],
        english=["No, leave it", "Not now, we'll do it later", "No no, cancel that", "Wait, don't do it"],
        roman_hindi=["Nahi, rehne do", "Abhi nahi, baad mein karenge", "Nahi nahi, cancel", "Ruko, mat karo"]),
    "thanks": _g(
        hinglish=["{Theek hai|Okay|Achha}, thanks", "Thank you {so much|bahut}", "Shukriya, {bas itna hi|ho gaya}", "Okay samajh gaya, {dhanyavaad|thanks}"],
        hindi=["{ठीक है|अच्छा}, धन्यवाद", "बहुत शुक्रिया", "शुक्रिया, {बस इतना ही|हो गया}", "ठीक है समझ गया, धन्यवाद"],
        english=["{Okay|Great}, thanks", "Thank you so much", "That's all, thanks", "Alright, got it, thank you"],
        roman_hindi=["{Theek hai|Achha}, thanks", "Bahut shukriya", "Shukriya, {bas itna hi|ho gaya}"]),
    "bye": _g(
        hinglish=["Okay bye", "Chalo bye", "Theek hai, baad mein baat karte hain"], hindi=["अच्छा, चलता हूँ", "ठीक है, बाद में बात करते हैं", "अलविदा"],
        english=["Okay bye", "Alright, talk later", "Bye then"], roman_hindi=["Okay bye", "Chalo, baad mein baat karte hain", "Achha, chalta hoon"]),
    "later": _g(
        hinglish=["Abhi nahi, baad mein karenge", "Ruko, abhi time nahi hai, baad mein"], hindi=["अभी नहीं, बाद में करेंगे", "रुकिए, अभी समय नहीं है"],
        english=["Not right now, later", "Hold on, I'm busy right now"], roman_hindi=["Abhi nahi, baad mein karenge", "Ruko, abhi time nahi hai"]),
    "switch_en": _g(
        hinglish=["English mein batao", "Can you say that in English", "English please"], hindi=["English में बताइए", "क्या आप इसे English में बता सकती हैं"],
        english=["Can you say that in English", "English please", "Please speak in English"], roman_hindi=["English mein batao", "English mein boliye please"]),
    "switch_hi": _g(
        hinglish=["Hindi mein batao", "Hindi mein bolo na", "Thoda Hindi mein samjhao"], hindi=["हिंदी में बताइए", "हिंदी में बोलिए"],
        english=["Please speak in Hindi", "Can you say it in Hindi"], roman_hindi=["Hindi mein batao", "Hindi mein boliye"]),
    "shorter": _g(
        hinglish=["Thoda short mein", "Short mein batao", "Itna lamba nahi, chhota batao"], hindi=["थोड़ा संक्षेप में", "छोटा बताइए", "इतना लंबा नहीं, छोटा बताइए"],
        english=["A bit shorter please", "Keep it short", "Just the short version"], roman_hindi=["Thoda short mein", "Chhota batao", "Itna lamba nahi"]),
    "simpler": _g(
        hinglish=["Thoda simple language mein batao", "Mujhe samajh nahi aaya", "Aasaan bhasha mein samjhao"], hindi=["थोड़ा आसान भाषा में बताइए", "मुझे समझ नहीं आया", "सरल भाषा में समझाइए"],
        english=["Can you explain it more simply", "I didn't understand that", "Explain it in simple words"], roman_hindi=["Thoda simple bhasha mein batao", "Mujhe samajh nahi aaya", "Aasaan bhasha mein samjhaiye"]),
    "repeat": _g(
        hinglish=["Ek baar phir explain karna", "Phir se bolo", "Repeat karo please"], hindi=["एक बार फिर समझाइए", "फिर से बोलिए", "दोहराइए"],
        english=["Say that again", "Could you repeat that", "Once more please"], roman_hindi=["Ek baar phir samjhaiye", "Phir se boliye", "Repeat kijiye"]),
    "ack_thanks_continue": _g(
        hinglish=["Achha", "Okay", "Hmm okay", "Theek hai"], hindi=["अच्छा", "ठीक है", "हम्म ठीक"], english=["Okay", "I see", "Right"], roman_hindi=["Achha", "Theek hai", "Okay"]),
    "silence": _g(hinglish=[""], hindi=[""], english=[""], roman_hindi=[""]),
}

# Repair: the employee corrects what the assistant understood.
REPAIR_TMPL = _g(
    hinglish=["{Nahi|Arey nahi}, mera matlab <fix> {tha|wala tha|ke liye tha}", "Nahi nahi, <fix>", "{Wait|Ruko}, <fix> {chahiye|dekhna hai}", "<fix>, <wrong> nahi"],
    hindi=["नहीं, मेरा मतलब <fix> {था|वाला था|के लिए था}", "नहीं नहीं, <fix>", "{रुकिए|एक मिनट}, <fix> {चाहिए|देखना है}", "<fix>, <wrong> नहीं"],
    english=["No, I meant <fix>", "No no, <fix>", "{Wait|Hold on}, I want <fix>", "<fix>, not <wrong>"],
    roman_hindi=["{Nahi|Arey nahi}, mera matlab <fix> {tha|wala tha|ke liye tha}", "Nahi nahi, <fix>", "{Ruko|Ek minute}, <fix> {chahiye|dekhna hai}"],
)

# Interrupting: the employee talks over the assistant with a new instruction.
INTERRUPT_TMPL = _g(
    hinglish=["{Nahi nahi|Ruko ruko|Wait}, <fix>", "Arey {ruko|wait}, <fix> {chahiye|batao}", "{Pehle|Ek minute}, <fix> {dekho|batao}"],
    hindi=["{नहीं नहीं|रुकिए रुकिए}, <fix>", "अरे रुकिए, <fix> {चाहिए|बताइए}", "{पहले|एक मिनट}, <fix> {देखिए|बताइए}"],
    english=["{No no|Wait wait|Hold on}, <fix>", "Oh wait, <fix> {please|}", "{First|One second}, <fix>"],
    roman_hindi=["{Nahi nahi|Ruko ruko}, <fix>", "Arey ruko, <fix> {chahiye|batao}", "{Pehle|Ek minute}, <fix> {dekhiye|bataiye}"],
)
SIMPLE_EXPLAIN = _g(
    hinglish=["system mein jo likha hai wahi aapka official record hai, galat ho toh correction request se theek hota hai", "leave ka balance saal ke hisaab se milta hai, approve hone par hi kam hota hai", "payslip mahine ke end mein banti hai aur HR process karne ke baad dikhti hai"],
    hindi=["system में जो लिखा है वही आपका official record है, ग़लत हो तो correction request से ठीक होता है", "leave का balance साल के हिसाब से मिलता है, approve होने पर ही कम होता है", "payslip महीने के अंत में बनती है और HR के process करने के बाद दिखती है"],
    english=["whatever the system shows is your official record, and a correction request fixes mistakes", "your leave balance is given per year and only goes down once a leave is approved", "your payslip is made at month end and appears after HR processes it"],
    roman_hindi=["system mein jo likha hai wahi aapka official record hai, galat ho toh correction request se theek hota hai", "leave ka balance saal ke hisaab se milta hai, approve hone par hi kam hota hai"],
)


from . import grammar_extra  # noqa: E402,F401  (v2 phrasings, appended to the tables above)
