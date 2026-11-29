"""Which language profile is this utterance in? hindi (Devanagari) | hinglish | roman_hindi | english."""
from __future__ import annotations

import re

DEV = re.compile(r"[ऀ-ॿ]")
TOKEN = re.compile(r"[A-Za-z]+")
HINDI_ROMAN = set("""hai hain ho hoon tha thi kya kab kaise kitna kitni kitne kaun kyun mera meri mere aap aapka aapki aapke mujhe main nahi nahin nhi haan ji kal aaj parso abhi baad
phir fir aur lekin par ke ka ki ko se mein tak ne wo woh ye yeh jo kar karo kijiye dijiye do batao bataiye dekho dekhiye dekh chahiye theek achha samajh matlab kaam din mahine mahina
chhutti haazri hisaab bachi bache baaki baki sirf bas zara thoda bahut kuch koi pichhle pichhli agle agli bhi hi toh to ek wala wali ruko arey yaar hum humara apna apni sab mat
raha rahi rahe gaya gayi hua hui karna karni karte lena dena lagao laga bhej bhool ya si sa isme uska""".split())
EN_COMMON = set("""the is are my your you i me can please for to of in on and what how when which do does have has it this that a an with will be not no yes at as by from or if so we
check show tell need want leave balance status today tomorrow yesterday month last next week day days salary payslip attendance task tasks policy shift holiday okay ok thanks thank""".split())
AMBIG = {"is", "the", "to", "me", "do", "par", "hi", "an", "so", "ho", "ke", "ka", "ki", "se", "in", "on", "no", "a", "mat", "bas", "pe", "mein", "na", "toh", "ya"}


def detect(text: str, previous: str = "hinglish") -> str:
    if len(DEV.findall(text)) >= 2:
        return "hindi"
    ws = [w.lower() for w in TOKEN.findall(text)]
    if not ws:
        return previous
    hi = sum(1 for w in ws if w in HINDI_ROMAN and w not in AMBIG)
    en = sum(1 for w in ws if w not in HINDI_ROMAN and w not in AMBIG)
    if hi == 0:
        return "english" if len(ws) >= 2 or previous == "english" else previous
    share = hi / (hi + en)
    if share >= 0.65:
        return "roman_hindi" if previous in ("roman_hindi", "hindi") else "hinglish"
    if share <= 0.12 and hi <= 1 and len(ws) >= 4:
        return "english"
    return "hinglish"
