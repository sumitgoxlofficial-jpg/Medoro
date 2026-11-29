# Policy evaluation on held-out dialogues (/tmp/scr/full2/v2)

Eval dialogues share the synthetic grammar with training but never an opening template path. This is generalisation to unseen *template paths*, not to real speakers.

- dialogues: 2155, employee turns replayed: 5274
- **intent accuracy**: 96.2% (2903/3019)
- **tool-call accuracy** (name+args, in order; turns with a gold or produced call): 97.5% (2830/2904)
- consequential tool calls without confirmation: **0**
- language-switch handled: 100.0% (31/31)

## By category

| category | intent acc | tool acc |
|---|---|---|
| asr_robustness | 72.5% (37/51) | 61.4% (27/44) |
| followup | 99.0% (405/409) | 100.0% (407/407) |
| hindi | 98.8% (683/691) | 98.5% (641/651) |
| hinglish | 94.2% (2372/2517) | 95.9% (2328/2428) |
| indian_english | 94.3% (513/544) | 99.1% (536/541) |
| interruption_repair | 95.9% (93/97) | 100.0% (99/99) |
| regional | 95.1% (58/61) | 96.6% (57/59) |
| roman_hindi | 99.7% (637/639) | 99.7% (619/621) |
| workplace_hr | 89.5% (77/86) | 98.5% (67/68) |

## By language profile

| profile | intent acc | tool acc |
|---|---|---|
| hinglish | 94.2% (2372/2517) | 95.9% (2328/2428) |
| hindi_devanagari | 98.7% (931/943) | 98.8% (879/890) |
| indian_english | 94.3% (513/544) | 99.1% (536/541) |
| roman_hindi | 99.7% (637/639) | 99.7% (619/621) |

## By dialogue act (tool accuracy)

| act | tool acc |
|---|---|
| request | 98.1% (1585/1615) |
| follow_up | 99.9% (695/696) |
| repair | 90.1% (82/91) |
| interruption | 100.0% (18/18) |
| slot_answer | 88.5% (108/122) |
| confirm | 94.0% (311/331) |

## Mismatch groups (gold intent -> engine intent/act: count)

- confirm -> unknown/request: 13
- leave_apply -> leave_balance/follow_up: 7
- leave_apply -> leave_balance/request: 6
- tasks -> tasks/request: 6
- holidays -> leave_balance/request: 4
- confirm -> leave_apply/slot_answer: 4
- tasks -> unknown/request: 4
- leave_balance -> leave_balance/request: 4
- shift -> shift/request: 4
- confirm -> unknown/confirm: 3
- payslip -> payslip/follow_up: 3
- leave_status -> unknown/request: 3
- attendance_missing -> unknown/request: 2
- policy -> style/style: 2
- leave_balance -> leave_status/request: 2

## First 40 mismatches

- `16 Jan ke din ka din-record adhoora hai, dekho na` gold=attendance_missing got=unknown/request
  - gold calls: [('get_my_attendance', {'period': 'date', 'date': 'd:16:1'})]
  - engine calls: []
- `Ji haan` gold=confirm got=unknown/request
  - gold calls: [('request_attendance_correction', {'date': 'd:16:1'})]
  - engine calls: []
- `sick leave.` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'sick'})]
- `Wednesday` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `friday tak` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `Policy padhne ka time nahi hai, holiday policy ka matlab simple mein batao.` gold=policy got=style/style
  - gold calls: [('search_policy', {'topic': 'holidays'})]
  - engine calls: []
- `Wait, is month kitne din ki chhutti hai company mein?` gold=holidays got=leave_balance/request
  - gold calls: [('get_holidays', {'range': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `Kaun se kaam time se peeche chal rahe hain mere na` gold=tasks got=tasks/request
  - gold calls: [('get_my_tasks', {'filter': 'overdue'})]
  - engine calls: [('get_my_tasks', {'filter': 'open'})]
- `Meri leaves ka status kya hai, PL especially?` gold=leave_balance got=leave_status/request
  - gold calls: [('get_leave_balance', {'leave_type': 'privilege'})]
  - engine calls: [('get_leave_status', {'which': 'last'})]
- `Haan chalega` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'privilege', 'from_day': 'today', 'to_day': 'tomorrow'})]
  - engine calls: []
- `Haan, kar do` gold=confirm got=leave_apply/slot_answer
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'today'})]
  - engine calls: []
- `Kitne kaam abhi mere naam pe open padhe hain jaldi?` gold=tasks got=unknown/request
  - gold calls: [('get_my_tasks', {'filter': 'open'})]
  - engine calls: []
