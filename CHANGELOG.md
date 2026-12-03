# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-03

### Added

- **ai:** the Gladys AI provider on xAI Grok (Responses API, your own API key): the chat and its tool calls, the intent router, the scene "ask the AI" action and the weekly digest
- **models:** Grok 4.7, Grok 4.6 and Grok 4.3 for the chat, Grok 4.3 without reasoning or Grok 4.20 non-reasoning for the router, or any other Grok model id; reasoning effort for the chat model
- **reasoning:** the encrypted reasoning items are passed back with the tool results of a turn, so Grok keeps its reasoning across tool calls
- **scenes:** "ask with web or X search" action (web, posts of X or both, optional websites and X accounts) returning a short answer and its sources
- **scenes:** triggers when the assistant fails (key refused, credits or spending limit, rate limit, model unavailable, API unreachable) and when it answers again
- **widgets:** requests, tokens and cost (as billed by xAI, in US dollars) of the day and of the month, tokens per day over 30 days, models, last answer and last error
- **configuration:** "Test the connection" button; connection status checked without spending tokens; requests sent with storage off (`store: false`)
- **i18n:** English, French, German and Spanish for the manifest, the runtime texts, the documentation and the README

[0.1.0]: https://github.com/William-De71/gladys-xai-grok/releases/tag/v0.1.0
