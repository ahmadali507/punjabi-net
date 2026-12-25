/**
 * Links to other sites, shown as "Read more elsewhere". Hand-picked, about
 * what they are listed under, and checked to load (dawn.com refuses automated checks: open those by hand). Ordinary followed links; nobody pays for a place here.
 * pushto.net, our Pashto neighbour, links back to us: one link on each page chosen for it, never in a shared list.
 */
export interface Link { url: string; site: string; title: string; why: string }

const wiki = (slug: string, title: string, why: string): Link => ({ url: `https://en.wikipedia.org/wiki/${slug}`, site: 'Wikipedia', title, why });
const sufinama = (slug: string, name: string): Link => ({
  url: `https://sufinama.org/poets/${slug}`, site: 'Sufinama', title: `${name} on Sufinama`, why: 'Kalam, couplets and related reading from the Rekhta Foundation’s Sufi site.',
});

const TEMPLE: Link = { url: 'https://archive.org/details/thelegendsofthepanjabvol2', site: 'Internet Archive', title: 'The Legends of the Panjâb, vol. 2', why: 'R. C. Temple’s collection of tales as village bards sang them (1880s), free to read.' };
const STEEL: Link = { url: 'https://www.gutenberg.org/ebooks/6145', site: 'Project Gutenberg', title: 'Tales of the Punjab', why: 'Flora Annie Steel’s book of Punjabi folk tales told for children, free to download.' };
const APNA: Link = { url: 'https://apnaorg.com/', site: 'APNA', title: 'Academy of the Punjab in North America', why: 'A large free library of Punjabi books, articles and music, in both scripts.' };
const KAVITA: Link = { url: 'https://www.punjabi-kavita.com/', site: 'Punjabi Kavita', title: 'Punjabi poetry, old and new', why: 'Poets from every period, in Gurmukhi, Shahmukhi and Hindi.' };
const WIKISOURCE: Link = { url: 'https://wikisource.org/wiki/Main_Page/Western_Punjabi', site: 'Wikisource', title: 'The Punjabi library', why: 'Free source texts in Shahmukhi, typed by volunteers.' };
const QUOTES: Link = { url: 'https://en.wikiquote.org/wiki/Punjabi_proverbs', site: 'Wikiquote', title: 'Punjabi proverbs', why: 'Another list of sayings, with translations.' };
const DSAL: Link = { url: 'https://dsal.uchicago.edu/dictionaries/singh/', site: 'University of Chicago', title: 'The Panjabi Dictionary (1895)', why: 'Bhai Maya Singh’s dictionary, searchable online.' };
const FOLKLORE = wiki('Punjabi_folklore', 'Punjabi folklore', 'An overview of the legends and folk tales of Punjab.');
const TOMB: Link = { url: 'https://www.dawn.com/news/1488715', site: 'Dawn Prism', title: 'Waris Shah’s tomb: a place for the lovers', why: 'A blog post from the poet’s shrine.' };
const HEER_EN: Link = { url: 'https://www.dawn.com/news/1741763', site: 'Dawn', title: 'Heer in English', why: 'A column on the poem and its English translation.' };
const CASTE: Link = { url: 'https://www.dawn.com/news/1501710', site: 'Dawn', title: 'Bulleh Shah: beyond caste and its polluting touch', why: 'From the Punjab Notes column.' };
const HEER = wiki('Heer_Ranjha', 'Heer Ranjha', 'The legend, its many tellings and its films.');
const SOHNI = wiki('Sohni_Mahiwal', 'Sohni Mahiwal', 'The Punjabi and Sindhi versions of the tale.');
const MIRZA = wiki('Mirza_Sahiban', 'Mirza Sahiban', 'The legend and its place in song and film.');
const SASSI = wiki('Sassui_Punnhun', 'Sassui Punnhun', 'The tale in Sindhi, Balochi and Punjabi tradition.');
const PURAN = wiki('Puran_Bhagat', 'Puran Bhagat', 'The saint of Sialkot, in legend and worship.');

/** Home page. */
export const GENERAL_LINKS: Link[] = [APNA, STEEL, TEMPLE, QUOTES, FOLKLORE, KAVITA, TOMB, WIKISOURCE, DSAL];

