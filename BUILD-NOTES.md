## v0.12.8.2 - the buyer list shows everyone who matches

- The buyer list on a new order shows the first eight matches instead of six, so a short contacts list shows everyone, and says so when there are more to narrow down.

## v0.12.8.1 - the person's record shows what they bought

- A contact's record now lists their merch orders under what they are attached to: date, status and what they paid. Tapping one goes to Orders.
- The empty line there says agreements, vehicles and orders appear as they are added, and now that is true of orders.

## v0.12.8.0 - a merch buyer is its own kind of person

- The buyer on a new order is now a person the app knows: search the ones already on the books, or type a new name and the order saves them.
- A buyer made by an order is a Merch customer, with that label only. Customer stays his to give, and an order never gives it.
- When the buyer already exists (say a storage customer buying a shirt), the order attaches to that one record and adds the Merch customer label. Their other roles are untouched, so one person stays one person.
- The Contacts filter gains a Merch customer chip, so the people who bought a shirt can be found as their own kind. Filtering by Customer still shows business customers only.
- Bay and storage agreement pickers still list people who hold a storage customer record, so a merch buyer never appears there.
- Searching with the Merch customer chip on finds a buyer by name, phone or email, the same search the rest of Contacts uses.
- An order opens the buyer it was sold to: the order's sheet has a Buyer row that goes straight to that person's record.

## v0.12.7.0 - find the right person in any picker

- Every place a person is chosen now has the same filter: a search box (name, phone or email) and role chips (Anyone, Customer, Supplier, Sponsor, Member, Contractor).
- It is on the Contacts list, on the customer list when putting someone in a bay, and on the customer picker when writing a storage agreement.
- One filter component, used by all of them, so they cannot drift apart.
## v0.12.6.0 - say what a contact is when you add them

- Adding or editing a contact now has a "What are they?" row of chips: Customer, Supplier, Sponsor, Member, Contractor. Tick as many as apply, at creation or later.
- Sponsor is a role in its own right now, alongside the ones his spec listed.
- The app still works roles out for itself from what a contact is attached to (storage customer, vehicle owner, merch customer). Those show on the contact as plain labels under "The app also has them as", never as tick boxes, so unticking a chip can never quietly detach someone from a live agreement.
- Unticking Customer on someone who holds a live storage agreement says so: they stay a customer here. The agreement is untouched.
- Everyone already billed for a space now carries the Customer role too, so the list reads the way he describes people.
## v0.12.5.0 - closed sections have air between them

- With every section closed, the three tinted header cards sat edge to edge and read as one continuous bar. Each section now stands on its own card with a gap between it and the next, and a gap between a header and the rows it opens.
- The header tint and the status chips are unchanged.
## v0.12.4.0 - the section headers go back to how they were, with one tint

- v0.12.3.0 restyled the Shed, Outside and Workshop headers into small capitals with a turning chevron. That was more than he asked for. They are back to exactly the card row they were: the name, the space count, "Show" or "Showing", and the chevron.
- The only change left on them is a tint on that card, so a category bar reads differently from the bay rows underneath it. No new colours, no new type.
- The status chips from v0.12.3.0 stay: green Available, red Occupied, amber Marked occupied, in the same colours the storage ledger uses.
## v0.12.3.0 - a space tells you its state at a glance

- Every bay row now carries its state in colour, in the same chips the storage ledger uses: green Available, red Occupied, amber Marked occupied. A name in the sub line tells you who or what is in it.
- The same chips run through the space pickers on Bays and Vehicle storage, so a taken space reads red, a free one green, and one he marked by hand amber, wherever spaces are listed.
- Workshop's "Bays in use" and the Bay Management row show how many are free in green, or Full in red.
- No new colours: green, amber and red are the app's existing status set.
- Section headers on Bays and Vehicle storage now read as headers: small capitals, a heavier weight, the space count, and a chevron that turns when the section opens. They no longer look like just another bay row.
## v0.12.2.0 - a folded section folds back up

- Tapping the open section on Bays or on Vehicle storage closes it. Before this a section could be opened and then never shut.
- Opening one section closes the others, on both screens. There is now a single folded-section behaviour in the app instead of a copy per screen, so this cannot come back one screen at a time.
- No other screen in the app has a section that folds.
## v0.12.1.0 - a space shows only what he put in it

- The bay board no longer carries an owner that was guessed from linked records. A space held by a vehicle names the vehicle and nothing else; a space held by a customer names the customer and nothing else. No owner is inferred for a vehicle, and no vehicle is inferred for a customer.
- The space picker in Vehicle storage now sees a space held by a vehicle, says "that vehicle is in this space", and will not offer it to a customer. Before this it offered the space and the database refused it.
- Workshop's "Bays in use" counted only bays with a vehicle in them, so a paying customer's bay read as free. It counts both now.
## v0.12.0.0 - stage 1: one record per person (contacts)

