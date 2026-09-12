---
title: Commit index — mple-frontend
topics: [commit history, mple-frontend, changelog, what did you do, specific commits, dates]
repo: mple-frontend (Next.js learner app)
---

# Commit index: `mple-frontend`

Learner-facing app: roleplay UI, 3D avatars, trainings, assessments, dashboards.

Every commit Dhruv Kotegaonkar authored in `mple-frontend` between September 2025 and September 2026, deduplicated across branches and grouped by month. **289 commits.** Each entry shows the date, the commit subject as written, and the top-level areas of the codebase it touched.

## 2025-09  (1 commits)

- **2025-09-26** — "new model lighting and posture changes"  
  _touched: `Components/avatar/Avatars.tsx`, `helper/lightingConfigs.ts`_

## 2025-10  (35 commits)

- **2025-10-01** — added shaders and psotprocessing  
  _touched: `Components/avatar/Avatar.tsx`, `Components/avatar/Experience.tsx`, `Components/avatar/LiftGammaGainEffect.tsx`, `Components/avatar/MetaPersonMaterial.tsx`_
- **2025-10-03** — added shaders in avatar  
  _touched: `Components/avatar/Experience.tsx`, `pages/avatar-test.tsx`, `public/shaders/fragmentLiftGammaGainCorrectionShader.glsl`_
- **2025-10-10** — improved meta avatars using Meta SDK  
  _touched: `Components/avatar/Experience.tsx`, `Components/avatar/LiftGammaGainEffect.tsx`, `pages/avatar-test.tsx`_
