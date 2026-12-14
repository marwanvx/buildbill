// The upstream head of a pinned manifest URL: GitHub raw commit -> HEAD (the default branch), jsDelivr npm version -> latest.
// Any other URL is its own head.
export const headUrl = (url: string): string =>
  url
    .replace(/^(https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/)[0-9a-f]{40}\//, "$1HEAD/")
    .replace(/^(https:\/\/cdn\.jsdelivr\.net\/npm\/(?:@[^/]+\/)?[^/@]+)@[^/]+\//, "$1/");