- Contacts are now the master record for people. A person is created once and can hold several roles at the same time: member, storage customer, vehicle owner, merch customer, supplier, contractor. Nothing is copied between the old tables, they point at the contact instead.
- The six storage customers and the six storage-ledger people are now one record each. The pairs, by exact name: Braydon, Chad, Danesh, Deakyn, Robert, Scott, each one storage customer and one ledger person on a single contact. Olly is on a contact as the member. Nothing was merged that was not the same person: the deleted duplicate of Chad keeps its own history row. Accounts, suppliers, orders and vehicles link to contacts as they are used.
- New Contacts screen under More: search by name, phone or email, open a person to see every role and everything they are attached to (their space, their rate, their vehicles, what they owe), edit their details in one place, and archive instead of deleting. Editing a name changes it everywhere, because everything points at this record.
- Adding a contact checks for an existing one first and offers it, rather than making a second record of the same person.
- Bays: a space is now held by a customer or by a vehicle. Either one alone is a complete answer and the app never asks for the other. Tap a space, choose "A customer" or "A vehicle", and the space takes whichever you picked. A vehicle holding a space raises no charge and needs no customer. Taking it out clears the space and the vehicle's location together.
- The bay board reads one occupancy record per space, so a vehicle can never be a second, disagreeing source of truth for the same bay.
- Nothing was deleted. Every old table keeps its rows, its ids and its foreign keys, and the storage ledger, receipts and Home are untouched.
## v0.11.12.0 - the last two dates that were still written the machine's way

- Settings' "Tracking starts" and a member's "Joined" now read dd/mm/yyyy like every other date in the app, instead of 2027-01-04.
- Nothing else changed.
## v0.11.11.0 - the week's storage list sits on the home page

- Home now carries the same this-week list the rent screen has: every customer in the week, their rate and what they have paid, what is still owing, and their status chip in the same colour the rent screen uses - green paid, amber part paid or due, red overdue. Tapping a name opens that person's ledger.
- The list is the rent screen's own data, read the same way, so the two screens can never disagree.
- The week's storage rows are brought up to date when Home opens, so a week that has not been opened on the rent screen yet still shows everyone it should.
## v0.11.10.0 - every date reads dd/mm/yyyy, whatever the phone is set to

- Date fields now show the date the way he writes it - 13/12/2026 - on every screen, in every language setting. The phone's own calendar still opens on a tap and still does the picking; it just no longer decides how the date is written on the field. An empty date shows dd/mm/yyyy in grey instead of a blank box.
- That includes the receipt batch screen, so a pile confirmed on a phone set to month-first shows 13/12/2026 rather than 12/13/2026.
## v0.11.9.0 - a pile of receipts in one go, one screen to confirm

- "Snap a pile" keeps the camera coming back for the next docket until he taps Done, so a stack of receipts is one session rather than one flow each. Upload still takes several photos from the library at once.
- Every receipt is read as it arrives, in the background, while he keeps shooting.
- One screen at the end lists the whole pile: the shop, amount, date and GST for each, with only the fields the reader could not stand behind asking for attention ("GST - not read, check the docket"). He can fix any field, skip one, pick an account and a category for the lot, and file them all in one tap.
- Filing refuses a receipt with no amount or no date rather than filing it as today or as zero, and says how many are waiting.
- What is filed, what was skipped and what failed is reported on the screen afterwards.
## v0.11.8.0 - the receipt reader reads the docket, and says what it could not read

- The date now comes from the transaction line - the line carrying a time of day, usually with a weekday in front of it. A number that merely looks like a date elsewhere on the paper is ignored, and when the print is too damaged to read the year, the year is the most recent one in which that day and month had already happened. It never defaults to today.
- A faded docket prints 13/12/2026 as "$3/12/202s". The reader now repairs those digit confusions inside a date token only, which is how this receipt reads as 13/12/2026 instead of 1 January.
- The shop is scored against the known retailers rather than guessed: "ZURININGS" and ": NNINGS" both read as Bunnings, and a line that is only logo debris is dropped. A blank supplier beats a wrong one, so the "longest line near the top" guess is gone, and the ABN under the header is used when the logo is unreadable.
- GST is only ever the figure printed on the GST line, including when the docket prints it as 6ST or G5T, and including when the figure lands on the line beneath the label. It is never defaulted to zero: if nothing is legible the field says it was not read.
- Each field says for itself when it is a guess: the sheet labels exactly the fields the reader could not stand behind ("GST included (AUD) - not read, check the docket") instead of one confidence line for the whole sheet.
- The same photo added twice is now one receipt: a photo is identified by its own bytes, and a repeat says it is already in the pile instead of making a second row.
- Rows in To sort show the receipt's own date once it is read, and a read that failed says "Couldn't read this - tap to type it in" rather than sitting there as an unread receipt with no way forward.
- Filing refuses a blank date instead of quietly filing it as today.
## v0.11.7.0 - a bay is assigned to a customer, not a vehicle

- Tapping a space on the Bays screen now asks which customer is in it, and lists every customer with where they are now: "In this space", "In Bay 3", or "No space yet". One tap puts them there, and the customer moves out of wherever they were.
- It reads the same customer list and the same free/occupied rule as the space picker, so the two screens can never disagree.
- A customer with no agreement yet says so rather than being assignable to nothing: the agreement is what carries the space.
- "Take them out of this space" clears it, and the area status is still there for a bay he wants marked occupied without a customer.
- The bay list itself shows the customer's name instead of a vehicle, with "no charge" beside the ones who do not pay.
## v0.11.6.0 - the space sections fold away

- Shed and Outside are folded shut until he taps one, and only one is open at a time: tapping Shed shows the bays, tapping Outside swaps to the outside spots. Each section shows how many spaces it holds and how many are free, so the screen opens as two lines instead of a list of ten bays.
- The same on the Bays screen, with its Workshop section folded too.
## v0.11.5.0 - spaces are grouped into the shed and outside