- **2025-10-15** — shaders added for avatar  
  _touched: `Components/avatar/Avatar.tsx`, `Components/avatar/Experience.tsx`, `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-15** — shaders handled for low spec  
  _touched: `Components/avatar/Experience.tsx`_
- **2025-10-15** — lighting fixed  
  _touched: `Components/avatar/Experience.tsx`, `pages/avatar-test.tsx`_
- **2025-10-15** — experience.tsx changes reverted  
  _touched: `Components/avatar/Experience.tsx`_
- **2025-10-16** — Merge pull request #1367 from mple-ai/feat/shaders  
  _touched: `Components/avatar/Avatar.tsx`, `Components/avatar/Experience.tsx`, `Components/roleplay/Roleplayv2.tsx`, `package-lock.json`_
- **2025-10-16** — lighting improved  
  _touched: `Components/avatar/Experience.tsx`_
- **2025-10-16** — dependency resolved  
  _touched: `package-lock.json`, `package.json`_
- **2025-10-17** — edge cases handled  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-17** — roleplay should be audio for both sides  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-17** — Merge pull request #1371 from mple-ai/roleplay-start-page  
  _touched: `Components/startModal/StartModal.tsx`_
- **2025-10-17** — Merge pull request #1370 from mple-ai/feat/shaders  
  _touched: `Components/avatar/Experience.tsx`_
- **2025-10-17** — changes in title and removed competencies and coaches  section  
  _touched: `Components/startModal/StartModal.tsx`_
- **2025-10-22** — fixing ui issues for start modal  
  _touched: `Components/startModal/StartModal.tsx`_
- **2025-10-23** — Fixed issue for loader appearing in audio on avatar image  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-24** — lighting improved  
  _touched: `Components/avatar/Experience.tsx`, `public/models/MetaAiraFemale.tsx`_
- **2025-10-27** — hotfix/avatar loading inn audio when language changed  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-27** — Revert "Fixed issue for loader appearing in audio on avatar image"  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-27** — Revert "edge cases handled"  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-27** — Revert "roleplay should be audio for both sides"  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-10-28** — hotfix/aira_eyes  
  _touched: `Components/avatar/Experience.tsx`_
- **2025-10-30** — widget for camera permission removed  
  _touched: `public/widget/breathefree.js`_
- **2025-10-30** — poster renamed  
  _touched: `pages/feedbacks/components`, `public/images/poster2.png`_
- **2025-10-30** — some dimension changes for video and photo capture for feeds  
  _touched: `pages/feedbacks/components`_
- **2025-10-30** — photo and video mirrored and poster changed  
  _touched: `pages/feedbacks/components`, `public/images/poster1.png`_
- **2025-10-31** — background removed for photo and video  
  _touched: `pages/feedbacks/components`, `pages/feedbacks/new`_
- **2025-10-31** — changes in canvas full preview reverted  
  _touched: `pages/feedbacks/components`, `pages/feedbacks/new`_
- **2025-10-31** — video and photo preview adjusted  
  _touched: `pages/feedbacks/components`_
- **2025-10-31** — aspect ratio maintained  
  _touched: `pages/feedbacks/components`, `public/images/poster4.svg`_
- **2025-10-31** — Revert "feedback dim,ension changes"  
  _touched: `pages/feedbacks/components`, `public/images/poster2.svg`_
- **2025-10-31** — feedback dim,ension changes  
  _touched: `pages/feedbacks/components`, `public/images/poster2.svg`_
- **2025-10-31** — vidoe lag issue solved in feedback  
  _touched: `pages/feedbacks/components`_
- **2025-10-31** — canvas dimensions changed for full view  
  _touched: `pages/feedbacks/components`, `pages/feedbacks/new`, `public/images/poster2.png`, `public/images/poster3.png`_

## 2025-11  (23 commits)

- **2025-11-03** — google analtics  
  _touched: `pages/_document.tsx`_
- **2025-11-04** — Revert "Merge pull request #1380 from mple-ai/fix/camera-permissions-inbreathefree"  
  _touched: `Components/NavHeaderWeb/index.tsx`, `Components/roleplay/Roleplayv2.tsx`, `pages/feedbacks/components`, `pages/feedbacks/new`_
- **2025-11-04** — avatar visible when audio  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-11-05** — fixed button avatar visble or not  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-11-10** — clarity removed  
  _touched: `pages/_app.tsx`_
- **2025-11-10** — Revert "Merge branch 'pre-prod' of https://github.com/mple-ai/mple-frontend into pre-prod"  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `modules/profileComponent/index.tsx`, `pages/_app.tsx`, `pages/interview/[interviewId].tsx`_
- **2025-11-10** — Revert "clarity removed"  
  _touched: `pages/_app.tsx`_
- **2025-11-13** — implmented partial logic for activity passing score  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-14** — assessment passing score added  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-14** — Merge pull request #1408 from mple-ai/fix/speech-Delivery-chat  
  _touched: `pages/home/roleplay-result`_
- **2025-11-14** — speech delivery parameters removed from result in roleplay for chat callType  
  _touched: `pages/home/roleplay-result`_
- **2025-11-16** — passing score for evaluation video document coach and bot added  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-18** — zoom feature for mdocument viewing  
  _touched: `modules/bookComponent/DocumentViewer.tsx`_
- **2025-11-18** — sorting ordere reversed for actvity reports -latest first  
  _touched: `pages/home/activity-history`_
- **2025-11-19** — Merge pull request #1436 from mple-ai/feat/ModulesPassingScore-v2  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-19** — hotfix bookAuthor name instead manager name in result  
  _touched: `pages/home/roleplay-result`_
- **2025-11-20** — bug fix in passing score implementation  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-20** — Merge pull request #1441 from mple-ai/update/modules-passing-score  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-20** — passing score for modules logic changed  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-11-20** — issue fixed for avatar break on low spec  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-11-20** — avatar issue on low spec devices  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-11-20** — Revert "avatar issue on low spec devices"  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2025-11-21** — passing score module next button disabled when training is sequential  
  _touched: `Components/Reports/ReportModules.tsx`_

## 2025-12  (37 commits)

- **2025-12-03** — Merge pull request #1466 from mple-ai/new/cipla-vitalis-avatar  
  _touched: `Components/avatar/Avatar.tsx`, `Components/avatar/Avatars.tsx`, `helper/helper.ts`, `public/images/avatars`_
- **2025-12-03** — new avatar added cipla vitalis  
  _touched: `Components/avatar/Avatar.tsx`, `Components/avatar/Avatars.tsx`, `helper/helper.ts`, `public/images/avatars`_
- **2025-12-03** — new avatar added for cipla vitalis  
  _touched: `Components/avatar/Avatar.tsx`, `Components/avatar/Avatars.tsx`, `helper/helper.ts`, `public/images/avatars`_
- **2025-12-04** — hotfix/animation for non meta avatar fix  
  _touched: `Components/avatar/Avatars.tsx`_
- **2025-12-08** — useragent issue and logout on refresh issue fixed  
  _touched: `pages/_app.tsx`, `services/axios/interceptorSetup.ts`_
- **2025-12-08** — Revert "fix userAgent pwa"  
  _touched: `pages/_app.tsx`_
- **2025-12-08** — fix userAgent pwa  
  _touched: `pages/_app.tsx`_
- **2025-12-12** — scorm-thumbnail added  
  _touched: `public/png/scorm-icon.png`_
- **2025-12-12** — check completion for scorm added  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-12-12** — scorm support added  
  _touched: `modules/bookComponent/index.tsx`, `pages/home/scorm`_
- **2025-12-15** — multi choice for callType selecction  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `pages/home/roleplay`_
- **2025-12-16** — leaderboard enabled  
  _touched: `Components/NavHeaderWeb/index.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2025-12-16** — issue in callType upon initial render  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/startModal/StartModal.tsx`_
- **2025-12-16** — prevent crash when interviewType is undefined on initial render  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2025-12-17** — settimeout added to update-user-agent  
  _touched: `pages/_app.tsx`_
- **2025-12-18** — new features feedback csq  
  _touched: `pages/feedbacks/new`_
- **2025-12-19** — meta aira model disappearing issue fixed  
  _touched: `public/models/MetaAiraFemale.tsx`_
- **2025-12-21** — feedback handled in dashboard section for pendaing tasks  
  _touched: `pages/dashboard/index.tsx`_
- **2025-12-21** — react date-picker issue fixed  
  _touched: `styles/globals.css`_
- **2025-12-21** — scorm iframe dimension fixes for mobile  
  _touched: `pages/home/scorm`, `styles/globals.css`_
- **2025-12-21** — scorm routing issue fixed  
  _touched: `pages/home/scorm`_
- **2025-12-22** — passing score module fixed  
  _touched: `modules/bookComponent/index.tsx`_
- **2025-12-22** — feedback users bar removed  
  _touched: `pages/dashboard/index.tsx`, `pages/feedbacks/index.tsx`_
- **2025-12-22** — csq button added for danone  
  _touched: `pages/dashboard/index.tsx`_
- **2025-12-23** — feedbacks in card isntead of data table  
  _touched: `pages/feedbacks/components`, `pages/feedbacks/index.tsx`_
- **2025-12-23** — feedback ui improvement for mobile  
  _touched: `pages/feedbacks/index.tsx`_
- **2025-12-24** — leaderboard disabled query flagged on mongoDb  
  _touched: `Components/NavHeaderWeb/index.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2025-12-24** — feedback added in cards instead data table  
  _touched: `pages/feedbacks/components`, `pages/feedbacks/index.tsx`_
