/**
 * Blog articles (/blog/[slug]): practical guides for Indian pharmacy owners. Rules:
 * - Regulatory and tax statements stay at what the rule says and point readers to their CA or State Drugs Control
 *   office for their own case. Anything about Medoro follows the same rule as the feature pages: only what it does today.
 * - Inline text supports [link text](/path) and **bold**. Link to tools, features and other articles where they help
 *   the reader; src/data/seo-data.test.ts checks every internal link points at a real page.
 * - `updated` changes when the substance of an article changes, not for typo fixes.
 *
 * Adding an article: add it to POSTS (newest first is not required; the blog sorts by date).
 */
import type { ToolSlug } from "./tools";

export type Block =
  | { h2: string }
  | { h3: string }
  | { p: string }
  | { ul: string[] }
  | { ol: string[] }
  | { note: string }
  | { table: { caption: string; head: string[]; rows: string[][] } };

export type Post = {
  slug: string;
  title: string;
  description: string;
  keywords: string[];
  category: "Pricing & margins" | "Compliance" | "Stock & expiry" | "GST" | "Starting a pharmacy" | "Software" | "Hospitals & HMS" | "Automation & AI";
  /** ISO dates. */
  published: string;
  updated?: string;
  h1: string;
  /** Opening paragraph, shown under the title and on the blog index. */
  lede: string;
  body: Block[];
  /** Optional FAQ, shown on the page and marked up as FAQPage. */
  faq?: [q: string, a: string][];
  tools: ToolSlug[];
  features: string[];
};