- Every place a space is listed now has two sections: Shed (Bays 1-6) and Outside (Outside 1-4). The space picker, the "where" choice when creating an agreement, and the Bays screen all group them that way, and the Bays screen keeps its workshop furniture in its own section.
## v0.11.4.0 - a bay with a car in it does not read as free

- A bay he marked occupied by hand now says "Occupied, no customer assigned yet" in the space list instead of "Free", so the picker cannot tell him a bay is empty when he knows a car is in it. He can still put a customer there in one tap.
## v0.11.3.0 - a space can be ours, not paid for

- Some bays hold the crew's own cars. An assignment now carries whether it is paid for: set "Receives payment" to No and the bay still shows as taken, but no weekly charge is raised and it never counts as storage income.
- The toggle is part of the assignment, not a hidden setting: it sits in the agreement form and again at the top of the space list, so putting someone in a bay and deciding whether they pay happen in the same place.
- A no-charge agreement reads "No charge" wherever the weekly rate would be, so it can't be mistaken for a paying customer.
- The weekly income tile counts only the agreements that pay.
## v0.11.2.0 - a storage space is a bay or an outside spot

- The space list offers only places a customer's vehicle can actually sit: the bays and the outside spots. Tyre racks, parts storage and the two benches are workshop furniture, not customer spaces, so they no longer appear when he is putting someone in a space. Nothing was deleted - those areas still exist for the workshop.
- Outside storage is four spaces now, Outside 1 to Outside 4, because he has four outside bays. The one he had marked occupied became Outside 1 and kept its mark; the other three are free.
## v0.11.1.0 - the app says storage, not rent

- The words follow the thing he actually does. Home reads Storage outstanding and Storage due; Finance's button and the quick add say Record storage payment; the weekly screen is the Storage ledger; people are customers; settings are Storage rules and the first billed week.
- The stale "Rent tracking starts 28 Dec 2026" line is gone. Weeks run Monday to Sunday and the first billed week is the one the settings name.
- A voided week no longer appears as money owed anywhere, so the app cannot show "$0.00 owing" next to "$450.00 expected" again.
## v0.11.0.0 - storage customers you can delete, put in a space, and link to the ledger

- A storage customer or agreement can be deleted from the app. It asks first, keeps the record, and gives him an undo; undo puts back everything the delete took, including the agreements that went with a customer. Nothing is destroyed and nothing is hidden behind an admin screen.
- Tap an agreement (or a customer, then one of their agreements) to say which bay or area they are in. The list shows every space with who is already in it, and a space takes one customer at a time. The area's own status follows, so the bay board and the ledger agree.
- A customer can be linked to the person the weekly billing already knows. Linking does not copy anything: the weeks, payments and owing stay on the ledger, and the customer row shows what that person owes. Linking creates the storage agreements that bill their open rates.
- Weeks still run Monday to Sunday. A tracking start that lands mid-week now snaps to that week's Monday instead of shifting the whole grid off Monday.
- Deleting a customer leaves whatever they owe on the ledger; that money does not disappear with the record.
## v0.10.9.0 - a payment that covers days pays those days, including weeks not yet created

- The covered days now create the weeks they hold before the money is put on them. Weeks only exist up to the current one, so a payment reaching past it used to count fewer weeks than the days held and leave the difference as credit while the covered weeks stayed unpaid. It now pays every week inside the days he chose.
- The covered days are stored on the payment, so undoing a deleted payment puts the money back on the same weeks it was on rather than on whatever happens to be oldest by then.
- The database does the week creation itself, so a payment recorded any other way (a rent income transaction in Finance, a script) lands on the same weeks.
- Nothing changes for a payment with no covered days: it still goes to the oldest unpaid week first.
## v0.10.8.1 - the brand accent setting is gone

- Brand accent is no longer a row on More, a row in Settings, or a field in the Settings editor. It was one colour the app derived every button and highlight from, and the only thing changing it ever did on the dark theme was turn the primary button grey. The colour is fixed at #111111 now and the app derives its accents from that exactly as before, so nothing looks different.
- The value is still a column in the database and the app no longer reads or writes it; nothing else was touched.
## v0.10.8.0 - purchase approvals load again, and a save button that shows it is ready

