"""Additional phrasings (v2). Appended to the base grammar at import: more ways real people ask the same things, not noise.
Same rules as grammar.py: {a|b} alternation, <slot>, <<field>> for tool results."""
from . import grammar as G


def add(table: dict, key: str, **per_profile: list[str]) -> None:
    for prof, items in per_profile.items():
        table[key][prof].extend(items) if key in table and prof in table[key] else None


# ── employee requests
add(G.USER, "leave_balance",
    hinglish=["Bhai ek cheez batao, <leave> kitni baaki hai mere naam pe", "Is saal ki <leave> mein se kitni use ho gayi aur kitni bachi", "Check karke bata do, <leave> ka stock kitna hai", "Meri leaves ka status kya hai, <leave> especially", "Mujhe plan karna hai, pehle batao <leave> kitni available hai", "Abhi ke liye mere account mein <leave> kitni hai"],
    hindi=["मुझे बताइए, मेरे नाम पर <leave> कितनी बाकी है", "इस साल की <leave> में से कितनी इस्तेमाल हुई और कितनी बची", "ज़रा देखकर बताइए, <leave> का बैलेंस क्या है", "मुझे छुट्टी की योजना बनानी है, पहले बताइए <leave> कितनी उपलब्ध है"],
    english=["Could you tell me how much <leave> is still available to me", "Out of this year's <leave>, how many have I used and how many are left", "I'm planning something, so what's my <leave> balance at the moment", "Quick check on my <leave> please, how many left", "Tell me my <leave> position as of now"],
    roman_hindi=["Zara dekh kar bataiye, mere naam par <leave> kitni baaki hai", "Is saal ki <leave> mein se kitni lag chuki aur kitni bachi hai", "Mujhe plan karna hai, pehle bataiye <leave> kitni available hai", "Abhi mere account mein <leave> kitni hai, dekhiye"])
add(G.USER, "attendance_missing",
    hinglish=["<date> ko office gaya tha but system mein attendance nahi lagi", "Check-in to hua tha <date> ko, phir bhi record mein kuch nahi dikh raha", "<date> ka attendance blank aa raha hai, kuch gadbad hai kya", "Punch machine ne <date> ko accept kiya tha, par yahan absent hai", "<date> ke din ka din-record adhoora hai, dekho na"],
    hindi=["<date> को दफ़्तर गया था पर सिस्टम में हाज़िरी नहीं लगी", "चेक-इन तो हुआ था <date> को, फिर भी रिकॉर्ड में कुछ नहीं दिख रहा", "<date> की हाज़िरी खाली आ रही है, कुछ गड़बड़ है क्या", "<date> के दिन का रिकॉर्ड अधूरा है, देखिए ना"],
    english=["I was in the office on <date> but my attendance wasn't recorded", "My check-in on <date> went through, yet nothing shows in the record", "The record for <date> is blank, is something wrong", "The machine accepted my punch on <date>, but here I'm marked absent", "<date> looks incomplete in my attendance, could you look into it"],
    roman_hindi=["<date> ko office gaya tha lekin system mein haazri nahi lagi", "Check-in to hua tha <date> ko, phir bhi record mein kuch nahi dikh raha", "<date> ki haazri khaali aa rahi hai, kuch gadbad hai kya", "<date> ke din ka record adhoora hai, dekhiye"])
add(G.USER, "attendance_query",
    hinglish=["<period> main kitne din office aaya, hisaab de do", "<period> ka mera present-absent ka count chahiye", "Dekho na, <period> mein kitne din late mark hua mera", "<period> ki attendance ek baar scan karke batao"],
    hindi=["<period> मैं कितने दिन दफ़्तर आया, हिसाब दीजिए", "<period> का मेरा present-absent का गिनती चाहिए", "देखिए ना, <period> में कितने दिन late मार्क हुआ मेरा"],
    english=["Give me the count of days I came to office <period>", "I'd like my present and absent days for <period>", "How many late marks do I have <period>", "Run through my attendance for <period> and tell me where I stand"],
    roman_hindi=["<period> main kitne din office aaya, hisaab dijiye", "<period> ka mera present-absent ka count chahiye", "Dekhiye, <period> mein kitne din late mark hua mera"])
