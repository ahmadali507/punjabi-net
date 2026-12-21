/**
 * Site-wide settings. The name is the domain (punjabii.net); the domain itself is `site` in
 * astro.config.mjs. Change both together.
 */
export const SITE = {
  name: 'punjabii.net',
  /** Shown in the footer only when set. Set it once the account exists. */
  instagram: null as string | null,
  /** The site's own profiles elsewhere, for structured data (schema.org sameAs). Not shown on the page. */
  sameAs: ['https://www.instagram.com/punjabi_poetry_sanjhi/', 'https://www.youtube.com/channel/UC8u0bR8SkXrLPQxkampK9lw'],
  /** Closing couplet in the footer: a poem slug + verse index, shown only if that verse exists. */
  footerCouplet: null as { poem: string; verse: number } | null,
  /**
   * Where the contribution form posts. '/api/contribute' is the Cloudflare Pages
   * Function in functions/api/contribute.ts. To use Formspree instead, put the
   * Formspree form URL here (https://formspree.io/f/…).
   */
  contributeAction: '/api/contribute',
  /** Follows the name in the home page's <title>. */
  tagline: 'Punjabi poetry in Shahmukhi',
  taglinePa: 'شاہ مکھی وچ پنجابی شاعری',
  description: 'A non-commercial archive of Punjabi poetry, poets, proverbs and vocabulary, in Shahmukhi.',
  descriptionPa: 'پنجابی شاعری، شاعراں، اکھاناں تے لفظاں دا غیر تجارتی ذخیرہ، شاہ مکھی وچ: بابا فرید، شاہ حسین، بلھے شاہ، سلطان باہو تے وارث شاہ دا پورا کلام، معنیاں نال۔',
};
