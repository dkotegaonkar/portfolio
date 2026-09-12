---
title: Commit index — mple-nestjs
topics: [commit history, mple-nestjs, changelog, what did you do, specific commits, dates]
repo: mple-nestjs (NestJS backend)
---

# Commit index: `mple-nestjs`

Backend: business logic, real-time audio gateways, AI integration, reporting APIs.

Every commit Dhruv Kotegaonkar authored in `mple-nestjs` between September 2025 and September 2026, deduplicated across branches and grouped by month. **562 commits.** Each entry shows the date, the commit subject as written, and the top-level areas of the codebase it touched.

## 2025-10  (11 commits)

- **2025-10-04** — api for global-bot dashboard  
  _touched: `package.json`, `src/chat/chat.controller.ts`, `src/chat/chat.service.ts`_
- **2025-10-07** — zone field added in UserSchema  
  _touched: `src/users/dto`, `src/users/entities`, `src/users/users.controller.ts`_
- **2025-10-07** — fetchEmpSkills multiTraining  
  _touched: `src/users/users.controller.ts`_
- **2025-10-08** — Revert "Merge pull request #1902 from mple-ai/feat/zoneFilterReports"  
  _touched: `src/activities/activities.controller.ts`, `src/activities/activities.service.ts`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2025-10-08** — Bbraun employee code updation script  
  _touched: `updateEmployeeCodes.js`_
- **2025-10-14** — added org emailcc in cc for support mail  
  _touched: `src/organizations/dto`, `src/users/users.controller.ts`_
- **2025-10-14** — Added orgSupportCC in org for org support email to be included in cc while sending issue ticket mail to mple support  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/organizations/organizations.controller.ts`_
- **2025-10-22** — zone filter  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2025-10-24** — zone options according to the organization  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2025-10-28** — zone filter in report column headers  
  _touched: `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2025-10-29** — zone column for report downloads  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_

## 2025-11  (29 commits)

- **2025-11-03** — Merge pull request #1947 from mple-ai/activities-evaluation  
  _touched: `src/csvHelper.ts`, `src/evaluations/evaluations.service.ts`, `src/users/users.controller.ts`_
- **2025-11-03** — hard-coded email removed  
  _touched: `src/users/users.controller.ts`_
- **2025-11-03** — questions columns added in activities-eval reports  
  _touched: `src/csvHelper.ts`, `src/evaluations/evaluations.service.ts`, `src/users/users.controller.ts`_
- **2025-11-03** — headers added for evaluation  
  _touched: `src/csvHelper.ts`, `src/evaluations/evaluations.service.ts`, `src/users/users.controller.ts`_
- **2025-11-05** — new field added  
  _touched: `src/books/dto`, `src/books/entities`_
- **2025-11-07** — new entity added in enquiry  
  _touched: `src/enquiry/dto`, `src/enquiry/entities`_
- **2025-11-09** — rolplay reports skills added as headers  
  _touched: `src/csvHelper.ts`_
- **2025-11-10** — zone added in overall reports  
  _touched: `src/users/users.controller.ts`_
- **2025-11-10** — rolplay reports skills added as headers  
  _touched: `src/csvHelper.ts`, `src/users/users.controller.ts`_
- **2025-11-12** — roleplayresultPdf download bug fix  
  _touched: `src/roleplay/roleplay.controller.ts`_
- **2025-11-12** — adoption report added in reports section  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2025-11-13** — activity passing score added  
  _touched: `src/activities/activities.controller.ts`, `src/books/books.service.ts`, `src/books/dto`, `src/books/entities`_
- **2025-11-14** — evaluation passing score added  
  _touched: `src/books/books.service.ts`, `src/books/entities`, `src/user-interview/user-interview.controller.ts`_
- **2025-11-14** — assessment Passing Score added  
  _touched: `src/books/books.service.ts`, `src/books/dto`, `src/books/entities`, `src/chapters/chapters.controller.ts`_
- **2025-11-16** — passing score for coach added and evaluation scaled down to 1- 10 instead 10-100  
  _touched: `src/books/books.service.ts`, `src/books/dto`, `src/books/entities`, `src/roleplay/roleplay.service.ts`_
- **2025-11-17** — adoption report added in reports section  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2025-11-19** — Merge pull request #2006 from mple-ai/feat/ModulesPassingScore-v2  
  _touched: `src/activities/activities.controller.ts`, `src/books/books.service.ts`, `src/books/dto`, `src/books/entities`_
- **2025-11-20** — generate assessments using Ai feature addded  
  _touched: `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.service.ts`_
- **2025-11-21** — Merge pull request #2015 from mple-ai/feat/AI-assessment-generation  
  _touched: `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.service.ts`_
- **2025-11-21** — coach score added  
  _touched: `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`_
- **2025-11-24** — upload file feature added for assessment question generation  
  _touched: `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.module.ts`, `src/assesment-results/assesment-results.service.ts`, `src/shared/enum`_
- **2025-11-25** — userAgent added as projection for coach analytics api  
  _touched: `src/roleplay/roleplay.service.ts`_
- **2025-11-26** — zone and department filter added  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.controller.ts`, `src/user-interview/user-interview.service.ts`_
- **2025-11-27** — Merge pull request #2024 from mple-ai/update/demographic-filters-activities  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.controller.ts`, `src/user-interview/user-interview.service.ts`_
- **2025-11-27** — headQtr,manager filter added activity reports  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.controller.ts`, `src/user-interview/user-interview.service.ts`_
- **2025-11-27** — fix/evaluation module scoring  
  _touched: `src/user-interview/user-interview.controller.ts`, `src/users/users.service.ts`_
- **2025-11-28** — Merge pull request #2026 from mple-ai/update/demographic-filters-activities  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/user-interview/user-interview.controller.ts`_
- **2025-11-28** — threshold for roleplay report generation  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`_
- **2025-11-28** — multi select training added in activities report  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/user-interview/user-interview.controller.ts`_

## 2025-12  (66 commits)

- **2025-12-03** — Merge pull request #2041 from mple-ai/new/avatar-cipla-vitalis  
  _touched: `src/Models.ts`, `src/helpers.ts`_
- **2025-12-03** — Merge pull request #2042 from mple-ai/update/demographic-filters-activities  
  _touched: `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.service.ts`_
- **2025-12-03** — Revert "Merge pull request #2042 from mple-ai/update/demographic-filters-activities"  
  _touched: `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.service.ts`_
- **2025-12-03** — select columns for activity reports  
  _touched: `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.service.ts`_
- **2025-12-03** — new avatar addded for cipla vitalis  
  _touched: `src/Models.ts`, `src/helpers.ts`_
- **2025-12-04** — overall activity training view filters added  
  _touched: `src/user-books/user-books.service.ts`, `src/users/users.controller.ts`_
- **2025-12-04** — filters added in training dashboard  
  _touched: `src/roleplay/roleplay.controller.ts`_
- **2025-12-05** — api to extract files  
  _touched: `src/books/books.controller.ts`_
- **2025-12-07** — details language used added ppt to video generation  
  _touched: `src/bot/ai-content.service.ts`, `src/bot/bot.controller.ts`, `src/bot/dto`, `src/bot/entities`_
- **2025-12-07** — overall activity training view filters added  
  _touched: `src/bot/ai-content.service.ts`, `src/bot/bot.controller.ts`, `src/bot/dto`, `src/bot/entities`_
- **2025-12-08** — iframe issue fixed  
  _touched: `src/books/books.controller.ts`, `src/scorm/api-stub.ts`_
- **2025-12-08** — loggers added for useragent pwa  
  _touched: `src/users/users.controller.ts`_
- **2025-12-08** — logger added  
  _touched: `src/users/users.controller.ts`_
- **2025-12-09** — minor fix  
  _touched: `src/campaign/campaign.controller.ts`_
- **2025-12-09** — fix/color-coded-reports  
  _touched: `src/campaign/campaign.controller.ts`, `src/helpers.ts`_
- **2025-12-10** — prompt changes restored which shouldnt be changed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2025-12-10** — fix/ai call not delivering closing statement  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2025-12-10** — admin access to trigger campaign call  
  _touched: `src/campaign/campaign.controller.ts`_
