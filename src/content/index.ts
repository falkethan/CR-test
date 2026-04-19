const collectBrochureLinks = (): string[] => {
  const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'));
  return anchors
    .map((a) => ({ href: a.href, text: a.textContent?.toLowerCase() ?? '' }))
    .filter((a) => /brochure|form adv|part 2a|disclosure/.test(a.text) || /\.pdf($|\?)/i.test(a.href))
    .map((a) => a.href)
    .slice(0, 10);
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'EXTRACT_PAGE_CONTEXT') return;

  const isPdf = document.contentType?.includes('pdf') || /\.pdf($|\?)/i.test(location.href);
  const bodyText = (document.body?.innerText ?? '').slice(0, 300000);

  sendResponse({
    url: location.href,
    title: document.title,
    isPdf,
    text: bodyText,
    brochureLinks: collectBrochureLinks()
  });
});