- **2025-12-29** — prettier run for all files  
  _touched: `helper/helper.ts`, `pages/avatars/index.tsx`_
- **2025-12-29** — pwa fixes for app  
  _touched: `pages/_app.tsx`_
- **2025-12-29** — Revert "pwa fixes for app"  
  _touched: `pages/_app.tsx`_
- **2025-12-30** — resume from where left video module logic added  
  _touched: `modules/videoPageModule/index.tsx`_
- **2025-12-30** — scorm module fixes footer next module added and scorm page view fixed  
  _touched: `Components/Reports/ReportModules.tsx`, `pages/home/scorm`_
- **2025-12-30** — update user agent api fix for webview app  
  _touched: `pages/_app.tsx`_
- **2025-12-30** — standalone update logic removed  
  _touched: `pages/_app.tsx`_
- **2025-12-30** — pwa call fixed  
  _touched: `pages/_app.tsx`_
- **2025-12-30** — pwa fixes  
  _touched: `pages/_app.tsx`_

## 2026-01  (36 commits)

- **2026-01-01** — scorm mobile fixed  
  _touched: `pages/home/scorm`_
- **2026-01-02** — feedback option to show always on dashboard added  
  _touched: `pages/dashboard/index.tsx`_
- **2026-01-02** — leader board enabled  
  _touched: `Components/NavHeaderWeb/index.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2026-01-05** — my team functionality improved for manager feedback  
  _touched: `pages/feedbacks/index.tsx`, `pages/feedbacks/new`_
- **2026-01-06** — collapsible section for feedback  
  _touched: `pages/feedbacks/new`_
- **2026-01-06** — Merge pull request #1492 from mple-ai/feat/myteam-feedback  
  _touched: `pages/feedbacks/index.tsx`, `pages/feedbacks/new`_
- **2026-01-07** — footer enabled when training sequential and video not fully seen  
  _touched: `modules/bookComponent/index.tsx`, `modules/videoPageModule/index.tsx`_
- **2026-01-13** — roleplayscore update to use without hints  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-13** — individual module score for coach and bot added  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-13** — individual passign score for modules implemented  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-14** — scorm desktop view issue fixed  
  _touched: `pages/home/scorm`_
- **2026-01-15** — azure voice support for live avatars  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-15** — Revert "individual passign score for modules implemented"  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-15** — Revert "individual module score for coach and bot added"  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-15** — Revert "roleplayscore update to use without hints"  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-16** — intro in non -english languages fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-16** — intro issue solved for custom hygen voices  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `services/axios/unProtectedApi.ts`_
- **2026-01-18** — FULL mode support hygen avatar reinstated  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-19** — Reapply "roleplayscore update to use without hints"  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-19** — Reapply "individual module score for coach and bot added"  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-19** — Reapply "individual passign score for modules implemented"  
  _touched: `Components/Reports/ReportModules.tsx`, `modules/bookComponent/index.tsx`_
- **2026-01-19** — coach ppt intro female voice for male avatars solved ofr few specific avatars  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `helper/helper.ts`_
- **2026-01-20** — female voice fixed pedro and thaddeus avatar  
  _touched: `helper/helper.ts`_
- **2026-01-20** — feedback first section made open and rest collapsible on first render  
  _touched: `pages/feedbacks/new`_
- **2026-01-21** — google voice check for using CUSTOM mopde in heygen added  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-22** — Revert "ppt coacnot responding fix"  
  _touched: `constants/constants.ts`_
- **2026-01-22** — Revert part of ppt coacnot responding fix  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-22** — Revert "google deployed voice not working"  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-22** — google deployed voice not working  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-22** — ppt coacnot responding fix  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `constants/constants.ts`_
- **2026-01-23** — global hiustory page added  
  _touched: `Components/BotReport/BotReport.tsx`, `Components/NavFooter/index.tsx`, `Components/Sidebar/index.tsx`, `Components/icons/History.tsx`_
- **2026-01-23** — fallback voiceID changed for male  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-01-27** — useragent more data fields added in database like os,platform  
  _touched: `pages/_app.tsx`_
- **2026-01-28** — evaluation result saved even after tab being closed  
  _touched: `pages/interview/[interviewId].tsx`_
- **2026-01-30** — global history page commented out due to some proposed changes  
  _touched: `Components/NavFooter/index.tsx`, `Components/Sidebar/index.tsx`_
- **2026-01-30** — fix/csq date timezone to IST  
  _touched: `pages/feedbacks/components`_

## 2026-02  (14 commits)

- **2026-02-02** — update pwa logic fixed  
  _touched: `pages/_app.tsx`_
- **2026-02-02** — global history page enabled  
  _touched: `Components/NavFooter/index.tsx`, `Components/Sidebar/index.tsx`, `pages/history/index.tsx`_
- **2026-02-04** — global history ui improvements  
  _touched: `pages/history/index.tsx`_
- **2026-02-04** — history page enabled  
  _touched: `Components/NavFooter/index.tsx`, `Components/Sidebar/index.tsx`_
- **2026-02-13** — lastactivity update condition modified  
  _touched: `pages/dashboard/index.tsx`_
- **2026-02-13** — last active disabled on impersonation  
  _touched: `pages/dashboard/index.tsx`, `services/axios/protectedApi.ts`_
- **2026-02-16** — lastActivity update on imperosnation handled for other pages  
  _touched: `Components/Layout/FooterLayout.tsx`, `Components/NavHeaderWeb/index.tsx`, `modules/bookComponent/index.tsx`, `modules/chapterComponent/index.tsx`_
- **2026-02-17** — live avatar Graham Ids added  
  _touched: `helper/helper.ts`_
- **2026-02-18** — otp on whatsapp for forgot password  
  _touched: `modules/changePasswordComponent/index.tsx`, `modules/forgotPasswordComponent/index.tsx`, `pages/changePass.tsx`_
- **2026-02-19** — phone number login and email both option fofr forgot password  
  _touched: `modules/forgotPasswordComponent/index.tsx`, `modules/userlogin/index.tsx`_
- **2026-02-19** — sms feature integrated for forgot password  
  _touched: `modules/changePasswordComponent/index.tsx`, `modules/forgotPasswordComponent/index.tsx`_
- **2026-02-20** — chunking logic for heygen implmented  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-02-23** — husky and lint addded  
  _touched: `.husky/pre-commit`, `package.json`_
- **2026-02-23** — lint error fix  
  _touched: `Components/roleplay/Roleplayv2.tsx`_

## 2026-03  (55 commits)

- **2026-03-02** — History page UI improvement  
  _touched: `modules/assesementHistoryComponent/index.tsx`, `pages/home/activity-history`, `pages/home/evaluation-history`, `pages/home/roleplay-history`_
- **2026-03-05** — roleplay history page duration fixed  
  _touched: `pages/home/roleplay-history`_
- **2026-03-05** — lint error fixed  
  _touched: `pages/home/roleplay-result`_
- **2026-03-05** — global history  apge and individual history page fixes  
  _touched: `modules/assesementHistoryComponent/index.tsx`, `modules/assessmentHistoryResultComponent/index.tsx`, `pages/history/index.tsx`, `pages/home/evaluation-history`_
- **2026-03-12** — Merge pull request #1558 from mple-ai/feat/fast-sms  
  _touched: `modules/changePasswordComponent/index.tsx`, `modules/forgotPasswordComponent/index.tsx`_
- **2026-03-12** — fast sms integrated  
  _touched: `modules/changePasswordComponent/index.tsx`, `modules/forgotPasswordComponent/index.tsx`_
- **2026-03-12** — video preview not visible in evaluation fixed  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `pages/interview/[interviewId].tsx`_
- **2026-03-13** — removed coverage percentage from bot and coach  
  _touched: `Components/BotReport/BotReport.tsx`, `pages/history/index.tsx`, `pages/home/roleplay-history`_
- **2026-03-16** — platform multilingual  
  _touched: `Components/LanguageSwitcher.tsx`, `Components/Layout/FooterLayout.tsx`, `Components/LeaderBoard/LeaderBoard.tsx`, `Components/NavHeaderWeb/index.tsx`_
- **2026-03-17** — trainings multilingual  
  _touched: `Components/Dictionary/DictionaryCard.tsx`, `modules/allBooksComponent/index.tsx`, `modules/categoryBooksComponent/index.tsx`, `public/locales/en`_
- **2026-03-17** — strict audio implemented  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-19** — gemini ai audio recording fix  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`, `pages/home/roleplay-result`_
- **2026-03-19** — strict Audio implemented for user roleplay also  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-19** — strict audio for roleplay implemented  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `Components/roleplay/components`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — user loader issue fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-20** — auto mic toggle and beep sound implemented  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-20** — labels changed for callType  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `pages/home/roleplay`_
- **2026-03-20** — unnecessary llm cal for translation hint removed  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — mple -avatar error toastify for calltpe strictAudio fixed  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/roleplay/Roleplayv2.tsx`, `Components/startModal/StartModal.tsx`_
- **2026-03-20** — voice binded for strict audio  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — avatar speak loader fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — end_call toolfor strict audio implmented  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — captions implemented for strictaUDIO  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — hins issues fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-20** — lint issue fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-20** — ui changes for strict Audio  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-23** — org settings made for strict audio  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `contexts/AuthContext.tsx`, `services/axios/protectedApi.ts`_
- **2026-03-23** — callType issue for demoroleplay fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-23** — mic disabled for strictAudio  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-23** — repetiotion issue resolved  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-23** — session initalization ,tool issue and ai reponses improved  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-24** — build break resolved  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-24** — user box them color match  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-24** — strict audio org setting  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-03-24** — demo link and start modal strict aduio issue of not rendering fixed  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-24** — start with mute condition for strictAudio  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-24** — mic unmutes issue resolved  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-03-24** — remaining pages trasnlated  
  _touched: `Components/Dictionary/DictionaryCard.tsx`, `Components/NavFooter/index.tsx`, `Components/NavHeaderWeb/index.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2026-03-25** — language switcher based on org setting}  
  _touched: `Components/LanguageSwitcher.tsx`, `Components/Layout/FooterLayout.tsx`, `Components/NavHeaderWeb/index.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2026-03-25** — hotfix azure not coming in animated avatar  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-25** — language made as organization setting  
  _touched: `Components/LanguageSwitcher.tsx`, `Components/Layout/FooterLayout.tsx`, `Components/NavHeaderWeb/index.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2026-03-25** — hotfix/azure voices not coming  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-25** — language switcher removed from header  
  _touched: `Components/Layout/FooterLayout.tsx`, `Components/Sidebar/MobileSidebar.tsx`_
