# on369 browser extension: privacy policy (draft)

*Draft for you to review (and have checked by someone qualified if you need legal certainty). Replace the contact line before publishing.*

**Short version: on369 collects nothing. Your data stays on your device.**

## Online mode (the published extension)
The extension itself stores nothing and has no server. When you press **Add this page**, or use the right-click menu, it opens
the on369 website in a new tab with that page's **title and web address placed in the address of the website**
(`https://on369.top/?url=...&title=...`). That means the page's address and title are sent to the server that hosts on369.top, as
part of an ordinary request, like opening any link. on369 does not use them for anything else, and the website removes them from the
address bar as soon as it has read them. If you don't want a page's address sent, don't add it with the extension. **Open on369**
just opens the website. Your bookmarks are then stored by the website in your browser, as described below.

**Tab groups.** When you press "Save open tabs as a group", the extension reads the titles and web addresses of the tabs in that window (your browser asks for the "tabs" permission first), shows them so you can untick any, and hands the ones you keep to the on369 page in your own browser. They are **not** put in the web address and are not sent anywhere by the extension. on369 stores the group on your webtop like any other icon. Clicking a group icon asks the extension to open its sites; the extension opens them as ordinary tabs. A small content script runs only on the on369 website to pass these messages.

## What on369 stores, and where
Your icons, folders, notes, tasks, settings and backups are stored in your browser, on your device, in the extension's own storage. They are not sent to the on369 developer or to any server run by on369; on369 has no server and no accounts, and uses no analytics, advertising or tracking.

## What the extension reads (bundled mode also described here)
- **The page you add.** When you press the toolbar button or use the right-click menu, the extension reads that page's title and address (or the link's address) to save it as a bookmark in on369. This happens only when you ask, and it stays on your device.
- **Site access (optional, off by default).** If you choose to allow it, on369 contacts the websites you already bookmarked to read their status (to see if a link still works), or contacts a news feed you picked to read its headlines. These requests go directly from your browser to those sites, like visiting them. You can turn this off at any time.

## Services the app contacts while you use it
These requests come from your browser and expose, to the service named, the information shown:
- **Website icons**: the domain of a bookmark is sent to DuckDuckGo (`icons.duckduckgo.com`) or Google (`www.google.com/s2/favicons`) to fetch its icon.
- **Weather tile** (only if you add one): the city you type, or its coordinates, is sent to Open-Meteo.
- **Headlines tile** (only if you add one): the feed address goes directly to the feed's site if you allowed access to it; otherwise it is sent to rss2json.com, which converts it.
- **Fonts** (only if you pick one): Google Fonts (`fonts.googleapis.com`) or Fontshare (`api.fontshare.com`) are asked for that font. System fonts need no request.
- **Market prices tile** (only if you add one): CoinGecko (crypto) and Frankfurter (currency rates) are asked for prices. No account or personal data is sent.
- **TradingView tile** (only if you add one): loads TradingView's own embed, so TradingView can see that you opened it. It does not run inside the extension.
- **Headlines** news sources: the feed's own site, or rss2json.com as described above.
- **Cloud backup** is not available in the extension version.
Each service has its own privacy policy. Nothing is sent to any of them until you use the related feature (icons load as bookmarks are shown).

## Backups
Export files are saved where you choose and are readable by you. If you set a passphrase, they are encrypted on your device. on369 cannot recover a forgotten passphrase.

## Permissions
`activeTab`, `contextMenus` and `storage` are described in the README. Optional access to websites is requested only when you press a button.

## Children, sharing, changes
on369 does not knowingly collect any information from anyone. Nothing is sold or shared because nothing is collected. If this policy changes, the new version will be published with the update.

## Contact
[your name or email here]