export const POSTS: Post[] = [
  // Published on medoro.in first (keep these slugs: they may already be indexed).
  {
    "slug": "reduce-expiry-loss-medical-store",
    "title": "How to Reduce Expiry Loss in a Medical Store: 8 Practical Steps",
    "description": "Expired medicines quietly eat a pharmacy’s margin. Eight practical steps to cut expiry loss: FEFO, 90-day reviews, distributor returns, smarter ordering and more.",
    "keywords": [
      "reduce expiry loss medical store",
      "near expiry medicines",
      "expiry management pharmacy",
      "expired medicine return to distributor"
    ],
    "category": "Stock & expiry",
    "published": "2026-11-15",
    "h1": "How to Reduce Expiry Loss in a Medical Store: 8 Practical Steps",
    "lede": "Ask any medical store owner where money disappears and expired stock is near the top of the list. A strip that expires on the shelf is a full loss at cost, and in a busy store those strips add up to thousands of rupees every month. The good news is that most expiry loss is preventable. It comes from a few habits that are easy to fix.",
    "body": [
      {
        "h2": "1. Sell the earliest expiry first (FEFO)"
      },
      {
        "p": "FEFO means First Expiry, First Out: whenever you sell a medicine, the batch that expires soonest goes first. It sounds obvious, but at a busy counter the staff pick whatever strip is at the front of the rack. If a newer batch was stacked in front of an older one, the older one sits until it expires. Read more in our guide to [FEFO vs FIFO](/blog/fefo-vs-fifo-pharmacy)."
      },
      {
        "ul": [
          "Arrange racks so older batches are in front",
          "Pick the batch on the bill, not by hand, so the system chooses the earliest expiry",
          "Block expired batches from being billed at all"
        ]
      },
      {
        "h2": "2. Review a 90-day expiry list every week"
      },
      {
        "p": "Most distributors accept near-expiry returns only within a window, often a few months before expiry. If you find out about a batch in the month it expires, it is already too late. Keep a list of every batch expiring in the next 90 days and look at it once a week. For each batch, decide: will it sell in time, or does it need action?"
      },
      {
        "h2": "3. Know the loss in rupees, not just the quantity"
      },
      {
        "p": "Ten strips of a cheap antacid and ten strips of an expensive biologic are not the same problem. Value every near-expiry batch at cost and sort by the loss. Start with the batches that would cost you the most. This turns a long, boring list into three or four decisions that matter."
      },
      {
        "h2": "4. Return to the distributor while you still can"
      },
      {
        "p": "Find out each distributor’s return policy for near-expiry stock: how many months before expiry they accept returns, and whether they give credit or replacement. Note it against the supplier. When a batch enters the return window and is unlikely to sell, send it back instead of waiting."
      },
      {
        "h2": "5. Move stock between branches"
      },
      {
        "p": "If you run more than one store, a medicine that sells slowly in one branch may sell well in another. Transfer near-expiry stock to the branch where it moves fastest, with a proper transfer record so both branches’ stock stays correct."
      },
      {
        "h2": "6. Order by sales, not by habit"
      },
      {
        "p": "Overstocking is the root of most expiry. Instead of reordering the same quantity every time, look at how much actually sold in the last four weeks and set a reorder level from that. Slow movers should be bought in smaller quantities, more often."
      },
      {
        "ul": [
          "Set a reorder level for each item based on recent sales",
          "Be careful with schemes like ‘10+1 free’ on slow-moving items: the free strip is not free if it expires",
          "Check the expiry date on the distributor’s bill before you accept the delivery"
        ]
      },
      {
        "h2": "7. Tell regular customers"
      },
      {
        "p": "Patients on long-term medicines buy the same thing every month. If you have stock of their medicine that needs to move, a refill reminder brings them back before it expires, and they get their medicine on time."
      },
      {
        "h2": "8. Count stock regularly"
      },
      {
        "p": "Expiry lists are only as good as your stock records. If the system says you have two strips and the rack has twelve, the problem stays hidden. Do a short cycle count of a few racks each week, rather than one painful full count a year."
      },
      {
        "h2": "How software helps"
      },
      {
        "p": "Doing all of this on paper is possible but slow. Good [pharmacy inventory software](/pharmacy-inventory-software) picks the earliest batch on every bill, lists what expires in the next 30, 60, 90 or 180 days with the loss at cost, and suggests whether to return, transfer or push each batch. It turns expiry from a monthly surprise into a weekly ten-minute review."
      }
    ],
    "tools": [
      "pharma-margin-calculator"
    ],
    "features": [
      "expiry-management",
      "inventory-management"
    ]
  },
  {
    "slug": "gst-on-medicines-india",
    "title": "GST on Medicines in India (2026): Rates, HSN and Billing at MRP",
    "description": "GST rates on medicines after the September 2025 cut, how to work out GST from the MRP on a pharmacy bill, HSN codes, and common mistakes medical stores make.",
    "keywords": [
      "gst on medicines",
      "gst rate on medicines 2026",
      "medicine hsn code gst",
      "gst on mrp calculation"
    ],
    "category": "GST",
    "published": "2026-11-15",
    "h1": "GST on Medicines in India (2026): Rates, HSN and Billing at MRP",
    "lede": "GST rates on medicines after the September 2025 cut, how to work out GST from the MRP on a pharmacy bill, HSN codes, and common mistakes medical stores make.",
    "body": [
      {
        "note": "This is a general guide for medical store owners, not tax advice. Rates can change by notification: check the current rate for each product with your CA or on the CBIC website."
      },
      {
        "h2": "GST rates on medicines after September 2025"
      },
      {
        "p": "On 22 September 2025, the GST rate on most medicines came down from 12% to 5% as part of the GST rate rationalisation. A list of life-saving drugs, including several cancer and rare-disease medicines, moved to nil GST. Some products sold in pharmacies that are not medicines, such as many cosmetics and personal-care items, are taxed at their own rates, often 18%."
      },
      {
        "ul": [
          "Most medicines (HSN 3003 and 3004): 5%",
          "Notified life-saving drugs: nil",
          "Non-medicine items in the store: as per their own HSN, check each one"
        ]
      },
      {
        "p": "Because the rate changed, your item master must carry the correct rate for each product. A store that still bills at the old 12% rate on medicines charges customers the wrong amount and reports the wrong tax."
      },
      {
        "h2": "How GST is calculated when you sell at MRP"
      },
      {
        "p": "Medicines are sold at MRP, and the MRP already includes GST. So the bill must work backwards from the MRP to find the taxable value and the tax. The formula is:"
      },
      {
        "p": "Taxable value = Selling price ÷ (1 + GST rate). Tax = Selling price − Taxable value."
      },
      {
        "p": "Example: a medicine with an MRP of ₹105 at 5% GST. Taxable value = 105 ÷ 1.05 = ₹100. Tax = ₹5. For a sale within your state, that is split into CGST ₹2.50 and SGST ₹2.50. For a sale to a business in another state, it is IGST ₹5."
      },
      {
        "p": "If you give a discount, apply it to the selling price first and then work out the taxable value from the discounted price."
      },
      {
        "h2": "HSN codes pharmacies use most"
      },
      {
        "ul": [
          "3004: medicaments in measured doses or packed for retail sale (most tablets, capsules, syrups, injections)",
          "3003: medicaments not in measured doses",
          "3005: bandages, dressings and similar",
          "3006: certain pharmaceutical goods such as sterile sutures and first-aid kits"
        ]
      },
      {
        "p": "Your bills must show the HSN code at the level your turnover requires. Keep it in the item master so it prints on every bill automatically."
      },
      {
        "h2": "Purchases and input tax credit"
      },
      {
        "p": "The GST on your distributor’s bill is your input tax. You claim it as credit against the GST you collect on sales, as long as the distributor has reported the invoice in their GSTR-1. Record purchases with the correct rate and the distributor’s GSTIN, and check them against your GSTR-2B every month."
      },
      {
        "h2": "Common GST mistakes in medical stores"
      },
      {
        "ul": [
          "Wrong rate in the item master after a rate change",
          "Adding GST on top of MRP instead of working it out from MRP",
          "Not issuing credit notes for sales returns, so tax is overpaid",
          "Missing the buyer’s GSTIN on B2B bills to clinics and hospitals",
          "Entering purchases late, so input credit does not match GSTR-2B"
        ]
      },
      {
        "h2": "Let the software do the maths"
      },
      {
        "p": "[GST billing software for pharmacy](/gst-billing-software-for-pharmacy) works out the taxable value from MRP on every line, splits CGST and SGST or IGST, prints the HSN code and keeps output and input tax by slab, so your month-end summaries are ready without a spreadsheet. See also our [GSTR-1 and GSTR-3B checklist for pharmacies](/blog/gst-returns-for-pharmacy)."
      }
    ],
    "tools": [
      "medicine-hsn-code-finder",
      "free-pharmacy-invoice-generator"
    ],
    "features": [
      "gst-billing"
    ]
  },
  {
    "slug": "gst-returns-for-pharmacy",
    "title": "GSTR-1 and GSTR-3B for Pharmacies: A Monthly Checklist",
    "description": "A simple monthly GST checklist for medical stores: what goes into GSTR-1 and GSTR-3B, due dates, QRMP, input credit checks and how to avoid late fees.",
    "keywords": [
      "gstr-1 for pharmacy",
      "gstr-3b pharmacy",
      "gst return checklist medical store",
      "hsn summary gstr-1"
    ],
    "category": "GST",
    "published": "2026-11-15",
    "h1": "GSTR-1 and GSTR-3B for Pharmacies: A Monthly Checklist",
    "lede": "A simple monthly GST checklist for medical stores: what goes into GSTR-1 and GSTR-3B, due dates, QRMP, input credit checks and how to avoid late fees.",
    "body": [
      {
        "note": "Due dates and rules can change by notification. Confirm the current dates on the GST portal or with your CA before filing."
      },
      {
        "h2": "The two returns most pharmacies file"
      },
      {
        "p": "A regular GST-registered medical store files two main returns. GSTR-1 reports your sales. GSTR-3B is the summary return where you pay the tax: GST collected on sales minus the input credit from purchases."
      },
      {
        "h2": "Due dates"
      },
      {
        "ul": [
          "Monthly filers: GSTR-1 by the 11th and GSTR-3B by the 20th of the next month",
          "QRMP scheme (turnover up to ₹5 crore, if you opt in): GSTR-1 and GSTR-3B quarterly, with tax paid monthly by the 25th using PMT-06",
          "Late GSTR-3B attracts a late fee per day plus interest on unpaid tax, so file on time even if the amount is small"
        ]
      },
      {
        "h2": "Monthly checklist"
      },
      {
        "ol": [
          "Close the month’s billing: no held or draft bills left open",
          "Enter every distributor bill received in the month, with GSTIN, invoice number, rate and tax",
          "Issue credit notes for every sales return and debit notes for purchase returns",
          "Check B2B bills carry the buyer’s GSTIN and correct place of supply",
          "Download GSTR-2B and match it with your purchase register; follow up with distributors whose invoices are missing",
          "Prepare the GSTR-1 summary: B2B invoices, B2C sales by rate, credit notes and the HSN summary",
          "Prepare the GSTR-3B summary: output tax by rate, eligible input credit, tax payable",
          "File GSTR-1, then pay and file GSTR-3B",
          "Keep the exported summaries with the month’s records"
        ]
      },
      {
        "h2": "Where pharmacies usually go wrong"
      },
      {
        "ul": [
          "Purchases entered weeks late, so input credit is missed or claimed in the wrong month",
          "Sales returns handled as cash refunds without a credit note",
          "Rate changes not updated in the item master",
          "Rounding differences between bills and the return because the bills were rewritten in Excel"
        ]
      },
      {
        "p": "The last point is the biggest time sink. If your billing software stores the taxable value and tax split on every bill, the return figures come straight from the bills and there is nothing to reconcile by hand."
      },
      {
        "h2": "Make month-end a non-event"
      },
      {
        "p": "[Pharmacy accounting software](/pharmacy-accounting-software) that posts every sale and purchase as it happens has the GSTR-1 and GSTR-3B summaries ready on the 1st, with exports your CA can use directly. To understand the rates on your bills, read [GST on medicines in India](/blog/gst-on-medicines-india)."
      }
    ],
    "tools": [
      "medicine-hsn-code-finder"
    ],
    "features": [
      "gst-billing"
    ]
  },
  {
    "slug": "schedule-h-h1-x-rules-pharmacy",
    "title": "Schedule H, H1 and X Drugs: What a Medical Store Must Record",
    "description": "A plain guide to Schedule H, H1 and X medicines for Indian pharmacies: prescription rules, the H1 register, what to record and how long to keep it.",
    "keywords": [
      "schedule h1 register",
      "schedule h h1 x drugs",
      "schedule h1 drugs list",
      "prescription register pharmacy",
      "schedule h1 register format"
    ],
    "category": "Compliance",
    "published": "2026-11-15",
    "h1": "Schedule H, H1 and X Drugs: What a Medical Store Must Record",
    "lede": "A plain guide to Schedule H, H1 and X medicines for Indian pharmacies: prescription rules, the H1 register, what to record and how long to keep it.",
    "body": [
      {
        "note": "This is a general guide, not legal advice. The schedules and rules are amended from time to time. Check the current Drugs Rules and your state drug control department for the exact requirements."
      },
      {
        "h2": "Why the schedules matter"
      },
      {
        "p": "Under the Drugs and Cosmetics Rules, 1945, many medicines can be sold only on a prescription from a registered medical practitioner. Schedules H, H1 and X set out which medicines these are and what the pharmacist must do when selling them. Inspectors check these records, and gaps can lead to action against your licence."
      },
      {
        "h2": "Schedule H"
      },
      {
        "p": "Schedule H medicines are prescription-only. The label carries the Rx symbol and a warning that the medicine is to be sold by retail on the prescription of a registered medical practitioner only. Sell them only against a valid prescription, and keep sale records as your licence conditions require."
      },
      {
        "h2": "Schedule H1"
      },
      {
        "p": "Schedule H1 was introduced in 2013, in force from March 2014, for medicines that need closer control. The original list has 46 drugs, mainly:"
      },
      {
        "ul": [
          "Newer antibiotics, such as several third- and fourth-generation cephalosporins (for example cefixime, cefpodoxime and ceftriaxone), carbapenems and newer fluoroquinolones (for example levofloxacin and moxifloxacin)",
          "Anti-tuberculosis drugs such as isoniazid, rifampicin, ethambutol and pyrazinamide",
          "Habit-forming drugs such as alprazolam, diazepam, zolpidem, tramadol and codeine"
        ]
      },
      {
        "p": "The list can be amended by notification, so check the current one rather than relying on a printed chart."
      },
      {
        "p": "To recognise an H1 pack, look for the **Rx symbol in red** and a boxed warning stating that it is dangerous to take the preparation except in accordance with medical advice, and that it must not be sold by retail without the prescription of a Registered Medical Practitioner."
      },
      {
        "p": "For every sale of a Schedule H1 medicine, the pharmacist must record the following in a separate register at the time of supply:"
      },
      {
        "ul": [
          "Name and address of the prescriber",
          "Name of the patient",
          "Name of the medicine",
          "Quantity supplied"
        ]
      },
      {
        "p": "Most pharmacies also note the date, invoice number and batch number. They aren't in the list above, but they make it much easier to trace a sale during a recall or answer an inspector's question."
      },
      {
        "table": {
          "caption": "A practical Schedule H1 register layout",
          "head": ["Date", "Invoice", "Patient", "Prescriber (name, address)", "Medicine", "Batch", "Qty"],
          "rows": [
            ["14/11/2026", "INV/0412", "Ramesh Kumar", "Dr. A. Sinha, Sector 4, Bokaro", "Cefixime 200 mg tablets", "CF2231", "10"]
          ]
        }
      },
      {
        "p": "These records must be kept for three years and be open to inspection."
      },
      {
        "h2": "Schedule X"
      },
      {
        "p": "Schedule X covers medicines with a high risk of abuse, such as certain psychotropic substances. The rules are the strictest: the prescription is needed in duplicate and the pharmacy keeps a copy, the stock must be stored securely, and separate records of purchase and sale must be kept for the period the rules set."
      },
      {
        "h2": "Schedule H, H1 and X at a glance"
      },
      {
        "table": {
          "caption": "Prescription schedules compared",
          "head": ["Schedule", "Sold on", "Extra record keeping"],
          "rows": [
            ["H", "Prescription of a Registered Medical Practitioner", "Sale records as your licence conditions require"],
            ["H1", "Prescription", "Separate H1 register: prescriber, patient, medicine, quantity; kept 3 years"],
            ["X", "Prescription in duplicate, under a separate licence (Form 20-F)", "Copy of the prescription kept, separate purchase and sale records, secure storage"]
          ]
        }
      },
      {
        "h2": "Good practice at the counter"
      },
      {
        "ul": [
          "Make the bill ask for prescriber details automatically when an H1 item is added, so it cannot be skipped on a busy evening",
          "Keep a list of regular doctors so their details are picked, not typed",
          "Check the prescription date and that the quantity matches",
          "Print or export the H1 register for any date range when an inspector asks"
        ]
      },
      {
        "h2": "How billing software helps"
      },
      {
        "p": "In [pharmacy billing software](/pharmacy-billing-software) like Medoro, Schedule H and H1 items ask for the prescriber before the bill closes, and the details are stored with the sale. That gives you the register you need without a separate notebook that someone forgets to fill in: see how [Medoro's Schedule H1 register](/features/schedule-h1-compliance) builds it from your bills."
      }
    ],
    "faq": [
      ["Is a separate register compulsory for Schedule H1 drugs?", "Yes. The supply of a Schedule H1 drug has to be recorded in a separate register with the prescriber's name and address, the patient's name, the medicine and the quantity supplied."],
      ["How long should I keep the Schedule H1 register?", "Three years, open for inspection by the drug inspector."],
      ["Can the Schedule H1 register be kept on a computer?", "Many pharmacies keep it in software and print it when needed. Check with your State Drugs Control office whether they also expect a printed, signed register."],
      ["Is cefixime a Schedule H1 drug?", "Cefixime is on the original Schedule H1 list, along with several other cephalosporins. Check the current list, as it can be amended."]
    ],
    "tools": [
      "free-pharmacy-invoice-generator"
    ],
    "features": [
      "schedule-h1-compliance"
    ]
  },
  {
    "slug": "fefo-vs-fifo-pharmacy",
    "title": "FEFO vs FIFO: Which Stock Method Should a Pharmacy Use?",
    "description": "FIFO sells the oldest stock first; FEFO sells the earliest expiry first. Why FEFO is the right method for medical stores, with examples and how to apply it.",
    "keywords": [
      "fefo vs fifo",
      "fefo pharmacy",
      "first expiry first out",
      "stock rotation pharmacy"
    ],
    "category": "Stock & expiry",
    "published": "2026-11-15",
    "h1": "FEFO vs FIFO: Which Stock Method Should a Pharmacy Use?",
    "lede": "FIFO sells the oldest stock first; FEFO sells the earliest expiry first. Why FEFO is the right method for medical stores, with examples and how to apply it.",
    "body": [
      {
        "h2": "The difference in one line"
      },
      {
        "p": "FIFO (First In, First Out) sells the stock that arrived first. FEFO (First Expiry, First Out) sells the stock that expires first. Most of the time these are the same batch, but not always, and the exceptions are where pharmacies lose money."
      },
      {
        "h2": "An example"
      },
      {
        "p": "In March you receive batch A of a syrup, expiring in December. In April a different distributor sends batch B of the same syrup, expiring in October, because it was older stock in their godown. FIFO sells batch A first, because it came in first. Batch B sits on the shelf and expires in October. FEFO sells batch B first, because it expires first, and both batches sell before they expire."
      },
      {
        "h2": "Why FEFO is right for medicines"
      },
      {
        "ul": [
          "Medicines have a hard expiry date; once it passes, the stock cannot be sold",
          "Distributors often send batches with different remaining shelf life",
          "Returns and exchanges bring older batches back into stock"
        ]
      },
      {
        "h2": "How to apply FEFO in a busy store"
      },
      {
        "ol": [
          "Record batch and expiry for every line when you receive stock",
          "Arrange racks so the earliest expiry is in front",
          "Let the billing software pick the batch, rather than staff choosing by hand",
          "Block expired or recalled batches from being billed",
          "Review a 90-day expiry list weekly"
        ]
      },
      {
        "p": "The third step is what makes FEFO work in practice. When the bill picks the earliest-expiring batch automatically, nobody has to remember. Learn more steps in [how to reduce expiry loss](/blog/reduce-expiry-loss-medical-store), or see how [Medoro billing](/pharmacy-billing-software) applies FEFO on every line."
      }
    ],
    "tools": [],
    "features": [
      "expiry-management",
      "inventory-management"
    ]
  },
  {
    "slug": "choose-pharmacy-billing-software",
    "title": "How to Choose Pharmacy Billing Software: A 12-Point Checklist",
    "description": "Choosing billing software for your medical store? A 12-point checklist covering speed, batch and expiry, GST, Schedule H1, offline billing, backups, data export and cost.",
    "keywords": [
      "best pharmacy billing software",
      "how to choose pharmacy software",
      "medical store software checklist",
      "pharmacy software features"
    ],
    "category": "Software",
    "published": "2026-11-15",
    "h1": "How to Choose Pharmacy Billing Software: A 12-Point Checklist",
    "lede": "Pharmacy billing software is something you will use hundreds of times a day for years. Switching later is a hassle, so it is worth checking a few things before you choose. Here is a checklist we would use if we were buying for our own store.",
    "body": [
      {
        "h2": "At the counter"
      },
      {
        "ol": [
          "Speed: can you bill a common medicine in a few keystrokes, without touching the mouse? Ask for a live demo on a busy-hour scenario.",
          "Search: does it find medicines by brand, salt (generic name) and barcode?",
          "Batch and expiry: does it pick the earliest-expiring batch automatically and block expired stock?",
          "Prescription rules: does it ask for prescriber details on Schedule H and H1 items before the bill closes?",
          "Payments: cash, UPI, card, split payments and customer credit with limits?"
        ]
      },
      {
        "h2": "In the back office"
      },
      {
        "ol": [
          "Purchases: can you import the distributor’s bill instead of typing every line, and does it check your total against the printed bill?",
          "Expiry and reorder: does it show what expires in the next 90 days and what needs reordering based on recent sales?",
          "GST and accounts: are GSTR-1 and GSTR-3B summaries ready at month-end, with exports your CA can use (Tally, Excel)?"
        ]
      },
      {
        "h2": "Reliability and your data"
      },
      {
        "ol": [
          "Offline: does billing continue when the internet goes down?",
          "Backups: are backups automatic, encrypted and stored somewhere you control, and has a restore ever been tested?",
          "Export: can you take all your data out, in a usable format, whenever you want? If not, you are locked in.",
          "Support and cost: is there real support in your language and working hours, and is the full yearly cost clear, including setup, extra counters and branches?"
        ]
      },
      {
        "h2": "Questions to ask in the demo"
      },
      {
        "ul": [
          "Show me a bill for a Schedule H1 medicine from start to finish",
          "Show me what expires in the next 90 days and what it will cost me",
          "Turn off the internet and bill",
          "Show me how I export everything if I leave",
          "How do I move my current stock and customers in?"
        ]
      },
      {
        "h2": "Try before you buy"
      },
      {
        "p": "A free trial with your own stock tells you more than any brochure. Medoro offers a 7-day free trial with no card, imports your stock from Excel, and covers every point on this list. See [medical store software](/medical-store-software) for the full picture, or compare plans on the [pricing section](/#pricing)."
      }
    ],
    "tools": [
      "pharma-margin-calculator",
      "medicine-hsn-code-finder"
    ],
    "features": [
      "gst-billing",
      "expiry-management",
      "ai-invoice-scanner"
    ]
  },
  // Pricing and starting-a-pharmacy guides.
  {
    slug: "how-to-calculate-ptr-pts-from-mrp",
    title: "How to Calculate PTR and PTS from MRP (with Examples)",
    description: "PTR and PTS explained for chemists: how to work them out from MRP and GST, margin vs markup, worked examples at 5% and 12%, and how schemes change real cost.",
    keywords: ["how to calculate ptr from mrp", "ptr pts meaning", "ptr calculation formula", "pts in pharma", "retailer margin on medicines"],
    category: "Pricing & margins",
    published: "2026-11-15",
    h1: "How to calculate PTR and PTS from MRP",
    lede: "Every distributor bill shows MRP and PTR, and every stockist talks about PTS. Here is what each one means, how to work them out from the MRP printed on the strip, and why the answer depends on whether your distributor quotes margin or markup.",
    body: [
      { h2: "MRP, PTR and PTS in one line each" },
      { ul: [
        "**MRP (Maximum Retail Price)** is the price printed on the pack. It includes GST, and you can't sell above it.",
        "**PTR (Price to Retailer)** is what the distributor charges you, the retailer, before GST.",
        "**PTS (Price to Stockist)** is what the company or its C&F agent charges the stockist, before GST. The gap between PTS and PTR is the stockist's margin.",
      ] },
      { p: "So the chain runs company → stockist (pays PTS) → retailer (pays PTR) → patient (pays MRP). Each step adds a margin, and GST is charged at each step but credited back to registered businesses, so it doesn't stack up." },
      { h2: "Step 1: take GST out of the MRP" },
      { p: "Because MRP includes GST, start from the price without tax: **MRP without GST = MRP ÷ (1 + GST rate)**. For a strip with MRP ₹105 at 5% GST, that is ₹105 ÷ 1.05 = ₹100. At 12% it would be ₹105 ÷ 1.12 = ₹93.75." },
      { h2: "Step 2: take off the retailer margin" },
      { p: "Here is where most confusion comes from. A \"20% margin\" can mean two different things:" },
      { table: { caption: "Two ways to apply a 20% retailer margin to ₹100 (MRP without GST)", head: ["Method", "Formula", "PTR", "Your profit"], rows: [
        ["Margin on selling price", "₹100 × (1 − 0.20)", "₹80.00", "₹20 (20% of the selling price)"],
        ["Markup on cost", "₹100 ÷ (1 + 0.20)", "₹83.33", "₹16.67 (20% of the PTR)"],
      ] } },
      { p: "In Indian pharma trade, margins are usually quoted on the selling price, so the first line is the common one. If your distributor's numbers don't match yours, ask which method they use." },
      { h2: "Step 3: take off the stockist margin to get PTS" },
      { p: "Apply the stockist's margin to the PTR the same way. With a 10% stockist margin on the selling price: PTS = ₹80 × (1 − 0.10) = ₹72. The stockist earns ₹8 a strip." },
      { h2: "Why your profit is worked out without GST" },
      { p: "You pay 5% GST on the PTR (₹4 on ₹80) and collect 5% on the sale (₹5 on ₹100). The ₹4 you paid is input tax credit, so only the ₹1 difference goes to the government. Your real profit per strip is ₹100 − ₹80 = **₹20**, not ₹105 − ₹84." },
      { table: { caption: "One strip, MRP ₹105, 5% GST, 20% retailer and 10% stockist margin", head: ["Line", "Amount"], rows: [
        ["MRP (with GST)", "₹105.00"], ["MRP without GST", "₹100.00"], ["PTR", "₹80.00"], ["PTR with GST (what you pay)", "₹84.00"], ["PTS", "₹72.00"], ["Your profit", "₹20.00"], ["Net GST you pay", "₹1.00"],
      ] } },
      { h2: "What changes your real cost" },
      { p: "PTR is the starting point, not your real cost. Distributor bills also carry:" },
      { ul: [
        "**Free goods (schemes)** such as \"10+1\": you pay for 10 and get 11, so the cost per strip drops by about 9%.",
        "**Trade discount** and **cash discount** percentages on the line or the bill.",
        "**Price-controlled medicines**: for scheduled formulations under the DPCO, the NPPA notifies ceiling prices, which caps the MRP and so the margin available.",
      ] },
      { p: "The cost after all of these is your **landed cost**. Two strips with the same PTR can have very different landed costs depending on the scheme." },
      { note: "Try your own numbers in the free [PTR, PTS and margin calculator](/tools/pharma-margin-calculator). It shows both methods, the GST split and totals for an order." },
      { h2: "Doing this for every purchase" },
      { p: "Working out landed cost by hand for a 60-line distributor bill isn't realistic. Pharmacy software that imports the distributor's e-bill can read PTR, PTS, free quantity and discounts from each line and show the margin as you check the bill. See how [Medoro's purchase bill import](/features/ai-invoice-scanner) does it." },
    ],
    faq: [
      ["What is the formula for PTR from MRP?", "With the usual margin-on-selling-price method, PTR = MRP ÷ (1 + GST rate) × (1 − retailer margin). For MRP ₹105 at 5% GST and a 20% margin, PTR = ₹100 × 0.80 = ₹80."],
      ["Is PTR inclusive of GST?", "No. PTR is quoted before GST. The distributor adds GST on top of the PTR on the bill."],
      ["What is the difference between PTR and PTS?", "PTR is the price to the retailer and PTS the price to the stockist. The difference is the stockist's margin."],
      ["How much margin does a chemist get on medicines?", "It varies by product. Branded medicines often carry around 20% to 30% for the retailer, trade generics usually more, and price-controlled formulations less. Check the PTR and MRP on your own bills."],
    ],
    tools: ["pharma-margin-calculator"],
    features: ["ai-invoice-scanner", "inventory-management"],
  },
  {
    slug: "how-to-start-a-medical-store-in-india",
    title: "How to Start a Medical Store in India: Licences Checklist",
    description: "Checklist for opening a medical store in India: retail drug licence (Forms 20 and 21), registered pharmacist, premises, GST registration and local licences.",
    keywords: ["how to start a medical store in india", "drug licence for medical store", "pharmacy licence requirements india", "retail drug licence form 20 21", "medical shop licence"],
    category: "Starting a pharmacy",
    published: "2026-11-15",
    h1: "How to start a medical store in India: a licences checklist",
    lede: "Opening a medical store takes more paperwork than most shops. Here are the licences and registrations you will need, the order to get them in, and what to set up before your first sale.",
    body: [
      { note: "Requirements and fees vary by state and change over time. Use this as a checklist, and confirm the details with your State Drugs Control office before you apply." },
      { h2: "1. A registered pharmacist" },
      { p: "A retail drug licence is issued only if the sale of medicines will be carried out under the supervision of a pharmacist registered under the Pharmacy Act, 1948. Either you are one, or you employ one who will be present while the shop is open. Their registration certificate is part of the application." },
      { h2: "2. Suitable premises" },
      { p: "The drug controller inspects the premises before granting the licence. Commonly checked points include:" },
      { ul: [
        "Minimum floor area (commonly 10 square metres for a retail medical store, more if you also sell wholesale)",
        "Proof of ownership or a rent agreement",
        "Proper storage, including a refrigerator for medicines that must be kept cold",
        "A shop that is clean, dry and protected from direct sunlight",
      ] },
      { h2: "3. The retail drug licence" },
      { p: "Apply to your State Drugs Control office (most states accept online applications). Retail licences are granted in:" },
      { table: { caption: "Retail drug licences", head: ["Form", "Covers"], rows: [
        ["Form 20", "Retail sale of drugs other than those in Schedules C, C(1) and X"],
        ["Form 21", "Retail sale of drugs in Schedules C and C(1) (such as biologicals), excluding Schedule X"],
        ["Form 20-F", "Retail sale of Schedule X drugs, if you need to sell them"],
      ] } },
      { p: "Most medical stores hold both 20 and 21. Wholesale licences are separate (Forms 20B and 21B)." },
      { h2: "4. GST registration" },
      { p: "Register for GST if your turnover will cross the threshold for your state, or earlier if you want to claim input tax credit on purchases and issue tax invoices to clinics and hospitals. Distributors usually ask for your GSTIN and drug licence numbers before supplying." },
      { h2: "5. Local registrations" },
      { ul: [
        "Shop and establishment registration under your state's act",
        "Trade licence from the municipal body, where required",
        "Udyam registration (optional, but useful for MSME benefits)",
        "A current account in the shop's name for distributor payments",
      ] },
      { h2: "6. Before your first sale" },
      { ul: [
        "Open accounts with two or three distributors and agree their credit and return terms",
        "Set up your medicine master with HSN and GST rates (most medicines are 5% since September 2025; see the [HSN and GST finder](/tools/medicine-hsn-code-finder))",
        "Print your GSTIN and drug licence numbers on every bill",
        "Set up a Schedule H1 register (see our [guide to Schedule H, H1 and X records](/blog/schedule-h-h1-x-rules-pharmacy))",
        "Choose billing software that tracks batch and expiry from day one",
      ] },
      { note: "Starting fresh is the easiest time to set up software. [Medoro](/solutions/retail-pharmacy) starts at ₹999 a month for one store, with a 7-day free trial and no card needed." },
    ],
    faq: [
      ["Do I need to be a pharmacist to open a medical store?", "No, but the store needs a registered pharmacist who supervises sales and is present while it is open. Their registration is part of the drug licence application."],
      ["Which forms are needed for a retail drug licence?", "Retail licences are granted in Form 20 and Form 21, with Form 20-F for Schedule X drugs. Apply to your State Drugs Control office."],
      ["How much space do I need for a medical store?", "Commonly at least 10 square metres for a retail store, and more for a combined retail and wholesale business. Check your state's current requirement."],
      ["Is GST registration compulsory for a medical store?", "It depends on your turnover and your state's threshold, but most medical stores register so they can claim input tax credit and supply businesses."],
    ],
    tools: ["medicine-hsn-code-finder", "free-pharmacy-invoice-generator"],
    features: ["gst-billing", "schedule-h1-compliance"],
  },
  {
    slug: "choose-hospital-management-software-india",
    title: "How to Choose Hospital Management Software in India (2026)",
    description: "A practical buyer checklist for Indian hospitals evaluating HMS software: OPD/IPD, LIS/RIS integration, TPA billing, pharmacy sync, ABDM & on-premise hosting.",
    keywords: ["hospital management software india", "how to choose hms software", "hospital erp checklist india", "opd ipd hospital software"],
    category: "Hospitals & HMS",
    published: "2026-12-10",
    h1: "How to Choose Hospital Management Software (HMS) in India",
    lede: "Selecting hospital management software affects every nurse station, doctor desk, diagnostic counter and billing window for years. Instead of chasing long brochure feature lists, evaluate how an HMS actually handles daily patient bottlenecks, permissions and hosting control.",
    body: [
      { h2: "1. Unified UHID across OPD, IPD, laboratory and pharmacy" },
      { p: "Many nursing homes run separate tools for front-desk tokens, pathology reports and pharmacy bills. That forces staff to re-type patient names three times and leaves ward consumables unbilled at discharge. Look for a single UHID patient master tying OPD visits, LIS specimen labels, RIS worklists, [hospital pharmacy queues](/pharmaflow) and IPD running ledgers together." },
      { h2: "2. Granular permissions and tamper-evident audit trails" },
      { p: "Shared passwords across shifts hide who opened restricted clinical charts, altered lab values or issued high discounts. An enterprise [hospital management system](/hospital) should enforce role-based access (RBAC) plus hospital-unit scoping (ABAC) alongside append-only billing and chart audit logs." },
      { h2: "3. Real integration readiness vs brochure promises" },
      { p: "Ask vendors to distinguish what works today from planned roadmap items. Confirm analyzer protocols (HL7/ASTM), PACS/DICOM imaging links, GST/TPA billing breakups, and whether [ABDM M1–M3 workflows](/features/abdm-abha-integration) are tested in sandbox or require separate NHA facility onboarding." },
      { h2: "4. Cloud vs local hospital LAN hosting" },
      { p: "Hospitals with unstable internet or strict local data policies benefit from software that can run either hosted in the cloud or on-premise via Docker on the hospital network without locking clinical data inside proprietary formats. Always check whether the vendor allows full database exports in open formats." },
      { h2: "5. Procurement checklist before signing" },
      { ul: ["Verify OPD slot reservation prevents double bookings transactionally", "Confirm ward nursing stations post consumables straight to the active IPD bill", "Check role-based and hospital-unit ABAC controls across shifts", "Test whether patient notifications lock diagnostic reports behind OTP and UHID checks"] },
      { note: "Explore all 14 modules on [Medoro HMS](/hospital) or compare [solutions for hospitals & nursing homes](/solutions/hospitals)." },
    ],
    faq: [
      ["What is the most important module in hospital management software?", "Core clinical and revenue continuity depends on UHID registration linking OPD, LIS laboratory, IPD wards, pharmacy dispensing and billing without manual re-entry."],
      ["Should small nursing homes choose cloud or on-premise HMS?", "Both work well; cloud lowers server upkeep, while on-premise Docker deployment keeps clinical operations running on the hospital LAN even if broadband drops."],
      ["Does an HMS automatically include pharmacy queue management?", "Inside [Medoro HMS](/hospital), e-prescriptions flow directly into [Medoro PharmaFlow](/pharmaflow) for FEFO batch reservation and counter token display."],
    ],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    features: ["opd-ipd-management", "hospital-billing-tpa"],
  },
  {
    slug: "hospital-management-software-pricing-india",
    title: "Hospital Management Software Pricing Guide in India",
    description: "Understand what drives hospital HMS pricing in India: bed count, concurrent users, LIS analyzer links, WhatsApp API fees, cloud hosting vs on-premise setup.",
    keywords: ["hospital management software pricing india", "hms software cost", "clinic software pricing india", "on premise hms cost"],
    category: "Hospitals & HMS",
    published: "2026-12-11",
    h1: "Hospital Management Software Pricing in India: What Actually Drives Cost",
    lede: "Quotes for hospital software in India vary wildly because some vendors price by bed count, others by concurrent terminal, and many charge extra for lab analyzers, WhatsApp templates or multi-branch access. Here is how hospital owners can compare total cost over two or three years cleanly.",
    body: [
      { h2: "1. Setup & implementation vs recurring subscription" },
      { p: "Ask upfront what is one-time versus recurring. On-premise server setup, HL7/ASTM analyzer interfacing, tariff master imports, TPA rate card configuration and staff shift training often carry initial onboarding scope, whereas cloud hosting, security updates and support run monthly or annually." },
      { h2: "2. Hospital size, bed count and department scope" },
      { p: "A 15-doctor OPD polyclinic needs Doctor Desk, scheduling, [WhatsApp reminders](/features/whatsapp-appointment-automation) and billing, while a 150-bed multi-specialty hospital requires IPD wards, ICU beds, operating theatres, Blood Bank, TPA claims and [in-house pharmacy queues](/features/pharmaflow-queue-management). Separating modular clinical scope prevents paying for empty modules." },
      { h2: "3. Third-party pass-through fees to clarify" },
      { ul: ["Official Meta WhatsApp Cloud API conversation charges paid per template window", "SMS gateway DLT template registration and domestic carrier fees", "Payment gateway MDR on Razorpay or UPI checkout links", "Local Docker host hardware and encrypted offsite backups if running on-premise"] },
      { h2: "4. Sample commercial comparison criteria" },
      { table: { caption: "Key line items to confirm in any Indian HMS proposal", head: ["Cost Component", "Typical Billing Model", "Questions to Ask"], rows: [["Core OPD & IPD Software", "Monthly / Annual facility plan", "Are all concurrent nursing & reception users included?"], ["LIS / RIS Integrations", "One-time interface fee", "Which HL7/ASTM analyzers and PACS links are included?"], ["Pharmacy & GST Billing", "Bundled or add-on module", "Does it handle FEFO batches, Schedule H1 and GSTR-1/3B?"]] } },
      { note: "For standalone retail or hospital pharmacies, [Medoro Pharmacy plans](/pharmacy#pricing) start at ₹999/month. For hospitals & multi-unit groups, book a tailored [Medoro HMS walkthrough](/hospital)." },
    ],
    faq: [
      ["How much does hospital management software cost in India?", "Pricing depends on clinical scope, bed capacity and hosting mode. Standalone pharmacy counters start at ₹999/month on Medoro Pharmacy, while full multi-department HMS deployments are scoped to bed count, integrations and cloud vs on-premise setup."],
      ["Are WhatsApp appointment messages free inside HMS?", "Software workflows are included in the platform, while actual Meta WhatsApp Business Cloud API per-conversation charges depend on your Meta Business account tier."],
      ["Why avoid hidden per-terminal dealer markups?", "Transparent subscription or scoped facility agreements prevent surprise renewal spikes when adding new doctors or nursing stations."],
    ],
    tools: ["pharma-margin-calculator", "free-pharmacy-invoice-generator"],
    features: ["hospital-billing-tpa", "opd-ipd-management"],
  },
  {
    slug: "hospital-whatsapp-appointment-automation",
    title: "How Hospitals Automate Appointments & Reports on WhatsApp",
    description: "Learn how hospitals automate specialist slot booking, live OPD token updates, diagnostic test scheduling and OTP-protected lab report links on WhatsApp.",
    keywords: ["hospital whatsapp automation", "whatsapp doctor appointment booking", "whatsapp lab report delivery", "clinic whatsapp chatbot"],
    category: "Automation & AI",
    published: "2026-12-12",
    h1: "How Hospitals Automate Appointments, OPD Queues and Lab Reports on WhatsApp",
    lede: "Patients rarely want to download another hospital mobile app just to book a consultation or collect a blood test PDF. Using the official WhatsApp Business Cloud API lets hospitals move routine reception phone traffic onto a structured messaging workflow patients already check every day.",
    body: [
      { h2: "1. Real-time specialist slot locking (no double booking)" },
      { p: "Generic chatbot forms simply email a receptionist who still has to call the patient hours later. [Medoro Hospital Automation](/hospital/automation) queries live `DoctorSchedule` slots and reserves `OpdAppointment` tokens transactionally inside [Medoro HMS](/hospital), issuing a real token number immediately." },
      { h2: "2. Diagnostic test bookings & collection prep" },
      { p: "Patients schedule blood panels, X-Ray, ultrasound, CT or MRI visits directly from WhatsApp prompts and receive automated fasting or arrival instructions ahead of their scheduled time window." },
      { h2: "3. Live OPD queue visibility & reminders" },
      { p: "Waiting-hall crowding drops when outpatients see their active OPD token position and estimated consultation window on their phone before stepping into the lobby, reducing repeated calls to reception." },
      { h2: "4. Keeping patient reports private (never raw PDFs in chat)" },
      { p: "Posting raw diagnostic PDFs directly inside chat messages creates serious privacy exposure on shared family phones. Medoro sends only an expiring notification link requiring OTP + UHID verification before opening any clinical PDF. Receptionists can inspect delivery states and opt-out logs inside the hospital admin console without exposing personal chat histories." },
      { ul: ["Official Meta WhatsApp Business Cloud API with HMAC-SHA256 webhook checks", "Per-patient DPDP communication consent and instant STOP opt-out recording", "Zero medical test values or raw clinical files pasted in chat messages", "Multi-department support spanning consultations, pathology, radiology and pharmacy queues"] },
      { note: "Try the interactive smartphone workflow safely on [Medoro Hospital Automation](/hospital/automation)." },
    ],
    faq: [
      ["Does hospital WhatsApp automation work with official Meta Cloud API?", "Yes. Connected hospitals use official Meta WhatsApp Business Cloud API webhooks with HMAC-SHA256 verification, approved message templates and instant STOP opt-out logs."],
      ["Can patients book diagnostic tests as well as doctor visits?", "Yes. Both outpatient specialist appointments and pathology/radiology diagnostic slots are supported."],
      ["How are patient lab reports secured?", "Test results never appear inside WhatsApp message text; patients click an expiring link and verify OTP + UHID before viewing reports."],
    ],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    features: ["whatsapp-appointment-automation", "opd-ipd-management"],
  },
  {
    slug: "reduce-clinic-patient-no-shows",
    title: "How Indian Clinics & Diagnostic Centres Cut Patient No-Shows",
    description: "Practical ways OPD clinics and pathology labs reduce missed appointments using WhatsApp confirmations, timed reminders, token ETAs and self-reschedule links.",
    keywords: ["reduce patient no shows india", "clinic appointment reminders whatsapp", "opd queue management clinic", "diagnostic centre booking"],
    category: "Automation & AI",
    published: "2026-12-14",
    h1: "How Clinics and Diagnostic Centres Reduce Missed Appointments",
    lede: "Empty consultation slots and unattended fasting blood tests cost clinics both doctor hours and diagnostic capacity. Most missed visits aren't deliberate refusals — they happen because patients forget slots booked days earlier or lose patience waiting without queue visibility.",
    body: [
      { h2: "1. Send instant confirmation + timed reminders" },
      { p: "Automated booking confirmations followed by an evening-before and 2-hour pre-visit reminder give patients an easy prompt to confirm or reschedule early so vacant slots reopen cleanly for waiting patients." },
      { h2: "2. Give live queue ETAs instead of vague arrival windows" },
      { p: "When a consultant runs 40 minutes late due to an emergency, outpatients leave or give up. Sharing real-time token movement via [WhatsApp appointment automation](/features/whatsapp-appointment-automation) sets honest expectations and keeps waiting rooms calm." },
      { h2: "3. Prep instructions for fasting diagnostics" },
      { p: "Diagnostics centres lose morning slots when patients arrive having already eaten breakfast. Automated test-specific reminders confirm fasting windows, prior reports to carry and sample collection timing." },
      { h2: "4. Connect consultation directly to lab and pharmacy slots" },
      { p: "After seeing the doctor, letting patients schedule follow-up lab work or [medicine pickup slots](/pharmaflow) keeps their complete journey coordinated instead of walking out to scattered third-party shops. Over time, measuring missed-slot percentages by specialty helps clinic managers tune slot duration and buffer windows cleanly." },
      { ul: ["Print paper token slips at helpdesk kiosks for walk-in seniors without smartphones", "Track no-show rates and waiting durations by clinician or collection counter", "Respect STOP keywords and DPDP opt-in consent on every patient message", "Offer clear next-available reschedule links directly inside reminder templates"] },
      { note: "See how [Medoro for clinics](/solutions/clinics) and [diagnostic labs](/solutions/diagnostic-centres) streamline daily OPD flow." },
    ],
    faq: [
      ["How early should clinic reminders go out?", "Sending an instant confirmation at booking, one evening-before reminder and a 2-hour pre-slot check keeps attendance high without spamming patients."],
      ["Can patients opt out of WhatsApp reminders?", "Yes. Compliant WhatsApp Business templates honour STOP keywords and per-patient DPDP communication consent."],
      ["What if a walk-in patient has no smartphone?", "Helpdesk kiosks print paper token slips and tracking references so offline patients receive identical queue treatment."],
    ],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    features: ["whatsapp-appointment-automation", "pharmaflow-queue-management"],
  },
  {
    slug: "abdm-abha-integration-guide-hospitals",
    title: "ABDM & ABHA Integration Guide for Indian Hospitals & Pharmacies",
    description: "Clear breakdown of ABDM M1, M2 and M3 milestones: ABHA verification, Scan & Share OPD tokens, FHIR R4 health record sharing and facility onboarding.",
    keywords: ["abdm integration guide india", "abha health id hospital software", "scan and share abdm", "fhir r4 hip hiu india"],
    category: "Hospitals & HMS",
    published: "2026-12-15",
    h1: "ABDM and ABHA Integration Explained: M1, M2 and M3 for Hospitals",
    lede: "Ayushman Bharat Digital Mission (ABDM) interoperability is frequently misunderstood in hospital software buying. Understanding the difference between M1 identity, M2 HIP record pushing and M3 HIU consent-based viewing helps hospitals and pharmacies verify real technical readiness before procurement.",
    body: [
      { h2: "Milestone 1 (M1): ABHA Verification & Scan and Share" },
      { p: "M1 verifies a patient's 14-digit ABHA number or ABHA address at registration and speeds up crowded morning reception counters via QR-based Scan & Share OPD token pre-registration, capturing verified demographics without re-typing." },
      { h2: "Milestone 2 (M2): Health Information Provider (HIP) Linking" },
      { p: "M2 structures clinical encounters — OPD prescriptions, LIS pathology reports, vaccination records, wellness notes, invoices and discharge summaries — into standard FHIR R4 bundles linked cleanly to the patient's ABHA care context." },
      { h2: "Milestone 3 (M3): Health Information User (HIU) Consent" },
      { p: "With explicit time-bound patient consent approved inside their ABHA Personal Health Record app, authorized clinicians request and preview encrypted clinical history shared by linked external facilities. Every consent notice acknowledgement and fetch audit is persisted per facility so mixed hospital groups maintain strict tenant boundaries." },
      { h2: "Sandbox verification vs live NHA production onboarding" },
      { p: "Responsible software vendors verify gateway flows inside ABDM sandbox specifications first, with signed callback authentication and per-facility HFR/HPR tenant isolation. Going live on NHA production always requires each hospital or pharmacy to hold approved NHA HFR/HPR credentials, complete facility readiness reviews, and connect production gateway client keys cleanly. Explore [Medoro ABDM interoperability](/features/abdm-abha-integration)." },
      { ul: ["Verified M1 Scan & Share QR token serialization across reception desks", "Signed webhook callback authentication and per-tenant encrypted preview handling", "Explicit distinction between sandbox gateway validation and live NHA facility onboarding"] },
    ],
    faq: [
      ["Does using ABDM-ready software automatically link a hospital to live ABDM?", "No. The hospital must complete facility registration (HFR), healthcare professional IDs (HPR) and NHA production onboarding."],
      ["Which document format does ABDM require for clinical sharing?", "Structured FHIR R4 clinical documents (such as DiagnosticReport, Prescription and DischargeSummary bundles) rather than plain unindexed scans."],
      ["How does Medoro isolate ABDM records across facilities?", "Each tenant facility carries scoped gateway identifiers, callback validation and encrypted sandbox/production payload separation."],
    ],
    tools: ["medicine-hsn-code-finder", "free-pharmacy-invoice-generator"],
    features: ["abdm-abha-integration", "opd-ipd-management"],
  },
  {
    slug: "hospital-opd-ipd-pharmacy-integration",
    title: "Connecting Hospital OPD, Lab & Pharmacy Without Paper Slips",
    description: "How connecting Doctor Desk e-prescriptions, LIS lab orders and hospital pharmacy FEFO reservation removes counter queues and prescription errors.",
    keywords: ["hospital opd pharmacy integration", "e-prescription pharmacy flow", "medoro pharmaflow", "hospital dispensary management"],
    category: "Hospitals & HMS",
    published: "2026-12-16",
    h1: "Connecting Hospital OPD, Laboratory and Pharmacy Without Paper Slips",
    lede: "Inside busy hospitals, clinical efficiency breaks down at handoffs: handwritten OPD slips reach the pharmacy unreadable, laboratory tests get re-typed at phlebotomy, and patients crowd narrow dispensary windows waiting while staff pick strips shelf by shelf.",
    body: [
      { h2: "1. Electronic prescription handoff via guaranteed outbox" },
      { p: "Once a doctor signs an e-prescription in [Medoro HMS](/hospital) or an external FHIR R4 / HL7 v2 HMIS, a transactional outbox guarantees [PharmaFlow](/pharmaflow) receives the exact versioned order immediately. If the doctor later amends a dose, older un-dispensed drafts are marked superseded automatically." },
      { h2: "2. Scheduled collection vs standing in crowded lines" },
      { p: "After consultation, patients pick on their phone (or via helpdesk kiosk) whether to collect immediately, later today after diagnostic scans finish, or tomorrow — freeing pharmacists to verify allergies, duplicate ingredients and reserve FEFO batches before the patient arrives at the counter." },
      { h2: "3. Row-locked FEFO reservation & separate billing settlement" },
      { p: "Stock batches lock under row locks during preparation and deduct strictly once during dispensing, while Razorpay/UPI/cash payment settlement stays separate from counter handover. Waiting-hall TV boards display token numbers only, protecting patient privacy. Helpdesk staff can also look up UHIDs for walk-in seniors and print paper collection slips with queue links. Pharmacists simultaneously inspect allergy warnings, duplicate ingredients, controlled-drug registers and partial-supply approvals before verification." },
      { ul: ["Native inside Medoro HMS or standalone alongside existing HMIS", "Supports partial supply policy controls and substitution approvals", "Immutable audit trail across verification, billing and dispensing"] },
      { note: "Explore the live patient queue and WhatsApp collection booking demo on [Medoro PharmaFlow](/pharmaflow), or review [hospital pharmacy integration details](/features/pharmaflow-queue-management) for FHIR R4, HL7 v2 and on-premise Docker hospital deployments." },
    ],
    faq: [
      ["Can PharmaFlow work if our hospital already runs a different HMIS?", "Yes. PharmaFlow accepts signed e-prescriptions over REST JSON, FHIR R4 Bundles or HL7 v2 connectors."],
      ["How are amended prescriptions handled safely?", "Amendments increment the prescription version and automatically flag superseded un-dispensed orders so old doses are never handed out."],
      ["How does FEFO stock reservation prevent counter stockouts?", "Preparation locks earliest-expiring batches row-by-row so two counters never promise the same final strip."],
    ],
    tools: ["pharma-margin-calculator", "free-pharmacy-invoice-generator"],
    features: ["pharmaflow-queue-management", "expiry-management"],
  },
  {
    slug: "cloud-vs-offline-pharmacy-software",
    title: "Cloud vs Offline Pharmacy Software: What Happens When Internet Drops",
    description: "Compare pure cloud, pure desktop and hybrid offline-capable pharmacy software in India: backups, mobile owner view, GST continuity and billing speed.",
    keywords: ["cloud vs offline pharmacy software", "offline pharmacy billing software india", "hybrid pharmacy software", "medical store backup software"],
    category: "Software",
    published: "2026-12-18",
    h1: "Cloud vs Offline Pharmacy Software: What Happens When the Internet Drops",
    lede: "Chemist shops hesitate to move off legacy desktop PCs for one practical reason: during evening rush at 7:30 PM, nobody wants a dropped broadband cable to halt counter billing. Fortunately, modern pharmacy software no longer forces a compromise between owner phone visibility and offline resilience.",
    body: [
      { h2: "1. Pure desktop software risks and limits" },
      { p: "Single-PC legacy packages keep running without internet, yet leave owners blind when away from the store, complicate multi-branch stock transfers, and put years of GST invoices at risk whenever someone forgets pen-drive backups." },
      { h2: "2. Pure browser-only cloud software limits" },
      { p: "Browser-only SaaS stops cold the second local broadband drops unless counters maintain a local sync layer or offline fallback. In high-volume Indian markets, even a twenty-minute fibre cut creates long counter lines and unbilled handwritten slips." },
      { h2: "3. Hybrid architecture: local billing + cloud sync + Google Drive backups" },
      { p: "[Medoro Pharmacy](/pharmacy) runs in Chrome across devices AND offers a desktop app for Windows, macOS and Linux. Installed counters keep billing during internet outages over the shop network and sync bills automatically once connectivity returns — while daily backups encrypt before leaving your computer and upload straight to your own Google Drive." },
      { table: { caption: "Comparing deployment models for Indian pharmacies", head: ["Capability", "Legacy Desktop PC", "Medoro Hybrid Cloud + Desktop"], rows: [["Internet outage billing", "Yes", "Yes (installed counters sync on reconnect)"], ["Owner sales on mobile", "Usually no or paid add-on", "Included live across stores"], ["Encrypted backups", "Manual pen drive", "Automated daily to your own Google Drive"]] } },
      { note: "Compare [Medoro vs Marg ERP](/compare/marg-erp-alternative) or try [Medoro medical billing SaaS](/medical-billing-saas) free for 7 days." },
    ],
    faq: [
      ["Can installed Medoro counters keep billing when broadband is down?", "Yes. On the Professional plan and above, installed counters keep billing on the local network and sync once the connection returns."],
      ["Where do backups live when using cloud or hybrid pharmacy software?", "Medoro encrypts daily backups with a recovery key only the pharmacy holds and uploads them to the store's own Google Drive."],
      ["Can owners check store sales from their mobile phone?", "Yes. Every synced sale, margin, due and expiry alert updates the owner's mobile view."],
    ],
    tools: ["free-pharmacy-invoice-generator", "pharma-margin-calculator"],
    features: ["gst-billing", "inventory-management"],
  },
  {
    slug: "medical-value-travel-india-cost-guide",
    title: "Planning Medical Treatment in India: Transparent Cost & Care Guide",
    description: "How international patients compare verified Indian NABH/JCI hospitals, separate medical from travel expenses and manage e-Medical visas and recovery.",
    keywords: ["medical treatment cost india", "medical tourism india guide", "nabh jci hospital verification india", "medoro globalcare ai"],
    category: "Automation & AI",
    published: "2026-12-20",
    h1: "Planning Medical Treatment in India: Transparent Cost & Hospital Guide",
    lede: "International patients seeking cardiac surgery, orthopaedics, oncology or neurology in India often struggle with opaque bundle quotes and scattered travel coordination. Separating indicative medical bands from non-medical travel expenses — and verifying hospital accreditation before sharing records — brings clarity from day one.",
    body: [
      { h2: "1. Separate medical treatment bands from travel & stay costs" },
      { p: "A realistic budget must separate surgeon charges, pre-op diagnostics and inpatient bed tiers from round-trip airfare, attendant accommodation, meals, airport transfers, e-Medical and Attendant visa estimates, medical interpreter support and post-treatment recovery stays. Test multi-currency estimates freely on [MEDORO GlobalCare AI](/globalcare) without registering." },
      { h2: "2. Always verify NABH / JCI status and DPDP consent gates" },
      { p: "Clinical reports should never be broadcast indiscriminately to unverified brokers. Consent-gated triage ensures uploaded files are structured cleanly (marked AI-extracted until clinician review) and shared solely with verified NABH/JCI partner hospitals for doctor evaluation and formal itemized quotations." },
      { h2: "3. Plan post-discharge recovery before flying home" },
      { p: "Confirm discharge medication summaries, wound check-in schedules and structured post-return recovery follow-ups before departing India so your local physician receives full clinical continuity. International coordinators track airport arrival pickups, proximity guest houses and e-Medical visa invitation references cleanly inside one portal." },
      { ul: ["Compare Standard vs Balanced vs Premium stay scenarios in USD, INR, KES, BDT or EUR", "Export downloadable indicative PDF budgets before submitting enquiries", "Never mistake indicative specialty estimates for binding hospital clinical quotes", "Track e-Medical visa invitations, airport transfers, proximity hotels and recovery check-ins in one tenant-isolated workspace"] },
      { note: "Calculate an instant, no-login estimate in your currency on [MEDORO GlobalCare AI](/globalcare)." },
    ],
    faq: [
      ["Can international patients estimate India treatment and travel budgets without registering?", "Yes. Anyone can estimate medical and non-medical travel expenses and export an indicative PDF on [GlobalCare AI](/globalcare) with zero registration."],
      ["Does GlobalCare AI replace doctor opinions?", "No. AI only structures uploaded reports for human clinicians; verified hospital specialists issue every diagnosis and formal quotation."],
      ["Can medical tourism facilitators run their own portal on GlobalCare AI?", "Yes. Third-party medical value travel operators can run isolated multi-tenant portals alongside MEDORO direct coordination."],
    ],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    features: ["opd-ipd-management", "abdm-abha-integration"],
  },
  {
    slug: "how-to-choose-pharmacy-billing-software-india",
    title: "Pharmacy Billing Software in India: Buying Guide & Checklist",
    description: "Complete checklist for choosing pharmacy billing software in India: FEFO batch picking, loose tablet math, GSTR-1/3B, Schedule H1, offline mode & cost.",
    keywords: ["pharmacy billing software india", "medical store billing software", "chemist pos software india", "pharmacy software buying guide"],
    category: "Software",
    published: "2026-12-22",
    h1: "How to Choose Pharmacy Billing Software in India (Complete Buying Guide)",
    lede: "Generic retail POS apps break quickly inside an Indian chemist shop. Between loose tablet calculations, overlapping medicine batches, 30-to-180 day expiry windows, Schedule H1 registers and GST returns, medical stores need software designed specifically for pharmaceutical workflows.",
    body: [
      { h2: "1. Speed at the counter without picking the wrong batch" },
      { p: "During peak evening hours, cashiers cannot afford to hunt through menus with a mouse. Look for keyboard-first search by brand name, salt composition or barcode on [Medoro Pharmacy Billing](/pharmacy-billing-software) that automatically selects the earliest-expiring sellable batch (FEFO) while blocking expired, quarantined or recalled stock on the server." },
      { h2: "2. Fractional strip sales and Schedule H1 / NDPS compliance" },
      { p: "Indian pharmacies routinely dispense loose tablets from strips while keeping stock accurate to the unit. Simultaneously, Schedule H and H1 antibiotics require capturing prescriber and patient details at billing so the Drug Inspector register stays audit-ready without manual rewriting." },
      { h2: "3. Supplier e-bill import, Google Drive backup & GST accuracy" },
      { p: "Typing 100-line wholesaler invoices manually wastes hours every week and causes rate discrepancies. Use automated CSV/Excel distributor bill mapping and PDF scanning on [Medoro Features](/features/ai-invoice-scanner), paired with MRP-inclusive CGST/SGST/IGST splits ready for monthly GSTR-1 and GSTR-3B filing, daily encrypted Google Drive backups, and Tally exports. Check transparent pricing from ₹999/month or evaluate [Medoro vs Marg ERP](/compare/marg-erp-alternative) and [Medoro vs eVitalRx](/compare/evitalrx-alternative)." },
      { ul: ["Verify loose-tablet pricing and automatic unit inventory deduction", "Confirm server-enforced expiry lock and batch recall quarantine", "Test offline continuity if broadband connectivity drops during rush hours", "Demand transparent GST-inclusive pricing and full CSV/Excel data portability"] },
      { note: "Test counter speed yourself with a 7-day free trial or live sample demo on [Medoro Pharmacy](/pharmacy)." },
    ],
    faq: [
      ["What is the best price range for cloud pharmacy billing software in India?", "Single-store cloud pharmacy plans typically start around ₹999/month including GST (Starter), scaling to ₹2,499/month for offline sync/AI bill scanning and ₹4,499/month for multi-branch setups."],
      ["Can Medoro calculate PTR, PTS and retail margins automatically?", "Yes. Try the free online [Pharma Margin Calculator](/tools/pharma-margin-calculator) or import distributor invoices directly inside the app."],
      ["Does pharmacy billing software require internet at all times?", "Not if it supports local offline mode. On Medoro Professional and Multi-branch, shop counters continue billing during broadband outages and sync automatically once online."],
    ],
    tools: ["pharma-margin-calculator", "free-pharmacy-invoice-generator"],
    features: ["gst-billing", "expiry-management", "schedule-h1-compliance"],
  },
  {
    slug: "top-hospital-management-software-features-india",
    title: "Hospital Management Software India: 10 Essential HMS Features",
    description: "Evaluate hospital management software in India: UHID, OPD queues, IPD/ICU, LIS lab, Radiology, integrated pharmacy, TPA insurance, ABDM & on-premise sync.",
    keywords: ["hospital management software india", "best hms software india", "hospital erp features", "opd ipd lis software india"],
    category: "Hospitals & HMS",
    published: "2026-12-22",
    h1: "10 Essential Features of Hospital Management Software (HMS) in India",
    lede: "A modern Indian multi-specialty hospital, nursing home or diagnostic chain cannot run efficiently if reception, OPD doctors, pathology labs, radiology, inpatient wards and the hospital pharmacy operate in disconnected silos.",
    body: [
      { h2: "Unified clinical workflows from UHID to discharge" },
      { p: "Every patient visit should tie back to a single Unique Health ID (UHID) inside [Medoro HMS](/hospital) so receptionists, doctors, lab technicians and pharmacists never re-enter patient demographics twice. When a doctor completes SOAP notes, records ICD-10 diagnosis codes and signs an e-prescription at the Doctor Desk, pathology orders route straight to phlebotomy with barcode specimen tracking and prescriptions reach [Medoro PharmaFlow](/pharmaflow) without handwritten paper slips or counter delays." },
      { h2: "Inpatient beds, ICU charts, TPA claims & patient communication" },
      { p: "Beyond OPD queues, hospitals depend on live bed occupancy across general wards, private rooms, day-care beds and ICU critical care units, nursing medication administration records (MAR), OT surgical checklists, itemized IPD package billing, and clean Third-Party Administrator (TPA) insurance documentation. Pairing your HMS with [Hospital WhatsApp Automation](/hospital/automation) eliminates front-desk telephone bottlenecks by handling appointments, live token alerts, appointment reminders and encrypted diagnostic report delivery automatically for outpatients across multiple hospital branches." },
      { h2: "3. Security, ABAC access control & on-premise hybrid sync" },
      { p: "Clinical data requires hospital-scoped permissions, break-glass audit trails and resilient local uptime when broadband drops. Look for an evaluation checklist covering all core areas before finalizing deployment:" },
      { ol: ["Central UHID master with controlled duplicate patient merge queues", "Live OPD queue tokens synced to waiting-room displays and WhatsApp", "Doctor Desk with ICD-10 coding and versioned e-prescriptions", "Barcoded LIS pathology and RIS/PACS radiology workflow", "Native FEFO Hospital Pharmacy and IPD ward indents", "Split self-pay and corporate/TPA insurance claim ledgers", "ABAC 49-permission security and audit logs", "Hybrid cloud or on-premise hospital LAN Docker deployment"] },
      { note: "Explore clinical workflows and hospital solutions on [Medoro Hospitals](/solutions/hospitals)." },
    ],
    faq: [
      ["Can small nursing homes and 50-to-300+ bed hospitals use the same HMS architecture?", "Yes. Modular workflows allow smaller clinics and nursing homes to start with UHID, OPD, Lab and Pharmacy while scaling cleanly into IPD wards, OT, Blood Bank and TPA insurance."],
      ["Can an HMS run inside the hospital LAN if internet goes down?", "Yes. Hybrid on-premise Docker deployments keep reception, wards, pathology and pharmacy counters online inside the local hospital network with automatic sync."],
      ["Does Medoro connect hospital pharmacies to external HMIS systems?", "Yes. Medoro PharmaFlow accepts signed e-prescriptions via REST, FHIR R4 Bundles, and HL7 v2 connectors."],
    ],
    tools: ["medicine-hsn-code-finder", "free-pharmacy-invoice-generator"],
    features: ["opd-ipd-management", "hospital-billing-tpa", "abdm-abha-integration"],
  },
  {
    slug: "hospital-tpa-billing-opd-pharmacy-guide",
    title: "Hospital OPD, IPD, Lab & TPA Billing Integration Guide",
    description: "Stop revenue leakage across hospital departments by connecting OPD orders, LIS lab verification, IPD ward packages, pharmacy FEFO stock and TPA billing.",
    keywords: ["hospital tpa billing software", "hospital revenue cycle management india", "opd ipd pharmacy integration", "hospital billing software"],
    category: "Hospitals & HMS",
    published: "2026-12-22",
    h1: "Connecting Hospital OPD, IPD, Lab & TPA Billing Without Revenue Leaks",
    lede: "Manual charge sheets, unrecorded bedside consumables and disconnected pharmacy software cost Indian hospitals measurable revenue on every admission. Integrating clinical actions directly with centralized billing seals those gaps automatically.",
    body: [
      { h2: "Why unlinked departments lose billable items" },
      { p: "When lab tests, imaging studies and ward nursing indents rely on paper slips or manual re-entry at the billing counter, forgotten charges pile up right before discharge and create awkward disputes with families. Inside [Hospital Billing & TPA Claims](/features/hospital-billing-tpa), completed diagnostics, bedside consumables, procedure checklists and IPD pharmacy dispatches post cleanly to the active patient encounter ledger in real time as verified events." },
      { h2: "Split patient vs TPA payer accountability cleanly" },
      { p: "Corporate tie-ups, cashless insurance panels and Ayushman Bharat packages require clear separation between covered tariff items, deductibles, non-payable pharmacy consumables and patient co-pay amounts. Role-based approval rules prevent unauthorized discounts or silent write-offs while preserving an immutable audit log for internal finance reviews and external insurer settlements." },
      { h2: "3. Core controls to demand in your hospital billing stack" },
      { p: "Every hospital finance controller should verify automated department-to-ledger posting rules, strict FEFO pharmacy batch locks, configurable patient co-pay breakdowns, cashless insurance panel settlements, corporate tariff schedules and role-scoped refund audit logs before going live across outpatient clinics, inpatient wards, operating theatres and central billing counters." },
      { ul: ["Auto-post diagnostic and procedure charges upon verified clinical completion", "Sync nursing medication indents directly with batch-locked [Hospital Pharmacy](/solutions/hospital-pharmacy) stock", "Separate TPA insurance coverage splits from self-pay patient balances", "Review daily collection, concession and overdue insurer ageing reports"] },
      { note: "Book a live hospital finance walkthrough on [Medoro HMS](/hospital)." },
    ],
    faq: [
      ["How does integrated billing prevent discharge delays?", "Because lab results, pharmacy issues and ward bed days accumulate continuously in the patient ledger, final itemized bills are ready to verify within minutes of doctor discharge sign-off."],
      ["Does billing sync GST for hospital pharmacy items accurately?", "Yes. Non-exempt drugs and surgical consumables maintain HSN and CGST/SGST tax splits automatically while hospital consultation tariffs follow configured tax rules."],
      ["Can finance teams enforce discount and refund approvals?", "Yes. Server-side permissions restrict discounts, concessions and billing adjustments to authorized manager roles with full audit trail logging."],
    ],
    tools: ["pharma-margin-calculator", "medicine-hsn-code-finder"],
    features: ["hospital-billing-tpa", "opd-ipd-management"],
  },
];

