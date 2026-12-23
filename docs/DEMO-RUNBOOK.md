# Original recording plan • 2m 55s

The finished demo runs 2:28. See the [published timestamps, recovery disclosure and sources](../SUBMISSION.md). The table below is the original storyboard.

> **Recorded Deliverables (Team JustCode):**
> - **3-Minute Submission Demo (`2:28`):** [https://youtu.be/q8OAeOIBFag](https://youtu.be/q8OAeOIBFag)
> - **In-Depth Architecture Walkthrough (`6:41`):** [https://youtu.be/DFEhEBZSy24](https://youtu.be/DFEhEBZSy24)
> - **Social Showcase:** [X Post](https://x.com/devprashant19/status/2135726834918777208) · [LinkedIn Post](https://lnkd.in/p/gprsyCi8)

Build first using [JUDGES](../JUDGES.md). Record a real drill locally and check the output before narration. Use the local console if the public deployment is behind. Hide credentials and private paths. Label archived footage and fixture substitutes on screen.

| Time | Show | Suggested narration |
|---|---|---|
| 0:00–0:12 | Home | “Which dependency alerts need a change, and what evidence should I ask for before approving it?” |
| 0:12–0:28 | /handover, date and priorities | “Here is what was waiting for the developer on December 21.” |
| 0:28–0:45 | /command and actual job history | “Omega coordinates the work and persists progress between stages.” |
| 0:45–1:05 | Tirion session history, show genuine output | “This development session reached its limit. Here is the same session continuing.” |
| 1:05–1:28 | [Correction and checks](SPONSOR-EVIDENCE.md) | “Inspect the original finding and the fix. This check covers NightProof’s own code.” Show a failed target analysis only if available. |
| 1:28–1:57 | Run `npm run test:pull-the-plug` | “This is a real process kill in a controlled drill with local Git and simulated sponsor services.” |
| 1:57–2:17 | Show actual recovered stage, scan count and branch list | “Compare the saved checkpoint, number of first-stage scans and final branch count.” |
| 2:17–2:35 | /proofs and /handover | “A draft needs review. The Fastify upgrade stopped when compilation failed.” |
| 2:35–2:48 | December 20 audit sequences and morning summary | “The last twenty audits span over six hours. Some telemetry exports went offline.” |
| 2:48–2:55 | /approvals | “NightProof leaves the decision and supporting evidence with the developer.” |

## Claims to verify before recording

- [December 20](../runs/night-shift-2026-12-20.jsonl) final cycle 1 through 20 spans 19:41:34–02:04:00 UTC. Two earlier resets. No claim of continuous CPU use.
- [December 21 snapshot](https://github.com/devprashant19/NightProof/blob/e0f46a92197b8c82c7d1ff0d87441ed2b4be03f1/packages/web/public/snapshot/handover.json) lists three draft links and one quarantine. The aggregate funnel labels 41 of 60 unreachable. Do not claim verified accuracy or signed VEX from this count.
- [Ledger](../runs/evidence/ledger.json) contains 14 receipts across seven jobs. Count draft PRs separately.
- Check the current target URLs and sponsor tools before recording. If unavailable, show dated records and disclose the limitation. Never simulate a successful live result.
- Recorded videos published ([`2:28` submission demo](https://youtu.be/q8OAeOIBFag), [`6:41` deep dive](https://youtu.be/DFEhEBZSy24)); final WeMakeDevs feedback form submission pending final submit.