add(G.USER, "payslip",
    hinglish=["<period> ki salary ka breakup bhej do, net kitna aaya", "Net pay <period> ka kitna tha, payslip dekh ke bata do", "Salary credit hui ya nahi <period> ki, check karo", "Mere account mein <period> ka paisa kab tak aayega"],
    hindi=["<period> की सैलरी का ब्योरा दीजिए, नेट कितना आया", "<period> का नेट पे कितना था, पे-स्लिप देखकर बताइए", "<period> की सैलरी क्रेडिट हुई या नहीं, देखिए"],
    english=["What was the net amount in my <period> salary", "Has my <period> salary been credited yet, could you check", "Give me the numbers from my <period> payslip", "When will the <period> pay reach my account"],
    roman_hindi=["<period> ki salary ka breakup bataiye, net kitna aaya", "Net pay <period> ka kitna tha, payslip dekh kar bataiye", "<period> ki salary credit hui ya nahi, dekhiye"])
for prof, items in dict(
    hinglish=["Mere upar abhi kaun kaun se kaam chal rahe hain", "Aaj ki to-do list kya hai meri", "Kitne kaam abhi mere naam pe open padhe hain", "Meri task list ek baar padh ke sunao"],
    hindi=["मेरे ऊपर अभी कौन-कौन से काम चल रहे हैं", "आज की to-do list क्या है मेरी", "कितने काम अभी मेरे नाम पर खुले पड़े हैं", "मेरी task list एक बार पढ़कर सुनाइए"],
    english=["What all is on my plate at the moment", "What's on my to-do list today", "How many items are open against my name", "Read out my task list please"],
    roman_hindi=["Mere upar abhi kaun kaun se kaam chal rahe hain", "Aaj ki to-do list kya hai meri", "Kitne kaam abhi mere naam par open hain", "Meri task list padh kar sunaiye"]).items():
    G.USER_TASKS["open"][prof].extend(items)
for prof, items in dict(
    hinglish=["Kaun se kaam time se peeche chal rahe hain mere", "Deadline nikal chuka ho aisa koi task hai kya"],
    hindi=["कौन से काम समय से पीछे चल रहे हैं मेरे", "डेडलाइन निकल चुकी हो ऐसा कोई task है क्या"],
    english=["Which of my tasks have slipped past their deadline", "Is there anything of mine that's running late on a deadline"],
    roman_hindi=["Kaun se kaam time se peeche chal rahe hain mere", "Deadline nikal chuki ho aisa koi task hai kya"]).items():
    G.USER_TASKS["overdue"][prof].extend(items)
add(G.USER, "shift",
    hinglish=["<sday> mujhe office kitne baje pahunchna hai, shift ke hisaab se", "<sday> ki duty ka time bata do, kab se kab tak"],
    hindi=["<sday> मुझे दफ़्तर कितने बजे पहुँचना है, शिफ़्ट के हिसाब से", "<sday> की ड्यूटी का समय बताइए, कब से कब तक"],
    english=["By what time should I reach office <sday> as per my shift", "Tell me my duty hours for <sday>, start to end"],
    roman_hindi=["<sday> mujhe office kitne baje pahunchna hai, shift ke hisaab se", "<sday> ki duty ka time bataiye, kab se kab tak"])