- Purchase approvals was failing with "Could not find a relationship between 'purchases' and 'v_purchase_votes'". The page asked the database for the vote counts inside the purchases query, which only works while the server can guess a link between the two - and it cannot for a grouped view, so the page died the moment the database's schema cache was rebuilt (it was rebuilt today by the privacy migration). The counts are now a second plain read joined in the app, so the list loads and the approval flow itself is untouched: proposing, voting, approving and rejecting all still go through the same calls.
- The APP rows on More (Settings, Appearance, Brand accent, Notifications, Version) are one card again. Settings had been split into its own one-row card, which butted it against the card below and left the two top rows with tighter spacing than every other list in the app.
- Bank import reads any bank's CSV, not one bank's layout. The header row decides which column is which when the file has one (date, description, amount, or separate debit and credit columns, balance ignored); with no header it reads date, amount, description or date, description, amount. Dates can be dd/mm/yyyy, dd/mm/yy or yyyy-mm-dd, amounts can be signed, in parentheses, or carry $ and thousands commas, and quoted descriptions with commas in them survive. Rows it cannot read are counted and shown rather than guessed at, and the page says "your bank's CSV export - any bank" instead of naming one.
- Quick rent payment now asks which days the payment covers: Covers from and Covers to, with the date received underneath. The weeks inside that period are paid first, in week order; anything left over still goes to the oldest unpaid week, so money is never stranded. A line under the fields says what the period holds before he records anything: how many weeks, how much is unpaid, and whether this payment covers all of it or only the start.
- Leaving the covered days empty keeps the old behaviour exactly: oldest unpaid week first.
- Dates in this app are picked from the phone's calendar again, because he likes choosing a day that way. The calendar is told to draw itself dark so it matches the sheet instead of arriving white, and the day it hands back is stored as a real date.
- Finance's MONEY list drops Overview, Weekly rent and Accounts. The pages and their data are untouched and still open by their own addresses; rent is still reached from Home and Quick add, and accounts from Home and setup. Overview is now reached by nothing in the app.
- The rent payment sheet's Record payment button now says whether it can go: it sits dim while who paid or the amount is still empty, and turns white the moment both are in. Nothing about what it records changed.

## v0.10.7.0 - removing a receipt reverses its expense

- Removing a filed receipt now reverses the expense it created, in the same action. His rule: if a charge is reversed, it is reversed. The button says so, and a line under it says the expense comes off the books with the receipt.
- Nothing is destroyed: the receipt is archived rather than deleted, and the expense is archived the same way every other transaction is, so the undo bar puts both back exactly as they were.
- Removing a receipt that was never filed just takes it out of the pile; there is no expense to reverse.
## v0.10.6.0 - GST is kept exactly as printed

- The GST on the sheet is now the number printed on the receipt, untouched. It is never replaced with a figure worked out from the total, because a receipt can mix taxable and GST-free items and then the printed GST is legitimately less than a tenth of the total. Replacing it would overstate his GST credit.
- If no GST line can be read, the field stays empty for him to fill in. Nothing is invented from the total.
- A GST that reads higher than a tenth of the total is flagged on the sheet for him to check, and the number is left as it was read. A flag, not a rewrite.
- Measured on a synthetic mixed receipt (total $100.00, $45 of it GST-free, printed GST $5.00): the sheet now offers $5.00, where the old code would have replaced it with $9.09.
## v0.10.5.3 - the photo and the row are separate taps

- The photo button and the row button were nested, which made the whole row one button: tapping the photo opened the check sheet like everywhere else. They are two buttons side by side now, so the photo shows the photo and the rest of the row opens the sheet.
- Nothing else changed.
## v0.10.5.2 - tap the photo in the list, not just inside the sheet

- In the To sort and Filed lists, tapping the small photo of a receipt now opens that photo full screen. Tapping anywhere else on the row still opens the check sheet, so nothing about filing changed.
- Everything else is as it was in the last version.
## v0.10.5.0 - tap a receipt photo to see it full screen

- Tapping a receipt's photo opens it full screen on a black background, with a Close button. Works from the check sheet and from a filed receipt's detail sheet, on any photo of the receipt (a multi-photo receipt shows each one).
- The photo is fetched when it is opened, not kept in memory, so a pile of receipts does not fill the phone.
- Receipts spacing: the two button rows are two equal columns now instead of a flex row the buttons could squeeze, and the first card has clear space under the tabs. The card was riding up over the "Filed" button because the tabs and the list were flush against each other.
- The Tax drawer row moved below the list, so the tabs sit directly above the cards they switch between.
## v0.10.4.2 - receipts screen spacing

- The two button rows at the top of Receipts are now two equal columns with the buttons held inside them, instead of a flex row the buttons could squeeze. On a narrow phone that squeeze was what let the first card ride up over the "Filed" button.
- The Tax drawer row moved below the list. The tabs now sit directly above the cards they switch between, which is what the screen should have looked like.
- Nothing else changed.
## v0.10.4.0 - receipts stage 4: send one out

- A receipt can go out from its detail sheet. "Send it" opens the iPhone share sheet with the photo attached, so it goes to Mail, WhatsApp, Messages or Files. Where sharing is not available it saves a copy instead.
- "Save a copy" downloads the photo on its own, named by date and supplier so it is findable later.
- Both work on any receipt, waiting or filed.
- Email from inside the app still needs a mail account in his name. The share sheet is the free route and it covers any address he likes.
## v0.10.3.3 - the reader only fills a field two looks agreed on

- A value is now offered only when it came back the same from more than one look: the wide pass and the close pass on the same photo, or two photos of the same receipt. A total that only one pass produced is as likely to be a misread as a read, and a money figure a digit off is worse than an empty field.
- The shop matching was too loose: a Bunnings receipt was being offered as "Repco". A name now has to appear in the line, or be one letter from the first word on it and long enough to be a name.
- Reads made by an older version of the reader are labelled as such on the check sheet, so an old draft is not mistaken for a fresh one.
- Measured on his two receipts with this rule: both come back blank on a wide shot alone. That is the honest result - the reader cannot yet tell a correct total from a misread one on thermal paper, so it offers nothing rather than something wrong. A close-up photo of the same receipt is what earns a filled-in sheet.
## v0.10.3.0 - receipts stage 2b: more than one photo of the same receipt

