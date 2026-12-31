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
