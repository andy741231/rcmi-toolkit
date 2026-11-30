# Under Construction holding pages

RCMI Toolkit can show a shared holding page to logged-out visitors on selected
published WordPress Pages. The page keeps its canonical public URL and returns
a normal `200` response, but guests receive the holding message instead of the
page layout and content. Every signed-in WordPress account continues to see the
real page so editors, managers, and administrators can keep working while the
page is hidden from the public.

This is a presentation/visibility convenience, not a confidentiality boundary.
Do not use it for sensitive or embargoed information: use draft, private, or an
appropriate access-controlled workflow instead. In particular, this feature
does not erase historical content, search-engine copies, browser/proxy/CDN
cache entries, attachments/media URLs, third-party APIs, or data exposed by
other plugins. Direct comment/feed-like surfaces for a flagged page receive a
404 for guests; global comment feeds and arbitrary plugin-provided APIs are out
of scope.

## Turning a page on or off

1. Open the Page in the block editor.
2. In the page sidebar, find **Under construction**.
3. Check **Show a holding page to logged-out visitors**.
4. Publish or update the page.

The switch can be set while the page is still a draft, but it only affects the
front end after the page is published. Unchecking the switch and updating the
page turns the holding page off.

The switch is intentionally unavailable on the page designated as the **Posts
page** under Settings → Reading. That page uses the posts-archive renderer, not
normal page rendering. If an already flagged page is later assigned as the
Posts page, WordPress clears the flag at the moment of that assignment. If data
was manipulated outside the normal settings flow, unflag the page before making
it the Posts page.

Editors with `manage_options` can use the metabox link to edit the shared
message. The per-page flag is not registered as public REST meta.

## Shared message

Go to **RCMI → Under Construction** to edit:

- **Heading** — required; blank input falls back to the default heading.
- **Message** — optional explanatory text; blank hides the message.
- **Button label** — optional; blank hides the button.
- **Button URL** — blank links to the site homepage. Only absolute HTTP(S)
  URLs and root-relative paths are saved; invalid or unsafe input is discarded
  to blank.

When the flagged page is the static front page and the button destination is
the site's home URL, the button is suppressed because it would point back to
the same holding page. An explicit alternate URL may still be used.

The public template does not render the flagged page's stored title, excerpt,
content, block markup, or SEO metadata. While enabled, the guest response uses
the configured heading as its document title, emits the configured message as
the meta description when present, removes oEmbed discovery links, suppresses
the RCMI theme SEO head output, and marks the page `noindex` while preserving
other robots directives.

## Public surfaces

For guests, flagged pages are excluded from:

- the front-end search, including secondary search queries used by blocks;
- REST page collections and REST post-search results;
- unauthenticated direct `GET`/`HEAD` reads of `/wp/v2/pages/<id>` (404);
- oEmbed response data; and
- the public XML sitemap.

The XML sitemap is a public document, so its exclusion applies regardless of
the requester's authentication state. Signed-in users retain normal REST,
search, and page access. Normal unflagged pages are not modified.

## Cache and deployment notes

While a page is flagged, WordPress sends no-cache headers and defines
`DONOTCACHEPAGE` for both guest and signed-in responses at that page URL. This
does **not** reconfigure the site's page cache or CDN globally.

Page-cache, reverse-proxy, and CDN behavior is deployment-specific. After
turning the switch on or off, purge the affected canonical URL (including any
query-variation or device-specific cache keys used by the deployment). Purging
is especially important when turning the feature **on**, because public cache
entries may already contain the real page content. Also purge cache entries
when changing the shared message if the deployment caches HTML outside
WordPress.

There is no automatic launch/revert schedule. An editor must manually clear
the switch when the page is ready. Remember that `noindex` applies only while
the holding response is enabled; search engines may need time to recrawl after
the real page is restored.
