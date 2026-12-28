# XR Training Papers — Reading Notes and SafeState Implications

Date: 2026-12-28

These notes record what each paper actually found, what SafeState already does, and what can be implemented in this browser app without a backend, without claiming the papers' study results as our own, and without changing safety verdicts. Person B may change scene and HUD behavior. Person A owns safety rules, hint timing, and the shared `view` contract.

## Sources read in full

1. Verstraete, Geurts, and Wijnants (2025). *Does One-Size Training Fit All? Evaluating Adaptive Learning for VR Assembly Training.* Proceedings of the ACM on Human-Computer Interaction, EICS. https://doi.org/10.1145/3734187 — PDF: https://research.edm.uhasselt.be/~mwijnants/pdf/verstraeteEICS25.pdf
2. Huang, Qian, Wang, Patel, Sreeram, Cao, Ramani, and Quinn (2021). *AdapTutAR: An Adaptive Tutoring System for Machine Tasks in Augmented Reality.* CHI. https://doi.org/10.1145/3411764.3445283 — PDF: https://engineering.purdue.edu/cdesign/wp/wp-content/uploads/2021/06/AdapTutAR.pdf
3. Daling, Tenbrock, Isenhardt, and Schlittmeier (2023). *Assemble it like this! – Is AR- or VR-based training an effective alternative to video-based training in manual assembly?* Applied Ergonomics 110, 104021. https://doi.org/10.1016/j.apergo.2023.104021 — PDF: https://publications.rwth-aachen.de/record/956611/files/956611.pdf
4. Li, Siniosoglou, Sarigiannidis, and Argyriou (2025). *Enhancing Manufacturing Training Through VR Simulations.* arXiv:2507.21070. https://arxiv.org/pdf/2507.21070
5. Qawqzeh, Al Shraah, Rizwan, Sánchez-Chero, Vallejos More, and Shabaz (2025). *Exploring the effectiveness of virtual reality-based training for sustainable health and occupational safety in industry 4.0.* Scientific Reports 15, 28930. https://pmc.ncbi.nlm.nih.gov/articles/PMC12331925

## 1. Verstraete et al. 2025

### What the paper found

The study compared three VR compressor-assembly conditions with 36 participants, 12 per condition: automated adaptive support, semi-automated adaptive support, and non-adaptive support that stayed on for the whole session.

Adaptive conditions were rated less boring than the non-adaptive condition. After the physical assembly, effort scores were lower in both adaptive conditions. The adaptive conditions also showed less active support. Training time was not significantly shorter. Immediate physical assembly time was not significantly different. Severe-error counts showed a trend, but pairwise comparisons were not significant, so the paper does not establish that adaptive training reduces errors. Retention after one week showed no significant difference among conditions.

Participants who always saw parts tinted green or red later had trouble recognizing the real color of those parts. The authors recommend outlines, spotlights, or animation instead of recoloring whole objects.

Support was organized by failure type:

- Object failure: the trainee is holding or choosing the wrong part.
- Target failure: the trainee has the right part but is unsure where it goes.
- Action failure: the trainee does not understand the required action.

Automated support was pushed after a time threshold. Semi-automated support waited for a help button, then the same algorithm chose the next support. On the next training run, the system restored the supports that were active when that task was last completed, then removed one. The authors recommend combining push and pull: push more for novices and on safety-critical steps, and rely more on pull after the trainee is skilled.

### What SafeState already does

Practice hints use a ring, spotlight, arrow, and later a text hint. Hardware is not recolored green or red. Need Hint is a pull control. Test mode shows no hints. A previous SAFE round marks steps that were completed without a mistake, and `src/main.js` hides a level-1 automatic hint on those steps. The HUD can label a wrong action as an object, target, or action failure.

### What can be implemented

- Keep non-tinting scaffolds.
- Fade more than the first automatic hint on a mastered step, while leaving Need Hint available in Practice.
- When the trainee asks for help, show guidance that matches the current failure type, using only the current Practice target. Do not reveal hidden Test traps.
- Treat Test mode as the unaided check. The app cannot run a one-week physical retention study.
- Do not describe adaptive hints as proven to reduce errors or training time.

## 2. Huang et al. 2021, AdapTutAR

### What the paper found

AdapTutAR records an expert demonstration and then tutors machine tasks in AR. It changes the level of detail from full demonstration down to no tutoring. The five levels are: all elements; no avatar; no animation or arrow; only the subtask description; and nothing.

The system watches whether the learner is looking outside the work area, looking at the task without acting, touching the wrong control, or staying on the right control without reaching the expected state. If a state lasts past a threshold, the level of detail increases. A correctly completed step decreases the level of detail for that component.

In a remote VR study with 24 people, adaptive tutoring took longer during learning. Novice learners who used adaptive tutoring made fewer mistakes in the later unaided test. Most participants preferred the adaptive tutorial. Learners who always saw every tutoring element tended to overestimate how well they remembered the task. As skill grew, learners wanted a short description of the subtask more than a full demonstration.

