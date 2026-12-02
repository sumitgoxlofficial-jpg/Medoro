"""Understanding: intent, slots and dialogue act for one utterance of Hindi / Hinglish / Roman Hindi / Indian English.

Rule based on purpose: it runs in microseconds on any CPU, needs no model, never invents a slot, and its mistakes are
inspectable. It matches *words and phrases*, not the dataset's templates, so evaluating it on held-out dialogues
(voice-engine/eval) says something real. A local LLM can sit behind it for utterances it cannot place (policy.py).

`parse(text, ctx)` returns Understanding(intent, slots, act, surfaces, confidence). `ctx` carries what the previous turn was
about, so an elliptical "aur sick leave?" resolves to the same topic.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
_WD_WORDS = {
    "mon": ["monday", "somvar", "somwar", "सोमवार"], "tue": ["tuesday", "mangalvar", "mangalwar", "मंगलवार"], "wed": ["wednesday", "budhvar", "budhwar", "बुधवार"],
    "thu": ["thursday", "guruvar", "guruwar", "brihaspativar", "गुरुवार", "बृहस्पतिवार"], "fri": ["friday", "shukravar", "shukrawar", "शुक्रवार"],
    "sat": ["saturday", "shanivar", "shaniwar", "शनिवार"], "sun": ["sunday", "ravivar", "itwar", "रविवार"],
}
_MONTHS = {
    1: ["january", "jan", "janwari", "जनवरी"], 2: ["february", "feb", "farwari", "फ़रवरी", "फरवरी"], 3: ["march", "mar", "मार्च"], 4: ["april", "apr", "अप्रैल"],
    5: ["may", "मई"], 6: ["june", "jun", "जून"], 7: ["july", "jul", "जुलाई"], 8: ["august", "aug", "अगस्त"], 9: ["september", "sep", "sept", "सितंबर", "सितम्बर"],
    10: ["october", "oct", "अक्टूबर"], 11: ["november", "nov", "नवंबर", "नवम्बर"], 12: ["december", "dec", "दिसंबर", "दिसम्बर"],
}
LEAVE_TYPES = {
    "casual": r"casual|\bcl\b|कैजुअल|कैज़ुअल",
    "sick": r"sick|medical|बीमारी|सिक\b|bimari|bimar",
    "privilege": r"privilege|\bpl\b|earned|प्रिविलेज",
    "comp": r"comp[\s-]?off|compensatory|कॉम्प|कम्प",
    "unpaid": r"unpaid|\blop\b|loss of pay|without pay|बिना वेतन|bina salary|बिना सैलरी",
}
LEAVE_WORD = r"leave|chhutti|chutti|छुट्टी|छुट्टियाँ|छुट्टियों|लीव|\boff\b|time off|day off|chhuttiyan|chhuttiyon"
ATT_WORD = r"attendance|attendence|haazri|hazri|हाज़िरी|हाजिरी|अटेंडेंस|punch|check[\s-]?in|check[\s-]?out|चेक[\s-]?इन|चेक[\s-]?आउट"

# word-boundary helper that also works around Devanagari (no \b between combining marks)
def _has(t: str, pat: str) -> bool:
    return re.search(pat, t) is not None


def norm(s: str) -> str:
    s = s.lower()
    s = s.translate(str.maketrans("०१२३४५६७८९", "0123456789"))
    s = re.sub(r"[“”\"'`’]", "", s)
    s = re.sub(r"[?!.,;:।()\[\]{}]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


@dataclass
class Understanding:
    text: str
    intent: str = "unknown"
    slots: dict = field(default_factory=dict)       # canonical values (same vocabulary as the dataset's nlu annotations)
    act: str = "request"                            # request|follow_up|repair|confirm|style|closing|greeting|meta|out_of_scope|slot_answer|silence|unclear
    surfaces: dict = field(default_factory=dict)    # what the employee actually said for each slot (echoed back in confirmations)
    confidence: float = 0.0
    confirm: str | None = None                      # yes|no|later
    style: str | None = None                        # short|simple|repeat|en|hi
    interrupted: bool = False


# ───────────────────────── slot extraction ─────────────────────────────────────────────────────────────────────────────
def leave_type(t: str) -> tuple[str | None, str]:
    for k, pat in LEAVE_TYPES.items():
        m = re.search(pat, t)
        if m:
            return k, _surface(t, m)
    return None, ""


def _surface(t: str, m: re.Match) -> str:
    # grow the match to the whole word(s) around it, so "casual leave" is echoed rather than "casual"
    a, b = m.start(), m.end()
    tail = re.match(r"\s*(leave|chhutti|छुट्टी|लीव|off)\b", t[b:])
    if tail:
        b += tail.end()
    return t[a:b].strip()


def parse_date(t: str, past: bool = False) -> tuple[str | None, str]:
    """Symbolic date. 'kal' is yesterday when `past`, otherwise tomorrow."""
    m = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?(" + "|".join(w for ws in _MONTHS.values() for w in ws if w.isascii()) + r")\b|(\d{1,2})\s*(" + "|".join(w for ws in _MONTHS.values() for w in ws if not w.isascii()) + r")", t)
    if m:
        day = int(m.group(1) or m.group(3))
        name = (m.group(2) or m.group(4))
        for n, ws in _MONTHS.items():
            if name in ws and 1 <= day <= 31:
                return f"d:{day}:{n}", m.group(0)
    m = re.search(r"\b(" + "|".join(w for ws in _MONTHS.values() for w in ws if w.isascii() and len(w) > 3) + r")\s+(\d{1,2})(?:st|nd|rd|th)?\b", t)
    if m:
        for n, ws in _MONTHS.items():
            if m.group(1) in ws:
                return f"d:{int(m.group(2))}:{n}", m.group(0)
    for k, ws in _WD_WORDS.items():
        for w in ws:
            m = re.search(r"(?:(next|agle|agla|अगले|अगला|aane wale|आने वाले)\s+)?" + (re.escape(w) if not w.isascii() else r"\b" + re.escape(w) + r"\b"), t)
            if m:
                return (("next_" + k) if m.group(1) else k), m.group(0)
    if re.search(r"day after tomorrow|\bparso\b|परसों|parson", t):
        return "day_after_tomorrow", "parso"
    if re.search(r"\byesterday\b|beete kal|बीते कल", t):
        return "yesterday", "yesterday"
    if re.search(r"\btomorrow\b", t):
        return "tomorrow", "tomorrow"
    if re.search(r"\bkal\b|कल", t):
        return ("yesterday" if past else "tomorrow"), "kal"
    if re.search(r"\btoday\b|\baaj\b|आज", t):
        return "today", "aaj"
    return None, ""


def parse_period(t: str) -> tuple[str | None, str]:
    if re.search(r"last month|pichhle (?:month|mahine|mahina)|pichle (?:month|mahine)|previous month|पिछले (?:महीने|माह)|pichhla month|pichhle|पिछले", t):
        return "last_month", "pichhle month"
    if re.search(r"this month|is (?:month|mahine|mahina)|iss (?:month|mahine)|इस (?:महीने|माह)|current month|abhi ke month|ongoing month", t):
        return "this_month", "is month"
    for n, ws in _MONTHS.items():
        for w in ws:
            if len(w) <= 3 and w.isascii() and w != "may":
                continue
            if re.search((r"\b" + re.escape(w) + r"\b") if w.isascii() else re.escape(w), t) and not re.search(r"\d\s*" + re.escape(w), t):
                return f"m:{n}", w
    return None, ""


def parse_range(t: str) -> tuple[str | None, str]:
    """A leave range: 'X se Y tak', 'from X to Y', 'X से Y तक'."""
    m = re.search(r"(?:from\s+)?(.+?)\s+(?:se|से|to|till|until)\s+(.+?)(?:\s+(?:tak|तक))?$", t)
    if not m:
        return None, ""
    a, _ = parse_date(m.group(1)); b, _ = parse_date(m.group(2))
    if a and b and a != b:
        return f"{a}|{b}", m.group(0)
    return None, ""


# ───────────────────────── keyword intent tables ───────────────────────────────────────────────────────────────────────
KW = {
    "ticket": r"login|log in|logged out|not able to access|can.?t access|access nahi|access नहीं|khul nahi|खुल नहीं|upload|error|password|issue raise|raise an issue|problem batani|समस्या|समस्या बतानी|issue batani|dikkat|दिक्कत|issue raise karni",
    "complaint": r"complaint|shikayat|शिकायत|harass|inappropriate|pressure|दबाव|concern|baat karni hai.*(?:manager|team)|(?:manager|team) ke baare mein.*(?:baat|kuch)|मैनेजर के बारे में|टीम के बारे में|kuch galat hua|कुछ ग़लत|कुछ गलत|talk to hr|hr se baat|HR से बात".lower(),
    "identity": r"\bhuman\b|insaan|इंसान|real person|asli vyakti|असली व्यक्ति|\bbot\b|बॉट|are you (?:an )?ai|\bai ho\b|\bai हैं|who are you|\bkaun ho\b|कौन हैं|\bkaun hain\b|recorded|recording|record ho|रिकॉर्ड|stored anywhere|save hota|सेव होता",
    "kpi": r"\bkpi\b|\bkpis\b|performance",
    "courses": r"\bcourse|courses|training|ट्रेनिंग|कोर्स",
    "holidays": r"holiday|holidays|होलीडे|chhutti kab|छुट्टी कब|agli chhutti|अगली छुट्टी|day off coming|off day|company holiday",
    "shift": r"\bshift|शिफ्ट|शिफ़्ट|duty|timing",
    "tasks": r"\btasks?\b|टास्क|kaam kya|काम क्या|क्या काम|कौन से काम|कौन-कौन से काम|kya kaam|kaun kaun se kaam|kaam chal rahe|काम चल रहे|काम खुले|kaam open|to[\s-]?do|todo|work on|overdue|plate|items (?:are )?open|open against|time se peeche|समय से पीछे|deadline|डेडलाइन",
    "payslip": r"paisa|पैसा|credited|credit hui|credit hogi|pay (?:reach|come)|net (?:amount|kitna)|payslip|pay slip|salary slip|सैलरी स्लिप|पे-स्लिप|पे स्लिप|salary|सैलरी|वेतन|तनख़्वाह|tankhwah|payroll|take-home|net pay",
    "policy": r"policy|पॉलिसी|niyam|नियम|\brules?\b|notice period|नोटिस|\bwfh\b|work from home|reimbursement|रीइम्बर्समेंट|claim|probation|प्रोबेशन|overtime|ओवरटाइम|onboarding|joining formalities|joining ki|जॉइनिंग|documents.*(?:joining|laane)|joining.*documents|joining ke liye|new joiner|naya joiner|नया joiner|नया जॉइनर",
}
POLICY_TOPIC = [
    ("notice_period", r"notice|नोटिस"), ("work_from_home", r"\bwfh\b|work from home|वर्क फ्रॉम होम"), ("reimbursement", r"reimburse|रीइम्बर्स|\bclaim"),
    ("late_policy", r"late (?:coming|aane|mark)|देर से आने|late mark|late aane"), ("overtime", r"overtime|ओवरटाइम|\bot\b"), ("probation", r"probation|प्रोबेशन"),
    ("onboarding", r"onboarding|joining|joiner|जॉइन|जॉइनिंग"), ("holidays", r"holiday policy|छुट्टियों की सूची"), ("leave_policy", r"leave (?:policy|rules)|छुट्टी की पॉलिसी|leave ke rules|chhutti ke niyam|leave policy"),
]
OTHERS = r"colleague|सहकर्मी|sahkarmi|\bteam ke\b|टीम के|टीम का|team ka|manager ki|मैनेजर की|reportee|rahul|राहुल|priya|प्रिया|someone|kisi (?:aur|doosre|ek)|किसी"


def _style(t: str) -> str | None:
    if re.search(r"english (?:mein|me|में)|in english|english please|speak (?:in )?english|english में|say that in english|say it in english", t):
        return "en"
    if re.search(r"hindi (?:mein|me|में)|in hindi|speak (?:in )?hindi|हिंदी में|hindi mein|hindi me", t):
        return "hi"
    if re.search(r"\bshort\b|chhota|छोटा|संक्षेप|brief|itna lamba nahi|इतना लंबा नहीं|shorter", t):
        return "short"
    if re.search(r"simple|aasaan|aasan|आसान|सरल|samajh nahi aaya|समझ नहीं आया|didnt understand|did not understand|explain it more|explain.*simply", t):
        return "simple"
    if re.search(r"(?:ek baar|once)\s+(?:phir|again|more|aur)|phir se|फिर से|repeat|dobara bolo|दोहरा|say that again|say it again|ek baar phir|एक बार फिर|bolo phir|once more", t):
        return "repeat"
    return None


YES = r"^(?:haan|han|haa|ji haan|ji han|हाँ|हां|जी हाँ|जी हां|yes|yeah|yep|yup|sure|bilkul|बिल्कुल|kar do|कर दो|कर दीजिए|bhej do|भेज दो|भेज दीजिए|chalega|चलेगा|ok(?:ay)? kar do|go ahead|ji|thik hai kar do|theek hai kar do|ठीक है कर|apply kar do|kar dijiye|bhej dijiye|haan.*(?:kar|bhej|chalega|theek)|yes.*|ok(?:ay)?,? go|okay,? go on|that.?s right|sahi hai|सही है|haan sahi)\b"
NO = r"^(?:nahi|nahin|नहीं|no\b|nope|mat karo|मत करो|rehne do|रहने दो|रहने दीजिए|rehne dijiye|cancel|ruko|रुको|रुकिए|wait|don.?t|dont|leave it|not now|abhi nahi|अभी नहीं|baad mein|बाद में|later|hold on)"
LATER = r"baad mein|बाद में|\blater\b|abhi nahi|अभी नहीं|not now|not right now|we.?ll do it later|time nahi|समय नहीं|busy"
THANKS = r"thank|thanks|shukriya|शुक्रिया|dhanyavaad|धन्यवाद|that.?s all|bas itna|बस इतना|ho gaya|हो गया"
BYE = r"\bbye\b|alvida|अलविदा|baad mein baat|बाद में बात|talk later|chalta hoon|चलता हूँ|chalo bye|chalo, baad|take care"
GREET = r"^(?:hi|hello|hey|hii|namaste|नमस्ते|namaskar|good (?:morning|evening|afternoon)|suprabhat|सुप्रभात|hello medoro|hi medoro|hey medoro|हैलो|हेलो)\b|kaise ho|how are you|aap kaisi|आप कैसी|din kaisa|how.?s your day|mausam"
# How the person says they feel. Matched only when they ask nothing about HR/work data (a feeling, not a request).
FEEL = {
    "stress": r"stress|tension|pareshan|परेशान|dabaav|दबाव|kaam ka load|bahut kaam|काम का लोड|burn.?out|ghabra|घबरा|anxious|anxiety|overwhelm",
    "sad": r"udaas|उदास|dukhi|दुखी|feeling low|low feel|achha nahi lag|अच्छा नहीं लग|depress|akela|अकेला|\bsad\b|mann nahi|मन नहीं",
    "tired": r"thak|थक|\btired\b|exhaust|neend|नींद",
    "angry": r"gussa|गुस्सा|irritat|chidh|चिढ़|frustrat|naraz|नाराज़|annoy",
    "happy": r"khush|खुश|\bhappy\b|bahut achha din|great day|mazaa|मज़ा",
}
REPAIR = r"mera matlab|मेरा मतलब|i meant|i mean|nahi nahi|नहीं नहीं|no no|no wait|actually nahi|arey nahi|अरे नहीं|not (?:that|the|\w+),|sorry,? (?:mera|i)|\bwait\b|\bruko\b|ruk jao|रुकिए|रुको|hold on|instead|ke liye tha|वाला था|wala tha|nahi,? (?:mera|wo|woh|vo)|chahiye,? nahi|वाला चाहिए"


@dataclass
class Ctx:
    """What the dialogue is currently about (from memory.py)."""
    intent: str | None = None
    slots: dict = field(default_factory=dict)
    awaiting: str | None = None         # a slot the assistant just asked for: date|leave_type|to_day|reason|which|period|confirm|ticket_detail|topic
    pending_intent: str | None = None
    assistant_speaking: bool = False


def _intent(t: str) -> tuple[str, float]:
    has_leave = _has(t, LEAVE_WORD) or leave_type(t)[0] is not None
    has_att = _has(t, ATT_WORD)
    # people & scope first
    if _has(t, OTHERS) and (_has(t, KW["payslip"]) or has_att or _has(t, r"balance|attendance|salary|leave")):
        if _has(t, r"approve|approvals|pending|requests|reportees|reportee|manager hoon|i.?m their manager|\bmanager\b.*team|team.*manager"):
            return "manager_team", 0.8
        return "others_data", 0.85
    if _has(t, r"approve (?:my )?team|team.*approve|reportees|requests are pending|manager hoon|i.?m their manager|team ki .*approve|team ke sabhi"):
        return "manager_team", 0.8
    if _has(t, r"referral|open positions|job openings|openings|खुले पदों|jobs? (?:kaun|openings)|careers"):
        return "recruit", 0.8
    if _has(t, KW["identity"]) and not has_leave:
        return "identity", 0.9
    if _has(t, KW["complaint"]) and not (has_att or _has(t, KW["payslip"])):
        return "complaint", 0.85
    if _has(t, r"cancel|रद्द|hata do|hata dijiye|हटा दी|हटा दो|नहीं चाहिए|no longer need|don.?t need|jaana nahi|जाना नहीं") and has_leave:
        return "leave_cancel", 0.9
    if _has(t, r"apply kiya tha|आवेदन किया था|applied for") and _has(t, r"status|स्टेटस|approved|kya hua|क्या हुआ"):
        return "leave_status", 0.85
    if has_att and _has(t, r"correction|correct|sudhaar|सुधार|theek karwa|ठीक करवा|fix|bhool gaya|भूल गया|forgot|couldn.?t punch|nahi ho paya"):
        return "attendance_correction", 0.9
    if has_leave and _has(t, r"status|approve|approved|manzoor|मंज़ूर|मंजूर|pending|लंबित|upcoming|aane wali|आने वाली|manager ne|मैनेजर ने|kya hua|क्या हुआ|apply kiya tha|आवेदन किया था|last time|pichhli baar|पिछली बार|did my manager"):
        if not _has(t, r"balance|kitni bachi|कितनी बची|left\b|remaining|available"):
            return "leave_status", 0.9
    if has_leave and _has(t, r"kitne din.*(?:the|tha|thi|raha|rahi|rahe)\b|कितने दिन.*(?:थी|थे|था|रहा)|how many days.*(?:was|were)") and parse_period(t)[0]:
        return "attendance_query", 0.8
    if has_leave and _has(t, r"balance|bachi|bache|baaki|baki|बची|बचे|बाकी|kitni|kitne|कितनी|कितने|left\b|remaining|available|उपलब्ध|hisaab|हिसाब|how (?:much|many)"):
        return "leave_balance", 0.9
    if has_leave and _has(t, r"application|आवेदन|daal do|daal dijiye|डाल दी|put in|raise a .*request|i.?ll be away|won.?t be in|away on|ghar pe kaam hai|chhutti leni|छुट्टी लेनी") and not _has(t, r"status|balance|bachi|kitni"):
        return "leave_apply", 0.85
    if has_leave and _has(t, r"apply|lagao|laga do|lagana|लगा|लेनी|lena|lene|chahiye|चाहिए|lagegi|लगेगी|aavedan|आवेदन|request|take|put in|need|want to|apply karna|karna hai|off chahiye"):
        return "leave_apply", 0.85
    if has_att and _has(t, r"missing|nahi dikh|नहीं दिख|show nahi|नहीं आ रहा|nahi aaya|not showing|isn.?t reflecting|absent|galat|ग़लत|गलत|incomplete|half day|record nahi|दर्ज नहीं|wrong|not coming|isn.?t updated|not updated|something is wrong|something.?s off|looks wrong|theek nahi|ठीक नहीं|shows absent|dikha raha|दिखा रहा"):
        return "attendance_missing", 0.9
    if has_att:
        return "attendance_query", 0.8
    if _has(t, r"office aaya|office aayi|दफ़्तर आया|दफ्तर आया|present[- ]absent|present and absent|came to office|days i came|हाज़िरी का हिसाब|haazri ka hisaab|attendance ka hisaab") and not has_leave:
        return "attendance_query", 0.8
    if _has(t, r"kitne din.*(?:late|absent|present)|(?:late|absent|present) (?:aaya|aayi|hua|hui|raha|rahi)|कितने दिन.*(?:late|absent|present|लेट)|how many (?:days|times).*(?:late|absent|present)|\bwas i (?:late|absent)|kitni baar late|कितनी बार"):
        return "attendance_query", 0.8
    if _has(t, r"upload|अपलोड") and _has(t, r"fail|error|nahi ho|नहीं हो|not working|isn.?t working|failing|hota|आता"):
        return "ticket", 0.8
    if _has(t, KW["payslip"]):
        return "payslip", 0.9
    if _has(t, KW["tasks"]):
        return "tasks", 0.85
    if _has(t, r"holiday|होलीडे|छुट्टियों की सूची") and _has(t, r"polic|पॉलिसी|\brules?\b|niyam|नियम"):
        return "policy", 0.85
    if _has(t, KW["holidays"]):
        return "holidays", 0.85
    if _has(t, KW["shift"]):
        return "shift", 0.85
    if _has(t, KW["kpi"]):
        return "kpi", 0.85
    if _has(t, KW["courses"]):
        return "courses", 0.8
    if _has(t, KW["policy"]):
        return "policy", 0.8
    if _has(t, KW["ticket"]):
        return "ticket", 0.75
    if has_leave:
        return "leave_apply" if _has(t, r"chahiye|चाहिए|apply|need|want") else "leave_balance", 0.55
    return "unknown", 0.0


def parse(text: str, ctx: Ctx | None = None) -> Understanding:
    ctx = ctx or Ctx()
    raw = text
    t = norm(text)
    u = Understanding(text=raw)
    if not t:
        u.act = "silence"
        return u
    u.interrupted = ctx.assistant_speaking
    st = _style(t)
    has_topic_kw = _intent(t)[0] != "unknown"

    # ── answering a question the assistant just asked
    if ctx.awaiting == "confirm":
        if _has(t, LATER):
            u.act, u.confirm, u.confidence = "confirm", "later", 0.9
            return u
        if _has(t, NO) and not _has(t, r"nahi,? (?:mera|haan)"):
            u.act, u.confirm, u.confidence = "confirm", "no", 0.9
            return u
        if _has(t, THANKS + "|" + BYE) and not _has(t, r"\b(?:yes|haan|हाँ|kar do|कर दो|bhej do|go ahead)\b"):
            u.act, u.intent, u.confidence = "closing", "thanks", 0.8      # "okay, thanks" is not a yes: nothing is done
            return u
        if _has(t, YES) or _has(t, r"theek hai|ठीक है|okay|ok\b|sahi|सही|chalega|go on|haan|हाँ|yes|ji\b"):
            u.act, u.confirm, u.confidence = "confirm", "yes", 0.85
            return u
    if ctx.awaiting == "offer_correction" and not st and not _has(t, REPAIR) and not parse_date(t, past=True)[0]:   # a corrected date is a new lookup, not an answer to the offer
        d0 = (ctx.slots or {}).get("date")
        if d0 and (_has(t, YES) or _has(t, r"punch|check(?:ed)?[\s-]?in|चेक|correction|raise|kar do|कर दो|kar dijiye|bhej|भेज|theek hai|ठीक है|okay|please|haan|हाँ|yes|sure")) and not _has(t, r"nahi|नहीं|\bno\b|don.?t|mat "):
            u.intent, u.act, u.slots, u.confidence = "attendance_correction", "follow_up", {"date": d0}, 0.8
            return u
        if _has(t, NO) or _has(t, LATER):
            u.act, u.confirm, u.confidence = "confirm", "no", 0.8
            return u
    if ctx.awaiting == "reason" and not st:
        if _has(t, LATER) or _has(t, r"rehne do|रहने दो|रहने दीजिए|leave it|cancel|mat karo|मत करो|never mind|nevermind|forget it|don.?t"):
            u.act, u.confirm, u.confidence = "confirm", "no", 0.85      # backing out while being asked for a reason
            return u
        return _slot_answer(t, ctx) or u                               # anything else is the reason, even "a medical appointment"
    if ctx.awaiting == "ticket_detail" and not st and not _has(t, THANKS + "|" + BYE):
        return _slot_answer(t, ctx) or u      # free text describing the problem: always the answer, never a new request
    if ctx.awaiting and ctx.awaiting != "confirm" and not has_topic_kw and not st and not _has(t, REPAIR):
        a = _slot_answer(t, ctx)
        if a is not None:
            return a

    # ── style requests (short / simple / repeat / language)
    if st and not (has_topic_kw and st in ("short",) and False):
        if not (has_topic_kw and st in ("simple", "repeat") and _has(t, LEAVE_WORD + "|" + ATT_WORD)):
            u.act, u.style, u.intent, u.confidence = "style", st, "style", 0.85
            return u

    # ── closing and greeting (only when nothing else is asked)
    if not has_topic_kw:
        if _has(t, THANKS) and not _has(t, r"\?"):
            u.act, u.intent, u.confidence = "closing", "thanks", 0.8
            return u
        if _has(t, BYE):
            u.act, u.intent, u.confidence = "closing", "bye", 0.8
            return u
        if _has(t, LATER):
            u.act, u.confirm, u.intent, u.confidence = "closing", "later", "later", 0.6
            return u
        for kind, pat in FEEL.items():
            if _has(t, pat):
                u.act, u.intent, u.confidence = "feeling", f"feeling_{kind}", 0.7
                return u
        if _has(t, GREET):
            u.act, u.intent, u.confidence = "greeting", "smalltalk", 0.8
            return u

    intent, conf = _intent(t)
    repair = _has(t, REPAIR)

    # ── slots
    past_ctx = (intent in ("attendance_missing", "attendance_correction")) or (intent == "unknown" and ctx.intent in ("attendance_missing", "attendance_correction"))
    d, ds = parse_date(t, past=past_ctx)
    per, ps = parse_period(t)
    lt, ls = leave_type(t)
    slots: dict = {}
    surf: dict = {}

    if intent == "unknown":
        # elliptical: "aur sick leave?", "pichhle month ka?", "and tomorrow?"  -> same topic as before
        if ctx.intent and (lt or per or d or _has(t, r"overdue|this month|is month|next|agla|अगला|aur|और|and|what about|how about|unme se|उनमें से|which one|most urgent|first one|sabse zaroori|सबसे ज़रूरी|uske baad|उसके बाद|wahi|वही|same")):
            intent, conf = ctx.intent, 0.7
            u.act = "repair" if repair else "follow_up"
        else:
            u.intent, u.confidence = "unknown", 0.0
            return u
    elif repair and ctx.intent == "leave_balance" and intent == "leave_apply" and lt and not d:
        intent, u.act = "leave_balance", "repair"
    elif repair and ctx.intent and intent == ctx.intent:
        u.act = "repair"
    elif repair and ctx.intent and (lt or per or d):
        pass

    # slot semantics per intent
    if intent == "leave_balance":
        if lt:
            slots["leave_type"], surf["leave_type"] = lt, ls
    elif intent == "leave_status":
        which = "pending" if _has(t, r"pending|लंबित") else "upcoming" if _has(t, r"upcoming|aane wali|आने वाली|aane wale") else "last"
        slots["which"] = which
    elif intent == "leave_cancel":
        w = "pending" if _has(t, r"pending|लंबित") else "upcoming" if _has(t, r"upcoming|aane wali|आने वाली|next") else "last" if _has(t, r"last|aakhiri|आख़िरी|आखिरी|latest|nayi|नई|pichhli|पिछली") else None
        if w:
            slots["which"] = w
    elif intent == "leave_apply":
        rng, rs = parse_range(t)
        if rng:
            a, b = rng.split("|")
            slots["from_day"], slots["to_day"] = a, b
            surf["from_day"], surf["to_day"] = rs.split(" se ")[0] if " se " in rs else rs, rs
        elif d:
            slots["from_day"], surf["from_day"] = d, ds
            m = re.search(r"(?:till|until|tak|तक)\s+(.+)$", t)
            if m:
                d2, ds2 = parse_date(m.group(1))
                if d2 and d2 != d:
                    slots["to_day"], surf["to_day"] = d2, ds2
        if lt:
            slots["leave_type"], surf["leave_type"] = lt, ls
        r = _reason(t)
        if r:
            slots["reason"] = r[0]; surf["reason"] = r[1]
        if _has(t, r"half day|half-day|aadha din|आधा दिन"):
            slots["half_day"] = True
    elif intent == "attendance_correction":
        if d:
            slots["date"], surf["date"] = d, ds
        r = _reason(t)
        if r:
            slots["reason"] = r[0]; surf["reason"] = r[1]
    elif intent == "attendance_missing":
        if d:
            slots["date"], surf["date"] = d, ds
        elif per == "this_month" or per == "last_month":
            pass
        # a later "punch kiya tha" / "correction kar do" is a follow-up on the same topic
        if ctx.intent in ("attendance_missing",) and _has(t, r"correction|punch|check[\s-]?in|चेक"):
            u.act = "follow_up"
            if _has(t, r"correction|sudhaar|सुधार|raise|kar do|कर दो|कर दीजिए|karwa|करवा"):
                intent, slots = "attendance_correction", {"date": (ctx.slots or {}).get("date")} if (ctx.slots or {}).get("date") else {}
    elif intent == "attendance_query":
        if per in ("this_month", "last_month"):
            slots["period"], surf["period"] = per, ps
        elif d in ("today", "yesterday"):
            slots["period"], surf["period"] = d, ds
        elif d:
            slots["period"], slots["date"], surf["period"] = "date", d, ds
    elif intent == "payslip":
        if per:
            slots["period"], surf["period"] = per, ps
        else:
            slots["period"] = "this_month"
    elif intent == "tasks":
        slots["filter"] = "overdue" if _has(t, r"overdue|late|देर|past its deadline|deadline ke baad|due date se aage") else "open"
    elif intent == "holidays":
        slots["range"] = "this_month" if _has(t, r"this month|is month|iss mahine|is mahine|इस महीने|kitni|how many|kitne|कितनी|कितने|list") else "next"
    elif intent == "shift":
        slots["day"] = "tomorrow" if d == "tomorrow" or _has(t, r"tomorrow|kal|कल") else "today"
        surf["day"] = ds or ""
    elif intent == "policy":
        for k, pat in POLICY_TOPIC:
            if _has(t, pat):
                slots["topic"] = k
                break
    elif intent == "ticket":
        slots["kind"] = "login" if _has(t, r"login|log in|password") else "upload" if _has(t, r"upload") else "profile" if _has(t, r"profile|account|access") else "issue"
    if repair and ctx.intent and intent == ctx.intent and u.act != "repair":
        u.act = "repair"

    # a bare follow-up inherits what it does not say (e.g. "aur sick leave?" keeps the topic; the policy layer merges slots)
    u.intent, u.slots, u.surfaces, u.confidence = intent, slots, surf, conf
    if u.act == "request" and ctx.intent == intent and (not has_topic_kw or _has(t, r"^(?:aur|और|and|what about|how about|achha,? aur)\b")):
        u.act = "follow_up"
    return u


REASON_PATTERNS = [
    ("fever", r"bukhar|बुखार|fever|not feeling well|tabiyat|तबीयत|doctor|डॉक्टर|medical appointment|bimar|बीमार|unwell"),
    ("family", r"family|function|shaadi|शादी|wedding|ghar mein|घर में|परिवार|emergency|behen|बहन"),
    ("personal", r"personal|nijee|निजी|bank|बैंक|government|sarkari|सरकारी|zaroori kaam|ज़रूरी काम"),
    ("travel", r"travel|native|gaon|गाँव|गांव|train|ghar jaana|घर जाना|hometown"),
]


def _reason(t: str) -> tuple[str, str] | None:
    for k, pat in REASON_PATTERNS:
        m = re.search(pat, t)
        if m:
            return k, t[m.start():].strip()[:80]
    return None


def _slot_answer(t: str, ctx: Ctx) -> Understanding | None:
    """The employee answers the question the assistant just asked (a bare date, leave type, reason...)."""
    u = Understanding(text=t, intent=ctx.pending_intent or ctx.intent or "unknown", act="slot_answer", confidence=0.8)
    a = ctx.awaiting
    if a == "date":
        t = re.sub(r"\bmay\s+(\d{1,2})\b", r"\1 may", t)          # "May 2" (the month, not the verb: we asked for a date)
        d, ds = parse_date(t, past=(u.intent in ("attendance_missing", "attendance_correction")))
        if d:
            u.slots["date" if u.intent != "leave_apply" else "from_day"], u.surfaces["date"] = d, ds
            return u
    elif a == "leave_type":
        lt, ls = leave_type(t)
        if lt:
            u.slots["leave_type"], u.surfaces["leave_type"] = lt, ls
            return u
    elif a == "to_day":
        d, ds = parse_date(t)
        if d:
            u.slots["to_day"], u.surfaces["to_day"] = d, ds
            return u
        if _has(t, r"ek (?:hi )?din|one day|just one|only one|sirf ek|bas ek|एक ही दिन|एक दिन|बस एक|सिर्फ़ एक"):
            u.slots["single_day"] = True
            return u
    elif a == "reason":
        if _has(t, YES) or _has(t, NO) or _has(t, r"^(?:koi|no|none|kuch nahi|कुछ नहीं|कोई नहीं|nothing)"):
            u.slots["reason"] = ""             # no reason offered: carry on without one
            return u
        r = _reason(t)
        u.slots["reason"] = r[0] if r else "personal"
        u.surfaces["reason"] = (r[1] if r else t)[:80]
        return u
    elif a == "period":
        per, ps = parse_period(t)
        if per:
            u.slots["period"], u.surfaces["period"] = per, ps
            return u
    elif a == "which":
        w = "pending" if _has(t, r"pending|लंबित") else "upcoming" if _has(t, r"upcoming|aane wali|आने वाली") else "last"
        u.slots["which"] = w
        return u
    elif a == "ticket_detail":
        u.slots["detail"] = t[:200]
        return u
    elif a == "topic":
        for k, pat in POLICY_TOPIC:
            if _has(t, pat):
                u.slots["topic"] = k
                return u
    return None


_WD_SPOKEN = {"english": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], "hindi": ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"]}
_MON_SPOKEN = {"english": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
               "hindi": ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]}
_REL_SPOKEN = {"today": {"english": "today", "hindi": "आज", "hinglish": "aaj", "roman_hindi": "aaj"}, "tomorrow": {"english": "tomorrow", "hindi": "कल", "hinglish": "kal", "roman_hindi": "kal"},
               "day_after_tomorrow": {"english": "the day after tomorrow", "hindi": "परसों", "hinglish": "parso", "roman_hindi": "parso"}, "yesterday": {"english": "yesterday", "hindi": "कल", "hinglish": "kal", "roman_hindi": "kal"}}


def spoken_date(sym: str, lang: str) -> str:
    """A symbolic date as the assistant would say it ("d:19:8" -> "19 August"), for confirmations of dates the employee gave earlier."""
    key = "hindi" if lang == "hindi" else "english"
    if sym in _REL_SPOKEN:
        return _REL_SPOKEN[sym].get(lang, _REL_SPOKEN[sym]["english"])
    m = re.fullmatch(r"(next_)?(mon|tue|wed|thu|fri|sat|sun)", sym or "")
    if m:
        name = _WD_SPOKEN[key][WEEKDAYS.index(m.group(2))]
        return (("अगले " if key == "hindi" else "next ") if m.group(1) else "") + name
    m = re.fullmatch(r"d:(\d{1,2}):(\d{1,2})", sym or "")
    if m:
        return f"{int(m.group(1))} {_MON_SPOKEN[key][int(m.group(2)) - 1]}"
    return sym