- **2025-12-12** — resolved error for service import  
  _touched: `src/scorm/scorm.module.ts`_
- **2025-12-12** — scorm completion saved in userAttempts  
  _touched: `src/scorm/scorm.module.ts`, `src/scorm/scorm.service.ts`_
- **2025-12-12** — Merge pull request #2052 from mple-ai/feat/scorm-support  
  _touched: `src/app.module.ts`, `src/books/books.controller.ts`, `src/chapters/dto`, `src/chapters/entities`_
- **2025-12-12** — scorm controller added and schema to store scorm progress  
  _touched: `src/app.module.ts`, `src/books/books.controller.ts`, `src/chapters/dto`, `src/chapters/entities`_
- **2025-12-14** — scorm status added in overall activity training view  
  _touched: `src/users/users.controller.ts`_
- **2025-12-15** — minDUrationFailEnable field added for roleplay  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/roleplay/entities`_
- **2025-12-15** — changes in api stub  
  _touched: `src/scorm/api-stub.ts`_
- **2025-12-15** — scorm api stub changed to handle old scorm files  
  _touched: `src/scorm/api-stub.ts`_
- **2025-12-15** — reseding messages in campaign after resuming logic improved  
  _touched: `src/campaign/campaign.controller.ts`_
- **2025-12-15** — msgs re sent after pausing and resuming campaign resolved  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/campaign/entities`_
- **2025-12-15** — minor fix  
  _touched: `src/email/email.service.ts`_
- **2025-12-15** — employee code set to be default in adoption reports  
  _touched: `src/email/email.service.ts`, `src/users/users.controller.ts`_
- **2025-12-16** — hotfix/transcription model revert  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2025-12-16** — email added in training view overall activity  
  _touched: `src/users/users.controller.ts`_
- **2025-12-16** — type issue resolved  
  _touched: `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-16** — logs removed  
  _touched: `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-16** — logs added for whatsapp coach service  
  _touched: `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-16** — logs added  
  _touched: `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-16** — Revert "whatsapp quiz crash fix"  
  _touched: `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-16** — whatsapp quiz crash fix  
  _touched: `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-16** — logs added for whatsapp quiz issue  
  _touched: `src/whatsapp-coach/whatsapp-coach.controller.ts`, `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2025-12-17** — logs added for user agent update  
  _touched: `src/users/users.controller.ts`_
- **2025-12-17** — missing decorator roles injected  
  _touched: `src/users/users.controller.ts`_
- **2025-12-17** — logger added for user agent  
  _touched: `src/users/users.controller.ts`_
- **2025-12-18** — launch message issue  fixed  
  _touched: `src/campaign/campaign.controller.ts`_
- **2025-12-18** — accion whatsapp msg sent  
  _touched: `src/campaign/campaign.service.ts`_
- **2025-12-18** — accion whatsapp campaign message logic to distribute cross 5 templates  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2025-12-18** — hierarchy wise email functionality added for feedback submission  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2025-12-18** — added new feature for feedback section  
  _touched: `src/manager-feedback/dto`, `src/manager-feedback/entities`, `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2025-12-19** — email template for feedback changed  
  _touched: `src/manager-feedback/manager-feedback.service.ts`_
- **2025-12-19** — auth guard removed for update user agent  
  _touched: `src/users/users.controller.ts`_
- **2025-12-19** — removed hardcoded for accion campaign  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2025-12-21** — feedback handled for fronntend dashboard pending tasks section  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2025-12-22** — points removed from field ans in email  
  _touched: `src/manager-feedback/manager-feedback.service.ts`_
- **2025-12-22** — Revert "update user agent fix"  
  _touched: `src/users/users.controller.ts`_
- **2025-12-22** — update user agent fix  
  _touched: `src/users/users.controller.ts`_
- **2025-12-22** — admin removed in email cc for feedbacks  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2025-12-26** — accion launch whatsapp launch message  
  _touched: `src/campaign/campaign.controller.ts`_
- **2025-12-26** — leaderboard query optimized  
  _touched: `src/organizations/organizations.service.ts`_
- **2025-12-29** — logger added  
  _touched: `src/users/users.controller.ts`_
- **2025-12-29** — update-user-agent logs removed  
  _touched: `src/users/users.controller.ts`_
- **2025-12-29** — auth guard added user agent  
  _touched: `src/users/users.controller.ts`_
- **2025-12-29** — logger added user agent  
  _touched: `src/users/users.controller.ts`_
- **2025-12-29** — roleplay supoort added for whatsapp campaign  
  _touched: `src/books/books.service.ts`, `src/chapters/chapters.service.ts`_
- **2025-12-29** — Revert "accion launch whatsapp launch message"  
  _touched: `src/campaign/campaign.controller.ts`_
- **2025-12-30** — video module resume logic where ended implemented  
  _touched: `src/chapters/entities`, `src/video-current-time/video-current-time.controller.ts`, `src/video-current-time/video-current-time.module.ts`_
- **2025-12-30** — update user agent fixed  
  _touched: `src/users/users.controller.ts`_
- **2025-12-31** — accion whatsapp caMPAIGN  
  _touched: `src/campaign/campaign.controller.ts`_

## 2026-01  (62 commits)

- **2026-01-01** — scorm support for resume module added  
  _touched: `src/scorm/api-stub.ts`, `src/scorm/dto`, `src/scorm/scorm.controller.ts`, `src/scorm/scorm.service.ts`_
- **2026-01-02** — feedback to show always on dashboard added  
  _touched: `src/manager-feedback/dto`, `src/manager-feedback/entities`, `src/manager-feedback/manager-feedback.service.ts`_
- **2026-01-02** — feedback submitted time to IST  
  _touched: `src/manager-feedback/manager-feedback.service.ts`_
- **2026-01-04** — logs added for organization  
  _touched: `src/activity-log/entity`, `src/activity-log/logs.controller.ts`, `src/activity-log/logs.service.ts`, `src/organizations/organizations.controller.ts`_
- **2026-01-05** — my team functionality improved for manager feedback  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`_
- **2026-01-05** — accion templates disabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-05** — logs info made user firendly for organization  
  _touched: `src/organizations/organizations.helper.ts`_
- **2026-01-05** — Merge pull request #2083 from mple-ai/feat/organization-logs  
  _touched: `src/activity-log/entity`, `src/activity-log/logs.controller.ts`, `src/activity-log/logs.service.ts`, `src/organizations/organizations.controller.ts`_
- **2026-01-05** — images for coach can be generated with document upload only  
  _touched: `src/bot/bot.controller.ts`_
- **2026-01-05** — logging saved for delete organization and authGuard added on hard-delete endpoint  
  _touched: `src/activity-log/entity`, `src/organizations/organizations.controller.ts`_
- **2026-01-06** — Merge pull request #2088 from mple-ai/feat/manager-team-fixed  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`_
- **2026-01-06** — overall activity training dashboard filter added  
  _touched: `src/users/users.controller.ts`_
- **2026-01-06** — filters added in report section  
  _touched: `src/activities/activities.service.ts`, `src/email/email.service.ts`, `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`_
- **2026-01-07** — leaderboard fixed  
  _touched: `src/organizations/organizations.controller.ts`, `src/organizations/organizations.service.ts`_
- **2026-01-07** — lastActive date added in csv for adoption reports  
  _touched: `src/users/users.controller.ts`_
- **2026-01-07** — hardcoded mail remoed  
  _touched: `src/email/email.service.ts`_
- **2026-01-08** — deleted user removed global bot history  
  _touched: `src/chat/chat.service.ts`_
- **2026-01-08** — whatsapp accion messages template distribution enabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-08** — training logs improved  
  _touched: `src/books/books.controller.ts`, `src/chapters/chapters.controller.ts`, `src/helpers.ts`_
- **2026-01-09** — adoption report shown for all users  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-01-09** — filters fixed for reports  
  _touched: `src/activities/activities.service.ts`, `src/users/users.controller.ts`_