### What SafeState already does

Practice already escalates from a ring to an arrow to a text hint, and Test hides that support. The HUD names the current step.

### What can be implemented

- Show the current subtask in Practice: isolate power, apply lockout, prove the meter, or declare the bay safe.
- After a step is mastered, start that step with the subtask name and hide the pushed ring and arrow until the trainee asks for a hint.
- Do not add an expert-recording pipeline, gaze tracking, or camera-based machine-state recognition. Those need hardware and a backend this project does not have.

## 3. Daling et al. 2023

### What the paper found

Ninety-six participants learned a ten-step LEGO assembly from AR, VR, or video. Immediately afterward and again two weeks later, task time and error count did not differ significantly among the three media. Performance declined in every group after two weeks.

VR training took longer, about 34.5 minutes versus about 23 minutes for AR and 24 minutes for video. VR also produced higher reported task load and lower usability. AR and video were rated as having good usability; VR usability was acceptable but lower. After adjusting for age, AR was faster immediately and had fewer errors at two weeks than VR. Prior experience with the training technology was associated with faster immediate assembly, across groups.

The authors conclude that VR did not beat video on objective performance, and that VR usability and task load need improvement. They also note that subjective measures matter for whether people will keep using a trainer.

### What SafeState already does

The trainer runs in a laptop browser, and Test mode withholds hints. The HUD is already meant to stay low-clutter.

### What can be implemented

- Give a first-visit familiarization of look, select, Practice, and Test, so the first minutes are not spent learning the interface.
- Keep movement and selection usable without a headset. Headset XR remains optional.
- Do not claim that the 3D trainer produces better assembly scores than a video or a manual. The papers do not support that claim for this app.
- A two-week retention study is outside this implementation. The report can still separate Practice from unaided Test.

## 4. Li et al. 2025

### What the paper found

The paper describes a VR manufacturing trainer with questionnaires, interactive object tasks, and live scenarios. It proposes the VR Training Scenario Score:

`VRTSS = 0.3*X + 0.2*Y + sqrt(0.25*X*Y)`

`X` is the share of steps performed in the correct order. `Y` is the share of individual actions performed correctly. The paper weights order more heavily than raw action accuracy. The reported evaluation is small: 15 participants in the summary table, with higher success on multiple-choice and interactive questions than on the live scenario. The paper recommends a familiarization phase for people new to VR.

### What SafeState already does

`src/ui/assessment.js` computes VRTSS from the round log and shows order accuracy and action accuracy on the instructor report. The current order score advances through the expected sequence when successful actions arrive, including after a later correction. That is a SafeState scoring rule, not a verbatim copy of the paper's position-by-position comparison.

### What can be implemented

- Keep the published formula and show `X` and `Y` on the report.
- Label Test results as an unaided check.
- Do not add multiple-choice theory quizzes or a live server metrics backend. The isolation round is the live scenario.
- Do not treat VRTSS as a certified competency standard. The paper presents it as a training score.

## 5. Qawqzeh et al. 2025

### What the paper found

A quasi-experimental study with 200 participants compared VR occupational-safety training with a control group that did not receive that VR training. The VR sessions covered emergency response, hazard identification, and decisions under pressure. The reported outcomes are survey measures: safety knowledge, risk perception, self-efficacy, training effectiveness, leadership support, and communication. The paper reports higher post-training scores for the VR group.

The study relies on self-report, measured only immediately after training, and used one industrial setting. It does not measure later accident rates or unaided task performance. The control group was not an equivalent non-VR safety course in the procedure description: the control group continued regular job activities.

### What SafeState already does

Hidden traps already force hazard recognition: a connected charger, and in the full logic a faulty meter or an open lock. Declaring the bay safe too early produces a NOT SAFE verdict.

### What can be implemented

- In Practice, remind the trainee to look for a hidden hazard before declaring the bay safe, without naming which trap is active.
- In Test, show no hazard reminder. Test is the unaided check.
- Do not add survey claims, leadership-support scores, or the paper's percentage improvements to the product.
- Do not simulate fires or chemical spills. The SafeState hazard is 54V battery isolation.

## Implementation boundary

Implement only the items that fit the current trainer:

1. A first-visit familiarization for look, select, Practice, and Test.
2. Practice subtask labels, and less pushed support on mastered steps, with Need Hint still available.
3. Failure-matched Practice guidance when the trainee asks for help.
4. A Practice reminder to check for a hidden hazard before declaring the bay safe, without naming the active trap. Test shows no hazard reminder.
5. Report text that identifies Test as the unaided check and keeps VRTSS order and action scores visible.

Leave safety verdicts, trap generation, and hint timing in the logic module. Do not add a backend, paid APIs, eye tracking, or claims that SafeState has reproduced these studies.
