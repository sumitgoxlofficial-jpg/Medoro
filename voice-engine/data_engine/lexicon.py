"""Slot vocabulary and surface forms for the four language profiles.

Profiles:
  hinglish      Roman script, Hindi and English mixed the way Indian office staff speak.
  hindi         Devanagari Hindi; English technical words appear either in Latin letters or in Devanagari.
  english       Indian English (Indian word order, "only", "na", "no?" and a few Hindi words).
  roman_hindi   Roman script, mostly Hindi vocabulary, as typed on a phone.

Every slot has a canonical (language independent) value that goes into the tool-call arguments, and a surface form
that goes into the sentence. Dates are symbolic ("tomorrow", "next_mon", "d:2:12"): the runtime resolves them
against the real calendar, so the dataset never carries invented dates.
"""
from __future__ import annotations

import random

PROFILES = ("hinglish", "hindi", "english", "roman_hindi")

WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
_WD = {
    "english": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    "hinglish": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    "roman_hindi": ["somvar", "mangalvar", "budhvar", "guruvar", "shukravar", "shanivar", "ravivar"],
    "hindi": ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"],
}
_WD_ALT = {"roman_hindi": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]}
MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
_MON = {
    "english": MONTHS_EN, "hinglish": MONTHS_EN, "roman_hindi": MONTHS_EN,
    "hindi": ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
}
_MON_SHORT = {"english": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]}

_REL = {
    "today": {"english": ["today"], "hinglish": ["aaj", "aaj", "today"], "hindi": ["आज"], "roman_hindi": ["aaj"]},
    "tomorrow": {"english": ["tomorrow"], "hinglish": ["kal", "kal", "tomorrow"], "hindi": ["कल"], "roman_hindi": ["kal"]},
    "day_after_tomorrow": {"english": ["the day after tomorrow", "day after tomorrow"], "hinglish": ["parso", "parso", "day after tomorrow"], "hindi": ["परसों"], "roman_hindi": ["parso"]},
    "yesterday": {"english": ["yesterday"], "hinglish": ["kal", "yesterday"], "hindi": ["कल"], "roman_hindi": ["kal"]},
}

_PERIOD = {
    "this_month": {"english": ["this month"], "hinglish": ["is month", "this month", "is mahine"], "hindi": ["इस महीने", "इस महीने"], "roman_hindi": ["is mahine", "is month"]},
    "last_month": {"english": ["last month"], "hinglish": ["pichhle month", "last month", "pichhle mahine"], "hindi": ["पिछले महीने", "पिछले महीने"], "roman_hindi": ["pichhle mahine", "pichhle month"]},
}

_LEAVE = {
    "casual": {"english": ["casual leave", "casual leave", "CL"], "hinglish": ["casual leave", "casual leave", "CL", "casual"], "hindi": ["कैजुअल लीव", "casual leave", "कैजुअल छुट्टी"], "roman_hindi": ["casual leave", "casual wali chhutti", "CL"]},
    "sick": {"english": ["sick leave", "sick leave", "medical leave"], "hinglish": ["sick leave", "sick leave", "sick", "medical leave"], "hindi": ["सिक लीव", "बीमारी की छुट्टी", "sick leave"], "roman_hindi": ["sick leave", "bimari wali chhutti", "medical leave"]},
    "privilege": {"english": ["privilege leave", "PL", "earned leave"], "hinglish": ["privilege leave", "PL", "earned leave"], "hindi": ["प्रिविलेज लीव", "privilege leave"], "roman_hindi": ["privilege leave", "PL"]},
    "comp": {"english": ["comp off", "compensatory off"], "hinglish": ["comp off", "comp-off"], "hindi": ["कॉम्प ऑफ", "comp off"], "roman_hindi": ["comp off"]},
    "unpaid": {"english": ["unpaid leave", "leave without pay"], "hinglish": ["unpaid leave", "LOP"], "hindi": ["बिना वेतन की छुट्टी", "unpaid leave"], "roman_hindi": ["unpaid leave", "bina salary wali chhutti"]},
}

