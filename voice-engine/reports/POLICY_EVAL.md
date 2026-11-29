# Policy evaluation on held-out dialogues (/tmp/scr/full/v1)

Eval dialogues share the synthetic grammar with training but never an opening template path. This is generalisation to unseen *template paths*, not to real speakers.

- dialogues: 2500, employee turns replayed: 6111
- **intent accuracy**: 96.4% (3405/3532)
- **tool-call accuracy** (name+args, in order; turns with a gold or produced call): 95.7% (3250/3397)
- consequential tool calls without confirmation: **0**
- language-switch handled: 100.0% (36/36)

## By category

| category | intent acc | tool acc |
|---|---|---|
| asr_robustness | 100.0% (3/3) | 100.0% (3/3) |
| followup | 98.4% (508/516) | 96.7% (497/514) |
| hindi | 98.7% (899/911) | 95.6% (810/847) |
| hinglish | 95.5% (3215/3368) | 96.0% (3159/3290) |
| indian_english | 87.1% (284/326) | 86.0% (282/328) |
| interruption_repair | 98.6% (143/145) | 99.3% (145/146) |
| regional | 100.0% (19/19) | 100.0% (16/16) |
| roman_hindi | 99.0% (384/388) | 98.9% (366/370) |
| workplace_hr | 89.7% (104/116) | 97.8% (90/92) |

## By language profile

| profile | intent acc | tool acc |
|---|---|---|
| hinglish | 95.5% (3215/3368) | 96.0% (3159/3290) |
| hindi_devanagari | 98.3% (1251/1272) | 95.3% (1132/1188) |
| indian_english | 87.1% (284/326) | 86.0% (282/328) |
| roman_hindi | 99.0% (384/388) | 98.9% (366/370) |

## By dialogue act (tool accuracy)

| act | tool acc |
|---|---|
| request | 98.8% (1863/1885) |
| follow_up | 94.8% (764/806) |
| repair | 85.1% (103/121) |
| interruption | 100.0% (29/29) |
| slot_answer | 92.1% (139/151) |
| confirm | 86.1% (316/367) |

## First 40 mismatches

- `Haan chalega` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'next_sat'})]
  - engine calls: []
- `haan, unme se sabse zaroori kaun sa hai` gold=tasks got=tasks/follow_up
  - gold calls: [('get_my_tasks', {'filter': 'overdue'})]
  - engine calls: [('get_my_tasks', {'filter': 'open'})]
- `Wait, comp-off chahiye` gold=leave_balance got=leave_apply/request
  - gold calls: [('get_leave_balance', {'leave_type': 'comp'})]
  - engine calls: []
- `is month kitne din ki leave hai?` gold=attendance_query got=leave_balance/request
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `Achha theek hai, phir mera apna, kitne din late aaya main pichhle mahine` gold=attendance_query got=unknown/request
  - gold calls: [('get_my_attendance', {'period': 'last_month'})]
  - engine calls: []
- `is month kitne din ki chhutti hai company mein` gold=holidays got=leave_balance/request
  - gold calls: [('get_holidays', {'range': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `Haan, kar do` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'unpaid', 'from_day': 'next_wed'})]
  - engine calls: []
- `Yes please` gold=confirm got=leave_apply/slot_answer
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'today'})]
  - engine calls: []
- `Is month kitne din ki chhutti hai company mein` gold=holidays got=leave_balance/request
  - gold calls: [('get_holidays', {'range': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `Ji haan` gold=confirm got=unknown/request
  - gold calls: [('request_attendance_correction', {'date': 'yesterday'})]
  - engine calls: []
- `PL, sick nahi.` gold=leave_balance got=leave_balance/request
  - gold calls: [('get_leave_balance', {'leave_type': 'privilege'})]
  - engine calls: [('get_leave_balance', {'leave_type': 'sick'})]
- `Wait, comp-off chahiye` gold=leave_balance got=leave_apply/request
  - gold calls: [('get_leave_balance', {'leave_type': 'comp'})]
  - engine calls: []
- `Haan sahi hai` gold=confirm got=unknown/request
  - gold calls: [('request_attendance_correction', {'date': 'yesterday'})]
  - engine calls: []
- `Wocasual wali.` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'casual'})]
- `kal ko` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `Mujhe leave ke rules ke details chahiye.` gold=policy got=leave_apply/request
  - gold calls: [('search_policy', {'topic': 'leave_policy'})]
  - engine calls: []
- `this month kitne din ki leave hai?` gold=attendance_query got=leave_balance/request
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `holiday policy ke baare mein kya rule hai` gold=policy got=holidays/request
  - gold calls: [('search_policy', {'topic': 'holidays'})]
  - engine calls: [('get_holidays', {'range': 'next'})]
- `wo, hi, kitne din late hua main is mahine?` gold=attendance_query got=unknown/request
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: []
- `Okay kar do` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'tomorrow'})]
  - engine calls: []
- `Haan, kar do` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'casual', 'from_day': 'thu', 'to_day': 'fri'})]
  - engine calls: []
- `hi, kitni baar late hua main pichhle month` gold=attendance_query got=smalltalk/greeting
  - gold calls: [('get_my_attendance', {'period': 'last_month'})]
  - engine calls: []
- `is month kitna tha` gold=attendance_query got=unknown/request
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: []
- `Joining ke liye kaun se documents chahiye` gold=onboarding got=unknown/request
  - gold calls: [('search_policy', {'topic': 'onboarding'})]
  - engine calls: []
- `Wocomp-off wali.` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'comp'})]
- `agle Thursday` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `agle Friday tak please.` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `Haan chalega` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'comp', 'from_day': 'next_thu', 'to_day': 'next_fri'})]
  - engine calls: []
- `Haan theek hai, bhej do` gold=confirm got=unknown/confirm
  - gold calls: [('cancel_leave', {'which': 'pending'})]
  - engine calls: [('cancel_leave', {'which': 'last'})]
- `Hi, kitne din late aaya main is mahine?` gold=attendance_query got=smalltalk/greeting
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: []
- `Wahi last month ke liye bhi` gold=attendance_query got=unknown/request
  - gold calls: [('get_my_attendance', {'period': 'last_month'})]
  - engine calls: []
- `Haan bilkul, bhej do` gold=confirm got=unknown/request
  - gold calls: [('request_attendance_correction', {'date': 'today'})]
  - engine calls: []
- `casual.` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'casual'})]
- `woh aaj wala.` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `parso tak chahiye.` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `Ji haan` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'casual', 'from_day': 'today', 'to_day': 'day_after_tomorrow'})]
  - engine calls: []
- `Kitni baar late aaya main is month yaar` gold=attendance_query got=unknown/request
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: []
- `Ji haan` gold=confirm got=leave_apply/slot_answer
  - gold calls: [('apply_leave', {'leave_type': 'casual', 'from_day': 'd:4:4'})]
  - engine calls: []
- `Okay, thanks` gold=thanks got=unknown/confirm
  - gold calls: []
  - engine calls: [('apply_leave', {'leave_type': 'casual', 'from_day': 'd:4:4'})]
- `Ruko, PL chahiye` gold=leave_balance got=leave_apply/request
  - gold calls: [('get_leave_balance', {'leave_type': 'privilege'})]
  - engine calls: []