- `Wocasual wali.` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'casual'})]
- `kal ko` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `comp-off, privilege leave nahi.` gold=leave_balance got=leave_balance/request
  - gold calls: [('get_leave_balance', {'leave_type': 'comp'})]
  - engine calls: [('get_leave_balance', {'leave_type': 'privilege'})]
- `Haan, kar do` gold=confirm got=unknown/confirm
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'tomorrow', 'to_day': 'day_after_tomorrow'})]
  - engine calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'tomorrow'})]
- `Haan sahi hai` gold=confirm got=leave_apply/slot_answer
  - gold calls: [('apply_leave', {'leave_type': 'comp', 'from_day': 'wed'})]
  - engine calls: []
- `sick, casual leave nahi.` gold=leave_balance got=leave_balance/request
  - gold calls: [('get_leave_balance', {'leave_type': 'sick'})]
  - engine calls: [('get_leave_balance', {'leave_type': 'casual'})]
- `Deadline nikal chuka ho aisa koi task hai kya?` gold=tasks got=tasks/request
  - gold calls: [('get_my_tasks', {'filter': 'overdue'})]
  - engine calls: [('get_my_tasks', {'filter': 'open'})]
- `privilege leave.` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'privilege'})]
- `7 Jul ke liye.` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `Haan, kar do` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'privilege', 'from_day': 'd:7:7'})]
  - engine calls: []
- `Suno, deadline nikal chuka ho aisa koi task hai kya` gold=tasks got=tasks/request
  - gold calls: [('get_my_tasks', {'filter': 'overdue'})]
  - engine calls: [('get_my_tasks', {'filter': 'open'})]
- `Meri leaves ka status kya hai, comp-off especially?` gold=leave_balance got=leave_status/request
  - gold calls: [('get_leave_balance', {'leave_type': 'comp'})]
  - engine calls: [('get_leave_status', {'which': 'last'})]
- `Yes please` gold=confirm got=leave_apply/slot_answer
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'day_after_tomorrow'})]
  - engine calls: []
- `Ek second, company ki next chhutti batao.` gold=holidays got=leave_balance/request
  - gold calls: [('get_holidays', {'range': 'next'})]
  - engine calls: [('get_leave_balance', {})]
- `is mahine, pichhle mahine nahi` gold=attendance_query got=attendance_query/follow_up
  - gold calls: [('get_my_attendance', {'period': 'this_month'})]
  - engine calls: [('get_my_attendance', {'period': 'last_month'})]
- `Haan bilkul, bhej do` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'd:22:2', 'to_day': 'd:23:2'})]
  - engine calls: []
- `Haan bilkul, bhej do` gold=confirm got=leave_apply/slot_answer
  - gold calls: [('apply_leave', {'leave_type': 'comp', 'from_day': 'day_after_tomorrow'})]
  - engine calls: []
- `Haan, kar do` gold=confirm got=unknown/confirm
  - gold calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'today', 'to_day': 'day_after_tomorrow'})]
  - engine calls: [('apply_leave', {'leave_type': 'sick', 'from_day': 'today'})]
- `Is month kitne din off milegi milegi company mein?` gold=holidays got=leave_balance/request
  - gold calls: [('get_holidays', {'range': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `Uske baad wali batao?` gold=holidays got=leave_balance/follow_up
  - gold calls: [('get_holidays', {'range': 'next'})]
  - engine calls: [('get_leave_balance', {})]
- `Madam, kitne kaam abhi mere naam pe open padhe hain?` gold=tasks got=unknown/request
  - gold calls: [('get_my_tasks', {'filter': 'open'})]
  - engine calls: []
- `LOP wali` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `aaj ka.` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]
- `Haan sahi hai` gold=confirm got=unknown/request
  - gold calls: [('apply_leave', {'leave_type': 'unpaid', 'from_day': 'today'})]
  - engine calls: []
- `Policy padhne ka time nahi hai, notice period ka matlab simple mein batao` gold=policy got=style/style
  - gold calls: [('search_policy', {'topic': 'notice_period'})]
  - engine calls: []
- `Haan, mahine mein kitni chhuttiyan baaki hain?` gold=holidays got=leave_balance/request
  - gold calls: [('get_holidays', {'range': 'this_month'})]
  - engine calls: [('get_leave_balance', {})]
- `wocomp-off wali` gold=leave_apply got=leave_balance/request
  - gold calls: []
  - engine calls: [('get_leave_balance', {'leave_type': 'comp'})]
- `Tuesday ko` gold=leave_apply got=leave_balance/follow_up
  - gold calls: []
  - engine calls: [('get_leave_balance', {})]