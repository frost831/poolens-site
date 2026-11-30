# Public privacy and FAQ consistency

The marketing policy still described no account system, exclusively local data and immediate provider deletion, while current app flows support verified profiles and optional server-backed work. The site now describes those existing choices using the already-published [app privacy policy](https://app.splashlens.com/privacy.html), including account-backed proof, freeze-warning subscriptions, optional learning feedback and the verified deletion workflow. The existing website-specific campaign and optional field-note analytics disclosures remain.

The AI section identifies the per-request image-sharing choice and links [Anthropic's commercial API retention policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data). It makes no claim that the provider deletes inputs immediately or that SplashLens has a zero-retention agreement. No new collection, provider, retention setting, account behavior, pricing, or backend permission is introduced.

The visible `support.html#privacy-help` passage is the approved source for the chatbot's retention answer. Its index was regenerated, and the generated diff contains only that answer and its review date. An actual edit to this passage rejected the previous index with `FAQ index is stale` before regeneration. The existing CI source compiler and stale-source tests enforce the same boundary.

The compact navigation overflow found at 320 pixels is also corrected: the full brand, Menu, Language and Web App controls remain visible; controls retain at least 44-pixel touch dimensions, and the opened menu fits the viewport and closes with Escape. Wider navigation is unchanged.

Validation on the final source:

- All 222 site tests passed, with zero failures or skips.
- The five-case chatbot browser suite passed three consecutive runs. It covers mouse/touch drag versus click, keyboard behavior, critical public answers, fallback and exact visible citations.
- Additional checks passed at 1440x1000, 390x844 and 320x568: policy text, provider link, no horizontal overflow, compact navigation/menu bounds, and the API answer matching its exact visible support passage.
- Desktop and compact-phone screenshots were visually inspected. These are web evidence, not native App Store images or authenticated inference/purchase proof.

Reproduce with `node --test tests/*.test.mjs`, three runs of `node --test tools/faq-browser.test.mjs`, and `node docs/qa/privacy-retention-2026-11-30/verify.mjs`. The latter stages only public assets, runs a loopback FAQ preview, saves receipts below `_deploy/privacy-qa` and removes only its own validated temporary staging directory. Set `SPLASHLENS_POLICY_QA_BASE` to a deployed origin for read-only page checks and one generic public FAQ request; no AI analysis, email or account action is invoked.