/** Newest first. */
export const POSTS_BY_DATE = [...POSTS].sort((a, b) => (b.updated ?? b.published).localeCompare(a.updated ?? a.published) || a.title.localeCompare(b.title));
export const postBySlug = (slug: string) => POSTS.find((p) => p.slug === slug);

/** Plain text of an article's body, for word counts and reading time. */
export function postText(p: Post): string {
  const strip = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "");
  return [p.lede, ...p.body.flatMap((b) => {
    if ("p" in b) return [b.p];
    if ("note" in b) return [b.note];
    if ("h2" in b) return [b.h2];
    if ("h3" in b) return [b.h3];
    if ("ul" in b) return b.ul;
    if ("ol" in b) return b.ol;
    return [b.table.caption, ...b.table.head, ...b.table.rows.flat()];
  })].map(strip).join(" ");
}
/** "2026-11-15" → "15 November 2026". */
export const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const wordCount = (p: Post) => postText(p).split(/\s+/).filter(Boolean).length;
export const readingMinutes = (p: Post) => Math.max(1, Math.round(wordCount(p) / 200));

/** Internal links inside an article body, for tests. */
export const postLinks = (p: Post) => [...JSON.stringify(p.body).matchAll(/\]\((\/[^)]*)\)/g)].map((m) => m[1]);

/** Articles that mention a tool or feature, for "related reading" on those pages. */
export const postsForTool = (slug: ToolSlug) => POSTS_BY_DATE.filter((p) => p.tools.includes(slug));
export const postsForFeature = (slug: string) => POSTS_BY_DATE.filter((p) => p.features.includes(slug));