LEAVE_NOUN = {
    "english": ["leave", "leave", "time off", "day off"],
    "hinglish": ["leave", "leave", "chhutti", "off"],
    "hindi": ["छुट्टी", "छुट्टी", "leave", "लीव"],
    "roman_hindi": ["chhutti", "chhutti", "leave"],
}

REASONS = {
    "fever": {"english": ["fever", "not feeling well", "a medical appointment"], "hinglish": ["fever hai", "tabiyat theek nahi hai", "doctor ke paas jaana hai"], "hindi": ["बुखार है", "तबीयत ठीक नहीं है", "डॉक्टर के पास जाना है"], "roman_hindi": ["bukhar hai", "tabiyat theek nahi hai", "doctor ke paas jaana hai"]},
    "family": {"english": ["a family function", "a family emergency", "my sister's wedding"], "hinglish": ["ghar mein function hai", "family emergency hai", "behen ki shaadi hai"], "hindi": ["घर में कार्यक्रम है", "परिवार में एक ज़रूरी काम है", "बहन की शादी है"], "roman_hindi": ["ghar mein function hai", "family mein zaroori kaam hai", "behen ki shaadi hai"]},
    "personal": {"english": ["personal work", "some bank work", "a government office visit"], "hinglish": ["personal kaam hai", "bank ka kaam hai", "ek government office jaana hai"], "hindi": ["निजी काम है", "बैंक का काम है", "सरकारी दफ़्तर जाना है"], "roman_hindi": ["zaroori kaam hai", "bank ka kaam hai", "sarkari daftar jaana hai"]},
    "travel": {"english": ["travel to my hometown", "a train I have to catch"], "hinglish": ["native jaana hai", "ghar jaana hai"], "hindi": ["गाँव जाना है", "घर जाना है"], "roman_hindi": ["gaon jaana hai", "ghar jaana hai"]},
}
REASON_KEYS = list(REASONS)

POLICY_TOPICS = {
    "notice_period": {"english": ["notice period"], "hinglish": ["notice period"], "hindi": ["नोटिस पीरियड", "notice period"], "roman_hindi": ["notice period"]},
    "work_from_home": {"english": ["work from home policy", "WFH policy"], "hinglish": ["work from home ki policy", "WFH policy"], "hindi": ["वर्क फ्रॉम होम की पॉलिसी", "WFH policy"], "roman_hindi": ["work from home ki policy", "WFH ka rule"]},
    "reimbursement": {"english": ["reimbursement policy", "claim process"], "hinglish": ["reimbursement ka process", "claim policy"], "hindi": ["रीइम्बर्समेंट की प्रक्रिया", "claim की policy"], "roman_hindi": ["reimbursement ka process", "claim kaise hota hai"]},
    "leave_policy": {"english": ["leave policy", "leave rules"], "hinglish": ["leave policy", "leave ke rules"], "hindi": ["छुट्टी की पॉलिसी", "leave policy"], "roman_hindi": ["chhutti ke niyam", "leave policy"]},
    "late_policy": {"english": ["late coming rule", "late mark policy"], "hinglish": ["late aane ka rule", "late mark policy"], "hindi": ["देर से आने का नियम", "late mark की policy"], "roman_hindi": ["late aane ka niyam", "late mark ka rule"]},
    "overtime": {"english": ["overtime policy"], "hinglish": ["overtime ki policy", "OT ka rule"], "hindi": ["ओवरटाइम की पॉलिसी"], "roman_hindi": ["overtime ka niyam"]},
    "probation": {"english": ["probation period"], "hinglish": ["probation period"], "hindi": ["प्रोबेशन पीरियड", "probation period"], "roman_hindi": ["probation period"]},
    "onboarding": {"english": ["joining formalities", "onboarding process"], "hinglish": ["joining formalities", "onboarding process"], "hindi": ["जॉइनिंग की औपचारिकताएँ", "onboarding process"], "roman_hindi": ["joining ki formalities", "onboarding process"]},
    "holidays": {"english": ["holiday policy"], "hinglish": ["holiday policy"], "hindi": ["छुट्टियों की सूची"], "roman_hindi": ["holiday ki policy"]},
}

