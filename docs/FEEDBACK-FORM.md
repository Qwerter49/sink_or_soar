# Feedback form for pilots without GitHub

The menu's SEND FEEDBACK link opens the GitHub issue form. For pilots without a GitHub account, a Google Form with the same questions can sit beside it. Build the form at forms.google.com, then paste its link into `window.SW_FEEDBACK_FORM` in `src/app/version.js`; the menu then shows NO GITHUB ACCOUNT? USE THE FORM.

Questions (same as `.github/ISSUE_TEMPLATE/pilot_feedback.yml`):

1. **Build** (short answer, required). Hint: shown at the bottom of the main menu, e.g. Build 436.
2. **Device and browser** (short answer). E.g. Windows laptop, Chrome / iPhone 14, Safari.
3. **Glider** (multiple choice): Falcon 4 170, Sport 3 155, Litespeed RX 4, Stunt Wing, Not sure.
4. **Site** (multiple choice): Lookout, Henson's Gap, Milk Run, Joined map, Arcade, Other.
5. **What part of flying is this about?** (multiple choice): Launch, Ridge lift, Thermals, Glide and speed, Turning and control feel, Landing, Controls and input, HUD and instruments, Performance, Other.
6. **What happened** (paragraph, required).
7. **How does it compare with real flying?** (paragraph). Hint: your rating and hours help weigh the feedback.
8. **Your flying background** (short answer, optional). E.g. H3, 150 hours, mostly Lookout.
9. **Email, if you'd like a reply** (short answer, optional).

Settings: don't require sign-in, and don't collect email addresses automatically. Responses go to a Google Sheet, which can be copied into GitHub issues during triage (SOS-20).