add(G.USER, "policy",
    hinglish=["Ek doubt hai, <topic> mein exactly kya likha hai", "Policy padhne ka time nahi hai, <topic> ka matlab simple mein batao", "<topic> ke bare mein HR ka kya stand hai"],
    hindi=["एक शंका है, <topic> में ठीक-ठीक क्या लिखा है", "पॉलिसी पढ़ने का समय नहीं है, <topic> का मतलब सीधे बताइए", "<topic> के बारे में HR का क्या रुख है"],
    english=["I have a doubt: what exactly does it say about <topic>", "No time to read the document, just summarise the <topic>", "What is HR's position on <topic>"],
    roman_hindi=["Ek shanka hai, <topic> mein theek-theek kya likha hai", "Policy padhne ka time nahi hai, <topic> ka matlab seedhe bataiye", "<topic> ke baare mein HR ka kya rukh hai"])
add(G.USER, "leave_apply",
    hinglish=["<from> ko ghar pe kaam hai, <leave> daal do please", "Mujhe <from> se chhutti leni hai, <leave> hi rakhna", "<leave> ka application bhejna hai <from> ke liye"],
    hindi=["<from> को घर पर काम है, <leave> डाल दीजिए", "मुझे <from> से छुट्टी लेनी है, <leave> ही रखिए", "<leave> का आवेदन भेजना है <from> के लिए"],
    english=["I'll be away on <from>, please put in <leave>", "Kindly raise a <leave> request starting <from>", "I won't be in on <from>, mark it as <leave>"],
    roman_hindi=["<from> ko ghar par kaam hai, <leave> daal dijiye", "Mujhe <from> se chhutti leni hai, <leave> hi rakhiye", "<leave> ka application bhejna hai <from> ke liye"])
for k, add_items in {"next": dict(hinglish=["Office ki agli chhutti ka din kaunsa hai", "Kab milegi agli holiday, ginti kar ke batao"], hindi=["दफ़्तर की अगली छुट्टी का दिन कौन सा है", "अगली छुट्टी कब मिलेगी, गिनकर बताइए"], english=["Which day is the next off at office", "How far is the next holiday"], roman_hindi=["Office ki agli chhutti ka din kaun sa hai", "Agli holiday kab milegi, ginkar bataiye"]),
                     "this_month": dict(hinglish=["Is mahine kaun kaun si holidays padh rahi hain", "Mahine mein kitni chhuttiyan baaki hain"], hindi=["इस महीने कौन-कौन सी छुट्टियाँ पड़ रही हैं", "महीने में कितनी छुट्टियाँ बाकी हैं"], english=["Which holidays fall in this month", "How many holidays are left this month"], roman_hindi=["Is mahine kaun kaun si chhuttiyan pad rahi hain", "Mahine mein kitni chhuttiyan baaki hain"])}.items():
    for prof, items in add_items.items():
        G.USER_HOLIDAYS[k][prof].extend(items)

# ── openers and fillers
for prof, items in dict(
    hinglish=["Ek second,", "Dekho,", "Suniye na,", "Haan toh,", "Bas ek cheez puchni thi,", "Madam ji,", "Abhi free ho?", "Thoda kaam tha,"],
    hindi=["एक सेकंड,", "देखिए,", "सुनिए ना,", "हाँ तो,", "बस एक बात पूछनी थी,", "मैडम जी,", "थोड़ा काम था,"],
    english=["One moment,", "Hey there,", "Hi, I had a question,", "Sorry to trouble you,", "Right,", "Hello, quick one,", "Good afternoon,"],
    roman_hindi=["Ek second,", "Dekhiye,", "Suniye na,", "Haan toh,", "Bas ek cheez puchni thi,", "Madam ji,", "Thoda kaam tha,"]).items():
    G.OPENERS[prof].extend(items)