- **2026-01-12** — manager email , active status added in emplyee csv download  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-01-12** — module ppt video also being created in generate with AI  
  _touched: `src/bot/bot.controller.ts`_
- **2026-01-13** — accion campaign whatsapp disabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-13** — individual passign score for modules implemented  
  _touched: `src/books/books.service.ts`, `src/chapters/dto`, `src/chapters/entities`, `src/helpers.ts`_
- **2026-01-14** — update pwa fix for sso enabled  
  _touched: `src/auth/auth.guard.ts`, `src/users/users.controller.ts`_
- **2026-01-15** — google voice support added  
  _touched: `package-lock.json`, `package.json`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2026-01-15** — azure voice support for live avatars  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/constants.ts`_
- **2026-01-15** — Revert "individual passign score for modules implemented"  
  _touched: `src/books/books.service.ts`, `src/chapters/dto`, `src/chapters/entities`, `src/helpers.ts`_
- **2026-01-16** — fixed silent intro for hygen cusstom  
  _touched: `src/bot/bot.controller.ts`_
- **2026-01-16** — intro issue solved for custom mode  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/bot/bot.controller.ts`, `src/bot/dto`_
- **2026-01-16** — google voice addded  
  _touched: `src/ttsVoices.ts`_
- **2026-01-18** — FULL mode support hygen avatar reinstated  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`_
- **2026-01-19** — Reapply "individual passign score for modules implemented"  
  _touched: `src/books/books.service.ts`, `src/chapters/dto`, `src/chapters/entities`, `src/helpers.ts`_
- **2026-01-19** — accion campaign enabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-20** — female avatars not responding for non-english voices issue resolved  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-01-21** — Revert "accion campaign enabled"  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-22** — google heygen voice issue fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-01-22** — adoption report minor bug fix  
  _touched: `src/users/users.service.ts`_
- **2026-01-23** — global hisotry page for usersadde  
  _touched: `src/activities/activities.controller.ts`, `src/activities/activities.service.ts`, `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.service.ts`_
- **2026-01-23** — Revert "log to debug aarav voice issue"  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-01-23** — log to debug aarav voice issue  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-01-27** — update user agent more fields added  
  _touched: `src/users/dto`, `src/users/users.controller.ts`_
- **2026-01-27** — adoption reports to show os type  
  _touched: `src/users/users.service.ts`_
- **2026-01-27** — useragent more data fields added in database like os,platform  
  _touched: `src/users/dto`, `src/users/users.controller.ts`_
- **2026-01-28** — evaluation result saved even after tab being closed  
  _touched: `src/user-interview/user-interview.controller.ts`, `src/whatsapp/whatsapp.controller.ts`_
- **2026-01-28** — module name added in activity reports  
  _touched: `src/activities/activities.service.ts`_
- **2026-01-28** — org settings for voice slelection for google ,azure and native  
  _touched: `src/organizations/dto`, `src/organizations/entities`_
- **2026-01-29** — twillio service integrated  
  _touched: `package-lock.json`, `package.json`, `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-01-29** — csq mail to creator and created for  
  _touched: `src/manager-feedback/manager-feedback.service.ts`_
- **2026-01-29** — skill report fix showing necessary  
  _touched: `src/users/users.controller.ts`_
- **2026-01-29** — accion campaign enabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-30** — ngrok endpoint commented  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-30** — strategile codition corrected to choose twillio  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-01-30** — twillio service only for stratagile  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-30** — twillio socket integrated  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-01-30** — Revert "accion campaign enabled"  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-31** — call intro  time reduced  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.service.ts`_
- **2026-01-31** — twillio service hardcoded for stratagile test  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-01-31** — hardcoded twillio credentials for demo purpose  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.service.ts`_
- **2026-01-31** — Merge pull request #2135 from mple-ai/feat/twillio-integration  
  _touched: `package-lock.json`, `package.json`, `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-01-31** — hardcoded a testing org for twillio services  
  _touched: `src/campaign/campaign.controller.ts`_

## 2026-02  (74 commits)

- **2026-02-01** — logic to use cached embeddings  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.service.ts`_
- **2026-02-01** — Revert "sending hello on first when call connected"  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-01** — sending hello on first when call connected  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-01** — Revert "Revert call intro  time reduced"  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-02-01** — Revert call intro  time reduced  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-02-02** — adoption report createdAt column diuusplayed  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-02-02** — interviewScore projected  
  _touched: `src/user-interview/user-interview.service.ts`_
- **2026-02-04** — vertex ai integration  
  _touched: `package-lock.json`, `package.json`, `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-02-04** — fixed repittition and response time reduced ,also bot was not using embeddings  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-02-04** — device type not showing in adoption fixed  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-02-04** — date filter removed fro adoption  
  _touched: `src/users/users.controller.ts`_
- **2026-02-06** — vertex AI integrated  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-auth.service.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-06** — Revert "accion campaign enabled"  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-02-06** — accion campaign enabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-02-06** — gemini integrated  
  _touched: `package-lock.json`, `package.json`, `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-02-08** — campaign call result generation for vertex AI  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-02-09** — googler credentiuals added  
  _touched: `.github/workflows/dev-deployment.yml`, `.github/workflows/prod-deployment.yml`, `.github/workflows/test-deployment.yml`_