- **2026-03-25** — using appmeta for detecting mobile check in app  
  _touched: `helper/three-js-helper.ts`_
- **2026-03-25** — namesspace errror for strictAudio fixed  
  _touched: `hooks/useStrictAudioSocket.ts`_
- **2026-03-25** — orgsetting fetch endpoint made unprotected  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `services/axios/unProtectedApi.ts`_
- **2026-03-26** — user avatr box highlights issue resolved  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-27** — optional chaining AADDED  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-03-27** — audio option render in micCam based on props  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-03-27** — deadlock issue handled  
  _touched: `hooks/useStrictAudioSocket.ts`_
- **2026-03-27** — AI voice paused in between fixed  
  _touched: `hooks/useStrictAudioSocket.ts`_
- **2026-03-28** — user box to highlight for strict Audio when clicked mute manually and nothing spoken by user  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-29** — intro screechy noise fixed  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `services/axios/unProtectedApi.ts`_
- **2026-03-30** — gemini initailization after start button on modal for strictaAudio  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-03-30** — start timer for strictAudio  
  _touched: `Components/roleplay/Roleplayv2.tsx`_

## 2026-04  (13 commits)

- **2026-04-01** — strictaUDIO OPTION NOT FOR COACH  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-04-01** — strictAudio loading issue fixed  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/roleplay/Roleplayv2.tsx`_
- **2026-04-07** — strictAudio call type UI start fixes  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-04-10** — coach coverage percentage removed  
  _touched: `Components/BotReport/BotReport.tsx`, `modules/bookComponent/index.tsx`_
- **2026-04-13** — skeleton loader for chap[ter attempt api and its dependency removed from result loader  
  _touched: `pages/home/roleplay-result`_
- **2026-04-13** — roleplay result page optimized  
  _touched: `pages/home/roleplay-result`_
- **2026-04-15** — back issue fix  
  _touched: `Components/Header/index.tsx`_
- **2026-04-15** — fix for infinite api calls for getOrgSettings api  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-04-21** — added hegen circular image for strictAudio  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-04-23** — fillipino enabled for heygen  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-04-23** — BUG /FIX check for exceededatttempt added in passingScoreNotMet condition if user has attempted  
  _touched: `modules/bookComponent/index.tsx`_
- **2026-04-24** — fix heygen not calling translate intro  
  _touched: `Components/roleplay/Roleplayv2.tsx`_
- **2026-04-28** — otp toaster info changed  
  _touched: `modules/userlogin/index.tsx`_

## 2026-05  (13 commits)

- **2026-05-05** — resend otp added for mfa  
  _touched: `modules/userlogin/index.tsx`_
- **2026-05-06** — training completion fixed  
  _touched: `modules/bookComponent/index.tsx`_
- **2026-05-06** — language option made draggable  
  _touched: `Components/startModal/StartModal.tsx`_
- **2026-05-07** — pronounciation bug fix  
  _touched: `helper/helper.ts`_
- **2026-05-08** — end by user ai added  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-05-08** — global history page improvements  
  _touched: `pages/history/index.tsx`_
- **2026-05-08** — evaluation module passing score bug fixed  
  _touched: `modules/bookComponent/index.tsx`_
- **2026-05-11** — speed calculation improved  
  _touched: `hooks/useInternetSpeed.ts`_
- **2026-05-11** — changed wifi test parameters  
  _touched: `hooks/useInternetSpeed.ts`_
- **2026-05-11** — ppt coach icon added, all filter removed  
  _touched: `constants/IMAGE_PATHS.ts`, `pages/history/index.tsx`, `public/svg/ppt-svgrepo-com 2.svg`_
- **2026-05-19** — bug fix endby user  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`_
- **2026-05-25** — assamese and punjabi language added  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `constants/constants.ts`_
- **2026-05-28** — whastapp message based on user opt out option  
  _touched: `modules/profileComponent/index.tsx`_

