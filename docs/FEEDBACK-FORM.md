# Feedback form for pilots without GitHub

The menu's SEND FEEDBACK link opens the GitHub issue form. For pilots without a GitHub account, the Google Form below sits beside it (live since Build 436.2r, 2026-12-22; it opens without a Google sign-in): https://docs.google.com/forms/d/e/1FAIpQLSdQvVrZve-88Jp_FBmwQ9mOGFUVkADsG-FKkp3AMs-zQjCD6w/viewform . Its link is in `window.SW_FEEDBACK_FORM` in `src/app/version.js`; the menu shows NO GITHUB ACCOUNT? USE THE FORM.

Questions (same as `.github/ISSUE_TEMPLATE/pilot_feedback.yml`):

1. **Build** (short answer, required). Hint: shown at the bottom of the main menu, e.g. Build 436.
2. **Device and browser** (short answer). E.g. Windows laptop, Chrome / iPhone 14, Safari.
3. **Glider** (multiple choice): Falcon 4 170, Sport 3 155, Litespeed RX 4, Stunt Wing, Not sure.
4. **Site** (multiple choice): Lookout, Henson's Gap, Joined map, Arcade, Other. (No Milk Run: it is out of production since 436.1r.)
5. **What part of flying is this about?** (multiple choice): Launch, Ridge lift, Thermals, Glide and speed, Turning and control feel, Landing, Controls and input, HUD and instruments, Performance, Other.
6. **What happened** (paragraph, optional, so an idea can be sent on its own).
7. **How does it compare with real flying?** (paragraph). Hint: your rating and hours help weigh the feedback.
8. **Ideas for new additions** (paragraph, optional). Hint: anything you'd like to see in the game: sites, gliders, tasks, features.
9. **Your flying background** (short answer, optional). E.g. H3, 150 hours, mostly Lookout.
10. **Email, if you'd like a reply** (short answer, optional).

Settings: don't require sign-in, and don't collect email addresses automatically. Responses go to a Google Sheet, which can be copied into GitHub issues during triage (SOS-20).
