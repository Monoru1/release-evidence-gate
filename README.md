# Release Evidence Gate

A native Jira issue panel built on Atlassian Forge. Before deciding to reopen a service, a release or recovery lead can see which linked tickets contain current evidence for restore, rollback and a service smoke test, and which unresolved Jira issues still block the release.

**Read-only, advisory, no automation.** The app does not open or transition issues, determine whether real infrastructure is healthy, execute a release, or replace a human decision.

## Fast product tour

1. Open a release ticket and enable **Release Evidence Gate** from the issue panel actions.
2. See **Release blocked**, **Evidence incomplete**, or **Evidence ready for review**.
3. Follow an evidence link back to its Jira issue to examine the accountable assignee, evidence date, status, and reasoning. Refresh to pull Jira's current state.

[Blocked release](screenshots/01-blocked.png) · [Stale evidence on mobile](screenshots/02-stale-mobile.png) · [Ready for review](screenshots/03-ready.png). Those screenshots show the **synthetic companion lab** below, not the live Forge panel.

## Local verification and synthetic preview

Use Node.js 22+ and Python 3.

```sh
npm ci
npm test          # Jira REST fixture integration, including capped and restricted reads
npm run validate  # Atlassian full manifest validation + browser bundle compile
npm run demo      # then open http://127.0.0.1:8912/demo/
```

The interactive preview uses the same inspector with fictional Jira REST responses. No external requests or Jira credentials. Toggle **Blocked release**, **Stale evidence**, or **Ready for review** and expand the matching evidence. This lab is not a substitute for installing and verifying the real Jira application. Optional: install Python Playwright, install its Chromium browser, then run `python3 scripts/smoke.py` to test the lab on mobile and desktop. `npm run demo:build` creates a self-contained synthetic preview in `demo-dist/`.

## Judge installation: Forge owner steps

Codegeist category: **Apps for Software Teams** (main track only; no bonus claimed).

The repository starts with an **unregistered placeholder app ID**, not a judge-ready link. The actual owner needs an Atlassian account, a Forge developer space (or personal registration, where available), and a Jira Cloud sandbox where they are a site administrator. Keep the validation site and all issues fictional; do not install on an employer's site.

1. Install the matching Forge CLI and follow Atlassian's authorized login process locally; **do not put an Atlassian API token in this repo or a chat**.
2. Run `forge register "Release Evidence Gate"` once using the entrant's own account or developer space. Registration replaces the placeholder manifest ID with that account's real application ID.
3. Run `forge lint`, `forge deploy -e production`, then `forge install -e production --product jira --site <your-owned-test-site>`. A site admin approves the `read:jira-work` scope.
4. Configure the fictional issues below and verify all three states in Jira Cloud. The Jira issue panel button requires a user allowed to edit that issue, even though the app only reads.
5. In **Developer Console → Distribution**, enable external sharing for Jira and copy the install link. Confirm that a second eligible test-site admin can use it and that it will stay active through the judging window. Do not select organization-only sharing or a licensed Marketplace app. The install link, publicly visible English YouTube walkthrough under five minutes, and instructions belong in the Codegeist submission.

This app uses no Forge compute functions, storage, scheduled triggers, logs API, external credential, or LLM, and no paid Marketplace plan. Atlassian's platform terms or console may nonetheless require billing details for uptime. Treat this as a release blocker if safe operation through judging cannot be verified without a paid commitment. No payment method was added, no actual Forge instance or install link has been created or tested by this local project.

## Set up the fictional project

Use Jira's default English **relates to** and **blocks / is blocked by** link types. Label the release parent `release-gate`. Create one separate evidence issue for each check; set the assignee and only one check label; then link each evidence issue to the parent using **relates to** in either direction.

| Example evidence | Check label | Maximum observation age |
| --- | --- | --- |
| Restore drill completed | `gate-restore` | 7 UTC calendar days |
| Rollback drill completed | `gate-rollback` | 7 UTC calendar days |
| Service smoke test completed | `gate-service` | 2 UTC calendar days |

For a passing test, put the issue in Jira's **Done** category and add `gate-pass` plus one explicit observation-date label `gate-observed-YYYY-MM-DD` (use a current date when testing today). Put an open ticket upstream of the release using **blocks** to get the blocked case. Remove or close the blocker, then set a rollback observation date older than seven days to get incomplete. Refresh all three observation dates to within policy to reach ready. For explicit failure, use `gate-fail`; this overrides `gate-pass`, including if conflicting evidence is linked. A newer pass does not silently erase a linked failure.

## Architecture and limitations

- Native `jira:issuePanel` resource in `src/index.jsx`, with no Forge resolver and just the classic `read:jira-work` scope.
- `src/gate.mjs` reads the parent using Forge Bridge `requestJira` and only GETs selected fields from up to 20 relevant linked issues, four at a time. It runs with the viewer's Jira permissions; returned but unreadable or unchecked links prevent a green result. Jira might omit some inaccessible links entirely; the result cannot represent information Jira did not return.
- Dates and outcomes are explicitly recorded on Jira issues; edit timestamps do not prove a rerun. Ambiguous check tags, invalid or future dates, and ownerless evidence cannot pass. This does not independently authenticate the test or accredit the operator. Evidence older than the configured maximum never passes.
- Standard English link types, three fixed example policy rules, and the 20-link cap are deliberate MVP constraints. No personal data is persisted outside Jira; initial renders and refreshes read Jira again.

## Ownership and attribution

This prototype was prepared using AI-assisted development. All demonstration issues, names and results are fictitious. No employer system, dataset, material, workflow implementation, or credential is included. Atlassian UI Kit/Forge Bridge, React, and the official issue-panel icon are third-party components; their respective licenses and terms apply. Before any Codegeist submission, the entrant must confirm and document their actual product decisions, acceptance testing and applicable ownership; do not claim independent creation if that did not occur.

References: [Forge issue panel](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/) · [Forge requestJira](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestJira/) · [Sharing a Forge app](https://developer.atlassian.com/platform/forge/distribute-your-apps/) · [Forge pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/) · [Codegeist rules](https://codegeist2026.devpost.com/rules).