# Words a profile uses for HRMS things.
TERMS = {
    "attendance": {"english": ["attendance"], "hinglish": ["attendance", "attendance", "haazri"], "hindi": ["अटेंडेंस", "attendance", "हाज़िरी"], "roman_hindi": ["attendance", "haazri"]},
    "payslip": {"english": ["payslip", "salary slip"], "hinglish": ["payslip", "salary slip"], "hindi": ["पे-स्लिप", "सैलरी स्लिप", "payslip"], "roman_hindi": ["payslip", "salary slip"]},
    "salary": {"english": ["salary"], "hinglish": ["salary", "tankhwah"], "hindi": ["सैलरी", "वेतन", "तनख़्वाह"], "roman_hindi": ["salary", "tankhwah"]},
    "task": {"english": ["tasks", "work items"], "hinglish": ["tasks", "kaam"], "hindi": ["टास्क", "काम"], "roman_hindi": ["tasks", "kaam"]},
    "manager": {"english": ["manager", "reporting manager"], "hinglish": ["manager", "reporting manager"], "hindi": ["मैनेजर", "manager"], "roman_hindi": ["manager", "boss"]},
}

REGIONAL_TAGS = {
    # light, functional discourse markers only (no caricature): where each tends to be heard
    "north": {"english": ["na", "only", "no?", "yaar"], "hinglish": ["yaar", "na", "bhai", "ji"], "hindi": ["न", "जी", "यार"], "roman_hindi": ["yaar", "na", "bhai", "ji"]},
    "west": {"english": ["no?", "only", "bhai"], "hinglish": ["bhai", "na", "ek minute"], "hindi": ["भाई", "ना"], "roman_hindi": ["bhai", "na", "kaay"]},
    "south": {"english": ["no?", "only", "ya"], "hinglish": ["na", "boss", "only"], "hindi": ["ना"], "roman_hindi": ["na", "boss"]},
    "east": {"english": ["na", "only"], "hinglish": ["na", "dada", "bhai"], "hindi": ["ना", "भाई"], "roman_hindi": ["na", "dada"]},
}
REGIONS = list(REGIONAL_TAGS)


def _pick(table: dict, key: str, profile: str, rng: random.Random) -> str:
    return rng.choice(table[key][profile])


def term(key: str, profile: str, rng: random.Random) -> str:
    return _pick(TERMS, key, profile, rng)


def leave_name(kind: str, profile: str, rng: random.Random) -> str:
    return _pick(_LEAVE, kind, profile, rng)


def leave_noun(profile: str, rng: random.Random) -> str:
    return rng.choice(LEAVE_NOUN[profile])


def period_name(kind: str, profile: str, rng: random.Random) -> str:
    if kind in _PERIOD:
        return _pick(_PERIOD, kind, profile, rng)
    if kind.startswith("m:"):
        return _MON[profile][int(kind[2:]) - 1]
    raise ValueError(kind)


def policy_name(kind: str, profile: str, rng: random.Random) -> str:
    return _pick(POLICY_TOPICS, kind, profile, rng)


def reason_text(kind: str, profile: str, rng: random.Random) -> str:
    return _pick(REASONS, kind, profile, rng)


def date_name(val: str, profile: str, rng: random.Random) -> str:
    """Bare surface form of a symbolic date ('tomorrow' -> 'kal'); particles (se, tak, ko) are added by the template."""
    if val in _REL:
        return _pick(_REL, val, profile, rng)
    if val in WEEKDAYS:
        i = WEEKDAYS.index(val)
        name = _WD[profile][i]
        if profile == "roman_hindi" and rng.random() < 0.4:
            name = _WD_ALT["roman_hindi"][i]
        if profile == "english" and rng.random() < 0.3:
            return "this " + name
        return name
    if val.startswith("next_"):
        i = WEEKDAYS.index(val[5:])
        name = _WD[profile][i]
        return {"english": "next " + name, "hinglish": rng.choice(["next " + name, "agle " + name]), "hindi": "अगले " + name, "roman_hindi": rng.choice(["agle " + name, "next " + name])}[profile]
    if val.startswith("d:"):
        _, d, m = val.split(":")
        d, m = int(d), int(m)
        if profile == "english":
            return rng.choice([f"{d} {MONTHS_EN[m-1]}", f"{MONTHS_EN[m-1]} {d}", f"{d} {_MON_SHORT['english'][m-1]}"])
        if profile == "hindi":
            return f"{d} {_MON['hindi'][m-1]}"
        return rng.choice([f"{d} {MONTHS_EN[m-1]}", f"{d} {_MON_SHORT['english'][m-1]}"])
    raise ValueError(val)