## 2026-06  (20 commits)

- **2026-06-01** — fix for only user video condition for rendering  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-06-04** — password expiry features implemented  
  _touched: `modules/profileComponent/index.tsx`, `modules/userlogin/index.tsx`, `services/axios/interceptorSetup.ts`_
- **2026-06-05** — default fallback for interview  
  _touched: `Components/micCamTest/MicCamTest.tsx`_
- **2026-06-05** — ui lag bug fix  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/startModal/StartModal.tsx`_
- **2026-06-05** — Revert "ui lag bug fix"  
  _touched: `Components/micCamTest/MicCamTest.tsx`, `Components/startModal/StartModal.tsx`_
- **2026-06-05** — password expiry warning everday once last 5 days  
  _touched: `modules/userlogin/index.tsx`, `services/axios/interceptorSetup.ts`_
- **2026-06-05** — back button for otp page  
  _touched: `modules/userlogin/index.tsx`_
- **2026-06-12** — gemini roleplay implemented  
  _touched: `Components/roleplay/RoleplayV3.tsx`, `Components/roleplay/Roleplayv2.tsx`, `hooks/useStrictAudioSocket.ts`, `pages/home/roleplay`_
- **2026-06-19** — feedback issue fixed  
  _touched: `pages/feedbacks/components`_
- **2026-06-19** — empl dashboard fix  
  _touched: `modules/profileComponent/index.tsx`_
- **2026-06-23** — new UI for v2 coach report  
  _touched: `Components/BotReport/AiExplainerCoachReport.tsx`, `pages/home/roleplay-result`_
- **2026-06-24** — assessment question category added  
  _touched: `modules/assessmentInterviewModule/assesmentTest`, `modules/assessmentInterviewModule/index.tsx`, `modules/assessmentModule/assesmentTest`, `modules/assessmentModule/index.tsx`_
- **2026-06-24** — lint issue fixed  
  _touched: `Components/BotReport/AiExplainerCoachReport.tsx`_
- **2026-06-24** — reverting the new report for coach  
  _touched: `pages/home/roleplay-result`_
- **2026-06-25** — not updating lastactivtiy for impersonation  
  _touched: `pages/index.tsx`, `services/axios/protectedApi.ts`_
- **2026-06-26** — aniamted avatar error fix  
  _touched: `Components/roleplay/Roleplayv2.tsx`, `Components/roleplay/components`_
- **2026-06-26** — Hints tab default for mobile view  
  _touched: `Components/roleplay/RoleplayV3.tsx`_
- **2026-06-29** — background blur on logout confirmation dialog  
  _touched: `modules/profileComponent/index.tsx`_
- **2026-06-29** — useragent update issue fixed  
  _touched: `services/axios/interceptorSetup.ts`_
- **2026-06-29** — blurr background behind confirmation box for activites and assessment  
  _touched: `modules/assessmentModule/index.tsx`, `pages/activities/components`_

## 2026-07  (16 commits)

- **2026-07-06** — new languages added for live api  
  _touched: `constants/constants.ts`, `helper/helper.ts`_
- **2026-07-07** — date range added to feedback  
  _touched: `pages/feedbacks/components`, `pages/feedbacks/new`, `pages/feedbacks/results`_
- **2026-07-09** — new UI for KPI dashboard  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-07-14** — aira hand issue resolved  
  _touched: `Components/roleplay/components`_
- **2026-07-14** — kpi UI improvement pre approved by kalpesh  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-07-22** — reattempt label on module next attempt  
  _touched: `modules/bookComponent/index.tsx`_
- **2026-07-23** — Revert "mic issue in start of roleplay fixed"  
  _touched: `Components/micCamTest/MicCamTestV2.tsx`_
- **2026-07-23** — mic issue in start of roleplay fixed  
  _touched: `Components/micCamTest/MicCamTestV2.tsx`_
- **2026-07-23** — trend ui in kpi dashbaord  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-07-27** — kpi UI improvmement  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-07-27** — user speak and AI speak timestamp issue fixed  
  _touched: `hooks/useStrictAudioSocket.ts`_
- **2026-07-28** — mic and video check added before start button enabling  
  _touched: `Components/micCamTest/MicCamTestV2.tsx`, `Components/roleplay/RoleplayV3.tsx`, `Components/startModal/StartModalV2.tsx`_
- **2026-07-29** — style: format code with Prettier  
  _touched: `Components/TalkWithAi/TalkWithAi.tsx`, `Components/roleplay/RoleplayV3.tsx`, `Components/startModal/StartModal.tsx`, `pages/jobs/[jobId].tsx`_
- **2026-07-29** — prettier command  
  _touched: `Components/TalkWithAi/TalkWithAi.tsx`, `Components/startModal/StartModal.tsx`, `pages/jobs/[jobId].tsx`, `pages/pitch-partner/index.tsx`_
- **2026-07-30** — permssion on start modal if permissio disabled  
  _touched: `Components/micCamTest/MicCamTestV2.tsx`, `Components/roleplay/RoleplayV3.tsx`, `Components/startModal/StartModalV2.tsx`_
- **2026-07-31** — hegen issue fix for avatar voice  
  _touched: `Components/roleplay/RoleplayV3.tsx`_

## 2026-08  (20 commits)

- **2026-08-03** — roleplay as pending and not count in training completion if attempted without hints  
  _touched: `modules/bookComponent/index.tsx`_
- **2026-08-04** — back button when report generation in progress  
  _touched: `pages/home/roleplay-result`_
- **2026-08-07** — danone kpi UI improvement  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-08-07** — gloabl bot improvements for UI  
  _touched: `pages/chat/components`, `pages/chat/index.tsx`_
- **2026-08-07** — bug fix MPLEAI-1380 plane ticket  
  _touched: `pages/home/roleplay-result`_
- **2026-08-12** — roleplay ends before inactivity timer triggers  
  _touched: `hooks/useStrictAudioSocket.ts`_
- **2026-08-14** — Merge pull request #1954 from mple-ai/hotfix/breahtfree-faqs  
  _touched: `Components/demoWidgetChat/DemoWidgetChat.tsx`_
- **2026-08-14** — breathefree fix  
  _touched: `Components/demoWidgetChat/DemoWidgetChat.tsx`_
- **2026-08-14** — aira background image removed  
  _touched: `public/images/avatars`, `public/widget/breathefree.js`_
- **2026-08-14** — static image changed for breathefree  
  _touched: `public/widget/breathefree.js`_
- **2026-08-14** — accurate billing for heygen  
  _touched: `Components/roleplay/RoleplayV3.tsx`, `Components/roleplay/Roleplayv2.tsx`_
- **2026-08-17** — non existenet image on s3 prevent from rendering  
  _touched: `Components/demoWidgetChat/DemoWidgetChat.tsx`_
- **2026-08-18** — danone kpi dashboard improvements  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-08-18** — danone kpi order changed  
  _touched: `pages/kpi-dashboard/index.tsx`_
- **2026-08-20** — Merge pull request #1976 from mple-ai/hotfix/breathefree-new-languages  
  _touched: `constants/constants.ts`, `helper/helper.ts`_
- **2026-08-20** — new google chirpvoices added  
  _touched: `constants/constants.ts`, `helper/helper.ts`_
- **2026-08-20** — avatar render issue fixed  
  _touched: `public/models/Meta_vietnamese_male.tsx`_
- **2026-08-21** — hdfc full consent for checkmark  
  _touched: `modules/userlogin/index.tsx`_
- **2026-08-25** — tenant privacy policy dynamic  
  _touched: `Components/tenantConsent/TenantConsent.tsx`, `modules/assessmentModule/index.tsx`, `modules/userlogin/index.tsx`, `services/axios/protectedApi.ts`_
- **2026-08-25** — new UI for kpi dashboard  
  _touched: `pages/kpi-dashboard/index.tsx`_

## 2026-09  (6 commits)

- **2026-09-03** — fix: drop empty category groups on the trainings page (MPLEAI-1845)  
  _touched: `docs/agent-notes/MPLEAI-1845.md`, `modules/allBooksComponent/index.tsx`_
- **2026-09-08** — fix(MPLEAI-1911): stop strictAudio dropping the AI's opening turn  
  _touched: `Components/TalkWithAi/TalkWithAi.tsx`, `Components/roleplay/RoleplayV3.tsx`, `Components/roleplay/Roleplayv2.tsx`, `docs/agent-notes/MPLEAI-1911.md`_
- **2026-09-09** — fix(MPLEAI-1911): give the opening turn a longer mic-gate grace window  
  _touched: `docs/agent-notes/MPLEAI-1911.md`, `hooks/useStrictAudioSocket.ts`_
- **2026-09-10** — hotfix(MPLEAI-1954): End/Continue prompt for end_call; fix mic force-release on avatar turns  
  _touched: `Components/roleplay/RoleplayV3.tsx`, `Components/toast/customToast.tsx`, `Components/toast/index.tsx`, `docs/agent-notes/MPLEAI-1954.md`_
- **2026-09-11** — feat(MPLEAI-1954): forward the end_call confirmation org setting to the gateway  
  _touched: `Components/roleplay/RoleplayV3.tsx`, `docs/agent-notes/MPLEAI-1954-org-setting.md`, `hooks/useStrictAudioSocket.ts`, `types/roleplay-types.ts`_
- **2026-09-11** — fix(MPLEAI-1810): show `error` roleplay status and align with mple-admin  
  _touched: `docs/agent-notes/MPLEAI-1810.md`, `pages/history/index.tsx`, `pages/home/roleplay-result`, `util/roleplayStatus.ts`_
