/**
 * Contenders for the next reels (owner, 2026-12-21). Two kinds take turns, one reel every two days:
 *  - song:  a famous kalam sung by a famous Pakistani singer, as a simple reel (Shahmukhi + Roman + English);
 *  - story: a Punjabi folk tale told by the narrator, with the real song coming up on its key lines, over drawn scenes.
 * The owner picks one on the Post tab; the reel maker (admin/reelmaker.mjs) then makes it and leaves it on the Post
 * tab to watch and approve. `source` is where a recording was found (never YouTube); the maker checks it first.
 */
import { db, now } from './db.mjs';

db.exec(`create table if not exists reel_pick (
  id integer primary key, kind text, slug text, title text, title_pa text, poet text, singer text, source text,
  pitch text, link text, sort integer default 100, status text default 'open', post_id integer, note text,
  chosen_at text, updated_at text, unique (kind, slug))`);

const SC = (n) => `https://api.soundcloud.com/tracks/${n}`;
const SEED = [
  // sung kalams (slug: the poem in the archive)
  ['song', 'ranjha-ranjha-krdi-ni-min-ape-ranjha', 'Ranjha Ranjha Kardi', 'رانجھا رانجھا کردی نی میں آپے رانجھا ہوئی', 'Bulleh Shah', 'Abida Parveen', SC(91880353), 'The best-known Heer line in Sufi poetry; Abida’s slow build suits a one-minute reel.', 10],
  ['song', 'rba-mire-hal-da-mhrm-ton', 'Rabba Mere Haal Da Mehram Tu', 'ربا میرے حال دا محرم توں', 'Shah Hussain', 'Abida Parveen', SC(228500672), 'Shah Hussain’s most sung kafi; short lines, easy to follow on screen. We have not posted Shah Hussain yet.', 20],
  ['song', 'mida-ashq-oi-ton-mida-iar-oi-ton', 'Meda Ishq Vi Tu, Meda Yaar Vi Tu', 'میڈا عشق وی توں، میڈا یار وی توں', 'Khwaja Ghulam Farid', 'Pathanay Khan', SC(79565452), 'Pathanay Khan’s signature kafi; a new poet and a new voice for the page.', 30],
  ['song', 'ghnght-chk-ao-sjna-hn-shrman-kahnon-rkhian', 'Ghunghat Chuk O Sajna', 'گھنگھٹ چکّ او سجنا، ہن شرماں کاہنوں رکھیاں وے', 'Bulleh Shah', 'Nusrat Fateh Ali Khan', SC(163874325), 'Nusrat’s qawwali of the veil line; high energy for the first seconds.', 40],
  ['song', 'min-oisan-jogi-de-nal-mthe-tlk-lga', 'Main Jana Jogi De Naal', 'میں ویساں جوگی دے نال، متھے تلک لگا کے', 'Bulleh Shah', 'Nusrat Fateh Ali Khan', SC(144291985), 'A famous Nusrat performance; a clear refrain that people sing along to.', 50],
  ['song', 'ak-nkte-och-gl-mkdi-ae', 'Ik Nukte Vich Gal Mukdi Ae', 'اک نکتے وچ گلّ مکدی اے', 'Bulleh Shah', 'Abida Parveen', SC(77506103), 'One dot holds the whole matter: a short, quotable kafi.', 60],
  ['song', 'almon-bs-krin-ao-iar', 'Ilmon Bas Karin O Yaar', 'علموں بسّ کریں او یار', 'Bulleh Shah', 'Abida Parveen', '', '“Enough of learning”: Bulleh’s sharpest lines; the maker finds the recording.', 70],
  // folk tales (slug: the tale; song: what comes up between the narration)
  ['story', 'heer-ranjha', 'Heer Ranjha', 'ہیر رانجھا', 'Waris Shah', 'Ghulam Ali (Heer Waris Shah)', SC(200443399), 'The best-known Punjabi love story: Takht Hazara to Jhang, the poisoned ending. Ghulam Ali sings Waris Shah’s own lines.', 10],
  ['story', 'mirza-sahiban', 'Mirza Sahiban', 'مرزا صاحباں', 'Peelu', 'Alam Lohar / Arif Lohar (Mirza)', '', 'Sahiban breaks Mirza’s arrows to save her brothers; the hook is “why did she do it?”', 20],
  ['story', 'shah-hussain-madho-lal', 'Shah Hussain and Madho Lal', 'شاہ حسین تے مادھو لال', 'Shah Hussain', 'Abida Parveen (Rabba Mere Haal Da Mehram Tu)', SC(228500672), 'Lahore’s red-robed saint who danced in the bazaar; Mela Chiraghan still marks him.', 30],
  ['story', 'sassi-punnun', 'Sassi Punnun', 'سسی پنوں', 'Hashim Shah', 'to find (a Pakistani recording of Sassi)', '', 'Sassi runs barefoot after Punnun’s caravan into the desert.', 40],
  ['story', 'baba-farid-ganj-e-shakar', 'Baba Farid: Ganj-e-Shakar', 'بابا فرید گنج شکر', 'Baba Farid', 'to find (Farid’s shaloks, Pakistani singer)', '', 'Why the first Punjabi poet was called the Treasure of Sugar.', 50],
  ['story', 'sultan-bahu-hoo', 'Sultan Bahu: the Hoo', 'سلطان باہو', 'Sultan Bahu', 'Abida Parveen (Alif Allah Chambe Di Booti)', '', 'A mother named him Bahu, “with Hoo”; the boy who never went to a teacher.', 60],
  ['story', 'khwaja-ghulam-farid-rohi', 'Khwaja Ghulam Farid and the Rohi', 'خواجہ غلام فرید تے روہی', 'Khwaja Ghulam Farid', 'Pathanay Khan (Meda Ishq Vi Tu)', SC(79565452), 'A Nawab’s spiritual guide who left palaces for 18 years in the Cholistan desert.', 70],
  ['story', 'bulleh-shah-burial', 'Bulleh Shah’s burial', 'بُلّھے شاہ دا جنازہ', 'Bulleh Shah', 'to find (Ilmon Bas Karin O Yaar)', '', 'The clerics of Kasur refused to pray over him; today his shrine is the heart of Kasur.', 80],
];
const LINK = {
  'heer-ranjha': '/works/heer-waris-shah', 'mirza-sahiban': '/works/mirza-sahiban-peelu', 'shah-hussain-madho-lal': '/poets/shah-hussain',
  'sassi-punnun': '/works/sassi-punnun-hashim-shah', 'baba-farid-ganj-e-shakar': '/poets/baba-farid', 'sultan-bahu-hoo': '/poets/sultan-bahu',
  'khwaja-ghulam-farid-rohi': '/poets/khwaja-ghulam-farid', 'bulleh-shah-burial': '/poets/bulleh-shah',
};

/** Put the starting contenders in once; later ones are added by the maker or by hand. */
export function seedPicks() {
  const ins = db.prepare('insert or ignore into reel_pick (kind, slug, title, title_pa, poet, singer, source, pitch, sort, link, updated_at) values (?,?,?,?,?,?,?,?,?,?,?)');
  for (const [kind, slug, title, pa, poet, singer, source, pitch, sort] of SEED)
    ins.run(kind, slug, title, pa, poet, singer, source, pitch, sort, kind === 'song' ? `/poems/${slug}` : LINK[slug] ?? '', now());
}

export const picks = (kind) => db.prepare("select * from reel_pick where kind = ? and status != 'dropped' order by case status when 'making' then 0 when 'chosen' then 1 when 'failed' then 2 when 'open' then 3 else 4 end, sort, id").all(kind);
export const setAside = (kind) => db.prepare("select * from reel_pick where kind = ? and status = 'dropped' order by sort, id").all(kind);
export const pick = (id) => db.prepare('select * from reel_pick where id = ?').get(Number(id));
export function setPick(id, f) {
  const keys = Object.keys(f);
  db.prepare(`update reel_pick set ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? where id = ?`).run(...keys.map((k) => f[k]), now(), Number(id));
}