def random_date(rng: random.Random, allow_past: bool = False) -> str:
    r = rng.random()
    if r < 0.35:
        return rng.choice(["tomorrow", "tomorrow", "day_after_tomorrow", "today"])
    if r < 0.6:
        return rng.choice(WEEKDAYS)
    if r < 0.78:
        return "next_" + rng.choice(WEEKDAYS)
    return f"d:{rng.randint(1, 28)}:{rng.randint(1, 12)}"


def date_pair(rng: random.Random) -> tuple[str, str]:
    """(from, to) with `to` strictly after `from`, in the same symbolic family."""
    x = rng.random()
    if x < 0.30:
        return rng.choice([("today", "tomorrow"), ("today", "day_after_tomorrow"), ("tomorrow", "day_after_tomorrow")])
    if x < 0.55:
        i = rng.randint(0, 3)
        return WEEKDAYS[i], WEEKDAYS[rng.randint(i + 1, 4)]
    if x < 0.75:
        i = rng.randint(0, 3)
        return "next_" + WEEKDAYS[i], "next_" + WEEKDAYS[rng.randint(i + 1, 4)]
    m, d = rng.randint(1, 12), rng.randint(1, 25)
    return f"d:{d}:{m}", f"d:{d + rng.randint(1, 3)}:{m}"


def random_past_date(rng: random.Random) -> str:
    r = rng.random()
    if r < 0.55:
        return rng.choice(["yesterday", "yesterday", "today"])
    return f"d:{rng.randint(1, 28)}:{rng.randint(1, 12)}"


def random_period(rng: random.Random) -> str:
    r = rng.random()
    return "this_month" if r < 0.4 else "last_month" if r < 0.8 else f"m:{rng.randint(1, 12)}"


# ── Spoken-language noise (fillers, hesitations, ASR-style errors) ───────────────────────────────────────────────
FILLERS = {
    "english": ["um", "uh", "like", "you know", "I mean", "actually", "basically", "see"],
    "hinglish": ["umm", "matlab", "actually", "dekho", "wo", "mtlb", "basically", "arey", "haan"],
    "hindi": ["मतलब", "वो", "अच्छा", "देखिए", "अरे", "हाँ"],
    "roman_hindi": ["matlab", "wo", "dekho", "arey", "haan", "achha"],
}
SELF_CORRECT = {
    "english": ["sorry, I mean", "no wait,", "actually no,", "oh, I meant"],
    "hinglish": ["sorry, mera matlab", "nahi wait,", "arey nahi,", "actually nahi,"],
    "hindi": ["नहीं, मेरा मतलब", "अरे नहीं,", "रुकिए,", "माफ़ कीजिए, मेरा मतलब"],
    "roman_hindi": ["nahi, mera matlab", "arey nahi,", "ruko,", "sorry, mera matlab"],
}

ASR_CONFUSIONS = {
    # word -> plausible mis-hearings by a small multilingual ASR on Indian-accented speech
    "attendance": ["attendence", "a tendency", "attendant's", "atendens"],
    "leave": ["leaf", "leev", "lee", "live"],
    "balance": ["balans", "ballons", "balance"],
    "payslip": ["pay slip", "pace lip", "pay slap"],
    "salary": ["celery", "salry", "sallary"],
    "check": ["chek", "chuck", "cheque"],
    "casual": ["castle", "casual", "kajual"],
    "sick": ["sick", "sic", "six"],
    "kitna": ["kitna", "kitne", "kitnaa"],
    "nahi": ["nahin", "nai", "nahi"],
    "kal": ["call", "kal", "kaal"],
    "hai": ["he", "hai", "hay"],
    "mera": ["mera", "meda", "mehra"],
    "manager": ["manager", "manager's", "manejer"],
    "holiday": ["holiday", "holidays", "hollyday"],
    "tomorrow": ["to morrow", "tomorrow", "tamaro"],
    "approve": ["a prove", "approve", "improve"],
}