- A receipt can now hold several photos. On the check sheet, "Add a closer photo of the same receipt" takes another shot, and the reader runs over every photo and takes the best value for each field: the shop and date usually come off the wide shot, the total and GST line off the close-up.
- Every photo is kept with the receipt, so the tax drawer's zip carries all of them.
- Where the photos disagree on the total, the photos that agree win; if they all disagree, the largest labelled total wins, because a misread digit more often makes a total smaller than larger. The GST always comes from the same photo as the total it belongs to, then gets checked against a eleventh of that total.
- Still measured against his two Bunnings receipts. The short one reads total $188.61, date 13/12/2026, GST $17.15 (two cents off the printed $17.13), shop blank. The long one still reads nothing from a wide shot alone - it needs the close-up he suggested, which is exactly what this build adds.
- Snap-first is untouched: one photo still works on its own, extra photos are optional.
## v0.10.2.0 - receipts stage 3: the tax drawer

- Receipts has a Tax drawer. Every filed receipt sits in its Australian financial year (1 July to 30 June) with the count, the total and the GST included for that year.
- One tap exports a year: a zip containing expenses.csv (date, supplier, description, amount, GST, category, account, receipt file name) and a photos folder with every receipt image.
- The zip and the CSV are built on the phone, so a year's receipts never leave the device to be packed. The zip is written by the app itself, no extra library.
- A photo that will not download does not stop the year exporting: the CSV row still records the expense and names the missing file.
- Only filed receipts count. The pile does not, because nothing in the pile is money yet.
## v0.10.1.2 - the reader stops handing over guesses

- Every photo is now prepared before it is read: turned the right way up, flattened to grey, stretched to full contrast and scaled so the print is big enough. A phone photo of a receipt was previously read as it came off the camera, which is why the numbers came back wrong.
- Each receipt is read twice: once as the whole photo for the shop and the date, and once cropped to the paper for the small print of the total and the GST line.
- The shop is matched against a list of real retailers, so a mangled logo still lands on the right name, and a company line (BUNNINGS GROUP LIMITED) beats a store name or a logo fragment.
- GST is sanity-checked against a eleventh of the total. A misread digit that turns 17.13 into 11.13 is now caught and replaced with the eleventh, which is what GST-inclusive pricing works out to.
- The reader no longer fills a field it cannot stand behind. A garbled supplier, an unlabelled guessed total, or an impossible date comes back blank instead of wrong, and he types it. Blank is a small job for him; wrong is a mistake he has to notice.
- Measured on his two Bunnings receipts: the short one now gives the right total ($188.61), the right date (13/12/2026) and GST within two cents ($17.15 against $17.13 printed). The long one still reads nothing usable, so it comes back blank. The shop name on both still needs work.
## v0.10.1.1 - the reader picks a better name, and can try again

- The supplier is now taken from the line that looks like a business: one with a company suffix (PTY, LTD, GROUP, or a known retailer), or failing that the line with the most real letters near the top. On a Bunnings receipt it was picking a mangled logo fragment above the shop's name; it now finds the shop.
- Dates printed with odd separators, which thermal receipts mangle ("13/120"), are read on a second pass when the strict patterns miss.
- The check sheet has "Read the photo again", so a poor read is not final: it re-reads the photo and refills the fields.
- Nothing else changed.
## v0.10.1.0 - receipts stage 2: it reads the receipt for you

- Adding a receipt now reads it on the phone and opens the check sheet already filled in: supplier, amount, the date on the receipt and the GST where it can find them. He checks and corrects, then files it. Nothing files itself.
- The reading happens on the device, not on a server: the photo never leaves the phone and there is no per-receipt cost. The language data and the reader itself are served from the app, so it works offline after the first read and depends on nobody else's service.
- The first read downloads about 12MB of reader and language data. That is once per device, and it is deliberately not precached, so the app itself stays small.
- Honest on accuracy: totals and dates are usually right, supplier names and GST lines are patchier on thermal receipts. The sheet says what was read and how confident it is, and every field stays editable. If a read fails the photo still lands in the pile and he types it.
- What was read is kept on the receipt row (read_fields), so a filed expense can always be traced back to what the reader said versus what he corrected.
## v0.10.0.0 - receipts, stage 1: the pile

- Finance has a Receipts screen. Take a photo or upload one and it lands in a "To sort" pile instead of going straight into the books. Photos go to a private bucket, readable only by roles with finance access.
- Each waiting receipt shows its photo, supplier, date and amount. Tapping it opens the check sheet: amount, date, supplier, GST, description, account, category, notes. "File as expense" creates the expense with the photo attached and moves the receipt to Filed. Nothing reaches the books until he confirms it.
- Filed receipts list with the photo and amount, and a detail sheet with the GST and notes. Swiping a row removes the receipt and its photo, with an undo bar.
- Auto-read comes next (stage 2), then the financial year drawer with zip + CSV export (stage 3), then sending a receipt out (stage 4).
## app_settings read test - reverted, nothing changed

- Tried limiting the business profile row to KNT members only. Tested it and it closes nothing: every account created in this project is turned into a KNT member automatically (the on_auth_user_created trigger gives each new account a profile with the member role), so "members only" and "any signed-in account" are the same set.
- Reverted to the original policy and removed the helper function, so the app is exactly as it was. Verified after the revert: a hard reload reads the business settings and Home shows $390 bank / $350 outstanding, and Settings shows the name, accent, approval threshold and rent rules that come from that row.
- What an account that is not his could see, tested against tables that actually hold rows: the business profile row (name, accent, timezone, currency, approval threshold, rent rules) and the staff profiles list. No transactions, no rent payments, no rent people.
- Real options, all needing his decision: leave it (sign-ups are disabled and he creates every account); stop auto-creating a profile for new accounts so a members-only rule can bite; or give stash. its own Supabase project.