- **2026-02-09** — silence issues resolved  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-09** — end_Call made conditional  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-09** — stratigle p[rod org enabled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-02-09** — vertex AI timeout to 1 sec  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-09** — max_output tokens added for vertex AI sesssion  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-09** — silence timeout added of 10 secs  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`, `src/campaign/campaign.controller.ts`_
- **2026-02-09** — vertex AI integrated for twillio  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`, `src/campaign/campaign.controller.ts`_
- **2026-02-10** — code refactored for veretx AI  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-auth.service.ts`_
- **2026-02-10** — conversation token for  vertex AI tracking implemented  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-10** — twillio settings disbaled  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-02-10** — hangup tool timeout removed  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-11** — interuppt sensitivity reduced for vertexAI  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-11** — end call tool condition fix for vertex AI  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-11** — token cached for vertex AI  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-caching.service.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-11** — gender issue resolved for realtime mode in heygen  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-02-12** — speech sensistivity made dynamic  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-12** — call end issue resolved  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-02-12** — timeout reduced to 9 seconds  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-13** — filter added in manager feedback dashboard  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2026-02-13** — last active disabled on impersonation  
  _touched: `src/dashboard/dashboard.controller.ts`_
- **2026-02-16** — threshold for VAD increased  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-16** — language parameter passed to model instead of detecting from getSystemPrompt  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-02-16** — lastActivity update on imperosnation handled for other pages  
  _touched: `src/users/users.controller.ts`_
- **2026-02-17** — Revert "google STT for ai nalaysis for campaign call implemented"  
  _touched: `package-lock.json`, `package.json`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2026-02-17** — google STT for ai nalaysis for campaign call implemented  
  _touched: `package-lock.json`, `package.json`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2026-02-17** — Revert "gemini free tier credentials added"  
  _touched: `.github/workflows/dev-deployment.yml`, `.github/workflows/prod-deployment.yml`, `.github/workflows/test-deployment.yml`_
- **2026-02-17** — gemini free tier credentials added  
  _touched: `.github/workflows/dev-deployment.yml`, `.github/workflows/prod-deployment.yml`, `.github/workflows/test-deployment.yml`_
- **2026-02-18** — gemini api key aDDED  
  _touched: `.github/workflows/dev-deployment.yml`, `.github/workflows/prod-deployment.yml`, `.github/workflows/test-deployment.yml`_
- **2026-02-18** — camp call transcript regeneration with chirp  
  _touched: `package.json`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/campaign/entities`_
- **2026-02-18** — otp on whatsapp for forgot password  
  _touched: `src/auth/dto`, `src/users/users.controller.ts`, `src/whatsapp/whatsapp.service.ts`_
- **2026-02-19** — phone number login and email both option fofr forgot password  
  _touched: `src/users/users.controller.ts`_
- **2026-02-19** — silence timeout removed  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-19** — sms service integrated for otp  
  _touched: `src/plivo/plivo.module.ts`, `src/plivo/plivo.service.ts`, `src/users/users.controller.ts`, `src/users/users.module.ts`_
- **2026-02-19** — chirp chunking moved to result processing  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-02-20** — chunking transcription implemented for heygen  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-02-22** — AI start and AI interruption choices enabled  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/dto`, `src/campaign/entities`_
- **2026-02-23** — language issue fixed in campaign call  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/helpers.ts`_
- **2026-02-24** — Revert "whatsapp and eval reports select col issue fixed"  
  _touched: `src/users/users.controller.ts`_
- **2026-02-24** — whatsapp and eval reports select col issue fixed  
  _touched: `src/users/users.controller.ts`_
- **2026-02-24** — system prompt for interruption handling added  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-24** — threshold for interrruption increased  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-24** — select column issue fixed  
  _touched: `src/users/users.controller.ts`_
- **2026-02-24** — camp call sensitive to interruption reesolved  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-02-25** — sms integration with DLT details  
  _touched: `src/app.module.ts`, `src/plivo/plivo.controller.ts`, `src/plivo/plivo.module.ts`, `src/plivo/plivo.service.ts`_
- **2026-02-25** — roleplay generation default lang to english only  
  _touched: `src/chapters/chapters.controller.ts`, `src/constants.ts`_
- **2026-02-26** — feedback filters matched with report section filters  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2026-02-26** — filters for training overall activity fixed  
  _touched: `src/user-interview/user-interview.controller.ts`, `src/user-interview/user-interview.service.ts`, `src/users/users.controller.ts`_
- **2026-02-26** — consumer for overall activity added  
  _touched: `src/consumer.service.ts`, `src/users/users.controller.ts`_
- **2026-02-27** — seperate prompt for campaign call  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-02-27** — Revert "duplicate variable removed"  
  _touched: `.github/workflows/prod-deployment.yml`_
- **2026-02-27** — remaining users handled in feedbacks  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`_
- **2026-02-27** — feedback dashboard deleted filter added  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`_
- **2026-02-27** — seperate prompt fro campaign calls  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-02-27** — duplicate variable removed  
  _touched: `.github/workflows/prod-deployment.yml`_
- **2026-02-27** — roleplay report fixed exceeding bson size limit  
  _touched: `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`_
- **2026-02-27** — training overall activity columns fixed  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-02-27** — filter prod issue fixed  
  _touched: `src/users/users.controller.ts`_

## 2026-03  (60 commits)

- **2026-03-02** — fix/department column not showing in overall training report download  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-03-02** — feedback remaining users employee details also added  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`_
- **2026-03-02** — logs of training improved  
  _touched: `src/chapters/chapters.controller.ts`, `src/helpers.ts`_
- **2026-03-04** — token tracking for ppt video enabled  
  _touched: `src/bot/bot.controller.ts`_
- **2026-03-04** — token usage tracking for document module  
  _touched: `src/bot/bot.controller.ts`, `src/bot/bot.module.ts`, `src/organizations/entities`, `src/usage/usage-tracker.service.ts`_
- **2026-03-04** — billing logs for individual roleplay coach bot activities assessment generation  
  _touched: `src/activities/activities.controller.ts`, `src/activities/activities.module.ts`, `src/activities/activities.service.ts`, `src/assesment-results/assesment-results.controller.ts`_
- **2026-03-04** — data for bulk generator billing dashboard added  
  _touched: `src/app.module.ts`, `src/chapters/chapters.controller.ts`, `src/chapters/chapters.module.ts`, `src/organizations/entities`_
- **2026-03-04** — enhanced user script and Ai intepreation added in scripts array  
  _touched: `src/ai-examiner/DTO`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/s3/s3.service.ts`_
- **2026-03-05** — generate with AI token tracking implmented  
  _touched: `src/bot/bot.controller.ts`, `src/bot/bot.service.ts`, `src/bot/dto`, `src/usage/usage-tracker.service.ts`_
- **2026-03-05** — roleplay video token tracking added  
  _touched: `src/chapters/chapters.controller.ts`, `src/chapters/chapters.module.ts`, `src/chapters/chapters.service.ts`, `src/usage/usage.module.ts`_
- **2026-03-05** — assement result globaly history page code ddeleted due to conflict restored  
  _touched: `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.service.ts`_
- **2026-03-05** — history page gloabl and individual module page fixes  
  _touched: `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.service.ts`, `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`_
- **2026-03-05** — overall multi select training filter fixed  
  _touched: `src/users/users.controller.ts`_
- **2026-03-06** — tracking for email sent enabled  
  _touched: `src/campaign/campaign.controller.ts`, `src/consumer.service.ts`, `src/email/email.module.ts`, `src/email/email.service.ts`_
- **2026-03-06** — token tracking for campaign call implemented  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`, `src/usage/usage-tracker.service.ts`_
- **2026-03-06** — roleplay and coach logging implemented  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-12** — Merge pull request #2209 from mple-ai/feat/fast-sms  
  _touched: `src/sms/sms.service.ts`, `src/users/users.controller.ts`, `src/users/users.module.ts`_
- **2026-03-12** — fast sms api service integrated  
  _touched: `src/sms/sms.service.ts`, `src/users/users.controller.ts`, `src/users/users.module.ts`_
- **2026-03-12** — deleted users logic implemented  
  _touched: `src/roleplay/roleplay.service.ts`, `src/user-interview/user-interview.service.ts`, `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-03-12** — campaign chirp transcription issue fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-03-13** — coverage perentage removed from coach reports  
  _touched: `src/users/users.controller.ts`_
- **2026-03-13** — coverage percentage removed from actvities coach report  
  _touched: `src/csvHelper.ts`, `src/users/users.controller.ts`_
- **2026-03-13** — billing metric ui implmented  
  _touched: `src/usage/usage-tracker.controller.ts`, `src/usage/usage-tracker.service.ts`, `src/usage/usage.module.ts`_
- **2026-03-17** — tabular ui for billing dashboard  
  _touched: `src/usage/usage-tracker.controller.ts`, `src/usage/usage-tracker.service.ts`_
- **2026-03-17** — strict audio implementation  
  _touched: `src/audio/audio.gateway.ts`, `src/roleplay/entities`_
- **2026-03-18** — roleplay implementation done  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/roleplay/roleplay.service.ts`_
- **2026-03-19** — strict audio implemented for user roelplay also  
  _touched: `src/roleplay/dto`, `src/roleplay/entities`_
- **2026-03-20** — vad parameters fine tuned  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-20** — unnecessary llm cal for translation hint removed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-03-20** — voices binded for strict Audio  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-20** — end_call toolfor strict audio implmented  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-03-20** — hins issues fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-03-23** — hint to be emitted after AI donespeaking  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-03-23** — org settings made for strict audio  
  _touched: `src/users/users.controller.ts`_
- **2026-03-23** — repition issue resolved  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-03-23** — session initalization ,tool issue and ai reponses improved  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-03-24** — vertex AI roleplay prompt to follow ideal conversation  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-03-24** — default voice option added  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-24** — result saving made consistent  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-24** — strict audio org setting  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/users/users.controller.ts`_
- **2026-03-24** — prevent interruption handled in backend also  
  _touched: `src/audio/audio.gateway.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-03-24** — mic unmutes issue resolved  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-24** — repeat issues fixed and end call toll abruptly fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-03-25** — language switcher based on org setting}  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/users/users.controller.ts`_
- **2026-03-25** — language made as organization setting  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/users/users.controller.ts`_
- **2026-03-25** — silence duration increased  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-25** — activity handler for prevent interruption impleemnted  
  _touched: `src/audio/audio.gateway.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-03-25** — orgsetting fetch endpoint made unprotected  
  _touched: `src/organizations/organizations.controller.ts`, `src/organizations/organizations.service.ts`_
- **2026-03-26** — wrong hints andd role switching issue fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-03-26** — manual drop audio condition removed  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-26** — added accents for strict audio roleplay  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-03-27** — sms feature for reset and new emplopyee creation  
  _touched: `src/sms/sms.service.ts`, `src/users/users.controller.ts`_
- **2026-03-27** — scrictAudio option projected in roelplaydata  
  _touched: `src/roleplay/roleplay.controller.ts`_
- **2026-03-27** — system prompt enhanced for strictAudio session  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-03-28** — hints prompt refined  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-03-29** — intro screechy noise fixed  
  _touched: `src/bot/bot.controller.ts`, `src/bot/dto`_
- **2026-03-30** — roleplay for campaign  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-03-30** — multilingual projected in local storage  
  _touched: `src/users/users.controller.ts`_
- **2026-03-30** — strictAudio option in demoroleplays  
  _touched: `src/shortlinks/shortlinks.controller.ts`_
- **2026-03-31** — roleplay prompt refined  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_

## 2026-04  (66 commits)

- **2026-04-01** — whastapp roleplay implmented  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/chapters/chapters.module.ts`_
- **2026-04-02** — prompt improved  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-02** — new org setting added for whastapp roleplays  
  _touched: `src/organizations/entities`, `src/organizations/organizations.service.ts`, `src/user-books/user-books.controller.ts`_
- **2026-04-02** — organization setting added for whatsapp roleplay  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/user-books/user-books.controller.ts`_
- **2026-04-02** — accenet instruction added  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-04-02** — await added  
  _touched: `src/user-books/user-books.controller.ts`_
- **2026-04-02** — voices binded ,maxoutputToken added and NO_INTERRUPTION added  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/helpers.ts`_
- **2026-04-03** — result pdf on whatsapp  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-03** — Merge pull request #2261 from mple-ai/tokens-pitch-partner  
  _touched: `src/audio/openaiSTT.gateway.ts`_
- **2026-04-03** — token tracking per script implement  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-04-03** — additional prompt added in roleplay prompt  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-04-05** — prewarm for whatsapp roleplay session  
  _touched: `src/whatsapp/whatsapp.controller.ts`_
- **2026-04-05** — ai voice in whatsapp roleplay result fix  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.controller.ts`_
- **2026-04-06** — pause option in feedback form  
  _touched: `src/manager-feedback/dto`, `src/manager-feedback/entities`, `src/manager-feedback/manager-feedback.service.ts`_
- **2026-04-06** — pdf download issue fixed for downloading media  
  _touched: `src/s3/s3.controller.ts`, `src/s3/s3.service.ts`_
- **2026-04-06** — token binding for gemini roleplay session  
  _touched: `src/audio/audio.gateway.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-04-06** — whatsapp trigger after DB update  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-06** — hard coded condition to send whatsapp report removed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-06** — redundant ai analysis fixed for whatsapp roileplay  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-04-07** — accents in pitch partner  
  _touched: `src/audio/openaiSTT.gateway.ts`, `src/helpers.ts`_
- **2026-04-08** — whatsapp logging for roleplay call and roleplay -reminder  
  _touched: `src/roleplay/roleplay.service.ts`, `src/user-books/user-books.controller.ts`, `src/whatsapp/whatsapp.service.ts`_
- **2026-04-08** — cron auth guard added  
  _touched: `src/roleplay/roleplay.controller.ts`_
- **2026-04-08** — roleplay reminder for phone call  
  _touched: `src/books/entities`, `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`, `src/whatsapp/whatsapp.service.ts`_
- **2026-04-09** — scripts timestamp issue fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-09** — endcall repeat issue fixed  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-04-09** — feedback deleted bug fix  
  _touched: `src/manager-feedback/manager-feedback.service.ts`_
- **2026-04-09** — accents in campaigns  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-04-10** — overall activity time spent showing fixed  
  _touched: `src/users/users.controller.ts`_
- **2026-04-10** — userStartTimestamp added in transcription  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-04-10** — campaign message template changed  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-04-13** — whatsapp message broadcast template without image added  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-04-13** — roleplay session type included in activity reports  
  _touched: `src/csvHelper.ts`, `src/users/users.controller.ts`_
- **2026-04-14** — fix-names not showing on whastapp campaign report  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-04-14** — whastapp result disabled for demo rolplays  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`_
- **2026-04-14** — filters on leaderboard  
  _touched: `src/organizations/dto`, `src/organizations/organizations.controller.ts`, `src/organizations/organizations.service.ts`, `src/users/users.controller.ts`_
- **2026-04-15** — activies section manager hierarchy added  
  _touched: `src/assesment-results/assesment-results.service.ts`, `src/roleplay/roleplay.controller.ts`, `src/user-interview/user-interview.controller.ts`, `src/users/users.controller.ts`_
- **2026-04-15** — manager hierarchy implmented for reports section  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-04-15** — error handling addded  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-15** — using enhaced transcript for roleplay result evaluation  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-16** — token tracking for billing ui in campaigns  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-04-16** — provide hints tool call in vertex roleplay made conditional  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-04-16** — hardcoded email removed  
  _touched: `src/email/email.service.ts`_
- **2026-04-16** — manager hierarchy for activities filter options  
  _touched: `src/users/users.controller.ts`_
- **2026-04-16** — manager hierarchy for training dashboard  
  _touched: `src/users/users.controller.ts`_
- **2026-04-16** — manager filter for training page added  
  _touched: `src/email/email.service.ts`, `src/user-interview/user-interview.controller.ts`, `src/users/users.controller.ts`_
- **2026-04-16** — activities report section manager hierarchy added  
  _touched: `src/users/users.controller.ts`_
- **2026-04-17** — image tracking an d few UI improvements  
  _touched: `src/bot/bot.controller.ts`, `src/organizations/entities`, `src/usage/usage-tracker.service.ts`_
- **2026-04-17** — billing logging improved  
  _touched: `src/activities/activities.controller.ts`, `src/ai-examiner/ai-examiner.controller.ts`, `src/assesment-results/assesment-results.controller.ts`, `src/audio/audio.gateway.ts`_
- **2026-04-17** — token tracking for pitchpartner for billing UI  
  _touched: `src/audio/openaiSTT.gateway.ts`_
- **2026-04-17** — old llm call for answer enhance ment commented  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`_
- **2026-04-20** — org filter for billing  
  _touched: `src/usage/usage-tracker.service.ts`_
- **2026-04-20** — plivo concurrency limit handled  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/whatsapp/whatsapp.controller.ts`, `src/whatsapp/whatsapp.service.ts`_
- **2026-04-21** — token tracking with input and output token usage  
  _touched: `src/activities/activities.controller.ts`, `src/ai-examiner/ai-examiner.controller.ts`, `src/assesment-results/assesment-results.controller.ts`, `src/audio/audio.gateway.ts`_
- **2026-04-22** — partner admin fucntionality  
  _touched: `src/users/dto`, `src/users/entities`, `src/users/users.controller.ts`_
- **2026-04-23** — deelted added in reports filters  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-04-23** — fixing timestap update in DB for gemini session of roleplays  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-04-24** — called ended prematurely when AI speaks first enabled  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-04-27** — bug aispeakfirst , ai interrupted when instantly spoke hello after picking up the call  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-04-27** — otp 10 min expiry added  
  _touched: `src/users/entities`, `src/users/users.controller.ts`_
- **2026-04-27** — mfa on sms  
  _touched: `src/sms/sms.service.ts`, `src/users/users.controller.ts`_
- **2026-04-27** — whatsapp template rotation  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-04-28** — whatsapp nudge tool for campaign  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-04-28** — managers added in leaderboard  
  _touched: `src/organizations/organizations.service.ts`_
- **2026-04-29** — whastapp message trim to not exceed character limit  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-04-29** — location projection added  
  _touched: `src/roleplay/roleplay.controller.ts`_
- **2026-04-29** — campaign call incompelte and reminder implemented  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`, `src/campaign/campaign.service.ts`_

## 2026-05  (54 commits)

- **2026-05-04** — Ai speak first code made robust  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-05-04** — ai interrruptied even prevent intrruption on fixed  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-05-04** — indian accent issue fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-05-04** — trigger ai msg loggin in db  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-05-05** — hierachy not implemented on report UI  
  _touched: `src/users/users.controller.ts`_
- **2026-05-05** — call me now button type changed  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-05-05** — Revert "2 demo doc for same capign call fixed"  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-05-05** — 2 demo doc for same capign call fixed  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-05-06** — call Link template change  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-05-06** — mfa sms otp for admin  
  _touched: `src/users/users.controller.ts`_
- **2026-05-07** — ssml applied for google  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-05-07** — prompt instruction made precise  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-05-07** — visit website button for whjatsapp Roleplay  
  _touched: `src/whatsapp/whatsapp.controller.ts`, `src/whatsapp/whatsapp.service.ts`_
- **2026-05-08** — end by user strict Audio added  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-05-08** — global history page improvements  
  _touched: `src/activities/activities.service.ts`, `src/assesment-results/assesment-results.service.ts`, `src/user-interview/user-interview.service.ts`_
- **2026-05-08** — typescript issues and logging added  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-05-11** — endByUser  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-05-12** — end call abrupty fixed  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-05-12** — overall activity bug  
  _touched: `src/users/users.controller.ts`_
- **2026-05-12** — updated reports timespents with session duration  
  _touched: `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`_
- **2026-05-13** — training status in overall reports  
  _touched: `src/users/users.controller.ts`_
- **2026-05-13** — implemented passing score in whatsapp flows  
  _touched: `src/users/users.module.ts`, `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2026-05-13** — secret added  
  _touched: `.github/workflows/dev-deployment.yml`_
- **2026-05-13** — whatsapp quiz passing score added  
  _touched: `src/whatsapp-coach/whatsapp-coach.module.ts`, `src/whatsapp-coach/whatsapp-coach.service.ts`_
- **2026-05-13** — whatsapp log format change  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-05-13** — bullet hint language issue  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-05-14** — whatsapp history pipeline optimized  
  _touched: `src/whatsapp/whatsapp.service.ts`_
- **2026-05-14** — employee code column made default accross user reports  
  _touched: `src/activities/activities.service.ts`, `src/assesment-results/assesment-results.service.ts`, `src/csvHelper.ts`, `src/roleplay/roleplay.service.ts`_
- **2026-05-15** — auth guard added for cron bulk pwd reset  
  _touched: `src/users/users.controller.ts`_
- **2026-05-15** — bulk password reset implemented  
  _touched: `src/users/dto`, `src/users/entities`, `src/users/users.controller.ts`, `src/users/users.module.ts`_
- **2026-05-18** — bulk delete and bulk status change implemented  
  _touched: `src/users/dto`, `src/users/entities`, `src/users/users.controller.ts`, `src/users/users.module.ts`_
- **2026-05-18** — bulk delete implmented  
  _touched: `src/users/dto`, `src/users/entities`, `src/users/users.controller.ts`, `src/users/users.module.ts`_
- **2026-05-19** — bug fix endBy user  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-05-19** — cmapaign call bug fixes  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-05-20** — other modules also added in transpose view  
  _touched: `src/users/users.controller.ts`_
- **2026-05-20** — traning completion to assigned column added  
  _touched: `src/users/users.controller.ts`_
- **2026-05-20** — overall reports transposed  
  _touched: `src/users/users.controller.ts`_
- **2026-05-20** — removing pending evaluations from activities tab  
  _touched: `src/user-interview/user-interview.controller.ts`_
- **2026-05-20** — feedback dashboard bug fixed  
  _touched: `src/customer/customer.service.ts`, `src/manager-feedback/manager-feedback.controller.ts`, `src/manager-feedback/manager-feedback.service.ts`, `src/users/users.service.ts`_
- **2026-05-21** — hint issue resolved  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-05-21** — new utility template added  
  _touched: `src/campaign/campaign.service.ts`_
- **2026-05-22** — fixed unnecessary end call tool  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-05-25** — end call reason added in report  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/roleplay/entities`_
- **2026-05-25** — whatsapp templates changed to utility  
  _touched: `src/whatsapp/whatsapp.service.ts`_
- **2026-05-25** — assamese and ounjabi language added  
  _touched: `src/audio/audio.gateway.ts`, `src/helpers.ts`, `src/ttsVoices.ts`, `src/utilities/languages.util.ts`_
- **2026-05-26** — roleplay report stastus update  
  _touched: `src/csvHelper.ts`, `src/roleplay/roleplay.service.ts`_
- **2026-05-27** — overall report transpose flag  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/organizations/organizations.helper.ts`, `src/users/users.controller.ts`_
- **2026-05-28** — whatsapp messge based  on admin choice  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/campaign/campaign.service.ts`, `src/doctor/doctor.service.ts`, `src/organizations/organizations.service.ts`_
- **2026-05-28** — Merge pull request #2491 from mple-ai/overall-activity-bug-fix  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-05-28** — overall activity bug fix  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-05-29** — servier end point for fetching employee changed  
  _touched: `src/users/users.controller.ts`_
- **2026-05-29** — call link mesage on launching campaign  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/campaign/entities`_
- **2026-05-29** — servier manager issue resolved  
  _touched: `src/users/users.service.ts`_
- **2026-05-29** — servier new employee addition logic  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_

## 2026-06  (49 commits)

- **2026-06-01** — weekly roleplay reminder to manager  
  _touched: `src/whatsapp/whatsapp.service.ts`_
- **2026-06-01** — regex matching improved for overall reports  
  _touched: `src/users/users.controller.ts`_
- **2026-06-01** — unnnecessary send call log reminder calls removed  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`_
- **2026-06-01** — transpose report condition changed  
  _touched: `src/users/users.controller.ts`_
- **2026-06-01** — reporting manager deleted check implemented  
  _touched: `src/users/users.controller.ts`_
- **2026-06-01** — bulk training assignment added  
  _touched: `src/user-books/entities`, `src/user-books/user-books.controller.ts`, `src/user-books/user-books.module.ts`_
- **2026-06-02** — unit for servier added  
  _touched: `src/users/dto`, `src/users/entities`, `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-06-02** — whatsapp roelplay issue fixed  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/audio/audio.gatewayV2.ts`, `src/roleplay/roleplay.controller.ts`_
- **2026-06-02** — manager alerts made conditional on org setting  
  _touched: `src/organizations/entities`, `src/whatsapp/whatsapp.service.ts`_
- **2026-06-03** — email issue for demoroleplay  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/roleplay/entities`, `src/roleplay/roleplay.controller.ts`_
- **2026-06-03** — bulk assign training template changes  
  _touched: `src/user-books/user-books.controller.ts`_
- **2026-06-03** — employeeCode added in whastapp reports  
  _touched: `src/assignments/assignments.controller.ts`_
- **2026-06-03** — org setting for bulk training assignment  
  _touched: `src/organizations/dto`, `src/organizations/entities`_
- **2026-06-04** — password expiry implemented  
  _touched: `src/auth/auth.guard.ts`, `src/main.ts`, `src/users/users.controller.ts`_
- **2026-06-04** — token logging improved  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/openaiSTT.gateway.ts`, `src/chat/chat.service.ts`, `src/chatwithdata/chatwithdata.service.ts`_
- **2026-06-05** — mfa magic link bug resolved  
  _touched: `src/users/users.controller.ts`_
- **2026-06-05** — password expiry warning everday once last 5 days  
  _touched: `src/auth/auth.guard.ts`, `src/users/users.controller.ts`_
- **2026-06-08** — latency issue and detailed logging added  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/vertex-ai-session-wrapper.ts`_
- **2026-06-09** — whatsapp roleplay config changes for optimization  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-06-09** — HIERACHIAL REPORT FOR RESP5 CAMPAIGN  
  _touched: `image_genrate_content/camp-resp5-master-sheet/rbm-abm-mapping.csv`, `src/helpers.ts`_
- **2026-06-10** — gemini session wrapper  
  _touched: `src/audio/audio.gatewayV2.ts`, `src/audio/gemini-session-wrapper.ts`_
- **2026-06-11** — alkem pwd reset issue  
  _touched: `src/users/users.controller.ts`_
- **2026-06-11** — gemini session wrapper  
  _touched: `package.json`, `src/audio/audio.gateway.ts`, `src/audio/audio.gatewayV2.ts`, `src/audio/gemini-session-wrapper.ts`_
- **2026-06-11** — user login url changes  
  _touched: `src/users/users.controller.ts`_
- **2026-06-12** — gemini session binded with org settings  
  _touched: `src/audio/audio.gateway.ts`, `src/audio/audio.gatewayV2.ts`, `src/organizations/dto`, `src/organizations/entities`_
- **2026-06-12** — end-call issues fixed  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-06-15** — ppt coach improvements  
  _touched: `src/audio/openaiSTT.gateway.ts`, `src/bot/bot.controller.ts`, `src/bot/bot.service.ts`, `src/bot/dto`_
- **2026-06-17** — hotfix ai audio not beiong recorded  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-06-17** — twillio support removed from startegile  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-06-18** — whatsapp roleplay fix  
  _touched: `src/audio/audio.gatewayV2.ts`_
- **2026-06-18** — phone number added in activites report  
  _touched: `src/activities/activities.service.ts`, `src/assesment-results/assesment-results.service.ts`, `src/csvHelper.ts`, `src/roleplay/roleplay.service.ts`_
- **2026-06-18** — phone number added in report section  
  _touched: `src/activities/activities.service.ts`, `src/roleplay/roleplay.service.ts`, `src/users/users.controller.ts`_
- **2026-06-19** — feedback issue fixed  
  _touched: `src/user-interview/dto`_
- **2026-06-19** — whatsapp out out org condiTION ADDED  
  _touched: `src/users/users.controller.ts`_
- **2026-06-19** — empl dashboard fix  
  _touched: `src/dashboard/dashboard.controller.ts`, `src/user-interview/user-interview.service.ts`_
- **2026-06-22** — campaingn transcription issue fixed  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gatewayV2.ts`_
- **2026-06-23** — ideal answer for question of coachv2 added in prompt as well while training coach  
  _touched: `src/audio/openaiSTT.gateway.ts`, `src/bot/dto`, `src/bot/entities`, `src/roleplay/roleplay.controller.ts`_
- **2026-06-24** — templates moved to utility  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/chat/chat.service.ts`, `src/users/users.service.ts`_
- **2026-06-24** — assessment question category implemented  
  _touched: `src/assesment-results/assesment-results.service.ts`, `src/chapters/chapters.controller.ts`, `src/chapters/dto`, `src/chapters/entities`_
- **2026-06-24** — time fixes and additional columns in reports  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/roleplay/roleplay.controller.ts`_
- **2026-06-24** — campaign trigger ai call optimized  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-06-25** — orgid added in query params of demo link for campaigns  
  _touched: `src/campaign/campaign.controller.ts`_
- **2026-06-25** — not updating lastactivtiy for impersonation  
  _touched: `src/auth/auth.guard.ts`, `src/users/entities`, `src/users/users.controller.ts`_
- **2026-06-25** — filter only managers for assigning feedback  
  _touched: `src/manager-feedback/manager-feedback.controller.ts`_
- **2026-06-26** — gemini roleplay flag off by default  
  _touched: `src/organizations/entities`_
- **2026-06-26** — issues link hardocded in global bot prompt  
  _touched: `src/chat/chat.service.ts`_
- **2026-06-29** — guadrail for 2 way audio gemini added  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-06-30** — Qr based AI calling for whatsapp  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/campaign/dto`, `src/whatsapp/whatsapp.controller.ts`_
- **2026-06-30** — campaign call via filling form  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/campaign/dto`_

## 2026-07  (28 commits)

- **2026-07-01** — auth guard added for schedulers  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/roleplay/roleplay.controller.ts`, `src/user-interview/user-interview.controller.ts`, `src/users/users.controller.ts`_
- **2026-07-01** — QR message campaigId encrypted and message changed  
  _touched: `src/whatsapp/whatsapp.controller.ts`_
- **2026-07-01** — ai watermark added  
  _touched: `src/assets/ai-content-watermark.svg`, `src/bot/bot.controller.ts`, `src/bot/bot.service.ts`, `src/bot/dto`_
- **2026-07-02** — bulk generator assessmentdifficuly added  
  _touched: `src/assesment-results/assesment-results.controller.ts`, `src/assesment-results/assesment-results.service.ts`, `src/chapters/chapters.service.ts`, `src/chapters/dto`_
- **2026-07-02** — prompt improvmeent for campaign whatsapp nudge so avoid false positive nudges  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-07-03** — path issue in build version for watermark resolved  
  _touched: `src/bot/bot.service.ts`_
- **2026-07-06** — new languages for live api added  
  _touched: `src/audio/audio.gateway.ts`, `src/audio/openaiSTT.gateway.ts`_
- **2026-07-06** — assessment bug fixes  
  _touched: `src/books/books.service.ts`_
- **2026-07-06** — Revert "assessment bug fixes"  
  _touched: `src/books/books.service.ts`_
- **2026-07-07** — date range added to feedback  
  _touched: `src/constants.ts`, `src/manager-feedback/dto`, `src/manager-feedback/entities`, `src/manager-feedback/manager-feedback.service.ts`_
- **2026-07-08** — hint without ideal converation is working  
  _touched: `src/roleplay/dto`, `src/roleplay/entities`, `src/roleplay/roleplay.controller.ts`, `src/roleplay/roleplay.service.ts`_
- **2026-07-13** — department and zone column added in greenlamp report  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-07-13** — org settings improvements  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/organizations/organizations.service.ts`_
- **2026-07-13** — add sequential check for video module completion  
  _touched: `src/users/users.controller.ts`, `src/video-current-time/video-current-time.service.ts`_
- **2026-07-14** — issues page minor improvements  
  _touched: `src/users/users.controller.ts`_
- **2026-07-15** — org settings improvements  
  _touched: `src/organizations/entities`, `src/organizations/organizations.service.ts`_
- **2026-07-17** — multi slect questions in v2 coach  
  _touched: `src/audio/openaiSTT.gateway.ts`_
- **2026-07-18** — url as kb in vertex rag  
  _touched: `src/bot/bot.controller.ts`, `src/bot/bot.service.ts`_
- **2026-07-22** — result status added check for min_duration  
  _touched: `src/roleplay/roleplay.service.ts`_
- **2026-07-22** — sheet Id updated  
  _touched: `src/kpi-dashboard/kpi-dashboard.service.ts`_
- **2026-07-22** — missed hcp trends  
  _touched: `src/kpi-dashboard/kpi-dashboard.service.ts`_
- **2026-07-24** — new endpoint for greenlamp -report  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-07-24** — new ui employee dashboard  
  _touched: `src/dashboard/dashboard.controller.ts`, `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-07-27** — user speak and AI speak timestamp issue fixed  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-07-27** — fix: support case-insensitive SCORM manifest attributes  
  _touched: `src/books/books.controller.ts`_
- **2026-07-28** — video template added for whastapp campagin  
  _touched: `src/admin/admin.controller.ts`, `src/admin/dto`, `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-07-30** — timestamp fix for old flow  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/roleplay/roleplay.controller.ts`_
- **2026-07-31** — selloCloud integration for campaigns  
  _touched: `src/app.module.ts`, `src/sellocloud/dto`, `src/sellocloud/sellocloud.controller.ts`, `src/sellocloud/sellocloud.module.ts`_

## 2026-08  (51 commits)

- **2026-08-03** — roleplay as pending and not count in training completion if attempted without hints  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/roleplay/roleplay.controller.ts`, `src/training-progress/training-progress.service.ts`_
- **2026-08-03** — new uregistration tility template with privacy policy  
  _touched: `src/users/users.service.ts`_
- **2026-08-03** — fix for whatsapp onboarding template  
  _touched: `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-08-04** — template name changed  
  _touched: `src/users/users.service.ts`_
- **2026-08-05** — new number added for whatsapp  
  _touched: `package-lock.json`, `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/assignments/assignments.controller.ts`_
- **2026-08-05** — whatsapp report fix for cmapaign  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/whatsapp/whatsapp.service.ts`_
- **2026-08-06** — deleted chapter handled  
  _touched: `src/activities/activities.controller.ts`, `src/activities/activities.service.ts`, `src/activities/entities`, `src/assesment-results/assesment-results.controller.ts`_
- **2026-08-07** — danone kpi UI improvement  
  _touched: `src/kpi-dashboard/kpi-dashboard.service.ts`_
- **2026-08-10** — full explaination for ppt v2 coach  
  _touched: `src/audio/openaiSTT.gateway.ts`_
- **2026-08-11** — trim private key  
  _touched: `src/common/utils`_
- **2026-08-12** — empty response from gemini handled for roleplay  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-08-12** — stale changes from local fixed  
  _touched: `src/whatsapp/whatsapp-credentials.service.ts`_
- **2026-08-12** — new secret for whatsapp credentials  
  _touched: `.github/workflows/prod-deployment-v2.yml`, `.github/workflows/test-deployment-v2.yml`, `.gitignore`, `src/main.ts`_
- **2026-08-12** — roleplay bug disconnects before inactivity timer  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-08-13** — whatsapp number flow made more simple  
  _touched: `src/common/utils`, `src/main.ts`, `src/organizations/entities`, `src/whatsapp/dto`_
- **2026-08-13** — end call tool for db for roleplay  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-08-13** — translate intro calls in batching  
  _touched: `src/bot/bot.controller.ts`, `src/bot/bot.service.ts`_
- **2026-08-13** — mismatch update script  
  _touched: `scripts/congnito-mongo-mistmatch-update.js`_
- **2026-08-13** — user discrepancy check script  
  _touched: `scripts/cognito-mongo-reconcile.js`_
- **2026-08-14** — Merge pull request #2889 from mple-ai/hotfix/breahtfree-faqs  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-08-14** — breahtefree inhalers fix  
  _touched: `src/ai-examiner/ai-examiner.service.ts`_
- **2026-08-14** — breathefree bug fix  
  _touched: `src/shortlinks/shortlinks.controller.ts`_
- **2026-08-14** — heygen billing made accurate  
  _touched: `src/audio/audio.gateway.ts`, `src/organizations/entities`, `src/roleplay/dto`, `src/roleplay/entities`_
- **2026-08-17** — unassinged users history also included in overall  
  _touched: `src/users/users.controller.ts`_
- **2026-08-17** — custom role for bulk upload  
  _touched: `src/assets/sample_file.xlsx`, `src/users/users.controller.ts`, `src/users/users.service.ts`_
- **2026-08-17** — capability added for danone  
  _touched: `src/kpi-dashboard/kpi-dashboard.service.ts`_
- **2026-08-18** — ppt v2 coach fix for not voicing instrcution meant for it , to the user  
  _touched: `src/audio/openaiSTT.gateway.ts`_
- **2026-08-19** — overall reports completion percetage fix  
  _touched: `src/users/users.controller.ts`_
- **2026-08-19** — sello cloud result push endpoint integrated  
  _touched: `src/ai-examiner/ai-examiner.controller.ts`, `src/ai-examiner/ai-examiner.module.ts`, `src/sellocloud/sellocloud.service.ts`_
- **2026-08-20** — Merge pull request #2925 from mple-ai/hotfix/breathefree-new-languages  
  _touched: `src/ai-examiner/ai-examiner.service.spec.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/chat/chat.service.ts`_
- **2026-08-20** — video bug fix for breathefree  
  _touched: `src/ai-examiner/ai-examiner.service.spec.ts`, `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/chat/chat.service.ts`_
- **2026-08-20** — new google chirpvoices added  
  _touched: `src/audio/audio.gateway.ts`_
- **2026-08-21** — custome behaviour for roleplay  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/chat/chat.service.ts`, `src/roleplay/entities`, `src/roleplay/roleplay.controller.ts`_
- **2026-08-24** — added findfaqs and image matching live api response  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`_
- **2026-08-24** — sello cloud limitations on minutes consumed  
  _touched: `src/sellocloud/sellocloud.module.ts`, `src/sellocloud/sellocloud.service.ts`_
- **2026-08-24** — sello cloud integration  
  _touched: `src/sellocloud/sellocloud.service.ts`_
- **2026-08-24** — magicLogin link work only once  
  _touched: `src/users/users.controller.ts`_
- **2026-08-25** — tenant privacy policy dynamic  
  _touched: `scripts/backfill-tenant-privacy-policy.js`, `src/auth/dto`, `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`_
- **2026-08-25** — sello client token added  
  _touched: `src/sellocloud/sellocloud.service.ts`_
- **2026-08-25** — scorm upload process changed  
  _touched: `src/admin/admin.controller.ts`, `src/admin/dto`, `src/books/books.controller.ts`, `src/books/dto`_
- **2026-08-25** — credentials resend for admin  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/users/credential-draft.service.ts`, `src/users/dto`_
- **2026-08-26** — org level training assign notification  
  _touched: `src/organizations/dto`, `src/organizations/entities`, `src/organizations/organizations.helper.ts`, `src/organizations/organizations.service.ts`_
- **2026-08-26** — cc/bcc exclueded from pwd and otp mails  
  _touched: `src/email/constants`, `src/email/email.service.ts`, `src/email/transactional-mail-cc-bcc.spec.ts`, `src/users/credential-draft.service.ts`_
- **2026-08-27** — org setting bug fix  
  _touched: `src/organizations/entities`_
- **2026-08-28** — campaigns privacy policy  
  _touched: `src/campaign/campaign.controller.ts`, `src/campaign/campaign.service.ts`, `src/organizations/entities`, `src/whatsapp/entities`_
- **2026-08-28** — Revert "bulkupload limit increased to 200"  
  _touched: `src/users/users.controller.ts`_
- **2026-08-28** — bulkupload limit increased to 200  
  _touched: `src/users/users.controller.ts`_
- **2026-08-31** — org training completion report  
  _touched: `src/users/users.controller.ts`_
- **2026-08-31** — greenlamp training report department added  
  _touched: `src/users/users.controller.ts`_
- **2026-08-31** — authguard added  
  _touched: `src/users/users.controller.ts`_
- **2026-08-31** — greenlamp training reports new training added  
  _touched: `src/users/users.controller.ts`_

## 2026-09  (12 commits)

- **2026-09-01** — entrypass implemented  
  _touched: `src/users/entities`, `src/users/users.controller.ts`_
- **2026-09-01** — org level training reports  
  _touched: `scripts/keywords.js`, `src/users/users.controller.ts`_
- **2026-09-02** — training assing notification script  
  _touched: `scripts/training-assign.js`_
- **2026-09-03** — fix: scope training categories to the requesting user (MPLEAI-1845)  
  _touched: `docs/agent-notes/MPLEAI-1845.md`, `src/books/books.controller.ts`, `src/books/books.service.ts`_
- **2026-09-03** — roelplay end call and language issue fix  
  _touched: `src/ai-examiner/ai-examiner.service.ts`, `src/audio/audio.gateway.ts`, `src/audio/vertexAI-session-wrapper-v2.ts`_
- **2026-09-03** — send credentials script  
  _touched: `scripts/send-credentials.js`_
- **2026-09-04** — PR blocking resolved  
  _touched: `docs/agent-notes/MPLEAI-1845.md`, `src/books/books.controller.ts`, `src/books/books.service.ts`_
- **2026-09-04** — passing score check removed fopr coach status  
  _touched: `src/csvHelper.ts`_
- **2026-09-07** — org level training report additional requirement  
  _touched: `src/users/users.controller.ts`_
- **2026-09-09** — sri lanka country coded addded  
  _touched: `src/assets/sample_file.xlsx`, `src/constants.ts`_
- **2026-09-10** — hotfix(MPLEAI-1954): defer end_call to the user; fix premature turn finalize  
  _touched: `docs/agent-notes/MPLEAI-1954.md`, `src/audio/audio.gateway.ts`_
- **2026-09-11** — feat(MPLEAI-1954): gate the end_call confirmation prompt behind an org setting  
  _touched: `docs/agent-notes/MPLEAI-1954-org-setting.md`, `src/audio/audio.gateway.ts`, `src/organizations/dto`, `src/organizations/entities`_
