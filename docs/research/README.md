# Research

What we found before writing the first line of code, and what the app does with it.

Battuta makes claims about learning, latency, typing metrics and design. These pages say where each one comes from, so that anyone can check it, disagree, and change the app with better evidence.

| Page | Question |
| --- | --- |
| [learning](learning.md) | How do people learn to touch-type, and what does not help? |
| [metrics](metrics.md) | Which typing metrics are signal and which are noise? |
| [content](content.md) | Which words, sentences and keyboards can we use, and in which order come the letters? |
| [course](course.md) | What do a thousand made-up people meet on the path? |
| [latency](latency.md) | What stands between a key press and the screen? |
| [frontend](frontend.md) | Which tools keep the web app small? |
| [backend](backend.md) | How do we store and sync the data on a small server? |
| [ui](ui.md) | Why do so many of these apps look the same? |
| [visual-directions](visual-directions.md) | Which looks did we consider? |
| [keyflow](keyflow.md) | What did the starting projects get right and wrong? |

## How to read them

The research was done in December 2026, with AI agents reading sources, running measurements and writing down findings. A separate agent then tried to refute them. It confirmed 161 claims, corrected 19, refuted 1 and left 54 unchecked. The pages carry the corrected text, and every finding has a status line:

- **Confirmed**: the second review reached the same result.
- **Corrected**: the second review found it wrong or imprecise. The text is the corrected version.
- **Not re-checked**: nobody verified it twice. Do not build on it without checking.

"What we decided", at the top of each page, says what the app does today, and where the owner chose something else than the findings. The findings stay as they were in December 2026, with the first plan in them. Where the top of a page and the running code disagree, the code wins and the page needs a fix.