## v0.9.13.2 - undo label legible in dark mode

- The Undo label on the undo bar used the brand ink, which is a mid grey in dark mode. It now uses the normal text colour, so it reads clearly in both themes.
- Nothing else changed.

## v0.9.13.1 - undo bar clears the quick add button
- The undo bar was landing under the floating + button, so the tap that should undo hit + instead. It now sits above it, and the window is 8 seconds.
- Nothing else changed.

## v0.9.13.0 - swipe to delete, undo, and Quick rent payment rebuilt
- Transactions swipe left to reveal Delete, the way the phone's own lists do. Vertical scrolling is untouched. Swipe works on touch and with a mouse, and a swipe does not also open the row.
- Deleting archives the transaction rather than destroying it, and an undo bar sits above the quick-add button for eight seconds. Tapping Undo puts it back.
- Deleting a transaction that is the bank side of a rent payment reverses the rent payment too: the member's weeks go back to unpaid and their outstanding goes up. Undo re-applies the allocation. Proven both ways against the database before shipping.
- The transaction detail sheet now offers Delete instead of Archive, and explains the undo.
- Quick rent payment is back on the Finance screen, rebuilt with the import path that does not go through a re-export (the cause of the 0.9.11.0 blank screen).

## v0.9.12.0 - rollback of 0.9.11.0

- v0.9.11.0 (Quick rent payment button on Finance) shipped a blank screen: the app mounted nothing. Rolled the Finance screen back to its 0.9.10.0 state so the app works while I find the cause and rebuild the button properly. Nothing else changed.

## v0.9.11.0 - Quick rent payment on Finance

- A "Quick rent payment" button sits at the top of Finance. Pick who paid, type the amount, confirm: the date defaults to today, the description writes itself as "Rent — name", the category is rent, and the bank account and the member's outstanding balance both move in the same call.
- Finance menu rows no longer carry a grey description, matching the rest of the navigation.

## v0.9.10.0 - navigation restructure, part 2: headings, +, contrast

- The duplicated page heading is gone across the whole app, not just the three hubs: 39 screens printed the title in the top bar and again as the page heading. Screens that have no large heading keep theirs.
- The floating + is now specific to the screen you are on. On Finance it offers rent payment, expense and a general transaction; on Workshop, a vehicle, a booking or a job; on Merch, a product or an order; elsewhere, a task or a document. Everything else sits underneath under "Everything else", so nothing is lost.
- Secondary and tertiary text one more step brighter in both themes, which is the contrast bump he asked for.

## v0.9.9.0 - navigation restructure, part 1: the three hubs

- Workshop: the six bays are one "Bay Management" row showing how many are in use, instead of six rows repeating the same screen. Vehicles and storage sit in one section. Projects and jobs is now "Jobs". Equipment and maintenance is one row, because maintenance already lives inside equipment. Parts stays.
- Merch: products and inventory are one row, orders and preorders are one row (with preorders reachable from inside Orders), and artwork, suppliers and product ideas are grouped under Development.
- Settings now holds Permissions and the Audit log, so they are not sitting next to everyday links in More.
- Removed the grey description under every menu row on Workshop, Merch and More, and the duplicated page heading on those three screens (the title was printed twice, once in the bar and once as the page heading).

## v0.9.8.0 - the + stops covering the last row

- Every screen now leaves room at the bottom for the floating quick-add button, so the last row on a list (the clipped status pill on Weekly rent was this) is fully readable and tappable.

## v0.9.7.0 - status colours where the status is

- Weekly rent rows now carry the status colour themselves: paid is green, part paid amber, due amber, overdue red. Before this every row was a grey tag and the only colour was in a legend at the bottom of the screen.
- The status legend is gone from Weekly rent, and the colour sentence from the table view, because the rows now say it.
- Same treatment on a member's own rent history.
- The table view's own coloured cells were already right; its hint now only explains the Total column.

## v0.9.6.0 - the app picks up a new build on open

- Installed on a phone, the service worker kept serving the previous build until the app was force closed, so a fix could look like it had not shipped. The app now checks for a new version every time it opens (and hourly while open) and reloads itself once when the new version takes over.
- No data is lost by that reload: every screen reads from the database on load.

## v0.9.5.0 - Home shows only what needs attention

- Removed the duplicate rent outstanding figure: it appeared as a headline tile and again in Needs attention. It stays as the tile, which taps through to the rent week.
- Needs attention now lists only things that are actually true: bills due, decisions waiting, sold out stock, bookings today. Anything at zero is gone instead of sitting there as a dash.
- When nothing needs attention the section says so in one line rather than five empty rows.
- This week and Recent activity hide themselves when there is nothing in them, instead of showing $0.00 rows and an empty list.

## v0.9.4.0 - hotfix: rent payments and the bank are one record

