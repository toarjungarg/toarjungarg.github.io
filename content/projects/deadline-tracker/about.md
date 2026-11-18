---
order: 4
title: "Deadline Tracker"
summary: "A Chrome extension that puts Learn and Crowdmark deadlines into Google Calendar."
deliverable: "Used daily"
start: "Oct 2026"
tools: ["JavaScript", "Manifest V3", "Google Calendar API"]
link: "https://github.com/toarjungarg/deadline-tracker"
---

- Built a Chrome extension that puts my Learn and Crowdmark deadlines into one Google Calendar, which my Apple Calendar also subscribes to.
- Fixed 403 and 401 errors by reading each site inside its own tab, using the login already open in Chrome.
- Signs in to Google with OAuth and only asks for access to the one calendar it creates; it never sees a password.
