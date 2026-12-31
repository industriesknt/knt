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
