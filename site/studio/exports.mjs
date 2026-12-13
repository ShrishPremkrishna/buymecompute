import { badgeMarkup, badgeSvg, escapeHtml } from './badge.mjs?v=7';
import { galleryBadgeImage } from '../gallery/art.mjs?v=7';

export const platforms = {
  auto: { name: 'Detect my stack', note: 'Inspect the project before editing. Follow its existing framework and conventions.' },
  html: { name: 'HTML', note: 'Paste into the HTML where the badge should appear.' },
  react: { name: 'React / Next.js', note: 'Add the component and render <BuyMeCompute /> where the badge belongs.' },
  vue: { name: 'Vue / Nuxt', note: 'Save as BuyMeCompute.vue, then import and render it in the page or layout.' },
  svelte: { name: 'Svelte / SvelteKit', note: 'Save as BuyMeCompute.svelte, then import and render it in the page or layout.' },
  wordpress: { name: 'WordPress', note: 'Paste into a Custom HTML block and preview the published page. If your role or host strips SVG, use a Button block with the payment link.' },
  webflow: { name: 'Webflow', note: 'Add a Code Embed, paste the HTML, and preview or publish. You can also use the payment link in a native Button.' },
  squarespace: { name: 'Squarespace', note: 'Add a Code Block in HTML mode, paste the snippet, and keep Display Source off. A Button block can use the supporter URL.' },
  framer: { name: 'Framer', note: 'Insert an Embed, choose HTML, paste this snippet, and size the frame to the badge. A native button can use the payment link.' },
  markdown: { name: 'GitHub README', note: 'Save the badge SVG next to your README.md and paste the Markdown where the badge should appear.' }
};

export function exportNote(platform, badge) {
  if (platform === 'markdown' && badge?.preset === 'gallery') {
    return 'Paste this HTML into your README. It uses the 6× badge at its intended display size.';
  }
  return platforms[platform].note;
}

function jsxMarkup(markup) {
  return markup.replace(/ (srcset|stroke-width|stroke-linecap|stroke-dasharray|font-family|font-weight|font-size)=/g,
    (_, attr) => ' ' + (attr === 'srcset' ? 'srcSet' : attr.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())) + '=');
}

export function codeFor(platform, profile, url, galleryBase) {
  const galleryImage = galleryBadgeImage(profile.badge.gallery, galleryBase);
  const href = escapeHtml(url);
  const content = '  ' + badgeMarkup(profile.badge, galleryBase).replace(/></g, '>\n  <');
  const html = '<a href="' + href + '">\n' + content + '\n</a>';
  switch (platform) {
    case 'react':
      return 'export function BuyMeCompute() {\n  return (\n    <a href="' + href + '">\n' +
        jsxMarkup(content).split('\n').map(line => '    ' + line).join('\n') +
        '\n    </a>\n  );\n}';
    case 'vue':
      return '<template>\n' + html.split('\n').map(line => '  ' + line).join('\n') + '\n</template>';
    case 'framer':
      return html.replace('<a href=', '<a target="_blank" rel="noopener noreferrer" href=');
    case 'markdown': {
      if (galleryImage) {
        const { highResSrc, src, alt, width, height } = galleryImage;
        return '<a href="' + href + '"><img src="' + escapeHtml(highResSrc ?? src) + '" alt="' + escapeHtml(alt) +
          '" width="' + width + '" height="' + height + '" /></a>';
      }
      const alt = escapeHtml(profile.badge.text).replace(/[\\\[\]]/g, '\\$&');
      return '[![' + alt + '](./buymecompute-badge.svg)](' + url + ')';
    }
    default:
      return html;
  }
}

export function agentPrompt(platform, profile, url, repo, galleryBase) {
  const gallery = profile.badge.preset === 'gallery';
  const auto = gallery
    ? 'Inspect the repository and identify its stack. Use the supplied linked image for HTML, Vue, or Svelte. In React or Next.js render it as an image within the support link. For a GitHub README, use the README HTML below to keep the correct display size.'
    : 'Inspect the repository and identify its stack. Use a plain anchor with the supplied inline SVG for HTML, Vue, or Svelte. In React or Next.js use JSX SVG attributes (e.g. strokeWidth and fontFamily). If this is a README, save the supplied SVG beside it as buymecompute-badge.svg and link the image in Markdown.';
  const destination = platform === 'auto' ? auto : 'Use ' + platforms[platform].name + '. ' + exportNote(platform, profile.badge);
  const route = repo
    ? 'The payment chooser uses the verified buymecompute.json at the root of the default branch of ' + repo + '. Keep that public config available.'
    : new URL(url).hash
      ? 'The public payment options are embedded in the payment chooser URL. Preserve the entire URL including the fragment.'
      : 'The link opens the creator’s payment provider. Keep its exact destination, including any amount or other parameters.';
  const task = [
    'Add my Buy Me Compute badge to the existing site or README.',
    destination,
    'Place it in an existing support section, near the project links, or in the existing footer. Match the surrounding spacing, preserve the supplied badge art, and reuse an existing component when appropriate.',
    'Use this exact payment link: ' + url,
    'The badge is an accessible link. Keep its accessible label. Avoid third-party scripts, dependencies, and app-wide CSS changes.',
    route,
    'Run the project’s relevant checks. Open the page at desktop and mobile widths, tab to the badge, activate it, and verify that it opens the correct destination. Do not send a payment. Report the files changed and the checks you ran.',
    'Badge code:\n' + codeFor(platform, profile, url, galleryBase)
  ];
  if (platform === 'auto' && gallery) task.push('GitHub README HTML:\n' + codeFor('markdown', profile, url, galleryBase));
  if (platform === 'markdown' && !gallery) task.push('Save this as buymecompute-badge.svg:\n' + badgeSvg(profile.badge));
  if (repo) task.push('buymecompute.json:\n' + JSON.stringify(profile, null, 2));
  return task.join('\n\n');
}