# ── assistant: more ways to say the same short things
for act, extra in {
    "checking": dict(hinglish=["Ruko, dekhti hoon.", "Abhi system mein dekhti hoon.", "Theek hai, ek baar check kar leti hoon.", "Haan, records dekh rahi hoon."],
                     hindi=["रुकिए, देखती हूँ।", "अभी सिस्टम में देखती हूँ।", "ठीक है, एक बार चेक कर लेती हूँ।"],
                     english=["Give me a second, checking.", "Let me pull that up.", "Okay, looking at your records now.", "One moment while I check."],
                     roman_hindi=["Ruko, dekhti hoon.", "Abhi system mein dekhti hoon.", "Theek hai, ek baar check kar leti hoon."]),
    "ans_leave_balance_one": dict(hinglish=["<leave> mein se <<leave_field>> bachi hain abhi.", "Abhi tak ke hisaab se <leave> ki <<leave_field>> baaki hain."],
                                  hindi=["<leave> में से <<leave_field>> बची हैं अभी।", "अब तक के हिसाब से <leave> की <<leave_field>> बाकी हैं।"],
                                  english=["As of now you have <<leave_field>> <leave> left.", "That leaves you with <<leave_field>> of <leave>."],
                                  roman_hindi=["<leave> mein se <<leave_field>> bachi hain abhi.", "Ab tak ke hisaab se <leave> ki <<leave_field>> baaki hain."]),
    "ans_attendance_month": dict(hinglish=["Is hisaab se <<present_days>> din present, <<late_days>> late, <<absent_days>> absent, aur <<leave_days>> din leave par.", "Sab mila kar <<present_days>> din present, <<late_days>> din late aur <<absent_days>> din absent hain."],
                                 hindi=["इस हिसाब से <<present_days>> दिन present, <<late_days>> late, <<absent_days>> absent और <<leave_days>> दिन छुट्टी पर।"],
                                 english=["In total: <<present_days>> present, <<late_days>> late, <<absent_days>> absent and <<leave_days>> on leave.", "That's <<present_days>> days present with <<late_days>> late marks."],
                                 roman_hindi=["Is hisaab se <<present_days>> din present, <<late_days>> late, <<absent_days>> absent aur <<leave_days>> din chhutti par."]),
    "ans_payslip": dict(hinglish=["<<month_label>> mein net <<net_pay>> bana, <<payslip_status>> hai.", "<<month_label>> ka net <<net_pay>>, paid on <<paid_on>>."],
                        hindi=["<<month_label>> में नेट <<net_pay>> बना, <<payslip_status>> है।"],
                        english=["Your <<month_label>> net came to <<net_pay>>, and it's <<payslip_status>>.", "<<month_label>>: <<net_pay>> net, paid on <<paid_on>>."],
                        roman_hindi=["<<month_label>> mein net <<net_pay>> bana, <<payslip_status>> hai."]),
    "ans_tasks": dict(hinglish=["Filhaal <<open_count>> open hain, jinme <<overdue_count>> late hain. Pehle <<top_task_title>>, jiski date <<top_task_due>> hai."],
                      hindi=["फ़िलहाल <<open_count>> open हैं, जिनमें <<overdue_count>> late हैं। पहले <<top_task_title>>, जिसकी तारीख़ <<top_task_due>> है।"],
                      english=["Right now there are <<open_count>> open, <<overdue_count>> of them late. First is <<top_task_title>>, due <<top_task_due>>."],
                      roman_hindi=["Filhaal <<open_count>> open hain, jinmein <<overdue_count>> late hain. Pehle <<top_task_title>>, jiski date <<top_task_due>> hai."]),
    "welcome": dict(hinglish=["Koi baat nahi, bol dena jab chahiye.", "Ji, zaroor."], hindi=["कोई बात नहीं, जब चाहिए बोल दीजिएगा।"], english=["Glad I could help.", "Of course, any time."], roman_hindi=["Koi baat nahi, bol dena jab chahiye."]),
    "closing": dict(hinglish=["Chaliye, phir baat karte hain.", "Theek hai, apna khayal rakhna."], hindi=["चलिए, फिर बात करते हैं।", "ठीक है, अपना ख़याल रखिएगा।"], english=["Alright, speak soon.", "Okay, take care."], roman_hindi=["Chaliye, phir baat karte hain.", "Theek hai, apna khayal rakhiye."]),
}.items():
    for prof, items in extra.items():
        G.ASSIST[act][prof].extend(items)