export const PROVERB_LINKS: Link[] = [QUOTES, STEEL, DSAL];

const POET: Record<string, Link[]> = {
  'bulleh-shah': [wiki('Bulleh_Shah', 'Bulleh Shah', 'His life, his teacher and the singers of his kafis.'), sufinama('bulleh-shah', 'Bulleh Shah'), CASTE],
  'shah-hussain': [wiki('Shah_Hussain', 'Shah Hussain', 'The poet of Lahore and the Mela Chiraghan.'), sufinama('shah-hussain', 'Shah Hussain')],
  'sultan-bahu': [wiki('Sultan_Bahu', 'Sultan Bahu', 'His life, his order and his Persian books.'), sufinama('sultan-bahu', 'Sultan Bahu')],
  'baba-farid': [wiki('Fariduddin_Ganjshakar', 'Baba Farid', 'His life and his shrine at Pakpattan.'), sufinama('baba-farid', 'Baba Farid')],
  'khwaja-ghulam-farid': [wiki('Khwaja_Ghulam_Farid', 'Khwaja Ghulam Farid', 'The poet of the Rohi and his shrine at Mithankot.'), sufinama('khwaja-ghulam-farid', 'Khwaja Ghulam Farid')],
  'mian-muhammad-bakhsh': [wiki('Mian_Muhammad_Bakhsh', 'Mian Muhammad Bakhsh', 'His life and his other books.'), sufinama('mian-muhammad-bakhsh', 'Mian Muhammad Bakhsh')],
  'waris-shah': [TOMB, HEER_EN, wiki('Waris_Shah', 'Waris Shah', 'His life and the reception of his Heer.'), sufinama('waris-shah', 'Waris Shah')],
  'sachal-sarmast': [wiki('Sachal_Sarmast', 'Sachal Sarmast', 'The poet of many languages from Daraza in Sindh.'), sufinama('sachal-sarmast', 'Sachal Sarmast')],
  'hashim-shah': [sufinama('hashim-shah', 'Hashim Shah')],
};
const WORK: [RegExp, Link[]][] = [
  [/^heer-/, [HEER, TEMPLE, HEER_EN]],
  [/^sohni-/, [SOHNI, TEMPLE]],
  [/^mirza-/, [MIRZA, TEMPLE]],
  [/^sassi-/, [SASSI, TEMPLE]],
  [/^puran-/, [PURAN, TEMPLE]],
];
const FORM: Record<string, Link[]> = {
  kafi: [wiki('Kafi', 'Kafi', 'The form in Punjabi and Sindhi, and its singers.'), POET['bulleh-shah'][1],
    { url: 'https://www.pushto.net/themes/irfan', site: 'pushto.net', title: 'Sufi poems in Pashto', why: 'Poems on God and the Sufi path by Khushal Khan Khattak, Rahman Baba and others.' }],
  qissa: [TEMPLE, STEEL, HEER, FOLKLORE],
  boli: [FOLKLORE, QUOTES, { url: 'https://www.pushto.net/tappay', site: 'pushto.net', title: 'Tappay, the Pashto landay', why: 'Two-line Pashto folk songs, most of them made and sung by women.' }],
};
/** Shown on the poet's own page only, not on the poet's poems and works (which share POET). */
const POET_PAGE: Record<string, Link[]> = {
  'bulleh-shah': [{ url: 'https://www.pushto.net/poets/rahman-baba', site: 'pushto.net', title: 'Rahman Baba', why: 'The great Sufi poet of Pashto, born a generation before Bulleh Shah.' }],
};

export const elsewhereForPoet = (id: string): Link[] => POET[id] ?? [];
export const elsewhereForPoetPage = (id: string): Link[] => [...elsewhereForPoet(id), ...(POET_PAGE[id] ?? [])];
export const elsewhereForWork = (id: string, poet: string): Link[] => WORK.find(([re]) => re.test(id))?.[1] ?? elsewhereForPoet(poet);
export const elsewhereForForm = (id: string): Link[] => FORM[id] ?? [];