- Root cause: rent payments and finance transactions were separate records with no link. Recording a payment in the rent screens moved the rent ledger but not the bank; recording an income transaction in Finance moved the bank but left the member's outstanding rent alone. A $150 rent payment entered in Finance therefore left outstanding rent at $450.
- One call now writes both: the rent payment, its allocations to the oldest unpaid weeks, and the matching money-in transaction against the account it landed in. The two sides are linked in the database in both directions.
- Recording a rent payment now asks which account it was paid into, and defaults to the first account.
- Money in can be marked "Rent from" a member in the Finance form. That creates the rent payment and allocations automatically, so entering it in either place keeps the books straight.
- Reversing a rent payment now also archives its bank transaction, so the bank balance comes back too.
- Existing records: the payment he entered by hand on 31 Dec was linked to the member and allocated, which is what fixes the $450 that would not move.

## v0.9.3.0 - dark mode contrast, storage customers to managers

- Dark mode contrast fixed at the root. The brand accent is near-black, and it was being used raw as a button fill and as text, so on the dark theme the primary button, the quick add button, the nav actions ("Add", "Book", "Edit") and the selected tab were black on black. Each accent use is now derived from the brand against the surface it sits on: a fill that clears 3:1 against the page, a label on that fill at 4.5:1, and an accent tint for text and icons at 4.5:1 on both the page and cards. Colours that already pass are untouched, so the light theme looks exactly as it did.
- Derived live: changing the accent in Settings, or switching between light and dark in More, recomputes the tokens, and cancelling the Settings sheet puts the saved accent back.
- Secondary and tertiary text lifted in both themes (dark tertiary text was at 3.0:1 on the page), tile notes now use secondary text, and placeholders and keyboard focus have explicit styles.
- Storage customer names and contact details are now owner and administrator only, in the database policy as well as the screen. Everyone else sees the agreement, the bay and the rate, with the person shown as "Storage customer".

## v0.9.2.0 - security hardening

- Every database view now runs as the signed-in user (security_invoker). Before this, views ran with the owner's rights and bypassed row level security, so anyone holding the public anon key could read rent balances and financial summaries without signing in.
- Policies that only checked "is someone signed in" now require a real permission: purchases, purchase votes and comments, product ideas, documents, tasks, content, events and business planning. A storage customer account can no longer read them.
- Private files in the bucket now require a permission to read or write, instead of any signed-in account.
- Member names and rent rates removed from this public repository; the data lives in the database and is managed in the app.

## v0.9.1.0 - settings, onboarding, keep-alive

- Settings screen (owner or administrator): business name, brand accent colour applied across the app, logo upload, how many approvals a purchase needs, which weekday rent is due, grace days before a week counts as overdue, and the date rent tracking starts.
- Onboarding checklist: bank account, more than one member, a vehicle, equipment, a product, a storage agreement, each tapping through to where it is added.
- Keep-alive: a database heartbeat function plus a daily GitHub Actions workflow that pings it, so the free Supabase project never pauses for inactivity.

## v0.9.0.0 - stage 9: reporting and imports

- Twelve CSV reports, generated from live records: rent by week and person, outstanding rent balances, income and expenses, cash flow by week, storage revenue, outstanding reimbursements, equipment expenditure, vehicle project costs, merch sales, merch profitability, inventory, and member contributions.
- Printable summary page with balances, rent collected and outstanding, storage income, merch revenue and profit, and the unpaid rent weeks, ready to print or save as PDF from the browser.
- Bank import: paste a Commonwealth Bank CSV, the app reads Date, Amount and Description, shows every row with the ones already recorded marked to skip, and only then saves the rest.
- Reports and bank import are reachable from Finance and from More.

## v0.8.0.0 - stage 8: content, events, documents, planning, notifications

- Content planning: idea, hook, caption, post date, published flag, and hand-entered metrics (views, likes, comments, shares, saves, reach, watch time).
- Events: track days, car meets, filming days and business events with date, location, entry fee, budget and actual spend.
- Documents: name, folder, expiry date and a file in the private bucket, with a role restriction field.
- Business planning: opportunities with estimated cost, expected income, research and votes, convertible into a project or a savings goal in one tap without retyping.
- Home now has a real notification row set: rent outstanding, bills due in 14 days, items waiting on a decision, sold-out stock and bookings today, each tapping through.

## v0.7.0.0 - stage 7: tasks, approvals queue, quick add

- Tasks: title, description, priority, due date, who it is assigned to, whether it repeats, done with an undo, and links to a vehicle, project, purchase, collection or piece of equipment.
- Overdue count on the tasks screen, completed tasks hidden behind a toggle.
- One approvals queue pulling pending purchase approvals, pending reimbursements and storage agreements ending within 14 days.
- Quick add now works: payment, expense, vehicle, task, product, order and booking each open the screen where you record them.

## v0.6.1.0 - stage 6b: orders, preorders, suppliers, artwork, merch financials

- Orders: customer, contact, delivery method, address, one order per sale, with statuses from awaiting payment through paid, in production, ready to pack, ready for collection, shipped, completed, cancelled and refunded.
- Stock is reserved when an order is paid and taken off the shelf when it ships or is collected, all in one database function so stock cannot drift. Refunding releases the reservation.
- Preorders: quantities per size and colour for everything awaiting payment, paid or in production, grouped by product.
- Collections and drops with a release date, production budget and the products attached to each.
- Suppliers with contact and lead time, plus supplier quotes with quantity, unit cost and shipping.
- Artwork library: original, print ready, mockup or branding, with version, print dimensions, print location and an approved flag.
- Merch financials: revenue, cost of goods, merch and advertising spend read from finance, gross and net profit, profit per unit, break-even units and stock value.

