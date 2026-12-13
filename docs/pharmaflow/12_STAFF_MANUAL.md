# PharmaFlow — Pharmacy staff user manual

## Command centre (`/pharmacy/dashboard`)
The tiles show today's counts. Sections: **New prescriptions** (patient still choosing a time), **Collect now**,
**Today's scheduled**, **Tomorrow's scheduled** (prepare ahead), **Verification queue**, **Preparation queue**,
**Ready for collection**, **Billing pending**, **Dispensing history**, **Exceptions & delays**; inventory alerts on the
right. Search by token, order, Rx number, UHID or name; filter by department, doctor, priority, counter, booking type
and date range. Open or pause your counter from the Counters card.

## Counter console (`/pharmacy/counters/<counter>`)
- **Call next to prepare** takes the highest-priority waiting token your counter may serve and opens its order.
- **Call next for collection** calls a READY order's token to your counter; the patient is notified and the board shows it.
- **Recall** repeats the call, **Skip** parks a token, **Requeue** returns it to the queue, **Arrived** records the
  patient at the counter, **Reassign** (manager) moves it to another counter.
- Scheduled orders for today are listed so you can prepare them between immediate patients.

## Order workstation (`/pharmacy/orders/<order>`)
1. **Verify.** Read the allergies and safety alerts (allergy, interaction, duplicate, controlled, unmapped, old
   prescription, obsolete version). Confirm each line's quantity and stock item, withhold what is not supplied, or
   substitute (manager, with prescriber approval note). Critical alerts need an override justification. Or **request
   clarification**: the order waits and the patient is told.
2. **Start preparation** reserves stock FEFO (first expiry first) and tells the patient. Short lines are flagged.
3. **Mark READY** after packing: confirm quantities; a short line needs a shortage note and, if the hospital allows
   partial supply, an approval note. The patient gets the READY message with token and counter.
4. **Bill** (billing permission): raise the bill, collect cash / UPI / card, or approve hospital credit (manager).
   Patients may pay online from their tracking link. Refunds need the refund permission.
5. **Dispense:** when the patient arrives, choose how identity was verified, enter the witness for Schedule H1/X/NDPS,
   add counselling notes, then **Confirm dispensing**. This is the only step that deducts stock and prints the GST
   invoice; it cannot run twice, cannot run on an unverified or obsolete order, and respects the payment policy.
6. **History** lists every step with who did it.

## Helpdesk & kiosk (`/pharmacy/kiosk/<pharmacy>`)
Search the patient, pick the category, **Issue token now** for a finalised prescription, **Book a slot**, **Copy tracking
link**, **Print slip**. If the patient has only a paper prescription, a pharmacist can **Enter paper prescription** with
a verification note. The kiosk never creates a prescription by itself.

## Good practice
Keep your counter **open** while serving; **pause** on breaks so no token is routed to you. Never dispense from an order
marked obsolete. When a medicine is short, say so in the shortage note: the patient sees the availability update.