## v0.6.0.0 - stage 6a: merch products, stock, ideas

- Merch dashboard: stock at cost, sold out count, and the section map with what is still to come.
- Products: name, brand, manufacturing cost, packaging cost, selling price, supplier, with margin per unit calculated from the records.
- Variants: size and colour combinations each with their own stock count, one tap to add stock.
- Stock value and availability are calculated in a database view from the variants, not stored.
- Product ideas board with suggested price, estimated cost and votes from members.

## v0.5.1.0 - stage 5b: projects, equipment, parts, bookings

- Projects: name, vehicle, status (planning, waiting for parts, ready, in progress, on hold, complete), budget, target date, notes, grouped by status.
- Project detail with a task checklist that saves as you tap, and a status picker.
- Equipment register: purchase price plus freight and extras, giving total acquisition cost (the hoist is $1,250 + $350 = $1,600 in the notes), supplier, serial, and a service and repair log.
- Tool loans: what went out, who has it, one tap to mark returned.
- Parts inventory: quantity, minimum stock, unit cost, location, low stock flagged, add or take one out.
- Bookings: bays or equipment, start and end, with a database exclusion constraint so two confirmed bookings on the same resource cannot overlap. Cancelling keeps the record.

## v0.5.0.0 - stage 5a: workshop bays, vehicles, storage

- Workshop overview: bays in use, weekly storage income, bay list with the car in each, links to vehicles and storage.
- Bay management: six bays plus outside storage, tyre racks, parts storage, welding bench and wiring bench, all seeded and configurable. Tap an area to put a car in it, move it, or free it, and set the area status (available, occupied, reserved, maintenance).
- Vehicle register: name, make, model, year, registration, VIN, engine, transmission, modifications, notes, ownership (KNT, personal, customer), location, status, and a photo stored in a private bucket.
- Storage customers and agreements: weekly rate, start date, vehicle and area, with weekly storage income on the overview. Recording a storage payment writes it into Finance as storage income rather than a second ledger.
- Row level security through the workshop and finance permissions.

## v0.4.0.0 - stage 4: members and permissions

- Members list and member profile: name, email, phone, role, joined date, ownership percentage, contribution agreement, notes, active or inactive.
- Adding a member creates their account in the database through a guarded function, so the app never holds a service key. Temporary password is set by the admin and handed over in person.
- Permissions screen: pick a role, toggle each of the 13 permissions. The database enforces them; the app only reflects them.
- Audit log screen: who created, changed or reversed what, newest first.
- Member records and role changes are audited.

## v0.3.0.0 - stage 3: weekly rent and payment allocation

- Rent people and agreements with rate history. Changing a rate closes the old agreement the day before the new one starts, so past weeks keep their original rate.
- Weekly obligations generated every Monday by a database function, using the rate that applied that week. The six members and their rates were entered once in the live database; names and rates are not kept in this repository.
- Week view: one week at a time, arrows and swipe, expected, collected, outstanding and credit, per person rate, paid and remaining with status.
- Table view: weeks down, people across, frozen week column and header row, tap any cell to record a payment, weekly totals collected against expected.
- Person view: full history, outstanding, credit, payments, reverse a payment, and a copyable plain-text payment summary.
- Payments: one record per transfer, allocated to the oldest unpaid weeks first, partial and multi-week and advance payments all fall out of that. Allocations run in a database function so a payment and its allocations are atomic. Reversing keeps the payment in history and releases the allocations.
- Home now shows real rent outstanding and rent expected this week.

## v0.2.0.0 - stage 2: home dashboard and finance

- Finance hub with real routes: overview, accounts, transactions, expenses, reimbursements, recurring bills, savings, purchase approvals.
- Accounts: multiple bank and cash accounts, opening balances, balances always derived from transactions in the database, never stored.
- Transactions: money in and out, 14 expense categories, supplier, who paid, notes, archive instead of delete so the audit trail survives.
- Expenses: same records filtered to spending.
- Reimbursements: what a member paid out of their own pocket, approve, reject, mark reimbursed.
- Recurring bills: weekly to yearly, next due date, monthly commitment estimate.
- Savings: goals with allocations, kept separate from bank transfers.
- Purchase approvals: propose, approve or reject, threshold from settings (3 by default), status through to collected.
- Home: balance, available to spend after savings and commitments, income this week, bills due, pending approvals and recent activity all read from records. Rent and merch tiles say which stage they land in.
- Row level security on every new table through the finance permissions.

# Build notes

## v0.1.0.1 - stage 1 polish

- Greeting and week label calculated in Brisbane time, not the device's timezone.
- Pull to refresh is a real gesture (pull past the threshold, release), not any tap.

## v0.1.0.0 - stage 1: foundation

- Repo, Pages deploy workflow, installable PWA manifest and icons.
- Design system: light and dark mode, neutral surfaces, configurable accent, green/amber/red status colours, list groups, tiles, bottom sheets, safe areas for iPhone.
- Five-tab shell: Home, Finance, Workshop, Merch, More. Global quick add button opening a bottom sheet.
- Auth: email and password, sign in and account creation, session persistence.
- Database: profiles, roles, granular role permissions, app settings, audit log with triggers. Row level security on every table. First account created becomes the owner.
- Sections that are not built yet say which stage they land in, and record nothing.
